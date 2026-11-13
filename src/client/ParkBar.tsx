import type { BoardResponse } from '../shared/types';

/** Compact park progress for the splash (kept separate so the splash never loads the park scene art). */
export function ParkBar({ board }: { board: BoardResponse }) {
  const nextAt = board.community.next?.at ?? (board.community.total || 1);
  return <div className="park-bar">
    <div className="bar"><div style={{ width: `${Math.min(100, (board.community.total / nextAt) * 100)}%` }} /></div>
    <p>{board.community.total} pts · {board.community.contributors} gardeners{board.community.next ? ` · next ${board.community.next.decoration}` : ' · park complete'}</p>
  </div>;
}
