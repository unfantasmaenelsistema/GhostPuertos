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
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Se desplaza solo el recuadro: scrollIntoView movía la página entera en el móvil
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [logs, showCli]);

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
        return 'text-slate-300';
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
          Registro
        </h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleCli}
            data-testid="toggle-cli-btn"
            aria-pressed={showCli}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-mono text-xs border transition-colors ${
              showCli
                ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Mostrar la orden real relacionada con cada suceso"
          >
            <Terminal className="w-3 h-3" />
            Comandos
          </button>
        </div>
      </div>

      <div
        ref={boxRef}
        tabIndex={0}
        aria-label="Registro de la partida"
        className="soc-scroll rounded-md bg-[#050b13] border border-slate-800/90 p-2 font-mono text-xs leading-snug overflow-y-auto h-36 space-y-1"
        role="log"
        aria-live="off"
        data-testid="console-log"
      >
        {logs.length === 0 ? (
          <p className="text-slate-400">Aún no hay nada.</p>
        ) : (
          logs.map((entry) => (
            <div key={entry.id} className={`${colorForKind(entry.kind)} break-words`}>
              <div>
                <span className="text-slate-400 tabular-nums">
                  {entry.turn}.
                </span>{' '}
                <span className="text-slate-200">{entry.actor}</span> · {entry.text}
              </div>
              {showCli && entry.command && (
                <div className="text-cyan-400/90 pl-2 mt-0.5">
                  $ {entry.command}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
