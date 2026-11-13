// Responsive + functional checks against the real Reddit bundle served by .qa/devserver.ts.
import { chromium } from '/home/box/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const BASE = process.env.BASE ?? 'http://127.0.0.1:4183';
const OUT = '/workspace/pocket-plot/screenshots/perf-pass';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'], headless: true });
const errors = [];
const report = { splash: [], game: [], flows: {} };
const fail = [];
const check = (cond, msg) => { if (!cond) fail.push(msg); };
let pid = 0;
const fresh = async () => { await fetch(`${BASE}/__player?id=qa${Date.now()}_${pid++}`); };

async function newPage(vp, opts = {}) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: !!opts.touch, isMobile: !!opts.touch, colorScheme: opts.dark ? 'dark' : 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${vp.width}x${vp.height}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${vp.width}x${vp.height} console: ${m.text()}`); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${vp.width}x${vp.height} ${r.status()} ${new URL(r.url()).pathname}`); });
  return { ctx, page };
}

// ---- Splash: fixed 512px tall inline post at many feed widths ----
for (const w of [320, 360, 390, 512, 720, 1280]) {
  for (const dark of [false, true]) {
    await fresh();
    const { ctx, page } = await newPage({ width: w, height: 512 }, { dark, touch: w <= 512 });
    await page.goto(`${BASE}/splash.html`);
    await page.waitForSelector('.play-cta');
    const m = await page.evaluate(() => {
      const de = document.documentElement;
      const els = [...document.querySelectorAll('.splash > *, .splash header > *')];
      const clipped = els.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > 512.5 || r.right > innerWidth + .5 || r.left < -.5; }).map((e) => e.className || e.tagName);
      const wrapped = [...document.querySelectorAll('.splash h1, .splash .tag, .splash .kit-name, .splash .status')].filter((e) => e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight || '20') * 1.6 + 2).map((e) => e.className || e.tagName);
      const cta = document.querySelector('.play-cta').getBoundingClientRect();
      return { scrollW: de.scrollWidth, clientW: de.clientWidth, scrollH: de.scrollHeight, clipped, wrapped, ctaBottom: Math.round(cta.bottom), ctaH: Math.round(cta.height) };
    });
    report.splash.push({ w, dark, ...m });
    check(m.scrollW <= m.clientW && m.scrollH <= 512, `splash ${w} dark=${dark} overflow ${JSON.stringify(m)}`);
    check(!m.clipped.length, `splash ${w} clipped ${m.clipped}`);
    check(m.ctaH >= 44, `splash ${w} CTA under 44px tall`);
    if (!dark) await page.screenshot({ path: `${OUT}/splash-${w}.png` });
    else if (w === 390) await page.screenshot({ path: `${OUT}/splash-${w}-dark.png` });
    await ctx.close();
  }
}

// ---- Game: expanded view at phone, landscape and desktop sizes ----
const GAME_VPS = [[320, 568], [360, 640], [390, 844], [512, 512], [720, 512], [844, 390], [1280, 800]];
for (const [w, h] of GAME_VPS) {
  await fresh();
  const { ctx, page } = await newPage({ width: w, height: h }, { touch: w < 700 && h > w });
  await page.goto(`${BASE}/index.html`);
  await page.waitForSelector('.board .cell');
  const m = await page.evaluate(() => {
    const de = document.documentElement;
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bottom: Math.round(b.bottom), right: Math.round(b.right) }; };
    const smallTargets = [...document.querySelectorAll('button')].filter((b) => { const x = b.getBoundingClientRect(); return x.width && (x.height < 30 || x.width < 30); }).length;
    const cells = [...document.querySelectorAll('.board .cell')].map((c) => c.getBoundingClientRect().width);
    return { scrollW: de.scrollWidth, clientW: de.clientWidth, scrollH: de.scrollHeight, board: r('.board'), submit: r('.submit'), tray: r('.tray'), topbar: r('.topbar'), minCell: Math.round(Math.min(...cells)), smallTargets };
  });
  report.game.push({ w, h, ...m });
  check(m.scrollW <= m.clientW, `game ${w}x${h} horizontal overflow ${m.scrollW}>${m.clientW}`);
  check(m.board.right <= w && m.board.x >= 0, `game ${w}x${h} board off-screen`);
  check(m.minCell >= 34, `game ${w}x${h} cells too small (${m.minCell}px)`);
  check(m.board.bottom <= h, `game ${w}x${h} board not fully visible above the fold (${m.board.bottom}>${h})`);
  await page.screenshot({ path: `${OUT}/game-${w}x${h}.png` });
  await ctx.close();
}

// ---- Flows: click-to-place full solution, rotate/flip, undo, double submit guard, keyboard, touch drag ----
const sol = await (await fetch(`${BASE}/__solution`)).json();
{
  await fresh();
  const { ctx, page } = await newPage({ width: 390, height: 844 });
  await page.goto(`${BASE}/index.html`);
  await page.waitForSelector('.board .cell');
  for (const s of sol) {
    await page.locator('.tray .piece').nth(s.index).click();
    for (let i = 0; i < s.rotation; i++) await page.getByRole('button', { name: '⟳ Rotate' }).click();
    if (s.flip) await page.getByRole('button', { name: '⇋ Flip' }).click();
    await page.locator(`#cell-${s.anchor[0]}-${s.anchor[1]}`).click();
  }
  const placed = await page.locator('.tray .piece.placed').count();
  const live = await page.locator('.live-score').innerText();
  // undo then redo-by-click
  await page.getByRole('button', { name: '↶ Undo' }).click();
  const afterUndo = await page.locator('.tray .piece.placed').count();
  const last = sol[sol.length - 1];
  await page.locator(`#cell-${last.anchor[0]}-${last.anchor[1]}`).click();
  // double submit: two clicks + Enter as fast as possible
  const btn = page.locator('.submit');
  await page.evaluate(() => { const b = document.querySelector('.submit'); b.click(); b.click(); b.click(); });
  await page.waitForSelector('.result-card');
  const stats = await (await fetch(`${BASE}/__stats`)).json();
  const hero = await page.locator('.hero-score').getAttribute('aria-label');
  report.flows.clickSolve = { placed, live, afterUndo, submitsSent: stats.submits, hero };
  check(placed === sol.length, `click-solve placed ${placed}/${sol.length}`);
  check(afterUndo === sol.length - 1, 'undo did not lift last plant');
  check(stats.submits === 1, `double submit sent ${stats.submits} requests`);
  // The 1s countdown must not re-render the park / top layouts (it lives in its own component).
  await page.waitForTimeout(600);
  const mutations = await page.evaluate(() => new Promise((res) => {
    const target = document.querySelector('.result-card .social') ?? document.querySelector('.result-hero');
    let n = 0; const mo = new MutationObserver((l) => { n += l.length; });
    mo.observe(target, { subtree: true, childList: true, attributes: true, characterData: true });
    setTimeout(() => { mo.disconnect(); res(n); }, 2200);
  }));
  report.flows.clickSolve.parkMutationsDuringCountdown = mutations;
  check(mutations === 0, `countdown re-rendered the park (${mutations} mutations)`);
  await page.screenshot({ path: `${OUT}/flow-result-390.png` });
  await page.keyboard.press('Escape');
  check(!(await page.locator('.result-card').count()), 'Escape did not close result');
  await ctx.close();
}
{
  // Keyboard-only: focus plot, arrows + Enter, R rotates, U undoes, 1-6 selects.
  await fresh();
  const { ctx, page } = await newPage({ width: 1280, height: 800 });
  await page.goto(`${BASE}/index.html`);
  await page.waitForSelector('.board .cell');
  await page.locator('.board').focus();
  for (const s of sol) {
    await page.keyboard.press(String(s.index + 1));
    for (let i = 0; i < s.rotation; i++) await page.keyboard.press('r');
    if (s.flip) await page.keyboard.press('f');
    // move cursor to anchor from wherever it is: go to 0,0 then step
    if (!(await page.locator('.cell.focus-cell').count())) await page.keyboard.press('Enter'); // first Enter shows cursor
    for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowLeft'); }
    for (let i = 0; i < s.anchor[0]; i++) await page.keyboard.press('ArrowDown');
    for (let i = 0; i < s.anchor[1]; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
  }
  const placed = await page.locator('.tray .piece.placed').count();
  const activeId = await page.evaluate(() => document.querySelector('.board').getAttribute('aria-activedescendant'));
  await page.keyboard.press('u');
  const afterUndo = await page.locator('.tray .piece.placed').count();
  report.flows.keyboard = { placed, afterUndo, activeId };
  check(placed === sol.length, `keyboard placed ${placed}/${sol.length}`);
  check(afterUndo === sol.length - 1, 'keyboard undo failed');
  await page.screenshot({ path: `${OUT}/flow-keyboard-1280.png` });
  await ctx.close();
}
{
  // Touch: press on one square, slide to the anchor, lift => plants at the lift square. Plain tap on a plant lifts it.
  await fresh();
  const { ctx, page } = await newPage({ width: 360, height: 640 }, { touch: true });
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`${BASE}/index.html`);
  await page.waitForSelector('.board .cell');
  const center = async (r, c) => { const b = await page.locator(`#cell-${r}-${c}`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  let ghostSeen = false;
  for (const s of sol) {
    await page.locator('.tray .piece').nth(s.index).tap();
    for (let i = 0; i < s.rotation; i++) await page.getByRole('button', { name: '⟳ Rotate' }).tap();
    if (s.flip) await page.getByRole('button', { name: '⇋ Flip' }).tap();
    const from = await center(5, 5 - (s.anchor[1] === 5 ? 1 : 0));
    const to = await center(s.anchor[0], s.anchor[1]);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8 }] });
    }
    if (await page.locator('.cell.ghost').count()) ghostSeen = true;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(30);
  }
  const placed = await page.locator('.tray .piece.placed').count();
  // tap a planted square lifts it
  await page.locator(`#cell-${sol[0].anchor[0]}-${sol[0].anchor[1]}`).tap();
  const afterLift = await page.locator('.tray .piece.placed').count();
  report.flows.touch = { placed, ghostSeen, afterLift };
  check(placed === sol.length, `touch-drag placed ${placed}/${sol.length}`);
  check(ghostSeen, 'no drag preview under the finger');
  check(afterLift === sol.length - 1, 'tap-to-lift failed');
  await page.screenshot({ path: `${OUT}/flow-touch-360.png` });
  await ctx.close();
}
report.errors = errors;
report.fail = fail;
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ fail, errors, flows: report.flows, game: report.game.map((g) => `${g.w}x${g.h} board=${g.board.w} cell=${g.minCell} submitBottom=${g.submit.bottom} scrollH=${g.scrollH} small=${g.smallTargets}`) }, null, 1));
await browser.close();
