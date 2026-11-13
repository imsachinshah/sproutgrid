import { afterAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../src/server/app';
import { flairKey } from '../src/server/keys';
import { MemoryStore } from '../src/server/store';
import { kitForDate } from '../src/shared/daily';
import { pickFlair, shouldSkipModeratorFlair } from '../src/shared/flair';
import { solveKit } from '../src/shared/game';

describe('pickFlair', () => {
  it('awards Seedling Planter on a first plot and never includes a comma', () => {
    const a = pickFlair({ plots: 1, currentStreak: 1, bestStreak: 1, unlocked: [] });
    expect(a?.text).toBe('Seedling Planter');
    expect(a?.text.includes(',')).toBe(false);
  });
  it('picks the highest rank among streak and park milestones', () => {
    expect(pickFlair({ plots: 1, currentStreak: 3, bestStreak: 3, unlocked: [] })?.text).toBe('3-Day Sprout');
    expect(pickFlair({ plots: 1, currentStreak: 7, bestStreak: 7, unlocked: [] })?.text).toBe('Sunlit Keeper');
    expect(pickFlair({ plots: 1, currentStreak: 2, bestStreak: 2, unlocked: ['Lantern Arch'] })?.text).toBe('Lantern Arch Gardener');
    expect(pickFlair({ plots: 1, currentStreak: 7, bestStreak: 7, unlocked: ['Lantern Arch'] })?.text).toBe('Lantern Arch Gardener');
    expect(pickFlair({ plots: 0, currentStreak: 0, bestStreak: 0, unlocked: [] })).toBeNull();
  });
  it('shouldSkipModeratorFlair is true only for moderators', () => {
    expect(shouldSkipModeratorFlair(true)).toBe(true);
    expect(shouldSkipModeratorFlair(false)).toBe(false);
  });
});

const servers: Server[] = [];
afterAll(() => servers.forEach((s) => s.close()));
const date = '2026-11-06';
const sol = solveKit(kitForDate(date))!;

async function start(opts: { isMod: boolean; setFlair: (u: string, a: { text: string }) => Promise<void>; store?: MemoryStore; name?: string }) {
  const store = opts.store ?? new MemoryStore();
  const srv = createApp({
    store, currentPlayer: async () => ({ id: 't2_u', name: opts.name ?? 'u' }), today: () => date,
    reddit: { isModerator: async () => opts.isMod, setFlair: opts.setFlair },
  }).listen(0);
  servers.push(srv); await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  return { store, submit: () => fetch(base + '/api/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date, placements: sol }) }).then((r) => r.json()) };
}

describe('flair awards on submit', () => {
  it('awards garden flair on a new personal best and skips moderators', async () => {
    const awarded: string[] = [];
    const regular = await start({ isMod: false, setFlair: async (_u, a) => { awarded.push(a.text); } });
    const r = await regular.submit();
    expect(r.ok).toBe(true);
    expect(r.flair).toBe('Seedling Planter');
    expect(awarded).toEqual(['Seedling Planter']);
    expect(await regular.store.get(flairKey('t2_u'))).toBe('Seedling Planter');
    const again = await regular.submit();
    expect(again.flair).toBeUndefined();
    expect(awarded).toHaveLength(1);

    const mods: string[] = [];
    const mod = await start({ isMod: true, name: 'mod', setFlair: async (_u, a) => { mods.push(a.text); } });
    const m = await mod.submit();
    expect(m.ok).toBe(true);
    expect(m.flair).toBeUndefined();
    expect(mods).toEqual([]);
    expect(await mod.store.get(flairKey('t2_u'))).toBeUndefined();
  });
});
