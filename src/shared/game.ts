import { BOARD_SIZE, POINTS } from './rules';
import type { Cell, Kit, Placement, Plant, ScoreBreakdown } from './types';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const key = (r: number, c: number) => `${r},${c}`;

/** Rotate (90° clockwise steps) then optionally mirror; normalise to top-left origin. */
export function transformCells(cells: readonly Cell[], rotation: number, flip: boolean): Cell[] {
  let out = cells.map(([r, c]) => [r, flip ? -c : c] as [number, number]);
  for (let i = 0; i < (((rotation % 4) + 4) % 4); i++) out = out.map(([r, c]) => [c, -r]);
  const minR = Math.min(...out.map((x) => x[0])), minC = Math.min(...out.map((x) => x[1]));
  return out.map(([r, c]) => [r - minR, c - minC] as Cell).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
export function isFeature(kit: Kit, r: number, c: number) {
  return kit.sun.some(([a, b]) => a === r && b === c) || kit.water.some(([a, b]) => a === r && b === c);
}
export interface Grid { cells: (null | { pieceId: string; plant: Plant })[][] }

export type ValidationResult = { ok: true; grid: Grid } | { ok: false; error: string };

/** Replays placements in order; rejects unknown/duplicate pieces, out-of-bounds, overlaps and feature tiles. */
export function buildGrid(kit: Kit, placements: unknown): ValidationResult {
  if (!Array.isArray(placements)) return { ok: false, error: 'placements must be an array' };
  if (placements.length > kit.pieces.length) return { ok: false, error: 'too many placements' };
  const grid: Grid = { cells: Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null)) };
  const used = new Set<string>();
  for (const p of placements as Placement[]) {
    if (!p || typeof p !== 'object') return { ok: false, error: 'bad placement' };
    const piece = kit.pieces.find((x) => x.id === p.pieceId);
    if (!piece) return { ok: false, error: `unknown piece ${String(p.pieceId)}` };
    if (used.has(piece.id)) return { ok: false, error: `piece ${piece.id} placed twice` };
    if (![0, 1, 2, 3].includes(p.rotation) || typeof p.flip !== 'boolean' || !Number.isInteger(p.row) || !Number.isInteger(p.col))
      return { ok: false, error: 'bad placement fields' };
    used.add(piece.id);
    for (const [dr, dc] of transformCells(piece.cells, p.rotation, p.flip)) {
      const r = p.row + dr, c = p.col + dc;
      if (r < 0 || c < 0 || r >= BOARD_SIZE || c >= BOARD_SIZE) return { ok: false, error: 'out of bounds' };
      if (isFeature(kit, r, c)) return { ok: false, error: 'cannot plant on sun or water tiles' };
      if (grid.cells[r]![c]) return { ok: false, error: 'pieces overlap' };
      grid.cells[r]![c] = { pieceId: piece.id, plant: piece.plant };
    }
  }
  return { ok: true, grid };
}
export function canPlace(kit: Kit, existing: Placement[], next: Placement) {
  return buildGrid(kit, [...existing.filter((p) => p.pieceId !== next.pieceId), next]).ok;
}

export function scoreGrid(kit: Kit, grid: Grid): ScoreBreakdown {
  const sunSet = new Set(kit.sun.map(([r, c]) => key(r, c)));
  const waterSet = new Set(kit.water.map(([r, c]) => key(r, c)));
  const pieces = new Set<string>();
  let covered = 0, sun = 0, water = 0, companion = 0;
  const [a, b] = kit.companions;
  for (let r = 0; r < BOARD_SIZE; r++) for (let c = 0; c < BOARD_SIZE; c++) {
    const cell = grid.cells[r]![c];
    if (!cell) continue;
    covered++; pieces.add(cell.pieceId);
    if (DIRS.some(([dr, dc]) => sunSet.has(key(r + dr, c + dc)))) sun += POINTS.sun;
    if (DIRS.some(([dr, dc]) => waterSet.has(key(r + dr, c + dc)))) water += POINTS.water;
    // count each shared edge once (right + down neighbours)
    for (const [dr, dc] of [[0, 1], [1, 0]] as const) {
      const n = grid.cells[r + dr]?.[c + dc];
      if (n && ((cell.plant === a && n.plant === b) || (cell.plant === b && n.plant === a))) companion += POINTS.companion;
    }
  }
  const base = covered * POINTS.cell;
  const fullKit = pieces.size === kit.pieces.length ? POINTS.fullKit : 0;
  return { placedPieces: pieces.size, coveredCells: covered, base, sun, water, companion, fullKit, total: base + sun + water + companion + fullKit };
}
export function scorePlacements(kit: Kit, placements: unknown) {
  const v = buildGrid(kit, placements);
  return v.ok ? { ok: true as const, score: scoreGrid(kit, v.grid) } : v;
}

/** Simple backtracking solver used by tests to prove every kit fits completely. */
export function solveKit(kit: Kit): Placement[] | null {
  const out: Placement[] = [];
  const rec = (i: number): boolean => {
    if (i === kit.pieces.length) return true;
    const piece = kit.pieces[i]!;
    for (let rot = 0; rot < 4; rot++) for (const flip of [false, true]) for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) {
      const p = { pieceId: piece.id, rotation: rot, flip, row: r, col: c };
      if (buildGrid(kit, [...out, p]).ok) { out.push(p); if (rec(i + 1)) return true; out.pop(); }
    }
    return false;
  };
  return rec(0) ? out : null;
}

/** Cell keys that share a companion edge (for the in-plot glow). */
export function companionEdges(kit: Kit, grid: Grid): Set<string> {
  const [a, b] = kit.companions;
  const out = new Set<string>();
  for (let r = 0; r < BOARD_SIZE; r++) for (let c = 0; c < BOARD_SIZE; c++) {
    const cell = grid.cells[r]![c];
    if (!cell) continue;
    for (const [dr, dc] of [[0, 1], [1, 0]] as const) {
      const n = grid.cells[r + dr]?.[c + dc];
      if (n && ((cell.plant === a && n.plant === b) || (cell.plant === b && n.plant === a))) {
        out.add(`${r},${c}`);
        out.add(`${r + dr},${c + dc}`);
      }
    }
  }
  return out;
}
