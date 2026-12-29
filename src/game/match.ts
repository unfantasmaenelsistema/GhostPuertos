import { selectAiShots } from './ai';
import { buildRealCliCommand, CliKind, getChallengeById } from './education';
import {
  activateIdsSensor,
  coordKey,
  createPlayerState,
  deployFirewallZone,
  deployHoneypot,
  evaluateChallengeStatus,
  executeNmapScan,
  formatCoord,
  formatNmapRange,
  generateRandomFleet,
  getOpponent,
  getShotsAllowedForTurn,
  isInBounds,
  resolveShots,
  tickFirewall,
} from './rules';
import { AI_DIFFICULTY_META, ChallengeOutcome, ConsoleLogEntry, Coordinate, GameConfig, GameState, LogEntryKind, NETWORK_ASSETS, PlacedAsset, PlayerId } from './types';

/**
 * Reglas de la partida como funciones puras: reciben un estado y devuelven el siguiente.
 * Si una acción no está permitida, devuelven el mismo estado.
 */

const MAX_LOGS = 250;

interface LogInput {
  actor: string;
  text: string;
  kind: LogEntryKind;
  command?: string;
  visibleTo?: PlayerId;
}

function addLogs(state: GameState, entries: LogInput[]): GameState {
  const logs = entries.map((e, i): ConsoleLogEntry => ({ ...e, id: state.nextLogId + i, turn: state.turn }));
  return { ...state, logs: [...state.logs, ...logs].slice(-MAX_LOGS), nextLogId: state.nextLogId + logs.length };
}

export function createMatch(config: GameConfig, rng: () => number = Math.random): GameState {
  const cpu = config.mode === 'cpu';
  return {
    version: 3,
    config,
    phase: 'placement',
    turn: 1,
    activePlayer: 'p1',
    placementPlayer: 'p1',
    players: {
      p1: createPlayerState('p1', cpu ? 'Tú' : 'Jugador 1'),
      p2: createPlayerState('p2', cpu ? 'CPU' : 'Jugador 2', cpu ? generateRandomFleet(config.allowAdjacent, rng) : []),
    },
    logs: [],
    nextLogId: 1,
    winner: null,
    challengeOutcome: null,
    lastOutcomes: {},
  };
}

export const isCpuTurn = (s: GameState): boolean => s.config.mode === 'cpu' && s.phase === 'playing' && s.activePlayer === 'p2';

/** Lo que puede leer quien está delante de la pantalla; al terminar, todo */
export function visibleLogs(state: GameState, viewer: PlayerId): ConsoleLogEntry[] {
  return state.phase === 'gameover' ? state.logs : state.logs.filter((l) => !l.visibleTo || l.visibleTo === viewer);
}

export function setFleet(state: GameState, assets: PlacedAsset[]): GameState {
  if (state.phase !== 'placement') return state;
  const id = state.placementPlayer;
  return { ...state, players: { ...state.players, [id]: { ...state.players[id], assets } } };
}

export function confirmPlacement(state: GameState): GameState {
  if (state.phase !== 'placement' || state.players[state.placementPlayer].assets.length !== NETWORK_ASSETS.length) return state;
  const pvp = state.config.mode === 'pvp';
  if (pvp && state.placementPlayer === 'p1') return { ...state, phase: 'handoff_placement', placementPlayer: 'p2' };
  const challenge = getChallengeById(state.config.challengeId);
  const text = challenge
    ? `Desafío: ${challenge.description}`
    : pvp
      ? 'Las dos redes están listas.'
      : `Red lista contra la CPU, nivel ${AI_DIFFICULTY_META[state.config.difficulty].shortLabel.toLowerCase()}.`;
  return addLogs({ ...state, phase: pvp ? 'handoff_turn' : 'playing', activePlayer: 'p1' }, [{ actor: 'Sistema', text, kind: 'turn', command: buildRealCliCommand('start') }]);
}

export function confirmHandoff(state: GameState): GameState {
  if (state.phase === 'handoff_placement') return { ...state, phase: 'placement' };
  if (state.phase === 'handoff_turn') return { ...state, phase: 'playing' };
  return state;
}

function finish(state: GameState, winner: PlayerId, challengeOutcome: ChallengeOutcome | null): GameState {
  const text = challengeOutcome === 'won' ? 'Desafío superado.' : challengeOutcome === 'failed' ? 'Desafío no superado.' : 'Han caído los 5 activos de una red. Fin de la partida.';
  return addLogs({ ...state, phase: 'gameover', winner, challengeOutcome }, [{ actor: 'Sistema', text, kind: 'turn' }]);
}

/** Pasa el turno: gasta un turno del cortafuegos rival y retira el aviso del IDS ya visto */
function passTurn(state: GameState): GameState {
  const me = state.activePlayer;
  const rival = getOpponent(me);
  return {
    ...state,
    players: {
      ...state.players,
      [me]: { ...state.players[me], ids: { ...state.players[me].ids, alertAssetId: null } },
      [rival]: tickFirewall(state.players[rival]),
    },
    activePlayer: rival,
    turn: rival === 'p1' ? state.turn + 1 : state.turn,
    phase: state.config.mode === 'pvp' ? 'handoff_turn' : 'playing',
  };
}

export function endTurn(state: GameState): GameState {
  return state.phase === 'turn_result' ? passTurn(state) : state;
}

export function fire(state: GameState, requested: Coordinate[]): GameState {
  if (state.phase !== 'playing') return state;
  const me = state.activePlayer;
  const rival = getOpponent(me);
  const attacker = state.players[me];
  const defender = state.players[rival];
  const seen = new Set<string>();
  const targets = requested
    .filter((t) => {
      const key = coordKey(t.row, t.col);
      const ok = isInBounds(t.row, t.col) && !defender.incomingShots[key] && !seen.has(key);
      seen.add(key);
      return ok;
    })
    .slice(0, getShotsAllowedForTurn(state.config, attacker, defender));
  if (targets.length === 0) return state;

  const res = resolveShots(attacker, defender, targets);
  const entries: LogInput[] = [];
  for (const o of res.outcomes) {
    const cli = (kind: CliKind) => buildRealCliCommand(kind, o.coordLabel, o.portLabel);
    const line = (text: string, kind: LogEntryKind, cmd: CliKind) => entries.push({ actor: attacker.label, text: `${o.coordLabel}: ${text}`, kind, command: cli(cmd) });
    if (o.result === 'blocked') line('bloqueado por el cortafuegos', 'defense', 'blocked');
    else if (o.result === 'decoy') line('era un señuelo', 'alert', 'decoy');
    else if (o.result === 'hit') line(`impacto, puerto ${o.portLabel!.split('/')[0]} abierto`, 'hit', 'hit');
    else if (o.result === 'sunk') line(`${o.assetName} fuera de servicio`, 'sunk', 'sunk');
    else line('sin respuesta', 'miss', 'miss');
    if (o.idsAlertAsset) entries.push({ actor: 'IDS', text: `sonda en ${o.coordLabel}, junto a tu ${o.idsAlertAsset.assetName}`, kind: 'alert', command: cli('ids_alert'), visibleTo: rival });
  }

  const next = addLogs(
    {
      ...state,
      players: { ...state.players, [me]: res.nextAttacker, [rival]: res.nextDefender },
      lastOutcomes: { ...state.lastOutcomes, [me]: res.outcomes },
    },
    entries
  );

  if (state.config.challengeId) {
    const status = evaluateChallengeStatus(state.config, next.players.p1, next.players.p2);
    if (status !== 'ongoing') return finish(next, status === 'won' ? 'p1' : 'p2', status);
  }
  if (res.allDefeated) return finish(next, me, state.config.challengeId ? 'failed' : null);
  if (state.config.fireVariant === 'classic' && state.config.extraTurnOnHit && res.anyHit) return next;
  return state.config.mode === 'pvp' ? { ...next, phase: 'turn_result' } : passTurn(next);
}

export function cpuAct(state: GameState, rng: () => number = Math.random): GameState {
  if (!isCpuTurn(state)) return state;
  const { config, players } = state;
  return fire(state, selectAiShots(config.difficulty, players.p1, getShotsAllowedForTurn(config, players.p2, players.p1), config.allowAdjacent, rng));
}

const canUseTools = (s: GameState) => s.phase === 'playing' && !isCpuTurn(s);

export function scanWithNmap(state: GameState, row: number, col: number): GameState {
  const me = state.players[state.activePlayer];
  if (!canUseTools(state) || !state.config.enableNmap || me.stats.nmapUsed) return state;
  const { nextAttacker, scan } = executeNmapScan(me, state.players[getOpponent(me.id)], row, col, state.turn);
  const found = scan.detectedCells === 0 ? 'nada' : `${scan.detectedCells} ${scan.detectedCells === 1 ? 'casilla ocupada' : 'casillas ocupadas'}`;
  return addLogs({ ...state, players: { ...state.players, [me.id]: nextAttacker } }, [
    { actor: me.label, text: `Nmap en ${formatNmapRange(scan.row, scan.col)}: ${found}`, kind: 'nmap', command: buildRealCliCommand('nmap', formatCoord(scan.row, scan.col)), visibleTo: me.id },
  ]);
}

export function placeHoneypot(state: GameState, row: number, col: number): GameState {
  const me = state.players[state.activePlayer];
  if (!canUseTools(state) || !state.config.enableSocTools) return state;
  const updated = deployHoneypot(me, row, col);
  if (!updated) return state;
  return addLogs({ ...state, players: { ...state.players, [me.id]: updated } }, [
    { actor: me.label, text: `señuelo colocado en ${formatCoord(row, col)}`, kind: 'defense', command: buildRealCliCommand('honeypot'), visibleTo: me.id },
  ]);
}

export function placeFirewall(state: GameState, row: number, col: number): GameState {
  const me = state.players[state.activePlayer];
  if (!canUseTools(state) || !state.config.enableSocTools || me.stats.firewallUsed) return state;
  const updated = deployFirewallZone(me, row, col);
  return addLogs({ ...state, players: { ...state.players, [me.id]: updated } }, [
    { actor: me.label, text: `cortafuegos en ${formatNmapRange(updated.firewallZone!.row, updated.firewallZone!.col)} durante 2 turnos`, kind: 'defense', command: buildRealCliCommand('firewall'), visibleTo: me.id },
  ]);
}

export function switchOnIds(state: GameState): GameState {
  const me = state.players[state.activePlayer];
  if (!canUseTools(state) || !state.config.enableSocTools || me.stats.idsUsed) return state;
  return addLogs({ ...state, players: { ...state.players, [me.id]: activateIdsSensor(me) } }, [
    { actor: me.label, text: 'IDS activado', kind: 'defense', command: buildRealCliCommand('ids'), visibleTo: me.id },
  ]);
}
