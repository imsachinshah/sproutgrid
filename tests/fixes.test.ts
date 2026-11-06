import { describe, expect, it } from 'vitest';
import { board, submit } from '../src/server/core';
import { MemoryStore } from '../src/server/store';
import { parseSavedLayout } from '../src/client/saved';
import { kitForDate } from '../src/shared/daily';
import { solveKit } from '../src/shared/game';

const date = '2026-11-06'; const kit = kitForDate(date); const sol = solveKit(kit)!;
const u = { id: 't2_u', name: 'u' };

describe('saved layout recovery', () => {
  it('discards corrupt, stale or invalid layouts instead of failing', () => {
    for (const raw of [null, '', '{not json', 'null', '42', '"x"', '{"placements":"no"}',
      JSON.stringify({ placements: [sol[0], sol[0]] }),                       // duplicate/overlap
      JSON.stringify({ placements: [{ pieceId: 'zz', rotation: 0, flip: false, row: 0, col: 0 }] }), // unknown piece (old kit)
      JSON.stringify({ placements: [{ ...sol[0]!, row: 9 }] })]) {
      expect(parseSavedLayout(kit, raw).placements).toEqual([]);
    }
  });
  it('keeps a valid layout and only sane orientations', () => {
    const raw = JSON.stringify({ placements: sol.slice(0, 2), orient: { a: { rotation: 1, flip: true }, b: { rotation: 9, flip: 1 }, zz: { rotation: 0, flip: false } } });
    const r = parseSavedLayout(kit, raw);
    expect(r.placements).toEqual(sol.slice(0, 2));
    expect(r.orient).toEqual({ a: { rotation: 1, flip: true } });
  });
});

describe('empty submit', () => {
  it('is rejected and does not create a best, contributor, or use a try', async () => {
    const s = new MemoryStore();
    expect(await submit(s, u, { date, placements: [] }, date)).toEqual({ ok: false, error: 'Place at least one plant before submitting' });
    const b = await board(s, u, date);
    expect(b.playerBest).toBeNull(); expect(b.community.contributors).toBe(0); expect(b.top).toEqual([]);
    expect(await s.get(`pp:${date}:attempts:${u.id}`)).toBeUndefined();
  });
});

describe('mock store persistence', () => {
  it('snapshot/restore keeps bests, tries, park and leaderboard', async () => {
    const s = new MemoryStore();
    await submit(s, u, { date, placements: sol }, date);
    await submit(s, { id: 't2_v', name: 'v' }, { date, placements: sol.slice(0, 2) }, date);
    const before = await board(s, u, date);
    const r = MemoryStore.restore(s.snapshot());
    expect(await board(r, u, date)).toEqual(before);
    expect(await r.get(`pp:${date}:attempts:${u.id}`)).toBe('1');
    const again = await submit(r, u, { date, placements: sol.slice(0, 1) }, date);
    expect(again.ok && !again.improved && again.attemptsLeft).toBe(23);
  });
  it('restore tolerates garbage and drops stale locks', async () => {
    for (const raw of [null, '', '{bad', '{"v":2}', '[]']) expect(await MemoryStore.restore(raw).zTop('x', 5)).toEqual([]);
    const s = new MemoryStore(); await s.set(`pp:${date}:lock:${u.id}`, '1');
    expect(await MemoryStore.restore(s.snapshot()).get(`pp:${date}:lock:${u.id}`)).toBeUndefined();
  });
});
