// Run from web with node compare.mjs <url> <output-directory>
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:5173/';
const V = (pos, target) => ({ pos, target });
const shots = [
  ['bridge', V([-18, 3, 82], [0, 3, 76]), 0],
  ['court', V([15, 4.5, -91], [10, 5, -112]), 0],
  ['gate', V([0, 2, 164], [0, 3, 148]), 0],
  ['garden', V([-55, 2.6, 69], [-58, 3, 50]), 0],
  ['water', V([10, 2, -20], [10, 4, -77]), 0],
  ['crabapple', V([100, 2.7, 64], [94, 4, 73]), 0],
  ['steps', V([18, 3.2, -86], [12, 3.5, -100]), 0],
  ['lake', V([-24, 7, 8], [-40, 1, -6]), 0],
  ['rain', V([-18, 3, 82], [0, 3, 76]), 4],
];
if (!process.argv[3]) throw new Error('Supply URL and output directory');
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on("pageerror", console.error); p.on("console", m=>{if(m.type()==="error")console.error(m.text())});
p.on("response", r => { if (r.status() >= 400) console.error(r.status(), r.url()); });
await p.goto(url, { waitUntil: 'commit', timeout: 120000 });
await p.waitForFunction(() => window.__dgy && document.getElementById('loading').hidden, null, { timeout: 120000 });
await p.addStyleTag({ content: '#title,#tools,#card,#tour,#minimap,#hint,#labels,#walkpad{display:none!important}' });
for (const [id, v, t] of shots) {
  if (process.argv[4] && !process.argv[4].split(',').includes(id)) continue;
  await p.evaluate(([v, t]) => {
    const d = window.__dgy, C = d.camera.position.constructor;
    d.setMode('orbit'); d.applyTime(t);
    d.flyTo({ pos: new C(...v.pos), target: new C(...v.target) }, 0.01);
  }, [v, t]);
  await p.waitForTimeout(1800);
  await p.screenshot({ path: `${process.argv[3]}/${id}.png` });
}
await b.close();
