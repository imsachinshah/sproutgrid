import type { BoardResponse, DayResponse, SubmitRequest, SubmitResponse } from '../shared/types';

export interface CommentResult { ok: boolean; posted?: boolean; id?: string; message?: string; error?: string }
export interface SubscribeResult { ok: boolean; subscribed?: boolean; subredditName?: string; preview?: boolean; error?: string }

export interface GameApi {
  /** Only the local preview honours `date`; the Devvit server always serves today (UTC). */
  day(date?: string): Promise<DayResponse>;
  submit(req: SubmitRequest): Promise<SubmitResponse>;
  board(date?: string): Promise<BoardResponse>;
  report(date: string, note: string): Promise<{ ok: boolean; error?: string }>;
  commentScore(date: string, text: string, note?: string): Promise<CommentResult>;
  subscribe(): Promise<SubscribeResult>;
  canBrowseDays: boolean;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`server returned ${res.status}`);
  return res.json() as Promise<T>;
}

async function postJson<T extends { ok: boolean }>(url: string, body: unknown, fallback: string): Promise<T | { ok: false; error: string }> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null) as T | null;
  return json && typeof json === 'object' && 'ok' in json ? json : { ok: false, error: `${fallback} (${res.status})` };
}

export const httpApi: GameApi = {
  canBrowseDays: false,
  day: async () => getJson<DayResponse>('/api/day'),
  submit: async (req) => postJson<SubmitResponse>('/api/submit', req, 'Server error'),
  board: async () => getJson<BoardResponse>('/api/board'),
  report: (date, note) => postJson('/api/report', { date, note }, 'Could not send report'),
  commentScore: (date, text, note) => postJson('/api/comment', { date, text, note }, 'Could not comment'),
  subscribe: () => postJson('/api/subscribe', {}, 'Could not subscribe'),
};
