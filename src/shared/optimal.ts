import { transformCells } from './game';
import { BOARD_SIZE, POINTS } from './rules';
import type { Kit, Placement } from './types';

const N = BOARD_SIZE;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

interface Option { idx: number[]; set: Set<number>; bonus: number; placement: Placement }

/**
 * Exact best possible score for a kit (branch and bound).
 * Every plant must be placed for the full-kit bonus, so base points are fixed; we maximise
 * sun + water + companion bonus. Companions only link the two companion plants, so we enumerate
 * their joint placements and fill the other four plants with an upper-bound pruned search.
 */
export function bestLayout(kit: Kit): { score: number; placements: Placement[] } | null {
  const sun = new Set(kit.sun.map(([r, c]) => r * N + c));
  const water = new Set(kit.water.map(([r, c]) => r * N + c));
  const touches = (i: number, s: Set<number>) => DIRS.some(([dr, dc]) => {
    const r = Math.floor(i / N) + dr, c = (i % N) + dc;
    return r >= 0 && c >= 0 && r < N && c < N && s.has(r * N + c);
  });
  const options: Option[][] = kit.pieces.map((p) => {
    const seen = new Set<string>();
    const list: Option[] = [];
    for (let rotation = 0; rotation < 4; rotation++) for (const flip of [false, true]) {
      const cells = transformCells(p.cells, rotation, flip);
      const sig = JSON.stringify(cells);
      if (seen.has(sig)) continue;
      seen.add(sig);
      for (let row = 0; row < N; row++) for (let col = 0; col < N; col++) {
        if (cells.some(([a, b]) => a + row >= N || b + col >= N)) continue;
        const idx = cells.map(([a, b]) => (a + row) * N + (b + col));
        if (idx.some((i) => sun.has(i) || water.has(i))) continue;
        const bonus = idx.reduce((s, i) => s + (touches(i, sun) ? POINTS.sun : 0) + (touches(i, water) ? POINTS.water : 0), 0);
        list.push({ idx, set: new Set(idx), bonus, placement: { pieceId: p.id, rotation, flip, row, col } });
      }
    }
    return list.sort((a, b) => b.bonus - a.bonus);
  });
  if (options.some((l) => !l.length)) return null;
  const [ca, cb] = kit.companions;
  const ia = kit.pieces.findIndex((p) => p.plant === ca);
  const ib = kit.pieces.findIndex((p) => p.plant === cb);
  if (ia < 0 || ib < 0) return null;
  const edges = (A: Option, B: Option) => {
    let n = 0;
    for (const i of A.idx) {
      const r = Math.floor(i / N), c = i % N;
      for (const [dr, dc] of DIRS) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && cc >= 0 && rr < N && cc < N && B.set.has(rr * N + cc)) n++;
      }
    }
    return n * POINTS.companion;
  };
  const others = kit.pieces.map((_, i) => i).filter((i) => i !== ia && i !== ib);
  const maxBonus = options.map((l) => l[0]!.bonus);
  const used = new Array<boolean>(N * N).fill(false);
  const pick: Option[] = [];
  let best = -1;
  let bestPick: Option[] = [];
  const mark = (o: Option, v: boolean) => { for (const i of o.idx) used[i] = v; };
  const rec = (k: number, acc: number) => {
    if (k === others.length) { if (acc > best) { best = acc; bestPick = [...pick]; } return; }
    let rest = 0;
    for (let j = k + 1; j < others.length; j++) rest += maxBonus[others[j]!]!;
    for (const o of options[others[k]!]!) {
      if (acc + o.bonus + rest <= best) break; // options are sorted by bonus
      if (o.idx.some((i) => used[i])) continue;
      mark(o, true); pick.push(o); rec(k + 1, acc + o.bonus); pick.pop(); mark(o, false);
    }
  };
  const pairs: { A: Option; B: Option; v: number }[] = [];
  for (const A of options[ia]!) for (const B of options[ib]!) {
    if (!A.idx.some((i) => B.set.has(i))) pairs.push({ A, B, v: A.bonus + B.bonus + edges(A, B) });
  }
  pairs.sort((x, y) => y.v - x.v);
  const restAll = others.reduce((s, i) => s + maxBonus[i]!, 0);
  for (const pr of pairs) {
    if (pr.v + restAll <= best) break;
    mark(pr.A, true); mark(pr.B, true); pick.push(pr.A, pr.B);
    rec(0, pr.v);
    pick.length = 0; used.fill(false);
  }
  if (best < 0) return null;
  const cells = kit.pieces.reduce((s, p) => s + p.cells.length, 0);
  return { score: cells * POINTS.cell + POINTS.fullKit + best, placements: bestPick.map((o) => o.placement) };
}
