import { afterAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { createApp, dailyPostTitle, type CreatedPost } from '../src/server/app';
import { POST_STYLE_COLOR, POST_STYLES } from '../src/shared/postStyles';
import { MemoryStore } from '../src/server/store';

const servers: Server[] = [];
afterAll(() => servers.forEach((s) => s.close()));
async function start(createPost?: (t: string) => Promise<CreatedPost>, store = new MemoryStore(), date = '2026-11-06') {
  const srv = createApp({ store, currentPlayer: async () => ({ id: 't2_m', name: 'mod' }), today: () => date, createPost }).listen(0);
  servers.push(srv); await new Promise((r) => srv.once('listening', r));
  const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/internal/menu/create-daily-post`;
  return () => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json());
}

describe('daily post menu', () => {
  it('creates one post per UTC day and reuses it on repeat clicks', async () => {
    const titles: string[] = [];
    const store = new MemoryStore();
    const click = await start(async (t) => { titles.push(t); return { id: 't3_1', url: 'https://example.test/p/1' }; }, store);
    const first = await click();
    expect(first.navigateTo).toBe('https://example.test/p/1');
    expect(first.showToast.appearance).toBe('success');
    const second = await click();
    expect(second.navigateTo).toBe('https://example.test/p/1');
    expect(titles).toEqual([dailyPostTitle('2026-11-06')]);
    // a new day creates a new post
    const nextDay = await start(async (t) => { titles.push(t); return { id: 't3_2', url: 'https://example.test/p/2' }; }, store, '2026-11-07');
    expect((await nextDay()).navigateTo).toBe('https://example.test/p/2');
    expect(titles).toHaveLength(2);
  });
  it('simultaneous clicks create only one post', async () => {
    let n = 0;
    const click = await start(async () => { n++; await new Promise((r) => setTimeout(r, 50)); return { id: 't3_x', url: 'u' }; });
    await Promise.all([click(), click(), click()]);
    expect(n).toBe(1);
  });
  it('failed post creation returns an error and can be retried', async () => {
    let fail = true;
    const click = await start(async () => { if (fail) throw new Error('reddit down'); return { id: 't3_y', url: 'ok' }; });
    expect((await click()).ok).toBe(false);
    fail = false;
    expect((await click()).navigateTo).toBe('ok');
  });
  it('title has no Reddit branding; devvit.json wires menu and icon', () => {
    expect(dailyPostTitle('2026-11-06')).toMatch(/^Pocket Plot · 2026-11-06/);
    expect(dailyPostTitle('2026-11-06')).not.toMatch(/reddit|snoo/i);
    const cfg = JSON.parse(readFileSync('devvit.json', 'utf8'));
    expect(cfg.menu.items[0]).toMatchObject({ forUserType: 'moderator', location: 'subreddit', endpoint: '/internal/menu/create-daily-post' });
    expect(cfg.marketingAssets.icon).toBe('assets/icon.png');
    const png = readFileSync('assets/icon.png');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1024, 1024]);
    expect(png.length).toBeLessThan(500 * 1024);
  });
  it('devvit.json uses a tall splash entry and a game entry, plus delete triggers', () => {
    const cfg = JSON.parse(readFileSync('devvit.json', 'utf8'));
    expect(cfg.post.entrypoints.default).toMatchObject({ entry: 'splash.html', height: 'tall' });
    expect(cfg.post.entrypoints.game).toMatchObject({ entry: 'index.html' });
    expect(cfg.triggers.onPostDelete).toBe('/internal/triggers/post-delete');
    expect(cfg.triggers.onCommentDelete).toBe('/internal/triggers/comment-delete');
    expect(cfg.triggers.onAppInstall).toBe('/internal/triggers/app-install');
    expect(cfg.scheduler.tasks['daily-post']).toEqual({ endpoint: '/internal/cron/daily-post', cron: '0 0 * * *' });
    expect(cfg.permissions.journeys).toBe(true);
    expect(cfg.permissions.reddit.asUser).toEqual(['SUBMIT_COMMENT', 'SUBSCRIBE_TO_SUBREDDIT']);
  });
  it('custom post styles use #RRGGBBAA colors and a 512px tall height', () => {
    expect(POST_STYLES.backgroundColor).toMatch(POST_STYLE_COLOR);
    expect(POST_STYLES.backgroundColorDark).toMatch(POST_STYLE_COLOR);
    expect(POST_STYLES.heightPixels).toBe(512);
  });
});
