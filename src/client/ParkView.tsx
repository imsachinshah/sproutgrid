import { CONTRIBUTION_CAP } from '../shared/rules';
import type { BoardResponse, Kit } from '../shared/types';
import { isSnoovatarUrl } from './avatar';
import { MiniGrid } from './MiniGrid';

export function PlayerAvatar({ name, url }: { name: string; url?: string }) {
  if (isSnoovatarUrl(url)) return <img className="avatar" src={url} alt="" width={28} height={28} />;
  return <span className="avatar fallback" aria-hidden="true" title={name}>🌿</span>;
}

export function ParkView({ kit, board, justUnlocked = [] }: { kit: Kit; board: BoardResponse; justUnlocked?: string[] }) {
  const nextAt = board.community.next?.at ?? (board.community.total || 1);
  return <div className="park">
    <div className="bar"><div style={{ width: `${Math.min(100, (board.community.total / nextAt) * 100)}%` }} /></div>
    <p className="note">Each gardener’s best garden adds up to {CONTRIBUTION_CAP} points to the park, once per day.</p>
    <p>{board.community.total} pts from {board.community.contributors} gardeners
      {board.community.next ? <> · next: <b>{board.community.next.decoration}</b> at {board.community.next.at}</> : ' · park complete!'}</p>
    <div className="decor">{board.community.milestones.map((m) =>
      <span key={m.at} className={`${board.community.unlocked.includes(m.decoration) ? 'on' : ''}${justUnlocked.includes(m.decoration) ? ' unlock' : ''}`}>{board.community.unlocked.includes(m.decoration) ? '🏵️' : '🔒'} {m.decoration}</span>)}</div>
    <h3>Today’s top layouts</h3>
    <ol className="top">{board.top.map((t) => <li key={t.rank}><PlayerAvatar name={t.player} url={t.snoovatarUrl} /><MiniGrid kit={kit} placements={t.placements} /><div><b>#{t.rank} {t.player}</b><br />{t.score} pts</div></li>)}</ol>
  </div>;
}

export function ParkBar({ board }: { board: BoardResponse }) {
  const nextAt = board.community.next?.at ?? (board.community.total || 1);
  return <div className="park-bar">
    <div className="bar"><div style={{ width: `${Math.min(100, (board.community.total / nextAt) * 100)}%` }} /></div>
    <p>{board.community.total} pts · {board.community.contributors} gardeners{board.community.next ? ` · next ${board.community.next.decoration}` : ' · park complete'}</p>
  </div>;
}
