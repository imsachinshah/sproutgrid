import type { Kit } from '../shared/types';
import { SunArt, WaterArt } from './PlantArt';

/** Today's empty plot as a small raised bed: soil, sun and water only (no player placements). */
export function KitPreview({ kit }: { kit: Kit }) {
  return <div className="bed" aria-hidden="true">{Array.from({ length: 36 }, (_, i) => {
    const r = Math.floor(i / 6), c = i % 6;
    const sun = kit.sun.some(([a, b]) => a === r && b === c);
    const water = kit.water.some(([a, b]) => a === r && b === c);
    return <span key={i} className={sun ? 'sun' : water ? 'water' : undefined}>{sun ? <SunArt /> : water ? <WaterArt /> : null}</span>;
  })}</div>;
}
