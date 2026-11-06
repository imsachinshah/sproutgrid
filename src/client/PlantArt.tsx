import type { Plant } from '../shared/types';
import { PLANT_INFO } from '../shared/rules';

/** Original tiny SVG plants, one per type. */
export function PlantArt({ plant, size = '100%' }: { plant: Plant; size?: string | number }) {
  const col = PLANT_INFO[plant].color;
  const leaf = '#3f7d3a';
  const body: Record<Plant, JSX.Element> = {
    sprout: <><path d="M20 34 V20" stroke={leaf} strokeWidth="3" /><ellipse cx="14" cy="18" rx="7" ry="4" fill={col} transform="rotate(-25 14 18)" /><ellipse cx="26" cy="16" rx="7" ry="4" fill={col} transform="rotate(25 26 16)" /></>,
    fern: <><path d="M20 35 Q19 18 22 6" stroke={col} strokeWidth="3" fill="none" />{[10, 16, 22, 28].map((y) => <g key={y}><ellipse cx="14" cy={y} rx="6" ry="2.5" fill={col} /><ellipse cx="27" cy={y - 2} rx="6" ry="2.5" fill={col} /></g>)}</>,
    bloom: <><path d="M20 35 V22" stroke={leaf} strokeWidth="3" />{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="20" cy="10" rx="5" ry="7" fill={col} transform={`rotate(${a} 20 17)`} />)}<circle cx="20" cy="17" r="4" fill="#ffd45e" /></>,
    vine: <><path d="M6 32 C12 10, 28 30, 34 8" stroke={col} strokeWidth="3.5" fill="none" /><circle cx="12" cy="20" r="3.5" fill={col} /><circle cx="27" cy="22" r="3.5" fill={col} /><circle cx="33" cy="9" r="3" fill="#c9a5f0" /></>,
    cactus: <><rect x="15" y="8" width="10" height="27" rx="5" fill={col} /><rect x="6" y="16" width="7" height="12" rx="3.5" fill={col} /><rect x="27" y="12" width="7" height="12" rx="3.5" fill={col} /><circle cx="20" cy="8" r="3" fill="#f07fa8" /></>,
    lily: <><ellipse cx="20" cy="26" rx="14" ry="7" fill={col} /><path d="M20 26 L34 22" stroke="#e8f6fb" strokeWidth="2" /><path d="M14 20 Q20 6 26 20 Z" fill="#fff3fa" /><path d="M17 21 Q20 12 23 21 Z" fill="#f9c3db" /></>,
  };
  return <svg viewBox="0 0 40 40" width={size} height={size} aria-label={PLANT_INFO[plant].name}>{body[plant]}</svg>;
}
export function SunArt() {
  return <svg viewBox="0 0 40 40" width="100%" height="100%" aria-label="sun tile"><g stroke="#f2a33a" strokeWidth="3" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="20" y1="4" x2="20" y2="9" transform={`rotate(${a} 20 20)`} />)}</g><circle cx="20" cy="20" r="8" fill="#ffd45e" /></svg>;
}
export function WaterArt() {
  return <svg viewBox="0 0 40 40" width="100%" height="100%" aria-label="water tile"><path d="M20 6 C26 16 30 21 30 26 A10 10 0 0 1 10 26 C10 21 14 16 20 6 Z" fill="#5fb7d9" /><path d="M15 26 A5 5 0 0 0 20 31" stroke="#e8f6fb" strokeWidth="2" fill="none" /></svg>;
}
