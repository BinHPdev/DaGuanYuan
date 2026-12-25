import { chromium } from 'playwright'; import fs from 'fs';
const [dir, a = 0, z = 1e9, gap = 6] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 960, height: 540 } });
await p.goto('http://localhost:5173/walk.html'); await p.waitForFunction(() => window.__walk, null, { timeout: 90000 }); await p.addStyleTag({ content: '#bar,#sound,#menu,#roam,#words,#hud{display:none!important}' }); await p.evaluate(() => { document.querySelector('#roam').click(); });
const L = await p.evaluate(() => window.__walk.tour.length); await p.evaluate(async (a) => { const { tour, W } = window.__walk; tour.paused = true; await W.around(...tour.where(a), true); tour.set(a); tour.paused = true; }, +a);
for (let d = +a; d < Math.min(L, +z); d += +gap) {
  const i = await p.evaluate(async (d) => { const { tour, W, me } = window.__walk; tour.paused = false; let n = 0, far = tour.s; while (tour.s < d && n++ < 6000) { tour.step(1 / 30); if (tour.s > far + 5) { far = tour.s; await W.around(me.x, me.z); await W.around(...tour.where(tour.s + 12)); } } tour.paused = true; await new Promise((r) => setTimeout(r, 420)); return [tour.s, me.x, me.z, me.yaw].map((v) => +v.toFixed(2)); }, d);
  await p.screenshot({ path: `${dir}/${String(Math.round(d)).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 82 }); fs.appendFileSync(dir + '/at.txt', Math.round(d) + ' ' + i.join(' ') + '\n');
}
await b.close();
