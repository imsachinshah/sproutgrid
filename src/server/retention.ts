import { commentMapKey, DAY_TTL_SECONDS, idVariants, k, postMapKey, reportKey } from './keys';
import type { Store } from './store';

function parseIndex(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}

/** Remember a key for a UTC day and refresh its 30-day TTL. */
export async function track(store: Store, date: string, ...keys: string[]): Promise<void> {
  const uniq = [...new Set(keys.filter(Boolean))];
  if (!uniq.length) return;
  const index = k.index(date);
  const next = [...new Set([...parseIndex(await store.get(index)), ...uniq, index])];
  await store.set(index, JSON.stringify(next));
  for (const key of next) await store.expire(key, DAY_TTL_SECONDS);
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

export { DAY_TTL_SECONDS, MAX_REPORT_LEN };
