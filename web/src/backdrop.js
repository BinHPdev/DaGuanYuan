// The land beyond the garden wall, in three depths that recede through the haze:
//   near  (80–250 m outside the wall): the 京城 around the garden — grey-tiled 硬山 houses in courtyard
//         clusters along lanes (胡同), with 槐 / 柳 / 榆 crowns between them. Real geometry, lit by the
//         sun and the sky like the garden itself: one InstancedMesh of low-poly houses and crossed tree cards
//         and overlapping low crowns in the belt 30–250 m from the wall.
//   mid / far: a broken tree line at 600 m and Western Hills at 1500 m.
import { DUSK_HORIZON } from './sky.js';
import * as THREE from 'three';
import * as T from './terrain.js';

const groundAt = (x, z) => (T.groundHeight || T.heightAt)(x, z);

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Keep the aerial horizon fixed to the garden. Low cameras retain local perspective.
export const OUTER_HAZE = /* glsl */`
  float wallDistance(vec3 world) {
    return length(max(abs(world.xz) - vec2(180.0, 150.0), vec2(0.0)));
  }
  float outerMist(vec3 world) {
    float beyond = wallDistance(world);
    float local = smoothstep(250.0, 600.0, distance(world, cameraPosition));
    return mix(local, smoothstep(235.0, 405.0, beyond), smoothstep(12.0, 25.0, cameraPosition.y));
  }
`;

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
  const depth = radius * Math.tan(THREE.MathUtils.degToRad(3));
  const g = new THREE.CylinderGeometry(radius, radius, top + depth, segs, 1, true);
  g.translate(0, (top - depth) / 2, 0);
  return g;
}

function stripMaterial(shared, { kind, dark, h0, amp, fine, soft }) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, fog: false, transparent: true, depthWrite: false,
    uniforms: { ...shared, uDark: { value: dark } },
    vertexShader: `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uFog, uTint, uSun; uniform bool uCityDay, uCityDusk; uniform float uDark, uDens; varying vec3 vW;
      ${DUSK_HORIZON}
      ${NOISE_GLSL}
      void main(){
        vec2 q = vW.xz;
        vec3 rd = normalize(vW - cameraPosition);
        // sin(1.5°). Scale the skyline by distance so off-centre views never hit a flat cut.
        if (cameraPosition.y < 12.0 && rd.y > 0.02617695) discard;
        float range = length(q - cameraPosition.xz);
        float h = ${h0.toFixed(1)} + bfbm(q / ${kind ? '390.0' : '95.0'}) * ${amp.toFixed(1)}
                + bn(q / 9.0) * ${fine.toFixed(1)};
        h *= mix(range / length(q), 1.0, smoothstep(12.0, 25.0, cameraPosition.y));
        float a = 1.0 - smoothstep(h - ${soft.toFixed(1)}, h + ${soft.toFixed(1)}, vW.y);
        a *= 1.0 - smoothstep(0.0, 0.035, -rd.y);
        if (a < 0.01) discard;
        float shade = mix(0.96, 1.0, smoothstep(h - 12.0, h, vW.y));
        vec3 color;
        if (uCityDusk) {
          ${kind ? 'color = duskHorizon(rd, uSun, uFog) * shade;' : `
            if (a < 0.5) discard;
            a = 1.0;
            color = vec3(0.030, 0.025, 0.024) * shade;`}
        } else if (uCityDay) {
          color = uFog * shade * ${kind ? '0.98' : '0.94'};
        } else {
          color = mix(uFog * uTint * uDark * shade, uFog, 1.0 - exp(-length(vW - cameraPosition) * uDens));
        }
        gl_FragColor = vec4(color, a);
      }`,
  });
}

// ---------------------------------------------------------------- near: the city outside the wall
// Low-poly 硬山 house: rectangular body + gable roof with a ridge, unit size (x = length, z = depth,
// y = height). Vertex colours: grey-white plastered walls over a darker brick foot, dark grey tile, a
// darker ridge. One InstancedMesh draws every house. `aLit` per instance: a lamp-lit paper window at
// night (main.js drives uWin).
function houseGeometry() {
  const wall = 0.48; // eave height as a fraction of the total height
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
  const PL = new THREE.Color('#8f8a82').toArray(), TL = new THREE.Color('#55595c').toArray();
  const BR = [0.10, 0.10, 0.09], RG = [0.025, 0.026, 0.03];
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
    // Asymmetric sprays and larger edge notches survive mip filtering at roof height.
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1, h = 0.16 + rnd() * 0.46;
      const cx = 0.5 + side * (kind === 'yang' || kind === 'bai' ? 0.11 : 0.26) * (0.6 + rnd() * 0.6);
      for (let j = 0; j < 28; j++) {
        const a = rnd() * 6.28, r = rnd() * 0.115;
        leaf((cx + r * Math.cos(a)) * S, (h + r * Math.sin(a) * 0.74) * S, S * (0.016 + rnd() * 0.032), 0.8 + rnd() * 0.6);
      }
    }
    // punch small holes so the crown edge is broken, not a blob
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.ellipse(S * (0.5 + (i % 2 ? 1 : -1) * (0.13 + rnd() * 0.2)), S * (0.12 + rnd() * 0.52), 9 + rnd() * 14, 4 + rnd() * 5, rnd() - 0.5, 0, Math.PI * 2);
      g.fill();
    }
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
    sh.uniforms.uCityDay = shared.uCityDay; sh.uniforms.uCityDusk = shared.uCityDusk;
    sh.uniforms.uDens = shared.uDens; sh.uniforms.uFogB = shared.uFog;
    let vs = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW; flat varying vec2 vHaze;\n' + OUTER_HAZE)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec3 anchor = (modelMatrix * instanceMatrix[3]).xyz; vHaze = vec2(outerMist(anchor), wallDistance(anchor)); vBW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW; flat varying vec2 vHaze; uniform float uDens; uniform vec3 uFogB; uniform bool uCityDay, uCityDusk;')
      .replace('#include <fog_fragment>', `
        if (uCityDusk) {
          // Opaque silhouettes share one optical path. Do not stack the garden fog on top.
          float d = distance(cameraPosition, vBW);
          float haze = smoothstep(125.0, 620.0, d);
          vec3 local = max(gl_FragColor.rgb, vec3(0.0));
          float energy = dot(local, vec3(0.2126, 0.7152, 0.0722));
          vec3 silhouette = vec3(0.0025, 0.0026, 0.0028) + local * (0.23 / (1.0 + 34.0 * energy));
          gl_FragColor = vec4(mix(silhouette, uFogB * vec3(0.146, 0.150, 0.180), haze), 1.0);
        } else if (!uCityDay) {
          #include <fog_fragment>
          float kb = 1.0 - exp(-max(length(vBW - cameraPosition) - 300.0, 0.0) * uDens * 0.12);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogB, kb);
        } else {
          // One fade per instance. Screen-door coverage preserves depth on overlapping foliage.
          float coverage = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
          if (coverage < vHaze.x) discard;
          // Daytime scattering over the outer lanes.
          float air = 0.10 * smoothstep(60.0, 315.0, vHaze.y);
          ${opts.canopy ? `if (uCityDay) {
            float lowView = 1.0 - smoothstep(12.0, 25.0, cameraPosition.y);
            air = 0.055 * smoothstep(80.0, 315.0, vHaze.y)
                + lowView * 0.16 * smoothstep(90.0, 345.0, distance(cameraPosition, vBW));
          }` : ''}
          float vMist = mix(air, 1.0, vHaze.x);
          ${opts.win ? `vMist = min(0.009, air * 0.055 + 0.005 * vHaze.x);` : ''}
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogB, vMist);
        }`);
    if (opts.canopy) {
      vs = vs.replace('#include <common>', `#include <common>
          varying float vEdge;
          uniform bool uCityDay, uCityDusk;
          ${NOISE_GLSL}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (uCityDay || uCityDusk) {
            vec3 worldLeaf = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
            float clump = bn(worldLeaf.xz * 0.31 + worldLeaf.y * vec2(0.17, -0.23));
            transformed += normal * (0.26 * clamp((clump - 0.5) * 3.2, -1.0, 1.0));
          }`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vEdge = dot(normalize(transformedNormal), normalize(-mvPosition.xyz));`);
      fs = fs.replace('#include <common>', '#include <common>\nvarying float vEdge;\n' + NOISE_GLSL)
        .replace('#include <opaque_fragment>', `
          float edge = abs(vEdge);
          vec2 leafUV = vBW.xz + vBW.y * vec2(0.63, -0.81);
          float leafClump = bn(leafUV * 0.82);
          if (!uCityDusk && edge < 0.42) {
            float fringe = 0.55 * leafClump + 0.45 * bn(leafUV * 4.8);
            if (fringe < 0.58 - edge) discard;
          }
          if (uCityDay) {
            // Retain the Lambert light direction but limit the brightest sun-facing lobes.
            vec3 canopyLight = outgoingLight / max(diffuseColor.rgb, vec3(0.001));
            float seam = 0.42 + 0.58 * smoothstep(0.0, 0.58, edge);
            vec3 light = min(canopyLight * vec3(0.61, 0.66, 0.82), vec3(1.65, 1.79, 2.05));
            outgoingLight = diffuseColor.rgb * light * seam * mix(0.85, 1.15, leafClump);
          } else if (uCityDusk) {
            outgoingLight *= 0.48;
          }
          #include <opaque_fragment>`);
    }
    if (opts.tile) {
      // Keep the crown's local height independent of instance size and camera tilt.
      vs = vs.replace('#include <common>', '#include <common>\nvarying float vCrown;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vCrown = position.y;`);
      fs = fs.replace('#include <common>', '#include <common>\nvarying float vCrown;')
        .replace('#include <opaque_fragment>', `
          if (uCityDusk) {
            float skyLight = smoothstep(0.12, 1.0, vCrown);
            outgoingLight = mix(outgoingLight, diffuseColor.rgb * (0.38 + 0.52 * skyLight), 0.6);
          }
          if (uCityDay) {
            float topLight = smoothstep(0.18, 1.0, vCrown);
            float sunlit = smoothstep(0.0, 0.09, outgoingLight.g);
            float variation = clamp(diffuseColor.g / 0.04, 0.48, 1.55);
            vec3 leaf = vec3(0.026, 0.043, 0.026) * variation;
            outgoingLight = leaf * (0.46 + 0.57 * topLight + 0.29 * sunlit)
              + uFogB * (0.009 * smoothstep(300.0, 850.0, vTreeDistance));
          }
          #include <opaque_fragment>`);
      // Opaque screen-door fade keeps the depth buffer correct for overlapping cards.
      vs = vs.replace('#include <common>', '#include <common>\nvarying float vTreeDistance;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vTreeDistance = distance(cameraPosition, (modelMatrix * instanceMatrix[3]).xyz);`);
      fs = fs.replace('#include <common>', '#include <common>\nvarying float vTreeDistance;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float nearTree = min(vTreeDistance, distance(cameraPosition, vBW));
          if (!uCityDusk && nearTree < 10.0) {
            float threshold = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
            if (smoothstep(5.0, 10.0, nearTree) <= threshold) discard;
          }`);
      vs = vs.replace('#include <common>', '#include <common>\nattribute float aTile;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vMapUv + vec2(mod(aTile, 2.0), floor(aTile / 2.0))) * 0.5;');
    }
    if (opts.win) {
      // Local +/-Z distinguishes the two pitched faces. Project the actual
      // sun onto each instance's depth axis, independently of roof height.
      sh.uniforms.uRoofSun = shared.uSun;
      fs = fs.replace('#include <opaque_fragment>', `
          if (uCityDay) {
            float lightK = clamp(dot(outgoingLight, vec3(0.21,0.72,0.07)), 0.0, 0.48);
            float eave = 1.0 - 0.26 * smoothstep(0.28, 0.48, vLP.y);
            if (vLN.y > 0.5 && abs(vLN.z) > 0.5) {
              float sunFace = step(0.0, vRoofFacing);
              float tile = mix(0.39, 0.78, sunFace) * mix(0.86, 1.0, smoothstep(0.45, 1.0, vLP.y));
              outgoingLight = diffuseColor.rgb * tile;
            } else {
              outgoingLight = diffuseColor.rgb * (0.20 + 0.19 * lightK) * eave;
            }
          }
          #include <opaque_fragment>`);
      sh.uniforms.uWin = shared.uWin;
      vs = vs.replace('#include <common>', '#include <common>\nattribute float aLit; uniform vec3 uRoofSun; varying float vRoofFacing; varying float vLit; varying vec3 vLP; varying vec3 vLN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit; vLP = position; vLN = normal; vRoofFacing = normal.z * dot(instanceMatrix[2].xyz, uRoofSun);');
      fs = fs.replace('#include <common>', '#include <common>\nuniform float uWin; varying float vRoofFacing; varying float vLit; varying vec3 vLP; varying vec3 vLN;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uWin > 0.0 && vLit > 0.0 && abs(vLN.z) > 0.6 && vLP.y > 0.2 && vLP.y < 0.46) {
            float cell = fract((vLP.x + 0.5) * 3.0 + vLit * 0.37);
            float w = step(0.3, cell) * step(cell, 0.7);
            totalEmissiveRadiance += vec3(1.0, 0.52, 0.2) * uWin * w;
          }`);
    }
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'bdhaze' + (opts.canopy ? 'c' : '') + (opts.tile ? 't' : '') + (opts.win ? 'w' : '');
}

// Allow for overhang from crowns and eaves at all four gardenWall openings.
function approach(x, z, pad = 12) {
  return (z >= 150 - pad && z <= 240 + pad && (Math.abs(x) <= 40 + pad || Math.abs(x - 150) <= 13 + pad))
    || (x >= 180 - pad && x <= 270 + pad && Math.min(Math.abs(z + 132), Math.abs(z - 122)) <= 12 + pad);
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
  const houses = [], trees = [], groves = [];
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
    const first = houses.length;
    const y0 = groundAt(cx, cz), cs = Math.cos(ang), sn = Math.sin(ang);
    const W = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs];
    const add = (lx, lz, w, d, rot) => { const [x, z] = W(lx, lz * facing); houses.push({ court: first, x, z, y: y0 - 0.3, w, d, h: d * (0.535 + rnd() * 0.06), rot: ang + rot }); };
    const mw = big ? CW - 6 : CW - 6 - rnd() * 3, md = big ? 9 : 6.5 + rnd();
    add(0, -CD / 2 + md / 2, mw, md, 0);                                                    // 正房
    if (rnd() < 0.88) { add(-CW / 2 + 3, 1, CD * 0.45, 5, Math.PI / 2); add(CW / 2 - 3, 1, CD * 0.45, 5, Math.PI / 2); } // 东西厢房
    else if (rnd() < 0.6) add(CW / 2 - 3, 1, CD * 0.45, 5, Math.PI / 2);
    if (rnd() < 0.8) add(-1.5, CD / 2 - 2.8, CW - 6, 5, 0);                                  // 倒座房 on the lane
    if (rnd() < 0.7) { const [x, z] = W((rnd() - 0.5) * 6, 1 + (rnd() - 0.5) * 4); trees.push([x, z, rnd() < 0.75 ? 0 : rnd() < 0.5 ? 2 : 3]); } // 院中槐 / 枣
    // Keep the entrance corridors wooded.
    if (approach(cx, cz, 22)) {
      houses.length = first;
      groves.push([cx, cz]);
    }
  };
  for (const S of sides) for (const [li, L] of lanes.entries()) {
    const ph = rnd() * 9, ph2 = rnd() * 9, ext = S.half + L.d + 40;
    const lane = (t) => {
      const off = L.d + 9 * Math.sin(t / 75 + ph) + 4 * Math.sin(t / 27 + ph2);
      return [S.o[0] + S.u[0] * t + S.n[0] * off, S.o[1] + S.u[1] * t + S.n[1] * off];
    };
    // Stagger the two sides independently. Leave a wooded gap after each
    // group of 3–6 courtyards instead of repeating paired rows.
    for (const sd of [1, -1]) {
      let t = -ext + rnd() * 35;
      while (t < ext) {
        const count = 3 + Math.floor(4 * rnd());
        for (let j = 0; j < count && t < ext; j++) {
          const [x, z] = lane(t), [x2, z2] = lane(t + 1);
          const ang = Math.atan2(x2 - x, z2 - z) - Math.PI / 2;
          const dep = sd * (14 + rnd() * 9);
          placeCourt(x + Math.sin(ang) * dep, z + Math.cos(ang) * dep,
            ang + (rnd() - 0.5) * Math.PI / 6, -sd);
          if (rnd() < 0.35) trees.push([x, z, rnd() < 0.4 ? 1 : rnd() < 0.6 ? 2 : 0]);
          t += 28 + rnd() * 9;
        }
        const [gx, gz] = lane(t);
        groves.push([gx + S.n[0] * sd * 16, gz + S.n[1] * sd * 16]);
        t += (30 + rnd() * 42) / L.dens;
      }
    }
  }
  // A meandering chain of overlapping crowns, with lateral offsets so the
  // groups merge without forming rows of spheres. Reserve the approach lanes.
  const crowns = [], belt = [];
  function grove(x, z, heading, near = false) {
    if (approach(x, z, 23)) return;
    const count = 7 + Math.floor(3 * rnd()), size = 5.4 + 2.6 * rnd(), tint = rnd();
    const cs = Math.cos(heading), sn = Math.sin(heading);
    let side = 0;
    for (let i = 0; i < count; i++) {
      const along = (i - (count - 1) / 2) * size * 0.66;
      side = 0.52 * side + size * (rnd() - 0.5) * 0.95;
      const px = x + cs * along - sn * side, pz = z + sn * along + cs * side;
      const r = size * (0.82 + 0.32 * rnd());
      crowns.push([px, pz, r, 1 + 0.65 * rnd(), tint * 0.65 + rnd() * 0.35]);
      if (near && rnd() < 0.24) belt.push([px, pz, Math.floor(rnd() * 3), 0.65 + rnd() * 0.28]);
    }
  }
  for (const [x, z] of groves) if (rnd() > 0.20) grove(x, z, rnd() * Math.PI);
  for (const side of sides) {
    for (const offset of [34, 58, 245]) {
      const span = side.half + offset;
      for (let t = -span + rnd() * 24; t < span; t += 20 + rnd() * 11) {
        if (rnd() < 0.23) continue;
        const off = offset + (rnd() - 0.5) * (offset > 200 ? 32 : 14);
        grove(side.o[0] + side.u[0] * t + side.n[0] * off,
              side.o[1] + side.u[1] * t + side.n[1] * off,
              Math.atan2(side.u[1], side.u[0]) + (rnd() - 0.5) * 1.15, offset < 70);
      }
    }
  }
  const hs = houses.slice(0, 2400);
  const hg = houseGeometry();
  const lit = new Float32Array(hs.length); for (let i = 0; i < hs.length; i++) lit[i] = rnd() < 0.18 ? 0.2 + rnd() * 0.8 : 0;
  hg.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 1));
  const hm = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), hs.length);
  hazeify(hm.material, shared, { win: true });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  hs.forEach((h, i) => {
    m4.compose(p.set(h.x, h.y, h.z), q.setFromAxisAngle(up, h.rot), s.set(h.w, h.h, h.d));
    hm.setMatrixAt(i, m4);
    const v = 0.7 + rnd() * 0.45, warmth = (rnd() - 0.5) * 0.1;
    hm.setColorAt(i, c.setRGB(v * (1 + warmth), v, v * (1 - warmth)));
  });
  hm.frustumCulled = false; hm.userData.noSnow = false; hm.name = 'cityHouses';
  grp.add(hm);

  const stems = [];
  const dark = new THREE.Color('#2c3823'), mid = new THREE.Color('#475538');
  const inner = [], outer = [];
  // Stagger three irregular rings around a broad shoulder. Six triangles per
  // sector including both caps, with shared vertices for smooth leaf lighting.
  function addCanopy(instances, sectors, name, extra = 0) {
    const xyz = [0, 1, 0, 0, -1, 0], colors = [1, 1, 1, 0.32, 0.32, 0.32], indices = [];
    for (let row = 0; row < 3; row++) for (let j = 0; j < sectors; j++) {
      const angle = (j + row * 0.38) * 2 * Math.PI / sectors;
      const radius = [0.67, 1, 0.73][row] * (0.84 + 0.32 * rnd());
      const y = 0.68 - row * 0.67 + (rnd() - 0.5) * 0.33;
      xyz.push(radius * Math.cos(angle), y, radius * Math.sin(angle));
      const light = 0.32 + 0.68 * ((y + 1) / 2) ** 2;
      colors.push(light, light, light);
      const i = 2 + row * sectors + j, next = 2 + row * sectors + (j + 1) % sectors;
      if (row === 0) indices.push(0, next, i);
      if (row === 2) indices.push(1, i, next);
      else indices.push(i, next, i + sectors, next, next + sectors, i + sectors);
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const canopy = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), instances.length + extra);
    instances.forEach(([x, y, z, r, angle, tint], i) => {
      m4.compose(p.set(x, y, z), q.setFromAxisAngle(up, angle),
        s.set(r, r * (0.45 + 0.20 * rnd()), r * (0.71 + 0.23 * rnd())));
      canopy.setMatrixAt(i, m4);
      canopy.setColorAt(i, c.lerpColors(dark, mid, Math.min(1, tint * 2)));
    });
    hazeify(canopy.material, shared, { canopy: true });
    canopy.name = name;
    grp.add(canopy);
    return canopy;
  }
  for (const [x, z, size, clearance, tint] of crowns) {
    const distance = Math.max(Math.abs(x) - 180, Math.abs(z) - 150);
    const list = distance < 212 ? inner : outer;
    const r = Math.min(distance < 80 ? 3.44 : 5.6, size * 0.76);
    const y = groundAt(x, z), center = y + clearance + 0.54 * r + rnd() * 1.6;
    const count = 3 + Math.floor(rnd() * 3), angle = rnd() * 2 * Math.PI;
    list.push([x, center, z, r, angle, tint]);
    for (let j = 0; j < count - 1; j++) {
      const a = angle + (j + rnd() * 0.28) * 2 * Math.PI / (count - 1);
      const radius = r * (0.73 + 0.26 * rnd());
      const offset = (r + radius) * (0.50 + 0.20 * rnd());
      list.push([x + offset * Math.cos(a), center - r * rnd() * 0.56,
        z + offset * Math.sin(a), radius, a, tint * 0.68 + rnd() * 0.32]);
    }
    stems.push([x, z, y, center]);
  }
  // Preserve the original night and weather layout, including its random sequence.
  const commonTrees = inner.length, commonStems = stems.length;
  hs.forEach((house, i) => {
    if (i % 6 === 0) return;
    const { x, y, z, rot, h, w, d } = house;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const side = x * sn + z * cs > 0 ? -1 : 1;
    const count = THREE.MathUtils.clamp(Math.round(w / 3.6), 3, 5);
    const radius = w / (1.22 * count);
    for (let j = 0; j < count; j++) {
      const u = ((j + 0.5) / count - 0.5) * w;
      const v = side * d * (0.40 + rnd() * 0.15);
      const px = x + u * cs + v * sn, pz = z - u * sn + v * cs;
      const center = y + h * (0.91 + 0.10 * rnd()) - radius * 0.55;
      inner.push([px, center, pz, radius, rot + rnd() * 0.36, rnd()]);
      const ground = groundAt(px, pz);
      if (center > ground) stems.push([px, pz, ground, center]);
    }
  });
  // Jitter independently of courtyard orientation. Keep the drifts next to the
  // wall and add a continuous, uneven overstorey across the intervening lanes.
  const savedSeed = seed, woodland = [];
  // One decision per courtyard, independent of the scatter and weather seeds.
  seed = 39071;
  const clearCourts = new Map();
  const roofs = new Map();
  for (const h of hs) {
    if (!clearCourts.has(h.court)) clearCourts.set(h.court, rnd() < 0.35);
    const pad = clearCourts.get(h.court) ? 3 : 0;
    const cs = Math.cos(h.rot), sn = Math.sin(h.rot);
    for (let x = h.x - 18; x <= h.x + 18; x += 9) for (let z = h.z - 18; z <= h.z + 18; z += 9) {
      const cell = key(x, z);
      if (!roofs.has(cell)) roofs.set(cell, []);
      roofs.get(cell).push({ h, cs, sn, pad });
    }
  }
  seed = 7183;
  const spacing = 7.1;
  for (let z = -400; z <= 400; z += spacing) for (let x = -430; x <= 430; x += spacing) {
    const px = x + (rnd() - 0.5) * spacing, pz = z + (rnd() - 0.5) * spacing;
    const d = Math.max(Math.abs(px) - 180, Math.abs(pz) - 150);
    if (d < 22 || d > 246 || approach(px, pz)) continue;
    let clear = false;
    if (roofs.get(key(px, pz))?.some(({ h, cs, sn, pad }) => {
      const dx = px - h.x, dz = pz - h.z;
      const u = Math.abs(dx * cs - dz * sn) - h.w * 0.54;
      const v = Math.abs(dx * sn + dz * cs) - h.d * 0.57;
      if (u < pad && v < pad) clear = true;
      return u < 0 && v < 0;
    })) continue;
    // Consume the same samples even in clearings so nearby trees stay put.
    const r = 2 + 6 * rnd() ** 0.65, rise = rnd() * 2.9;
    const angle = rnd() * Math.PI * 2, tint = rnd();
    if (clear) continue;
    const y = groundAt(px, pz);
    woodland.push([px, y + 1.9 + r * 0.54 + rise, pz, r, angle, tint, y]);
  }
  seed = savedSeed;
  const canopy = addCanopy(inner, 9, 'outerCanopy', Math.max(0, commonTrees + woodland.length - inner.length));
  addCanopy(outer, 6, 'outerCanopyFar');
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.22, 1, 5, 1, true),
    new THREE.MeshLambertMaterial({ color: '#31291f' }), Math.max(stems.length, commonStems + woodland.length));
  stems.forEach(([x, z, bottom, top], i) => {
    m4.compose(p.set(x, (bottom + top) / 2 - 0.15, z), q.identity(), s.set(1, top - bottom + 0.3, 1));
    trunks.setMatrixAt(i, m4);
  });
  hazeify(trunks.material, shared);
  trunks.name = 'outerTrunks';
  grp.add(trunks);
  const list = belt.concat(trees.filter(([x, z]) => !approach(x, z)));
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
  // Only the tails of these two existing instance buffers change with the light.
  const layouts = [
    [canopy.instanceMatrix, commonTrees], [canopy.instanceColor, commonTrees],
    [trunks.instanceMatrix, commonStems],
  ].map(([attr, first]) => {
    const tail = attr.array.subarray(first * attr.itemSize);
    return { attr, tail, original: tail.slice() };
  });
  woodland.forEach(([x, y, z, r, angle, tint, bottom], i) => {
    const height = r * (0.45 + 0.20 * rnd());
    const aspect = Math.sqrt(0.6 + 0.9 * rnd());
    m4.compose(p.set(x, y, z), q.setFromAxisAngle(up, angle),
      s.set(r * aspect, height, r / aspect));
    canopy.setMatrixAt(commonTrees + i, m4);
    canopy.setColorAt(commonTrees + i, c.lerpColors(dark, mid, tint));
    m4.compose(p.set(x, (bottom + y) / 2 - 0.15, z), q.identity(), s.set(1, y - bottom + 0.3, 1));
    trunks.setMatrixAt(commonStems + i, m4);
  });
  for (const layout of layouts) layout.wooded = layout.tail.slice();
  let wooded;
  grp.userData.setWoodland = enabled => {
    if (enabled === wooded) return;
    wooded = enabled;
    for (const { attr, tail, original, wooded: forest } of layouts) {
      tail.set(enabled ? forest : original);
      attr.needsUpdate = true;
    }
    canopy.count = enabled ? commonTrees + woodland.length : inner.length;
    trunks.count = enabled ? commonStems + woodland.length : stems.length;
    canopy.boundingSphere = trunks.boundingSphere = null;
    canopy.boundingBox = trunks.boundingBox = null;
    grp.userData.count = grp.children.reduce((a, m) => a + m.count, 0);
  };
  grp.userData.setWoodland(true);
  return grp;
}

// fog: the THREE.Fog whose colour drives the layers. Returns a group: the city, two tree lines, the
// hills and a plain under everything (it sits below the pond bed, so the terrain and its skirt
// simply cover it wherever they exist).
export function buildBackdrop(fog) {
  const group = new THREE.Group(); group.name = 'backdrop';
  // uDens: haze per metre for the distant layers (main.js sets it per time of day)
  const shared = { uSun: { value: new THREE.Vector3() }, uCityDusk: { value: false }, uCityDay: { value: true }, uFog: { value: fog.color.clone() }, uTint: { value: new THREE.Color(0.9, 1.0, 0.94) }, uDens: { value: 0.0016 }, uWin: { value: 0 } };
  const layers = [
    { r: 1500, top: 48, segs: 512, kind: 1, dark: 0.38, h0: 9, amp: 27, fine: 0, soft: 2, order: -0.9 },
    { r: 600, top: 24, segs: 512, kind: 0, dark: 0.32, h0: 3, amp: 9, fine: 1.5, soft: 1, order: -0.8 },
  ];
  group.userData.hills = [];
  for (const L of layers) {
    const m = new THREE.Mesh(ringStrip(L.r, L.top, L.segs), stripMaterial(shared, L));
    m.frustumCulled = false; m.renderOrder = L.order; m.userData.noSnow = true;
    if (L.kind === 1) group.userData.hills.push(m);
    group.add(m);
  }
  // the plain: low-saturation grey-green fields with lanes and hamlets as large soft patches
  const plain = new THREE.Mesh(new THREE.RingGeometry(150, 1900, 96, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    fog: false, uniforms: { ...shared },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform vec3 uFog, uTint, uSun; uniform bool uCityDay, uCityDusk; uniform float uDens; varying vec3 vW;
      ${DUSK_HORIZON}
      ${NOISE_GLSL}
      ${OUTER_HAZE}
      void main(){
        vec2 q = mat2(0.96, -0.28, 0.28, 0.96) * vW.xz;
        float plot = bh(floor(q / vec2(46.0, 28.0)));
        vec2 f = fract(q / vec2(46.0, 28.0));
        float lane = 1.0 - smoothstep(0.0, 0.04, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
        float clump = smoothstep(0.55, 0.8, bn(vW.xz / 38.0) * 0.7 + bn(vW.xz / 11.0) * 0.3);
        float L = dot(uFog, vec3(0.2126, 0.7152, 0.0722));
        vec3 field = L * mix(vec3(0.31, 0.35, 0.24), vec3(0.39, 0.43, 0.32), plot);   // grey-green fields
        vec3 c = mix(field, L * vec3(0.44, 0.46, 0.38), lane * 0.6);                 // dusty lanes
        c = mix(c, L * vec3(0.2, 0.24, 0.19), clump * 0.85);                         // tree clumps, hamlets
        float k = 1.0 - exp(-length(vW - cameraPosition) * uDens);
        if (uCityDay || uCityDusk) {
          c = vec3(0.042, 0.059, 0.039) * (0.84 + 0.25 * plot);
          k = mix(k, 0.0, smoothstep(12.0, 25.0, cameraPosition.y));
          k = mix(k, 1.0, outerMist(vW));
        }
        vec3 horizon = uFog;
        if (uCityDusk) {
          vec3 rd = normalize(vW - cameraPosition);
          horizon = duskLand(rd, uSun, length(vW.xz), uFog);
        }
        gl_FragColor = vec4(mix(c, horizon, k), 1.0);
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
