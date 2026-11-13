import { shiftDate } from './daily';

export interface Streak {
  lastUTCDate: string;
  currentStreak: number;
  bestStreak: number;
}

export function parseStreak(raw: string | undefined): Streak | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Streak>;
    if (!v || typeof v.lastUTCDate !== 'string') return null;
    const currentStreak = v.currentStreak, bestStreak = v.bestStreak;
    if (typeof currentStreak !== 'number' || typeof bestStreak !== 'number') return null;
    if (!Number.isInteger(currentStreak) || !Number.isInteger(bestStreak) || currentStreak < 0 || bestStreak < 0) return null;
    return { lastUTCDate: v.lastUTCDate, currentStreak, bestStreak };
  } catch { return null; }
}

/** Update on the first valid submit of a UTC day. Later submits the same day are preserved. */
export function nextStreak(prev: Streak | null, date: string): Streak {
  if (prev?.lastUTCDate === date) return prev;
  if (prev && shiftDate(prev.lastUTCDate, 1) === date) {
    const currentStreak = prev.currentStreak + 1;
    return { lastUTCDate: date, currentStreak, bestStreak: Math.max(prev.bestStreak, currentStreak) };
  }
  return { lastUTCDate: date, currentStreak: 1, bestStreak: Math.max(prev?.bestStreak ?? 0, 1) };
}

/** What to show before today’s first submit: keep the streak if yesterday was played, else current is 0. */
export function visibleStreak(prev: Streak | null, today: string): { currentStreak: number; bestStreak: number } {
  if (!prev) return { currentStreak: 0, bestStreak: 0 };
  if (prev.lastUTCDate === today || shiftDate(prev.lastUTCDate, 1) === today) {
    return { currentStreak: prev.currentStreak, bestStreak: prev.bestStreak };
  }
  return { currentStreak: 0, bestStreak: prev.bestStreak };
}
