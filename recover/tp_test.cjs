const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
  await page.goto('http://127.0.0.1:8765/index.html');
  await page.waitForFunction('window.__wfReady === 1');
  await page.mouse.click(422, 130); await new Promise(r => setTimeout(r, 250));
  await page.click('#btn-play'); await new Promise(r => setTimeout(r, 150));
  await page.click('#btn-setup-go'); await new Promise(r => setTimeout(r, 2000));
  const pos = await page.evaluate(() => {
    const b = window.__battle, r = document.getElementById('game').getBoundingClientRect();
    const v = b._view(), z = v.z;
    b.weapon = 'teleport'; b._fire(70);
    return { left: r.left, top: r.top, sx: (b.cur.x - v.x0) * z, sy: (b.cur.y - v.y0) * z, wx: b.cur.x, wy: b.cur.y, z, phase: b.phase, banner: b.banner && b.banner.text };
  });
  const out = [];
  for (const dx of [80, 300, 500, 700]) {
    await page.mouse.click(pos.left + pos.sx + dx, pos.top + pos.sy);
    await new Promise(r => setTimeout(r, 250));
    const st = await page.evaluate(() => { const b = window.__battle; return { banner: b.banner && b.banner.text, mark: b.pendingMark && { x: Math.round(b.pendingMark.x), y: Math.round(b.pendingMark.y) }, cur: { x: Math.round(b.cur.x), y: Math.round(b.cur.y) }, tp: b.ammo.teleport, phase: b.phase }; });
    out.push({ dx, ...st });
    await page.evaluate(() => { const b = window.__battle; b.pendingMark = null; });
  }
  console.log(JSON.stringify({ pos, out }, null, 1));
  await browser.close();
})();
