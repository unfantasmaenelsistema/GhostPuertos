import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Play, RotateCw, Shuffle, Trash2 } from 'lucide-react';
import { generateRandomFleet, placeAssetOnList } from '../game/rules';
import { AssetId, Coordinate, NETWORK_ASSETS, Orientation, PlacedAsset } from '../game/types';
import { NetworkAssetSvg } from './NetworkAssetSvg';
import { TacticalGrid } from './TacticalGrid';

interface PlacementViewProps {
  label: string;
  assets: PlacedAsset[];
  allowAdjacent: boolean;
  onChange: (assets: PlacedAsset[]) => void;
  onConfirm: () => void;
}

interface DragState {
  assetId: AssetId;
  /** Casilla del activo por la que se ha cogido */
  grab: number;
  x: number;
  y: number;
  moved: boolean;
  cell: Coordinate | null;
}

export const PlacementView: React.FC<PlacementViewProps> = ({ label, assets, allowAdjacent, onChange, onConfirm }) => {
  const [selected, setSelected] = useState<AssetId | null>(() => NETWORK_ASSETS.find((d) => !assets.some((a) => a.assetId === d.id))?.id ?? null);
  const [orientation, setOrientation] = useState<Orientation>('H');
  const [message, setMessage] = useState('');
  const [drag, setDrag] = useState<DragState | null>(null);
  const suppressClick = useRef(false);
  const ready = assets.length === NETWORK_ASSETS.length;

  const place = (id: AssetId, row: number, col: number, dir: Orientation) => {
    const next = placeAssetOnList(assets, id, row, col, dir, allowAdjacent);
    if (!next) return setMessage(allowAdjacent ? 'Ahí no cabe.' : 'Ahí no cabe o toca a otro activo.');
    setMessage('');
    onChange(next);
    setSelected(NETWORK_ASSETS.find((d) => !next.some((a) => a.assetId === d.id))?.id ?? null);
  };

  /** Gira en su sitio el activo colocado; si no está colocado, cambia la orientación con la que se pondrá */
  const rotate = useCallback(
    (id: AssetId | null) => {
      const target = assets.find((a) => a.assetId === id);
      if (!target) return setOrientation((o) => (o === 'H' ? 'V' : 'H'));
      const dir: Orientation = target.orientation === 'H' ? 'V' : 'H';
      const next = placeAssetOnList(assets, target.assetId, target.row, target.col, dir, allowAdjacent);
      if (!next) return setMessage('No hay sitio para girarlo ahí. Muévelo antes.');
      setMessage('');
      setOrientation(dir);
      onChange(next);
    },
    [allowAdjacent, assets, onChange]
  );

  const pick = (id: AssetId) => {
    setSelected(id);
    setMessage('');
    const placed = assets.find((a) => a.assetId === id);
    if (placed) setOrientation(placed.orientation);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) rotate(selected);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rotate, selected]);

  const startDrag = (assetId: AssetId, grab: number, e: React.PointerEvent) => {
    suppressClick.current = false;
    setDrag({ assetId, grab, x: e.clientX, y: e.clientY, moved: false, cell: null });
  };
  const dragDir = drag ? (assets.find((a) => a.assetId === drag.assetId)?.orientation ?? orientation) : orientation;

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      const key = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cell]')?.dataset.cell;
      const [row, col] = key ? key.split(',').map(Number) : [];
      const cell = key ? { row: dragDir === 'V' ? row - drag.grab : row, col: dragDir === 'H' ? col - drag.grab : col } : null;
      setDrag({ ...drag, moved: true, cell });
    };
    const up = () => {
      if (drag.moved) {
        // El clic que llega al soltar no debe volver a colocar ni seleccionar nada
        suppressClick.current = true;
        setTimeout(() => (suppressClick.current = false), 0);
        if (drag.cell) place(drag.assetId, drag.cell.row, drag.cell.col, dragDir);
      }
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  });

  return (
    <div
      className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_300px] gap-4 items-start max-w-5xl mx-auto w-full"
      onClickCapture={(e) => {
        if (suppressClick.current) e.stopPropagation();
      }}
    >
      <TacticalGrid
        title="Coloca tu red"
        subtitle={label}
        variant="own"
        assets={assets}
        incomingShots={{}}
        placementMode
        selectedAssetId={selected}
        orientation={drag?.moved ? dragDir : orientation}
        allowAdjacent={allowAdjacent}
        drag={drag?.moved ? drag : null}
        onDragStartAsset={startDrag}
        onPlaceAsset={(id, row, col) => place(id, row, col, orientation)}
        onRotatePlacedAsset={rotate}
        onPickUpPlacedAsset={pick}
        onToggleOrientation={() => rotate(selected)}
      />

      <aside className="soc-case rounded-lg p-4 flex flex-col gap-3 min-w-0" aria-label="Activos">
        <p className="text-sm text-slate-200">
          Elige un activo y toca la casilla donde empieza. También puedes arrastrarlo con el ratón.
          {!allowAdjacent && ' No pueden tocarse, ni en diagonal.'}
        </p>
        <div className="space-y-1.5">
          {NETWORK_ASSETS.map((def) => {
            const placed = assets.some((a) => a.assetId === def.id);
            return (
              <button
                key={def.id}
                type="button"
                aria-pressed={selected === def.id}
                onClick={() => pick(def.id)}
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button === 0) {
                    e.preventDefault();
                    startDrag(def.id, 0, e);
                  }
                }}
                className={`w-full text-left rounded-md px-2.5 py-2 border flex items-center justify-between gap-2 ${selected === def.id ? 'bg-cyan-500/15 border-cyan-400' : 'bg-[#08121f] border-slate-700 hover:border-slate-500'}`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{def.name}</span>
                  <span className="block h-4 mt-0.5" style={{ width: def.size * 18 }}>
                    <NetworkAssetSvg assetId={def.id} size={def.size} />
                  </span>
                </span>
                <span className="text-xs text-slate-300 shrink-0 inline-flex items-center gap-1">
                  {placed && <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-label="Colocado" />}
                  {def.size} casillas
                </span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['Girar', RotateCw, () => rotate(selected), !selected],
              ['Al azar', Shuffle, () => { onChange(generateRandomFleet(allowAdjacent)); setSelected(null); setMessage(''); }, false],
              ['Quitar', Trash2, () => { onChange([]); setSelected('datacenter'); setMessage(''); }, assets.length === 0],
            ] as const
          ).map(([text, Icon, action, disabled]) => (
            <button key={text} type="button" onClick={action} disabled={disabled} className="py-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40">
              <Icon className="w-3.5 h-3.5" /> {text}
            </button>
          ))}
        </div>
        <p role="status" className="text-xs text-amber-300 min-h-4">
          {message || (selected ? `Se pondrá en ${orientation === 'H' ? 'horizontal' : 'vertical'} (tecla R para girar).` : ready ? 'Toca un activo para moverlo o girarlo.' : '')}
        </p>
        <button type="button" disabled={!ready} onClick={onConfirm} className="w-full py-3 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold inline-flex items-center justify-center gap-2 disabled:bg-slate-800 disabled:text-slate-400">
          <Play className="w-4 h-4" /> {ready ? 'Red lista' : `Faltan ${NETWORK_ASSETS.length - assets.length}`}
        </button>
      </aside>
    </div>
  );
};
