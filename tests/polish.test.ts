import { describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { createApp } from '../src/server/app';
import { board, getDay, submit } from '../src/server/core';
import { flairKey, k, streakKey, subscribedKey, userIndexKey } from '../src/server/keys';
import { deleteAccountData, rememberUserKeys, triggerUserId } from '../src/server/retention';
import { MemoryStore } from '../src/server/store';
import { kitForDate, shiftDate } from '../src/shared/daily';
import { solveKit } from '../src/shared/game';

const VALID_TRIGGERS = [
  'onAppInstall', 'onAppUpgrade', 'onAutomoderatorFilterComment', 'onAutomoderatorFilterPost',
  'onCommentCreate', 'onCommentDelete', 'onCommentReport', 'onCommentSubmit', 'onCommentUpdate',
  'onMentionInCommentCreate', 'onModAction', 'onModMail',
  'onPostCreate', 'onPostDelete', 'onPostFlairUpdate', 'onPostNsfwUpdate', 'onPostReport',
  'onPostSpoilerUpdate', 'onPostSubmit', 'onPostUpdate',
];

describe('Devvit 0.15.2 triggers', () => {
  it('only declares valid trigger keys and does not invent onAccountDelete', () => {
    const cfg = JSON.parse(readFileSync('devvit.json', 'utf8'));
    expect(Object.keys(cfg.triggers)).toEqual(expect.arrayContaining(['onPostDelete', 'onCommentDelete', 'onAppInstall']));
    for (const key of Object.keys(cfg.triggers)) expect(VALID_TRIGGERS).toContain(key);
    expect(cfg.triggers.onAccountDelete).toBeUndefined();
  });
});

describe('yesterday recap', () => {
  it('surfaces yesterday’s top garden and park total on today’s day payload', async () => {
    const s = new MemoryStore();
    const yesterday = '2026-11-12';
    const today = '2026-11-13';
    expect(shiftDate(yesterday, 1)).toBe(today);
    const full = solveKit(kitForDate(yesterday))!;
    await submit(s, { id: 't2_star', name: 'mossy_mara' }, { date: yesterday, placements: full }, yesterday, true);
    const day = await getDay(s, { id: 't2_you', name: 'you' }, today);
    expect(day.yesterday).toMatchObject({ date: yesterday, topPlayer: 'mossy_mara', parkTotal: expect.any(Number) });
    expect(day.yesterday!.topScore).toBeGreaterThan(0);
    const empty = await getDay(s, { id: 't2_you', name: 'you' }, '2026-10-01');
    expect(empty.yesterday).toBeUndefined();
  });
});

describe('account data cleanup', () => {
  it('deletes personal keys, including streak and leaderboard membership, and leaves community totals', async () => {
    const s = new MemoryStore();
    const date = '2026-11-13';
    const full = solveKit(kitForDate(date))!;
    const u = { id: 't2_alice', name: 'alice' };
    await submit(s, u, { date, placements: full }, date, true);
    await rememberUserKeys(s, u.id, { keys: [subscribedKey(u.id), flairKey(u.id)] });
    await s.set(subscribedKey(u.id), '1');
    await s.set(flairKey(u.id), 'Seedling Planter');
    const before = await board(s, u, date);
    expect(before.top.some((t) => t.player === 'alice')).toBe(true);
    const communityTotal = before.community.total;
    const result = await deleteAccountData(s, u.id);
    expect(result.ok).toBe(true);
    expect(result.deleted).toBeGreaterThan(0);
    expect(await s.get(streakKey(u.id))).toBeUndefined();
    expect(await s.get(k.best(date, u.id))).toBeUndefined();
    expect(await s.get(k.layout(date, u.id))).toBeUndefined();
    expect(await s.get(subscribedKey(u.id))).toBeUndefined();
    expect(await s.get(flairKey(u.id))).toBeUndefined();
    expect(await s.get(userIndexKey(u.id))).toBeUndefined();
    const after = await board(s, { id: 't2_bob', name: 'bob' }, date);
    expect(after.top.some((t) => t.player === 'alice')).toBe(false);
    expect(after.community.total).toBe(communityTotal);
  });
  it('reads a user id from several payload shapes and serves the internal cleanup route', async () => {
    expect(triggerUserId({ userId: 't2_x' })).toBe('t2_x');
    expect(triggerUserId({ user: { id: 't2_y' } })).toBe('t2_y');
    expect(triggerUserId({})).toBeNull();
    const servers: Server[] = [];
    const store = new MemoryStore();
    const date = '2026-11-13';
    const u = { id: 't2_z', name: 'z' };
    await submit(store, u, { date, placements: solveKit(kitForDate(date))! }, date, true);
    const srv = createApp({ store, currentPlayer: async () => u, today: () => date }).listen(0);
    servers.push(srv); await new Promise((r) => srv.once('listening', r));
    const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    const res = await fetch(base + '/internal/account-delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userId: 't2_z' }) });
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
    expect(await store.get(k.best(date, 't2_z'))).toBeUndefined();
    servers.forEach((s) => s.close());
  });
});
