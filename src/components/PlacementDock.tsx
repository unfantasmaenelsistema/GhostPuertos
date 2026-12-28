import React from 'react';
import { RotateCw, Shuffle, Trash2, Play, CheckCircle2 } from 'lucide-react';
import { AssetId, NETWORK_ASSETS, Orientation, PlacedAsset } from '../game/types';
import { NetworkAssetSvg } from './NetworkAssetSvg';

interface PlacementDockProps {
  operatorLabel: string;
  assets: PlacedAsset[];
  selectedAssetId: AssetId | null;
  orientation: Orientation;
  allowAdjacent: boolean;
  onSelectAsset: (assetId: AssetId) => void;
  onToggleOrientation: () => void;
  onRandomize: () => void;
  onClear: () => void;
  onStartOperation: () => void;
}

export const PlacementDock: React.FC<PlacementDockProps> = ({
  operatorLabel,
  assets,
  selectedAssetId,
  orientation,
  allowAdjacent,
  onSelectAsset,
  onToggleOrientation,
  onRandomize,
  onClear,
  onStartOperation,
}) => {
  const placedCount = assets.length;
  const allPlaced = placedCount === NETWORK_ASSETS.length;

  return (
    <aside className="soc-case rounded-lg p-4 flex flex-col gap-4 min-w-0">
      <div className="border-b border-slate-800/90 pb-2.5">
        <h2 className="font-display text-xl font-bold tracking-wide uppercase text-cyan-300">
          Fase de Despliegue
        </h2>
        <p className="text-xs text-slate-400 font-mono mt-0.5">
          {operatorLabel} · {placedCount}/5 colocados · {allowAdjacent ? 'Adyacencia permitida' : 'Sin adyacencia'}
        </p>
      </div>

      {/* Instructions */}
      <p className="text-xs text-slate-300 leading-relaxed">
        Haz clic o arrastra cada activo sobre la cuadrícula 10x10. Pulsa{' '}
        <kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-cyan-300 text-[11px]">
          R
        </kbd>{' '}
        o clic derecho para rotar.
      </p>

      {/* Asset List */}
      <div className="space-y-2">
        {NETWORK_ASSETS.map((def) => {
          const placed = assets.find((a) => a.assetId === def.id);
          const isSelected = selectedAssetId === def.id;

          return (
            <button
              key={def.id}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/asset-id', def.id);
                e.dataTransfer.effectAllowed = 'move';
                onSelectAsset(def.id);
              }}
              onClick={() => onSelectAsset(def.id)}
              className={`w-full text-left rounded-md p-2.5 border transition-colors flex flex-col gap-1.5 ${
                isSelected
                  ? 'bg-cyan-500/14 border-cyan-400'
                  : placed
                    ? 'bg-slate-900/70 border-emerald-500/40 hover:border-emerald-400/70'
                    : 'bg-[#08121f] border-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-100 truncate">
                  {def.name}
                </span>
                <span className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums shrink-0">
                  {placed ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      OK
                    </span>
                  ) : (
                    <span className="text-slate-400">{def.size} cas.</span>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="h-5" style={{ width: `${def.size * 22}px` }}>
                  <NetworkAssetSvg assetId={def.id} size={def.size} orientation="H" />
                </div>
                <span className="font-mono text-[10px] text-slate-500 whitespace-nowrap">
                  {def.classicName}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 gap-2 pt-2 border-t border-slate-800/90">
        <button
          type="button"
          onClick={onToggleOrientation}
          className="w-full py-2 px-3 rounded-md bg-slate-800/80 hover:bg-slate-700/80 border border-slate-600/80 text-slate-100 text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <RotateCw className="w-3.5 h-3.5 text-cyan-300" />
          Rotar: {orientation === 'H' ? 'Horizontal' : 'Vertical'} (R)
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onRandomize}
            className="py-2 px-3 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5 text-cyan-300" />
            Aleatorio
          </button>
          <button
            type="button"
            onClick={onClear}
            className="py-2 px-3 rounded-md bg-slate-900 hover:bg-rose-950/50 border border-slate-700 hover:border-rose-500/50 text-slate-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-400" />
            Limpiar
          </button>
        </div>

        <button
          type="button"
          disabled={!allPlaced}
          onClick={onStartOperation}
          data-testid="start-operation-btn"
          className={`mt-1 w-full py-2.5 px-4 rounded-md font-display text-base font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
            allPlaced
              ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.28)]'
              : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
          }`}
        >
          <Play className="w-4 h-4 fill-current" />
          Iniciar Operación
        </button>
      </div>
    </aside>
  );
};
