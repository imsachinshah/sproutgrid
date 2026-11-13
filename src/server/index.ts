// Devvit Web server entry (bundled to CommonJS at dist/server/index.js).
import { context, createServer, getServerPort, reddit, redis } from '@devvit/web/server';
import { utcDateString } from '../shared/daily';
import { POST_STYLES } from '../shared/postStyles';
import type { Player } from './core';
import { createApp } from './app';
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
  expire: (key, seconds) => redis.expire(key, seconds),
};

/** Identity always comes from trusted Devvit context, never the request body. */
async function currentPlayer(): Promise<Player | null> {
  const id = context.userId;
  if (!id) return null;
  const name = (await reddit.getCurrentUsername()) ?? 'gardener';
  return { id, name };
}

const app = createApp({
  store: redisStore, currentPlayer, today: () => utcDateString(),
  createPost: async (title) => {
    const subredditName = context.subredditName;
    if (!subredditName) throw new Error('no subreddit in context');
    const post = await reddit.submitCustomPost({
      subredditName, title, entry: 'default',
      textFallback: { text: 'Pocket Plot is a daily garden puzzle. Open this post in the Reddit app or on the web to play.' },
      styles: { ...POST_STYLES },
    });
    return { id: post.id, url: post.url };
  },
});
const server = createServer(app);
server.on('error', (err) => console.error(`server error; ${err.stack}`));
server.listen(getServerPort());
