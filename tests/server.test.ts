import { describe, expect, it } from 'vitest';
import { board, submit } from '../src/server/core';
import { MemoryStore } from '../src/server/store';
import { kitForDate } from '../src/shared/daily';
import { solveKit } from '../src/shared/game';
import { CONTRIBUTION_CAP, MAX_ATTEMPTS_PER_DAY } from '../src/shared/rules';

const date = '2026-11-06';
const full = solveKit(kitForDate(date))!;
const alice = { id: 't2_alice', name: 'alice' }, bob = { id: 't2_bob', name: 'bob' };

describe('submissions', () => {
  it('keeps the best score only and counts the player once in community progress', async () => {
    const s = new MemoryStore();
    const low = await submit(s, alice, { date, placements: full.slice(0, 2) }, date);
    expect(low.ok && low.improved).toBe(true);
    const lowScore = low.ok ? low.score.total : 0;
    const high = await submit(s, alice, { date, placements: full }, date);
    expect(high.ok && high.improved).toBe(true);
    const highScore = high.ok ? high.score.total : 0;
    expect(highScore).toBeGreaterThan(lowScore);
    const worse = await submit(s, alice, { date, placements: full.slice(0, 1) }, date);
    expect(worse.ok && !worse.improved && worse.best).toBe(highScore);
    const again = await submit(s, alice, { date, placements: full }, date); // identical resubmit is idempotent
    expect(again.ok && again.community.total).toBe(Math.min(highScore, CONTRIBUTION_CAP));
    expect(again.ok && again.community.contributors).toBe(1);

    await submit(s, bob, { date, placements: full.slice(0, 3) }, date);
    const b = await board(s, alice, date);
    expect(b.top.map((t) => t.player)).toEqual(['alice', 'bob']);
    expect(b.top[0]!.score).toBe(highScore);
    expect(b.community.contributors).toBe(2);
    expect(b.playerBest).toBe(highScore);
  });
  it('ignores client-supplied score/user and rejects invalid layouts', async () => {
    const s = new MemoryStore();
    const r = await submit(s, alice, { date, placements: full.slice(0, 1), score: 99999, userId: 'mallory' }, date);
    expect(r.ok && r.score.total).toBeLessThan(1000);
    const bad = await submit(s, alice, { date, placements: [full[0], full[0]] }, date);
    expect(bad).toMatchObject({ ok: false, attemptsLeft: MAX_ATTEMPTS_PER_DAY - 2 }); // invalid non-empty submit uses a try
    expect((await submit(s, alice, { date: '2026-11-05', placements: full }, date)).ok).toBe(false); // closed day
  });
  it('serialises concurrent submits atomically', async () => {
    const s = new MemoryStore();
    await Promise.all([submit(s, alice, { date, placements: full }, date), submit(s, alice, { date, placements: full.slice(0, 2) }, date)]);
    const b = await board(s, alice, date);
    expect(b.community.contributors).toBe(1);
    expect(b.community.total).toBeLessThanOrEqual(CONTRIBUTION_CAP);
  });
  it('rate-limits attempts', async () => {
    const s = new MemoryStore();
    for (let i = 0; i < MAX_ATTEMPTS_PER_DAY; i++) expect((await submit(s, alice, { date, placements: full.slice(0, 1) }, date)).ok).toBe(true);
    expect(await submit(s, alice, { date, placements: full.slice(0, 1) }, date)).toEqual({ ok: false, error: 'attempt limit reached for today', attemptsLeft: 0 });
  });
});
