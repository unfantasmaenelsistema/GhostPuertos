import test from 'node:test';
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
  resolveShots,
} from './rules';
import { computeProbabilityMap, selectAiShots } from './ai';
import { computeAfterActionReport } from './education';
import { DEFAULT_CONFIG, NETWORK_ASSETS, TOTAL_ASSET_CELLS } from './types';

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

test('Firewall ACL blocks incoming shot for 2 turns without damaging asset', () => {
  const attacker = createPlayerState('p2', 'CPU', []);
  let defender = createPlayerState('p1', 'Tú', [
    {
      assetId: 'ssh' as const,
      row: 4,
      col: 4,
      orientation: 'H' as const,
      size: 2,
      hits: 0,
      sunk: false,
    },
  ]);
  defender = deployFirewallZone(defender, 4, 4);
  assert.equal(defender.firewallZone?.remainingTurns, 2);

  const r1 = resolveShots(attacker, defender, [{ row: 4, col: 4 }]);
  assert.equal(r1.outcomes[0].result, 'blocked');
  assert.equal(r1.nextDefender.assets[0].hits, 0);
  assert.equal(r1.nextDefender.stats.blockedByFirewall, 1);
  assert.equal(r1.nextDefender.firewallZone?.remainingTurns, 1);

  const r2 = resolveShots(r1.nextAttacker, r1.nextDefender, [{ row: 4, col: 5 }]);
  assert.equal(r2.outcomes[0].result, 'blocked');
  assert.equal(r2.nextDefender.firewallZone, null);

  // After expiry, shot connects normally
  const r3 = resolveShots(r2.nextAttacker, r2.nextDefender, [{ row: 4, col: 4 }]);
  assert.equal(r3.outcomes[0].result, 'hit');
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
  });
  assert.ok(report.markdown.includes('Informe Post-Incidente'));
  assert.ok(report.efficiencyVsRandomPct > 0);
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
