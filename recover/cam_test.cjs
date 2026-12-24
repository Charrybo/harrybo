const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome', headless: 'new', args: ['--no-sandbox'] });
  const out = {};
  for (const [name, w, h] of [['portrait', 360, 640], ['landscape', 844, 390]]) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await page.goto('http://127.0.0.1:8765/index.html', { waitUntil: 'load' });
    await page.waitForFunction('window.__wfReady === 1');
    await page.mouse.click(w / 2, h / 3); await new Promise(r => setTimeout(r, 300));
    await page.click('#btn-play'); await new Promise(r => setTimeout(r, 200));
    await page.click('#btn-setup-go'); await new Promise(r => setTimeout(r, 1500));
    const gate = await page.$eval('#rotate-gate', el => getComputedStyle(el).display !== 'none');
    if (gate) { try { await page.click('#btn-use-portrait'); } catch (e) {} }
    await page.waitForFunction('window.__battle && (window.__battle.phase === "control" || window.__battle.phase === "start")', { timeout: 12000 });
    await new Promise(r => setTimeout(r, 800));
    const info = await page.evaluate(() => {
      const b = window.__battle, r = document.getElementById('game').getBoundingClientRect();
      const v = b._view(), z = b._baseZ() * b.zoom;
      const sx = (b.cur.x - v.x0) * z, sy = (b.cur.y - v.y0) * z;
      const rect = (id) => { const e = document.getElementById(id); if (!e) return null; const q = e.getBoundingClientRect(); return { x: Math.round(q.x), y: Math.round(q.y), w: Math.round(q.width), h: Math.round(q.height), visible: getComputedStyle(e).display !== 'none' }; };
      return { baseZ: +b._baseZ().toFixed(2), zoom: +b.zoom.toFixed(2), worm: { x: Math.round(sx), y: Math.round(sy) }, canvas: { w: Math.round(r.width), h: Math.round(r.height) }, weapon: rect('weapon-btn'), pause: rect('pause-btn'), aim: rect('aim-slide'), phase: b.phase };
    });
    await page.screenshot({ path: `/workspace/recover/shot-${name}.png` });
    out[name] = info;
    await page.close();
  }
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
