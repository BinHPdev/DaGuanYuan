import { plumTree, plumBlossoms } from './plum.js';
import { paths } from './paths.js';
import { bindPhenology } from './seasonalFlora.js';
import { clearLanding, clearHall, herbBed, reedBed, crownLevel, bambooHeight } from './planting.js';
// Instanced vegetation: species from the text (翠竹, 垂柳, 梨花, 西府海棠, 芭蕉, 杏花, 红梅, 青松, 梧桐, 芦苇, 荷叶 …).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import L from './layout.json';
import { heightAt, waterDepthMetric, polyDist, groundHeight, groundUniforms, CANOPY_GRID } from './terrain.js';
import { leafTexture, foliageTexture } from './textures.js';
import { triplanarPBR, wettable } from './pbr.js';

let seed = 12345;

// ---------------------------------------------------------------- wind
// Shared uniforms (uTime advanced by dynamics.js) and per-material sway parameters.
export const floraUniforms = { uGrassSeason: { value: 0 }, uTime: { value: 0 }, uWind: { value: 1 } };
// Positions of flowering trees / flower beds, consumed by dynamics.js (petals, butterflies).
export const floraInfo = { blossoms: [], flowerSpots: [] };
let season = 'spring', applySeason;
export function setSeason(value) {
  if (!['spring', 'summer', 'autumn', 'winter'].includes(value) || value === season) return;
  season = value;
  floraUniforms.uGrassSeason.value = ['spring', 'summer', 'autumn', 'winter'].indexOf(value);
  applySeason?.(season);
}

const WIND = {
  outer: { amp: 0.1, h: 6, freq: 0.9 }, outerPine: { amp: 0.06, h: 8, freq: 0.75 },
  willow: { amp: 0.05, h: 6, freq: 1.25, droop: 0.38 },
  pine: { amp: 0.07, h: 8, freq: 0.75 },
  generic: { amp: 0.13, h: 6, freq: 1.0 }, wutong: { amp: 0.13, h: 7, freq: 0.9 }, mulberry: { amp: 0.12, h: 4.5, freq: 1.1 },
  osmanthus: { amp: 0.08, h: 4, freq: 1.1 },
  pear: { amp: 0.11, h: 4.5, freq: 1.1 }, haitang: { amp: 0.12, h: 4.5, freq: 1.05 }, peach: { amp: 0.11, h: 4, freq: 1.15 },
  apricot: { amp: 0.11, h: 4, freq: 1.15 }, plum: { amp: 0.09, h: 3.5, freq: 1.2 },
  vines: { amp: 0.05, h: 0.8, freq: 2.0 }, crops: { amp: 0.07, h: 0.5, freq: 2.2 },
  tumi: { amp: 0.03, h: 0.5, freq: 2.0 }, muxiang: { amp: 0.03, h: 0.5, freq: 2.0 },
  peony: { amp: 0.06, h: 0.8, freq: 1.8 }, shaoyao: { amp: 0.06, h: 0.7, freq: 1.9 }, rose: { amp: 0.06, h: 1.0, freq: 1.8 },
  // bamboo: culms sway slowly and far; the leaf clusters add a fast, small flutter on top
  bamboo: { amp: 0.5, h: 8, freq: 0.6 }, banana: { amp: 0.08, h: 3.2, freq: 1.5 }, reed: { amp: 0.3, h: 2.4, freq: 1.7 },
  lotus: { amp: 0.0, h: 1, freq: 1, bob: 0.035 }, petals: { amp: 0.0, h: 1, freq: 1, bob: 0.02 },
};
const LEAF_FLUTTER = { flutter: 0.035, flutterFreq: 6.5 };

// Vertex-shader sway: grows with height above the template origin; phase from the instance position.
// Chains any onBeforeCompile already on the material (its vertex code runs before the sway).
export function windify(mat, params) {
  const u = {
    uAmp: { value: params.amp }, uH: { value: params.h }, uFreq: { value: params.freq },
    uDroop: { value: params.droop || 0 }, uBob: { value: params.bob || 0 },
    uFlut: { value: params.flutter || 0 }, uFlutF: { value: params.flutterFreq || 6 },
  };
  const hang = !!params.hangAttr, flut = !!params.flutter;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  // pbr.js routes onBeforeCompile through a prototype accessor (stored in __obc), so check both
  const hasPrev = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile') || typeof mat.__obc === 'function';
  mat.onBeforeCompile = (sh, r) => {
    Object.assign(sh.uniforms, floraUniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uAmp, uH, uFreq, uDroop, uBob, uFlut, uFlutF;' + (hang ? '\nattribute float aHang; attribute float aPh; varying float vHang;' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 wIp = instanceMatrix[3].xyz;
        #else
          vec3 wIp = vec3(0.0);
        #endif
        float wPh = dot(wIp.xz, vec2(0.37, 0.21));
        float wHk = clamp(transformed.y / uH, 0.0, 1.4); wHk *= wHk;
        float wGust = 0.55 + 0.45 * sin(uTime * 0.31 + wIp.x * 0.015 + wIp.z * 0.01);
        float wSw = sin(uTime * uFreq + wPh) * 0.7 + sin(uTime * uFreq * 2.3 + wPh * 1.7) * 0.3;
        // Wind in garden coordinates. Cancel the random yaw of each plant, retaining its scale.
        vec2 wOffset = vec2(wSw, 0.45 * cos(uTime * uFreq * 0.83 + wPh)) * uAmp * wHk;
        ${hang ? '' : `float wHang = 1.0 - smoothstep(uH * 0.25, uH * 0.85, transformed.y);
        wOffset += uDroop * wHang * vec2(sin(uTime * uFreq * 1.4 + wPh + transformed.y * 0.9),
                                        0.6 * cos(uTime * uFreq * 1.1 + wPh + transformed.y * 0.7));`}
        transformed.y += uBob * sin(uTime * 1.1 + wPh * 3.0);` + (flut ? `
        // leaf flutter: fast, small, per-vertex phase so neighbouring leaves move independently
        { float fp = dot(position, vec3(7.1, 3.3, 5.7)) + wPh * 2.0;
          transformed += vec3(sin(uTime * uFlutF + fp), sin(uTime * uFlutF * 1.3 + fp * 1.7) * 0.6, cos(uTime * uFlutF * 0.9 + fp)) * uFlut * (0.5 + 0.5 * wGust) * uWind * clamp(transformed.y / uH, 0.2, 1.0); }` : '') + (hang ? `
        // 柳条: each strand swings like a pendulum chain — amplitude and lag grow toward its tip
        vHang = aHang;
        float hk = aHang * aHang;
        float hw = sin(uTime * uFreq * 1.3 + wPh + aHang * 1.8 + aPh) * 0.75 + sin(uTime * uFreq * 2.7 + wPh * 1.3 + aHang * 3.1) * 0.25;
        wOffset += uDroop * hk * vec2(1.6 * hw, 1.1 * cos(uTime * uFreq * 1.05 + wPh + aHang * 2.2 + aPh * 1.3));
        transformed.y += uDroop * 0.25 * hk * hw * hw * wGust * uWind;` : '') + `
        #ifdef USE_INSTANCING
          vec2 wAxis = normalize(instanceMatrix[0].xz);
          wOffset = vec2(dot(wOffset, wAxis), dot(wOffset, vec2(-wAxis.y, wAxis.x)));
        #endif
        transformed.xz += wOffset * wGust * uWind;`);
    if (hang) {
      // strands thin out toward their tips: leaves drop out in rows as aHang → 1
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHang;')
        .replace('#include <alphatest_fragment>', `{ float hr = fract(sin(floor(vMapUv.y * 46.0) * 91.7 + floor(vMapUv.x * 2.0) * 13.1) * 43758.5);
          diffuseColor.a *= step(vHang * vHang * vHang * 0.3, hr); }
        #include <alphatest_fragment>`);
    }
    if (hasPrev) prev.call(mat, sh, r);
  };
  mat.customProgramCacheKey = () => (prevKey && hasPrev ? prevKey() : '') + '|flora-wind' + (hang ? '-hang' : '') + (flut ? '-flut' : '');
  return mat;
}

// Crossed planes: normals point away from the plant's axis (and a little up) so clumps shade as volumes.
function radialNormals(geo, cy) {
  const pa = geo.attributes.position, na = geo.attributes.normal;
  for (let k = 0; k < pa.count; k++) {
    const nx = pa.getX(k), ny = Math.max(pa.getY(k) - cy, 0) * 0.5 + 0.6, nz = pa.getZ(k), l = Math.hypot(nx, ny, nz) || 1;
    na.setXYZ(k, nx / l, ny / l, nz / l);
  }
  return geo;
}
// Double-sided foliage keeps one normal for both faces (the crown normal), plus light that passes
// through thin leaves: looking toward the sun, the canopy glows a translucent yellow-green
// (a cheap subsurface term on -L·V), strongest on the outer, lit leaves (vertex AO in vColor).
export function foliageLit(mat, { keepFaces = false, trans = 0.45 } = {}) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    if (!keepFaces) sh.fragmentShader = sh.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 fV = normalize(vViewPosition);
        float fT = pow(max(dot(-fV, directionalLights[0].direction), 0.0), 3.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1.2, 0.55) * directionalLights[0].color * (fT * ${trans.toFixed(3)} + 0.06);
      }
      #endif`);
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|foliage' + (keepFaces ? 'k' : '') + trans;
  return mat;
}

const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const sstep = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// Real foliage is far less saturated than paint-box green.
function desat(color, k = 0.3) {
  const c = new THREE.Color(color), l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  c.r += (l - c.r) * k; c.g += (l - c.g) * k; c.b += (l - c.b) * k;
  return c;
}

// Per-instance tint so neighbouring trees of one species differ (±8 % value, ≈ ±4° hue).
function jitterInstances(im, n, dv = 0.08, dh = 0.05) {
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const v = 1 + (rnd() * 2 - 1) * dv, h = (rnd() * 2 - 1) * dh;
    c.setRGB(v * (1 + h), v * (1 + h * 0.25), v * (1 - h));
    im.setColorAt(i, c);
  }
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
}

// Alpha-tested cards are drawn as whole quads by override-material passes (GTAO's normal/depth
// pre-pass), which stamps rectangular AO ghosts over the sky. Skip those passes for card meshes;
// the cards carry their own crown occlusion in vertex colour.
// Alpha-to-coverage cards also keep the destination alpha: coverage comes from the fragment alpha,
// but writing that alpha (< 1) would let the page show through the leaves as a pale veil. Masking
// the alpha channel for these draws is free (unlike blending, which costs ~10 ms on wide views).
function skipOverridePasses(im) {
  let n = -1, masked = false;
  im.onBeforeRender = (r, sc, cam, geo, mat) => {
    if (mat !== im.material && !mat.isShaderMaterial) { n = im.count; im.count = 0; return; }
    if (mat.alphaToCoverage) { r.state.buffers.color.setMask(true); r.getContext().colorMask(true, true, true, false); masked = true; }
  };
  im.onAfterRender = (r) => {
    if (n >= 0) { im.count = n; n = -1; }
    if (masked) { r.getContext().colorMask(true, true, true, true); masked = false; }
  };
  return im;
}

function a2c(mat) { mat.alphaToCoverage = true; return mat; }

// Two-level instance LOD: each instance is drawn either by its near meshes (full detail) or its far
// meshes (few, larger cards / fewer rings). The split is redone before the scene's matrices update
// whenever the viewer has moved a few metres, so the new instance buffers upload in the same frame.
const LODS = [];
let lodCam = null;
function lodSet(mats, near, far, dist, jit = []) {
  const P = mats.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
  const cols = jit.map(([dv, dh]) => mats.map(() => { if (!dv && !dh) return new THREE.Color(1, 1, 1); const v = 1 + (rnd() * 2 - 1) * dv, h = (rnd() * 2 - 1) * dh; return new THREE.Color(v * (1 + h), v * (1 + h * 0.25), v * (1 - h)); }));
  const last = new THREE.Vector3(1e9, 0, 0), d2 = dist * dist;
  const all = [...near, ...far];
  const capture = (im) => { const prev = im.onBeforeRender; im.onBeforeRender = function (r, sc, cam, geo, mat, grp) {
    if (mat === im.material && cam.isPerspectiveCamera && cam.position.y > 0) lodCam = cam; prev.call(this, r, sc, cam, geo, mat, grp); }; };
  all.forEach((im) => { im.frustumCulled = !!im.userData.cull; capture(im); if (jit.length) im.setColorAt(0, new THREE.Color(1, 1, 1)); });
  const put = (list, idx, i) => list.forEach((im, k) => { im.setMatrixAt(idx, mats[i]); if (cols[k % cols.length]) im.setColorAt(idx, cols[k % cols.length][i]); });
  const update = (p) => {
    if (last.distanceToSquared(p) < 9) return;
    last.copy(p);
    let a = 0, b = 0;
    for (let i = 0; i < mats.length; i++) { if (P[i].distanceToSquared(p) < d2) put(near, a++, i); else put(far, b++, i); }
    near.forEach((im) => { im.count = a; im.visible = a > 0; }); far.forEach((im) => { im.count = b; im.visible = b > 0; });
    all.forEach((im) => { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
  };
  // until the first camera is seen, everything is near
  for (let i = 0; i < mats.length; i++) put(near, i, i);
  near.forEach((im) => (im.count = mats.length)); far.forEach((im) => (im.count = 0));
  LODS.push(update);
}

// ---------------------------------------------------------------- cluster textures
// Canvas → RGBA DataTexture with the colour of transparent texels bled from the opaque ones, so
// mip-mapped (alpha-to-coverage) edges don't pick up a dark fringe.
function bledTexture(canvas, { srgb = true, repeat = false, cutoff = 0.3 } = {}) {
  const w = canvas.width, h = canvas.height, src = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  let sr = 0, sg = 0, sb = 0, sn = 0;
  for (let i = 0; i < src.length; i += 4) if (src[i + 3] > 128) { sr += src[i]; sg += src[i + 1]; sb += src[i + 2]; sn++; }
  sn = sn || 1;
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4; // flip: canvas top = v 1
    const a = src[i + 3];
    if (a < 8) { d[o] = sr / sn; d[o + 1] = sg / sn; d[o + 2] = sb / sn; d[o + 3] = a; }
    else { d[o] = src[i]; d[o + 1] = src[i + 1]; d[o + 2] = src[i + 2]; d[o + 3] = a; }
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.mipmaps = coverageMips(d, w, h, cutoff);
  t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
// Mip chain whose alpha is rescaled per level so the share of texels passing the alpha cut stays
// what it is at full resolution: distant foliage keeps its density instead of dissolving into
// sparkles (colour is alpha-weighted so leaves don't pick up the transparent texels' colour).
function coverageMips(d0, w0, h0, cutoff) {
  const cut = cutoff * 255;
  const cov = (d) => { let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > cut) n++; return n / (d.length / 4); };
  const target = cov(d0);
  const levels = [{ data: d0, width: w0, height: h0 }];
  let d = d0, w = w0, h = h0;
  while (w > 1 || h > 1) {
    const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), o = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let r = 0, g = 0, b = 0, a = 0, wa = 0, r0 = 0, g0 = 0, b0 = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const i = ((Math.min(h - 1, y * 2 + dy)) * w + Math.min(w - 1, x * 2 + dx)) * 4, al = d[i + 3];
        r += d[i] * al; g += d[i + 1] * al; b += d[i + 2] * al; wa += al; a += al; r0 += d[i]; g0 += d[i + 1]; b0 += d[i + 2];
      }
      const k = (y * nw + x) * 4;
      if (wa > 0) { o[k] = r / wa; o[k + 1] = g / wa; o[k + 2] = b / wa; } else { o[k] = r0 / 4; o[k + 1] = g0 / 4; o[k + 2] = b0 / 4; }
      o[k + 3] = a / 4;
    }
    // find the alpha scale that restores the coverage
    let lo = 0.5, hi = 6;
    const raw = new Uint8Array(nw * nh); for (let i = 0; i < raw.length; i++) raw[i] = o[i * 4 + 3];
    const covAt = (sc) => { let n = 0; for (let i = 0; i < raw.length; i++) if (raw[i] * sc > cut) n++; return n / raw.length; };
    for (let it = 0; it < 14; it++) { const m = (lo + hi) / 2; if (covAt(m) < target) lo = m; else hi = m; }
    const sc = (lo + hi) / 2;
    for (let i = 0; i < raw.length; i++) o[i * 4 + 3] = Math.min(255, raw[i] * sc);
    levels.push({ data: o, width: nw, height: nh });
    d = o; w = nw; h = nh;
  }
  return levels;
}
const R = (a, b) => a + Math.random() * (b - a);

// One leaf: a pointed ellipse with a lighter half and a pale midrib (grey values; tinted later).
function drawLeaf(g, len, wid, v0, curl = 0) {
  g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(wid, len * 0.25, wid * 0.8 + curl, len * 0.7, curl, len);
  g.bezierCurveTo(-wid * 0.8 + curl, len * 0.7, -wid, len * 0.25, 0, 0);
  g.fillStyle = `rgb(${v0},${v0},${v0})`; g.fill();
  g.save(); g.clip();
  g.fillStyle = `rgba(255,255,255,${R(0.04, 0.12)})`; g.fillRect(0, 0, wid * 1.2, len);
  g.restore();
  g.strokeStyle = `rgba(${v0 > 200 ? 0 : 255},${v0 > 200 ? 0 : 255},${v0 > 200 ? 0 : 255},${R(0.08, 0.16)})`; g.lineWidth = Math.max(0.6, wid * 0.1);
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(curl * 0.3, len * 0.5, curl, len * 0.92); g.stroke();
}

// Broadleaf cluster: twigs with ovate leaves, denser toward the middle, irregular silhouette.
const LEAF_TEX = {};
function broadleafTexture(kind = 'leaf') {
  if (LEAF_TEX[kind]) return LEAF_TEX[kind];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const small = kind === 'small';
  const twigs = small ? 13 : 11;
  for (let t = 0; t < twigs; t++) {
    const a0 = R(0, Math.PI * 2), x0 = 128 + Math.cos(a0) * R(0, 40), y0 = 128 + Math.sin(a0) * R(0, 40);
    const a = a0 + R(-0.6, 0.6), len = R(60, 100);
    g.strokeStyle = 'rgb(70,62,50)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len); g.stroke();
    const nl = small ? 16 : 12;
    for (let k = 0; k < nl; k++) {
      const s = R(0.15, 1), px = x0 + Math.cos(a) * len * s, py = y0 + Math.sin(a) * len * s;
      if (Math.hypot(px - 128, py - 128) > 108) continue;
      g.save(); g.translate(px, py); g.rotate(a - Math.PI / 2 + R(-1.1, 1.1) + (k % 2 ? 0.7 : -0.7));
      const L0 = small ? R(10, 16) : R(18, 30);
      drawLeaf(g, L0, L0 * R(0.28, 0.42), Math.floor(R(120, 235)), R(-3, 3));
      g.restore();
    }
  }
  return (LEAF_TEX[kind] = bledTexture(c));
}

// Blossom cluster: small five-petal flowers in loose bunches on bare twigs.
// Plum has its own flower texture in plum.js.
//   apricot 杏 — white petals flushed pink at the base, red calyx, deep pink-red buds (粉白带红晕)
//   peach 桃 — pink petals, darker centre;  haitang 西府海棠 — rose-pink outside, paler inside, many red buds;
//   pear 梨 — white with dark anthers.
const BLOSSOM_PAL = {
  apricot: { petal: [[252, 230, 230], [246, 212, 216], [255, 240, 238], [240, 196, 204]], blush: 'rgba(214,96,112,0.75)', eye: 'rgba(150,40,45,0.85)', bud: [[214, 92, 104], [226, 128, 138]], budP: 0.3 },
  peach: { petal: [[244, 176, 198], [236, 152, 184], [250, 200, 218]], blush: 'rgba(205,90,120,0.5)', eye: 'rgba(160,50,70,0.8)', bud: [[214, 100, 130]], budP: 0.22 },
  haitang: { petal: [[240, 180, 198], [230, 150, 176], [248, 208, 222]], blush: 'rgba(196,60,100,0.55)', eye: 'rgba(214,180,120,0.8)', bud: [[196, 66, 88], [210, 92, 110]], budP: 0.38 },
  pear: { petal: [[250, 250, 246], [242, 244, 238]], blush: 'rgba(200,210,180,0.35)', eye: 'rgba(90,50,60,0.9)', bud: [[236, 238, 226]], budP: 0.15 },
};
// Blossom bunch card (花簇): 4–6 tight bunches of 7–16 open flowers each, packed so a bunch reads as
// one soft pink/white ball at a distance, but up close as single five-petalled flowers with a blush
// and stamens. Thin pale twig stubs only (dark twigs average into brown speckle in the mips);
// 海棠/梨/桃 carry a few fresh leaves under the flowers. Flowers are drawn back to front with
// darker petal undersides first, so each bunch has depth.
const BLOSSOM_LEAF = { haitang: [[112, 132, 78], 2], pear: [[124, 146, 84], 2], peach: [[110, 136, 80], 1] };
function blossomTexture(kind) {
  if (kind === 'plum') return (LEAF_TEX['b-plum'] ||= bledTexture(plumBlossoms()));
  if (LEAF_TEX['b-' + kind]) return LEAF_TEX['b-' + kind];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const pal = BLOSSOM_PAL[kind], lf = BLOSSOM_LEAF[kind];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rgb = ([r, gg, b], f = 1) => `rgb(${Math.min(255, r * f) | 0},${Math.min(255, gg * f) | 0},${Math.min(255, b * f) | 0})`;
  const nB = 5 + Math.floor(Math.random() * 2);
  const bunches = [];
  for (let i = 0; i < nB; i++) {
    const a = (i / nB) * Math.PI * 2 + R(-0.4, 0.4), d = i === 0 ? R(0, 16) : R(44, 72);
    bunches.push([128 + Math.cos(a) * d, 128 + Math.sin(a) * d, R(30, 42)]);
  }
  // twig stubs: from each bunch toward the card edge (pale, thin)
  g.strokeStyle = 'rgb(150,132,112)'; g.lineWidth = 1.1;
  for (const [bx, by] of bunches) {
    const a = Math.atan2(by - 128, bx - 128) + R(-0.5, 0.5), l = R(18, 40);
    g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + Math.cos(a + 0.3) * l * 0.5, by + Math.sin(a + 0.3) * l * 0.5, bx + Math.cos(a) * l, by + Math.sin(a) * l); g.stroke();
  }
  for (const [bx, by, br] of bunches) {
    // leaves under the flowers
    if (lf) for (let k = 0; k < lf[1]; k++) {
      const a = R(0, 6.28), L0 = R(20, 30);
      g.save(); g.translate(bx + Math.cos(a) * br * 0.55, by + Math.sin(a) * br * 0.55); g.rotate(a - Math.PI / 2);
      g.fillStyle = rgb(lf[0], R(0.85, 1.15));
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L0 * 0.32, L0 * 0.3, L0 * 0.22, L0 * 0.8, 0, L0); g.bezierCurveTo(-L0 * 0.22, L0 * 0.8, -L0 * 0.32, L0 * 0.3, 0, 0); g.fill();
      g.restore();
    }
    const nf = 22 + Math.floor(Math.random() * 12);
    const fl = [];
    for (let k = 0; k < nf; k++) { const a = R(0, 6.28), d = Math.sqrt(Math.random()) * br * 0.8; fl.push([bx + Math.cos(a) * d, by + Math.sin(a) * d, d / br]); }
    fl.sort((p, q) => q[2] - p[2]); // outer (further back) first, centre on top
    for (const [px, py, dd] of fl) {
      const fr = R(7.0, 10.0) * (1 - 0.2 * dd);
      const bud = Math.random() < pal.budP * 0.7 * (0.4 + dd);
      g.save(); g.translate(px, py); g.rotate(R(0, 6.28));
      if (bud) {
        g.fillStyle = rgb(pick(pal.bud), R(0.9, 1.05)); g.beginPath(); g.ellipse(0, 0, fr * 0.38, fr * 0.52, 0, 0, 7); g.fill();
      } else {
        const col = pick(pal.petal);
        // petal undersides / shadow ring first, then the petals, blush, stamens
        g.fillStyle = rgb(col, 0.8); g.beginPath(); g.arc(0, 0, fr * 1.02, 0, 7); g.fill();
        g.fillStyle = rgb(col, R(0.95, 1.03));
        for (let q = 0; q < 5; q++) { g.rotate(1.2566); g.beginPath(); g.ellipse(0, fr * 0.52, fr * 0.46, fr * 0.54, 0, 0, 7); g.fill(); }
        const bg = g.createRadialGradient(0, 0, 0, 0, 0, fr * 0.7);
        bg.addColorStop(0, pal.blush); bg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = bg; g.beginPath(); g.arc(0, 0, fr * 0.7, 0, 7); g.fill();
        g.fillStyle = pal.eye; g.beginPath(); g.arc(0, 0, fr * 0.17, 0, 7); g.fill();
        g.fillStyle = 'rgba(235,205,120,0.9)';
        for (let q = 0; q < 6; q++) { const a = q * 1.047; g.beginPath(); g.arc(Math.cos(a) * fr * 0.28, Math.sin(a) * fr * 0.28, 0.9, 0, 7); g.fill(); }
      }
      g.restore();
    }
  }
  return (LEAF_TEX['b-' + kind] = bledTexture(c));
}

// 竹叶簇: 2×2 atlas; each cell is one spray of lanceolate leaves hanging from a point at the
// top centre (leaf ≈ 10–17 cm on a ≈ 32 cm card). Colour baked: dark glossy green, paler
// yellow-green undersides, the odd yellowed tip.
let BAMBOO_TEX = null;
function bambooLeafTexture() {
  if (BAMBOO_TEX) return BAMBOO_TEX;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * 256, oy = Math.floor(cell / 2) * 256;
    const n = 8 + cell;
    // Alternating blades on a bent twig, avoiding a radial rosette or detached leaf bases.
    g.strokeStyle = 'rgb(92,100,62)'; g.lineWidth = 2.1;
    const lean = (cell % 2 ? -1 : 1) * R(15, 32);
    const twig = t => [ox + 128 + lean * t * t, oy + 1 + 85 * t];
    g.beginPath(); g.moveTo(...twig(0)); g.quadraticCurveTo(ox + 128, oy + 43.5, ...twig(1)); g.stroke();
    for (let k = 0; k < n; k++) {
      const t = (k + 1) / n, [bx, by] = twig(t);
      const ang = (k % 2 ? 1 : -1) * (1.28 - 1.05 * t) + R(-0.16, 0.16);
      const len = Math.min(R(108, 160), (123 - Math.abs(lean) * t * t) / Math.max(0.1, Math.abs(Math.sin(ang))));
      const wid = len * R(0.095, 0.142);
      g.save(); g.beginPath(); g.rect(ox + 1, oy + 1, 254, 254); g.clip();
      g.translate(bx, by); g.rotate(ang);
      // lanceolate blade drooping with a slight curve
      const curl = R(-14, 14);
      const hue = R(80, 104), sat = R(15, 27), lit = R(21, 31) + 3 * t;
      const grd = g.createLinearGradient(-wid, 0, wid, 0);
      grd.addColorStop(0, `hsl(${hue},${sat}%,${lit - 4}%)`); grd.addColorStop(0.5, `hsl(${hue},${sat}%,${lit + 6}%)`); grd.addColorStop(1, `hsl(${hue + 4},${sat + 6}%,${lit + 12}%)`);
      g.fillStyle = grd;
      g.beginPath(); g.moveTo(0, 0);
      g.bezierCurveTo(wid * 0.9, len * 0.12, wid * 0.7 + curl * 0.6, len * 0.7, curl, len);
      g.bezierCurveTo(-wid * 0.6 + curl * 0.6, len * 0.7, -wid * 0.9, len * 0.12, 0, 0);
      g.fill();
      // yellowed / dried tip on a few leaves
      if (Math.random() < 0.17) {
        g.save(); g.clip();
        const tg = g.createLinearGradient(0, len * 0.55, 0, len);
        tg.addColorStop(0, 'rgba(160,150,80,0)'); tg.addColorStop(1, `rgba(${Math.floor(R(150, 185))},${Math.floor(R(140, 160))},80,0.85)`);
        g.fillStyle = tg; g.fillRect(-wid * 2, 0, wid * 4 + Math.abs(curl) * 2, len);
        g.restore();
      }
      g.strokeStyle = `hsla(${hue},25%,${lit + 22}%,0.55)`; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(0, 2); g.quadraticCurveTo(curl * 0.3, len * 0.5, curl, len * 0.95); g.stroke();
      g.restore();
    }
  }
  return (BAMBOO_TEX = bledTexture(c));
}

// 竹竿: one internode per texture repeat (v). R = fine longitudinal streaks (multiplied),
// G = signed axial slope of the double ridge, B = sheath scar, A = wax bloom.
let CULM_TEX = null;
function culmTexture() {
  if (CULM_TEX) return CULM_TEX;
  const w = 64, h = 256, d = new Uint8Array(w * h * 4);
  const streak = Array.from({ length: w }, () => 0.9 + Math.random() * 0.1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const angle = x * 2 * Math.PI / w;
    const v = (1 + y / h + 0.003 * Math.sin(angle * 2) + 0.002 * Math.sin(angle * 5)) % 1;
    const o = (y * w + x) * 4;
    const s = streak[x] * (0.95 + 0.05 * Math.random());
    const scar = Math.exp(-((v - 0.012) ** 2) / 0.00004) + 0.6 * Math.exp(-((v - 0.988) ** 2) / 0.00002);
    const ridge = Math.exp(-((v - 0.03) ** 2) / 0.00012);
    const lip = Math.exp(-((v - 0.98) ** 2) / 0.00018);
    const slope = (v - 0.03) * ridge * 115 + (v - 0.98) * lip * 80;
    const powder = sstep(0.81 + 0.08 * Math.cos(angle * 3), 0.96, v) * (1 - sstep(0.965, 0.99, v)) * (0.65 + 0.35 * Math.random());
    d[o] = Math.min(255, (s * (1 + ridge * 0.25)) * 230);
    d[o + 1] = Math.round(128 + 126 * slope);
    d[o + 2] = Math.min(255, scar * 255);
    d[o + 3] = Math.min(255, powder * 255);
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8; t.needsUpdate = true;
  return (CULM_TEX = t);
}

// ---------------------------------------------------------------- tree parts
// Indexed geometry with a smooth per-position colour variation (keeps foliage soft, not faceted).
function colored(geo, color, keepUv = false) {
  const g = geo;
  if (!keepUv) g.deleteAttribute('uv');
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  const P = g.attributes.position;
  for (let i = 0; i < n; i++) {
    const v = 0.88 + 0.12 * Math.sin(P.getX(i) * 3.1 + P.getY(i) * 2.3) * Math.cos(P.getZ(i) * 2.7);
    a[i * 3] = c.r * v; a[i * 3 + 1] = c.g * v; a[i * 3 + 2] = c.b * v;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// Dense, dark inner mass of a crown (seen through gaps between cards) — low-poly, it is mostly hidden.
function blob(r, color, x, y, z, sy = 1, detail = 0) {
  const ico = new THREE.IcosahedronGeometry(r, detail);
  ico.deleteAttribute('normal'); ico.deleteAttribute('uv');
  const g = mergeVertices(ico);
  const p = g.attributes.position;
  const salt = rnd() * 100;
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
    const h = Math.sin(X * 12.9898 / r + Y * 78.233 / r + Z * 37.719 / r + salt) * 43758.5453;
    const k = 0.8 + (h - Math.floor(h)) * 0.32; // same displacement for shared vertices -> no cracks
    p.setXYZ(i, X * k, Y * k * sy, Z * k);
  }
  g.translate(x, y, z);
  g.computeVertexNormals();
  return colored(g, color);
}
// Bark pieces keep their UVs (the triplanar bark shader needs USE_MAP) and carry a vertex tint:
// darker, mossy toward the root.
function barkTint(g, color, gain = 1.25) {
  const c = new THREE.Color(color).multiplyScalar(gain), m = new THREE.Color('#4d5236'), P = g.attributes.position, a = new Float32Array(P.count * 3), t = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i);
    t.copy(c).lerp(m, sstep(0.9, 0.0, y) * 0.45).multiplyScalar(0.8 + 0.2 * sstep(-0.3, 1.2, y));
    a[i * 3] = t.r; a[i * 3 + 1] = t.g; a[i * 3 + 2] = t.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// Trunk with a root flare, sunk 0.4 m into the ground so it never floats on slopes.
function trunk(h, r, color = '#cfc6b8', lean = 0) {
  const sink = 0.4, H = h + sink;
  const g = new THREE.CylinderGeometry(r * 0.66, r, H, 8, 5);
  g.translate(0, H / 2 - sink, 0);
  const p = g.attributes.position, salt = rnd() * 10;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ang = Math.atan2(z, x);
    const flare = 1 + 0.7 * Math.exp(-Math.max(0, y) / 0.35) * (0.7 + 0.3 * Math.sin(ang * 5 + salt));
    const bump = 1 + 0.08 * Math.sin(ang * 3 + y * 2.3 + salt);
    x *= flare * bump; z *= flare * bump;
    x += lean * Math.max(0, y) ** 2 / h;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return barkTint(g, color);
}
// far trunk: 5 sides, 2 rings plus a flared foot (same silhouette at ≥ 55 m, a tenth of the triangles)
function farTrunk(h, r, color, lean = 0) {
  const sink = 0.4, H = h + sink, g = new THREE.CylinderGeometry(r * 0.66, r, H, 5, 2, true);
  g.translate(0, H / 2 - sink, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const fl = 1 + 0.5 * Math.exp(-Math.max(0, y) / 0.35);
    x *= fl; z *= fl; x += lean * Math.max(0, y) ** 2 / h;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return barkTint(g, color);
}
function limb(x0, y0, z0, x1, y1, z1, r, color, gain) {
  const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r * 0.55, r, len, 5);
  g.translate(0, len / 2, 0);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())));
  g.translate(x0, y0, z0);
  return barkTint(g, color, gain);
}

// Leaf-cluster cards scattered through an ellipsoid canopy (alpha-to-coverage, tinted by vertex colour).
// Vertex colour carries the crown lighting: inner cards are occluded (darker), outer/top cards lit.
function cards(r, color, x, y, z, sy = 1, n = 34, size = 1.0, hang = false, shellBias = 0, sat = 0.28) {
  const list = [], c = desat(color, sat), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, rf = Math.min(1, Math.cbrt(rnd()) + shellBias * rnd()), rr = rf * r;
    const px = x + Math.sqrt(1 - u * u) * Math.cos(th) * rr, py = y + u * rr * sy, pz = z + Math.sqrt(1 - u * u) * Math.sin(th) * rr;
    const s = size * r * (0.7 + rnd() * 0.5);
    const g = new THREE.PlaneGeometry(s, hang ? s * 1.8 : s);
    if (hang) g.translate(0, -s * 0.8, 0), g.rotateY(rnd() * Math.PI);
    else { e.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e)); }
    g.translate(px, py, pz);
    { // crown-volume normals: each card is lit as part of the whole canopy, not as a flat plane
      const pa = g.attributes.position, na = g.attributes.normal;
      for (let k = 0; k < pa.count; k++) {
        const nx = pa.getX(k) - x, ny = (pa.getY(k) - y) / sy + r * 0.35, nz = pa.getZ(k) - z, l = Math.hypot(nx, ny, nz) || 1;
        na.setXYZ(k, nx / l, ny / l, nz / l);
      }
    }
    const top = (py - (y - r * sy)) / (2 * r * sy);
    const ao = 0.5 + 0.5 * sstep(0.15, 0.95, rf);           // occlusion toward the crown centre
    const shade = ao * (0.82 + 0.28 * top);                  // lighter toward the top
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) { const v = shade * (0.9 + rnd() * 0.2); col[k] = c.r * v; col[k + 1] = c.g * v; col[k + 2] = c.b * v; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    list.push(g);
  }
  return mergeGeometries(list);
}

// Species: trunk [h, r, bark tint, lean], canopy lobes [r, leaf colour, x, y, z, sy], card texture.
// fl = blossom cards {c: colour, k: share of the card count, s: size}.
const SPEC = {
  // flowering shrubs as leaf + blossom clusters (蔷薇/宝相, 牡丹, 芍药, 荼蘼, 木香)
  rose: { t: [0.3, 0.03, '#4a3a26'], lobes: [[0.55, '#4b7a30', 0, 0.55, 0, 0.8], [0.3, '#b8384a', 0.22, 0.85, 0.12, 0.7], [0.28, '#e08a9c', -0.22, 0.8, -0.15, 0.7]], tex: 'blossom', n: 16, size: 0.9, shrub: true },
  peony: { t: [0.25, 0.03, '#4a3a26'], lobes: [[0.5, '#55803a', 0, 0.45, 0, 0.75], [0.26, '#c45a7c', 0.05, 0.8, 0, 0.6], [0.2, '#eab0c2', -0.2, 0.72, 0.15, 0.6]], tex: 'blossom', n: 14, size: 1.0, shrub: true },
  shaoyao: { t: [0.2, 0.02, '#4a3a26'], lobes: [[0.42, '#5d8a3a', 0, 0.38, 0, 0.75], [0.22, '#e597ab', 0, 0.68, 0, 0.6]], tex: 'blossom', n: 12, size: 1.0, shrub: true },
  tumi: { t: [0.05, 0.02, '#4a3a26'], lobes: [[0.45, '#5a8a3c', 0, 0.1, 0, 0.5], [0.35, '#f2efe6', 0.1, 0.2, 0.1, 0.5]], tex: 'blossom', n: 14, size: 1.0, shrub: true },
  muxiang: { t: [0.05, 0.02, '#4a3a26'], lobes: [[0.45, '#5a8a3c', 0, 0.1, 0, 0.5], [0.35, '#eee2b0', 0.1, 0.2, 0.1, 0.5]], tex: 'blossom', n: 14, size: 1.0, shrub: true },
  // 蘅芜苑异草: trailing leafy masses with 实若丹砂 berries and 花如金桂 clusters (cards, not balls)
  vines: { t: [0.05, 0.02, '#3d4a2a'], lobes: [[0.75, '#3f6a2e', 0, 0.35, 0, 0.55], [0.55, '#4f7a36', 0.45, 0.25, 0.2, 0.5], [0.22, '#a8382f', -0.3, 0.45, 0.25, 0.6], [0.2, '#c9a743', 0.25, 0.5, -0.3, 0.6]], tex: 'leaf', n: 26, size: 1.1, shrub: true },
  // flowering trees: green leaf crown with pale blossom sprays mixed through it
  // 花期: the blossom cards carry their own colour (white/pink petals, red calyx and buds); fl.c only tints.
  // leafK scales the leaf cards — 杏 flowers before it leafs out ("幾百株杏花，如噴火蒸霞一般", 第十七回).
  pear: { t: [2.6, 0.22], lobes: [[1.8, '#7c8f5a', 0, 3.6, 0], [1.4, '#83955e', 1, 3.1, 0.6], [1.3, '#778a55', -0.9, 3.3, -0.5]], tex: 'small', n: 30, fl: { c: '#f6f4ee', k: 1.2, s: 0.9, kind: 'pear' } },
  haitang: {
    t: [2.65, 0.27, '#bba89b', 0.11], lobes: [
      [2.25, '#5f7d41', 0.08, 4.94, -0.15, 0.52],
      [1.82, '#66844a', 1.68, 4.18, -0.87, 0.52],
      [1.71, '#5a773d', -1.64, 4.12, -0.98, 0.48],
      [1.93, '#617f43', -0.24, 4.25, 1.61, 0.5],
    ], tex: 'leaf', n: 30, size: 0.86, leafK: 0.55, fl: { c: '#ffffff', k: 1.3, s: 0.72, kind: 'haitang' },
  },
  peach: { t: [2.0, 0.2], lobes: [[1.6, '#66804a', 0, 2.8, 0], [1.2, '#6c864d', 0.9, 2.5, 0.4], [1.1, '#5f7a45', -0.8, 2.6, -0.3]], tex: 'small', n: 30, leafK: 0.6, fl: { c: '#ffffff', k: 1.4, s: 0.95, kind: 'peach' } },
  apricot: { t: [2.2, 0.2], lobes: [[1.8, '#6c8450', 0, 3.0, 0], [1.4, '#728a54', 1, 2.7, 0.5], [1.3, '#66804a', -0.9, 2.8, -0.5]], tex: 'small', n: 30, leafK: 0.25, fl: { c: '#fff4f4', k: 2.2, s: 1.05, kind: 'apricot' } },
  plum: { fl: { kind: 'plum' } },
  // 成荫: broad, full crowns; a dark core inside each lobe keeps them from looking see-through
  pine: { t: [4.5, 0.32, '#c4ae9c', 0.05], lobes: [[2.9, '#2f4c32', 0.4, 5.6, 0, 0.5], [2.5, '#36553a', -1.5, 4.6, 0.6, 0.5], [2.2, '#2a4630', 1.5, 6.6, -0.5, 0.5], [1.8, '#31503a', -0.2, 7.5, 0.2, 0.5], [2.2, '#2d4a33', 0.9, 4.2, 1.2, 0.45]], tex: 'needle', n: 40, core: 0.5 },
  wutong: { t: [4.5, 0.32, '#d2d8c0'], lobes: [[3.6, '#5f8a3c', 0, 6.3, 0, 0.85], [2.8, '#6c9646', 2.2, 5.5, 0.9, 0.85], [2.8, '#557e36', -2.1, 5.7, -0.8, 0.85], [2.4, '#5a8439', 0.4, 5.2, -2.0, 0.8]], tex: 'leaf', n: 54, core: 0.55 },
  mulberry: { t: [2.4, 0.22], lobes: [[1.9, '#5d8a35', 0, 3.4, 0], [1.4, '#6a9640', 1.0, 3.0, 0.5]], tex: 'leaf' },
  osmanthus: { t: [1.6, 0.2], lobes: [[2.0, '#3f6a32', 0, 2.8, 0, 1.1], [1.0, '#4a7236', 0.8, 3.2, 0.6, 0.6]], tex: 'small' },
  generic: { t: [3.0, 0.28], lobes: [[3.1, '#557f34', 0, 4.4, 0, 0.85], [2.5, '#4c7530', 1.8, 3.8, 0.9, 0.85], [2.5, '#628a3c', -1.7, 4.0, -1.0, 0.85], [2.1, '#52793a', 0.3, 3.6, -1.9, 0.8]], tex: 'leaf', n: 52, core: 0.55 },
  // 墙外树带 (far model only: ≥ 20 m beyond the wall): few, large cards, same silhouettes
  outer: { t: [3.4, 0.3], lobes: [[3.4, '#4f7232', 0, 4.8, 0, 0.85], [2.8, '#476a2e', 2.0, 4.1, 1.0, 0.85], [2.7, '#5a7e38', -1.9, 4.3, -1.1, 0.85]], tex: 'leaf', n: 18, size: 1.5, core: 0.6 },
  outerPine: { t: [4.8, 0.32, '#c4ae9c', 0.05], lobes: [[3.0, '#2f4c32', 0.4, 6.0, 0, 0.55], [2.6, '#36553a', -1.5, 5.0, 0.6, 0.55], [2.0, '#2a4630', 1.2, 7.4, -0.4, 0.55]], tex: 'needle', n: 16, size: 1.5, core: 0.55 },
};
const BARK = { willow: 'nature/bark_willow' }; // everything else: nature/bark_brown_02

// Blossom bunches (E3): flower cards gathered into clusters on the outer, upper part of each lobe,
// each cluster on its own thin branch — "成团" pink/white masses on the wood, with gaps between them,
// instead of an even sprinkle of flower cards through the whole crown.
function blossomClusters(lobe, color, nCards, cardS, wood, r, bark) {
  const [lr, , x, y, z, sy = 1] = lobe;
  const c = desat(color, 0), e = new THREE.Euler(), M4 = new THREE.Matrix4(), out = [];
  const m = Math.max(3, Math.round(nCards / 4));
  const base = [x * 0.8, y - lr * sy * 0.3, z * 0.8];
  let acc = 0;
  for (let i = 0; i < m; i++) {
    const az = rnd() * Math.PI * 2, u = -0.3 + rnd() * 1.25, cu = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u))), rf = 0.72 + rnd() * 0.34;
    const C = [x + Math.cos(az) * cu * rf * lr, y + Math.min(1, u) * rf * lr * sy, z + Math.sin(az) * cu * rf * lr];
    // A crooked shoot, tapered right into its flowers. Two open spans cost fewer faces than a capped cylinder.
    const root = new THREE.Vector3(...base), tip = new THREE.Vector3(...C);
    const elbow = root.clone().lerp(tip, 0.53);
    elbow.x -= 0.12 * Math.sin(az * 3) * (tip.z - root.z);
    elbow.z += 0.12 * Math.sin(az * 3) * (tip.x - root.x);
    elbow.y -= 0.1 * root.distanceTo(tip);
    wood.push(tubeAlong([root, elbow, tip], r * 0.14, r * 0.027, 4, bark));
    acc += nCards / m; const k = Math.floor(acc); acc -= k;
    for (let q = 0; q < k; q++) {
      const s = cardS * (0.8 + rnd() * 0.4);
      const g = new THREE.PlaneGeometry(s, s);
      e.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI); g.applyMatrix4(M4.makeRotationFromEuler(e));
      g.translate(C[0] + (rnd() - 0.5) * s * 0.7, C[1] + (rnd() - 0.5) * s * 0.5, C[2] + (rnd() - 0.5) * s * 0.7);
      const pa = g.attributes.position, na = g.attributes.normal;
      for (let j = 0; j < pa.count; j++) {
        const nx = pa.getX(j) - x, ny = (pa.getY(j) - y) / sy + lr * 0.35, nz = pa.getZ(j) - z, l = Math.hypot(nx, ny, nz) || 1;
        na.setXYZ(j, nx / l, ny / l, nz / l);
      }
      // flowers stay light (dark-shaded pink reads as brown): mild occlusion only
      const top = (C[1] - (y - lr * sy)) / (2 * lr * sy), shade = (0.8 + 0.2 * sstep(0.6, 1, rf)) * (0.9 + 0.12 * top);
      const col = new Float32Array(pa.count * 3);
      for (let j = 0; j < col.length; j += 3) { const v = shade * (0.94 + rnd() * 0.1); col[j] = c.r * v; col[j + 1] = c.g * v; col[j + 2] = c.b * v; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.push(g);
    }
  }
  return mergeGeometries(out);
}
// 怡红院「其势若伞，丝垂翠缕，葩吐丹砂」. Each side limb fans into long,
// arched sprays with alternating leaves and deep crimson terminal flower clusters.
function haitangFringe(anchor, bark, wood, leaf, flower) {
  const az = Math.atan2(anchor.z, anchor.x);
  for (let j = 0; j < 13; j++) {
    const a = az + (j - 6) * 0.215 + 0.08 * Math.sin(j * 4 + az);
    const span = 1.62 + 0.47 * Math.cos(2.37 * j + az);
    const drop = 0.72 + 0.42 * Math.sin(1.87 * j + az);
    const path = [anchor];
    for (let k = 1; k <= 6; k++) {
      const t = k / 6, d = span * (1 - (1 - t) ** 2);
      const p = anchor.clone().add(new THREE.Vector3(Math.cos(a) * d, 1.5 * t * (1 - t) - drop * t ** 3, Math.sin(a) * d));
      path.push(p);
      if (k < 2) continue;
      const angle = a + (k % 2 ? 1 : -1) * 0.86;
      leaf.push(colored(new THREE.PlaneGeometry(0.44, 0.48).translate(0, -0.1, 0)
        .rotateX(0.68).rotateY(angle).translate(p.x, p.y, p.z), k < 5 ? '#658249' : '#829750', true));
      if (k >= 4) flower.push(colored(new THREE.PlaneGeometry(0.42, 0.42)
        .rotateX(0.4).rotateY(angle).translate(p.x, p.y, p.z), k === 6 ? '#e86b78' : '#ffbeca', true));
    }
    wood.push(tubeAlong(path, 0.033, 0.004, 4, bark));
  }
}
function treeTemplate(sp) {
  if (sp === SPEC.plum) return plumTree(tubeAlong);
  const [h, r, bark = '#cfc6b8', lean = 0] = sp.t;
  const wood = [], core = [], leaf = [], flower = [];
  if (sp.shrub) {
    // small shrubs: no bark texture, everything vertex-coloured as before
    core.push(colored(new THREE.CylinderGeometry(r * 0.7, r, h, 5).translate(0, h / 2, 0), bark));
    for (const [lr, col, x, y, z, sy = 1] of sp.lobes) {
      core.push(blob(lr * 0.5, desat(col, 0.3).multiplyScalar(0.72).getStyle(), x, y, z, sy, 1));
      leaf.push(cards(lr * 1.05, col, x, y, z, sy, sp.n || 44, sp.size || 1.15, false));
    }
    return { core: mergeGeometries(core), leaf: mergeGeometries(leaf), tex: sp.tex, shrub: true };
  }
  wood.push(trunk(h, r, bark, lean));
  for (const [lr, col, x, y, z, sy = 1] of sp.lobes) {
    // Vary the crotch height along the trunk. The first leader covers the cut end.
    const forkY = h * (x === sp.lobes[0][2] && z === sp.lobes[0][4] ? 0.93 : 0.73 + 0.11 * Math.sin(x * 3.1 + z));
    const forkX = lean * forkY * forkY / h;
    if (sp === SPEC.haitang || sp.fl || sp === SPEC.generic || sp === SPEC.wutong || sp === SPEC.mulberry) {
      const root = new THREE.Vector3(forkX, forkY, 0), tip = new THREE.Vector3(x * 0.8, y - lr * sy * 0.3, z * 0.8);
      const elbow = root.clone().lerp(tip, 0.6).add(new THREE.Vector3(-z * 0.1, 0.28, x * 0.1));
      wood.push(tubeAlong([root, elbow, tip], r * 0.54, r * 0.26, sp === SPEC.haitang ? 7 : 5, bark));
      if (sp === SPEC.haitang && Math.hypot(x, z) > 1) haitangFringe(tip, bark, wood, leaf, flower);
    } else wood.push(limb(forkX, forkY, 0, x * 0.8, y - lr * sy * 0.3, z * 0.8, r * 0.5, bark));
    // dark inner mass: the crown reads as solid shade, light only through its outer gaps
    if (!sp.fl || sp.core) core.push(blob(lr * (sp.core || 0.3), desat(col, 0.35).multiplyScalar(0.34).getStyle(), x, y, z, sy * 0.9));
    leaf.push(cards(lr * 1.05, col, x, y, z, sy, Math.round((sp.n || 44) * (sp.fl ? 1.1 : 1) * (sp.leafK ?? 1)), sp.size || 1.15, false, 0));
    if (sp.fl) flower.push(blossomClusters([lr, col, x, y, z, sy], sp.fl.c, Math.round((sp.n || 44) * sp.fl.k * 1.5), lr * 0.62 * sp.fl.s, wood, r, bark));
  }
  return {
    wood: mergeGeometries(wood), core: core.length ? mergeGeometries(core) : null, leaf: leaf.length ? mergeGeometries(leaf) : null,
    flower: flower.length ? mergeGeometries(flower) : null, tex: sp.tex,
  };
}
const SPECIES = {
  // vines handled as a SPEC entry below (leaf cards)
  crops: () => mergeGeometries([blob(0.35, '#86a83e', 0, 0.2, 0, 0.8, 1), blob(0.25, '#e3d14a', 0.3, 0.25, 0, 0.8, 1)]),
};

// ---------------------------------------------------------------- 垂柳 (Salix babylonica)
// A short, thick, leaning trunk forks at 2–3 m into 4–6 limbs rising at 45–70°; each limb throws
// secondary branches that arch outward and bend down. The 柳条 hang in locks (绺) of 4–9 from
// the whole arc of every secondary branch — so the curtain falls in several layers with gaps
// between them, outer locks longest (to about a metre above the ground), inner ones short.
//
// Spray texture: 4 columns (64 × 1024 px each ≈ 30 cm × 4.8 m); each is one hanging 柳条 — a
// thin twig with a few lateral twiglets that hang alongside it, all set with narrow 8–12 cm
// leaves pointing down and out. Tip at the bottom (v = 0), thinning out over the last metre.
const WILLOW_COLS = 4, WILLOW_TEXLEN = 16; // texture length = 16 × ribbon width (isotropic)
// dense: the far model's texture — more twiglets and broader leaves, so a few wide ribbons still
// read as a full curtain at a distance.
const STRAND_TEX = {};
function strandTexture(dense = false, dormant = false) {
  const key = dense + ':' + dormant;
  if (STRAND_TEX[key]) return STRAND_TEX[key];
  const CW = 64, H = 1024, c = document.createElement('canvas'); c.width = CW * WILLOW_COLS; c.height = H;
  const g = c.getContext('2d');
  const leafAt = (x, y, dirA, len, wid, v) => {
    g.save(); g.translate(x, y); g.rotate(dirA);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath(); g.moveTo(0, 0);
    g.quadraticCurveTo(wid, len * 0.35, 0, len); g.quadraticCurveTo(-wid, len * 0.35, 0, 0); g.fill();
    g.restore();
  };
  // twig from (x0, y0) hanging down to yEnd; returns nothing, draws leaves along it
  const twig = (ox, x0, y0, yEnd, lw, sway) => {
    const pts = [];
    for (let y = y0; y <= yEnd; y += 8) pts.push([x0 + Math.sin(y * 0.011 + sway) * 3 + Math.sin(y * 0.031 + sway * 2) * 1.2, y]);
    if (pts.length < 2) return;
    g.strokeStyle = dormant ? 'rgb(173,143,107)' : 'rgb(120,112,82)';
    for (let i = 1; i < pts.length; i++) {
      const f = (pts[i][1] - y0) / Math.max(1, yEnd - y0);
      g.lineWidth = lw * (1 - 0.6 * f); g.beginPath(); g.moveTo(ox + pts[i - 1][0], pts[i - 1][1]); g.lineTo(ox + pts[i][0], pts[i][1]); g.stroke();
    }
    if (dormant) return;
    // leaves: alternate, close-set; smaller and sparser toward the tip of the strand (canvas bottom)
    let side = Math.random() < 0.5 ? -1 : 1;
    for (let y = y0 + 3; y < yEnd - 4;) {
      const tipK = Math.max(0, (y - H * 0.78) / (H * 0.22)); // 0 … 1 over the last ~1 m
      const i = Math.min(pts.length - 1, Math.floor((y - y0) / 8)), x = ox + pts[i][0];
      if (Math.random() > tipK * 0.75) {
        const len = R(16, 26) * (1 - 0.35 * tipK), wid = R(1.7, 2.8) * (dense ? 1.5 : 1) * (1 - 0.25 * tipK);
        const a = side * R(0.18, 0.6);            // angle off straight down, toward the side
        leafAt(x, y, a, len, wid, Math.floor(R(150, 248)));
      }
      side = -side;
      y += R(3, 6.5) * (1 + tipK * 0.8);
    }
  };
  for (let col = 0; col < WILLOW_COLS; col++) {
    const ox = col * CW, sw = R(0, 6);
    g.save(); g.beginPath(); g.rect(ox + 2, 0, CW - 4, H); g.clip();
    twig(ox, 32, 0, H - 6, 1.6, sw);
    // lateral twiglets: branch off and hang alongside, offset sideways
    for (let y = R(30, 90); y < H * 0.8; y += dense ? R(50, 110) : R(110, 230)) {
      const off = (Math.random() < 0.5 ? -1 : 1) * R(10, 19);
      const len = R(140, 420) * (1 - 0.5 * y / H);
      g.strokeStyle = 'rgb(120,112,82)'; g.lineWidth = 1.0;
      g.beginPath(); g.moveTo(ox + 32, y); g.quadraticCurveTo(ox + 32 + off * 0.6, y + 14, ox + 32 + off, y + 34); g.stroke();
      twig(ox, 32 + off, y + 30, Math.min(H - 20, y + 30 + len), 1.0, sw + off);
    }
    g.restore();
  }
  const t = bledTexture(c, { cutoff: 0.3 });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return (STRAND_TEX[key] = t);
}

// Strand ribbons widen a little with distance (a few pixels wide stays a curtain, not sparkle).
function strandMaterial(dense = false) {
  const mat = a2c(new THREE.MeshStandardMaterial({ vertexColors: true, map: strandTexture(dense), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.4 }));
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSide;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { vec3 ww = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          transformed += aSide * clamp((distance(ww, cameraPosition) - 18.0) / 40.0, 0.0, 0.6); }
        #endif`);
  };
  mat.customProgramCacheKey = () => 'willow-strand2';  // same program for both textures
  return mat;
}

// Gnarled trunk: a tapered, bent, lumpy cylinder with a root flare, sunk into the ground.
function gnarledTrunk(h, r, bark, lean) {
  const sink = 0.4, H = h + sink;
  const g = new THREE.CylinderGeometry(r * 0.62, r, H, 9, 10);
  const p = g.attributes.position, salt = rnd() * 10;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i) + H / 2 - sink, z = p.getZ(i);
    const t = Math.max(0, y) / h, ang = Math.atan2(z, x);
    const bump = 1 + 0.16 * Math.sin(ang * 3 + t * 7 + salt) + 0.1 * Math.sin(ang * 5 - t * 11);
    const flare = 1 + 0.55 * Math.exp(-Math.max(0, y) / 0.35);
    x *= bump * flare; z *= bump * flare;
    x += lean * Math.max(0, y) ** 2 / h;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return barkTint(g, bark, 2.0);
}

// Bark tube along a polyline (radius tapering r0 → r1); keeps UVs for the triplanar bark shader.
function tubeAlong(pts, r0, r1, sides, bark, gain) {
  const pos = [], uv = [], idx = [];
  const up = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
    t.subVectors(p1, p0).normalize();
    // Transport the previous ring across a bend, avoiding a sudden twist at near-vertical tangents.
    if (i) a.addScaledVector(t, -a.dot(t));
    if (a.lengthSq() < 1e-6) a.crossVectors(t, Math.abs(t.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up);
    a.normalize(); b.crossVectors(t, a);
    const r = r0 + (r1 - r0) * i / (pts.length - 1);
    for (let j = 0; j <= sides; j++) {
      const q = (j / sides) * Math.PI * 2, cq = Math.cos(q), sq = Math.sin(q);
      pos.push(pts[i].x + (a.x * cq + b.x * sq) * r, pts[i].y + (a.y * cq + b.y * sq) * r, pts[i].z + (a.z * cq + b.z * sq) * r);
      uv.push(j / sides, i);
    }
    if (i) for (let j = 0; j < sides; j++) { const o = (i - 1) * (sides + 1) + j, n = o + sides + 1; idx.push(o, o + 1, n, o + 1, n + 1, n); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return barkTint(g, bark, gain);
}

// Ribbon strands → one geometry. Each strand: integrated path that leaves its anchor rising along
// the branch, arches over and falls under gravity; the ribbon's width vector is horizontal (facing
// out of the crown) with a slow twist, so the curtain is neither a comb nor a flat sheet.
function strandGeometry(strands, C) {
  const pos = [], uv = [], col = [], hangA = [], side = [], ph = [], nrm = [], idx = [];
  const c = new THREE.Color();
  for (const s of strands) {
    const { ax, ay, az, ox, oz, L, th0, bend, w, yaw, twist, colU, base, lit, phase, segA, segH } = s;
    const texLen = Math.max(L * 1.02, w * WILLOW_TEXLEN);
    // sample the path: segA segments through the arch, segH down the hanging part
    const sb = Math.min(L * 0.6, (th0 + Math.PI / 2) / bend); // arc length until hanging straight down
    const ss = [];
    for (let k = 0; k <= segA; k++) ss.push(sb * k / segA);
    for (let k = 1; k <= segH; k++) ss.push(sb + (L - sb) * k / segH);
    let px = ax, py = ay, pz = az, sPrev = 0;
    const v0 = pos.length / 3;
    for (let k = 0; k < ss.length; k++) {
      const sCur = ss[k];
      // integrate in small steps from sPrev to sCur
      for (let st = sPrev; st < sCur - 1e-6;) {
        const ds = Math.min(0.1, sCur - st), th = Math.max(-Math.PI / 2, th0 - (st + ds / 2) * bend);
        px += ox * Math.cos(th) * ds; pz += oz * Math.cos(th) * ds; py += Math.sin(th) * ds; st += ds;
      }
      sPrev = sCur;
      const t = sCur / L, yw = yaw + twist * t;
      const sx = Math.cos(yw) * w / 2, sz = Math.sin(yw) * w / 2;
      pos.push(px - sx, py, pz - sz, px + sx, py, pz + sz);
      side.push(-sx, 0, -sz, sx, 0, sz);
      const v = (L - sCur) / texLen;
      uv.push(colU, v, colU + 1 / WILLOW_COLS, v);
      // crown-volume normal: from the crown centre, biased up; soft volumetric lighting
      let nx = px - C[0], ny = (py - C[1]) * 0.6 + 1.2, nz = pz - C[2]; const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      nrm.push(nx, ny, nz, nx, ny, nz);
      // colour: lit outer locks yellow-green, inner shaded; the tips go a touch yellower and paler
      c.copy(base).offsetHSL(0.012 * t, 0.02 * t, 0.03 * t).multiplyScalar(lit * (0.92 + 0.12 * t));
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      hangA.push(t, t); ph.push(phase, phase);
      if (k) { const a = v0 + (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aHang', new THREE.Float32BufferAttribute(hangA, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 3));
  g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  g.setIndex(idx);
  return g;
}

function willowTemplate() {
  const V3 = THREE.Vector3;
  const H = 2.6 + rnd() * 0.6, lean = 0.3 + rnd() * 0.25, rT = 0.26;
  const bark = '#b4aea4';   // grey-brown, furrowed (the bark scan carries the colour; keep it from going orange)
  const solid = [gnarledTrunk(H, rT, bark, lean)], solidFar = [farTrunk(H, rT * 1.15, bark, lean)]; // far: trunk + limbs only, 3-sided
  const top = new V3(lean * H, H, 0);
  // 柳绿: a yellowish, low-saturation green
  const base = desat('#86984c', 0.32);
  const anchors = [];        // [point, outward dir (unit, horizontal), radial distance, height]
  const nL = 3 + Math.floor(rnd() * 3);
  const a0 = rnd() * Math.PI * 2;
  const bend = (p0, az, el0, len, nSeg, dEl) => {           // a gently wandering limb polyline
    const pts = [p0.clone()]; let p = p0.clone();
    for (let s = 1; s <= nSeg; s++) {
      const el = el0 - s * dEl, d = len / nSeg, wb = (rnd() - 0.5) * 0.3 * d, dx = Math.cos(az), dz = Math.sin(az);
      p = p.clone().add(new V3(dx * Math.cos(el) * d - dz * wb, Math.sin(el) * d + (rnd() - 0.5) * 0.1 * d, dz * Math.cos(el) * d + dx * wb)); pts.push(p);
    }
    return pts;
  };
  const at = (pts, f) => { const li = f * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(li)); return pts[i].clone().lerp(pts[i + 1], li - i); };
  for (let k = 0; k < nL; k++) {
    // main limbs: 50–72° up from the fork in the trunk, each forking again about halfway
    const az = a0 + (k / nL) * Math.PI * 2 + (rnd() - 0.5) * 0.7;
    const el0 = (52 + rnd() * 20) * Math.PI / 180, len = 2.9 + rnd() * 1.0;
    const forkY = H - 0.35;
    const lower = bend(new V3(lean * forkY * forkY / H, forkY, 0), az, el0, len * 0.45, 2, 0.05);
    solid.push(tubeAlong(lower, rT * 0.55, rT * 0.36, 6, bark, 1.3));
    solidFar.push(tubeAlong([lower[0], lower[lower.length - 1]], rT * 0.55, rT * 0.36, 3, bark, 1.3));
    const fork = lower[lower.length - 1];
    const kids = [];
    for (const sgn of [-1, 1]) {
      const kaz = az + sgn * (0.25 + rnd() * 0.3), kel = el0 - 0.1 + (rnd() - 0.5) * 0.25;
      const kp = bend(fork, kaz, kel, len * (0.5 + rnd() * 0.25), 3, 0.12);
      solid.push(tubeAlong(kp, rT * 0.3, 0.03, 5, bark, 1.3));
      solidFar.push(tubeAlong([kp[0], kp[1], kp[kp.length - 1]], rT * 0.3, 0.03, 3, bark, 1.3));
      kids.push([kp, kaz]);
    }
    // secondary branches from the upper limbs: arch outward, then bend down
    for (const [kp, kaz] of kids) {
      const nS = 2 + Math.floor(rnd() * 2);
      for (let j = 0; j < nS; j++) {
        const P0 = at(kp, 0.2 + 0.8 * (j + rnd() * 0.6) / nS);
        const baz = kaz + (rnd() - 0.5) * 1.6, bx = Math.cos(baz), bz = Math.sin(baz);
        const bl = 2.0 + rnd() * 1.6, rise = 0.4 + rnd() * 0.6;
        const P1 = P0.clone().add(new V3(bx * bl * 0.45, rise + bl * 0.15, bz * bl * 0.45));
        const P2 = P0.clone().add(new V3(bx * bl, rise * 0.4 - bl * 0.15, bz * bl));
        const bz2 = (u) => { const m = 1 - u; return new V3(m * m * P0.x + 2 * m * u * P1.x + u * u * P2.x, m * m * P0.y + 2 * m * u * P1.y + u * u * P2.y, m * m * P0.z + 2 * m * u * P1.z + u * u * P2.z); };
        const arc = [];
        for (let q = 0; q <= 4; q++) arc.push(bz2(q / 4));
        solid.push(tubeAlong(arc, 0.04, 0.01, 4, bark, 1.3));
        // locks hang from the whole arc
        for (let u = 0.1 + rnd() * 0.08; u <= 1.0; u += 0.09 + rnd() * 0.06) {
          const m = 1 - u, pt = bz2(u);
          const tg = new V3(2 * m * (P1.x - P0.x) + 2 * u * (P2.x - P1.x), 0, 2 * m * (P1.z - P0.z) + 2 * u * (P2.z - P1.z)).normalize();
          anchors.push([pt, tg, Math.hypot(pt.x - top.x, pt.z - top.z)]);
        }
      }
      const tip = kp[kp.length - 1];
      anchors.push([tip.clone(), new V3(Math.cos(kaz), 0, Math.sin(kaz)), Math.hypot(tip.x - top.x, tip.z - top.z)]);
    }
  }
  let Rmax = 0, Ymax = 0;
  for (const [p, , r] of anchors) { Rmax = Math.max(Rmax, r); Ymax = Math.max(Ymax, p.y); }
  const C = [top.x, H + (Ymax - H) * 0.45, 0];
  const make = (far) => {
    const strands = [];
    for (const [p, tg, r] of anchors) {
      if (far && rnd() > 0.62) continue;                   // far: fewer, wider ribbons
      const rr = r / Rmax;                                   // 0 inner … 1 outer
      const n = far ? 2 : 4 + Math.floor(rnd() * 6 * (0.4 + 0.6 * rr));
      // outer locks fall to ~1 m above ground; inner ones stop higher; per-lock random length
      const tipY = 0.9 + (1 - rr) * 1.8 + rnd() * 0.9;
      const Lmax = Math.max(1.5, Math.min(6.5, p.y - tipY + 0.8));
      const phase = rnd() * 6.28, lit = 0.5 + 0.5 * sstep(0.1, 0.95, rr) * (0.75 + 0.25 * sstep(H, Ymax, p.y));
      const yaw0 = Math.atan2(tg.z, tg.x) + (rnd() - 0.5) * 0.5;
      const lockC = base.clone().offsetHSL((rnd() - 0.5) * 0.025, (rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.05);
      for (let i = 0; i < n; i++) {
        const w = far ? 0.5 + rnd() * 0.12 : 0.22 + rnd() * 0.08;
        const L = Lmax * (far ? 0.85 + rnd() * 0.15 : (i === 0 ? 1 : 0.4 + rnd() * 0.6));
        const ang = Math.atan2(tg.z, tg.x) + (rnd() - 0.5) * 0.9;
        const th0 = (10 + rnd() * 45) * Math.PI / 180;     // leaves rising along the branch, then arches over
        const sbend = 0.5 + rnd() * 0.9;                   // length of the arch
        strands.push({
          ax: p.x + (rnd() - 0.5) * 0.2, ay: p.y + (rnd() - 0.5) * 0.08, az: p.z + (rnd() - 0.5) * 0.2,
          ox: Math.cos(ang), oz: Math.sin(ang), L, th0, bend: (th0 + Math.PI / 2) / sbend, w,
          yaw: yaw0 + (rnd() - 0.5) * 0.7, twist: (rnd() - 0.5) * 1.4, colU: Math.floor(rnd() * WILLOW_COLS) / WILLOW_COLS,
          base: lockC, lit: lit * (0.9 + rnd() * 0.15), phase: phase + rnd() * 0.25,
          segA: far ? 2 : 3, segH: far ? 2 : Math.max(2, Math.ceil((L - sbend) / 0.9)),
        });
      }
      // crown sprays: young shoots rising steeply from the branch and arching over — they lie
      // nearly flat across the top, so the crown reads as a leafy dome from above, not a skeleton
      const nc = 2;
      for (let i = 0; i < nc; i++) {
        const w = far ? 0.5 + rnd() * 0.12 : 0.24 + rnd() * 0.08;
        const ang = Math.atan2(tg.z, tg.x) + (rnd() - 0.5) * 1.6;
        const th0 = (45 + rnd() * 35) * Math.PI / 180, sbend = 0.9 + rnd() * 0.8, L = sbend + 0.4 + rnd() * 1.4;
        strands.push({
          ax: p.x + (rnd() - 0.5) * 0.2, ay: p.y, az: p.z + (rnd() - 0.5) * 0.2,
          ox: Math.cos(ang), oz: Math.sin(ang), L, th0, bend: (th0 + Math.PI / 2) / sbend, w,
          yaw: ang + Math.PI / 2 + (rnd() - 0.5) * 0.5, twist: (rnd() - 0.5) * 0.8, colU: Math.floor(rnd() * WILLOW_COLS) / WILLOW_COLS,
          base: lockC, lit: Math.min(1.08, lit * 1.08), phase: phase + rnd() * 0.25, segA: far ? 2 : 3, segH: 1, crown: true,
        });
      }
    }
    // triangle budget per template (≈ 1.2× the old willow): drop random hanging strands if over
    const budget = far ? 2400 : 11800, triOf = (st) => (st.segA + st.segH) * 2;
    let tris = strands.reduce((n, st) => n + triOf(st), 0);
    while (tris > budget) {
      const i = Math.floor(rnd() * strands.length);
      if (strands[i].crown) continue;
      tris -= triOf(strands[i]); strands.splice(i, 1);
    }
    return strandGeometry(strands, C);
  };
  return { solid: mergeGeometries(solid), solidFar: mergeGeometries(solidFar), cards: make(false), cardsFar: make(true), strand: true };
}

const LAND_TREE = new Set(['willow', 'pear', 'haitang', 'peach', 'apricot', 'plum', 'pine', 'wutong', 'mulberry', 'osmanthus', 'generic', 'outer', 'outerPine']);
// rough crown radius per species (for the canopy shade map on the ground)
const CROWN = { willow: 4.4, pine: 3.8, wutong: 5.4, generic: 4.6, mulberry: 2.8, osmanthus: 2.4, pear: 2.6, haitang: 3.0, peach: 2.2, apricot: 2.4, plum: 1.8, bamboo: 1.2, banana: 1.6 };

// Rasterise crowns into a soft 1 texel / m density map consumed by the terrain and grass shaders.
function buildCanopyMap(buckets) {
  const { W, D } = CANOPY_GRID, a = new Float32Array(W * D);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (const [type, mats] of Object.entries(buckets)) {
    const cr = CROWN[type]; if (!cr) continue;
    for (const m of mats) {
      m.decompose(p, q, s);
      const r = cr * s.x, cx = p.x + W / 2, cz = p.z + D / 2, k = type === 'bamboo' ? 0.35 : 0.85;
      if (cx < -r || cz < -r || cx > W + r || cz > D + r) continue;
      for (let z = Math.max(0, Math.floor(cz - r)); z <= Math.min(D - 1, Math.ceil(cz + r)); z++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) {
          const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / r;
          if (d < 1) a[z * W + x] += k * (1 - d * d);
        }
    }
  }
  const d8 = new Uint8Array(W * D * 4);
  for (let i = 0; i < W * D; i++) { const v = Math.min(255, Math.round((1 - Math.exp(-a[i] * 1.4)) * 255)); d8[i * 4] = v; d8[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d8, W, D, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  groundUniforms.uCanopy.value = t;
}

// 潇湘馆，竹丛遮映院墙，两侧夹路，避开曲廊、阶前、泉沟和石桥。
const bambooCourt = L.places.find(p => p.id === 'xiaoxiang');
export function buildFlora(requests, exclusions) {
  floraInfo.blossoms.length = floraInfo.flowerSpots.length = LODS.length = 0;
  lodCam = null;
  seed = 12345;
  const group = new THREE.Group(); group.name = 'flora';
  const umw = group.updateMatrixWorld.bind(group);
  group.updateMatrixWorld = (force) => { if (lodCam) for (const u of LODS) u(lodCam.position); umw(force); };
  const buckets = {}; // type -> [matrix]
  const push = (type, m) => (buckets[type] ||= []).push(m);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  const blocked = (x, z, pad = 0) => exclusions.some((e) => Math.abs(x - e.x) < e.hw + pad && Math.abs(z - e.z) < e.hd + pad);
  const onLand = (x, z) => waterDepthMetric(x, z) < -1.5;

  const pathNear = (x, z) => { let d = Infinity; for (const p of paths) d = Math.min(d, polyDist(x, z, p)); return d; };
  const trees = new Map();
  function emit(type, x, z, { y, scale = 1, onTop = 0 } = {}) {
    const tree = LAND_TREE.has(type);
    // Keep the designed low peony bed visible from the turn in 花径.
    if (tree && x > -131 && x < -115 && Math.abs(z+38)<3.2) return;
    const clearance = y == null && !onTop ? pathNear(x, z) : Infinity;
    if (type !== 'haitang' && clearance < (tree ? 1.68 : type === 'reed' ? 1.9 : 1.16)) return;
    let yaw = rnd() * Math.PI * 2;
    if (y == null && !clearLanding(x, z)) return;
    if (tree && scale > 0.56 && type !== 'haitang' && type !== 'plum' &&
        clearance < Math.min(3.8, 1.3 + 0.54 * CROWN[type] * scale)) return;
    if (tree) {
      if (!clearHall(x, z) || Math.abs(z) > L.bounds.z[1] - 1) return;
      // Reserve trunk space, allowing the upper crowns to interlock. Designed
      // courtyard requests arrive before the background woodland.
      const ix = Math.floor(x / 6), iz = Math.floor(z / 6);
      const radius = Math.min(3, scale * (type === 'willow' ? 2.68 : 0.42 * CROWN[type]));
      for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
        const list = trees.get(i * 128 + j);
        if (list?.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < (r + radius) ** 2)) return;
      }
      const cell = ix * 128 + iz;
      if (!trees.has(cell)) trees.set(cell, []);
      trees.get(cell).push([x, z, radius]);
      if (type === 'willow' && waterDepthMetric(x, z) > -7) {
        // Lean the old willows over the water, away from the bank path.
        const dx = waterDepthMetric(x + 1, z) - waterDepthMetric(x - 1, z);
        const dz = waterDepthMetric(x, z + 1) - waterDepthMetric(x, z - 1);
        yaw = Math.atan2(-dz, dx) + 0.14 * (yaw - Math.PI);
      }
    }
    const yy = y ?? heightAt(x, z) + onTop;
    Q.setFromAxisAngle(up, yaw);
    // The single specimen in 怡红院 has a designed height, independent of scatter jitter.
    S.setScalar(type === 'haitang' ? 1 : scale);
    Pv.set(x, yy - (LAND_TREE.has(type) ? 0.15 : 0), z);
    push(type, M.compose(Pv, Q, S).clone());
  }

  function scatter(req) {
    const pts = [];
    if (req.pts) {
      // along a polyline, both banks
      const segs = [];
      let total = 0;
      for (let i = 0; i < req.pts.length - 1; i++) { const l = Math.hypot(req.pts[i + 1][0] - req.pts[i][0], req.pts[i + 1][1] - req.pts[i][1]); segs.push(l); total += l; }
      for (let k = 0; k < req.n; k++) {
        let t = rnd() * total, i = 0; while (t > segs[i] && i < segs.length - 1) t -= segs[i++];
        const [ax, az] = req.pts[i], [bx, bz] = req.pts[i + 1];
        const f = t / segs[i], dx = (bx - ax) / segs[i], dz = (bz - az) / segs[i];
        const side = rnd() < 0.5 ? -1 : 1, off = req.off * (0.8 + rnd() * 0.4) * (req.type === 'petals' ? (rnd() * 2 - 1) : side);
        pts.push([ax + (bx - ax) * f - dz * off, az + (bz - az) * f + dx * off]);
      }
    } else {
      for (let k = 0; k < req.n; k++) {
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * req.r;
        pts.push([req.x + Math.cos(a) * r, req.z + Math.sin(a) * r]);
      }
    }
    return pts;
  }

  for (const req of requests) {
    if (req.roots) {
      const saved=seed;
      for(const [x,z,scale] of req.roots) emit(req.type,x,z,{y:heightAt(x,z),scale});
      seed=saved;
      continue;
    }
    for (const [x, z] of scatter(req)) {
      const t = req.type;
      if (t === 'lotus') { if (waterDepthMetric(x, z) > 2) emit(t, x, z, { y: 0.04, scale: 0.6 + rnd() * 0.7 }); continue; }
      if (t === 'petals') { if (waterDepthMetric(x, z) > 0.5) emit(t, x, z, { y: 0.03, scale: 0.6 + rnd() * 0.6 }); continue; }
      if (t === 'vines' && req.onTop) {
        const y = crownLevel(x, z);
        if (y !== null) emit(t, x, z, { y, scale: 0.8 + rnd() * 0.5 });
        continue;
      }
      if (t === 'vines' && !herbBed(x, z)) continue;
      if (t === 'reed' && !reedBed(x, z)) continue;
      if (!onLand(x, z) && !req.onTop) continue;
      if (req.clear && blocked(x, z, 0)) continue;
      emit(t, x, z, { scale: LAND_TREE.has(t) ? 0.75 + rnd() * 0.5 : 0.8 + rnd() * 0.5, onTop: req.onTop || 0 });
    }
  }

  // Garden-wide planting ------------------------------------------------------
  // Do not let a change in a courtyard move the woodland across the garden.
  seed = 1976;
  // 绕堤柳: willows along every stream and the pond rim
  for (const s of L.water.streams) {
    for (const [x, z] of scatter({ pts: s.pts, n: Math.round(s.pts.length * 5), off: s.width / 2 + 3 })) {
      if (onLand(x, z) && !blocked(x, z, 2) && Math.abs(x) < 176 && Math.abs(z) < 146) emit('willow', x, z, { scale: 0.8 + rnd() * 0.5 });
    }
  }
  const pd = L.water.pond;
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, k = 1.12 + rnd() * 0.12;
    const x = pd.cx + Math.cos(a) * pd.rx * k, z = pd.cz + Math.sin(a) * pd.rz * k;
    if (onLand(x, z) && !blocked(x, z, 2)) emit(rnd() < 0.7 ? 'willow' : 'peach', x, z, { scale: 0.8 + rnd() * 0.5 });
  }
  // hills: pines and mixed woods
  for (const h of L.hills) {
    const n = Math.round(h.r * h.r * 0.055);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * h.r * 1.1;
      const x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r;
      if (!onLand(x, z) || blocked(x, z, 3) || Math.abs(x) > 175 || Math.abs(z) > 145) continue;
      if (h.id === 'cuizhang_hill' && Math.abs(x) < 16 && z > 110) continue;
      emit(rnd() < 0.5 ? 'pine' : 'generic', x, z, { scale: 0.7 + rnd() * 0.5 });
    }
  }
  // Groves instead of an even sprinkle: real gardens mass trees in clumps with an understorey,
  // leaving open lawns only in front of halls and by the water.

  const okTree = (x, z) => onLand(x, z) && !blocked(x, z, 4) && pathNear(x, z) > 3.5 && Math.abs(x) < 172 && Math.abs(z) < 142;
  for (let g = 0; g < 110; g++) {
    const cx = (rnd() * 2 - 1) * 168, cz = (rnd() * 2 - 1) * 138;
    if (!okTree(cx, cz)) continue;
    const kind = rnd(), n = 6 + Math.floor(rnd() * 12), Rr = 7 + rnd() * 10;
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * Rr, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!okTree(x, z)) continue;
      const q = rnd();
      const type = kind < 0.35 ? (q < 0.8 ? 'generic' : 'wutong') : kind < 0.55 ? (q < 0.75 ? 'pine' : 'generic') : kind < 0.7 ? (q < 0.6 ? 'mulberry' : 'generic') : kind < 0.85 ? (q < 0.6 ? 'peach' : 'generic') : (q < 0.5 ? 'willow' : 'generic');
      emit(type, x, z, { scale: 0.65 + rnd() * 0.65 });
      // understorey under the grove
      if (rnd() < 0.8) emit(rnd() < 0.6 ? 'osmanthus' : 'generic', x + (rnd() - 0.5) * 5, z + (rnd() - 0.5) * 5, { scale: 0.3 + rnd() * 0.2 });
    }
  }
  for (let i = 0; i < 290; i++) {
    const x = (rnd() * 2 - 1) * 172, z = (rnd() * 2 - 1) * 142;
    if (!okTree(x, z)) continue;
    const r = rnd();
    emit(r < 0.45 ? 'generic' : r < 0.6 ? 'pine' : r < 0.72 ? 'peach' : r < 0.82 ? 'willow' : r < 0.9 ? 'wutong' : 'pear', x, z, { scale: 0.7 + rnd() * 0.6 });
  }
  // shrub hedges along path verges and at the foot of the garden walls
  for (const p of paths) for (let k = 0; k < p.length - 1; k++) {
    const [ax, az] = p[k], [bx, bz] = p[k + 1], len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let d = rnd() * 6; d < len; d += 4 + rnd() * 7) for (const side of [-1, 1]) {
      if (rnd() < 0.45) continue;
      const off = 2.6 + rnd() * 2.5, x = ax + (bx - ax) * (d / len) + nx * side * off, z = az + (bz - az) * (d / len) + nz * side * off;
      if (onLand(x, z) && !blocked(x, z, 1.5)) emit(rnd() < 0.5 ? 'osmanthus' : 'generic', x, z, { scale: 0.28 + rnd() * 0.18 });
    }
  }
  for (let i = 0; i < 520; i++) {
    const t = rnd() * 4, u = (rnd() * 2 - 1);
    const x = t < 2 ? u * 172 : (t < 3 ? -1 : 1) * (172 - rnd() * 4), z = t < 2 ? (t < 1 ? -1 : 1) * (142 - rnd() * 4) : u * 142;
    if (onLand(x, z) && !blocked(x, z, 2)) emit(rnd() < 0.3 ? 'pine' : rnd() < 0.6 ? 'osmanthus' : 'generic', x, z, { scale: 0.3 + rnd() * 0.5 });
  }
  // 墙外: a loose fringe of field trees and scrub 20–120 m outside the wall, as a middle distance
  // (not the garden's planting — kept clear of the main gate approach and the two dirt roads).
  {
    const [x0, x1] = L.bounds.x, [z0, z1] = L.bounds.z;
    const outsideOk = (x, z) => {
      const dx = Math.max(x0 - x, x - x1, 0), dz = Math.max(z0 - z, z - z1, 0), d = Math.hypot(dx, dz);
      if (d < 20 || d > 120) return false;
      if (z > z1 && Math.abs(x - 4 * Math.sin(z * 0.013)) < 14) return false;           // road through the main gate
      if (Math.abs(z - (z1 + 18) - 3 * Math.sin(x * 0.011)) < 9) return false;          // road along the south wall
      if (z > z1 && Math.abs(x - 150) < 14) return false;                               // east gate
      return waterDepthMetric(x, z) < -3;
    };
    const emitOut = (type, x, z, scale) => {
      Q.setFromAxisAngle(up, rnd() * Math.PI * 2); S.setScalar(scale);
      Pv.set(x, groundHeight(x, z) - 0.2, z); push(type, M.compose(Pv, Q, S).clone());
    };
    // 墙外树带: a continuous belt of field trees, densest just beyond the wall and thinning toward
    // 120 m, drawn with the far model only ('outer' / 'outerPine': few big cards, dark core).
    let made = 0;
    for (let g = 0; g < 20000 && made < 1000; g++) {
      const cx = (rnd() * 2 - 1) * (x1 + 120), cz = (rnd() * 2 - 1) * (z1 + 120);
      if (!outsideOk(cx, cz)) continue;
      const d = Math.hypot(Math.max(x0 - cx, cx - x1, 0), Math.max(z0 - cz, cz - z1, 0));
      if (rnd() > Math.exp(-(d - 20) / 32)) continue;
      const n = 2 + Math.floor(rnd() * 4), pine = rnd() < 0.22;
      for (let i = 0; i < n; i++) {
        const x = cx + (rnd() - 0.5) * 16, z = cz + (rnd() - 0.5) * 16;
        if (!outsideOk(x, z)) continue;
        emitOut(pine && rnd() < 0.8 ? 'outerPine' : 'outer', x, z, 0.9 + rnd() * 0.6);
        made++;
      }
    }
  }

  // The entrance keeps its white-wall silhouette and unobstructed approach.
  // Opposite bank: "繞堤柳借三篙翠，隔岸花分一脈香". Fill only gaps
  // left by the woodland pass, retaining the bank and trunk clearances.
  const layoutSeed = seed;
  for (const [kind, x, z, scale] of [
    ['pine', -16.8, 141.6, 1.15], ['pine', 17.4, 142.3, 1.07],
    ['wutong', -22.6, 137.3, 1.08], ['wutong', 21.2, 136.4, 0.91],
    ['willow', -10.8, 65.1, 0.98], ['willow', 13.4, 65.4, 1.04],
    ['peach', -7.6, 64.5, 1.07], ['peach', -14.6, 67.3, 0.92],
    ['apricot', 8.2, 64.1, 1.02], ['peach', 18.7, 66.1, 0.87],
  ]) if (onLand(x, z) && !blocked(x, z)) emit(kind, x, z, { scale });
  // 柳阴在院墙之外。Keep trunks off the mooring and the entrance axis.
  for (const [x,z,scale] of [[-118.6,-85.65,.93],[-124.8,-87.3,.79],[-117.8,-70.1,.91]]) {
    if(heightAt(x,z) > .4) emit('willow',x,z,{scale});
  }
  seed = layoutSeed;
  buildCanopyMap(buckets);

  // Record flowering trees and flower beds for petals / butterflies.
  const BLOSSOM = { peach: '#efc7cf', apricot: '#f2dcd6', pear: '#f5f3ec', haitang: '#f0d2d4', plum: '#cf3048' };
  const pe = new THREE.Vector3(), ps = new THREE.Vector3(), pq = new THREE.Quaternion();
  for (const [type, color] of Object.entries(BLOSSOM)) {
    for (const m of buckets[type] || []) {
      m.decompose(pe, pq, ps);
      floraInfo.blossoms.push({ x: pe.x, y: pe.y, z: pe.z, color, s: ps.x, type });
    }
  }
  const FLOWERY = new Set(['peach', 'apricot', 'pear', 'haitang', 'plum', 'tumi', 'muxiang', 'peony', 'shaoyao', 'rose', 'banana', 'vines']);
  for (const req of requests) {
    if (!FLOWERY.has(req.type)) continue;
    if (req.pts) { const m = req.pts[Math.floor(req.pts.length / 2)]; floraInfo.flowerSpots.push({ x: m[0], z: m[1], r: 14, type: req.type }); }
    else floraInfo.flowerSpots.push({ x: req.x, z: req.z, r: Math.max(4, Math.min(req.r || 4, 16)), onTop:req.onTop, type: req.type });
  }

  // Build instanced meshes ---------------------------------------------------------
  const vcBase = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const barkMat = (type, wind) => windify(triplanarPBR(new THREE.MeshStandardMaterial({ vertexColors: true }), BARK[type] || 'nature/bark_brown_02',
    { scale: type === 'willow' ? 0.9 : 1.1, rough: 1, normalScale: 0.9, key: 'bark' }), wind);
  // far bark (≥ 55–60 m, a few pixels wide): no triplanar scan — a flat colour equal to the scan's
  // mean linear albedo (× its mean AO on the sky light), same vertex tint, wetness and wind
  const BARK_MEAN = { 'nature/bark_brown_02': [0.1278, 0.105, 0.0639, 0.902, 0.84], 'nature/bark_willow': [0.0563, 0.0374, 0.025, 0.761, 0.9] };
  const farBarkMat = (type, wind) => {
    const [r, g, b, rough, ao] = BARK_MEAN[BARK[type] || 'nature/bark_brown_02'];
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough });
    m.color.setRGB(r * ao, g * ao, b * ao);
    return windify(wettable(m), wind);
  };
  const cardMat = (map, wind, extra = {}) => foliageLit(windify(a2c(new THREE.MeshStandardMaterial({
    vertexColors: true, map, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.6, ...extra,
  })), wind));
  const cardTex = {};
  const texFor = (kind) => (cardTex[kind] ||= kind === 'needle' || kind === 'blossom' ? foliageTexture(kind) : broadleafTexture(kind));
  // Spatial chunks: the big LOD'd species are split into ~110 m tiles, each tile its own set of
  // instanced meshes with a fixed bounding sphere, so tiles behind or beside the camera are culled
  // (at eye level that is half or more of the garden's trees) instead of every instance being drawn.
  const CHUNK = 110;
  const chunked = (mats) => {
    const m = new Map(), p = new THREE.Vector3();
    for (const M of mats) { p.setFromMatrixPosition(M); const k = Math.floor(p.x / CHUNK) + ',' + Math.floor(p.z / CHUNK); if (!m.has(k)) m.set(k, []); m.get(k).push(M); }
    return [...m.values()].map((list) => {
      const b = new THREE.Box3(); for (const M of list) b.expandByPoint(p.setFromMatrixPosition(M));
      return { list, sphere: b.getBoundingSphere(new THREE.Sphere()) };
    });
  };
  const add = (geo, mat, mats, { shadow = true, jitter = 0, snow, name = '', cull = null } = {}) => {
    const im = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = shadow; im.receiveShadow = true;
    if (jitter) jitterInstances(im, mats.length, jitter);
    if (snow !== undefined) im.userData.snowAmt = snow;
    if (mat.alphaTest > 0 || /-core$|-wood-far$/.test(name)) skipOverridePasses(im); // far wood: its AO is sub-pixel
    if (cull) { // spatial chunk: a fixed bounding sphere so the chunk is frustum-culled (view and shadow cameras)
      geo.boundingSphere || geo.computeBoundingSphere();
      im.boundingSphere = new THREE.Sphere(cull.center.clone(), cull.radius + (geo.boundingSphere.center.length() + geo.boundingSphere.radius) * 1.35);
      im.userData.cull = true;
    }
    im.name = name;
    group.add(im);
    return im;
  };
  for (const [type, mats] of Object.entries(buckets)) {
    if (type === 'willow') {
      // three template variants so neighbouring willows differ
      const NV = 3, parts = Array.from({ length: NV }, (_, v) => mats.filter((_, i) => i % NV === v));
      const smat = foliageLit(windify(strandMaterial(), { ...WIND.willow, hangAttr: true }), { trans: 0.3 });
      const fmat = foliageLit(windify(strandMaterial(true), { ...WIND.willow, hangAttr: true }), { trans: 0.3 });
      const wmat = barkMat('willow', { ...WIND.willow, droop: 0, amp: 0.05 }), wfar = farBarkMat('willow', { ...WIND.willow, droop: 0, amp: 0.05 });
      for (const part of parts) {
        if (!part.length) continue;
        const tpl = willowTemplate();
        for (const { list, sphere: cull } of chunked(part)) {
          const wn = add(tpl.solid, wmat, list, { snow: 0.7, name: 'willow-wood', cull }), wf = add(tpl.solidFar, wfar, list, { snow: 0.7, name: 'willow-wood-far', cull });
          const sn = add(tpl.cards, smat, list, { name: 'willow-strands', cull }), sf = add(tpl.cardsFar, fmat, list, { name: 'willow-strands-far', cull });
          lodSet(list, [sn, wn], [sf, wf], 55, [[0.08, 0.05], [0, 0]]);
        }
      }
    } else if (SPEC[type]) {
      const sp = SPEC[type], tpl = treeTemplate(sp);
      if (tpl.shrub) {
        add(tpl.core, windify(vcBase.clone(), WIND[type]), mats, { snow: 0.7, name: type + '-core' });
        add(tpl.leaf, cardMat(texFor(tpl.tex), WIND[type]), mats, { jitter: 0.06, snow: 0.55, name: type + '-leaf' });
        continue;
      }
      add(tpl.wood, barkMat(type, WIND[type]), mats, { snow: 0.7, name: type + '-wood' });
      if (tpl.core) add(tpl.core, windify(vcBase.clone(), WIND[type]), mats, { shadow: false, snow: 0.6, name: type + '-core' });
      if (tpl.leaf) add(tpl.leaf, cardMat(texFor(tpl.tex), WIND[type]), mats, { jitter: 0.08, snow: 0.55, name: type + '-leaf' });
      if (tpl.flower) add(tpl.flower, cardMat(blossomTexture(sp.fl.kind || type), WIND[type], { roughness: 0.8 }), mats, { jitter: 0.07, snow: type === 'plum' ? 0 : 0.4, name: type + '-flower' });
    } else if (SPECIES[type]) {
      const geo = SPECIES[type]();
      const mat = WIND[type] ? windify(vcBase.clone(), WIND[type]) : vcBase;
      add(geo, mat, mats, { shadow: LAND_TREE.has(type), name: type });
    }
  }
  if (buckets.bamboo) group.add(...bambooMeshes(buckets.bamboo,chunked));
  if (buckets.banana) group.add(cardMesh(buckets.banana, 'banana'), bananaStemMesh(buckets.banana));
  // 芦苇: in snow the plumes frost over on every face (荻芦夜雪)
  if (buckets.reed) { const rm = cardMesh(buckets.reed, 'reed'); rm.userData.snowAmt = 0.6; rm.userData.snowAll = true; group.add(rm); }
  if (buckets.lotus) {
    // Weather hides the entire bed under snow. Seasonal visibility of the
    // leaves, flowers and seed heads is independent of that parent switch.
    const bed = new THREE.Group();
    bed.userData.lotus = true;
    bed.add(...lotusMeshes(buckets.lotus));
    group.add(bed);
  }
  if (buckets.petals) {
    const petals = discMesh(buckets.petals, '#f3b6c2', 0.12, WIND.petals);
    petals.name = 'petals';
    group.add(petals);
  }
  const changePlants = bindPhenology(group, {
    spec: SPEC, leafMap: () => texFor('small'), winterWillow: dense => strandTexture(dense, true),
    bareWood, openLotus, seedHead: () => colored(lotusPodGeo(), '#8c7344'),
  });
  const blossoms = floraInfo.blossoms.slice();
  applySeason = value => {
    changePlants(value);
    floraInfo.blossoms = value === 'spring' ? blossoms : [];
  };
  applySeason(season);
  return group;
}


// ---------------------------------------------------------------- 翠竹 (潇湘馆 "有千百竿翠竹遮映")
// Three tapered five-sided culms. The shader resolves the node ridges.
const BAMBOO_V = [
  { H: 8.4, r: 0.037 }, { H: 7.0, r: 0.031 }, { H: 9.6, r: 0.042 },
];
function bambooTemplate(v) {
  const { H, r: r0 } = BAMBOO_V[v];
  const bendA = rnd() * Math.PI * 2, bendK = 0.05 + rnd() * 0.06, bx = Math.cos(bendA), bz = Math.sin(bendA);
  const center = (y) => { const t = Math.max(0, y) / H, o = bendK * H * t ** 2.6; return [bx * o + Math.sin(t * 5 + v) * 0.02, Math.min(y, H) - o * o * 0.15 / H, bz * o]; };
  const radius = (y) => r0 * (1 - 0.6 * Math.pow(Math.max(0, y) / H, 1.4));
  // node heights: short internodes at the base, ~38 cm mid-culm, a little shorter near the top
  const ys = [-0.3, 0]; let y = 0;
  while (y < H - 0.1) { const t = y / H; y += Math.max(0.18, 0.2 + 0.18 * Math.sin(Math.min(1, t * 1.8) * Math.PI / 2) - 0.08 * Math.max(0, t - 0.7) / 0.3 + (rnd() - 0.5) * 0.04); ys.push(Math.min(y, H)); }
  const cLow = new THREE.Color('#8c8d5c'), cMid = new THREE.Color('#6b8049'), cTop = new THREE.Color('#506a3e'), cc = new THREE.Color();
  const tint = (t) => (t < 0.45 ? cc.copy(cLow).lerp(cMid, sstep(0.0, 0.45, t)) : cc.copy(cMid).lerp(cTop, sstep(0.45, 1, t)));
  const G = () => ({ pos: [], nrm: [], uv: [], col: [], at: [], idx: [] });
  // culm tube through the given node rings (one ring per node near, every few nodes far)
  const tube = (g, ks, SIDES) => {
    ks.forEach((k, n) => {
      const yy = ys[k], [cx, cy, cz] = center(yy), rr = radius(yy) * 1.07, t = Math.max(0, yy) / H;
      tint(t);
      const b0 = g.pos.length / 3;
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        g.pos.push(cx + ca * rr, cy, cz + sa * rr); g.nrm.push(ca, 0, sa); g.uv.push(j / SIDES, k - 1); g.col.push(cc.r, cc.g, cc.b); g.at.push(t);
      }
      if (n) { const b = b0 - (SIDES + 1); for (let j = 0; j < SIDES; j++) { const a0 = b + j, a1 = a0 + SIDES + 1; g.idx.push(a0, a1, a0 + 1, a0 + 1, a1, a1 + 1); } }
    });
  };
  const near = G(), far = G();
  tube(near, ys.map((_, k) => k), 5);
  const farKs = ys.map((_, k) => k).filter((k) => k <= 1 || k === ys.length - 1 || k % 4 === 0);
  tube(far, farKs, 3);
  // branchlets (3-sided, 6 tris) from the nodes of the upper half, alternating sides
  const leafSpots = [];
  let side = rnd() * Math.PI * 2;
  for (let k = 2; k < ys.length; k++) {
    const yy = ys[k]; if (yy < H * (0.245 + v * 0.055)) continue;
    side += Math.PI + (rnd() - 0.5) * 0.9;
    const [cx, cy, cz] = center(yy), t = yy / H;
    const len = (0.57 + rnd() * 0.66) * (1.07 - 0.55 * t), el = 0.23 + rnd() * 0.45;
    const dx = Math.cos(side) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(side) * Math.cos(el);
    const p1 = [cx + dx * len, cy + dy * len - len * len * 0.15, cz + dz * len];
    const g = near, b = g.pos.length / 3, tw = 0.006;
    tint(t);
    for (let e = 0; e < 2; e++) {
      const P = e ? p1 : [cx, cy, cz], w = e ? tw * 0.4 : tw;
      for (let j = 0; j < 3; j++) {
        const a = j / 3 * Math.PI * 2; const ox = -Math.sin(side) * Math.cos(a) * w, oz = Math.cos(side) * Math.cos(a) * w, oy = Math.sin(a) * w;
        g.pos.push(P[0] + ox, P[1] + oy, P[2] + oz); g.nrm.push(ox / w, oy / w, oz / w); g.uv.push(0.5, 0.5); g.col.push(cc.r * 0.9, cc.g * 0.9, cc.b * 0.9); g.at.push(t);
      }
    }
    for (let j = 0; j < 3; j++) { const j1 = (j + 1) % 3; g.idx.push(b + j, b + 3 + j, b + j1, b + j1, b + 3 + j, b + 3 + j1); }
    const nS = 3 + Math.floor(rnd() * 2);
    for (let s = 0; s < nS; s++) {
      const f = s === nS - 1 ? 1 : 0.25 + 0.75 * (s + rnd() * 0.5) / nS;
      leafSpots.push([cx + (p1[0] - cx) * f, cy + (p1[1] - cy) * f, cz + (p1[2] - cz) * f, t, side + (s % 2 ? -0.83 : 0.83)]);
    }
  }
  // crown tip sprays
  for (let s = 0; s < 7; s++) {
    const yy = H * (0.8 + rnd() * 0.2);
    leafSpots.push([...center(yy), yy / H, s * 2.4]);
  }
  const culmGeo = (g) => {
    const c = new THREE.BufferGeometry();
    c.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
    c.setAttribute('normal', new THREE.Float32BufferAttribute(g.nrm, 3));
    c.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
    c.setAttribute('color', new THREE.Float32BufferAttribute(g.col, 3));
    c.setAttribute('aT', new THREE.Float32BufferAttribute(g.at, 1));
    c.setIndex(g.idx);
    return c;
  };
  // leaf sprays: a card hanging from its attachment point, random yaw, tipped outward
  const [ax, , az] = center(H * 0.75);
  const sprays = (spots, mul) => {
    const lp = [], ln = [], luv = [], lc = [], lC = [], lK = [], li = [];
    for (const [px, py, pz, t, dir] of spots) {
      const s = (0.39 + rnd() * 0.16) * (1.08 + 0.08 * t) * mul;
      const yaw = dir - Math.PI / 2 + (rnd() - 0.5) * 1.35, rx = Math.cos(yaw), rz = Math.sin(yaw);
      const out = 0.35 + rnd() * 1.3; // how far the spray tips away from vertical (many held out almost level)
      const dX = -rz * out, dZ = rx * out, dY = -1, dl = Math.hypot(dX, dY, dZ);
      const cell = Math.floor(rnd() * 4), u0 = (cell % 2) * 0.5, v1 = 1 - Math.floor(cell / 2) * 0.5;
      // The near spray bends over a central twig. Keep the distant LOD
      // planar so that the extra silhouette only costs two triangles up close.
      const rows = mul === 1 ? 2 : 1;
      const b = lp.length / 3;
      let ox = px - ax, oz = pz - az; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
      const n = new THREE.Vector3(ox * 0.8, 0.55, oz * 0.8).normalize();
      const shade = (0.62 + 0.38 * sstep(0.45, 1.0, t)) * (0.88 + rnd() * 0.24), k = rnd();
      for(let j=0;j<=rows;j++) {
        const u=j/rows, arc=u*(1-u), tip=(u+.47*arc)*s/dl;
        for(const across of [-.5,.5]){
          const width=(across+.095*arc)*s;
          lp.push(px+rx*width+dX*tip,py+dY*u*s/dl+.41*arc*s,pz+rz*width+dZ*tip);
          ln.push(n.x,n.y,n.z);
          luv.push(u0+(across+.5)*.5,v1-u*.5);
          const light=shade*(.9+.15*u);
          lc.push(light,light,light);lC.push(px,py,pz);lK.push(k);
        }
        const base=b+2*j;
        if(j<rows)li.push(base,base+2,base+1,base+1,base+2,base+3);
      }
    }
    const leaves = new THREE.BufferGeometry();
    leaves.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    leaves.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3));
    leaves.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
    leaves.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
    leaves.setAttribute('aC', new THREE.Float32BufferAttribute(lC, 3));
    leaves.setAttribute('aK', new THREE.Float32BufferAttribute(lK, 1));
    leaves.setIndex(li);
    return leaves;
  };
  // far: a third of the sprays, each ~1.75× larger (same canopy coverage, far fewer tiny triangles)
  const farSpots = leafSpots.filter((_, i) => i % 3 === 0);
  return { culm: culmGeo(near), leaves: sprays(leafSpots, 1), culmFar: culmGeo(far), leavesFar: sprays(farSpots, 1.75) };
}

// Culm shading: lichen-grey mottling on the lower culm, node scars, the white powder ring under each node.
function culmMaterial() {
  const mat = new THREE.MeshStandardMaterial({ map: culmTexture(), vertexColors: true, roughness: 0.5, envMapIntensity: 0.8 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aT; varying float vT; varying float vSeed; varying vec3 vCulmAxis;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vT = aT;
        #ifdef USE_INSTANCING
          vSeed = dot(instanceMatrix[3].xz, vec2(0.173, 0.291));
          vCulmAxis = normalize(mat3(modelViewMatrix) * instanceMatrix[1].xyz);
        #else
          vSeed = 0.0;
          vCulmAxis = normalize(modelViewMatrix[1].xyz);
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vT; varying float vSeed; varying vec3 vCulmAxis;
        float cuH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cuN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(cuH(i), cuH(i+vec2(1,0)), f.x), mix(cuH(i+vec2(0,1)), cuH(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `vec4 cuT = texture2D(map, vec2(vMapUv.x + vSeed, vMapUv.y)); diffuseColor.rgb *= cuT.r * 1.08;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + vCulmAxis * ((cuT.g - 0.50196) * 1.35));`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 sp = vec2(vMapUv.x * 7.0 + vSeed * 3.1, vMapUv.y * 2.2 + vSeed * 7.7);
          float spot = smoothstep(0.58, 0.78, cuN(sp) * 0.7 + cuN(sp * 3.1) * 0.3) * (1.0 - smoothstep(0.12, 0.5, vT));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.33, 0.27), spot * 0.75);
          diffuseColor.rgb *= 1.0 - cuT.b * 0.45;
          float pw = 0.25 + 0.3 * cuH(vec2(floor(vMapUv.y), vSeed));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.53, 0.48), cuT.a * pw * (1.0 - 0.7 * smoothstep(0.5, 1.0, vT))); }`);
  };
  mat.customProgramCacheKey = () => 'bamboo-culm';
  return mat;
}
// Leaf sprays thin out with distance (each survivor grows to keep the canopy's coverage).
function bambooLeafMaterial() {
  const mat = a2c(new THREE.MeshStandardMaterial({ map: bambooLeafTexture(), vertexColors: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.7, envMapIntensity: 0.6 }));
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aC; attribute float aK;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { vec3 lw = (modelMatrix * instanceMatrix * vec4(aC, 1.0)).xyz;
          float farF = smoothstep(30.0, 140.0, distance(lw, cameraPosition));
          float keepF = 1.0 - 0.6 * farF;
          float ls = aK < keepF ? (1.0 + 0.45 * farF) / sqrt(keepF) : 0.0;
          transformed = aC + (transformed - aC) * ls; }
        #endif`);
  };
  mat.customProgramCacheKey = () => 'bamboo-leaf';
  return mat;
}

function bambooMeshes(mats,chunked) {
  const out = [];
  const groups = [[], [], []];
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), tilt = new THREE.Quaternion(), ax = new THREE.Vector3();
  for (const m of mats) {
    m.decompose(p, q, s);
    // each culm leans its own way (a few degrees), heights/diameters vary per culm
    const a = rnd() * Math.PI * 2; ax.set(Math.cos(a), 0, Math.sin(a));
    tilt.setFromAxisAngle(ax, rnd() * (Math.abs(p.x - bambooCourt.x) < 15 ? 0.075 : 0.12));
    // Stagger the shorter courtyard shoots under the mature outer bamboo.
    const sc = bambooHeight(p.x, p.z) * (0.8 + rnd() * 0.2 + 0.35 * (s.x - 0.8));
    p.y -= 0.05;
    groups[Math.floor(rnd() * 3)].push(new THREE.Matrix4().compose(p, tilt.multiply(q), s.setScalar(sc)));
  }
  const culmMat = windify(culmMaterial(), WIND.bamboo);
  const leafMat = foliageLit(windify(bambooLeafMaterial(), { ...WIND.bamboo, ...LEAF_FLUTTER }), { trans: 0.35 });
  groups.forEach((family, v) => {
    if (!family.length) return;
    const tpl = bambooTemplate(v);
    // A single bounding volume spanning both courtyards would force both
    // sets of foliage through the main, shadow and reflection passes.
    for(const {list,sphere} of chunked(family)){
      const mk = (geo, mat, name, snow) => {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        im.castShadow = im.receiveShadow = true; im.userData.snowAmt = snow; im.name = name;
        im.boundingSphere=sphere.clone();
        im.boundingSphere.center.y+=5;
        im.boundingSphere.radius+=10;
        im.userData.cull=true;
        skipOverridePasses(im);out.push(im);
        return im;
      };
      const cm = mk(tpl.culm, culmMat, 'bamboo-culms', 0.3), lm = mk(tpl.leaves, leafMat, 'bamboo-leaves', 0.5);
      const cf = mk(tpl.culmFar, culmMat, 'bamboo-culms-far', 0.3), lf = mk(tpl.leavesFar, leafMat, 'bamboo-leaves-far', 0.5);
      lodSet(list, [cm, lm], [cf, lf], 23, [[0.1, 0.04], [0.09, 0.05]]);
    }
  });
  return out;
}

function cardMesh(mats, kind) {
  let geo;
  if (kind === 'banana') {
    // 芭蕉: a sheathed pseudostem and broad leaves that arch out and droop, split along the veins by wind.
    // (the pseudostem is its own mesh, see bananaStemMesh)
    const parts = [];
    const nL = 9;
    for (let k = 0; k < nL; k++) {
      const age = k / (nL - 1);
      const len = 2.0 + rnd() * 0.7, wid = (0.85 + rnd() * 0.2) * (0.74 + 0.26 * sstep(0, 0.4, age)), segs = 14;
      const g = new THREE.PlaneGeometry(wid, len, 6, segs); g.translate(0, len / 2, 0);
      const pa = g.attributes.position;
      // Young central blades stand upright. Older outer blades arch down.
      // Integrate the tangent over arc length to avoid stretching the tip.
      const start = 0.1 + age * 0.77 + rnd() * 0.18, bend = 0.56 + age * 1.28 + rnd() * 0.38;
      const radius = len / bend;
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i), y = pa.getY(i), t = y / len, ax = Math.abs(x) / (wid / 2);
        // arc: leaves rise then bend over; a grooved midrib with the two halves sagging toward the margin
        // (more so toward the tip), and a ripple along the edge
        const ang = start + bend * t;
        const zz = radius * (Math.cos(start) - Math.cos(ang)), yy = radius * (Math.sin(ang) - Math.sin(start));
        const fold = 0.024 * Math.exp(-ax * ax * 30) - ax * ax * (0.12 + 0.16 * t)
          + Math.sin(y * 9 + k) * 0.036 * ax + x * t * Math.sin(2 * k) * 0.35;
        pa.setXYZ(i, x * (1 - 0.12 * ax * t), yy + fold * Math.sin(ang), zz - fold * Math.cos(ang));
      }
      g.computeVertexNormals();
      g.translate(0, 2.24 - 0.52 * age + rnd() * 0.04, 0);
      g.rotateY(k * 2.4 + rnd() * 0.28);
      // each leaf samples its own strip of the 4-leaf texture atlas
      const uva = g.attributes.uv, cell = Math.min(3, Math.floor(age * 4));
      for (let i = 0; i < uva.count; i++) uva.setX(i, (cell + uva.getX(i)) / 4);
      parts.push(g);
    }
    geo = mergeGeometries(parts);
  } else {
    geo = radialNormals(mergeGeometries([new THREE.PlaneGeometry(1.4, 2.6).translate(0, 1.3, 0), new THREE.PlaneGeometry(1.4, 2.6).rotateY(Math.PI / 3).translate(0, 1.3, 0), new THREE.PlaneGeometry(1.4, 2.6).rotateY(-Math.PI / 3).translate(0, 1.3, 0)]), 0.6);
  }
  const lm0 = new THREE.MeshStandardMaterial({
    map: kind === 'banana' ? bananaLeafTexture() : leafTexture(kind), alphaTest: 0.4, side: THREE.DoubleSide,
    roughness: kind === 'banana' ? 0.93 : 0.65, envMapIntensity: kind === 'banana' ? 0.3 : 1,
  });
  const leafMat = windify(kind === 'banana' ? a2c(lm0) : lm0, WIND[kind]);
  const im = new THREE.InstancedMesh(geo, kind === 'banana' ? foliageLit(leafMat, { keepFaces: true, trans: 0.35 }) : foliageLit(leafMat, { trans: 0.12 }), mats.length);
  im.name = kind + '-leaf';
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  if (kind === 'banana') jitterInstances(im, mats.length, 0.08, 0.06);
  skipOverridePasses(im);
  im.castShadow = true;
  return im;
}
// 芭蕉假茎: three overlapping leaf sheaths (staggered heights, each flaring a little at its mouth),
// fibrous brown-green streaks, dry papery brown on the outer, lower sheath.
function sheathTexture() {
  const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#6e7a48'); gr.addColorStop(0.55, '#626a40'); gr.addColorStop(1, '#5a5336');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += R(1, 3)) {   // longitudinal fibres
    g.strokeStyle = Math.random() < 0.5 ? `rgba(40,45,22,${R(0.08, 0.25)})` : `rgba(170,165,110,${R(0.06, 0.18)})`;
    g.lineWidth = R(0.6, 1.8); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + R(-2, 2), H); g.stroke();
  }
  for (let i = 0; i < 14; i++) {           // brown dry patches and streaks, mostly low
    const x = R(0, W), y = H * (0.35 + 0.65 * Math.random() ** 0.6), w = R(6, 30), h = R(20, 90);
    const rg = g.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.6);
    rg.addColorStop(0, `rgba(${R(100, 130) | 0},${R(78, 95) | 0},50,${R(0.45, 0.8)})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(x, y); g.scale(w / h, 1); g.translate(-x, -y); g.fillStyle = rg; g.fillRect(x - h, y - h, 2 * h, 2 * h); g.restore();
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(30,25,15,${R(0.15, 0.4)})`; g.fillRect(R(0, W), R(0, H), R(1, 3), R(1, 4)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function bananaStemMesh(mats) {
  const parts = [];
  const sheaths = [[0.13, 0.095, 2.25, -0.1, 0], [0.115, 0.083, 1.65, 0.45, 0.5], [0.1, 0.072, 1.25, 1.05, 1.1]];
  sheaths.forEach(([r0, r1, h, y0, rot], i) => {
    const g = new THREE.CylinderGeometry(r1, r0, h, 12, 4, true, rot, Math.PI * 2 - 0.25);
    const pa = g.attributes.position;
    for (let k = 0; k < pa.count; k++) { // flare at the mouth + a slight bulge
      const y = pa.getY(k) / h + 0.5, f = 1 + 0.25 * sstep(0.85, 1, y) + 0.06 * Math.sin(y * 3.1);
      pa.setX(k, pa.getX(k) * f); pa.setZ(k, pa.getZ(k) * f);
    }
    g.translate(0, y0 + h / 2, 0); g.computeVertexNormals();
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * 2 + i * 0.37);
    parts.push(g);
  });
  const geo = mergeGeometries(parts);
  const mat = windify(new THREE.MeshStandardMaterial({ map: sheathTexture(), roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.35 }), WIND.banana);
  const im = new THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  im.castShadow = im.receiveShadow = true; im.name = 'banana-stem';
  return im;
}
function discMesh(mats, color, r, wind) {
  const geo = new THREE.CircleGeometry(r, 10, 0.3, Math.PI * 2 - 0.3).rotateX(-Math.PI / 2);
  const im = new THREE.InstancedMesh(geo, windify(new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide }), wind), mats.length);
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  im.renderOrder = 2;
  return im;
}

// ---------------------------------------------------------------- 荷叶
// Two layers: floating leaves (浮叶) lying on the water, and standing leaves (立叶) held 0.3–0.8 m up on
// stalks as shallow, wavy-rimmed dishes. Low-saturation blue-green with radiating veins, a paler
// underside; a few withered, curled brown leaves, seed heads (莲蓬) and pink buds. Sizes vary, they overlap.
function lotusTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const C = 256, Rr = 252;
  const gr = g.createRadialGradient(C, C, 6, C, C, Rr);
  gr.addColorStop(0, '#8d9c76'); gr.addColorStop(0.12, '#6f8463'); gr.addColorStop(0.6, '#5a7055'); gr.addColorStop(0.95, '#4f644b'); gr.addColorStop(1, '#5e6a4c');
  g.fillStyle = gr; g.beginPath(); g.arc(C, C, Rr, 0, Math.PI * 2); g.fill();
  // mottling
  for (let i = 0; i < 60; i++) {
    const x = R(20, 492), y = R(20, 492), r = R(14, 60), dark = Math.random() < 0.5;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, dark ? 'rgba(30,48,36,0.16)' : 'rgba(150,165,120,0.12)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // 20 main veins that fork twice toward the rim
  const vein = (x0, y0, a, len, w, depth) => {
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    g.strokeStyle = `rgba(178,190,150,${0.55 - depth * 0.15})`; g.lineWidth = w;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + Math.cos(a + 1.57) * len * 0.05, (y0 + y1) / 2 + Math.sin(a + 1.57) * len * 0.05, x1, y1); g.stroke();
    if (depth < 2) for (const s of [-1, 1]) vein(x1, y1, a + s * R(0.12, 0.22), len * 0.55, w * 0.6, depth + 1);
  };
  for (let k = 0; k < 20; k++) vein(C, C, (k / 20) * Math.PI * 2 + R(-0.04, 0.04), Rr * 0.55, 2.6, 0);
  g.fillStyle = 'rgba(170,180,130,0.85)'; g.beginPath(); g.arc(C, C, 9, 0, 7); g.fill();
  // fine waxy speckle (lotus leaves are micro-rough, not glossy)
  for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(210,220,200,${Math.random() * 0.07})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  // brown dry rim on some radial sectors
  for (let k = 0; k < 6; k++) {
    const a0 = R(0, 6.28), a1 = a0 + R(0.15, 0.5);
    g.strokeStyle = `rgba(120,100,60,${R(0.3, 0.6)})`; g.lineWidth = R(3, 9);
    g.beginPath(); g.arc(C, C, Rr - 3, a0, a1); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// Polar disc (radius 1) with a wavy rim: dish = how much the rim rises above the centre,
// wave = rim undulation amplitude, curl > 0 rolls one side up and over (withered leaf).
function lotusLeafGeo(dish, wave, curl = 0, notch = 0) {
  const NR = 7, NA = 36, pos = [], uv = [], idx = [];
  const ph1 = rnd() * 6.28, ph2 = rnd() * 6.28, k1 = 5 + Math.floor(rnd() * 3), k2 = 9 + Math.floor(rnd() * 4);
  for (let i = 0; i <= NR; i++) {
    const r = i / NR;
    for (let j = 0; j <= NA; j++) {
      const a = notch / 2 + (j / NA) * (Math.PI * 2 - notch);
      const rim = r ** 2.2;
      let y = dish * r * r + wave * rim * (Math.sin(a * k1 + ph1) * 0.7 + Math.sin(a * k2 + ph2) * 0.3);
      let x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (curl) { // roll the +x side upward and inward
        const side = Math.max(0, x);
        const th = side * curl * 2.2;
        x = side ? Math.sin(th) / (curl * 2.2) : x; y += side ? (1 - Math.cos(th)) / (curl * 2.2) : 0;
        x *= 1 - 0.2 * curl * rim; z *= 1 - 0.25 * curl * rim;
      }
      pos.push(x, y, z);
      uv.push(0.5 + Math.cos(a) * r * 0.49, 0.5 + Math.sin(a) * r * 0.49);
    }
  }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
    const k = i * (NA + 1) + j;
    idx.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1);   // upper face is the front face
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// seed head (莲蓬): an inverted cone with a flat, pitted top
function lotusPodGeo() {
  const g = new THREE.CylinderGeometry(0.075, 0.03, 0.08, 12, 1);
  g.translate(0, 0.04, 0);
  return g;
}
function lotusLeafMaterial() {
  const mat = new THREE.MeshStandardMaterial({ map: lotusTexture(), roughness: 0.72, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  // underside: paler, greyer, the veins stand out less
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.25, 1.32, 1.12), 0.65);`);
  };
  mat.customProgramCacheKey = () => 'lotus-leaf2';
  return windify(mat, WIND.lotus);
}
// Winter broadleaf trees need secondary branches once the opaque crown cores
// disappear. Join tapered forks to the existing branch ends. Built lazily once.
function bareWood(sp, trunkGeo) {
  const parts = [trunkGeo], bark = sp.t[2] || '#cfc6b8';
  for (const [r, , x, y, z, sy = 1] of sp.lobes) {
    const base = new THREE.Vector3(x * 0.8, y - r * sy * 0.3, z * 0.8);
    const distant = sp === SPEC.outer;
    const angle = Math.atan2(z, x) + 0.65 * Math.sin(x + y);
    const offset = (point, a, length, height) => point.clone().add(
      new THREE.Vector3(Math.cos(a) * length * r, height * r * sy, Math.sin(a) * length * r));
    // Two bends before the first division, then alternate rising lateral shoots.
    // The distant boundary trees have no tertiary wood.
    for (let k = 0; k < (distant ? 2 : 3); k++) {
      const a = angle + k * 2.39, bend = 0.48 * Math.sin(3.51 * a + y);
      const turn = offset(base, a, 0.23, 0.16 + 0.12 * Math.sin(a));
      const fork = offset(turn, a + bend, 0.21, 0.22);
      const elbow = offset(fork, a - 0.35, 0.27, 0.17 + 0.12 * Math.cos(a));
      const tip = offset(elbow, a + 0.51, 0.13, 0.26);
      parts.push(tubeAlong(distant ? [base, fork, tip] : [base, turn, fork, elbow, tip], r * 0.023, 0.004, 3, bark));
      if (distant) continue;
      const joint = offset(fork, a + 1.24, 0.29, 0.16);
      parts.push(tubeAlong([fork, joint, offset(joint, a + 0.97, 0.19, 0.29)], r * 0.012, 0.003, 3, bark));
      parts.push(tubeAlong([elbow, offset(elbow, a - 0.84, 0.2, 0.21)], r * 0.006, 0.002, 3, bark));
    }
  }
  return mergeGeometries(parts);
}

// 藕香榭夏荷. Overlapping petals rise from the same receptacle, opening
// progressively toward the outside. One instanced draw replaces the closed bud.
function openLotus() {
  const pos = [], col = [], idx = [];
  const ivory = new THREE.Color('#fff4de'), rose = new THREE.Color('#d5577b'), tint = new THREE.Color();
  for (let k = 0; k < 23; k++) {
    const a = k * 2.39996, u = k / 22, reach = 0.055 + u * 0.117;
    const dx = Math.cos(a), dz = Math.sin(a), start = pos.length / 3;
    for (let i = 0; i <= 5; i++) {
      const t = i / 5, rad = 0.014 + reach * t ** 1.25;
      const width = 0.002 + (0.032 + u * 0.026) * Math.sin(Math.PI * t) ** 0.74;
      tint.copy(ivory).lerp(rose, t ** 2 * (0.65 + 0.32 * u));
      for (let j = -1; j <= 1; j++) {
        const h = (0.16 - u * 0.087) * t + Math.sin(t * Math.PI) * (0.024 + 0.012 * j * j);
        pos.push(dx * rad - dz * width * j, h, dz * rad + dx * width * j);
        col.push(tint.r, tint.g, tint.b);
        if (i && j > -1) {
          const b = start + 3 * i + j + 1;
          idx.push(b - 4, b - 3, b, b - 4, b, b - 1);
        }
      }
    }
  }
  const petals = new THREE.BufferGeometry();
  petals.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  petals.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  petals.setIndex(idx);
  petals.computeVertexNormals();
  const heart = colored(new THREE.SphereGeometry(0.041, 8, 5).scale(1, 0.65, 1).translate(0, 0.055, 0), '#e7ad3b');
  return mergeGeometries([petals, heart]);
}

function lotusMeshes(mats) {
  const leafMat = lotusLeafMaterial();
  const floatM = [], standM = [], witherM = [], stalkM = [], budM = [], podM = [];
  const Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
  const stalk = (x, z, h, tx = 0, tz = 0) => {
    // from the pond bed to the leaf, a slight lean toward the leaf offset
    const l = Math.hypot(tx, h + 0.4, tz), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(tx, h + 0.4, tz).normalize());
    stalkM.push(new THREE.Matrix4().compose(new THREE.Vector3(x - tx, -0.4, z - tz), q, new THREE.Vector3(1, l, 1)));
  };
  for (const m of mats) {
    m.decompose(P, Q, S);
    const r = (0.22 + rnd() * 0.2) * S.x / 0.6 * (rnd() < 0.15 ? 1.4 : 1);
    const q = rnd();
    // a smaller floating leaf tucked against most plants, so the leaves overlap and crowd
    if (rnd() < 0.6) { const a = rnd() * 6.28, d = r * (0.8 + rnd() * 0.7), r2 = r * (0.5 + rnd() * 0.4);
      E.set((rnd() - 0.5) * 0.06, rnd() * 6.28, (rnd() - 0.5) * 0.06);
      floatM.push(new THREE.Matrix4().compose(new THREE.Vector3(P.x + Math.cos(a) * d, 0.02 + rnd() * 0.035, P.z + Math.sin(a) * d), new THREE.Quaternion().setFromEuler(E), new THREE.Vector3(r2, r2, r2))); }
    if (q < 0.34) {
      // 立叶: held 0.3–0.8 m above the water, tilted, a shallow dish
      const h = 0.3 + rnd() * 0.5;
      E.set((rnd() - 0.5) * 0.6, rnd() * 6.28, (rnd() - 0.5) * 0.6);
      standM.push(new THREE.Matrix4().compose(new THREE.Vector3(P.x, h, P.z), new THREE.Quaternion().setFromEuler(E), new THREE.Vector3(r * 1.15, r * 1.15, r * 1.15)));
      stalk(P.x, P.z, h);
      if (rnd() < 0.36) {
        const hy = h + 0.15 + rnd() * 0.25;
        budM.push(new THREE.Matrix4().makeRotationY(P.x * 7).setPosition(P.x + 0.35, hy, P.z + 0.25));
        stalk(P.x + 0.35, P.z + 0.25, hy);
      }
      if (rnd() < 0.08) { const hy = h + 0.1 + rnd() * 0.3; podM.push(new THREE.Matrix4().compose(new THREE.Vector3(P.x - 0.3, hy, P.z + 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5)), new THREE.Vector3(1, 1, 1))); stalk(P.x - 0.3, P.z + 0.2, hy); }
    } else if (q < 0.42) {
      // withered, curled leaf, half-standing or slumped on the water
      const h = rnd() < 0.5 ? 0.04 : 0.15 + rnd() * 0.35;
      E.set((rnd() - 0.5) * 1.0, rnd() * 6.28, (rnd() - 0.5) * 1.0);
      witherM.push(new THREE.Matrix4().compose(new THREE.Vector3(P.x, h, P.z), new THREE.Quaternion().setFromEuler(E), new THREE.Vector3(r * 0.85, r * 0.85, r * 0.85)));
      if (h > 0.1) stalk(P.x, P.z, h);
    } else {
      // 浮叶: flat on the water, tiny height offsets so overlapping leaves stack instead of z-fighting
      E.set((rnd() - 0.5) * 0.06, rnd() * 6.28, (rnd() - 0.5) * 0.06);
      floatM.push(new THREE.Matrix4().compose(new THREE.Vector3(P.x, 0.025 + rnd() * 0.03, P.z), new THREE.Quaternion().setFromEuler(E), new THREE.Vector3(r, r, r)));
    }
  }
  const out = [];
  const mk = (name, geo, mat, list, order, tint) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    im.name = 'lotus-' + name;
    list.forEach((mm, i) => im.setMatrixAt(i, mm));
    if (tint) { const c = new THREE.Color(); list.forEach((_, i) => im.setColorAt(i, tint(c))); }
    im.renderOrder = order; im.castShadow = order === 0; im.receiveShadow = true;
    out.push(im);
    return im;
  };
  const green = (c) => { const v = 0.82 + rnd() * 0.3, h = (rnd() - 0.5) * 0.1; return c.setRGB(v * (1 + h * 0.6), v, v * (1 - h)); };
  const brown = (c) => { const v = 0.85 + rnd() * 0.3; return rnd() < 0.5 ? c.setRGB(1.35 * v, 1.0 * v, 0.55 * v) : c.setRGB(1.15 * v, 0.95 * v, 0.6 * v); };
  mk('float', lotusLeafGeo(0.04, 0.035), leafMat, floatM, 2, green);
  mk('stand', lotusLeafGeo(0.3, 0.09), leafMat, standM, 0, green);
  mk('wither', lotusLeafGeo(0.22, 0.12, 0.8), leafMat, witherM, 0, brown);
  mk('stem', new THREE.CylinderGeometry(0.011, 0.016, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#5d6e45', roughness: 0.8 }), stalkM, 0);
  const bud = new THREE.SphereGeometry(0.075, 10, 8).scale(1, 1.75, 1).translate(0, 0.08, 0);
  { // bud: green-white base blushing to a deep pink tip
    const pa = bud.attributes.position, col = new Float32Array(pa.count * 3), c0 = new THREE.Color('#d9dcc4'), c1 = new THREE.Color('#c8506e'), t = new THREE.Color();
    for (let i = 0; i < pa.count; i++) { t.copy(c0).lerp(c1, sstep(0.02, 0.2, pa.getY(i))); col[i * 3] = t.r; col[i * 3 + 1] = t.g; col[i * 3 + 2] = t.b; }
    bud.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  mk('bud', bud, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }), budM, 0);
  mk('pod', lotusPodGeo(), new THREE.MeshStandardMaterial({ color: '#7d8650', roughness: 0.85 }), podM, 0);
  return out;
}

// 芭蕉叶 atlas (4 leaves side by side): uneven yellow-green blade, faint irregular parallel veins,
// wind tears running in to the midrib, brown dried margins and the odd scorched patch. Matte.
function bananaLeafTexture() {
  const W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  for (let L = 0; L < 4; L++) {
    const ox = L * 128;
    g.save(); g.beginPath(); g.rect(ox, 0, 128, H); g.clip();
    const outline = () => { g.beginPath(); g.moveTo(ox + 64, 0); g.bezierCurveTo(ox + 6, 50, ox + 3, 410, ox + 60, H); g.lineTo(ox + 68, H); g.bezierCurveTo(ox + 125, 410, ox + 122, 50, ox + 64, 0); };
    const h0 = R(86, 100), s0 = R(20, 28), l0 = R(21, 24) + (3 - L) * 2;
    const grad = g.createLinearGradient(ox, 0, ox + 128, 0);
    grad.addColorStop(0, `hsl(${h0},${s0}%,${l0 - 3}%)`); grad.addColorStop(0.46, `hsl(${h0},${s0}%,${l0 + 4}%)`);
    grad.addColorStop(0.5, `hsl(${h0 - 8},${s0 - 6}%,${l0 + 22}%)`); grad.addColorStop(0.54, `hsl(${h0},${s0}%,${l0 + 2}%)`); grad.addColorStop(1, `hsl(${h0 + 4},${s0}%,${l0 - 5}%)`);
    outline(); g.fillStyle = grad; g.fill();
    g.save(); outline(); g.clip();
    // mottling: soft lighter/darker and yellowish blotches
    for (let i = 0; i < 40; i++) {
      const x = ox + R(0, 128), y = R(0, H), r = R(8, 40), dark = Math.random() < 0.5;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, dark ? 'rgba(30,45,15,0.18)' : `rgba(${R(150, 190) | 0},${R(160, 185) | 0},90,0.14)`); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    // faint, unevenly spaced parallel veins running out from the midrib
    for (let y = 6; y < H; y += R(4, 11)) {
      g.strokeStyle = `rgba(${Math.random() < 0.5 ? '25,40,12' : '190,200,140'},${R(0.05, 0.14)})`; g.lineWidth = R(0.6, 1.4);
      g.beginPath(); g.moveTo(ox + 64, y); g.quadraticCurveTo(ox + 36, y - 10, ox + 4, y - R(20, 30)); g.moveTo(ox + 64, y); g.quadraticCurveTo(ox + 92, y - 10, ox + 124, y - R(20, 30)); g.stroke();
    }
    // dried brown margin + scorched patches
    g.strokeStyle = 'rgba(120,92,52,0.75)'; g.lineWidth = 0.5 + L * 1.6; outline(); g.stroke();
    for (let i = 0; i < L; i++) {
      const side = Math.random() < 0.5 ? 1 : -1, y = R(60, 470), x = ox + 64 + side * R(35, 60), r = R(8, 22);
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(125,96,55,0.85)'); rg.addColorStop(0.7, 'rgba(140,120,60,0.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    g.restore();
    // wind tears: thin slits from the margin along the vein direction, some almost to the midrib
    g.globalCompositeOperation = 'destination-out';
    const nT = L * 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < nT; i++) {
      const y = R(40, 490), side = Math.random() < 0.5 ? -1 : 1, depth = R(22, 62), w = R(3, 8);
      g.beginPath(); g.moveTo(ox + 64 + side * 66, y - 24 - w); g.lineTo(ox + 64 + side * (64 - depth), y - 24 + (depth / 60) * 22); g.lineTo(ox + 64 + side * 66, y - 24 + w); g.fill();
    }
    // the tip is often frayed away
    if (L > 1) { g.beginPath(); g.ellipse(ox + 64, 0, R(10, 30), R(10, 40), 0, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    g.restore();
  }
  return bledTexture(c);
}
