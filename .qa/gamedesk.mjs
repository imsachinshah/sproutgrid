import { chromium } from 'playwright-core';
const BASE = process.env.BASE ?? 'http://127.0.0.1:4183'; const OUT = '/workspace/pocket-plot/screenshots';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: true });
const errs = [];
for (const [w,h] of [[1440,900],[1280,720],[1024,600],[900,700],[760,512],[640,480],[720,350]]) for (const dark of [true,false]) {
  const ctx = await b.newContext({ viewport: { width: w+40, height: h+40 }, colorScheme: dark ? 'dark':'light' }); const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(`${w}x${h} ${e.message}`));
  await page.setContent(`<body style="margin:20px;background:#333"><iframe id=f src="${BASE}/index.html" style="width:${w}px;height:${h}px;border:0;display:block"></iframe></body>`);
  await page.frameLocator('#f').locator('.board .cell').first().waitFor({ timeout: 8000 }).catch(() => errs.push(`${w}x${h} no board`));
  await page.waitForTimeout(500);
  const m = await page.frames()[1].evaluate(() => { const r = (s) => { const e = document.querySelector(s); const x = e.getBoundingClientRect(); return `${Math.round(x.width)}x${Math.round(x.height)} b${Math.round(x.bottom)}`; }; return `board ${r('.board')} submit ${r('.submit')} sh ${document.documentElement.scrollHeight} sw ${document.documentElement.scrollWidth}/${innerWidth}`; });
  console.log(w, h, dark ? 'dark' : 'light', m);
  if (!(w===640||w===720)) await page.screenshot({ path: `${OUT}/desktopfix-game-${w}x${h}-${dark?'dark':'light'}.png`, clip: { x: 20, y: 20, width: w, height: h } });
  await ctx.close();
}
console.log('ERRORS', errs); await b.close();
