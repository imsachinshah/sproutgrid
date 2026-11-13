// Compare old vs new Reddit (devvit-mode) bundles under mobile-ish throttling.
import { chromium } from '/home/box/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs';
const targets = { old: 'http://127.0.0.1:4184', new: 'http://127.0.0.1:4183' };
const RUNS = 5;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'], headless: true });

async function load(base, path, readySel) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 512 } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let js = 0, css = 0, total = 0;
  cdp.on('Network.loadingFinished', () => {});
  page.on('response', async (r) => {
    try { const len = (await r.body()).length; total += len; if (r.url().endsWith('.js')) js += len; if (r.url().endsWith('.css')) css += len; } catch {}
  });
  await page.addInitScript(() => {
    window.__lcp = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  const t0 = Date.now();
  await page.goto(base + path);
  await page.waitForSelector(readySel, { timeout: 30000 });
  const ready = Date.now() - t0;
  await page.waitForTimeout(300);
  const m = await page.evaluate(() => ({ lcp: Math.round(window.__lcp), dcl: Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd) }));
  // Drag-follow cost on the plot (game only): 120 pointer moves.
  let drag = null;
  if (path.includes('index')) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.send('Performance.enable');
    const b = await page.locator('.board').boundingBox();
    const before = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    await page.mouse.move(b.x + 5, b.y + 5);
    for (let i = 0; i < 120; i++) {
      const t = i / 119;
      await page.mouse.move(b.x + 5 + t * (b.width - 10), b.y + 5 + ((i * 37) % 100) / 100 * (b.height - 10));
    }
    await page.waitForTimeout(100);
    const after = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    drag = { scriptMs: Math.round((after.ScriptDuration - before.ScriptDuration) * 1000), layouts: after.LayoutCount - before.LayoutCount, styleRecalcs: after.RecalcStyleCount - before.RecalcStyleCount, layoutMs: Math.round((after.LayoutDuration - before.LayoutDuration) * 1000) };
  }
  await ctx.close();
  return { ready, ...m, jsKB: +(js / 1024).toFixed(1), cssKB: +(css / 1024).toFixed(1), totalKB: +(total / 1024).toFixed(1), drag };
}
const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const out = {};
for (const [name, base] of Object.entries(targets)) {
  for (const [label, path, sel] of [['splash', '/splash.html', '.play-cta'], ['game', '/index.html', '.board .cell']]) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await load(base, path, sel));
    out[`${name}.${label}`] = {
      readyMs: median(runs.map((r) => r.ready)), lcpMs: median(runs.map((r) => r.lcp)), dclMs: median(runs.map((r) => r.dcl)),
      jsKB: runs[0].jsKB, cssKB: runs[0].cssKB, totalKB: runs[0].totalKB,
      drag: runs[0].drag && { scriptMs: median(runs.map((r) => r.drag.scriptMs)), layouts: median(runs.map((r) => r.drag.layouts)), styleRecalcs: median(runs.map((r) => r.drag.styleRecalcs)), layoutMs: median(runs.map((r) => r.drag.layoutMs)) },
    };
  }
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
