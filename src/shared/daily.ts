import { KITS } from './kits';
import { RULES_VERSION } from './rules';
import type { Kit } from './types';

export function utcDateString(d: Date = new Date()): string { return d.toISOString().slice(0, 10); }
export function isValidDate(s: string): boolean { return /^\d{4}-\d{2}-\d{2}$/.test(s) && utcDateString(new Date(s + 'T00:00:00Z')) === s; }
export function shiftDate(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return utcDateString(d);
}
/** FNV-1a 32-bit hash: stable across runtimes. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export function dailySeed(date: string, version = RULES_VERSION): string { return `pocket-plot:v${version}:${date}`; }
/** Deterministic kit for a UTC day: consecutive days walk a seed-shuffled rotation of all kits. */
export function kitForDate(date: string, version = RULES_VERSION): Kit {
  const day = Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000);
  const cycle = Math.floor(day / KITS.length);
  const order = KITS.map((_, i) => i);
  let s = hash32(`pocket-plot:v${version}:cycle${cycle}`);
  for (let i = order.length - 1; i > 0; i--) { s = Math.imul(s ^ (s >>> 15), 2246822507) >>> 0; const j = s % (i + 1); [order[i], order[j]] = [order[j]!, order[i]!]; }
  return KITS[order[((day % KITS.length) + KITS.length) % KITS.length]!]!;
}
export function cutoffFor(date: string): string { return shiftDate(date, 1) + 'T00:00:00.000Z'; }
