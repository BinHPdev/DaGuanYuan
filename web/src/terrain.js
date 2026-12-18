import { bankTint, revetmentBlock, rockMaterial } from './rocks.js';
import { shadeUnderRoof } from './shelter.js';
// Height field for the garden: hills, the 沁芳 stream network, the central pond, stone paths.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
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
// Both shaders use the same hash lattice (wtNoise / gNoise).
const gate = L.places.find(p=>p.id==='zhengmen');
export const SHOULDER_GLSL = /* glsl */`
  float wornShoulder(vec2 p, float verge) {
    vec2 curb = abs(p-vec2(${gate.x.toFixed(2)},${(gate.z+10.5).toFixed(2)}))-vec2(15.6,7.5);
    float rim = min(verge,abs(max(curb.x,curb.y)));
    if (rim >= 0.6) return 0.0;
    float edge = 0.35+0.20*wtNoise(p*0.69)+0.10*(wtNoise(p*5.6)-0.5);
    return 1.0-smoothstep(edge-0.18,edge,rim);
  }
`;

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
export const groundUniforms = { uGroundDay: { value: true }, uCanopy: { value: blankCanopy } };
export const CANOPY_GRID = { W: 420, D: 360 };

// After the CPU woodland bake, pack the two 4 texel/m grids once on the GPU.
// Pack trunk footprints into spare alpha before camera LOD compacts the trees.
// At construction the far batches contain all instances of each mature species.
export function packGroundCover(renderer, cover, scene) {
  const { width, height, data } = groundUniforms.uCanopy.value.image;
  const pixels = new Uint8Array(width*height*4);
  for (let i=0; i<width*height; i++) {
    pixels[4*i] = data[2*i];
    pixels[4*i+1] = data[2*i+1];
  }
  const m = new THREE.Matrix4();
  const sx = width/CANOPY_GRID.W, sz = height/CANOPY_GRID.D;
  scene.traverse(o => {
    if (!o.isInstancedMesh || !/^(courtHuai|huai|yu|willow|pine|wutong|generic|mulberry|pear|peach|apricot)-wood-far$/.test(o.name)) return;
    for (let i=0; i<o.count; i++) {
      o.getMatrixAt(i,m);
      m.premultiply(o.matrixWorld);
      const scale = m.getMaxScaleOnAxis();
      if (scale < 0.78) continue;
      const radius = THREE.MathUtils.clamp(1.78*scale,1.55,2.05);
      const cx = width/2+m.elements[12]*sx, cz = height/2+m.elements[14]*sz;
      for (let z=Math.max(0,Math.floor(cz-2.5*sz)); z<Math.min(height,cz+2.5*sz); z++)
        for (let x=Math.max(0,Math.floor(cx-2.5*sx)); x<Math.min(width,cx+2.5*sx); x++) {
          const d = Math.hypot((x+0.5-cx)/sx,(z+0.5-cz)/sz);
          const k = 4*(z*width+x)+3;
          const wx = (x+0.5)/sx, wz = (z+0.5)/sz;
          const warp = 0.64*(vnoise(wx*1.2,wz*1.2)-0.5) + 0.26*(vnoise(wx*3.5,wz*3.5)-0.5);
          const root = 1-smooth(radius-0.55,radius+0.35,d+warp);
          pixels[k] = Math.max(pixels[k], Math.round(255*root));
        }
    }
  });
  const source = new THREE.DataTexture(pixels,width,height);
  source.needsUpdate = true;
  const packed = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false });
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { canopy: { value: source }, cover: { value: cover } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D canopy, cover;
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy);
        ivec2 q = ivec2(p.x, textureSize(cover, 0).y - 1 - p.y);
        vec4 c = texelFetch(canopy, p, 0);
        gl_FragColor = vec4(c.rg, texelFetch(cover, q, 0).g, c.a);
      }`,
  }));
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(packed);
  quad.render(renderer);
  renderer.setRenderTarget(previous);
  quad.material.dispose();
  quad.dispose();
  source.dispose();
  groundUniforms.uCanopy.value = packed.texture;
}

const desat = (c, k) => { const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; c.r += (l - c.r) * k; c.g += (l - c.g) * k; c.b += (l - c.b) * k; return c; };
const grass = new THREE.Color('#536339'), moss = new THREE.Color('#485934');
const bank = new THREE.Color('#352c21'), rockC = new THREE.Color('#756e5b');
const field = new THREE.Color('#8a9c48'), field2 = new THREE.Color('#5e5036');
const weedDry = new THREE.Color('#635f43'), weedG = new THREE.Color('#505c39');
const bankMoss = new THREE.Color('#3f4d33');
const woodland = new THREE.Color('#333d30');

// Shared by ground fragments and blade roots. The broad drift is baked in mask.w.
// x = litter, y = damp moss, remainder = sunlit grass.
export const FLOOR_GLSL = `
  vec2 floorWeights(vec4 mask, float crown, float drift9, float fine) {
    float shade = 0.60*mask.x + 0.40*crown;
    float edge = 0.55*(drift9-0.5) + 0.38*(fine-0.5);
    float soil = 0.52*smoothstep(0.18,0.90,shade + edge*smoothstep(0.0,0.24,shade));
    float wet = 0.88*drift9 + 0.12*mask.w + 0.09*(fine-0.5) + 0.06*shade;
    float moss = smoothstep(0.53,0.75,wet + 0.30*mask.y + 0.42*mask.z);
    return vec2(soil, (1.0-soil)*moss);
  }
`;

// Broad woodland patches persist across the coarse outer mesh. Parcel boundaries
// and narrow ridges are resolved per fragment so the distant skirt keeps them.
function outsideColor(c, x, z) {
  const shade = fbm(x * 0.019 + 11, z * 0.019 - 4);
  return c.copy(grass).lerp(woodland, smooth(0.49, 0.66, shade)).multiplyScalar(0.9);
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
    float aa = max(fwidth(d), 1e-4), jw = 0.00175;
    joint = (1.0 - smoothstep(jw - aa, jw + aa, d)) * clamp(2.5 * jw / (2.0 * jw + aa), 0.0, 1.0);
    edgeK = smoothstep(0.0, 0.025, d);
    vec2 id = vec2(cell, r);
    float h1 = pvH(id + 0.31), h2 = pvH(id + 7.7);
    // World-space wear continues across joints. Only a small tint changes per slab.
    float sc = dot(texture2D(uSlab, p * 0.41).rgb, vec3(0.333));
    float scM = dot(textureLod(uSlab, vec2(0.5), 14.0).rgb, vec3(0.333));
    float grain = clamp(sc/max(scM,0.02),0.65,1.35);
    vec3 c = vec3(0.202,0.199,0.187)*(0.94+0.12*h1);
    c *= mix(vec3(1.012,1.0,0.974),vec3(0.988,1.0,1.026),h2);
    c *= (0.74+0.26*grain)*(0.9+0.1*edgeK);
    float st = 0.58*wtNoise(p/7.6)+0.42*wtNoise(p/3.2+3.0);
    c *= 1.0-0.19*smoothstep(0.39,0.79,st);
    c *= 1.0-0.10*smoothstep(-1.4,-0.05,sd);
    // dust and, where it stays damp, moss packed into the joints
    float damp = smoothstep(0.55, 0.8, wtNoise(p * 0.4 + 11.0)) + 0.6 * smoothstep(-1.2, -0.1, sd);
    vec3 jc = mix(vec3(0.1, 0.092, 0.075), vec3(0.045, 0.058, 0.03), clamp(damp, 0.0, 1.0) * 0.7);
    c = mix(c, jc, joint * 0.9);
    return c;
  }
`;

// Keep the route coordinates, bevels, relief and joint mask from paths.js.
// Override only the slab finish when assembling the terrain shader.
const GARDEN_PATH = PATH_GLSL.replace(
  /vec3 c = mix\([^;]+;\s*c \*= clamp\(scan[^;]+;/,
  `vec3 c = vec3(0.194,0.197,0.188)*(0.94+0.12*h);
    c *= mix(vec3(0.986,1.0,1.018),vec3(1.014,1.0,0.982),tint);
    float stain = 0.6*wtNoise(p/7.6)+0.4*wtNoise(p/3.2+3.0);
    c *= (1.0-0.18*smoothstep(0.36,0.78,stain))
       * clamp(0.77+0.23*scan/max(mean,0.01),0.92,1.08);`
);

if (GARDEN_PATH === PATH_GLSL) console.warn('[terrain] PATH_GLSL slab override did not match paths.js');

// Sample the shuffled waterline intersections independently of the stone RNG.
// A maximal set at 3 m separation leaves at most about 6 m between clumps.
function bankSedges(terrain,courses,blocked) {
  const roots = [], cells = new Map();
  const key = (i,j) => i*512+j;
  let seed = 7621;
  const rand = () => (seed=seed*16807%2147483647)/2147483647;
  const sluice = L.places.find(p => p.id==='qinfangzha');
  for (const {x,z,j,wall,nx,nz} of courses) {
    if (j || wall || Math.hypot(x-sluice.x,z-sluice.z)<9 ||
        (Math.abs(x-bridgeSite.x)<4.6 && Math.abs(z-bridgeSite.z)<16) ||
        (Math.abs(x)<12 && Math.abs(z-59.7)<3.2)) continue;
    const u=Math.floor(x/3), v=Math.floor(z/3);
    let crowded=false;
    for (let i=u-1;i<=u+1;i++) for(let k=v-1;k<=v+1;k++)
      if (cells.get(key(i,k))?.some(p=>(p.x-x)**2+(p.z-z)**2<9)) crowded=true;
    if (crowded || blocked(x,z,.38,.56)) continue;
    const id=key(u,v);
    if (!cells.has(id)) cells.set(id,[]);
    cells.get(id).push({x,z});
    // Move to the water side of the joint. Roots start below the surface.
    const reach=.31+.40*rand();
    roots.push([x+nx*reach,z+nz*reach]);
  }
  const pos=[], rgb=[], idx=[];
  // Three triangles per tapered, arching blade. Fan out from several nodes.
  for(let i=0;i<22;i++) {
    const a=i*2.4, x=Math.cos(a), z=Math.sin(a), r=.17*rand();
    const h=.58+.42*rand(), lean=.08+.33*rand(), w=.013+.015*rand();
    const b=pos.length/3;
    for(const [t,side] of [[0,-1],[0,1],[.56,-1],[.56,1],[1,0]]) {
      const d=r+lean*t*t;
      pos.push(x*d+z*w*side,t*h,z*d-x*w*side);
      rgb.push(.012+.032*t,.021+.048*t,.006+.013*t);
    }
    idx.push(b,b+1,b+2,b+2,b+1,b+3,b+2,b+3,b+4);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const placements=[];
  for (const [x,z] of roots) {
    const sprays=1+Math.floor(rand()*3), h=.49+.54*rand();
    for(let i=0;i<sprays && placements.length<2200;i++) {
      const m=new THREE.Matrix4().makeRotationY(rand()*6.283);
      m.scale(new THREE.Vector3(.7+.48*rand(),h,.7+.48*rand()));
      placements.push(m.setPosition(x+i*(rand()-.5)*.32,-.06,z+i*(rand()-.5)*.32));
    }
  }
  const reeds=new THREE.InstancedMesh(geo,new THREE.MeshLambertMaterial({
    vertexColors:true,side:THREE.DoubleSide
  }),placements.length);
  placements.forEach((m,i)=>reeds.setMatrixAt(i,m));
  reeds.name='bankSedges';
  reeds.receiveShadow=true;
  terrain.add(reeds);
}

// Slice the rendered triangles, including the separate skin over the
// upstream cliff. The waterline on tall hills can lie well inside metric 0.
function buildRevetment(terrain, scene) {
  const crossings = [], faces = [terrain];
  // Both revetment and scattered bank rocks use the shared rock material.
  const stone = rockMaterial();
  const compileRock = stone.onBeforeCompile, rockKey = stone.customProgramCacheKey.bind(stone);
  stone.onBeforeCompile = function(sh, renderer) {
    compileRock.call(this, sh, renderer);
    sh.fragmentShader = sh.fragmentShader.replace('0.35*soaked', '0.25*soaked');
  };
  stone.customProgramCacheKey = () => rockKey() + '|wetBank25';
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    const {walkBridge,walkArch} = o.userData;
    if (walkBridge || walkArch) {
      const {w,halfLength:l} = walkBridge || walkArch;
      const line = (walkBridge?.points || [[-l,0],[l,0]]).map(([x,z]) => {
        const p = new THREE.Vector3(x,0,z).applyMatrix4(o.matrixWorld);
        return [p.x,p.z];
      });
      crossings.push({line,half:w/2});
    }
  });
  // The bank in B.liaoting is the indexed, unscaled rock sheet whose
  // upstream edge extends 19 m back from the tunnel origin.
  let vine, wallFrame;
  const joint = new THREE.Color('#3a352c');
  scene.getObjectByName('liaoting')?.traverse(o => {
    if (o.geometry?.type==='PlaneGeometry' && o.material?.map?.image?.height===384 && o.material.alphaTest>0) vine=o;
    if (o.material!==stone || !o.geometry.index || o.isInstancedMesh) return;
    o.geometry.computeBoundingBox();
    if (o.geometry.boundingBox.min.z < -18) {
      faces.push(o);
      wallFrame = o.matrixWorld.clone().invert();
      // Recessed backing between the ledges, visible through their joints.
      const {color,uv}=o.geometry.attributes;
      for(let i=0;i<color.count;i++) {
        color.setXYZ(i,joint.r,joint.g,joint.b);
        uv.setX(i,6+uv.getX(i));
      }
    }
  });
  const island = L.places.find(p => p.id==='zhuijin');
  const pier = L.places.find(p => p.id==='xingye');
  const yards = [...PAVE];
  for (const p of L.places) if (p.w && p.d) {
    const c=Math.abs(Math.cos(p.rot || 0)), s=Math.abs(Math.sin(p.rot || 0));
    yards.push([p.x,p.z,1+(p.w*c+p.d*s)/2,1+(p.w*s+p.d*c)/2]);
  }
  function blocked(x,z,width,r) {
    return Math.hypot(x-island.x,z-island.z)<9.1+r
      || (Math.abs(z-pier.z)<7.2+r && x>pier.x-18-r && x<pier.x+2+r)
      || yards.some(([u,v,w,d])=>Math.abs(x-u)<w+r && Math.abs(z-v)<d+r)
      || crossings.some(({line,half})=>polyDist(x,z,line)<half+0.24+r)
      || paths.some(path=>polyDist(x,z,path)<1.2+width);
  }

  let seed=8917;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const courses = [], a = new THREE.Vector3(), b = a.clone(), c = a.clone();
  const left = a.clone(), right = a.clone(), face = new THREE.Triangle(a,b,c);
  const normal = a.clone();
  const levels=[0], pavilion=L.places.find(p=>p.id==='ouxiang');
  for (const mesh of faces) {
    const wall = mesh!==terrain;
    const {index,attributes:{position}} = mesh.geometry;
    const read = (v,k)=>v.fromBufferAttribute(position,index.getX(k)).applyMatrix4(mesh.matrixWorld);
    for (let i=0;i<index.count;i+=3) {
      read(a,i); read(b,i+1); read(c,i+2);
      if (Math.max(a.y,b.y,c.y)<0) continue;
      face.getNormal(normal);
      if (Math.abs(normal.y)>0.9511 && Math.min(a.y,b.y,c.y)>0) continue;
      const [lo,mid,hi] = [a,b,c].sort((u,v)=>u.y-v.y);
      if (hi.y<=lo.y) continue;
      while (levels.at(-1)<hi.y) levels.push(levels.at(-1)+.15+.35*rand());
      for (let j=0; levels[j]<hi.y; j++) {
        const y=levels[j];
        if(y<lo.y) continue;
        left.lerpVectors(lo,hi,(y-lo.y)/(hi.y-lo.y));
        const end = y<mid.y ? lo : hi;
        right.lerpVectors(mid,end,(y-mid.y)/(end.y-mid.y));
        const dx=right.x-left.x, dz=right.z-left.z;
        const len=Math.hypot(dx,dz);
        if (len<0.001) continue;
        const count=Math.ceil(len/(j || wall ? .68 : .32));
        for (let n=0;n<count;n++) {
          const t=(n+.5+(rand()-.5)*(j || wall ? .5 : .22))/count;
          const x=left.x+dx*t, z=left.z+dz*t;
          if (Math.abs(x)>L.bounds.x[1] || Math.abs(z)>L.bounds.z[1]) continue;
          const west=x>-131 && x<-86 && z>-92 && z<-60;
          const cliff=wall || (y>1.1 && (west || Math.hypot(x-pavilion.x,z-pavilion.z)<40));
          const bridgeBank=Math.abs(x-bridgeSite.x)<32 && Math.abs(z-bridgeSite.z)<20;
          const focus=cliff || west || bridgeBank;
          // Ordinary courses share the waterline footprint. Only the
          // tunnel and high banks need independent uphill contours.
          if (j && !cliff && !west) continue;
          const metric=waterDepthMetric(x,z);
          if (!wall && (metric < (focus ? -4 : -1.65) || metric > (focus ? 2.5 : 0.46))) continue;
          const sign=normal.y<0 ? -1 : 1;
          const slope=sign/Math.hypot(normal.x,normal.z);
          courses.push({x,z,y,j,focus,wall,cliff,nx:normal.x*slope,nz:normal.z*slope,yaw:Math.atan2(-dz,dx),order:rand()});
        }
      }
    }
  }

  // Thin the short, adjoining contour segments together, independently
  // on each course. Keep the cliff skin and bridge banks first.
  courses.sort((a,b)=>b.wall-a.wall || b.focus-a.focus || a.order-b.order);
  bankSedges(terrain,courses,blocked);
  const buckets=Array.from({length:6},()=>[]), occupied=new Map(), crest=new Map(), vines=[], tufts=[];
  let total=0;
  const key=(i,k,j)=>((j*512+i)*512+k);
  const local = new THREE.Vector3();
  // Ordinary stones use full dimensions. Keep the existing two instances
  // per site, with small chocks concentrated in the upper course.
  const bankRotation=yaw=>new THREE.Euler((rand()-.5)*Math.PI*16/180,
    yaw+(rand()-.5)*Math.PI*50/180,(rand()-.5)*Math.PI*16/180,'YXZ');
  for (const {x,z,y,j,focus,cliff,wall,nx,nz,yaw} of courses) {
    // The terrain can protrude through the tunnel's backing. Treat both
    // layers in the same local frame, including the lowermost course.
    if (wallFrame) local.set(x,y,z).applyMatrix4(wallFrame);
    const grotto = wall || (wallFrame && local.x>-8.2 && local.x<-1.3 && local.z>-19.5 && local.z<-.5);
    const high = cliff || grotto;
    const i=Math.floor(x), k=Math.floor(z);
    const gap=grotto ? 1.08 : cliff ? .91 : focus ? .61 : .68;
    let near=false, principal=!high;
    // The shuffled sites form a maximal set of prominent stones spaced
    // at least 3 m apart. Search only during the initial CPU placement.
    const reach=high ? (grotto ? 2 : 1) : 3;
    for(let u=i-reach;u<=i+reach;u++) for(let v=k-reach;v<=k+reach;v++) {
      const neighbors=occupied.get(key(u,v,j));
      if(neighbors?.some(p=>(x-p.x)**2+(z-p.z)**2<gap*gap)) near=true;
      if(principal && neighbors?.some(p=>p.principal && (x-p.x)**2+(z-p.z)**2<9)) principal=false;
      if(high) for(const adj of [j-1,j+1]) {
        if(occupied.get(key(u,v,adj))?.some(p=>(x-p.x)**2+(z-p.z)**2<(grotto ? .64 : .45)**2)) near=true;
      }
    }
    if (near || (!high && j)) continue;
    if (!high && total>=5999) break;
    const width=grotto ? 2.5-1.3*rand()**1.65 : cliff ? 1.2+1.3*rand() : (rand()<.17 ? 1.08+.32*rand() : .71+.37*rand());
    const depth=width/(high ? 1.56+1.04*rand() : 1.08+.52*rand());
    const height=width*(grotto ? .39+.14*rand() : cliff ? .41+.31*rand() : .48+.27*rand());
    const push=high ? .2+.4*rand() : .04+.40*rand();
    const cx=x+nx*push, cz=z+nz*push;
    const radius=Math.hypot(.62*width,.58*depth,.28*height);
    if (blocked(cx,cz,high ? width : radius,radius)) continue;
    const cell=key(i,k,j);
    if (!occupied.has(cell)) occupied.set(cell,[]);
    occupied.get(cell).push({x,z,principal});
    let rot, cy;
    if (high) {
      const tilt=rand()*Math.PI/(grotto ? 48 : 12), axis=rand()*Math.PI*2;
      rot=new THREE.Euler(tilt*Math.cos(axis),yaw+(grotto ? .32 : .82)*(rand()-.5),tilt*Math.sin(axis),'YXZ');
      cy=j ? y+(.5-rand())*(grotto ? .13 : .33) : 0;
    } else {
      rot=bankRotation(yaw);
      cy=(rand()-.5)*.22;
    }
    const matrix=new THREE.Matrix4().makeRotationFromEuler(rot);
    matrix.scale(new THREE.Vector3(width/2,height,depth/2)).setPosition(cx,cy,cz);
    matrix.multiply(new THREE.Matrix4().makeTranslation(0,-.5,0));
    const color=bankTint(rand);
    if (grotto) {
      const grey=color.g;
      color.lerp(new THREE.Color(grey*.96,grey,grey*1.06),.56);
    }
    buckets[(high?3:0)+Math.floor(rand()*3)].push({matrix,color});
    if (!high) {
      // Follow a consistently oriented tangent even when triangle edges
      // reverse. Keep the heel buried in the slope and break the joints.
      const len=principal ? 1.12+.28*rand() : rand()<.77 ? .4+.30*rand() : .70+.38*rand();
      const d=len*(.65+.28*rand());
      const shift=(rand()-.5)*Math.min(.62,.55*width), inset=.10+.15*rand();
      const tx=cx+nz*shift-nx*inset, tz=cz-nx*shift-nz*inset;
      const seat=cy+.34*height;
      const h=principal ? .89+.2*rand()-seat : len*(.45+.27*rand());
      const topY=seat+.5*h;
      const capRadius=.5*Math.hypot(len,h,d);
      if (blocked(tx,tz,capRadius,capRadius)) {
        occupied.get(cell).at(-1).principal=false;
        if (++total>=6000) break;
        continue;
      }
      const cap=new THREE.Matrix4().makeRotationFromEuler(bankRotation(yaw));
      cap.scale(new THREE.Vector3(len/2,h,d/2)).setPosition(tx,topY,tz);
      cap.multiply(new THREE.Matrix4().makeTranslation(0,-.5,0));
      buckets[principal ? 2 : Math.floor(rand()*2)].push({matrix:cap,color:bankTint(rand)});
      total++;
      if(vhash(i,k)>.59) {
        const root=new THREE.Vector3(.32,.84,0).applyMatrix4(cap);
        root.x-=nx*.22*d; root.z-=nz*.22*d;
        const m=new THREE.Matrix4().makeRotationY(yaw+1.1);
        tufts.push(m.scale(new THREE.Vector3(.30,.24,.30)).setPosition(root));
      }
    }
    if(cliff && cy>1.4) {
      const angle=Math.atan2(nx,nz);
      if(rand()<.19) {
        const m=new THREE.Matrix4().makeRotationY(angle);
        m.scale(new THREE.Vector3(.62+.62*rand(),.58+1.28*rand(),1));
        vines.push(m.setPosition(cx+nx*depth*.49,cy+height*.33,cz+nz*depth*.49));
      }
      // Only the highest exposed ledge in each patch carries turf.
      const patch=key(Math.floor(cx/2),Math.floor(cz/2),0);
      const top=cy+.5*height;
      if (top>(crest.get(patch)?.top ?? -Infinity) && heightAt(x-nx*1.4,z-nz*1.4)<top+.45)
        crest.set(patch,{matrix,top});
    }
    if (++total>=6000) break;
  }
  function plant(geo,mat,placements) {
    const im=new THREE.InstancedMesh(geo,mat,placements.length);
    placements.forEach((m,i)=>im.setMatrixAt(i,m));
    im.receiveShadow=true;
    terrain.add(im);
  }
  if(vine && vines.length) plant(vine.geometry,vine.material,vines);
  for(const {matrix} of crest.values()) {
    for(let k=0;k<4;k++) {
      const root=new THREE.Vector3(rand()-.5,.86,rand()-.5).applyMatrix4(matrix);
      const m=new THREE.Matrix4().makeRotationY(rand()*6.28);
      tufts.push(m.scale(new THREE.Vector3(.5,.32+rand()*.54,.5)).setPosition(root));
    }
  }
  if(tufts.length) {
    const blades=[];
    for(let i=0;i<24;i++) {
      const angle=i*2.4, x=Math.cos(angle), z=Math.sin(angle), r=.5*rand();
      blades.push(x*r+.07*z,0,z*r-.07*x,x*r-.07*z,0,z*r+.07*x,x*(r+.36),.42+.58*rand(),z*(r+.36));
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(blades,3));
    geo.computeVertexNormals();
    plant(geo,new THREE.MeshLambertMaterial({color:'#41492b',side:THREE.DoubleSide}),tufts);
  }

  // Reuse the bank scatter's camera update. Repartition only after a 2 m
  // move, and keep conservative bounds for both copies of each bucket.
  const groups=[];
  buckets.forEach((list,i)=>{
    if (!list.length) return;
    const pair=[false,true].map(coarse=>{
      const geo=revetmentBlock(753+i,coarse,i>=3 ? 6 : 4);
      const im=new THREE.InstancedMesh(geo,stone,list.length);
      im.name='bankRevetment';
      im.receiveShadow=true;
      list.forEach(({matrix,color},n)=>{ im.setMatrixAt(n,matrix); im.setColorAt(n,color); });
      im.computeBoundingSphere();
      if(!coarse) im.count=0;
      terrain.add(im);
      return im;
    });
    groups.push({pair,list});
  });
  const data=scene.getObjectByName('bankRocks').userData, update=data.update;
  const last=new THREE.Vector3(1e5,0,0), at=new THREE.Vector3();
  data.update=pos=>{
    update(pos);
    if(last.distanceToSquared(pos)<4) return;
    last.copy(pos);
    for(const {pair,list} of groups) {
      pair[0].count=pair[1].count=0;
      for(const {matrix,color} of list) {
        at.setFromMatrixPosition(matrix);
        const range=Math.abs(at.x-bridgeSite.x)<32 && Math.abs(at.z-bridgeSite.z)<20 ? 24 : 14;
        const im=pair[at.distanceToSquared(pos)<range*range ? 0 : 1];
        im.setColorAt(im.count,color);
        im.setMatrixAt(im.count++,matrix);
      }
      for(const im of pair) im.instanceMatrix.needsUpdate=im.instanceColor.needsUpdate=true;
    }
  };
}

// Bake the woodland floor once. Both the turf and the grass roots read mask.x.
// A 3 m disc integrates neighbouring crowns without outlining each footprint.
export function bakeGroundShade(geometry) {
  const {position,aMask}=geometry.attributes;
  const {width,height,data}=groundUniforms.uCanopy.value.image;
  if (data.length!==2*width*height) return;
  const sx=width/geometry.parameters.width, sz=height/geometry.parameters.height;
  const offsets=[];
  for(let j=-3;j<=3;j++) for(let i=-3;i<=3;i++) {
    const r=Math.hypot(i,j);
    if(r<=3) offsets.push(Math.round(i*sx)+Math.round(j*sz)*width);
  }
  for(let i=0;i<position.count;i++) {
    const x=Math.floor(position.getX(i)*sx+width/2), z=Math.floor(position.getZ(i)*sz+height/2);
    if(x<6*sx || x>=width-6*sx || z<6*sz || z>=height-6*sz) continue;
    const center=x+z*width;
    let sum=0;
    for(const offset of offsets) sum+=data[2*(center+offset)];
    const grove=sum/(255*offsets.length), local=data[2*center]/255;
    const wx=position.getX(i), wz=position.getZ(i);
    const drift=vnoise(wx/15+8.3,wz/15-1.7)-.5;
    const gaps=vnoise(wx/2.5-5.2,wz/2.5+7.3)-.5;
    // A single mature crown peaks at ~0.69 before resampling. Restore
    // the blurred skirt, retaining gaps even where several crowns overlap.
    // Compare the 3 m blur with a 6 m neighbourhood. Where crowns
    // overlap, the red channel alone no longer identifies a trunk.
    let surround=0;
    for(const offset of offsets) surround+=data[2*(center+2*offset)];
    surround/=255*offsets.length;
    const dense=smooth(.29,.58,surround);
    const patch=.43*drift+.82*gaps;
    const woods=smooth(.39,.85,Math.min(.73-.14*dense,1.72*grove)+patch)*smooth(.035,.19,grove);
    const roots=smooth(.37,.62,local+.36*gaps-.27*dense);
    const core=smooth(.565,.605,local-.36*smooth(.46,.73,surround));
    const shade=Math.max(woods,.96*roots,.86*core);
    // Keep north-facing wall moisture separate from woodland litter.
    let mossK=aMask.getZ(i);
    for(let row=0;row<=3*sz;row++) {
      const wall=data[2*(center+row*width)+1]/255;
      mossK=Math.max(mossK,wall*(1-smooth(1.5,3,row/sz)));
    }
    aMask.setZ(i,mossK);
    aMask.setX(i,shade);
  }
  aMask.needsUpdate=true;
}

export function buildTerrain() {
  const W = 420, D = 360, NX = 336, NZ = 288;
  const geo = new THREE.PlaneGeometry(W, D, NX, NZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const mask = new Float32Array(pos.count * 4); // x: expanded shade, y: wet bank, z: moss, w: broad shade noise
  const c = new THREE.Color();
  const village = L.places.find((p) => p.id === 'daoxiang');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = heightAt(x, z);
    pos.setY(i, y);
    const n = noise(x * 0.9, z * 0.9);
    // garden ground cover: grass, moss and dry patches in irregular (value-noise) drifts
    const f1 = fbm(x * 0.045 + 3.1, z * 0.045 - 1.7), f2 = fbm(x * 0.014 + 40, z * 0.014 - 17), f3 = fbm(x * 0.21 - 9, z * 0.21 + 5);
    c.copy(grass).lerp(moss, smooth(0.47, 0.31, f1) * smooth(0.71, 0.41, f2));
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
    mask[i * 4 + 1] = w > -3.5 && w < 1.5 ? smooth(-3.5, -0.6, w) : 0; // wet band toward the water
    const dWall = Math.min(L.bounds.x[1] - Math.abs(x), L.bounds.z[1] - Math.abs(z));
    mask[i * 4 + 2] = inside ? (1 - smooth(0.5, 3.5, dWall)) * (0.6 + 0.4 * n) + (hillness > 2 ? smooth(2, 6, hillness) * 0.4 * f3 : 0) : 0;
    mask[i * 4 + 3] = vnoise(x/23,z/23);

    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aMask', new THREE.BufferAttribute(mask, 4));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const soil = texSet('forest_ground_06'), litter = texSet('nature/forrest_ground_01'), slab = texSet('concrete_floor_worn_001'), mud = texSet('nature/brown_mud_leaves_01'), turf = texSet('nature/leafy_grass');
  bakePaths(W, D);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSoil: { value: soil.map }, uSoilN: { value: soil.normal }, uLit: { value: litter.map },
      uSlab: { value: slab.map }, uSlabN: { value: slab.normal }, uPath: pathField, uMud: { value: mud.map }, uTurf: { value: turf.map }, uTurfN: { value: turf.normal },
      uPave: paveUniform,
      uWet: wetUniform, uTSnow: snowUniform, ...groundUniforms });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMask; varying vec4 vMask; varying vec3 wpW; varying vec3 wnW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = aMask; wpW = (modelMatrix * vec4(transformed, 1.0)).xyz; wnW = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSoil, uSoilN, uLit, uSlab, uSlabN, uMud, uTurf, uTurfN, uCanopy; uniform bool uGroundDay; uniform float uTSnow; varying vec4 vMask; varying vec3 wpW; varying vec3 wnW;\n float vPaveK;\n' + PAVE_GLSL
        // rain: only the stone paths take a sheen / mirror; grass and soil just darken (pbr.js multiplies its wet sheen by this)
        + 'float vMossK = 0.0, vPebK = 0.0;\n#define WET_SHEEN_K (0.1 + 0.9 * max(max(vPathK * (1.0 - vMossK), vPaveK), vPebK))\n' + WET_GLSL + PAVE_STONE + GARDEN_PATH + SHOULDER_GLSL + WELL_GLSL + XX_GLSL + FLOOR_GLSL)
      .replace('#include <map_fragment>', `
        vec2 tw = wpW.xz;
        // anti-tiling: rotated, differently scaled lookups blended by a low-frequency noise
        float at = wtNoise(tw * 0.05);
        // far away the tiled scans alias into bands at grazing angles: bias them toward their mean colour
        float detK = smoothstep(28.0, 95.0, vViewPosition.z), mb = detK * 9.0;
        vec3 soilC = mix(texture2D(uSoil, tw * 0.28, mb).rgb, texture2D(uSoil, mat2(0.8, 0.6, -0.6, 0.8) * tw * 0.11, mb).rgb, at);
        vec3 litC = mix(texture2D(uLit, tw * 0.42, mb*0.32).rgb, texture2D(uLit, mat2(0.6, -0.8, 0.8, 0.6) * tw * 0.35, mb*0.32).rgb, at);
        vec3 mudC = texture2D(uMud, mat2(0.8, -0.6, 0.6, 0.8) * tw * 0.38, mb*0.32).rgb;
        vec2 cuv = (tw + vec2(${W / 2}.0, ${D / 2}.0)) / vec2(${W}.0, ${D}.0);
        vec4 groundCover = texture2D(uCanopy,cuv);
        vec2 coverField = groundCover.rg;

        float n9 = wtNoise(tw/9.0+7.0), n23 = vMask.w;
        float mN = 0.48*n9+0.32*n23+0.20*wtNoise(tw*1.6);
        vec2 drift = (vec2(n9,n23)-0.5)*5.6;
        vec2 gridM = vec2(${W}.0,${D}.0);
        float under = vMask.x;
        // turf scan (leafy_grass): its luminance gives the sward structure, its green-vs-litter split
        // decides where a few dead leaves show; the hue comes from the vertex colour (low-sat green)
        vec3 tfC = mix(texture2D(uTurf, tw * 0.33, mb).rgb, texture2D(uTurf, mat2(0.6, -0.8, 0.8, 0.6) * tw * 0.14, mb).rgb, at);
        float tfL = dot(tfC, vec3(0.333));
        float turfMean = max(0.02,dot(textureLod(uTurf,vec2(0.5),14.0).rgb,vec3(0.333)));
        float tfG = smoothstep(-0.01, 0.05, tfC.g - tfC.r);          // green blades vs. brown leaves in the scan
        float litL = dot(litC, vec3(0.333)) / 0.36;
        vec3 lawn = vColor.rgb * mix(1.0, clamp(tfL / turfMean, 0.55, 1.5), 0.54);
        lawn = mix(lawn * vec3(1.08, 0.96, 0.82), lawn, mix(0.55, 1.0, tfG));  // a dusting of leaf litter, never a brown floor
        float leafMean = max(0.02,dot(textureLod(uLit,vec2(0.5),14.0).rgb,vec3(0.333)));
        float leafGrain = clamp(dot(litC, vec3(0.333)) / leafMean, 0.38, 1.7);
        vec3 beaten = vec3(0.105,0.088,0.062)*(0.82+0.18*leafGrain);
        beaten = mix(beaten,vec3(0.078,0.065,0.039),0.48*smoothstep(1.38,1.69,leafGrain));
        float mudMean = max(0.012,dot(textureLod(uMud,vec2(0.5),14.0).rgb,vec3(0.333)));
        float mudGrain = clamp(dot(mudC,vec3(0.333))/mudMean,0.32,1.85);
        float mottling = wtNoise(tw*0.54+drift*0.3);
        float litter = mix(mudGrain,leafGrain,smoothstep(0.2,0.74,mottling));
        vec3 earth = mix(vec3(0.040,0.029,0.016),vec3(0.062,0.045,0.026),
                         smoothstep(0.28,0.78,mottling+0.28*(leafGrain-1.0))) * litter;
        vec3 velvet = vec3(0.042,0.064,0.033)*(0.65+0.46*mN+0.18*leafGrain);
        vec2 zones = floorWeights(vMask, coverField.r, n9, wtNoise(tw*0.6));
        float leaves = smoothstep(1.22,1.65,leafGrain)*smoothstep(0.08,0.57,under);
        earth = mix(earth,vec3(0.155,0.126,0.067),0.73*leaves);
        float macro = 0.92 + 0.16 * smoothstep(0.30,0.70,0.55*at+0.45*n23);
        lawn *= mix(vec3(0.88,1.0,1.15),vec3(1.13,1.0,0.85),smoothstep(0.25,0.75,n9));
        earth = mix(earth, vec3(0.090,0.065,0.036)*litter, 0.50);
        if (uGroundDay) {
          lawn = mix(lawn, vec3(dot(lawn, vec3(0.2126,0.7152,0.0722))), 0.14);
          earth *= 1.12;
        }
        vec3 dampGrass = mix(velvet*1.45,lawn*vec3(0.78,0.91,0.80),0.65);
        vec3 g = lawn * (1.0-zones.x-zones.y) + earth * zones.x + dampGrass * zones.y;
        vec2 wallD = abs(tw) - vec2(${L.bounds.x[1]}.0, ${L.bounds.z[1]}.0);
        float boundary = max(wallD.x,wallD.y);
        float fieldK = smoothstep(9.0,12.0,boundary);
        if (fieldK > 0.0) {
          vec3 marginGrass = g;
          vec2 farm = mat2(0.985,0.174,-0.174,0.985) * tw;
          farm += vec2(3.2*sin(farm.y*0.035), 2.7*sin(farm.x*0.029));
          farm += 2.4*(vec2(wtNoise(tw/6.0),wtNoise(tw/7.0+17.0))-0.5);
          vec2 scaleM = vec2(32.0,29.0);
          vec2 cell = farm/scaleM-0.5;
          vec2 id = floor(cell);
          float halfBand = mix(0.75,1.5,wtNoise(tw/13.0));
          vec2 blendK = smoothstep(vec2(-halfBand),vec2(halfBand),(fract(cell)-0.5)*scaleM);
          vec3 plot = vec3(0.0);
          for (int j=0; j<2; j++) for (int i=0; i<2; i++) {
            vec2 key = id+vec2(float(i),float(j));
            float crop = wtHash(key+3.7);
            vec3 tint = crop < 0.38 ? vec3(0.110,0.120,0.086) :
                        crop < 0.67 ? vec3(0.119,0.108,0.089) : vec3(0.090,0.106,0.082);
            vec2 w = mix(1.0-blendK,blendK,vec2(float(i),float(j)));
            plot += tint*w.x*w.y;
          }
          float woods = 1.0-smoothstep(0.046,0.116,vColor.g);
          plot = mix(plot,vec3(0.077,0.089,0.073),woods);
          g = mix(marginGrass,plot*(0.96+0.08*n9),fieldK);
        }
        // trodden earth beside the paths; dirt roads outside the wall (through the main gate, and along the south wall)
        float rdA = (wpW.z > ${L.bounds.z[1]}.0 - 1.0) ? 1.0 - smoothstep(1.6, 3.0, abs(wpW.x - 4.0 * sin(wpW.z * 0.013))) : 0.0;
        float rdB = 1.0 - smoothstep(1.8, 3.4, abs(wpW.z - ${L.bounds.z[1] + 18}.0 - 3.0 * sin(wpW.x * 0.011)));
        float road = max(rdA, rdB) * (0.75 + 0.25 * wtNoise(tw * 0.9));
        float trod = road;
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
        // Follow the signed path field and the outer curb of the gate forecourt.
        float shoulder = wornShoulder(tw,verge);
        trod = max(trod,shoulder);
        if (verge < 0.82) {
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
          g = mix(g, stone * (uGroundDay ? 0.93 : 1.0), paveK);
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
          g = mix(1.5 * mossC * mix(1.0, 1.09, under), peb, vPebK);
          pathK = 0.0;
        }
        g = mix(g, velvet, smoothstep(0.03,0.48,vMask.z+0.12*(mottling-0.5)) * (1.0-paveK) * (1.0 - vMossK) * (1.0-pathK)*(1.0-trod));
        // vMask.y reaches 0.53 at two metres inland. Leave the wet cut below intact.
        float bankVelvet = smoothstep(0.42,0.65,vMask.y+0.08*(mottling-0.5));
        float northVelvet = smoothstep(-3.0,-1.9,wallD.y)*step(tw.y,0.0)
                          * step(wallD.x,0.0)*step(wallD.y,0.0);
        g = mix(g,velvet*0.70,max(bankVelvet,northVelvet)*(1.0-max(max(pathK,paveK),max(vMossK,trod))));
        float wallMoss = (1.0-smoothstep(1.1,1.8,abs(boundary)+0.32*(mottling-0.5)))
                       *(1.0-max(pathK,road));
        g = mix(g,velvet*(0.64+0.49*mudGrain),wallMoss*(1.0-northVelvet));
        g *= mix(0.55 * macro * (1.0 - (uGroundDay ? 0.02 : 0.12) * under), 1.0, pathK);

        // Grass overhang above the damp soil cut, including the dark root shadow.
        float fleck = wtNoise(tw*6.4) - 0.5;
        float lip = wpW.y - 0.59 + 0.09*fleck + 0.11*(mN-0.5);
        float wetLine = 1.0 - smoothstep(0.21,0.29,wpW.y + 0.052*fleck);
        float shoreK = max(smoothstep(0.43,0.86,vMask.y+0.14*(mottling-0.5)),
                           1.0-smoothstep(0.44,0.86,wpW.y));
        vec3 cutSoil = vec3(0.031,0.024,0.016)*(0.30+0.48*mudGrain+0.22*leafGrain);
        vec3 sod = velvet * (0.53 + 0.21 * fleck);
        float contact = 0.0;
        if (shoreK > 0.0) {
          vec2 dxBank = vec2(0.19/gridM.x,0.0), dzBank = vec2(0.0,0.19/gridM.y);
          float occ = texture2D(uCanopy,cuv).b;
          occ = max(occ,0.72*max(max(texture2D(uCanopy,cuv+dxBank).b,texture2D(uCanopy,cuv-dxBank).b),
                                 max(texture2D(uCanopy,cuv+dzBank).b,texture2D(uCanopy,cuv-dzBank).b)));
          contact = smoothstep(0.02,0.68,occ)*shoreK;
        }
        vec3 faceN = normalize(cross(dFdx(wpW), dFdy(wpW)));
        float upBank = min(abs(faceN.y),abs(normalize(wnW).y));
        float cliff = (1.0-smoothstep(0.83,0.95,upBank)) * (1.0-paveK);
        float exposed = cliff*(1.0-smoothstep(0.34,0.85,wpW.y+0.14*fleck));
        vec3 vergeC = mix(cutSoil,sod,smoothstep(-0.05,0.09,lip)*(1.0-exposed));
        vergeC *= 0.68+0.32*smoothstep(0.0,0.07,abs(lip+0.022));
        g = mix(g,vergeC,shoreK*(1.0-pathK)*(1.0-paveK));
        vec2 soilStep = vec2(0.43)/gridM;
        float stoneEdge = max(max(texture2D(uCanopy,cuv+vec2(soilStep.x,0.0)).b,
                                  texture2D(uCanopy,cuv-vec2(soilStep.x,0.0)).b),
                              max(texture2D(uCanopy,cuv+vec2(0.0,soilStep.y)).b,
                                  texture2D(uCanopy,cuv-vec2(0.0,soilStep.y)).b));
        float organic = (1.0-fieldK)*(1.0-max(max(pathK,paveK),max(road,vPebK)));
        float bareK = organic*(1.0-vMossK)*(1.0-shoreK);
        g = mix(g,beaten*0.54,max(shoulder,stoneEdge)*bareK);
        vec3 rootSoil = vec3(0.109,0.094,0.073)*(0.80+0.20*litter+0.09*fleck);
        rootSoil = mix(rootSoil,vec3(0.166,0.125,0.073),0.64*leaves);
        g = mix(g,rootSoil,groundCover.a*bareK);
        g *= 0.81 * (1.0 - 0.25 * wetLine);
        g *= mix(1.0, uGroundDay ? mix(0.93,1.0,under) : 0.93, organic);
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
        roughnessFactor = mix(roughnessFactor, 0.35, wetLine);
        roughnessFactor = mix(roughnessFactor, 0.8, snowK);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (detK < 0.995) { vec3 tn = mix(texture2D(uTurfN, tw * 0.33).xyz, texture2D(uSoilN, tw * 0.28).xyz, max(under * 0.6, trod));
          tn = mix(tn, texture2D(uSoilN, mat2(0.8, -0.6, 0.6, 0.8) * tw * 0.16).xyz, under * 0.8);
          tn = mix(tn, texture2D(uSoilN, tw * 0.5).xyz, vMossK * 0.7);
          vec3 slabN = mix(texture2D(uSlabN,tw*0.41).xyz,vec3(0.5,0.5,1.0),0.46+0.29*vPaveK);
          tn = mix(tn,slabN,pathK*(1.0-vMossK))*2.0-1.0;
          tn.xy *= mix(1.36,0.64,max(cliff,max(pathK,under))) * (1.0 - snowK * 0.85);
          tn.xy *= 1.0 - detK;
          vec3 wN = normalize(wnW + vec3(tn.x, 0.0, -tn.y) * 0.9);
          // Convert millimetres of dressed-edge relief into world slopes.
          vec2 dx = dFdx(tw), dy = dFdy(tw);
          float det = dx.x * dy.y - dy.x * dx.y;
          float course = mix(relief, -0.004*pJoint - 0.002*(1.0-pEdge), vPaveK);
          vec2 slope = (dFdx(course) * vec2(dy.y, -dy.x) + dFdy(course) * vec2(-dx.y, dx.x))
                     * sign(det) / max(abs(det), 1e-9);
          wN.xz -= clamp(slope, -0.38, 0.38) * max(cliff,max(vPathK, vPaveK)) * (1.0 - vMossK) * (1.0 - snowK);
          normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); }`)
      .replace('#include <lights_fragment_begin>', 'float rPreWet = roughnessFactor;\n' + WET_APPLY + `
        // grass and soil soak up the rain: they darken but stay matte (no frosty sheen); only paths glisten
        if (uWet > 0.0) {
          float sk = WET_SHEEN_K;
          roughnessFactor = mix(max(rPreWet * 0.92, 0.72), roughnessFactor, sk);
          roughnessFactor = mix(roughnessFactor, 0.35, wetLine);
          material.roughness = min(max(roughnessFactor, 0.0525) + geometryRoughness, 1.0);
          material.diffuseColor = diffuseColor.rgb * mix(0.85, 1.0, sk);
          material.diffuseContribution = material.diffuseColor;
        }
        #include <lights_fragment_begin>`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= 1.0 - 0.46 * coverField.g;
        reflectedLight.indirectSpecular *= 1.0 - 0.30 * coverField.g;
        // Dielectric highlights survive even with very dark albedo. Attenuate
        // them after both light accumulators, leaving snow and paving intact.
        float soilK = organic*(1.0-snowK);
        float glintK = mix(1.0,mix(0.24,0.12,shoreK),soilK);
        reflectedLight.directSpecular *= glintK;
        reflectedLight.indirectSpecular *= glintK;
        reflectedLight.indirectDiffuse *= 1.0-0.16*soilK;
        float jointAO = 1.0-0.58*contact*soilK;
        reflectedLight.directDiffuse *= jointAO;
        reflectedLight.indirectDiffuse *= jointAO;`)
      // the outer skirt dissolves into the haze toward its rim, so the land never shows an edge
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(700.0, 1450.0, max(abs(wpW.x), abs(wpW.z))));
        #endif`);
    shadeUnderRoof(sh);
  };
  mat.customProgramCacheKey = () => 'terrain-pbr15';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  mesh.userData.noSnow = true; // snow is handled in the shader above (snowify's colour hook does not apply here)
  // Outer skirt: low-poly ground out to ±1500 m so the land runs on into the haze instead of ending in a cliff.
  const skirt = new THREE.Mesh(skirtGeometry(W, D), mat);
  skirt.name = 'terrainSkirt'; skirt.receiveShadow = true; skirt.userData.noSnow = true;
  mesh.add(skirt);
  // main adds terrain before places and bridges. Capture the original
  // walk surfaces before batching strips their userData.
  mesh.addEventListener('added',function attachBanks() {
    mesh.removeEventListener('added',attachBanks);
    const scene=mesh.parent;
    function ready() {
      scene.removeEventListener('childadded',onChild);
      buildRevetment(mesh,scene);
    }
    function onChild({child}) { if (child.name==='bankRocks') ready(); }
    if (scene.getObjectByName('bankRocks')) ready();
    else scene.addEventListener('childadded',onChild);
  });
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
