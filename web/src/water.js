// Water surface: fresnel sky reflection, ripples advected along a CPU-built flow map
// (two-phase flow-map technique), foam where the 沁芳 stream runs fast, sun glint.
import * as THREE from 'three';
import L from './layout.json';
import { waterDepthMetric } from './terrain.js';

// ---------------------------------------------------------------- flow field
// Covers the 420×360 water plane. RG = flow direction·speed (0..1 → -1..1), B = foam mask.
const FX0 = -210, FZ0 = -180, FW = 420, FD = 360, NX = 336, NZ = 288;
const field = new Float32Array(NX * NZ * 3); // vx, vz (m/s), foam
let built = false;

const SOURCES = [ // white water only right below the 沁芳闸 weir, at the 蓼汀花溆 cave mouth and the 三港 spouts
  { x: 163.5, z: -127, r: 6.5, k: 1.0 },
  { x: -102, z: -74, r: 4.5, k: 0.55 },
  { x: 2, z: 76, r: 3.5, k: 0.3 },
];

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
        uSun: { value: sunDir.clone() },
        uDeep: { value: new THREE.Color('#2e5a52') },
        uShallow: { value: new THREE.Color('#5f8f78') },
        uSky: { value: new THREE.Color('#b9d0dc') },
        // sky colour seen in the water, pre-linearised (sRGB-encoded; the shader squares them). main.js
        // writes them from the HDRI's zenith / horizon in setTime (as uSkyTop / uSkyHor, aliases below).
        uSkyZenith: { value: new THREE.Color('#6d8fae') }, uSkyHorizon: { value: new THREE.Color('#c9d3d6') },
        uSnow: { value: 0 }, uRain: { value: 0 },
        uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflK: { value: 0 },
        uFlow: { value: null },
        uFlowRect: { value: new THREE.Vector4(FX0, FZ0, FW, FD) },
        uFlowSpeed: { value: FLOW_SPEED },
      },
    ]),
    vertexShader: /* glsl */ `
      varying vec3 vWorld; varying vec4 vReflUv; uniform mat4 uReflMat;
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz; vReflUv = uReflMat * wp;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uSun; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform float uSnow; uniform float uRain;
      uniform sampler2D uFlow; uniform vec4 uFlowRect; uniform float uFlowSpeed;
      varying vec3 vWorld; varying vec4 vReflUv; uniform mat4 uReflMat; uniform sampler2D uRefl; uniform float uReflK;
      #include <fog_pars_fragment>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float hgt(vec2 q) { return vnoise(q) + 0.5 * vnoise(q * 2.13 + 3.7); }
      // Differentiate the cubic interpolant directly. Four lattice samples per octave
      // instead of sixteen, and no offsets crossing cell boundaries.
      vec2 slope(vec2 q) {
        vec2 i = floor(q), f = fract(q), u = f * f * (3.0 - 2.0 * f);
        float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + 1.0);
        return 6.0 * f * (1.0 - f) * vec2(mix(b-a, d-c, u.y), mix(c-a, d-b, u.x));
      }
      vec2 grad(vec2 q, float footprint) {
        float fine = 1.0 - smoothstep(0.15, 0.55, footprint);
        return slope(q) + (0.5 * 2.13 * fine) * slope(q * 2.13 + 3.7);
      }
      // raindrop rings: one drop per cell per cycle, expanding ring whose slope perturbs the normal
      vec2 drops(vec2 p, float t) {
        vec2 g = vec2(0.0);
        for (int L = 0; L < 2; L++) {
          float sc = L == 0 ? 1.6 : 2.9;
          vec2 q = p * sc + float(L) * 7.3, c = floor(q);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 cc = c + vec2(i, j);
            float h = hash(cc), ph = fract(t * (0.9 + 0.5 * h) + h * 7.0);
            vec2 ctr = cc + 0.2 + 0.6 * vec2(hash(cc + 1.3), hash(cc + 2.7));
            vec2 dv = q - ctr; float d = length(dv);
            float r = ph * 0.9, w = d - r;
            float ring = sin(w * 38.0) * exp(-w * w * 160.0) * (1.0 - ph) * (1.0 - ph);
            g += dv / max(d, 1e-3) * ring * 0.9;
          }
        }
        return g;
      }
      vec2 wave(vec2 p, vec2 dir, float freq) {
        // Gravity waves, metres and seconds. The pond bed is at -1.6 m.
        float ph = dot(p, dir) * freq + uTime * sqrt(9.81 * freq);
        return dir * cos(ph) * freq;
      }
      void main() {
        vec2 p = vWorld.xz;
        float footprint = max(length(dFdx(p)), length(dFdy(p)));
        vec4 fl = texture2D(uFlow, (p - uFlowRect.xy) / uFlowRect.zw);
        vec2 flow = fl.rg * 2.0 - 1.0;
        float speed = length(flow);
        float foamMask = fl.b;
        float depth = fl.a;                       // 0 at the bank → 1 at ≥ 8 m out

        // two-phase flow map: two copies of the ripple field advected along the flow,
        // each reset every cycle and cross-faded so the stretching never shows.
        const float cyc = 1.8;
        float ph0 = fract(uTime / cyc), ph1 = fract(uTime / cyc + 0.5);
        float w1 = smoothstep(0.0, 0.5, abs(ph0 - 0.5));
        vec2 adv = flow * uFlowSpeed * cyc;
        vec2 q0 = p - adv * ph0, q1 = p - adv * ph1 + vec2(17.3, 9.1);
        vec2 gf = mix(grad(q0 * 1.1, footprint * 1.1), grad(q1 * 1.1, footprint * 1.1), w1);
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
               + gf * (0.008 + 0.05 * speed) + gf2 * (0.004 + 0.03 * speed + 0.05 * foamMask);
        g *= 1.0 - 0.8 * smoothstep(0.25, 1.3, footprint);
        if (uRain > 0.0) {
          g *= 1.0 - 0.35 * uRain;
          float rings = 1.0 - smoothstep(0.025, 0.12, footprint);
          if (rings > 0.0) g += drops(p, uTime) * 0.13 * uRain * rings;
        }
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 v = normalize(cameraPosition - vWorld);
        float cosT = max(dot(n, v), 0.0);
        float fres = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);   // Schlick, water F0 = 0.02

        // body colour: dark tea-green in deep water; near the bank the brown bed shows through
        // unlit constants follow the time-of-day water level (main.js darkens uShallow at night / in rain)
        float lvl = clamp(dot(uShallow, vec3(0.2126, 0.7152, 0.0722)) / 0.21, 0.03, 1.2);
        vec3 tea = vec3(0.075, 0.07, 0.035) * lvl;
        // sky light (pre-linearised: squared here as for the reflection below)
        vec3 skyZ = uSkyZenith * uSkyZenith, skyH = uSkyHorizon * uSkyHorizon;
        float skyAmb = dot(skyZ * 0.6 + skyH * 0.4, vec3(0.2126, 0.7152, 0.0722));
        // light scattered back out of the water column: a fraction of the sky light, tinted by the
        // time-of-day water colour (luminance-normalised) — grey-green by day, nothing at night
        vec3 hueD = uDeep / max(dot(uDeep, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
        vec3 hueS = uShallow / max(dot(uShallow, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
        vec3 scatD = skyAmb * mix(hueD, vec3(1.0), 0.3) * 0.15, scatS = skyAmb * mix(hueS, vec3(1.0), 0.25) * 0.19;
        vec3 deepC = mix(mix(uDeep, tea, 0.6) * 0.2, scatD, 0.8);
        vec3 midC = mix(mix(uShallow, tea, 0.6) * 0.26, scatS, 0.7);
        vec3 bedC = vec3(0.13, 0.105, 0.065) * lvl * (depth < 0.15 ? 0.8 + 0.4 * vnoise(p * 0.7) : 1.0);
        vec3 base = mix(bedC, midC, smoothstep(0.0, 0.12, depth));
        base = mix(base, deepC, smoothstep(0.12, 0.6, depth));
        base *= 0.9 + 0.15 * vnoise(p * 0.08) + 0.08 * speed;
        // reflect the actual sky gradient (same curve as the dome, pre-linearised): blue overhead, pale at the horizon
        vec3 rv = reflect(-v, n);
        vec3 skyG = mix(skyH, skyZ, pow(clamp(rv.y, 0.0, 1.0), 0.45));
        vec3 sky = mix(skyG, vec3(0.92), uSnow * 0.5);
        // wind lanes: long soft streaks along the breeze where the surface is ruffled (it reflects a
        // broader, dimmer patch of sky) beside glassy lanes — large-scale light and dark, not a wave pattern
        vec2 wd = vec2(0.94, 0.34);
        vec2 wq = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
        float lane = vnoise(wq * vec2(0.012, 0.055) + vec2(uTime * 0.012, 0.0)) * 0.65 + vnoise(wq * vec2(0.03, 0.12) - vec2(uTime * 0.02, 0.0)) * 0.35;
        float ruffle = smoothstep(0.38, 0.72, lane) * smoothstep(0.02, 0.2, depth);
        // without the planar mirror: the banks' foliage mirrored in the near-shore band
        vec3 bankRefl = mix(vec3(0.035, 0.045, 0.025) * lvl, sky, smoothstep(0.03, 0.4, depth));
        vec3 refl = bankRefl;
        if (uReflK > 0.0) {
          // Reproject the perturbed ray in the mirror camera. At grazing incidence
          // a vertical post breaks up vertically, regardless of the viewer's bearing.
          // Approximate the second leg with a shorter path by the bank.
          float path = mix(2.0, 16.0, smoothstep(0.0, 0.75, depth));
          vec4 hit = vReflUv + uReflMat * vec4(rv * path, 0.0);
          vec2 uv = vReflUv.xy / max(vReflUv.w, 0.001);
          vec2 edge = min(uv, 1.0 - uv);
          vec2 ruv = mix(uv, hit.xy / max(hit.w, 0.001), smoothstep(vec2(0.0), vec2(0.055), edge));
          vec3 mir = texture2D(uRefl, ruv).rgb;
          refl = mix(refl, mir, uReflK * (1.0 - uSnow));
        }
        // without the mirror (high or mid-quality views) the sky stands in: a broader lobe, slightly more of it
        // on ruffled patches, so from above the pond reads grey-blue-green rather than black
        float noMir = 1.0 - uReflK;
        float fr = mix(fres, max(fres, 0.055 + 0.035 * ruffle), noMir * smoothstep(0.03, 0.3, depth));
        vec3 skyBroad = mix(sky, (skyZ * 0.5 + skyH * 0.5), 0.5 * ruffle);
        refl = mix(refl, mix(refl, skyBroad, smoothstep(0.03, 0.4, depth)), noMir * ruffle);
        vec3 col = mix(base, refl, fr);
        col *= 1.0 + (ruffle - 0.5) * 0.12 * (1.0 - fr); // ruffled lanes lift a little more light out of the water
        if (uSun.y > 0.0 && uSnow < 1.0) {
          vec3 h = normalize(normalize(uSun) + v);
          float nh = clamp(dot(n, h), 0.0, 1.0);
          vec3 glint = mix(vec3(1.0, 0.52, 0.26), vec3(1.0, 0.95, 0.85), smoothstep(0.06, 0.5, uSun.y));
          col += glint * (pow(nh, 1400.0) * 2.5 + pow(nh, 120.0) * 0.04) * (0.4 + 0.6 * wind + speed);
        }
        // a dark wet rim right at the bank (mud and shadowed stone)
        float shore = 1.0 - smoothstep(0.0, 0.035, depth);
        col *= 1.0 - 0.45 * shore;

        // white water: thin streaks stretched along the current, only where the flow breaks (闸口/洞口/三港)
        float foam = 0.0;
        if (foamMask > 0.02) {
          vec2 fd = speed > 1e-3 ? flow / speed : vec2(1.0, 0.0);
          vec2 fo = vec2(dot(p, vec2(-fd.y, fd.x)), dot(p, fd));
          float fn = vnoise(vec2(fo.x * 7.0, (fo.y - uTime * 1.6) * 0.9)) * 0.6 + vnoise(vec2(fo.x * 13.0 + 3.0, (fo.y - uTime * 2.3) * 1.7)) * 0.4;
          foam = clamp(smoothstep(0.62 - foamMask * 0.22, 0.8 - foamMask * 0.15, fn) * smoothstep(0.08, 0.5, foamMask), 0.0, 1.0);
          col = mix(col, mix(vec3(0.75, 0.78, 0.76) * lvl, sky, 0.25), foam * 0.8);
        }
        // winter: matte, uneven ice under drifted snow; the fast water at the sluice and cave stays open
        float frozen = 0.0;
        if (uSnow > 0.0) {
          float openW = smoothstep(0.35, 0.7, foamMask);
          float crack = smoothstep(0.93, 1.0, abs(sin(dot(p, vec2(0.37, 0.21)) * 3.1 + hgt(p * 0.3) * 4.0)));
          float drift = smoothstep(0.45, 0.75, vnoise(p * 0.18) * 0.6 + vnoise(p * 0.9) * 0.4);
          vec3 ice = mix(vec3(0.36, 0.42, 0.45), vec3(0.22, 0.27, 0.3), smoothstep(0.1, 0.8, depth)) * (0.85 + 0.3 * hgt(p * 0.5)) - crack * 0.06;
          // polished ice still mirrors the sky at grazing angles, patchily
          ice = mix(ice, sky * 0.8, fres * 0.6 * (1.0 - drift));
          vec3 snowC = vec3(0.86, 0.88, 0.9) * (0.92 + 0.08 * vnoise(p * 3.0));
          ice = mix(ice, snowC, max(drift, 1.0 - smoothstep(0.0, 0.08, depth)));
          frozen = uSnow * (1.0 - openW);
          col = mix(col, ice, frozen);
        }
        // The bed transmits less light on the longer, oblique refracted path.
        // Composite only the non-reflected fraction over the submerged terrain.
        float cosWater = sqrt(1.0 - 0.5625 * (1.0 - cosT * cosT));
        float transmission = 0.52 * exp(-depth * 18.0 / cosWater) * (1.0 - fr) * (1.0 - foam);
        float alpha = 1.0 - transmission * (1.0 - frozen);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.uFlow.value = flowTexture();
  // old names kept as aliases (same uniform objects), so either spelling drives the shader
  mat.uniforms.uSkyTop = mat.uniforms.uSkyZenith; mat.uniforms.uSkyHor = mat.uniforms.uSkyHorizon;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0;
  mesh.name = 'water';
  mesh.renderOrder = 1;
  // no depth write: things just under the surface (koi, lotus stems) are drawn after the water
  // with their own underwater tint, so they read as seen through it
  mat.depthWrite = false;
  return mesh;
}
