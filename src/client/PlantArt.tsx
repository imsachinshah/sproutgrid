import type { Plant } from '../shared/types';
import { PLANT_INFO } from '../shared/rules';

/** Tiny SVG plants, one per type. Sprout is a pair of round leaves; fern is a tall sawtooth frond. */
export function PlantArt({ plant, size = '100%', decorative = false }: { plant: Plant; size?: string | number; decorative?: boolean }) {
  const col = PLANT_INFO[plant].color;
  const stem = '#6a7a28';
  const body: Record<Plant, JSX.Element> = {
    sprout: <><path d="M20 35 V22" stroke={stem} strokeWidth="3" strokeLinecap="round" /><ellipse cx="11" cy="20" rx="8" ry="5.5" fill={col} transform="rotate(-30 11 20)" /><ellipse cx="29" cy="18" rx="8" ry="5.5" fill={col} transform="rotate(30 29 18)" /></>,
    fern: <><path d="M20 36 Q19 20 23 5" stroke={col} strokeWidth="2.4" fill="none" strokeLinecap="round" />{[7, 13, 19, 25, 31].map((y, i) => {
      const w = 11 - i * 1.15;
      return <g key={y}>
        <polygon points={`20,${y} ${20 - w},${y + 1.2} 20,${y + 5.5}`} fill={col} />
        <polygon points={`20,${y - 1} ${20 + w},${y + 0.2} 20,${y + 4.5}`} fill={col} />
      </g>;
    })}</>,
    bloom: <><path d="M20 35 V22" stroke="#3f7d3a" strokeWidth="3" />{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="20" cy="10" rx="5" ry="7" fill={col} transform={`rotate(${a} 20 17)`} />)}<circle cx="20" cy="17" r="4" fill="#ffd45e" /></>,
    vine: <><path d="M6 32 C12 10, 28 30, 34 8" stroke={col} strokeWidth="3.5" fill="none" /><circle cx="12" cy="20" r="3.5" fill={col} /><circle cx="27" cy="22" r="3.5" fill={col} /><circle cx="33" cy="9" r="3" fill="#c9a5f0" /></>,
    cactus: <><rect x="15" y="8" width="10" height="27" rx="5" fill={col} /><rect x="6" y="16" width="7" height="12" rx="3.5" fill={col} /><rect x="27" y="12" width="7" height="12" rx="3.5" fill={col} /><circle cx="20" cy="8" r="3" fill="#f4a24c" /></>,
    lily: <><ellipse cx="20" cy="26" rx="14" ry="7" fill={col} /><path d="M20 26 L34 22" stroke="#e8f6fb" strokeWidth="2" /><path d="M14 20 Q20 6 26 20 Z" fill="#fff3fa" /><path d="M17 21 Q20 12 23 21 Z" fill="#f9c3db" /></>,
  };
  return <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden={decorative ? true : undefined} aria-label={decorative ? undefined : PLANT_INFO[plant].name}>{body[plant]}</svg>;
}
export function SunArt() {
  return <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true"><g style={{ stroke: 'var(--sun-2)' }} strokeWidth="2.5" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="20" y1="6" x2="20" y2="10" transform={`rotate(${a} 20 20)`} />)}</g><circle cx="20" cy="20" r="6.5" style={{ fill: 'var(--sun-2)' }} /></svg>;
}
export function WaterArt() {
  return <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true"><path d="M20 9 C25 17 28 21 28 25 A8 8 0 0 1 12 25 C12 21 15 17 20 9 Z" style={{ fill: 'var(--water-2)' }} /></svg>;
}
