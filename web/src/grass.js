// 草地：只在视野内的地块铺三层草叶（GPU 实例化，顶点着色器里摆风）。
// 每根草叶在世界里的位置是固定的（按世界坐标生成），走动时不会"游动"。
// 哪里长草由三张贴图决定：
//   ground  —— 地形网格的颜色 + 高度（直接取 terrain 几何的顶点数据）
//   mask    —— 地形的 aMask（林下与墙北、湿岸、苔藓）
//   occ     —— 从正上方把建筑、铺地、桥、驳岸石正交渲染一次得到的"顶面高度"，有东西压着的地方不长草
import * as THREE from 'three';
import L from './layout.json';
import { pathField } from './paths.js';
import { floraUniforms } from './flora.js';
import { bakeGroundShade, packGroundCover, groundUniforms, PAVE, MOSS, FLOOR_GLSL, WELL_GLSL, SHOULDER_GLSL } from './terrain.js';
import { snowUniform } from './snow.js';
import { wetUniform } from './pbr.js';

const TILE = 76;          // 野花方块边长（米），以相机为中心
const FADE = [22, 34];    // 野花在这个距离区间内逐渐变小消失
// Coarser cells keep the visible origin table within 13 x 13 entries.
const GRIDS = [
  { count: 14500, fade: [8, 10], mode: 'near', step: 2, blades: 5 },
  { count: 5800, fade: [18, 20], mode: 'mid', step: 4, blades: 5 },
  { count: 3000, fade: [22, 34], mode: 'far', step: 6 },
].filter(grid => grid.mode !== 'far' || new URLSearchParams(location.search).get('grassFar') !== '0');

function tuftCard() {
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  let seed = 91;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i=0; i<36; i++) {
    const x = 28+136*rand(), lean = (rand()-.5)*48;
    const tip = 3+rand()*45+Math.abs(x-96)*.21;
    // Red stores a stable random rank for the blade within this card.
    ctx.fillStyle = `rgb(${Math.floor(rand()*256)},255,255)`;
    ctx.beginPath();
    ctx.moveTo(x-5,96);
    ctx.quadraticCurveTo(x-2,tip+14,x+lean,tip);
    ctx.quadraticCurveTo(x+5,tip+22,x+5,96);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}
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
  const rows = [[0, 1], [0.48, 0.74]];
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
  const g = seed == null ? new THREE.BufferGeometry() : new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  // Blades use gl_InstanceID. Only flowers need random attributes.
  if (seed == null) return g;
  g.instanceCount = n;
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
  uniform float uStep;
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
  varying float vGreenT;
  float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }
  ${FLOOR_GLSL}
  ${SHOULDER_GLSL.replaceAll('wtNoise','gNoise')}
  vec2 gridUV(vec2 xz) {
    vec2 t = (xz + 0.5 * uGrid.xy) / uGrid.xy;
    return (t * (uGrid.zw - 1.0) + 0.5) / uGrid.zw;
  }
`;

function grassMaterial(u, mode) {
  const flower = mode === 'flower';
  const mid = mode === 'mid';
  const far = mode === 'far';
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: flower || far });
  if (far) {
    // Modulate the already lit ground, including shadows. Alpha test cuts out
    // each blade and a single pass avoids double blending double-sided cards.
    Object.assign(mat, {
      map: tuftCard(), alphaTest: 0.39, transparent: true, forceSinglePass: true,
      depthWrite: false, fog: false, toneMapped: false, blending: THREE.CustomBlending,
      blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor
    });
  }
  if (!flower) mat.defines = { GRASS_CELLS: 1 };
  // grass blades are never wet-aware (no fog-coloured sheen in rain): they only darken via uGWet
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, floraUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + COMMON + '\nvec3 gWorld;')
      .replace('#include <begin_vertex>', /* glsl */`
        #ifdef GRASS_CELLS
        // Reverse base-four digits so every prefix fills neighbouring quadrants
        // before refining them. Extra roots occupy the gaps of the first lattice.
        vec2 cell = uCells[gl_InstanceID / uPerCell];
        int id = gl_InstanceID % uPerCell;
        vec4 aRnd = tuftRandom(vec3(cell, float(id) + 1.0));
        int key = id ^ int(tuftRandom(vec3(cell,19.0)).x*1024.0);
        vec2 grid = vec2(0.);
        float pitch = 1.;
        for (int level=0; level<5; ++level) {
          ${far ? 'if (pitch*pitch*float(uPerCell) <= 1.0) break;' : ''}
          pitch *= 0.5;
          grid += pitch*vec2(float(key & 1),float((key >> 1) & 1));
          key >>= 2;
        }
        vec2 gP = cell + uStep*(grid + aRnd.xy*pitch);
        #else
        vec2 gP = aOff * uTile;
        gP += uTile * floor((cameraPosition.xz - gP) / uTile + 0.5);
        #endif

        vec4 g0 = texture2D(uGround, gridUV(gP));
        vec2 ouv = vec2((gP.x + 0.5 * uGrid.x) / uGrid.x, (0.5 * uGrid.y - gP.y) / uGrid.y);
        // PlaneGeometry splits each quad along the anti-diagonal. Bilinear
        // height can bury short blades on uneven ground.
        vec2 gridPos = clamp(gridUV(gP)*uGrid.zw-0.5,vec2(0.),uGrid.zw-1.001);
        vec2 f = fract(gridPos);
        ivec2 corner = ivec2(floor(gridPos));
        float flip = step(1.,f.x+f.y);
        vec2 weights = abs(f-flip);
        float gy = texelFetch(uGround,corner+ivec2(int(flip)),0).a*(1.-weights.x-weights.y)
                 + texelFetch(uGround,corner+ivec2(1,0),0).a*weights.x
                 + texelFetch(uGround,corner+ivec2(0,1),0).a*weights.y;
        float dist = distance(vec3(gP.x, gy, gP.y), cameraPosition);
        float keep = 1.0 - smoothstep(uFade0, uFade1, dist);
        #ifdef GRASS_CELLS
        ${mid ? 'keep *= smoothstep(8.0, 10.0, dist);' : far ? 'keep *= smoothstep(18.0, 20.0, dist);' : ''}
        ${far ? 'keep *= 1.0-smoothstep(0.423,0.573576,viewMatrix[1][2]);' : ''}
        keep = step(fract(aRnd.x + 0.37*aRnd.w)+0.00001, keep);
        #endif
        // Cull the entire clump before sampling the path, mask and canopy.
        vec3 center = (viewMatrix * vec4(gP.x, gy, gP.y, 1.0)).xyz;
        vec2 span = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
        if (keep <= 0.0 || any(greaterThan((abs(center.xy) - 1.0) * span, vec2(1.0 - center.z)))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec2 edgeD = max(uBounds.xz-gP,gP-uBounds.yw);
        float boundary = max(edgeD.x,edgeD.y);
        float wall = abs(boundary);
        float lane = abs(gP.x-4.*sin(gP.y*.013));
        float gate = step(uBounds.w-1.,gP.y)*(1.-smoothstep(1.6,3.,lane));
        keep *= (1.-smoothstep(9.,12.,boundary))*(1.-gate);
        // Vary the outer verge independently of the masonry clearance.
        vec2 meadow = mat2(0.8,0.6,-0.6,0.8)*gP;
        float driftK = smoothstep(.22,.78,gNoise(meadow/2.85+4.1));
        float fringe = wall + .62*(.5-driftK) + .32*(.5-gNoise(meadow/.69));
        float weed = smoothstep(.39,.46,wall)*(1.-smoothstep(.66,1.13,fringe));
        float mossStrip = (1.-weed)*(1.-smoothstep(.92,1.86,fringe));
        keep *= 1.-.78*mossStrip;
        vec4 m0 = texture2D(uMask, gridUV(gP));
        vec4 o0 = texture2D(uOcc, ouv);
        float verge = texture2D(uPath, gP / uGrid.xy + 0.5).r * 4.0 - 2.0;
        // Individual tufts return sporadically through the trodden shoulder.
        float wear = wornShoulder(gP,verge);
        keep *= step(0.66*wear,aRnd.z)*(1.0-0.38*wear)*smoothstep(0.0,0.095,verge);
        keep *= 1.0 - step(0.5, texture2D(uPaveT, (gP + 0.5 * uGrid.xy) / uGrid.xy).r) * (1.0 - smoothstep(0.36, 0.44, m0.y)); // paved yards (same rectangles and water fade as terrain.js)
        float bankK = smoothstep(0.3, 0.75, m0.y);            // wet bank toward water: sedge-like, taller and darker
        keep *= 1.0 - smoothstep(0.92, 1.0, m0.y) * 0.48;
        keep *= step(0.36, gy);                               // under water
        // Filtered occupancy is fractional on the outer 25 cm of a stone or slab.
        // Restore unpremultiplied height, then taper both the blade and its lateral reach.
        float obstacle = smoothstep(0.025, 0.48, o0.g) * smoothstep(0.01, 0.065, o0.r / max(0.001, o0.g) - gy);
        // The top-down pass sees the 1.4 m roof. The masonry is only
        // 0.76 m wide. Admit weeds below the eaves, away from the gate.
        float eaves = weed*step(0.41,wall)*step(4.,o0.r/max(.001,o0.g));
        obstacle *= 1.-eaves;
        keep *= (1.0 - obstacle) * (1.0 - wellWear(gP));
        if (keep <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        // Ground cover: grass grows in tussocks and drifts, thins out under tree canopies
        vec4 groundCover = texture2D(uCanopy, (gP + 0.5 * uGrid.xy) / uGrid.xy);
        vec2 shelter = groundCover.rg;
        keep *= 1.0-groundCover.a;
        vec2 zones = floorWeights(m0, shelter.r, gNoise(gP/9.0+7.0), gNoise(gP*0.6)) * (1.0-weed);
        float woodland = zones.x*(1.-bankK);
        float can = max(woodland,(1.-weed)*shelter.g);
        // Thin whole clumps independently of their size so litter shows through.
        keep *= step(0.94*smoothstep(0.0,0.92,woodland),aRnd.w);
        keep *= 1.0-0.21*shelter.g*(1.-weed)*(1.-smoothstep(0.15,0.65,m0.z));
        float patchN = gNoise(gP * 0.35) * 0.65 + gNoise(gP * 1.3) * 0.35;
        float heightK = mix(.60,1.40,driftK);
        keep *= step((.08+.30*weed)*(1.-driftK),gHash(aRnd.xw*39.8));
        float dryRate = 0.21*smoothstep(.65,.81,gNoise(meadow/1.12+3.7));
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
        float gh = mix(${mid ? '0.18,0.28' : '0.095,0.19'}, 0.15*patchN + 0.85*bh1);
        gh *= mix(0.65, 1.0, smoothstep(0.05, 0.6, verge));
        // Grass is worn down beneath the peach trees and around the flower grave.
        float clearing = min(distance(gP, vec2(147.1, -109.25)), distance(gP, vec2(166.3, -96.0)));
        gh *= mix(0.12, 1.0, smoothstep(0.8, 3.9, clearing + patchN * 0.55));
        gh = min(${mid ? "0.29" : "0.20"}, gh * (1.0 + edge * 0.26 + 0.55*m0.z));
        gh = mix(gh,0.17+0.18*bh1,weed);
        gh *= (1.0 - 0.75 * uGSnow) * (uGrassSeason > 2.5 ? 0.52 : 1.0);   // buried in snow
        gh *= heightK*keep*(1.0-0.62*woodland);
        float gw = (${mid ? '0.020 + 0.010' : '0.012 + 0.008'} * sqrt(bh2)) * keep;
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
        float t = position.y;
        ${far ? `
        float azimuth = 6.283185*aRnd.z;
        vec3 right = vec3(cos(azimuth),0.,sin(azimuth));
        gWorld = vec3(gP.x,gy-0.025,gP.y)
          + right * position.x * mix(1.28,1.94,aRnd.y) * keep
          + vec3(0.,heightK*t*mix(0.25,0.43,aRnd.w)*keep*(1.0-0.62*woodland),0.);
        ` : `
        // blades fan out from the clump centre and arch over (倒伏): rise, then the tip droops outward
        float ang = aRnd.x * 6.2831 + bi * 2.399 + (bh3 - 0.5) * 0.9;
        vec2 dir = vec2(cos(ang), sin(ang));
        vec3 out3 = vec3(dir.x, 0.0, dir.y), side = vec3(-dir.y, 0.0, dir.x);
        float gust = gNoise(gP * 0.08 + vec2(uTime * 0.35, uTime * 0.12));
        float sway = (0.25 + 0.75 * gust) * (0.12 + 0.05 * sin(uTime * 2.4 + aRnd.y * 6.0 + bi)) * uWind;
        float flop = 0.55 + 0.62 * bh3;                              // how far this blade has fallen over
        float bent = step(0.7, bh3);
        flop = mix(flop, 1.79 + 0.52 * bh2, bent);
        flop = mix(flop,0.42+0.28*bh3,weed);
        float a = t * flop * 1.12;                                  // the blade's angle from vertical grows along it
        float rise = gh * (1.0 - cos(a)) / max(flop * 1.12, 1e-3);
        float up = gh * sin(a) / max(flop * 1.12, 1e-3);
        gWorld = vec3(gP.x, gy, gP.y)
          + out3 * (${mid ? "0.14" : "0.064"} * sqrt(bh2) * keep + rise)
          + vec3(0.0, up, 0.0)
          + side * position.x * gw * min(1.0, 3.0 * keep)
          + vec3(0.6, 0.0, 0.35) * sway * t * t * gh * 2.0;
        `}
        vec3 blade = mix(vec3(0.105,0.137,0.043), vec3(0.164,0.202,0.071), patchN);
        blade = mix(blade,g0.rgb,0.34);
        blade = mix(blade,vec3(0.065,0.094,0.036),can*0.88);
        vec3 soilBlade = vec3(0.077,0.056,0.032);
        vec3 mossBlade = blade*vec3(0.78,0.91,0.80);
        blade = blade * (1.0-zones.x-zones.y) + soilBlade*zones.x + mossBlade*zones.y;
        blade = mix(blade,vec3(.133,.153,.054)*(.76+.44*patchN),.74*weed);
        // Keep sheltered clumps and wall weeds at their original brightness.
        float sunlit = (1.0-weed)*(1.0-smoothstep(0.0,0.45,max(can,shelter.g)));
        blade *= 1.0-0.088*sunlit; // Fully exposed green blades: 0.96 * 0.95.
        float dry = step(gHash(aRnd.wx*67.3+bi*5.71),dryRate);
        vec3 straw = mix(vec3(.30,.25,.13),vec3(.38,.322,.165),patchN);
        float clump = (0.88+0.24*aRnd.z)*(0.88+0.24*smoothstep(0.26,0.74,gNoise(gP/4.4+2.8)));
        vGreenT = t*(1.0-dry);
        vGCol = mix(blade,straw,dry)*(0.45+0.55*t)*clump*(1.0-0.22*bankK);
        vGCol *= 1.0 - 0.22 * uGWet;   // rain: darker, no sheen
        vGCol = mix(vGCol, vec3(0.8, 0.82, 0.86), uGSnow * smoothstep(0.2, 1.0, t) * 0.8);`}
        vGCol *= 1.0 - 0.26 * can;
        ${far ? `vGCol = vec3(0.95+0.07*position.y,dryRate,0.0);` : ''}
        vec3 transformed = gWorld;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGCol;\nvarying float vGreenT;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vGCol;');
    // Interpolate t before thresholding so only the final 15% turns yellow-green.
    if (!flower && !far) sh.fragmentShader = sh.fragmentShader.replace('diffuseColor.rgb *= vGCol;',
      'diffuseColor.rgb *= vGCol * mix(vec3(1.0),vec3(1.18,1.055,0.90),smoothstep(0.85,1.0,vGreenT));');
    if (far) sh.fragmentShader = sh.fragmentShader
      .replace('diffuseColor.rgb *= vGCol;', '')
      .replace('#include <colorspace_fragment>', `
        float strawK = step(diffuseColor.r,vGCol.g);
        gl_FragColor.rgb = mix(vec3(vGCol.r),vec3(1.04,1.01,0.95),strawK);`);
  };
  mat.customProgramCacheKey = () => 'dgy-grass-v4-' + mode;
  return mat;
}

// The paved yards (and the moss yard) of terrain.js baked at 2 texels per metre (one lookup per vertex instead of a loop
// over every rectangle for each blade vertex).
function paveTexture(W, D) {
  const R = 2, nx = W * R, nz = D * R, d = new Uint8Array(nx * nz);
  // The entrance apron is a separate plane, only 4 cm above terrain.
  const gate = L.places.find(p=>p.id==='zhengmen');
  const apron = [gate.x,gate.z+10.5,15.6,7.5];
  for (const [cx, cz, hw, hd] of [...PAVE, MOSS, apron]) {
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
  // At construction the far lotus batches contain the whole beds, before
  // camera LOD compaction. Include them in the existing water cover pass.
  const leaves = [];
  terrain.parent?.traverse(o => {
    if (o.userData.lotus && o.name.endsWith('-far') && o.count) leaves.push(o);
  });
  const banks = terrain.children.filter(o => o.name === 'bankRevetment' && o.count);
  const occ = occlusionTexture(renderer, [...occluders, ...banks, ...leaves], gt.W, gt.D);
  packGroundCover(renderer, occ, terrain.parent);
  const u = {
    uGround: { value: gt.ground }, uMask: { value: gt.mask }, uOcc: { value: occ },
    uGrid: { value: new THREE.Vector4(gt.W, gt.D, gt.nx, gt.nz) },
    uTile: { value: TILE }, uFade0: { value: FADE[0] }, uFade1: { value: FADE[1] },
    uPath: pathField, uPaveT: { value: paveTexture(gt.W, gt.D) }, uCanopy: groundUniforms.uCanopy, uGSnow: snowUniform, uGWet: wetUniform,
    uBounds: { value: new THREE.Vector4(...L.bounds.x, ...L.bounds.z) },
  };
  const group = new THREE.Group(); group.name = 'grass';
  const flowers = new THREE.Mesh(instanced(flowerGeometry(), N_FLOWER, 91), grassMaterial(u, 'flower'));
  // Only the colour pass knows how to place the instances. Override passes
  // would rasterize thousands of copies of the same untransformed clump.
  let sun;
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), point = new THREE.Vector3();
  const add = (mesh, reach, cells) => {
    const geo = mesh.geometry, count = cells ? mesh.count : geo.instanceCount;
    mesh.frustumCulled = false;
    mesh.userData.noSnow = true;
    mesh.onBeforeRender = (renderer, scene, camera, geometry, material) => {
      if (cells) mesh.count = 0; else geo.instanceCount = 0;
      if (material !== mesh.material) return;
      // Track the scene's day/night fill without per-fragment lights.
      sun ||= scene.children.find(light => light.isDirectionalLight);
      const light = sun ? Math.min(1, sun.intensity / 9) : 1;
      mesh.material.color.setScalar(mesh.material.map ? 1 : 0.055 + 0.99 * Math.sqrt(light));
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
      const size = cells.uStep.value, margin = size*0.82+0.5;
      const inner = size === 2 ? 0 : size === 4 ? 8 : 18;
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      let n = 0;
      for (let i = Math.floor((x-reach)/size); i <= Math.floor((x+reach)/size); i++)
        for (let j = Math.floor((z-reach)/size); j <= Math.floor((z+reach)/size); j++) {
          const cx = size*(i+.5), cz = size*(j+.5);
          const ix = Math.round((cx/W+0.5)*(nx-1)), iz = Math.round((cz/D+0.5)*(nz-1));
          if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
          point.set(cx, ground.image.data[(iz*nx+ix)*4+3], cz);
          const d = point.distanceTo(camera.position);
          if (d > reach+margin || d < inner-margin) continue;
          if (frustum.planes.some(plane => plane.distanceToPoint(point) < -margin)) continue;
          cells.uCells.value[2*n] = size*i;
          cells.uCells.value[2*n+1] = size*j;
          n++;
        }
      cells.uPerCell.value = Math.min(960, Math.floor(count / Math.max(n, 1)));
      mesh.count = n * cells.uPerCell.value;
    };
    group.add(mesh);
  };
  for (const { count, fade, mode, step, blades } of GRIDS) {
    const geo = blades ? instanced(clumpGeometry(blades), count) : new THREE.PlaneGeometry().translate(0,.5,0);
    const cells = { uStep: { value: step }, uCells: { value: new Float32Array(169 * 2) }, uPerCell: { value: 1 } };
    const mat = grassMaterial({ ...u, ...cells, uFade0: { value: fade[0] }, uFade1: { value: fade[1] } }, mode);
    add(new THREE.InstancedMesh(geo, mat, count), fade[1], cells);
  }
  add(flowers, FADE[1]);
  group.userData.occlusion = { texture: occ, size: new THREE.Vector2(gt.W,gt.D) };
  group.userData.flowers = flowers;
  return group;
}
