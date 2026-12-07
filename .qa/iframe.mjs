// Renders splash/game inside iframes of many sizes, reports visibility, console errors, and saves screenshots.
import { chromium } from 'playwright-core';
const BASE = process.env.BASE ?? 'http://127.0.0.1:4183';
const OUT = '/workspace/pocket-plot/screenshots';
const PREFIX = process.argv[2] ?? 'desktopfix';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'], headless: true });
const errs = []; const rows = [];
const sizes = [[560,512],[640,480],[700,512],[760,512],[900,512],[1200,512],[720,350],[720,300],[400,300],[360,400]];
for (const dark of [true, false]) for (const [w,h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w + 40, height: h + 40 }, colorScheme: dark ? 'dark' : 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(`${w}x${h} ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(`${w}x${h} ${m.text()}`); });
  await page.setContent(`<body style="margin:20px;background:#333"><iframe id=f src="${BASE}/splash.html" style="width:${w}px;height:${h}px;border:0;display:block"></iframe></body>`);
  const fr = page.frameLocator('#f');
  await fr.locator('.play-cta, .loading').first().waitFor({ timeout: 8000 }).catch(() => errs.push(`${w}x${h} no content`));
  await page.waitForTimeout(700);
  const f = page.frames()[1];
  const m = await f.evaluate((h) => {
    const vis = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), op: cs.opacity }; };
    return { splash: vis('.splash'), plot: vis('.sp-plot'), bed: vis('.bed'), cta: vis('.play-cta'), h1: vis('h1'), ih: innerHeight, sh: document.documentElement.scrollHeight };
  }, h);
  rows.push(`${dark?'dark':'light'} ${w}x${h} ${JSON.stringify(m)}`);
  await page.screenshot({ path: `${OUT}/${PREFIX}-iframe-${w}x${h}-${dark?'dark':'light'}.png`, clip: { x: 20, y: 20, width: w, height: h } });
  await ctx.close();
}
console.log(rows.join('\n')); console.log('ERRORS', errs);
await browser.close();
