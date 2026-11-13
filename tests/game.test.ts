import { describe, expect, it } from 'vitest';
import { KITS } from '../src/shared/kits';
import { buildGrid, scorePlacements, solveKit, transformCells } from '../src/shared/game';
import { dailySeed, kitForDate, shiftDate } from '../src/shared/daily';
import type { Kit } from '../src/shared/types';

const kit: Kit = { id: 't', name: 'test', sun: [[0, 2]], water: [[2, 0]], companions: ['sprout', 'fern'],
  pieces: [{ id: 'a', plant: 'sprout', cells: [[0, 0], [0, 1]] }, { id: 'b', plant: 'fern', cells: [[0, 0], [1, 0]] }] };

describe('placement validation', () => {
  it('rejects overlap, out of bounds, unknown, duplicate and feature tiles', () => {
    expect(buildGrid(kit, [{ pieceId: 'a', rotation: 0, flip: false, row: 0, col: 0 }, { pieceId: 'b', rotation: 0, flip: false, row: 0, col: 1 }])).toMatchObject({ ok: false, error: 'pieces overlap' });
    expect(buildGrid(kit, [{ pieceId: 'a', rotation: 0, flip: false, row: 5, col: 5 }])).toMatchObject({ ok: false, error: 'out of bounds' });
    expect(buildGrid(kit, [{ pieceId: 'zz', rotation: 0, flip: false, row: 0, col: 0 }]).ok).toBe(false);
    expect(buildGrid(kit, [{ pieceId: 'a', rotation: 0, flip: false, row: 3, col: 3 }, { pieceId: 'a', rotation: 0, flip: false, row: 4, col: 3 }]).ok).toBe(false);
    expect(buildGrid(kit, [{ pieceId: 'a', rotation: 0, flip: false, row: 0, col: 1 }]).ok).toBe(false); // hits sun at 0,2
    expect(buildGrid(kit, [{ pieceId: 'a', rotation: 7, flip: false, row: 3, col: 3 }]).ok).toBe(false);
    expect(buildGrid(kit, 'nope').ok).toBe(false);
  });
  it('rotates and flips shapes', () => {
    expect(transformCells([[0, 0], [0, 1]], 1, false)).toEqual([[0, 0], [1, 0]]);
    expect(transformCells([[0, 0], [1, 0], [1, 1]], 0, true)).toEqual([[0, 1], [1, 0], [1, 1]]);
  });
});

describe('scoring', () => {
  it('scores base, sun, water, companion, full kit', () => {
    // sprout at (0,0)-(0,1): (0,1) touches sun. fern at (1,0)-(2,0)? (2,0) is water -> place fern at (1,0),(1,1)? use rotation 1
    const r = scorePlacements(kit, [
      { pieceId: 'a', rotation: 0, flip: false, row: 0, col: 0 },
      { pieceId: 'b', rotation: 1, flip: false, row: 1, col: 0 },
    ]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // cells: sprout(0,0),(0,1); fern(1,0),(1,1)
    expect(r.score.base).toBe(40);
    expect(r.score.sun).toBe(3);           // (0,1)
    expect(r.score.water).toBe(3);         // (1,0) next to (2,0)
    expect(r.score.companion).toBe(16);    // two shared edges
    expect(r.score.fullKit).toBe(20);
    expect(r.score.total).toBe(82);
  });
  it('empty layout scores zero', () => { const r = scorePlacements(kit, []); expect(r.ok && r.score.total).toBe(0); });
});

describe('daily kits', () => {
  it('every kit is solvable and has six distinct plants', () => {
    expect(KITS.length).toBe(60);
    expect(new Set(KITS.map((k) => k.name)).size).toBe(KITS.length);
    expect(new Set(KITS.map((k) => JSON.stringify([k.sun, k.water, k.pieces]))).size).toBe(KITS.length);
    for (const k of KITS) {
      expect(new Set(k.pieces.map((p) => p.plant)).size).toBe(6);
      expect(solveKit(k)).not.toBeNull();
    }
  });
  it('seed and kit are stable per date and vary across a week', () => {
    expect(dailySeed('2026-11-06')).toBe('pocket-plot:v1:2026-11-06');
    expect(kitForDate('2026-11-06').id).toBe(kitForDate('2026-11-06').id);
    const week = new Set(Array.from({ length: 7 }, (_, i) => kitForDate(shiftDate('2026-11-02', i)).id));
    expect(week.size).toBe(7);
    const cycle = new Set(Array.from({ length: KITS.length }, (_, i) => kitForDate(shiftDate('2026-11-17', i)).id));
    expect(cycle.size).toBe(KITS.length);
    expect(kitForDate('2026-11-06').id).toBe(kitForDate(shiftDate('2026-11-06', KITS.length)).id);
  });
});
