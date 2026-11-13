import { KITS } from './kits';
import { RULES_VERSION } from './rules';
import type { Kit } from './types';

export function utcDateString(d: Date = new Date()): string { return d.toISOString().slice(0, 10); }
export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && utcDateString(d) === s;
}
export function shiftDate(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return utcDateString(d);
}
/** FNV-1a 32-bit hash: stable across runtimes. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export function dailySeed(date: string, version = RULES_VERSION): string { return `sproutgrid:v${version}:${date}`; }
/** Deterministic kit for a UTC day: a version-seeded offset into the kit list, so any run of KITS.length consecutive days never repeats. */
export function kitForDate(date: string, version = RULES_VERSION): Kit {
  const day = Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000);
  const offset = hash32(`sproutgrid:v${version}`) % KITS.length;
  return KITS[(((day + offset) % KITS.length) + KITS.length) % KITS.length]!;
}
export function cutoffFor(date: string): string { return shiftDate(date, 1) + 'T00:00:00.000Z'; }
