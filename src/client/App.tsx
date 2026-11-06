import { useEffect, useMemo, useState } from 'react';
import type { GameApi } from './api';
import { buildGrid, isFeature, scoreGrid, transformCells } from '../shared/game';
import { shiftDate, utcDateString } from '../shared/daily';
import { BOARD_SIZE, PLANT_INFO, POINTS } from '../shared/rules';
import type { BoardResponse, DayResponse, Kit, Placement, SubmitResponse } from '../shared/types';
import { PlantArt, SunArt, WaterArt } from './PlantArt';
import { loadDayAndBoard } from './load';
import { parseSavedLayout, safeStorageGet, safeStorageSet, type Orient } from './saved';
import { CONTRIBUTION_CAP } from '../shared/rules';

const DATE_KEY = 'pp:selectedDate';
const saveKey = (d: string) => `pp:layout:${d}`;

function MiniGrid({ kit, placements }: { kit: Kit; placements: Placement[] }) {
  const v = buildGrid(kit, placements);
  return <div className="mini">{Array.from({ length: 36 }, (_, i) => {
    const r = Math.floor(i / 6), c = i % 6;
    const cell = v.ok ? v.grid.cells[r]![c] : null;
    const sun = kit.sun.some(([a, b]) => a === r && b === c), water = kit.water.some(([a, b]) => a === r && b === c);
    return <span key={i} style={{ background: cell ? PLANT_INFO[cell.plant].color : sun ? '#ffd45e' : water ? '#9fd8ec' : undefined }} />;
  })}</div>;
}

export function App({ api }: { api: GameApi }) {
  const [date, setDateState] = useState(() => {
    const saved = api.canBrowseDays ? safeStorageGet(DATE_KEY) : null; // preview only; Reddit always opens today
    return saved && /^\d{4}-\d{2}-\d{2}$/.test(saved) ? saved : utcDateString();
  });
  const setDate = (d: string) => { setDateState(d); if (api.canBrowseDays) safeStorageSet(DATE_KEY, d); };
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [day, setDay] = useState<DayResponse | null>(null);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [history, setHistory] = useState<Placement[][]>([]);
  const [orient, setOrient] = useState<Orient>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const [toast, setToast] = useState('');
  const [result, setResult] = useState<SubmitResponse | null>(null);
  const [boardData, setBoardData] = useState<BoardResponse | null>(null);
  const [share, setShare] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setLoadError('');
    loadDayAndBoard(api, date, () => live, (d) => {
      const saved = parseSavedLayout(d.kit, safeStorageGet(saveKey(d.date)));
      setDay(d);
      setPlacements(saved.placements); setOrient(saved.orient);
      setHistory([]); setResult(null); setBoardData(null); setSelected(d.kit.pieces[0]!.id);
    }, setBoardData).catch((e: unknown) => { if (live) setLoadError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [api, date, reload]);

  useEffect(() => { if (day && day.date === date) safeStorageSet(saveKey(day.date), JSON.stringify({ placements, orient })); }, [day, date, placements, orient]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 1800); return () => clearTimeout(t); }, [toast]);

  const kit = day?.kit;
  const grid = useMemo(() => (kit ? buildGrid(kit, placements) : null), [kit, placements]);
  // Should be impossible after parseSavedLayout, but never hang: reset an invalid board to empty (outside render).
  useEffect(() => { if (grid && !grid.ok) { setPlacements([]); setHistory([]); } }, [grid]);
  const live = kit && grid?.ok ? scoreGrid(kit, grid.grid) : null;
  if (loadError) return <div className="loading"><p>Couldn’t load today’s garden ({loadError}).</p><button onClick={() => setReload((n) => n + 1)}>Try again</button></div>;
  if (!day || !kit || !grid) return <div className="loading">Unpacking seeds…</div>;
  if (!grid.ok || !live) { // reset happens in the effect above; show loading for that one frame
    return <div className="loading">Unpacking seeds…</div>;
  }

  const o = (id: string) => orient[id] ?? { rotation: 0, flip: false };
  const commit = (next: Placement[]) => { setHistory((h) => [...h, placements]); setPlacements(next); setResult(null); };
  const anchored = (pieceId: string, r: number, c: number): Placement => {
    const piece = kit.pieces.find((p) => p.id === pieceId)!;
    const first = transformCells(piece.cells, o(pieceId).rotation, o(pieceId).flip)[0]!;
    return { pieceId, ...o(pieceId), row: r - first[0], col: c - first[1] };
  };
  const ghost = (() => {
    if (!selected || !hover || placements.some((p) => p.pieceId === selected)) return null;
    const p = anchored(selected, hover[0], hover[1]);
    const cells = transformCells(kit.pieces.find((x) => x.id === selected)!.cells, p.rotation, p.flip).map(([dr, dc]) => `${p.row + dr},${p.col + dc}`);
    return { cells: new Set(cells), ok: buildGrid(kit, [...placements, p]).ok };
  })();

  const tapCell = (r: number, c: number) => {
    const here = grid.grid.cells[r]![c];
    if (here) { // pick the piece back up
      commit(placements.filter((p) => p.pieceId !== here.pieceId)); setSelected(here.pieceId); return;
    }
    if (!selected) { setToast('Pick a plant from the tray first'); return; }
    if (placements.some((p) => p.pieceId === selected)) { setToast('That plant is already planted — tap it to lift it'); return; }
    const p = anchored(selected, r, c);
    const v = buildGrid(kit, [...placements, p]);
    if (!v.ok) { setToast(v.error === 'pieces overlap' ? 'Not enough room there' : v.error === 'out of bounds' ? 'That would hang off the plot' : 'Plants can’t sit on sun or water'); return; }
    const next = [...placements, p];
    commit(next);
    setSelected(kit.pieces.find((x) => !next.some((q) => q.pieceId === x.id))?.id ?? null);
  };
  const turn = (kind: 'rotate' | 'flip') => {
    if (!selected) return;
    const cur = o(selected);
    setOrient({ ...orient, [selected]: kind === 'rotate' ? { ...cur, rotation: (cur.rotation + 1) % 4 } : { ...cur, flip: !cur.flip } });
  };
  const undo = () => { const prev = history[history.length - 1]; if (!prev) return; setHistory(history.slice(0, -1)); setPlacements(prev); setResult(null); };
  const doSubmit = async () => {
    setBusy(true);
    try {
      const res = await api.submit({ date: day.date, placements });
      setResult(res);
      if (res.ok) api.board(day.date).then(setBoardData).catch(() => { /* keep previous park view */ });
      else setToast(res.error);
    } catch {
      setToast('Couldn’t reach the garden server — try again');
    } finally { setBusy(false); }
  };
  const officialBest = result?.ok ? result.best : day.playerBest;
  const shareText = result?.ok ? `🌱 Pocket Plot ${day.date} — I grew a ${result.score.total}-point garden (${result.score.placedPieces}/6 plants). Can you beat it?` : '';

  return <div className="app">
    <header>
      <h1>Pocket Plot</h1>
      <p className="tag">Make a clever little garden in about 90 seconds.</p>
      <div className="dayrow">
        {api.canBrowseDays && <button className="ghost" onClick={() => setDate(shiftDate(date, -1))} aria-label="previous day">‹</button>}
        <span><b>{kit.name}</b> · {day.date} (UTC)</span>
        {api.canBrowseDays && <button className="ghost" onClick={() => setDate(shiftDate(date, 1))} aria-label="next day">›</button>}
      </div>
    </header>

    <section className="rules">
      <span><i className="chip sun" /> Next to sun <b>+{POINTS.sun}</b>/cell</span>
      <span><i className="chip water" /> Next to water <b>+{POINTS.water}</b>/cell</span>
      <span><i className="chip" style={{ background: PLANT_INFO[kit.companions[0]].color }} /><i className="chip" style={{ background: PLANT_INFO[kit.companions[1]].color }} />
        {PLANT_INFO[kit.companions[0]].name} touching {PLANT_INFO[kit.companions[1]].name} <b>+{POINTS.companion}</b>/edge</span>
    </section>

    <div className="board" onMouseLeave={() => setHover(null)}>
      {Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, i) => {
        const r = Math.floor(i / BOARD_SIZE), c = i % BOARD_SIZE;
        const cell = grid.grid.cells[r]![c];
        const sun = kit.sun.some(([a, b]) => a === r && b === c);
        const feature = isFeature(kit, r, c);
        const g = ghost?.cells.has(`${r},${c}`);
        return <button key={i} className={`cell ${feature ? (sun ? 'sun' : 'water') : 'soil'} ${g ? (ghost!.ok ? 'ghost' : 'ghost bad') : ''} ${cell && cell.pieceId === selected ? 'sel' : ''}`}
          style={cell ? { background: PLANT_INFO[cell.plant].color + '55' } : undefined}
          onMouseEnter={() => setHover([r, c])} onClick={() => !feature && tapCell(r, c)} aria-label={`row ${r + 1} column ${c + 1}`}>
          {feature ? (sun ? <SunArt /> : <WaterArt />) : cell ? <PlantArt plant={cell.plant} /> : null}
        </button>;
      })}
    </div>
    <p className="note">Tip: the square you tap becomes the shape’s first (top-left-most) square. Tap a planted piece to lift it.</p>
    {toast && <div className="toast">{toast}</div>}

    <div className="controls">
      <button onClick={() => turn('rotate')} disabled={!selected}>⟳ Rotate</button>
      <button onClick={() => turn('flip')} disabled={!selected}>⇋ Flip</button>
      <button onClick={undo} disabled={!history.length}>↶ Undo</button>
      <button onClick={() => commit([])} disabled={!placements.length}>Clear</button>
    </div>

    <div className="tray">
      {kit.pieces.map((p) => {
        const placed = placements.some((q) => q.pieceId === p.id);
        const cells = transformCells(p.cells, o(p.id).rotation, o(p.id).flip);
        const h = Math.max(...cells.map((x) => x[0])) + 1, w = Math.max(...cells.map((x) => x[1])) + 1;
        return <button key={p.id} className={`piece ${selected === p.id ? 'selected' : ''} ${placed ? 'placed' : ''}`} onClick={() => setSelected(p.id)}>
          <div className="shape" style={{ gridTemplateColumns: `repeat(${w}, 18px)`, gridTemplateRows: `repeat(${h}, 18px)` }}>
            {cells.map(([r, c]) => <span key={`${r}${c}`} style={{ gridRow: r + 1, gridColumn: c + 1, background: PLANT_INFO[p.plant].color }} />)}
          </div>
          <small>{PLANT_INFO[p.plant].name}{placed ? ' ✓' : ''}</small>
        </button>;
      })}
    </div>

    <section className="score">
      <div className="scorebig"><span>{live.total}</span><small>live estimate</small></div>
      <ul>
        <li>Plants {live.coveredCells} cells × {POINTS.cell} = {live.base}</li>
        <li>☀️ Sun +{live.sun}</li><li>💧 Water +{live.water}</li>
        <li>🤝 Companions +{live.companion}</li><li>🧺 Full kit +{live.fullKit}</li>
      </ul>
    </section>

    <button className="submit" onClick={doSubmit} disabled={busy}>{busy ? 'Checking…' : 'Submit garden'}</button>
    <p className="note">Official score: {officialBest ?? '—'} {officialBest !== null && '(server-validated best)'} · {result?.attemptsLeft ?? day.attemptsLeft} tries left today</p>

    {result?.ok && <section className="result">
      <h2>{result.improved ? 'New best garden! 🌼' : `Nice — your best is still ${result.best}`}</h2>
      <p>Validated score <b>{result.score.total}</b>. Your best counts once toward today’s park.</p>
      <button className="ghost" onClick={() => setShare(true)}>Share score…</button>
    </section>}

    {boardData && <section className="social">
      <h2>Community park</h2>
      <div className="park">
        <div className="bar"><div style={{ width: `${Math.min(100, (boardData.community.total / (boardData.community.next?.at ?? (boardData.community.total || 1))) * 100)}%` }} /></div>
        <p className="note">Each gardener’s best garden adds up to {CONTRIBUTION_CAP} points to the park, once per day — so the park total is smaller than the leaderboard scores added together.</p>
        <p>{boardData.community.total} pts from {boardData.community.contributors} gardeners
          {boardData.community.next ? <> · next: <b>{boardData.community.next.decoration}</b> at {boardData.community.next.at}</> : ' · park complete!'}</p>
        <div className="decor">{boardData.community.milestones.map((m) =>
          <span key={m.at} className={boardData.community.unlocked.includes(m.decoration) ? 'on' : ''}>{boardData.community.unlocked.includes(m.decoration) ? '🏵️' : '🔒'} {m.decoration}</span>)}</div>
      </div>
      <h2>Today’s top layouts</h2>
      <ol className="top">{boardData.top.map((t) => <li key={t.rank}><MiniGrid kit={kit} placements={t.placements} /><div><b>#{t.rank} {t.player}</b><br />{t.score} pts</div></li>)}</ol>
    </section>}

    {share && <div className="modal" role="dialog"><div>
      <h3>Share your score?</h3>
      <p>Spoiler-free preview — nothing is posted automatically:</p>
      <blockquote>{shareText}</blockquote>
      <div className="controls">
        <button className="ghost" onClick={() => setShare(false)}>Cancel</button>
        <button onClick={async () => { await navigator.clipboard?.writeText(shareText).catch(() => {}); setShare(false); setToast('Copied to clipboard'); }}>Yes, copy it</button>
      </div>
    </div></div>}
  </div>;
}
