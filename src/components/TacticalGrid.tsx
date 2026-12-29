import React, { useMemo, useState } from 'react';
import {
  canPlaceAsset,
  clampNmapOrigin,
  coordKey,
  findAssetAtCell,
  formatCoord,
  getAssetCells,
  getAssetDefinition,
} from '../game/rules';
import {
  AssetId,
  CellState,
  COL_LABELS,
  Coordinate,
  DecoyTrap,
  FirewallZone,
  GRID_SIZE,
  NmapScanResult,
  Orientation,
  PlacedAsset,
  ROW_LABELS,
} from '../game/types';
import { NetworkAssetSvg, SunkIcon } from './NetworkAssetSvg';

interface TacticalGridProps {
  title: string;
  subtitle: string;
  variant: 'own' | 'target';
  assets: PlacedAsset[];
  incomingShots: Record<string, Exclude<CellState, 'empty'>>;
  revealAllAssets?: boolean;
  interactive?: boolean;
  shakeActive?: boolean;
  lastShots?: Coordinate[];
  placementMode?: boolean;
  selectedAssetId?: AssetId | null;
  orientation?: Orientation;
  allowAdjacent?: boolean;
  onPlaceAsset?: (assetId: AssetId, row: number, col: number, orientation?: Orientation) => void;
  onRotatePlacedAsset?: (assetId: AssetId) => void;
  onPickUpPlacedAsset?: (assetId: AssetId) => void;
  /** Activo que se arrastra con el ratón y casilla de origen sobre la que está */
  drag?: { assetId: AssetId; cell: Coordinate | null } | null;
  onDragStartAsset?: (assetId: AssetId, grab: number, e: React.PointerEvent) => void;
  onToggleOrientation?: () => void;
  honeypotMode?: boolean;
  firewallMode?: boolean;
  honeypot?: DecoyTrap | null;
  firewallZone?: FirewallZone | null;
  idsAlertAssetId?: AssetId | null;
  onDeployHoneypot?: (row: number, col: number) => void;
  onDeployFirewall?: (row: number, col: number) => void;
  nmapMode?: boolean;
  nmapScans?: NmapScanResult[];
  salvoTargets?: Coordinate[];
  showHeatmap?: boolean;
  heatmapWeights?: number[][] | null;
  onCellClick?: (row: number, col: number) => void;
  onNmapScan?: (row: number, col: number) => void;
}

export const TacticalGrid: React.FC<TacticalGridProps> = ({
  title,
  subtitle,
  variant,
  assets,
  incomingShots,
  revealAllAssets = false,
  interactive = false,
  shakeActive = false,
  lastShots = [],
  placementMode = false,
  selectedAssetId = null,
  orientation = 'H',
  allowAdjacent = false,
  onPlaceAsset,
  onRotatePlacedAsset,
  onPickUpPlacedAsset,
  drag = null,
  onDragStartAsset,
  onToggleOrientation,
  honeypotMode = false,
  firewallMode = false,
  honeypot = null,
  firewallZone = null,
  idsAlertAssetId = null,
  onDeployHoneypot,
  onDeployFirewall,
  nmapMode = false,
  nmapScans = [],
  salvoTargets = [],
  showHeatmap = false,
  heatmapWeights = null,
  onCellClick,
  onNmapScan,
}) => {
  const [pointerCell, setHoverCell] = useState<Coordinate | null>(null);
  // Una sola casilla entra en el orden del tabulador; por dentro se mueve con las flechas
  const [cursor, setCursor] = useState<Coordinate>({ row: 0, col: 0 });
  const hoverCell = drag ? drag.cell : pointerCell;
  const activePlacementId = drag?.assetId ?? selectedAssetId;
  const lastShotSet = useMemo(() => new Set(lastShots.map((s) => coordKey(s.row, s.col))), [lastShots]);

  const previewInfo = useMemo(() => {
    if (!placementMode || !activePlacementId || !hoverCell) return null;
    const def = getAssetDefinition(activePlacementId);
    const cells = getAssetCells(hoverCell.row, hoverCell.col, def.size, orientation);
    const valid = canPlaceAsset(
      assets,
      activePlacementId,
      hoverCell.row,
      hoverCell.col,
      orientation,
      allowAdjacent
    );
    const cellSet = new Set(cells.map((c) => coordKey(c.row, c.col)));
    return { cells, cellSet, valid };
  }, [placementMode, activePlacementId, hoverCell, orientation, assets, allowAdjacent]);

  const nmapHoverOrigin = useMemo(() => {
    if (!nmapMode || !hoverCell || variant !== 'target') return null;
    return clampNmapOrigin(hoverCell.row, hoverCell.col);
  }, [nmapMode, hoverCell, variant]);

  const firewallHoverOrigin = useMemo(() => {
    if (!firewallMode || !hoverCell || variant !== 'own') return null;
    return clampNmapOrigin(hoverCell.row, hoverCell.col);
  }, [firewallMode, hoverCell, variant]);

  const maxHeatmapWeight = useMemo(() => {
    if (!showHeatmap || !heatmapWeights) return 0;
    let max = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (heatmapWeights[r][c] > max) max = heatmapWeights[r][c];
      }
    }
    return max;
  }, [showHeatmap, heatmapWeights]);

  const salvoSet = useMemo(() => {
    return new Set(salvoTargets.map((t) => coordKey(t.row, t.col)));
  }, [salvoTargets]);

  const visibleAssets = useMemo(() => {
    if (variant === 'own' || revealAllAssets) return assets;
    return assets.filter((a) => a.sunk);
  }, [variant, revealAllAssets, assets]);

  const handleCellContextMenu = (e: React.MouseEvent, row: number, col: number) => {
    e.preventDefault();
    if (!placementMode) return;
    const existing = assets.find((a) =>
      getAssetCells(a.row, a.col, a.size, a.orientation).some((c) => c.row === row && c.col === col)
    );
    if (existing && onRotatePlacedAsset) {
      onRotatePlacedAsset(existing.assetId);
    } else if (onToggleOrientation) {
      onToggleOrientation();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, row: number, col: number) => {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = { row: Math.min(GRID_SIZE - 1, Math.max(0, row + step[0])), col: Math.min(GRID_SIZE - 1, Math.max(0, col + step[1])) };
    setCursor(next);
    e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-cell="${next.row},${next.col}"]`)?.focus();
  };

  const handleCellAction = (row: number, col: number) => {
    if (placementMode) {
      if (selectedAssetId && onPlaceAsset) {
        const placedOk = canPlaceAsset(assets, selectedAssetId, row, col, orientation, allowAdjacent);
        if (placedOk) {
          onPlaceAsset(selectedAssetId, row, col, orientation);
          return;
        }
      }
      const clickedAsset = assets.find((a) =>
        getAssetCells(a.row, a.col, a.size, a.orientation).some((c) => c.row === row && c.col === col)
      );
      if (clickedAsset) onPickUpPlacedAsset?.(clickedAsset.assetId);
      // No cabe: quien coloca explica por qué
      else if (selectedAssetId) onPlaceAsset?.(selectedAssetId, row, col, orientation);
      return;
    }

    if (variant === 'own') {
      if (firewallMode && onDeployFirewall) {
        const origin = clampNmapOrigin(row, col);
        onDeployFirewall(origin.row, origin.col);
        return;
      }
      if (honeypotMode && onDeployHoneypot) {
        onDeployHoneypot(row, col);
        return;
      }
      return;
    }

    if (!interactive) return;

    if (nmapMode && onNmapScan) {
      const origin = clampNmapOrigin(row, col);
      onNmapScan(origin.row, origin.col);
      return;
    }

    if (onCellClick) {
      onCellClick(row, col);
    }
  };

  const isOwnToolActive = variant === 'own' && (honeypotMode || firewallMode);

  const borderTone =
    variant === 'own'
      ? firewallMode
        ? 'border-cyan-300/85'
        : honeypotMode
          ? 'border-amber-400/85'
          : 'border-cyan-500/35'
      : nmapMode
        ? 'border-amber-400/70'
        : 'border-rose-500/35';

  const headerAccent =
    variant === 'own'
      ? honeypotMode
        ? 'text-amber-300'
        : 'text-cyan-300'
      : nmapMode
        ? 'text-amber-300'
        : 'text-rose-300';

  const getHeatmapStyle = (weight: number): React.CSSProperties | undefined => {
    if (!showHeatmap || maxHeatmapWeight <= 0 || weight <= 0) return undefined;
    const ratio = weight / maxHeatmapWeight;
    if (ratio >= 0.85) {
      return { backgroundColor: `rgba(244, 63, 94, ${0.22 + ratio * 0.34})` };
    }
    if (ratio >= 0.5) {
      return { backgroundColor: `rgba(245, 158, 11, ${0.14 + ratio * 0.24})` };
    }
    return { backgroundColor: `rgba(34, 211, 238, ${0.06 + ratio * 0.16})` };
  };

  return (
    <section
      className={`soc-case rounded-lg p-3 sm:p-4 flex flex-col gap-2.5 min-w-0 ${shakeActive ? 'board-sunk-shake' : ''}`}
      aria-label={title}
    >
      <div className="flex items-baseline justify-between gap-2 border-b border-slate-800/90 pb-2">
        <div className="min-w-0">
          <h2
            className={`font-display text-lg sm:text-xl font-bold tracking-wide leading-tight uppercase truncate ${headerAccent}`}
          >
            {title}
          </h2>
          <p className="text-xs text-slate-300 truncate">{subtitle}</p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
          {variant === 'own'
            ? firewallMode
              ? 'Elige zona 2×2'
              : honeypotMode
                ? 'Elige casilla libre'
                : `${assets.filter((a) => !a.sunk).length}/${assets.length || 5} activos`
            : nmapMode
              ? 'Elige zona 2×2'
              : showHeatmap
                ? 'Mapa de probabilidad'
                : `${Object.values(incomingShots).filter((s) => s === 'hit' || s === 'sunk').length}/17 impactos`}
        </span>
      </div>

      <div
        className={`soc-grid-frame rounded-md p-1.5 sm:p-2 border ${borderTone} select-none`}
        onMouseLeave={() => setHoverCell(null)}
      >
        <div className="grid grid-cols-[1.5rem_1fr] sm:grid-cols-[1.75rem_1fr] grid-rows-[1.4rem_1fr] sm:grid-rows-[1.6rem_1fr] gap-1">
          <div className="flex items-center justify-center text-[10px] font-mono text-slate-500">
            #
          </div>

          <div className="grid grid-cols-10">
            {COL_LABELS.map((colLabel, colIdx) => (
              <div
                key={colLabel}
                className={`flex items-center justify-center font-mono text-[11px] sm:text-xs font-semibold tabular-nums transition-colors ${
                  hoverCell?.col === colIdx ? 'text-cyan-300' : 'text-slate-400'
                }`}
              >
                {colLabel}
              </div>
            ))}
          </div>

          <div className="grid grid-rows-10">
            {ROW_LABELS.map((rowLabel, rowIdx) => (
              <div
                key={rowLabel}
                className={`flex items-center justify-center font-mono text-[11px] sm:text-xs font-semibold transition-colors ${
                  hoverCell?.row === rowIdx ? 'text-cyan-300' : 'text-slate-400'
                }`}
              >
                {rowLabel}
              </div>
            ))}
          </div>

          <div
            className="relative aspect-square w-full overflow-hidden rounded-sm bg-[#050d17] border border-slate-800/90"
            data-testid={variant === 'own' ? 'own-grid' : 'target-grid'}
          >
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {variant === 'target' ? (
                <div className="radar-conic-sweep absolute -inset-[35%] rounded-full opacity-50" />
              ) : (
                <div className="radar-line-sweep absolute left-0 right-0 h-[10%] bg-gradient-to-b from-transparent via-cyan-400/12 to-transparent" />
              )}
            </div>

            <div className="relative z-10 grid grid-cols-10 grid-rows-10 w-full h-full">
              {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, idx) => {
                const row = Math.floor(idx / GRID_SIZE);
                const col = idx % GRID_SIZE;
                const key = coordKey(row, col);
                const state = ((incomingShots[key] as CellState | undefined) ?? 'empty') as CellState;
                const isPreview = previewInfo?.cellSet.has(key) ?? false;
                const isSalvoSelected = salvoSet.has(key);
                const isLastShot = lastShotSet.has(key);
                const isNmapPreview =
                  nmapHoverOrigin !== null &&
                  row >= nmapHoverOrigin.row &&
                  row <= nmapHoverOrigin.row + 1 &&
                  col >= nmapHoverOrigin.col &&
                  col <= nmapHoverOrigin.col + 1;
                const isFirewallPreview =
                  firewallHoverOrigin !== null &&
                  row >= firewallHoverOrigin.row &&
                  row <= firewallHoverOrigin.row + 1 &&
                  col >= firewallHoverOrigin.col &&
                  col <= firewallHoverOrigin.col + 1;
                const isHoneypotValidPreview =
                  honeypotMode &&
                  variant === 'own' &&
                  state === 'empty' &&
                  !findAssetAtCell(assets, row, col);
                const isHoneypotHovered =
                  honeypotMode &&
                  variant === 'own' &&
                  hoverCell?.row === row &&
                  hoverCell?.col === col;

                const weight =
                  showHeatmap && variant === 'target' && heatmapWeights && state === 'empty'
                    ? heatmapWeights[row][col]
                    : 0;
                const isPeakWeight = showHeatmap && maxHeatmapWeight > 0 && weight === maxHeatmapWeight;

                const isDisabled =
                  !placementMode &&
                  !isOwnToolActive &&
                  (!interactive || (!nmapMode && state !== 'empty'));

                let bgClass = 'hover:bg-cyan-500/12';
                if (isPreview) {
                  bgClass = previewInfo?.valid
                    ? 'bg-emerald-500/35 ring-1 ring-inset ring-emerald-400'
                    : 'bg-rose-500/40 ring-1 ring-inset ring-rose-400';
                } else if (isFirewallPreview) {
                  bgClass = 'bg-cyan-400/28 ring-1 ring-inset ring-cyan-300';
                } else if (isHoneypotHovered) {
                  bgClass = isHoneypotValidPreview
                    ? 'bg-amber-400/32 ring-1 ring-inset ring-amber-300'
                    : 'bg-rose-500/35 ring-1 ring-inset ring-rose-400';
                } else if (isNmapPreview) {
                  bgClass = 'bg-amber-400/25 ring-1 ring-inset ring-amber-400/80';
                } else if (isSalvoSelected) {
                  bgClass = 'bg-amber-500/22 ring-1 ring-inset ring-amber-400';
                } else if (state === 'sunk') {
                  bgClass = 'bg-orange-950/55';
                } else if (state === 'hit') {
                  bgClass = 'bg-rose-950/45';
                } else if (state === 'decoy') {
                  bgClass = 'bg-amber-950/45';
                } else if (state === 'miss') {
                  bgClass = 'bg-slate-800/35';
                } else if (
                  hoverCell &&
                  (hoverCell.row === row || hoverCell.col === col) &&
                  (placementMode || interactive || isOwnToolActive) &&
                  !showHeatmap
                ) {
                  bgClass = 'bg-cyan-400/[0.04]';
                }

                const labelCoord = formatCoord(row, col);
                const stateText =
                  state === 'miss'
                    ? 'sin respuesta'
                    : state === 'hit'
                      ? 'impacto'
                      : state === 'sunk'
                        ? 'servicio caído'
                        : state === 'decoy'
                          ? 'señuelo activado'
                          : isSalvoSelected
                            ? 'elegida para la ráfaga'
                            : 'sin probar';

                const placed = variant === 'own' || revealAllAssets ? findAssetAtCell(assets, row, col) : null;
                const heatStyle =
                  !isNmapPreview && !isSalvoSelected && state === 'empty'
                    ? getHeatmapStyle(weight)
                    : undefined;

                return (
                  <button
                    key={key}
                    type="button"
                    data-testid={`${variant}-cell-${labelCoord}`}
                    data-state={state}
                    aria-label={`${variant === 'own' ? 'Red propia' : 'Red objetivo'} ${labelCoord} — ${placed ? `${getAssetDefinition(placed.assetId).name}, ` : ''}${stateText}${weight > 0 ? ` (peso ${Math.round(weight)})` : ''}`}
                    data-cell={key}
                    aria-disabled={isDisabled}
                    tabIndex={cursor.row === row && cursor.col === col ? 0 : -1}
                    onMouseEnter={() => setHoverCell({ row, col })}
                    onFocus={() => {
                      setCursor({ row, col });
                      setHoverCell({ row, col });
                    }}
                    onKeyDown={(e) => handleKeyDown(e, row, col)}
                    onContextMenu={(e) => handleCellContextMenu(e, row, col)}
                    onPointerDown={(e) => {
                      if (!placementMode || e.pointerType !== 'mouse' || e.button !== 0) return;
                      const asset = findAssetAtCell(assets, row, col);
                      if (asset) onDragStartAsset?.(asset.assetId, asset.orientation === 'H' ? col - asset.col : row - asset.row, e);
                    }}
                    onClick={() => !isDisabled && handleCellAction(row, col)}
                    style={heatStyle}
                    className={`relative border-[0.5px] border-slate-700/45 transition-colors duration-100 flex items-center justify-center focus-visible:z-30 ${bgClass} ${
                      isDisabled ? 'cursor-default' : nmapMode || isOwnToolActive ? 'cursor-crosshair' : 'cursor-pointer'
                    }`}
                  >
                    {showHeatmap && variant === 'target' && state === 'empty' && weight > 0 && (
                      <span
                        className={`pointer-events-none font-mono text-[9px] sm:text-[10px] leading-none tabular-nums ${
                          isPeakWeight ? 'text-white font-bold' : 'text-slate-200/80'
                        }`}
                        aria-hidden="true"
                      >
                        {Math.round(weight)}
                      </span>
                    )}

                    {isPeakWeight && !isNmapPreview && (
                      <span
                        className="pointer-events-none absolute inset-0 border border-rose-300/70"
                        aria-hidden="true"
                      />
                    )}

                    {isLastShot && state !== 'empty' && (
                      <span
                        className="pointer-events-none absolute inset-0 border border-cyan-300/80 z-30"
                        aria-hidden="true"
                      />
                    )}

                    {isSalvoSelected && state === 'empty' && (
                      <span
                        className="pointer-events-none absolute inset-1 border border-amber-400 rounded-xs flex items-center justify-center z-20"
                        aria-hidden="true"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pointer-events-none absolute inset-0 z-15">
              {visibleAssets.map((asset) => {
                const isSunk = asset.sunk;
                const isEnemyReveal = variant === 'target' && !isSunk && revealAllAssets;
                const isIdsThreat = variant === 'own' && idsAlertAssetId === asset.assetId && !isSunk;
                const leftPct = asset.col * 10;
                const topPct = asset.row * 10;
                const widthPct = (asset.orientation === 'H' ? asset.size : 1) * 10;
                const heightPct = (asset.orientation === 'V' ? asset.size : 1) * 10;

                return (
                  <div
                    key={asset.assetId}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${widthPct}%`,
                      height: `${heightPct}%`,
                    }}
                    className={`absolute p-[2px] transition-opacity duration-200 ${drag?.assetId === asset.assetId || (placementMode && selectedAssetId === asset.assetId) ? 'opacity-50' : 'opacity-100'}`}
                  >
                    <div
                      className={`relative w-full h-full rounded-[3px] ${
                        isSunk
                          ? 'ring-2 ring-inset ring-orange-500 shadow-[0_0_12px_rgba(249,115,22,0.5)]'
                          : isIdsThreat
                            ? 'ring-2 ring-inset ring-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.65)]'
                            : isEnemyReveal
                              ? 'ring-1 ring-inset ring-amber-400/70 opacity-85'
                              : ''
                      }`}
                    >
                      <NetworkAssetSvg
                        assetId={asset.assetId}
                        size={asset.size}
                        orientation={asset.orientation}
                        sunk={isSunk}
                        revealed={isEnemyReveal}
                      />
                      {isSunk && (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-rose-950/90 border border-orange-400 text-orange-300 shadow-md">
                            <SunkIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {variant === 'target' && nmapScans.length > 0 && (
              <div className="pointer-events-none absolute inset-0 z-18">
                {nmapScans.map((scan) => {
                  const found = scan.detectedCells > 0;
                  return (
                    <div
                      key={scan.id}
                      data-testid="nmap-box"
                      style={{
                        left: `${scan.col * 10}%`,
                        top: `${scan.row * 10}%`,
                        width: '20%',
                        height: '20%',
                      }}
                      className={`absolute border-2 border-dashed rounded-[3px] flex items-start justify-end p-0.5 ${
                        found
                          ? 'border-amber-400 bg-amber-500/12'
                          : 'border-cyan-400/70 bg-cyan-500/8'
                      }`}
                    >
                      <span
                        className={`font-mono text-[11px] leading-none font-bold px-1 py-0.5 rounded-[2px] ${
                          found
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-900/90 text-cyan-300 border border-cyan-500/40'
                        }`}
                      >
                        {found ? scan.detectedCells : '0'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {variant === 'own' && firewallZone && (
              <div className="pointer-events-none absolute inset-0 z-18">
                <div
                  data-testid="firewall-box"
                  style={{
                    left: `${firewallZone.col * 10}%`,
                    top: `${firewallZone.row * 10}%`,
                    width: '20%',
                    height: '20%',
                  }}
                  className="absolute border-2 border-cyan-300 bg-cyan-400/15 rounded-[3px] flex items-start justify-end p-0.5"
                >
                  <span className="font-mono text-[11px] leading-none font-bold px-1 py-0.5 rounded-[2px] bg-cyan-400 text-slate-950">
                    {firewallZone.remainingTurns} t.
                  </span>
                </div>
              </div>
            )}

            {variant === 'own' && honeypot && !honeypot.triggered && (
              <div className="pointer-events-none absolute inset-0 z-19">
                <div
                  data-testid="honeypot-marker"
                  style={{
                    left: `${honeypot.col * 10}%`,
                    top: `${honeypot.row * 10}%`,
                    width: '10%',
                    height: '10%',
                  }}
                  className="absolute flex items-center justify-center"
                >
                  <span className="w-5 h-5 rounded-sm bg-amber-500/25 border border-dashed border-amber-400 flex items-center justify-center font-mono text-[9px] font-bold text-amber-200">
                    HP
                  </span>
                </div>
              </div>
            )}

            <div className="pointer-events-none absolute inset-0 z-20 grid grid-cols-10 grid-rows-10">
              {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, idx) => {
                const row = Math.floor(idx / GRID_SIZE);
                const col = idx % GRID_SIZE;
                const key = coordKey(row, col);
                const state = incomingShots[key];
                const isLastShot = lastShotSet.has(key);

                if (!state) return <div key={key} />;

                if (state === 'miss') {
                  return (
                    <div key={key} className="flex items-center justify-center">
                      <span
                        className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-slate-300/65 border border-slate-500 shadow-[inset_0_1px_1px_rgba(255,255,255,0.6)] ${
                          isLastShot ? 'ring-2 ring-cyan-300/70' : ''
                        }`}
                      />
                    </div>
                  );
                }

                if (state === 'decoy') {
                  return (
                    <div key={key} className="flex items-center justify-center">
                      <span className="w-4 h-4 rounded-sm bg-amber-500/30 border border-amber-400 font-mono text-[9px] font-bold text-amber-200 flex items-center justify-center">
                        !
                      </span>
                    </div>
                  );
                }

                if (state === 'hit') {
                  return (
                    <div key={key} className="relative flex items-center justify-center">
                      <span className="hit-ring-anim absolute w-5 h-5 sm:w-6 sm:h-6 rounded-full border border-rose-400" />
                      {isLastShot && (
                        <span className="impact-burst-anim absolute w-6 h-6 rounded-full bg-rose-400/50" />
                      )}
                      <span className="relative w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-rose-500 border border-rose-200 shadow-[0_0_8px_rgba(239,68,68,0.85)]" />
                    </div>
                  );
                }

                return (
                  <div key={key} className="flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-orange-400/80 border border-rose-200/70" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-300">
        {placementMode ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-xs bg-emerald-400/80" />
              Válido
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-xs bg-rose-400/80" />
              Inválido
            </span>
            
          </>
        ) : showHeatmap && variant === 'target' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2 rounded-[2px] bg-cyan-400/35" />
              Baja
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2 rounded-[2px] bg-amber-400/55" />
              Media
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2 rounded-[2px] bg-rose-500/65 border border-rose-300/70" />
              Alta
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-300/70 border border-slate-500" />
              Sin respuesta
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500 border border-rose-200" />
              Impacto
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] border border-orange-500 bg-orange-950/70" />
              Caído
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] border border-amber-400 bg-amber-500/25" />
              Señuelo
            </span>
          </>
        )}
      </div>
    </section>
  );
};
