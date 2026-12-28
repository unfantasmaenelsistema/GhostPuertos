import React, { useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import {
  ASSET_INTEL_CARDS,
  GLOSSARY_CLI_ITEMS,
  GLOSSARY_DEFENSES,
  GLOSSARY_KILL_CHAIN,
} from '../game/education';
import { NETWORK_ASSETS } from '../game/types';

interface GlossaryModalProps {
  onClose: () => void;
}

type GlossaryTab = 'assets' | 'cli' | 'killchain' | 'defenses';

export const GlossaryModal: React.FC<GlossaryModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<GlossaryTab>('assets');

  const tabs: Array<{ id: GlossaryTab; label: string }> = [
    { id: 'assets', label: 'Activos y puertos' },
    { id: 'cli', label: 'Comandos CLI' },
    { id: 'killchain', label: 'Kill Chain' },
    { id: 'defenses', label: 'Buenas prácticas' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04080f]/82"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glossary-title"
      data-testid="glossary-modal"
    >
      <div className="soc-case w-full max-w-2xl rounded-xl p-5 sm:p-6 border border-cyan-500/35 max-h-[88vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-cyan-300 shrink-0" />
            <div>
              <h2
                id="glossary-title"
                className="font-display text-2xl font-bold uppercase tracking-wide text-slate-100 leading-none"
              >
                Glosario de Ciberseguridad
              </h2>
              <p className="font-mono text-xs text-slate-400 mt-1">
                Guía rápida de puertos, comandos reales y tácticas Blue/Red Team
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar glosario"
            className="w-8 h-8 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="flex flex-wrap gap-1.5 mt-4 p-1 rounded-lg bg-[#07101b] border border-slate-800">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 min-w-fit py-1.5 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="mt-4 overflow-y-auto soc-scroll pr-1 space-y-3 flex-1">
          {tab === 'assets' &&
            NETWORK_ASSETS.map((asset) => {
              const intel = ASSET_INTEL_CARDS[asset.id];
              return (
                <div
                  key={asset.id}
                  className="rounded-lg bg-[#07101b] border border-slate-800/90 p-3.5 space-y-1.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-100">{intel.name}</h3>
                    <span className="font-mono text-[11px] text-cyan-300">
                      {asset.portLabel} · {asset.size} cas.
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{intel.role}</p>
                  <p className="text-[11px] text-rose-300/90 leading-snug">
                    Riesgo: {intel.exposureRisk}
                  </p>
                </div>
              );
            })}

          {tab === 'cli' &&
            GLOSSARY_CLI_ITEMS.map((item) => (
              <div
                key={item.term}
                className="rounded-lg bg-[#07101b] border border-slate-800/90 p-3.5 space-y-1"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <code className="font-mono text-xs font-bold text-cyan-300">{item.term}</code>
                  <span className="font-mono text-[11px] text-slate-400">{item.meta}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{item.summary}</p>
              </div>
            ))}

          {tab === 'killchain' &&
            GLOSSARY_KILL_CHAIN.map((item) => (
              <div
                key={item.term}
                className="rounded-lg bg-[#07101b] border border-slate-800/90 p-3.5 space-y-1"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-amber-200">{item.term}</h3>
                  <span className="font-mono text-[11px] text-slate-400">{item.meta}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{item.summary}</p>
              </div>
            ))}

          {tab === 'defenses' &&
            GLOSSARY_DEFENSES.map((item) => (
              <div
                key={item.term}
                className="rounded-lg bg-[#07101b] border border-slate-800/90 p-3.5 space-y-1"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-emerald-300">{item.term}</h3>
                  <span className="font-mono text-[11px] text-slate-400">{item.meta}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{item.summary}</p>
              </div>
            ))}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-medium"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
