import React from 'react';
import { ShieldAlert, ArrowRight } from 'lucide-react';

interface HandoffScreenProps {
  title: string;
  subtitle: string;
  buttonLabel: string;
  onConfirm: () => void;
}

/**
 * Fully opaque shield screen for 2-player local Pass & Play so the previous
 * operator's infrastructure stays completely hidden during device handoff.
 */
export const HandoffScreen: React.FC<HandoffScreenProps> = ({
  title,
  subtitle,
  buttonLabel,
  onConfirm,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#050a12] flex items-center justify-center p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="handoff-title"
      data-testid="handoff-screen"
    >
      <div className="soc-case w-full max-w-md rounded-xl p-7 text-center border border-cyan-500/40">
        <div className="w-14 h-14 mx-auto rounded-lg bg-cyan-500/12 border border-cyan-400/50 text-cyan-300 flex items-center justify-center mb-4">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h2
          id="handoff-title"
          className="font-display text-3xl font-bold uppercase tracking-wide text-slate-100"
        >
          {title}
        </h2>
        <p className="text-sm text-slate-300 mt-2 leading-relaxed">{subtitle}</p>
        <p className="font-mono text-[11px] text-slate-500 mt-3">
          La red del rival está oculta para evitar filtraciones visuales.
        </p>

        <button
          type="button"
          onClick={onConfirm}
          data-testid="handoff-confirm-btn"
          className="mt-6 w-full py-3 px-5 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display text-lg font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
        >
          {buttonLabel}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
