// Walks the garden on foot with the page's own keys and collision: from the gate through the rock hill to 沁芳亭, then from the nearest place into every room.
// Usage: node walk-test.mjs [part] [parts]   (vite must be running on 5173; parts let several browsers share the rooms) ; node walk-test.mjs fps
import { chromium } from 'playwright';
const [mode = '0', parts = '1'] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); await p.goto('http://localhost:5173/walk.html?to=zhengmen'); await p.waitForFunction(() => window.__walk, null, { timeout: 90000 }); await p.evaluate(() => document.querySelector('#enter').click());
await p.evaluate(() => {
  const { me, W, step } = window.__walk, near = (a, c) => Math.abs(a - c) < .42;
  near.n = near.at = 0;
  /** Shortest way over the walking grid from (x, z) to (tx, tz), as waypoints; null when there is none within the box around both. */
  window.way = (x, z, tx, tz, D = 0.15, pad = 14, room = null) => {   // with a room: to the first place in it where one can stand, for its middle may hold a table
    const mid = (v) => (Math.floor(v / D) + .5) * D, x0 = mid(Math.min(x, tx) - pad), z0 = mid(Math.min(z, tz) - pad), w = Math.ceil((Math.abs(x - tx) + 2 * pad) / D), h = Math.ceil((Math.abs(z - tz) + 2 * pad) / D), F = new Float32Array(w * h).fill(NaN), at = (i, j) => { const k = j * w + i; if (Number.isNaN(F[k])) F[k] = W.floor(x0 + i * D, z0 + j * D); return F[k]; };
    const s = Math.round((z - z0) / D) * w + Math.round((x - x0) / D), inside = (l) => { const dx = x0 + (l % w) * D - room.at[0], dy = -(z0 + ((l / w) | 0) * D) - room.at[1], [a, c] = room.u; return Math.abs(dx * a + dy * c) < room.half[0] - .4 && Math.abs(dy * a - dx * c) < room.half[1] - .4; }, prev = new Int32Array(w * h).fill(-1); prev[s] = s; let q = [s], t = room ? -1 : Math.round((tz - z0) / D) * w + Math.round((tx - x0) / D);
    const roomy = (i, j) => { for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (i + a >= 0 && j + c >= 0 && i + a < w && j + c < h && !near(at(i + a, j + c), at(i, j))) return false; return true; };
    for (const strict of [true, false]) { prev.fill(-1); prev[s] = s; q = [s];
      while (q.length && !(prev[t] >= 0)) { const nq = []; for (const k of q) { const i = k % w, j = (k / w) | 0, f = at(i, j); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = i + a, n = j + c, l = n * w + m; if (m < 0 || n < 0 || m >= w || n >= h || prev[l] >= 0) continue; const g = at(m, n); if (g > -5 && near(g, f) && (!strict || l === t || roomy(m, n))) { prev[l] = k; nq.push(l); if (room && t < 0 && inside(l)) t = l; } } } q = nq; }
      if (prev[t] >= 0) break; }
    if (!(prev[t] >= 0)) return null; const P = []; for (let k = t; k !== s; k = prev[k]) P.push([x0 + (k % w) * D, z0 + ((k / w) | 0) * D]); return P.reverse();
  };
  /** Follow the waypoints with W held down; the metres left at the end. When a corner stops the walker, go back a little and keep closer to the line, as anyone would. */
  window.follow = (P) => { let i = 0, best = 1e9, still = 0, tol = .3; for (let n = 0; i < P.length && n < 60000; n++) { const [x, z] = P[i], d = Math.hypot(x - me.x, z - me.z); if (d < tol) { i++; best = 1e9; still = 0; if (i > near.at) tol = .3; continue; } if (d < best - .01) { best = d; still = 0; } else if (++still > 45) { near.at = i + 12; i = Math.max(0, i - 8); tol = .07; best = 1e9; still = 0; if (++near.n > 60) break; } me.yaw = Math.atan2(me.x - x, me.z - z); step(tol < .1 ? 1 / 90 : 1 / 30); } near.n = 0; near.at = 0; const [x, z] = P.at(-1); return Math.hypot(x - me.x, z - me.z); };
});
if (mode === 'fps') {
  for (const s of await p.evaluate(() => window.__walk.W.J.spots.map((s) => [s.id, ...s.at]))) { await p.evaluate(async ([, x, z, yaw]) => { const { W, me } = window.__walk; await W.around(x, z, true); me.x = x; me.z = z; me.yaw = yaw; me.y = W.floor(x, z); }, s); await p.waitForTimeout(3000); console.log(s[0], JSON.stringify(await p.evaluate(() => window.__walk.stats()))); }
} else {
  await p.keyboard.down('KeyW'); let bad = 0; const say = (n, d) => { if (d === null || !(d < .5)) bad++; console.log(d !== null && d < .5 ? 'ok  ' : 'FAIL', n, d?.toFixed?.(2) ?? 'no way'); };
  if (mode === '0') {  // gate, cave, pavilion: through given points, so that the side roads cannot stand in for the cave
    const way = [[0, 169], [0, 150], [0, 143], [-1, 136.5], ...(process.env.CAVE || '').split(' ').filter(Boolean).map((s) => s.split(',').map(Number)), [.6, 116], [0, 101]];
    for (let i = 1; i < way.length; i++) { const [[x, z], [tx, tz]] = [way[i - 1], way[i]]; const d = await p.evaluate(async ([x, z, tx, tz, first]) => { const { W, me } = window.__walk; await W.around(tx, tz, true); if (first) { me.x = x; me.z = z; me.y = W.floor(x, z); } const P = window.way(me.x, me.z, tx, tz, 0.15, 3); return P ? window.follow(P) : null; }, [x, z, tx, tz, i === 1]); say(`${way[i - 1]} -> ${way[i]}`, d); }
  }
  const rooms = await p.evaluate(() => window.__walk.W.rooms.map((r) => [r.name, r.at[0], -r.at[1], r])), spots = await p.evaluate(() => window.__walk.W.J.spots.map((s) => [s.name, ...s.at]));
  for (const [i, [n, x, z, room]] of rooms.entries()) { if (i % +parts !== +mode) continue; if (process.env.ONLY && !process.env.ONLY.split(',').includes(n)) continue; const s = spots.filter((s) => s[0] !== '正門').sort((a, c) => Math.hypot(a[1] - x, a[2] - z) - Math.hypot(c[1] - x, c[2] - z)); let d = null, from; tries: for (from of s.slice(0, 3)) for (const pad of [14, 45]) { d = await p.evaluate(async ([x, z, tx, tz, room, pad]) => { const { W, me } = window.__walk; await W.around(x, z, true); await W.around(tx, tz, true); me.x = x; me.z = z; me.y = W.floor(x, z); const P = window.way(x, z, tx, tz, 0.15, pad, room); return P ? window.follow(P) : null; }, [from[1], from[2], x, z, room, pad]); if (d !== null && d < .5) break tries; if (process.env.V) console.log('   ', from[0], n, 'pad', pad, d, await p.evaluate(() => [window.__walk.me.x, window.__walk.me.z, window.__walk.me.y])); } say(`${from[0]} -> ${n}`, d); }
  console.log(bad ? `${bad} FAILED` : 'all reached');
}
if (errs.length) console.log('ERRORS', errs.join('\n')); await b.close();
