import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { GameApi } from './api';
import { Board, type Ghost, type Pos } from './Board';
import { buildGrid, companionEdges, scoreGrid, transformCells } from '../shared/game';
import { shiftDate, utcDateString } from '../shared/daily';
import { PLANT_INFO, POINTS } from '../shared/rules';
import { perfectScore, rateScore } from '../shared/perfect';
import type { BoardResponse, DayResponse, Placement, SubmitResponse } from '../shared/types';
import { HowToPlay } from './HowToPlay';
import { endJourney, interaction, progress, startJourney } from './journeys';
import { loadDayAndBoard } from './load';
import { ReportModal } from './ReportModal';
import { ResultCard, shareLine } from './ResultCard';
import { parseSavedLayout, type Orient } from './saved';
import { blip, setSoundEnabled, soundEnabled } from './sound';
import { DATE_KEY, initialDate, layoutKey, markFirstPlaceDone, safeStorageGet, safeStorageSet, shouldShowFirstTip } from './storage';
import { Tray } from './Tray';

const HISTORY_LIMIT = 60;
const NO_ORIENT = { rotation: 0, flip: false };
const keysOf = (p: Placement, cells: readonly (readonly [number, number])[]) => new Set(cells.map(([dr, dc]) => `${p.row + dr},${p.col + dc}`));
const placementError = (error: string) =>
  error === 'pieces overlap' ? 'Not enough room there' : error === 'out of bounds' ? 'That would hang off the plot' : 'Plants can’t sit on sun or water';

export function App({ api }: { api: GameApi }) {
  const [date, setDateState] = useState(() => initialDate(api.canBrowseDays, utcDateString()));
  const setDate = useCallback((d: string) => { setDateState(d); if (api.canBrowseDays) safeStorageSet(DATE_KEY, d); }, [api]);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [day, setDay] = useState<DayResponse | null>(null);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [history, setHistory] = useState<Placement[][]>([]);
  const [orient, setOrient] = useState<Orient>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<Pos | null>(null);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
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
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const [dayClosed, setDayClosed] = useState(false);
  const journeyPlanted = useRef(false);
  const loadedToday = useRef(false);
  /** Bumped on every day load: async results from an older day are dropped instead of overwriting the new one. */
  const generation = useRef(0);
  /** Synchronous guard against double submits (Enter + click, double tap) before `busy` re-renders. */
  const submitting = useRef(false);

  const say = useCallback((text: string) => setToast({ text, id: Date.now() }), []);

  useEffect(() => {
    let live = true;
    const gen = ++generation.current;
    setLoadError('');
    setDay(null); // never leave the previous day's interactive plot on screen while the next day is loading
    loadDayAndBoard(api, date, () => live && gen === generation.current, (d) => {
      const saved = parseSavedLayout(d.kit, safeStorageGet(layoutKey(d.date)));
      setDay(d);
      setPlacements(saved.placements); setOrient(saved.orient);
      setHistory([]); setResult(null); setBoardData(null); setShowResult(false);
      setPreviousBest(d.playerBest);
      setSubscribed(d.subscribed);
      setPreviousUnlocked([]);
      setFresh(new Set());
      setHover(null);
      journeyPlanted.current = false;
      loadedToday.current = d.date === utcDateString();
      setDayClosed(false);
      setSelected(d.kit.pieces.find((p) => !saved.placements.some((q) => q.pieceId === p.id))?.id ?? d.kit.pieces[0]!.id);
    }, setBoardData).catch((e: unknown) => { if (live) setLoadError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; generation.current++; };
  }, [api, date, reload]);

  useEffect(() => { if (day && day.date === date) safeStorageSet(layoutKey(day.date), JSON.stringify({ placements, orient })); }, [day, date, placements, orient]);
  useEffect(() => {
    if (!day) return;
    // A garden left open past midnight UTC: offer the new day instead of failing on submit.
    const check = () => { if (loadedToday.current && Date.now() >= Date.parse(day.cutoffUtc)) setDayClosed(true); };
    check();
    const t = setInterval(check, 15000);
    return () => clearInterval(t);
  }, [day]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 1800); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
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
  const pieceById = useMemo(() => new Map((kit?.pieces ?? []).map((p) => [p.id, p])), [kit]);
  const grid = useMemo(() => (kit ? buildGrid(kit, placements) : null), [kit, placements]);
  useEffect(() => { if (grid && !grid.ok) { setPlacements([]); setHistory([]); } }, [grid]);
  const live = useMemo(() => (kit && grid?.ok ? scoreGrid(kit, grid.grid) : null), [kit, grid]);
  const companions = useMemo(() => (kit && grid?.ok ? companionEdges(kit, grid.grid) : new Set<string>()), [kit, grid]);
  const placedIds = useMemo(() => placements.map((p) => p.pieceId).join(','), [placements]);
  const o = useCallback((id: string) => orient[id] ?? NO_ORIENT, [orient]);
  /** Placement that puts the piece's first (top-left) cell on the given square. */
  const anchored = useCallback((pieceId: string, r: number, c: number): Placement | null => {
    const piece = pieceById.get(pieceId);
    if (!piece) return null;
    const first = transformCells(piece.cells, o(pieceId).rotation, o(pieceId).flip)[0]!;
    return { pieceId, ...o(pieceId), row: r - first[0], col: c - first[1] };
  }, [pieceById, o]);
  const ghost = useMemo<Ghost | null>(() => {
    if (!kit || !selected || !hover || placedIds.split(',').includes(selected)) return null;
    const p = anchored(selected, hover[0], hover[1]);
    const piece = pieceById.get(selected);
    if (!p || !piece) return null;
    return { cells: keysOf(p, transformCells(piece.cells, p.rotation, p.flip)), ok: buildGrid(kit, [...placements, p]).ok };
  }, [kit, selected, hover, placedIds, placements, anchored, pieceById]);

  if (loadError) return <div className="loading"><p>Couldn’t load today’s garden ({loadError}).</p><button onClick={() => setReload((n) => n + 1)}>Try again</button></div>;
  if (!day || !kit || !grid || !grid.ok || !live) return <div className="loading" role="status">Unpacking seeds…</div>;

  const commit = (next: Placement[]) => {
    setHistory((h) => [...h.slice(-(HISTORY_LIMIT - 1)), placements]);
    setPlacements(next);
    setResult(null);
  };
  const hideTip = () => { if (showTip) { markFirstPlaceDone(); setShowTip(false); } };
  const tapCell = (r: number, c: number) => {
    if (submitting.current) return;
    const here = grid.grid.cells[r]![c];
    if (here) { commit(placements.filter((p) => p.pieceId !== here.pieceId)); setSelected(here.pieceId); return; }
    if (!selected) { say('Pick a plant from the tray first'); blip('bad'); return; }
    if (placements.some((p) => p.pieceId === selected)) { say('That plant is already planted — tap it to lift it'); blip('bad'); return; }
    const p = anchored(selected, r, c);
    if (!p) return;
    const next = [...placements, p];
    const v = buildGrid(kit, next);
    if (!v.ok) { say(placementError(v.error)); blip('bad'); return; }
    setFresh(keysOf(p, transformCells(pieceById.get(selected)!.cells, p.rotation, p.flip)));
    commit(next);
    blip('place');
    hideTip();
    if (!journeyPlanted.current) { journeyPlanted.current = true; void startJourney(); }
    void progress(next.length, kit.pieces.length);
    setSelected(kit.pieces.find((x) => !next.some((q) => q.pieceId === x.id))?.id ?? null);
  };
  const turn = (kind: 'rotate' | 'flip') => {
    if (submitting.current || !selected) return;
    const planted = placements.find((p) => p.pieceId === selected);
    const cur = planted ?? o(selected);
    const nextOrient = { rotation: kind === 'rotate' ? (cur.rotation + 1) % 4 : cur.rotation, flip: kind === 'flip' ? !cur.flip : cur.flip };
    if (planted) {
      // Turn a planted piece in place around its anchor cell, if it still fits.
      const piece = pieceById.get(selected)!;
      const oldFirst = transformCells(piece.cells, planted.rotation, planted.flip)[0]!;
      const newFirst = transformCells(piece.cells, nextOrient.rotation, nextOrient.flip)[0]!;
      const moved: Placement = { pieceId: selected, ...nextOrient, row: planted.row + oldFirst[0] - newFirst[0], col: planted.col + oldFirst[1] - newFirst[1] };
      const rest = placements.filter((p) => p.pieceId !== selected);
      if (!buildGrid(kit, [...rest, moved]).ok) { say('No room to turn it there — tap it to lift it'); blip('bad'); return; }
      commit(placements.map((p) => (p.pieceId === selected ? moved : p)));
      setFresh(keysOf(moved, transformCells(piece.cells, moved.rotation, moved.flip)));
      blip('place');
    }
    setOrient((prev) => ({ ...prev, [selected]: nextOrient }));
    void interaction(kind);
  };
  const undo = () => {
    if (submitting.current) return;
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory(history.slice(0, -1)); setPlacements(prev); setResult(null);
    // Restore the orientation of every planted piece too (not just its coordinates).
    setOrient((old) => ({ ...old, ...Object.fromEntries(prev.map((p) => [p.pieceId, { rotation: p.rotation, flip: p.flip }])) }));
    // Keep a sensible piece in hand: if nothing (or a now-planted piece) is selected, pick the first unplanted one.
    if (!selected || prev.some((p) => p.pieceId === selected)) {
      setSelected(kit.pieces.find((x) => !prev.some((q) => q.pieceId === x.id))?.id ?? selected);
    }
    void interaction('undo');
  };
  const clear = () => { if (submitting.current) return; commit([]); void interaction('clear'); };
  const onShortcut = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key.toLowerCase();
    if (k === 'r') { turn('rotate'); return true; }
    if (k === 'f') { turn('flip'); return true; }
    if (k === 'u' || (k === 'z' && (e.ctrlKey || e.metaKey))) { undo(); return true; }
    if (/^[1-6]$/.test(k)) { const p = kit.pieces[Number(k) - 1]; if (p) setSelected(p.id); return true; }
    return false;
  };
  const doSubmit = async () => {
    if (submitting.current || !placements.length) return;
    submitting.current = true;
    setBusy(true);
    const gen = generation.current;
    const submittedDate = day.date;
    const unlockedBefore = boardData?.community.unlocked ?? [];
    try {
      const res = await api.submit({ date: submittedDate, placements });
      if (gen !== generation.current) return; // the player moved to another day while this was in flight
      setPreviousBest(day.playerBest);
      setResult(res);
      if (res.ok) {
        blip('submit');
        setShowResult(true);
        setPreviousUnlocked(unlockedBefore);
        setDay((d) => (d && d.date === submittedDate ? { ...d, playerBest: res.best, attemptsLeft: res.attemptsLeft, currentStreak: res.currentStreak, bestStreak: res.bestStreak } : d));
        void endJourney({ complete: true, score: res.score.total, win: res.score.fullKit > 0 });
        api.board(submittedDate).then((b) => { if (gen === generation.current) setBoardData(b); })
          .catch((e: unknown) => { console.warn('SproutGrid: park refresh failed', e); });
      } else {
        if (/closed/i.test(res.error)) setDayClosed(true);
        say(res.error);
        void endJourney({ complete: false });
      }
    } catch (e) {
      console.warn('SproutGrid: submit failed', e);
      if (gen === generation.current) say('Couldn’t reach the garden server — try again');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const officialBest = result?.ok ? result.best : day.playerBest;
  const triesLeft = result?.ok ? result.attemptsLeft : (result && !result.ok && result.attemptsLeft !== undefined ? result.attemptsLeft : day.attemptsLeft);
  const okResult = result?.ok ? result : null;
  const perfect = perfectScore(kit);
  const submitLabel = busy ? 'Checking…' : triesLeft <= 0 ? 'No tries left today' : !placements.length ? 'Plant something to submit'
    : placements.length < kit.pieces.length ? `Submit garden (${placements.length}/${kit.pieces.length} plants)` : 'Submit garden';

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
        <button className="ghost icon" onClick={() => setShowHowTo(true)} title="How to play" aria-label="How to play">?</button>
        <button className="ghost icon report-link" onClick={() => setShowReport(true)}>Report</button>
        {officialBest !== null && !showResult && <button className="ghost icon" onClick={() => setShowResult(true)}>Result</button>}
      </div>
    </header>

    <div className="today-rules" aria-label="Today’s bonuses">
      <span><i className="chip sun" /> <i className="chip water" /> +{POINTS.sun} per plant cell beside sun or water</span>
      <span className="companions"><i className="dot" style={{ background: PLANT_INFO[kit.companions[0]].color }} />{PLANT_INFO[kit.companions[0]].name} + <i className="dot" style={{ background: PLANT_INFO[kit.companions[1]].color }} />{PLANT_INFO[kit.companions[1]].name} +{POINTS.companion} per shared edge</span>
    </div>
    {dayClosed && <div className="day-banner" role="status"><span>🌱 A new garden is ready.</span><button onClick={() => { setDayClosed(false); setShowResult(false); setDate(utcDateString()); setReload((n) => n + 1); }}>Play today’s garden</button></div>}
    {toast && <div key={toast.id} className="toast" role="status" aria-live="polite">{toast.text}</div>}

    <div className="play-body">
      <Board kit={kit} grid={grid.grid} selected={selected} ghost={ghost} fresh={fresh} companions={companions}
        hover={hover} onHover={setHover} onTap={tapCell} onShortcut={onShortcut} />

      <div className="side">
        {/* Below the plot, so hiding it after the first plant never shifts the plot under the player's finger. */}
        {showTip && <p className="hint">Tip: pick a plant below, then tap a square on the plot — or drag and lift where the preview fits.</p>}
        <div className="controls">
          <button onClick={() => turn('rotate')} disabled={busy || !selected} aria-keyshortcuts="R">⟳ Rotate</button>
          <button onClick={() => turn('flip')} disabled={busy || !selected} aria-keyshortcuts="F">⇋ Flip</button>
          <button onClick={undo} disabled={busy || !history.length} aria-keyshortcuts="U">↶ Undo</button>
          <button onClick={clear} disabled={busy || !placements.length}>Clear</button>
        </div>
        <Tray pieces={kit.pieces} orient={orient} placedIds={placedIds} selected={selected} onSelect={setSelected} />
        <button className="submit" onClick={() => { void doSubmit(); }} disabled={busy || triesLeft <= 0 || !placements.length}>{submitLabel}</button>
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
      onCloseShareToast={say}
      onSubscribed={() => { setSubscribed(true); setDay((d) => (d ? { ...d, subscribed: true } : d)); }}
    />}
    {showHowTo && <HowToPlay onClose={() => setShowHowTo(false)} />}
    {showReport && <ReportModal api={api} date={day.date} onClose={() => setShowReport(false)} />}
  </div>;
}
