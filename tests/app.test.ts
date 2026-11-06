import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../src/server/app';
import { MemoryStore, type Store } from '../src/server/store';
import { kitForDate } from '../src/shared/daily';
import { solveKit } from '../src/shared/game';

const date = '2026-11-06'; const sol = solveKit(kitForDate(date))!;
let player: { id: string; name: string } | null = { id: 't2_u', name: 'u' };
const store = new MemoryStore();
const broken: Store = { ...store, get: async () => { throw new Error('redis down'); } } as unknown as Store;
let base = '', brokenBase = ''; const servers: Server[] = [];
const listen = async (s: Store) => {
  const srv = createApp({ store: s, currentPlayer: async () => player, today: () => date }).listen(0);
  servers.push(srv); await new Promise((r) => srv.once('listening', r));
  return `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
};
beforeAll(async () => { base = await listen(store); brokenBase = await listen(broken); });
afterAll(() => servers.forEach((s) => s.close()));
const post = (b: string, body: string) => fetch(b + '/api/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body });

describe('HTTP routes', () => {
  it('serves day, submit and board; identity from context, not body', async () => {
    expect((await (await fetch(base + '/api/day')).json()).date).toBe(date);
    const r = await (await post(base, JSON.stringify({ date, placements: sol, userId: 'mallory', score: 1e9 }))).json();
    expect(r.ok).toBe(true);
    const b = await (await fetch(base + '/api/board')).json();
    expect(b.top[0].player).toBe('u');
  });
  it('guests can view but not submit', async () => {
    player = null;
    expect((await fetch(base + '/api/day')).status).toBe(200);
    const res = await post(base, JSON.stringify({ date, placements: sol }));
    expect(res.status).toBe(401); expect((await res.json()).ok).toBe(false);
    player = { id: 't2_u', name: 'u' };
  });
  it('malformed JSON returns JSON 400', async () => {
    const res = await post(base, '{bad');
    expect(res.status).toBe(400); expect((await res.json()).ok).toBe(false);
  });
  it('store failures return JSON 500 instead of hanging', async () => {
    for (const path of ['/api/day', '/api/board']) {
      const res = await fetch(brokenBase + path, { signal: AbortSignal.timeout(2000) });
      expect(res.status).toBe(500);
    }
    const res = await post(brokenBase, JSON.stringify({ date, placements: sol }));
    expect(res.status).toBe(500); expect((await res.json()).ok).toBe(false);
  });
  it('corrupt numeric values do not produce NaN', async () => {
    const s = new MemoryStore(); const u = { id: 't2_z', name: 'z' };
    await s.set(`pp:${date}:best:${u.id}`, 'garbage'); await s.set(`pp:${date}:attempts:${u.id}`, 'x');
    const { submit, getDay } = await import('../src/server/core');
    const d = await getDay(s, u, date);
    expect(d.playerBest).toBeNull(); expect(d.attemptsLeft).toBe(25);
  });
});
