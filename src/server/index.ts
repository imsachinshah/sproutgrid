// Devvit Web server entry (bundled to CommonJS at dist/server/index.js).
import express from 'express';
import { context, createServer, getServerPort, reddit, redis } from '@devvit/web/server';
import { utcDateString } from '../shared/daily';
import { board, getDay, submit, type Player } from './core';
import type { Store } from './store';

const redisStore: Store = {
  get: async (key) => (await redis.get(key)) ?? undefined,
  set: async (key, value, opts) => {
    if (opts?.nx) { const res = await redis.set(key, value, { nx: true, expiration: opts.expiration }); return !!res; }
    await redis.set(key, value, opts?.expiration ? { expiration: opts.expiration } : undefined); return true;
  },
  del: async (key) => { await redis.del(key); },
  incrBy: (key, by) => redis.incrBy(key, by),
  zAdd: async (key, member, score) => { await redis.zAdd(key, { member, score }); },
  zTop: async (key, count) => redis.zRange(key, 0, count - 1, { by: 'rank', reverse: true }),
};

/** Identity always comes from trusted Devvit context, never the request body. */
async function currentPlayer(): Promise<Player | null> {
  const id = context.userId;
  if (!id) return null;
  const name = (await reddit.getCurrentUsername()) ?? 'gardener';
  return { id, name };
}

const app = express();
app.use(express.json({ limit: '16kb' }));
const router = express.Router();

router.get('/api/day', async (_req, res) => {
  const p = (await currentPlayer()) ?? { id: 'anon', name: 'guest' };
  res.json(await getDay(redisStore, p, utcDateString()));
});
router.post('/api/submit', async (req, res) => {
  const p = await currentPlayer();
  if (!p) { res.status(401).json({ ok: false, error: 'log in to submit' }); return; }
  try { res.json(await submit(redisStore, p, req.body, utcDateString())); }
  catch (e) { res.status(429).json({ ok: false, error: String((e as Error).message) }); }
});
router.get('/api/board', async (_req, res) => {
  const p = (await currentPlayer()) ?? { id: 'anon', name: 'guest' };
  res.json(await board(redisStore, p, utcDateString()));
});

app.use(router);
const server = createServer(app);
server.on('error', (err) => console.error(`server error; ${err.stack}`));
server.listen(getServerPort());
