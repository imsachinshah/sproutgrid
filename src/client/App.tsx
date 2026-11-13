import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameApi } from './api';
import { buildGrid, companionEdges, isFeature, scoreGrid, transformCells } from '../shared/game';
import { shiftDate, utcDateString } from '../shared/daily';
import { BOARD_SIZE, PLANT_INFO } from '../shared/rules';
import type { BoardResponse, DayResponse, Placement, SubmitResponse } from '../shared/types';
import { HowToPlay } from './HowToPlay';
import { endJourney, interaction, progress, startJourney } from './journeys';
import { loadDayAndBoard } from './load';
import { PlantArt, SunArt, WaterArt } from './PlantArt';
import { ReportModal } from './ReportModal';
import { ResultCard, shareLine } from './ResultCard';
import { markFirstPlaceDone, parseSavedLayout, safeStorageGet, safeStorageSet, shouldShowFirstTip, type Orient } from './saved';
import { blip, setSoundEnabled, soundEnabled } from './sound';

const DATE_KEY = 'pp:selectedDate';
const saveKey = (d: string) => `pp:layout:${d}`;

export function App({ api }: { api: GameApi }) {
  const [date, setDateState] = useState(() => {
    const saved = api.canBrowseDays ? safeStorageGet(DATE_KEY) : null;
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
  const [previousBest, setPreviousBest] = useState<number | null>(null);
  const [boardData, setBoardData] = useState<BoardResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [soundOn, setSoundOn] = useState(soundEnabled);
  const [showTip, setShowTip] = useState(shouldShowFirstTip);
  const [subscribed, setSubscribed] = useState(false);
  const [previousUnlocked, setPreviousUnlocked] = useState<string[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const journeyPlanted = useRef(false);


  useEffect(() => {
    let live = true;
    setLoadError('');
    loadDayAndBoard(api, date, () => live, (d) => {
      const saved = parseSavedLayout(d.kit, safeStorageGet(saveKey(d.date)));
      setDay(d);
      setPlacements(saved.placements); setOrient(saved.orient);
      setHistory([]); setResult(null); setBoardData(null); setShowResult(false);
      setPreviousBest(d.playerBest);
      setSubscribed(d.subscribed);
      setPreviousUnlocked([]);
      setFresh(new Set());
      journeyPlanted.current = false;
      setSelected(d.kit.pieces[0]!.id);
    }, setBoardData).catch((e: unknown) => { if (live) setLoadError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [api, date, reload]);

  useEffect(() => { if (day && day.date === date) safeStorageSet(saveKey(day.date), JSON.stringify({ placements, orient })); }, [day, date, placements, orient]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 1800); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!fresh.size) return; const t = setTimeout(() => setFresh(new Set()), 420); return () => clearTimeout(t); }, [fresh]);

  const kit = day?.kit;
  const grid = useMemo(() => (kit ? buildGrid(kit, placements) : null), [kit, placements]);
  useEffect(() => { if (grid && !grid.ok) { setPlacements([]); setHistory([]); } }, [grid]);
  const live = kit && grid?.ok ? scoreGrid(kit, grid.grid) : null;
  const companions = kit && grid?.ok ? companionEdges(kit, grid.grid) : new Set<string>();
  if (loadError) return <div className="loading"><p>Couldn’t load today’s garden ({loadError}).</p><button onClick={() => setReload((n) => n + 1)}>Try again</button></div>;
  if (!day || !kit || !grid) return <div className="loading">Unpacking seeds…</div>;
  if (!grid.ok || !live) return <div className="loading">Unpacking seeds…</div>;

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

  const hideTip = () => { markFirstPlaceDone(); setShowTip(false); };
  const tapCell = (r: number, c: number) => {
    const here = grid.grid.cells[r]![c];
    if (here) { commit(placements.filter((p) => p.pieceId !== here.pieceId)); setSelected(here.pieceId); return; }
    if (!selected) { setToast('Pick a plant from the tray first'); blip('bad'); return; }
    if (placements.some((p) => p.pieceId === selected)) { setToast('That plant is already planted — tap it to lift it'); blip('bad'); return; }
    const p = anchored(selected, r, c);
    const v = buildGrid(kit, [...placements, p]);
    if (!v.ok) { setToast(v.error === 'pieces overlap' ? 'Not enough room there' : v.error === 'out of bounds' ? 'That would hang off the plot' : 'Plants can’t sit on sun or water'); blip('bad'); return; }
    const next = [...placements, p];
    const cells = transformCells(kit.pieces.find((x) => x.id === selected)!.cells, p.rotation, p.flip);
    setFresh(new Set(cells.map(([dr, dc]) => `${p.row + dr},${p.col + dc}`)));
    commit(next);
    blip('place');
    hideTip();
    if (!journeyPlanted.current) { journeyPlanted.current = true; void startJourney(); }
    void progress(next.length, kit.pieces.length);
    setSelected(kit.pieces.find((x) => !next.some((q) => q.pieceId === x.id))?.id ?? null);
  };
  const turn = (kind: 'rotate' | 'flip') => {
    if (!selected) return;
    const cur = o(selected);
    setOrient({ ...orient, [selected]: kind === 'rotate' ? { ...cur, rotation: (cur.rotation + 1) % 4 } : { ...cur, flip: !cur.flip } });
    void interaction(kind);
  };
  const undo = () => { const prev = history[history.length - 1]; if (!prev) return; setHistory(history.slice(0, -1)); setPlacements(prev); setResult(null); void interaction('undo'); };
  const doSubmit = async () => {
    setBusy(true);
    try {
      setPreviousBest(day.playerBest);
      const res = await api.submit({ date: day.date, placements });
      setResult(res);
      if (res.ok) {
        blip('submit');
        setShowResult(true);
        setPreviousUnlocked(boardData?.community.unlocked ?? []);
        setDay({ ...day, playerBest: res.best, attemptsLeft: res.attemptsLeft, currentStreak: res.currentStreak, bestStreak: res.bestStreak });
        void endJourney({ complete: true, score: res.score.total, win: res.score.fullKit > 0 });
        api.board(day.date).then(setBoardData).catch(() => { /* keep previous park view */ });
      } else { setToast(res.error); void endJourney({ complete: false }); }
    } catch {
      setToast('Couldn’t reach the garden server — try again');
    } finally { setBusy(false); }
  };
  const officialBest = result?.ok ? result.best : day.playerBest;
  const triesLeft = result?.ok ? result.attemptsLeft : (result && !result.ok && result.attemptsLeft !== undefined ? result.attemptsLeft : day.attemptsLeft);
  const okResult = result?.ok ? result : null;

  return <div className="play">
    <header className="topbar">
      <div className="meta">
        {api.canBrowseDays && <button className="ghost icon" onClick={() => setDate(shiftDate(date, -1))} aria-label="previous day">‹</button>}
        <span><b>{kit.name}</b> · {day.date} (UTC)</span>
        {api.canBrowseDays && <button className="ghost icon" onClick={() => setDate(shiftDate(date, 1))} aria-label="next day">›</button>}
      </div>
      <div className="stats"><span>{live.total}</span><small>live</small><span className="tries">{triesLeft} left</span></div>
      <div className="tools">
        <button className="ghost icon" aria-pressed={soundOn} onClick={() => { const next = !soundOn; setSoundEnabled(next); setSoundOn(next); }} title={soundOn ? 'Sound on' : 'Sound off'} aria-label={soundOn ? 'Sound on' : 'Sound off'}>{soundOn ? '🔊' : '🔇'}</button>
        <button className="ghost icon" onClick={() => setShowHowTo(true)} title="How to play">?</button>
        <button className="ghost icon report-link" onClick={() => setShowReport(true)}>Report</button>
        {officialBest !== null && !showResult && <button className="ghost icon" onClick={() => setShowResult(true)}>Result</button>}
      </div>
    </header>

    {showTip && <p className="hint">Pick a plant, tap a plot square — that square is the shape’s anchor.</p>}
    {toast && <div className="toast">{toast}</div>}

    <div className="board" style={{ touchAction: 'none' }} role="grid" aria-label="Today’s plot" tabIndex={0}
      onPointerDown={(e) => setHover(cellFromPoint(e, e.currentTarget))}
      onPointerMove={(e) => setHover(cellFromPoint(e, e.currentTarget))}
      onPointerLeave={() => setHover(null)}
      onPointerCancel={() => setHover(null)}
      onTouchStart={(e) => { const t = e.touches[0]; if (t) setHover(cellFromPoint(t, e.currentTarget)); }}
      onTouchMove={(e) => { const t = e.touches[0]; if (t) setHover(cellFromPoint(t, e.currentTarget)); }}
      onTouchEnd={(e) => { const t = e.changedTouches[0]; if (t) setHover(cellFromPoint(t, e.currentTarget)); }}
      onKeyDown={(e) => {
        const keys: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
        if (e.key in keys) {
          e.preventDefault();
          const [dr, dc] = keys[e.key]!;
          setHover((prev) => {
            const [r, c] = prev ?? [0, 0];
            return [Math.max(0, Math.min(BOARD_SIZE - 1, r + dr)), Math.max(0, Math.min(BOARD_SIZE - 1, c + dc))];
          });
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const cell = hover ?? [0, 0];
          if (!isFeature(kit, cell[0], cell[1])) tapCell(cell[0], cell[1]);
        }
      }}>
      {Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, i) => {
        const r = Math.floor(i / BOARD_SIZE), c = i % BOARD_SIZE;
        const cell = grid.grid.cells[r]![c];
        const sun = kit.sun.some(([a, b]) => a === r && b === c);
        const feature = isFeature(kit, r, c);
        const key = `${r},${c}`;
        const g = ghost?.cells.has(key);
        const planted = !!cell;
        const focused = hover && hover[0] === r && hover[1] === c;
        return <button key={i} className={`cell ${feature ? (sun ? 'sun' : 'water') : 'soil'} ${g ? (ghost!.ok ? 'ghost' : 'ghost bad') : ''} ${cell && cell.pieceId === selected ? 'sel' : ''} ${planted && fresh.has(key) ? 'pop' : ''} ${companions.has(key) ? 'companion' : ''} ${focused ? 'focus-cell' : ''}`}
          style={cell ? { background: PLANT_INFO[cell.plant].color + '55' } : undefined}
          onClick={() => !feature && tapCell(r, c)} aria-label={`row ${r + 1} column ${c + 1}`}>
          {feature ? (sun ? <SunArt /> : <WaterArt />) : cell ? <PlantArt plant={cell.plant} /> : null}
        </button>;
      })}
    </div>

    <div className="controls">
      <button onClick={() => turn('rotate')} disabled={!selected}>⟳ Rotate</button>
      <button onClick={() => turn('flip')} disabled={!selected}>⇋ Flip</button>
      <button onClick={undo} disabled={!history.length}>↶ Undo</button>
      <button onClick={() => { commit([]); void interaction('clear'); }} disabled={!placements.length}>Clear</button>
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

    <button className="submit" onClick={doSubmit} disabled={busy}>{busy ? 'Checking…' : 'Submit garden'}</button>
    <p className="note">Official best: {officialBest ?? '—'} · {triesLeft} tries left today</p>

    {showResult && officialBest !== null && <ResultCard
      kit={kit} date={day.date} cutoffUtc={day.cutoffUtc} result={okResult}
      previousBest={previousBest} officialBest={officialBest} board={boardData} triesLeft={triesLeft}
      shareText={okResult ? shareLine(day.date, okResult.score) : `🌱 Pocket Plot ${day.date} — I grew a ${officialBest}-point garden. Can you beat it?`} api={api}
      subredditName={day.subredditName} subscribed={subscribed}
      currentStreak={day.currentStreak} bestStreak={day.bestStreak} previousUnlocked={previousUnlocked}
      onPlayAgain={() => setShowResult(false)}
      onReport={() => setShowReport(true)}
      onCloseShareToast={setToast}
      onSubscribed={() => { setSubscribed(true); setDay({ ...day, subscribed: true }); }}
    />}
    {showHowTo && <HowToPlay onClose={() => setShowHowTo(false)} />}
    {showReport && <ReportModal api={api} date={day.date} onClose={() => setShowReport(false)} />}
  </div>;
}

function cellFromPoint(pt: { clientX: number; clientY: number }, el: HTMLElement): [number, number] | null {
  const rect = el.getBoundingClientRect();
  const size = rect.width / BOARD_SIZE;
  if (size <= 0) return null;
  const c = Math.floor((pt.clientX - rect.left) / size);
  const r = Math.floor((pt.clientY - rect.top) / size);
  if (r < 0 || c < 0 || r >= BOARD_SIZE || c >= BOARD_SIZE) return null;
  return [r, c];
}
