import { describe, expect, it } from 'vitest';
import { board, submit } from '../src/server/core';
import { MemoryStore } from '../src/server/store';
import { kitForDate, shiftDate } from '../src/shared/daily';
import { solveKit } from '../src/shared/game';
import { MAX_ATTEMPTS_PER_DAY } from '../src/shared/rules';

const date = '2026-11-06'; const sol = solveKit(kitForDate(date))!;
const u = { id: 't2_u', name: 'u' };
const tries = async (s: MemoryStore) => Number((await s.get(`pp:${date}:attempts:${u.id}`)) ?? 0);
const dup = { date, placements: [sol[0], sol[0]] };

describe('try counting', () => {
  it('empty, bad-date and closed-day submits use no tries', async () => {
    const s = new MemoryStore();
    expect((await submit(s, u, { date, placements: [] }, date)).ok).toBe(false);
    expect((await submit(s, u, { date: 'nope', placements: sol }, date)).ok).toBe(false);
    expect((await submit(s, u, { date: shiftDate(date, -1), placements: sol }, date)).ok).toBe(false);
    expect(await tries(s)).toBe(0);
  });
  it('invalid non-empty submit uses one try and stores nothing', async () => {
    const s = new MemoryStore();
    for (const pl of [[sol[0], sol[0]], [{ ...sol[0]!, row: 99 }], [{ ...sol[0]!, pieceId: 'zz' }]]) {
      const r = await submit(s, u, { date, placements: pl }, date);
      expect(r.ok).toBe(false);
    }
    expect(await tries(s)).toBe(3);
    const r = await submit(s, u, dup, date);
    expect(r).toMatchObject({ ok: false, attemptsLeft: MAX_ATTEMPTS_PER_DAY - 4 });
    const b = await board(s, u, date);
    expect(b.playerBest).toBeNull(); expect(b.top).toEqual([]); expect(b.community.contributors).toBe(0);
  });
  it('25 invalid submits hit the limit; further tries do not keep incrementing', async () => {
    const s = new MemoryStore();
    for (let i = 0; i < MAX_ATTEMPTS_PER_DAY; i++) await submit(s, u, dup, date);
    expect(await submit(s, u, { date, placements: sol }, date)).toEqual({ ok: false, error: 'attempt limit reached for today', attemptsLeft: 0 });
    await submit(s, u, dup, date);
    expect(await tries(s)).toBe(MAX_ATTEMPTS_PER_DAY);
  });
});

describe('board with corrupt layouts', () => {
  it('still returns, treating bad layouts as empty', async () => {
    const s = new MemoryStore();
    await submit(s, u, { date, placements: sol }, date);
    await submit(s, { id: 't2_v', name: 'v' }, { date, placements: sol.slice(0, 1) }, date);
    await s.set(`pp:${date}:layout:${u.id}`, '{not json');
    await s.set(`pp:${date}:layout:t2_v`, JSON.stringify([{ pieceId: 'a' }, 'x', { ...sol[0]!, extra: 1 }]));
    const b = await board(s, u, date);
    expect(b.top[0]!.placements).toEqual([]);
    expect(b.top[1]!.placements).toEqual([sol[0]]);
  });
});
