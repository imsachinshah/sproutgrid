import { chromium } from 'playwright-core';
const BASE = process.env.BASE ?? 'http://127.0.0.1:4183';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: true });
for (const sandbox of ['', 'sandbox="allow-scripts"', 'sandbox="allow-scripts allow-same-origin allow-forms allow-popups"']) {
  for (const reduce of ['no-preference', 'reduce']) {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, colorScheme: 'dark', reducedMotion: reduce });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
    await page.route('**/*', (r) => r.continue());
    // serve the iframe from a different origin (localhost vs 127.0.0.1) like Reddit's webview domain
    await page.goto('http://127.0.0.1:4183/__stats');
    await page.setContent(`<iframe id=f ${sandbox} src="http://localhost:4183/splash.html" style="width:720px;height:512px;border:0"></iframe>`);
    await page.waitForTimeout(2500);
    const f = page.frames().find((x) => x.url().includes('splash.html'));
    const m = f ? await f.evaluate(() => ({ root: document.getElementById('root').innerHTML.length, cta: !!document.querySelector('.play-cta'), op: getComputedStyle(document.querySelector('.splash') || document.body).opacity })).catch((e) => String(e)) : 'noframe';
    console.log(JSON.stringify({ sandbox, reduce, m, errs }));
    await ctx.close();
  }
}
await browser.close();
