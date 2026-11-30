import { useEffect, useState } from 'react';
import type { GameApi } from './api';
import { Icon, Mark, shortDate } from './Icons';
import { KitPreview } from './KitPreview';
import { loadDayAndBoard } from './load';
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

  if (loadError) return <div className="splash loading"><p>Couldn’t load today’s garden ({loadError})</p><button onClick={() => setReload((n) => n + 1)}>Try again</button></div>;
  if (!day) return <div className="splash loading" role="status">Unpacking seeds…</div>;

  const perfect = perfectScore(day.kit);
  const played = day.playerBest !== null;
  const rating = played ? rateScore(day.kit, day.playerBest!) : null;
  const gap = played && perfect !== null ? Math.max(0, perfect - day.playerBest!) : null;
  const inProgress = !played && hasSavedProgress(day.date);
  const cta = played ? (day.attemptsLeft > 0 ? 'Improve my garden' : 'See my garden') : inProgress ? 'Continue my garden' : 'Play today’s garden';
  const sub = played && rating
    ? (gap === 0 ? 'You found today’s perfect garden' : `${rating.label}, ${gap} ${gap === 1 ? 'point' : 'points'} from perfect`)
    : 'Fit six plants into one small plot. Everyone gets the same plot today';
  const y = day.yesterday;

  return <div className="splash">
    <header className="sp-top">
      <span className="wordmark"><Mark />SproutGrid</span>
      <span className="sp-date">
        {api.canBrowseDays && <button className="quiet icon" onClick={() => setDate(shiftDate(date, -1))} aria-label="Previous day"><Icon name="left" /></button>}
        <span className="num" title={`${day.date} UTC`}>{shortDate(day.date)}</span>
        {api.canBrowseDays && <button className="quiet icon" onClick={() => setDate(shiftDate(date, 1))} aria-label="Next day"><Icon name="right" /></button>}
      </span>
    </header>
    <div className="sp-copy">
      <h1>{day.kit.name}</h1>
      <p className="sp-sub">{sub}</p>
    </div>
    <div className="sp-plot"><KitPreview kit={day.kit} /></div>
    <dl className="figures">
      <div><dt>Perfect</dt><dd className="num">{perfect ?? '?'}</dd></div>
      {played
        ? <div><dt>Your best</dt><dd className="num accent">{day.playerBest}</dd></div>
        : <div><dt>Gardeners</dt><dd className="num">{board ? board.community.contributors : ''}</dd></div>}
      {day.currentStreak > 0
        ? <div><dt>Streak</dt><dd className="num">{day.currentStreak} {day.currentStreak === 1 ? 'day' : 'days'}</dd></div>
        : <div><dt>Tries left</dt><dd className="num">{day.attemptsLeft}</dd></div>}
    </dl>
    <button className="primary play-cta" onClick={(e) => { void playTodaysGarden(e.nativeEvent); }}>{cta}</button>
    <footer className="sp-foot">
      <span className="recap">{y && y.topScore !== null ? <>Yesterday’s top <span className="num">{y.topScore}</span>{y.topPlayer ? <> by {y.topPlayer}</> : null}</> : 'New plot daily at 00:00 UTC'}</span>
      <button className="link report-link" onClick={() => setReport(true)}>Report a problem</button>
    </footer>
    {report && <ReportModal api={api} date={day.date} onClose={() => setReport(false)} />}
  </div>;
}
