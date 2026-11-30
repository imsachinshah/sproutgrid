import { useEffect, useState } from 'react';
import { formatCountdown, msUntil } from '../shared/countdown';
import { parkDelta } from '../shared/park';
import { perfectScore, rateScore } from '../shared/perfect';
import type { BoardResponse, Kit, SubmitResponse } from '../shared/types';
import type { GameApi } from './api';
import { Icon } from './Icons';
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

/** Ticking countdown in its own component, so the 1s timer re-renders one text node, not the whole card and park. */
function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return <>{formatCountdown(msUntil(until, now))}</>;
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
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentMsg, setCommentMsg] = useState('');
  const [note, setNote] = useState('');
  const [subBusy, setSubBusy] = useState(false);
  const [subMsg, setSubMsg] = useState('');
  const [shareMsg, setShareMsg] = useState('');
  const [shareShown, setShareShown] = useState(false);
  const [commentDone, setCommentDone] = useState(false);
  const score = result?.score;
  const added = result ? parkDelta(previousBest, result.score.total, result.improved) : 0;
  const justUnlocked = (board?.community.unlocked ?? result?.community.unlocked ?? []).filter((d) => !previousUnlocked.includes(d));
  const streak = result?.currentStreak ?? currentStreak;
  const best = result?.bestStreak ?? bestStreak;
  const subLabel = subredditName ? `Subscribe to r/${subredditName}` : 'Subscribe to this community';

  const total = score?.total ?? officialBest;
  const rating = rateScore(kit, total);
  const perfect = perfectScore(kit);
  const gap = perfect === null ? null : Math.max(0, perfect - total);
  const copy = async () => {
    const ok = await copyText(shareText);
    setShareMsg(ok ? 'Copied. Paste it anywhere, it has no layout spoilers' : 'Couldn’t copy here. Select the line below to copy it.');
    setShareShown(!ok);
  };

  return <div className="modal result-modal" role="dialog" aria-modal="true" aria-labelledby="result-title" onClick={(e) => { if (e.target === e.currentTarget) onPlayAgain(); }}>
    <div className="result-card">
      <button className="quiet icon close-x" onClick={onPlayAgain} aria-label="Close result"><Icon name="close" /></button>
      <h2 id="result-title">{result ? (result.improved ? 'New best garden' : `Your best is still ${result.best}`) : 'Today’s garden'}</h2>
      <div className={`result-hero tier-${rating.tier}`}>
        <p className="hero-score" aria-label={`Score ${total}${perfect !== null ? ` of ${perfect}` : ''}`}><ScoreTick value={total} />{perfect !== null && <small>/ {perfect}</small>}</p>
        <div>
          <p className="rating">{rating.label}</p>
          {gap !== null && <p className="to-perfect">{gap === 0 ? 'Today’s perfect garden' : `${gap} ${gap === 1 ? 'point' : 'points'} from perfect`}</p>}
        </div>
      </div>
      {score && <ul className="breakdown" aria-label="Score breakdown">
        <li><span>Plants</span><b>{score.base}</b></li>
        <li><span>Sun</span><b>+{score.sun}</b></li>
        <li><span>Water</span><b>+{score.water}</b></li>
        <li><span>Pairs</span><b>+{score.companion}</b></li>
        <li><span>Full kit</span><b>+{score.fullKit}</b></li>
      </ul>}
      <p className="result-facts">
        {score && <span><span className="num">{score.placedPieces}</span> of {kit.pieces.length} plants</span>}
        {streak > 0 && <span className="streak-badge"><span className="num">{streak}</span>-day streak{best > streak ? <>, best <span className="num">{best}</span></> : null}</span>}
        {result?.flair && <span className="flair-award">Flair: {result.flair}</span>}
        {result && added > 0 && <span>+<span className="num">{added}</span> to the park</span>}
      </p>
      {justUnlocked.length > 0 && <p className={`park-flourish ${prefersReducedMotion() ? '' : 'pop'}`}>Unlocked in the park: {justUnlocked.join(', ')}</p>}
      <p className="result-facts"><span>{triesLeft} {triesLeft === 1 ? 'try' : 'tries'} left today</span><span>Next garden in <span className="num"><Countdown until={cutoffUtc} /></span></span></p>

      <div className="result-actions">
        {triesLeft > 0 ? <button className="primary" onClick={onPlayAgain}>{gap === 0 ? 'Back to my garden' : 'Improve score'}</button>
          : <p className="note">That was your last try today. A new garden opens at 00:00 UTC</p>}
        <div className="action-row">
          <button onClick={() => { void copy(); }}>Copy score</button>
          <button onClick={() => { setCommentOpen(true); setCommentMsg(''); }}>Comment score</button>
        </div>
        {shareMsg && <p className="note" role="status">{shareMsg}</p>}
        {shareShown && <blockquote className="share-text">{shareText}</blockquote>}
        {commentOpen && <div className="comment-confirm">
          <h3>Comment as you?</h3>
          <p>This posts the spoiler-free line below as you, as a reply to today’s pinned score thread when it exists. It is optional and never required to play.</p>
          <blockquote>{shareText}</blockquote>
          <label className="note-label">Note, optional<textarea rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="A short, spoiler-free thought" /></label>
          {commentMsg && <p className="note" role="status">{commentMsg}</p>}
          <div className="actions">
            <button className="quiet" onClick={() => setCommentOpen(false)}>{commentDone ? 'Close' : 'Cancel'}</button>
            {!commentDone && <button className="primary" disabled={commentBusy} onClick={async () => {
              setCommentBusy(true);
              try {
                const r = await api.commentScore(date, shareText, note);
                setCommentMsg(r.ok ? (r.message ?? (r.posted ? 'Commented' : 'Ready. On Reddit this would post as you')) : (r.error ?? 'Could not comment'));
                if (r.ok) setCommentDone(true);
              } catch (e) { console.warn('SproutGrid: comment failed', e); setCommentMsg('Could not comment'); }
              finally { setCommentBusy(false); }
            }}>{commentBusy ? 'Sending…' : 'Comment as me'}</button>}
          </div>
        </div>}
        {!subscribed && <button className="quiet" disabled={subBusy} onClick={async () => {
          setSubBusy(true);
          try {
            const r = await api.subscribe();
            if (r.ok) { onSubscribed(); setSubMsg(r.preview ? `Subscribed here. On Reddit this joins${r.subredditName ? ` r/${r.subredditName}` : ' the community'} so tomorrow’s garden shows up in your feed.` : `Subscribed${r.subredditName ? ` to r/${r.subredditName}` : ''}. Tomorrow’s garden will show up in your feed.`); }
            else setSubMsg(r.error ?? 'Could not subscribe');
          } catch (e) { console.warn('SproutGrid: subscribe failed', e); setSubMsg('Could not subscribe'); }
          finally { setSubBusy(false); }
        }}>{subBusy ? 'Subscribing…' : subLabel}</button>}
        {subMsg ? <p className="note" role="status">{subMsg}</p> : subscribed && <p className="note">You’re subscribed{subredditName ? ` to r/${subredditName}` : ''}</p>}
      </div>

      {board && <section className="social"><h3>Community park</h3><ParkView kit={kit} board={board} justUnlocked={justUnlocked} /></section>}
      <button className="link link-button" onClick={onReport}>Report a problem</button>
    </div>
  </div>;
}

/** Copy text; falls back to a hidden textarea where the async clipboard is missing or blocked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand?.('copy') ?? false;
    ta.remove();
    return ok;
  } catch { return false; }
}

export function shareLine(kit: Kit, date: string, total: number, placed?: number): string {
  const perfect = perfectScore(kit);
  const r = rateScore(kit, total);
  const plants = placed !== undefined && placed < kit.pieces.length ? ` (${placed}/${kit.pieces.length} plants)` : '';
  return `SproutGrid ${date}: ${total}${perfect !== null ? `/${perfect}` : ' pts'}${plants}, ${r.label}. Can you grow a perfect garden?`;
}
