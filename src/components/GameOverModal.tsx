import React, { useMemo, useState } from 'react';
import {
  Trophy,
  AlertTriangle,
  RotateCcw,
  Settings,
  Copy,
  Download,
  Check,
} from 'lucide-react';
import { computeAfterActionReport, getChallengeById } from '../game/education';
import { computeAccuracy, getAliveAssetsCount } from '../game/rules';
import { GameConfig, PlayerId, PlayerState } from '../game/types';

interface GameOverModalProps {
  config: GameConfig;
  winner: PlayerId;
  challengeOutcome?: 'won' | 'failed' | null;
  turn: number;
  players: Record<PlayerId, PlayerState>;
  onPlayAgain: () => void;
  onOpenConfig: () => void;
  onCloseInspect: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  config,
  winner,
  challengeOutcome = null,
  turn,
  players,
  onPlayAgain,
  onOpenConfig,
  onCloseInspect,
}) => {
  const [tab, setTab] = useState<'summary' | 'report'>('summary');
  const [copied, setCopied] = useState(false);

  const isCpuMode = config.mode === 'cpu';
  const challenge = getChallengeById(config.challengeId);
  const playerWon = challengeOutcome ? challengeOutcome === 'won' : winner === 'p1';
  const winnerState = players[winner];
  const loserState = players[winner === 'p1' ? 'p2' : 'p1'];

  const title = challenge
    ? playerWon
      ? `Desafío Completado`
      : `Desafío Fallido`
    : isCpuMode
      ? playerWon
        ? 'Victoria Operativa'
        : 'Red Comprometida'
      : `Victoria: ${winnerState.label}`;

  const subtitle = challenge
    ? playerWon
      ? `Superaste "${challenge.title}" en ${players.p1.stats.shotsFired} disparos.`
      : `No se cumplió el objetivo de "${challenge.title}". Vuelve a intentarlo.`
    : isCpuMode
      ? playerWon
        ? 'Has derribado los 5 activos enemigos (17 casillas).'
        : 'La CPU neutralizó tu infraestructura completa.'
      : `${winnerState.label} derribó los 5 activos de ${loserState.label}.`;

  const displayStats = isCpuMode ? players.p1.stats : winnerState.stats;
  const accuracy = computeAccuracy(displayStats);

  const report = useMemo(
    () => computeAfterActionReport({ config, winner, turn, players }),
    [config, players, turn, winner]
  );

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(report.markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored gracefully in restricted contexts
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([report.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portscan-informe-t${turn}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04080f]/84"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      <div className="soc-case w-full max-w-2xl rounded-xl p-5 sm:p-6 border border-cyan-500/35 max-h-[90vh] flex flex-col">
        <div className="flex items-start gap-4 border-b border-slate-800 pb-3.5">
          <div
            className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 border ${
              playerWon || !isCpuMode
                ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                : 'bg-rose-500/15 border-rose-400/60 text-rose-300'
            }`}
          >
            {playerWon || !isCpuMode ? (
              <Trophy className="w-6 h-6" />
            ) : (
              <AlertTriangle className="w-6 h-6" />
            )}
          </div>
          <div>
            <h2
              id="gameover-title"
              className="font-display text-3xl font-bold uppercase tracking-wide text-slate-100 leading-none"
            >
              {title}
            </h2>
            <p className="text-sm text-slate-300 mt-1">{subtitle}</p>
          </div>
        </div>

        {/* Summary / After-Action Report Tabs */}
        <div className="flex gap-1.5 mt-3.5 p-1 rounded-lg bg-[#07101b] border border-slate-800">
          <button
            type="button"
            onClick={() => setTab('summary')}
            className={`flex-1 py-1.5 px-3 rounded-md text-xs font-semibold transition-colors ${
              tab === 'summary'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Resumen
          </button>
          <button
            type="button"
            data-testid="report-tab-btn"
            onClick={() => setTab('report')}
            className={`flex-1 py-1.5 px-3 rounded-md text-xs font-semibold transition-colors ${
              tab === 'report'
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Informe Post-Incidente
          </button>
        </div>

        <div className="mt-4 overflow-y-auto soc-scroll pr-1 flex-1">
          {tab === 'summary' ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                <div className="rounded-md bg-[#07101b] border border-slate-800 p-3">
                  <div className="font-mono text-[10px] uppercase text-slate-400">Precisión</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-cyan-300 mt-0.5">
                    {accuracy}%
                  </div>
                </div>
                <div className="rounded-md bg-[#07101b] border border-slate-800 p-3">
                  <div className="font-mono text-[10px] uppercase text-slate-400">Disparos</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-slate-100 mt-0.5">
                    {displayStats.shotsFired}
                  </div>
                </div>
                <div className="rounded-md bg-[#07101b] border border-slate-800 p-3">
                  <div className="font-mono text-[10px] uppercase text-slate-400">Mejor racha</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-amber-300 mt-0.5">
                    {displayStats.bestStreak}
                  </div>
                </div>
                <div className="rounded-md bg-[#07101b] border border-slate-800 p-3">
                  <div className="font-mono text-[10px] uppercase text-slate-400">Turnos</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-slate-100 mt-0.5">
                    {turn}
                  </div>
                </div>
              </div>

              <div className="rounded-md bg-[#07101b] border border-slate-800 overflow-hidden">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 text-left">
                      <th className="py-2 px-3 font-medium">Operador</th>
                      <th className="py-2 px-2 text-right font-medium">Precisión</th>
                      <th className="py-2 px-2 text-right font-medium">Disparos</th>
                      <th className="py-2 px-2 text-right font-medium">Racha</th>
                      <th className="py-2 px-3 text-right font-medium">En pie</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 tabular-nums">
                    {(['p1', 'p2'] as PlayerId[]).map((pid) => {
                      const p = players[pid];
                      const isWinnerRow = pid === winner;
                      return (
                        <tr
                          key={pid}
                          className={isWinnerRow ? 'bg-emerald-500/8 text-slate-100' : 'text-slate-300'}
                        >
                          <td className="py-2 px-3 font-semibold">{p.label}</td>
                          <td className="py-2 px-2 text-right">{computeAccuracy(p.stats)}%</td>
                          <td className="py-2 px-2 text-right">{p.stats.shotsFired}</td>
                          <td className="py-2 px-2 text-right">{p.stats.bestStreak}</td>
                          <td className="py-2 px-3 text-right">{getAliveAssetsCount(p)}/5</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-md bg-[#07101b] border border-slate-800 p-2.5">
                  <div className="font-mono text-[10px] text-slate-400">vs Azar</div>
                  <div
                    className={`font-mono text-lg font-bold tabular-nums mt-0.5 ${
                      report.efficiencyVsRandomPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {report.efficiencyVsRandomPct >= 0 ? '+' : ''}
                    {report.efficiencyVsRandomPct}%
                  </div>
                </div>
                <div className="rounded-md bg-[#07101b] border border-slate-800 p-2.5">
                  <div className="font-mono text-[10px] text-slate-400">Firewall ACL</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-cyan-300 mt-0.5">
                    {report.toolsSummary.firewallBlocked} bloq.
                  </div>
                </div>
                <div className="rounded-md bg-[#07101b] border border-slate-800 p-2.5">
                  <div className="font-mono text-[10px] text-slate-400">Honeypot</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-amber-300 mt-0.5">
                    {report.toolsSummary.decoysTriggered} trampa
                  </div>
                </div>
                <div className="rounded-md bg-[#07101b] border border-slate-800 p-2.5">
                  <div className="font-mono text-[10px] text-slate-400">Alertas IDS</div>
                  <div className="font-mono text-lg font-bold tabular-nums text-slate-100 mt-0.5">
                    {report.toolsSummary.idsAlerts}
                  </div>
                </div>
              </div>

              <div className="rounded-md bg-[#07101b] border border-slate-800 p-3 space-y-1.5">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Lecciones y recomendaciones
                </h3>
                <ul className="space-y-1 text-slate-200 list-disc pl-4 leading-relaxed">
                  {report.recommendations.map((rec) => (
                    <li key={rec}>{rec}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copiado' : 'Copiar Markdown'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-300" />
                  Descargar .md
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="mt-5 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onCloseInspect}
            className="px-3.5 py-2 rounded-md border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-medium transition-colors"
          >
            Ver tableros revelados
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenConfig}
              className="px-3.5 py-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              Configuración
            </button>
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="px-4 py-2 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold uppercase tracking-wide flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Jugar de nuevo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
