// Screenshots, speed and a real keyboard walk of walk.html. Usage: node shoot-walk.mjs <url> <outdir> [name:x,y,z,tx,ty,tz,fov ...]
import { chromium } from 'playwright';
const [url, out, ...views] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } }), errs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 900)); }); p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
const t = Date.now(); await p.goto(url); const ok = await p.waitForFunction(() => window.__walk, null, { timeout: 60000 }).catch(() => null); console.log('loaded', !!ok, Date.now() - t, 'ms');
if (ok) {
  await p.click('#enter'); await p.waitForTimeout(1500);
  if (!views.length) views.push(...Object.entries(await p.evaluate(() => window.__walk.W.J.views)).map(([k, v]) => `${k}:${v}`));
  for (const v of views) { const [n, c] = v.split(':'); await p.evaluate((a) => window.__walk.pose(...a), c.split(',').map(Number)); await p.waitForTimeout(2500); console.log(n, JSON.stringify(await p.evaluate(() => window.__walk.stats()))); await p.screenshot({ path: `${out}/${n}.png` }); }
  await p.evaluate(() => window.__walk.free()); const at = () => p.evaluate(() => { const m = window.__walk.me; return [m.x, m.y, m.z].map((v) => +v.toFixed(2)); });
  console.log('start', await at()); await p.keyboard.down('KeyW'); for (let i = 0; i < 5; i++) { await p.waitForTimeout(2500); console.log('walk', await at(), JSON.stringify(await p.evaluate(() => window.__walk.stats()))); } await p.keyboard.up('KeyW'); await p.screenshot({ path: `${out}/walked.png` });
}
console.log([...new Set(errs)].slice(0, 12).join('\n')); await b.close();
