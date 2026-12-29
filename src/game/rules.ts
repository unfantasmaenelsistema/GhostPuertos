import { getChallengeById } from './education';
import {
  AssetDefinition,
  AssetId,
  COL_LABELS,
  Coordinate,
  GameConfig,
  GRID_SIZE,
  NETWORK_ASSETS,
  NmapScanResult,
  Orientation,
  PlacedAsset,
  PlayerId,
  PlayerState,
  PlayerStats,
  ROW_LABELS,
  GameState,
  ShotOutcome,
  STORAGE_KEY_SAVE,
} from './types';

export function coordKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function formatCoord(row: number, col: number): string {
  const r = ROW_LABELS[row] ?? '?';
  const c = COL_LABELS[col] ?? '?';
  return `${r}${c}`;
}

export function isInBounds(row: number, col: number): boolean {
  return row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE;
}

export function getAssetDefinition(assetId: AssetId): AssetDefinition {
  const def = NETWORK_ASSETS.find((a) => a.id === assetId);
  if (!def) {
    throw new Error(`Activo desconocido: ${assetId}`);
  }
  return def;
}

export function getAssetCells(
  row: number,
  col: number,
  size: number,
  orientation: Orientation
): Coordinate[] {
  const cells: Coordinate[] = [];
  for (let i = 0; i < size; i++) {
    cells.push({
      row: orientation === 'V' ? row + i : row,
      col: orientation === 'H' ? col + i : col,
    });
  }
  return cells;
}

export function getPlacedAssetCells(asset: PlacedAsset): Coordinate[] {
  return getAssetCells(asset.row, asset.col, asset.size, asset.orientation);
}

export function canPlaceAsset(
  existingAssets: PlacedAsset[],
  assetId: AssetId,
  row: number,
  col: number,
  orientation: Orientation,
  allowAdjacent: boolean
): boolean {
  const def = getAssetDefinition(assetId);
  const candidateCells = getAssetCells(row, col, def.size, orientation);

  for (const cell of candidateCells) {
    if (!isInBounds(cell.row, cell.col)) {
      return false;
    }
  }

  const occupied = new Set<string>();
  const forbidden = new Set<string>();

  for (const other of existingAssets) {
    if (other.assetId === assetId) continue;
    for (const c of getPlacedAssetCells(other)) {
      occupied.add(coordKey(c.row, c.col));
      if (!allowAdjacent) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = c.row + dr;
            const nc = c.col + dc;
            if (isInBounds(nr, nc)) {
              forbidden.add(coordKey(nr, nc));
            }
          }
        }
      }
    }
  }

  for (const cell of candidateCells) {
    const key = coordKey(cell.row, cell.col);
    if (occupied.has(key)) return false;
    if (!allowAdjacent && forbidden.has(key)) return false;
  }

  return true;
}

export function placeAssetOnList(
  existingAssets: PlacedAsset[],
  assetId: AssetId,
  row: number,
  col: number,
  orientation: Orientation,
  allowAdjacent: boolean
): PlacedAsset[] | null {
  if (!canPlaceAsset(existingAssets, assetId, row, col, orientation, allowAdjacent)) {
    return null;
  }
  const def = getAssetDefinition(assetId);
  const filtered = existingAssets.filter((a) => a.assetId !== assetId);
  return [
    ...filtered,
    {
      assetId,
      row,
      col,
      orientation,
      size: def.size,
      hits: 0,
      sunk: false,
    },
  ];
}

export function generateRandomFleet(
  allowAdjacent: boolean,
  rng: () => number = Math.random
): PlacedAsset[] {
  for (let attempt = 0; attempt < 150; attempt++) {
    const placed: PlacedAsset[] = [];
    let failed = false;

    for (const def of NETWORK_ASSETS) {
      let ok = false;
      for (let tries = 0; tries < 250; tries++) {
        const orientation: Orientation = rng() < 0.5 ? 'H' : 'V';
        const maxRow = orientation === 'V' ? GRID_SIZE - def.size : GRID_SIZE - 1;
        const maxCol = orientation === 'H' ? GRID_SIZE - def.size : GRID_SIZE - 1;
        const row = Math.floor(rng() * (maxRow + 1));
        const col = Math.floor(rng() * (maxCol + 1));

        if (canPlaceAsset(placed, def.id, row, col, orientation, allowAdjacent)) {
          placed.push({
            assetId: def.id,
            row,
            col,
            orientation,
            size: def.size,
            hits: 0,
            sunk: false,
          });
          ok = true;
          break;
        }
      }

      if (!ok) {
        failed = true;
        break;
      }
    }

    if (!failed && placed.length === NETWORK_ASSETS.length) {
      return placed;
    }
  }

  const fallbackSpecs: Array<{ id: AssetId; r: number; c: number; o: Orientation }> = [
    { id: 'datacenter', r: 0, c: 0, o: 'H' },
    { id: 'sql', r: 2, c: 0, o: 'H' },
    { id: 'firewall', r: 4, c: 0, o: 'H' },
    { id: 'proxy', r: 6, c: 0, o: 'H' },
    { id: 'ssh', r: 8, c: 0, o: 'H' },
  ];
  return fallbackSpecs.map((spec) => ({
    assetId: spec.id,
    row: spec.r,
    col: spec.c,
    orientation: spec.o,
    size: getAssetDefinition(spec.id).size,
    hits: 0,
    sunk: false,
  }));
}

export function createEmptyStats(): PlayerStats {
  return {
    shotsFired: 0,
    hits: 0,
    misses: 0,
    currentStreak: 0,
    bestStreak: 0,
    sunkAssets: 0,
    nmapUsed: false,
    honeypotUsed: false,
    firewallUsed: false,
    idsUsed: false,
    blockedByFirewall: 0,
    decoysTriggeredByEnemy: 0,
    idsAlerts: 0,
    nmapTargetsFound: 0,
  };
}

export function createPlayerState(id: PlayerId, label: string, assets: PlacedAsset[] = []): PlayerState {
  return {
    id,
    label,
    assets,
    incomingShots: {},
    nmapScans: [],
    firewallZone: null,
    honeypot: null,
    ids: {
      active: false,
      alertAssetId: null,
    },
    stats: createEmptyStats(),
  };
}

export function getAliveAssetsCount(player: PlayerState): number {
  return player.assets.filter((a) => !a.sunk).length;
}

export function getRemainingAssetSizes(player: PlayerState): number[] {
  return player.assets.filter((a) => !a.sunk).map((a) => a.size);
}

export function getUnshotCells(defender: PlayerState): Coordinate[] {
  const cells: Coordinate[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (!defender.incomingShots[coordKey(r, c)]) {
        cells.push({ row: r, col: c });
      }
    }
  }
  return cells;
}

export function getShotsAllowedForTurn(
  config: GameConfig,
  attacker: PlayerState,
  defender: PlayerState
): number {
  const unshot = getUnshotCells(defender).length;
  if (unshot === 0) return 0;
  if (config.fireVariant === 'classic') return 1;
  return Math.max(1, Math.min(getAliveAssetsCount(attacker), unshot));
}

export function findAssetAtCell(assets: PlacedAsset[], row: number, col: number): PlacedAsset | null {
  for (const asset of assets) {
    const cells = getPlacedAssetCells(asset);
    if (cells.some((c) => c.row === row && c.col === col)) {
      return asset;
    }
  }
  return null;
}

export function isProtectedByFirewall(defender: PlayerState, row: number, col: number): boolean {
  const fw = defender.firewallZone;
  if (!fw || fw.remainingTurns <= 0) return false;
  return row >= fw.row && row <= fw.row + 1 && col >= fw.col && col <= fw.col + 1;
}

function findNearbyAssetForIds(assets: PlacedAsset[], row: number, col: number): PlacedAsset | null {
  for (const asset of assets) {
    if (asset.sunk) continue;
    const cells = getPlacedAssetCells(asset);
    const isNear = cells.some(
      (c) => Math.abs(c.row - row) <= 1 && Math.abs(c.col - col) <= 1
    );
    if (isNear) {
      return asset;
    }
  }
  return null;
}

export function resolveShots(
  attacker: PlayerState,
  defender: PlayerState,
  targets: Coordinate[]
): {
  nextAttacker: PlayerState;
  nextDefender: PlayerState;
  outcomes: ShotOutcome[];
  anyHit: boolean;
  allDefeated: boolean;
} {
  const nextDefenderAssets = defender.assets.map((a) => ({ ...a }));
  const nextIncoming = { ...defender.incomingShots };
  const nextAttackerStats: PlayerStats = { ...attacker.stats };
  const nextDefenderStats: PlayerStats = { ...defender.stats };
  let nextHoneypot = defender.honeypot ? { ...defender.honeypot } : null;
  const nextIds = { ...defender.ids };
  const outcomes: ShotOutcome[] = [];
  let anyHit = false;

  for (const target of targets) {
    if (!isInBounds(target.row, target.col)) continue;
    const key = coordKey(target.row, target.col);
    if (nextIncoming[key]) continue;

    nextAttackerStats.shotsFired += 1;

    // 1) Firewall ACL blocks shot temporarily without marking the cell or dealing damage
    if (isProtectedByFirewall(defender, target.row, target.col)) {
      nextAttackerStats.misses += 1;
      nextAttackerStats.currentStreak = 0;
      nextDefenderStats.blockedByFirewall += 1;
      outcomes.push({
        row: target.row,
        col: target.col,
        coordLabel: formatCoord(target.row, target.col),
        result: 'blocked',
      });
      continue;
    }

    // 2) Honeypot decoy intercepts shot safely, marks cell as 'decoy', breaks attacker streak
    if (
      nextHoneypot &&
      !nextHoneypot.triggered &&
      nextHoneypot.row === target.row &&
      nextHoneypot.col === target.col
    ) {
      nextHoneypot.triggered = true;
      nextIncoming[key] = 'decoy';
      nextAttackerStats.misses += 1;
      nextAttackerStats.currentStreak = 0;
      nextDefenderStats.decoysTriggeredByEnemy += 1;
      outcomes.push({
        row: target.row,
        col: target.col,
        coordLabel: formatCoord(target.row, target.col),
        result: 'decoy',
      });
      continue;
    }

    const hitAsset = findAssetAtCell(nextDefenderAssets, target.row, target.col);

    if (!hitAsset) {
      nextIncoming[key] = 'miss';
      nextAttackerStats.misses += 1;
      nextAttackerStats.currentStreak = 0;

      // IDS passive early-warning if miss landed adjacent to an intact asset
      let idsAlertAsset: ShotOutcome['idsAlertAsset'];
      if (nextIds.active) {
        const nearby = findNearbyAssetForIds(nextDefenderAssets, target.row, target.col);
        if (nearby) {
          const def = getAssetDefinition(nearby.assetId);
          nextIds.alertAssetId = nearby.assetId;
          nextDefenderStats.idsAlerts += 1;
          idsAlertAsset = {
            assetId: nearby.assetId,
            assetName: def.name,
            portLabel: def.portLabel,
          };
        }
      }

      outcomes.push({
        row: target.row,
        col: target.col,
        coordLabel: formatCoord(target.row, target.col),
        result: 'miss',
        idsAlertAsset,
      });
    } else {
      anyHit = true;
      hitAsset.hits += 1;
      nextAttackerStats.hits += 1;
      nextAttackerStats.currentStreak += 1;
      if (nextAttackerStats.currentStreak > nextAttackerStats.bestStreak) {
        nextAttackerStats.bestStreak = nextAttackerStats.currentStreak;
      }

      const def = getAssetDefinition(hitAsset.assetId);

      if (hitAsset.hits >= hitAsset.size) {
        hitAsset.sunk = true;
        nextAttackerStats.sunkAssets += 1;
        const sunkCells = getPlacedAssetCells(hitAsset);
        for (const sc of sunkCells) {
          nextIncoming[coordKey(sc.row, sc.col)] = 'sunk';
        }
        outcomes.push({
          row: target.row,
          col: target.col,
          coordLabel: formatCoord(target.row, target.col),
          result: 'sunk',
          assetId: hitAsset.assetId,
          assetName: def.name,
          portLabel: def.portLabel,
          sunkCells,
        });
      } else {
        nextIncoming[key] = 'hit';
        outcomes.push({
          row: target.row,
          col: target.col,
          coordLabel: formatCoord(target.row, target.col),
          result: 'hit',
          assetId: hitAsset.assetId,
          assetName: def.name,
          portLabel: def.portLabel,
        });
      }
    }
  }

  const allDefeated = nextDefenderAssets.length > 0 && nextDefenderAssets.every((a) => a.sunk);

  return {
    nextAttacker: {
      ...attacker,
      stats: nextAttackerStats,
    },
    nextDefender: {
      ...defender,
      assets: nextDefenderAssets,
      incomingShots: nextIncoming,
      honeypot: nextHoneypot,
      ids: nextIds,
      stats: nextDefenderStats,
    },
    outcomes,
    anyHit,
    allDefeated,
  };
}

export function clampNmapOrigin(row: number, col: number): Coordinate {
  return {
    row: Math.max(0, Math.min(GRID_SIZE - 2, row)),
    col: Math.max(0, Math.min(GRID_SIZE - 2, col)),
  };
}

export function executeNmapScan(
  attacker: PlayerState,
  defender: PlayerState,
  originRow: number,
  originCol: number,
  turn: number
): { nextAttacker: PlayerState; scan: NmapScanResult } {
  const origin = clampNmapOrigin(originRow, originCol);
  let detectedCells = 0;

  for (let dr = 0; dr <= 1; dr++) {
    for (let dc = 0; dc <= 1; dc++) {
      const r = origin.row + dr;
      const c = origin.col + dc;
      const asset = findAssetAtCell(defender.assets, r, c);
      // Un señuelo parece un servicio más: el escaneo también lo cuenta
      const decoy = defender.honeypot && !defender.honeypot.triggered && defender.honeypot.row === r && defender.honeypot.col === c;
      if ((asset && !asset.sunk) || decoy) {
        detectedCells += 1;
      }
    }
  }

  const scan: NmapScanResult = {
    id: `nmap-${turn}-${attacker.nmapScans.length}`,
    row: origin.row,
    col: origin.col,
    detectedCells,
    turn,
  };

  return {
    nextAttacker: {
      ...attacker,
      nmapScans: [...attacker.nmapScans, scan],
      stats: {
        ...attacker.stats,
        nmapUsed: true,
        nmapTargetsFound: attacker.stats.nmapTargetsFound + detectedCells,
      },
    },
    scan,
  };
}

export function deployFirewallZone(
  player: PlayerState,
  originRow: number,
  originCol: number
): PlayerState {
  if (player.stats.firewallUsed) return player;
  const origin = clampNmapOrigin(originRow, originCol);
  return {
    ...player,
    firewallZone: {
      row: origin.row,
      col: origin.col,
      remainingTurns: 2,
    },
    stats: {
      ...player.stats,
      firewallUsed: true,
    },
  };
}

export function deployHoneypot(
  player: PlayerState,
  row: number,
  col: number
): PlayerState | null {
  if (player.stats.honeypotUsed || !isInBounds(row, col)) return null;
  if (player.incomingShots[coordKey(row, col)]) return null;
  if (findAssetAtCell(player.assets, row, col)) return null;
  return {
    ...player,
    honeypot: {
      row,
      col,
      triggered: false,
    },
    stats: {
      ...player.stats,
      honeypotUsed: true,
    },
  };
}

export function activateIdsSensor(player: PlayerState): PlayerState {
  if (player.stats.idsUsed) return player;
  return {
    ...player,
    ids: {
      active: true,
      alertAssetId: null,
    },
    stats: {
      ...player.stats,
      idsUsed: true,
    },
  };
}

export function evaluateChallengeStatus(
  config: GameConfig,
  human: PlayerState,
  enemy: PlayerState
): 'ongoing' | 'won' | 'failed' {
  const challenge = getChallengeById(config.challengeId);
  if (!challenge) return 'ongoing';

  if (challenge.id === 'sql_hunter') {
    const sqlAsset = enemy.assets.find((a) => a.assetId === 'sql');
    if (sqlAsset?.sunk) return 'won';
    if (challenge.maxShots !== undefined && human.stats.shotsFired >= challenge.maxShots) {
      return 'failed';
    }
    return 'ongoing';
  }

  if (challenge.id === 'no_adjacency') {
    const allEnemySunk = enemy.assets.length > 0 && enemy.assets.every((a) => a.sunk);
    if (allEnemySunk) return 'won';
    if (challenge.maxShots !== undefined && human.stats.shotsFired >= challenge.maxShots) {
      return 'failed';
    }
    return 'ongoing';
  }

  if (challenge.id === 'salvo_apt') {
    const allEnemySunk = enemy.assets.length > 0 && enemy.assets.every((a) => a.sunk);
    const humanAlive = getAliveAssetsCount(human);
    const minAlive = challenge.minAliveAssets ?? 2;
    if (humanAlive < minAlive) return 'failed';
    if (allEnemySunk) return 'won';
    return 'ongoing';
  }

  return 'ongoing';
}

export function computeAccuracy(stats: PlayerStats): number {
  if (stats.shotsFired === 0) return 0;
  return Math.round((stats.hits / stats.shotsFired) * 100);
}

export function getOpponent(player: PlayerId): PlayerId {
  return player === 'p1' ? 'p2' : 'p1';
}

export function formatNmapRange(row: number, col: number): string {
  return `${formatCoord(row, col)}:${formatCoord(row + 1, col + 1)}`;
}

/** Pasa un turno completo del rival sobre la zona protegida */
export function tickFirewall(player: PlayerState): PlayerState {
  if (!player.firewallZone) return player;
  const remainingTurns = player.firewallZone.remainingTurns - 1;
  return { ...player, firewallZone: remainingTurns > 0 ? { ...player.firewallZone, remainingTurns } : null };
}

const PHASES = ['placement', 'handoff_placement', 'playing', 'turn_result', 'handoff_turn'];
const isPlayerId = (v: unknown): v is PlayerId => v === 'p1' || v === 'p2';

/** Comprueba que una partida guardada se puede abrir; una dañada se ignora en vez de dejar la pantalla en blanco */
export function isValidSave(s: GameState | null): s is GameState {
  try {
    if (!s || s.version !== 3 || !PHASES.includes(s.phase)) return false;
    const c = s.config;
    if (!['cpu', 'pvp'].includes(c.mode) || !['classic', 'salvo'].includes(c.fireVariant)) return false;
    if (!['script_kiddie', 'soc_analyst', 'apt_red_team'].includes(c.difficulty)) return false;
    if (c.challengeId && !getChallengeById(c.challengeId)) return false;
    if (!isPlayerId(s.activePlayer) || !isPlayerId(s.placementPlayer) || !Number.isInteger(s.turn)) return false;
    if (!Array.isArray(s.logs) || !Number.isInteger(s.nextLogId) || typeof s.lastOutcomes !== 'object') return false;
    const inCombat = s.phase !== 'placement' && s.phase !== 'handoff_placement';
    return (['p1', 'p2'] as const).every((id) => {
      const p = s.players[id];
      const cells = p.assets.flatMap((a) => getAssetCells(a.row, a.col, getAssetDefinition(a.assetId).size, a.orientation));
      return (
        p.id === id &&
        typeof p.label === 'string' &&
        (!inCombat || p.assets.length === NETWORK_ASSETS.length) &&
        p.assets.every((a) => a.size === getAssetDefinition(a.assetId).size && Number.isInteger(a.hits)) &&
        cells.every((x) => isInBounds(x.row, x.col)) &&
        new Set(cells.map((x) => coordKey(x.row, x.col))).size === cells.length &&
        Object.values(p.incomingShots).every((v) => ['miss', 'hit', 'sunk', 'decoy'].includes(v)) &&
        Array.isArray(p.nmapScans) &&
        typeof p.ids.active === 'boolean' &&
        Number.isInteger(p.stats.shotsFired)
      );
    });
  } catch {
    return false;
  }
}

/** Guarda la partida en curso; al terminar, la borra */
export function saveGame(state: GameState): void {
  try {
    if (state.phase === 'gameover') window.localStorage.removeItem(STORAGE_KEY_SAVE);
    else window.localStorage.setItem(STORAGE_KEY_SAVE, JSON.stringify(state));
  } catch {
    // Sin almacenamiento se puede jugar igual, solo que no se guarda
  }
}

export function loadGame(): GameState | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY_SAVE) ?? 'null') as GameState | null;
    return isValidSave(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
