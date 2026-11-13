import { cutoffFor, dailySeed, isValidDate, kitForDate, shiftDate } from '../shared/daily';
import { scorePlacements } from '../shared/game';
import { CONTRIBUTION_CAP, MAX_ATTEMPTS_PER_DAY, MILESTONES, RULES_VERSION } from '../shared/rules';
import { nextStreak, parseStreak, visibleStreak } from '../shared/streak';
import type { BoardResponse, CommunityState, DayResponse, Placement, SubmitResponse, YesterdayRecap } from '../shared/types';
import { DAY_TTL_SECONDS, k, streakKey, subscribedKey } from './keys';
import { rememberUserKeys, track } from './retention';
import type { Store } from './store';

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
  const [totalRaw, contributorsRaw] = await Promise.all([store.get(k.communityTotal(date)), store.get(k.contributors(date))]);
  const total = num(totalRaw) ?? 0;
  const contributors = num(contributorsRaw) ?? 0;
  return {
    total, contributors, milestones: MILESTONES,
    unlocked: MILESTONES.filter((m) => total >= m.at).map((m) => m.decoration),
    next: MILESTONES.find((m) => total < m.at) ?? null,
  };
}

/** `allowAnyDate` is only for the local preview's sample-day browser. Real server pins to today (UTC). */
export async function getDay(store: Store, player: Player, date: string): Promise<DayResponse> {
  // Every read is independent, so they go out in one parallel round trip instead of ~10 sequential ones.
  const [created, best, attemptsRaw, streakRaw, subscribedRaw, yesterday] = await Promise.all([
    store.set(k.meta(date), JSON.stringify({ seed: dailySeed(date), rulesVersion: RULES_VERSION, cutoff: cutoffFor(date) }), { nx: true }),
    store.get(k.best(date, player.id)),
    store.get(k.attempts(date, player.id)),
    store.get(streakKey(player.id)),
    store.get(subscribedKey(player.id)),
    yesterdayRecap(store, date),
  ]);
  // Only the first load of a day registers the meta key for cleanup (it already carries the 30-day TTL after that).
  if (created) await track(store, date, k.meta(date));
  const attempts = num(attemptsRaw) ?? 0;
  const streak = visibleStreak(parseStreak(streakRaw), date);
  const subscribed = subscribedRaw === '1';
  return {
    date, rulesVersion: RULES_VERSION, seed: dailySeed(date), cutoffUtc: cutoffFor(date), kit: kitForDate(date),
    playerBest: num(best), attemptsLeft: Math.max(0, MAX_ATTEMPTS_PER_DAY - attempts),
    currentStreak: streak.currentStreak, bestStreak: streak.bestStreak, subscribed,
    ...(yesterday ? { yesterday } : {}),
  };
}

export async function yesterdayRecap(store: Store, today: string): Promise<YesterdayRecap | undefined> {
  const date = shiftDate(today, -1);
  const [top, comm] = await Promise.all([store.zTop(k.board(date), 1), community(store, date)]);
  if (!top.length && comm.total === 0) return undefined;
  const topPlayer = top[0] ? ((await store.get(k.name(date, top[0].member))) ?? 'gardener') : null;
  return { date, topScore: top[0]?.score ?? null, topPlayer, parkTotal: comm.total };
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
    const tracked = [k.attempts(date, player.id)];
    if (!result.ok) {
      await track(store, date, ...tracked);
      await rememberUserKeys(store, player.id, { keys: [k.attempts(date, player.id)], dates: [date] });
      return { ok: false, error: result.error, attemptsLeft: Math.max(0, MAX_ATTEMPTS_PER_DAY - attempts) };
    }
    const [prevRaw, streakRaw] = await Promise.all([store.get(k.best(date, player.id)), store.get(streakKey(player.id))]);
    const prev = num(prevRaw);
    const score = result.score.total;
    const improved = prev === null || score > prev;
    const writes: Promise<unknown>[] = [];
    if (improved) {
      const layout = (b!.placements as Placement[]).map(({ pieceId, rotation, flip, row, col }) => ({ pieceId, rotation, flip, row, col }));
      writes.push(
        store.set(k.best(date, player.id), String(score)),
        store.set(k.layout(date, player.id), JSON.stringify(layout)),
        store.set(k.name(date, player.id), player.name),
        store.zAdd(k.board(date), player.id, score),
      );
      tracked.push(k.best(date, player.id), k.layout(date, player.id), k.name(date, player.id), k.board(date));
      const delta = Math.min(score, CONTRIBUTION_CAP) - Math.min(prev ?? 0, CONTRIBUTION_CAP);
      if (delta > 0) { writes.push(store.incrBy(k.communityTotal(date), delta)); tracked.push(k.communityTotal(date)); }
      if (prev === null) { writes.push(store.incrBy(k.contributors(date), 1)); tracked.push(k.contributors(date)); }
    }
    const streak = nextStreak(parseStreak(streakRaw), date);
    writes.push(store.set(streakKey(player.id), JSON.stringify(streak)).then(() => store.expire(streakKey(player.id), DAY_TTL_SECONDS)));
    await Promise.all(writes);
    const [comm] = await Promise.all([
      community(store, date),
      track(store, date, ...tracked),
      rememberUserKeys(store, player.id, {
        keys: [streakKey(player.id), k.best(date, player.id), k.layout(date, player.id), k.name(date, player.id), k.attempts(date, player.id)],
        dates: [date],
      }),
    ]);
    return {
      ok: true as const, score: result.score, best: improved ? score : prev!, improved,
      community: comm, attemptsLeft: MAX_ATTEMPTS_PER_DAY - attempts,
      currentStreak: streak.currentStreak, bestStreak: streak.bestStreak,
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

export async function board(store: Store, player: Player, date: string, n = 5,
  resolveAvatar?: (name: string) => Promise<string | undefined>): Promise<BoardResponse> {
  const [top, best, comm] = await Promise.all([store.zTop(k.board(date), n), store.get(k.best(date, player.id)), community(store, date)]);
  // Each row's name + layout are read together; avatar lookups run in parallel across rows (no N+1 chain).
  const rows = await Promise.all(top.map(async (row, i) => {
    const [nameRaw, layoutRaw] = await Promise.all([store.get(k.name(date, row.member)), store.get(k.layout(date, row.member))]);
    const name = nameRaw ?? 'gardener';
    const snoovatarUrl = resolveAvatar ? await resolveAvatar(name).catch((e: unknown) => { console.warn('sproutgrid avatar lookup failed', e); return undefined; }) : undefined;
    return {
      rank: i + 1, score: row.score, player: name,
      placements: safeLayout(layoutRaw),
      ...(snoovatarUrl ? { snoovatarUrl } : {}),
    };
  }));
  return { date, community: comm, playerBest: num(best), top: rows };
}
