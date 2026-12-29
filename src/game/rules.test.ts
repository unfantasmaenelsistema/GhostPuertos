import { test } from 'bun:test';
import assert from 'node:assert/strict';
import {
  activateIdsSensor,
  canPlaceAsset,
  computeAccuracy,
  coordKey,
  createPlayerState,
  deployFirewallZone,
  deployHoneypot,
  evaluateChallengeStatus,
  executeNmapScan,
  formatCoord,
  generateRandomFleet,
  getAliveAssetsCount,
  getPlacedAssetCells,
  getShotsAllowedForTurn,
  isValidSave,
  resolveShots,
  tickFirewall,
} from './rules';
import { confirmHandoff, confirmPlacement, cpuAct, createMatch, endTurn, fire, isCpuTurn, placeFirewall, placeHoneypot, scanWithNmap, setFleet, visibleLogs } from './match';
import { computeProbabilityMap, selectAiShots } from './ai';
import { computeAfterActionReport } from './education';
import { DEFAULT_CONFIG, GameConfig, GameState, NETWORK_ASSETS, PlacedAsset, TOTAL_ASSET_CELLS } from './types';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('official 5 network assets sum to 17 cells', () => {
  assert.equal(NETWORK_ASSETS.length, 5);
  assert.equal(TOTAL_ASSET_CELLS, 17);
  assert.deepEqual(
    NETWORK_ASSETS.map((a) => a.size),
    [5, 4, 3, 3, 2]
  );
});

test('formatCoord produces A1..J10 labels', () => {
  assert.equal(formatCoord(0, 0), 'A1');
  assert.equal(formatCoord(4, 6), 'E7');
  assert.equal(formatCoord(9, 9), 'J10');
});

test('placement respects bounds, overlaps, and allowAdjacent toggle', () => {
  const fleet = [
    {
      assetId: 'ssh' as const,
      row: 2,
      col: 2,
      orientation: 'H' as const,
      size: 2,
      hits: 0,
      sunk: false,
    },
  ];

  assert.equal(canPlaceAsset(fleet, 'datacenter', 0, 7, 'H', true), false);
  assert.equal(canPlaceAsset(fleet, 'firewall', 2, 2, 'V', true), false);
  assert.equal(canPlaceAsset(fleet, 'firewall', 3, 4, 'H', false), false);
  assert.equal(canPlaceAsset(fleet, 'firewall', 3, 4, 'H', true), true);
  assert.equal(canPlaceAsset(fleet, 'firewall', 4, 2, 'H', false), true);
});

test('generateRandomFleet places all 5 valid assets respecting adjacency', () => {
  const rng = createSeededRng(42);
  const fleet = generateRandomFleet(false, rng);
  assert.equal(fleet.length, 5);

  const occupied = new Set<string>();
  for (const asset of fleet) {
    assert.equal(
      canPlaceAsset(fleet, asset.assetId, asset.row, asset.col, asset.orientation, false),
      true
    );
    for (const c of getPlacedAssetCells(asset)) {
      const k = coordKey(c.row, c.col);
      assert.equal(occupied.has(k), false);
      occupied.add(k);
    }
  }
  assert.equal(occupied.size, 17);
});

test('resolveShots tracks hits, sunk status, streaks, and victory condition', () => {
  const p1 = createPlayerState('p1', 'Tú', generateRandomFleet(false, createSeededRng(1)));
  const p2 = createPlayerState('p2', 'CPU', [
    {
      assetId: 'ssh' as const,
      row: 4,
      col: 6,
      orientation: 'H' as const,
      size: 2,
      hits: 0,
      sunk: false,
    },
  ]);

  const r1 = resolveShots(p1, p2, [{ row: 0, col: 0 }]);
  assert.equal(r1.outcomes[0].result, 'miss');
  assert.equal(r1.anyHit, false);

  const r2 = resolveShots(r1.nextAttacker, r1.nextDefender, [{ row: 4, col: 6 }]);
  assert.equal(r2.outcomes[0].result, 'hit');
  assert.equal(r2.anyHit, true);

  const r3 = resolveShots(r2.nextAttacker, r2.nextDefender, [{ row: 4, col: 7 }]);
  assert.equal(r3.outcomes[0].result, 'sunk');
  assert.equal(r3.outcomes[0].assetName, 'Bastión SSH');
  assert.equal(r3.allDefeated, true);
  assert.equal(r3.nextAttacker.stats.bestStreak, 2);
  assert.equal(computeAccuracy(r3.nextAttacker.stats), 67);
});

test('salvo shot count matches surviving attacker assets', () => {
  const attacker = createPlayerState('p1', 'Tú', generateRandomFleet(false, createSeededRng(7)));
  const defender = createPlayerState('p2', 'CPU', generateRandomFleet(false, createSeededRng(9)));
  const salvoConfig = { ...DEFAULT_CONFIG, fireVariant: 'salvo' as const };
  assert.equal(getShotsAllowedForTurn(salvoConfig, attacker, defender), 5);
  attacker.assets[0].sunk = true;
  attacker.assets[1].sunk = true;
  assert.equal(getAliveAssetsCount(attacker), 3);
  assert.equal(getShotsAllowedForTurn(salvoConfig, attacker, defender), 3);
});

test('executeNmapScan counts intact enemy cells in 2x2 area without dealing damage', () => {
  const p1 = createPlayerState('p1', 'Tú', generateRandomFleet(false, createSeededRng(3)));
  const p2 = createPlayerState('p2', 'CPU', [
    {
      assetId: 'ssh' as const,
      row: 2,
      col: 2,
      orientation: 'H' as const,
      size: 2,
      hits: 0,
      sunk: false,
    },
  ]);

  const { nextAttacker, scan } = executeNmapScan(p1, p2, 2, 2, 1);
  assert.equal(scan.detectedCells, 2);
  assert.equal(nextAttacker.stats.nmapUsed, true);
  assert.equal(nextAttacker.stats.nmapTargetsFound, 2);
  assert.equal(Object.keys(p2.incomingShots).length, 0);
});

test('Honeypot intercepts enemy shot as decoy and rejects placement on own assets', () => {
  const attacker = createPlayerState('p2', 'CPU', []);
  const defender = createPlayerState('p1', 'Tú', [
    {
      assetId: 'ssh' as const,
      row: 0,
      col: 0,
      orientation: 'H' as const,
      size: 2,
      hits: 0,
      sunk: false,
    },
  ]);

  assert.equal(deployHoneypot(defender, 0, 0), null);
  const trapped = deployHoneypot(defender, 5, 5);
  assert.ok(trapped);

  const r = resolveShots(attacker, trapped, [{ row: 5, col: 5 }]);
  assert.equal(r.outcomes[0].result, 'decoy');
  assert.equal(r.anyHit, false);
  assert.equal(r.nextDefender.incomingShots[coordKey(5, 5)], 'decoy');
  assert.equal(r.nextDefender.stats.decoysTriggeredByEnemy, 1);
});

test('IDS triggers early-warning alert when miss lands adjacent to intact asset', () => {
  const attacker = createPlayerState('p2', 'CPU', []);
  let defender = createPlayerState('p1', 'Tú', [
    {
      assetId: 'sql' as const,
      row: 3,
      col: 3,
      orientation: 'H' as const,
      size: 4,
      hits: 0,
      sunk: false,
    },
  ]);
  defender = activateIdsSensor(defender);

  const r = resolveShots(attacker, defender, [{ row: 2, col: 3 }]);
  assert.equal(r.outcomes[0].result, 'miss');
  assert.equal(r.outcomes[0].idsAlertAsset?.assetId, 'sql');
  assert.equal(r.nextDefender.stats.idsAlerts, 1);
});

test('Guided challenge evaluator and After-Action Report produce accurate output', () => {
  const cfg = { ...DEFAULT_CONFIG, challengeId: 'sql_hunter' as const };
  const human = createPlayerState('p1', 'Tú', generateRandomFleet(false, createSeededRng(1)));
  const enemy = createPlayerState('p2', 'CPU', [
    {
      assetId: 'sql' as const,
      row: 1,
      col: 1,
      orientation: 'H' as const,
      size: 4,
      hits: 4,
      sunk: true,
    },
  ]);
  human.stats.shotsFired = 10;
  human.stats.hits = 4;
  human.stats.misses = 6;
  human.stats.sunkAssets = 1;

  assert.equal(evaluateChallengeStatus(cfg, human, enemy), 'won');

  const report = computeAfterActionReport({
    config: cfg,
    winner: 'p1',
    turn: 10,
    players: { p1: human, p2: enemy },
    playerId: 'p1',
  });
  assert.ok(report.markdown.includes('# Informe de la partida'));
  assert.ok(report.savedVsRandomPct! > 0);
});

test('AI target mode locks onto hit axis and APT computes non-zero probability weights', () => {
  const rng = createSeededRng(101);
  const defender = createPlayerState('p1', 'Tú', [
    {
      assetId: 'sql' as const,
      row: 5,
      col: 3,
      orientation: 'H' as const,
      size: 4,
      hits: 2,
      sunk: false,
    },
  ]);
  defender.incomingShots[coordKey(5, 3)] = 'hit';
  defender.incomingShots[coordKey(5, 4)] = 'hit';

  const socPick = selectAiShots('soc_analyst', defender, 1, false, rng);
  assert.equal(socPick.length, 1);
  assert.equal(socPick[0].row, 5);
  assert.ok(socPick[0].col === 2 || socPick[0].col === 5);

  const weights = computeProbabilityMap(defender, false);
  assert.ok(weights[5][5] > weights[0][0]);
  assert.ok(weights[5][2] > weights[0][0]);

  const aptPick = selectAiShots('apt_red_team', defender, 1, false, rng);
  assert.equal(aptPick[0].row, 5);
  assert.ok(aptPick[0].col === 2 || aptPick[0].col === 5);
});

const FLEET: PlacedAsset[] = NETWORK_ASSETS.map((a, i) => ({ assetId: a.id, row: i * 2, col: 0, orientation: 'H', size: a.size, hits: 0, sunk: false }));

function started(patch: Partial<GameConfig> = {}): GameState {
  let s = createMatch({ ...DEFAULT_CONFIG, ...patch }, createSeededRng(5));
  s = confirmPlacement(setFleet(s, FLEET));
  if (s.config.mode === 'pvp') s = confirmHandoff(confirmPlacement(setFleet(confirmHandoff(s), FLEET)));
  return s;
}

test('una red incompleta no puede empezar', () => {
  const s = setFleet(createMatch(DEFAULT_CONFIG), FLEET.slice(0, 4));
  assert.equal(confirmPlacement(s), s);
});

test('acertar repite turno y fallar lo pasa', () => {
  const s = started({ mode: 'pvp' });
  assert.equal(s.phase, 'playing');
  const hit = fire(s, [{ row: 0, col: 0 }]);
  assert.equal(hit.phase, 'playing');
  assert.equal(hit.activePlayer, 'p1');
  const miss = fire(hit, [{ row: 9, col: 9 }]);
  assert.equal(miss.phase, 'turn_result');
  assert.equal(miss.activePlayer, 'p1');
  const next = endTurn(miss);
  assert.equal(next.phase, 'handoff_turn');
  assert.equal(next.activePlayer, 'p2');
});

test('no se dispara dos veces a la misma casilla ni fuera de turno', () => {
  const hit = fire(started({ mode: 'pvp' }), [{ row: 0, col: 0 }]);
  assert.equal(fire(hit, [{ row: 0, col: 0 }]), hit);
  const miss = fire(hit, [{ row: 9, col: 9 }]);
  assert.equal(fire(miss, [{ row: 9, col: 8 }]), miss);
});

test('el cortafuegos dura dos turnos del rival aunque repita por acertar', () => {
  let s = placeFirewall(started({ mode: 'pvp' }), 0, 0);
  s = confirmHandoff(endTurn(fire(s, [{ row: 9, col: 9 }])));
  s = fire(s, [{ row: 2, col: 0 }]);
  s = fire(s, [{ row: 2, col: 1 }]);
  assert.equal(s.players.p1.firewallZone?.remainingTurns, 2);
  s = fire(s, [{ row: 0, col: 0 }]);
  assert.equal(s.lastOutcomes.p2?.[0].result, 'blocked');
  assert.equal(s.players.p1.incomingShots[coordKey(0, 0)], undefined);
  s = endTurn(s);
  assert.equal(s.players.p1.firewallZone?.remainingTurns, 1);
  assert.equal(tickFirewall(s.players.p1).firewallZone, null);
});

test('el registro no enseña al rival tus defensas ni tus escaneos', () => {
  let s = placeHoneypot(started({ mode: 'pvp' }), 9, 9);
  s = placeFirewall(s, 0, 0);
  s = scanWithNmap(s, 0, 0);
  const secret = (l: { text: string }) => /señuelo|cortafuegos|Nmap/.test(l.text);
  assert.equal(visibleLogs(s, 'p1').filter(secret).length, 3);
  assert.equal(visibleLogs(s, 'p2').filter(secret).length, 0);
});

test('un señuelo sin descubrir cuenta en el escaneo', () => {
  const rival = deployHoneypot(createPlayerState('p2', 'B', FLEET), 9, 9)!;
  assert.equal(executeNmapScan(createPlayerState('p1', 'A', FLEET), rival, 8, 8, 1).scan.detectedCells, 1);
});

test('una partida guardada se valida antes de abrirla', () => {
  const s = started();
  assert.equal(isValidSave(JSON.parse(JSON.stringify(s))), true);
  for (const harm of [
    (x: any) => delete x.players.p1.assets,
    (x: any) => (x.phase = 'otra'),
    (x: any) => (x.players.p2.assets[0].row = 40),
    (x: any) => (x.players.p1.incomingShots['0,0'] = 'raro'),
    (x: any) => (x.config.difficulty = 'nada'),
    (x: any) => (x.players.p1.assets[1] = { ...x.players.p1.assets[0], assetId: 'sql', size: 4 }),
  ]) {
    const copy = JSON.parse(JSON.stringify(s));
    harm(copy);
    assert.equal(isValidSave(copy), false);
  }
  assert.equal(isValidSave(null), false);
});

test('todas las partidas contra la CPU terminan, en cualquier nivel y modo', () => {
  const rng = createSeededRng(77);
  for (const difficulty of ['script_kiddie', 'soc_analyst', 'apt_red_team'] as const)
    for (const fireVariant of ['classic', 'salvo'] as const)
      for (const allowAdjacent of [false, true])
        for (let i = 0; i < 12; i++) {
          let s = confirmPlacement(setFleet(createMatch({ ...DEFAULT_CONFIG, difficulty, fireVariant, allowAdjacent }, rng), generateRandomFleet(allowAdjacent, rng)));
          let steps = 0;
          while (s.phase !== 'gameover') {
            const before = s;
            s = isCpuTurn(s) ? cpuAct(s, rng) : fire(s, selectAiShots('soc_analyst', s.players.p2, getShotsAllowedForTurn(s.config, s.players.p1, s.players.p2), allowAdjacent, rng));
            assert.notEqual(s, before);
            assert.ok(++steps < 250);
          }
        }
});
