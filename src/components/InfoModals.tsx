import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { ASSET_INTEL_CARDS, computeAfterActionReport, getChallengeById, GLOSSARY_CLI_ITEMS, GLOSSARY_DEFENSES, GLOSSARY_PHASES } from '../game/education';
import { computeAccuracy, getAliveAssetsCount, getOpponent } from '../game/rules';
import { AssetId, GameState, NETWORK_ASSETS, PlayerId } from '../game/types';
import { btnGhost, btnPrimary, Dialog } from './Dialog';

export const AssetIntelModal: React.FC<{ assetId: AssetId; fallen: boolean; autoShow: boolean; onAutoShow: (v: boolean) => void; onClose: () => void }> = ({ assetId, fallen, autoShow, onAutoShow, onClose }) => {
  const c = ASSET_INTEL_CARDS[assetId];
  return (
    <Dialog
      title={c.name}
      subtitle={`${fallen ? 'Acabas de derribarlo · ' : ''}Puerto ${c.port}, ${c.protocol}`}
      onClose={onClose}
      footer={
        <>
          <label className="flex items-center gap-2 text-xs text-slate-300 mr-auto py-2 cursor-pointer">
            <input type="checkbox" checked={autoShow} onChange={(e) => onAutoShow(e.target.checked)} className="w-4 h-4 accent-cyan-400" />
            Abrir la ficha al derribar un activo
          </label>
          <button type="button" onClick={onClose} className={btnPrimary}>Entendido</button>
        </>
      }
    >
      <p>{c.role}</p>
      <div className="rounded-md bg-rose-950/40 border border-rose-500/40 p-3 text-sm">
        <strong className="text-rose-200">Qué puede pasar.</strong> {c.exposureRisk}
        <p className="mt-1 text-slate-300">Cómo suele ocurrir: {c.attackVector}</p>
      </div>
      <div className="text-sm">
        <strong className="text-emerald-300">Cómo protegerlo</strong>
        <ul className="mt-1 space-y-1 list-disc pl-5">
          {c.mitigations.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </div>
      <div className="text-sm">
        <strong>Para revisarlo en tu propia red</strong>
        <code className="block mt-1 font-mono text-xs text-cyan-300 break-words bg-[#050b13] rounded p-2">{c.realCommand}</code>
      </div>
    </Dialog>
  );
};

const TABS = [
  ['assets', 'Activos'],
  ['tools', 'Herramientas'],
  ['cli', 'Órdenes'],
  ['phases', 'Fases'],
  ['defenses', 'Defensa'],
] as const;

const TOOLS = [
  { term: 'Nmap', meta: '2×2, red rival', summary: 'Dice cuántas casillas ocupadas hay en la zona. Un señuelo también cuenta.' },
  { term: 'Señuelo', meta: '1 casilla, tu red', summary: 'Casilla vacía que parece un servicio. Si el rival dispara ahí, falla y pierde el turno extra.' },
  { term: 'Cortafuegos', meta: '2×2, tu red', summary: 'Durante 2 turnos del rival, los disparos a esa zona no hacen nada. La casilla queda sin marcar.' },
  { term: 'IDS', meta: 'toda tu red', summary: 'Te avisa cuando un disparo fallido del rival cae junto a uno de tus activos.' },
];

export const GlossaryModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('assets');
  const items =
    tab === 'assets'
      ? NETWORK_ASSETS.map((a) => ({ term: a.name, meta: `${ASSET_INTEL_CARDS[a.id].port} · ${a.size} casillas`, summary: ASSET_INTEL_CARDS[a.id].role }))
      : { tools: TOOLS, cli: GLOSSARY_CLI_ITEMS, phases: GLOSSARY_PHASES, defenses: GLOSSARY_DEFENSES }[tab];
  return (
    <Dialog title="Ayuda y glosario" onClose={onClose} wide>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Secciones">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`px-3 py-2 rounded-md text-sm ${tab === id ? 'bg-cyan-500/25 text-cyan-100' : 'bg-slate-800 text-slate-300'}`}>
            {label}
          </button>
        ))}
      </div>
      <dl className="space-y-2.5">
        {items.map((e) => (
          <div key={e.term} className="p-3 rounded-lg bg-[#08101c] border border-slate-800 text-sm">
            <dt className="flex flex-wrap justify-between gap-x-3">
              <strong className={tab === 'cli' ? 'font-mono text-cyan-300' : ''}>{e.term}</strong>
              <span className="text-slate-400 text-xs">{e.meta}</span>
            </dt>
            <dd className="text-slate-300 mt-0.5">{e.summary}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
};

export const GameOverModal: React.FC<{ game: GameState; onNewGame: () => void; onInspect: () => void }> = ({ game, onNewGame, onInspect }) => {
  const { config, players, challengeOutcome } = game;
  const winner = game.winner!;
  const pvp = config.mode === 'pvp';
  const [who, setWho] = useState<PlayerId>(pvp ? winner : 'p1');
  const [copied, setCopied] = useState<string | null>(null);
  const challenge = getChallengeById(config.challengeId);
  const report = computeAfterActionReport({ config, winner, turn: game.turn, players, playerId: who });
  const title = challenge ? (challengeOutcome === 'won' ? 'Desafío superado' : 'Desafío no superado') : pvp ? `Gana ${players[winner].label}` : winner === 'p1' ? 'Has ganado' : 'Gana la CPU';
  const saved = report.savedVsRandomPct;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(report.markdown);
      setCopied('Copiado');
    } catch {
      setCopied('No se pudo copiar: usa Descargar');
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([report.markdown], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ghostpuertos-informe.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Dialog
      title={title}
      subtitle={challenge ? challenge.description : pvp ? `Ha derribado los 5 activos de ${players[getOpponent(winner)].label}.` : winner === 'p1' ? 'Has derribado los 5 activos de la CPU.' : 'La CPU ha derribado tus 5 activos.'}
      wide
      footer={
        <>
          <button type="button" onClick={onInspect} className={`${btnGhost} mr-auto`}>Ver los tableros</button>
          <button type="button" onClick={onNewGame} className={btnPrimary}>Nueva partida</button>
        </>
      }
    >
      <table className="w-full text-sm">
        <thead className="text-xs text-slate-300">
          <tr>
            <th className="text-left font-normal py-1">Jugador</th>
            <th className="text-right font-normal">Disparos</th>
            <th className="text-right font-normal">Precisión</th>
            <th className="text-right font-normal">Racha</th>
            <th className="text-right font-normal">En pie</th>
          </tr>
        </thead>
        <tbody>
          {(['p1', 'p2'] as const).map((id) => (
            <tr key={id} className="border-t border-slate-800">
              <td className="py-2 font-semibold">{players[id].label}</td>
              <td className="text-right">{players[id].stats.shotsFired}</td>
              <td className="text-right">{computeAccuracy(players[id].stats)} %</td>
              <td className="text-right">{players[id].stats.bestStreak}</td>
              <td className="text-right">{getAliveAssetsCount(players[id])}/5</td>
            </tr>
          ))}
        </tbody>
      </table>
      {pvp && (
        <div className="flex gap-1.5" role="group" aria-label="Informe de">
          {(['p1', 'p2'] as const).map((id) => (
            <button key={id} type="button" aria-pressed={who === id} onClick={() => { setWho(id); setCopied(null); }} className={`px-3 py-2 rounded-md text-sm ${who === id ? 'bg-cyan-500/25 text-cyan-100' : 'bg-slate-800 text-slate-300'}`}>
              {players[id].label}
            </button>
          ))}
        </div>
      )}
      <div className="rounded-lg bg-[#08101c] border border-slate-800 p-3 text-sm space-y-2">
        <strong>Para la próxima</strong>
        {saved !== null && (
          <p>
            Para lograr los mismos impactos al azar harían falta de media {saved >= 0 ? 'más' : 'menos'} disparos: {saved >= 0 ? `ahorraste un ${saved} %` : `gastaste un ${-saved} % más`}.
          </p>
        )}
        <ul className="list-disc pl-5 space-y-1 text-slate-200">
          {report.recommendations.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={copy} className={`${btnGhost} inline-flex items-center gap-2`}>
          {copied === 'Copiado' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} Copiar informe
        </button>
        <button type="button" onClick={download} className={`${btnGhost} inline-flex items-center gap-2`}>
          <Download className="w-4 h-4" /> Descargar
        </button>
        <span role="status" className="text-sm text-emerald-300">{copied}</span>
      </div>
    </Dialog>
  );
};
