import { CONTRIBUTION_CAP } from './rules';

/** How many points this submit adds to the community park (0 if it did not improve). */
export function parkDelta(previousBest: number | null, score: number, improved: boolean, cap = CONTRIBUTION_CAP): number {
  if (!improved) return 0;
  return Math.min(score, cap) - Math.min(previousBest ?? 0, cap);
}
