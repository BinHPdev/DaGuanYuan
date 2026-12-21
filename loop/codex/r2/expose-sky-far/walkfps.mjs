// usage: node walkfps.mjs <url> <repoRoot>
const [url, root] = process.argv.slice(2);
const { chromium } = await import(root + '/web/node_modules/playwright/index.mjs');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(url, { waitUntil: 'commit', timeout: 120000 });
await page.waitForFunction(() => window.__dgy && document.getElementById('loading')?.hidden, null, { timeout: 180000 });
const res = await page.evaluate(async () => {
  const d = window.__dgy; d.applyTime(0); await d.skyReady; d.setMode('walk');
  const pose = (t) => { const x = 14, z = 0 - 1.3 * t; const f = d.walkMap.floor(x, z); const fl = Number.isFinite(f) ? f : 1.11; d.setWalkPose(x, fl + 1.62, z, -26, fl + 2, -36 - 1.3 * t); return Number.isFinite(f); };
  pose(0); await new Promise(r => setTimeout(r, 2500));
  return await new Promise(res => { let n = 0, ok = 0; const s = performance.now(); const dts = []; let last = s;
    const f = () => { const now = performance.now(); dts.push(now - last); last = now; const t = (now - s) / 1000; if (pose(t)) ok++; n++;
      if (t < 5) requestAnimationFrame(f); else { dts.sort((a,b)=>a-b); res({ fps: n / t, frames: n, onFloor: ok, p95ms: dts[Math.floor(dts.length*0.95)], maxms: dts[dts.length-1] }); } };
    requestAnimationFrame(f); });
});
console.log(JSON.stringify({ ...res, errors: errors.length }));
await browser.close();
