import { woodlandAt, crownDusk, crownDay, crownFog, CROWN_AIR, CROWN_ALBEDO, CROWN_LIGHT, LEAF_SHADE } from './backdrop.js';
import { plumTree, plumBlossoms } from './plum.js';
import { route, arrivals } from './gardenRoute.js';
import { paths } from './paths.js';
import { bindPhenology } from './seasonalFlora.js';
import { clearLanding, clearHall, herbBed, reedBed, crownLevel, bambooHeight } from './planting.js';
// Instanced vegetation: species from the text (翠竹, 垂柳, 梨花, 西府海棠, 芭蕉, 杏花, 红梅, 青松, 梧桐, 芦苇, 荷叶 …).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import L from './layout.json';
import { heightAt, waterDepthMetric, polyDist, groundHeight, groundUniforms, CANOPY_GRID } from './terrain.js';
import { leafTexture, foliageTexture } from './textures.js';
import { triplanarPBR, wettable, wetUniform } from './pbr.js';

// Keep these positions and targets in sync with loop/config.json.
// Resolve 花径 after terrain flats have been registered (main.js viewFor, d=40).
const EXTRA_SIGHTLINES = {
  dicui: [[34,9,4],[20,1,-12]],
  huajing() {
    const {x,z,rot=0} = L.places.find(p => p.id === 'huajing');
    const a = rot+0.35, ty = heightAt(x,z)+3;
    const px = x+40*Math.sin(a), pz = z+40*Math.cos(a);
    return [[px,Math.max(ty+22,heightAt(px,pz)+4),pz],[x,ty,z]];
  },
  lo_ouxiang: [[-6,1.32,-20],[-26,2.5,-36]],
  lo_dicui: [[7.5,0.6,-3],[20,2.5,-16]],
  lo_qinfang: [[20,0.72,81],[0,3.2,76]],
  lo_bank: [[8,0.72,74],[13.4,0.62,65.4]],
  neian_view: [[10,2.2,-50],[10,8,-116]],
  w_willow: [[8,1.62,44],[4,2,20]],
  w_pond_bank: [[14,1.62,0],[-26,2,-36]],
  w_road_tree: [[40,1.62,112],[70,2,100]],
};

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
  huai: { amp: 0.16, h: 16, freq: 0.8 }, yu: { amp: 0.15, h: 15, freq: 0.85 },
  generic: { amp: 0.13, h: 10, freq: 1.0 }, wutong: { amp: 0.13, h: 10, freq: 0.9 }, mulberry: { amp: 0.12, h: 4.5, freq: 1.1 },
  osmanthus: { amp: 0.08, h: 4, freq: 1.1 },
  pear: { amp: 0.11, h: 4.5, freq: 1.1 }, haitang: { amp: 0.12, h: 4.5, freq: 1.05 }, peach: { amp: 0.11, h: 4, freq: 1.15 },
  apricot: { amp: 0.11, h: 4, freq: 1.15 }, plum: { amp: 0.09, h: 3.5, freq: 1.2 },
  fern: { amp:0.06,h:0.7,freq:1.4 }, privet: { amp:0.06,h:1.4,freq:1 }, bramble: { amp:0.07,h:1.1,freq:1.2 },
  vines: { amp: 0.05, h: 0.8, freq: 2.0 }, crops: { amp: 0.07, h: 0.5, freq: 2.2 },
  tumi: { amp: 0.03, h: 0.5, freq: 2.0 }, muxiang: { amp: 0.03, h: 0.5, freq: 2.0 },
  peony: { amp: 0.06, h: 0.8, freq: 1.8 }, shaoyao: { amp: 0.06, h: 0.7, freq: 1.9 }, rose: { amp: 0.06, h: 1.0, freq: 1.8 },
  // bamboo: culms sway slowly and far; the leaf clusters add a fast, small flutter on top
  bamboo: { amp: 0.5, h: 8, freq: 0.6 }, banana: { amp: 0.08, h: 3.2, freq: 1.5 }, reed: { amp: 0.3, h: 2.4, freq: 1.7 },
  lotus: { amp: 0.0, h: 1, freq: 1, bob: 0.012 }, petals: { amp: 0.0, h: 1, freq: 1, bob: 0.02 },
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
      .replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uAmp, uH, uFreq, uDroop, uBob, uFlut, uFlutF;' + (hang ? '\nattribute float aHang; attribute float aPh;' : ''))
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
        float hk = aHang * aHang;
        float hw = sin(uTime * uFreq * 1.3 + wPh + aHang * 1.8 + aPh) * 0.75 + sin(uTime * uFreq * 2.7 + wPh * 1.3 + aHang * 3.1) * 0.25;
        wOffset += uDroop * hk * vec2(1.6 * hw, 1.1 * cos(uTime * uFreq * 1.05 + wPh + aHang * 2.2 + aPh * 1.3));
        transformed.y += uDroop * 0.25 * hk * hw * hw * wGust * uWind;` : '') + `
        #ifdef USE_INSTANCING
          vec2 wAxis = normalize(instanceMatrix[0].xz);
          wOffset = vec2(dot(wOffset, wAxis), dot(wOffset, vec2(-wAxis.y, wAxis.x)));
        #endif
        transformed.xz += wOffset * wGust * uWind;`);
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
export function foliageLit(mat, { keepFaces = false, trans = 0.10 } = {}) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    if (!keepFaces) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    if (!trans) return;
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 fV = normalize(vViewPosition);
        float backLight = max(dot(-fV, directionalLights[0].direction), 0.0);
        float fT = backLight * backLight * backLight * smoothstep(0.5, 0.9, backLight);
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.95, 0.55) * directionalLights[0].color * (fT * ${trans.toFixed(3)});
      }
      #endif`);
  };
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|foliage' + (keepFaces ? 'k' : '') + trans;
  return mat;
}

const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const sstep = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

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

// Compact each instance into exactly one level before world matrices update.
const LODS = [];
let lodCam = null;
function lodSet(mats, near, far, dist, jit = [], middle = null) {
  const P = mats.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
  const cols = jit.map(([dv, dh]) => mats.map(() => { if (!dv && !dh) return new THREE.Color(1, 1, 1); const v = 1 + (rnd() * 2 - 1) * dv, h = (rnd() * 2 - 1) * dh; return new THREE.Color(v * (1 + h), v * (1 + h * 0.25), v * (1 - h)); }));
  // Stable per-tree thresholds prevent a whole row switching together.
  const levels = middle ? [near, middle.meshes, far] : [near, far];
  const cuts = middle ? [dist, middle.end] : [dist];
  const stagger = middle && !middle.fixed;
  const d2 = P.map((_, i) => cuts.map(d => (d + (stagger ? (i * 0.618034 % 1) * 3 : 0)) ** 2));
  const all = levels.flat();
  const capture = (im) => { const prev = im.onBeforeRender; im.onBeforeRender = function (r, sc, cam, geo, mat, grp) {
    if (mat === im.material && cam.isPerspectiveCamera && cam.position.y > 0) lodCam = cam; prev.call(this, r, sc, cam, geo, mat, grp); }; };
  all.forEach((im) => { im.frustumCulled = false; capture(im); if (jit.length) im.setColorAt(0, new THREE.Color(1, 1, 1)); });
  const put = (list, idx, i) => list.forEach((im, k) => { im.setMatrixAt(idx, mats[i]); if (cols[k]) im.setColorAt(idx, cols[k][i]); });
  const update = (p, inView) => {
    const counts = levels.map(() => 0);
    for (let i=0; i<P.length; i++) {
      if (inView && !inView(P[i])) continue;
      const distance = P[i].distanceToSquared(p);
      let level = 0;
      while (level < cuts.length && distance >= d2[i][level]) level++;
      put(levels[level], counts[level]++, i);
    }
    levels.forEach((list, k) => list.forEach(im => {
      im.count = counts[k];
      im.visible = im.count > 0 && !im.userData.dormant;
    }));
    all.forEach((im) => { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
  };
  // Avoid submitting every high-detail template before the camera is captured.
  update(new THREE.Vector3(0, 1000, 0));
  LODS.push(update);
  const release = () => {
    const i = LODS.indexOf(update);
    if (i >= 0) LODS.splice(i, 1);
    for (const mesh of all) mesh.removeEventListener('dispose', release);
  };
  for (const mesh of all) mesh.addEventListener('dispose', release);
}

// ---------------------------------------------------------------- cluster textures
// Canvas → RGBA DataTexture with the colour of transparent texels bled from the opaque ones, so
// mip-mapped (alpha-to-coverage) edges don't pick up a dark fringe.
function bledTexture(canvas, { srgb = true, repeat = false, cutoff = 0.3, smooth = false } = {}) {
  const w = canvas.width, h = canvas.height, src = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  // Multi-source flood from solid pixels. Propagate RGB only, never coverage.
  const d = new Uint8Array(src.length), queue = new Int32Array(w * h), seen = new Uint8Array(w * h);
  let tail = 0;
  for (let y = 0; y < h; y++) {
    const row = (h - 1 - y) * w * 4;
    d.set(src.subarray(row, row + w * 4), y * w * 4);
  }
  for (let i = 0; i < seen.length; i++) if (d[i * 4 + 3] >= 128) {
    seen[i] = 1;
    queue[tail++] = i;
  }
  for (let head = 0; head < tail; head++) {
    const i = queue[head], x = i % w;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const j = i + dy * w + dx;
      if (x + dx < 0 || x + dx >= w || j < 0 || j >= seen.length || seen[j]) continue;
      seen[j] = 1;
      queue[tail++] = j;
      for (let k = 0; k < 3; k++) d[4*j+k] = d[4*i+k];
    }
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.mipmaps = coverageMips(d, w, h, cutoff, smooth);
  t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
// Mip chain whose alpha is rescaled per level so the share of texels passing the alpha cut stays
// what it is at full resolution: distant foliage keeps its density instead of dissolving into
// sparkles (colour is alpha-weighted so leaves don't pick up the transparent texels' colour).
function coverageMips(d0, w0, h0, cutoff, smooth) {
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
    // Petals need continuous edge coverage. Quantile remapping turns
    // individual flowers into opaque boxes in the last few mip levels.
    if (smooth) {
      levels.push({ data: o, width: nw, height: nh });
      d = o; w = nw; h = nh;
      continue;
    }
    // Downsample the raw image, never the level corrected for display.
    // Select the mip0 coverage quantile in byte space. Keep passing texels
    // safely above the test after bilinear filtering and MSAA smoothing.
    const hist = new Uint32Array(256), pixels = nw * nh;
    for (let i = 3; i < o.length; i += 4) hist[o[i]]++;
    const wanted = Math.round(target * pixels);
    let pivot = 255, above = 0;
    while (pivot > 1 && above + hist[pivot] < wanted) above += hist[pivot--];
    const display = o.slice();
    // At 1x1 no binary mask can represent a sparse spray. Keep its raw
    // coverage for the trilinear transition instead of promoting a square.
    if (pixels === 1 && target < 0.5) {
      levels.push({ data: o, width: nw, height: nh });
      break;
    }
    let ties = wanted - above;
    for (let i = 3; i < o.length; i += 4) {
      const alpha = o[i];
      const pass = alpha > pivot || (alpha === pivot && ties > 0);
      if (alpha === pivot && pass) ties--;
      display[i] = pass ? Math.min(255, 184 + alpha - pivot) : Math.round(alpha * cut * 0.65 / pivot);
    }
    levels.push({ data: display, width: nw, height: nh });
    d = o; w = nw; h = nh;
  }
  return levels;
}
const R = (a, b) => a + Math.random() * (b - a);

// One leaf: a pointed ellipse with a lighter half and a pale midrib (grey values; tinted later).
function drawLeaf(g, len, wid, v0, curl = 0, fine = false) {
  g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(wid, len * 0.25, wid * 0.8 + curl, len * 0.7, curl, len);
  g.bezierCurveTo(-wid * 0.8 + curl, len * 0.7, -wid, len * 0.25, 0, 0);
  if (fine) {
    const fold = g.createLinearGradient(-wid,0,wid,len*0.28);
    for (const [at,k] of [[0,0.72],[0.47,0.95],[0.53,1.06],[1,0.85]]) {
      const v = Math.round(v0*k);
      fold.addColorStop(at,`rgb(${v},${v},${v})`);
    }
    g.fillStyle = fold;
  } else g.fillStyle = `rgb(${v0},${v0},${v0})`;
  g.fill();
  g.save(); g.clip();
  g.fillStyle = `rgba(255,255,255,${R(0.04, 0.12)})`; g.fillRect(0, 0, wid * 1.2, len);
  g.restore();
  g.strokeStyle = `rgba(${v0 > 200 ? 0 : 255},${v0 > 200 ? 0 : 255},${v0 > 200 ? 0 : 255},${R(0.08, 0.16)})`; g.lineWidth = Math.max(0.6, wid * 0.1);
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(curl * 0.3, len * 0.5, curl, len * 0.92); g.stroke();
}

// Broadleaf cluster: twigs with ovate leaves, denser toward the middle, irregular silhouette.
const LEAF_TEX = {};
// Overlapping shoots for the distant atlas.
function leafSpray(g, palm=false, fine=false) {
  const twig = (x,y,u,v,w) => {
    g.strokeStyle = '#a59779'; g.lineWidth = w;
    g.beginPath(); g.moveTo(x,y); g.lineTo(u,v); g.stroke();
  };
  twig(243,499,269,69,5);
  for (let i=0;i<(fine ? 10 : 6);i++) {
    const sign = i%2 ? 1 : -1, y = 436-i*(fine ? 37 : 55), x = 243+(499-y)*0.06;
    const dx = sign*R(135,177)*(1-i*(fine ? 0.023 : 0.045)), dy = -R(64,99);
    twig(x,y,x+dx,y+dy,3);
    for (let j=0;j<(fine ? 10 : 6);j++) {
      const f = fine ? 0.07+j*0.103 : 0.15+j*0.15, len = fine ? R(48,60) : R(79,108);
      g.save(); g.translate(x+dx*f,y+dy*f);
      g.rotate(Math.PI+sign*((j%2 ? 1.83 : 0.34)+R(-0.27,0.27)));
      drawLeaf(g,len,len*(palm ? 0.43 : 0.36),Math.floor(fine ? R(213,240) : R(206,247)),R(-8,8),fine);
      g.restore();
    }
  }
}

// A twig occupies one card. The lighter reverse faces are interleaved
// within the spray so flipping a card cannot flash the entire cluster white.
function drawTwig(g, kind) {
  const palm = kind === 'palm', paired = kind === 'huai';
  const xAt = y => 234 + (493-y)*0.105;
  const line = (x,y,u,v,w) => {
    g.strokeStyle = '#aa9871'; g.lineWidth = w;
    g.beginPath(); g.moveTo(x,y); g.lineTo(u,v); g.stroke();
  };
  line(234,493,xAt(palm ? 158 : 96),palm ? 158 : 96,5);
  const count = palm ? 5 : paired ? 18 : 16;
  for (let i=0; i<count; i++) {
    const side = i%2 ? 1 : -1;
    const y = palm ? 440-i*70 : paired ? 454-44*Math.floor(i/2) : 455-i*23;
    const reach = palm ? (i===4 ? 0 : R(54,88)) : paired ? R(5,12) : R(32,125);
    const x = xAt(y)+side*reach, tip = y-reach*0.37;
    line(xAt(y),y,x,tip, palm ? 4 : 2.5);
    g.save(); g.translate(x,tip);
    g.rotate(Math.PI + (palm && i===4 ? 0 : side*R(1.02,1.46)));
    const len = palm ? R(138,162) : paired ? R(58,73) : R(59,70);
    const back = (i+Math.floor(i/2))%2, v = R(198,242)*(1+0.08*back);
    // The mask multiplies the olive vertex colour. Reduce its chroma around
    // green in sRGB, using the red/green and blue/green ratios of the pigment.
    const hue = R(-6,6);
    const channel = (ratio, offset) => (v+offset)*(1-0.10*back)+v*0.10*back/ratio;
    g.fillStyle = `rgb(${channel(0.83,hue)},${v},${channel(0.64,-hue)})`;
    g.beginPath(); g.moveTo(0,0);
    if (palm) {
      for (const [a,b] of [[-.46,.22],[-.29,.33],[-.51,.68],[-.18,.59],[0,1],
          [.17,.61],[.5,.72],[.29,.33],[.45,.21]]) g.lineTo(a*len,b*len);
    } else {
      const w = len*(paired ? 0.39 : 0.48);
      g.bezierCurveTo(-w,len*.15,-w,len*.72,0,len);
      g.bezierCurveTo(w,len*.69,w,len*.13,0,0);
    }
    g.closePath(); g.fill();
    g.clip();
    g.fillStyle='rgba(65,62,34,0.09)'; g.fillRect(-len,0,len,len);
    line(0,0,0,len*.86,1.5);
    if (palm) for (const side of [-1,1]) line(0,0,side*len*.46,len*.64,1.6);
    g.restore();
  }
}

function broadleafTexture(kind='leaf', bundled=false) {
  const species = ['huai','palm','cluster','shrub'].includes(kind) ? kind : 'leaf';
  const key = bundled ? species+'-bundle' : species;
  if (LEAF_TEX[key]) return LEAF_TEX[key];
  const proxy = key === 'cluster' || key === 'shrub';
  const c = document.createElement('canvas'); c.width = c.height = proxy || bundled ? 1024 : 512;
  const g = c.getContext('2d');
  if (bundled) {
    // Bake several twigs at the same physical leaf size as the outer layer.
    // Stagger the shoot ends to avoid a hard boundary at the card edges.
    const count = species === 'palm' ? 13 : 26;
    for (let i=0; i<count; i++) {
      const a = i*2.39996, r = Math.sqrt(i/count)*R(300,410);
      const scale = R(0.83,0.97);
      g.save(); g.translate(512+r*Math.cos(a),512+r*Math.sin(a));
      g.rotate(a+R(0.6,2.6)); g.scale(scale,scale); g.translate(-256,-256);
      drawTwig(g,species); g.restore();
    }
  } else if (proxy) {
    g.scale(2,2);
    // Bake overlapping sprays into the distant proxy. Stagger the outer
    // shoots independently so the silhouette never follows a circular mask.
    const small = key === 'shrub';
    for (let i=0;i<(small ? 10 : 32);i++) {
      const a = i*2.39996, r = Math.sqrt(i/(small ? 10 : 32))*R(155,218);
      const scale = small ? R(0.36,0.46) : R(0.164,0.196);
      // Offset two shoulders from the long shoot, leaving notches in the proxy.
      const dx = small ? r*Math.cos(a) : 0.71*r*Math.cos(a)+[56,-57,-21][i%3];
      const dy = small ? r*Math.sin(a) : 0.65*r*Math.sin(a)+[-30,-42,48][i%3];
      g.save(); g.translate(256+dx,256+dy);
      g.rotate(a+R(0.7,2.4)); g.scale(scale,scale); g.translate(-256,-256);
      leafSpray(g); g.restore();
    }
  } else {
    drawTwig(g,key);
  }
  return LEAF_TEX[key] = bledTexture(c,{smooth:proxy || bundled, cutoff:0.35});
}

// Blossom cluster: small five-petal flowers in loose bunches on bare twigs.
// Plum has its own flower texture in plum.js.
//   apricot 杏 — white petals flushed pink at the base, red calyx, deep pink-red buds (粉白带红晕)
//   peach 桃 — pink petals, darker centre;  haitang 西府海棠 — rose-pink outside, paler inside, many red buds;
//   pear 梨 — white with dark anthers.
const BLOSSOM_PAL = {
  apricot: { petal: [[252, 230, 230], [246, 212, 216], [255, 240, 238], [240, 196, 204]], blush: 'rgba(214,96,112,0.75)', eye: 'rgba(150,40,45,0.85)', bud: [[214, 92, 104], [226, 128, 138]] },
  peach: { petal: [[244, 176, 198], [236, 152, 184], [250, 200, 218]], blush: 'rgba(205,90,120,0.5)', eye: 'rgba(160,50,70,0.8)', bud: [[214, 100, 130]] },
  haitang: { petal: [[218, 143, 164], [207, 116, 147], [231, 177, 187]], blush: 'rgba(196,60,100,0.55)', eye: 'rgba(214,180,120,0.8)', bud: [[192, 80, 106], [181, 65, 89]] },
  pear: { petal: [[250, 250, 246], [242, 244, 238]], blush: 'rgba(200,210,180,0.35)', eye: 'rgba(90,50,60,0.9)', bud: [[236, 238, 226]] },
};
const BLOSSOM_LEAF = { haitang: [109, 122, 74], pear: [124, 146, 84], peach: [110, 136, 80], apricot: [127, 145, 77] };
function blossomTexture(kind) {
  if (kind === 'plum') return (LEAF_TEX['b-plum'] ||= bledTexture(plumBlossoms(), { smooth: true }));
  if (LEAF_TEX['b-' + kind]) return LEAF_TEX['b-' + kind];
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.scale(2, 2);
  const pal = BLOSSOM_PAL[kind], lf = BLOSSOM_LEAF[kind];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rgb = ([r, gg, b], f = 1) => `rgb(${Math.min(255, r * f) | 0},${Math.min(255, gg * f) | 0},${Math.min(255, b * f) | 0})`;
  const bunches = [[128, 128, 31], [62, 162, 32], [174, 80, 34], [99, 54, 26], [193, 176, 25]];
  g.strokeStyle = '#624432'; g.lineWidth = 2.6;
  for (const [bx, by] of bunches) {
    g.beginPath(); g.moveTo(116, 226); g.quadraticCurveTo(129, 147, bx, by); g.stroke();
  }
  for (const [bx, by, br] of bunches) {
    // leaves under the flowers
    if (by > 100 || kind === 'haitang') {
      const a = R(0, 6.28), L0 = R(32, 43);
      g.save(); g.translate(bx + Math.cos(a) * br * 0.55, by + Math.sin(a) * br * 0.55); g.rotate(a - Math.PI / 2);
      g.fillStyle = rgb(lf, R(0.85, 1.15));
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L0 * 0.32, L0 * 0.3, L0 * 0.22, L0 * 0.8, 0, L0); g.bezierCurveTo(-L0 * 0.22, L0 * 0.8, -L0 * 0.32, L0 * 0.3, 0, 0); g.fill();
      g.restore();
    }
    const nf = kind === 'haitang' ? 4 : 3, start = R(0, 6.28);
    for (let k = 0; k < nf; k++) {
      const a = start + k * (2 * Math.PI / nf), d = br * R(0.66, 0.85);
      const px = bx + Math.cos(a) * d, py = by + Math.sin(a) * d, dd = d / br;
      const fr = R(20, 25) * (1 - 0.1 * dd);
      const bud = k === 0 && (kind === 'haitang' || by < 100);
      g.save(); g.translate(px, py); g.rotate(R(0, 6.28));
      if (bud) {
        const budRadius = kind === 'haitang' ? fr * 1.28 : fr;
        g.fillStyle = rgb(pick(pal.bud), R(0.9, 1.05)); g.beginPath(); g.ellipse(0, 0, budRadius * 0.49, budRadius * 0.62, 0, 0, 7); g.fill();
      } else {
        const col = pick(pal.petal);
        if (kind === 'haitang') {
          const petal = g.createRadialGradient(0, 0, 0, 0, 0, fr * 1.08);
          petal.addColorStop(0, '#ad405c');
          petal.addColorStop(0.83, rgb(col));
          petal.addColorStop(1, 'rgba(239,195,201,0.36)');
          g.fillStyle = petal;
        } else g.fillStyle = rgb(col, R(0.95, 1.03));
        for (let q = 0; q < 5; q++) { g.rotate(1.2566); g.beginPath(); g.ellipse(0, fr * 0.56, fr * (kind === 'haitang' ? 0.415 : 0.32), fr * 0.51, 0, 0, 7); g.fill(); }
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
  return (LEAF_TEX['b-' + kind] = bledTexture(c, { smooth: true }));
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
      const hue = R(87, 108), sat = R(24, 36), lit = R(21, 31) + 3 * t;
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
      g.strokeStyle = `hsla(${hue},36%,${lit + 27}%,0.72)`; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(0, 2); g.quadraticCurveTo(curl * 0.3, len * 0.5, curl, len * 0.95); g.stroke();
      g.restore();
    }
  }
  return (BAMBOO_TEX = bledTexture(c, { cutoff: 0.5 }));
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
    const powder = sstep(0.952, 0.965, v) * (1 - sstep(0.965, 0.99, v)) * (0.65 + 0.35 * Math.random());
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
// Compact crop heads only. Tree crowns use cutout sprays throughout.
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
function barkTint(g, color, gain = 0.96) {
  const c = new THREE.Color(color).multiplyScalar(gain), m = new THREE.Color('#4d5236'), P = g.attributes.position, a = new Float32Array(P.count * 3), t = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i);
    t.copy(c).lerp(m, sstep(0.5, 0, y) * 0.55).multiplyScalar(0.56 + 0.44 * sstep(0, 0.5, y));
    a[i * 3] = t.r; a[i * 3 + 1] = t.g; a[i * 3 + 2] = t.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const forkRadius = (r, count) => 0.72 * r / Math.sqrt(count);
function forkRoot(h, lean, r) {
  const y = h - Math.min(0.46, 0.31+0.32*r);
  return new THREE.Vector3(lean*y*y/h, y, 0);
}
// No cap. Each primary limb starts on the very same open ring as the stem.
function forkStem(h, r, bark, lean, sides, salt, willow = false) {
  const y0 = forkRoot(h, lean, r).y;
  const rings = [[-0.4, r], [0, r], [0.3, 0.9*r]];
  if (sides > 4) rings.push([0.55*h, 0.81*r]);
  rings.push([y0 - Math.min(0.49, 1.35*r), 0.74*r], [y0, 0.62*r]);
  const pts = rings.map(([y]) => new THREE.Vector3(lean * Math.max(y, 0)**2 / h, y, 0));
  const g = tubeAlong(pts, 0, 0, sides, bark, willow ? 1.06 : 0.96, rings.map(pair => pair[1]));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const center = pts[Math.floor(i / (sides + 1))], dx = p.getX(i) - center.x, z = p.getZ(i);
    const a = Math.atan2(z, dx), y = center.y;
    const bump = 1 + 0.03 * Math.sin(3*a + salt) * sstep(0.3, 0, y);
    p.setXYZ(i, center.x + dx*bump, p.getY(i), z*bump);
  }
  smoothBark(g, sides);
  return g;
}

function smoothBark(g, sides) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  // Equal weights on both sides of the duplicated wrap vertex.
  for (let i = 0; i < p.count; i += sides+1) {
    const v = new THREE.Vector3().fromBufferAttribute(n,i)
      .add(new THREE.Vector3().fromBufferAttribute(n,i+sides)).normalize();
    for (const j of [i,i+sides]) n.setXYZ(j,v.x,v.y,v.z);
  }
}

// Matching positions and normals also match the world-space triplanar bark
// weights. The tubes overlap until their axes spread beyond the crotch.
function forkLimb(stem, sides, root, path, radius, widths, bark, gain) {
  const collar = root.clone().lerp(path[0], Math.min(0.58, 0.31/root.distanceTo(path[0])));
  // Keep the inside of a low, lateral bend above the shared ring.
  collar.y = Math.max(collar.y, root.y + Math.min(0.24, 0.65*(path[0].y-root.y)));
  const g = path.length === 1
    ? tubeAlong([root, path[0]], radius, widths[0], sides, bark, gain, null, stem)
    : tubeAlong([root, collar, ...path], 0, 0, sides, bark, gain,
      [radius, 1.21*radius, ...widths], stem);
  const offset = stem.attributes.position.count - sides - 1;
  for (let j=0; j<=sides; j++) g.attributes.position.copyAt(j,stem.attributes.position,offset+j);
  smoothBark(g, sides);
  for (const key of ['normal','color']) {
    const attr = g.attributes[key], source = stem.attributes[key];
    for (let j=0; j<=sides; j++) attr.copyAt(j,source,offset+j);
  }
  const v = stem.attributes.uv.getY(offset);
  for (let j=0; j<g.attributes.uv.count; j++) g.attributes.uv.setY(j,v+g.attributes.uv.getY(j));
  return g;
}
// Each lobe has a sparse inner layer and a broken, denser outer shell.
// Physical twig size is independent of crown radius in the walking LOD.
// A branch tip carries a cup of sprays. At distance each plane represents
// a whole spray group, using a dense silhouette instead of individual twigs.
function cards(r, color, x, y, z, sy, n, far=false, shrub=false, crown=false, centerY=y, profile=1, shoots=null, crownRadius=r, tier=null) {
  const pos=[], normal=[], uv=[], tint=[], index=[], shadow=[];
  const base = new THREE.Color(color), up = new THREE.Vector3(0,1,0);
  if (crown) base.lerp(new THREE.Color(0.086,0.128,0.050),0.84);
  const groups = far || tier ? n : Math.max(1,Math.round(n/7));
  const phase = rnd()*6.28;
  const branch = Math.atan2(z,x);
  const forward = new THREE.Vector3(Math.cos(branch),0,Math.sin(branch));
  const lateral = new THREE.Vector3(-forward.z,0,forward.x);
  for (let j=0; j<groups; j++) {
    const u = 2*(j+rnd())/groups-1, a = phase+j*2.39996+0.34*rnd();
    const d = Math.sqrt(1-u*u);
    const axis = new THREE.Vector3(d*Math.cos(a),u,d*Math.sin(a));
    const reach = far ? 0.57+0.27*rnd()
      : tier ? (tier === 'mid' ? 0.26 : 0.51)+0.44*rnd()
      : (j%6===2 ? 0.32 : 0.52+0.39*rnd()) + 0.07*Math.sin(a*3+y);
    const anchor = axis.clone().multiplyScalar(r*reach);
    // Stagger three overlapping shelves along the fork. The outer spur
    // is narrower and higher than the two shoulders.
    if (crown) {
      const spur = j%3, side = [0,-0.36,0.31][spur];
      const spread = [0.83,0.66,0.49][spur];
      const run = [0.31,-0.28,-0.12][spur] + reach*spread*axis.x;
      anchor.copy(forward).multiplyScalar(run*r*profile)
        .addScaledVector(lateral,r*(side+axis.z*reach*spread));
      anchor.y = r*(u*reach*0.62/profile + run*0.21 + 0.13*Math.sin(phase+spur*2.4));
    }
    if (shoots && j === Math.floor((shoots.length+0.5)*groups/6))
      shoots.push(new THREE.Vector3(x+anchor.x,y+anchor.y*sy,z+anchor.z));
    const count = far || tier ? 1 : 5+Math.floor(5*rnd());
    const hue = 0.12*rnd()-0.06;
    for (let i=0; i<count; i++) {
      const theta = (tier ? phase+j*1.71 : a)+6.283*i/count, pitch = -0.21+1.16*rnd();
      const out = new THREE.Vector3(Math.cos(theta),pitch,Math.sin(theta)).addScaledVector(axis,0.62).normalize();
      const face = far ? axis.clone() : out.clone().lerp(up,0.22).normalize();
      if (far && crown) { face.y *= 0.58; face.normalize(); }
      const radial = Math.hypot(x+anchor.x,y+anchor.y*sy-centerY,z+anchor.z)/crownRadius;
      const fringe = crown && !far && radial >= 0.8;
      if (fringe) face.lerp(new THREE.Vector3(x+anchor.x,axis.y,z+anchor.z).normalize(),
        0.36+0.22*Math.sin(theta*13+phase)).normalize();
      const right = new THREE.Vector3().crossVectors(face,up).normalize();
      const along = new THREE.Vector3().crossVectors(right,face);
      const span = far ? r*((tier ? 1.37 : 1.12)+0.31*rnd())
        : shrub ? Math.min(0.61,r*1.1)
        : (tier === 'mid' ? 1.12+0.22*rnd() : 0.49+0.06*rnd())*(fringe ? 0.6 : 1);
      const tip = anchor.clone().addScaledVector(out,far ? 0 : span*(0.31+0.14*Math.sin(theta*3+phase)));
      const light = out.clone().lerp(axis,far ? 0.84 : 0.32).normalize();
      const first = pos.length/3;
      for (const [s,t] of [[0,0],[1,0],[1,1],[0,1]]) {
        const p = tip.clone().addScaledVector(right,(s-0.5)*span).addScaledVector(along,(t-0.5)*span);
        const py = y+tip.y*sy+(p.y-tip.y)*(far ? sy*0.74/profile : 1);
        pos.push(x+p.x,py,z+p.z);
        uv.push(s,t);
        const dir = light.clone().addScaledVector(p.clone().sub(anchor),0.55).normalize();
        if (crown) {
          const whole = new THREE.Vector3(x+p.x,py-centerY+0.38*r,z+p.z).normalize();
          dir.set(p.x,py-y+0.18*r,p.z).normalize().lerp(whole,0.5).normalize();
          dir.applyAxisAngle(right,Math.sin(theta*17.1+j*3.7+phase)*Math.PI/12);
        }
        normal.push(dir.x,dir.y,dir.z);
        const depth = 1-THREE.MathUtils.clamp((0.72*tip.length()+0.28*p.length())/r,0,1);
        if (crown) {
          const distance = Math.hypot(x+p.x,py-centerY,z+p.z)/crownRadius;
          const exposed = THREE.MathUtils.clamp(distance*(1+0.23*dir.y),0,1);
          shadow.push((0.35+0.65*exposed)*(dir.y<0 || py<centerY-0.35*crownRadius ? 0.7 : 1));
        }
        const v = (0.94+0.12*rnd())*(shrub ? 1-0.48*Math.max(depth,sstep(0,0.7,(y-py)/r)) : 1);
        tint.push(base.r*v*(1+hue),base.g*v,base.b*v*(1-hue));
      }
      index.push(first,first+1,first+2,first,first+2,first+3);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [key,data,size] of [['position',pos,3],['normal',normal,3],['uv',uv,2],['color',tint,3]]) {
    g.setAttribute(key,new THREE.Float32BufferAttribute(data,size));
  }
  if (crown) g.setAttribute('aCrownAO',new THREE.Float32BufferAttribute(shadow,1));
  return g.setIndex(index);
}

const SPEC = {
  fern: { t: [0.11,0.022], lobes: [[0.75,'#566738',0,0.28,0,0.48]], tex:'leaf', n:24, shrub:true },
  privet: { t: [0.22,0.035], lobes: [[0.79,'#44572e',0,0.67,0,0.84],[0.53,'#526338',0.58,0.43,0]], tex:'leaf', n:22, shrub:true },
  bramble: { t: [0.16,0.03], lobes: [[0.68,'#526139',-0.31,0.49,0],[0.6,'#66713e',0.43,0.48,0.19]], tex:'leaf', n:20, shrub:true },
  // flowering shrubs as leaf + blossom clusters (蔷薇/宝相, 牡丹, 芍药, 荼蘼, 木香)
  rose: { t: [0.3, 0.03, '#4a3a26'], lobes: [[0.55, '#3d5030', 0, 0.55, 0, 0.8], [0.3, '#b8384a', 0.22, 0.85, 0.12, 0.7], [0.28, '#e08a9c', -0.22, 0.8, -0.15, 0.7]], tex: 'blossom', n: 16, shrub: true },
  peony: { t: [0.25, 0.03, '#4a3a26'], lobes: [[0.5, '#405431', 0, 0.45, 0, 0.75], [0.26, '#c45a7c', 0.05, 0.8, 0, 0.6], [0.2, '#eab0c2', -0.2, 0.72, 0.15, 0.6]], tex: 'blossom', n: 14, shrub: true },
  shaoyao: { t: [0.2, 0.02, '#4a3a26'], lobes: [[0.42, '#3d5030', 0, 0.38, 0, 0.75], [0.22, '#e597ab', 0, 0.68, 0, 0.6]], tex: 'blossom', n: 12, shrub: true },
  tumi: { t: [0.05, 0.02, '#4a3a26'], lobes: [[0.45, '#3d5030', 0, 0.1, 0, 0.5], [0.35, '#f2efe6', 0.1, 0.2, 0.1, 0.5]], tex: 'blossom', n: 14, shrub: true },
  muxiang: { t: [0.05, 0.02, '#4a3a26'], lobes: [[0.45, '#3d5030', 0, 0.1, 0, 0.5], [0.35, '#eee2b0', 0.1, 0.2, 0.1, 0.5]], tex: 'blossom', n: 14, shrub: true },
  // 蘅芜苑异草: trailing leafy masses with 实若丹砂 berries and 花如金桂 clusters (cards, not balls)
  vines: { t: [0.05, 0.02, '#3d4a2a'], lobes: [[0.75, '#3d5030', 0, 0.35, 0, 0.55], [0.55, '#3d5030', 0.45, 0.25, 0.2, 0.5], [0.22, '#a8382f', -0.3, 0.45, 0.25, 0.6], [0.2, '#c9a743', 0.25, 0.5, -0.3, 0.6]], tex: 'leaf', n: 26, shrub: true },
  // flowering trees: green leaf crown with pale blossom sprays mixed through it
  // 花期: the blossom cards carry their own colour (white/pink petals, red calyx and buds); fl.c only tints.
  pear: { t: [2.6, 0.22], lobes: [[1.8, '#455735', 0, 3.6, 0], [1.4, '#425636', 1, 3.1, 0.6], [1.3, '#3d5030', -0.9, 3.3, -0.5]], tex: 'small', fl: { c: '#f6f4ee', kind: 'pear' } },
  haitang: {
    t: [2.65, 0.27, '#bba89b', 0.11], lobes: [
      [2.25, '#425636', 0.08, 4.94, -0.15, 0.52],
      [1.82, '#405431', 1.68, 4.18, -0.87, 0.52],
      [1.71, '#455735', -1.64, 4.12, -0.98, 0.48],
      [1.93, '#455735', -0.24, 4.25, 1.61, 0.5],
    ], tex: 'leaf', fl: { c: '#ede6e5', kind: 'haitang' },
  },
  peach: { t: [1.64, 0.2], lobes: [[1.6, '#405431', 0, 3.52, 0, 0.8], [1.2, '#3d5030', 0.9, 3.04, 0.4, 0.78], [1.1, '#3d5030', -0.8, 3.14, -0.3, 0.8]], tex: 'small', fl: { c: '#ffffff', kind: 'peach' } },
  apricot: { t: [2.2, 0.2], lobes: [[1.8, '#405431', 0, 3.0, 0], [1.4, '#3d5030', 1, 2.7, 0.5], [1.3, '#405431', -0.9, 2.8, -0.5]], tex: 'small', fl: { c: '#fff4f4', kind: 'apricot' } },
  plum: { fl: { kind: 'plum' } },
  // 成荫: broad, full crowns; layered foliage around the forks
  pine: { t: [2.85, 0.32, '#c4ae9c', 0.05], lobes: [[2.9, '#2f4c32', 0.4, 5.6, 0, 0.5], [2.5, '#36553a', -1.5, 4.6, 0.6, 0.5], [2.2, '#2a4630', 1.5, 6.6, -0.5, 0.5], [1.8, '#31503a', -0.2, 7.5, 0.2, 0.5], [2.2, '#2d4a33', 0.9, 4.2, 1.2, 0.45]], tex: 'needle', n: 40 },
  huai: { t: [6.6, 0.51, '#b9ae9c', 0.08], tex: 'huai', lobes: [
    [2.25, '#405434', 0.3, 13.6, -0.4, 1], [2.1, '#435632', 3.1, 11, 0.7, 0.86],
    [2.25, '#394e2f', -2.7, 10, 1.7, 0.82], [1.9, '#415432', -1.8, 11.8, -2.8, 0.94],
    [1.75, '#3d512f', 1.4, 9.1, -3.1, 0.72], [1.65, '#455833', 0.9, 11.9, 3.2, 0.83],
  ] },
  yu: { t: [5.7, 0.47, '#ada59b', -0.07], tex: 'leaf', lobes: [
    [2.1, '#405235', -0.8, 13.5, 0.5, 1.13], [2.2, '#3a5031', 2.6, 11.6, -1.4, 1.1],
    [1.85, '#415637', -3.2, 10.2, -0.9, 1.18], [2.05, '#3d5333', 1.5, 9.8, 2.9, 1],
    [1.65, '#435634', -0.8, 9.3, -3.1, 1.07],
  ] },
  wutong: { t: [3.15, 0.35, '#d2d8c0'], tex: 'palm', lobes: [
    [2.1, '#455935', 0, 8.75, 0, 0.92], [1.9, '#435634', 2.6, 7.4, 1, 0.87],
    [2, '#3b5031', -2.3, 6.7, 0.4, 0.92], [1.75, '#425635', 0.4, 6.3, -2.65, 0.87],
  ] },
  mulberry: { t: [2.4, 0.22], lobes: [[1.9, '#3d5030', 0, 3.4, 0], [1.4, '#3d5030', 1.0, 3.0, 0.5]], tex: 'leaf' },
  osmanthus: { t: [1.6, 0.2], lobes: [[2.0, '#3d5030', 0, 2.8, 0, 1.1], [1.0, '#3d5030', 0.8, 3.2, 0.6, 0.6]], tex: 'small' },
  generic: { t: [2.72, 0.31, '#cfc6b8', 0.06], tex: 'leaf', lobes: [
    [1.95, '#405331', 0.5, 8.85, -0.6, 0.92], [1.8, '#3e5031', 2.05, 6.7, 1.4, 0.82],
    [1.9, '#415432', -2, 7.25, -0.95, 0.9], [1.55, '#394e30', -1.2, 6, 1.9, 0.85],
  ] },
  // 墙外树带 (≥ 20 m beyond the wall)
  outer: { t: [3.4, 0.3], lobes: [[3.4, '#3d5030', 0, 4.8, 0, 0.85], [2.8, '#3d5030', 2.0, 4.1, 1.0, 0.85], [2.7, '#3d5030', -1.9, 4.3, -1.1, 0.85]], tex: 'leaf', n: 18 },
  outerPine: { t: [4.8, 0.32, '#c4ae9c', 0.05], lobes: [[3.0, '#2f4c32', 0.4, 6.0, 0, 0.55], [2.6, '#36553a', -1.5, 5.0, 0.6, 0.55], [2.0, '#2a4630', 1.2, 7.4, -0.4, 0.55]], tex: 'needle', n: 16 },
};
// High forks in the narrow court behind the palace keep lateral limbs
// above the rear eave. Normalise the spread in treeTemplate like other 槐.
SPEC.courtHuai = {
  t: [11.65, 0.48, '#b9ae9c', 0.012], tex: 'huai',
  lobes: [
    [2.15, '#435632', 0.15, 14.72, -0.3, 0.64],
    [2.02, '#405434', 2.74, 13.98, 0.8, 0.56],
    [1.94, '#394e2f', -2.65, 13.82, 1.15, 0.54],
    [1.85, '#415432', -1.65, 14.21, -2.5, 0.59],
    [1.79, '#3d512f', 1.72, 13.96, -2.26, 0.57],
    [1.72, '#455833', -0.25, 13.93, 2.67, 0.56],
  ],
};
WIND.courtHuai = WIND.huai;

const BARK = { willow: 'nature/bark_willow' }; // everything else: nature/bark_brown_02

// A single continuous stem through the crotch. Share the leader’s first ring
// and normals with the stem, using one world-space bark projection.
function blossomStem(sp, bark, far, salt, leader, radius, mid) {
  const [h, r, , lean = 0] = sp.t;
  const pts = [], radii = [];
  const sides = mid ? 4 : far ? 5 : 10;
  const taper = [[-0.4, 1.17], [0, 1.10], [0.36, 0.94], [0.55 * h, 0.89]];
  for (const t of [0, 0.2, 0.4, 0.6, 0.8])
    taper.push([h - 0.6 + t * 0.6, THREE.MathUtils.lerp(0.86, radius / r, sstep(0, 1, t))]);
  for (const [y, width] of taper) {
    pts.push(new THREE.Vector3(lean * Math.max(0, y) ** 2 / h, y, 0));
    radii.push(r * width);
  }
  const rings = pts.length;
  leader.forEach((p, i) => {
    pts.push(p);
    radii.push(radius + (0.007 - radius) * i / (leader.length - 1));
  });
  const stem = tubeAlong(pts, 0, 0, sides, bark, 0.96, radii);
  const p = stem.attributes.position;
  if (!far) {
    for (let i = 0; i < rings * (sides + 1); i++) {
      const center = pts[Math.floor(i / (sides + 1))], dx = p.getX(i) - center.x, z = p.getZ(i);
      const bump = 1 + 0.05 * sstep(0.36, 0, center.y) * Math.sin(3 * Math.atan2(z, dx) + salt);
      p.setXYZ(i, center.x + dx * bump, p.getY(i), z * bump);
    }
    stem.computeVertexNormals();
  }
  return stem;
}

// Four spans with a wandering lateral bend and a drooping terminal span.
// Cap actual arc length, including all deviations from the chord.
function floweringPath(start, end, phase, limit = Infinity) {
  const delta = end.clone().sub(start), length = delta.length();
  const side = new THREE.Vector3(Math.cos(phase), 0, Math.sin(phase));
  const path = [start];
  let arc = 0;
  for (let j = 1; j <= 4; j++) {
    const t = j / 4, p = start.clone().addScaledVector(delta, t);
    p.addScaledVector(side, length * Math.sin(Math.PI * t) * (0.09 + 0.065 * Math.sin(phase + j * 2)));
    p.y += length * (0.17 + 0.04 * Math.cos(phase)) * (t - t ** 4);
    arc += p.distanceTo(path[j - 1]);
    path.push(p);
  }
  if (arc > limit) for (const p of path.slice(1)) p.lerp(start, 1 - limit / arc);
  return path;
}

function blossomClusters(lobe, sp, nCards, cardS, wood, root, tip, far, bark, stemSalt, mid) {
  const [lr, , x, y, z, sy = 1] = lobe;
  const c = new THREE.Color(sp.fl.c), e = new THREE.Euler(), M4 = new THREE.Matrix4(), out = [];
  const oldCount = Math.max(5, Math.round(nCards / (far ? 8 : 10)));
  const m = far ? 2 : 3, spin = rnd() * 6.28;
  const primary = floweringPath(root, tip, spin, 0.6 * CROWN[sp.fl.kind]);
  const radius = sp.t[1] * 0.66 * 0.41;
  if (!far) {
    // Move only the buried end so the flowering shoots keep their positions.
    const [h, r, , lean = 0] = sp.t;
    if (stemSalt !== null) wood.push(forkStem(h, r, bark, lean, 10, stemSalt));
    primary[0] = forkRoot(h, lean, r);
    const baseR = forkRadius(r, sp.lobes.length);
    wood.push(forkLimb(wood[0], 10, primary[0], primary.slice(1), baseR,
      [radius, radius * 0.69, radius * 0.38, 0.007], bark, 0.96));
  } else wood.push(stemSalt === null ? tubeAlong(primary, 0, 0, mid ? 4 : far ? 3 : 6, bark, 0.96,
    [radius * 1.42, radius, radius * 0.69, radius * 0.38, 0.007])
    : blossomStem(sp, bark, far, stemSalt, primary, radius, mid));
  // Keep subsequent template and LOD random streams stable.
  for (let i = m; i < oldCount; i++) { rnd(); rnd(); }
  for (let i = 0; i < m; i++) {
    const az = spin + i * 2 * Math.PI / m, u = -0.46 + 1.4 * (i + rnd()) / m;
    const cu = Math.sqrt(1 - u * u), rf = 0.83 + rnd() * 0.16;
    const end = new THREE.Vector3(x + Math.cos(az) * cu * rf * lr, y + u * rf * lr * sy, z + Math.sin(az) * cu * rf * lr);
    if (sp === SPEC.haitang && i === 0 && stemSalt === null) end.y -= 0.52;
    const start = primary[2 + i % 2].clone().lerp(primary[3 + i % 2], i === 2 ? 0.68 : 0.08);
    const path = floweringPath(start, end, az + 1.57);
    const twigR = radius * (i === 0 ? 0.36 : 0.24);
    // At distance the two subpixel twigs are carried by the painted stems
    // on the flower cards. Keep their curves for placement, skip the tubes.
    if (!far) wood.push(tubeAlong(path, twigR, 0.0025, 4, bark));
    const k = Math.floor((i + 1) * nCards / m) - Math.floor(i * nCards / m);
    for (let q = 0; q < k; q++) {
      const s = cardS * (0.82 + rnd() * 0.18);
      const g = new THREE.PlaneGeometry(s, s);
      e.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI); g.applyMatrix4(M4.makeRotationFromEuler(e));
      // Several bunches share each twig. Keep their bases on its outer arch.
      const t = 1.35 + 2.65 * (q + rnd() * 0.45) / k, j0 = Math.floor(t);
      const p = path[j0].clone().lerp(path[j0 + 1], t - j0);
      const spread = (far ? 0.20 : 0.16) * (1 + 0.48 * Math.sin(13 * t));
      p.x += spread * Math.sin(q * 2.4 + az);
      p.y += spread * Math.sin(q * 1.35);
      p.z += spread * Math.cos(q * 2.4 + az);
      g.translate(p.x, p.y, p.z);
      const pa = g.attributes.position, na = g.attributes.normal;
      for (let j = 0; j < pa.count; j++) {
        const nx = pa.getX(j) - x, ny = (pa.getY(j) - y) / sy + lr * 0.35, nz = pa.getZ(j) - z, l = Math.hypot(nx, ny, nz) || 1;
        na.setXYZ(j, nx / l, ny / l, nz / l);
      }
      // flowers stay light (dark-shaded pink reads as brown): mild occlusion only
      const top = (end.y - (y - lr * sy)) / (2 * lr * sy), shade = (0.8 + 0.2 * sstep(0.6, 1, rf)) * (0.9 + 0.12 * top);
      const col = new Float32Array(pa.count * 3);
      for (let j = 0; j < col.length; j += 3) { const v = shade * (0.94 + rnd() * 0.1); col[j] = c.r * v; col[j + 1] = c.g * v; col[j + 2] = c.b * v; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.push(g);
    }
  }
  return mergeGeometries(out);
}
function treeTemplate(sp, far = false, mid = false) {
  if (sp === SPEC.plum) return plumTree(tubeAlong);
  const [h, r, bark = '#cfc6b8', lean = 0] = sp.t;
  const wood = [], leaf = [], flower = [], tips = [];
  if (sp.shrub) {
    // small shrubs: no bark texture, everything vertex-coloured as before
    const core = colored(new THREE.CylinderGeometry(r * 0.7, r, h, 5).translate(0, h / 2, 0), bark);
    for (const [lr, col, x, y, z, sy = 1] of sp.lobes) {
      const target = sp.tex === 'blossom' && leaf.length ? flower : leaf;
      target.push(cards(lr, col, x, y, z, sy, sp.n, false, true));
    }
    return { core, leaf: mergeGeometries(leaf),
      flower: flower.length ? mergeGeometries(flower) : null, tex: 'shrub', shrub: true };
  }
  const source = sp.source || sp;
  const stemSalt = sp.fl && !far ? rnd() * 6.28 : 0;
  const limbR = forkRadius(r, sp.lobes.length);
  const broad = !sp.fl && sp.tex !== 'needle' && sp !== SPEC.outer;
  const sides = far ? 4 : mid ? 5 : 8;
  if (!sp.fl) wood.push(forkStem(h, r, bark, lean,
    sides, far ? 0 : rnd() * 10));
  const total = sp.fl ? 300 : 880;
  const crownHeight = Math.max(...sp.lobes.map(([r,,,y,,sy=1]) => y + r*sy))
    - Math.min(...sp.lobes.map(([r,,,y,,sy=1]) => y - r*sy));
  const lobes = sp.fl ? sp.lobes : sp.lobes.map(([lr, col, x, y, z, sy = 1], i) => {
    const lowFork = source === SPEC.generic || source === SPEC.wutong || source === SPEC.pine;
    const lift = (lowFork ? -1.15 : 0) + 0.13 * crownHeight * Math.sin(2.4 * i + 0.55);
    return [lr, col, x * 1.08, Math.max(h + lr * sy * 0.35, y + lift), z * 1.08, sy];
  });
  const paired = [SPEC.huai,SPEC.yu,SPEC.courtHuai].includes(source);
  const profile = source === SPEC.pine ? 1.36 : source === SPEC.yu ? 0.88
    : source === SPEC.wutong ? 1.23 : paired ? 1.14 : 1;
  const centerY = (Math.max(...lobes.map(([r,,,y,,sy=1]) => y+r*sy))
    + Math.min(...lobes.map(([r,,,y,,sy=1]) => y-r*sy))) / 2;
  const crownRadius = Math.max(...lobes.map(([r,,x,y,z]) => Math.hypot(x,y-centerY,z)+r));
  for (const [lr, col, x, y, z, sy = 1] of lobes) {
    // Flowering branches retain their individual launch heights.
    const leader = x === lobes[0][2] && z === lobes[0][4];
    const forkY = h - (leader ? 0 : 0.29 + 0.105 * Math.sin(x * 3.1 + z));
    const forkX = lean * forkY * forkY / h;
    const root = sp.fl ? new THREE.Vector3(forkX, forkY, 0) : forkRoot(h, lean, r);
    const tip = new THREE.Vector3(x * 0.8, y - lr * sy * 0.3, z * 0.8);
    if (!sp.fl) {
      tips.push(tip);
      const elbow = root.clone().lerp(tip, 0.6).add(new THREE.Vector3(-z * 0.1, 0.28, x * 0.1));
      wood.push(forkLimb(wood[0], sides, root, far ? [tip] : [elbow,tip], limbR,
        far ? [limbR*0.55] : [limbR*0.81,limbR*0.55], bark, mid ? 0.62 : 0.96));
    }
    const shoots = !sp.fl && !far && !mid ? [] : null;
    const n = broad ? Math.ceil(74 * lr * lr * sy) : Math.round(total / sp.lobes.length);
    const tier = broad ? (far ? 'far' : mid ? 'mid' : 'near') : null;
    const count = far ? (broad ? 9 : sp.fl ? 10 : 14)
      : broad ? Math.ceil(n*(mid ? 0.24 : 2.1)) : mid ? Math.ceil(n*0.42) : n;
    const sprays = cards(lr,col,x,y,z,sy,count,far,false,true,centerY,profile,shoots,crownRadius,tier);
    // Run the fine twigs into actual spray centres on the new shelves.
    if (shoots) for (const end of shoots) {
      const joint = tip.clone().lerp(end,0.47);
      joint.y -= lr*0.14;
      wood.push(tubeAlong([tip,joint,end],limbR*0.23,0.012,3,bark));
    }
    if (paired) {
      // A second fork fills the inner shoulder at every LOD. Preserve the
      // planting stream so other species keep the same template seeds.
      const saved = seed;
      seed = seed * 48271 % 2147483647;
      leaf.push(cards(lr*0.79,col,x*0.82,y-lr*0.31,z*0.82,sy,count,far,false,true,centerY,profile,null,crownRadius,tier));
      seed = saved;
    }
    if (sp === SPEC.peach) {
      sprays.computeBoundingBox();
      sprays.translate(0, Math.max(0, 1.62 - sprays.boundingBox.min.y), 0);
    }
    leaf.push(sprays);
    if (sp.fl) flower.push(blossomClusters([lr, col, x, y, z, sy], sp,
      far ? 44 : Math.round((mid ? 0.32 : 1) * (94 + 26 * lr * lr)), far || mid ? 0.59 : 0.46, wood, root, tip, far || mid, bark, leader ? stemSalt : null, mid));
  }
  const foliage = mergeGeometries(leaf);
  // Match crown tops across LODs even when a large distant card tips upward.
  const tall = paired;
  const height = source === SPEC.generic || source === SPEC.wutong ? 9.3 : tall ? 16.1 : 0;
  if (height || source === SPEC.pine) {
    foliage.computeBoundingBox();
    const box = foliage.boundingBox;
    const top = height || Math.max(box.max.y,2.35+0.72*Math.max(box.max.x-box.min.x,box.max.z-box.min.z));
    const factor = top / foliage.boundingBox.max.y;
    let widthScale = 1;
    if (tall) {
      const pos = foliage.attributes.position;
      let radius = 0;
      for (let i = 0; i < pos.count; i++) radius = Math.max(radius, Math.hypot(pos.getX(i), pos.getZ(i)));
      widthScale = 5.5 / radius;
    }
    // Keep the crown top and planted footprint. Extend the lower shoulders
    // of flatter crowns, remapping the branches continuously down to the root.
    const size = foliage.boundingBox.getSize(new THREE.Vector3());
    const spread = widthScale*Math.max(size.x,size.z);
    const extent = size.y*factor;
    const target = source === SPEC.courtHuai ? extent : Math.min(top-2.35,THREE.MathUtils.clamp(extent,0.72*spread,spread));
    const base = top-extent;
    const remap = y => y < base ? y*(top-target)/base : top+(y-top)*target/extent;
    foliage.scale(widthScale, factor, widthScale);
    for (const branch of wood) branch.scale(widthScale, factor, widthScale);
    if (extent !== target) for (const part of [foliage,...wood]) {
      const pos = part.attributes.position;
      for (let i=0;i<pos.count;i++) pos.setY(i,remap(pos.getY(i)));
      part.computeBoundingBox();
    }
    for (const tip of tips) tip.set(tip.x * widthScale, remap(tip.y * factor), tip.z * widthScale);
  }
  const stem = mergeGeometries(wood);
  stem.userData.tips = tips;
  return {
    wood: stem, leaf: foliage,
    flower: flower.length ? mergeGeometries(flower) : null, tex: sp.tex,
  };
}
// Apply the world-space limit after crown fitting, including instance scale.
function fitLeafCards(geo, mats) {
  const limit = 0.5499 / Math.max(...mats.map(m => m.getMaxScaleOnAxis()));
  const p = geo.attributes.position, corners = Array.from({length:4},()=>new THREE.Vector3());
  const center = new THREE.Vector3();
  for (let i=0;i<p.count;i+=4) {
    center.setScalar(0);
    corners.forEach((v,k)=>center.add(v.fromBufferAttribute(p,i+k)));
    center.multiplyScalar(0.25);
    const size = Math.max(...corners.map((v,k)=>v.distanceTo(corners[(k+1)%4])));
    if (size>limit) corners.forEach((v,k)=>{
      v.lerp(center,1-limit/size);
      p.setXYZ(i+k,v.x,v.y,v.z);
    });
  }
}
const SPECIES = {
  // vines handled as a SPEC entry below (leaf cards)
  crops: () => mergeGeometries([blob(0.35, '#86a83e', 0, 0.2, 0, 0.8, 1), blob(0.25, '#e3d14a', 0.3, 0.25, 0, 0.8, 1)]),
};

// ---------------------------------------------------------------- 垂柳 (Salix babylonica)
// One atlas cell per drop, with staggered ends baked into the silhouette.
const WILLOW_COLS = 4;
const STRAND_TEX = {};
function strandTexture(dense = false, dormant = false) {
  const key = (dormant ? 'winter:' : 'leafy:') + dense;
  if (STRAND_TEX[key]) return STRAND_TEX[key];
  const CW = 128, H = 1920, c = document.createElement('canvas'); c.width = CW * WILLOW_COLS; c.height = H;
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
    g.strokeStyle = dormant ? 'rgb(173,143,107)' : 'rgb(222,224,185)';
    if (!dormant) g.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      const f = (pts[i][1] - y0) / Math.max(1, yEnd - y0);
      g.lineWidth = lw * (1 - 0.6 * f); g.beginPath(); g.moveTo(ox + pts[i - 1][0], pts[i - 1][1]); g.lineTo(ox + pts[i][0], pts[i][1]); g.stroke();
    }
    if (dormant) return;
    // Opposite pairs overlap the next node along the ribbon.

    for (let y = y0 + R(2, 6); y < yEnd - 4;) {
      const u = (y - y0) / 8, i = Math.min(pts.length - 2, Math.floor(u));
      const x = ox + pts[i][0] + (pts[i + 1][0] - pts[i][0]) * (u - i);
      const size = R(0.75,1.25);
      const pitch = 0.44 + 0.11*Math.sin(y/67+sway) + R(-1,1)*Math.PI/18;
      const k = dense ? 0.19 : 0.83;
      for (const sign of [-1,1]) leafAt(x,y+sign*2,sign*pitch*k*1.65,43*size,9*k*size,Math.floor(R(216,245)));
      y += 21 * R(0.7,1.3);

    }
  };
  for (let col = 0; col < WILLOW_COLS; col++) {
    const ox = col * CW, sw = R(0, 6);
    g.save(); g.beginPath(); g.rect(ox + 2, 0, CW - 4, H); g.clip();
    if (dense) {
      for (let j=0;j<5;j++) {
        const bend = (j-2)*0.5;
        const start = 0.12*bend*bend + R(0,0.035);
        const end = j === col ? 0.98 : j === col+1 ? 0.53 : R(0.56,0.95);
        twig(ox,14+j*25,H*start,H*end,1.7,sw+j);
      }
    } else twig(ox,CW/2,0,H*0.994,2.5,sw);
    g.restore();
  }
  // Average coverage continuously. Quantile mips fill the gaps between drops.
  return (STRAND_TEX[key] = bledTexture(c, { smooth:true }));
}

// Sample only the bank around each willow. Over water, the longest tips
// must fall below the trunk base by the height of the bank.
function willowWaterMask(mats) {
  const data = new Uint8Array(512 * 512);
  for (const m of mats) {
    const cx = Math.round(m.elements[12]), cz = Math.round(m.elements[14]);
    for (let z = cz - 10; z <= cz + 10; z++) for (let x = cx - 10; x <= cx + 10; x++) {
      data[(z + 256) * 512 + x + 256] = 255 * sstep(-0.6, 0.5, waterDepthMetric(x,z));
    }
  }
  const mask = new THREE.DataTexture(data, 512, 512, THREE.RedFormat);
  mask.minFilter = mask.magFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  return mask;
}

// Share the animated vertex path with the directional shadow pass. Its
// camera belongs to the sun, so measure distance from the actual viewer.
function fadeNearLeaves(im, twigWind = null) {
  const mat = im.material;
  if (!mat.userData.leafDepth) {
    const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
    const eye = { value: new THREE.Vector3() };
    const willow = im.name.startsWith('willow-');
    const viewport = { value: new THREE.Vector4() };
    if (twigWind) mat.onBeforeRender = renderer => renderer.getCurrentViewport(viewport.value);
    const depth = new THREE.MeshDepthMaterial();
    // Bark's triplanar shader requires normals absent from MeshDepthMaterial.
    const depthCompile = twigWind ? windify(depth, twigWind).onBeforeCompile : compile;
    const patch = shadow => (sh, renderer) => {
      if (shadow) depthCompile.call(depth, sh, renderer);
      else compile.call(mat, sh, renderer);
      if (shadow) {
        sh.uniforms.uLeafEye = eye;
        sh.vertexShader = 'uniform vec3 uLeafEye; varying vec3 vLeafDelta;\n' + sh.vertexShader
          .replace('distance(lw, cameraPosition)', 'distance(lw, uLeafEye)')
          .replace('#include <project_vertex>', `#include <project_vertex>
            vLeafDelta = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz - uLeafEye;`);
        sh.fragmentShader = 'varying vec3 vLeafDelta;\n' + sh.fragmentShader;
      }
      if (twigWind) {
        sh.vertexShader = 'attribute float aRadius; varying float vRadius;\n' + sh.vertexShader
          .replace('#include <project_vertex>', '#include <project_vertex>\nvRadius = aRadius * length(instanceMatrix[0].xyz);');
        sh.fragmentShader = 'varying float vRadius;\n' + sh.fragmentShader;
      }
      if (twigWind && !shadow) {
        // Offset from the axis of the twig, in local space. Project both
        // endpoints after wind so FOV, instance scale and render size agree.
        sh.uniforms.uTwigViewport = viewport;
        sh.vertexShader = 'attribute vec3 aOffset; uniform vec4 uTwigViewport;\n' + sh.vertexShader
          .replace('#include <project_vertex>', `#include <project_vertex>
            vec4 axis = modelViewMatrix * instanceMatrix * vec4(transformed-aOffset,1.0);
            vec4 centerClip = projectionMatrix * axis;
            if (centerClip.w > 0.0 && gl_Position.w > 0.0) {
              vec2 offset = gl_Position.xy/gl_Position.w - centerClip.xy/centerClip.w;
              float pixels = length(offset*uTwigViewport.zw*0.5);
              float limit = min(1.0,1.5/max(pixels,0.001));
              gl_Position.xy -= offset*gl_Position.w*(1.0-limit)*(1.0-smoothstep(2.5,5.0,length(axis.xyz)));
            }`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
          if (vRadius < 0.1) {
            #if NUM_DIR_LIGHTS > 0
              outgoingLight = mix(outgoingLight, vec3(0.099,0.080,0.059)*(0.84+0.32*abs(normal.y)),
                smoothstep(0.3,6.0,directionalLights[0].color.g));
            #endif
          }
          #include <opaque_fragment>`);
      }
      const delta = shadow ? 'vLeafDelta' : 'vViewPosition';
      const fade = `float leafD2 = dot(${delta}, ${delta});
        if (leafD2 < 6.25${twigWind ? ' && vRadius < 0.03' : ''})
          diffuseColor.a *= smoothstep(${willow ? '0.25, 0.85' : '1.2, 2.5'}, sqrt(leafD2));`;
      // Cutout materials must apply distance fade before the alpha test.
      if (willow && !twigWind && !shadow) {
        sh.fragmentShader = sh.fragmentShader.replace('// willowEyeFade',fade);
      } else sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>',
        shadow || !mat.alphaToCoverage ? fade + '\n#include <alphatest_fragment>' : '#include <alphatest_fragment>\n' + fade);
    };
    mat.onBeforeCompile = patch(false);
    depth.onBeforeCompile = patch(true);
    mat.customProgramCacheKey = () => key() + '|coverage';
    depth.customProgramCacheKey = () => key() + '|coverageDepth';
    mat.userData.leafDepth = { depth, eye };
  }
  const { depth, eye } = mat.userData.leafDepth;
  im.customDepthMaterial = depth;
  im.onBeforeShadow = (renderer, object, camera) => eye.value.setFromMatrixPosition(camera.matrixWorld);
}

// Fill only the missing daylight irradiance, retaining the leaf's own hue.
const bounceGLSL = `
  void leafBounce(inout vec3 indirect, vec3 direct, vec3 albedo, float daylight, float floorLight) {
    vec3 weights = vec3(0.2126, 0.7152, 0.0722);
    float deficit = floorLight * daylight - dot(indirect + direct, weights);
    indirect += albedo * max(0.0, deficit) / max(0.0001, dot(albedo, weights));
  }
`;

function strandMaterial(mask, dense = false) {
  const mat = new THREE.MeshStandardMaterial({ alphaToCoverage: true, vertexColors: true, map: strandTexture(dense), alphaTest: dense ? 0.125 : 0.115, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.4 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWillowWater = { value: mask };
    // Keep a finite transition on coarse mips, even where fwidth vanishes.
    // Apply the eye fade outside the conditional in fadeNearLeaves.
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
      // Measure a single atlas column perpendicular to the projected
      // strand before any discard. Distant curtains carry multiple twigs.
      ${dense ? '' : `float stripPixels = ${1/WILLOW_COLS} / max(length(vec2(dFdx(vMapUv.x),dFdy(vMapUv.x))),0.00001);`}
      #if defined(ALPHA_TO_COVERAGE) && defined(USE_ALPHATEST)
        float softness = max(0.26,fwidth(diffuseColor.a));
        diffuseColor.a = smoothstep(alphaTest-0.07,alphaTest+softness,diffuseColor.a);
        if (diffuseColor.a == 0.0) discard;
      #else
        #include <alphatest_fragment>
      #endif
      ${dense ? '' : 'diffuseColor.a *= smoothstep(0.45,2.0,stripPixels);'}
      // willowEyeFade
      if (diffuseColor.a < 0.01) discard;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS > 0
        float dayLock = smoothstep(0.3,6.0,directionalLights[0].color.g);
        float sunLock = smoothstep(-0.2,0.8,dot(normal,directionalLights[0].direction));
        float upper = smoothstep(-0.12,0.72,(normal*mat3(viewMatrix)).y);
        vec3 lock = diffuseColor.rgb * (1.13 + 0.53*sunLock + upper*(0.85+2.25*sunLock));
        outgoingLight = mix(totalDiffuse,lock,dayLock);
      #endif
      #include <opaque_fragment>`);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uWillowWater;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { vec3 ww = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          if (position.y < 2.0) {
            float water = texture2D(uWillowWater, (ww.xz + 256.5) / 512.0).r;
            transformed.y -= water * (1.0 - smoothstep(0.55, 2.0, position.y))
              * max(ww.y - (0.54 + 0.36 * fract(aPh * 5.7)), 0.0) / instanceMatrix[1].y;
          }
        }
        #endif`);
  };
  mat.customProgramCacheKey = () => 'willow-strand4' + dense;
  return mat;
}

// Bark tube along a polyline (radius tapering r0 → r1); keeps UVs for the triplanar bark shader.
function tubeAlong(pts, r0, r1, sides, bark, gain, radii = null, stem = null) {
  const pos = [], uv = [], idx = [];
  const up = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
    t.subVectors(p1, p0).normalize();
    // Transport the previous ring across a bend, avoiding a sudden twist at near-vertical tangents.
    if (stem && pts.length>2 && i<2) t.lerp(up,i ? 0.42 : 0.85).normalize();
    if (!i && stem) {
      const p = stem.attributes.position;
      a.fromBufferAttribute(p, p.count - sides - 1).sub(pts[0]);
    }
    a.addScaledVector(t, -a.dot(t));
    if (a.lengthSq() < 1e-6) a.crossVectors(t, Math.abs(t.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up);
    a.normalize(); b.crossVectors(t, a);
    const r = radii ? radii[i] : r0 + (r1 - r0) * i / (pts.length - 1);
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

// Short shoots cover the arched limbs. Hanging shoots twist and narrow
// below the last bend, with the wind displacement weighted toward the tip.
function strandGeometry(strands, C) {
  const pos = [], uv = [], col = [], hangA = [], ph = [], nrm = [], idx = [];
  const c = new THREE.Color();
  for (const s of strands) {
    const { ax, ay, az, ox, oz, L, th0, bend, w, yaw, twist, colU, base, lit, phase } = s;
    const reach = s.crown ? Math.min(0.68, (1 + Math.sin(th0)) / bend) : 0.18 + 0.26 * Math.sin(phase);
    const drop = s.crown ? Math.max(0.12, 0.12 * L) : L;
    const v0 = pos.length / 3;
    const steps = s.crown || s.far ? 1 : 2;
    for (let k = 0; k <= steps; k++) {
      const t = k === 1 && steps === 2 ? 0.7 : k / steps, yw = yaw + twist * t;
      const d = reach * t + 0.1 * Math.sin(t * Math.PI);
      const px = ax + ox * d, py = ay + (s.crown ? 0.19*(1-t) : 0) - drop * t, pz = az + oz * d;
      const half = w * (0.5 - 0.16 * sstep(0.7, 1, t));
      const sx = Math.cos(yw) * half, sz = Math.sin(yw) * half;
      pos.push(px - sx, py, pz - sz, px + sx, py, pz + sz);
      const v = 1 - t * (s.curtain ? 1 : Math.min(1, Math.hypot(drop, reach) / 4.8));
      uv.push(colU, v, colU + 1 / WILLOW_COLS, v);
      // Keep volume lighting for the short sprays and distant curtains.
      let nx = px - C[0], ny = (py - C[1]) * 0.6 + 1.2, nz = pz - C[2]; const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      if (s.crown || s.curtain) nrm.push(nx, ny, nz, nx, ny, nz);
      else {
        const normal = new THREE.Vector3(Math.sin(yw)*drop, reach*(Math.sin(yw)*ox-Math.cos(yw)*oz), -Math.cos(yw)*drop).normalize();
        nrm.push(...normal,...normal);
      }
      c.copy(base).multiplyScalar(lit * (0.97 + 0.06 * t) * (s.outer ? 1 : 0.68+0.32*sstep(0.15,0.72,ny)));
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      hangA.push(s.crown ? 0.42 * t : t, s.crown ? 0.42 * t : t); ph.push(phase, phase);
      if (k) { const a = v0 + (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aHang', new THREE.Float32BufferAttribute(hangA, 1));
  g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  g.setIndex(idx);
  return g;
}

function willowTemplate() {
  const V3 = THREE.Vector3;
  const H = 3.25 + rnd() * 0.35, lean = 0.19 + rnd() * 0.16, rT = 0.33;
  const bark = '#b2b2af';
  const salt = rnd() * 10, nL = 3 + Math.floor(rnd() * 3);
  // Raise the fork to retain the ~8 m canopy without stretching its limbs.
  const forkY = H + 2.2, limbR = forkRadius(rT, nL);
  const sampleY = H-0.35, stemLean = lean*sampleY/H;
  const stem = sides => forkStem(forkY, rT, bark, stemLean, sides, salt, true);
  const root = forkRoot(forkY, stemLean, rT);
  const extend = (p,a,e,d) => p.clone().add(new V3(Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e)).multiplyScalar(d));
  const solid = [stem(9)], solidFar = [stem(5)];
  const top = new V3(lean * H, H, 0);
  const base = new THREE.Color('#5a6238'), distantBase = new THREE.Color('#555f35');
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4, y = H * (0.21 + i * 0.19);
    const knot = new THREE.SphereGeometry(0.085, 6, 4).scale(1, 1.6, 1);
    knot.translate(lean * y * y / H + 0.18 * Math.cos(a), y, 0.18 * Math.sin(a));
    solid.push(barkTint(knot, bark, 1.06));
  }
  const backs = [];
  const anchors = [];        // [point, outward dir (unit, horizontal), radial distance, height]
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
    // Sample the original spread for strand selection so later trees keep
    // their random sequence. Fit the wood separately in metres, without
    // stretching it again to meet a crown-height target.
    const az = a0 + (k / nL) * Math.PI * 2 + (rnd() - 0.5) * 0.7;
    const el0 = (52 + rnd() * 20) * Math.PI / 180, len = 4.1 + rnd() * 0.8;
    const sampleFork = bend(new V3(lean*sampleY*sampleY/H,sampleY,0),az,el0,len*0.45,2,0.05)[2];
    const pitch = Math.min(el0,Math.PI/3);
    const joint = extend(root,az,pitch,0.96);
    const lower = [root,joint,extend(joint,az,pitch-0.12,0.94)];
    solid.push(forkLimb(solid[0], 9, root, lower.slice(1), limbR, [0.86*limbR,0.72*limbR], bark, 1.06));
    solidFar.push(forkLimb(solidFar[0], 5, root, lower.slice(-1), limbR, [0.72*limbR], bark, 1.06));
    const fork = lower[lower.length - 1];
    backs.push([at(lower, 0.73), az], [fork, az]);
    const kids = [];
    for (const sgn of [-1, 1]) {
      const kaz = az + sgn * (0.25 + rnd() * 0.3), kel = el0 - 0.1 + (rnd() - 0.5) * 0.25;
      const sample = bend(sampleFork, kaz, kel, len * (0.5 + rnd() * 0.25), 3, 0.12);
      const kp = [fork];
      for (const angle of [pitch-0.25,0.44,0.08]) kp.push(extend(kp.at(-1),kaz,angle,0.63));
      solid.push(tubeAlong(kp, limbR * 0.5, 0.023, 5, bark, 1.06));
      solidFar.push(tubeAlong([kp[0], kp[1], kp[kp.length - 1]], limbR * 0.5, 0.023, 3, bark, 1.06));
      kids.push([kp, kaz, sample]);
      for (const f of [0.28, 0.62, 0.94]) backs.push([at(kp, f), kaz]);
    }
    // secondary branches from the upper limbs: arch outward, then bend down
    for (const [kp, kaz, sample] of kids) {
      const nS = 3 + Math.floor(rnd() * 2);
      for (let j = 0; j < nS; j++) {
        const f = 0.39 + 0.61 * (j + rnd() * 0.6) / nS;
        const P0 = at(kp,f), delta = at(sample,f).sub(P0);
        const baz = kaz + (rnd() - 0.5) * 1.6, bx = Math.cos(baz), bz = Math.sin(baz);
        const bl = 2.0 + rnd() * 1.6, rise = 0.4 + rnd() * 0.6;
        const P1 = P0.clone().add(new V3(bx * bl * 0.45, rise + bl * 0.15, bz * bl * 0.45));
        const P2 = P0.clone().add(new V3(bx * bl, rise * 0.35 - bl * 0.55, bz * bl));
        // Shorten the whole curve around its fork, retaining the original
        // distribution of attachment parameters along the shoot.
        const derivative = u => P1.clone().sub(P0).multiplyScalar(2*(1-u)).addScaledVector(P2.clone().sub(P1),2*u);
        let length = 0;
        for (let q=0;q<8;q++) length += derivative((q+0.5)/8).length()/8;
        const ratio = (1.88+0.60*(bl-2))/length;
        P1.lerp(P0,1-ratio);
        P2.lerp(P0,1-ratio);
        const bz2 = (u) => { const m = 1 - u; return new V3(m * m * P0.x + 2 * m * u * P1.x + u * u * P2.x, m * m * P0.y + 2 * m * u * P1.y + u * u * P2.y, m * m * P0.z + 2 * m * u * P1.z + u * u * P2.z); };
        const arc = [];
        for (let q = 0; q <= 4; q++) arc.push(bz2(q / 4));
        const shoot = tubeAlong(arc, 0.03, 0.005, 4, '#a18e78', 1.06);
        const radii = new Float32Array(shoot.attributes.position.count);
        for (let k = 0; k < arc.length; k++) radii.fill(0.03 - 0.025 * k / (arc.length - 1), k * 5, k * 5 + 5);
        const offsets = shoot.attributes.position.clone();
        for (let i=0; i<offsets.count; i++) {
          const p = arc[Math.floor(i/5)];
          offsets.setXYZ(i, offsets.getX(i)-p.x, offsets.getY(i)-p.y, offsets.getZ(i)-p.z);
        }
        shoot.setAttribute('aOffset', offsets);
        shoot.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
        solid.push(shoot);
        backs.push([bz2(0.31), baz]);
        // locks hang from the whole arc
        for (let u=0.03; u<=1;) {
          const pt = bz2(u), tg = derivative(u);
          u += ratio*(0.25+0.15*rnd())/tg.length();
          tg.setY(0).normalize();
          anchors.push([pt, tg, Math.hypot(pt.x+delta.x-top.x, pt.z+delta.z-top.z)]);
        }
      }
      const tip = kp[kp.length - 1];
      anchors.push([tip.clone(), new V3(Math.cos(kaz), 0, Math.sin(kaz)), Math.hypot(sample[3].x-top.x, sample[3].z-top.z)]);
    }
  }
  let Rmax = 0, Ymax = 0;
  for (const [p, , r] of anchors) { Rmax = Math.max(Rmax, r); Ymax = Math.max(Ymax, p.y); }
  const C = [top.x, H + (Ymax - H) * 0.45, 0];
  const make = (far) => {
    const strands = [];
    for (const [p, tg, r] of anchors) {
      if (far && rnd() > 0.48) continue;
      const rr = r / Rmax;                                   // 0 inner … 1 outer
      const n = far ? 1 : 3+Number(rnd()>rr);
      const phase = rnd() * 6.28, lit = 0.91 + 0.09 * sstep(0.1, 0.95, rr) * (0.75 + 0.25 * sstep(H, Ymax, p.y));
      const yaw0 = Math.atan2(tg.z, tg.x) + (rnd() - 0.5) * 0.5;
      const lockC = (far ? distantBase : base).clone().offsetHSL((rnd() - 0.5) * 0.018, (rnd() - 0.5) * 0.025, (rnd() - 0.5) * 0.014);
      for (let i = 0; i < n; i++) {
        const w = far ? 0.63+0.26*rnd() : 0.26+0.07*rnd();
        const ang = yaw0 + (rnd() - 0.5) * 2;
        const longest = Math.min(5, p.y - 0.73 - rnd() * 0.41);
        const L = rr > 0.62 && i === 0 ? longest : 1.6 + (longest - 1.6) * rnd();
        strands.push({
          ax: p.x + (rnd() - 0.5) * 0.2, ay: p.y + (rnd() - 0.5) * 0.08, az: p.z + (rnd() - 0.5) * 0.2,
          ox: Math.cos(ang), oz: Math.sin(ang), L, far, curtain:far, w, outer: rr > 0.62,
          yaw: yaw0 + (rnd() - 0.5) * (far ? 0.36 : 2.7), twist: (rnd() - 0.5) * 1.4, colU: Math.floor(rnd() * WILLOW_COLS) / WILLOW_COLS,
          base: lockC, lit: lit * (0.9 + rnd() * 0.15), phase: phase + rnd() * 0.25,
        });
      }
      // Short sprays start at the arch and trail below it.
      const nc = far ? 0 : 3;
      for (let i = 0; i < nc; i++) {
        const w = 0.21 + rnd() * 0.029;
        const ang = Math.atan2(tg.z, tg.x) + (rnd() - 0.5) * 1.6;
        const th0 = (45 + rnd() * 35) * Math.PI / 180, sbend = 0.9 + rnd() * 0.8, L = sbend + 0.4 + rnd() * 1.4;
        strands.push({
          ax: p.x + (rnd() - 0.5) * 0.2, ay: p.y, az: p.z + (rnd() - 0.5) * 0.2,
          ox: Math.cos(ang), oz: Math.sin(ang), L, outer: rr > 0.62, th0, bend: (th0 + Math.PI / 2) / sbend, w,
          yaw: ang + Math.PI / 2 + (rnd() - 0.5) * 0.5, twist: (rnd() - 0.5) * 0.8, colU: Math.floor(rnd() * WILLOW_COLS) / WILLOW_COLS,
          base: lockC, lit: Math.min(1.08, lit * 1.08), phase: phase + rnd() * 0.25, crown: true,
        });
      }
    }
    if (far) {
      for (const [p,a] of backs) strands.push({
        ax:p.x,ay:p.y,az:p.z,ox:Math.cos(a),oz:Math.sin(a),L:2.1,crown:true,
        th0:0.85,bend:3.1,w:0.72,yaw:a+1.57,twist:0.36,colU:0,base:distantBase,lit:0.92,phase:a,
      });
      return strandGeometry(strands,C);
    }
    // Short leafy fans cover the branch backs from the first fork onwards.
    for (const [p,az] of backs) for (let j=0;j<6;j++) {
      const a = az+2.4*j;
      strands.push({ax:p.x,ay:p.y,az:p.z,ox:Math.cos(a),oz:Math.sin(a),
        L:1.5+rnd()*0.9,crown:j%2===0,th0:0.85,bend:3.1,w:0.31,yaw:a+1.57,
        twist:0.36,colU:(j%WILLOW_COLS)/WILLOW_COLS,base,lit:0.89,phase:a});
    }
    const fans = strands.filter(s=>s.crown), drops = strands.filter(s=>!s.crown);
    const silk = [];
    for (let i=0;i<2320;i++) {
      const s = drops[i%drops.length];
      // Keep the template random stream stable for the other species.
      if (i<drops.length) {
        if (i%2===0) silk.push({...s,w:s.w*0.46});
        continue;
      }
      const d = (rnd()-0.5)*(s.outer ? 0.32 : 0.58);
      const yaw=s.yaw+2.4*rnd(), L=1.5+(s.L-1.5)*rnd(), phase=s.phase+rnd();
      if (i%2===0) silk.push({...s,ax:s.ax-d*s.oz,az:s.az+d*s.ox,yaw,L,phase,w:s.w*0.46});
    }
    // Keep the original middle-distance subset. Only the foreground
    // gets the intervening crossed drops and two segments per plane.
    const cross = silk.map(s=>({...s,yaw:s.yaw+Math.PI/2}));
    const sprays = fans.map(s=>({...s,w:s.w*0.72}));
    const ribbons = [...sprays,...silk,...cross];
    const mid = [...sprays,...silk.filter((_,i)=>i%2===0),...cross.filter((_,i)=>i%2===0)];
    return {
      cards:strandGeometry(ribbons,C),
      cardsMid:strandGeometry(mid.map(s=>({...s,far:true})),C),
    };
  };
  const {cards,cardsMid} = make(false), cardsFar = make(true);
  for (const part of solid) if (!part.attributes.aRadius) {
    const count = part.attributes.position.count;
    part.setAttribute('aRadius', new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
    part.setAttribute('aOffset', new THREE.BufferAttribute(new Float32Array(count*3), 3));
  }
  return { solid: mergeGeometries(solid), solidFar: mergeGeometries(solidFar),
    cards, cardsMid, cardsFar, strand: true };
}

const LAND_TREE = new Set(['huai', 'yu', 'courtHuai', 'willow', 'pear', 'haitang', 'peach', 'apricot', 'plum', 'pine', 'wutong', 'mulberry', 'osmanthus', 'generic', 'outer', 'outerPine']);
// rough crown radius per species (for the canopy shade map on the ground)
const CROWN = { courtHuai: 5.5, huai: 5.4, yu: 5.2, willow: 4.4, pine: 3.8, wutong: 5.4, generic: 4.6, mulberry: 2.8, osmanthus: 2.4, pear: 2.6, haitang: 3.0, peach: 2.2, apricot: 2.4, plum: 1.8, bamboo: 1.2, banana: 1.6 };

function stationObstructions(buckets) {
  // Keep target, heading, slope and default distance in sync with main.js viewFor.
  const corridors = L.places.map(p => {
    const ty = (p.id === 'qinfangting' ? 2 : heightAt(p.x, p.z)) + 3;
    const target = new THREE.Vector3(p.x, ty, p.z);
    const a = (p.rot || 0) + 0.35;
    const d0 = p.type === 'scene' ? 7 : p.w ? Math.max(p.w, p.d) * 1.15 + 14 : 30;
    const dir = new THREE.Vector3(Math.sin(a), 0.55, Math.cos(a));
    return new THREE.Line3(target, target.clone().addScaledVector(dir, Math.max(d0, 42)));
  });
  // Approximate local crown centres from the lifted lobes in treeTemplate.
  // The willow sphere extends down to the longest strand tips in willowTemplate.
  const centres = {
    huai: 12, yu: 11.8, courtHuai: 14.3, pine: 4.8, wutong: 6.6, generic: 6.5,
    willow: 0.73 + CROWN.willow, mulberry: 3.4, osmanthus: 2.8, pear: 3.6,
    haitang: 3.6, peach: 3.5, apricot: 3, plum: 3, outer: 4.6, outerPine: 6
  };
  const extra = Object.entries(EXTRA_SIGHTLINES).map(([id, entry]) => {
    const [pos, aim] = typeof entry === 'function' ? entry() : entry;
    const eye = new THREE.Vector3(...pos), end = new THREE.Vector3(...aim);
    end.addScaledVector(end.clone().sub(eye).normalize(),10);
    return {eye, line: id === 'w_road_tree' ? null : new THREE.Line3(eye,end)};
  });
  const omitted = new Set(), centre = new THREE.Vector3(), nearest = new THREE.Vector3();
  for (const [type, list] of Object.entries(buckets)) {
    if (!LAND_TREE.has(type) && !SPEC[type]?.shrub && !['banana','bamboo'].includes(type)) continue;
    for (const m of list) {
      const e = m.elements, scale = Math.hypot(e[0], e[2]);
      centre.set(0, centres[type] ?? (type === 'banana' ? 2 : 0.6), 0).applyMatrix4(m);
      let radius = (CROWN[type] ?? (type === 'outer' ? 4.8 : type === 'outerPine' ? 4.2 : 1.2)) * scale;
      if (type === 'bamboo') {
        const h = bambooHeight(e[12],e[14]) * (1+0.35*(scale-0.8));
        centre.y = e[13]+6*h;
        radius = 4*h; // include bending culms and all three height variants
      }
      const intersects = line => line.closestPointToPoint(centre,true,nearest)
        .distanceToSquared(centre) < (radius+1.5)**2;
      // Default lines start at the subject. Only its first 8 m are exempt.
      if (extra.some(({eye,line}) => centre.distanceToSquared(eye) < (radius+6)**2 || (line && intersects(line))) ||
          corridors.some(line => intersects(line) && nearest.distanceToSquared(line.start)>64)) omitted.add(m);
    }
  }
  return omitted;
}

// Rasterise crowns into a soft 1 texel / m density map consumed by the terrain and grass shaders.
function buildCanopyMap(buckets) {
  const { W, D } = CANOPY_GRID, a = new Float32Array(W * D);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (const [type, mats] of Object.entries(buckets)) {
    const cr = CROWN[type]; if (!cr) continue;
    for (const m of mats) {
      m.decompose(p, q, s);
      const r = cr * s.x, cx = p.x + W / 2, cz = p.z + D / 2, k = type === 'bamboo' ? 0.35 : 0.63;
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

// dynamics.js adds its untextured falling petals directly to the scene.
// Fit just that batch once, before its first draw, preserving its transforms.
function shapeFallingPetals(group) {
  group.addEventListener('added', function attach() {
    group.removeEventListener('added', attach);
    const scene = group.parent;
    scene.addEventListener('childadded', function fit({ child }) {
      if (!child.isInstancedMesh || !child.material.isMeshLambertMaterial || child.material.map) return;
      const p = child.geometry.parameters;
      if (p?.width !== 0.11 || p.height !== 0.08 || child.count !== 700) return;
      scene.removeEventListener('childadded', fit);
      const petal = new THREE.Shape();
      petal.moveTo(0, -0.023);
      petal.bezierCurveTo(-0.029, 0.001, -0.016, 0.029, 0, 0.017);
      petal.bezierCurveTo(0.016, 0.029, 0.029, 0.001, 0, -0.023);
      child.geometry.dispose();
      child.geometry = new THREE.ShapeGeometry(petal, 6);
    });
  });
}

// 潇湘馆，竹丛遮映院墙，两侧夹路，避开曲廊、阶前、泉沟和石桥。
const bambooCourt = L.places.find(p => p.id === 'xiaoxiang');
export function buildFlora(requests, exclusions) {
  floraInfo.blossoms.length = floraInfo.flowerSpots.length = LODS.length = 0;
  lodCam = null;
  seed = 12345;
  const group = new THREE.Group(); group.name = 'flora';
  shapeFallingPetals(group);
  const umw = group.updateMatrixWorld.bind(group);
  // Compact whole-species batches against both the main view and its
  // water reflection. Leave room for tall crowns, wind and nearby shadows.
  const view = new THREE.Frustum(), vp = new THREE.Matrix4(), mirror = new THREE.Vector3();
  const last = new THREE.Vector3(1e9, 0, 0), rotation = new THREE.Quaternion();
  let zoom, aspect;
  const inView = p => {
    mirror.set(p.x, -p.y, p.z);
    return view.planes.every(plane => plane.distanceToPoint(p) >= -24) ||
      view.planes.every(plane => plane.distanceToPoint(mirror) >= -24);
  };
  group.updateMatrixWorld = force => {
    if (lodCam && (last.distanceToSquared(lodCam.position) > 1 || rotation.angleTo(lodCam.quaternion) > 0.025 ||
        zoom !== lodCam.fov || aspect !== lodCam.aspect)) {
      last.copy(lodCam.position); rotation.copy(lodCam.quaternion);
      zoom = lodCam.fov; aspect = lodCam.aspect;
      vp.compose(last, rotation, lodCam.scale).invert().premultiply(lodCam.projectionMatrix);
      view.setFromProjectionMatrix(vp);
      for (const update of LODS) update(last, inView);
    }
    umw(force);
  };
  const skippedOuter = { outer: 0, outerPine: 0 };
  const buckets = {}; // type -> [matrix]
  const push = (type, m) => (buckets[type] ||= []).push(m);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  const blocked = (x, z, pad = 0) => exclusions.some((e) => Math.abs(x - e.x) < e.hw + pad && Math.abs(z - e.z) < e.hd + pad);
  const onLand = (x, z) => waterDepthMetric(x, z) < -1.5;

  const pathNear = (x, z) => { let d = Infinity; for (const p of paths) d = Math.min(d, polyDist(x, z, p)); return d; };
  const trees = new Map();
  function emit(type, x, z, { y, scale = 1, onTop = 0, pathBuffer = 3.8 } = {}) {
    // Low hedge requests must stay low when raising the canopy of mature trees.
    if (type === 'generic' && scale < 0.6) type = 'osmanthus';
    if (type === 'generic' || type === 'wutong') scale = THREE.MathUtils.clamp(scale, 0.75, 1.3);
    if (type === 'willow') scale = 0.96 + 0.08 * sstep(0.75, 1.3, scale);
    const tree = LAND_TREE.has(type);
    // Keep the designed low peony bed visible from the turn in 花径.
    if (tree && x > -131 && x < -115 && Math.abs(z+38)<3.2) return;
    const clearance = y == null && !onTop ? pathNear(x, z) : Infinity;
    if (type !== 'haitang' && clearance < (tree ? 1.68 : type === 'reed' ? 1.9 : 1.16)) return;
    let yaw = rnd() * Math.PI * 2;
    if (y == null && !clearLanding(x, z)) return;
    if (tree && scale > 0.56 && type !== 'haitang' && type !== 'plum' &&
        clearance < Math.min(pathBuffer, 1.3 + 0.54 * CROWN[type] * scale)) return;
    if (tree) {
      if (!clearHall(x, z) || Math.abs(z) > L.bounds.z[1] - 1) return;
      // Reserve trunk space, allowing the upper crowns to interlock. Designed
      // courtyard requests arrive before the background woodland.
      const ix = Math.floor(x / 6), iz = Math.floor(z / 6);
      const radius = pathBuffer === 2.2 ? (type === 'willow' ? 3 : 1.78) : Math.min(3, scale * (type === 'willow' ? 2.68 : 0.42 * CROWN[type]));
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
    if (type === 'peach') S.y = THREE.MathUtils.clamp(scale, 0.96, 1.06);
    Pv.set(x, yy - (LAND_TREE.has(type) ? 0.15 : 0), z);
    push(type, M.compose(Pv, Q, S).clone());
    return true;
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
  const axis = [[0,148],[0,76],[10,-84]], lakeView = [[-26,-36],[52,-58]];
  const reserve = (x,z) => polyDist(x,z,axis) < 12 || polyDist(x,z,lakeView) < 8;
  const walks = [0,...arrivals].map((start,i,starts)=>route.slice(start,starts[i+1]));
  const clearRoad = (x,z) => pathNear(x,z)>=2.2 && walks.every(p=>polyDist(x,z,p)>=2.2)
    && L.paths.every(p=>polyDist(x,z,p)>=2.2);
  const okTree = (x,z,pad=3) => Math.abs(x)<172 && Math.abs(z)<142 && !reserve(x,z)
    && !blocked(x,z,pad) && onLand(x,z) && clearLanding(x,z) && clearHall(x,z) && clearRoad(x,z)
    && !(x > -131 && x < -115 && Math.abs(z+38)<3.2);
  // Trace the actual waterline, including inlets and both banks of narrow runs.
  const banks = [];
  for (let z=-141; z<142; z+=1.65) for (let x=-171; x<172; x+=1.65) {
    const d = waterDepthMetric(x,z);
    if (d < -1.5 && d > -3.8) banks.push([x,z,rnd()]);
  }
  // Reserve a flowering tree in the opening across the road, beside the grass slope.
  if (onLand(58,108) && !blocked(58,108)) emit('peach',58,108,{scale:1.05});
  // A high fork frames the road without closing the view to the peach.
  const roadside = onLand(49,112) && !blocked(49,112) && emit('generic',49,112,{scale:0.95})
    ? buckets.generic.at(-1) : null;
  // Grow short rows along the contour, restarting at breaks for paths and landings.
  const available = new Set(banks.filter(([x,z])=>okTree(x,z))
    .sort((a,b)=>a[2]-b[2]));
  for (const start of available) {
    let point = start;
    while (point) {
      available.delete(point);
      const [x,z] = point;
      if (!emit('willow',x,z,{scale:0.8+0.5*rnd(),pathBuffer:2.2})) break;
      point = null;
      let best = Infinity;
      for (const next of available) {
        const dx = next[0]-x, dz = next[1]-z, d2 = dx*dx+dz*dz;
        if (d2<36) { available.delete(next); continue; }
        if (d2>64) continue;
        const score = Math.abs(Math.sqrt(d2)-7)+Math.abs(waterDepthMetric(next[0],next[1])+2.4);
        if (score<best) { best = score; point = next; }
      }
    }
  }
  // hills: pines and mixed woods
  for (const h of L.hills) {
    const n = Math.round(h.r * h.r * 0.055);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * h.r * 1.1;
      const x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r;
      if (!okTree(x,z)) continue;
      if (h.id === 'cuizhang_hill' && Math.abs(x) < 16 && z > 110) continue;
      emit(rnd() < 0.5 ? 'pine' : 'generic', x, z, { scale: 0.7 + rnd() * 0.5 });
    }
  }
  // Groves instead of an even sprinkle: real gardens mass trees in clumps with an understorey,
  // leaving open lawns only in front of halls and by the water.

  const skyline = [], donors = [], halls = L.places.filter(p => p.w && p.d);
  for (let i = 0; i < 1800 && skyline.length < 70; i++) {
    const zone = skyline.length % 3, a = rnd() * Math.PI * 2;
    const h = L.hills[Math.floor(rnd() * L.hills.length)], p = halls[Math.floor(rnd() * halls.length)];
    const d = h.r * (0.5 + 0.65 * rnd());
    let x = Math.cos(a) * 164, z = Math.sin(a) * 136;
    if (zone === 0) {
      const k = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      x /= k; z /= k;
    } else if (zone === 1) {
      x = h.x + d * Math.cos(a); z = h.z + d * Math.sin(a);
    } else {
      const back = p.d / 2 + 6 + rnd() * 9, side = (rnd() - 0.5) * (p.w + 20);
      x = p.x + side * Math.cos(p.rot || 0) - back * Math.sin(p.rot || 0);
      z = p.z - side * Math.sin(p.rot || 0) - back * Math.cos(p.rot || 0);
    }
    if ((Math.abs(x) < 19 && z > 109) || !okTree(x,z,4) || skyline.some(([u, v]) => Math.hypot(x-u, z-v) < 9)) continue;
    const type = skyline.length % 2 ? 'yu' : 'huai', count = buckets[type]?.length || 0;
    emit(type, x, z, { scale: 0.94 + rnd() * 0.14 });
    if (buckets[type]?.length > count) {
      if (zone === 0) donors.push({ index: skyline.length, type, matrix: buckets[type][count] });
      skyline.push([x, z]);
    }
  }
  const groves = [];
  for (let attempt=0; attempt<6000 && groves.length<246; attempt++) {
    const cx = 336*rnd()-168, cz = 276*rnd()-138;
    if (!okTree(cx,cz) || groves.some(([x,z]) => (cx-x)**2+(cz-z)**2 < 81)) continue;
    const n = 9 + Math.floor(14*rnd()), spacing = 3.65 + 2.1*rnd(), angle = 6.28*rnd();
    const dominant = ['pine','generic','wutong','generic','mulberry'][Math.floor(5*rnd())];
    // Neighbouring groves share edge trees. Reserve a whole group before
    // adding trunks so a narrow gap cannot seed an isolated specimen.
    const nearby = [], slots = [];
    const ix = Math.floor(cx/6), iz = Math.floor(cz/6);
    for(let i=ix-3;i<=ix+3;i++) for(let j=iz-3;j<=iz+3;j++) {
      for(const tree of trees.get(i*128+j)||[]) nearby.push(tree);
    }
    const edge = nearby.filter(([x,z])=>(x-cx)**2+(z-cz)**2<90)
      .map(([x,z])=>[x,z,Math.atan2(z-cz,x-cx)]);
    for (let i=0; i<n && edge.length<n; i++) {
      const a = angle+i*2.39996, radius = i ? spacing*Math.sqrt((i+1.7)/Math.PI) : 0;
      const x = cx+radius*Math.cos(a), z = cz+radius*Math.sin(a);
      if (nearby.some(([u,v,r])=>(u-x)**2+(v-z)**2<(r+1.78)**2) || (i && !okTree(x,z))) continue;
      slots.push([x,z]);
      nearby.push([x,z,1.78]);
      edge.push([x,z,a]);
    }
    if (edge.length<9 || !slots.length) continue;
    for (const [x,z] of slots) {
      const q = rnd(), kind = q<0.62 ? dominant : q<0.69 ? 'peach' : q<0.74 ? 'pear' : 'generic';
      emit(kind,x,z,{scale:0.75+0.55*rnd(),pathBuffer:2.2});
    }
    edge.sort(([x,z],[u,v])=>Math.hypot(x-cx,z-cz)-Math.hypot(u-cx,v-cz));
    groves.push([cx,cz]);
    const count = 4+Math.floor(7*rnd());
    for (let i=0, left=count; i<count*6 && left; i++) {
      const [u,v,a] = edge[edge.length-1-Math.floor(rnd()*Math.ceil(edge.length/2))];
      const theta = a+3*rnd()-1.5, d = 2+2*rnd(), x = u+d*Math.cos(theta), z = v+d*Math.sin(theta);
      if (!reserve(x,z) && !blocked(x,z,1) && onLand(x,z) &&
          emit(['fern','privet','bramble'][i%3],x,z,{scale:0.8+0.47*rnd()})) left--;
    }
  }
  seed = 1573224533; // Keep verge and perimeter candidates independent of grove retries.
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
  seed = 477301608;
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
      Q.setFromAxisAngle(up, rnd() * Math.PI * 2);
      if (!woodlandAt(x,z)) { skippedOuter[type]++; return; }
      S.setScalar(Math.min(0.94,scale*0.72));
      Pv.set(x, groundHeight(x, z) - 0.2, z); push(type, M.compose(Pv, Q, S).clone());
    };
    // Consume the original candidates and yaw draws so subsequent garden planting stays fixed.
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
  // Move perimeter specimens after scattering so the existing woodland
  // and garden requests keep their positions. World north is always -Z.
  for (const id of ['yihong', 'xiaoxiang', 'zhengdian', 'hengwu', 'qiushuang']) {
    const p = L.places.find(q => q.id === id);
    const { hw, hd } = exclusions.find(e => e.x === p.x && e.z === p.z) || {};
    if (!hw) continue;
    const north = p.z - hd;
    const behind = ([x,z]) => Math.abs(x-p.x) <= hw && north-z >= 3 && north-z <= 14;
    let placed = skyline.filter(behind).length;
    for (let d = 5; d <= 14 && placed < 2 && donors.length; d++) {
      const z = north - d;
      if (z < L.bounds.z[0] + 2) break;
      for (let offset = 0; offset < hw && placed < 2 && donors.length; offset += 1) {
        const x = p.x + (placed ? 1 : -1) * ((Math.floor(hw*0.48) + offset) % Math.floor(hw));
        if (!onLand(x,z) || !clearRoad(x,z) || blocked(x,z,4) || reserve(x,z) || skyline.some(([a,b]) => Math.hypot(x-a,z-b) < 10)) continue;
        const { index, type, matrix } = donors.at(-1);
        const list = buckets[type], count = list.length;
        emit(type, x, z, { scale: 1.02 });
        if (list.length === count) continue;
        matrix.copy(list.pop());
        skyline[index] = [x,z];
        donors.pop();
        placed++;
      }
    }
  }
  // Fill gaps after the original scatter, keeping the smaller groves fixed.
  // The palace exclusion ends at -142, just eight metres from the wall.
  const palace = L.places.find(p => p.id === 'zhengdian');
  const hill = L.hills.find(p => p.id === 'zhushan');
  // Flank the palace outside the central roofline, keeping other exclusions in force.
  for (const [dx, dz] of [[-20, -9.1], [20, -9]]) {
    const x = palace.x + dx, z = palace.z + dz;
    if (!onLand(x, z) || exclusions.some(e => (e.x !== palace.x || e.z !== palace.z) &&
        Math.abs(x-e.x) < e.hw + 3 && Math.abs(z-e.z) < e.hd + 3)) continue;
    const count = buckets.courtHuai?.length || 0;
    emit('courtHuai', x, z, { scale: 0.84, pathBuffer: 2 });
    if (buckets.courtHuai?.length > count) skyline.push([x,z]);
  }
  const plantTall = (x, z, spacing) => {
    if (!onLand(x, z) || !clearRoad(x,z) || blocked(x, z, 4) || reserve(x,z) || skyline.some(([a,b]) => Math.hypot(x-a,z-b) < spacing)) return;
    const type = skyline.length % 2 ? 'yu' : 'huai';
    const count = buckets[type]?.length || 0;
    emit(type, x, z, { scale: 0.89 + rnd() * 0.11 });
    if (buckets[type]?.length > count) skyline.push([x,z]);
  };
  for (const dx of [-34, -25, -8, 0, 8, 26, 35]) {
    plantTall(palace.x + dx, -146 + Math.cos(dx * 1.7), 9);
  }
  for (let i = 0; i < 500 && skyline.length < 77; i++) {
    if (i % 2) plantTall(rnd() * 326 - 163, -144 + 12 * rnd(), 10);
    else {
      const a = i * 2.4, d = hill.r * (0.3 + rnd() * 0.7);
      plantTall(hill.x + d * Math.cos(a), hill.z + d * Math.sin(a), 9);
    }
  }
  for (const type of ['huai', 'yu', 'courtHuai']) for (const m of buckets[type] || []) {
    const x = m.elements[12], z = m.elements[14], wave = Math.sin(x * 1.73 + z);
    const behind = Math.abs(x - palace.x) < 36 && z <= -145;
    const height = type === 'courtHuai' ? 13.62 + 0.16 * wave - (m.elements[13]+0.15)
      : behind ? 17.59 + 0.40 * wave : 16.1 + 1.88 * wave;
    const radius = type === 'courtHuai' ? 4.32 + 0.22 * wave : behind ? 5.35 + 0.15 * wave : 4.85 + 0.63 * Math.cos(x + z * 0.73);
    const scale = Math.hypot(m.elements[0], m.elements[2]);
    m.scale(S.set(radius / (5.5 * scale), (height + 0.15) / (16.1 * scale), radius / (5.5 * scale)));
  }
  // Original stream scatter root at the bridge overlook. Restore it after
  // procedural planting so the rest of the bank keeps its seed and spacing.
  emit('willow', 9.55682447, 40.68688461);
  // Reeds in the openings on the near stream bank, clear of the landing.
  for (const [x,z] of [[0.35,34],[0.6,33.4],[0.24,32.9],[0.88,28],[1.12,27.5],[1.2,26.7]]) {
    if (Math.abs(waterDepthMetric(x,z)) < 0.55 && pathNear(x,z)>2 && !blocked(x,z)) {
      emit('reed',x,z,{scale:0.63+0.22*rnd(),y:Math.max(0,heightAt(x,z)-0.12)});
    }
  }
  seed = layoutSeed;
  // Final placement pass, after grove reservations and skyline scaling.
  const omitted = stationObstructions(buckets);
  // Count the same garden LAND_TREE population as before (2266, excluding outer belts).
  const roads = [...paths,...L.paths,...walks];
  const prune = [];
  const understorey = new Set(['fern','privet','bramble','osmanthus']);
  let count = 0;
  for (const [type,list] of Object.entries(buckets)) {
    const tree = LAND_TREE.has(type) && !type.startsWith('outer');
    if (!tree && !understorey.has(type)) continue;
    for (const m of list) {
      if (omitted.has(m)) continue;
      const e = m.elements, x = e[12], z = e[14];
      let road = Infinity;
      for (const path of roads) road = Math.min(road,polyDist(x,z,path));
      if (understorey.has(type) && road < 2.5) omitted.add(m);
      else if (tree) {
        count++;
        if (m === roadside || !['generic','pine','wutong','mulberry','osmanthus'].includes(type)) continue;
        const shore = -waterDepthMetric(x,z);
        const wall = exclusions.some(p => {
          const offset = Math.max(Math.abs(x-p.x)-p.hw,Math.abs(z-p.z)-p.hd);
          return offset>=0 && offset<3;
        });
        const score = (shore<12 ? 4 : 0)+(road<4 ? 3 : 0)+(wall ? 2 : 0)
          + 0.5*Math.cos(x*0.36+z*0.22) + 0.3*e[5];
        prune.push({m,score});
      }
    }
  }
  prune.sort((a,b)=>b.score-a.score);
  for (const {m} of prune.slice(0,Math.max(0,count-1804))) { omitted.add(m); count--; }
  console.info('[flora] 园内乔木 2266 →',count,'株（含桂树，不含墙外林）');
  const planted = {};
  for (const [type,list] of Object.entries(buckets)) planted[type] = list.filter(m => !omitted.has(m));
  buildCanopyMap(planted);

  // Record flowering trees and flower beds for petals / butterflies.
  const BLOSSOM = { peach: '#efc7cf', apricot: '#f2dcd6', pear: '#f5f3ec', haitang: '#f0d2d4', plum: '#cf3048' };
  const pe = new THREE.Vector3(), ps = new THREE.Vector3(), pq = new THREE.Quaternion();
  for (const [type, color] of Object.entries(BLOSSOM)) {
    for (const m of planted[type] || []) {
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
  const barkTintFor = type => type === 'willow' ? new THREE.Color(0xfff9f0).multiplyScalar(1.14)
    : new THREE.Color(0xfffcf0).multiplyScalar(1.08);
  // Diffuse skylight preserves the scan in deep shade. Gate it by daylight
  // so that wet bark and moonlit trunks retain their original contrast.
  const barkLight = mat => {
    const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
    mat.onBeforeCompile = (sh, renderer) => {
      compile.call(mat, sh, renderer);
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          outgoingLight += diffuseColor.rgb * (0.055 * smoothstep(0.3, 6.0, directionalLights[0].color.g));
        #endif
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => key() + '|barkLight';
    return mat;
  };
  const barkMat = (type, wind) => barkLight(windify(triplanarPBR(new THREE.MeshStandardMaterial({ vertexColors: true }), BARK[type] || 'nature/bark_brown_02',
    { scale: type === 'willow' ? 0.9 : 1.1, tint: barkTintFor(type), scanDesat: type === 'willow' ? 0.96 : 0.68,
      rough: type === 'willow' ? 1.22 : 1, normalScale: type === 'willow' ? 1.46 : 1.05, key: 'bark' }), wind));
  // far bark (a few pixels wide): no triplanar scan — a flat colour equal to the scan's
  // mean linear albedo (× its mean AO on the sky light), same vertex tint, wetness and wind
  const BARK_MEAN = { 'nature/bark_brown_02': [0.1278, 0.105, 0.0639, 0.902, 0.84], 'nature/bark_willow': [0.0563, 0.0374, 0.025, 0.761, 0.9] };
  const farBarkMat = (type, wind) => {
    const [r, g, b, rough, ao] = BARK_MEAN[BARK[type] || 'nature/bark_brown_02'];
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough });
    const mean = 0.3 * r + 0.55 * g + 0.15 * b;
    m.color.setRGB(r, g, b).lerp(new THREE.Color(mean, mean, mean), type === 'willow' ? 0.96 : 0.68)
      .multiply(barkTintFor(type)).multiplyScalar(ao);
    return barkLight(windify(wettable(m), wind));
  };
  const cardMat = (map, wind, extra = {}, trans = 0.10) => foliageLit(windify(new THREE.MeshStandardMaterial({
    vertexColors: true, map, alphaToCoverage: true, alphaTest: 0.23, side: THREE.DoubleSide, roughness: 0.94, envMapIntensity: 0.32, ...extra,
  }), wind), { trans });
  const broadMat = (map, wind, level = 'near') => {
    const mat = cardMat(map, wind, { alphaTest: 0.35, envMapIntensity: 0.12 }, 0);
    const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
    mat.onBeforeCompile = (sh, renderer) => {
      compile.call(mat, sh, renderer);
      sh.vertexShader = 'attribute float aCrownAO; varying float vCrownAO;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrownAO = aCrownAO;');
      sh.fragmentShader = 'varying float vCrownAO;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          // Restore the mean loss from the sRGB twig mask, retaining seasonal tints.
          if (uOuterDay) diffuseColor.rgb *= ${CROWN_ALBEDO}/vec3(0.056,0.084,0.033);`)
        .replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        bool crownDaylight = uOuterDay;
        float ao = vCrownAO;
        ${CROWN_LIGHT}
        reflectedLight.directSpecular *= 0.24*ao;
        reflectedLight.indirectSpecular *= 0.24*ao;`)
        .replace('#include <opaque_fragment>', `
          if (uOuterDay) {
            // Compress highlights while retaining per-leaf value and autumn tints.
            float g = outgoingLight.g;
            float value = 0.038 + 0.255*g/(0.160+g);
            float olive = smoothstep(0.98,1.22,diffuseColor.g/max(0.001,diffuseColor.r));
            vec3 pigment = vec3(clamp(diffuseColor.r/max(diffuseColor.g,0.001),0.58,0.79),
              1.0,mix(0.36,0.19,smoothstep(0.06,0.17,value)));
            // Keep the highlight curve off the occluded inner shoots.
            vec3 lit = max(vec3(0.023,0.032,0.018),mix(outgoingLight,
              value*mix(pigment,outgoingLight/max(g,0.001),0.12),olive));
            vec3 core = vec3(0.013,0.022,0.006)*(0.86+0.28*g/(0.08+g));
            outgoingLight = mix(core,lit,smoothstep(0.39,0.66,ao));
          }
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => key() + '|crown' + level;
    return mat;
  };
  const cardTex = {};
  const texFor = (kind) => (cardTex[kind] ||= kind === 'needle' ? foliageTexture(kind) : broadleafTexture(kind));
  const add = (geo, mat, mats, { shadow = true, jitter = 0, snow, name = '' } = {}) => {
    const im = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = shadow && !name.endsWith('-wood-far') && !name.startsWith('outer'); im.receiveShadow = true;
    if (jitter) jitterInstances(im, mats.length, jitter);
    if (snow !== undefined) im.userData.snowAmt = snow;
    if (mat.alphaTest > 0 || /-core$|-wood-far$/.test(name)) skipOverridePasses(im); // far wood: its AO is sub-pixel
    im.name = name;
    group.add(im);
    return im;
  };
  for (const [type, mats] of Object.entries(planted)) {
    if (!mats.length) continue;
    if (type === 'willow') {
      // One batch per variant across the garden.
      const NV = 3, parts = Array.from({ length: NV }, (_, v) => mats.filter((_, i) => i % NV === v));
      const mask = willowWaterMask(planted.willow);
      const smat = foliageLit(windify(strandMaterial(mask), { ...WIND.willow, hangAttr: true }), { keepFaces:true, trans: 0.08 });
      const fmat = foliageLit(windify(strandMaterial(mask, true), { ...WIND.willow, hangAttr: true }), { trans: 0.08 });
      const twigWind = { ...WIND.willow, droop: 0, amp: 0.05 };
      const wmat = a2c(barkMat('willow', twigWind)), wfar = farBarkMat('willow', twigWind);
      for (const part of parts) {
        if (!part.length) continue;
        const tpl = willowTemplate();
        const wn = add(tpl.solid, wmat, part, { snow: 0.7, name: 'willow-wood' });
        const wf = add(tpl.solidFar, wfar, part, { snow: 0.7, name: 'willow-wood-far' });
        const sn = add(tpl.cards, smat, part, { name: 'willow-strands' });
        const sf = add(tpl.cardsFar, fmat, part, { name: 'willow-strands-far' });
        const sm = add(tpl.cardsMid, smat, part, { name:'willow-strands-mid' });
        const wm = add(tpl.solid,wmat,part,{ snow:0.7,name:'willow-wood-mid' });
        fadeNearLeaves(sm);
        fadeNearLeaves(wm,twigWind);
        fadeNearLeaves(sn);
        fadeNearLeaves(wn, twigWind);
        lodSet(part, [sn, wn], [sf, wf], 14, [[0.08, 0.05], [0, 0]], {meshes:[sm,wm],end:45,fixed:true});
      }
    } else if (SPEC[type]) {
      const sp = SPEC[type], outer = type === 'outer' || type === 'outerPine';
      const variants = ['generic','wutong','pine','yu','huai','mulberry'].includes(type) ? 3 : 1;
      const variant = v => variants === 1 ? sp : { ...sp, source:sp,
        lobes:sp.lobes.map(([r,c,x,y,z,sy=1],i) => {
          const f = Math.sin(2.4*i+v*2.09);
          return [r*(1+0.06*f),c,x+0.38*f,y+0.44*f,z-0.32*f,sy];
        }) };
      const tpl = treeTemplate(variant(0), type === 'outerPine');
      if (tpl.shrub) {
        add(tpl.core, windify(a2c(vcBase.clone()), WIND[type]), mats, { snow: 0.7, name: type + '-core' });
        add(tpl.leaf, cardMat(texFor(tpl.tex), WIND[type]), mats, { jitter: 0.06, snow: 0.55, name: type + '-leaf' });
        if (tpl.flower) add(tpl.flower, cardMat(blossomTexture('pear'), WIND[type]), mats, { snow: 0.5, name: type + '-flower' });
        continue;
      }
      if (type !== 'outerPine' && type !== 'plum' && type !== 'haitang') {
        const wood = barkMat(type,WIND[type]), distant = farBarkMat(type,WIND[type]);
        const leaves = broadMat(texFor(tpl.tex), WIND[type]);
        // Keep a layer of overlapping shoots inside the near crown. At middle
        // distances this layer carries the silhouette on its own.
        const layered = !sp.fl && sp.tex !== 'needle' && !outer;
        const midLeaves = broadMat(layered ? broadleafTexture(tpl.tex,true) : texFor(tpl.tex), WIND[type], 'mid');
        const farLeaves = broadMat(broadleafTexture('cluster'), WIND[type], 'far');
        const flowers = sp.fl && cardMat(blossomTexture(type), WIND[type]);
        const level = (partMats, model, suffix, bark, foliage) => {
          const part = (geo, mat, name, snow) => add(geo, mat, partMats, { name: type + '-' + name + suffix, snow });
          const meshes = [part(model.wood, bark, 'wood', 0.7), part(model.leaf, foliage, 'leaf', 0.55)];
          if (flowers) meshes.push(part(model.flower, flowers, 'flower', 0.4));
          return meshes;
        };
        for (let v=0; v<variants; v++) {
          const part = variants===1 ? mats : mats.filter((_,i)=>i%variants===v);
          if (!part.length) continue;
          const model = variant(v);
          const near = v ? treeTemplate(model) : tpl;
          fitLeafCards(near.leaf,part);
          const low = treeTemplate(model,true), mid = treeTemplate(model,false,true);
          const close = level(part,near,'',wood,leaves);
          if (layered) close.push(add(mid.leaf,midLeaves,part,{name:type+'-leaf-mid',snow:0.55}));
          lodSet(part,close,level(part,low,'-far',distant,farLeaves),24,
            [[0,0],[0.07,0.045],[0.05,0.02]], {meshes:level(part,mid,'-mid',distant,midLeaves),end:60});
        }
        // Preserve the two colour draws per omitted instance for later templates.
        if (outer) for (let i=0; i<2*skippedOuter[type]; i++) rnd();
        continue;
      }
      const fixed = mats;
      if (type === 'haitang') fitLeafCards(tpl.leaf,fixed);
      const trunkMesh = add(tpl.wood, outer ? farBarkMat(type, WIND[type]) : barkMat(type, WIND[type]), fixed, { snow: type === 'plum' ? 1 : 0.7, name: type + '-wood' });
      const leafMesh = tpl.leaf && add(tpl.leaf, broadMat(outer ? broadleafTexture('cluster') : texFor(tpl.tex), WIND[type], outer ? 'far' : 'near'), fixed, { jitter: outer ? 0 : 0.08, snow: 0.55, name: type + '-leaf' });
      if (outer) lodSet(fixed, [], [trunkMesh, leafMesh], 0, [[0, 0], [0.08, 0.04]]);
      if (outer) for (let i=0; i<2*skippedOuter[type]; i++) rnd();
      if (tpl.flower) {
        const plum = type === 'plum';
        const petals = cardMat(blossomTexture(sp.fl.kind || type), WIND[type],
          plum ? { roughness: 1, alphaTest: 0.38, envMapIntensity: 0.16 } : { roughness: 0.8 }, plum ? 0 : 0.10);
        if (plum) {
          const compile = petals.onBeforeCompile, key = petals.customProgramCacheKey.bind(petals);
          petals.onBeforeCompile = (sh, renderer) => {
            compile.call(petals, sh, renderer);
            sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `
              #include <aomap_fragment>
              // Snow bounce and white highlights desaturate the red petals under AgX.
              if (diffuseColor.r > 1.8 * diffuseColor.g) {
                reflectedLight.indirectDiffuse *= vec3(0.59, 0.65, 0.76);
                reflectedLight.directDiffuse *= vec3(0.82, 1.0, 1.08);
                reflectedLight.directSpecular *= 0.08;
                reflectedLight.indirectSpecular *= 0.08;
              }`);
          };
          petals.customProgramCacheKey = () => key() + '|plum';
        }
        add(tpl.flower, petals, fixed, { jitter: 0.07, snow: plum ? 0 : 0.4, name: type + '-flower' });
      }
    } else if (SPECIES[type]) {
      const geo = SPECIES[type]();
      const mat = WIND[type] ? windify(vcBase.clone(), WIND[type]) : vcBase;
      add(geo, mat, mats, { shadow: LAND_TREE.has(type), name: type });
    }
  }
  if (planted.bamboo?.length) group.add(...bambooMeshes(planted.bamboo));
  if (planted.banana?.length) group.add(cardMesh(planted.banana, 'banana'), bananaStemMesh(planted.banana));
  // 芦苇: in snow the plumes frost over on every face (荻芦夜雪)
  if (buckets.reed) { const rm = cardMesh(buckets.reed, 'reed'); rm.userData.snowAmt = 0.6; rm.userData.snowAll = true; group.add(rm); }
  if (buckets.lotus) {
    // Weather hides the entire bed under snow. Seasonal visibility of the
    // leaves, flowers and seed heads is independent of that parent switch.
    const bed = new THREE.Group();
    bed.userData.lotus = true;
    bed.add(...lotusMeshes(requests.filter(r => r.type === 'lotus'), blocked));
    group.add(bed);
  }
  if (buckets.petals) {
    const petals = petalMesh(buckets.petals, WIND.petals);
    petals.name = 'petals';
    group.add(petals);
  }
  // Apply after the main lighting hook (including its evening highlight),
  // before distance fog. Include the middle LOD and shared willow materials.
  const shaded = new Set();
  group.traverse(mesh => {
    if (!/-(leaf|leaves|strands|flower)(-mid|-far)?$/.test(mesh.name) || mesh.name.startsWith('lotus-')) return;
    const mat = mesh.material;
    if (shaded.has(mat)) return;
    shaded.add(mat);
    const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
    const flower = mesh.name.includes('-flower');
    const shrub = SPEC[mesh.name.split('-')[0]]?.shrub && !flower;
    const willow = mesh.name.startsWith('willow-');
    const bamboo = mesh.name.startsWith('bamboo-');
    const pale = mesh.name.startsWith('reed-') || flower;
    mat.customProgramCacheKey = () => key() + '|crownRim' + flower + pale + Boolean(shrub) + willow + bamboo;
    mat.onBeforeCompile = (sh, renderer) => {
      compile.call(mat, sh, renderer);
      // Use the same optical path for adjacent trees across the wall.
      sh.uniforms.uOuterDay = crownDay;
      sh.uniforms.uCrownFog = crownFog;
      sh.fragmentShader = 'uniform bool uOuterDay; uniform vec3 uCrownFog;\n' + sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + CROWN_AIR)
        .replace('#include <fog_fragment>', `
          #ifdef USE_FOG
            if (uOuterDay || uCrownDusk) {
              gl_FragColor.rgb = outerAir(gl_FragColor.rgb,uCrownFog,forestDepth(vFogW),uCrownDusk);
            } else {
              #include <fog_fragment>
            }
          #endif`);
      sh.uniforms.uCrownDusk = crownDusk;
      sh.fragmentShader = LEAF_SHADE + 'uniform bool uCrownDusk;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', `
        if (uCrownDusk) {
          vec3 olive = mix(vec3(0.0066,0.0105,0.0034),vec3(0.012,0.019,0.006),
            smoothstep(0.025,0.19,diffuseColor.g));
          vec3 pigment = clamp(diffuseColor.rgb/max(0.01,diffuseColor.g),vec3(0.32),vec3(1.25));
          gl_FragColor.rgb = 0.55*(mix(olive,olive.g*pigment,0.22) + 0.19*min(gl_FragColor.rgb,vec3(0.009)));
          #if NUM_DIR_LIGHTS > 0
            float rim = 1.0-smoothstep(0.04,0.34,abs(dot(normal,normalize(vViewPosition))));
            gl_FragColor.rgb += vec3(0.019,0.007,0.002)*rim*max(0.0,dot(normal,directionalLights[0].direction));
          #endif
        }
        ${shrub ? `if (!uCrownDusk) {
          float value = min(gl_FragColor.g, diffuseColor.g*1.05);
          gl_FragColor.rgb = value * vec3(clamp(diffuseColor.r/max(diffuseColor.g,0.001),0.59,0.76),1.0,0.235);
        }` : ''}
        ${!pale ? `if (uOuterDay) {
          gl_FragColor.rgb = shadeLeaf(gl_FragColor.rgb,${willow ? '0.12' : bamboo ? '0.10' : '0.0'});
        }` : ''}
        ${flower ? `if (!uCrownDusk) gl_FragColor.rgb = min(gl_FragColor.rgb*vec3(0.69,0.58,0.53),vec3(0.54,0.45,0.39));` : ''}
        ${pale ? `
        #if NUM_DIR_LIGHTS > 0
          if (!uCrownDusk) gl_FragColor.rgb *= mix(0.29,1.0,smoothstep(0.12,2.1,directionalLights[0].color.g));
        #endif` : ''}
        #include <tonemapping_fragment>`);
    };
  });
  const changePlants = bindPhenology(group, {
    spec: SPEC, leafMap: shrub => texFor(shrub ? 'shrub' : 'small'), winterWillow: dense => strandTexture(dense, true),
    bareWood, seedHead: () => colored(lotusPodGeo(), '#8c7344'),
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
  const cLow = new THREE.Color('#56653f'), cMid = new THREE.Color('#5f6f45'), cTop = new THREE.Color('#687950'), cc = new THREE.Color();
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
  // Keep node UVs in internode units even when one span crosses two nodes.
  tube(near, ys.map((_, k) => k).filter(k => k<=1 || k%2===0 || k===ys.length-1), 5);
  const farKs = ys.map((_, k) => k).filter((k) => k <= 1 || k === ys.length - 1 || k % 4 === 0);
  tube(far, farKs, 3);
  // Arched branchlets from the upper two thirds, alternating sides
  const leafSpots = [];
  let side = rnd() * Math.PI * 2;
  for (let k = 2; k < ys.length; k++) {
    const yy = ys[k]; if (yy < H * 0.35) continue;
    side += Math.PI + (rnd() - 0.5) * 0.9;
    const [cx, cy, cz] = center(yy), t = yy / H;
    const len = (0.39 + rnd() * 0.30) * (1.02 - 0.45 * t), el = 0.23 + rnd() * 0.45;
    const dx = Math.cos(side) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(side) * Math.cos(el);
    const p1 = [cx + dx * len, cy + dy * len - len * len * 0.15, cz + dz * len];
    const g = near, b = g.pos.length / 3, tw = 0.006;
    tint(t);
    const point = f => [cx+(p1[0]-cx)*f,cy+(p1[1]-cy)*f+0.74*len*f*(1-f),cz+(p1[2]-cz)*f];
    const segments = 2;
    for (let e = 0; e <= segments; e++) {
      const P = point(e/segments), w = tw*(1-0.62*e/segments);
      for (let j = 0; j < 3; j++) {
        const a = j / 3 * Math.PI * 2; const ox = -Math.sin(side) * Math.cos(a) * w, oz = Math.cos(side) * Math.cos(a) * w, oy = Math.sin(a) * w;
        g.pos.push(P[0] + ox, P[1] + oy, P[2] + oz); g.nrm.push(ox / w, oy / w, oz / w); g.uv.push(0.5, 0.5); g.col.push(cc.r * 0.9, cc.g * 0.9, cc.b * 0.9); g.at.push(-t);
      }
    }
    for (let ring=b; ring<b+3*segments; ring+=3) for(let j=0;j<3;j++) {
      const a=ring+j, c=ring+(j+1)%3;
      g.idx.push(a,a+3,c,c,a+3,c+3);
    }
    const nS = 3 + Math.floor(rnd() * 2);
    for (let s = 0; s < nS; s++) {
      const f = s === nS - 1 ? 1 : 0.25 + 0.75 * (s + rnd() * 0.5) / nS;
      leafSpots.push([...point(f), t, side + (s % 2 ? -0.83 : 0.83)]);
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
      const s = (0.33 + rnd() * 0.13) * (1.08 + 0.08 * t) * mul;
      const yaw = dir - Math.PI / 2 + (rnd() - 0.5) * 1.35, rx = Math.cos(yaw), rz = Math.sin(yaw);
      const out = 0.35 + rnd() * 1.3; // how far the spray tips away from vertical (many held out almost level)
      const dX = -rz * out, dZ = rx * out, dY = -1, dl = Math.hypot(dX, dY, dZ);
      const cell = Math.floor(rnd() * 4), u0 = (cell % 2) * 0.5, v1 = 1 - Math.floor(cell / 2) * 0.5;
      // Only long sprays need a second quad to resolve their bend.
      const rows = mul === 1 && s > 0.51 ? 2 : 1;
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
  const mat = new THREE.MeshStandardMaterial({ map: culmTexture(), vertexColors: true, roughness: 0.97, envMapIntensity: 0.08, alphaToCoverage:true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCulmDay = crownDay;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aT; varying float vT; varying float vSeed; varying vec3 vCulmAxis;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vT = aT; // Negative values mark only the fine branches.
        #ifdef USE_INSTANCING
          vSeed = dot(instanceMatrix[3].xz, vec2(0.173, 0.291));
          vCulmAxis = normalize(mat3(modelViewMatrix) * instanceMatrix[1].xyz);
        #else
          vSeed = 0.0;
          vCulmAxis = normalize(modelViewMatrix[1].xyz);
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform bool uCulmDay; varying float vT; varying float vSeed; varying vec3 vCulmAxis;
        float cuH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cuN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(cuH(i), cuH(i+vec2(1,0)), f.x), mix(cuH(i+vec2(0,1)), cuH(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `vec4 cuT = texture2D(map, vec2(vMapUv.x + vSeed, vMapUv.y)); diffuseColor.rgb *= cuT.r * 1.02;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + vCulmAxis * ((cuT.g - 0.50196) * 1.35));`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vT < 0.0) {
          float twigDist = length(vViewPosition);
          if (twigDist >= 11.0) discard;
          diffuseColor.a *= 1.0-smoothstep(8.0,11.0,twigDist);
        }
        { vec2 sp = vec2(vMapUv.x * 7.0 + vSeed * 3.1, vMapUv.y * 2.2 + vSeed * 7.7);
          float spot = smoothstep(0.58, 0.78, cuN(sp) * 0.7 + cuN(sp * 3.1) * 0.3) * (1.0 - smoothstep(0.12, 0.5, vT));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.18, 0.20, 0.16), spot * 0.22);
          diffuseColor.rgb *= 1.0 - cuT.b * 0.45;
          float pw = 0.13 + 0.12 * cuH(vec2(floor(vMapUv.y), vSeed));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.29, 0.32, 0.28), cuT.a * pw * (1.0 - 0.7 * smoothstep(0.5, 1.0, vT))); }`)
      .replace('#include <opaque_fragment>', `
        // Bound daylight gain while retaining the node and longitudinal grain.
        float gain = totalDiffuse.g / max(0.001,diffuseColor.g);
        float node = abs(fract(vMapUv.y+0.5)-0.5);
        float ring = vT < 0.0 ? 1.0 : mix(0.62,1.0,smoothstep(0.01,0.045,node));
        float gray = dot(diffuseColor.rgb,vec3(0.2126,0.7152,0.0722));
        outgoingLight = mix(diffuseColor.rgb,vec3(gray),uCulmDay ? 0.4475 : 0.35)*ring*(1.10*gain/(gain+0.65));
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'bamboo-culm';
  return mat;
}
// Leaf sprays thin out with distance (each survivor grows to keep the canopy's coverage).
function bambooLeafMaterial() {
  const mat = new THREE.MeshStandardMaterial({ map: bambooLeafTexture(), color: 0x5c7448, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, envMapIntensity: 0.6 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBambooDay = crownDay;
    sh.uniforms.uBambooWet = wetUniform;
    sh.fragmentShader = 'uniform bool uBambooDay; uniform float uBambooWet;\n' + sh.fragmentShader
      .replace('#include <opaque_fragment>', `
        vec3 dryLeaf = outgoingLight * vec3(1.02, 0.85, 1.0);
        dryLeaf.g *= 1.17;
        #if NUM_DIR_LIGHTS > 0
          float daylight = smoothstep(0.3,6.0,directionalLights[0].color.g);
          float back = 1.0-smoothstep(-0.55,0.3,dot(normal,directionalLights[0].direction));
          vec3 transmitted = diffuseColor.rgb * vec3(1.07,1.10,0.68) * (0.35+0.15*back);
          vec3 shade = clamp(transmitted,vec3(0.054,0.081,0.027),vec3(0.095,0.13,0.049));
          float shadow = 1.0-smoothstep(0.052,0.103,dryLeaf.g);
          shade *= vec3(1.0+0.07*back,1.0+0.05*back,1.0);
          dryLeaf = mix(dryLeaf,min(mix(dryLeaf,max(dryLeaf,shade),shadow),vec3(0.168,0.253,0.076)),daylight);
        #endif
        outgoingLight = mix(dryLeaf,
          totalDiffuse * vec3(0.82, 1.14, 0.68) + totalSpecular * vec3(0.22, 0.32, 0.20), uBambooWet);
        if (uBambooDay) {
          float grey = dot(outgoingLight,vec3(0.2126,0.7152,0.0722));
          outgoingLight = min(mix(outgoingLight,vec3(grey),0.15),vec3(0.121,0.174,0.056));
        }
        #include <opaque_fragment>`);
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
  mat.customProgramCacheKey = () => 'bamboo-leaf-wet';
  return mat;
}

function bambooMeshes(mats) {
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
    groups[Math.floor(rnd() * groups.length)].push(new THREE.Matrix4().compose(p, tilt.multiply(q), s.setScalar(sc)));
  }
  const culmMat = windify(culmMaterial(), WIND.bamboo);
  const leaves = () => foliageLit(windify(bambooLeafMaterial(), { ...WIND.bamboo, ...LEAF_FLUTTER }), { trans: 0 });
  const leafMat = leaves(), farLeafMat = leaves();
  groups.forEach((family, v) => {
    if (!family.length) return;
    const tpl = bambooTemplate(v);
    const mk = (geo, mat, name, snow) => {
      const im = new THREE.InstancedMesh(geo, mat, family.length);
      im.castShadow = im.receiveShadow = true; im.userData.snowAmt = snow; im.name = name;
      skipOverridePasses(im);out.push(im);
      return im;
    };
    const cm = mk(tpl.culm, culmMat, 'bamboo-culms', 0.3), lm = mk(tpl.leaves, leafMat, 'bamboo-leaves', 0.5);
    const cf = mk(tpl.culmFar, culmMat, 'bamboo-culms-far', 0.3), lf = mk(tpl.leavesFar, farLeafMat, 'bamboo-leaves-far', 0.5);
    fadeNearLeaves(lm);
    lodSet(family, [cm, lm], [cf, lf], 23, [[0.1, 0.04], [0.09, 0.05]]);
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
    roughness: kind === 'banana' ? 0.93 : 0.91, envMapIntensity: kind === 'banana' ? 0.3 : 0.14,
  });
  if (kind === 'reed') {
    lm0.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float plume = smoothstep(0.65,0.79,vMapUv.y)*smoothstep(0.36,0.73,sampledDiffuseColor.g);
        vec3 blade = vec3(0.069,0.113,0.038)*(0.57+sampledDiffuseColor.g);
        diffuseColor.rgb = diffuse * mix(blade,vec3(0.391,0.332,0.223),plume);`)
        .replace('#include <opaque_fragment>',`
          outgoingLight = min(totalDiffuse, mix(vec3(0.125,0.173,0.068),vec3(0.228,0.190,0.125),plume));
          #include <opaque_fragment>`);
    };
    lm0.customProgramCacheKey = ()=> 'reed-blades';
  }
  const leafMat = windify(a2c(lm0), WIND[kind]);
  const im = new THREE.InstancedMesh(geo, kind === 'banana' ? foliageLit(leafMat, { keepFaces: true, trans: 0.22 }) : foliageLit(leafMat, { trans: 0.12 }), mats.length);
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
function petalMesh(mats, wind) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.5);
  shape.bezierCurveTo(-0.43, -0.16, -0.45, 0.64, -0.03, 0.41);
  shape.bezierCurveTo(0.31, 0.73, 0.53, 0.02, 0, -0.5);
  const geo = new THREE.ShapeGeometry(shape, 5).rotateX(-Math.PI / 2);
  const count = Math.round(mats.length * 0.4);
  const material = new THREE.MeshStandardMaterial({ color: '#e8c9cc', roughness: 0.6, side: THREE.DoubleSide });
  const im = new THREE.InstancedMesh(geo, windify(material, wind), count);
  // Follow shallow contours. Prefer pockets enclosed by land on several sides.
  const banks = mats.map(m => {
    const { x, z } = new THREE.Vector3().setFromMatrixPosition(m);
    const depth = waterDepthMetric(x,z);
    const dx = waterDepthMetric(x+0.5,z) - waterDepthMetric(x-0.5,z);
    const dz = waterDepthMetric(x,z+0.5) - waterDepthMetric(x,z-0.5);
    const a = Math.atan2(dz,dx);
    const pocket = [0,1,2,3,4,5,6,7].filter(k =>
      waterDepthMetric(x+2*Math.cos(k*Math.PI/4), z+2*Math.sin(k*Math.PI/4)) < 0).length;
    return { x, z, a, rank: depth - pocket * 0.25 };
  }).sort((a,b) => a.rank - b.rank);
  for (let i = 0; i < count; i++) {
    const { x, z, a } = banks[Math.floor(i/6)];
    const along = (i%6 - 2.5) * 0.14, across = 0.09 * Math.sin(13.7*i);
    const px = x - along*Math.sin(a) + across*Math.cos(a), pz = z + along*Math.cos(a) + across*Math.sin(a);
    const m = new THREE.Matrix4().makeRotationY(i*2.39996);
    const size = 0.02 + 0.015 * (i*0.618034 % 1);
    m.scale(new THREE.Vector3(size, size, size));
    if (waterDepthMetric(px,pz) > 0.3) m.setPosition(px, 0.03, pz);
    else m.setPosition(x, 0.03, z);
    im.setMatrixAt(i, m);
  }
  im.renderOrder = 2;
  return im;
}

// ---------------------------------------------------------------- 荷叶
// Two layers: floating leaves (浮叶) lying on the water, and standing leaves (立叶) held at varied heights on
// stalks as shallow, wavy-rimmed dishes. Olive green with radiating veins, a dark
// underside; a few withered, curled brown leaves, seed heads (莲蓬) and pink buds. Sizes vary, they overlap.
function lotusTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const C = 256, Rr = 252;
  const gr = g.createRadialGradient(C, C, 6, C, C, Rr);
  gr.addColorStop(0, '#405d2d'); gr.addColorStop(0.12, '#567d30'); gr.addColorStop(0.6, '#5f8a33'); gr.addColorStop(0.95, '#789637'); gr.addColorStop(1, '#809d3d');
  g.fillStyle = gr; g.beginPath(); g.arc(C, C, Rr, 0, Math.PI * 2); g.fill();
  // mottling
  for (let i = 0; i < 60; i++) {
    const x = R(20, 492), y = R(20, 492), r = R(14, 60), dark = Math.random() < 0.5;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, dark ? 'rgba(30,48,36,0.16)' : 'rgba(150,165,120,0.12)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // 14 main veins that fork twice toward the rim
  const vein = (x0, y0, a, len, w, depth) => {
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    g.strokeStyle = `rgba(144,179,105,${0.55 - depth * 0.15})`; g.lineWidth = w;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + Math.cos(a + 1.57) * len * 0.05, (y0 + y1) / 2 + Math.sin(a + 1.57) * len * 0.05, x1, y1); g.stroke();
    if (depth < 2) for (const s of [-1, 1]) vein(x1, y1, a + s * R(0.12, 0.22), len * 0.55, w * 0.6, depth + 1);
  };
  for (let k = 0; k < 14; k++) vein(C, C, (k / 14) * Math.PI * 2 + R(-0.04, 0.04), Rr * 0.55, 2.6, 0);
  g.fillStyle = 'rgba(47,73,32,0.96)'; g.beginPath(); g.arc(C, C, 9, 0, 7); g.fill();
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
function lotusLeafGeo(dish, wave, curl = 0, notch = 0, NR = curl ? 3 : dish >= 0.1 ? 2 : 1) {
  const NA = NR > 1 ? 24 : 20, pos = [], uv = [], idx = [];
  const ph1 = rnd() * 6.28, ph2 = rnd() * 6.28, k1 = 6 + Math.floor(rnd() * 5), k2 = 3;
  for (let i = 0; i <= NR; i++) {
    const r = i / NR;
    for (let j = 0; j <= NA; j++) {
      const a = notch / 2 + (j / NA) * (Math.PI * 2 - notch);
      const rim = r ** 2.2;
      let y = dish * r * r + wave * rim * (Math.sin(a * k1 + ph1) * 0.7 + Math.sin(a * k2 + ph2) * 0.3);
      let x = Math.cos(a) * r, z = Math.sin(a) * r;
      const ripple = 1 + rim * (0.04 * Math.sin(a * k1 + ph2) + 0.065 * Math.cos(a * 3 + ph1));
      x *= ripple; z *= ripple;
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
    if (i) idx.push(k, k + 1, k + NA + 1);
    idx.push(i ? k + 1 : 0, k + NA + 2, k + NA + 1);   // upper face is the front face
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
function lotusLeafMaterial(map = lotusTexture(), vertexColors = false) {
  const mat = new THREE.MeshStandardMaterial({
    map, vertexColors, color: 0xf4f4eb, roughness: 0.89,
    side: THREE.DoubleSide, envMapIntensity: 0.10,
  });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uLotusDay = crownDay;
    sh.fragmentShader = LEAF_SHADE + 'uniform bool uLotusDay;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      // Preserve radial veins and the instance/age tints under the wax layer.
      float gain = totalDiffuse.g / max(diffuseColor.g,0.001);
      outgoingLight = diffuseColor.rgb * (1.25*gain/(gain+0.73));
      vec2 uvLeaf = vMapUv-0.5;
      float rLeaf = length(uvLeaf)*2.0;
      float rim = smoothstep(0.76,0.98,rLeaf);
      float vein = cos(14.0*atan(uvLeaf.y,uvLeaf.x+0.00001))*smoothstep(0.05,0.22,rLeaf);
      outgoingLight *= 1.0+0.08*vein;
      #if NUM_DIR_LIGHTS > 0
        float sun = smoothstep(0.3,6.0,directionalLights[0].color.g);
        outgoingLight += rim*sun*vec3(0.026,0.019,0.004)*abs(dot(normal,directionalLights[0].direction));
        if (gl_FrontFacing && uLotusDay) {
          float grazing = 1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
          float wax = 0.05*grazing*grazing*grazing*smoothstep(0.45,0.85,grazing);
          vec3 leaf = outgoingLight*vec3(1.48,1.66,0.88);
          float grey = dot(leaf,vec3(0.2126,0.7152,0.0722));
          leaf = mix(leaf,vec3(grey),0.10);
          leaf *= 1.0+0.18*(1.0-smoothstep(0.06,0.18,grey));
          vec3 skylight = vec3(0.171,0.215,0.226)*(1.0-0.34*smoothstep(1.1,3.4,gain));
          outgoingLight = mix(leaf,skylight,wax);
        }
        if (!gl_FrontFacing) {
          vec3 back = outgoingLight*0.45;
          vec3 greyGreen = vec3(0.60,0.66,0.50)*max(back.g,0.13*sun);
          outgoingLight = max(mix(back,greyGreen,0.5),(uLotusDay ? 1.0 : sun)*vec3(0.048,0.065,0.032));
        }
      #endif
      if (uLotusDay) outgoingLight = shadeLeaf(outgoingLight,0.0);
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'lotus-leaf4';
  return windify(mat, WIND.lotus);
}
// Add finer winter shoots at the existing forks. Built lazily once.
function bareWood(sp, trunkGeo) {
  const parts = [trunkGeo], bark = sp.t[2] || '#cfc6b8';
  for (const [i, [r, , x, y, z, sy = 1]] of sp.lobes.entries()) {
    const base = trunkGeo.userData.tips[i];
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
  for (let k = 0; k < 15; k++) {
    const a = k * 2.39996, u = k / 14, reach = 0.055 + u * 0.117;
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

// Clip the irregular drifts against the actual shore and bridge alignments.
function lotusPatches(beds, blocked) {
  const bridges = [
    ['ouxiang', [[3,5],[5,12],[-2,18],[-8,26],[-9,28]]],
    ['zhuijin', [[0,7],[-3,10],[-8,7],[-11,8],[-16,5]]],
  ].map(([id, line]) => {
    const p = L.places.find(p => p.id === id), c = Math.cos(p.rot), s = Math.sin(p.rot);
    return line.map(([u,v]) => [p.x + c*u + s*v, p.z - s*u + c*v]);
  });
  const clear = (x,z) => waterDepthMetric(x,z) > 2 && !blocked(x,z,0.65) &&
    bridges.every(line => polyDist(x,z,line) > 1.85) &&
    L.places.every(p => p.id === 'ouxiang' ? Math.abs(x-p.x) > 7.7 || Math.abs(z-p.z) > 5.7 :
      p.id !== 'zhuijin' || Math.hypot(x-p.x,z-p.z) > 9);
  const result = [];
  for (const bed of beds) {
    // Keep contiguous pools of reflected sky between drifts. Sample freely
    // within a ragged shoreline and suppress close duplicates with a hash grid.
    const cells = new Map();
    const field = (x,z) => 0.24*Math.sin(0.52*x+Math.sin(z*0.42))
      + 0.22*Math.cos(0.65*z+0.27*x) + 0.14*Math.sin(1.63*x-1.27*z);
    for (let i=0;i<bed.r*bed.r*34;i++) {
      const x = bed.x+(rnd()-0.5)*2.5*bed.r, z = bed.z+(rnd()-0.5)*2.5*bed.r;
      const d = Math.hypot(x-bed.x,z-bed.z)/bed.r, wave = field(x,z);
      if (d>0.94+0.46*wave || !clear(x,z)) continue;
      const shore = 1-sstep(2,10,waterDepthMetric(x,z));
      const pier = Math.max(...bridges.map(line=>1-sstep(2,7,polyDist(x,z,line))));
      const density = 0.55+0.38*(1-sstep(0.4,0.8,d))+wave+0.24*shore+0.31*pier-0.26*d;
      if (density < 0.1 || rnd()>density) continue;
      const u=Math.floor(x*3), v=Math.floor(z*3);
      let close=false;
      for(let a=u-1;a<=u+1;a++) for(let b=v-1;b<=v+1;b++) {
        const pt=cells.get(a*4096+b);
        if(pt && (x-pt[0])**2+(z-pt[1])**2<0.105) close=true;
      }
      if(close) continue;
      cells.set(u*4096+v,[x,z]);
      result.push([x,z,Math.max(sstep(0.57,1.03,d),1-sstep(0.05,0.49,density))]);
    }
  }
  return result;
}

function lotusMeshes(beds, blocked) {
  const leafMat = lotusLeafMaterial();
  const floatM = [], standM = [], rollM = [], rimM = [], witherM = [], stalkM = [], budM = [], podM = [];
  const E = new THREE.Euler();
  const stalk = (x, z, h, tx = 0, tz = 0) => {
    // from the pond bed to the leaf, a slight lean toward the leaf offset
    const l = Math.hypot(tx, h + 0.4, tz), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(tx, h + 0.4, tz).normalize());
    stalkM.push(new THREE.Matrix4().compose(new THREE.Vector3(x - tx, -0.4, z - tz), q, new THREE.Vector3(1, l, 1)));
  };
  let nextHead = 6+Math.floor(5*rnd());
  for (const [x,z,edge] of lotusPatches(beds, blocked)) {
    const q = rnd(), size = rnd();
    const r = 0.18+0.37*size**0.78+0.17*(1-edge);
    const standing = q<0.70;
    const h = standing ? 0.22+1.04*rnd()+(q<0.13 ? 0.24 : 0) : 0.025+rnd()*0.018;
    E.set((rnd()-0.5)*(q<0.13 ? 1.9 : standing ? 1.04 : 0.05),rnd()*6.28,0,'YXZ');
    const list = q<0.13 ? rollM : q<0.25 ? rimM : q<0.35 ? witherM : standing ? standM : floatM;
    list.push(new THREE.Matrix4().compose(new THREE.Vector3(x,h,z), new THREE.Quaternion().setFromEuler(E),
      new THREE.Vector3(r, r*(0.9+rnd()*0.18), r*(0.89+0.11*rnd()))));
    if (standing) stalk(x,z,h,(rnd()-0.5)*0.26,(rnd()-0.5)*0.26);
    if (--nextHead === 0) {
      nextHead = 6+Math.floor(5*rnd());
      const state = rnd(), heads = state<0.19 ? podM : budM;
      const y = Math.max(1.14,h+0.32)+rnd()*0.23;
      const head = new THREE.Matrix4().makeRotationY(x*7).setPosition(x+0.24,y,z-0.22);
      if (state>=0.19 && state<0.51) head.scale(new THREE.Vector3(0.34,1.28,0.34));
      heads.push(head);
      stalk(x+0.24,z-0.22,y);
    }
  }
  const out = [];
  // At garden scale the vein map averages out. Bake broader variations
  // into the existing twenty rim vertices, keeping the centre in shade.
  const distant = (dish, wave) => {
    const geo = lotusLeafGeo(dish, wave, 0, 0.14, 1);
    const pos = geo.attributes.position, colors = [];
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getZ(i), pos.getX(i));
      const r = 0.97 + 0.09 * Math.sin(7*a + dish) + 0.055 * Math.cos(5*a);
      pos.setXYZ(i, pos.getX(i)*r, pos.getY(i), pos.getZ(i)*r);
      const v = i === 0 ? 0.48 : 0.81 + 0.21 * Math.sin(3*a) + 0.14 * Math.cos(7*a);
      colors.push(v, v, v);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  };
  const distantLeaf = distant(0.16, 0.105);
  const distantBowl = distant(0.36, 0.14);
  const distantMat = lotusLeafMaterial(leafMat.map,true);
  const mk = (name, geo, mat, list, order, tint) => {
    if (!list.length) return;
    const level = (geometry, suffix) => {
      const im = new THREE.InstancedMesh(geometry, suffix && mat === leafMat ? distantMat : mat, list.length);
      im.name = 'lotus-' + name + suffix;
      im.userData.lotus = true;
      im.renderOrder = order; im.castShadow = !suffix && order === 0; im.receiveShadow = true;
      out.push(im);
      return im;
    };
    const near = level(geo, ''), far = tint ? [level(order === 0 ? distantBowl : distantLeaf, '-far')] : [];
    // The colour array is indexed by original placement before LOD compaction.
    lodSet(list, [near], far, 36, tint ? [tint] : []);
  };
  const green = [0.06, 0.025];
  // Compensate for the green vein map in linear RGB. Share the same
  // geometry at both ages, using only vertex colour for patchy dry rims.
  const dry = new THREE.Color('#7d734a');
  const mapMean = new THREE.Color('#709337');
  dry.setRGB(dry.r / mapMean.r, dry.g / mapMean.g, dry.b / mapMean.b);
  const curled = lotusLeafGeo(0.22, 0.12, 0.83, 0.3);
  const ageLeaf = (geo) => {
    const uv = geo.attributes.uv, colors = [];
    for (let i = 0; i < uv.count; i++) {
      const x = uv.getX(i) - 0.5, y = uv.getY(i) - 0.5, a = Math.atan2(y, x);
      const spot = sstep(0.31, 0.49, Math.hypot(x, y) + 0.12 * Math.sin(5*a) + 0.09 * Math.cos(3*a));
      const c = new THREE.Color(1,1,1).lerp(dry, spot * 0.86);
      colors.push(c.r, c.g, c.b);
    }
    return geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  };
  mk('float', lotusLeafGeo(0.08, 0.057), leafMat, floatM, 2, green);
  mk('stand', lotusLeafGeo(0.36, 0.14), leafMat, standM, 0, green);
  mk('roll', lotusLeafGeo(0.32, 0.11, 1.85, 0.18, 5), leafMat, rollM, 0, green);
  mk('rim', lotusLeafGeo(0.2,0.14,0.58,0.12), leafMat, rimM, 0, [0.14, 0.04]);
  mk('wither', ageLeaf(curled), distantMat, witherM, 0, [0.12, 0.03]);
  mk('stem', new THREE.CylinderGeometry(0.011, 0.016, 1, 4, 1, true).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#5d6e45', roughness: 0.8 }), stalkM, 0);
  const bud = openLotus();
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
