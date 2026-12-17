// 草地：只在视野内的地块铺两圈草叶（GPU 实例化，顶点着色器里摆风）。
// 每根草叶在世界里的位置是固定的（按世界坐标生成），走动时不会"游动"。
// 哪里长草由三张贴图决定：
//   ground  —— 地形网格的颜色 + 高度（直接取 terrain 几何的顶点数据）
//   mask    —— 地形的 aMask（林下与墙北、湿岸、苔藓）
//   occ     —— 从正上方把建筑、铺地、桥、驳岸石正交渲染一次得到的"顶面高度"，有东西压着的地方不长草
import * as THREE from 'three';
import L from './layout.json';
import { pathField } from './paths.js';
import { floraUniforms } from './flora.js';
import { bakeGroundShade, groundUniforms, PAVE, MOSS, WELL_GLSL, SHOULDER_GLSL } from './terrain.js';
import { snowUniform } from './snow.js';
import { wetUniform } from './pbr.js';

const TILE = 76;          // 野花方块边长（米），以相机为中心
const FADE = [22, 34];    // 野花在这个距离区间内逐渐变小消失
// Each 2 m square contains 16 independently jittered tussocks.
const GRIDS = [
  { count: 15500, fade: [8, 8.8], mode: 'near' },
  { count: 2000, fade: [10, 12], mode: 'mid' },
];
const N_FLOWER = 12000;

function gridTextures(terrain) {
  const g = terrain.geometry, p = g.parameters;
  const nx = p.widthSegments + 1, nz = p.heightSegments + 1;
  const pos = g.attributes.position, col = g.attributes.color, mask = g.attributes.aMask;
  const a = new Float32Array(nx * nz * 4), b = new Float32Array(nx * nz * 4);
  for (let i = 0; i < nx * nz; i++) {
    a[i * 4] = col.getX(i); a[i * 4 + 1] = col.getY(i); a[i * 4 + 2] = col.getZ(i); a[i * 4 + 3] = pos.getY(i);
    b[i * 4] = mask.getX(i); b[i * 4 + 1] = mask.getY(i); b[i * 4 + 2] = mask.getZ(i); b[i * 4 + 3] = mask.getW(i);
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

// position.z carries the blade index, x is the signed distance from the midrib.
function clumpGeometry(blades) {
  const rows = [[0, 0.84], [0.5, 1]];
  const pos = [], idx = [];
  for (let b = 0; b < blades; b++) {
    for (const [t, w] of rows) {
      const i = pos.length / 3;
      pos.push(-0.5 * w, t, b, 0.5 * w, t, b);
      if (t) idx.push(i-2, i-1, i, i-1, i+1, i);
    }
    const tip = pos.length / 3;
    pos.push(0, 1, b); idx.push(tip-2, tip-1, tip);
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
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  // Blades use gl_InstanceID. Only flowers need random attributes.
  if (seed == null) return g;
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const off = new Float32Array(n * 2), rnd = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { off[i * 2] = r(); off[i * 2 + 1] = r(); for (let k = 0; k < 4; k++) rnd[i * 4 + k] = r(); }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
  g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rnd, 4));
  return g;
}

const COMMON = /* glsl */`
  ${WELL_GLSL}
  uniform sampler2D uGround, uMask, uOcc, uCanopy;
  uniform float uGSnow, uGWet, uGrassSeason;
  uniform vec4 uGrid;   // W, D, nx, nz
  uniform float uTile, uFade0, uFade1, uTime, uWind;
  uniform vec4 uBounds; // xmin, xmax, zmin, zmax (garden wall)
  #ifdef GRASS_CELLS
  uniform vec2 uCells[169];
  uniform int uPerCell;
  vec4 tuftRandom(vec3 key) {
    vec4 p = fract(key.xyzx * vec4(.1031, .1030, .0973, .1099));
    p += dot(p, p.wzxy + 33.33);
    return fract((p.xxyz + p.yzzw) * p.zywx);
  }
  #else
  attribute vec2 aOff; attribute vec4 aRnd;
  #endif
  uniform sampler2D uPaveT, uPath;
  varying vec3 vGCol;
  float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }
  ${SHOULDER_GLSL.replaceAll('wtNoise','gNoise')}
  vec2 gridUV(vec2 xz) {
    vec2 t = (xz + 0.5 * uGrid.xy) / uGrid.xy;
    return (t * (uGrid.zw - 1.0) + 0.5) / uGrid.zw;
  }
`;

function grassMaterial(u, mode) {
  const flower = mode === 'flower';
  const mid = mode === 'mid';
  // Blades end at 12 m, inside the clear zone of every weather preset.
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: flower });
  if (!flower) mat.defines = { GRASS_CELLS: 1 };
  // grass blades are never wet-aware (no fog-coloured sheen in rain): they only darken via uGWet
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, floraUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + COMMON + '\nvec3 gWorld;')
      .replace('#include <begin_vertex>', /* glsl */`
        #ifdef GRASS_CELLS
        // Interleave the 16 groups so changing the visible cell count
        // only adds/removes scattered tufts, never moves existing roots.
        vec2 cell = uCells[gl_InstanceID / uPerCell];
        int id = gl_InstanceID % uPerCell;
        int groupId = id % 16;
        vec4 cluster = tuftRandom(vec3(cell, float(groupId) + 743.0));
        vec4 aRnd = tuftRandom(vec3(cell, float(id) + 1.0));
        vec2 centerXZ = cell + (vec2(groupId % 4, groupId / 4) + 0.5) * 0.5;
        centerXZ += (cluster.xy - 0.5) * 0.22;
        float theta = aRnd.w * 6.283185;
        vec2 gP = centerXZ + vec2(cos(theta), sin(theta)) * sqrt(aRnd.z) * (0.15 + 0.25 * sqrt(cluster.z));
        #else
        vec2 gP = aOff * uTile;
        gP += uTile * floor((cameraPosition.xz - gP) / uTile + 0.5);
        #endif

        vec4 g0 = texture2D(uGround, gridUV(gP));
        vec2 ouv = vec2((gP.x + 0.5 * uGrid.x) / uGrid.x, (0.5 * uGrid.y - gP.y) / uGrid.y);
        float gy = g0.a;
        float dist = distance(vec3(gP.x, gy, gP.y), cameraPosition);
        float keep = 1.0 - smoothstep(uFade0, uFade1, dist);
        ${mid ? 'keep *= smoothstep(8.0, 8.8, dist);' : ''}
        // Cull the entire clump before sampling the path, mask and canopy.
        vec3 center = (viewMatrix * vec4(gP.x, gy, gP.y, 1.0)).xyz;
        vec2 span = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
        if (keep <= 0.0 || any(greaterThan((abs(center.xy) - 1.0) * span, vec2(1.0 - center.z)))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        keep *= step(uBounds.x, gP.x) * step(gP.x, uBounds.y) * step(uBounds.z, gP.y) * step(gP.y, uBounds.w);
        vec4 m0 = texture2D(uMask, gridUV(gP));
        vec4 o0 = texture2D(uOcc, ouv);
        float verge = texture2D(uPath, gP / uGrid.xy + 0.5).r * 4.0 - 2.0;
        // Individual tufts return sporadically through the trodden shoulder.
        float wear = wornShoulder(gP,verge);
        keep *= step(0.96*wear,aRnd.z)*(1.0-0.65*wear)*smoothstep(0.0,0.15,verge);
        keep *= 1.0 - step(0.5, texture2D(uPaveT, (gP + 0.5 * uGrid.xy) / uGrid.xy).r) * (1.0 - smoothstep(0.36, 0.44, m0.y)); // paved yards (same rectangles and water fade as terrain.js)
        float bankK = smoothstep(0.3, 0.75, m0.y);            // wet bank toward water: sedge-like, taller and darker
        keep *= 1.0 - smoothstep(0.92, 1.0, m0.y) * 0.48;
        keep *= step(0.36, gy);                               // under water
        // Filtered occupancy is fractional on the outer 25 cm of a stone or slab.
        // Restore unpremultiplied height, then taper both the blade and its lateral reach.
        float obstacle = smoothstep(0.025, 0.48, o0.g) * smoothstep(0.01, 0.065, o0.r / max(0.001, o0.g) - gy);
        keep *= (1.0 - obstacle) * (1.0 - wellWear(gP));
        if (keep <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        // Ground cover: grass grows in tussocks and drifts, thins out under tree canopies
        vec2 shelter = texture2D(uCanopy, (gP + 0.5 * uGrid.xy) / uGrid.xy).rg;
        float can = smoothstep(0.045,0.41,max(m0.x,max(shelter.r,shelter.g))
                  +0.32*(gNoise(gP/9.0+7.0)-0.5)+0.19*(m0.w-0.5));
        keep *= 1.0 - smoothstep(0.12, 0.92, can) * 0.49;
        float patchN = gNoise(gP * 0.35) * 0.65 + gNoise(gP * 1.3) * 0.35;
        ${flower ? `
        float fl = 0.08 + smoothstep(0.55, 0.75, gNoise(gP * 0.21 + 7.0));   // flowers come in drifts
        keep *= step(aRnd.x, fl * (uGrassSeason < 1.5 ? 0.45 : 0.06)) * (1.0 - step(0.02, uGSnow)) * (1.0 - step(2.5, uGrassSeason));
        if (keep <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float gh = (0.14 + 0.14 * aRnd.y) * keep;
        float gw = (0.045 + 0.025 * aRnd.w) * keep;` : `
        // ---- one clump: which blade this vertex belongs to, and that blade's own randoms
        float bi = position.z;
        float bh1 = gHash(aRnd.xy * 91.7 + bi * 1.37), bh2 = gHash(aRnd.zw * 53.1 + bi * 2.91), bh3 = gHash(aRnd.yz * 17.3 + bi * 4.13);
        float edge = max(bankK, smoothstep(0.015, 0.21, o0.g));
        float gh = 0.08 + 0.17 * sqrt(0.18 * patchN + 0.22 * cluster.w + 0.6 * bh1);
        gh *= mix(0.65, 1.0, smoothstep(0.05, 0.6, verge));
        // Grass is worn down beneath the peach trees and around the flower grave.
        float clearing = min(distance(gP, vec2(147.1, -109.25)), distance(gP, vec2(166.3, -96.0)));
        gh *= mix(0.12, 1.0, smoothstep(0.8, 3.9, clearing + patchN * 0.55));
        gh = min(0.25, gh * (1.0 + edge * 0.26));
        gh *= (1.0 - 0.75 * uGSnow) * (uGrassSeason > 2.5 ? 0.52 : 1.0);   // buried in snow
        gh *= keep;
        float gw = (0.008 + 0.004 * sqrt(bh2)) * keep;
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
        vec3 base = g0.rgb;
        vec3 petal = aRnd.y < 0.45 ? vec3(0.92, 0.9, 0.82) : (aRnd.y < 0.75 ? vec3(0.95, 0.78, 0.22) : vec3(0.62, 0.5, 0.86));
        vGCol = t > 0.92 ? vec3(0.95, 0.72, 0.15) : (t > 0.85 ? petal : base * 0.55);
        ` : `
        // blades fan out from the clump centre and arch over (倒伏): rise, then the tip droops outward
        float ang = aRnd.x * 6.2831 + bi * 2.399 + (bh3 - 0.5) * 0.9;
        vec2 dir = vec2(cos(ang), sin(ang));
        vec3 out3 = vec3(dir.x, 0.0, dir.y), side = vec3(-dir.y, 0.0, dir.x);
        float gust = gNoise(gP * 0.08 + vec2(uTime * 0.35, uTime * 0.12));
        float sway = (0.25 + 0.75 * gust) * (0.12 + 0.05 * sin(uTime * 2.4 + aRnd.y * 6.0 + bi)) * uWind;
        float flop = 0.55 + 0.62 * bh3;                              // how far this blade has fallen over
        float bent = step(0.7, bh3);
        flop = mix(flop, 1.25 + 0.48 * bh2, bent);
        float t = position.y;
        float a = t * flop * 1.45;                                  // the blade's angle from vertical grows along it
        float rise = gh * (1.0 - cos(a)) / max(flop * 1.45, 1e-3);
        float up = gh * sin(a) / max(flop * 1.45, 1e-3);
        gWorld = vec3(gP.x, gy, gP.y)
          + out3 * (0.055 * bh2 * keep + rise)
          + vec3(0.0, up, 0.0)
          + side * position.x * gw * min(1.0, 3.0 * keep)
          + vec3(0.6, 0.0, 0.35) * sway * t * t * gh * 2.0;
        vec3 blade = mix(vec3(0.078, 0.107, 0.037), vec3(0.109, 0.144, 0.048), patchN);
        blade = mix(1.5 * blade, g0.rgb, 0.56 + 0.44 * smoothstep(5.0, 11.0, dist));
        blade = mix(blade,vec3(0.043,0.075,0.025),can*0.88);
        blade *= 0.88+0.24*smoothstep(0.26,0.74,gNoise(gP/4.4+2.8));
        float dry = uGrassSeason > 2.5 ? 0.65 : (uGrassSeason > 1.5 ? 0.23 : 0.0);
        vGCol = mix(blade, vec3(0.13, 0.113, 0.052), dry);
        vGCol *= (0.48 + 0.55 * smoothstep(0.0, 0.82, t)) * (0.92 + 0.16 * bh1) * (1.0 - 0.22 * bankK);
        vGCol *= 1.0 - 0.22 * uGWet;   // rain: darker, no sheen
        vGCol = mix(vGCol, vec3(0.8, 0.82, 0.86), uGSnow * smoothstep(0.2, 1.0, t) * 0.8);`}
        vGCol *= 1.0 - 0.26 * can;
        vec3 transformed = gWorld;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGCol;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vGCol;');
  };
  mat.customProgramCacheKey = () => 'dgy-grass-v2-' + mode;
  return mat;
}

// The paved yards (and the moss yard) of terrain.js baked at 2 texels per metre (one lookup per vertex instead of a loop
// over every rectangle for each blade vertex).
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
  bakeGroundShade(terrain.geometry);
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
  const flowers = new THREE.Mesh(instanced(flowerGeometry(), N_FLOWER, 91), grassMaterial(u, 'flower'));
  // Only the colour pass knows how to place the instances. Override passes
  // would rasterize thousands of copies of the same untransformed clump.
  let sun;
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), point = new THREE.Vector3();
  const add = (mesh, reach, cells) => {
    const geo = mesh.geometry, count = geo.instanceCount;
    mesh.frustumCulled = false;
    mesh.userData.noSnow = true;
    mesh.onBeforeRender = (renderer, scene, camera, geometry, material) => {
      geo.instanceCount = 0;
      if (material !== mesh.material) return;
      // Track the scene's day/night fill without per-fragment lights.
      sun ||= scene.children.find(light => light.isDirectionalLight);
      const light = sun ? Math.min(1, sun.intensity / 9) : 1;
      mesh.material.color.setScalar(0.055 + 0.99 * Math.sqrt(light));
      const { x, y, z } = camera.position;
      const { W, D, nx, nz, ground } = gt;
      if (y > reach) {
        const ix = (nx-1)/W, iz = (nz-1)/D;
        const x0 = Math.max(0, Math.floor((x + W/2 - reach)*ix));
        const x1 = Math.min(nx-1, Math.ceil((x + W/2 + reach)*ix));
        const z0 = Math.max(0, Math.floor((z + D/2 - reach)*iz));
        const z1 = Math.min(nz-1, Math.ceil((z + D/2 + reach)*iz));
        let visible = false;
        for (let j = z0; j <= z1 && !visible; j++) for (let i = x0; i <= x1; i++) {
          if (ground.image.data[(j*nx+i)*4+3] >= y - reach) { visible = true; break; }
        }
        if (!visible) return;
      }
      if (!cells) { geo.instanceCount = count; return; }
      // Compact visible cells before drawing. The 12 m radius spans at
      // most 13 x 13 cells. No geometry uploads on camera movement.
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      let n = 0;
      for (let i = Math.floor((x-reach)/2); i <= Math.floor((x+reach)/2); i++)
        for (let j = Math.floor((z-reach)/2); j <= Math.floor((z+reach)/2); j++) {
          const cx = 2*i+1, cz = 2*j+1;
          const ix = Math.round((cx/W+0.5)*(nx-1)), iz = Math.round((cz/D+0.5)*(nz-1));
          if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
          point.set(cx, ground.image.data[(iz*nx+ix)*4+3], cz);
          const d = point.distanceTo(camera.position);
          if (d > reach+1.9 || (reach === 12 && d < 6.1)) continue;
          if (frustum.planes.some(plane => plane.distanceToPoint(point) < -1.9)) continue;
          cells.uCells.value[2*n] = 2*i;
          cells.uCells.value[2*n+1] = 2*j;
          n++;
        }
      cells.uPerCell.value = Math.min(960, Math.floor(count / Math.max(n, 1)));
      geo.instanceCount = n * cells.uPerCell.value;
    };
    group.add(mesh);
  };
  for (const { count, fade, mode } of GRIDS) {
    const geo = instanced(clumpGeometry(8), count);
    const cells = { uCells: { value: new Float32Array(169 * 2) }, uPerCell: { value: 1 } };
    const mat = grassMaterial({ ...u, ...cells, uFade0: { value: fade[0] }, uFade1: { value: fade[1] } }, mode);
    add(new THREE.Mesh(geo, mat), fade[1], cells);
  }
  add(flowers, FADE[1]);
  group.userData.occlusion = { texture: occ, size: new THREE.Vector2(gt.W,gt.D) };
  group.userData.flowers = flowers;
  return group;
}
