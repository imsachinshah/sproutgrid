// Local preview "server": the same core functions the Devvit server uses, over an in-memory store
// that is snapshotted to localStorage so a refresh keeps bests, tries, park progress and top layouts.
import { board, getDay, submit, type Player } from '../server/core';
import { subscribedKey } from '../server/keys';
import { DAY_TTL_SECONDS, saveReport } from '../server/retention';
import { MemoryStore } from '../server/store';
import { kitForDate, utcDateString } from '../shared/daily';
import { solveKit } from '../shared/game';
import type { GameApi } from './api';
import { safeStorageGet, safeStorageSet } from './storage';

const STORE_KEY = 'pp:mockStore';
const store = MemoryStore.restore(safeStorageGet(STORE_KEY));
const persist = () => safeStorageSet(STORE_KEY, store.snapshot());

function me(): Player {
  let id = safeStorageGet('pp:mockPlayer');
  if (!id) { id = 'local-' + Math.random().toString(36).slice(2, 8); safeStorageSet('pp:mockPlayer', id); }
  return { id, name: 'you' };
}
async function seedNeighbours(date: string) {
  if (await store.get(`pp:${date}:best:bot-0`)) return;
  const sol = solveKit(kitForDate(date));
  const names = ['mossy_mara', 'fernando', 'petal_pusher', 'quiet_gardener'];
  for (let i = 0; i < names.length; i++) {
    const layout = sol ? sol.slice(0, 6 - (i % 3)) : [];
    if (layout.length) await submit(store, { id: 'bot-' + i, name: names[i]! }, { date, placements: layout }, date, true);
  }
}
export const mockApi: GameApi = {
  canBrowseDays: true,
  day: async (date = utcDateString()) => { await seedNeighbours(date); const d = await getDay(store, me(), date); persist(); return d; },
  submit: async (req) => {
    try { return await submit(store, me(), JSON.parse(JSON.stringify(req)), utcDateString(), true); }
    catch (e) { return { ok: false, error: (e as Error).message }; }
    finally { persist(); }
  },
  board: async (date = utcDateString()) => board(store, me(), date),
  report: async (date, note) => { const r = await saveReport(store, { date, userId: me().id, note }); persist(); return r; },
  commentScore: async (_date, _text, _note) => ({
    ok: true, posted: false,
    message: 'On Reddit this would post as you, as a reply to today’s pinned score thread. In the local preview it is not sent.',
  }),
  subscribe: async () => {
    await store.set(subscribedKey(me().id), '1');
    await store.expire(subscribedKey(me().id), DAY_TTL_SECONDS);
    persist();
    return { ok: true, subscribed: true, preview: true };
  },
};
