import React from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { getChallengeById, GUIDED_CHALLENGES } from '../game/education';
import { AI_DIFFICULTY_META, AiDifficulty, FireVariant, GameConfig } from '../game/types';

interface TitleScreenProps {
  config: GameConfig;
  savedSummary: string | null;
  onChange: (next: GameConfig) => void;
  onStart: () => void;
  onContinue: () => void;
}

interface ChoiceProps<T extends string> {
  legend: string;
  value: T;
  options: readonly (readonly [T, string, string])[];
  onChange: (v: T) => void;
}

function Choice<T extends string>({ legend, value, options, onChange }: ChoiceProps<T>) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold mb-2">{legend}</legend>
      <div className={`grid gap-2 ${options.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        {options.map(([id, title, text]) => (
          <label key={id} className={`flex gap-2.5 p-3 rounded-lg border text-sm cursor-pointer ${value === id ? 'bg-cyan-950/60 border-cyan-400' : 'bg-[#08121f] border-slate-700 hover:border-slate-500'}`}>
            <input type="radio" name={legend} checked={value === id} onChange={() => onChange(id)} className="accent-cyan-400 mt-0.5 self-start" />
            <span>
              <strong className="block">{title}</strong>
              <span className="text-xs text-slate-300">{text}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const Check: React.FC<{ label: string; text: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, text, checked, onChange }) => (
  <label className="flex items-center gap-3 py-2.5 cursor-pointer text-sm">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="w-4 h-4 accent-cyan-400 shrink-0" />
    <span>
      <strong className="font-semibold">{label}.</strong> <span className="text-slate-300">{text}</span>
    </span>
  </label>
);

export const TitleScreen: React.FC<TitleScreenProps> = ({ config, savedSummary, onChange, onStart, onContinue }) => {
  const challenge = getChallengeById(config.challengeId);
  const kind = challenge ? 'challenge' : config.mode;
  const set = (patch: Partial<GameConfig>) => onChange({ ...config, ...patch });
  const setChallenge = (id: string) => {
    const ch = GUIDED_CHALLENGES.find((c) => c.id === id)!;
    set({ ...ch.presetConfig, challengeId: ch.id });
  };

  return (
    <div className="soc-canvas-bg min-h-screen flex flex-col">
      <main className="w-full max-w-3xl mx-auto px-4 py-6 flex-1">
        <header className="flex items-center gap-4">
          <img src="./logo.png" alt="Logo de Un Fantasma en el Sistema" className="w-20 h-20" />
          <div>
            <h1 className="font-display text-5xl sm:text-6xl font-bold leading-none">GhostPuertos</h1>
            <p className="text-slate-200 mt-1.5">Encuentra la red del rival casilla a casilla, y protege la tuya.</p>
          </div>
        </header>

        {savedSummary && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-cyan-950/50 border border-cyan-500/50 px-4 py-3">
            <p className="text-sm">{savedSummary}</p>
            <button type="button" onClick={onContinue} className="px-5 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-bold inline-flex items-center gap-2">
              <RotateCcw className="w-4 h-4" /> Continuar partida
            </button>
          </div>
        )}

        <div className="mt-6 space-y-5">
          <Choice
            legend="Partida"
            value={kind}
            options={[
              ['cpu', 'Contra la CPU', 'Tres niveles.'],
              ['pvp', 'Dos personas', 'Por turnos, en el mismo dispositivo.'],
              ['challenge', 'Desafíos', 'Tres retos con condiciones fijas.'],
            ]}
            onChange={(v) => (v === 'challenge' ? setChallenge('sql_hunter') : set({ mode: v as GameConfig['mode'], challengeId: null }))}
          />
          {challenge ? (
            <Choice legend="Desafío" value={challenge.id as string} options={GUIDED_CHALLENGES.map((c) => [c.id as string, c.title, c.description] as const)} onChange={setChallenge} />
          ) : (
            <>
              {config.mode === 'cpu' && (
                <Choice<AiDifficulty>
                  legend="Nivel de la CPU"
                  value={config.difficulty}
                  options={(['script_kiddie', 'soc_analyst', 'apt_red_team'] as const).map((d) => [d, AI_DIFFICULTY_META[d].shortLabel, AI_DIFFICULTY_META[d].description] as const)}
                  onChange={(difficulty) => set({ difficulty })}
                />
              )}
              <Choice<FireVariant>
                legend="Disparos"
                value={config.fireVariant}
                options={[
                  ['classic', 'De uno en uno', 'Un disparo por turno.'],
                  ['salvo', 'Ráfaga', 'Tantos disparos por turno como activos te queden en pie.'],
                ]}
                onChange={(fireVariant) => set({ fireVariant })}
              />
              <div className="divide-y divide-slate-800 border-y border-slate-800">
                {config.fireVariant === 'classic' && <Check label="Repetir al acertar" text="Si das en un activo, disparas otra vez." checked={config.extraTurnOnHit} onChange={(extraTurnOnHit) => set({ extraTurnOnHit })} />}
                <Check label="Activos pegados" text="Permite que se toquen entre sí." checked={config.allowAdjacent} onChange={(allowAdjacent) => set({ allowAdjacent })} />
                <Check label="Nmap" text="Un escaneo 2×2 por partida, sin gastar turno." checked={config.enableNmap} onChange={(enableNmap) => set({ enableNmap })} />
                <Check label="Defensas" text="Señuelo, cortafuegos e IDS, una vez cada uno. La CPU no los usa." checked={config.enableSocTools} onChange={(enableSocTools) => set({ enableSocTools })} />
              </div>
            </>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          {savedSummary && <p className="text-sm text-amber-300 mr-auto">Al empezar se borrará la partida guardada.</p>}
          <button type="button" onClick={onStart} className={`px-7 py-3 rounded-lg font-bold inline-flex items-center gap-2 ${savedSummary ? 'bg-slate-800 hover:bg-slate-700 border border-slate-600' : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'}`}>
            <Play className="w-4 h-4" /> Nueva partida
          </button>
        </div>
      </main>
      <footer className="text-center text-sm text-slate-300 pb-5 px-4">
        Proyecto de{' '}
        <a className="underline hover:text-white" href="https://www.unfantasmaenelsistema.com/" target="_blank" rel="noopener">
          Un Fantasma en el Sistema
        </a>
        {' · '}
        <a className="underline hover:text-white" href="https://github.com/unfantasmaenelsistema/GhostPuertos" target="_blank" rel="noopener">
          Código abierto
        </a>
      </footer>
    </div>
  );
};
