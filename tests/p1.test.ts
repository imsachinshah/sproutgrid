import { afterAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { createApp, STICKY_COMMENT_TEXT, type CreatedPost, type RedditActions } from '../src/server/app';
import { k, subscribedKey } from '../src/server/keys';
import { MemoryStore } from '../src/server/store';
import { isSnoovatarUrl } from '../src/client/avatar';
import { board, submit } from '../src/server/core';
import { kitForDate } from '../src/shared/daily';
import { solveKit } from '../src/shared/game';

const servers: Server[] = [];
afterAll(() => servers.forEach((s) => s.close()));
const date = '2026-11-06';
const sol = solveKit(kitForDate(date))!;

async function start(opts: { store?: MemoryStore; createPost?: (t: string) => Promise<CreatedPost>; reddit?: RedditActions; player?: { id: string; name: string } | null }) {
  const store = opts.store ?? new MemoryStore();
  const player = opts.player === undefined ? { id: 't2_u', name: 'u' } : opts.player;
  const srv = createApp({ store, currentPlayer: async () => player, today: () => date, createPost: opts.createPost, reddit: opts.reddit }).listen(0);
  servers.push(srv); await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  const json = (path: string, body: unknown = {}) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() as Record<string, unknown> }));
  return { store, base, json };
}

describe('scheduler and sticky score thread', () => {
  it('cron, app-install and the mod menu share the once-per-UTC-day lock and pin a sticky comment', async () => {
    const titles: string[] = [];
    const pins: string[] = [];
    const { store, json } = await start({
      createPost: async (t) => { titles.push(t); return { id: 't3_post', url: 'https://example.test/p/post' }; },
      reddit: { pinScoreThread: async (post) => { pins.push(post.id); return 't1_sticky'; } },
    });
    const cron = await json('/internal/cron/daily-post');
    expect(cron.body).toMatchObject({ ok: true, created: true, id: 't3_post' });
    expect(await store.get(k.sticky(date))).toBe('t1_sticky');
    expect(pins).toEqual(['t3_post']);
    const install = await json('/internal/triggers/app-install');
    expect(install.body).toMatchObject({ ok: true, created: false });
    const menu = await json('/internal/menu/create-daily-post');
    expect(menu.body.navigateTo).toBe('https://example.test/p/post');
    expect(titles).toHaveLength(1);
    expect(STICKY_COMMENT_TEXT).toBe("Share your SproutGrid score for today as a reply to this comment");
  });
  it('keeps the daily post if the sticky comment fails', async () => {
    const { store, json } = await start({
      createPost: async () => ({ id: 't3_ok', url: 'https://example.test/p/ok' }),
      reddit: { pinScoreThread: async () => { throw new Error('reddit down'); } },
    });
    const cron = await json('/internal/cron/daily-post');
    expect(cron.body).toMatchObject({ ok: true, created: true, id: 't3_ok' });
    expect(await store.get(k.post(date))).toContain('t3_ok');
    expect(await store.get(k.sticky(date))).toBeUndefined();
  });
  it('devvit.json wires scheduler, app-install, journeys and asUser scopes', () => {
    const cfg = JSON.parse(readFileSync('devvit.json', 'utf8'));
    expect(cfg.scheduler.tasks['daily-post']).toEqual({ endpoint: '/internal/cron/daily-post', cron: '0 0 * * *' });
    expect(cfg.triggers.onAppInstall).toBe('/internal/triggers/app-install');
    expect(cfg.permissions.journeys).toBe(true);
    expect(cfg.permissions.reddit.asUser).toEqual(['SUBMIT_COMMENT', 'SUBSCRIBE_TO_SUBREDDIT']);
  });
});

describe('comment my score and subscribe', () => {
  it('generic score comments reply to the sticky; a custom note may go on the post', async () => {
    const comments: { parent: string; text: string }[] = [];
    const { json } = await start({
      createPost: async () => ({ id: 't3_post', url: 'https://example.test/p/post' }),
      reddit: {
        pinScoreThread: async () => 't1_sticky',
        commentAsUser: async (parent, text) => { comments.push({ parent, text }); return { id: 't1_c' + comments.length }; },
        subredditName: () => 'pocketgarden',
      },
    });
    await json('/internal/cron/daily-post');
    const generic = await json('/api/comment', { date, text: '🌱 80 points' });
    expect(generic.body).toMatchObject({ ok: true, posted: true, id: 't1_c1' });
    expect(comments[0]).toEqual({ parent: 't1_sticky', text: '🌱 80 points' });
    const custom = await json('/api/comment', { date, text: '🌱 80 points', note: 'Loved the ferns' });
    expect(custom.body.ok).toBe(true);
    expect(comments[1]).toEqual({ parent: 't3_post', text: '🌱 80 points\n\nLoved the ferns' });
  });
  it('explains itself in mock mode when commentAsUser is unavailable', async () => {
    const { json } = await start({ createPost: async () => ({ id: 't3_post', url: 'u' }), reddit: { pinScoreThread: async () => 't1_sticky' } });
    await json('/internal/cron/daily-post');
    const r = await json('/api/comment', { date, text: '🌱 80 points' });
    expect(r.body).toMatchObject({ ok: true, posted: false });
    expect(String(r.body.message)).toMatch(/local preview|On Reddit/i);
  });
  it('subscribes as the user and stores a user-scoped flag', async () => {
    let n = 0;
    const { store, json, base } = await start({
      reddit: { subscribe: async () => { n++; }, subredditName: () => 'pocketgarden' },
    });
    const r = await json('/api/subscribe');
    expect(r.body).toMatchObject({ ok: true, subscribed: true, subredditName: 'pocketgarden', preview: false });
    expect(n).toBe(1);
    expect(await store.get(subscribedKey('t2_u'))).toBe('1');
    const day = await (await fetch(base + '/api/day')).json();
    expect(day.subscribed).toBe(true);
    expect(day.subredditName).toBe('pocketgarden');
  });
  it('guests cannot comment or subscribe', async () => {
    const { json } = await start({ player: null });
    expect((await json('/api/comment', { text: 'hi' })).status).toBe(401);
    expect((await json('/api/subscribe')).status).toBe(401);
  });
});

describe('snoovatars', () => {
  it('attaches resolved URLs and falls back cleanly when missing or invalid', async () => {
    const s = new MemoryStore();
    const u = { id: 't2_alice', name: 'alice' };
    await submit(s, u, { date, placements: sol }, date);
    const withUrl = await board(s, u, date, 5, async (name) => name === 'alice' ? 'https://i.redd.it/snoo-alice.png' : undefined);
    expect(withUrl.top[0]?.snoovatarUrl).toBe('https://i.redd.it/snoo-alice.png');
    const missing = await board(s, u, date, 5, async () => undefined);
    expect(missing.top[0]?.snoovatarUrl).toBeUndefined();
    const failed = await board(s, u, date, 5, async () => { throw new Error('snoo down'); });
    expect(failed.top[0]?.snoovatarUrl).toBeUndefined();
    expect(isSnoovatarUrl('https://i.redd.it/snoo.png')).toBe(true);
    expect(isSnoovatarUrl(undefined)).toBe(false);
    expect(isSnoovatarUrl('not a url')).toBe(false);
  });
});
