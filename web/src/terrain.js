import { shadeUnderRoof } from './shelter.js';
// Height field for the garden: hills, the 沁芳 stream network, the central pond, stone paths.
import * as THREE from 'three';
import { texSet, wetUniform, WET_GLSL, WET_APPLY } from './pbr.js';
import L from './layout.json';
import { paths, pathField, bakePaths, PATH_GLSL } from './paths.js';
import { snowUniform } from './snow.js';

export const GROUND = 0.9; // ground level above the water surface (y = 0)
const WATER_BED = -1.6;

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
export function polyDist(px, pz, pts) {
  let d = Infinity;
  for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(px, pz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
  return d;
}
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

function noise(x, z) {
  return Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) * 0.5 + Math.sin(z * 0.13 + Math.cos(x * 0.05) * 1.7) * 0.5
    + Math.sin((x + z) * 0.31) * 0.15;
}

const dicuiSite = L.places.find(p => p.id === 'dicui');
const bridgeSite = L.places.find(p => p.id === 'qinfangting');
// 第四十九回「推窗便可垂釣」。沿竹桥西侧入湖，留出东边的步道。
const fishingCreek = [[-31,-21],[-38,-15],[-39,-9],[-41,-7.95],[-44,-8.3]];
// Signed "how far into water" measure: > 0 inside water, metres from the bank.
export function waterDepthMetric(x, z) {
  const p = L.water.pond;
  const e = Math.hypot((x - p.cx) / p.rx, (z - p.cz) / p.rz);
  let m = (1 - e) * Math.min(p.rx, p.rz) + noise(x, z) * 1.5;
  for (const s of L.water.streams) m = Math.max(m, s.width / 2 - polyDist(x, z, s.pts) + noise(x * 2, z * 2) * 0.5);
  if (x > -52 && x < -23 && z > -29 && z < 0)
    m = Math.max(m, 1.85 - polyDist(x,z,fishingCreek) + 0.13 * noise(x*2,z*2));
  // The south berth lies beyond the old elliptical shoreline. Dredge
  // the basin below both keels, leaving the pavilion on the bank.
  if (x>50 && x<80 && Math.abs(z+28)<16)
    m = Math.max(m, 5.6 - segDist(x,z,62,-32,61.2,-23.4));
  // The southern walkway crosses a shallow inlet up to its last landing.
  const u = x - dicuiSite.x, v = z - dicuiSite.z;
  if (Math.abs(u) < 10 && v >= 0 && v < 19) {
    m = Math.max(m, 4.6 - Math.hypot(u - 0.7, Math.max(v - 8.6, 0)));
  }
  // 三港: widen only the bridge pool, leaving both abutments on dry land.
  const dx = x - bridgeSite.x, dz = z - bridgeSite.z;
  if (Math.abs(dx) < 20 && Math.abs(dz) < 16) {
    const pool = 10.3 - Math.hypot(dx * 0.76, dz) + 0.23 * noise(x, z);
    m = Math.max(m, pool);
  }
  return m;
}

// Flatten zones: [x, z, halfW, halfD, rot, level]
const flats = [];
export function addFlat(x, z, hw, hd, rot = 0, level = null) {
  const lv = level ?? rawHeight(x, z);
  flats.push({ x, z, hw, hd, rot, level: lv });
  return lv;
}

// ---------------------------------------------------------------- 铺地 (paved yards)
// 院心是大块灰石或方砖铺地，不长草 (LOOK.md §3). Axis-aligned rectangles [cx, cz, halfW, halfD] in world
// metres; the terrain shader lays 错缝 stone slabs inside them and grass.js keeps its blades out of the
// same rectangles. Courtyards come from layout.json footprints (w/d, rotated by multiples of 90°);
// 潇湘馆 (moss + pebble path, 第四十回) and 稻香村 (fields) are left out on purpose.
function footRect(id, inset = 1.6) {
  const p = L.places.find((q) => q.id === id);
  if (!p || !p.w) return null;
  const sw = Math.abs(Math.sin(p.rot || 0)) > 0.7;
  const hw = (sw ? p.d : p.w) / 2 - inset, hd = (sw ? p.w : p.d) / 2 - inset;
  return [p.x, p.z, hw, hd];
}
export const PAVE = [
  [10, -117, 33, 24],     // 省亲别墅: the whole palace court (main.js exclusions: zhengdian 34 × 26)
  [10, -76.5, 16, 16.5],  // 玉石牌坊 plaza, in front of and behind the arch, joining the palace court
  [-25, -69, 12, 14],     // 嘉荫堂: stone forecourt before the 月台, out to the rockwork
  [42, 32, 10.4, 9.4],    // 栊翠庵 (enclosure 22 × 20)
  ...['yihong', 'hengwu', 'qiushuang', 'liaofeng'].map((id) => footRect(id)).filter(Boolean),
];
export const PAVE_N = 12;

// 潇湘馆院内 (第四十回): 進門便是兩邊翠竹夾路，土地下蒼苔布滿，中間羊腸一條石子漫的路.
// Moss over the whole walled yard (no grass), and a narrow winding pebble path in the yard's local
// frame (x east, z toward the gate): gate → the laid pebble walk → hall steps, with a branch west to
// the 游廊 and one east over the spring channel, past the bamboo, to the back rooms.
const XX = L.places.find((q) => q.id === 'xiaoxiang');
export const MOSS = [XX.x, XX.z, XX.w / 2 - 0.25, XX.d / 2 - 0.25];
export const XX_PATHS = [
  [[0, 17.4], [0.9, 16.3], [1.5, 15.2], [1.5, 3.8], [0.5, 2.4], [0, 0.6]],
  [[1.5, 10.5], [-0.6, 9.6], [-2.4, 7.6], [-4.0, 7.1], [-5.6, 6.3]],
  [[2.4, 7.2], [4.2, 6.1], [6.6, 4.8], [7.8, 1.8], [7.5, -2.2], [7.3, -6.4], [6.4, -9.8]],
];
const glslPts = (pts) => pts.map(([x, z]) => `vec2(${(XX.x + x).toFixed(2)}, ${(XX.z + z).toFixed(2)})`).join(', ');
// The ground shader and grass blades share the same worn strip. The path
// rounds the tip of the fence rather than running straight through it.
export const WELL_GLSL = /* glsl */`
  float wellWear(vec2 p){
    vec2 q = p - vec2(-108.4533,37.5048);
    if(abs(q.x)>10. || abs(q.y)>9.)return 0.;
    vec2 a = vec2(-7.3,6.55), b = vec2(-2.1,1.05);
    float t=clamp(dot(q-a,b-a)/dot(b-a,b-a),0.,1.);
    vec2 bend=vec2(1.,.55)*sin(t*3.14159);
    float lane=length(q-mix(a,b,t)-bend);
    float apron=length((q-vec2(.36,-.04))*vec2(.73,1.));
    return max(1.-smoothstep(.46,1.03,lane),1.-smoothstep(1.58,2.37,apron));
  }
`;
const XX_GLSL = /* glsl */`
  float xxSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
  ${XX_PATHS.map((pts, k) => `const vec2 XXP${k}[${pts.length}] = vec2[](${glslPts(pts)});`).join('\n  ')}
  float xxPathD(vec2 p) {
    float d = 1e4;
    ${XX_PATHS.map((pts, k) => `for (int i = 0; i < ${pts.length - 1}; i++) d = min(d, xxSeg(p, XXP${k}[i], XXP${k}[i + 1]));`).join('\n    ')}
    return d;
  }
  // 石子漫: small rounded river pebbles (≈ 5–8 cm) set in packed earth; under minification they fade to
  // their average so the path never sparkles
  vec3 xxPebbles(vec2 p) {
    vec2 q = p / 0.065, i = floor(q), f = fract(q);
    float d1 = 9.0, d2 = 9.0; vec2 id = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y)), c = o + vec2(pvH(i + o), pvH(i + o + 5.3)) * 0.8 + 0.1;
      float d = length(c - f);
      if (d < d1) { d2 = d1; d1 = d; id = i + o; } else if (d < d2) d2 = d;
    }
    float e = d2 - d1, aa = max(fwidth(q.x) + fwidth(q.y), 1e-3);
    float stone = smoothstep(0.1, 0.1 + aa * 1.5, e) * (0.55 + 0.45 * smoothstep(0.0, 0.45, e));
    float h = pvH(id + 1.7);
    vec3 pc = h < 0.45 ? vec3(0.21, 0.205, 0.19) : (h < 0.75 ? vec3(0.15, 0.14, 0.12) : (h < 0.9 ? vec3(0.27, 0.25, 0.21) : vec3(0.09, 0.09, 0.085)));
    pc *= 0.8 + 0.4 * pvH(id + 9.1);
    vec3 earthC = vec3(0.04, 0.036, 0.028);
    float far = clamp(aa * 0.7 - 0.6, 0.0, 1.0);
    return mix(mix(earthC, pc, stone), vec3(0.12, 0.114, 0.1), far);
  }
`;
export const paveUniform = { value: Array.from({ length: PAVE_N }, (_, i) => new THREE.Vector4(...(PAVE[i] || [0, 0, -1, -1]))) };
// GLSL: signed distance to the nearest paved rectangle (< 0 inside).
export const PAVE_GLSL = /* glsl */`
  uniform vec4 uPave[${PAVE_N}];
  float paveSd(vec2 p) {
    float d = 1e4;
    for (int i = 0; i < ${PAVE_N}; i++) {
      vec4 r = uPave[i];
      if (r.z < 0.0) continue;
      vec2 q = abs(p - r.xy) - r.zw;
      d = min(d, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0));
    }
    return d;
  }
`;

function rawHeight(x, z) {
  let h = GROUND + noise(x, z) * 0.25;
  for (const hl of L.hills) {
    const d = Math.hypot(x - hl.x, z - hl.z) / hl.r;
    if (d < 1.6) {
      const n = 1 + 0.18 * noise(x * 1.7 + hl.x, z * 1.7 + hl.z);
      h += hl.h * Math.exp(-d * d * 2.2) * n;
    }
  }
  return h;
}

export function heightAt(x, z) {
  let h = rawHeight(x, z);
  for (const f of flats) {
    const c = Math.cos(f.rot), s = Math.sin(f.rot);
    const lx = (x - f.x) * c - (z - f.z) * s, lz = (x - f.x) * s + (z - f.z) * c;
    const ex = Math.max(Math.abs(lx) - f.hw, 0), ez = Math.max(Math.abs(lz) - f.hd, 0);
    const d = Math.hypot(ex, ez);
    const k = 1 - smooth(0, 8, d);
    if (k > 0) h = h * (1 - k) + f.level * k;
  }
  const w = waterDepthMetric(x, z);
  const k = smooth(-1.5, 2.5, w);
  const ground = h * (1 - k) + WATER_BED * k;
  // Grade only the three dry bridge approaches. Keep the central feeder channel open under the crossing.
  const bx = Math.abs(x - bridgeSite.x), bz = z - bridgeSite.z;
  if (bx < 12 && bz > -21 && bz < 20) {
    const south = (1 - smooth(3.1, 5.8, bx)) * (1 - smooth(1.45, 3.25, Math.abs(bz - 14.7)));
    const north = (1 - smooth(1.25, 3.1, Math.abs(bx - 8.5))) * (1 - smooth(1.6, 3.6, Math.abs(bz + 16.3)));
    return ground + (GROUND - 0.015 - ground) * Math.max(south, north);
  }
  return ground;
}


// ---------------------------------------------------------------- ground colouring helpers
// Hash value-noise (no periodic sine terms, so no regular stripes across the lawns).
function vhash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = vhash(ix, iz), b = vhash(ix + 1, iz), c = vhash(ix, iz + 1), d = vhash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) { return vnoise(x, z) * 0.5 + vnoise(x * 2.03 + 17.1, z * 2.03 - 9.3) * 0.3 + vnoise(x * 4.11 - 3.7, z * 4.11 + 5.2) * 0.2; }

// Beyond the garden grid the land rolls gently into the haze (used by the outer skirt and the
// stray trees outside the wall). Inside the garden this is exactly heightAt.
export function groundHeight(x, z) {
  const d = Math.max(Math.abs(x) - 200, Math.abs(z) - 170, 0);
  const lift = smooth(40, 500, d);
  if (lift <= 0) return heightAt(x, z);
  return heightAt(x, z) + lift * (fbm(x * 0.004 + 3, z * 0.004 - 7) * 9 - 2.5 + fbm(x * 0.02, z * 0.02) * 1.5);
}

// Canopy density (0..1) over the garden grid, filled in by buildFlora (trees shade bare earth and
// leaf litter under themselves; the grass thins out there). One texel per metre.
const blankCanopy = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blankCanopy.needsUpdate = true;
export const groundUniforms = { uCanopy: { value: blankCanopy } };
export const CANOPY_GRID = { W: 420, D: 360 };

const desat = (c, k) => { const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; c.r += (l - c.r) * k; c.g += (l - c.g) * k; c.b += (l - c.b) * k; return c; };
// 佳木蘢蔥 (第十七回): a low-saturation but unmistakably green ground cover (≈ sRGB #56683c … #6a7a48);
// dry grass and bare earth only in small patches (under trees, beside paths, on hill brows).
const grass = new THREE.Color('#5e7040'), grass2 = new THREE.Color('#6a7a48'), moss = new THREE.Color('#4d6038');
const dry = new THREE.Color('#7f7d50'), lush = new THREE.Color('#52663a'), earth = new THREE.Color('#6c6248');
const bank = new THREE.Color('#4f4b3c'), rockC = new THREE.Color('#7f7d6c');
const field = new THREE.Color('#8a9c48'), field2 = new THREE.Color('#5e5036');
// large-scale variation (A4): a grey-green meadow broken by dry olive drifts, darker damp hollows, weedy hill
// slopes, trodden earth along the paths and a mossy damp ring above the wet mud at the water
const meadowDry = new THREE.Color('#6f7256'), meadowDamp = new THREE.Color('#4b5a3e'), weedDry = new THREE.Color('#716b4f'), weedG = new THREE.Color('#5a6143');
const trodden = new THREE.Color('#6e6553'), bankMoss = new THREE.Color('#3f4d33');
const wildG = new THREE.Color('#5a6a42'), wildD = new THREE.Color('#686a4e'), wildE = new THREE.Color('#5f5946'), wildL = new THREE.Color('#4a5a3a');

// Outside the wall: rough grass, dry stalks and bare earth in large, soft patches.
function outsideColor(c, x, z) {
  const n1 = fbm(x * 0.018 + 11, z * 0.018 - 4), n2 = fbm(x * 0.06 - 2, z * 0.06 + 8);
  // field strips (farmland beyond the wall) in a few directions, softly broken up
  const n3 = fbm(x * 0.004 - 5, z * 0.004 + 2), ang = Math.floor(n3 * 4) * 0.7, u = x * Math.cos(ang) + z * Math.sin(ang);
  const strip = vhash(Math.floor(u / 28), Math.floor(n3 * 4) + 7);
  c.copy(wildG).lerp(wildD, smooth(0.45, 0.7, n1)).lerp(wildL, smooth(0.5, 0.25, n1) * 0.8).lerp(wildE, smooth(0.55, 0.75, n2) * 0.6);
  const d = Math.max(Math.abs(x) - 200, Math.abs(z) - 170);
  if (d > 40) c.lerp(strip < 0.4 ? wildL : strip < 0.75 ? wildG : wildE, 0.6 * smooth(40, 120, d) * (0.6 + 0.4 * n2));
  return desat(c, 0.22);
}

// 大方石错缝铺地: courses 0.8 m deep, slabs 0.9–1.5 m long with jittered ends, so each course is offset
// from the next. Per-slab tone and a little warm/cool drift, a scanned worn-concrete surface for the grain,
// slightly darker worn edges, dust (and in damp corners moss) packed into the joints, grime toward the
// walls of the yard. Joints are energy-conserving under minification so far yards don't shimmer.
const PAVE_STONE = /* glsl */`
  float pvH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float pvB(float k, float r) { return k * 1.2 + (pvH(vec2(k, r)) - 0.5) * 0.5; }
  vec3 paveStone(vec2 p, float sd, out float joint, out float edgeK) {
    float rowH = 0.8;
    float r = floor(p.y / rowH);
    float x = p.x + pvH(vec2(r, 3.7)) * 1.7;
    float k = floor(x / 1.2), b0 = pvB(k, r), b1 = pvB(k + 1.0, r), cell = k;
    if (x < b0) { cell = k - 1.0; b1 = b0; b0 = pvB(k - 1.0, r); }
    else if (x > b1) { cell = k + 1.0; b0 = b1; b1 = pvB(k + 2.0, r); }
    float d = min(min(x - b0, b1 - x), min(p.y - r * rowH, (r + 1.0) * rowH - p.y));
    float aa = max(fwidth(d), 1e-4), jw = 0.007;
    joint = (1.0 - smoothstep(jw - aa, jw + aa, d)) * clamp(2.5 * jw / (2.0 * jw + aa), 0.0, 1.0);
    edgeK = smoothstep(0.0, 0.07, d);
    vec2 id = vec2(cell, r);
    float h1 = pvH(id + 0.31), h2 = pvH(id + 7.7);
    // grain from a scan, normalised by its own mean (the 1×1 mip) so only the texture survives
    // (the terrain shader is at the 16-sampler limit, so the soil scan's luminance stands in for stone grain)
    float sc = dot(texture2D(uSoil, p * 0.53 + vec2(h1, h2) * 9.0).rgb, vec3(0.333));
    float scM = dot(texture2D(uSoil, vec2(0.5), 14.0).rgb, vec3(0.333));
    float sc2 = dot(texture2D(uLit, p * 0.17 + vec2(h2, h1) * 5.0).rgb, vec3(0.333));
    float scM2 = dot(texture2D(uLit, vec2(0.5), 14.0).rgb, vec3(0.333));
    vec3 grain = vec3(clamp(mix(1.0, sc / max(scM, 0.02), 0.75) * mix(1.0, sc2 / max(scM2, 0.02), 0.3), 0.6, 1.35));
    vec3 base = vec3(0.2, 0.203, 0.208);                         // weathered grey slab (sun-lit it reads ≈ 石 #a1a2a4)
    base *= 0.78 + 0.36 * h1 * h1 + 0.1 * pvH(id + 3.1);        // each slab its own tone, a few clearly darker
    base *= mix(vec3(1.03, 1.0, 0.95), vec3(0.97, 1.0, 1.04), h2);
    vec3 c = base * mix(vec3(1.0), grain, 0.75);
    c *= 0.82 + 0.18 * edgeK;                                     // worn, slightly darker arrises
    // grime: big soft stains, darker toward the edge of the yard (walls, steps, drip lines)
    float st = wtNoise(p * 0.23) * 0.6 + wtNoise(p * 0.9 + 3.0) * 0.4;
    c *= 1.0 - 0.2 * smoothstep(0.5, 0.85, st);
    c *= 1.0 + 0.1 * smoothstep(0.6, 0.9, wtNoise(p * 0.5 + 21.0)) * (1.0 - joint);   // a few slabs scrubbed paler by feet
    c *= 1.0 - 0.16 * smoothstep(-1.4, -0.05, sd);
    // dust and, where it stays damp, moss packed into the joints
    float damp = smoothstep(0.55, 0.8, wtNoise(p * 0.4 + 11.0)) + 0.6 * smoothstep(-1.2, -0.1, sd);
    vec3 jc = mix(vec3(0.1, 0.092, 0.075), vec3(0.045, 0.058, 0.03), clamp(damp, 0.0, 1.0) * 0.7);
    c = mix(c, jc, joint * 0.9);
    return c;
  }
`;

export function buildTerrain() {
  const W = 420, D = 360, NX = 336, NZ = 288;
  const geo = new THREE.PlaneGeometry(W, D, NX, NZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const mask = new Float32Array(pos.count * 4); // x: stone path, y: wet bank, z: moss, w: trodden earth beside the paths
  const c = new THREE.Color();
  const village = L.places.find((p) => p.id === 'daoxiang');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = heightAt(x, z);
    pos.setY(i, y);
    const n = noise(x * 0.9, z * 0.9);
    // garden ground cover: grass, moss and dry patches in irregular (value-noise) drifts
    const f1 = fbm(x * 0.045 + 3.1, z * 0.045 - 1.7), f2 = fbm(x * 0.014 + 40, z * 0.014 - 17), f3 = fbm(x * 0.21 - 9, z * 0.21 + 5);
    c.copy(grass).lerp(grass2, f1).lerp(moss, smooth(0.45, 0.2, f1) * 0.6);
    c.lerp(dry, smooth(0.62, 0.82, f2) * 0.3).lerp(lush, smooth(0.45, 0.2, f2) * 0.5).lerp(earth, smooth(0.7, 0.86, f3) * 0.2);
    c.multiplyScalar(0.94 + (f3 - 0.5) * 0.12);
    desat(c, 0.1);
    {
      const f4 = fbm(x * 0.009 + 7.3, z * 0.009 - 2.1), f5 = fbm(x * 0.027 - 4.4, z * 0.027 + 8.8);
      c.lerp(meadowDry, smooth(0.55, 0.78, f4) * 0.35).lerp(meadowDamp, smooth(0.42, 0.22, f5) * 0.5);
      desat(c, 0.16);                                      // 园内草地整体降饱和成灰绿
      c.multiplyScalar(1.04 + (f5 - 0.5) * 0.16);
    }
    const inside = Math.abs(x) < L.bounds.x[1] && Math.abs(z) < L.bounds.z[1];
    if (!inside) outsideColor(c, x, z);
    const hillness = y - GROUND;
    if (inside && hillness > 1.2) c.lerp(f3 > 0.5 ? weedDry : weedG, smooth(1.2, 5, hillness) * (0.35 + 0.3 * f3)); // 山坡杂草
    if (hillness > 3) c.lerp(rockC, smooth(4, 10, hillness) * 0.3 * (0.4 + 0.6 * f3));
    // fields of 稻香村 ("分畦列亩")
    const fx = x - (village.x - 30), fz = z - (village.z + 30);
    if (fx > -20 && fx < 22 && fz > -6 && fz < 22) desat(c.copy(Math.floor((fx + 20) / 3) % 2 ? field : field2).lerp(grass, 0.15), 0.25);
    const w = waterDepthMetric(x, z);
    if (inside && w > -5 && w < -0.8) c.lerp(bankMoss, 0.55 * smooth(-5, -3, w) * (1 - smooth(-1.6, -0.8, w)) * (0.6 + 0.4 * f3)); // damp moss ring above the mud
    if (w > -2.2 && w < 1) c.lerp(bank, 0.75 * smooth(-2.2, -0.8, w));   // 湿泥: dark wet mud at the waterline
    let pd = Infinity; for (const p of paths) pd = Math.min(pd, polyDist(x, z, p));
    if (inside && pd < 3.5) c.lerp(trodden, (1 - smooth(1.2, 3.5, pd)) * 0.4);  // 路缘踩实土
    mask[i * 4] = 1 - smooth(0.9, 1.6, pd);                       // flagstone path
    mask[i * 4 + 1] = w > -3.5 && w < 1.5 ? smooth(-3.5, -0.6, w) : 0; // wet band toward the water
    const dWall = Math.min(L.bounds.x[1] - Math.abs(x), L.bounds.z[1] - Math.abs(z));
    mask[i * 4 + 2] = inside ? (1 - smooth(0.5, 3.5, dWall)) * (0.6 + 0.4 * n) + (hillness > 2 ? smooth(2, 6, hillness) * 0.4 * f3 : 0) : 0;
    mask[i * 4 + 3] = inside ? (1 - smooth(1.4, 3.4, pd)) * (pd > 0.9 ? 1 : 0) : 0;   // packed earth worn along the path edges
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aMask', new THREE.BufferAttribute(mask, 4));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const soil = texSet('forest_ground_06'), litter = texSet('forest_leaves_02'), slab = texSet('concrete_floor_worn_001'), mud = texSet('nature/brown_mud_leaves_01'), turf = texSet('nature/leafy_grass');
  bakePaths(W, D);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSoil: { value: soil.map }, uSoilN: { value: soil.normal }, uLit: { value: litter.map }, uLitN: { value: litter.normal },
      uSlab: { value: slab.map }, uSlabN: { value: slab.normal }, uPath: pathField, uMud: { value: mud.map }, uMudN: { value: mud.normal }, uTurf: { value: turf.map }, uTurfN: { value: turf.normal },
      uPave: paveUniform,
      uWet: wetUniform, uTSnow: snowUniform, uCanopy: groundUniforms.uCanopy });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMask; varying vec4 vMask; varying vec3 wpW; varying vec3 wnW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = aMask; wpW = (modelMatrix * vec4(transformed, 1.0)).xyz; wnW = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSoil, uSoilN, uLit, uLitN, uSlab, uSlabN, uMud, uMudN, uTurf, uTurfN, uCanopy; uniform float uTSnow; varying vec4 vMask; varying vec3 wpW; varying vec3 wnW;\n float vPaveK;\n' + PAVE_GLSL
        // rain: only the stone paths take a sheen / mirror; grass and soil just darken (pbr.js multiplies its wet sheen by this)
        + 'float vMossK = 0.0, vPebK = 0.0;\n#define WET_SHEEN_K (0.1 + 0.9 * max(max(vPathK * (1.0 - vMossK), vPaveK), vPebK))\n' + WET_GLSL + PAVE_STONE + PATH_GLSL + WELL_GLSL + XX_GLSL)
      .replace('#include <map_fragment>', `
        vec2 tw = wpW.xz;
        // anti-tiling: rotated, differently scaled lookups blended by a low-frequency noise
        float at = wtNoise(tw * 0.05);
        // far away the tiled scans alias into bands at grazing angles: bias them toward their mean colour
        float detK = smoothstep(28.0, 95.0, vViewPosition.z), mb = detK * 9.0;
        vec3 soilC = mix(texture2D(uSoil, tw * 0.28, mb).rgb, texture2D(uSoil, mat2(0.8, 0.6, -0.6, 0.8) * tw * 0.11, mb).rgb, at);
        vec3 litC = mix(texture2D(uLit, tw * 0.24, mb).rgb, texture2D(uLit, mat2(0.6, -0.8, 0.8, 0.6) * tw * 0.13, mb).rgb, at);
        vec3 mudC = texture2D(uMud, mat2(0.8, -0.6, 0.6, 0.8) * tw * 0.16, mb).rgb;
        vec2 cuv = (tw + vec2(${W / 2}.0, ${D / 2}.0)) / vec2(${W}.0, ${D}.0);
        vec2 coverField = (cuv.x > 0.0 && cuv.x < 1.0 && cuv.y > 0.0 && cuv.y < 1.0) ? texture2D(uCanopy, cuv).rg : vec2(0.0);
        float can = coverField.r;
        float under = smoothstep(0.06, 0.55, can);
        // ground cover, not a lawn: grass with patches of bare earth at several scales
        float mN = wtNoise(tw * 0.06) * 0.5 + wtNoise(tw * 0.27 + 7.0) * 0.32 + wtNoise(tw * 1.6) * 0.18;
        float bare = smoothstep(0.62, 0.86, mN);
        // turf scan (leafy_grass): its luminance gives the sward structure, its green-vs-litter split
        // decides where a few dead leaves show; the hue comes from the vertex colour (low-sat green)
        vec3 tfC = mix(texture2D(uTurf, tw * 0.33, mb).rgb, texture2D(uTurf, mat2(0.6, -0.8, 0.8, 0.6) * tw * 0.14, mb).rgb, at);
        float tfL = dot(tfC, vec3(0.333));
        float tfG = smoothstep(-0.01, 0.05, tfC.g - tfC.r);          // green blades vs. brown leaves in the scan
        float litL = dot(litC, vec3(0.333)) / 0.36;
        vec3 lawn = vColor.rgb * mix(1.0, clamp(tfL / 0.3, 0.55, 1.5), 0.6) * mix(1.0, litL, 0.15);
        lawn = mix(lawn * vec3(1.08, 0.96, 0.82), lawn, mix(0.55, 1.0, tfG));  // a dusting of leaf litter, never a brown floor
        float far = smoothstep(80.0, 300.0, vViewPosition.z);
        vec3 g = mix(lawn, soilC * 0.85, bare * 0.35 * (1.0 - far * 0.6));
        // leaf litter and bare earth under the trees, a little darker (canopy occlusion)
        g = mix(g, mix(mudC * vec3(0.72, 0.72, 0.68), mix(litC * vec3(0.62, 0.6, 0.52), lawn * 0.7, 0.4), 0.35 + 0.3 * wtNoise(tw * 0.4)), under * 0.68);   // 树冠下裸土加落叶
        g *= mix(1.0, 0.74, smoothstep(0.25, 1.0, can));
        // trodden earth beside the paths; dirt roads outside the wall (through the main gate, and along the south wall)
        float rdA = (wpW.z > ${L.bounds.z[1]}.0 - 1.0) ? 1.0 - smoothstep(1.6, 3.0, abs(wpW.x - 4.0 * sin(wpW.z * 0.013))) : 0.0;
        float rdB = 1.0 - smoothstep(1.8, 3.4, abs(wpW.z - ${L.bounds.z[1] + 18}.0 - 3.0 * sin(wpW.x * 0.011)));
        float road = max(rdA, rdB) * (0.75 + 0.25 * wtNoise(tw * 0.9));
        float trod = clamp(max(vMask.w * (0.45 + 0.55 * wtNoise(tw * 0.7)), road), 0.0, 1.0);
        g = mix(g, soilC * vec3(1.05, 1.0, 0.92), vMask.w * 0.8 * (0.45 + 0.55 * wtNoise(tw * 0.7)));
        { // 墙外土路: grey-brown packed earth, two darker wheel ruts, weeds along the crown and the verges
          float off = rdA > rdB ? abs(wpW.x - 4.0 * sin(wpW.z * 0.013)) : abs(wpW.z - ${L.bounds.z[1] + 18}.0 - 3.0 * sin(wpW.x * 0.011));
          vec3 dirt = dot(soilC, vec3(0.333)) * vec3(1.18, 1.1, 0.98);
          dirt *= 1.0 - 0.22 * (1.0 - smoothstep(0.15, 0.45, abs(off - 0.85)));        // ruts
          float weeds = (1.0 - smoothstep(0.2, 0.45, off)) * smoothstep(0.35, 0.65, wtNoise(tw * 1.7)) * 0.8;
          g = mix(g, mix(dirt, g, weeds), road * 0.85);
        }
        float wear = wellWear(tw);
        g = mix(g,mix(soilC,mudC,.36)*vec3(.90,.82,.72),wear*(.82+.18*wtNoise(tw*4.3)));
        vec4 pathData = texture2D(uPath, cuv);
        float verge = pathData.r * 4.0 - 2.0;
        float pathSd = verge + (wtNoise(tw * 11.0) - 0.5) * 0.024;
        float pathAA = clamp(fwidth(verge), 0.005, 0.35);
        vPathK = (1.0 - smoothstep(-pathAA, pathAA, pathSd)) * smoothstep(0.0, 0.42, wpW.y);
        float pathK = vPathK;
        float pathRough = 0.78, relief = 0.0;
        if (verge < 0.82) {
          float shoulder = 1.0 - smoothstep(0.02, 0.54, verge + 0.35 * (wtNoise(tw * 3.6) - 0.5));
          vec3 packedEarth = mix(soilC, mudC, 0.4) * vec3(0.81, 0.76, 0.70);
          g = mix(g, packedEarth, shoulder * 0.86);
          g *= 0.64 + 0.36 * smoothstep(0.0, 0.09, verge);
          vec3 flagstone = pathStone(tw, pathData, pathSd, relief, pathRough);
          g = mix(g, flagstone, pathK);
        }
        // 铺地: big grey stone slabs in staggered courses, dust packed into the joints
        float pSd = paveSd(tw);
        float paveK = (1.0 - smoothstep(-0.04, 0.04, pSd)) * (1.0 - smoothstep(0.36, 0.44, vMask.y));
        vPaveK = paveK;
        float pJoint = 0.0, pEdge = 1.0;
        if (paveK > 0.0) {
          vec3 stone = paveStone(tw, pSd, pJoint, pEdge);
          g = mix(g, stone, paveK);
          pathK = max(pathK, paveK);
        }
        // 潇湘馆: moss carpet with a winding pebble path (the slab path of layout.json stops at its wall)
        vec2 xq = abs(tw - vec2(${MOSS[0].toFixed(2)}, ${MOSS[1].toFixed(2)})) - vec2(${MOSS[2].toFixed(2)}, ${MOSS[3].toFixed(2)});
        if (max(xq.x, xq.y) < 0.0) {
          vMossK = 1.0;
          float mv = wtNoise(tw * 0.45) * 0.55 + wtNoise(tw * 1.9 + 4.0) * 0.3 + wtNoise(tw * 7.0) * 0.15;
          vec3 mossC = mix(vec3(0.02, 0.03, 0.011), vec3(0.05, 0.066, 0.024), smoothstep(0.2, 0.8, mv));            // 苍苔: dark, cushiony green
          mossC = mix(mossC, mossC * vec3(1.25, 1.12, 0.8), smoothstep(0.62, 0.8, wtNoise(tw * 0.8 + 9.0)) * 0.6); // drier, yellower cushions
          mossC *= mix(1.0, clamp(tfL / 0.3, 0.45, 1.6), 0.8) * mix(1.0, litL, 0.35);           // scans for cushion structure and leaf debris
          mossC *= 0.72 + 0.4 * wtNoise(tw * 13.0) + 0.16 * wtNoise(tw * 37.0);                 // fine cushion-and-crevice mottle
          mossC = mix(mossC, mudC * vec3(0.42, 0.42, 0.38), smoothstep(0.6, 0.82, wtNoise(tw * 0.6 - 3.0)) * 0.6); // a few bare, leaf-strewn spots
          float pd = xxPathD(tw) + (wtNoise(tw * 2.3) - 0.5) * 0.12;
          vPebK = 1.0 - smoothstep(0.5, 0.58, pd);
          vec3 peb = xxPebbles(tw);
          peb = mix(peb, mossC, smoothstep(0.38, 0.56, pd) * 0.7);                         // moss creeping in from the edges
          g = mix(mossC * mix(1.0, 0.8, under), peb, vPebK);
          pathK = 0.0;
        }
        g = mix(g, g * vec3(0.5, 0.52, 0.46), vMask.y * 0.85);  // damp, dark mud toward the water
        g = mix(g, litC * vec3(0.5, 0.62, 0.38), vMask.z * 0.5 * (1.0 - vMossK));  // moss under the walls
        // snow (第四十九回): settles on up-facing ground, thinner on paths and under the trees, with soft drifts
        float sv = wtNoise(tw * 0.05) * 0.5 + wtNoise(tw * 0.35 + 3.0) * 0.3 + wtNoise(tw * 2.1) * 0.2;
        float snowK = uTSnow * smoothstep(0.5, 0.85, wnW.y);
        snowK *= clamp(1.0 - pathK * smoothstep(0.62, 0.35, sv) * 0.8 - trod * 0.25 - under * 0.25 + (sv - 0.5) * 0.4, 0.0, 1.0);
        snowK = smoothstep(0.05, 0.55, snowK);
        vec3 snowC = vec3(0.87, 0.89, 0.93) * (0.8 + 0.26 * sv);
        g = mix(g, snowC, snowK);
        diffuseColor.rgb = g;`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.95, pathRough, vPathK * (1.0 - vMossK));
        roughnessFactor = mix(roughnessFactor, 0.7, vPebK);
        roughnessFactor = mix(roughnessFactor, 0.78 + 0.15 * pJoint, vPaveK);
        roughnessFactor = mix(roughnessFactor, 0.32, vMask.y * 0.9);
        roughnessFactor = mix(roughnessFactor, 0.8, snowK);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (detK < 0.995) { vec3 tn = mix(texture2D(uTurfN, tw * 0.33).xyz, texture2D(uSoilN, tw * 0.28).xyz, max(bare * 0.6, trod));
          tn = mix(tn, texture2D(uMudN, mat2(0.8, -0.6, 0.6, 0.8) * tw * 0.16).xyz, under * 0.8);
          tn = mix(tn, texture2D(uMudN, tw * 0.5).xyz, vMossK * 0.7);
          tn = mix(tn, mix(texture2D(uSlabN, tw * 0.41).xyz, vec3(0.5, 0.5, 1.0), 0.46), vPathK * (1.0 - vMossK));
          tn = mix(tn, mix(texture2D(uSoilN, tw * 0.37).xyz, vec3(0.5, 0.5, 1.0), 0.75), vPaveK) * 2.0 - 1.0;  // slabs: nearly flat, a faint pitting
          tn.xy *= 1.0 - snowK * 0.85;
          tn.xy *= 1.0 - detK;
          vec3 wN = normalize(wnW + vec3(tn.x, 0.0, -tn.y) * 0.9);
          // Convert millimetres of dressed-edge relief into world slopes.
          vec2 dx = dFdx(tw), dy = dFdy(tw);
          float det = dx.x * dy.y - dy.x * dx.y;
          float course = mix(relief, -0.004*pJoint - 0.002*(1.0-pEdge), vPaveK);
          vec2 slope = (dFdx(course) * vec2(dy.y, -dy.x) + dFdy(course) * vec2(-dx.y, dx.x))
                     * sign(det) / max(abs(det), 1e-9);
          wN.xz -= clamp(slope, -0.38, 0.38) * max(vPathK, vPaveK) * (1.0 - vMossK) * (1.0 - snowK);
          normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`)
      .replace('#include <lights_fragment_begin>', 'float rPreWet = roughnessFactor;\n' + WET_APPLY + `
        // grass and soil soak up the rain: they darken but stay matte (no frosty sheen); only paths glisten
        if (uWet > 0.0) {
          float sk = WET_SHEEN_K;
          roughnessFactor = mix(max(rPreWet * 0.92, 0.72), roughnessFactor, sk);
          material.roughness = min(max(roughnessFactor, 0.0525) + geometryRoughness, 1.0);
          material.diffuseColor = diffuseColor.rgb * mix(0.85, 1.0, sk);
          material.diffuseContribution = material.diffuseColor;
        }
        #include <lights_fragment_begin>`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= 1.0 - 0.46 * coverField.g;
        reflectedLight.indirectSpecular *= 1.0 - 0.30 * coverField.g;`)
      // the outer skirt dissolves into the haze toward its rim, so the land never shows an edge
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(700.0, 1450.0, max(abs(wpW.x), abs(wpW.z))));
        #endif`);
    shadeUnderRoof(sh);
  };
  mat.customProgramCacheKey = () => 'terrain-pbr6';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  mesh.userData.noSnow = true; // snow is handled in the shader above (snowify's colour hook does not apply here)
  // Outer skirt: low-poly ground out to ±1500 m so the land runs on into the haze instead of ending in a cliff.
  const skirt = new THREE.Mesh(skirtGeometry(W, D), mat);
  skirt.name = 'terrainSkirt'; skirt.receiveShadow = true; skirt.userData.noSnow = true;
  mesh.add(skirt);
  return mesh;
}

function skirtGeometry(W, D) {
  const R = 1500;
  // graded coordinates: dense near the garden grid (which they overlap slightly), coarse far out
  const steps = (h) => {
    const s = [h - 5, h + 2, h + 10, h + 22, h + 38, h + 60, h + 90, h + 130, h + 185, h + 255, h + 345, h + 460, h + 610, h + 800, h + 1030];
    const out = s.filter((v) => v < R); out.push(R);
    return out;
  };
  const hx = steps(W / 2), hz = steps(D / 2);
  const inner = (h, n) => { const a = []; for (let i = 0; i <= n; i++) a.push(-h + (2 * h * i) / n); return a; };
  const xs = [...hx.slice().reverse().map((v) => -v), ...inner(W / 2 - 5, 24).slice(1, -1), ...hx];
  const zs = [...hz.slice().reverse().map((v) => -v), ...inner(D / 2 - 5, 20).slice(1, -1), ...hz];
  const nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), mask = new Float32Array(nx * nz * 4);
  const c = new THREE.Color();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = zs[j], k = j * nx + i;
    const inGrid = Math.abs(x) <= W / 2 && Math.abs(z) <= D / 2;
    pos[k * 3] = x; pos[k * 3 + 1] = groundHeight(x, z) - (inGrid ? 0.15 : 0); pos[k * 3 + 2] = z;
    outsideColor(c, x, z);
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    // skip cells entirely inside the garden grid (minus the overlap band)
    if (Math.abs(xs[i]) < W / 2 - 5 && Math.abs(xs[i + 1]) < W / 2 - 5 + 0.01 && Math.abs(zs[j]) < D / 2 - 5 && Math.abs(zs[j + 1]) < D / 2 - 5 + 0.01) continue;
    const a = j * nx + i, b = a + 1, cc = a + nx, d = cc + 1;
    idx.push(a, cc, b, b, cc, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMask', new THREE.BufferAttribute(mask, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
