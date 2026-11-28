// Height field for the garden: hills, the 沁芳 stream network, the central pond, stone paths.
import * as THREE from 'three';
import { texSet, wetUniform, WET_GLSL, WET_APPLY } from './pbr.js';
import L from './layout.json';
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

// Signed "how far into water" measure: > 0 inside water, metres from the bank.
export function waterDepthMetric(x, z) {
  const p = L.water.pond;
  const e = Math.hypot((x - p.cx) / p.rx, (z - p.cz) / p.rz);
  let m = (1 - e) * Math.min(p.rx, p.rz) + noise(x, z) * 1.5;
  for (const s of L.water.streams) m = Math.max(m, s.width / 2 - polyDist(x, z, s.pts) + noise(x * 2, z * 2) * 0.5);
  return m;
}

// Flatten zones: [x, z, halfW, halfD, rot, level]
const flats = [];
export function addFlat(x, z, hw, hd, rot = 0, level = null) {
  const lv = level ?? rawHeight(x, z);
  flats.push({ x, z, hw, hd, rot, level: lv });
  return lv;
}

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
  return h * (1 - k) + WATER_BED * k;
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
const path = new THREE.Color('#bdb5a2'), bank = new THREE.Color('#4f4b3c'), rockC = new THREE.Color('#7f7d6c');
const field = new THREE.Color('#8a9c48'), field2 = new THREE.Color('#5e5036');
const wildG = new THREE.Color('#5a6a42'), wildD = new THREE.Color('#6f6e4c'), wildE = new THREE.Color('#5f5946'), wildL = new THREE.Color('#4a5a3a');

// Outside the wall: rough grass, dry stalks and bare earth in large, soft patches.
function outsideColor(c, x, z) {
  const n1 = fbm(x * 0.018 + 11, z * 0.018 - 4), n2 = fbm(x * 0.06 - 2, z * 0.06 + 8);
  // field strips (farmland beyond the wall) in a few directions, softly broken up
  const n3 = fbm(x * 0.004 - 5, z * 0.004 + 2), ang = Math.floor(n3 * 4) * 0.7, u = x * Math.cos(ang) + z * Math.sin(ang);
  const strip = vhash(Math.floor(u / 28), Math.floor(n3 * 4) + 7);
  c.copy(wildG).lerp(wildD, smooth(0.45, 0.7, n1)).lerp(wildL, smooth(0.5, 0.25, n1) * 0.8).lerp(wildE, smooth(0.55, 0.75, n2) * 0.6);
  const d = Math.max(Math.abs(x) - 200, Math.abs(z) - 170);
  if (d > 40) c.lerp(strip < 0.4 ? wildL : strip < 0.75 ? wildG : wildE, 0.6 * smooth(40, 120, d) * (0.6 + 0.4 * n2));
  return desat(c, 0.14);
}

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
    const inside = Math.abs(x) < L.bounds.x[1] && Math.abs(z) < L.bounds.z[1];
    if (!inside) outsideColor(c, x, z);
    const hillness = y - GROUND;
    if (hillness > 3) c.lerp(rockC, smooth(4, 10, hillness) * 0.3 * (0.4 + 0.6 * f3));
    // fields of 稻香村 ("分畦列亩")
    const fx = x - (village.x - 30), fz = z - (village.z + 30);
    if (fx > -20 && fx < 22 && fz > -6 && fz < 22) desat(c.copy(Math.floor((fx + 20) / 3) % 2 ? field : field2).lerp(grass, 0.15), 0.25);
    const w = waterDepthMetric(x, z);
    if (w > -2.2 && w < 1) c.lerp(bank, 0.75 * smooth(-2.2, -0.8, w));   // 湿泥: dark wet mud at the waterline
    let pd = Infinity; for (const p of L.paths) pd = Math.min(pd, polyDist(x, z, p));
    if (pd < 1.4) c.lerp(path, 1 - smooth(0.9, 1.4, pd));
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
  const soil = texSet('forest_ground_06'), litter = texSet('forest_leaves_02'), slab = texSet('large_grey_tiles'), mud = texSet('nature/brown_mud_leaves_01'), turf = texSet('nature/leafy_grass');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSoil: { value: soil.map }, uSoilN: { value: soil.normal }, uLit: { value: litter.map }, uLitN: { value: litter.normal },
      uSlab: { value: slab.map }, uSlabN: { value: slab.normal }, uSlabO: { value: slab.orm }, uMud: { value: mud.map }, uMudN: { value: mud.normal }, uTurf: { value: turf.map }, uTurfN: { value: turf.normal },
      uWet: wetUniform, uTSnow: snowUniform, uCanopy: groundUniforms.uCanopy });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMask; varying vec4 vMask; varying vec3 wpW; varying vec3 wnW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = aMask; wpW = (modelMatrix * vec4(transformed, 1.0)).xyz; wnW = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSoil, uSoilN, uLit, uLitN, uSlab, uSlabN, uSlabO, uMud, uMudN, uTurf, uTurfN, uCanopy; uniform float uTSnow; varying vec4 vMask; varying vec3 wpW; varying vec3 wnW;\n'
        // rain: only the stone paths take a sheen / mirror; grass and soil just darken (pbr.js multiplies its wet sheen by this)
        + '#define WET_SHEEN_K (0.1 + 0.9 * smoothstep(0.15, 0.85, vMask.x))\n' + WET_GLSL)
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
        float can = (cuv.x > 0.0 && cuv.x < 1.0 && cuv.y > 0.0 && cuv.y < 1.0) ? texture2D(uCanopy, cuv).r : 0.0;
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
        g = mix(g, mix(mudC * vec3(0.9, 0.9, 0.84), lawn * 0.7, 0.4), under * 0.6);
        g *= mix(1.0, 0.74, smoothstep(0.25, 1.0, can));
        // trodden earth beside the paths; dirt roads outside the wall (through the main gate, and along the south wall)
        float rdA = (wpW.z > ${L.bounds.z[1]}.0 - 1.0) ? 1.0 - smoothstep(1.6, 3.0, abs(wpW.x - 4.0 * sin(wpW.z * 0.013))) : 0.0;
        float rdB = 1.0 - smoothstep(1.8, 3.4, abs(wpW.z - ${L.bounds.z[1] + 18}.0 - 3.0 * sin(wpW.x * 0.011)));
        float road = max(rdA, rdB) * (0.75 + 0.25 * wtNoise(tw * 0.9));
        float trod = clamp(max(vMask.w * (0.45 + 0.55 * wtNoise(tw * 0.7)), road), 0.0, 1.0);
        g = mix(g, soilC * vec3(1.05, 1.0, 0.92), vMask.w * 0.8 * (0.45 + 0.55 * wtNoise(tw * 0.7)));
        g = mix(g, dot(soilC, vec3(0.333)) * vec3(1.5, 1.4, 1.22), road * 0.85);   // dusty, pale cart tracks
        vec3 slabC = texture2D(uSlab, tw * 0.45, mb * 0.6).rgb * 0.92;
        float pathK = smoothstep(0.15, 0.85, vMask.x);
        g = mix(g, slabC, pathK);
        g = mix(g, g * vec3(0.5, 0.52, 0.46), vMask.y * 0.85);  // damp, dark mud toward the water
        g = mix(g, litC * vec3(0.5, 0.62, 0.38), vMask.z * 0.5);  // moss under the walls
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
        roughnessFactor = mix(0.95, 0.55 + 0.4 * texture2D(uSlabO, tw * 0.45).g, pathK);
        roughnessFactor = mix(roughnessFactor, 0.32, vMask.y * 0.9);
        roughnessFactor = mix(roughnessFactor, 0.8, snowK);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (detK < 0.995) { vec3 tn = mix(texture2D(uTurfN, tw * 0.33).xyz, texture2D(uSoilN, tw * 0.28).xyz, max(bare * 0.6, trod));
          tn = mix(tn, texture2D(uMudN, mat2(0.8, -0.6, 0.6, 0.8) * tw * 0.16).xyz, under * 0.8);
          tn = mix(tn, texture2D(uSlabN, tw * 0.45).xyz, pathK) * 2.0 - 1.0;
          tn.xy *= 1.0 - snowK * 0.85;
          tn.xy *= 1.0 - detK;
          vec3 wN = normalize(wnW + vec3(tn.x, 0.0, -tn.y) * 0.9);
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
      // the outer skirt dissolves into the haze toward its rim, so the land never shows an edge
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(700.0, 1450.0, max(abs(wpW.x), abs(wpW.z))));
        #endif`);
  };
  mat.customProgramCacheKey = () => 'terrain-pbr4';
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
