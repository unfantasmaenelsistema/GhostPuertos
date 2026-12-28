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
  lastShot?: Coordinate | null;
  // Placement props (own grid)
  placementMode?: boolean;
  selectedAssetId?: AssetId | null;
  orientation?: Orientation;
  allowAdjacent?: boolean;
  onPlaceAsset?: (assetId: AssetId, row: number, col: number, orientation?: Orientation) => void;
  onRotatePlacedAsset?: (assetId: AssetId) => void;
  onPickUpPlacedAsset?: (assetId: AssetId) => void;
  onToggleOrientation?: () => void;
  // Defensive tool props (own grid)
  honeypotMode?: boolean;
  firewallMode?: boolean;
  honeypot?: DecoyTrap | null;
  firewallZone?: FirewallZone | null;
  idsAlertAssetId?: AssetId | null;
  onDeployHoneypot?: (row: number, col: number) => void;
  onDeployFirewall?: (row: number, col: number) => void;
  // Combat & educational props (target grid)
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
  lastShot = null,
  placementMode = false,
  selectedAssetId = null,
  orientation = 'H',
  allowAdjacent = false,
  onPlaceAsset,
  onRotatePlacedAsset,
  onPickUpPlacedAsset,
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
  const [hoverCell, setHoverCell] = useState<Coordinate | null>(null);
  const [dragAssetId, setDragAssetId] = useState<AssetId | null>(null);

  const activePlacementId = dragAssetId ?? selectedAssetId;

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

  const handleDragOver = (e: React.DragEvent, row: number, col: number) => {
    if (!placementMode) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const dragged = (e.dataTransfer.types.includes('text/asset-id')
      ? dragAssetId
      : activePlacementId) as AssetId | null;
    if (dragged && !dragAssetId) {
      setDragAssetId(dragged);
    }
    if (!hoverCell || hoverCell.row !== row || hoverCell.col !== col) {
      setHoverCell({ row, col });
    }
  };

  const handleDrop = (e: React.DragEvent, row: number, col: number) => {
    if (!placementMode || !onPlaceAsset) return;
    e.preventDefault();
    const rawId = e.dataTransfer.getData('text/asset-id') || dragAssetId || selectedAssetId;
    setDragAssetId(null);
    if (!rawId) return;
    onPlaceAsset(rawId as AssetId, row, col, orientation);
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
      if (clickedAsset && onPickUpPlacedAsset) {
        onPickUpPlacedAsset(clickedAsset.assetId);
      }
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
      {/* Board Header */}
      <div className="flex items-baseline justify-between gap-2 border-b border-slate-800/90 pb-2">
        <div className="min-w-0">
          <h2
            className={`font-display text-lg sm:text-xl font-bold tracking-wide leading-tight uppercase truncate ${headerAccent}`}
          >
            {title}
          </h2>
          <p className="text-xs text-slate-400 font-mono truncate">{subtitle}</p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
          {variant === 'own'
            ? firewallMode
              ? 'ACL 2×2'
              : honeypotMode
                ? 'SEÑUELO 1×1'
                : `${assets.filter((a) => !a.sunk).length}/${assets.length || 5} activos`
            : nmapMode
              ? 'ESCANEO 2×2'
              : showHeatmap
                ? 'MAPA IA ACTIVO'
                : `${Object.values(incomingShots).filter((s) => s === 'hit' || s === 'sunk').length}/17 brechas`}
        </span>
      </div>

      {/* 10x10 Coordinate Grid Frame */}
      <div
        className={`soc-grid-frame rounded-md p-1.5 sm:p-2 border ${borderTone} select-none`}
        onMouseLeave={() => {
          setHoverCell(null);
          setDragAssetId(null);
        }}
      >
        <div className="grid grid-cols-[1.5rem_1fr] sm:grid-cols-[1.75rem_1fr] grid-rows-[1.4rem_1fr] sm:grid-rows-[1.6rem_1fr] gap-1">
          {/* Corner Origin */}
          <div className="flex items-center justify-center text-[10px] font-mono text-slate-500">
            #
          </div>

          {/* Column Headers 1..10 */}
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

          {/* Row Headers A..J */}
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

          {/* Playable 10x10 Matrix */}
          <div
            className="relative aspect-square w-full overflow-hidden rounded-sm bg-[#050d17] border border-slate-800/90"
            data-testid={variant === 'own' ? 'own-grid' : 'target-grid'}
          >
            {/* Subtle Radar Sweep */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {variant === 'target' ? (
                <div className="radar-conic-sweep absolute -inset-[35%] rounded-full opacity-50" />
              ) : (
                <div className="radar-line-sweep absolute left-0 right-0 h-[10%] bg-gradient-to-b from-transparent via-cyan-400/12 to-transparent" />
              )}
            </div>

            {/* Base 100 Cell Buttons */}
            <div className="relative z-10 grid grid-cols-10 grid-rows-10 w-full h-full">
              {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, idx) => {
                const row = Math.floor(idx / GRID_SIZE);
                const col = idx % GRID_SIZE;
                const key = coordKey(row, col);
                const state = ((incomingShots[key] as CellState | undefined) ?? 'empty') as CellState;
                const isPreview = previewInfo?.cellSet.has(key) ?? false;
                const isSalvoSelected = salvoSet.has(key);
                const isLastShot = lastShot?.row === row && lastShot?.col === col;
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
                    ? 'Agua'
                    : state === 'hit'
                      ? 'Impacto'
                      : state === 'sunk'
                        ? 'Servicio caído'
                        : state === 'decoy'
                          ? 'Señuelo activado'
                          : isSalvoSelected
                            ? 'Objetivo en ráfaga'
                            : 'Sin escanear';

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
                    aria-label={`${variant === 'own' ? 'Red propia' : 'Red objetivo'} ${labelCoord} — ${stateText}${weight > 0 ? ` (probabilidad ${Math.round(weight)})` : ''}`}
                    disabled={isDisabled}
                    onMouseEnter={() => setHoverCell({ row, col })}
                    onFocus={() => setHoverCell({ row, col })}
                    onContextMenu={(e) => handleCellContextMenu(e, row, col)}
                    onDragOver={(e) => handleDragOver(e, row, col)}
                    onDrop={(e) => handleDrop(e, row, col)}
                    onClick={() => handleCellAction(row, col)}
                    style={heatStyle}
                    className={`relative border-[0.5px] border-slate-700/45 transition-colors duration-100 flex items-center justify-center focus-visible:z-30 ${bgClass} ${
                      isDisabled ? 'cursor-default' : nmapMode || isOwnToolActive ? 'cursor-crosshair' : 'cursor-pointer'
                    }`}
                  >
                    {/* Heatmap value readout */}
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

                    {/* Peak probability tick */}
                    {isPeakWeight && !isNmapPreview && (
                      <span
                        className="pointer-events-none absolute inset-0 border border-rose-300/70"
                        aria-hidden="true"
                      />
                    )}

                    {/* Last Shot Highlight Ring */}
                    {isLastShot && state !== 'empty' && (
                      <span
                        className="pointer-events-none absolute inset-0 border border-cyan-300/80 z-30"
                        aria-hidden="true"
                      />
                    )}

                    {/* Salvo Lock Crosshair */}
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

            {/* Layer 2: Placed / Revealed / Sunk Asset SVG Silhouettes */}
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
                    draggable={placementMode && variant === 'own'}
                    onDragStart={(e) => {
                      if (!placementMode || variant !== 'own') return;
                      e.dataTransfer.setData('text/asset-id', asset.assetId);
                      e.dataTransfer.effectAllowed = 'move';
                      setDragAssetId(asset.assetId);
                    }}
                    onDragEnd={() => setDragAssetId(null)}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${widthPct}%`,
                      height: `${heightPct}%`,
                    }}
                    className={`absolute p-[2px] transition-opacity duration-200 ${
                      placementMode && variant === 'own' ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : ''
                    } ${dragAssetId === asset.assetId ? 'opacity-40' : 'opacity-100'}`}
                    title={getAssetDefinition(asset.assetId).name}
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

            {/* Layer 3: Persistent Overlays (Nmap on target, Firewall ACL & Honeypot on own) */}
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
                        className={`font-mono text-[9px] leading-none font-bold px-1 py-0.5 rounded-[2px] ${
                          found
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-900/90 text-cyan-300 border border-cyan-500/40'
                        }`}
                      >
                        {found ? `NMAP:${scan.detectedCells}` : 'LIMPIO'}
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
                  <span className="font-mono text-[9px] leading-none font-bold px-1 py-0.5 rounded-[2px] bg-cyan-400 text-slate-950">
                    ACL:{firewallZone.remainingTurns}T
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

            {/* Layer 4: Classic Board Pegs / Pins (Miss / Hit / Sunk / Decoy markers) */}
            <div className="pointer-events-none absolute inset-0 z-20 grid grid-cols-10 grid-rows-10">
              {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, idx) => {
                const row = Math.floor(idx / GRID_SIZE);
                const col = idx % GRID_SIZE;
                const key = coordKey(row, col);
                const state = incomingShots[key];
                const isLastShot = lastShot?.row === row && lastShot?.col === col;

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

      {/* Quiet Inline Legend */}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] font-mono text-slate-400">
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
            <span className="text-slate-500">Tecla R o clic derecho: rotar</span>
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
              Alta prob. (APT)
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-300/70 border border-slate-500" />
              Timeout
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500 border border-rose-200" />
              Brecha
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
