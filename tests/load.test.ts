import { describe, expect, it } from 'vitest';
import { loadDayAndBoard } from '../src/client/load';
import type { GameApi } from '../src/client/api';

const fakeApi = (boardImpl: () => Promise<any>) => {
  const calls: string[] = [];
  const api: GameApi = { canBrowseDays: true,
    day: async (d) => { calls.push('day:' + d); return { date: d } as any; },
    board: async (d) => { calls.push('board:' + d); return boardImpl(); },
    submit: async () => ({ ok: false, error: 'x' }),
    report: async () => ({ ok: true }),
    commentScore: async () => ({ ok: false, error: 'x' }),
    subscribe: async () => ({ ok: true, subscribed: true }) };
  return { api, calls };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('loadDayAndBoard', () => {
  it('fetches board data on day load, after the day is shown', async () => {
    const { api, calls } = fakeApi(async () => ({ top: [], community: { total: 5 } }));
    const seen: string[] = [];
    await loadDayAndBoard(api, '2026-11-06', () => true, () => seen.push('day'), (b) => seen.push('board:' + b.community.total));
    await tick();
    expect(calls).toEqual(['day:2026-11-06', 'board:2026-11-06']);
    expect(seen).toEqual(['day', 'board:5']);
  });
  it('board failure does not fail the day load', async () => {
    const { api } = fakeApi(async () => { throw new Error('down'); });
    const seen: string[] = [];
    await expect(loadDayAndBoard(api, '2026-11-06', () => true, () => seen.push('day'), () => seen.push('board'))).resolves.toBeUndefined();
    await tick();
    expect(seen).toEqual(['day']);
  });
  it('ignores stale responses after the day changes', async () => {
    const { api } = fakeApi(async () => ({}));
    const seen: string[] = [];
    let live = true;
    const p = loadDayAndBoard(api, '2026-11-06', () => live, () => { seen.push('day'); live = false; }, () => seen.push('board'));
    await p; await tick();
    expect(seen).toEqual(['day']);
  });
});
