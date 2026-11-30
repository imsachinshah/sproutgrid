import { CONTRIBUTION_CAP } from '../shared/rules';
import type { BoardResponse, Kit } from '../shared/types';
import { isSnoovatarUrl } from './avatar';
import { MiniGrid } from './MiniGrid';
import { ParkScene } from './ParkScene';

export function PlayerAvatar({ name, url }: { name: string; url?: string }) {
  if (isSnoovatarUrl(url)) return <img className="avatar" src={url} alt="" width={28} height={28} />;
  return <span className="avatar fallback" aria-hidden="true" title={name}>{(name.replace(/^u\//, '')[0] ?? '?').toUpperCase()}</span>;
}

export function ParkView({ kit, board, justUnlocked = [] }: { kit: Kit; board: BoardResponse; justUnlocked?: string[] }) {
  return <div className="park">
    <ParkScene community={board.community} justUnlocked={justUnlocked} />
    <p className="note">Each gardener’s best garden adds up to {CONTRIBUTION_CAP} points to the park, once per day</p>
    <h4>Today’s top layouts</h4>
    <ol className="top">{board.top.map((t) => <li key={t.rank}>
      <span className="rank">{t.rank}</span>
      <PlayerAvatar name={t.player} url={t.snoovatarUrl} />
      <MiniGrid kit={kit} placements={t.placements} />
      <span className="who">{t.player}</span>
      <span className="pts">{t.score}</span>
    </li>)}</ol>
  </div>;
}
