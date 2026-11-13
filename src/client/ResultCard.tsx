import { useEffect, useState } from 'react';
import { formatCountdown, msUntil } from '../shared/countdown';
import { parkDelta } from '../shared/park';
import { CONTRIBUTION_CAP, POINTS } from '../shared/rules';
import type { BoardResponse, Kit, ScoreBreakdown, SubmitResponse } from '../shared/types';
import type { GameApi } from './api';
import { ParkView } from './ParkView';

export function ResultCard({ kit, date, cutoffUtc, result, previousBest, officialBest, board, triesLeft, shareText, api, onPlayAgain, onReport, onCloseShareToast }: {
  kit: Kit; date: string; cutoffUtc: string;
  result: Extract<SubmitResponse, { ok: true }> | null;
  previousBest: number | null;
  officialBest: number;
  board: BoardResponse | null;
  triesLeft: number;
  shareText: string;
  api: GameApi;
  onPlayAgain: () => void;
  onReport: () => void;
  onCloseShareToast: (msg: string) => void;
}) {
  const [now, setNow] = useState(Date.now());
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentMsg, setCommentMsg] = useState('');
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const score = result?.score;
  const added = result ? parkDelta(previousBest, result.score.total, result.improved) : 0;
  return <div className="modal result-modal" role="dialog" aria-labelledby="result-title">
    <div className="result-card">
      <h2 id="result-title">{result ? (result.improved ? 'New best garden!' : `Nice — your best is still ${result.best}`) : 'Today’s garden'}</h2>
      <p className="result-total">Official score <b>{score?.total ?? officialBest}</b></p>
      {score && <ul className="breakdown">
        <li>Plants {score.coveredCells} cells × {POINTS.cell} = {score.base}</li>
        <li>Sun +{score.sun}</li>
        <li>Water +{score.water}</li>
        <li>Companions +{score.companion}</li>
        <li>Full kit +{score.fullKit}</li>
        <li>Coverage {score.coveredCells} planted cells · {score.placedPieces}/6 plants</li>
      </ul>}
      {result && <p>{result.improved ? 'This is a new personal best.' : 'This submit did not beat your best.'}</p>}
      {result && <p>Park contribution this submit: <b>{added}</b> pt{added === 1 ? '' : 's'} (cap {CONTRIBUTION_CAP} per gardener).</p>}
      <p>{triesLeft} tr{triesLeft === 1 ? 'y' : 'ies'} left today · next garden in {formatCountdown(msUntil(cutoffUtc, now))}</p>

      {board && <section className="social"><h3>Community park</h3><ParkView kit={kit} board={board} /></section>}

      <div className="result-actions">
        {triesLeft > 0 && <button onClick={onPlayAgain}>Improve score</button>}
        <button className="ghost" onClick={async () => { await navigator.clipboard?.writeText(shareText).catch(() => {}); onCloseShareToast('Copied spoiler-free score'); }}>Copy spoiler-free share</button>
        <button className="ghost" onClick={() => { setCommentOpen(true); setCommentMsg(''); }}>Comment my score</button>
        <button className="ghost" onClick={onReport}>Report a problem</button>
      </div>

      {commentOpen && <div className="comment-confirm">
        <h3>Comment as you?</h3>
        <p>This will post the spoiler-free line below as <b>you</b>, as a reply to today’s pinned comment. It is optional and never required to play. Commenting goes live once the game is uploaded to Reddit.</p>
        <blockquote>{shareText}</blockquote>
        {commentMsg && <p className="note">{commentMsg}</p>}
        <div className="controls">
          <button className="ghost" onClick={() => setCommentOpen(false)}>Cancel</button>
          <button disabled={commentBusy} onClick={async () => {
            setCommentBusy(true);
            try {
              const r = await api.commentScore(date, shareText);
              setCommentMsg(r.ok ? 'Commented.' : (r.error ?? 'Could not comment'));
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
