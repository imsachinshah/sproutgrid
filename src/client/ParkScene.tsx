import type { ReactNode } from 'react';
import { MILESTONES } from '../shared/rules';
import type { CommunityState } from '../shared/types';

function Landmark({ id, unlocked, justUnlocked, label, at, children }: {
  id: string; unlocked: boolean; justUnlocked: boolean; label: string; at: number; children: ReactNode;
}) {
  const title = unlocked ? `${label}, unlocked at ${at} community points` : `${label}, unlocks at ${at} community points`;
  return <g className={`landmark ${unlocked ? 'unlocked' : 'locked'}${justUnlocked ? ' just-unlocked' : ''}`} role="img" aria-label={title}>
    <title>{title}</title>
    {children}
  </g>;
}

/** Miniature community park. Landmarks fill in as the subreddit reaches each milestone. */
export function ParkScene({ community, justUnlocked = [] }: { community: CommunityState; justUnlocked?: string[] }) {
  const on = (name: string) => community.unlocked.includes(name);
  const fresh = (name: string) => justUnlocked.includes(name);
  const nextAt = community.next?.at ?? (community.total || 1);
  const pct = Math.min(100, (community.total / nextAt) * 100);
  return <figure className="park-scene">
    <svg viewBox="0 0 320 120" role="img" aria-label={`Community park, ${community.total} points from ${community.contributors} gardeners.`}>
      <defs>
        <linearGradient id="pp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--park-sky-top)" />
          <stop offset="100%" stopColor="var(--park-sky-bot)" />
        </linearGradient>
        <linearGradient id="pp-grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--park-grass-top)" />
          <stop offset="100%" stopColor="var(--park-grass-bot)" />
        </linearGradient>
      </defs>
      <rect width="320" height="120" rx="10" fill="url(#pp-sky)" />
      <ellipse cx="160" cy="118" rx="170" ry="46" fill="url(#pp-grass)" />
      <path d="M0 78 Q80 70 160 76 T320 72 L320 120 L0 120 Z" fill="url(#pp-grass)" />

      {/* Pebble Path: a winding walk that tiles with stones when unlocked */}
      <Landmark id="path" unlocked={on('Pebble Path')} justUnlocked={fresh('Pebble Path')} label="Pebble Path" at={500}>
        <path d="M18 100 C70 92, 90 86, 150 90 S230 104, 304 88" fill="none" stroke="var(--park-path)" strokeWidth="10" strokeLinecap="round" />
        {on('Pebble Path') && <g fill="var(--park-pebble)">
          {[[40,98],[58,94],[78,91],[100,90],[122,90],[145,91],[168,94],[190,97],[214,98],[236,96],[258,92],[280,89],[298,88],
            [50,102],[90,95],[130,94],[170,98],[210,102],[250,96]].map(([x, y], i) =>
            <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2.2 : 1.6} />)}
        </g>}
      </Landmark>

      {/* Mossy Bench */}
      <Landmark id="bench" unlocked={on('Mossy Bench')} justUnlocked={fresh('Mossy Bench')} label="Mossy Bench" at={150}>
        <g transform="translate(28 68)">
          <rect x="4" y="14" width="3" height="14" rx="1" fill="var(--park-wood)" />
          <rect x="33" y="14" width="3" height="14" rx="1" fill="var(--park-wood)" />
          <rect x="0" y="10" width="40" height="6" rx="2" fill="var(--park-wood)" />
          <rect x="2" y="2" width="36" height="8" rx="2" fill="var(--park-wood)" />
          {on('Mossy Bench') && <g fill="var(--park-moss)">
            <ellipse cx="10" cy="4" rx="6" ry="2.2" />
            <ellipse cx="22" cy="3.5" rx="7" ry="2.4" />
            <ellipse cx="32" cy="5" rx="5" ry="2" />
          </g>}
        </g>
      </Landmark>

      {/* Lantern Arch */}
      <Landmark id="arch" unlocked={on('Lantern Arch')} justUnlocked={fresh('Lantern Arch')} label="Lantern Arch" at={1200}>
        <g transform="translate(132 34)">
          <path d="M6 50 L6 18 A22 22 0 0 1 50 18 L50 50" fill="none" stroke="var(--park-stone)" strokeWidth="5" strokeLinecap="round" />
          <path d="M12 50 L12 20 A16 16 0 0 1 44 20 L44 50" fill="none" stroke="var(--park-stone-2)" strokeWidth="2" />
          <circle cx="28" cy="14" r="4" fill={on('Lantern Arch') ? 'var(--park-lantern)' : 'var(--park-stone)'} />
          {on('Lantern Arch') && <g>
            <path d="M28 18 L24 24 H32 Z" fill="var(--park-lantern)" />
            <ellipse cx="28" cy="22" rx="7" ry="4" fill="var(--park-glow)" opacity="0.7" />
          </g>}
        </g>
      </Landmark>

      {/* Koi Fountain */}
      <Landmark id="fountain" unlocked={on('Koi Fountain')} justUnlocked={fresh('Koi Fountain')} label="Koi Fountain" at={2500}>
        <g transform="translate(210 58)">
          <ellipse cx="24" cy="28" rx="22" ry="9" fill="var(--park-stone)" />
          <ellipse cx="24" cy="26" rx="18" ry="7" fill={on('Koi Fountain') ? 'var(--park-water)' : 'var(--park-stone-2)'} />
          <rect x="21" y="8" width="6" height="14" rx="2" fill="var(--park-stone)" />
          {on('Koi Fountain') && <g>
            <circle cx="24" cy="8" r="4" fill="var(--park-water)" />
            <path d="M24 8 C26 2 30 0 32 4" fill="none" stroke="var(--park-water-hi)" strokeWidth="1.5" />
            <path d="M16 26 Q20 22 24 26" fill="none" stroke="#e07a3f" strokeWidth="1.6" />
            <path d="M26 27 Q30 23 34 26" fill="none" stroke="#d9a441" strokeWidth="1.6" />
          </g>}
        </g>
      </Landmark>

      {/* Grand Greenhouse */}
      <Landmark id="greenhouse" unlocked={on('Grand Greenhouse')} justUnlocked={fresh('Grand Greenhouse')} label="Grand Greenhouse" at={5000}>
        <g transform="translate(258 42)">
          <path d="M4 38 L4 16 L26 4 L48 16 L48 38 Z" fill={on('Grand Greenhouse') ? 'var(--park-glass)' : 'var(--park-stone-2)'} stroke="var(--park-frame)" strokeWidth="2" />
          <path d="M4 16 L48 16 M26 4 V38 M16 16 V38 M36 16 V38" fill="none" stroke="var(--park-frame)" strokeWidth="1.2" />
          {on('Grand Greenhouse') && <g fill="var(--park-moss)">
            <ellipse cx="16" cy="30" rx="5" ry="7" />
            <ellipse cx="26" cy="28" rx="5" ry="8" />
            <ellipse cx="36" cy="31" rx="5" ry="6" />
          </g>}
        </g>
      </Landmark>
    </svg>
    <div className="bar" aria-hidden="true"><div style={{ width: `${pct}%` }} /></div>
    <figcaption className="park-legend">
      {MILESTONES.map((m) => {
        const unlocked = on(m.decoration);
        const label = unlocked ? `${m.decoration}, unlocked` : `${m.decoration}, locked, unlocks at ${m.at} points`;
        return <span key={m.at} className={`park-chip ${unlocked ? 'on' : ''}${fresh(m.decoration) ? ' unlock' : ''}`} title={label} tabIndex={0}>
          {m.decoration}
        </span>;
      })}
    </figcaption>
    <p className="note park-recap"><span className="num">{community.total}</span> points from {community.contributors} gardener{community.contributors === 1 ? '' : 's'}.
      {community.next ? <> Next is {community.next.decoration} at <span className="num">{community.next.at}</span></> : ' Every landmark is built'}</p>
  </figure>;
}
