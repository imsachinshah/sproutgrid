import { useEffect, useState } from 'react';
import type { GameApi } from './api';
import { KitPreview } from './KitPreview';
import { loadDayAndBoard } from './load';
import { ParkBar } from './ParkBar';
import { playTodaysGarden, preloadExpandedMode } from './play';
import { ReportModal } from './ReportModal';
import { DATE_KEY, hasSavedProgress, initialDate, safeStorageSet } from './storage';
import { shiftDate, utcDateString } from '../shared/daily';
import { perfectScore, rateScore } from '../shared/perfect';
import type { BoardResponse, DayResponse } from '../shared/types';

export function Splash({ api }: { api: GameApi }) {
  const [date, setDateState] = useState(() => initialDate(api.canBrowseDays, utcDateString()));
  const setDate = (d: string) => { setDateState(d); if (api.canBrowseDays) safeStorageSet(DATE_KEY, d); };
  const [day, setDay] = useState<DayResponse | null>(null);
  const [board, setBoard] = useState<BoardResponse | null>(null);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [report, setReport] = useState(false);

  // Warm the expanded-mode module after first paint so the Play tap opens the game without a network wait.
  useEffect(() => { preloadExpandedMode(); }, []);
  useEffect(() => {
    let live = true;
    setLoadError('');
    setBoard(null);
    loadDayAndBoard(api, date, () => live, setDay, setBoard).catch((e: unknown) => {
      if (live) setLoadError(e instanceof Error ? e.message : String(e));
    });
    return () => { live = false; };
  }, [api, date, reload]);

  if (loadError) return <div className="splash loading"><p>Couldn’t load today’s garden ({loadError}).</p><button onClick={() => setReload((n) => n + 1)}>Try again</button></div>;
  if (!day) return <div className="splash loading" role="status">Unpacking seeds…</div>;
  const perfect = perfectScore(day.kit);
  const rating = day.playerBest !== null ? rateScore(day.kit, day.playerBest) : null;

  return <div className="splash">
    <header>
      <h1>SproutGrid</h1>
      <p className="tag">Make a clever little garden in about 90 seconds.</p>
      <div className="dayrow">
        {api.canBrowseDays && <button className="ghost icon" onClick={() => setDate(shiftDate(date, -1))} aria-label="previous day">‹</button>}
        <span>{day.date} (UTC)</span>
        {api.canBrowseDays && <button className="ghost icon" onClick={() => setDate(shiftDate(date, 1))} aria-label="next day">›</button>}
      </div>
      <p className="kit-name"><b>{day.kit.name}</b>{perfect !== null ? <> · perfect {perfect}</> : null}{day.currentStreak > 0 ? <> · 🔥 {day.currentStreak}-day streak</> : null}</p>
    </header>
    <KitPreview kit={day.kit} />
    {board && <ParkBar board={board} />}
    {day.yesterday && (day.yesterday.topScore !== null || day.yesterday.parkTotal > 0) && (
      <p className="recap">{day.yesterday.topScore !== null
        ? <>Yesterday: <b>{day.yesterday.topScore}</b> pts{day.yesterday.topPlayer ? <> by {day.yesterday.topPlayer}</> : null}{day.yesterday.parkTotal ? <> · park {day.yesterday.parkTotal}</> : null}</>
        : <>Yesterday’s park: {day.yesterday.parkTotal} pts</>}
      </p>
    )}
    <p className="status">
      {rating && day.playerBest !== null ? <>Your best: <b>{day.playerBest}</b> {rating.emoji} {rating.label} · {day.attemptsLeft} tries left</>
        : hasSavedProgress(day.date) ? <>Garden in progress · {day.attemptsLeft} tries today</>
        : <>{day.attemptsLeft} tries today</>}
    </p>
    <button className="submit play-cta" onClick={(e) => { void playTodaysGarden(e.nativeEvent); }}>{day.playerBest !== null ? (day.attemptsLeft > 0 ? 'Improve my garden' : 'See my garden') : 'Play today’s garden'}</button>
    <button className="ghost report-link" onClick={() => setReport(true)}>Report a problem</button>
    {report && <ReportModal api={api} date={day.date} onClose={() => setReport(false)} />}
  </div>;
}
