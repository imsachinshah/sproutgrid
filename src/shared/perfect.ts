import { POINTS } from './rules';
import type { Kit, ScoreBreakdown } from './types';

/**
 * Best possible score for each kit, from the exact solver in optimal.ts.
 * Generated once and checked by tests/perfect.test.ts, so the server never runs the solver.
 */
export const PERFECT_SCORES: Record<string, number> = {
  k1: 282,
  k2: 285,
  k3: 274,
  k4: 274,
  k5: 277,
  k6: 269,
  k7: 291,
  k8: 320,
  k9: 276,
  k10: 304,
  k11: 326,
  k12: 220,
  k13: 285,
  k14: 322,
  k15: 316,
  k16: 278,
  k17: 311,
  k18: 313,
  k19: 300,
  k20: 305,
  k21: 271,
  k22: 307,
  k23: 343,
  k24: 285,
  k25: 292,
  k26: 312,
  k27: 312,
  k28: 302,
  k29: 303,
  k30: 304,
  k31: 285,
  k32: 310,
  k33: 279,
  k34: 307,
  k35: 326,
  k36: 268,
  k37: 310,
  k38: 283,
  k39: 281,
  k40: 258,
  k41: 282,
  k42: 315,
  k43: 261,
  k44: 308,
  k45: 301,
  k46: 307,
  k47: 307,
  k48: 273,
  k49: 291,
  k50: 305,
  k51: 310,
  k52: 315,
  k53: 320,
  k54: 329,
  k55: 293,
  k56: 322,
  k57: 300,
  k58: 274,
  k59: 262,
  k60: 285,
};

export function perfectScore(kit: Kit): number | null {
  return PERFECT_SCORES[kit.id] ?? null;
}

export interface Rating { tier: 'perfect' | 'master' | 'green' | 'budding' | 'seedling'; label: string; emoji: string }

/**
 * Rate a garden against today's perfect score. Plant cells and the full-kit bonus are the same
 * for everyone who plants the whole kit, so the rating is based on the sun, water and companion
 * bonus points earned out of the bonus points available.
 */
export function rateScore(kit: Kit, total: number): Rating {
  const perfect = perfectScore(kit);
  const floor = kit.pieces.reduce((s, p) => s + p.cells.length, 0) * POINTS.cell + POINTS.fullKit;
  if (perfect !== null && total >= perfect) return { tier: 'perfect', label: 'Perfect garden', emoji: '🌳' };
  const q = perfect !== null && perfect > floor ? (total - floor) / (perfect - floor) : 0;
  if (q >= 0.85) return { tier: 'master', label: 'Master gardener', emoji: '🌸' };
  if (q >= 0.6) return { tier: 'green', label: 'Green thumb', emoji: '🌿' };
  if (q >= 0.3) return { tier: 'budding', label: 'Budding garden', emoji: '🌱' };
  return { tier: 'seedling', label: 'Seedling', emoji: '🌰' };
}

/** Points still on the table versus the perfect garden (never negative). */
export function pointsToPerfect(kit: Kit, score: Pick<ScoreBreakdown, 'total'>): number | null {
  const perfect = perfectScore(kit);
  return perfect === null ? null : Math.max(0, perfect - score.total);
}
