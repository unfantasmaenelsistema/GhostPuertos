import React from 'react';
import { Play, RotateCcw, Users, Cpu, Target } from 'lucide-react';
import { GUIDED_CHALLENGES } from '../game/education';
import {
  AI_DIFFICULTY_META,
  AiDifficulty,
  ChallengeId,
  GameConfig,
  SavedGameState,
} from '../game/types';
import { PortscanLogoMark } from './NetworkAssetSvg';

interface ConfigModalProps {
  config: GameConfig;
  savedGame: SavedGameState | null;
  onChangeConfig: (next: GameConfig) => void;
  onStartNew: () => void;
  onResumeSaved: () => void;
}

export const ConfigModal: React.FC<ConfigModalProps> = ({
  config,
  savedGame,
  onChangeConfig,
  onStartNew,
  onResumeSaved,
}) => {
  const difficulties: AiDifficulty[] = ['script_kiddie', 'soc_analyst', 'apt_red_team'];
  const isChallengeMode = config.challengeId !== null;

  const savedLabel = savedGame
    ? savedGame.phase === 'placement' || savedGame.phase === 'handoff_placement'
      ? `Despliegue · ${savedGame.config.mode === 'cpu' ? 'vs CPU' : '2J Local'}`
      : `Turno ${savedGame.turn} · ${savedGame.config.mode === 'cpu' ? 'vs CPU' : '2J Local'}`
    : '';

  const selectChallenge = (id: ChallengeId) => {
    const ch = GUIDED_CHALLENGES.find((c) => c.id === id);
    if (!ch) return;
    onChangeConfig({
      ...config,
      ...ch.presetConfig,
      challengeId: id,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04080f]/84"
      role="dialog"
      aria-modal="true"
      aria-labelledby="portscan-title"
    >
      <div className="soc-case w-full max-w-2xl rounded-xl p-5 sm:p-6 border border-cyan-500/35 max-h-[92vh] overflow-y-auto soc-scroll">
        {/* Title Emblem Header */}
        <div className="flex items-center gap-4 border-b border-slate-800 pb-4">
          <PortscanLogoMark className="w-12 h-12 sm:w-14 sm:h-14 shrink-0" />
          <div className="min-w-0">
            <h1
              id="portscan-title"
              className="font-display text-3xl sm:text-4xl font-bold tracking-wider uppercase text-slate-100 leading-none"
            >
              PORTSCAN
            </h1>
            <p className="font-mono text-[11px] sm:text-sm text-cyan-300 mt-1 whitespace-nowrap truncate">
              Guerra de Redes · Táctico 10x10
            </p>
          </div>
        </div>

        {/* Saved Match Resume Bar */}
        {savedGame && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-cyan-950/35 border border-cyan-500/40 px-4 py-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-cyan-200">Partida guardada detectada</div>
              <div className="font-mono text-xs text-slate-400">{savedLabel}</div>
            </div>
            <button
              type="button"
              onClick={onResumeSaved}
              data-testid="resume-saved-btn"
              className="px-4 py-2 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold uppercase tracking-wide flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Continuar partida
            </button>
          </div>
        )}

        {/* Settings */}
        <div className="mt-5 space-y-4">
          {/* 1. Game Mode */}
          <fieldset>
            <legend className="font-display text-sm font-bold tracking-wider uppercase text-slate-300 mb-2">
              Modo de juego
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onChangeConfig({ ...config, mode: 'cpu', challengeId: null })}
                className={`p-2.5 rounded-lg border text-left transition-colors flex items-start gap-2.5 ${
                  config.mode === 'cpu' && !isChallengeMode
                    ? 'bg-cyan-500/15 border-cyan-400 text-slate-100'
                    : 'bg-[#08121f] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <Cpu className={`w-4 h-4 shrink-0 mt-0.5 ${config.mode === 'cpu' && !isChallengeMode ? 'text-cyan-300' : 'text-slate-500'}`} />
                <div>
                  <div className="text-xs font-bold">1J vs CPU</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Elige nivel de IA</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onChangeConfig({ ...config, mode: 'pvp', challengeId: null })}
                className={`p-2.5 rounded-lg border text-left transition-colors flex items-start gap-2.5 ${
                  config.mode === 'pvp' && !isChallengeMode
                    ? 'bg-cyan-500/15 border-cyan-400 text-slate-100'
                    : 'bg-[#08121f] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <Users className={`w-4 h-4 shrink-0 mt-0.5 ${config.mode === 'pvp' && !isChallengeMode ? 'text-cyan-300' : 'text-slate-500'}`} />
                <div>
                  <div className="text-xs font-bold">2J Local</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Pass &amp; Play</div>
                </div>
              </button>

              <button
                type="button"
                data-testid="mode-challenges-btn"
                onClick={() => selectChallenge(config.challengeId ?? 'sql_hunter')}
                className={`p-2.5 rounded-lg border text-left transition-colors flex items-start gap-2.5 ${
                  isChallengeMode
                    ? 'bg-amber-500/15 border-amber-400 text-slate-100'
                    : 'bg-[#08121f] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <Target className={`w-4 h-4 shrink-0 mt-0.5 ${isChallengeMode ? 'text-amber-300' : 'text-slate-500'}`} />
                <div>
                  <div className="text-xs font-bold">Desafíos SOC</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">3 misiones guiadas</div>
                </div>
              </button>
            </div>
          </fieldset>

          {/* 2A. Guided Challenges Selector */}
          {isChallengeMode && (
            <fieldset>
              <legend className="font-display text-sm font-bold tracking-wider uppercase text-amber-300 mb-2">
                Elige un desafío educativo
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {GUIDED_CHALLENGES.map((ch) => {
                  const active = config.challengeId === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => selectChallenge(ch.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        active
                          ? 'bg-amber-500/15 border-amber-400'
                          : 'bg-[#08121f] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-100">{ch.title}</div>
                      <div className="font-mono text-[10px] text-amber-300 mt-0.5">{ch.shortLabel}</div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-snug">{ch.description}</p>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {/* 2B. AI Difficulty (only in standard CPU mode) */}
          {config.mode === 'cpu' && !isChallengeMode && (
            <fieldset>
              <legend className="font-display text-sm font-bold tracking-wider uppercase text-slate-300 mb-2">
                Dificultad de la IA
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {difficulties.map((diff) => {
                  const meta = AI_DIFFICULTY_META[diff];
                  const active = config.difficulty === diff;
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => onChangeConfig({ ...config, difficulty: diff })}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-400'
                          : 'bg-[#08121f] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-xs font-bold text-slate-100">{meta.label}</span>
                        <span className={`font-mono text-[10px] ${active ? 'text-cyan-300' : 'text-slate-500'}`}>
                          {meta.shortLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                        {meta.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {/* 3. Firing Variant (editable in non-challenge mode) */}
          {!isChallengeMode && (
            <fieldset>
              <legend className="font-display text-sm font-bold tracking-wider uppercase text-slate-300 mb-2">
                Variante de disparo
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeConfig({ ...config, fireVariant: 'classic' })}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    config.fireVariant === 'classic'
                      ? 'bg-cyan-500/15 border-cyan-400'
                      : 'bg-[#08121f] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-100">Clásico (1 por turno)</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Escaneo individual con turno extra opcional.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeConfig({ ...config, fireVariant: 'salvo' })}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    config.fireVariant === 'salvo'
                      ? 'bg-amber-500/15 border-amber-400'
                      : 'bg-[#08121f] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-100">Modo Ráfaga / Salvo</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Disparas tantos paquetes como activos sigan en pie.
                  </div>
                </button>
              </div>
            </fieldset>
          )}

          {/* 4. Rule Toggles */}
          <div className="divide-y divide-slate-800/80 border-y border-slate-800/80">
            {config.fireVariant === 'classic' && !isChallengeMode && (
              <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-slate-200">Turno extra al impactar</div>
                  <div className="text-[11px] text-slate-400">Si aciertas un puerto abierto, vuelves a disparar</div>
                </div>
                <input
                  type="checkbox"
                  checked={config.extraTurnOnHit}
                  onChange={(e) => onChangeConfig({ ...config, extraTurnOnHit: e.target.checked })}
                  className="w-4 h-4 accent-cyan-400 rounded shrink-0"
                />
              </label>
            )}

            {!isChallengeMode && (
              <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-slate-200">Permitir activos adyacentes</div>
                  <div className="text-[11px] text-slate-400">Desactivado exige al menos 1 casilla de separación</div>
                </div>
                <input
                  type="checkbox"
                  checked={config.allowAdjacent}
                  onChange={(e) => onChangeConfig({ ...config, allowAdjacent: e.target.checked })}
                  className="w-4 h-4 accent-cyan-400 rounded shrink-0"
                />
              </label>
            )}

            <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-200">Herramienta Nmap (Radar 2×2)</div>
                <div className="text-[11px] text-slate-400">1 escaneo sin daño que detecta nodos en un área 2×2</div>
              </div>
              <input
                type="checkbox"
                checked={config.enableNmap}
                onChange={(e) => onChangeConfig({ ...config, enableNmap: e.target.checked })}
                className="w-4 h-4 accent-amber-400 rounded shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-200">Herramientas SOC (Honeypot, ACL, IDS)</div>
                <div className="text-[11px] text-slate-400">Señuelo 1×1, Firewall 2×2 (2 turnos) y sensor de intrusión</div>
              </div>
              <input
                type="checkbox"
                checked={config.enableSocTools}
                onChange={(e) => onChangeConfig({ ...config, enableSocTools: e.target.checked })}
                className="w-4 h-4 accent-cyan-400 rounded shrink-0"
              />
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <p className="font-mono text-[11px] text-slate-500">
            5 activos · 17 casillas · 100% local · sin conexión
          </p>
          <button
            type="button"
            data-start="true"
            onClick={onStartNew}
            className="px-6 py-2.5 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display text-lg font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors shadow-[0_0_24px_rgba(34,211,238,0.28)] whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            Iniciar Despliegue
          </button>
        </div>
      </div>
    </div>
  );
};
