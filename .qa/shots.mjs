// Screenshot set for design passes: node .qa/shots.mjs <prefix>   (needs the .qa/devserver.ts server on BASE)
import { chromium } from 'playwright-core';
const PREFIX = process.argv[2] ?? 'unslop-after';
const BASE = process.env.BASE ?? 'http://127.0.0.1:4183';
const OUT = '/workspace/pocket-plot/screenshots';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'], headless: true });
const out = [];
let n = 0;
const fresh = () => fetch(`${BASE}/__player?id=shot${Date.now()}_${n++}`);
async function open(vp, dark, touch) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch, colorScheme: dark ? 'dark' : 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => out.push(`ERR ${e.message}`));
  return { ctx, page };
}
for (const w of [320, 375, 430]) for (const dark of [false, true]) {
  await fresh();
  const { ctx, page } = await open({ width: w, height: 512 }, dark, true);
  await page.goto(`${BASE}/splash.html`); await page.waitForSelector('.play-cta'); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250);
  const m = await page.evaluate(() => { const b = document.querySelector('.play-cta').getBoundingClientRect(); return { cta: Math.round(b.bottom), sh: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth }; });
  out.push(`splash ${w} ${dark ? 'dark' : 'light'} ${JSON.stringify(m)}`);
  await page.screenshot({ path: `${OUT}/${PREFIX}-splash-${w}-${dark ? 'dark' : 'light'}.png` }); await ctx.close();
}
for (const [w, h] of [[320, 568], [360, 640], [1280, 800]]) for (const dark of [false, true]) {
  await fresh();
  const touch = w < 700;
  const { ctx, page } = await open({ width: w, height: h }, dark, touch);
  await page.goto(`${BASE}/index.html`); await page.waitForSelector('.board .cell'); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250);
  const m = await page.evaluate(() => { const b = document.querySelector('.submit').getBoundingClientRect(); return { submit: Math.round(b.bottom), sh: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth }; });
  out.push(`game ${w}x${h} ${dark ? 'dark' : 'light'} ${JSON.stringify(m)}`);
  await page.screenshot({ path: `${OUT}/${PREFIX}-game-${w}x${h}-${dark ? 'dark' : 'light'}.png` });
  if (process.env.PLAYED && w !== 320) {
    const sol = await (await fetch(`${BASE}/__solution`)).json();
    for (const s of sol.slice(0, 4)) {
      await page.locator('.tray .piece').nth(s.index).click();
      for (let i = 0; i < s.rotation; i++) await page.locator('[data-act=rotate]').click();
      if (s.flip) await page.locator('[data-act=flip]').click();
      await page.locator(`#cell-${s.anchor[0]}-${s.anchor[1]}`).click();
    }
    await page.mouse.move(1, 1); await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${PREFIX}-game-${w}x${h}-${dark ? 'dark' : 'light'}-played.png` });
    for (const s of sol.slice(4)) {
      await page.locator('.tray .piece').nth(s.index).click();
      for (let i = 0; i < s.rotation; i++) await page.locator('[data-act=rotate]').click();
      if (s.flip) await page.locator('[data-act=flip]').click();
      await page.locator(`#cell-${s.anchor[0]}-${s.anchor[1]}`).click();
    }
    await page.locator('.submit').click(); await page.waitForSelector('.result-card'); await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/${PREFIX}-result-${w}x${h}-${dark ? 'dark' : 'light'}.png` });
  }
  await ctx.close();
}
for (const [w, h] of [[720, 512]]) for (const dark of [false, true]) {
  await fresh();
  const { ctx, page } = await open({ width: w, height: h }, dark, false);
  await page.goto(`${BASE}/splash.html`); await page.waitForSelector('.play-cta'); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/${PREFIX}-splash-${w}-${dark ? 'dark' : 'light'}.png` }); await ctx.close();
}
console.log(out.join('\n'));
await browser.close();
