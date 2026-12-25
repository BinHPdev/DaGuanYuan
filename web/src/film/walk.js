// First-person walk. The whole garden, starting at ?to=<spot>; or a single scene with its own hour and light, ?at=<place>.
import * as THREE from 'three';
import { load } from './scene.js';
import { loadGarden } from './garden.js';
import { time } from './look.js';
import { soundscape } from '../soundscape.js';
import { makeTour } from './tour.js';
import route from './tour.json';

const $ = (id) => document.getElementById(id), EYE = 1.62;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); document.body.prepend(renderer.domElement);
renderer.toneMapping = THREE.AgXToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
const camera = new THREE.PerspectiveCamera(55, 1, .1, 3200), me = { x: 0, z: 0, y: 0, yaw: 0, pitch: .05, vx: 0, vz: 0, bob: 0 }, top = Math.min(devicePixelRatio, 1.5); let ratio = top;
const size = () => { camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 72 : 55; camera.updateProjectionMatrix(); renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); }; addEventListener('resize', size); size();

const NAMES = { zhengmen: '正門', qinfang: '沁芳亭', xiaoxiang: '瀟湘館', yihong: '怡紅院', xingqin: '省親別墅·元宵夜' }, ask = new URLSearchParams(location.search), single = ask.get('at') in NAMES ? ask.get('at') : null, go = (k) => { location.search = k === 'night' || k === 'day' ? `?${k === 'night' ? 'at' : 'to'}=xingqin&from=${[me.x + (k === 'night' ? -10 : 10), me.z + (k === 'night' ? 114 : -114), me.yaw].map((v) => v.toFixed(2))}` : `?at=${k}`; };
// 省親別墅 can be seen by day, in the garden, or on the night of the visit, a scene of its own on the same ground: one steps from one to the other where one stands.
const from = ask.get('from')?.split(',').map(Number), stood = from?.length === 3 && from.every(Number.isFinite) ? from : null, COURT = (x, z) => Math.abs(x - 10) < 21 && z > -145 && z < -70;
const yuan = single ? null : await fetch('./film/yuan/index.json').then((r) => (r.headers.get('content-type')?.includes('json') ? r.json() : null)).catch(() => null), here = yuan ? 'yuan' : single || 'qinfang', spot = yuan && (yuan.spots.find((s) => s.id === ask.get('to')) || yuan.spots[0]);
const link = (n, href, on) => { const a = document.createElement('a'); a.textContent = n; a.href = href; if (on) a.setAttribute('aria-current', 'page'); $('places').append(a); return a; }, title = yuan ? spot.name : NAMES[here];
if (yuan) { for (const s of yuan.spots) link(s.name, `?to=${s.id}`, s === spot).onclick = (e) => { if (walking) { e.preventDefault(); travel(s); } }; link(NAMES.xingqin, '?at=xingqin'); } else for (const [k, n] of Object.entries(NAMES)) link(n, here === 'xingqin' && k !== here ? `?to=${k}` : `?at=${k}`, k === here);
$('gate').querySelector('h1').textContent = title; document.title = `${title} · 游园`;
const shown = (p) => { $('enter').textContent = `正在布景 ${Math.round(p * 100)}%`; }, W = yuan ? await loadGarden('./film/yuan/', renderer, shown, stood || spot.at) : await load(`./film/${here}/`, renderer, shown); if (yuan) W.J.text = spot.text;
const { J } = W; renderer.toneMappingExposure = 2 ** J.exposure; $('gate').querySelector('p').textContent = J.text; [me.x, me.z, me.yaw] = stood && W.floor(stood[0], stood[1]) > -5 ? stood : J.start;
const audio = soundscape(), keys = new Set(), stick = { x: 0, y: 0 }; let walking = false, held = null;
async function travel(s) { tour?.on && tour.stop(); $('menu').textContent = '正在前往'; await W.around(s.at[0], s.at[1], true); [me.x, me.z, me.yaw] = s.at; me.y = W.floor(me.x, me.z); me.pitch = .05; document.body.classList.remove('list'); $('menu').textContent = '去别处'; }
$('menu').onclick = () => document.body.classList.toggle('list');
addEventListener('keydown', (e) => { if (tour?.on) { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && e.target.tagName !== 'BUTTON') $('pause').click(); return; } if (/^(Arrow|Key[WASD]$)/.test(e.code)) tour.stop(); } keys.add(e.code); if (/^Arrow|Space/.test(e.code)) e.preventDefault(); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const cv = renderer.domElement; cv.onpointerdown = (e) => { held = e.pointerId; cv.setPointerCapture(held); cv.style.cursor = 'grabbing'; }; cv.onpointerup = cv.onpointercancel = () => { held = null; cv.style.cursor = ''; };
cv.onpointermove = (e) => { if (e.pointerId !== held) return; if (tour?.on) return tour.turn(e.movementX * .0032, e.movementY * .0028); me.yaw += e.movementX * .0032; me.pitch = THREE.MathUtils.clamp(me.pitch + e.movementY * .0028, -1.3, 1.3); };
const pad = $('stick'), push = (e) => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left - 58) / 42, y = (e.clientY - r.top - 58) / 42, k = Math.max(1, Math.hypot(x, y)); stick.x = x / k; stick.y = y / k; pad.firstElementChild.style.transform = `translate(${stick.x * 36}px,${stick.y * 36}px)`; };
pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); push(e); pad.onpointermove = push; }; pad.onpointerup = pad.onpointercancel = () => { pad.onpointermove = null; stick.x = stick.y = 0; pad.firstElementChild.style.transform = ''; };
let loud = true; const sound = (v) => { loud = v; audio.enable(v ? .8 : 0); $('sound').textContent = v ? '水声：开' : '水声：关'; $('sound').setAttribute('aria-pressed', v); }; $('sound').onclick = () => sound(!loud);
$('enter').onclick = () => { walking = true; $('gate').classList.add('gone'); $('hud').hidden = matchMedia('(pointer: coarse)').matches; pad.hidden = !$('hud').hidden; $('sound').hidden = false; $('menu').hidden = !yuan; if (yuan) document.body.append($('places'), $('roam')); sound(true); setTimeout(() => { $('hud').hidden = true; }, 9000); cv.focus(); };
me.y = W.floor(me.x, me.z);

// 自动漫游: the walk goes by itself. Any walking key takes over on the spot; dragging only turns the head for a while.
const ROMAN = (n) => { const d = '〇一二三四五六七八九', t = (n / 10) | 0, o = n % 10; return n < 10 ? d[n] : (t > 1 ? d[t] : '') + '十' + (o ? d[o] : ''); };
const words = (q) => { const w = $('words'); w.classList.toggle('on', !!q); if (!q) return; w.children[0].textContent = q.name; w.children[1].textContent = q.text; w.children[2].textContent = q.ch ? `第${ROMAN(q.ch)}回` : ''; };
const tour = yuan ? makeTour(route, W, me, EYE, words, () => {}) : null, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); let was = false, still = 0, going = 0;
async function roam(d) { const id = ++going, [x, z] = tour.where(d); tour.on && tour.stop(); $('veil').classList.add('on'); await Promise.all([W.around(x, z, true), wait(480)]); if (id !== going) return; tour.set(d); $('veil').classList.remove('on'); }
const hop = (n) => { const k = Math.min(tour.stops.length - 1, Math.max(0, n)); roam(Math.max(0, tour.stops[k].s - (k ? 6 : 0))); };
if (tour) {
  $('roam').onclick = () => { if (tour.on) return tour.stop(); const first = !walking; if (first) $('enter').click(); $('hud').hidden = true; const [d, far] = tour.nearest(); if (first && spot.id === 'zhengmen' && !stood) tour.set(0); else if (far < .6) tour.set(d); else roam(d); };
  $('prev').onclick = () => hop(tour.next - 1); $('next').onclick = () => hop(tour.next + (tour.stops[tour.next] && tour.stops[tour.next].s - tour.s < 7 ? 1 : 0));
  $('pause').onclick = () => { tour.paused = !tour.paused; $('pause').textContent = tour.paused ? '继续' : '暂停'; }; $('rate').onclick = () => { tour.rate = tour.rate > 1 ? 1 : 2; $('rate').textContent = tour.rate > 1 ? '慢走' : '快走'; };
  addEventListener('click', (e) => { if (e.detail && e.target.tagName === 'BUTTON') e.target.blur(); });  // after a click with the mouse the space bar is for pausing again
  for (const e of ['pointermove', 'pointerdown', 'keydown']) addEventListener(e, () => { still = 0; });
}
function touring(dt) {  // the page follows the state of the walk
  if (!tour) return; if (tour.on !== was) { was = tour.on; still = 0; $('bar').hidden = !was; $('roam').textContent = was ? '自己走' : '自动漫游'; $('pause').textContent = '暂停'; pad.hidden = was || !matchMedia('(pointer: coarse)').matches; if (was) document.body.classList.remove('list'); }
  still += dt; document.body.classList.toggle('watch', was && still > 3.5 && !tour.paused && !document.body.classList.contains('list'));
}

const can = (x, z) => { const f = W.floor(x, z); return f > -5 && Math.abs(f - me.y) < .42; };
function step(dt) {
  const fw = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - stick.y, sd = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stick.x;
  const l = Math.max(1, Math.hypot(fw, sd)), v = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.4 : 1.65, s = Math.sin(me.yaw), c = Math.cos(me.yaw), k = 1 - Math.exp(-dt * 9);
  me.vx += ((-s * fw + c * sd) / l * v - me.vx) * k; me.vz += ((-c * fw - s * sd) / l * v - me.vz) * k; const ox = me.x, oz = me.z, dx = me.vx * dt, dz = me.vz * dt;
  if (can(me.x + dx, me.z + dz)) { me.x += dx; me.z += dz; } else if (can(me.x + dx, me.z)) me.x += dx; else if (can(me.x, me.z + dz)) me.z += dz;
  const went = Math.hypot(me.x - ox, me.z - oz); me.y += (W.floor(me.x, me.z) - me.y) * (1 - Math.exp(-dt * 11)); me.bob += went * 4.1; return went;
}
// Indoors the eye opens up, more in a dim study than in a hall full of lamps. How far inside a room the walker stands: 0 at the door, 1 a step beyond it.
const rooms = W.rooms || J.rooms || [], gain = (lum) => Math.min(1.9, Math.max(0, 2.15 - J.exposure + .85 * Math.log2(.021 / (lum || .021))));
const indoors = (p) => { let e = 0, in_ = 0; for (const { at, u, half, h, lum } of rooms) { const dx = p.x - at[0], dy = -p.z - at[1], y = p.y - at[2]; if (y < 0 || y > h) continue; const k = Math.min(1, Math.min(half[0] - Math.abs(dx * u[0] + dy * u[1]), half[1] - Math.abs(dy * u[0] - dx * u[1])) + .4); if (k > in_) { in_ = k; e = k * gain(lum); } } return [e, in_]; };
let ev = 0, day = 0; const adapt = (dt) => { const [e, k] = indoors(camera.position), f = 1 - Math.exp(-dt * 2.2); ev += (e - ev) * f; day += (k - day) * f; W.paper?.setRGB(.8, .8, .75).multiplyScalar(.05 + .12 * day); renderer.toneMappingExposure = 2 ** (J.exposure + ev); };
const NIGHT = ['night', '入夜，看元宵灯火（E）'], DAY = ['day', '天亮，回到园中（E）']; let open = null; $('door').onclick = () => go(open[0]); addEventListener('keydown', (e) => { if (e.code === 'KeyE' && open) go(open[0]); });
let tick = 0, last = performance.now(), slow = 0, n = 0, acc = 0, fps = 0, frozen = false;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000), raw = now - last; last = now; time.value += dt; const went = walking && !frozen ? (tour?.on ? tour.step(dt) : step(dt)) : 0; if (walking) touring(dt);
  if (!frozen) { camera.position.set(me.x, me.y + EYE + Math.sin(me.bob) * .012, me.z); camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ'); } camera.updateMatrixWorld();
  if (yuan && !(tick++ % 20)) W.around(camera.position.x, camera.position.z);
  adapt(frozen ? 9 : dt); W.cull(camera); renderer.render(W.scene, camera);
  if (walking) audio.update({ x: camera.position.x + J.at[0], z: camera.position.z + J.at[1] }, me.yaw, went, here === 'qinfang' && Math.abs(me.x) < 3.4 && Math.abs(me.z) < 3.4 ? .3 : 0, {}, 'summer');
  const door = !walking || tour?.on ? null : here === 'xingqin' ? DAY : yuan ? (COURT(me.x, me.z) ? NIGHT : null) : J.links.find(([, x, z, r]) => Math.hypot(me.x - x, me.z - z) < r) || null; if (door !== open) { open = door; $('door').hidden = !door; if (door) $('door').textContent = door[1].at ? door[1] : `往${NAMES[door[0]]}`; $('door').classList.toggle('hour', door === DAY || door === NIGHT); }
  acc += raw; if (++n === 40) { fps = 40000 / acc; if (!frozen) { slow = fps < 33 ? slow + 1 : fps > 56 ? slow - 1 : 0; if (slow >= 2 && ratio > .7) { ratio = Math.max(.7, ratio * .85); slow = 0; size(); } else if (slow <= -8 && ratio < top) { ratio = Math.min(top, ratio * 1.1); slow = 0; size(); } } n = acc = 0; }
}
W.cull(camera); renderer.render(W.scene, camera); renderer.setAnimationLoop(frame);
$('enter').textContent = '入园'; $('enter').disabled = false; $('roam').hidden = !tour; if (tour && ask.has('roam')) $('roam').click(); if (stood) $('enter').click();
window.__walk = { me, W, tour, ev: () => ev, renderer, camera, can, step, stats: () => ({ fps: Math.round(fps), ratio, tris: renderer.info.render.triangles, calls: renderer.info.render.calls }), pose(x, y, z, tx, ty, tz, fov) { frozen = true; camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); } }, free() { frozen = false; size(); } };
