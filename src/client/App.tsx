import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameApi } from './api';
import { buildGrid, companionEdges, isFeature, scoreGrid, transformCells } from '../shared/game';
import { shiftDate, utcDateString } from '../shared/daily';
import { BOARD_SIZE, PLANT_INFO, POINTS } from '../shared/rules';
import { perfectScore, rateScore } from '../shared/perfect';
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
  const pointerDown = useRef<{ cell: [number, number] | null; type: string } | null>(null);
  const skipClickUntil = useRef(0);
  const loadedToday = useRef(false);
  const [dayClosed, setDayClosed] = useState(false);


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
      loadedToday.current = d.date === utcDateString();
      setDayClosed(false);
      setSelected(d.kit.pieces[0]!.id);
    }, setBoardData).catch((e: unknown) => { if (live) setLoadError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [api, date, reload]);

  useEffect(() => { if (day && day.date === date) safeStorageSet(saveKey(day.date), JSON.stringify({ placements, orient })); }, [day, date, placements, orient]);
  useEffect(() => {
    if (!day) return;
    // A garden left open past midnight UTC: offer the new day instead of failing on submit.
    const check = () => { if (loadedToday.current && Date.now() >= Date.parse(day.cutoffUtc)) setDayClosed(true); };
    check();
    const t = setInterval(check, 15000);
    return () => clearInterval(t);
  }, [day]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 1800); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showReport) setShowReport(false);
      else if (showHowTo) setShowHowTo(false);
      else if (showResult) setShowResult(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showReport, showHowTo, showResult]);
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
    const nextOrient = kind === 'rotate' ? { ...cur, rotation: (cur.rotation + 1) % 4 } : { ...cur, flip: !cur.flip };
    const planted = placements.find((p) => p.pieceId === selected);
    if (planted) {
      // Turn a planted piece in place around its anchor cell, if it still fits.
      const piece = kit.pieces.find((p) => p.id === selected)!;
      const oldFirst = transformCells(piece.cells, planted.rotation, planted.flip)[0]!;
      const newFirst = transformCells(piece.cells, nextOrient.rotation, nextOrient.flip)[0]!;
      const moved: Placement = { pieceId: selected, ...nextOrient, row: planted.row + oldFirst[0] - newFirst[0], col: planted.col + oldFirst[1] - newFirst[1] };
      const rest = placements.filter((p) => p.pieceId !== selected);
      if (!buildGrid(kit, [...rest, moved]).ok) { setToast('No room to turn it there — tap it to lift it'); blip('bad'); return; }
      commit(placements.map((p) => (p.pieceId === selected ? moved : p)));
      const cells = transformCells(piece.cells, moved.rotation, moved.flip);
      setFresh(new Set(cells.map(([dr, dc]) => `${moved.row + dr},${moved.col + dc}`)));
      blip('place');
    }
    setOrient({ ...orient, [selected]: nextOrient });
    void interaction(kind);
  };
  const selectByIndex = (i: number) => { const p = kit.pieces[i]; if (p) setSelected(p.id); };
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
      } else {
        if (/closed/i.test(res.error)) setDayClosed(true);
        setToast(res.error);
        void endJourney({ complete: false });
      }
    } catch {
      setToast('Couldn’t reach the garden server — try again');
    } finally { setBusy(false); }
  };
  const officialBest = result?.ok ? result.best : day.playerBest;
  const triesLeft = result?.ok ? result.attemptsLeft : (result && !result.ok && result.attemptsLeft !== undefined ? result.attemptsLeft : day.attemptsLeft);
  const okResult = result?.ok ? result : null;
  const perfect = perfectScore(kit);

  return <div className="play">
    <header className="topbar">
      <div className="meta">
        {api.canBrowseDays && <button className="ghost icon" onClick={() => setDate(shiftDate(date, -1))} aria-label="previous day">‹</button>}
        <span><b>{kit.name}</b> · {day.date} (UTC)</span>
        {api.canBrowseDays && <button className="ghost icon" onClick={() => setDate(shiftDate(date, 1))} aria-label="next day">›</button>}
      </div>
      <div className="stats" aria-live="polite"><span className="live-score">{live.total}</span><small>{perfect !== null ? `/ ${perfect} perfect` : 'live'}</small><span className="tries">{triesLeft} tr{triesLeft === 1 ? 'y' : 'ies'} left</span></div>
      <div className="tools">
        <button className="ghost icon" aria-pressed={soundOn} onClick={() => { const next = !soundOn; setSoundEnabled(next); setSoundOn(next); }} title={soundOn ? 'Sound on' : 'Sound off'} aria-label={soundOn ? 'Sound on' : 'Sound off'}>{soundOn ? '🔊' : '🔇'}</button>
        <button className="ghost icon" onClick={() => setShowHowTo(true)} title="How to play">?</button>
        <button className="ghost icon report-link" onClick={() => setShowReport(true)}>Report</button>
        {officialBest !== null && !showResult && <button className="ghost icon" onClick={() => setShowResult(true)}>Result</button>}
      </div>
    </header>

    <div className="today-rules" aria-label="Today’s bonuses">
      <span><i className="chip sun" /> <i className="chip water" /> +{POINTS.sun} per plant cell beside sun or water</span>
      <span className="companions"><i className="dot" style={{ background: PLANT_INFO[kit.companions[0]].color }} />{PLANT_INFO[kit.companions[0]].name} + <i className="dot" style={{ background: PLANT_INFO[kit.companions[1]].color }} />{PLANT_INFO[kit.companions[1]].name} +{POINTS.companion} per shared edge</span>
    </div>
    {dayClosed && <div className="day-banner" role="status"><span>🌱 A new garden is ready.</span><button onClick={() => { setDayClosed(false); setShowResult(false); setDate(utcDateString()); setReload((n) => n + 1); }}>Play today’s garden</button></div>}
    {showTip && <p className="hint">Pick a plant below, then tap a square — or drag on the plot and lift where the preview fits.</p>}
    {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}

    <div className="play-body">
    <div className="board" style={{ touchAction: 'none' }} role="grid" aria-label="Today’s plot" tabIndex={0}
      onPointerDown={(e) => {
        const cell = cellFromPoint(e, e.currentTarget);
        pointerDown.current = { cell, type: e.pointerType };
        setHover(cell);
      }}
      onPointerMove={(e) => setHover(cellFromPoint(e, e.currentTarget))}
      onPointerUp={(e) => {
        const down = pointerDown.current;
        pointerDown.current = null;
        if (!down || down.type === 'mouse') return;
        const cell = cellFromPoint(e, e.currentTarget);
        // A touch that slid to another square plants where the finger lifts (the preview follows the finger).
        if (cell && down.cell && (cell[0] !== down.cell[0] || cell[1] !== down.cell[1])) {
          skipClickUntil.current = Date.now() + 500;
          if (!isFeature(kit, cell[0], cell[1])) tapCell(cell[0], cell[1]);
        }
        setHover(null);
      }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHover(null); }}
      onPointerCancel={() => { pointerDown.current = null; setHover(null); }}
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
        const k = e.key.toLowerCase();
        if (k === 'r') { e.preventDefault(); turn('rotate'); return; }
        if (k === 'f') { e.preventDefault(); turn('flip'); return; }
        if (k === 'u' || (k === 'z' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); undo(); return; }
        if (/^[1-6]$/.test(k)) { e.preventDefault(); selectByIndex(Number(k) - 1); return; }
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
          onClick={() => { if (Date.now() < skipClickUntil.current) return; if (!feature) tapCell(r, c); }}
          aria-label={`row ${r + 1} column ${c + 1}${feature ? (sun ? ', sun' : ', water') : cell ? `, ${PLANT_INFO[cell.plant].name}` : ''}`}>
          {feature ? (sun ? <SunArt /> : <WaterArt />) : cell ? <PlantArt plant={cell.plant} /> : null}
        </button>;
      })}
    </div>

    <div className="side">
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

    <button className="submit" onClick={doSubmit} disabled={busy || triesLeft <= 0 || !placements.length}>{busy ? 'Checking…' : triesLeft <= 0 ? 'No tries left today' : !placements.length ? 'Plant something to submit' : placements.length < kit.pieces.length ? `Submit garden (${placements.length}/${kit.pieces.length} plants)` : 'Submit garden'}</button>
    <p className="note">Official best: {officialBest ?? '—'}{officialBest !== null ? ` (${rateScore(kit, officialBest).label})` : ''} · {triesLeft} tr{triesLeft === 1 ? 'y' : 'ies'} left today</p>
    </div>
    </div>

    {showResult && officialBest !== null && <ResultCard
      kit={kit} date={day.date} cutoffUtc={day.cutoffUtc} result={okResult}
      previousBest={previousBest} officialBest={officialBest} board={boardData} triesLeft={triesLeft}
      shareText={shareLine(kit, day.date, officialBest, okResult?.score.placedPieces)} api={api}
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
