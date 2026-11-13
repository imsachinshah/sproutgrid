import { buildGrid } from '../shared/game';
import { PLANT_INFO } from '../shared/rules';
import type { Kit, Placement } from '../shared/types';

export function MiniGrid({ kit, placements }: { kit: Kit; placements: Placement[] }) {
  const v = buildGrid(kit, placements);
  return <div className="mini">{Array.from({ length: 36 }, (_, i) => {
    const r = Math.floor(i / 6), c = i % 6;
    const cell = v.ok ? v.grid.cells[r]![c] : null;
    const sun = kit.sun.some(([a, b]) => a === r && b === c);
    const water = kit.water.some(([a, b]) => a === r && b === c);
    return <span key={i} style={{ background: cell ? PLANT_INFO[cell.plant].color : sun ? 'var(--sun)' : water ? 'var(--water)' : undefined }} />;
  })}</div>;
}

/** Feature-only preview of today's plot (no player placements). */
export function KitPreview({ kit }: { kit: Kit }) {
  return <div className="mini kit-preview" aria-hidden="true">{Array.from({ length: 36 }, (_, i) => {
    const r = Math.floor(i / 6), c = i % 6;
    const sun = kit.sun.some(([a, b]) => a === r && b === c);
    const water = kit.water.some(([a, b]) => a === r && b === c);
    return <span key={i} className={sun ? 'sun' : water ? 'water' : undefined} style={{ background: sun ? 'var(--sun)' : water ? 'var(--water)' : undefined }} />;
  })}</div>;
}
