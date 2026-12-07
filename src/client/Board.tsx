import { memo, useCallback, useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import type { Grid } from '../shared/game';
import { BOARD_SIZE, PLANT_INFO } from '../shared/rules';
import type { Kit, Plant } from '../shared/types';
import { PlantArt, SunArt, WaterArt } from './PlantArt';

export type Pos = [number, number];
export interface Ghost { cells: Set<string>; ok: boolean }

const ARROWS: Record<string, Pos> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const samePos = (a: Pos | null, b: Pos | null) => a === b || (!!a && !!b && a[0] === b[0] && a[1] === b[1]);

/** Map a pointer to a plot square using a cached board rect (no layout read per pointer move). */
export function cellFromPoint(pt: { clientX: number; clientY: number }, rect: { left: number; top: number; width: number }): Pos | null {
  const size = rect.width / BOARD_SIZE;
  if (size <= 0) return null;
  const c = Math.floor((pt.clientX - rect.left) / size);
  const r = Math.floor((pt.clientY - rect.top) / size);
  if (r < 0 || c < 0 || r >= BOARD_SIZE || c >= BOARD_SIZE) return null;
  return [r, c];
}

interface CellProps { r: number; c: number; feature: 'sun' | 'water' | null; plant: Plant | null; cls: string; label: string; tint?: string; nameLabel?: string; onTap: (r: number, c: number) => void }

/** One square. Memoised: a pointer move only re-renders the few squares whose preview state changed. */
const BoardCell = memo(function BoardCell({ r, c, feature, plant, cls, label, tint, nameLabel, onTap }: CellProps) {
  return <button id={`cell-${r}-${c}`} type="button" tabIndex={-1} className={cls} style={tint ? { background: tint } : undefined}
    onClick={() => onTap(r, c)} aria-label={label}>
    {feature === 'sun' ? <SunArt /> : feature === 'water' ? <WaterArt /> : plant ? <PlantArt plant={plant} /> : null}
    {nameLabel ? <span className="cell-name" aria-hidden="true">{nameLabel}</span> : null}
  </button>;
});

export interface BoardProps {
  kit: Kit;
  grid: Grid;
  selected: string | null;
  ghost: Ghost | null;
  fresh: Set<string>;
  companions: Set<string>;
  hover: Pos | null;
  onHover: (cell: Pos | null) => void;
  /** Plant / lift on a soil square (feature squares are filtered out here). */
  onTap: (r: number, c: number) => void;
  /** Non-navigation keys (rotate, flip, undo, 1 to 6). Return true when handled. */
  onShortcut: (e: KeyboardEvent<HTMLDivElement>) => boolean;
}

/**
 * The 6×6 plot. Input model (all paths end in `onTap`):
 * - mouse: hover shows the preview, click plants / lifts;
 * - touch / pen: press shows the preview under the finger, sliding moves it, lifting plants / lifts on that square;
 * - keyboard: arrows move the cursor square, Enter/Space plants / lifts there.
 */
export function Board({ kit, grid, selected, ghost, fresh, companions, hover, onHover, onTap, onShortcut }: BoardProps) {
  const features = useMemo(() => {
    const m = new Map<string, 'sun' | 'water'>();
    for (const [r, c] of kit.sun) m.set(`${r},${c}`, 'sun');
    for (const [r, c] of kit.water) m.set(`${r},${c}`, 'water');
    return m;
  }, [kit]);

  // Top-left cell of each placed piece, used for a single name label per plant.
  const anchors = useMemo(() => {
    const keys = new Set<string>();
    const seen = new Set<string>();
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const pieceId = grid.cells[r]![c]?.pieceId;
        if (pieceId && !seen.has(pieceId)) { seen.add(pieceId); keys.add(`${r},${c}`); }
      }
    }
    return keys;
  }, [grid]);

  // Latest props in refs so the memoised cells get one stable tap handler.
  const latest = useRef({ onTap, onHover, hover, features });
  latest.current = { onTap, onHover, hover, features };
  /**
   * Touch taps are handled on pointerup, so the compatibility click the browser fires afterwards must be ignored.
   * It is hit-tested after our re-render, so it can land on a different square than the finger did.
   */
  const skipClickUntil = useRef(0);
  const tap = useCallback((r: number, c: number) => {
    if (Date.now() < skipClickUntil.current) return;
    if (!latest.current.features.has(`${r},${c}`)) latest.current.onTap(r, c);
  }, []);

  const rectRef = useRef<DOMRect | null>(null);
  const down = useRef<{ cell: Pos | null; type: string } | null>(null);
  useEffect(() => {
    const drop = () => { rectRef.current = null; };
    window.addEventListener('resize', drop, { passive: true });
    window.addEventListener('scroll', drop, { passive: true, capture: true });
    return () => { window.removeEventListener('resize', drop); window.removeEventListener('scroll', drop, { capture: true }); };
  }, []);
  const at = (e: PointerEvent<HTMLDivElement>) => {
    rectRef.current ??= e.currentTarget.getBoundingClientRect();
    return cellFromPoint(e, rectRef.current);
  };
  const hoverTo = (cell: Pos | null) => { if (!samePos(cell, latest.current.hover)) latest.current.onHover(cell); };

  return <div className="board" role="grid" aria-label="Today’s plot" tabIndex={0}
    aria-activedescendant={hover ? `cell-${hover[0]}-${hover[1]}` : undefined}
    onPointerEnter={() => { rectRef.current = null; }}
    onPointerDown={(e) => {
      rectRef.current = e.currentTarget.getBoundingClientRect();
      const cell = at(e);
      down.current = { cell, type: e.pointerType };
      hoverTo(cell);
    }}
    onPointerMove={(e) => hoverTo(at(e))}
    onPointerUp={(e) => {
      const d = down.current;
      down.current = null;
      if (!d || d.type === 'mouse') return;
      skipClickUntil.current = Date.now() + 600;
      const cell = at(e);
      // Touch and pen act on lift: a tap acts on its square, and a touch that slid to another square plants where
      // the finger lifts (the preview follows the finger). Acting here, not on the synthetic click, keeps taps instant
      // and reliable even when the browser drops the click (fast repeat taps, drags); that late click is ignored.
      if (cell && d.cell) {
        if (!latest.current.features.has(`${cell[0]},${cell[1]}`)) latest.current.onTap(cell[0], cell[1]);
      }
      hoverTo(null);
    }}
    onPointerLeave={(e) => { if (e.pointerType === 'mouse') hoverTo(null); }}
    onPointerCancel={() => { down.current = null; hoverTo(null); }}
    onKeyDown={(e) => {
      const step = ARROWS[e.key];
      if (step) {
        e.preventDefault();
        const [r, c] = hover ?? [0, 0];
        const next: Pos = hover ? [Math.max(0, Math.min(BOARD_SIZE - 1, r + step[0])), Math.max(0, Math.min(BOARD_SIZE - 1, c + step[1]))] : [0, 0];
        hoverTo(next);
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        // First Enter only shows the cursor square, so a keyboard player never plants blind at a corner.
        if (!hover) { hoverTo([0, 0]); return; }
        tap(hover[0], hover[1]);
        return;
      }
      if (e.key === 'Escape' && hover) { hoverTo(null); return; }
      if (onShortcut(e)) e.preventDefault();
    }}>
    {Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, i) => {
      const r = Math.floor(i / BOARD_SIZE), c = i % BOARD_SIZE;
      const key = `${r},${c}`;
      const cell = grid.cells[r]![c] ?? null;
      const feature = features.get(key) ?? null;
      const g = ghost?.cells.has(key);
      const cls = ['cell', feature ?? 'soil',
        g ? (ghost!.ok ? 'ghost' : 'ghost bad') : '',
        cell && cell.pieceId === selected ? 'sel' : '',
        cell && fresh.has(key) ? 'pop' : '',
        companions.has(key) ? 'companion' : '',
        hover && hover[0] === r && hover[1] === c ? 'focus-cell' : ''].filter(Boolean).join(' ');
      const name = cell ? PLANT_INFO[cell.plant].name : '';
      const isAnchor = !!(cell && anchors.has(key));
      const label = `row ${r + 1} column ${c + 1}${feature ? `, ${feature}` : cell ? `, ${name}` : ''}`;
      return <BoardCell key={i} r={r} c={c} feature={feature} plant={cell?.plant ?? null}
        cls={isAnchor ? `${cls} labeled` : cls} label={label}
        tint={cell ? PLANT_INFO[cell.plant].color + '55' : undefined}
        nameLabel={isAnchor ? name : undefined} onTap={tap} />;
    })}
  </div>;
}
