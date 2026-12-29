import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BookOpen, Bug, Flame, House, Radar, Shield, Volume2, VolumeX } from 'lucide-react';
import { ConsoleLogPanel } from './components/ConsoleLogPanel';
import { btnPrimary } from './components/Dialog';
import { FleetStatusPanel } from './components/FleetStatusPanel';
import { focusDialog } from './components/focusDialog';
import { AssetIntelModal, GameOverModal, GlossaryModal } from './components/InfoModals';
import { PlacementView } from './components/PlacementView';
import { TacticalGrid } from './components/TacticalGrid';
import { TitleScreen } from './components/TitleScreen';
import { computeProbabilityMap } from './game/ai';
import { soundEngine } from './game/audio';
import { getChallengeById } from './game/education';
import {
  confirmHandoff,
  confirmPlacement,
  cpuAct,
  createMatch,
  endTurn,
  fire,
  isCpuTurn,
  placeFirewall,
  placeHoneypot,
  scanWithNmap,
  setFleet,
  switchOnIds,
  visibleLogs,
} from './game/match';
import { computeAccuracy, getOpponent, getShotsAllowedForTurn, loadGame, saveGame } from './game/rules';
import { AssetId, Coordinate, DEFAULT_CONFIG, GameConfig, GameState, PlayerId, ShotOutcome, STORAGE_KEY_AUTO_INTEL, STORAGE_KEY_SHOW_CLI } from './game/types';

type Tool = 'nmap' | 'honeypot' | 'firewall';
type Modal = { kind: 'help' } | { kind: 'result' } | { kind: 'intel'; assetId: AssetId; fallen: boolean };

const CPU_DELAY_MS = 900;

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const v = window.localStorage.getItem(key);
    return v === null ? fallback : v === 'true';
  } catch {
    return fallback;
  }
}

function writeFlag(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Sin almacenamiento, la preferencia dura hasta cerrar la página
  }
}

const RESULT_TEXT: Record<ShotOutcome['result'], string> = {
  miss: 'sin respuesta',
  hit: 'impacto',
  sunk: 'activo caído',
  blocked: 'bloqueado por el cortafuegos',
  decoy: 'era un señuelo',
};

const describeShots = (outcomes: ShotOutcome[]) =>
  outcomes.map((o) => `${o.coordLabel} ${o.result === 'sunk' ? `${o.assetName} fuera de servicio` : RESULT_TEXT[o.result]}`).join(', ');

function savedSummary(s: GameState | null): string | null {
  if (!s) return null;
  const challenge = getChallengeById(s.config.challengeId);
  const what = challenge ? `Desafío «${challenge.title}»` : s.config.mode === 'cpu' ? 'Partida contra la CPU' : 'Partida de dos personas';
  return `${what} guardada, turno ${s.turn}.`;
}

export default function App() {
  const [game, setGame] = useState<GameState | null>(null);
  const [saved, setSaved] = useState<GameState | null>(loadGame);
  const [config, setConfig] = useState<GameConfig>(DEFAULT_CONFIG);
  /** Tapa los tableros al reanudar una partida de dos personas, hasta que confirme quien juega */
  const [covered, setCovered] = useState(false);
  const [modal, setModal] = useState<Modal | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const [salvo, setSalvo] = useState<Coordinate[]>([]);
  const [heatmap, setHeatmap] = useState(false);
  const [tab, setTab] = useState<'own' | 'target'>('target');
  const [shake, setShake] = useState<PlayerId | null>(null);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [autoIntel, setAutoIntel] = useState(() => readFlag(STORAGE_KEY_AUTO_INTEL, true));
  const [showCli, setShowCli] = useState(() => readFlag(STORAGE_KEY_SHOW_CLI, false));
  const gameRef = useRef<GameState | null>(null);

  /** Único punto por el que cambia la partida: guarda y hace sonar lo que ha pasado */
  const update = useCallback(
    (action: (s: GameState) => GameState) => {
      const prev = gameRef.current;
      if (!prev) return;
      const next = action(prev);
      if (next === prev) return;
      gameRef.current = next;
      setGame(next);
      saveGame(next);
      setSalvo([]);
      setTool(null);

      const shooter = prev.activePlayer;
      const shots = next.lastOutcomes[shooter];
      const fired = shots !== prev.lastOutcomes[shooter] ? (shots ?? []) : [];
      const sunk = fired.find((o) => o.result === 'sunk');
      if (next.phase === 'gameover') {
        if (next.config.mode === 'cpu' && next.winner !== 'p1') soundEngine.playDefeat();
        else soundEngine.playVictory();
        setModal({ kind: 'result' });
      } else if (sunk) {
        soundEngine.playSunk();
        setShake(getOpponent(shooter));
        window.setTimeout(() => setShake(null), 350);
        if (autoIntel && !isCpuTurn(prev)) setModal({ kind: 'intel', assetId: sunk.assetId!, fallen: true });
      } else if (fired.some((o) => o.result === 'hit')) soundEngine.playHit();
      else if (fired.length > 0) soundEngine.playMiss();
      else if (next.players[shooter].nmapScans.length > prev.players[shooter].nmapScans.length) soundEngine.playNmapSweep(next.players[shooter].nmapScans.at(-1)!.detectedCells);
      else soundEngine.playClick();
    },
    [autoIntel]
  );

  const open = (state: GameState, cover: boolean) => {
    gameRef.current = state;
    setGame(state);
    saveGame(state);
    setCovered(cover);
    setModal(null);
    setTool(null);
    setSalvo([]);
    setHeatmap(false);
    setTab('target');
    window.scrollTo(0, 0);
  };

  const backToTitle = () => {
    setSaved(loadGame());
    gameRef.current = null;
    setGame(null);
    setModal(null);
    window.scrollTo(0, 0);
  };

  // La CPU espera mientras haya una ventana abierta
  useEffect(() => {
    if (!game || !isCpuTurn(game) || modal) return;
    const id = window.setTimeout(() => update(cpuAct), CPU_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [game, modal, update]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (modal) setModal(null);
      else setTool(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal]);

  const viewer: PlayerId = game && game.config.mode === 'pvp' && game.phase !== 'gameover' ? game.activePlayer : 'p1';
  const logs = useMemo(() => (game ? visibleLogs(game, viewer) : []), [game, viewer]);
  const rivalState = game?.players[getOpponent(viewer)];
  const weights = useMemo(() => (heatmap && game && rivalState ? computeProbabilityMap(rivalState, game.config.allowAdjacent) : null), [heatmap, game, rivalState]);

  if (!game || !rivalState) {
    return <TitleScreen config={config} savedSummary={savedSummary(saved)} onChange={setConfig} onStart={() => open(createMatch(config), false)} onContinue={() => saved && open(saved, saved.config.mode === 'pvp')} />;
  }

  const { phase } = game;
  const pvp = game.config.mode === 'pvp';
  const me = game.players[viewer];
  const placing = phase === 'placement';
  const over = phase === 'gameover';
  const handoff = covered || phase === 'handoff_placement' || phase === 'handoff_turn';

  if (handoff) {
    const next = game.players[phase === 'placement' || phase === 'handoff_placement' ? game.placementPlayer : game.activePlayer];
    return (
      <main ref={focusDialog} tabIndex={-1} data-testid="handoff" className="soc-canvas-bg min-h-screen flex flex-col items-center justify-center text-center gap-4 p-6 outline-none">
        <img src="./logo.png" alt="" className="w-20 h-20" />
        <h1 className="font-display text-4xl font-bold">Turno de {next.label}</h1>
        <p className="text-slate-200 max-w-md">Pasa el dispositivo a {next.label}. Los tableros están ocultos hasta que pulse el botón.</p>
        <button
          type="button"
          className={btnPrimary}
          onClick={() => {
            setTab('target');
            if (phase === 'handoff_placement' || phase === 'handoff_turn') update(confirmHandoff);
            setCovered(false);
          }}
        >
          Soy {next.label}
        </button>
      </main>
    );
  }

  const myTurn = phase === 'playing' && !isCpuTurn(game);
  const isSalvo = game.config.fireVariant === 'salvo';
  const allowed = getShotsAllowedForTurn(game.config, me, rivalState);
  const challenge = getChallengeById(game.config.challengeId);
  const myShots = game.lastOutcomes[viewer];
  const rivalShots = game.lastOutcomes[rivalState.id];
  const alertAsset = me.ids.alertAssetId;

  const headline = over
    ? 'Partida terminada'
    : phase === 'turn_result'
      ? 'Fin de tu turno'
      : !myTurn
        ? 'Turno de la CPU'
        : tool === 'nmap'
          ? 'Elige en la red rival la zona que quieres escanear'
          : tool === 'honeypot'
            ? 'Elige en tu red una casilla libre para el señuelo'
            : tool === 'firewall'
              ? 'Elige en tu red la zona que quieres proteger'
              : isSalvo
                ? `Elige ${allowed} ${allowed === 1 ? 'casilla' : 'casillas'}`
                : 'Tu turno: elige una casilla de la red rival';

  const clickTarget = (row: number, col: number) => {
    if (!isSalvo) return update((s) => fire(s, [{ row, col }]));
    setSalvo((prev) => {
      if (prev.some((t) => t.row === row && t.col === col)) return prev.filter((t) => t.row !== row || t.col !== col);
      return prev.length < allowed ? [...prev, { row, col }] : prev;
    });
  };

  const pickTool = (t: Tool) => {
    const next = tool === t ? null : t;
    setTool(next);
    setTab(next && next !== 'nmap' ? 'own' : 'target');
  };

  const runOwnTool = (action: (s: GameState) => GameState) => {
    update(action);
    setTab('target');
  };

  const tools = [
    game.config.enableNmap && { id: 'nmap', label: 'Nmap', Icon: Radar, used: me.stats.nmapUsed, run: () => pickTool('nmap') },
    game.config.enableSocTools && { id: 'honeypot', label: 'Señuelo', Icon: Bug, used: me.stats.honeypotUsed, run: () => pickTool('honeypot') },
    game.config.enableSocTools && { id: 'firewall', label: 'Cortafuegos', Icon: Shield, used: me.stats.firewallUsed, run: () => pickTool('firewall') },
    game.config.enableSocTools && { id: 'ids', label: 'IDS', Icon: Bell, used: me.stats.idsUsed, run: () => update(switchOnIds) },
  ].filter((t) => !!t);

  const iconBtn = 'h-10 px-3 inline-flex items-center gap-2 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-sm';

  return (
    <>
      <div className="soc-canvas-bg min-h-screen" inert={modal !== null}>
        <header className="border-b border-slate-800 bg-[#08111c]">
          <div className="max-w-[1400px] mx-auto px-3 sm:px-5 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img src="./logo.png" alt="" className="w-10 h-10" />
              <h1 className="font-display text-2xl font-bold hidden sm:block">GhostPuertos</h1>
              {!placing && <span className="text-sm text-slate-300 whitespace-nowrap">Turno {game.turn}</span>}
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" className={iconBtn} aria-label="Ayuda" onClick={() => setModal({ kind: 'help' })}>
                <BookOpen className="w-4 h-4" /> <span className="hidden sm:inline">Ayuda</span>
              </button>
              <button type="button" className={iconBtn} aria-label={muted ? 'Activar sonido' : 'Silenciar'} onClick={() => setMuted(soundEngine.toggleMute())}>
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button type="button" className={iconBtn} aria-label="Inicio" title="La partida queda guardada" onClick={backToTitle}>
                <House className="w-4 h-4" /> <span className="hidden sm:inline">Inicio</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-[1400px] mx-auto px-3 sm:px-5 py-4">
          {placing ? (
            <PlacementView
              key={game.placementPlayer}
              label={pvp ? `${game.players[game.placementPlayer].label}: que no mire nadie más` : challenge ? challenge.description : 'La CPU ya ha colocado la suya'}
              assets={game.players[game.placementPlayer].assets}
              allowAdjacent={game.config.allowAdjacent}
              onChange={(assets) => update((s) => setFleet(s, assets))}
              onConfirm={() => update(confirmPlacement)}
            />
          ) : (
            <>
              <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-700 bg-[#0b1523] px-4 py-3 md:min-h-[76px]">
                <div role="status" className="min-w-0">
                  <p className="font-semibold">
                    {pvp && !over && `${me.label}. `}
                    {headline}
                  </p>
                  <p className="text-sm text-slate-300">
                    {myShots && (
                      <span className="block">
                        {pvp ? me.label : 'Tú'}: {describeShots(myShots)}
                      </span>
                    )}
                    {rivalShots && (
                      <span className="block">
                        {rivalState.label}: {describeShots(rivalShots)}
                      </span>
                    )}
                    {challenge && !over && <span className="block text-amber-200">Desafío: {challenge.description}{challenge.maxShots ? ` Llevas ${me.stats.shotsFired}.` : ''}</span>}
                    {alertAsset && !over && <span className="block text-amber-300">IDS: han disparado junto al activo marcado en tu red.</span>}
                  </p>
                </div>
                <div className="flex gap-2">
                  {isSalvo && myTurn && !tool && (
                    <button type="button" className={btnPrimary} disabled={salvo.length !== allowed} onClick={() => update((s) => fire(s, salvo))}>
                      Lanzar ráfaga ({salvo.length}/{allowed})
                    </button>
                  )}
                  {tool && (
                    <button type="button" className={iconBtn} onClick={() => pickTool(tool)}>
                      Cancelar
                    </button>
                  )}
                  {phase === 'turn_result' && (
                    <button type="button" className={btnPrimary} onClick={() => update(endTurn)}>
                      Pasar a {rivalState.label}
                    </button>
                  )}
                  {over && (
                    <button type="button" className={btnPrimary} onClick={() => setModal({ kind: 'result' })}>
                      Ver resultado
                    </button>
                  )}
                </div>
              </section>

              <div className="md:hidden grid grid-cols-2 gap-2 mb-3" role="group" aria-label="Tablero visible">
                {(['target', 'own'] as const).map((id) => (
                  <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`py-2.5 rounded-md text-sm font-semibold border ${tab === id ? 'bg-cyan-500/20 border-cyan-400' : 'bg-slate-900 border-slate-700 text-slate-300'}`}>
                    {id === 'target' ? 'Red rival' : 'Tu red'}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_320px] gap-4 items-start">
                <div className={`${tab === 'own' ? '' : 'hidden'} md:block min-w-0`}>
                  <TacticalGrid
                    title={over && pvp ? `Red de ${me.label}` : 'Tu red'}
                    subtitle={pvp ? me.label : 'Lo que ataca la CPU'}
                    variant="own"
                    assets={me.assets}
                    incomingShots={me.incomingShots}
                    shakeActive={shake === viewer}
                    lastShots={rivalShots}
                    honeypotMode={tool === 'honeypot'}
                    firewallMode={tool === 'firewall'}
                    honeypot={me.honeypot}
                    firewallZone={me.firewallZone}
                    idsAlertAssetId={alertAsset}
                    onDeployHoneypot={(r, c) => runOwnTool((s) => placeHoneypot(s, r, c))}
                    onDeployFirewall={(r, c) => runOwnTool((s) => placeFirewall(s, r, c))}
                  />
                </div>
                <div className={`${tab === 'target' ? '' : 'hidden'} md:block min-w-0`}>
                  <TacticalGrid
                    title={over && pvp ? `Red de ${rivalState.label}` : 'Red rival'}
                    subtitle={rivalState.label}
                    variant="target"
                    assets={rivalState.assets}
                    incomingShots={rivalState.incomingShots}
                    revealAllAssets={over}
                    interactive={myTurn && (tool === null || tool === 'nmap')}
                    shakeActive={shake === rivalState.id}
                    lastShots={myShots}
                    nmapMode={tool === 'nmap'}
                    nmapScans={me.nmapScans}
                    salvoTargets={salvo}
                    showHeatmap={heatmap && !over}
                    heatmapWeights={weights}
                    onCellClick={clickTarget}
                    onNmapScan={(r, c) => update((s) => scanWithNmap(s, r, c))}
                  />
                </div>

                <aside className="soc-case rounded-lg p-3 flex flex-col gap-3 min-w-0 md:col-span-2 xl:col-span-1 md:grid md:grid-cols-2 md:gap-x-5 xl:flex" aria-label="Herramientas y estado">
                  <div className="space-y-2">
                    {tools.length > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        {tools.map(({ id, label, Icon, used, run }) => (
                          <button key={id} type="button" disabled={used || !myTurn} aria-pressed={tool === id} onClick={run} className={`px-2.5 py-2.5 rounded-md border text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 ${tool === id ? 'bg-amber-400/20 border-amber-300' : 'bg-slate-900 border-slate-600 enabled:hover:bg-slate-800'}`}>
                            {!used && <Icon className="w-4 h-4 shrink-0" />}
                            {label}
                            {used && <span className="ml-auto text-xs font-normal">{id === 'ids' ? 'activo' : 'usado'}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                    <button type="button" aria-pressed={heatmap} disabled={over} onClick={() => setHeatmap((v) => !v)} className={`w-full px-2.5 py-2.5 rounded-md border text-sm inline-flex items-center gap-2 disabled:opacity-50 ${heatmap ? 'bg-rose-500/20 border-rose-400' : 'bg-slate-900 border-slate-600 hover:bg-slate-800'}`}>
                      <Flame className="w-4 h-4" /> Mapa de probabilidad
                    </button>
                    <p className="text-sm text-slate-300">
                      Disparos: {me.stats.shotsFired} · Precisión: {computeAccuracy(me.stats)} %
                    </p>
                  </div>
                  <FleetStatusPanel title={pvp ? `Activos de ${rivalState.label}` : 'Activos de la CPU'} assets={rivalState.assets} tone="rose" onInspectAsset={(assetId) => setModal({ kind: 'intel', assetId, fallen: false })} />
                  <FleetStatusPanel title="Tus activos" assets={me.assets} tone="cyan" onInspectAsset={(assetId) => setModal({ kind: 'intel', assetId, fallen: false })} />
                  <ConsoleLogPanel
                    logs={logs}
                    showCli={showCli}
                    onToggleCli={() => {
                      writeFlag(STORAGE_KEY_SHOW_CLI, !showCli);
                      setShowCli(!showCli);
                    }}
                  />
                </aside>
              </div>
            </>
          )}
        </main>
      </div>

      {modal?.kind === 'help' && <GlossaryModal onClose={() => setModal(null)} />}
      {modal?.kind === 'intel' && (
        <AssetIntelModal
          assetId={modal.assetId}
          fallen={modal.fallen}
          autoShow={autoIntel}
          onAutoShow={(v) => {
            writeFlag(STORAGE_KEY_AUTO_INTEL, v);
            setAutoIntel(v);
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'result' && over && <GameOverModal game={game} onInspect={() => setModal(null)} onNewGame={backToTitle} />}
    </>
  );
}
