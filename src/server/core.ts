import { cutoffFor, dailySeed, isValidDate, kitForDate } from '../shared/daily';
import { scorePlacements } from '../shared/game';
import { CONTRIBUTION_CAP, MAX_ATTEMPTS_PER_DAY, MILESTONES, RULES_VERSION } from '../shared/rules';
import type { BoardResponse, CommunityState, DayResponse, Placement, SubmitResponse } from '../shared/types';
import type { Store } from './store';

const k = {
  best: (d: string, u: string) => `pp:${d}:best:${u}`,
  layout: (d: string, u: string) => `pp:${d}:layout:${u}`,
  name: (d: string, u: string) => `pp:${d}:name:${u}`,
  attempts: (d: string, u: string) => `pp:${d}:attempts:${u}`,
  lock: (d: string, u: string) => `pp:${d}:lock:${u}`,
  board: (d: string) => `pp:${d}:leaderboard`,
  communityTotal: (d: string) => `pp:${d}:community:total`,
  contributors: (d: string) => `pp:${d}:community:contributors`,
  meta: (d: string) => `pp:${d}:meta`,
};

/** Corrupt/missing numeric Redis values read as null instead of NaN. */
const num = (v: string | undefined): number | null => { if (v === undefined) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

export interface Player { id: string; name: string }

async function withLock<T>(store: Store, key: string, fn: () => Promise<T>): Promise<T> {
  for (let i = 0; i < 50; i++) {
    if (await store.set(key, '1', { nx: true, expiration: new Date(Date.now() + 5000) })) {
      try { return await fn(); } finally { await store.del(key); }
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('busy, try again');
}

export async function community(store: Store, date: string): Promise<CommunityState> {
  const total = num(await store.get(k.communityTotal(date))) ?? 0;
  const contributors = num(await store.get(k.contributors(date))) ?? 0;
  return {
    total, contributors, milestones: MILESTONES,
    unlocked: MILESTONES.filter((m) => total >= m.at).map((m) => m.decoration),
    next: MILESTONES.find((m) => total < m.at) ?? null,
  };
}

/** `allowAnyDate` is only for the local preview's sample-day browser. Real server pins to today (UTC). */
export async function getDay(store: Store, player: Player, date: string): Promise<DayResponse> {
  await store.set(k.meta(date), JSON.stringify({ seed: dailySeed(date), rulesVersion: RULES_VERSION, cutoff: cutoffFor(date) }), { nx: true });
  const best = await store.get(k.best(date, player.id));
  const attempts = num(await store.get(k.attempts(date, player.id))) ?? 0;
  return {
    date, rulesVersion: RULES_VERSION, seed: dailySeed(date), cutoffUtc: cutoffFor(date), kit: kitForDate(date),
    playerBest: num(best), attemptsLeft: Math.max(0, MAX_ATTEMPTS_PER_DAY - attempts),
  };
}

export async function submit(store: Store, player: Player, body: unknown, today: string, allowAnyDate = false): Promise<SubmitResponse> {
  const b = body as { date?: unknown; placements?: unknown } | null;
  const date = typeof b?.date === 'string' ? b.date : '';
  if (!isValidDate(date)) return { ok: false, error: 'bad date' };
  if (!allowAnyDate && date !== today) return { ok: false, error: "this day's garden has closed" };
  if (!Array.isArray(b?.placements) || b.placements.length === 0) return { ok: false, error: 'Place at least one plant before submitting' };
  const result = scorePlacements(kitForDate(date), b?.placements);

  return withLock(store, k.lock(date, player.id), async (): Promise<SubmitResponse> => {
    // Any non-empty submit for an open day counts as a try, valid or not. Stop counting once the limit is hit.
    const used = num(await store.get(k.attempts(date, player.id))) ?? 0;
    if (used >= MAX_ATTEMPTS_PER_DAY) return { ok: false, error: 'attempt limit reached for today', attemptsLeft: 0 };
    const attempts = await store.incrBy(k.attempts(date, player.id), 1);
    if (!result.ok) return { ok: false, error: result.error, attemptsLeft: Math.max(0, MAX_ATTEMPTS_PER_DAY - attempts) };
    const prevRaw = await store.get(k.best(date, player.id));
    const prev = num(prevRaw);
    const score = result.score.total;
    const improved = prev === null || score > prev;
    if (improved) {
      await store.set(k.best(date, player.id), String(score));
      await store.set(k.layout(date, player.id), JSON.stringify((b!.placements as Placement[]).map(({ pieceId, rotation, flip, row, col }) => ({ pieceId, rotation, flip, row, col }))));
      await store.set(k.name(date, player.id), player.name);
      await store.zAdd(k.board(date), player.id, score);
      const delta = Math.min(score, CONTRIBUTION_CAP) - Math.min(prev ?? 0, CONTRIBUTION_CAP);
      if (delta > 0) await store.incrBy(k.communityTotal(date), delta);
      if (prev === null) await store.incrBy(k.contributors(date), 1);
    }
    return {
      ok: true as const, score: result.score, best: improved ? score : prev!, improved,
      community: await community(store, date), attemptsLeft: MAX_ATTEMPTS_PER_DAY - attempts,
    };
  });
}

/** Corrupt stored layouts must never break /api/board: anything unreadable becomes []. */
export function safeLayout(raw: string | undefined): Placement[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter((p): p is Placement => !!p && typeof p === 'object' && typeof p.pieceId === 'string' &&
      Number.isInteger(p.rotation) && typeof p.flip === 'boolean' && Number.isInteger(p.row) && Number.isInteger(p.col))
      .map(({ pieceId, rotation, flip, row, col }) => ({ pieceId, rotation, flip, row, col }));
  } catch { return []; }
}

export async function board(store: Store, player: Player, date: string, n = 5): Promise<BoardResponse> {
  const top = await store.zTop(k.board(date), n);
  const best = await store.get(k.best(date, player.id));
  return {
    date, community: await community(store, date), playerBest: num(best),
    top: await Promise.all(top.map(async (t, i) => ({
      rank: i + 1, score: t.score,
      player: (await store.get(k.name(date, t.member))) ?? 'gardener',
      placements: safeLayout(await store.get(k.layout(date, t.member))),
    }))),
  };
}
