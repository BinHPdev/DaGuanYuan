// Walk the 自动漫游 route in the page, faster than life, and check that it never stalls, jumps or spins. Usage: node tour-test.mjs [from stop] [to stop] [photo folder]
import { chromium } from 'playwright';
const [a = 0, z = 99, dir] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto('http://localhost:5173/walk.html'); await p.waitForFunction(() => window.__walk, null, { timeout: 90000 }); await p.evaluate(() => { document.querySelector('#roam').click(); window.__walk.tour.paused = true; });
const n = await p.evaluate(() => window.__walk.tour.stops.length); let bad = 0, whole = 0;
for (let k = +a; k < Math.min(n, +z); k++) {
  const r = await p.evaluate(async ([k, first]) => {
    const { tour, W, me } = window.__walk, q = tour.stops[k], from = k ? tour.stops[k - 1].s : 0; if (first) { await W.around(...tour.where(from), true); tour.set(from); if (k) while (tour.next < k) { tour.step(.05); } }
    tour.paused = false; let t = 0, still = 0, rise = 0, spin = 0, far = tour.s; for (; t < 400; t += 1 / 30) { if (tour.s > far + 5) { far = tour.s; await W.around(me.x, me.z); await W.around(...tour.where(tour.s + 12)); } const y = me.y, w = me.yaw, was = tour.s; tour.step(1 / 30); rise = Math.max(rise, Math.abs(me.y - y)); spin = Math.max(spin, Math.abs(Math.atan2(Math.sin(me.yaw - w), Math.cos(me.yaw - w)))); if (q.s - tour.s < .02) break; still = tour.s - was < 1e-4 ? still + 1 / 30 : 0; if (still > 25) break; }
    for (let i = 0; i < 90; i++) tour.step(1 / 30); tour.paused = true; return { name: q.name, len: q.s - from, t, still, rise: rise * 30, spin: spin * 30 * 57.3, off: Math.abs(W.floor(me.x, me.z) - me.y), at: [me.x, me.z].map((v) => +v.toFixed(1)) };
  }, [k, k === +a]);
  const ok = r.still < 25 && r.t < 399 && r.rise < 1.9 && r.spin < 80 && r.off < .1; bad += !ok; whole += r.t + 8; console.log(ok ? 'ok  ' : 'FAIL', k + 1, r.name, `${r.len.toFixed(0)} m ${r.t.toFixed(0)} s, climbs ${r.rise.toFixed(2)} m/s, turns ${r.spin.toFixed(0)}°/s`, r.at.join(',')); if (!ok && r.still >= 25) break;
  if (dir) { await p.waitForTimeout(1500); await p.screenshot({ path: `${dir}/s${String(k + 1).padStart(2, '0')}.png` }); }
}
console.log(errs.length ? 'errors: ' + [...new Set(errs)].slice(0, 5).join(' | ') : 'no page errors', bad ? `${bad} FAILED` : 'tour fine', `${(whole / 60).toFixed(1)} min`); await b.close(); process.exit(bad || errs.length ? 1 : 0);
