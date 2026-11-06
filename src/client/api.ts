import type { BoardResponse, DayResponse, SubmitRequest, SubmitResponse } from '../shared/types';

export interface GameApi {
  /** Only the local preview honours `date`; the Devvit server always serves today (UTC). */
  day(date?: string): Promise<DayResponse>;
  submit(req: SubmitRequest): Promise<SubmitResponse>;
  board(date?: string): Promise<BoardResponse>;
  canBrowseDays: boolean;
}

export const httpApi: GameApi = {
  canBrowseDays: false,
  day: async () => (await fetch('/api/day')).json(),
  submit: async (req) => (await fetch('/api/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req) })).json(),
  board: async () => (await fetch('/api/board')).json(),
};
