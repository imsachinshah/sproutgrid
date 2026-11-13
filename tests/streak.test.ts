import { describe, expect, it } from 'vitest';
import { getDay, submit } from '../src/server/core';
import { streakKey } from '../src/server/keys';
import { MemoryStore } from '../src/server/store';
import { kitForDate } from '../src/shared/daily';
import { solveKit } from '../src/shared/game';
import { nextStreak, parseStreak, visibleStreak } from '../src/shared/streak';

const alice = { id: 't2_alice', name: 'alice' };

describe('streak helpers', () => {
  it('increments when yesterday was played, resets after a miss, and preserves same-day repeats', () => {
    expect(nextStreak(null, '2026-11-06')).toEqual({ lastUTCDate: '2026-11-06', currentStreak: 1, bestStreak: 1 });
    const d1 = nextStreak(null, '2026-11-06');
    const d2 = nextStreak(d1, '2026-11-07');
    expect(d2).toEqual({ lastUTCDate: '2026-11-07', currentStreak: 2, bestStreak: 2 });
    expect(nextStreak(d2, '2026-11-07')).toEqual(d2);
    const missed = nextStreak(d2, '2026-11-09');
    expect(missed.currentStreak).toBe(1);
    expect(missed.bestStreak).toBe(2);
  });
  it('visible streak is 0 after a miss, but best is kept', () => {
    const s = { lastUTCDate: '2026-11-06', currentStreak: 4, bestStreak: 4 };
    expect(visibleStreak(s, '2026-11-06').currentStreak).toBe(4);
    expect(visibleStreak(s, '2026-11-07').currentStreak).toBe(4);
    expect(visibleStreak(s, '2026-11-08')).toEqual({ currentStreak: 0, bestStreak: 4 });
    expect(visibleStreak(null, '2026-11-06')).toEqual({ currentStreak: 0, bestStreak: 0 });
  });
  it('parseStreak rejects junk', () => {
    expect(parseStreak(undefined)).toBeNull();
    expect(parseStreak('{')).toBeNull();
    expect(parseStreak('{"lastUTCDate":"2026-11-06","currentStreak":1.5,"bestStreak":1}')).toBeNull();
  });
});

describe('streaks on submit', () => {
  it('updates only on the first valid submit of a UTC day and is exposed on day/submit', async () => {
    const s = new MemoryStore();
    const d1 = '2026-11-06';
    const full = solveKit(kitForDate(d1))!;
    const first = await submit(s, alice, { date: d1, placements: full }, d1);
    expect(first.ok && first.currentStreak).toBe(1);
    expect(first.ok && first.bestStreak).toBe(1);
    const again = await submit(s, alice, { date: d1, placements: full.slice(0, 2) }, d1);
    expect(again.ok && again.currentStreak).toBe(1);
    const day = await getDay(s, alice, d1);
    expect(day.currentStreak).toBe(1);
    expect(day.bestStreak).toBe(1);

    const d2 = '2026-11-07';
    const full2 = solveKit(kitForDate(d2))!;
    const next = await submit(s, alice, { date: d2, placements: full2 }, d2);
    expect(next.ok && next.currentStreak).toBe(2);
    expect(next.ok && next.bestStreak).toBe(2);

    const d4 = '2026-11-09';
    const full4 = solveKit(kitForDate(d4))!;
    const afterMiss = await submit(s, alice, { date: d4, placements: full4 }, d4);
    expect(afterMiss.ok && afterMiss.currentStreak).toBe(1);
    expect(afterMiss.ok && afterMiss.bestStreak).toBe(2);
    expect(JSON.parse((await s.get(streakKey(alice.id)))!)).toMatchObject({ lastUTCDate: d4, currentStreak: 1, bestStreak: 2 });
  });
  it('does not change the streak for an invalid submit', async () => {
    const s = new MemoryStore();
    const date = '2026-11-06';
    const full = solveKit(kitForDate(date))!;
    await submit(s, alice, { date, placements: full }, date);
    const bad = await submit(s, alice, { date, placements: [full[0], full[0]] }, date);
    expect(bad.ok).toBe(false);
    const day = await getDay(s, alice, date);
    expect(day.currentStreak).toBe(1);
  });
});
