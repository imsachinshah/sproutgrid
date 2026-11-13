import { useEffect, useState } from 'react';
import { formatCountdown, msUntil } from '../shared/countdown';
import { parkDelta } from '../shared/park';
import { CONTRIBUTION_CAP, POINTS } from '../shared/rules';
import type { BoardResponse, Kit, ScoreBreakdown, SubmitResponse } from '../shared/types';
import type { GameApi } from './api';
import { ParkView } from './ParkView';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function ScoreTick({ value }: { value: number }) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  useEffect(() => {
    if (prefersReducedMotion()) { setShown(value); return; }
    let frame = 0;
    const start = performance.now();
    const from = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 650);
      setShown(Math.round(from + (value - from) * p));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <b>{shown}</b>;
}

export function ResultCard({ kit, date, cutoffUtc, result, previousBest, officialBest, board, triesLeft, shareText, api, subredditName, subscribed, currentStreak, bestStreak, previousUnlocked, onPlayAgain, onReport, onCloseShareToast, onSubscribed }: {
  kit: Kit; date: string; cutoffUtc: string;
  result: Extract<SubmitResponse, { ok: true }> | null;
  previousBest: number | null;
  officialBest: number;
  board: BoardResponse | null;
  triesLeft: number;
  shareText: string;
  api: GameApi;
  subredditName?: string;
  subscribed: boolean;
  currentStreak: number;
  bestStreak: number;
  previousUnlocked: string[];
  onPlayAgain: () => void;
  onReport: () => void;
  onCloseShareToast: (msg: string) => void;
  onSubscribed: () => void;
}) {
  const [now, setNow] = useState(Date.now());
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentMsg, setCommentMsg] = useState('');
  const [note, setNote] = useState('');
  const [subBusy, setSubBusy] = useState(false);
  const [subMsg, setSubMsg] = useState('');
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const score = result?.score;
  const added = result ? parkDelta(previousBest, result.score.total, result.improved) : 0;
  const justUnlocked = (board?.community.unlocked ?? result?.community.unlocked ?? []).filter((d) => !previousUnlocked.includes(d));
  const streak = result?.currentStreak ?? currentStreak;
  const best = result?.bestStreak ?? bestStreak;
  const subLabel = subredditName ? `Subscribe to r/${subredditName}` : 'Subscribe to this community';

  return <div className="modal result-modal" role="dialog" aria-labelledby="result-title">
    <div className="result-card">
      <h2 id="result-title">{result ? (result.improved ? 'New best garden!' : `Nice — your best is still ${result.best}`) : 'Today’s garden'}</h2>
      <p className="result-total">Official score <ScoreTick value={score?.total ?? officialBest} /></p>
      {score && <ul className="breakdown">
        <li>Plants {score.coveredCells} cells × {POINTS.cell} = {score.base}</li>
        <li>Sun +{score.sun}</li>
        <li>Water +{score.water}</li>
        <li>Companions +{score.companion}</li>
        <li>Full kit +{score.fullKit}</li>
        <li>Coverage {score.coveredCells} planted cells · {score.placedPieces}/6 plants</li>
      </ul>}
      {streak > 0 && <p className="streak-badge">🔥 {streak}-day streak{best > streak ? ` · best ${best}` : ''}</p>}
      {result && <p>{result.improved ? 'This is a new personal best.' : 'This submit did not beat your best.'}</p>}
      {result?.flair && <p className="flair-award">Garden flair: <b>{result.flair}</b></p>}
      {result && <p>Park contribution this submit: <b>{added}</b> pt{added === 1 ? '' : 's'} (cap {CONTRIBUTION_CAP} per gardener).</p>}
      {justUnlocked.length > 0 && <p className={`park-flourish ${prefersReducedMotion() ? '' : 'pop'}`}>🏵️ Unlocked {justUnlocked.join(', ')}!</p>}
      <p>{triesLeft} tr{triesLeft === 1 ? 'y' : 'ies'} left today · next garden in {formatCountdown(msUntil(cutoffUtc, now))}</p>

      {board && <section className="social"><h3>Community park</h3><ParkView kit={kit} board={board} justUnlocked={justUnlocked} /></section>}

      <div className="result-actions">
        {triesLeft > 0 && <button onClick={onPlayAgain}>Improve score</button>}
        <button className="ghost" onClick={async () => { await navigator.clipboard?.writeText(shareText).catch(() => {}); onCloseShareToast('Copied spoiler-free score'); }}>Copy spoiler-free share</button>
        <button className="ghost" onClick={() => { setCommentOpen(true); setCommentMsg(''); }}>Comment my score</button>
        {!subscribed && <button className="ghost" disabled={subBusy} onClick={async () => {
          setSubBusy(true);
          try {
            const r = await api.subscribe();
            if (r.ok) { onSubscribed(); setSubMsg(r.preview ? `Saved here. On Reddit this would subscribe you${r.subredditName ? ` to r/${r.subredditName}` : ''}.` : `Subscribed${r.subredditName ? ` to r/${r.subredditName}` : ''}!`); }
            else setSubMsg(r.error ?? 'Could not subscribe');
          } catch { setSubMsg('Could not subscribe'); }
          finally { setSubBusy(false); }
        }}>{subBusy ? 'Subscribing…' : subLabel}</button>}
        {subscribed && <p className="note">You’re subscribed{subredditName ? ` to r/${subredditName}` : ''}.</p>}
        {subMsg && <p className="note">{subMsg}</p>}
        <button className="ghost" onClick={onReport}>Report a problem</button>
      </div>

      {commentOpen && <div className="comment-confirm">
        <h3>Comment as you?</h3>
        <p>This will post the spoiler-free line below as <b>you</b>. Generic scores reply to today’s pinned thread when it exists. A custom note may be posted at the top of the post. This is optional — never required to play.</p>
        <blockquote>{shareText}</blockquote>
        <label className="note-label">Optional note <textarea rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="A short, spoiler-free thought (optional)" /></label>
        {commentMsg && <p className="note">{commentMsg}</p>}
        <div className="controls">
          <button className="ghost" onClick={() => setCommentOpen(false)}>Cancel</button>
          <button disabled={commentBusy} onClick={async () => {
            setCommentBusy(true);
            try {
              const r = await api.commentScore(date, shareText, note);
              setCommentMsg(r.ok ? (r.message ?? (r.posted ? 'Commented.' : 'Ready — on Reddit this would post as you.')) : (r.error ?? 'Could not comment'));
            } catch { setCommentMsg('Could not comment'); }
            finally { setCommentBusy(false); }
          }}>{commentBusy ? 'Sending…' : 'Yes, comment as me'}</button>
        </div>
      </div>}
    </div>
  </div>;
}

export function shareLine(date: string, score: ScoreBreakdown): string {
  return `🌱 Pocket Plot ${date} — I grew a ${score.total}-point garden (${score.placedPieces}/6 plants). Can you beat it?`;
}
