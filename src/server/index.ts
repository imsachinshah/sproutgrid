// Devvit Web server entry (bundled to CommonJS at dist/server/index.js).
import { createTelemetryRouter } from '@devvit/analytics/server/reddit';
import { context, createServer, getServerPort, reddit, redis } from '@devvit/web/server';
import type { T1, T3 } from '@devvit/shared-types/tid.js';
import { utcDateString } from '../shared/daily';
import { POST_STYLES } from '../shared/postStyles';
import { STICKY_COMMENT_TEXT, createApp, type CreatedPost } from './app';
import type { Player } from './core';
import { DAY_TTL_SECONDS, snooKey } from './keys';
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
  zRem: async (key, members) => { await redis.zRem(key, members); },
};

const tid = (id: string) => id as T1 | T3;

/** Identity always comes from trusted Devvit context, never the request body. */
async function currentPlayer(): Promise<Player | null> {
  const id = context.userId;
  if (!id) return null;
  // The request context already carries the username; only fall back to a Reddit API call if it is missing.
  const name = context.username ?? (await reddit.getCurrentUsername()) ?? 'gardener';
  return { id, name };
}

const app = createApp({
  store: redisStore, currentPlayer, today: () => utcDateString(),
  createPost: async (title) => {
    const subredditName = context.subredditName;
    if (!subredditName) throw new Error('no subreddit in context');
    const post = await reddit.submitCustomPost({
      subredditName, title, entry: 'default',
      textFallback: { text: 'SproutGrid is a daily garden puzzle. Open this post in the Reddit app or on the web to play.' },
      styles: { ...POST_STYLES },
    });
    return { id: post.id, url: post.url };
  },
  reddit: {
    subredditName: () => context.subredditName,
    pinScoreThread: async (post: CreatedPost) => {
      const comment = await reddit.submitComment({ id: tid(post.id), text: STICKY_COMMENT_TEXT, runAs: 'APP' });
      await comment.distinguish(true);
      return comment.id;
    },
    commentAsUser: async (parentId, text) => {
      const comment = await reddit.submitComment({ id: tid(parentId), text, runAs: 'USER' });
      return { id: comment.id };
    },
    subscribe: () => reddit.subscribeToCurrentSubreddit(),
    isModerator: async (username) => {
      const subredditName = context.subredditName;
      if (!subredditName || !username) return false;
      const mods = await reddit.getModerators({ subredditName, username, limit: 10 }).all();
      return mods.some((m) => m.username.toLowerCase() === username.toLowerCase());
    },
    setFlair: async (username, award) => {
      const subredditName = context.subredditName;
      if (!subredditName) return;
      await reddit.setUserFlair({
        username, subredditName, text: award.text,
        backgroundColor: award.backgroundColor, textColor: award.textColor,
      });
    },
    snoovatar: async (username) => {
      const cached = await redisStore.get(snooKey(username));
      if (cached === '-') return undefined;
      if (cached) return cached;
      const url = await reddit.getSnoovatarUrl(username);
      await redisStore.set(snooKey(username), url ?? '-');
      await redisStore.expire(snooKey(username), Math.min(DAY_TTL_SECONDS, 7 * 24 * 60 * 60));
      return url;
    },
  },
});
app.use(createTelemetryRouter());
const server = createServer(app);
server.on('error', (err) => console.error(`server error; ${err.stack}`));
server.listen(getServerPort());
