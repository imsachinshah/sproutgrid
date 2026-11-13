import { afterEach, describe, expect, it, vi } from 'vitest';
import { KITS } from '../src/shared/kits';
import { buildGrid, scoreGrid, solveKit } from '../src/shared/game';
import { bestLayout } from '../src/shared/optimal';
import { PERFECT_SCORES, perfectScore, pointsToPerfect, rateScore } from '../src/shared/perfect';
import { POINTS } from '../src/shared/rules';
import { shareLine } from '../src/client/ResultCard';

describe('perfect scores', () => {
  it('table covers every kit and matches the exact solver, with a valid perfect layout', () => {
    expect(Object.keys(PERFECT_SCORES).sort()).toEqual(KITS.map((k) => k.id).sort());
    for (const kit of KITS) {
      const best = bestLayout(kit)!;
      expect(best, kit.id).not.toBeNull();
      expect(best.score, kit.id).toBe(PERFECT_SCORES[kit.id]);
      const g = buildGrid(kit, best.placements);
      expect(g.ok, kit.id).toBe(true);
      if (g.ok) {
        const s = scoreGrid(kit, g.grid);
        expect(s.total, kit.id).toBe(best.score);
        expect(s.placedPieces).toBe(kit.pieces.length);
      }
    }
  });

  it('no simple solution beats the perfect score, and every kit leaves real bonus room', () => {
    for (const kit of KITS) {
      const sol = solveKit(kit)!;
      const g = buildGrid(kit, sol);
      expect(g.ok).toBe(true);
      if (g.ok) expect(scoreGrid(kit, g.grid).total).toBeLessThanOrEqual(perfectScore(kit)!);
      const floor = kit.pieces.reduce((s, p) => s + p.cells.length, 0) * POINTS.cell + POINTS.fullKit;
      expect(perfectScore(kit)! - floor, kit.id).toBeGreaterThanOrEqual(30);
    }
  });

  it('rates gardens by bonus points earned toward perfect', () => {
    const kit = KITS[0]!;
    const perfect = perfectScore(kit)!;
    const floor = kit.pieces.reduce((s, p) => s + p.cells.length, 0) * POINTS.cell + POINTS.fullKit;
    expect(rateScore(kit, perfect).tier).toBe('perfect');
    expect(rateScore(kit, perfect + 5).tier).toBe('perfect');
    expect(rateScore(kit, perfect - 1).tier).toBe('master');
    expect(rateScore(kit, floor).tier).toBe('seedling');
    expect(rateScore(kit, 0).tier).toBe('seedling');
    expect(rateScore(kit, Math.ceil(floor + (perfect - floor) * 0.6)).tier).toBe('green');
    expect(pointsToPerfect(kit, { total: perfect - 7 })).toBe(7);
    expect(pointsToPerfect(kit, { total: perfect + 7 })).toBe(0);
    expect(perfectScore({ ...kit, id: 'nope' })).toBeNull();
    expect(rateScore({ ...kit, id: 'nope' }, 999).tier).toBe('seedling');
  });

  it('share line is spoiler-free and shows score out of perfect', () => {
    const kit = KITS[0]!;
    const line = shareLine(kit, '2026-11-13', 250);
    expect(line).toContain(`250/${perfectScore(kit)}`);
    expect(line).toContain('SproutGrid 2026-11-13');
    expect(line).not.toMatch(/\brow\b|\bcol\b|\[/);
    expect(shareLine(kit, '2026-11-13', 120, 3)).toContain('(3/6 plants)');
    expect(shareLine(kit, '2026-11-13', 250, 6)).not.toContain('plants)');
  });
});

describe('sound', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  const enable = () => vi.stubGlobal('localStorage', { getItem: () => '1', setItem: () => {} });

  it('never throws when Web Audio is missing or its constructor throws', async () => {
    enable();
    vi.stubGlobal('AudioContext', undefined);
    let m = await import('../src/client/sound');
    expect(() => m.blip('place')).not.toThrow();
    vi.resetModules();
    vi.stubGlobal('AudioContext', class { constructor() { throw new Error('blocked'); } });
    m = await import('../src/client/sound');
    expect(() => { m.blip('bad'); m.blip('submit'); }).not.toThrow();
  });

  it('reuses one AudioContext and resumes it when suspended', async () => {
    enable();
    let made = 0, resumed = 0;
    const node = () => ({ connect: () => {}, start: () => {}, stop: () => {}, type: '', frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} } });
    vi.stubGlobal('AudioContext', class { state = 'suspended'; currentTime = 0; destination = {}; constructor() { made++; } resume() { resumed++; return Promise.resolve(); } createOscillator() { return node(); } createGain() { return node(); } });
    const m = await import('../src/client/sound');
    m.blip('place'); m.blip('place'); m.blip('submit');
    expect(made).toBe(1);
    expect(resumed).toBe(3);
  });

  it('stays silent (no AudioContext) when sound is off', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    let made = 0;
    vi.stubGlobal('AudioContext', class { constructor() { made++; } });
    const m = await import('../src/client/sound');
    m.blip('place');
    expect(made).toBe(0);
  });
});

describe('journeys in the local preview', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  it('sends no telemetry requests outside the Reddit build', async () => {
    const fetchSpy = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', fetchSpy);
    const j = await import('../src/client/journeys');
    await j.appReady(); await j.startJourney(); await j.progress(1, 6); await j.interaction('rotate'); await j.endJourney({ complete: true, score: 10 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
