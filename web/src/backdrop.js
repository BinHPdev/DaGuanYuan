// The land beyond the garden wall, in three depths that recede through the haze:
//   near  (80–250 m outside the wall): the 京城 around the garden — grey-tiled 硬山 houses in courtyard
//         clusters along lanes (胡同), with 槐 / 柳 / 榆 crowns between them. Real geometry, lit by the
//         sun and the sky like the garden itself: one InstancedMesh of low-poly houses and two of
//         crossed tree cards (< 2000 instances in all, 3 draw calls).
//   mid   (~520 m and ~760 m): continuous tree lines — vertical strips whose top edge is a noisy,
//         soft-alpha crown line computed in the shader (no hard cut-out profile).
//   far   (~1300 m): the Western Hills (西山), low and pale, mostly to the west / north-west.
// Every layer mixes toward the current fog colour by its own distance from the camera, with the same
// curve, so nearer layers are darker and crisper and each one further out is paler — like the tree
// lines dissolving in the rain in the reference. The bottom of every strip runs below the ground and
// melts into ground mist, so there is never a lit band or an upside-down edge under the horizon.
import * as THREE from 'three';
import * as T from './terrain.js';

const groundAt = (x, z) => (T.groundHeight || T.heightAt)(x, z);

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const NOISE_GLSL = /* glsl */`
  float bh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float bn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(bh(i), bh(i+vec2(1,0)), f.x), mix(bh(i+vec2(0,1)), bh(i+vec2(1,1)), f.x), f.y); }
  float bfbm(vec2 p){ return bn(p) * 0.5 + bn(p * 2.07 + 13.1) * 0.27 + bn(p * 4.13 - 7.7) * 0.15 + bn(p * 8.3 + 3.3) * 0.08; }
`;

// ---------------------------------------------------------------- mid / far strips
// kind 0: tree line (槐柳 crowns, groves), kind 1: hills. The crown height is a 2-D noise of the
// strip's world xz (a circle in noise space, so it is seamless all the way round).
function ringStrip(radius, top, segs) {
  const g = new THREE.CylinderGeometry(radius, radius, top + 30, segs, 1, true);
  g.translate(0, (top + 30) / 2 - 30, 0);
  return g;
}

function stripMaterial(shared, { kind, dark, h0, amp, fine, soft }) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, fog: false, transparent: true, depthWrite: false,
    uniforms: { ...shared, uDark: { value: dark } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform vec3 uFog, uTint; uniform float uDark, uDens; varying vec3 vW;
      ${NOISE_GLSL}
      void main(){
        vec2 q = vW.xz;
        float h;
        #if ${kind} == 0
          // tree line: broad masses, groves that stand taller, individual crowns, leafy fringe
          float grove = smoothstep(0.55, 0.85, bn(q / 140.0));
          h = ${h0.toFixed(1)} + bfbm(q / 60.0) * ${amp.toFixed(1)} + grove * 9.0 + pow(bn(q / 7.0), 1.5) * ${fine.toFixed(1)};
          h += (bn(q * 0.9 + vW.y * 0.6) - 0.5) * 1.6;               // ragged leaf edge
        #else
          // Western Hills: higher to the west / north-west, almost nothing to the south-east
          vec2 d = normalize(q);
          float w = clamp(-d.x * 0.62 - d.y * 0.55 + 0.25, 0.0, 1.0);
          h = ${h0.toFixed(1)} + (bfbm(q / 520.0) * 70.0 + bfbm(q / 150.0) * 18.0) * (0.15 + 1.05 * w);
        #endif
        float a = 1.0 - smoothstep(h - ${soft.toFixed(1)}, h + ${soft.toFixed(1)}, vW.y);
        if (a < 0.01) discard;
        // aerial perspective by true distance (same curve for every layer) + ground mist at the foot
        float dist = length(vW - cameraPosition);
        float k = 1.0 - exp(-dist * uDens);
        // a strip only reads as a tree line / ridge when seen nearly edge-on; from the air it would be a
        // ribbon standing on the land, so it thins out as the view looks down on it
        vec3 rd = normalize(vW - cameraPosition);
        a *= 1.0 - smoothstep(0.035, 0.11, -rd.y);
        if (a < 0.01) discard;
        float foot = 1.0 - smoothstep(-2.0, h * 0.5, vW.y);
        k = clamp(k + (1.0 - k) * foot * 0.25, 0.0, 1.0);
        // faint vertical shading: crowns a touch lighter on top (sky light), darker in the mass
        float shade = mix(0.8, 1.08, smoothstep(h - 8.0, h, vW.y));
        vec3 base = uFog * uTint * uDark * shade;
        gl_FragColor = vec4(mix(base, uFog, k), a);
      }`,
  });
}

// ---------------------------------------------------------------- near: the city outside the wall
// Low-poly 硬山 house: rectangular body + gable roof with a ridge, unit size (x = length, z = depth,
// y = height). Vertex colours: grey-white plastered walls over a darker brick foot, dark grey tile, a
// darker ridge. One InstancedMesh draws every house. `aLit` per instance: a lamp-lit paper window at
// night (main.js drives uWin).
function houseGeometry() {
  const wall = 0.56; // eave height as a fraction of the total height
  const body = new THREE.BoxGeometry(1, wall, 1, 1, 2, 1).translate(0, wall / 2, 0).toNonIndexed();
  const o = 0.07, og = 0.04; // eave overhang, gable overhang
  const ry = wall - 0.03, top = 1;
  const v = [
    // two roof slopes
    -0.5 - og, ry, 0.5 + o, 0.5 + og, ry, 0.5 + o, 0.5 + og, top, 0, -0.5 - og, ry, 0.5 + o, 0.5 + og, top, 0, -0.5 - og, top, 0,
    0.5 + og, ry, -0.5 - o, -0.5 - og, ry, -0.5 - o, -0.5 - og, top, 0, 0.5 + og, ry, -0.5 - o, -0.5 - og, top, 0, 0.5 + og, top, 0,
    // gable triangles (wall colour)
    0.5, wall, 0.5, 0.5, wall, -0.5, 0.5, top - 0.02, 0, -0.5, wall, -0.5, -0.5, wall, 0.5, -0.5, top - 0.02, 0,
  ];
  const roof = new THREE.BufferGeometry();
  roof.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  roof.computeVertexNormals();
  const ridge = new THREE.BoxGeometry(1 + 2 * og + 0.02, 0.07, 0.07).translate(0, top, 0).toNonIndexed();
  // linear albedos: grey plaster ≈ #8f8e8c, brick foot ≈ #605f5e, tile ≈ #3c3d42, ridge darker
  const PL = [0.27, 0.265, 0.26], BR = [0.115, 0.112, 0.11], TL = [0.044, 0.046, 0.054], RG = [0.025, 0.026, 0.03];
  const paint = (g, f) => { const n = g.attributes.position.count, c = new Float32Array(n * 3), P = g.attributes.position.array; for (let i = 0; i < n; i++) c.set(f(P[i * 3 + 1], i), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); };
  paint(body, (y) => (y < wall * 0.3 ? BR : PL));
  paint(roof, (y, i) => (i >= 12 ? PL : TL));
  paint(ridge, () => RG);
  const out = new THREE.BufferGeometry();
  const P = [], N = [], C = [];
  for (const g of [body, roof, ridge]) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); C.push(...g.attributes.color.array); }
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return out;
}

// crossed tree card (two planes, each drawn from both sides with its own up-tilted normal so the
// crown is lit like a volume instead of flipping dark on its back face)
function treeCardGeometry() {
  const P = [], N = [], U = [];
  for (const a of [0, Math.PI / 2]) for (const side of [1, -1]) {
    const cx = Math.cos(a), cz = Math.sin(a), nx = -cz * side, nz = cx * side;
    const q = [[-0.5, 0, 0, 0], [0.5, 0, 1, 0], [0.5, 1, 1, 1], [-0.5, 0, 0, 0], [0.5, 1, 1, 1], [-0.5, 1, 0, 1]];
    if (side < 0) q.reverse();
    for (const [s, y, u, vv] of q) { P.push(cx * s, y, cz * s); N.push(nx * 0.55, 0.83, nz * 0.55); U.push(u, vv); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}

// procedural crown silhouettes in a 2×2 atlas: 0 槐 (broad round crown on a short trunk), 1 柳
// (drooping), 2 杨 (tall narrow poplar), 3 柏 (dark conical cypress)
const TREE_KINDS = ['huai', 'liu', 'yang', 'bai'];
function treeAtlas() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S * 2;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S * 2, S * 2);
  TREE_KINDS.forEach((kind, k) => {
    g.save(); g.translate((k % 2) * S, (1 - (k >> 1)) * S); // canvas y down; atlas row 0 is the top half → v 0.5..1
    g.beginPath(); g.rect(0, 0, S, S); g.clip();
    seed = [577, 911, 333, 1777][k];
    const leaf = (x, y, r, l, tint = [40, 54, 32]) => { g.fillStyle = `rgb(${Math.round(tint[0] * l)},${Math.round(tint[1] * l)},${Math.round(tint[2] * l)})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    g.fillStyle = '#2a2418';
    if (kind === 'huai') {
      g.beginPath(); g.moveTo(S * 0.47, S); g.lineTo(S * 0.53, S); g.lineTo(S * 0.52, S * 0.55); g.lineTo(S * 0.48, S * 0.55); g.fill();
      // several sub-crowns, not one ball
      for (const [cx, cy, rr] of [[0.5, 0.36, 0.3], [0.3, 0.46, 0.18], [0.7, 0.44, 0.2], [0.42, 0.22, 0.16], [0.62, 0.26, 0.17]])
        for (let i = 0; i < 45; i++) { const a = rnd() * 7, r = Math.sqrt(rnd()) * S * rr; leaf(S * cx + Math.cos(a) * r, S * cy + Math.sin(a) * r * 0.72, S * (0.022 + rnd() * 0.04), 0.65 + rnd() * 0.65); }
    } else if (kind === 'liu') {
      g.beginPath(); g.moveTo(S * 0.46, S); g.lineTo(S * 0.54, S); g.lineTo(S * 0.56, S * 0.5); g.lineTo(S * 0.5, S * 0.5); g.fill();
      for (let i = 0; i < 90; i++) { const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * S * 0.3; leaf(S / 2 + Math.cos(a) * rr, S * 0.34 + Math.sin(a) * rr * 0.55, S * (0.03 + rnd() * 0.035), 0.8 + rnd() * 0.5, [50, 62, 34]); }
      for (let i = 0; i < 90; i++) {
        const x = S * (0.14 + rnd() * 0.72), y0 = S * (0.26 + rnd() * 0.15), len = S * (0.22 + rnd() * 0.35);
        g.strokeStyle = `rgba(52,64,36,${0.6 + rnd() * 0.4})`; g.lineWidth = 1.5 + rnd() * 3;
        g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + (rnd() - 0.5) * 8, y0 + len * 0.5, x + (rnd() - 0.5) * 12, y0 + len); g.stroke();
      }
    } else if (kind === 'yang') {
      g.beginPath(); g.moveTo(S * 0.48, S); g.lineTo(S * 0.52, S); g.lineTo(S * 0.51, S * 0.7); g.lineTo(S * 0.49, S * 0.7); g.fill();
      for (let i = 0; i < 170; i++) { const y = S * (0.04 + rnd() * 0.74), w = S * 0.15 * Math.sin(Math.PI * Math.min(1, (y / S - 0.02) / 0.78)) + S * 0.02; leaf(S / 2 + (rnd() - 0.5) * 2 * w, y, S * (0.014 + rnd() * 0.022), 0.7 + rnd() * 0.6, [46, 58, 34]); }
    } else {
      g.beginPath(); g.moveTo(S * 0.48, S); g.lineTo(S * 0.52, S); g.lineTo(S * 0.51, S * 0.85); g.lineTo(S * 0.49, S * 0.85); g.fill();
      for (let i = 0; i < 160; i++) { const t = rnd(), y = S * (0.08 + t * 0.8), w = S * (0.03 + 0.2 * t); leaf(S / 2 + (rnd() - 0.5) * 2 * w, y, S * (0.02 + rnd() * 0.025), 0.55 + rnd() * 0.45, [28, 40, 30]); }
    }
    // punch small holes so the crown edge is broken, not a blob
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 140; i++) { const x = rnd() * S, y = rnd() * S * 0.8; g.beginPath(); g.arc(x, y, 1 + rnd() * 3, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// extra aerial perspective for the city (it stands outside the clear-air radius of the garden fog
// only when seen from the ground; from the air it needs its own distance haze). opts.tile: per-instance
// atlas tile (trees); opts.win: lamp-lit windows at night (houses)
function hazeify(mat, shared, opts = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDens = shared.uDens; sh.uniforms.uFogB = shared.uFog;
    let vs = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW; uniform float uDens; uniform vec3 uFogB;')
      .replace('#include <fog_fragment>', '#include <fog_fragment>\n{ float kb = 1.0 - exp(-max(length(vBW - cameraPosition) - 300.0, 0.0) * uDens * 0.12); gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogB, kb); }');
    if (opts.tile) {
      vs = vs.replace('#include <common>', '#include <common>\nattribute float aTile;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vMapUv + vec2(mod(aTile, 2.0), floor(aTile / 2.0))) * 0.5;');
    }
    if (opts.win) {
      sh.uniforms.uWin = shared.uWin;
      vs = vs.replace('#include <common>', '#include <common>\nattribute float aLit; varying float vLit; varying vec3 vLP; varying vec3 vLN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit; vLP = position; vLN = normal;');
      fs = fs.replace('#include <common>', '#include <common>\nuniform float uWin; varying float vLit; varying vec3 vLP; varying vec3 vLN;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uWin > 0.0 && vLit > 0.0 && abs(vLN.z) > 0.6 && vLP.y > 0.2 && vLP.y < 0.46) {
            float cell = fract((vLP.x + 0.5) * 3.0 + vLit * 0.37);
            float w = step(0.3, cell) * step(cell, 0.7);
            totalEmissiveRadiance += vec3(1.0, 0.52, 0.2) * uWin * w;
          }`);
    }
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'bdhaze' + (opts.tile ? 't' : '') + (opts.win ? 'w' : '');
}

function inGardenBand(x, z) {
  // the garden wall is x ∈ [-180, 180], z ∈ [-150, 150]; the city starts ~80 m out and runs ~250 m
  const dx = Math.max(Math.abs(x) - 180, 0), dz = Math.max(Math.abs(z) - 150, 0);
  const d = Math.max(dx, dz);
  return d > 72 && d < 255;
}

// 京城 outside the wall: courtyard houses (正房 + 东西厢房 + 倒座) lining a few meandering lanes (胡同)
// that run round the garden at 95 / 150 / 205 m from the wall, with a cross lane now and then; dense
// near the wall, thinning out towards the fields. Every courtyard faces its lane at a small random angle.
function buildCity(shared) {
  const grp = new THREE.Group(); grp.name = 'city';
  seed = 4242;
  const houses = [], trees = [];
  const occ = new Set(); const key = (x, z) => `${Math.round(x / 9)},${Math.round(z / 9)}`;
  const free = (x, z, r) => { for (let dx = -r; dx <= r; dx += 9) for (let dz = -r; dz <= r; dz += 9) if (occ.has(key(x + dx, z + dz))) return false; return true; };
  const mark = (x, z, r) => { for (let dx = -r; dx <= r; dx += 9) for (let dz = -r; dz <= r; dz += 9) occ.add(key(x + dx, z + dz)); };
  // the four sides of the garden: lane runs along u, out-of-garden direction n
  const sides = [
    { o: [0, 150], u: [1, 0], n: [0, 1], half: 180 }, { o: [0, -150], u: [-1, 0], n: [0, -1], half: 180 },
    { o: [180, 0], u: [0, -1], n: [1, 0], half: 150 }, { o: [-180, 0], u: [0, 1], n: [-1, 0], half: 150 },
  ];
  const lanes = [{ d: 98, dens: 1.0 }, { d: 152, dens: 0.9 }, { d: 206, dens: 0.7 }];
  const placeCourt = (cx, cz, ang, facing) => {
    // facing: +1 the gate (倒座) is on the local +z side
    const big = rnd() < 0.1, CW = big ? 30 : 20 + rnd() * 8, CD = big ? 28 : 20 + rnd() * 5;
    if (!inGardenBand(cx, cz) || (Math.abs(cx) < 18 && cz > 0) || !free(cx, cz, 4.5)) return;
    mark(cx, cz, 4.5);
    const y0 = groundAt(cx, cz), cs = Math.cos(ang), sn = Math.sin(ang);
    const W = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs];
    const add = (lx, lz, w, d, rot) => { const [x, z] = W(lx, lz * facing); houses.push({ x, z, y: y0 - 0.3, w, d, h: (d * 0.5 + 2.4) * (0.95 + rnd() * 0.12) + 2.4, rot: ang + rot }); };
    const mw = big ? CW - 6 : CW - 6 - rnd() * 3, md = big ? 9 : 6.5 + rnd();
    add(0, -CD / 2 + md / 2, mw, md, 0);                                                    // 正房
    if (rnd() < 0.88) { add(-CW / 2 + 3, 1, CD * 0.45, 5, Math.PI / 2); add(CW / 2 - 3, 1, CD * 0.45, 5, Math.PI / 2); } // 东西厢房
    else if (rnd() < 0.6) add(CW / 2 - 3, 1, CD * 0.45, 5, Math.PI / 2);
    if (rnd() < 0.8) add(-1.5, CD / 2 - 2.8, CW - 6, 5, 0);                                  // 倒座房 on the lane
    if (rnd() < 0.7) { const [x, z] = W((rnd() - 0.5) * 6, 1 + (rnd() - 0.5) * 4); trees.push([x, z, rnd() < 0.75 ? 0 : rnd() < 0.5 ? 2 : 3]); } // 院中槐 / 枣
  };
  for (const S of sides) for (const [li, L] of lanes.entries()) {
    const ph = rnd() * 9, ph2 = rnd() * 9, ext = S.half + L.d + 40;
    const lane = (t) => {
      const off = L.d + 9 * Math.sin(t / 75 + ph) + 4 * Math.sin(t / 27 + ph2);
      return [S.o[0] + S.u[0] * t + S.n[0] * off, S.o[1] + S.u[1] * t + S.n[1] * off];
    };
    for (let t = -ext; t < ext;) {
      const [x, z] = lane(t), [x2, z2] = lane(t + 1);
      const ang = Math.atan2(x2 - x, z2 - z) - Math.PI / 2; // local +x along the lane
      for (const sd of [1, -1]) {
        if (rnd() > L.dens) continue;
        const dep = 13 + rnd() * 2;
        // courtyard centre: off the lane on side sd, gate toward the lane
        const nx = Math.cos(ang) * 0 + Math.sin(ang) * 1, nz = Math.cos(ang); // local +z in world
        placeCourt(x + nx * dep * sd, z + nz * dep * sd, ang + (rnd() - 0.5) * 0.12, -sd);
      }
      // lane trees
      if (rnd() < 0.35) trees.push([x + (rnd() - 0.5) * 4, z + (rnd() - 0.5) * 4, rnd() < 0.4 ? 1 : rnd() < 0.6 ? 2 : 0]);
      t += 23 + rnd() * 8;
      // every so often a cross lane: leave a gap
      if (rnd() < 0.12) t += 10;
    }
  }
  // a belt of willows, poplars and elms right outside the wall, before the houses start
  for (let i = 0; i < 260; i++) {
    const side = Math.floor(rnd() * 4), t = rnd() * 2 - 1, off = 76 + rnd() * 12;
    const x = side < 2 ? (side ? 1 : -1) * (180 + off) : t * (180 + off), z = side < 2 ? t * (150 + off) : (side === 2 ? 1 : -1) * (150 + off);
    if (Math.abs(x) < 16 && z > 0) continue;
    trees.push([x, z, rnd() < 0.4 ? 1 : rnd() < 0.6 ? 0 : 2]);
  }
  // groves and village trees further out (250–560 m beyond the wall): clumps of big crowns that thicken
  // into the tree line where the strips take over
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, r = 470 + rnd() * 300;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (Math.abs(cx) < 30 && cz > 0) continue;
    const n = 3 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) trees.push([cx + (rnd() - 0.5) * 40, cz + (rnd() - 0.5) * 40, rnd() < 0.7 ? 0 : 2, 1.4]);
  }
  const hs = houses.slice(0, 2400);
  const hg = houseGeometry();
  const lit = new Float32Array(hs.length); for (let i = 0; i < hs.length; i++) lit[i] = rnd() < 0.18 ? 0.2 + rnd() * 0.8 : 0;
  hg.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 1));
  const hm = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), hs.length);
  hazeify(hm.material, shared, { win: true });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  hs.forEach((h, i) => {
    m4.compose(p.set(h.x, h.y, h.z), q.setFromAxisAngle(up, h.rot), s.set(h.w, h.h * 0.62, h.d));
    hm.setMatrixAt(i, m4);
    const v = 0.85 + rnd() * 0.3; hm.setColorAt(i, c.setRGB(v, v * (0.98 + rnd() * 0.03), v * (0.96 + rnd() * 0.05)));
  });
  hm.frustumCulled = false; hm.userData.noSnow = false; hm.name = 'cityHouses';
  grp.add(hm);

  // all four tree kinds in one InstancedMesh (atlas tile per instance)
  const list = trees.slice(0, 1100);
  const card = treeCardGeometry();
  const tile = new Float32Array(list.length);
  const mat = new THREE.MeshStandardMaterial({ map: treeAtlas(), alphaTest: 0.45, roughness: 0.95, metalness: 0 });
  hazeify(mat, shared, { tile: true });
  card.setAttribute('aTile', new THREE.InstancedBufferAttribute(tile, 1));
  const tm = new THREE.InstancedMesh(card, mat, list.length);
  list.forEach(([x, z, kind, sc], i) => {
    tile[i] = kind;
    const base = [11, 10, 15, 8][kind] + rnd() * 6, hh = base * (sc || 1), wk = [1.0, 0.95, 0.45, 0.5][kind];
    m4.compose(p.set(x, groundAt(x, z) - 0.2, z), q.setFromAxisAngle(up, rnd() * Math.PI), s.set(hh * wk, hh, hh * wk));
    tm.setMatrixAt(i, m4);
    const v = 0.75 + rnd() * 0.45; tm.setColorAt(i, c.setRGB(v, v, v * 0.95));
  });
  tm.frustumCulled = false; tm.userData.snowAmt = 0.3; tm.name = 'cityTrees';
  grp.add(tm);
  grp.userData.count = grp.children.reduce((a, m) => a + m.count, 0);
  return grp;
}

// fog: the THREE.Fog whose colour drives the layers. Returns a group: the city, two tree lines, the
// hills and a plain under everything (it sits below the pond bed, so the terrain and its skirt
// simply cover it wherever they exist).
export function buildBackdrop(fog) {
  const group = new THREE.Group(); group.name = 'backdrop';
  // uDens: haze per metre for the distant layers (main.js sets it per time of day)
  const shared = { uFog: { value: fog.color }, uTint: { value: new THREE.Color(0.9, 1.0, 0.94) }, uDens: { value: 0.0016 }, uWin: { value: 0 } };
  const layers = [
    { r: 1420, top: 110, segs: 256, kind: 1, dark: 0.82, h0: 6, amp: 0, fine: 0, soft: 6.0, order: -0.9 },
    { r: 1180, top: 44, segs: 512, kind: 0, dark: 0.55, h0: 10, amp: 12, fine: 5, soft: 2.2, order: -0.8 },
  ];
  for (const L of layers) {
    const m = new THREE.Mesh(ringStrip(L.r, L.top, L.segs), stripMaterial(shared, L));
    m.frustumCulled = false; m.renderOrder = L.order; m.userData.noSnow = true;
    group.add(m);
  }
  // the plain: low-saturation grey-green fields with lanes and hamlets as large soft patches
  const plain = new THREE.Mesh(new THREE.RingGeometry(150, 1900, 96, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    fog: false, uniforms: { ...shared },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform vec3 uFog, uTint; uniform float uDens; varying vec3 vW;
      ${NOISE_GLSL}
      void main(){
        vec2 q = mat2(0.96, -0.28, 0.28, 0.96) * vW.xz;
        float plot = bh(floor(q / vec2(46.0, 28.0)));
        vec2 f = fract(q / vec2(46.0, 28.0));
        float lane = 1.0 - smoothstep(0.0, 0.04, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
        float clump = smoothstep(0.55, 0.8, bn(vW.xz / 38.0) * 0.7 + bn(vW.xz / 11.0) * 0.3);
        float L = dot(uFog, vec3(0.2126, 0.7152, 0.0722));
        vec3 field = L * mix(vec3(0.42, 0.46, 0.38), vec3(0.5, 0.5, 0.43), plot);   // grey-green fields
        vec3 c = mix(field, L * vec3(0.55, 0.54, 0.5), lane * 0.6);                 // dusty lanes
        c = mix(c, L * vec3(0.2, 0.24, 0.19), clump * 0.85);                         // tree clumps, hamlets
        float k = 1.0 - exp(-length(vW - cameraPosition) * uDens);
        gl_FragColor = vec4(mix(c, uFog, k), 1.0);
      }`,
  }));
  plain.position.y = -2.2; // below the pond bed (-1.6): never shows through water inside the terrain
  plain.renderOrder = -0.95; plain.userData.noSnow = true;
  group.add(plain);
  const city = buildCity(shared);
  group.add(city);
  group.userData.uniforms = shared;
  group.userData.city = city;
  return group;
}
