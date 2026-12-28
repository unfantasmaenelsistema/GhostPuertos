import {
  coordKey,
  getAssetCells,
  getRemainingAssetSizes,
  getUnshotCells,
  isInBounds,
} from './rules';
import {
  AiDifficulty,
  CellState,
  Coordinate,
  GRID_SIZE,
  PlayerState,
} from './types';

function getActiveHits(incomingShots: Record<string, Exclude<CellState, 'empty'>>): Coordinate[] {
  const hits: Coordinate[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (incomingShots[coordKey(r, c)] === 'hit') {
        hits.push({ row: r, col: c });
      }
    }
  }
  return hits;
}

function getAdjacentSunkBuffer(
  incomingShots: Record<string, Exclude<CellState, 'empty'>>,
  allowAdjacent: boolean
): Set<string> {
  const blocked = new Set<string>();
  if (allowAdjacent) return blocked;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (incomingShots[coordKey(r, c)] === 'sunk') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (isInBounds(nr, nc)) {
              blocked.add(coordKey(nr, nc));
            }
          }
        }
      }
    }
  }
  return blocked;
}

function getOrthogonalCandidates(
  activeHits: Coordinate[],
  incomingShots: Record<string, Exclude<CellState, 'empty'>>,
  alreadyQueued: Set<string>
): { prioritized: Coordinate[]; fallback: Coordinate[] } {
  const prioritizedSet = new Set<string>();
  const fallbackSet = new Set<string>();
  const prioritized: Coordinate[] = [];
  const fallback: Coordinate[] = [];

  const pushUnique = (list: Coordinate[], seen: Set<string>, r: number, c: number) => {
    if (!isInBounds(r, c)) return;
    const key = coordKey(r, c);
    if (incomingShots[key] || alreadyQueued.has(key) || seen.has(key)) return;
    seen.add(key);
    list.push({ row: r, col: c });
  };

  // Detect aligned horizontal or vertical hit runs so we lock onto the ship axis
  const hitSet = new Set(activeHits.map((h) => coordKey(h.row, h.col)));
  for (const h of activeHits) {
    const hasHorizNeighbor =
      hitSet.has(coordKey(h.row, h.col - 1)) || hitSet.has(coordKey(h.row, h.col + 1));
    const hasVertNeighbor =
      hitSet.has(coordKey(h.row - 1, h.col)) || hitSet.has(coordKey(h.row + 1, h.col));

    if (hasHorizNeighbor) {
      pushUnique(prioritized, prioritizedSet, h.row, h.col - 1);
      pushUnique(prioritized, prioritizedSet, h.row, h.col + 1);
    }
    if (hasVertNeighbor) {
      pushUnique(prioritized, prioritizedSet, h.row - 1, h.col);
      pushUnique(prioritized, prioritizedSet, h.row + 1, h.col);
    }

    pushUnique(fallback, fallbackSet, h.row - 1, h.col);
    pushUnique(fallback, fallbackSet, h.row + 1, h.col);
    pushUnique(fallback, fallbackSet, h.row, h.col - 1);
    pushUnique(fallback, fallbackSet, h.row, h.col + 1);
  }

  return { prioritized, fallback };
}

/**
 * Computes a real-time probability density map across the 10x10 board based on
 * all remaining unsunk enemy asset sizes, known misses/sunk buffers, and active hits.
 */
export function computeProbabilityMap(
  defender: PlayerState,
  allowAdjacent: boolean,
  alreadyQueued: Set<string> = new Set()
): number[][] {
  const weights: number[][] = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => 0)
  );
  const incoming = defender.incomingShots;
  const remainingSizes = getRemainingAssetSizes(defender);
  const activeHits = getActiveHits(incoming);
  const sunkBuffer = getAdjacentSunkBuffer(incoming, allowAdjacent);

  for (const size of remainingSizes) {
    for (const orientation of ['H', 'V'] as const) {
      const maxRow = orientation === 'V' ? GRID_SIZE - size : GRID_SIZE - 1;
      const maxCol = orientation === 'H' ? GRID_SIZE - size : GRID_SIZE - 1;

      for (let r = 0; r <= maxRow; r++) {
        for (let c = 0; c <= maxCol; c++) {
          const cells = getAssetCells(r, c, size, orientation);
          let valid = true;
          let hitsCovered = 0;

          for (const cell of cells) {
            const key = coordKey(cell.row, cell.col);
            const state = incoming[key];
            if (state === 'miss' || state === 'sunk' || state === 'decoy') {
              valid = false;
              break;
            }
            if (!allowAdjacent && sunkBuffer.has(key)) {
              valid = false;
              break;
            }
            if (state === 'hit') {
              hitsCovered += 1;
            }
          }

          if (!valid) continue;

          // Strong boost for placements intersecting known unsunk hits
          const score =
            activeHits.length > 0
              ? hitsCovered > 0
                ? 12 * hitsCovered * hitsCovered
                : 0.25
              : 1;

          for (const cell of cells) {
            const key = coordKey(cell.row, cell.col);
            if (!incoming[key] && !alreadyQueued.has(key)) {
              weights[cell.row][cell.col] += score;
            }
          }
        }
      }
    }
  }

  // Zero out already-shot or queued coordinates
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const key = coordKey(r, c);
      if (incoming[key] || alreadyQueued.has(key)) {
        weights[r][c] = 0;
      }
    }
  }

  return weights;
}

function pickRandom<T>(items: T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

/**
 * Selects `count` distinct unshot coordinates for the CPU turn according to difficulty.
 */
export function selectAiShots(
  difficulty: AiDifficulty,
  defender: PlayerState,
  count: number,
  allowAdjacent: boolean,
  rng: () => number = Math.random
): Coordinate[] {
  const unshotAll = getUnshotCells(defender);
  const targetCount = Math.min(count, unshotAll.length);
  if (targetCount <= 0) return [];

  const chosen: Coordinate[] = [];
  const chosenSet = new Set<string>();
  const incoming = defender.incomingShots;

  const commit = (coord: Coordinate) => {
    const key = coordKey(coord.row, coord.col);
    if (!chosenSet.has(key) && !incoming[key]) {
      chosen.push(coord);
      chosenSet.add(key);
    }
  };

  if (difficulty === 'script_kiddie') {
    const pool = [...unshotAll];
    while (chosen.length < targetCount && pool.length > 0) {
      const idx = Math.floor(rng() * pool.length);
      const [picked] = pool.splice(idx, 1);
      commit(picked);
    }
    return chosen;
  }

  const activeHits = getActiveHits(incoming);
  const sunkBuffer = getAdjacentSunkBuffer(incoming, allowAdjacent);

  if (difficulty === 'soc_analyst') {
    // 1) Target mode: follow detected axis first, then orthogonal neighbors
    if (activeHits.length > 0) {
      const { prioritized, fallback } = getOrthogonalCandidates(activeHits, incoming, chosenSet);
      for (const c of prioritized) {
        if (chosen.length >= targetCount) break;
        commit(c);
      }
      for (const c of fallback) {
        if (chosen.length >= targetCount) break;
        commit(c);
      }
    }

    // 2) Hunt mode: checkerboard parity pattern (skipping non-adjacent sunk buffers)
    if (chosen.length < targetCount) {
      const minAliveSize = Math.min(...getRemainingAssetSizes(defender), 2);
      const parityStep = minAliveSize >= 2 ? 2 : 1;

      const parityPool = unshotAll.filter((c) => {
        const key = coordKey(c.row, c.col);
        if (chosenSet.has(key)) return false;
        if (!allowAdjacent && sunkBuffer.has(key)) return false;
        return (c.row + c.col) % parityStep === 0;
      });

      while (chosen.length < targetCount && parityPool.length > 0) {
        const idx = Math.floor(rng() * parityPool.length);
        const [picked] = parityPool.splice(idx, 1);
        commit(picked);
      }
    }

    // 3) Fallback to any remaining valid unshot cell
    if (chosen.length < targetCount) {
      const rest = unshotAll.filter((c) => !chosenSet.has(coordKey(c.row, c.col)));
      while (chosen.length < targetCount && rest.length > 0) {
        const idx = Math.floor(rng() * rest.length);
        const [picked] = rest.splice(idx, 1);
        commit(picked);
      }
    }

    return chosen;
  }

  // APT / Red Team: real-time probability density map + hunt/target axis priority
  while (chosen.length < targetCount) {
    const weights = computeProbabilityMap(defender, allowAdjacent, chosenSet);
    let maxWeight = -1;
    let bestCells: Coordinate[] = [];

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const key = coordKey(r, c);
        if (incoming[key] || chosenSet.has(key)) continue;
        const w = weights[r][c];
        if (w > maxWeight) {
          maxWeight = w;
          bestCells = [{ row: r, col: c }];
        } else if (w === maxWeight) {
          bestCells.push({ row: r, col: c });
        }
      }
    }

    if (bestCells.length === 0) break;

    // Tie-break slightly preferring orthogonal axis extension when active hits exist
    if (activeHits.length > 0) {
      const { prioritized } = getOrthogonalCandidates(activeHits, incoming, chosenSet);
      const axisMatches = bestCells.filter((bc) =>
        prioritized.some((p) => p.row === bc.row && p.col === bc.col)
      );
      if (axisMatches.length > 0) {
        commit(pickRandom(axisMatches, rng));
        continue;
      }
    }

    commit(pickRandom(bestCells, rng));
  }

  return chosen;
}
