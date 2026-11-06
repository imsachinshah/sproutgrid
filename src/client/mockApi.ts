// Local preview "server": the same core functions the Devvit server uses, over an in-memory store.
import { board, getDay, submit, type Player } from '../server/core';
import { MemoryStore } from '../server/store';
import { utcDateString } from '../shared/daily';
import { solveKit } from '../shared/game';
import { kitForDate } from '../shared/daily';
import type { GameApi } from './api';

const store = new MemoryStore();
function me(): Player {
  let id = localStorage.getItem('pp:mockPlayer');
  if (!id) { id = 'local-' + Math.random().toString(36).slice(2, 8); localStorage.setItem('pp:mockPlayer', id); }
  return { id, name: 'you' };
}
const seeded = new Set<string>();
async function seedNeighbours(date: string) {
  if (seeded.has(date)) return; seeded.add(date);
  const sol = solveKit(kitForDate(date));
  const names = ['mossy_mara', 'fernando', 'petal_pusher', 'quiet_gardener'];
  for (let i = 0; i < names.length; i++) {
    const layout = sol ? sol.slice(0, 6 - (i % 3)) : [];
    await submit(store, { id: 'bot-' + i, name: names[i]! }, { date, placements: layout }, date, true);
  }
}
export const mockApi: GameApi = {
  canBrowseDays: true,
  day: async (date = utcDateString()) => { await seedNeighbours(date); return getDay(store, me(), date); },
  submit: async (req) => {
    try { return await submit(store, me(), JSON.parse(JSON.stringify(req)), utcDateString(), true); }
    catch (e) { return { ok: false, error: (e as Error).message }; }
  },
  board: async (date = utcDateString()) => board(store, me(), date),
};
