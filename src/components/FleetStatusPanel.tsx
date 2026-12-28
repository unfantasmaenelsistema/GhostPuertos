import React from 'react';
import { AssetId, NETWORK_ASSETS, PlacedAsset } from '../game/types';

interface FleetStatusPanelProps {
  title: string;
  assets: PlacedAsset[];
  tone: 'cyan' | 'rose';
  onInspectAsset?: (assetId: AssetId) => void;
}

export const FleetStatusPanel: React.FC<FleetStatusPanelProps> = ({
  title,
  assets,
  tone,
  onInspectAsset,
}) => {
  const activeCount = assets.filter((a) => !a.sunk).length;
  const headingColor = tone === 'cyan' ? 'text-cyan-300' : 'text-rose-300';

  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className={`font-display text-sm font-bold tracking-wider uppercase ${headingColor}`}>
          {title}
        </h3>
        <span className="font-mono text-[10px] tabular-nums text-slate-400">
          {activeCount}/{NETWORK_ASSETS.length} en línea
        </span>
      </div>

      <div className="divide-y divide-slate-800/75 border-y border-slate-800/75">
        {NETWORK_ASSETS.map((def) => {
          const placed = assets.find((a) => a.assetId === def.id);
          const hits = placed?.hits ?? 0;
          const sunk = placed?.sunk ?? false;

          const content = (
            <>
              <div className="min-w-0 leading-tight text-left">
                <div
                  className={`text-xs font-medium truncate ${
                    sunk ? 'line-through text-orange-400/90' : 'text-slate-200'
                  }`}
                >
                  {def.name}
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  {def.classicName} · {def.portLabel}
                </div>
              </div>

              <div
                className="flex items-center gap-1 shrink-0"
                aria-label={`${def.name}: ${def.size - hits} de ${def.size} bloques activos`}
              >
                {Array.from({ length: def.size }).map((_, i) => {
                  const isDamaged = i < hits;
                  return (
                    <span
                      key={i}
                      className={`w-2.5 h-3 rounded-[2px] border transition-colors ${
                        sunk
                          ? 'bg-orange-600/80 border-orange-400'
                          : isDamaged
                            ? 'bg-rose-500 border-rose-300'
                            : tone === 'cyan'
                              ? 'bg-cyan-500/35 border-cyan-400/75'
                              : 'bg-slate-700/60 border-slate-500/80'
                      }`}
                    />
                  );
                })}
              </div>
            </>
          );

          return onInspectAsset ? (
            <button
              key={def.id}
              type="button"
              onClick={() => onInspectAsset(def.id)}
              title={`Ver ficha educativa de ${def.name}`}
              className={`w-full py-[3px] px-1 -mx-1 rounded hover:bg-slate-800/55 flex items-center justify-between gap-2 transition-colors ${
                sunk ? 'opacity-60' : 'opacity-100'
              }`}
            >
              {content}
            </button>
          ) : (
            <div
              key={def.id}
              className={`py-[3px] flex items-center justify-between gap-2 transition-opacity ${
                sunk ? 'opacity-55' : 'opacity-100'
              }`}
            >
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
};
