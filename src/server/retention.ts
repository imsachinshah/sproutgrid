import { commentMapKey, DAY_TTL_SECONDS, flairKey, idVariants, k, postMapKey, reportKey, streakKey, subscribedKey, userIndexKey } from './keys';
import type { Store } from './store';

function parseIndex(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}

/**
 * Remember keys for a UTC day and give the touched keys (plus the index) a 30-day TTL.
 * Only the keys passed in are expired, in parallel — not every key already in the index — so a
 * busy day costs O(keys touched) Redis calls instead of O(all players' keys) on every request.
 * The index is only rewritten when it actually gains a key.
 */
export async function track(store: Store, date: string, ...keys: string[]): Promise<void> {
  const uniq = [...new Set(keys.filter(Boolean))];
  if (!uniq.length) return;
  const index = k.index(date);
  const prev = parseIndex(await store.get(index));
  const known = new Set(prev);
  const added = [...uniq, index].filter((key) => !known.has(key));
  if (added.length) await store.set(index, JSON.stringify([...prev, ...added]));
  await Promise.all([...new Set([...uniq, index])].map((key) => store.expire(key, DAY_TTL_SECONDS)));
}

export async function recordPost(store: Store, date: string, post: { id: string; url: string }): Promise<void> {
  const body = JSON.stringify(post);
  await store.set(k.post(date), body);
  const maps = idVariants(post.id).map(postMapKey);
  for (const key of maps) await store.set(key, date);
  await track(store, date, k.post(date), ...maps);
}

export async function recordSticky(store: Store, date: string, commentId: string): Promise<void> {
  await store.set(k.sticky(date), commentId);
  await recordComment(store, commentId, { date, kind: 'sticky' });
  await track(store, date, k.sticky(date), commentMapKey(commentId), ...idVariants(commentId).map(commentMapKey));
}

async function lookupMappedDate(store: Store, id: string, map: (id: string) => string): Promise<string | undefined> {
  for (const variant of idVariants(id)) {
    const date = await store.get(map(variant));
    if (date) return date;
  }
  return undefined;
}

export async function keysForDate(store: Store, date: string): Promise<string[]> {
  const listed = parseIndex(await store.get(k.index(date)));
  const known = [k.index(date), k.meta(date), k.board(date), k.communityTotal(date), k.contributors(date), k.post(date), k.postLock(date), k.sticky(date)];
  const postRaw = await store.get(k.post(date));
  const maps: string[] = [];
  if (postRaw) {
    try {
      const post = JSON.parse(postRaw) as { id?: string };
      if (typeof post.id === 'string') maps.push(...idVariants(post.id).map(postMapKey));
    } catch { /* ignore corrupt post record */ }
  }
  const stickyId = await store.get(k.sticky(date));
  if (stickyId) maps.push(...idVariants(stickyId).map(commentMapKey));
  const top = await store.zTop(k.board(date), 1000);
  const userKeys = top.flatMap((t) => [k.best(date, t.member), k.layout(date, t.member), k.name(date, t.member), k.attempts(date, t.member), k.lock(date, t.member)]);
  return [...new Set([...listed, ...known, ...maps, ...userKeys])];
}

/** Remove every Redis record tied to a daily post (Devvit Rules: honor PostDelete). */
export async function deletePostData(store: Store, postId: string): Promise<boolean> {
  const date = await lookupMappedDate(store, postId, postMapKey);
  if (!date) {
    for (const variant of idVariants(postId)) await store.del(postMapKey(variant));
    return false;
  }
  for (const key of await keysForDate(store, date)) await store.del(key);
  return true;
}

/** Remove stored content for a deleted comment, if we recorded one. */
export async function deleteCommentData(store: Store, commentId: string): Promise<boolean> {
  let found = false;
  for (const variant of idVariants(commentId)) {
    const key = commentMapKey(variant);
    if (await store.get(key)) { found = true; await store.del(key); }
  }
  return found;
}

export async function recordComment(store: Store, commentId: string, payload: object): Promise<void> {
  const key = commentMapKey(commentId);
  await store.set(key, JSON.stringify(payload));
  await store.expire(key, DAY_TTL_SECONDS);
}

const MAX_REPORT_LEN = 500;
const MAX_REPORTS_PER_DAY = 20;

export function sanitizeReportNote(note: unknown): string | null {
  if (typeof note !== 'string') return null;
  const text = note.replace(/\s+/g, ' ').trim().slice(0, MAX_REPORT_LEN);
  return text.length ? text : null;
}

export async function saveReport(store: Store, opts: { date: string; userId: string; note: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const note = sanitizeReportNote(opts.note);
  if (!note) return { ok: false, error: 'Please describe the problem in a short note' };
  const countKey = `pp:${opts.date}:reportcount:${opts.userId}`;
  const used = Number((await store.get(countKey)) ?? 0);
  if (used >= MAX_REPORTS_PER_DAY) return { ok: false, error: 'Thanks — you’ve already sent several reports today' };
  const id = `${opts.date}-${opts.userId}-${Date.now()}`;
  const key = reportKey(id);
  await store.set(key, JSON.stringify({ id, date: opts.date, userId: opts.userId, note, at: new Date().toISOString() }));
  await store.incrBy(countKey, 1);
  await track(store, opts.date, key, countKey);
  return { ok: true };
}


interface UserIndex { keys: string[]; dates: string[] }
function parseUserIndex(raw: string | undefined): UserIndex {
  if (!raw) return { keys: [], dates: [] };
  try {
    const v = JSON.parse(raw) as Partial<UserIndex>;
    const keys = Array.isArray(v.keys) ? v.keys.filter((x): x is string => typeof x === 'string') : [];
    const dates = Array.isArray(v.dates) ? v.dates.filter((x): x is string => typeof x === 'string') : [];
    return { keys, dates };
  } catch { return { keys: [], dates: [] }; }
}

/** Remember per-user keys (streak, flair, day scores) so account cleanup can find them. */
export async function rememberUserKeys(store: Store, userId: string, add: { keys?: string[]; dates?: string[] }): Promise<void> {
  if (!userId) return;
  const indexKey = userIndexKey(userId);
  const prev = parseUserIndex(await store.get(indexKey));
  const keys = [...new Set([...prev.keys, ...(add.keys ?? []), streakKey(userId), subscribedKey(userId), flairKey(userId), indexKey])];
  const dates = [...new Set([...prev.dates, ...(add.dates ?? [])])];
  await store.set(indexKey, JSON.stringify({ keys, dates }));
  await store.expire(indexKey, DAY_TTL_SECONDS);
}

/** Delete this player’s stored records. Community totals stay (they are aggregate, not personal content). */
export async function deleteAccountData(store: Store, userId: string): Promise<{ ok: true; deleted: number }> {
  const id = userId.trim();
  if (!id) return { ok: true, deleted: 0 };
  const prev = parseUserIndex(await store.get(userIndexKey(id)));
  const known = [streakKey(id), subscribedKey(id), flairKey(id), userIndexKey(id)];
  const dayKeys = prev.dates.flatMap((date) => [k.best(date, id), k.layout(date, id), k.name(date, id), k.attempts(date, id), k.lock(date, id)]);
  const all = [...new Set([...prev.keys, ...known, ...dayKeys])];
  for (const date of prev.dates) await store.zRem(k.board(date), [id]);
  for (const key of all) await store.del(key);
  return { ok: true, deleted: all.length };
}

/** Read a user id from a possible future account-deletion payload. */
export function triggerUserId(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const nested = b.user && typeof b.user === 'object' ? (b.user as { id?: unknown }).id : undefined;
  const id = b.userId ?? b.user_id ?? b.accountId ?? nested;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

export { DAY_TTL_SECONDS, MAX_REPORT_LEN };

