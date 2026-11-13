import { useEffect, useState } from 'react';
import { formatCountdown, msUntil } from '../shared/countdown';
import { parkDelta } from '../shared/park';
import { perfectScore, rateScore } from '../shared/perfect';
import type { BoardResponse, Kit, SubmitResponse } from '../shared/types';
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
    setShareMsg(ok ? 'Copied — paste it anywhere. No layout spoilers.' : 'Couldn’t copy here. Select the line below to copy it.');
    setShareShown(!ok);
  };

  return <div className="modal result-modal" role="dialog" aria-modal="true" aria-labelledby="result-title" onClick={(e) => { if (e.target === e.currentTarget) onPlayAgain(); }}>
    <div className="result-card">
      <button className="ghost icon close-x" onClick={onPlayAgain} aria-label="Close result">✕</button>
      <h2 id="result-title">{result ? (result.improved ? 'New best garden!' : `Nice — your best is still ${result.best}`) : 'Today’s garden'}</h2>
      <div className={`result-hero tier-${rating.tier}`}>
        <p className="hero-score" aria-label={`Score ${total}${perfect !== null ? ` of ${perfect}` : ''}`}><ScoreTick value={total} />{perfect !== null && <small>/ {perfect}</small>}</p>
        <p className="rating">{rating.emoji} {rating.label}</p>
        {gap !== null && <p className="to-perfect">{gap === 0 ? 'You found today’s perfect garden!' : `${gap} pt${gap === 1 ? '' : 's'} from a perfect garden`}</p>}
      </div>
      {score && <ul className="breakdown" aria-label="Score breakdown">
        <li><span>Plants</span><b>{score.base}</b></li>
        <li><span>Sun</span><b>+{score.sun}</b></li>
        <li><span>Water</span><b>+{score.water}</b></li>
        <li><span>Companions</span><b>+{score.companion}</b></li>
        <li><span>Full kit</span><b>+{score.fullKit}</b></li>
      </ul>}
      {score && <p className="note coverage">{score.coveredCells} planted cells · {score.placedPieces}/{kit.pieces.length} plants</p>}
      <div className="result-status">
        {streak > 0 && <span className="streak-badge">🔥 {streak}-day streak{best > streak ? ` · best ${best}` : ''}</span>}
        {result?.flair && <span className="flair-award">Flair: <b>{result.flair}</b></span>}
        {result && added > 0 && <span>+{added} to the park</span>}
      </div>
      {justUnlocked.length > 0 && <p className={`park-flourish ${prefersReducedMotion() ? '' : 'pop'}`}>🏵️ Unlocked {justUnlocked.join(', ')}!</p>}
      <p className="note">{triesLeft} tr{triesLeft === 1 ? 'y' : 'ies'} left today · next garden in <Countdown until={cutoffUtc} /></p>

      <div className="result-actions">
        {triesLeft > 0 ? <button onClick={onPlayAgain}>{gap === 0 ? 'Back to my garden' : 'Improve score'}</button>
          : <p className="note">That’s all your tries for today — see you tomorrow!</p>}
        <div className="action-row">
          <button className="ghost" onClick={() => { void copy(); }}>Copy score</button>
          <button className="ghost" onClick={() => { setCommentOpen(true); setCommentMsg(''); }}>Comment score</button>
        </div>
        {shareMsg && <p className="note" role="status">{shareMsg}</p>}
        {shareShown && <blockquote className="share-text">{shareText}</blockquote>}
        {commentOpen && <div className="comment-confirm">
          <h3>Comment as you?</h3>
          <p>This posts the spoiler-free line below as <b>you</b>, as a reply to today’s pinned score thread when it exists. Optional — never required to play.</p>
          <blockquote>{shareText}</blockquote>
          <label className="note-label">Optional note <textarea rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="A short, spoiler-free thought (optional)" /></label>
          {commentMsg && <p className="note" role="status">{commentMsg}</p>}
          <div className="controls">
            <button className="ghost" onClick={() => setCommentOpen(false)}>{commentDone ? 'Close' : 'Cancel'}</button>
            {!commentDone && <button disabled={commentBusy} onClick={async () => {
              setCommentBusy(true);
              try {
                const r = await api.commentScore(date, shareText, note);
                setCommentMsg(r.ok ? (r.message ?? (r.posted ? 'Commented.' : 'Ready — on Reddit this would post as you.')) : (r.error ?? 'Could not comment'));
                if (r.ok) setCommentDone(true);
              } catch (e) { console.warn('SproutGrid: comment failed', e); setCommentMsg('Could not comment'); }
              finally { setCommentBusy(false); }
            }}>{commentBusy ? 'Sending…' : 'Yes, comment as me'}</button>}
          </div>
        </div>}
        {!subscribed && <button className="ghost" disabled={subBusy} onClick={async () => {
          setSubBusy(true);
          try {
            const r = await api.subscribe();
            if (r.ok) { onSubscribed(); setSubMsg(r.preview ? `Subscribed here. On Reddit this joins${r.subredditName ? ` r/${r.subredditName}` : ' the community'} so tomorrow’s garden shows up in your feed.` : `Subscribed${r.subredditName ? ` to r/${r.subredditName}` : ''}! Tomorrow’s garden will show up in your feed.`); }
            else setSubMsg(r.error ?? 'Could not subscribe');
          } catch (e) { console.warn('SproutGrid: subscribe failed', e); setSubMsg('Could not subscribe'); }
          finally { setSubBusy(false); }
        }}>{subBusy ? 'Subscribing…' : subLabel}</button>}
        {subMsg ? <p className="note" role="status">{subMsg}</p> : subscribed && <p className="note">You’re subscribed{subredditName ? ` to r/${subredditName}` : ''}.</p>}
      </div>

      {board && <section className="social"><h3>Community park</h3><ParkView kit={kit} board={board} justUnlocked={justUnlocked} /></section>}
      <button className="link-button" onClick={onReport}>Report a problem</button>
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
  return `🌱 SproutGrid ${date} — ${total}${perfect !== null ? `/${perfect}` : ' pts'}${plants} ${r.emoji} ${r.label}. Can you grow a perfect garden?`;
}
