import { useEffect, useState } from 'react';
import type { GameApi } from './api';

export function ReportModal({ api, date, onClose }: { api: GameApi; date: string; onClose: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const send = async () => {
    setBusy(true); setError('');
    try {
      const r = await api.report(date, note);
      if (r.ok) setDone('Thanks — we’ve recorded your note.');
      else setError(r.error ?? 'Could not send that note');
    } catch (e) { console.warn('SproutGrid: report failed', e); setError('Could not send that note'); }
    finally { setBusy(false); }
  };
  return <div className="modal" role="dialog" aria-modal="true" aria-labelledby="report-title">
    <div>
      <h3 id="report-title">Report a problem</h3>
      {done ? <p>{done}</p> : <>
        <p>Tell us what went wrong. This stays inside SproutGrid — it is optional and never required to play. You can also message the moderators of this community on Reddit.</p>
        <textarea autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={4} placeholder="Short description of the problem" />
        {error && <p className="note">{error}</p>}
      </>}
      <div className="controls">
        <button className="ghost" onClick={onClose}>{done ? 'Close' : 'Cancel'}</button>
        {!done && <button onClick={send} disabled={busy || !note.trim()}>{busy ? 'Sending…' : 'Send note'}</button>}
      </div>
    </div>
  </div>;
}
