const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/root/.cache/puppeteer/chrome/linux-155.0.8059.39/chrome-linux64/chrome', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
  await page.goto('http://127.0.0.1:8765/index.html');
  await page.waitForFunction('window.__wfReady === 1');
  await page.mouse.click(422, 130); await new Promise(r => setTimeout(r, 250));
  await page.click('#btn-play'); await new Promise(r => setTimeout(r, 150));
  await page.click('#btn-setup-go'); await new Promise(r => setTimeout(r, 2200));
  const out = await page.evaluate(() => {
    const B = window.__battle.constructor, cv = document.getElementById('game');
    const rows = [];
    for (let m = 0; m < 2; m++) {
      const b = new B(cv, { mode: 'classic', vs: 'ai', diff: 'easy', count: 4, turnTime: 20, map: 'random', side: 0 }, {});
      b.running = true; b.paused = true; b.playerTeam = -1; b._rollWind(true); b._beginTurn();
      let turns = 0, noShot = 0, miss = 0, shots = 0, dmg = 0, aborts = 0;
      let shot = false, tdmg = 0;
      const of = b._fire.bind(b); b._fire = (p) => { shots++; shot = true; return of(p); };
      const oh = b._hurt.bind(b); b._hurt = (w, d, ...a) => { if (w.team !== b.turnTeam) { tdmg += d; dmg += d; } return oh(w, d, ...a); };
      const ob = b._beginTurn.bind(b); b._beginTurn = () => { turns++; shot = false; tdmg = 0; return ob(); };
      const on = b._nextTurn.bind(b); b._nextTurn = () => { if (!shot) noShot++; else if (tdmg === 0) miss++; return on(); };
      const oa = b._aiAbort.bind(b); b._aiAbort = () => { aborts++; return oa(); };
      let g = 0; while (!b.ended && g++ < 18000) b.tick();
      rows.push({ turns, shots, noShot, miss, noDmg: noShot + miss, aborts, dmg: Math.round(dmg) });
      b.destroy();
    }
    return rows;
  });
  console.log(JSON.stringify(out));
  await browser.close();
})();
