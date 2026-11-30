// Express routes, kept free of @devvit imports so they can be tested locally.
import express, { type Request, type Response } from 'express';
import { isValidDate } from '../shared/daily';
import { pickFlair, shouldSkipModeratorFlair, type FlairAward } from '../shared/flair';
import { board, getDay, submit, type Player } from './core';
import { DAY_TTL_SECONDS, flairKey, k, subscribedKey } from './keys';
import { deleteAccountData, deleteCommentData, deletePostData, recordPost, recordSticky, rememberUserKeys, saveReport, triggerUserId } from './retention';
import type { Store } from './store';

export interface CreatedPost { id: string; url: string }
export interface RedditActions {
  pinScoreThread?: (post: CreatedPost) => Promise<string>;
  commentAsUser?: (parentId: string, text: string) => Promise<{ id: string }>;
  subscribe?: () => Promise<void>;
  isModerator?: (username: string) => Promise<boolean>;
  setFlair?: (username: string, award: FlairAward) => Promise<void>;
  snoovatar?: (username: string) => Promise<string | undefined>;
  subredditName?: () => string | undefined;
}
export interface AppDeps {
  store: Store; currentPlayer: () => Promise<Player | null>; today: () => string;
  /** Creates the interactive post (Devvit: reddit.submitCustomPost). Optional so tests can omit it. */
  createPost?: (title: string) => Promise<CreatedPost>;
  reddit?: RedditActions;
}

export const dailyPostTitle = (date: string) => `SproutGrid · ${date} · Pack today’s plants, chase a perfect garden`;
export const STICKY_COMMENT_TEXT = "Share your SproutGrid score for today as a reply to this comment";

/** Read a post or comment id from a Devvit trigger body (several field shapes are accepted). */
export function triggerId(body: unknown, field: 'postId' | 'commentId'): string | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const nested = field === 'postId' ? b.post : b.comment;
  const id = b[field] ?? b[field === 'postId' ? 'post_id' : 'comment_id']
    ?? (nested && typeof nested === 'object' ? (nested as { id?: unknown }).id : undefined);
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

export async function ensureDailyPost(
  store: Store, date: string, createPost: (title: string) => Promise<CreatedPost>, pinScoreThread?: RedditActions['pinScoreThread'],
): Promise<{ created: boolean; post: CreatedPost; busy?: boolean }> {
  const existing = await store.get(k.post(date));
  if (existing) {
    try { return { created: false, post: JSON.parse(existing) as CreatedPost }; }
    catch { /* corrupt record: fall through and create a fresh post */ }
  }
  if (!(await store.set(k.postLock(date), '1', { nx: true, expiration: new Date(Date.now() + 30000) }))) {
    return { created: false, busy: true, post: { id: '', url: '' } };
  }
  try {
    const post = await createPost(dailyPostTitle(date));
    await recordPost(store, date, post);
    if (pinScoreThread) {
      try { await recordSticky(store, date, await pinScoreThread(post)); }
      catch (e) { console.error('sproutgrid sticky comment failed', e); }
    }
    return { created: true, post };
  } finally { await store.del(k.postLock(date)); }
}

/** Express 4 does not catch rejected async handlers; without this a Redis error leaves the request hanging. */
const safe = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response) => {
  fn(req, res).catch((e: unknown) => {
    console.error('sproutgrid route error', e);
    if (!res.headersSent) res.status(500).json({ ok: false, error: 'Something went wrong, please try again' });
  });
};

export function createApp({ store, currentPlayer, today, createPost, reddit: redditActions }: AppDeps) {
  const app = express();
  app.use(express.json({ limit: '16kb' }));
  const guest = async () => (await currentPlayer()) ?? { id: 'anon', name: 'guest' };
  const subName = () => redditActions?.subredditName?.();

  app.get('/api/day', safe(async (_req, res) => {
    const day = await getDay(store, await guest(), today());
    res.json({ ...day, subredditName: subName() });
  }));
  app.get('/api/board', safe(async (_req, res) => {
    res.json(await board(store, await guest(), today(), 5, redditActions?.snoovatar));
  }));
  app.post('/api/submit', safe(async (req, res) => {
    const p = await currentPlayer();
    if (!p) { res.status(401).json({ ok: false, error: 'Log in to Reddit to submit your garden' }); return; }
    try {
      const result = await submit(store, p, req.body, today());
      if (!result.ok) { res.json(result); return; }
      let flair: string | undefined;
      // Cheapest checks first: only ask Reddit for the moderator list when the flair would actually change.
      const award = redditActions?.setFlair
        ? pickFlair({ plots: 1, currentStreak: result.currentStreak, bestStreak: result.bestStreak, unlocked: result.community.unlocked })
        : null;
      if (award && redditActions?.setFlair && (await store.get(flairKey(p.id))) !== award.text) {
        try {
          // A flair hiccup (including the moderator lookup) must never fail a valid submit.
          if (!shouldSkipModeratorFlair(await redditActions.isModerator?.(p.name) === true)) {
            await redditActions.setFlair(p.name, award);
            await store.set(flairKey(p.id), award.text);
            await Promise.all([store.expire(flairKey(p.id), DAY_TTL_SECONDS), rememberUserKeys(store, p.id, { keys: [flairKey(p.id)] })]);
            flair = award.text;
          }
        } catch (e) { console.error('sproutgrid flair failed', e); }
      }
      res.json(flair ? { ...result, flair } : result);
    } catch (e) {
      if ((e as Error).message === 'busy, try again') res.status(429).json({ ok: false, error: 'Busy, please try again' });
      else throw e;
    }
  }));

  const createToday = async () => {
    if (!createPost) return null;
    return ensureDailyPost(store, today(), createPost, redditActions?.pinScoreThread);
  };

  app.post('/internal/menu/create-daily-post', safe(async (_req, res) => {
    if (!createPost) { res.json({ showToast: 'Post creation is not available here' }); return; }
    const result = await createToday();
    if (!result) { res.json({ showToast: 'Post creation is not available here' }); return; }
    if (result.busy) { res.json({ showToast: 'Already creating today’s post…' }); return; }
    if (!result.created) {
      res.json({ showToast: `Today's SproutGrid is already posted`, navigateTo: result.post.url }); return;
    }
    res.json({ showToast: { text: `SproutGrid for ${today()} is live!`, appearance: 'success' }, navigateTo: result.post.url });
  }));
  app.post('/internal/cron/daily-post', safe(async (_req, res) => {
    if (!createPost) { res.json({ ok: false, error: 'Post creation is not available here' }); return; }
    const result = await createToday();
    if (!result || result.busy) { res.json({ ok: false, error: 'Already creating today’s post…' }); return; }
    res.json({ ok: true, created: result.created, url: result.post.url, id: result.post.id });
  }));
  app.post('/internal/triggers/app-install', safe(async (_req, res) => {
    if (!createPost) { res.json({ ok: true, created: false }); return; }
    const result = await createToday();
    res.json({ ok: true, created: !!result?.created, url: result?.post.url, busy: result?.busy });
  }));

  app.post('/internal/triggers/post-delete', safe(async (req, res) => {
    const id = triggerId(req.body, 'postId');
    if (!id) { res.json({ ok: true, deleted: false }); return; }
    res.json({ ok: true, deleted: await deletePostData(store, id) });
  }));
  app.post('/internal/triggers/comment-delete', safe(async (req, res) => {
    const id = triggerId(req.body, 'commentId');
    if (!id) { res.json({ ok: true, deleted: false }); return; }
    res.json({ ok: true, deleted: await deleteCommentData(store, id) });
  }));
  app.post('/api/report', safe(async (req, res) => {
    const p = (await currentPlayer()) ?? { id: 'anon', name: 'guest' };
    const date = typeof (req.body as { date?: unknown })?.date === 'string' && isValidDate((req.body as { date: string }).date)
      ? (req.body as { date: string }).date : today();
    const result = await saveReport(store, { date, userId: p.id, note: (req.body as { note?: unknown })?.note as string });
    if (!result.ok) { res.status(400).json(result); return; }
    res.json(result);
  }));
  app.post('/api/comment', safe(async (req, res) => {
    const p = await currentPlayer();
    if (!p) { res.status(401).json({ ok: false, error: 'Log in to Reddit to comment your score' }); return; }
    const body = (req.body ?? {}) as { date?: unknown; text?: unknown; note?: unknown };
    const date = typeof body.date === 'string' && isValidDate(body.date) ? body.date : today();
    const scoreText = typeof body.text === 'string' ? body.text.trim() : '';
    const note = typeof body.note === 'string' ? body.note.replace(/\s+/g, ' ').trim().slice(0, 280) : '';
    if (!scoreText) { res.status(400).json({ ok: false, error: 'Nothing to comment' }); return; }
    const text = note ? `${scoreText}\n\n${note}` : scoreText;
    const stickyId = await store.get(k.sticky(date));
    const postRaw = await store.get(k.post(date));
    let postId = '';
    if (postRaw) {
      try { postId = (JSON.parse(postRaw) as CreatedPost).id ?? ''; } catch { /* ignore */ }
    }
    const parentId = note ? (postId || stickyId || '') : (stickyId || postId);
    if (!parentId) {
      res.json({ ok: false, error: 'Today’s score thread isn’t up yet. You can still copy your spoiler-free share.' }); return;
    }
    if (!redditActions?.commentAsUser) {
      res.json({ ok: true, posted: false, message: 'On Reddit this would post as you. In the local preview it is not sent.' }); return;
    }
    const comment = await redditActions.commentAsUser(parentId, text);
    res.json({ ok: true, posted: true, id: comment.id });
  }));
  app.post('/api/subscribe', safe(async (_req, res) => {
    const p = await currentPlayer();
    if (!p) { res.status(401).json({ ok: false, error: 'Log in to Reddit to subscribe' }); return; }
    if (redditActions?.subscribe) await redditActions.subscribe();
    await store.set(subscribedKey(p.id), '1');
    await store.expire(subscribedKey(p.id), DAY_TTL_SECONDS);
    await rememberUserKeys(store, p.id, { keys: [subscribedKey(p.id)] });
    res.json({ ok: true, subscribed: true, subredditName: subName(), preview: !redditActions?.subscribe });
  }));
  // Devvit Web 0.15.2 has no onAccountDelete trigger (not in AppTriggersConfig). This helper
  // endpoint is ready if that hook is added later, and is covered by unit tests.
  app.post('/internal/account-delete', safe(async (req, res) => {
    const id = triggerUserId(req.body) ?? (await currentPlayer())?.id ?? null;
    if (!id) { res.json({ ok: true, deleted: 0 }); return; }
    res.json(await deleteAccountData(store, id));
  }));

  // Malformed JSON bodies and other middleware errors -> JSON, not an HTML error page.
  app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
    res.status((err as { status?: number })?.status === 400 ? 400 : 500).json({ ok: false, error: 'Bad request' });
  });
  return app;
}
