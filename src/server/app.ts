// Express routes, kept free of @devvit imports so they can be tested locally.
import express, { type Request, type Response } from 'express';
import { board, getDay, submit, type Player } from './core';
import type { Store } from './store';

export interface AppDeps { store: Store; currentPlayer: () => Promise<Player | null>; today: () => string }

/** Express 4 does not catch rejected async handlers; without this a Redis error leaves the request hanging. */
const safe = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response) => {
  fn(req, res).catch((e: unknown) => {
    console.error('pocket-plot route error', e);
    if (!res.headersSent) res.status(500).json({ ok: false, error: 'Something went wrong, please try again' });
  });
};

export function createApp({ store, currentPlayer, today }: AppDeps) {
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
  // Malformed JSON bodies and other middleware errors -> JSON, not an HTML error page.
  app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
    res.status((err as { status?: number })?.status === 400 ? 400 : 500).json({ ok: false, error: 'Bad request' });
  });
  return app;
}
