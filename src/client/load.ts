import type { GameApi } from './api';
import type { BoardResponse, DayResponse } from '../shared/types';

/**
 * Load a day, then (without blocking the garden) its park + top layouts.
 * Board failures are swallowed so the plot still shows; `isLive` guards against stale responses.
 */
export async function loadDayAndBoard(api: GameApi, date: string, isLive: () => boolean,
  onDay: (d: DayResponse) => void, onBoard: (b: BoardResponse) => void): Promise<void> {
  const d = await api.day(date);
  if (!isLive()) return;
  onDay(d);
  api.board(d.date).then((b) => { if (isLive()) onBoard(b); }).catch((e: unknown) => { console.warn('SproutGrid: park failed to load', e); /* park stays hidden */ });
}
