// 草地：在相机周围一块随相机平移的方形区域里铺几十万根草叶（GPU 实例化，顶点着色器里摆风）。
// 每根草叶在世界里的位置是固定的（按瓦片取整平移），走动时不会"游动"。
// 哪里长草由三张贴图决定：
//   ground  —— 地形网格的颜色 + 高度（直接取 terrain 几何的顶点数据）
//   mask    —— 地形的 aMask（石子路、湿岸、苔藓）
//   occ     —— 从正上方把建筑、铺地、桥、驳岸石正交渲染一次得到的"顶面高度"，有东西压着的地方不长草
import * as THREE from 'three';
import L from './layout.json';
import { pathField } from './paths.js';
import { floraUniforms } from './flora.js';
import { groundUniforms, PAVE, MOSS, WELL_GLSL } from './terrain.js';
import { snowUniform } from './snow.js';
import { wetUniform } from './pbr.js';

const TILE = 76;          // 野花方块边长（米），以相机为中心
const FADE = [22, 34];    // 野花在这个距离区间内逐渐变小消失
// 草：每个实例是一丛 3–5 片弯叶（几何里 5 片，按实例随机收掉 0–2 片）。两层：
//   near —— 26 m 方块、0–12 m 高密度细叶；far —— 56 m 方块、12–30 m 稀一些但更宽的叶补覆盖率，远端向地表色收敛。
// 草叶总数上限：(N_NEAR + N_FAR) × 5 ≤ 230k。
const BLADES_PER_CLUMP = 5;
const NEAR = { tile: 26, fade: [10, 13], n: 18000 };
const FAR = { tile: 56, fade: [23, 29], n: 28000 };
const N_FLOWER = 12000;

function gridTextures(terrain) {
  const g = terrain.geometry, p = g.parameters;
  const nx = p.widthSegments + 1, nz = p.heightSegments + 1;
  const pos = g.attributes.position, col = g.attributes.color, mask = g.attributes.aMask;
  const a = new Float32Array(nx * nz * 4), b = new Float32Array(nx * nz * 4);
  for (let i = 0; i < nx * nz; i++) {
    a[i * 4] = col.getX(i); a[i * 4 + 1] = col.getY(i); a[i * 4 + 2] = col.getZ(i); a[i * 4 + 3] = pos.getY(i);
    b[i * 4] = mask.getX(i); b[i * 4 + 1] = mask.getY(i); b[i * 4 + 2] = mask.getZ(i); b[i * 4 + 3] = 1;
  }
  const mk = (d) => { const t = new THREE.DataTexture(d, nx, nz, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return { ground: mk(a), mask: mk(b), W: p.width, D: p.height, nx, nz };
}

// Top-down orthographic pass: r = world-space height of the highest surface, g = 1 where anything was drawn.
function occlusionTexture(renderer, occluders, W, D) {
  const res = 4; // texels per metre
  const rt = new THREE.WebGLRenderTarget(W * res, D * res, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, D / 2, -D / 2, 1, 400);
  cam.position.set(0, 200, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
  const s = new THREE.Scene();
  s.overrideMaterial = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: `#include <common>
      varying float vY;
      void main() {
        #include <begin_vertex>
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp; vY = wp.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vY, 1.0, 0.0, 1.0); }',
  });
  const parents = occluders.map((o) => [o, o.parent]);
  for (const o of occluders) s.add(o);
  const prevTarget = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  const prevShadow = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
  renderer.render(s, cam);
  renderer.setRenderTarget(prevTarget); renderer.setClearColor(prevClear, prevAlpha);
  renderer.shadowMap.enabled = prevShadow;
  for (const [o, p] of parents) p ? p.add(o) : s.remove(o);
  return rt.texture;
}

// One clump: BLADES_PER_CLUMP tapered blades, each 3 segments + tip, x ∈ [-0.5, 0.5], y ∈ [0, 1];
// position.z carries the blade index (the vertex shader fans, bends and sizes each blade).
function clumpGeometry() {
  const ys = [0, 0.32, 0.66, 1], ws = [0.9, 1, 0.62, 0];
  const pos = [], idx = [];
  for (let b = 0; b < BLADES_PER_CLUMP; b++) {
    const o = pos.length / 3;
    for (let i = 0; i < 3; i++) pos.push(-0.5 * ws[i], ys[i], b, 0.5 * ws[i], ys[i], b);
    pos.push(0, 1, b);
    for (let i = 0; i < 2; i++) { const a = o + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    idx.push(o + 4, o + 5, o + 6);
  }
  return { pos, idx };
}
function flowerGeometry() {
  // thin stem quad + a small upward-facing hexagonal head (centre vertex carries the eye); y ≥ 0.81 marks the head
  const pos = [-0.12, 0, 0, 0.12, 0, 0, -0.12, 0.8, 0, 0.12, 0.8, 0, 0, 0.95, 0];
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; pos.push(Math.cos(a) * 0.5, 0.88 + Math.sin(a) * 0.025, Math.sin(a) * 0.5); }
  const idx = [0, 1, 2, 1, 3, 2];
  for (let k = 0; k < 6; k++) idx.push(4, 5 + k, 5 + (k + 1) % 6);
  return { pos, idx };
}

function instanced({ pos, idx }, n, seed) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(idx);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const off = new Float32Array(n * 2), rnd = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { off[i * 2] = r(); off[i * 2 + 1] = r(); for (let k = 0; k < 4; k++) rnd[i * 4 + k] = r(); }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
  g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rnd, 4));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return g;
}

const COMMON = /* glsl */`
  ${WELL_GLSL}
  uniform sampler2D uGround, uMask, uOcc, uCanopy;
  uniform float uGSnow, uGWet, uGrassSeason;
  uniform vec4 uGrid;   // W, D, nx, nz
  uniform float uTile, uFade0, uFade1, uTime, uWind;
  uniform vec4 uBounds; // xmin, xmax, zmin, zmax (garden wall)
  attribute vec2 aOff; attribute vec4 aRnd;
  uniform sampler2D uPaveT, uPath;
  varying vec3 vGCol; varying float vGH;
  float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }
  vec2 gridUV(vec2 xz) {
    vec2 t = (xz + 0.5 * uGrid.xy) / uGrid.xy;
    return (t * (uGrid.zw - 1.0) + 0.5) / uGrid.zw;
  }
`;

function grassMaterial(u, mode) {
  const flower = mode === 'flower', far = mode === 'far';
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.5 });
  // grass blades are never wet-aware (no fog-coloured sheen in rain): they only darken via uGWet
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, floraUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + COMMON + '\nvec3 gWorld; vec3 gN;')
      .replace('#include <beginnormal_vertex>', /* glsl */`
        // ---- place this blade in the world (fixed world spot, wrapped into the tile around the camera)
        vec2 gP = aOff * uTile;
        vec2 gC = cameraPosition.xz;
        gP += uTile * floor((gC - gP) / uTile + 0.5);
        gP += (vec2(aRnd.z, aRnd.w) - 0.5) * 0.08;
        vec4 g0 = texture2D(uGround, gridUV(gP));
        vec4 m0 = texture2D(uMask, gridUV(gP));
        vec2 ouv = vec2((gP.x + 0.5 * uGrid.x) / uGrid.x, (0.5 * uGrid.y - gP.y) / uGrid.y);
        vec4 o0 = texture2D(uOcc, ouv);
        float gy = g0.a;
        float dist = distance(vec3(gP.x, gy, gP.y), cameraPosition);
        float keep = 1.0 - smoothstep(uFade0, uFade1, dist);
        keep *= step(uBounds.x, gP.x) * step(gP.x, uBounds.y) * step(uBounds.z, gP.y) * step(gP.y, uBounds.w);
        float verge = texture2D(uPath, gP / uGrid.xy + 0.5).r * 4.0 - 2.0;
        // Individual tufts return sporadically through the trodden shoulder.
        keep *= smoothstep(0.025, 0.16 + 0.26 * aRnd.y, verge);
        keep *= 1.0 - step(0.5, texture2D(uPaveT, (gP + 0.5 * uGrid.xy) / uGrid.xy).r) * (1.0 - smoothstep(0.36, 0.44, m0.y)); // paved yards (same rectangles and water fade as terrain.js)
        float bankK = smoothstep(0.3, 0.75, m0.y);            // wet bank toward water: sedge-like, taller and darker
        keep *= 1.0 - smoothstep(0.92, 1.0, m0.y) * 0.8;
        keep *= step(0.55, gy);                               // under water
        // Filtered occupancy is fractional on the outer 25 cm of a stone or slab.
        // Restore unpremultiplied height, then taper both the blade and its lateral reach.
        float obstacle = smoothstep(0.025, 0.48, o0.g) * smoothstep(0.01, 0.065, o0.r / max(0.001, o0.g) - gy);
        keep *= (1.0 - obstacle) * (1.0 - wellWear(gP));
        // ground cover, not a carpet: grass grows in tussocks and drifts, thins out under tree canopies
        float can = texture2D(uCanopy, (gP + 0.5 * uGrid.xy) / uGrid.xy).r;
        keep *= 1.0 - smoothstep(0.2, 0.7, can) * 0.85;
        float patchN = gNoise(gP * 0.35) * 0.65 + gNoise(gP * 1.3) * 0.35;
        float clump = gNoise(gP * 0.55 + 11.0) * 0.55 + gNoise(gP * 2.3) * 0.45;
        ${flower ? `
        float fl = 0.08 + smoothstep(0.55, 0.75, gNoise(gP * 0.21 + 7.0));   // flowers come in drifts
        keep *= step(aRnd.x, fl * (uGrassSeason < 1.5 ? 0.45 : 0.06)) * (1.0 - step(0.02, uGSnow)) * (1.0 - step(2.5, uGrassSeason));
        float gh = (0.14 + 0.14 * aRnd.y) * keep;
        float gw = (0.045 + 0.025 * aRnd.w) * keep;` : `
        // ---- one clump of 3–5 blades: which blade this vertex belongs to, and that blade's own randoms
        float bi = position.z;
        float bh1 = gHash(aRnd.xy * 91.7 + bi * 1.37), bh2 = gHash(aRnd.zw * 53.1 + bi * 2.91), bh3 = gHash(aRnd.yz * 17.3 + bi * 4.13);
        keep *= step(bi, 2.0 + floor(aRnd.w * 2.999));            // 3, 4 or 5 blades
        keep *= step(0.06 + 0.3 * (aRnd.y - 0.5), clump);         // tussocks and drifts, gaps between them
        ${far ? `
        float nearIn = smoothstep(10.0, 13.0, dist);  // hand over from the near layer (10–13 m)
        keep *= nearIn;` : ''}
        float gh = (0.24 + 0.34 * patchN * patchN + 0.16 * aRnd.y) * (0.8 + 0.5 * smoothstep(0.45, 0.8, clump)) * (1.0 - 0.45 * m0.z) * mix(0.25, 1.0, smoothstep(0.08, 0.86, verge + 0.24 * (clump - 0.5)));
        gh *= 0.55 + 0.6 * bh1;                                   // blades of one clump differ in length
        // Grass is worn down beneath the peach trees and around the flower grave.
        float clearing = min(distance(gP, vec2(147.1, -109.25)), distance(gP, vec2(166.3, -96.0)));
        gh *= mix(0.12, 0.78, smoothstep(0.8, 3.9, clearing + patchN * 0.55));
        gh *= 1.0 + bankK * (0.84 + 0.64 * aRnd.z);
        gh *= (1.0 - 0.75 * uGSnow) * (uGrassSeason > 2.5 ? 0.52 : 1.0);   // buried in snow
        gh *= keep;
        float gw = ${far ? '(0.09 + 0.05 * bh2) * (0.7 + 0.3 * keep)' : '(0.024 + 0.018 * bh2) * (0.6 + 0.4 * keep)'};
        `}
        ${flower ? `
        float ang = aRnd.x * 6.2831;
        vec2 dir = vec2(cos(ang), sin(ang));
        float gust = gNoise(gP * 0.08 + vec2(uTime * 0.35, uTime * 0.12));
        float sway = (0.25 + 0.75 * gust) * (0.12 + 0.05 * sin(uTime * 2.4 + aRnd.y * 6.0)) * uWind;
        float lean = 0.15 + 0.35 * aRnd.z;
        float t = position.y;
        float bend = t * t;
        vec3 side = vec3(-dir.y, 0.0, dir.x);
        gWorld = vec3(gP.x, gy, gP.y)
          + side * position.x * gw
          + vec3(0.0, t * gh, 0.0)
          + vec3(dir.x, 0.0, dir.y) * (lean * bend * gh) * 0.25
          + vec3(0.6, 0.0, 0.35) * sway * bend * gh * 2.0
          + side * position.z * gw;
        gWorld += vec3(dir.x, 0.0, dir.y) * position.z * gw - side * position.z * gw;
        gN = normalize(mix(vec3(dir.x, 0.0, dir.y), vec3(0.0, 1.0, 0.0), 0.72));
        vec3 base = g0.rgb;
        vec3 petal = aRnd.y < 0.45 ? vec3(0.92, 0.9, 0.82) : (aRnd.y < 0.75 ? vec3(0.95, 0.78, 0.22) : vec3(0.62, 0.5, 0.86));
        vGCol = t > 0.92 ? vec3(0.95, 0.72, 0.15) : (t > 0.85 ? petal : base * 0.55);
        if (t > 0.85) gN = vec3(0.0, 1.0, 0.0);` : `
        // blades fan out from the clump centre and arch over (倒伏): rise, then the tip droops outward
        float ang = aRnd.x * 6.2831 + bi * 2.399 + (bh3 - 0.5) * 0.9;
        vec2 dir = vec2(cos(ang), sin(ang));
        vec3 out3 = vec3(dir.x, 0.0, dir.y), side = vec3(-dir.y, 0.0, dir.x);
        float gust = gNoise(gP * 0.08 + vec2(uTime * 0.35, uTime * 0.12));
        float sway = (0.25 + 0.75 * gust) * (0.12 + 0.05 * sin(uTime * 2.4 + aRnd.y * 6.0 + bi)) * uWind;
        float flop = 0.4 + 0.6 * bh3;                              // how far this blade has fallen over
        float dead = step(0.9, bh1 * 0.6 + bh3 * 0.4);              // a few withered blades lie almost flat
        flop = mix(flop, 1.1, dead);
        float t = position.y;
        float a = t * flop * 1.45;                                  // the blade's angle from vertical grows along it
        float rise = gh * (1.0 - cos(a)) / max(flop * 1.45, 1e-3);
        float up = gh * sin(a) / max(flop * 1.45, 1e-3);
        gWorld = vec3(gP.x, gy, gP.y)
          + out3 * (0.07 * bh2 * keep + rise)
          + vec3(0.0, up, 0.0)
          + side * position.x * gw * min(1.0, 3.0 * keep) * (1.0 + 0.3 * t * flop)         // the blade twists flatter as it falls
          + vec3(0.6, 0.0, 0.35) * sway * t * t * gh * 2.0;
        // normals mostly to the sky (a meadow shades as a soft surface), a little along the blade's facing
        gN = normalize(mix(side * 0.25 + out3 * 0.2, vec3(0.0, 1.0, 0.0), 0.8));
        vec3 base = g0.rgb;
        // root: the ground's own colour a little darker (never below 60 % of it); tip lit and yellower
        vec3 root = base * vec3(0.86, 0.9, 0.8);
        vec3 tip = base * vec3(1.38, 1.34, 0.98) + vec3(0.014, 0.014, 0.0);
        tip = mix(tip, tip * vec3(1.12, 1.03, 0.8), smoothstep(0.6, 0.9, gNoise(gP * 0.15 + 3.0)) * 0.45); // sun-dried patches
        vec3 straw = base * vec3(1.5, 1.28, 0.88);                  // withered blades and ends
        float dryTip = smoothstep(0.55, 1.0, t) * step(0.75, bh2) * (0.5 + 0.5 * aRnd.w);
        vGCol = mix(root, tip, smoothstep(0.0, 0.9, t));
        float dry = uGrassSeason > 2.5 ? 0.9 : (uGrassSeason > 1.5 ? 0.28 + patchN * 0.52 : 0.0);
        vGCol = mix(vGCol, straw * vec3(1.12, 0.94, 0.89), max(dry, max(dryTip * 0.5, dead * 0.85))) * (0.92 + 0.16 * bh1);
        vGCol = mix(vGCol, vGCol * vec3(0.72, 0.8, 0.72), bankK * 0.7);
        ${far ? 'vGCol = mix(vGCol, base * vec3(0.95, 0.97, 0.92), smoothstep(uFade0 * 0.85, uFade1, dist) * 0.8);   // far blades melt into the ground colour' : ''}
        vGCol *= 1.0 - 0.22 * uGWet;   // rain: darker, no sheen
        vGCol = mix(vGCol, vec3(0.8, 0.82, 0.86), uGSnow * smoothstep(0.2, 1.0, t) * 0.8);`}
        vGH = t;
        vec3 objectNormal = gN;
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(1.0, 0.0, 0.0);
        #endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = gWorld;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGCol; varying float vGH;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vGCol;')
      // a blade seen from behind must not take a downward normal (that is what made them read as black spikes)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      // light shining through a blade when looking toward the sun (tips more than roots)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float gBl = pow(clamp(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0, 1.0), 3.0);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 1.05, 0.7) * directionalLights[0].color * gBl * ${flower ? '0.0' : '0.3'} * vGH;
        #endif`);
  };
  mat.customProgramCacheKey = () => 'dgy-grass-' + mode;
  return mat;
}

// The paved yards (and the moss yard) of terrain.js baked at 2 texels per metre (one lookup per vertex instead of a loop
// over every rectangle for each of the ~2M blade vertices).
function paveTexture(W, D) {
  const R = 2, nx = W * R, nz = D * R, d = new Uint8Array(nx * nz);
  for (const [cx, cz, hw, hd] of [...PAVE, MOSS]) {   // + 潇湘馆's moss yard: no grass blades there
    const i0 = Math.max(0, Math.ceil((cx - hw + W / 2) * R - 0.5)), i1 = Math.min(nx - 1, Math.floor((cx + hw + W / 2) * R - 0.5));
    const j0 = Math.max(0, Math.ceil((cz - hd + D / 2) * R - 0.5)), j1 = Math.min(nz - 1, Math.floor((cz + hd + D / 2) * R - 0.5));
    for (let j = j0; j <= j1; j++) d.fill(255, j * nx + i0, j * nx + i1 + 1);
  }
  const t = new THREE.DataTexture(d, nx, nz, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function buildGrass(renderer, terrain, occluders) {
  const gt = gridTextures(terrain);
  const occ = occlusionTexture(renderer, occluders, gt.W, gt.D);
  const u = {
    uGround: { value: gt.ground }, uMask: { value: gt.mask }, uOcc: { value: occ },
    uGrid: { value: new THREE.Vector4(gt.W, gt.D, gt.nx, gt.nz) },
    uTile: { value: TILE }, uFade0: { value: FADE[0] }, uFade1: { value: FADE[1] },
    uPath: pathField, uPaveT: { value: paveTexture(gt.W, gt.D) }, uCanopy: groundUniforms.uCanopy, uGSnow: snowUniform, uGWet: wetUniform,
    uBounds: { value: new THREE.Vector4(L.bounds.x[0] + 1.5, L.bounds.x[1] - 1.5, L.bounds.z[0] + 1.5, L.bounds.z[1] - 1.5) },
  };
  const group = new THREE.Group(); group.name = 'grass';
  const layer = (L0, seed, mode) => new THREE.Mesh(instanced(clumpGeometry(), L0.n, seed),
    grassMaterial({ ...u, uTile: { value: L0.tile }, uFade0: { value: L0.fade[0] }, uFade1: { value: L0.fade[1] } }, mode));
  const near = layer(NEAR, 7, 'near'), far = layer(FAR, 13, 'far');
  const flowers = new THREE.Mesh(instanced(flowerGeometry(), N_FLOWER, 91), grassMaterial(u, 'flower'));
  for (const m of [near, far, flowers]) { m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.userData.noSnow = true; group.add(m); }
  group.userData.occlusion = { texture: occ, size: new THREE.Vector2(gt.W,gt.D) };
  group.userData.flowers = flowers;
  return group;
}
