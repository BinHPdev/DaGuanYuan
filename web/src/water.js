// Water surface: fresnel sky reflection, ripples advected along a CPU-built flow map
// (two-phase flow-map technique), foam where the 沁芳 stream runs fast, sun glint.
import * as THREE from 'three';
import L from './layout.json';
import { snowAlbedoGLSL } from './snow.js';
import { waterDepthMetric } from './terrain.js';

// ---------------------------------------------------------------- flow field
// Covers the 420×360 water plane. RG = flow direction·speed (0..1 → -1..1), B = foam mask.
const FX0 = -210, FZ0 = -180, FW = 420, FD = 360, NX = 336, NZ = 288;
const field = new Float32Array(NX * NZ * 3); // vx, vz (m/s), foam
let built = false;

// Same landing point as buildCascade: 4.6 m upstream, then 1.5 m of fall.
const sluice = L.places.find(p => p.id === 'qinfangzha');
const [, upstream, downstream] = L.water.streams[0].pts;
const fall = new THREE.Vector2(sluice.x,sluice.z).addScaledVector(
  new THREE.Vector2(...downstream).sub(new THREE.Vector2(...upstream)).normalize(), -3.1);
const SOURCES = [{ x: fall.x, z: fall.y, r: 2, k: 1 }];

function buildField() {
  if (built) return;
  built = true;
  const streams = L.water.streams;
  const pd = L.water.pond;
  // pond circulation: from the inflow (end of the north stream) toward the two outflows
  const inflow = streams[0].pts.at(-1), outs = [streams[1].pts[0], streams[2].pts[0]];
  for (let j = 0; j < NZ; j++) {
    const z = FZ0 + ((j + 0.5) / NZ) * FD;
    for (let i = 0; i < NX; i++) {
      const x = FX0 + ((i + 0.5) / NX) * FW;
      let vx = 0, vz = 0, wsum = 0, foam = 0;
      for (const s of streams) {
        const half = s.width / 2 + 2.5;
        for (let k = 0; k < s.pts.length - 1; k++) {
          const [ax, az] = s.pts[k], [bx, bz] = s.pts[k + 1];
          const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, l = Math.sqrt(l2);
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
          const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
          if (d > half) continue;
          const bank = 1 - (d / half) ** 2;               // fastest mid-channel
          const w = bank * bank + 1e-3;
          vx += (dx / l) * bank * w; vz += (dz / l) * bank * w; wsum += w;
        }
      }
      if (wsum > 0) { vx /= wsum; vz /= wsum; vx *= 1.0; vz *= 1.0; }
      const e = Math.hypot((x - pd.cx) / pd.rx, (z - pd.cz) / pd.rz);
      if (e < 1.08) {
        // slow drift: away from the inflow, toward the outflows
        let px = 0, pz = 0;
        const dxi = x - inflow[0], dzi = z - inflow[1], ri = Math.max(dxi * dxi + dzi * dzi, 40);
        px += (dxi / ri) * 60; pz += (dzi / ri) * 60;
        for (const o of outs) { const dxo = o[0] - x, dzo = o[1] - z, ro = Math.max(dxo * dxo + dzo * dzo, 40); px += (dxo / ro) * 45; pz += (dzo / ro) * 45; }
        // plus a gentle clockwise swirl
        px += -(z - pd.cz) / pd.rz * 0.06; pz += (x - pd.cx) / pd.rx * 0.06;
        const m = Math.hypot(px, pz), cap = 0.22;
        if (m > cap) { px *= cap / m; pz *= cap / m; }
        const k = Math.min(1, Math.max(0, (1.08 - e) / 0.2)) * (wsum > 0 ? 0.4 : 1);
        vx = vx * (1 - k) + px * k; vz = vz * (1 - k) + pz * k;
      }
      for (const s of SOURCES) {
        const d = Math.hypot(x - s.x, z - s.z);
        if (d < s.r) foam = Math.max(foam, s.k * (1 - d / s.r) ** 1.3);
      }
      const o = (j * NX + i) * 3;
      field[o] = vx; field[o + 1] = vz; field[o + 2] = foam;
    }
  }
}

// Flow velocity (m/s, unit speed = 1 → scaled by FLOW_SPEED) at a world position, bilinear.
export const FLOW_SPEED = 1.1;
export function flowAt(x, z, out = [0, 0]) {
  buildField();
  const fi = ((x - FX0) / FW) * NX - 0.5, fj = ((z - FZ0) / FD) * NZ - 0.5;
  const i0 = Math.max(0, Math.min(NX - 2, Math.floor(fi))), j0 = Math.max(0, Math.min(NZ - 2, Math.floor(fj)));
  const tx = Math.max(0, Math.min(1, fi - i0)), tz = Math.max(0, Math.min(1, fj - j0));
  let vx = 0, vz = 0;
  for (const [di, dj, w] of [[0, 0, (1 - tx) * (1 - tz)], [1, 0, tx * (1 - tz)], [0, 1, (1 - tx) * tz], [1, 1, tx * tz]]) {
    const o = ((j0 + dj) * NX + i0 + di) * 3;
    vx += field[o] * w; vz += field[o + 1] * w;
  }
  out[0] = vx * FLOW_SPEED; out[1] = vz * FLOW_SPEED;
  return out;
}

function flowTexture() {
  buildField();
  const data = new Uint8Array(NX * NZ * 4);
  for (let p = 0; p < NX * NZ; p++) {
    data[p * 4] = Math.round(THREE.MathUtils.clamp(field[p * 3] * 0.5 + 0.5, 0, 1) * 255);
    data[p * 4 + 1] = Math.round(THREE.MathUtils.clamp(field[p * 3 + 1] * 0.5 + 0.5, 0, 1) * 255);
    data[p * 4 + 2] = Math.round(THREE.MathUtils.clamp(field[p * 3 + 2], 0, 1) * 255);
  }
  // A = distance from the bank (0 at the shoreline → 1 at ≥ 8 m), for depth colour and transparency
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = FX0 + ((i + 0.5) / NX) * FW, z = FZ0 + ((j + 0.5) / NZ) * FD;
    data[(j * NX + i) * 4 + 3] = Math.round(THREE.MathUtils.clamp(waterDepthMetric(x, z) / 8, 0, 1) * 255);
  }
  const t = new THREE.DataTexture(data, NX, NZ, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

// Project waterline crossings onto the surrounding terrain grid once. The
// flow atlas stores an ellipse metric, which underestimates distance at the
// lake ends. Use horizontal metres here, independent of bed slope.
function bankDistances(terrain) {
  const p = terrain.attributes.position;
  const {width, height, widthSegments: nx, heightSegments: nz} = terrain.parameters;
  const stride = nx + 1, rx = Math.ceil(4*nx/width), rz = Math.ceil(4*nz/height);
  const distances = new Float32Array(p.count).fill(4);
  function crossing(a, b, i, j) {
    if ((p.getY(a) > 0) === (p.getY(b) > 0)) return;
    const t = p.getY(a) / (p.getY(a)-p.getY(b));
    const x = THREE.MathUtils.lerp(p.getX(a),p.getX(b),t);
    const z = THREE.MathUtils.lerp(p.getZ(a),p.getZ(b),t);
    for (let row = Math.max(0,j-rz); row <= Math.min(nz,j+rz); row++) {
      for (let col = Math.max(0,i-rx); col <= Math.min(nx,i+rx); col++) {
        const k = row*stride + col;
        distances[k] = Math.min(distances[k],Math.hypot(p.getX(k)-x,p.getZ(k)-z));
      }
    }
  }
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const k = j*stride+i;
    if (i < nx) crossing(k,k+1,i,j);
    if (j < nz) crossing(k,k+stride,i,j);
    if (i < nx && j < nz) crossing(k+1,k+stride,i,j);
  }
  // Largest nearby inscribed water disc touching each bank cell. Its radius
  // estimates channel half-width, saturated at 4 m (1.2 m of shade).
  const radii = new Float32Array(p.count);
  for (let k = 0; k < p.count; k++) {
    const r = distances[k];
    if (p.getY(k) >= 0 || r < 0.1) continue;
    const x = k % stride, z = Math.floor(k / stride);
    if (r < 4 && (distances[k-1] > r || distances[k+1] > r) &&
        (distances[k-stride] > r || distances[k+stride] > r)) continue;
    if (r === 4 && distances[k-1] === 4 && distances[k+1] === 4 &&
        distances[k-stride] === 4 && distances[k+stride] === 4) continue;
    for (let j = Math.max(0,z-rz); j <= Math.min(nz,z+rz); j++)
      for (let i = Math.max(0,x-rx); i <= Math.min(nx,x+rx); i++) {
        const id = j*stride+i;
        if (distances[id] <= 1.8 && Math.hypot((i-x)*width/nx,(j-z)*height/nz) <= r+0.5)
          radii[id] = Math.max(radii[id], r);
      }
  }
  return { distances, radii };
}

// The terrain is built after the water material. Once both are in the scene, copy
// just the wet triangles onto y=0. Interpolated signed depth then reaches exactly
// zero at the terrain intersection, including steep banks and the small inlets.
function wetSurface(terrain) {
  const p = terrain.attributes.position, faces = terrain.index.array;
  const { distances, radii } = bankDistances(terrain), banks = [], widths = [];
  const ids = new Int32Array(p.count).fill(-1), positions = [], depths = [], indices = [];
  for (let i = 0; i < faces.length; i += 3) {
    if (p.getY(faces[i]) > 0 && p.getY(faces[i+1]) > 0 && p.getY(faces[i+2]) > 0) continue;
    for (let j = i; j < i + 3; j++) {
      const k = faces[j];
      if (ids[k] < 0) {
        ids[k] = depths.length;
        positions.push(p.getX(k), 0, p.getZ(k));
        depths.push(-p.getY(k));
        banks.push(p.getY(k) > 0 ? -distances[k] : distances[k]);
        widths.push(0.30 * Math.min(4, radii[k] || 4));
      }
      indices.push(ids[k]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('bedDepth', new THREE.Float32BufferAttribute(depths, 1));
  geo.setAttribute('bankDistance', new THREE.Float32BufferAttribute(banks, 1));
  geo.setAttribute('shadeWidth', new THREE.Float32BufferAttribute(widths, 1));
  geo.setIndex(indices);
  return geo;
}

export function buildWater(sunDir) {
  const geo = new THREE.PlaneGeometry(FW, FD, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uDayWater: { value: false }, uDuskWater: { value: false },
        uSun: { value: sunDir.clone() },
        uDeep: { value: new THREE.Color('#182a22') },
        uShallow: { value: new THREE.Color('#26362d') },
        uSky: { value: new THREE.Color('#b9d0dc') },
        // sky colour seen in the water, pre-linearised (sRGB-encoded; the shader squares them). main.js
        // writes them from the HDRI's zenith / horizon in setTime (as uSkyTop / uSkyHor, aliases below).
        uSkyZenith: { value: new THREE.Color('#6d8fae') }, uSkyHorizon: { value: new THREE.Color('#c9d3d6') },
        uSnow: { value: 0 }, uRain: { value: 0 },
        uDayMirror: { value: new THREE.Color(0.062, 0.079, 0.069) },
        uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflK: { value: 0 },
        uCover: { value: null }, uCoverSize: { value: null },
        uFlow: { value: null },
        uFlowRect: { value: new THREE.Vector4(FX0, FZ0, FW, FD) },
        uFlowSpeed: { value: FLOW_SPEED },
      },
    ]),
    vertexShader: /* glsl */ `
      attribute float bedDepth, bankDistance, shadeWidth; varying float vBed, vBank, vShadeWidth;
      varying vec3 vWorld; varying vec4 vReflUv; uniform mat4 uReflMat;
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vBed = bedDepth; vBank = bankDistance; vShadeWidth = shadeWidth;
        vWorld = wp.xyz; vReflUv = uReflMat * wp;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying float vBed, vBank, vShadeWidth;
      uniform float uTime; uniform vec3 uSun; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform float uSnow; uniform float uRain;
      uniform bool uDayWater, uDuskWater;
      uniform sampler2D uCover, uWaterCanopy;
      uniform vec2 uCoverSize;
      // The grass pass has already rasterised all overhead geometry at 25 cm.
      // Only account for objects above the water.
      float coverAt(vec2 uv) {
        vec2 h = texture2D(uCover, uv).rg;
        return h.g * smoothstep(0.0, 0.055, h.r / max(h.g,0.001));
      }
      // Above the planar mirror cutoff, trace the reflected ray against the
      // existing roof height and crown grids. Their Z axes run opposite ways.
      float bankSilhouette(vec2 origin, vec3 ray) {
        vec2 slope = ray.xz / max(0.18, ray.y);
        float hit = 0.0;
        // At dusk the shallow ray can step across a small pavilion in
        // one stride. Interleave half steps over the same height range.
        int steps = uDuskWater ? 17 : 9;
        for (int i = 0; i < steps; ++i) {
          float h = 1.0 + (uDuskWater ? 0.7 : 1.4) * float(i);
          vec2 uv = (origin + h * slope) / uCoverSize;
          vec2 roof = texture2D(uCover, 0.5 + uv * vec2(1.0,-1.0)).rg;
          float crown = texture2D(uWaterCanopy, 0.5 + uv).r;
          float tree = smoothstep(0.07,0.40,crown) * smoothstep(1.5,4.0,h)
                     * smoothstep(h-1.5,h+1.5,5.0+7.0*crown);
          float built = roof.g * smoothstep(h-0.6,h+0.6,roof.r/max(roof.g,0.001));
          hit = max(hit, max(tree,built));
        }
        return hit;
      }
      uniform sampler2D uFlow; uniform vec4 uFlowRect; uniform float uFlowSpeed;
      varying vec3 vWorld; varying vec4 vReflUv; uniform mat4 uReflMat; uniform sampler2D uRefl; uniform float uReflK; uniform vec3 uDayMirror;
      #include <fog_pars_fragment>
      // Daylight uses the filtered linear mirror directly. Other skies keep
      // their procedural horizon in place of the fog background.
      vec3 mirrorAt(vec2 uv, vec3 sky) {
        vec3 c = texture2D(uRefl,uv).rgb;
        #ifdef USE_FOG
          if (!uDayWater) {
            vec3 d = (c-fogColor) / max(vec3(0.01),fogColor);
            c = mix(sky,c,smoothstep(0.0005,0.02,dot(d,d)));
          }
        #endif
        return c;
      }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      // Differentiate the cubic interpolant directly. Four lattice samples per octave
      // instead of sixteen, and no offsets crossing cell boundaries.
      vec2 slope(vec2 q) {
        vec2 i = floor(q), f = fract(q), u = f * f * (3.0 - 2.0 * f);
        float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + 1.0);
        return 6.0 * f * (1.0 - f) * vec2(mix(b-a, d-c, u.y), mix(c-a, d-b, u.x));
      }
      vec2 grad(vec2 q, float footprint) {
        float fine = 1.0 - smoothstep(0.08, 0.23, footprint);
        return slope(q)*(1.0-smoothstep(0.16,0.5,footprint)) + (0.5 * 2.13 * fine) * slope(q * 2.13 + 3.7);
      }
      // raindrop rings: one drop per cell per cycle, expanding ring whose slope perturbs the normal
      vec2 drops(vec2 p, float t, float footprint) {
        vec2 g = vec2(0.0);
        for (int L = 0; L < 2; L++) {
          float sc = L == 0 ? 1.6 : 2.9;
          // Fade each ring before its wavelength spans fewer than two pixels.
          float resolvedRing = 1.0 - smoothstep(0.025, 0.08, footprint * sc);
          if (resolvedRing <= 0.0) continue;
          vec2 q = p * sc + float(L) * 7.3, c = floor(q);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 cc = c + vec2(i, j);
            float h = hash(cc), ph = fract(t * (0.9 + 0.5 * h) + h * 7.0);
            vec2 ctr = cc + 0.2 + 0.6 * vec2(hash(cc + 1.3), hash(cc + 2.7));
            vec2 dv = q - ctr; float d = length(dv);
            float r = ph * 0.9, w = d - r;
            float ring = sin(w * 38.0) * exp(-w * w * 160.0) * (1.0 - ph) * (1.0 - ph);
            g += dv / max(d, 0.06) * ring * 0.9 * resolvedRing;
          }
        }
        return g;
      }
      vec2 wave(vec2 p, vec2 dir, float freq) {
        // Gravity waves, metres and seconds. The pond bed is at -1.6 m.
        float ph = dot(p, dir) * freq + uTime * sqrt(9.81 * freq);
        float projected = freq * max(length(dFdx(p)),length(dFdy(p)));
        return dir * cos(ph) * freq * (1.0-smoothstep(0.82,3.14,projected));
      }
      void main() {
        vec2 p = vWorld.xz;
        float footprint = max(length(dFdx(p)), length(dFdy(p)));
        vec4 fl = texture2D(uFlow, (p - uFlowRect.xy) / uFlowRect.zw);
        vec2 flow = fl.rg * 2.0 - 1.0;
        float speed = length(flow);
        vec2 dropLocal = p - vec2(${fall.x.toFixed(4)}, ${fall.y.toFixed(4)});
        float foamMask = fl.b*(1.0-smoothstep(0.65,2.0,length(dropLocal)))*(1.0-uSnow);
        float column = max(vBed, 0.0);             // actual submerged depth in metres
        float depth = fl.a * smoothstep(0.0, 0.6, column); // shelter near the shore
        float frozen = uSnow;

        // two-phase flow map: two copies of the ripple field advected along the flow,
        // each reset every cycle and cross-faded so the stretching never shows.
        const float cyc = 1.8;
        // Stagger resets along the flow field to avoid a pond-wide pulse.
        float cycle = uTime / cyc + dot(p, vec2(0.021, 0.013));
        float ph0 = fract(cycle), ph1 = fract(cycle + 0.5);
        float w1 = smoothstep(0.0, 0.5, abs(ph0 - 0.5));
        vec2 adv = flow * uFlowSpeed * cyc;
        vec2 q0 = p - adv * ph0, q1 = p - adv * ph1 + vec2(17.3, 9.1);
        float varianceGain = inversesqrt(w1*w1 + (1.0-w1)*(1.0-w1));
        vec2 gf = mix(grad(q0 * 1.1, footprint * 1.1), grad(q1 * 1.1, footprint * 1.1), w1) * varianceGain;
        vec2 gf2 = vec2(0.0);
        float detail = smoothstep(0.06, 0.14, speed + foamMask) * (1.0 - smoothstep(0.08, 0.3, footprint));
        if (detail > 0.0) gf2 = mix(grad(q0 * 3.4 + 4.0, footprint * 3.4), grad(q1 * 3.4 + 4.0, footprint * 3.4), w1) * detail;

        // wind: gusts ruffle patches of the pond ("cat's paws") while sheltered water stays glassy
        float gust = vnoise(p * 0.035 + vec2(uTime * 0.05, -uTime * 0.03)) * 0.7 + vnoise(p * 0.11 - uTime * 0.08) * 0.3;
        float wind = smoothstep(0.42, 0.78, gust) * smoothstep(0.02, 0.25, depth);
        vec2 chop = wave(p, normalize(vec2(1.0, 0.3)), 2.3) * 0.009
                  + wave(p, normalize(vec2(-0.4, 1.0)), 4.1) * 0.006
                  + wave(p, normalize(vec2(0.7, -0.8)), 7.3) * 0.004;
        vec2 cats = wave(p, normalize(vec2(0.9, 0.5)), 11.0) * 0.5 + wave(p, normalize(vec2(-0.6, 0.8)), 15.0) * 0.35 + wave(p, normalize(vec2(0.2, -1.0)), 19.0) * 0.25;
        vec2 g = chop * (0.25 + 0.75 * wind) * (1.0 - 0.6 * speed)
               + cats * 0.0012 * wind * (1.0 - smoothstep(0.08, 0.22, footprint))
               + gf * (0.006 + 0.027 * speed) + gf2 * (0.006 + 0.022 * speed + 0.05 * foamMask);
        // Rotated noise fields avoid periodic crests at map scale.
        mat2 rot = mat2(0.8,0.6,-0.6,0.8);
        vec2 slow = p + uTime*vec2(0.19,-0.09);
        float resolved = 1.0-smoothstep(0.055,0.29,footprint);
        vec2 swell = 0.043*slope(slow/8.4)
                   + 0.036*transpose(rot)*slope(rot*(p-uTime*0.16)/5.2+8.7);
        if (uDayWater) swell *= 3.18;
        g = g*resolved + swell*mix(0.14,1.0,resolved);
        float slopeLimit = mix(0.085, 0.10, smoothstep(0.22, 0.85, speed));
        if (uDayWater) g *= inversesqrt(1.0 + dot(g,g)/0.0324);
        else g *= min(1.0, slopeLimit / max(length(g), 1e-5));
        if (uRain > 0.0) {
          g *= 1.0 - 0.35 * uRain;
          g += drops(p, uTime, footprint) * 0.085 * uRain;
        }
        // Sheltered shallows and solid ice do not carry open-water chop.
        g *= (1.0 - frozen) * mix(0.22, 1.0, smoothstep(0.0, 0.54, column));
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 v = normalize(cameraPosition - vWorld);
        float cosT = clamp(dot(n, v), 0.0, 1.0);
        float fres = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);   // Schlick, water F0 = 0.02

        // body colour: dark tea-green in deep water; near the bank the brown bed shows through
        // unlit constants follow the time-of-day water level (main.js darkens uShallow at night / in rain)
        float lvl = clamp(dot(uShallow, vec3(0.2126, 0.7152, 0.0722)) / 0.058, 0.03, 1.0);
        // sky light (pre-linearised: squared here as for the reflection below)
        vec3 skyZ = uSkyZenith * uSkyZenith, skyH = uSkyHorizon * uSkyHorizon;
        float skyAmb = dot(skyZ * 0.6 + skyH * 0.4, vec3(0.2126, 0.7152, 0.0722));
        // light scattered back out of the water column: a fraction of the sky light, tinted by the
        // time-of-day water colour (luminance-normalised) — grey-green by day, nothing at night
        vec3 hueD = uDeep / max(dot(uDeep, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
        vec3 hueS = uShallow / max(dot(uShallow, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
        vec3 scatD = min(skyAmb, 0.38 * lvl) * mix(hueD, vec3(1.0), 0.3) * 0.15, scatS = min(skyAmb, 0.38 * lvl) * mix(hueS, vec3(1.0), 0.45) * 0.19;
        vec3 deepC = mix(uDeep, scatD, 0.25);
        vec3 midC = mix(uShallow, scatS, 0.25);
        vec3 bedC = vec3(0.13, 0.105, 0.065) * lvl * (column < 0.4 ? 0.8 + 0.4 * vnoise(p * 0.7) : 1.0);
        vec3 base = mix(bedC, midC, smoothstep(0.0, 0.6, column));
        base = mix(base, deepC, smoothstep(0.6, 1.55, column));
        base *= 0.92 + 0.08 * vnoise(p * 0.08);
        float bodyY = dot(base,vec3(0.2126,0.7152,0.0722));
        base = mix(base,bodyY*vec3(1.025,0.997,0.956),0.38);
        // Reflected sky follows the wave normal.
        vec3 flatRay = vec3(-v.x,v.y,-v.z);
        vec3 rv = reflect(-v, n);
        vec3 skyG = mix(skyH, skyZ, pow(clamp(rv.y, 0.0, 1.0), 0.45));
        float down = smoothstep(0.02,0.92,rv.y);
        float openWater = smoothstep(1.65,3.0,vBank);
        vec3 skyGain = vec3(0.5);
        if (uDayWater) {
          // Broad slopes vary both sky reflection and underwater illumination.
          float face = dot(swell,vec2(0.8,0.6));
          float light = smoothstep(-0.095,0.095,face)-0.5;
          base = mix(uShallow,1.18*uDeep,smoothstep(0.48,1.50,column));
          base *= 1.0 + 1.18*light*openWater;
          skyGain = vec3(0.14,0.16,0.13);
        } else if (uDuskWater) {
          // Broad sunset glow on the flat horizon, behind the silhouettes below.
          vec2 azimuth = flatRay.xz / max(length(flatRay.xz),0.001);
          float sunward = dot(azimuth,normalize(uSun.xz));
          float band = (1.0-smoothstep(0.303,0.341,flatRay.y))
                     * smoothstep(-0.32,0.54,sunward);
          skyG = mix(vec3(0.021,0.029,0.043),vec3(0.008,0.014,0.024),down)
               + vec3(0.69,0.30,0.095)*band;
          skyGain = vec3(1.0);
          base = vec3(0.0030,0.0042,0.0056);
        }
        vec3 sky = skyG * skyGain;
        // wind lanes: long soft streaks along the breeze where the surface is ruffled (it reflects a
        // broader, dimmer patch of sky) beside glassy lanes — large-scale light and dark, not a wave pattern
        vec2 wd = vec2(0.94, 0.34);
        vec2 wq = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
        float lane = vnoise(wq * vec2(0.012, 0.055) + vec2(uTime * 0.012, 0.0)) * 0.65 + vnoise(wq * vec2(0.03, 0.12) - vec2(uTime * 0.02, 0.0)) * 0.35;
        lane = mix(0.5,lane,resolved);
        float ruffle = smoothstep(0.38, 0.72, lane) * smoothstep(0.02, 0.2, depth);
        // without the planar mirror: the banks' foliage mirrored in the near-shore band
        vec3 refl = (uDayWater || uDuskWater) ? sky
          : mix(vec3(0.035, 0.045, 0.025) * lvl, sky, smoothstep(0.03, 0.4, depth));
        if (uReflK > 0.0 && frozen < 1.0) {
          vec2 uv = vReflUv.xy / max(vReflUv.w, 0.001);
          vec2 edge = min(uv, 1.0 - uv);
          float rangeK = smoothstep(5.0,43.0,distance(vWorld,cameraPosition));
          // Range changes along the horizontal sightline. Use the screen-right
          // projection for the other coordinate so it doesn't collapse to zero.
          vec2 ray = p - cameraPosition.xz;
          vec2 vdir = ray / max(length(ray), 0.001);
          vec2 rightXZ = normalize(vec2(viewMatrix[0].x, viewMatrix[2].x));
          vec2 waves = vec2(dot(ray,vdir), dot(ray,rightXZ) * 0.20);
          vec2 pixelUV = vec2(length(dFdx(uv)),length(dFdy(uv)));
          vec2 activeUV = pixelUV*smoothstep(vec2(0.0),vec2(0.045),edge)
                        * smoothstep(0.0,0.42,column)*(1.0-frozen);
          vec2 shift, dy;
          if (uRain > 0.0) {
            float band = max(fwidth(waves.x), fwidth(waves.y));
            float fineK = 1.0-smoothstep(0.35/1.5,0.35,band);
            float broadK = 1.0-smoothstep(1.6/1.5,1.6,band);
            vec2 drift = vec2(0.82,0.12)*uTime;
            float broad = (2.0*vnoise((waves-drift*0.13)/1.6+17.3)-1.0)*broadK;
            // Stagger ripples between neighbouring crests and bridge the octave gap.
            float mid = (2.0*vnoise((waves-drift*0.17)/0.90+8.2)-1.0)
                      * (1.0-smoothstep(0.90/1.5,0.90,band));
            float fine = (2.0*vnoise((waves-drift*0.21)/0.35+vec2(0.42*mid,0.0))-1.0)*fineK;
            // Keep lamp cores connected across neighbouring scanlines.
            shift = vec2(2.6, 4.0)*g + vec2(0.16, 0.08)*fine;
            shift *= inversesqrt(1.0+dot(shift,shift));
            shift *= mix(8.0,2.3,rangeK);
          } else {
            // Crossfade fixed wavelengths as each crest shrinks from 3 to 1.5 px.
            // Keep lateral cells short enough to break up reflected rails.
            vec4 phase = (waves.x-0.14*uTime)/vec4(0.05,0.15,0.45,1.35);
            vec4 resolved = 1.0-smoothstep(vec4(1.0/3.0),vec4(1.0/1.5),fwidth(phase));
            float across = waves.y*5.0-0.025*uTime;
            float fine = 2.0*vnoise(vec2(phase.x,across/0.10))-1.0;
            float mid = 2.0*vnoise(vec2(phase.y,across/0.17)+8.2)-1.0;
            float broad = 2.0*vnoise(vec2(phase.z,across/0.27)+17.3)-1.0;
            float swell = 2.0*vnoise(vec2(phase.w,across/0.46)+31.7)-1.0;
            float ripple = mix(swell*resolved.w,broad,resolved.z);
            ripple = mix(mix(ripple,mid,resolved.y),fine,resolved.x);
            float exposed = smoothstep(1.5,2.5,vBank)*(0.60+0.40*ruffle);
            // Signed pixel displacement. Saturate only near the extremes.
            float stretch = 2.2*ripple;
            stretch *= exposed*mix(9.0,11.0,rangeK)*inversesqrt(1.0+stretch*stretch);
            shift = vec2(0.19*swell*resolved.w,1.0)*stretch;
            dy = vec2(0.0,activeUV.y*(0.7*exposed+0.28*abs(stretch)));
          }
          vec2 ruv = uv + shift*activeUV;
          vec3 mir;
          if (uRain > 0.0) {
            // Overlapping bilinear taps spread the reflection vertically at constant energy.
            dy = vec2(0.0, 2.0*activeUV.y);
            mir = mirrorAt(ruv,sky)*0.28;
            for (int i = 1; i <= 3; i++) {
              vec2 offset = float(i)*dy;
              mir += (mirrorAt(ruv+offset,sky)+mirrorAt(ruv-offset,sky)) * (0.24-0.06*float(i));
            }
          } else {
            vec3 center = mirrorAt(ruv,sky);
            mir = center*0.5
                + (mirrorAt(ruv+dy,sky)+mirrorAt(ruv-dy,sky))*0.25;
            if (uDayWater) {
              // Spread part of the centre weight into vertical tails on long stretches.
              float tail = 0.09*smoothstep(2.0,7.0,abs(shift.y));
              vec2 outer = 1.5*dy;
              mir += tail*(mirrorAt(ruv+outer,sky)+mirrorAt(ruv-outer,sky)-2.0*center);
            }
          }
          refl = mix(refl, mir, uReflK);
        }
        float fr = uDayWater ? 0.02 + 0.85*(fres-0.02) : fres;
        if (uDayWater) {
          // Restore full sky radiance for the F0 component only on clear mirror background.
          vec3 background = uReflK > 0.0 ? uDayMirror : sky;
          float clearSky = 1.0-smoothstep(0.001,0.012,length(refl-background));
          refl += (skyG-background)*(0.02*clearSky/fr);
          // Soften bright grey reflections in open water while retaining coloured railings.
          float reflectedY = dot(refl,vec3(0.2126,0.7152,0.0722));
          float neutral = 1.0-smoothstep(0.24,0.64,length(refl-vec3(reflectedY))/max(reflectedY,0.001));
          float energy = reflectedY*fr;
          float excess = max(energy-0.036,0.0);
          refl = mix(refl,vec3(reflectedY),0.13);
          refl *= 1.0-0.58*openWater*neutral*excess/max(energy,0.001);
        }
        if (uDuskWater || (uDayWater && uReflK < 0.5)) {
          if (uDuskWater) fr = mix(0.18,0.065,down);
          float silhouette;
          if (uReflK < 0.5) {
            silhouette = bankSilhouette(p,rv);
          } else {
            silhouette = 1.0-smoothstep(0.16,0.70,dot(refl,vec3(0.333))/max(0.001,dot(sky,vec3(0.333))));
            if (uDuskWater) refl = min(refl,vec3(0.55,0.26,0.14));
          }
          if (uDuskWater) {
            vec3 dark = vec3(0.0013,0.0017,0.0021);
            float hit = smoothstep(0.035,0.56,silhouette);
            base = mix(base,dark,hit);
            refl = mix(refl,dark,hit);
          } else if (uReflK < 0.5) {
            base *= 1.0 - 0.22*silhouette;
            refl = mix(refl,base*0.3,silhouette);
          }
        } else if (!uDayWater) {
          vec3 skyBroad = mix(sky, (skyZ * 0.5 + skyH * 0.5)*skyGain, 0.5 * ruffle);
          refl = mix(refl, mix(refl, skyBroad, smoothstep(0.03, 0.4, depth)), (1.0-uReflK)*ruffle);
        }
        // The transmitted part comes from the real bed already drawn behind the
        // surface. Account for it once, without dimming the reflected light.
        float cosWater = sqrt(1.0 - 0.5625 * (1.0 - cosT * cosT));
        float transmission = exp(-6.0 * column / cosWater) * (1.0 - smoothstep(0.26, 0.6, column));
        // Keep the original depth response for night, rain and ice.
        float shore = 1.0-smoothstep(0.28,1.15,min(8.0*fl.a,column));
        vec3 shoreTint = vec3(0.012,0.022,0.015)*lvl;
        if (uDayWater || uDuskWater) {
          shore = 1.0-smoothstep(0.0,max(0.01,vShadeWidth),vBank);
          shoreTint = uDayWater ? vec3(0.012,0.022,0.015) : vec3(0.0016,0.0021,0.0023);
        }
        base = mix(base,min(base,shoreTint),shore);
        refl = mix(refl,min(refl,shoreTint),shore);
        // A stone can project beyond the terrain waterline. Reuse the
        // cover pass below to suppress bright reflections under its lip.
        transmission *= 1.0-shore;
        float alpha = 1.0 - transmission * (1.0 - fr);
        // Let broad wind lanes break up the centre once bank distance saturates.
        float lanes = smoothstep(0.31,0.68,lane);
        if (!uDayWater) base *= 1.0 + (lanes-0.5)*0.20*openWater;
        vec2 cuv = p * vec2(1.,-1.) / uCoverSize + .5;
        vec2 du = vec2(.38, .16) / uCoverSize;
        vec2 dv = vec2(-.16, .38) / uCoverSize;
        float cover = coverAt(cuv)*.36 + .16*(coverAt(cuv+du)+coverAt(cuv-du)+coverAt(cuv+dv)+coverAt(cuv-dv));
        base = mix(base,min(base,shoreTint),cover);
        refl = mix(refl,min(refl,shoreTint),cover);
        vec3 col = base * (alpha - fr) + refl * fr;
        if (!uDuskWater && uSun.y > 0.0 && uSnow < 1.0) {
          vec3 h = normalize(normalize(uSun) + v);
          float nh = clamp(dot(n, h), 0.0, 1.0);
          vec3 glint = mix(vec3(1.0, 0.52, 0.26), vec3(1.0, 0.95, 0.85), smoothstep(0.06, 0.5, uSun.y));
          float spec = uDayWater ? 0.024*pow(nh,88.0)*resolved
                                 : pow(nh,1400.0)*2.5 + pow(nh,120.0)*0.04;
          col += (1. - shore) * (1. - cover) * glint * spec * (0.4 + 0.6 * wind + speed);
        }
        // white water: thin streaks stretched along the current, at the sluice drop
        float foam = 0.0;
        if (uDuskWater) foamMask *= smoothstep(0.12,0.40,depth);
        if (foamMask > 0.02) {
          vec2 fd = speed > 1e-3 ? flow / speed : vec2(1.0, 0.0);
          vec2 fo = vec2(dot(dropLocal, vec2(-fd.y, fd.x)), dot(dropLocal, fd));
          float fn = vnoise(vec2(fo.x * 7.0, (fo.y - uTime * 1.6) * 0.9)) * 0.6 + vnoise(vec2(fo.x * 13.0 + 3.0, (fo.y - uTime * 2.3) * 1.7)) * 0.4;
          foam = clamp(smoothstep(0.62 - foamMask * 0.22, 0.8 - foamMask * 0.15, fn) * smoothstep(0.08, 0.5, foamMask), 0.0, 1.0);
          col = mix(col, mix(vec3(0.75, 0.78, 0.76) * lvl, sky, 0.25), foam * 0.23 * (1.0-shore));
          alpha = mix(alpha, 1.0, foam * 0.23 * (1.0-shore));
        }
        // Matte ice. Trace two broken, subpixel-filtered fracture networks.
        if (uSnow > 0.0) {
          vec2 q = p + 0.085 * vec2(vnoise(p * 3.1), vnoise(p * 4.2));
          // Filter each zero crossing independently. Flat noise near the
          // threshold must fade away instead of becoming a dark patch.
          vec2 lines = vec2(vnoise(q*0.36)-0.51,vnoise(q*0.71+8.2)-0.44);
          vec2 slope = fwidth(lines);
          vec2 width = max(vec2(0.001),slope*0.72);
          vec2 trace = (1.0-smoothstep(vec2(0.0),width,abs(lines)))
                     * smoothstep(vec2(0.025),vec2(0.10),slope/max(footprint,0.0001));
          float crack = max(trace.x,trace.y)*min(1.0,0.008/max(footprint,0.0001))
                      * smoothstep(0.34,0.66,vnoise(p*0.58));
          vec3 ice = vec3(0.5841, 0.6172, 0.6445) - crack * 0.16;
          float rim = 1.0 - smoothstep(0.25, 1.8, fl.a * 8.0 - 0.18 + 0.2 * vnoise(p * 2.1));
          ice = mix(ice, ${snowAlbedoGLSL}, rim);
          col = mix(col, ice, frozen);
          alpha = mix(alpha, 1.0, frozen);
        }
        gl_FragColor = vec4(col / max(alpha, 0.001), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 clearWater = gl_FragColor.rgb;
        #include <fog_fragment>
        // The warm horizon fog can overwhelm the dim reflected silhouettes.
        if (uDuskWater) gl_FragColor.rgb = mix(clearWater,gl_FragColor.rgb,0.12);
      }`,
  });
  mat.uniforms.uFlow.value = flowTexture();
  mat.defaultAttributeValues.bedDepth = [1.6]; // raised upstream strip shares this material
  mat.defaultAttributeValues.bankDistance = [4];
  mat.defaultAttributeValues.shadeWidth = [1.2];
  // old names kept as aliases (same uniform objects), so either spelling drives the shader
  mat.uniforms.uSkyTop = mat.uniforms.uSkyZenith; mat.uniforms.uSkyHor = mat.uniforms.uSkyHorizon;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.addEventListener('added', function fitBed() {
    const bed = this.parent.getObjectByName('terrain')?.geometry;
    if (!bed?.index) return;
    this.geometry = wetSurface(bed);
    geo.dispose();
    this.removeEventListener('added', fitBed);
  });
  mesh.position.y = 0;
  mesh.name = 'water';
  mesh.renderOrder = 1;
  // no depth write: things just under the surface (koi, lotus stems) are drawn after the water
  // with their own underwater tint, so they read as seen through it
  mat.depthWrite = false;
  return mesh;
}
