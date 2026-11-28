// Sky + image-based light from Poly Haven CC0 HDRIs (see assets/CC0_SOURCES.md).
//
// Lighting: the 1k .hdr is loaded as float data, its sun is clipped out (the DirectionalLight carries
// the sun, otherwise it would be counted twice and every shadow would fill in), the columns are rotated
// so the HDRI's bright side sits where TIMES puts the sun, the lower hemisphere is replaced by a
// ground-bounce colour, and the whole map is scaled to a calibrated sky level before PMREM.
// The rotation is baked into the data (and into the backdrop UV offset) instead of using
// scene.environmentRotation, so env light, visible sky and the sun direction can never disagree.
//
// Visible sky: Poly Haven's tonemapped JPG of the same HDRI (top half, 4096×1024), linearised,
// desaturated and gain-matched to the HDR so its horizon has the same radiance as the fog colour.
// Below the horizon the dome shows the fog colour, so the garden's haze and the sky meet seamlessly.
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

const BASE = (import.meta.env?.BASE_URL || './') + 'hdri/';
export const HDRI = {
  day: 'kloofendal_48d_partly_cloudy_puresky',
  dusk: 'belfast_sunset_puresky',
  overcast: 'kloofendal_overcast_puresky',
  night: 'qwantani_night_puresky',
};

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// Direction convention of three's equirectUv(): u = atan(z, x)/2π + 0.5, v = asin(y)/π + 0.5.
function azToU(dir) { return Math.atan2(dir.z, dir.x) / (2 * Math.PI) + 0.5; }

// Analyse + rewrite the float HDR in place. Returns stats used for calibration.
function prepareHDR(tex, { sunDir, skyLevel, ground, sunClip = 5 }) {
  const { data, width: W, height: H } = tex.image;
  const half = H >> 1;
  // 1. locate the brightest texel of the upper hemisphere (the sun / moon / brightest glow)
  let best = -1, bi = 0;
  for (let y = 0; y < half; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, l = lum(data[i], data[i + 1], data[i + 2]);
    if (l > best) { best = l; bi = y * W + x; }
  }
  const sunCol = bi % W;
  // 2. cosine-weighted mean radiance of the sky (robust: ignore the top 0.3% of texels)
  const ls = [];
  for (let y = 0; y < half; y += 2) for (let x = 0; x < W; x += 2) { const i = (y * W + x) * 4; ls.push(lum(data[i], data[i + 1], data[i + 2])); }
  ls.sort((a, b) => a - b);
  const clip = ls[Math.floor(ls.length * 0.997)] * 1.0;
  const p50 = ls[ls.length >> 1];
  const cap = Math.min(clip, p50 * sunClip * 4);
  // 3. rotate so the bright side faces the scene sun azimuth (baked column shift)
  const shift = Math.round((azToU(sunDir) - (sunCol + 0.5) / W) * W);
  const src = data.slice();
  let wsum = 0, acc = 0, hr = 0, hg = 0, hb = 0, hn = 0, zr = 0, zg = 0, zb = 0, zn = 0;
  for (let y = 0; y < H; y++) {
    const el = (0.5 - (y + 0.5) / H) * Math.PI; // +π/2 zenith … −π/2 nadir
    for (let x = 0; x < W; x++) {
      const sx = (((x - shift) % W) + W) % W;
      const s = (y * W + sx) * 4, d = (y * W + x) * 4;
      let r = src[s], g = src[s + 1], b = src[s + 2];
      const l = lum(r, g, b);
      if (l > cap) { const k = cap / l; r *= k; g *= k; b *= k; }
      data[d] = r; data[d + 1] = g; data[d + 2] = b;
      if (el > 0) {
        const w = Math.sin(el) * Math.cos(el); // cos(θ) · solid-angle weight
        wsum += w; acc += lum(r, g, b) * w;
        if (el < 0.09) { hr += r; hg += g; hb += b; hn++; }
        if (el > 1.1) { zr += r; zg += g; zb += b; zn++; }
      }
    }
  }
  const skyMean = acc / wsum;
  const scale = skyLevel / Math.max(skyMean, 1e-6);
  const horizon = new THREE.Color(hr / hn * scale, hg / hn * scale, hb / hn * scale);
  const zenith = new THREE.Color(zr / zn * scale, zg / zn * scale, zb / zn * scale);
  // 4. scale, and replace the lower hemisphere by a soft ground bounce (fading in under the horizon)
  const gc = ground;
  for (let y = 0; y < H; y++) {
    const el = (0.5 - (y + 0.5) / H) * Math.PI;
    const gk = el >= 0 ? 0 : Math.min(1, -el / 0.12);
    for (let x = 0; x < W; x++) {
      const d = (y * W + x) * 4;
      let r = data[d] * scale, g = data[d + 1] * scale, b = data[d + 2] * scale;
      if (el < 0) { r = horizon.r * (1 - gk) + gc.r * gk; g = horizon.g * (1 - gk) + gc.g * gk; b = horizon.b * (1 - gk) + gc.b * gk; }
      data[d] = r; data[d + 1] = g; data[d + 2] = b;
    }
  }
  tex.needsUpdate = true;
  return { shift, horizon, zenith, W };
}

// mean linear colour of the bottom rows (just above the horizon) of the visible-sky JPG, and of the
// zenith band, so the dome can be gain-matched to the HDR
function jpgStats(img) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, 256, 64);
  const px = g.getImageData(0, 0, 256, 64).data;
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const band = (y0, y1) => { let r = 0, gg = 0, b = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < 256; x++) { const i = (y * 256 + x) * 4; r += lin(px[i]); gg += lin(px[i + 1]); b += lin(px[i + 2]); n++; } return new THREE.Color(r / n, gg / n, b / n); };
  return { horizon: band(58, 64), zenith: band(0, 8) };
}

export function createSky(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const hdrLoader = new HDRLoader().setDataType(THREE.FloatType);
  const texLoader = new THREE.TextureLoader();
  const cache = {}; // id -> Promise<{ hdr, jpg, jstats }>
  function load(id) {
    return (cache[id] ||= Promise.all([
      hdrLoader.loadAsync(BASE + id + '_1k.hdr'),
      texLoader.loadAsync(BASE + id + '_sky.jpg'),
    ]).then(([hdr, jpg]) => {
      const raw = hdr.image.data.slice();
      jpg.colorSpace = THREE.SRGBColorSpace; jpg.wrapS = THREE.RepeatWrapping; jpg.anisotropy = 4;
      jpg.minFilter = THREE.LinearMipmapLinearFilter; jpg.generateMipmaps = true;
      return { hdr, raw, jpg, jstats: jpgStats(jpg.image) };
    }));
  }

  const uniforms = {
    tSky: { value: null }, uOff: { value: 0 }, uGain: { value: new THREE.Color(1, 1, 1) }, uSat: { value: 0.75 },
    uFog: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uHaze: { value: 0.5 },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uMoon: { value: 0 }, uDisk: { value: 1 },
    uStars: { value: 0 }, uFallback: { value: new THREE.Color('#8f9aa3') }, uReady: { value: 0 },
  };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2000, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: /* glsl */`
      uniform sampler2D tSky; uniform float uOff, uSat, uHaze, uMoon, uDisk, uStars, uReady;
      uniform vec3 uGain, uFog, uGround, uSun, uSunCol, uFallback; varying vec3 vDir;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = uFallback;
        if (uReady > 0.5) {
          float u = atan(d.z, d.x) * 0.15915494 + 0.5 - uOff;
          float v = asin(clamp(max(d.y, 0.0), 0.0, 1.0)) * 0.63661977;    // 0 horizon … 1 zenith (top-half image)
          vec3 s = texture2D(tSky, vec2(u, max(v, 0.004))).rgb * uGain;
          float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), s, uSat);
        }
        // aerial haze: the lowest few degrees of sky melt into the fog colour (bright, whitish horizon)
        float hz = exp(-max(d.y, 0.0) * 14.0) * uHaze;
        c = mix(c, uFog, clamp(hz, 0.0, 1.0));
        float sd = dot(d, normalize(uSun));
        if (uMoon > 0.5) {
          // a small moon (≈0.9°) with a faint halo, exactly in the moonlight direction
          float disk = smoothstep(0.99986, 0.99990, sd);
          c += uSunCol * (disk * 6.0 + pow(max(sd, 0.0), 400.0) * 0.08);
        } else if (uDisk > 0.5) {
          c += uSunCol * (smoothstep(0.99990, 0.99994, sd) * 60.0 + pow(max(sd, 0.0), 300.0) * 0.5 + pow(max(sd, 0.0), 12.0) * 0.04);
        }
        if (uStars > 0.0) {
          vec2 sp = d.xz / (d.y + 1.0) * 420.0; vec2 cell = floor(sp);
          float st = step(0.988, h21(cell)) * smoothstep(0.35, 0.0, length(fract(sp) - 0.5));
          c += vec3(0.9, 0.93, 1.0) * st * uStars * (0.3 + 0.7 * h21(cell + 3.0)) * smoothstep(0.02, 0.3, d.y);
        }
        // below the horizon: the haze over the plain outside the walls
        c = mix(c, uGround, smoothstep(0.0, -0.03, d.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  mesh.renderOrder = -1; mesh.frustumCulled = false; mesh.name = 'sky';

  let envRT = null, token = 0;
  const state = { horizon: new THREE.Color(0.5, 0.55, 0.6), zenith: new THREE.Color(0.3, 0.4, 0.5), ready: false };

  // opts: { id, sunDir, skyLevel, ground (Color, linear), sat, haze, sunCol, moon, stars, skyGain }
  async function set(opts, onReady) {
    const my = ++token;
    const a = await load(opts.id);
    if (my !== token) return; // superseded by a later call
    a.hdr.image.data.set(a.raw);
    const st = prepareHDR(a.hdr, { sunDir: opts.sunDir, skyLevel: opts.skyLevel, ground: opts.ground });
    a.hdr.mapping = THREE.EquirectangularReflectionMapping;
    if (envRT) envRT.dispose();
    envRT = pmrem.fromEquirectangular(a.hdr);
    // gain-match the JPG to the calibrated HDR at the horizon (per channel keeps the HDR's tint)
    // optional per-time white balance (moonlit nights read blue, not the HDRI's green airglow)
    if (opts.tint) { const tc = new THREE.Color(opts.tint); st.horizon.multiply(tc); st.zenith.multiply(tc); }
    const jh = a.jstats.horizon, hh = st.horizon, g = opts.skyGain ?? 1;
    uniforms.uGain.value.setRGB(hh.r / Math.max(jh.r, 1e-4) * g, hh.g / Math.max(jh.g, 1e-4) * g, hh.b / Math.max(jh.b, 1e-4) * g);
    uniforms.tSky.value = a.jpg;
    uniforms.uOff.value = st.shift / st.W;
    uniforms.uReady.value = 1;
    state.horizon.copy(st.horizon).multiplyScalar(g); state.zenith.copy(st.zenith).multiplyScalar(g); state.ready = true;
    onReady?.(envRT.texture, state);
  }
  function setLook({ sunDir, sunCol, moon, disk = true, stars, sat, haze, fog, ground }) {
    uniforms.uSun.value.copy(sunDir); uniforms.uSunCol.value.copy(sunCol);
    uniforms.uMoon.value = moon ? 1 : 0; uniforms.uDisk.value = disk ? 1 : 0; uniforms.uStars.value = stars || 0;
    uniforms.uSat.value = sat ?? 0.75; uniforms.uHaze.value = haze ?? 0.5;
    if (fog) uniforms.uFog.value.copy(fog);
    if (ground) uniforms.uGround.value.copy(ground);
  }
  return { mesh, uniforms, set, setLook, state, preload: (id) => load(id) };
}
