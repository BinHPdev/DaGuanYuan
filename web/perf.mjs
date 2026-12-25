// Where the triangles and the time go: the ms a kind of thing costs is the best of several frames with and without it, half = at half resolution. Usage: node perf.mjs name:x,y,z,tx,ty,tz,fov ...   Counts do not depend on how busy the machine is; ms does.
import { chromium } from 'playwright';
const views = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto('http://localhost:5173/walk.html'); await p.waitForFunction(() => window.__walk, null, { timeout: 60000 }); await p.evaluate(() => document.querySelector('#enter').click()); await p.waitForTimeout(1200);
for (const v of views) {
  const [n, c] = v.split(':'), a = c.split(',').map(Number); await p.evaluate(async (a) => { await window.__walk.W.around(a[0], a[2], true); window.__walk.pose(...a); }, a); await p.waitForTimeout(2500);
  const r = await p.evaluate(() => { const { renderer, camera, W } = window.__walk, by = new Map(), seen = []; W.scene.traverse((o) => { if (o.isMesh && o.visible) { seen.push(o); if (!by.has(o.name)) by.set(o.name, []); by.get(o.name).push(o); } });
    const gl = renderer.getContext(), px = new Uint8Array(4), draw = () => { const t = performance.now(); renderer.render(W.scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    draw(); const best = (n) => { let m = 1e9; for (let i = 0; i < n; i++) m = Math.min(m, draw()); return m; }, all = renderer.info.render.triangles, T = best(16), pr = renderer.getPixelRatio(); renderer.setPixelRatio(pr / 2); const half = best(10); renderer.setPixelRatio(pr); const rows = [];
    for (const [name, os] of by) { const was = os.map((o) => o.visible); os.forEach((o) => (o.visible = false)); renderer.render(W.scene, camera); const cut = all - renderer.info.render.triangles; if (cut > all * .012 || /ground|water|sky|grass|sedge/.test(name)) rows.push([name || '?', cut, T - best(6)]); os.forEach((o, i) => (o.visible = was[i])); }
    return { all, ms: T.toFixed(1), half: half.toFixed(1), rows: rows.sort((x, y) => y[2] - x[2]).slice(0, 9) }; });
  console.log(n, 'triangles', (r.all / 1e6).toFixed(2) + 'M', r.ms + ' ms, half', r.half, '|', r.rows.map(([k, t, m]) => `${k} ${(t / 1e6).toFixed(2)}M ${m.toFixed(1)}ms`).join(', '));
}
await b.close();
