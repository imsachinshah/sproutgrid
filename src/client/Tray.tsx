import { memo } from 'react';
import { transformCells } from '../shared/game';
import { PLANT_INFO } from '../shared/rules';
import type { PieceDef } from '../shared/types';
import { PlantArt } from './PlantArt';
import type { Orient } from './saved';

const DEFAULT = { rotation: 0, flip: false };

/** Plant picker. Memoised so pointer moves over the plot never re-render it. */
export const Tray = memo(function Tray({ pieces, orient, placedIds, selected, onSelect }: {
  pieces: PieceDef[]; orient: Orient; placedIds: string; selected: string | null; onSelect: (id: string) => void;
}) {
  const placed = new Set(placedIds.split(',').filter(Boolean));
  return <div className="tray">
    {pieces.map((p, i) => {
      const o = orient[p.id] ?? DEFAULT;
      const cells = transformCells(p.cells, o.rotation, o.flip);
      let h = 0, w = 0;
      for (const [r, c] of cells) { h = Math.max(h, r + 1); w = Math.max(w, c + 1); }
      const isPlaced = placed.has(p.id);
      const name = PLANT_INFO[p.plant].name;
      return <button key={p.id} type="button" className={`piece${selected === p.id ? ' selected' : ''}${isPlaced ? ' placed' : ''}`}
        aria-pressed={selected === p.id} aria-label={`${name}, ${cells.length} squares${isPlaced ? ', planted' : ''} (key ${i + 1})`}
        onClick={() => onSelect(p.id)}>
        <div className="shape" style={{ gridTemplateColumns: `repeat(${w}, var(--sq))`, gridTemplateRows: `repeat(${h}, var(--sq))` }}>
          {cells.map(([r, c]) => <span key={`${r}-${c}`} style={{ gridRow: r + 1, gridColumn: c + 1, background: PLANT_INFO[p.plant].color }} />)}
        </div>
        <span className="piece-label">
          <PlantArt plant={p.plant} size={14} decorative />
          <small>{name}</small>
        </span>
      </button>;
    })}
  </div>;
});
