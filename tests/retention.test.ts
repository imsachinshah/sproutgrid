import { afterAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp, triggerId, type CreatedPost } from '../src/server/app';
import { getDay, submit } from '../src/server/core';
import { DAY_TTL_SECONDS, k } from '../src/server/keys';
import { deleteCommentData, recordComment, recordPost, saveReport, sanitizeReportNote } from '../src/server/retention';
import { MemoryStore } from '../src/server/store';
import { kitForDate } from '../src/shared/daily';
import { solveKit } from '../src/shared/game';
import { formatCountdown, msUntil } from '../src/shared/countdown';
import { parkDelta } from '../src/shared/park';
import { CONTRIBUTION_CAP } from '../src/shared/rules';

const servers: Server[] = [];
afterAll(() => servers.forEach((s) => s.close()));
const date = '2026-11-06';
const sol = solveKit(kitForDate(date))!;

async function listen(store: MemoryStore) {
  const srv = createApp({ store, currentPlayer: async () => ({ id: 't2_u', name: 'u' }), today: () => date, createPost: async () => ({ id: 't3_abc', url: 'https://example.test/p/abc' }) }).listen(0);
  servers.push(srv); await new Promise((r) => srv.once('listening', r));
  return `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
}

describe('trigger payloads', () => {
  it('reads post and comment ids from several body shapes', () => {
    expect(triggerId({ postId: 't3_a' }, 'postId')).toBe('t3_a');
    expect(triggerId({ post_id: 't3_b' }, 'postId')).toBe('t3_b');
    expect(triggerId({ post: { id: 't3_c' } }, 'postId')).toBe('t3_c');
    expect(triggerId({ type: 'PostDelete' }, 'postId')).toBe(null);
    expect(triggerId({ commentId: 't1_x' }, 'commentId')).toBe('t1_x');
    expect(triggerId({ comment: { id: 't1_y' } }, 'commentId')).toBe('t1_y');
  });
});

describe('post and comment deletion', () => {
  it('deletes a day’s stored data when its post is deleted, including t3_ variants', async () => {
    const store = new MemoryStore();
    await submit(store, { id: 't2_u', name: 'u' }, { date, placements: sol }, date);
    await recordPost(store, date, { id: 't3_abc', url: 'https://example.test/p/abc' });
    expect(await store.get(k.best(date, 't2_u'))).toBeTruthy();
    expect(await store.get(k.post(date))).toBeTruthy();
    const base = await listen(store);
    const res = await fetch(base + '/internal/triggers/post-delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ postId: 'abc' }) });
    expect(await res.json()).toEqual({ ok: true, deleted: true });
    expect(await store.get(k.best(date, 't2_u'))).toBeUndefined();
    expect(await store.get(k.post(date))).toBeUndefined();
    expect(await store.get(`pp:post:t3_abc`)).toBeUndefined();
    expect(await store.zTop(k.board(date), 5)).toEqual([]);
  });
  it('is idempotent for an unknown post', async () => {
    const base = await listen(new MemoryStore());
    const res = await fetch(base + '/internal/triggers/post-delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ postId: 't3_missing' }) });
    expect(await res.json()).toEqual({ ok: true, deleted: false });
  });
  it('deletes a recorded comment and ignores unknown ones', async () => {
    const store = new MemoryStore();
    await recordComment(store, 't1_zzz', { text: 'score 12' });
    expect(await deleteCommentData(store, 'zzz')).toBe(true);
    expect(await store.get('pp:comment:t1_zzz')).toBeUndefined();
    expect(await deleteCommentData(store, 't1_nope')).toBe(false);
    const base = await listen(store);
    const res = await fetch(base + '/internal/triggers/comment-delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ comment: { id: 't1_nope' } }) });
    expect(await res.json()).toEqual({ ok: true, deleted: false });
  });
});

describe('TTLs', () => {
  it('expires daily keys after 30 days', async () => {
    const store = new MemoryStore();
    const t0 = Date.parse('2026-11-06T00:00:00Z');
    store.now = () => t0;
    await getDay(store, { id: 't2_u', name: 'u' }, date);
    expect(await store.get(k.meta(date))).toBeTruthy();
    store.now = () => t0 + DAY_TTL_SECONDS * 1000 + 1;
    expect(await store.get(k.meta(date))).toBeUndefined();
  });
  it('keeps keys inside the 30-day window', async () => {
    const store = new MemoryStore();
    const t0 = Date.parse('2026-11-06T00:00:00Z');
    store.now = () => t0;
    await getDay(store, { id: 't2_u', name: 'u' }, date);
    store.now = () => t0 + (DAY_TTL_SECONDS - 60) * 1000;
    expect(await store.get(k.meta(date))).toBeTruthy();
  });
});

describe('reports', () => {
  it('stores a short note and rejects an empty one', async () => {
    const store = new MemoryStore();
    expect(sanitizeReportNote('   ')).toBe(null);
    expect(sanitizeReportNote('x'.repeat(600))?.length).toBe(500);
    expect((await saveReport(store, { date, userId: 't2_u', note: '  The board froze  ' })).ok).toBe(true);
    const base = await listen(store);
    const bad = await fetch(base + '/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date, note: '   ' }) });
    expect(bad.status).toBe(400);
    const ok = await fetch(base + '/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date, note: 'Score did not update' }) });
    expect((await ok.json()).ok).toBe(true);
  });
});

describe('comment route', () => {
  it('explains when today’s score thread is not up yet', async () => {
    const base = await listen(new MemoryStore());
    const res = await fetch(base + '/api/comment', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date, text: 'hi' }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(String(body.error)).toMatch(/score thread/i);
  });
});

describe('park delta and countdown', () => {
  it('caps the park contribution and only counts improvements', () => {
    expect(parkDelta(null, 80, true)).toBe(80);
    expect(parkDelta(40, 90, true)).toBe(50);
    expect(parkDelta(40, 30, false)).toBe(0);
    expect(parkDelta(90, 200, true)).toBe(CONTRIBUTION_CAP - 90);
  });
  it('formats the countdown to the next UTC day', () => {
    expect(msUntil('2026-11-07T00:00:00.000Z', Date.parse('2026-11-06T22:00:00.000Z'))).toBe(2 * 3600 * 1000);
    expect(formatCountdown(2 * 3600 * 1000 + 12 * 60 * 1000)).toBe('2h 12m');
    expect(formatCountdown(45 * 1000)).toBe('45s');
    expect(formatCountdown(0)).toBe('0s');
  });
});
