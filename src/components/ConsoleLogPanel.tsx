import React, { useEffect, useRef } from 'react';
import { Terminal } from 'lucide-react';
import { ConsoleLogEntry } from '../game/types';

interface ConsoleLogPanelProps {
  logs: ConsoleLogEntry[];
  showCli: boolean;
  onToggleCli: () => void;
}

export const ConsoleLogPanel: React.FC<ConsoleLogPanelProps> = ({
  logs,
  showCli,
  onToggleCli,
}) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logs.length]);

  const colorForKind = (kind: ConsoleLogEntry['kind']) => {
    switch (kind) {
      case 'hit':
        return 'text-rose-300';
      case 'sunk':
        return 'text-orange-300 font-semibold';
      case 'nmap':
        return 'text-amber-300';
      case 'defense':
        return 'text-cyan-300';
      case 'alert':
        return 'text-amber-200 font-semibold';
      case 'miss':
        return 'text-slate-400';
      case 'turn':
        return 'text-cyan-300';
      default:
        return 'text-slate-300';
    }
  };

  return (
    <div className="flex flex-col gap-1.5 min-h-0 flex-1">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold tracking-wider uppercase text-slate-200">
          Registro de Consola
        </h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleCli}
            data-testid="toggle-cli-btn"
            aria-pressed={showCli}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] border transition-colors ${
              showCli
                ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Mostrar comandos equivalentes reales (nmap, nc, nft, suricata)"
          >
            <Terminal className="w-3 h-3" />
            CLI
          </button>
          <span className="font-mono text-[10px] tabular-nums text-slate-500">
            {logs.length} ev.
          </span>
        </div>
      </div>

      <div
        className="soc-scroll rounded-md bg-[#050b13] border border-slate-800/90 p-2 font-mono text-[11px] leading-snug overflow-y-auto h-28 lg:h-[118px] space-y-1"
        role="log"
        aria-live="polite"
        data-testid="console-log"
      >
        {logs.length === 0 ? (
          <p className="text-slate-500">Esperando primer escaneo...</p>
        ) : (
          logs.map((entry) => (
            <div key={entry.id} className={`${colorForKind(entry.kind)} break-words`}>
              <div>
                <span className="text-slate-500 tabular-nums">
                  [T-{String(entry.turn).padStart(2, '0')}]
                </span>{' '}
                <span className="text-slate-300">{entry.actor}</span>{' '}
                <span className="text-slate-500">→</span> {entry.text}
              </div>
              {showCli && entry.command && (
                <div className="text-[10px] text-cyan-400/80 pl-2 mt-0.5">
                  $ {entry.command}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
