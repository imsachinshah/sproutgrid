import { PLANT_INFO, PLANT_ORDER } from '../shared/rules';
import { PlantArt } from './PlantArt';

/** Compact in-game key, or a labeled list for How to play. */
export function PlantKey({ variant = 'bar' }: { variant?: 'bar' | 'list' }) {
  if (variant === 'list') {
    return <ul className="plant-key-list">
      {PLANT_ORDER.map((plant) => (
        <li key={plant}>
          <PlantArt plant={plant} size={28} decorative />
          <span>
            <b>{PLANT_INFO[plant].name}</b>
            <span className="plant-key-blurb">{PLANT_INFO[plant].blurb}</span>
          </span>
        </li>
      ))}
    </ul>;
  }
  return <div className="plant-key" role="list" aria-label="Plant key">
    {PLANT_ORDER.map((plant) => (
      <span key={plant} className="plant-key-item" role="listitem" title={PLANT_INFO[plant].blurb}>
        <PlantArt plant={plant} size={16} decorative />
        <span>{PLANT_INFO[plant].name}</span>
      </span>
    ))}
  </div>;
}
