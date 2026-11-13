import { buildGrid } from '../shared/game';
import type { Kit, Placement } from '../shared/types';

export type Orient = Record<string, { rotation: number; flip: boolean }>;
export interface SavedLayout { placements: Placement[]; orient: Orient }

/** Parse a saved layout; anything unreadable or no longer valid for this kit yields a fresh empty board. */
export function parseSavedLayout(kit: Kit, raw: string | null | undefined): SavedLayout {
  const empty: SavedLayout = { placements: [], orient: {} };
  if (!raw) return empty;
  try {
    const v = JSON.parse(raw) as Partial<SavedLayout> | null;
    if (!v || typeof v !== 'object') return empty;
    const placements = Array.isArray(v.placements) && buildGrid(kit, v.placements).ok ? v.placements : [];
    const orient: Orient = {};
    if (v.orient && typeof v.orient === 'object') for (const p of kit.pieces) {
      const o = (v.orient as Orient)[p.id];
      if (o && [0, 1, 2, 3].includes(o.rotation) && typeof o.flip === 'boolean') orient[p.id] = { rotation: o.rotation, flip: o.flip };
    }
    return { placements, orient };
  } catch { return empty; }
}

export function safeStorageGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function safeStorageSet(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage full or blocked */ }
}

const FIRST_PLACE_KEY = 'pp:hint:firstPlace';
export function shouldShowFirstTip(): boolean { return safeStorageGet(FIRST_PLACE_KEY) !== '1'; }
export function markFirstPlaceDone(): void { safeStorageSet(FIRST_PLACE_KEY, '1'); }
