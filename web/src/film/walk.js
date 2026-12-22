// First-person walk through one place of the garden, chosen by ?at=<place>.
import * as THREE from 'three';
import { load } from './scene.js';
import { time } from './look.js';
import { soundscape } from '../soundscape.js';

const $ = (id) => document.getElementById(id), EYE = 1.62;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); document.body.prepend(renderer.domElement);
renderer.toneMapping = THREE.AgXToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
const camera = new THREE.PerspectiveCamera(55, 1, .08, 400), me = { x: 0, z: 0, y: 0, yaw: 0, pitch: .05, vx: 0, vz: 0, bob: 0 }, top = Math.min(devicePixelRatio, 1.5); let ratio = top;
const size = () => { camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 72 : 55; camera.updateProjectionMatrix(); renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); }; addEventListener('resize', size); size();

const NAMES = { zhengmen: '正門', qinfang: '沁芳亭', xiaoxiang: '瀟湘館', yihong: '怡紅院', xingqin: '省親別墅' }, asked = new URLSearchParams(location.search).get('at'), here = asked in NAMES ? asked : 'qinfang', go = (k) => { location.search = `?at=${k}`; };
for (const [k, n] of Object.entries(NAMES)) { const a = document.createElement('a'); a.textContent = n; a.href = `?at=${k}`; if (k === here) a.setAttribute('aria-current', 'page'); $('places').append(a); }
$('gate').querySelector('h1').textContent = NAMES[here]; document.title = `${NAMES[here]} · 游园`;
const W = await load(`./film/${here}/`, renderer, (p) => { $('enter').textContent = `正在布景 ${Math.round(p * 100)}%`; });
const { J } = W; renderer.toneMappingExposure = 2 ** J.exposure; $('gate').querySelector('p').textContent = J.text; [me.x, me.z, me.yaw] = J.start;
const audio = soundscape(), keys = new Set(), stick = { x: 0, y: 0 }; let walking = false, held = null;
addEventListener('keydown', (e) => { keys.add(e.code); if (/^Arrow|Space/.test(e.code)) e.preventDefault(); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const cv = renderer.domElement; cv.onpointerdown = (e) => { held = e.pointerId; cv.setPointerCapture(held); cv.style.cursor = 'grabbing'; }; cv.onpointerup = cv.onpointercancel = () => { held = null; cv.style.cursor = ''; };
cv.onpointermove = (e) => { if (e.pointerId !== held) return; me.yaw += e.movementX * .0032; me.pitch = THREE.MathUtils.clamp(me.pitch + e.movementY * .0028, -1.3, 1.3); };
const pad = $('stick'), push = (e) => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left - 58) / 42, y = (e.clientY - r.top - 58) / 42, k = Math.max(1, Math.hypot(x, y)); stick.x = x / k; stick.y = y / k; pad.firstElementChild.style.transform = `translate(${stick.x * 36}px,${stick.y * 36}px)`; };
pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); push(e); pad.onpointermove = push; }; pad.onpointerup = pad.onpointercancel = () => { pad.onpointermove = null; stick.x = stick.y = 0; pad.firstElementChild.style.transform = ''; };
let loud = true; const sound = (v) => { loud = v; audio.enable(v ? .8 : 0); $('sound').textContent = v ? '水声：开' : '水声：关'; $('sound').setAttribute('aria-pressed', v); }; $('sound').onclick = () => sound(!loud);
$('enter').onclick = () => { walking = true; $('gate').classList.add('gone'); $('hud').hidden = matchMedia('(pointer: coarse)').matches; pad.hidden = !$('hud').hidden; $('sound').hidden = false; sound(true); setTimeout(() => { $('hud').hidden = true; }, 9000); cv.focus(); };
me.y = W.floor(me.x, me.z);

const can = (x, z) => { const f = W.floor(x, z); return f > -5 && Math.abs(f - me.y) < .42; };
function step(dt) {
  const fw = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - stick.y, sd = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stick.x;
  const l = Math.max(1, Math.hypot(fw, sd)), v = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.4 : 1.65, s = Math.sin(me.yaw), c = Math.cos(me.yaw), k = 1 - Math.exp(-dt * 9);
  me.vx += ((-s * fw + c * sd) / l * v - me.vx) * k; me.vz += ((-c * fw - s * sd) / l * v - me.vz) * k; const ox = me.x, oz = me.z, dx = me.vx * dt, dz = me.vz * dt;
  if (can(me.x + dx, me.z + dz)) { me.x += dx; me.z += dz; } else if (can(me.x + dx, me.z)) me.x += dx; else if (can(me.x, me.z + dz)) me.z += dz;
  const went = Math.hypot(me.x - ox, me.z - oz); me.y += (W.floor(me.x, me.z) - me.y) * (1 - Math.exp(-dt * 11)); me.bob += went * 4.1; return went;
}
let open = null; $('door').onclick = () => go(open[0]); addEventListener('keydown', (e) => { if (e.code === 'KeyE' && open) go(open[0]); });
let last = performance.now(), slow = 0, n = 0, acc = 0, fps = 0, frozen = false;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000), raw = now - last; last = now; time.value += dt; const went = walking && !frozen ? step(dt) : 0;
  if (!frozen) { camera.position.set(me.x, me.y + EYE + Math.sin(me.bob) * .012, me.z); camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ'); } camera.updateMatrixWorld();
  W.cull(camera); renderer.render(W.scene, camera);
  if (walking) audio.update({ x: camera.position.x + J.at[0], z: camera.position.z + J.at[1] }, me.yaw, went, here === 'qinfang' && Math.abs(me.x) < 3.4 && Math.abs(me.z) < 3.4 ? .3 : 0, {}, 'summer');
  const door = walking && J.links.find(([, x, z, r]) => Math.hypot(me.x - x, me.z - z) < r) || null; if (door !== open) { open = door; $('door').hidden = !door; if (door) $('door').textContent = `往${NAMES[door[0]]}`; }
  acc += raw; if (++n === 40) { fps = 40000 / acc; if (!frozen) { slow = fps < 33 ? slow + 1 : fps > 56 ? slow - 1 : 0; if (slow >= 2 && ratio > .7) { ratio = Math.max(.7, ratio * .85); slow = 0; size(); } else if (slow <= -8 && ratio < top) { ratio = Math.min(top, ratio * 1.1); slow = 0; size(); } } n = acc = 0; }
}
W.cull(camera); renderer.render(W.scene, camera); renderer.setAnimationLoop(frame);
$('enter').textContent = '入园'; $('enter').disabled = false;
window.__walk = { me, W, renderer, camera, can, step, stats: () => ({ fps: Math.round(fps), ratio, tris: renderer.info.render.triangles, calls: renderer.info.render.calls }), pose(x, y, z, tx, ty, tz, fov) { frozen = true; camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); } }, free() { frozen = false; size(); } };
