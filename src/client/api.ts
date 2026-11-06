import type { BoardResponse, DayResponse, SubmitRequest, SubmitResponse } from '../shared/types';

export interface GameApi {
  /** Only the local preview honours `date`; the Devvit server always serves today (UTC). */
  day(date?: string): Promise<DayResponse>;
  submit(req: SubmitRequest): Promise<SubmitResponse>;
  board(date?: string): Promise<BoardResponse>;
  canBrowseDays: boolean;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`server returned ${res.status}`);
  return res.json() as Promise<T>;
}

export const httpApi: GameApi = {
  canBrowseDays: false,
  day: async () => getJson<DayResponse>('/api/day'),
  submit: async (req) => {
    const res = await fetch('/api/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req) });
    const body = await res.json().catch(() => null) as SubmitResponse | null;
    // 401/429/400 carry a JSON {ok:false,error}; anything unreadable becomes a friendly error.
    return body && typeof body === 'object' && 'ok' in body ? body : { ok: false, error: `Server error (${res.status})` };
  },
  board: async () => getJson<BoardResponse>('/api/board'),
};
