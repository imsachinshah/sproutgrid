// Express routes, kept free of @devvit imports so they can be tested locally.
import express, { type Request, type Response } from 'express';
import { isValidDate } from '../shared/daily';
import { board, getDay, submit, type Player } from './core';
import { k } from './keys';
import { deleteCommentData, deletePostData, recordPost, saveReport } from './retention';
import type { Store } from './store';

export interface CreatedPost { id: string; url: string }
export interface AppDeps {
  store: Store; currentPlayer: () => Promise<Player | null>; today: () => string;
  /** Creates the interactive post (Devvit: reddit.submitCustomPost). Optional so tests can omit it. */
  createPost?: (title: string) => Promise<CreatedPost>;
}

export const dailyPostTitle = (date: string) => `Pocket Plot · ${date} — make a clever little garden in 90 seconds`;

/** Read a post or comment id from a Devvit trigger body (several field shapes are accepted). */
export function triggerId(body: unknown, field: 'postId' | 'commentId'): string | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const nested = field === 'postId' ? b.post : b.comment;
  const id = b[field] ?? b[field === 'postId' ? 'post_id' : 'comment_id']
    ?? (nested && typeof nested === 'object' ? (nested as { id?: unknown }).id : undefined);
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

/** Express 4 does not catch rejected async handlers; without this a Redis error leaves the request hanging. */
const safe = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response) => {
  fn(req, res).catch((e: unknown) => {
    console.error('pocket-plot route error', e);
    if (!res.headersSent) res.status(500).json({ ok: false, error: 'Something went wrong, please try again' });
  });
};

export function createApp({ store, currentPlayer, today, createPost }: AppDeps) {
  const app = express();
  app.use(express.json({ limit: '16kb' }));
  const guest = async () => (await currentPlayer()) ?? { id: 'anon', name: 'guest' };
  app.get('/api/day', safe(async (_req, res) => { res.json(await getDay(store, await guest(), today())); }));
  app.get('/api/board', safe(async (_req, res) => { res.json(await board(store, await guest(), today())); }));
  app.post('/api/submit', safe(async (req, res) => {
    const p = await currentPlayer();
    if (!p) { res.status(401).json({ ok: false, error: 'Log in to Reddit to submit your garden' }); return; }
    try { res.json(await submit(store, p, req.body, today())); }
    catch (e) {
      if ((e as Error).message === 'busy, try again') res.status(429).json({ ok: false, error: 'Busy, please try again' });
      else throw e;
    }
  }));
  // Moderator menu (devvit.json "menu", forUserType moderator): create today's post once per UTC day.
  app.post('/internal/menu/create-daily-post', safe(async (_req, res) => {
    if (!createPost) { res.json({ showToast: 'Post creation is not available here' }); return; }
    const date = today();
    const existing = await store.get(k.post(date));
    if (existing) {
      try { const p = JSON.parse(existing) as CreatedPost; res.json({ showToast: `Today's Pocket Plot is already posted`, navigateTo: p.url }); return; }
      catch { /* corrupt record: fall through and create a fresh post */ }
    }
    // Short lock so two quick clicks can't create two posts.
    if (!(await store.set(k.postLock(date), '1', { nx: true, expiration: new Date(Date.now() + 30000) }))) {
      res.json({ showToast: 'Already creating today’s post…' }); return;
    }
    try {
      const post = await createPost(dailyPostTitle(date));
      await recordPost(store, date, post);
      res.json({ showToast: { text: `Pocket Plot for ${date} is live!`, appearance: 'success' }, navigateTo: post.url });
    } finally { await store.del(k.postLock(date)); }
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
  // Wired for the result-card confirm modal; Reddit posting itself lands in the P1 pass.
  app.post('/api/comment', safe(async (_req, res) => {
    res.status(501).json({ ok: false, error: 'Score comments go live once Pocket Plot is uploaded to Reddit' });
  }));

  // Malformed JSON bodies and other middleware errors -> JSON, not an HTML error page.
  app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
    res.status((err as { status?: number })?.status === 400 ? 400 : 500).json({ ok: false, error: 'Bad request' });
  });
  return app;
}
