import { describe, expect, it } from 'vitest';
import { board, getDay, submit } from '../src/server/core';
import { MemoryStore } from '../src/server/store';
import { KITS } from '../src/shared/kits';
import { dailySeed, kitForDate, shiftDate, isValidDate, cutoffFor } from '../src/shared/daily';
import { buildGrid, scorePlacements, solveKit, transformCells } from '../src/shared/game';
import { CONTRIBUTION_CAP, MAX_ATTEMPTS_PER_DAY, POINTS } from '../src/shared/rules';
import type { Kit, Placement } from '../src/shared/types';

const P = (pieceId: string, row: number, col: number, rotation = 0, flip = false): Placement => ({ pieceId, rotation, flip, row, col });
const mono = (sun: [number, number][], water: [number, number][]): Kit => ({
  id: 'm', name: 'm', sun, water, companions: ['bloom', 'fern'],
  pieces: [{ id: 'a', plant: 'sprout', cells: [[0, 0]] }, { id: 'b', plant: 'bloom', cells: [[0, 0]] }, { id: 'c', plant: 'fern', cells: [[0, 0]] }],
});

describe('placement edge cases', () => {
  const kit = mono([[2, 2]], [[4, 4]]);
  it('rejects planting on sun and water', () => {
    expect(buildGrid(kit, [P('a', 2, 2)])).toMatchObject({ ok: false });
    expect(buildGrid(kit, [P('a', 4, 4)])).toMatchObject({ ok: false });
  });
  it('rejects every out-of-bounds edge incl. negatives', () => {
    for (const [r, c] of [[-1, 0], [0, -1], [6, 0], [0, 6]]) expect(buildGrid(kit, [P('a', r!, c!)]).ok).toBe(false);
    expect(buildGrid(kit, [P('a', 0, 0), P('b', 5, 5)]).ok).toBe(true);
  });
  it('rejects malformed fields', () => {
    for (const bad of [{ ...P('a', 0, 0), row: 1.5 }, { ...P('a', 0, 0), flip: 'yes' }, { ...P('a', 0, 0), rotation: -1 }, null, 5])
      expect(buildGrid(kit, [bad]).ok).toBe(false);
    expect(buildGrid(kit, [P('a', 0, 0), P('b', 0, 1), P('c', 0, 2), P('a', 1, 1)]).ok).toBe(false); // too many / dup
  });
  it('rotate x4 and flip x2 are identities; all transforms keep cell count', () => {
    for (const k of KITS) for (const p of k.pieces) {
      const base = transformCells(p.cells, 0, false);
      expect(transformCells(p.cells, 4 % 4, false)).toEqual(base);
      expect(transformCells(transformCells(p.cells, 0, true), 0, true)).toEqual(base);
      for (let r = 0; r < 4; r++) for (const f of [false, true]) {
        const t = transformCells(p.cells, r, f);
        expect(t.length).toBe(p.cells.length);
        expect(Math.min(...t.map((x) => x[0]))).toBe(0); expect(Math.min(...t.map((x) => x[1]))).toBe(0);
      }
    }
  });
});

describe('scoring edge cases', () => {
  it('sun/water adjacency is orthogonal only, and counted once per cell', () => {
    const kit = mono([[2, 2]], [[2, 4]]);
    const diag = scorePlacements(kit, [P('a', 1, 1)]); // diagonal to sun
    expect(diag.ok && diag.score.sun).toBe(0);
    const both = scorePlacements(kit, [P('a', 2, 3)]); // between sun and water
    expect(both.ok && [both.score.sun, both.score.water]).toEqual([POINTS.sun, POINTS.water]);
    const twoSun = scorePlacements(mono([[0, 1], [1, 0]], []), [P('a', 0, 0)]);
    expect(twoSun.ok && twoSun.score.sun).toBe(POINTS.sun); // two sun neighbours still +3
  });
  it('companions: per shared edge, not diagonal, not same-type', () => {
    const kit = mono([], []);
    const edge = scorePlacements(kit, [P('b', 0, 0), P('c', 0, 1)]);
    expect(edge.ok && edge.score.companion).toBe(POINTS.companion);
    const diag = scorePlacements(kit, [P('b', 0, 0), P('c', 1, 1)]);
    expect(diag.ok && diag.score.companion).toBe(0);
    const other = scorePlacements(kit, [P('a', 0, 0), P('c', 0, 1)]);
    expect(other.ok && other.score.companion).toBe(0);
  });
  it('partial boards are allowed: no full-kit bonus, lower score', () => {
    const kit = kitForDate('2026-11-06'); const sol = solveKit(kit)!;
    const part = scorePlacements(kit, sol.slice(0, 3)), full = scorePlacements(kit, sol);
    expect(part.ok && part.score.fullKit).toBe(0);
    expect(part.ok && part.score.placedPieces).toBe(3);
    expect(full.ok && full.score.fullKit).toBe(POINTS.fullKit);
    expect(part.ok && full.ok && part.score.total < full.score.total).toBe(true);
  });
  it('placement order does not change the score', () => {
    const kit = KITS[4]!; const sol = solveKit(kit)!;
    const a = scorePlacements(kit, sol), b = scorePlacements(kit, [...sol].reverse());
    expect(a.ok && b.ok && a.score).toEqual(b.ok && b.score);
  });
});

describe('kits and daily seed', () => {
  it('unique, solvable kits with 6 pieces, ids/names unique, features in bounds and not overlapping', () => {
    expect(KITS.length).toBe(60);
    expect(new Set(KITS.map((k) => k.id)).size).toBe(KITS.length);
    expect(new Set(KITS.map((k) => k.name)).size).toBe(KITS.length);
    for (const k of KITS) {
      expect(k.pieces.length).toBe(6);
      expect(k.companions[0]).not.toBe(k.companions[1]);
      const f = [...k.sun, ...k.water].map(([r, c]) => { expect(r >= 0 && r < 6 && c >= 0 && c < 6).toBe(true); return `${r},${c}`; });
      expect(new Set(f).size).toBe(f.length);
      const sol = solveKit(k)!;
      expect(buildGrid(k, sol).ok).toBe(true);
    }
  });
  it('every full cycle covers all kits; same date always same kit/seed', () => {
    for (const start of ['2026-01-01', '2026-11-06', '2028-02-15']) {
      const ids = Array.from({ length: KITS.length }, (_, i) => kitForDate(shiftDate(start, i)).id);
      expect(new Set(ids).size).toBe(KITS.length);
    }
    expect(dailySeed('2026-11-06')).toBe(dailySeed('2026-11-06'));
    expect(dailySeed('2026-11-06', 2)).not.toBe(dailySeed('2026-11-06'));
    expect(cutoffFor('2026-12-31')).toBe('2027-01-01T00:00:00.000Z');
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('server edge cases', () => {
  const date = '2026-11-06'; const sol = solveKit(kitForDate(date))!;
  const u = { id: 't2_u', name: 'u' };
  it('Reddit path rejects past, future and malformed dates', async () => {
    const s = new MemoryStore();
    for (const d of [shiftDate(date, -1), shiftDate(date, 1), 'garbage', undefined])
      expect((await submit(s, u, { date: d, placements: sol }, date)).ok).toBe(false);
    expect((await submit(s, u, null, date)).ok).toBe(false);
  });
  it('fake score/user fields ignored and not stored in layouts', async () => {
    const s = new MemoryStore();
    const fake = sol.map((p) => ({ ...p, score: 1e9, junk: 'x'.repeat(100) }));
    const r = await submit(s, u, { date, placements: fake, score: 1e9, user: 'admin' }, date);
    expect(r.ok && r.score.total).toBe(scorePlacements(kitForDate(date), sol).ok && (scorePlacements(kitForDate(date), sol) as any).score.total);
    const b = await board(s, u, date);
    expect(b.top[0]!.player).toBe('u');
    expect(Object.keys(b.top[0]!.placements[0]!).sort()).toEqual(['col', 'flip', 'pieceId', 'rotation', 'row']);
  });
  it('invalid submissions do not touch best/community', async () => {
    const s = new MemoryStore();
    await submit(s, u, { date, placements: [sol[0], sol[0]] }, date);
    const b = await board(s, u, date);
    expect(b.playerBest).toBeNull(); expect(b.community.total).toBe(0);
  });
  it('rate limit: 26th try rejected even with a better layout, best preserved', async () => {
    const s = new MemoryStore();
    for (let i = 0; i < MAX_ATTEMPTS_PER_DAY; i++) await submit(s, u, { date, placements: sol.slice(0, 1) }, date);
    expect((await submit(s, u, { date, placements: sol }, date)).ok).toBe(false);
    expect((await getDay(s, u, date)).attemptsLeft).toBe(0);
    expect((await board(s, u, date)).playerBest).toBeLessThan(100);
  });
  it('concurrent double-submit (best first or last) keeps the best and caps contribution once', async () => {
    for (const order of [[sol, sol.slice(0, 1)], [sol.slice(0, 1), sol]]) {
      const s = new MemoryStore();
      await Promise.all(order.map((pl) => submit(s, u, { date, placements: pl }, date)));
      const best = (scorePlacements(kitForDate(date), sol) as any).score.total;
      const b = await board(s, u, date);
      expect(b.playerBest).toBe(best);
      expect(b.community.total).toBe(Math.min(best, CONTRIBUTION_CAP));
      expect(b.community.contributors).toBe(1);
    }
  });
  it('days are isolated', async () => {
    const s = new MemoryStore();
    await submit(s, u, { date, placements: sol }, date);
    expect((await board(s, u, shiftDate(date, 1))).playerBest).toBeNull();
  });
});
