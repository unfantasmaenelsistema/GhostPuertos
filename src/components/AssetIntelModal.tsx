import React from 'react';
import { ShieldCheck, X, Terminal } from 'lucide-react';
import { ASSET_INTEL_CARDS } from '../game/education';
import { AssetId } from '../game/types';

interface AssetIntelModalProps {
  assetId: AssetId;
  contextLabel?: string;
  autoShowEnabled?: boolean;
  onToggleAutoShow?: (enabled: boolean) => void;
  onClose: () => void;
}

export const AssetIntelModal: React.FC<AssetIntelModalProps> = ({
  assetId,
  contextLabel,
  autoShowEnabled,
  onToggleAutoShow,
  onClose,
}) => {
  const card = ASSET_INTEL_CARDS[assetId];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04080f]/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intel-card-title"
      data-testid="asset-intel-modal"
    >
      <div className="soc-case w-full max-w-lg rounded-xl p-5 sm:p-6 border border-cyan-500/40 max-h-[90vh] overflow-y-auto soc-scroll">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            {contextLabel && (
              <div className="font-mono text-[11px] uppercase text-amber-300 mb-0.5">
                {contextLabel}
              </div>
            )}
            <h2
              id="intel-card-title"
              className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-slate-100 leading-none"
            >
              {card.name}
            </h2>
            <p className="font-mono text-xs text-cyan-300 mt-1">
              {card.classicName} · Puerto {card.port} ({card.protocol})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha educativa"
            className="w-8 h-8 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm text-slate-200">
          <div>
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-400">
              Función en la red
            </h3>
            <p className="mt-1 text-slate-200 leading-relaxed">{card.role}</p>
          </div>

          <div className="rounded-md bg-rose-950/25 border border-rose-500/35 p-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-rose-300">
              Riesgo real de exposición
            </h3>
            <p className="mt-1 text-xs text-slate-200 leading-relaxed">{card.exposureRisk}</p>
            <p className="mt-1.5 font-mono text-[11px] text-rose-200/80">
              Vector típico: {card.attackVector}
            </p>
          </div>

          <div>
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Medidas de mitigación (Blue Team)
            </h3>
            <ul className="mt-1.5 space-y-1.5 text-xs text-slate-200 leading-relaxed list-disc pl-4">
              {card.mitigations.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-md bg-[#050b13] border border-slate-800 p-3">
            <div className="font-display text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-cyan-300" />
              Comando de auditoría equivalente
            </div>
            <code className="block mt-1 font-mono text-[11px] text-cyan-300 break-all">
              $ {card.realCommand}
            </code>
          </div>
        </div>

        <div className="mt-5 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          {onToggleAutoShow && autoShowEnabled !== undefined ? (
            <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={!autoShowEnabled}
                onChange={(e) => onToggleAutoShow(!e.target.checked)}
                className="w-3.5 h-3.5 accent-cyan-400 rounded"
              />
              No abrir automáticamente al derribar
            </label>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold uppercase tracking-wide transition-colors"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
