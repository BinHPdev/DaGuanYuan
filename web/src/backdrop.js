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
// Low-poly 硬山 house: rectangular body + gable roof, unit size (x = length, z = depth, y = height),
// walls grey brick, roof dark tile (vertex colours), so one InstancedMesh draws every house.
function houseGeometry() {
  const wall = 0.58; // eave height as a fraction of the total height
  const body = new THREE.BoxGeometry(1, wall, 1).translate(0, wall / 2, 0).toNonIndexed();
  const o = 0.06; // roof overhang
  const ry = wall, top = 1;
  const v = [
    // two roof slopes
    -0.5 - o, ry, 0.5 + o, 0.5 + o, ry, 0.5 + o, 0.5 + o, top, 0, -0.5 - o, ry, 0.5 + o, 0.5 + o, top, 0, -0.5 - o, top, 0,
    0.5 + o, ry, -0.5 - o, -0.5 - o, ry, -0.5 - o, -0.5 - o, top, 0, 0.5 + o, ry, -0.5 - o, -0.5 - o, top, 0, 0.5 + o, top, 0,
    // gable triangles
    0.5, ry, 0.5, 0.5, ry, -0.5, 0.5, top, 0, -0.5, ry, -0.5, -0.5, ry, 0.5, -0.5, top, 0,
  ];
  const roof = new THREE.BufferGeometry();
  roof.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  roof.computeVertexNormals();
  const col = (g, r, gg, b, gableFrom = Infinity) => {
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const wallC = i >= gableFrom; c.set(wallC ? [0.1, 0.1, 0.095] : [r, gg, b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  };
  col(body, 0.11, 0.105, 0.1); col(roof, 0.035, 0.037, 0.04, 12); // linear albedos: grey brick, dark tile
  body.deleteAttribute('uv');
  const out = new THREE.BufferGeometry();
  const P = [], N = [], C = [];
  for (const g of [body, roof]) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); C.push(...g.attributes.color.array); }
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

// procedural crown silhouettes: 'huai' (round 槐 / 榆 crown on a short trunk) and 'liu' (drooping 柳)
function treeTexture(kind) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  seed = kind === 'liu' ? 911 : 577;
  g.fillStyle = '#2a2418';
  g.beginPath(); g.moveTo(S * 0.47, S); g.lineTo(S * 0.53, S); g.lineTo(S * 0.52, S * 0.55); g.lineTo(S * 0.48, S * 0.55); g.fill();
  const leaf = (x, y, r, l) => { g.fillStyle = `rgb(${Math.round(40 * l)},${Math.round(54 * l)},${Math.round(32 * l)})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (kind === 'liu') {
    for (let i = 0; i < 90; i++) { const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * S * 0.3; leaf(S / 2 + Math.cos(a) * rr, S * 0.36 + Math.sin(a) * rr * 0.6, S * (0.03 + rnd() * 0.04), 0.75 + rnd() * 0.5); }
    // hanging strands
    for (let i = 0; i < 70; i++) {
      const x = S * (0.16 + rnd() * 0.68), y0 = S * (0.3 + rnd() * 0.15), len = S * (0.25 + rnd() * 0.3);
      g.strokeStyle = `rgba(46,60,34,${0.7 + rnd() * 0.3})`; g.lineWidth = 2 + rnd() * 3;
      g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + (rnd() - 0.5) * 10, y0 + len * 0.5, x + (rnd() - 0.5) * 14, y0 + len); g.stroke();
    }
  } else {
    for (let i = 0; i < 140; i++) { const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * S * 0.36; leaf(S / 2 + Math.cos(a) * rr, S * 0.38 + Math.sin(a) * rr * 0.75, S * (0.025 + rnd() * 0.05), 0.7 + rnd() * 0.6); }
  }
  // punch small holes so the crown edge is broken, not a blob
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 160; i++) { const x = rnd() * S, y = rnd() * S * 0.8; g.beginPath(); g.arc(x, y, 1 + rnd() * 3.5, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// extra aerial perspective for the city (it stands outside the clear-air radius of the garden fog
// only when seen from the ground; from the air it needs its own distance haze)
function hazeify(mat, shared) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDens = shared.uDens; sh.uniforms.uFogB = shared.uFog;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW; uniform float uDens; uniform vec3 uFogB;')
      .replace('#include <fog_fragment>', '#include <fog_fragment>\n{ float kb = 1.0 - exp(-max(length(vBW - cameraPosition) - 300.0, 0.0) * uDens * 0.12); gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogB, kb); }');
  };
}

function inGardenBand(x, z) {
  // the garden wall is x ∈ [-180, 180], z ∈ [-150, 150]; the city starts ~80 m out and runs ~250 m
  const dx = Math.max(Math.abs(x) - 180, 0), dz = Math.max(Math.abs(z) - 150, 0);
  const d = Math.max(dx, dz);
  return d > 72 && d < 255;
}

function buildCity(shared) {
  const grp = new THREE.Group(); grp.name = 'city';
  seed = 4242;
  const houses = [], trees = [];
  // courtyard grid (cells 36 × 44 m incl. a 6 m 胡同), a little rotated per district
  const CW = 36, CD = 44;
  for (let gx = -460; gx <= 460; gx += CW) for (let gz = -430; gz <= 430; gz += CD) {
    const cx = gx + (rnd() - 0.5) * 3, cz = gz + (rnd() - 0.5) * 3;
    if (!inGardenBand(cx, cz)) continue;
    if (Math.abs(cx) < 16 && cz > 0) continue;              // the street up to 大观园正门
    if (rnd() < 0.08) { for (let k = 0; k < 4; k++) trees.push([cx + (rnd() - 0.5) * 26, cz + (rnd() - 0.5) * 30, 1]); continue; } // a lot of trees / open ground
    const big = rnd() < 0.12;                                // a 府 with a bigger hall
    const y0 = groundAt(cx, cz);
    const H = (w, d) => (d * 0.5 + 2.4) * (0.95 + rnd() * 0.12);
    const add = (x, z, w, d, rot) => houses.push({ x: cx + x, z: cz + z, y: y0 - 0.3, w, d, h: H(w, d) + 2.4, rot });
    const mw = big ? 18 : 12 + rnd() * 3, md = big ? 9 : 7;
    add(0, -CD / 2 + 6 + md / 2 - 3, mw, md, 0);                            // 正房 (north, facing south)
    if (rnd() < 0.9) { add(-CW / 2 + 6.5, 1, 13, 5.5, Math.PI / 2); add(CW / 2 - 6.5, 1, 13, 5.5, Math.PI / 2); } // 东西厢房
    if (rnd() < 0.75) add(0, CD / 2 - 8, mw + 4, 5.5, 0);                    // 倒座房 on the lane
    // courtyard tree (most Beijing courtyards had one: 槐、枣、海棠)
    if (rnd() < 0.7) trees.push([cx + (rnd() - 0.5) * 8, cz + 2 + (rnd() - 0.5) * 6, rnd() < 0.8 ? 1 : 0]);
    // street trees along the lanes
    if (rnd() < 0.45) trees.push([cx + CW / 2 + 0.5, cz + (rnd() - 0.5) * CD, rnd() < 0.5 ? 0 : 1]);
  }
  // a belt of willows and elms right outside the wall, before the houses start
  for (let i = 0; i < 260; i++) {
    const side = Math.floor(rnd() * 4), t = rnd() * 2 - 1, off = 76 + rnd() * 30;
    const x = side < 2 ? (side ? 1 : -1) * (180 + off) : t * (180 + off), z = side < 2 ? t * (150 + off) : (side === 2 ? 1 : -1) * (150 + off);
    if (Math.abs(x) < 16 && z > 0) continue;
    trees.push([x, z, rnd() < 0.4 ? 0 : 1]);
  }

  // groves and village trees further out (250–560 m beyond the wall): clumps of big crowns that thicken
  // into the tree line where the strips take over
  const far = [];
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, r = 470 + rnd() * 300;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (Math.abs(cx) < 30 && cz > 0) continue;
    const n = 3 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) far.push([cx + (rnd() - 0.5) * 40, cz + (rnd() - 0.5) * 40, 1, 1.4]);
  }
  trees.push(...far);
  const maxH = 1000; const hs = houses.slice(0, maxH);
  const hm = new THREE.InstancedMesh(houseGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), hs.length);
  hazeify(hm.material, shared);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  hs.forEach((h, i) => {
    m4.compose(p.set(h.x, h.y, h.z), q.setFromAxisAngle(up, h.rot), s.set(h.w, h.h * 0.62, h.d));
    hm.setMatrixAt(i, m4);
    const v = 0.85 + rnd() * 0.3; hm.setColorAt(i, c.setRGB(v, v * (0.98 + rnd() * 0.03), v * (0.96 + rnd() * 0.05)));
  });
  hm.frustumCulled = false; hm.userData.noSnow = false; hm.name = 'cityHouses';
  grp.add(hm);

  const card = treeCardGeometry();
  for (const kind of [0, 1]) {
    const list = trees.filter((t) => t[2] === kind).slice(0, kind ? 660 : 300);
    const mat = new THREE.MeshStandardMaterial({ map: treeTexture(kind ? 'huai' : 'liu'), alphaTest: 0.45, roughness: 0.95, metalness: 0 });
    hazeify(mat, shared);
    const tm = new THREE.InstancedMesh(card, mat, list.length);
    list.forEach(([x, z], i) => {
      const hh = ((kind ? 10 : 9) + rnd() * 6) * (list[i][3] || 1);
      m4.compose(p.set(x, groundAt(x, z) - 0.2, z), q.setFromAxisAngle(up, rnd() * Math.PI), s.set(hh * (kind ? 1.0 : 0.95), hh, hh));
      tm.setMatrixAt(i, m4);
      const v = 0.75 + rnd() * 0.45; tm.setColorAt(i, c.setRGB(v, v, v * 0.95));
    });
    tm.frustumCulled = false; tm.userData.snowAmt = 0.3; tm.name = kind ? 'cityTreesHuai' : 'cityTreesLiu';
    grp.add(tm);
  }
  grp.userData.count = grp.children.reduce((a, m) => a + m.count, 0);
  return grp;
}

// fog: the THREE.Fog whose colour drives the layers. Returns a group: the city, two tree lines, the
// hills and a plain under everything (it sits below the pond bed, so the terrain and its skirt
// simply cover it wherever they exist).
export function buildBackdrop(fog) {
  const group = new THREE.Group(); group.name = 'backdrop';
  // uDens: haze per metre for the distant layers (main.js sets it per time of day)
  const shared = { uFog: { value: fog.color }, uTint: { value: new THREE.Color(0.9, 1.0, 0.94) }, uDens: { value: 0.0016 } };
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
