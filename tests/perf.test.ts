import { afterAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { cellFromPoint } from '../src/client/Board';
import { hasSavedProgress, initialDate, layoutKey } from '../src/client/storage';
import { createApp } from '../src/server/app';
import { board, getDay, submit } from '../src/server/core';
import { k } from '../src/server/keys';
import { keysForDate, track } from '../src/server/retention';
import { MemoryStore } from '../src/server/store';
import { isValidDate, kitForDate } from '../src/shared/daily';
import { solveKit } from '../src/shared/game';

const date = '2026-11-13';
const sol = solveKit(kitForDate(date))!;

/** MemoryStore that counts calls per method and tracks max in-flight calls (to prove reads run in parallel). */
class CountingStore extends MemoryStore {
  calls: Record<string, number> = {};
  inFlight = 0; maxInFlight = 0;
  constructor() {
    super();
    for (const m of ['get', 'set', 'del', 'incrBy', 'zAdd', 'zTop', 'expire', 'zRem'] as const) {
      const orig = (this as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[m]!.bind(this);
      (this as unknown as Record<string, unknown>)[m] = async (...a: unknown[]) => {
        this.calls[m] = (this.calls[m] ?? 0) + 1;
        this.inFlight++; this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
        await new Promise((r) => setTimeout(r, 1));
        try { return await orig(...a); } finally { this.inFlight--; }
      };
    }
  }
  reset() { this.calls = {}; this.maxInFlight = 0; }
}

describe('Redis round trips', () => {
  it('track() expires only the keys it was given, not the whole day index', async () => {
    const s = new CountingStore();
    // A busy day: 200 players' keys already in the index.
    for (let i = 0; i < 200; i++) await track(s, date, k.best(date, 'u' + i), k.layout(date, 'u' + i));
    s.reset();
    await track(s, date, k.meta(date));
    expect(s.calls.expire).toBe(2); // the key + the index, instead of ~400
    expect(s.calls.set).toBe(1); // index gained meta
    s.reset();
    await track(s, date, k.meta(date));
    expect(s.calls.set ?? 0).toBe(0); // nothing new -> no index rewrite
    // cleanup still finds every key
    const keys = await keysForDate(s, date);
    expect(keys).toContain(k.best(date, 'u199'));
    expect(keys).toContain(k.meta(date));
  });

  it('getDay reads in parallel and only registers meta on the first load', async () => {
    const s = new CountingStore();
    await getDay(s, { id: 'p1', name: 'p1' }, date);
    s.reset();
    await getDay(s, { id: 'p2', name: 'p2' }, date);
    expect(s.maxInFlight).toBeGreaterThanOrEqual(5);
    expect(s.calls.expire ?? 0).toBe(0);
  });

  it('board reads rows in parallel (no N+1 chain) and keeps rank order', async () => {
    const s = new CountingStore();
    for (let i = 0; i < 5; i++) await submit(s, { id: 'b' + i, name: 'bot' + i }, { date, placements: sol.slice(0, 6 - i) }, date);
    s.reset();
    const b = await board(s, { id: 'b0', name: 'bot0' }, date, 5, async (name) => `https://i.redd.it/snoovatar/avatars/${name}.png`);
    expect(b.top.map((t) => t.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(b.top[0]!.player).toBe('bot0');
    expect(s.maxInFlight).toBeGreaterThanOrEqual(5);
  });

  it('submit keeps the same results with parallel writes', async () => {
    const s = new MemoryStore();
    const r1 = await submit(s, { id: 'x', name: 'x' }, { date, placements: sol.slice(0, 3) }, date);
    const r2 = await submit(s, { id: 'x', name: 'x' }, { date, placements: sol }, date);
    const r3 = await submit(s, { id: 'x', name: 'x' }, { date, placements: sol.slice(0, 2) }, date);
    expect(r1.ok && r2.ok && r3.ok).toBe(true);
    if (!r1.ok || !r2.ok || !r3.ok) return;
    expect(r2.improved).toBe(true);
    expect(r3.improved).toBe(false);
    expect(r3.best).toBe(r2.score.total);
    expect(r3.community.contributors).toBe(1);
    expect(r3.currentStreak).toBe(1);
  });
});

const servers: Server[] = [];
afterAll(() => servers.forEach((srv) => srv.close()));

describe('flair moderator lookup', () => {
  it('only asks Reddit for the moderator list when the flair would change', async () => {
    let modCalls = 0, flairCalls = 0;
    const srv = createApp({
      store: new MemoryStore(), currentPlayer: async () => ({ id: 't2_f', name: 'f' }), today: () => date,
      reddit: { isModerator: async () => { modCalls++; return false; }, setFlair: async () => { flairCalls++; } },
    }).listen(0);
    servers.push(srv);
    const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    const post = () => fetch(base + '/api/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date, placements: sol }) });
    expect((await (await post()).json()).flair).toBe('Seedling Planter');
    expect((await (await post()).json()).flair).toBeUndefined();
    expect((await (await post()).json()).flair).toBeUndefined();
    expect(flairCalls).toBe(1);
    expect(modCalls).toBe(1);
  });
  it('a failing moderator lookup never fails the submit', async () => {
    const srv = createApp({
      store: new MemoryStore(), currentPlayer: async () => ({ id: 't2_g', name: 'g' }), today: () => date,
      reddit: { isModerator: async () => { throw new Error('reddit down'); }, setFlair: async () => {} },
    }).listen(0);
    servers.push(srv);
    const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    const res = await fetch(base + '/api/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date, placements: sol }) });
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
  });
});

describe('client helpers', () => {
  it('cellFromPoint maps a point using a cached rect', () => {
    const rect = { left: 10, top: 20, width: 600 };
    expect(cellFromPoint({ clientX: 10, clientY: 20 }, rect)).toEqual([0, 0]);
    expect(cellFromPoint({ clientX: 609, clientY: 619 }, rect)).toEqual([5, 5]);
    expect(cellFromPoint({ clientX: 115, clientY: 125 }, rect)).toEqual([1, 1]);
    expect(cellFromPoint({ clientX: 9, clientY: 20 }, rect)).toBeNull();
    expect(cellFromPoint({ clientX: 50, clientY: 50 }, { left: 0, top: 0, width: 0 })).toBeNull();
  });
  it('splash storage helpers never throw and read saved progress cheaply', () => {
    const mem: Record<string, string> = {};
    const prev = (globalThis as { localStorage?: Storage }).localStorage;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (x: string) => mem[x] ?? null, setItem: (x: string, v: string) => { mem[x] = v; } } });
    try {
      expect(hasSavedProgress(date)).toBe(false);
      mem[layoutKey(date)] = '{"placements":[{"pieceId":"a"}]}';
      expect(hasSavedProgress(date)).toBe(true);
      mem[layoutKey(date)] = '{not json';
      expect(hasSavedProgress(date)).toBe(false);
      mem['pp:selectedDate'] = '2026-01-02';
      expect(initialDate(true, date)).toBe('2026-01-02');
      expect(initialDate(false, date)).toBe(date);
      mem['pp:selectedDate'] = 'garbage';
      expect(initialDate(true, date)).toBe(date);
    } finally {
      if (prev) Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prev });
      else delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  });
});

describe('date validation', () => {
  it('rejects impossible dates without throwing', () => {
    expect(isValidDate('2026-11-13')).toBe(true);
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(() => isValidDate('2026-13-45')).not.toThrow();
    expect(isValidDate('2026-13-45')).toBe(false);
    expect(isValidDate('9999-99-99')).toBe(false);
  });
});
