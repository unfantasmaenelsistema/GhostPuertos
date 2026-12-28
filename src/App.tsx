/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Radar,
  Crosshair,
  Settings,
  Pause,
  Play,
  RotateCcw,
  BookOpen,
  Flame,
  Shield,
  Bug,
  BellRing,
} from 'lucide-react';
import { computeProbabilityMap, selectAiShots } from './game/ai';
import { soundEngine } from './game/audio';
import { buildRealCliCommand, getChallengeById } from './game/education';
import {
  activateIdsSensor,
  clearSavedGame,
  computeAccuracy,
  coordKey,
  createPlayerState,
  deployFirewallZone,
  deployHoneypot,
  evaluateChallengeStatus,
  executeNmapScan,
  formatCoord,
  formatNmapRange,
  generateRandomFleet,
  getAliveAssetsCount,
  getOpponent,
  getShotsAllowedForTurn,
  loadGameFromStorage,
  placeAssetOnList,
  resolveShots,
  saveGameToStorage,
} from './game/rules';
import {
  AI_DIFFICULTY_META,
  AssetId,
  ConsoleLogEntry,
  Coordinate,
  DEFAULT_CONFIG,
  GameConfig,
  GamePhase,
  NETWORK_ASSETS,
  Orientation,
  PlayerId,
  PlayerState,
  SavedGameState,
  STORAGE_KEY_AUTO_INTEL,
  STORAGE_KEY_SHOW_CLI,
  TacticalToolMode,
} from './game/types';
import { AssetIntelModal } from './components/AssetIntelModal';
import { ConfigModal } from './components/ConfigModal';
import { ConsoleLogPanel } from './components/ConsoleLogPanel';
import { FleetStatusPanel } from './components/FleetStatusPanel';
import { GameOverModal } from './components/GameOverModal';
import { GlossaryModal } from './components/GlossaryModal';
import { HandoffScreen } from './components/HandoffScreen';
import { PortscanLogoMark } from './components/NetworkAssetSvg';
import { PlacementDock } from './components/PlacementDock';
import { TacticalGrid } from './components/TacticalGrid';

function buildFreshPlayers(config: GameConfig): Record<PlayerId, PlayerState> {
  return {
    p1: createPlayerState('p1', config.mode === 'cpu' ? 'Tú' : 'Operador 1', []),
    p2: createPlayerState(
      'p2',
      config.mode === 'cpu' ? `CPU (${AI_DIFFICULTY_META[config.difficulty].label})` : 'Operador 2',
      config.mode === 'cpu' ? generateRandomFleet(config.allowAdjacent) : []
    ),
  };
}

function createLogEntry(
  turn: number,
  actor: string,
  text: string,
  kind: ConsoleLogEntry['kind'],
  command?: string
): ConsoleLogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    turn,
    actor,
    text,
    command,
    kind,
    timestamp: Date.now(),
  };
}

function loadBoolPref(key: string, defaultVal: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return defaultVal;
    return raw === '1';
  } catch {
    return defaultVal;
  }
}

export default function App() {
  const [config, setConfig] = useState<GameConfig>(DEFAULT_CONFIG);
  const [phase, setPhase] = useState<GamePhase>('title');
  const [turn, setTurn] = useState<number>(1);
  const [activePlayer, setActivePlayer] = useState<PlayerId>('p1');
  const [placementPlayer, setPlacementPlayer] = useState<PlayerId>('p1');
  const [nextTurnPlayer, setNextTurnPlayer] = useState<PlayerId>('p2');
  const [handoffMessage, setHandoffMessage] = useState<string>('');
  const [handoffSubtext, setHandoffSubtext] = useState<string>('');
  const [players, setPlayers] = useState<Record<PlayerId, PlayerState>>(() =>
    buildFreshPlayers(DEFAULT_CONFIG)
  );
  const [logs, setLogs] = useState<ConsoleLogEntry[]>([]);
  const [winner, setWinner] = useState<PlayerId | null>(null);
  const [challengeOutcome, setChallengeOutcome] = useState<'won' | 'failed' | null>(null);
  const [lastShotBy, setLastShotBy] = useState<Partial<Record<PlayerId, Coordinate>>>({});

  // UI transient & educational states
  const [savedGame, setSavedGame] = useState<SavedGameState | null>(() => loadGameFromStorage());
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [selectedAssetId, setSelectedAssetId] = useState<AssetId | null>('datacenter');
  const [orientation, setOrientation] = useState<Orientation>('H');
  const [toolMode, setToolMode] = useState<TacticalToolMode>('none');
  const [showHeatmap, setShowHeatmap] = useState<boolean>(false);
  const [showCli, setShowCli] = useState<boolean>(() => loadBoolPref(STORAGE_KEY_SHOW_CLI, false));
  const [autoShowIntel, setAutoShowIntel] = useState<boolean>(() =>
    loadBoolPref(STORAGE_KEY_AUTO_INTEL, true)
  );
  const [intelModal, setIntelModal] = useState<{ assetId: AssetId; contextLabel?: string } | null>(
    null
  );
  const [showGlossary, setShowGlossary] = useState<boolean>(false);
  const [idsAlertAssetId, setIdsAlertAssetId] = useState<AssetId | null>(null);
  const [salvoTargets, setSalvoTargets] = useState<Coordinate[]>([]);
  const [isCpuThinking, setIsCpuThinking] = useState<boolean>(false);
  const [mobileTab, setMobileTab] = useState<'target' | 'own'>('target');
  const [bannerText, setBannerText] = useState<string>('');
  const [shakeOwn, setShakeOwn] = useState<boolean>(false);
  const [shakeTarget, setShakeTarget] = useState<boolean>(false);
  const [paused, setPaused] = useState<boolean>(false);
  const [showGameOverModal, setShowGameOverModal] = useState<boolean>(false);

  const cpuTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const idsTimerRef = useRef<number | null>(null);

  const clearCpuTimer = useCallback(() => {
    if (cpuTimerRef.current !== null) {
      window.clearTimeout(cpuTimerRef.current);
      cpuTimerRef.current = null;
    }
  }, []);

  const flashBanner = useCallback((text: string) => {
    setBannerText(text);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setBannerText('');
      bannerTimerRef.current = null;
    }, 2800);
  }, []);

  const triggerShake = useCallback((board: 'own' | 'target') => {
    if (board === 'own') {
      setShakeOwn(true);
      window.setTimeout(() => setShakeOwn(false), 360);
    } else {
      setShakeTarget(true);
      window.setTimeout(() => setShakeTarget(false), 360);
    }
  }, []);

  const triggerIdsHighlight = useCallback((assetId: AssetId) => {
    setIdsAlertAssetId(assetId);
    if (idsTimerRef.current !== null) {
      window.clearTimeout(idsTimerRef.current);
    }
    idsTimerRef.current = window.setTimeout(() => {
      setIdsAlertAssetId(null);
      idsTimerRef.current = null;
    }, 3400);
  }, []);

  const toggleShowCli = useCallback(() => {
    setShowCli((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY_SHOW_CLI, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const updateAutoShowIntel = useCallback((enabled: boolean) => {
    setAutoShowIntel(enabled);
    try {
      window.localStorage.setItem(STORAGE_KEY_AUTO_INTEL, enabled ? '1' : '0');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const bodyState = paused
      ? 'paused'
      : phase === 'title'
        ? 'title'
        : phase === 'gameover'
          ? 'gameover'
          : 'playing';
    document.body.dataset.state = bodyState;
  }, [phase, paused]);

  // ?autostart=1 support for direct combat entry
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const p1Fleet = generateRandomFleet(DEFAULT_CONFIG.allowAdjacent);
      const p2Fleet = generateRandomFleet(DEFAULT_CONFIG.allowAdjacent);
      setConfig(DEFAULT_CONFIG);
      setPlayers({
        p1: createPlayerState('p1', 'Tú', p1Fleet),
        p2: createPlayerState(
          'p2',
          `CPU (${AI_DIFFICULTY_META[DEFAULT_CONFIG.difficulty].label})`,
          p2Fleet
        ),
      });
      setPhase('playing');
      setActivePlayer('p1');
      setTurn(1);
      setLogs([
        createLogEntry(
          1,
          'SYS',
          'Operación iniciada. Red objetivo lista para escaneo.',
          'turn',
          'nmap -sn 10.0.0.0/24'
        ),
      ]);
      setWinner(null);
      setChallengeOutcome(null);
      setShowGameOverModal(false);
    }
  }, []);

  // Auto-save active match
  useEffect(() => {
    if (phase === 'title' || phase === 'gameover') return;
    const payload: SavedGameState = {
      version: 2,
      config,
      phase,
      turn,
      activePlayer,
      placementPlayer,
      nextTurnPlayer,
      handoffMessage,
      handoffSubtext,
      players,
      logs: logs.slice(-140),
      winner,
      lastShotBy,
      challengeOutcome,
      savedAt: Date.now(),
    };
    saveGameToStorage(payload);
    setSavedGame(payload);
  }, [
    config,
    phase,
    turn,
    activePlayer,
    placementPlayer,
    nextTurnPlayer,
    handoffMessage,
    handoffSubtext,
    players,
    logs,
    winner,
    lastShotBy,
    challengeOutcome,
  ]);

  useEffect(() => {
    return () => {
      clearCpuTimer();
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
      if (idsTimerRef.current !== null) window.clearTimeout(idsTimerRef.current);
    };
  }, [clearCpuTimer]);

  const toggleMute = useCallback(() => {
    setMuted(soundEngine.toggleMute());
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (inInput) return;

      if (e.key === 'Escape') {
        if (intelModal) {
          setIntelModal(null);
          return;
        }
        if (showGlossary) {
          setShowGlossary(false);
          return;
        }
        if (toolMode !== 'none') {
          setToolMode('none');
          return;
        }
      }

      if (phase === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        if (target?.tagName === 'BUTTON') return;
        e.preventDefault();
        handleStartNewGame();
        return;
      }

      if (e.key.toLowerCase() === 'm') {
        toggleMute();
        return;
      }

      if (phase === 'placement' && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setOrientation((prev) => (prev === 'H' ? 'V' : 'H'));
        soundEngine.playClick();
        return;
      }

      if (
        (phase === 'playing' || phase === 'placement') &&
        (e.key === 'Escape' || e.key.toLowerCase() === 'p')
      ) {
        setPaused((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleStartNewGame = useCallback(() => {
    clearCpuTimer();
    clearSavedGame();
    setSavedGame(null);
    const fresh = buildFreshPlayers(config);
    setPlayers(fresh);
    setTurn(1);
    setActivePlayer('p1');
    setPlacementPlayer('p1');
    setNextTurnPlayer('p2');
    setSelectedAssetId('datacenter');
    setOrientation('H');
    setToolMode('none');
    setSalvoTargets([]);
    setIsCpuThinking(false);
    setWinner(null);
    setChallengeOutcome(null);
    setIntelModal(null);
    setIdsAlertAssetId(null);
    setLastShotBy({});
    const ch = getChallengeById(config.challengeId);
    setLogs([
      createLogEntry(
        1,
        'SYS',
        ch
          ? `Desafío "${ch.title}": ${ch.description}`
          : `Despliega tus 5 activos en la red propia (${config.allowAdjacent ? 'adyacencia permitida' : 'sin adyacencia'}).`,
        'system'
      ),
    ]);
    setPaused(false);
    setShowGameOverModal(false);
    setMobileTab('own');
    setPhase('placement');
    soundEngine.playSonarPing(760);
  }, [clearCpuTimer, config]);

  const handleResumeSaved = useCallback(() => {
    if (!savedGame) return;
    clearCpuTimer();
    setConfig(savedGame.config);
    setPhase(savedGame.phase);
    setTurn(savedGame.turn);
    setActivePlayer(savedGame.activePlayer);
    setPlacementPlayer(savedGame.placementPlayer);
    setNextTurnPlayer(savedGame.nextTurnPlayer);
    setHandoffMessage(savedGame.handoffMessage);
    setHandoffSubtext(savedGame.handoffSubtext);
    setPlayers(savedGame.players);
    setLogs(savedGame.logs);
    setWinner(savedGame.winner);
    setChallengeOutcome(savedGame.challengeOutcome ?? null);
    setLastShotBy(savedGame.lastShotBy || {});
    setToolMode('none');
    setSalvoTargets([]);
    setIsCpuThinking(false);
    setPaused(false);
    setShowGameOverModal(false);
    setMobileTab(savedGame.phase === 'placement' ? 'own' : 'target');
    soundEngine.playSonarPing(880);
  }, [clearCpuTimer, savedGame]);

  const handleReturnToConfig = useCallback(() => {
    clearCpuTimer();
    setIsCpuThinking(false);
    setPaused(false);
    setShowGameOverModal(false);
    setToolMode('none');
    setSalvoTargets([]);
    setIntelModal(null);
    setSavedGame(loadGameFromStorage());
    setPhase('title');
  }, [clearCpuTimer]);

  // --- Placement Handlers ---
  const handlePlaceAsset = useCallback(
    (assetId: AssetId, row: number, col: number, forcedOrientation?: Orientation) => {
      const orient = forcedOrientation ?? orientation;
      setPlayers((prev) => {
        const current = prev[placementPlayer];
        const nextAssets = placeAssetOnList(
          current.assets,
          assetId,
          row,
          col,
          orient,
          config.allowAdjacent
        );
        if (!nextAssets) return prev;
        soundEngine.playSonarPing(640);
        const remaining = NETWORK_ASSETS.find(
          (def) => !nextAssets.some((a) => a.assetId === def.id)
        );
        setSelectedAssetId(remaining ? remaining.id : null);
        return {
          ...prev,
          [placementPlayer]: {
            ...current,
            assets: nextAssets,
          },
        };
      });
    },
    [config.allowAdjacent, orientation, placementPlayer]
  );

  const handleRotatePlacedAsset = useCallback(
    (assetId: AssetId) => {
      setPlayers((prev) => {
        const current = prev[placementPlayer];
        const target = current.assets.find((a) => a.assetId === assetId);
        if (!target) return prev;
        const nextOrient: Orientation = target.orientation === 'H' ? 'V' : 'H';
        const nextAssets = placeAssetOnList(
          current.assets,
          assetId,
          target.row,
          target.col,
          nextOrient,
          config.allowAdjacent
        );
        if (!nextAssets) {
          flashBanner('No hay espacio para rotar ese activo ahí');
          return prev;
        }
        soundEngine.playClick();
        return {
          ...prev,
          [placementPlayer]: {
            ...current,
            assets: nextAssets,
          },
        };
      });
    },
    [config.allowAdjacent, flashBanner, placementPlayer]
  );

  const handlePickUpPlacedAsset = useCallback(
    (assetId: AssetId) => {
      const current = players[placementPlayer];
      const target = current.assets.find((a) => a.assetId === assetId);
      if (target) {
        setOrientation(target.orientation);
      }
      setSelectedAssetId(assetId);
      soundEngine.playClick();
    },
    [placementPlayer, players]
  );

  const handleRandomizePlacement = useCallback(() => {
    const fleet = generateRandomFleet(config.allowAdjacent);
    setPlayers((prev) => ({
      ...prev,
      [placementPlayer]: {
        ...prev[placementPlayer],
        assets: fleet,
      },
    }));
    setSelectedAssetId(null);
    soundEngine.playSonarPing(820);
  }, [config.allowAdjacent, placementPlayer]);

  const handleClearPlacement = useCallback(() => {
    setPlayers((prev) => ({
      ...prev,
      [placementPlayer]: {
        ...prev[placementPlayer],
        assets: [],
      },
    }));
    setSelectedAssetId('datacenter');
    soundEngine.playClick();
  }, [placementPlayer]);

  const handleStartOperation = useCallback(() => {
    const current = players[placementPlayer];
    if (current.assets.length !== NETWORK_ASSETS.length) return;

    if (config.mode === 'pvp' && placementPlayer === 'p1') {
      setPlacementPlayer('p2');
      setSelectedAssetId('datacenter');
      setOrientation('H');
      setHandoffMessage('Cambio de turno — Pasa el control al Operador 2');
      setHandoffSubtext('Operador 2 debe desplegar su infraestructura secreta.');
      setPhase('handoff_placement');
      soundEngine.playSonarPing(580);
      return;
    }

    if (config.mode === 'pvp' && placementPlayer === 'p2') {
      setActivePlayer('p1');
      setNextTurnPlayer('p1');
      setTurn(1);
      setHandoffMessage('Cambio de turno — Pasa el control al Operador 1');
      setHandoffSubtext('Ambas redes desplegadas. Inicia el escaneo de puertos.');
      setLogs([
        createLogEntry(
          1,
          'SYS',
          'Ambas redes desplegadas. Turno de Operador 1.',
          'turn',
          'nmap -sn 10.0.0.0/24'
        ),
      ]);
      setPhase('handoff_turn');
      setMobileTab('target');
      soundEngine.playSonarPing(960);
      return;
    }

    setActivePlayer('p1');
    setTurn(1);
    const ch = getChallengeById(config.challengeId);
    setLogs([
      createLogEntry(
        1,
        'SYS',
        ch
          ? `Desafío iniciado: ${ch.title}.`
          : `Operación iniciada vs ${AI_DIFFICULTY_META[config.difficulty].label}. Selecciona coordenadas en Red Objetivo.`,
        'turn',
        'nmap -sn 10.0.0.0/24'
      ),
    ]);
    setMobileTab('target');
    setPhase('playing');
    soundEngine.playSonarPing(980);
  }, [config.challengeId, config.difficulty, config.mode, placementPlayer, players]);

  // --- Combat Helpers ---
  const appendOutcomesToLogs = useCallback(
    (
      turnNum: number,
      actorLabel: string,
      outcomes: ReturnType<typeof resolveShots>['outcomes']
    ): ConsoleLogEntry[] => {
      const entries: ConsoleLogEntry[] = [];
      for (const o of outcomes) {
        if (o.result === 'blocked') {
          entries.push(
            createLogEntry(
              turnNum,
              actorLabel,
              `${o.coordLabel}: BLOQUEADO POR FIREWALL ACL`,
              'defense',
              buildRealCliCommand('blocked', o.coordLabel)
            )
          );
        } else if (o.result === 'decoy') {
          entries.push(
            createLogEntry(
              turnNum,
              actorLabel,
              `${o.coordLabel}: HONEYPOT ACTIVADO (señuelo sin daño)`,
              'alert',
              buildRealCliCommand('decoy', o.coordLabel)
            )
          );
        } else if (o.result === 'miss') {
          entries.push(
            createLogEntry(
              turnNum,
              actorLabel,
              `${o.coordLabel}: TIMEOUT (AGUA)`,
              'miss',
              buildRealCliCommand('miss', o.coordLabel)
            )
          );
          if (o.idsAlertAsset) {
            entries.push(
              createLogEntry(
                turnNum,
                'IDS',
                `Alerta cerca de ${o.idsAlertAsset.assetName} (${o.coordLabel})`,
                'alert',
                buildRealCliCommand('ids_alert', o.coordLabel, o.idsAlertAsset.portLabel)
              )
            );
          }
        } else if (o.result === 'hit') {
          const port = o.portLabel ? `PORT ${o.portLabel.split('/')[0]}` : 'PORT';
          entries.push(
            createLogEntry(
              turnNum,
              actorLabel,
              `${o.coordLabel}: ${port} OPEN (IMPACTO)`,
              'hit',
              buildRealCliCommand('hit', o.coordLabel, o.portLabel)
            )
          );
        } else if (o.result === 'sunk') {
          entries.push(
            createLogEntry(
              turnNum,
              actorLabel,
              `${o.coordLabel}: SERVICIO CAÍDO — ${o.assetName ?? 'Activo'}`,
              'sunk',
              buildRealCliCommand('sunk', o.coordLabel, o.portLabel)
            )
          );
        }
      }
      return entries;
    },
    []
  );

  const playFeedbackForOutcomes = useCallback(
    (outcomes: ReturnType<typeof resolveShots>['outcomes'], board: 'own' | 'target') => {
      const anySunk = outcomes.some((o) => o.result === 'sunk');
      const anyHit = outcomes.some((o) => o.result === 'hit');
      const anyBlocked = outcomes.some((o) => o.result === 'blocked');
      const anyDecoy = outcomes.some((o) => o.result === 'decoy');
      if (anySunk) {
        soundEngine.playSunk();
        triggerShake(board);
      } else if (anyHit) {
        soundEngine.playHit();
      } else if (anyDecoy) {
        soundEngine.playNmapSweep(2);
      } else if (anyBlocked) {
        soundEngine.playSonarPing(1040);
      } else {
        soundEngine.playMiss();
      }
    },
    [triggerShake]
  );

  const finishGame = useCallback(
    (winningPlayer: PlayerId, outcome: 'won' | 'failed' | null = null) => {
      clearCpuTimer();
      clearSavedGame();
      setSavedGame(null);
      setWinner(winningPlayer);
      setChallengeOutcome(outcome);
      setIsCpuThinking(false);
      setToolMode('none');
      setSalvoTargets([]);
      setPhase('gameover');
      setShowGameOverModal(true);
      const lost = outcome === 'failed' || (config.mode === 'cpu' && winningPlayer === 'p2');
      if (lost) {
        soundEngine.playDefeat();
      } else {
        soundEngine.playVictory();
      }
    },
    [clearCpuTimer, config.mode]
  );

  const runCpuTurn = useCallback(
    (latestPlayers: Record<PlayerId, PlayerState>, currentTurn: number) => {
      setIsCpuThinking(true);
      const delay = 580 + Math.floor(Math.random() * 280);

      cpuTimerRef.current = window.setTimeout(() => {
        cpuTimerRef.current = null;
        const cpuState = latestPlayers.p2;
        const humanState = latestPlayers.p1;
        const shotCount = getShotsAllowedForTurn(config, cpuState, humanState);
        const picks = selectAiShots(
          config.difficulty,
          humanState,
          shotCount,
          config.allowAdjacent
        );

        if (picks.length === 0) {
          setIsCpuThinking(false);
          return;
        }

        const result = resolveShots(cpuState, humanState, picks);
        const nextPlayersState: Record<PlayerId, PlayerState> = {
          p1: result.nextDefender,
          p2: result.nextAttacker,
        };

        setPlayers(nextPlayersState);
        setLastShotBy((prev) => ({ ...prev, p2: picks[picks.length - 1] }));
        const newLogs = appendOutcomesToLogs(currentTurn, 'CPU', result.outcomes);
        setLogs((prev) => [...prev, ...newLogs]);
        playFeedbackForOutcomes(result.outcomes, 'own');

        const idsAlert = result.outcomes.find((o) => o.idsAlertAsset)?.idsAlertAsset;
        if (idsAlert) {
          triggerIdsHighlight(idsAlert.assetId);
          flashBanner(`IDS: escaneo detectado cerca de ${idsAlert.assetName}`);
        }

        const sunkOutcome = result.outcomes.find((o) => o.result === 'sunk');
        if (sunkOutcome) {
          flashBanner(`CPU derribó tu ${sunkOutcome.assetName}`);
        } else if (result.outcomes.some((o) => o.result === 'decoy')) {
          flashBanner('¡Honeypot activado! CPU mordió el señuelo');
        } else if (result.outcomes.some((o) => o.result === 'blocked')) {
          flashBanner('Firewall ACL bloqueó el escaneo rival');
        }

        if (config.challengeId) {
          const chStatus = evaluateChallengeStatus(config, nextPlayersState.p1, nextPlayersState.p2);
          if (chStatus === 'failed') {
            finishGame('p2', 'failed');
            return;
          }
        }

        if (result.allDefeated) {
          setLogs((prev) => [
            ...prev,
            createLogEntry(currentTurn, 'SYS', 'Red propia comprometida. Derrota.', 'sunk'),
          ]);
          finishGame('p2', config.challengeId ? 'failed' : null);
          return;
        }

        const cpuGetsExtraTurn =
          config.fireVariant === 'classic' && config.extraTurnOnHit && result.anyHit;

        if (cpuGetsExtraTurn) {
          flashBanner('CPU acertó — dispara otra vez');
          runCpuTurn(nextPlayersState, currentTurn);
          return;
        }

        setIsCpuThinking(false);
        setActivePlayer('p1');
        setTurn(currentTurn + 1);
      }, delay);
    },
    [
      appendOutcomesToLogs,
      config,
      finishGame,
      flashBanner,
      playFeedbackForOutcomes,
      triggerIdsHighlight,
    ]
  );

  useEffect(() => {
    if (
      phase === 'playing' &&
      !paused &&
      config.mode === 'cpu' &&
      activePlayer === 'p2' &&
      !isCpuThinking &&
      cpuTimerRef.current === null
    ) {
      runCpuTurn(players, turn);
    }
  }, [activePlayer, config.mode, isCpuThinking, paused, phase, players, runCpuTurn, turn]);

  const commitPlayerShots = useCallback(
    (targets: Coordinate[]) => {
      if (phase !== 'playing' || isCpuThinking || targets.length === 0) return;

      const attackerId = activePlayer;
      const defenderId = getOpponent(attackerId);
      const attacker = players[attackerId];
      const defender = players[defenderId];

      const result = resolveShots(attacker, defender, targets);
      if (result.outcomes.length === 0) return;

      const nextPlayersState: Record<PlayerId, PlayerState> = {
        ...players,
        [attackerId]: result.nextAttacker,
        [defenderId]: result.nextDefender,
      };

      setPlayers(nextPlayersState);
      setSalvoTargets([]);
      setToolMode('none');
      setLastShotBy((prev) => ({ ...prev, [attackerId]: targets[targets.length - 1] }));

      const newLogs = appendOutcomesToLogs(turn, attacker.label, result.outcomes);
      setLogs((prev) => [...prev, ...newLogs]);
      playFeedbackForOutcomes(result.outcomes, 'target');

      const sunkOutcome = result.outcomes.find((o) => o.result === 'sunk' && o.assetId);
      if (sunkOutcome && sunkOutcome.assetId) {
        flashBanner(`¡SERVICIO CAÍDO! ${sunkOutcome.assetName}`);
        if (autoShowIntel) {
          setIntelModal({
            assetId: sunkOutcome.assetId,
            contextLabel: `Servicio enemigo derribado · ${sunkOutcome.coordLabel}`,
          });
        }
      }

      // Challenge evaluation check
      if (config.challengeId && attackerId === 'p1') {
        const chStatus = evaluateChallengeStatus(config, nextPlayersState.p1, nextPlayersState.p2);
        if (chStatus === 'won') {
          setIntelModal(null);
          finishGame('p1', 'won');
          return;
        }
        if (chStatus === 'failed') {
          setIntelModal(null);
          finishGame('p2', 'failed');
          return;
        }
      }

      if (result.allDefeated) {
        setLogs((prev) => [
          ...prev,
          createLogEntry(
            turn,
            'SYS',
            `¡${attacker.label} derribó los 5 activos rivales!`,
            'turn'
          ),
        ]);
        setIntelModal(null);
        finishGame(attackerId, config.challengeId ? (attackerId === 'p1' ? 'won' : 'failed') : null);
        return;
      }

      const getsExtraTurn =
        config.fireVariant === 'classic' && config.extraTurnOnHit && result.anyHit;

      if (getsExtraTurn) {
        if (!sunkOutcome) {
          flashBanner('¡IMPACTO! Turno extra');
        }
        return;
      }

      if (config.mode === 'cpu') {
        setActivePlayer('p2');
        runCpuTurn(nextPlayersState, turn);
      } else {
        const nextP = defenderId;
        const nextTurn = nextP === 'p1' ? turn + 1 : turn;
        setTurn(nextTurn);
        setNextTurnPlayer(nextP);
        setHandoffMessage(`Cambio de turno — Pasa el control al ${players[nextP].label}`);
        setHandoffSubtext(
          sunkOutcome
            ? `En el turno anterior cayó: ${sunkOutcome.assetName}.`
            : `Siguiente turno: ${players[nextP].label}.`
        );
        setIntelModal(null);
        setPhase('handoff_turn');
      }
    },
    [
      activePlayer,
      appendOutcomesToLogs,
      autoShowIntel,
      config,
      finishGame,
      flashBanner,
      isCpuThinking,
      phase,
      playFeedbackForOutcomes,
      players,
      runCpuTurn,
      turn,
    ]
  );

  const handleTargetCellClick = useCallback(
    (row: number, col: number) => {
      if (phase !== 'playing' || isCpuThinking) return;
      if (config.mode === 'cpu' && activePlayer !== 'p1') return;

      const defender = players[getOpponent(activePlayer)];
      if (defender.incomingShots[coordKey(row, col)]) return;

      if (config.fireVariant === 'classic') {
        commitPlayerShots([{ row, col }]);
        return;
      }

      const allowed = getShotsAllowedForTurn(config, players[activePlayer], defender);
      setSalvoTargets((prev) => {
        const idx = prev.findIndex((t) => t.row === row && t.col === col);
        if (idx >= 0) {
          soundEngine.playClick();
          return prev.filter((_, i) => i !== idx);
        }
        if (prev.length >= allowed) {
          flashBanner(`Ráfaga completa (${allowed}/${allowed}). Pulsa Lanzar Ráfaga.`);
          return prev;
        }
        soundEngine.playClick();
        return [...prev, { row, col }];
      });
    },
    [activePlayer, commitPlayerShots, config, flashBanner, isCpuThinking, phase, players]
  );

  const handleNmapScan = useCallback(
    (originRow: number, originCol: number) => {
      if (phase !== 'playing' || isCpuThinking || !config.enableNmap) return;
      const attackerId = activePlayer;
      const defenderId = getOpponent(attackerId);
      const attacker = players[attackerId];
      if (attacker.stats.nmapUsed) return;

      const { nextAttacker, scan } = executeNmapScan(
        attacker,
        players[defenderId],
        originRow,
        originCol,
        turn
      );

      setPlayers((prev) => ({ ...prev, [attackerId]: nextAttacker }));
      setToolMode('none');
      soundEngine.playNmapSweep(scan.detectedCells);

      const rangeText = formatNmapRange(scan.row, scan.col);
      const msg =
        scan.detectedCells > 0
          ? `NMAP ${rangeText}: ${scan.detectedCells} nodo${scan.detectedCells > 1 ? 's' : ''} detectado${scan.detectedCells > 1 ? 's' : ''}`
          : `NMAP ${rangeText}: Sin señal (zona limpia)`;

      setLogs((prev) => [
        ...prev,
        createLogEntry(
          turn,
          attacker.label,
          msg,
          'nmap',
          buildRealCliCommand('nmap', formatCoord(scan.row, scan.col))
        ),
      ]);
      flashBanner(msg);
    },
    [activePlayer, config.enableNmap, flashBanner, isCpuThinking, phase, players, turn]
  );

  const handleDeployHoneypot = useCallback(
    (row: number, col: number) => {
      if (phase !== 'playing' || isCpuThinking || !config.enableSocTools) return;
      const current = players[activePlayer];
      if (current.stats.honeypotUsed) return;
      const updated = deployHoneypot(current, row, col);
      if (!updated) {
        flashBanner('El Honeypot debe colocarse en una casilla vacía libre de activos');
        return;
      }
      setPlayers((prev) => ({ ...prev, [activePlayer]: updated }));
      setToolMode('none');
      soundEngine.playSonarPing(680);
      const coord = formatCoord(row, col);
      setLogs((prev) => [
        ...prev,
        createLogEntry(
          turn,
          current.label,
          `Honeypot desplegado en ${coord}`,
          'defense',
          buildRealCliCommand('honeypot', coord)
        ),
      ]);
      flashBanner(`Honeypot activo en ${coord}`);
    },
    [activePlayer, config.enableSocTools, flashBanner, isCpuThinking, phase, players, turn]
  );

  const handleDeployFirewall = useCallback(
    (originRow: number, originCol: number) => {
      if (phase !== 'playing' || isCpuThinking || !config.enableSocTools) return;
      const current = players[activePlayer];
      if (current.stats.firewallUsed) return;
      const updated = deployFirewallZone(current, originRow, originCol);
      setPlayers((prev) => ({ ...prev, [activePlayer]: updated }));
      setToolMode('none');
      soundEngine.playSonarPing(960);
      const range = formatNmapRange(updated.firewallZone!.row, updated.firewallZone!.col);
      setLogs((prev) => [
        ...prev,
        createLogEntry(
          turn,
          current.label,
          `Firewall ACL activo en ${range} (2 turnos)`,
          'defense',
          buildRealCliCommand('firewall', formatCoord(updated.firewallZone!.row, updated.firewallZone!.col))
        ),
      ]);
      flashBanner(`Firewall ACL activo (${range} · 2 turnos)`);
    },
    [activePlayer, config.enableSocTools, flashBanner, isCpuThinking, phase, players, turn]
  );

  const handleActivateIds = useCallback(() => {
    if (phase !== 'playing' || isCpuThinking || !config.enableSocTools) return;
    const current = players[activePlayer];
    if (current.stats.idsUsed) return;
    const updated = activateIdsSensor(current);
    setPlayers((prev) => ({ ...prev, [activePlayer]: updated }));
    soundEngine.playSonarPing(1080);
    setLogs((prev) => [
      ...prev,
      createLogEntry(
        turn,
        current.label,
        'Sensor IDS activado (alerta ante escaneos adyacentes)',
        'defense',
        buildRealCliCommand('ids', 'A1')
      ),
    ]);
    flashBanner('IDS activo: te avisará de escaneos cercanos');
  }, [activePlayer, config.enableSocTools, flashBanner, isCpuThinking, phase, players, turn]);

  // Derived view models
  const viewPlayerId: PlayerId =
    phase === 'placement'
      ? placementPlayer
      : phase === 'gameover'
        ? 'p1'
        : config.mode === 'cpu'
          ? 'p1'
          : activePlayer;
  const enemyPlayerId: PlayerId = getOpponent(viewPlayerId);

  const ownState = players[viewPlayerId];
  const enemyState = players[enemyPlayerId];

  const shotsAllowed = useMemo(() => {
    if (phase !== 'playing') return 0;
    return getShotsAllowedForTurn(config, ownState, enemyState);
  }, [config, enemyState, ownState, phase]);

  const heatmapWeights = useMemo(() => {
    if (!showHeatmap || phase !== 'playing') return null;
    return computeProbabilityMap(enemyState, config.allowAdjacent);
  }, [config.allowAdjacent, enemyState, phase, showHeatmap]);

  const accuracy = computeAccuracy(ownState.stats);
  const isCombatInteractive =
    phase === 'playing' &&
    !paused &&
    !isCpuThinking &&
    (config.mode === 'pvp' || activePlayer === 'p1');

  const canUseNmap = isCombatInteractive && config.enableNmap && !ownState.stats.nmapUsed;
  const canUseHoneypot = isCombatInteractive && config.enableSocTools && !ownState.stats.honeypotUsed;
  const canUseFirewall = isCombatInteractive && config.enableSocTools && !ownState.stats.firewallUsed;
  const canUseIds = isCombatInteractive && config.enableSocTools && !ownState.stats.idsUsed;

  const activeChallenge = getChallengeById(config.challengeId);

  const turnStatusLabel = useMemo(() => {
    if (phase === 'title') return 'Configuración inicial';
    if (phase === 'placement') return `Despliegue · ${ownState.label}`;
    if (phase === 'gameover') {
      return winner === 'p1' || config.mode === 'pvp'
        ? `Fin · Ganó ${players[winner!].label}`
        : 'Fin · Derrota';
    }
    if (config.mode === 'cpu') {
      return activePlayer === 'p1' ? 'Tu turno de escaneo' : 'CPU escaneando...';
    }
    return `Turno de ${players[activePlayer].label}`;
  }, [activePlayer, config.mode, ownState.label, phase, players, winner]);

  return (
    <div className="soc-canvas-bg min-h-screen flex flex-col text-slate-100">
      {/* Compact Game Shell Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#060d16]/95 px-3 sm:px-5 h-13 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <PortscanLogoMark className="w-7 h-7 shrink-0" />
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-display text-xl font-bold tracking-wider uppercase text-slate-100 whitespace-nowrap">
              PORTSCAN
            </span>
            <span className="hidden sm:inline font-mono text-[11px] text-slate-400 truncate">
              Guerra de Redes
            </span>
          </div>
        </div>

        {/* Live Turn Readout */}
        <div
          className="hidden md:flex items-center gap-3 font-mono text-xs tabular-nums"
          data-testid="turn-indicator"
        >
          <span className="text-slate-400">T-{String(turn).padStart(2, '0')}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span
            className={
              isCpuThinking
                ? 'text-amber-300'
                : phase === 'gameover'
                  ? 'text-emerald-300'
                  : 'text-cyan-300 font-semibold'
            }
          >
            {turnStatusLabel}
          </span>
          {config.fireVariant === 'salvo' && phase === 'playing' && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-amber-300">
                Ráfaga {salvoTargets.length}/{shotsAllowed}
              </span>
            </>
          )}
        </div>

        {/* Utility Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setShowGlossary(true);
            }}
            data-testid="open-glossary-btn"
            aria-label="Glosario de ciberseguridad"
            title="Glosario y guía"
            className="h-8 px-2.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Glosario</span>
          </button>

          {phase === 'playing' || phase === 'placement' ? (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setPaused((prev) => !prev);
              }}
              aria-label="Pausar partida"
              title="Pausar (Esc / P)"
              className="w-8 h-8 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center transition-colors"
            >
              <Pause className="w-4 h-4" />
            </button>
          ) : null}

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              handleReturnToConfig();
            }}
            aria-label="Configuración y nueva partida"
            title="Configuración"
            className="w-8 h-8 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              toggleMute();
            }}
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
            title={muted ? 'Activar sonido (M)' : 'Silenciar (M)'}
            className={`w-8 h-8 rounded-md border flex items-center justify-center transition-colors ${
              muted
                ? 'bg-rose-950/50 border-rose-500/50 text-rose-300'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-cyan-300'
            }`}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Tactical Briefcase Console */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 py-2 sm:py-2.5 flex flex-col gap-2">
        {/* Status & Challenge Progress Strip */}
        <div className="min-h-6 flex flex-wrap items-center justify-between gap-2">
          <div className="font-mono text-xs text-slate-300 flex items-center gap-2 md:hidden">
            <span className="text-slate-400 tabular-nums">T-{String(turn).padStart(2, '0')}</span>
            <span className="text-slate-600">·</span>
            <span className="text-cyan-300 font-semibold">{turnStatusLabel}</span>
          </div>

          {activeChallenge ? (
            <div className="font-mono text-xs text-amber-300 flex items-center gap-2">
              <span className="font-semibold">Desafío: {activeChallenge.title}</span>
              <span className="text-slate-500">·</span>
              <span className="tabular-nums">
                {activeChallenge.maxShots
                  ? `${ownState.stats.shotsFired}/${activeChallenge.maxShots} disparos`
                  : `${getAliveAssetsCount(ownState)}/5 propios (mín. ${activeChallenge.minAliveAssets})`}
              </span>
            </div>
          ) : (
            <div className="hidden md:block font-mono text-[11px] text-slate-500">
              {config.mode === 'cpu'
                ? `IA: ${AI_DIFFICULTY_META[config.difficulty].label} · `
                : 'Pass & Play · '}
              {config.fireVariant === 'salvo' ? 'Modo Ráfaga / Salvo' : 'Clásico'}
              {config.fireVariant === 'classic' && config.extraTurnOnHit
                ? ' · Turno extra al impactar'
                : ''}
            </div>
          )}

          {bannerText && (
            <div
              className="font-mono text-xs text-amber-300 font-semibold px-2.5 py-0.5 rounded bg-amber-950/45 border border-amber-500/45"
              role="status"
            >
              {bannerText}
            </div>
          )}

          {phase === 'gameover' && !showGameOverModal && (
            <button
              type="button"
              onClick={() => setShowGameOverModal(true)}
              className="px-3 py-1 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-mono text-xs font-bold whitespace-nowrap"
            >
              Ver resumen e informe
            </button>
          )}
        </div>

        {/* Mobile View Switcher */}
        {phase !== 'placement' && (
          <div className="flex lg:hidden items-center gap-1 p-1 rounded-lg bg-[#091321] border border-slate-800">
            <button
              type="button"
              onClick={() => setMobileTab('target')}
              className={`flex-1 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                mobileTab === 'target'
                  ? 'bg-rose-500/20 text-rose-200 border border-rose-500/45'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Red Objetivo
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('own')}
              className={`flex-1 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                mobileTab === 'own'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/45'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Tu Infraestructura
            </button>
          </div>
        )}

        {/* Deployment Phase */}
        {phase === 'placement' ? (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start max-w-5xl mx-auto w-full">
            <TacticalGrid
              title="TU INFRAESTRUCTURA (Red Propia)"
              subtitle={`Operador: ${ownState.label} · Cuadrícula 10x10`}
              variant="own"
              assets={ownState.assets}
              incomingShots={ownState.incomingShots}
              placementMode
              selectedAssetId={selectedAssetId}
              orientation={orientation}
              allowAdjacent={config.allowAdjacent}
              onPlaceAsset={handlePlaceAsset}
              onRotatePlacedAsset={handleRotatePlacedAsset}
              onPickUpPlacedAsset={handlePickUpPlacedAsset}
              onToggleOrientation={() => {
                setOrientation((prev) => (prev === 'H' ? 'V' : 'H'));
                soundEngine.playClick();
              }}
            />

            <PlacementDock
              operatorLabel={ownState.label}
              assets={ownState.assets}
              selectedAssetId={selectedAssetId}
              orientation={orientation}
              allowAdjacent={config.allowAdjacent}
              onSelectAsset={(id) => {
                setSelectedAssetId(id);
                soundEngine.playClick();
              }}
              onToggleOrientation={() => {
                setOrientation((prev) => (prev === 'H' ? 'V' : 'H'));
                soundEngine.playClick();
              }}
              onRandomize={handleRandomizePlacement}
              onClear={handleClearPlacement}
              onStartOperation={handleStartOperation}
            />
          </div>
        ) : (
          /* Combat Dual-Grid + Educational HUD Sidebar */
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_325px] xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_345px] gap-3.5 items-start">
            {/* Grid 1: Own Infrastructure */}
            <div className={`${mobileTab === 'own' ? 'block' : 'hidden'} lg:block min-w-0`}>
              <TacticalGrid
                title="TU INFRAESTRUCTURA (Red Propia)"
                subtitle={`${ownState.label} · Activos protegidos`}
                variant="own"
                assets={ownState.assets}
                incomingShots={ownState.incomingShots}
                shakeActive={shakeOwn}
                lastShot={lastShotBy[enemyPlayerId] ?? null}
                honeypotMode={toolMode === 'honeypot'}
                firewallMode={toolMode === 'firewall'}
                honeypot={ownState.honeypot}
                firewallZone={ownState.firewallZone}
                idsAlertAssetId={idsAlertAssetId}
                onDeployHoneypot={handleDeployHoneypot}
                onDeployFirewall={handleDeployFirewall}
              />
            </div>

            {/* Grid 2: Target Network */}
            <div className={`${mobileTab === 'target' ? 'block' : 'hidden'} lg:block min-w-0`}>
              <TacticalGrid
                title="RED OBJETIVO (Escaneo de Puertos)"
                subtitle={`Objetivo: ${enemyState.label}`}
                variant="target"
                assets={enemyState.assets}
                incomingShots={enemyState.incomingShots}
                revealAllAssets={phase === 'gameover'}
                interactive={isCombatInteractive}
                shakeActive={shakeTarget}
                lastShot={lastShotBy[viewPlayerId] ?? null}
                nmapMode={toolMode === 'nmap'}
                nmapScans={ownState.nmapScans}
                salvoTargets={salvoTargets}
                showHeatmap={showHeatmap}
                heatmapWeights={heatmapWeights}
                onCellClick={handleTargetCellClick}
                onNmapScan={handleNmapScan}
              />
            </div>

            {/* Right HUD Sidebar */}
            <aside className="soc-case rounded-lg p-3 flex flex-col gap-2.5 min-w-0">
              {/* Hero Metrics */}
              <div className="grid grid-cols-3 gap-2 border-b border-slate-800/90 pb-2">
                <div>
                  <div className="font-mono text-[10px] uppercase text-slate-400">Turno</div>
                  <div className="font-mono text-xl font-bold tabular-nums text-slate-100 leading-tight">
                    {String(turn).padStart(2, '0')}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase text-slate-400">Precisión</div>
                  <div className="font-mono text-xl font-bold tabular-nums text-cyan-300 leading-tight">
                    {accuracy}%
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase text-slate-400">Racha</div>
                  <div className="font-mono text-xl font-bold tabular-nums text-amber-300 leading-tight">
                    {ownState.stats.currentStreak}
                    <span className="text-[11px] font-normal text-slate-500 ml-0.5">
                      /{ownState.stats.bestStreak}
                    </span>
                  </div>
                </div>
              </div>

              {/* Salvo Execute + Heatmap Toggle */}
              {phase === 'playing' && (
                <div className="flex flex-col gap-1.5">
                  {config.fireVariant === 'salvo' && (
                    <button
                      type="button"
                      disabled={!isCombatInteractive || salvoTargets.length === 0}
                      onClick={() => commitPlayerShots(salvoTargets)}
                      data-testid="fire-salvo-btn"
                      className={`w-full py-1.5 px-3 rounded-md font-display text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                        isCombatInteractive && salvoTargets.length > 0
                          ? 'bg-rose-500 hover:bg-rose-400 text-slate-950'
                          : 'bg-slate-800/90 text-slate-500 border border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      <Crosshair className="w-4 h-4" />
                      Lanzar Ráfaga ({salvoTargets.length}/{shotsAllowed})
                    </button>
                  )}

                  {/* Compact 2x2 Tactical SOC Tools + Heatmap */}
                  {(config.enableNmap || config.enableSocTools) && (
                    <div className="grid grid-cols-2 gap-1.5">
                      {config.enableNmap && (
                        <button
                          type="button"
                          disabled={!canUseNmap}
                          onClick={() => {
                            setToolMode((m) => (m === 'nmap' ? 'none' : 'nmap'));
                            setMobileTab('target');
                            soundEngine.playClick();
                          }}
                          data-testid="nmap-btn"
                          className={`py-1.5 px-2 rounded-md text-[11px] font-mono font-semibold flex items-center justify-between gap-1 border transition-colors whitespace-nowrap ${
                            toolMode === 'nmap'
                              ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                              : canUseNmap
                                ? 'bg-[#091525] hover:bg-amber-950/35 border-amber-500/45 text-amber-300'
                                : 'bg-slate-900/60 border-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1 truncate">
                            <Radar className="w-3.5 h-3.5 shrink-0" />
                            Nmap
                          </span>
                          <span className="text-[10px] tabular-nums">
                            {ownState.stats.nmapUsed ? 'OFF' : '1'}
                          </span>
                        </button>
                      )}

                      {config.enableSocTools && (
                        <>
                          <button
                            type="button"
                            disabled={!canUseHoneypot}
                            onClick={() => {
                              setToolMode((m) => (m === 'honeypot' ? 'none' : 'honeypot'));
                              setMobileTab('own');
                              soundEngine.playClick();
                            }}
                            data-testid="honeypot-btn"
                            title="Coloca un señuelo 1×1 en tu red que absorbe un disparo sin daño"
                            className={`py-1.5 px-2 rounded-md text-[11px] font-mono font-semibold flex items-center justify-between gap-1 border transition-colors whitespace-nowrap ${
                              toolMode === 'honeypot'
                                ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                                : canUseHoneypot
                                  ? 'bg-[#091525] hover:bg-amber-950/35 border-amber-500/45 text-amber-200'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1 truncate">
                              <Bug className="w-3.5 h-3.5 shrink-0" />
                              Honeypot
                            </span>
                            <span className="text-[10px] tabular-nums">
                              {ownState.stats.honeypotUsed ? 'OFF' : '1'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={!canUseFirewall}
                            onClick={() => {
                              setToolMode((m) => (m === 'firewall' ? 'none' : 'firewall'));
                              setMobileTab('own');
                              soundEngine.playClick();
                            }}
                            data-testid="firewall-btn"
                            title="Protege un cuadrante 2×2 de tu red durante 2 turnos rivales"
                            className={`py-1.5 px-2 rounded-md text-[11px] font-mono font-semibold flex items-center justify-between gap-1 border transition-colors whitespace-nowrap ${
                              toolMode === 'firewall'
                                ? 'bg-cyan-500/25 border-cyan-300 text-cyan-100'
                                : canUseFirewall
                                  ? 'bg-[#091525] hover:bg-cyan-950/35 border-cyan-500/45 text-cyan-300'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1 truncate">
                              <Shield className="w-3.5 h-3.5 shrink-0" />
                              ACL 2×2
                            </span>
                            <span className="text-[10px] tabular-nums">
                              {ownState.stats.firewallUsed ? 'OFF' : '1'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={!canUseIds}
                            onClick={handleActivateIds}
                            data-testid="ids-btn"
                            title="Activa alerta temprana si el rival escanea junto a un activo tuyo"
                            className={`py-1.5 px-2 rounded-md text-[11px] font-mono font-semibold flex items-center justify-between gap-1 border transition-colors whitespace-nowrap ${
                              ownState.ids.active
                                ? 'bg-emerald-950/45 border-emerald-500/50 text-emerald-300 cursor-default'
                                : canUseIds
                                  ? 'bg-[#091525] hover:bg-emerald-950/35 border-emerald-500/45 text-emerald-300'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1 truncate">
                              <BellRing className="w-3.5 h-3.5 shrink-0" />
                              IDS
                            </span>
                            <span className="text-[10px] tabular-nums">
                              {ownState.ids.active ? 'ON' : '1'}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Educational AI Probability Heatmap Toggle */}
                  <button
                    type="button"
                    data-testid="heatmap-toggle-btn"
                    aria-pressed={showHeatmap}
                    onClick={() => {
                      setShowHeatmap((prev) => !prev);
                      setMobileTab('target');
                      soundEngine.playClick();
                    }}
                    className={`w-full py-1.5 px-2.5 rounded-md text-[11px] font-mono flex items-center justify-between border transition-colors whitespace-nowrap ${
                      showHeatmap
                        ? 'bg-rose-500/20 border-rose-400/70 text-rose-200'
                        : 'bg-[#08121f] hover:bg-slate-800/80 border-slate-700 text-slate-300'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-rose-400" />
                      Mapa de calor IA (aprendizaje)
                    </span>
                    <span className="text-[10px]">{showHeatmap ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              )}

              {/* Clickable Fleet Status Panels */}
              <div className="space-y-1.5">
                <FleetStatusPanel
                  title={
                    phase === 'title'
                      ? 'Activos Propios'
                      : `Activos Propios (${getAliveAssetsCount(ownState)}/5)`
                  }
                  assets={ownState.assets}
                  tone="cyan"
                  onInspectAsset={(assetId) =>
                    setIntelModal({ assetId, contextLabel: 'Ficha técnica · Red propia' })
                  }
                />
                <FleetStatusPanel
                  title={
                    phase === 'title'
                      ? 'Activos Enemigos'
                      : `Activos Enemigos (${getAliveAssetsCount(enemyState)}/5)`
                  }
                  assets={enemyState.assets}
                  tone="rose"
                  onInspectAsset={(assetId) =>
                    setIntelModal({ assetId, contextLabel: 'Ficha técnica · Objetivo' })
                  }
                />
              </div>

              {/* Didactic Live Console Log */}
              <ConsoleLogPanel logs={logs} showCli={showCli} onToggleCli={toggleShowCli} />
            </aside>
          </div>
        )}
      </main>

      {/* Title & Initial Config Modal */}
      {phase === 'title' && (
        <ConfigModal
          config={config}
          savedGame={savedGame}
          onChangeConfig={setConfig}
          onStartNew={handleStartNewGame}
          onResumeSaved={handleResumeSaved}
        />
      )}

      {/* Opaque Pass & Play Handoff Screens */}
      {phase === 'handoff_placement' && (
        <HandoffScreen
          title={handoffMessage}
          subtitle={handoffSubtext}
          buttonLabel="Estoy listo — Desplegar red"
          onConfirm={() => {
            setPhase('placement');
            setMobileTab('own');
            soundEngine.playSonarPing(720);
          }}
        />
      )}

      {phase === 'handoff_turn' && (
        <HandoffScreen
          title={handoffMessage}
          subtitle={handoffSubtext}
          buttonLabel={`Iniciar turno (${players[nextTurnPlayer].label})`}
          onConfirm={() => {
            setActivePlayer(nextTurnPlayer);
            setPhase('playing');
            setMobileTab('target');
            soundEngine.playSonarPing(780);
          }}
        />
      )}

      {/* Pause Modal */}
      {paused && (phase === 'playing' || phase === 'placement') && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04080f]/80"
          role="dialog"
          aria-modal="true"
          aria-label="Partida en pausa"
        >
          <div className="soc-case w-full max-w-sm rounded-xl p-6 border border-cyan-500/35 text-center space-y-4">
            <h2 className="font-display text-3xl font-bold uppercase tracking-wider text-slate-100">
              Pausa
            </h2>
            <p className="font-mono text-xs text-slate-400">
              El progreso se guarda automáticamente en este navegador.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="w-full py-2.5 px-4 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display text-base font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                Reanudar
              </button>
              <button
                type="button"
                onClick={handleStartNewGame}
                className="w-full py-2 px-4 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reiniciar partida
              </button>
              <button
                type="button"
                onClick={handleReturnToConfig}
                className="w-full py-2 px-4 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-medium transition-colors"
              >
                Volver a configuración
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Educational Cyber-Intel Modal */}
      {intelModal && (
        <AssetIntelModal
          assetId={intelModal.assetId}
          contextLabel={intelModal.contextLabel}
          autoShowEnabled={autoShowIntel}
          onToggleAutoShow={updateAutoShowIntel}
          onClose={() => setIntelModal(null)}
        />
      )}

      {/* Glossary Modal */}
      {showGlossary && <GlossaryModal onClose={() => setShowGlossary(false)} />}

      {/* Game Over / After-Action Report Modal */}
      {phase === 'gameover' && winner && showGameOverModal && (
        <GameOverModal
          config={config}
          winner={winner}
          challengeOutcome={challengeOutcome}
          turn={turn}
          players={players}
          onPlayAgain={handleStartNewGame}
          onOpenConfig={handleReturnToConfig}
          onCloseInspect={() => setShowGameOverModal(false)}
        />
      )}
    </div>
  );
}
