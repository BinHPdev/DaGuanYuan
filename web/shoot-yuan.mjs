// Views of the continuous garden. Usage: node shoot-yuan.mjs <outdir> [name:x,y,z,tx,ty,tz,fov ...]   (no view: every spot, at eye height)
import { chromium } from 'playwright';
const [out, ...views] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } }), errs = []; p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 900)); }); p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
const first = views[0]?.split(':')[1].split(',').map(Number), t = Date.now(); await p.goto('http://localhost:5173/walk.html' + (process.env.TO ? `?to=${process.env.TO}` : '')); const ok = await p.waitForFunction(() => window.__walk, null, { timeout: 60000 }).catch(() => null); console.log('loaded', !!ok, Date.now() - t, 'ms');
if (ok) {
  await p.evaluate(() => document.querySelector('#enter').click()); await p.waitForTimeout(1500);
  if (!views.length) views.push(...await p.evaluate(() => window.__walk.W.J.spots.map((s) => `${s.id}:s,${s.at}`)));
  for (const v of views) {
    const [n, c] = v.split(':'), a = c.split(',').map(Number);
    const at = await p.evaluate(async (a) => { const { W, me } = window.__walk; if (Number.isNaN(a[0])) { const [, x, z, yaw] = a; await W.around(x, z, true); const y = W.floor(x, z); window.__walk.pose(x, y + 1.62, z, x - Math.sin(yaw), y + 1.72, z - Math.cos(yaw), 60); return y; } await W.around(a[0], a[2], true); window.__walk.pose(...a); }, a.map((x) => (Number.isNaN(x) ? NaN : x)));
    await p.waitForTimeout(2200); console.log(n, 'floor', at?.toFixed?.(2), JSON.stringify(await p.evaluate(() => window.__walk.stats()))); await p.screenshot({ path: `${out}/${n}.png`, timeout: 90000 });
  }
}
console.log([...new Set(errs)].slice(0, 12).join('\n')); await b.close();
