// Ground-level registration for paving, verge and blades. R = signed metres from
// the curb, G = lateral offset, BA = 8.8 fixed point arc length along the route.
// Interpolation of the two bytes is linear even over an integer metre boundary.
import * as THREE from 'three';
import { lanes } from './gardenRoute.js';

// Keep the carriageway, both bridge approaches and the side connections.
// The remaining footpaths use exactly the same bends as the walking tour.
export const paths = [
  [[0,157],[0,132],[-8,118],[-4,104],[0,90]],
  [[-8,59.7],[-20,64]], [[8,59.7],[20,56],[34,46]],
  [[-33,63],[-24,50],[-12,26]], [[-35,9],[-48,20]],
  [[19,19],[14,22]], [[89,16],[75,23],[62,44]],
  [[-104,-8],[-87,-14],[-80,-18]],
  [[-99,-86],[-90,-110],[-82,-121],[-62,-125],[-45,-119],[-29,-112],[-12,-106],[-8,-89]],
  [[0,140],[30,142],[60,140],[84,118],[92,111.6],[94.4,95.5],[83,95],[75,87],[75,58],[75,41]],
  [[126,-130],[129,-126],[133.6,-118],[139,-104]],
  ...lanes,
];

export const pathField = { value: null };
export function bakePaths(w, d) {
  const res = 4, nx = w * res, nz = d * res;
  const data = new Uint8Array(nx * nz * 4);
  for (let i = 0; i < data.length; i += 4) data[i] = 255;
  for (const [index, path] of paths.entries()) {
    let arc = 0;
    for (let j = 1; j < path.length; j++) {
      const [x, z] = path[j - 1], [xx, zz] = path[j];
      const length = Math.hypot(xx - x, zz - z);
      if (!length) continue;
      const ux = (xx - x) / length, uz = (zz - z) / length;
      const i0 = Math.max(0, Math.floor((Math.min(x, xx) + w / 2 - 4) * res));
      const k0 = Math.max(0, Math.floor((Math.min(z, zz) + d / 2 - 4) * res));
      const i1 = Math.min(nx, Math.ceil((Math.max(x, xx) + w / 2 + 4) * res));
      const k1 = Math.min(nz, Math.ceil((Math.max(z, zz) + d / 2 + 4) * res));
      for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) {
        const px = (i + 0.5) / res - w / 2, pz = (k + 0.5) / res - d / 2;
        const s = (px - x) * ux + (pz - z) * uz;
        const t = (pz - z) * ux - (px - x) * uz;
        const along = THREE.MathUtils.clamp(s, 0, length);
        // The ceremonial approach narrows into the rock passage at 翠嶂.
        const half = index === 0 ? 1.16 + 0.64 * THREE.MathUtils.smoothstep(pz, 132, 139) : 1.16;
        const edge = Math.hypot(t, along - s) - half;
        const p = 4 * (k * nx + i), code = Math.round(127.5 + edge * 63.75);
        if (code >= data[p]) continue;
        data[p] = code;
        data[p + 1] = Math.round(127.5 + 63.75 * THREE.MathUtils.clamp(t, -2, 2));
        const station = Math.round((arc + along) * 256);
        data[p + 2] = station >> 8;
        data[p + 3] = station & 255;
      }
      arc += length;
    }
  }
  const tex = new THREE.DataTexture(data, nx, nz);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  pathField.value = tex;
}

export const PATH_GLSL = /* glsl */`
  uniform sampler2D uPath;
  float vPathK;
  // 青石错缝、沿边压条。Two 58 cm courses to a curb block, hand-dressed edges.
  vec3 pathStone(vec2 p, vec4 route, float sd, out float relief, out float rough) {
    float s = dot(route.ba, vec2(255.0, 255.0 / 256.0));
    float u = route.g * 4.0 - 2.0;
    float r = floor(s / 0.58);
    float worn = wtNoise(p * 18.0) - 0.5;
    float border = step(-0.19, sd);
    float x = u + 0.48 * mod(r, 2.0) + 0.10 * (pvH(vec2(r, 1.0)) - 0.5);
    vec2 id = mix(vec2(floor(x / 0.96), r), vec2(12.0 * sign(u), floor(s / 1.16)), border);
    vec2 delta = abs(fract(vec2(x / 0.96, s / 0.58)) - 0.5);
    vec2 dist = (0.5 - delta) * vec2(0.96, 0.58);
    float seam = mix(min(dist.x, dist.y), abs(fract(s / 1.16 + 0.5) - 0.5) * 1.16, border);
    float edge = min(abs(sd + 0.19), abs(sd));
    float gap = min(edge, seam) + worn * 0.009;
    float aa = max(fwidth(gap), 0.0005);
    float cut = (1.0 - smoothstep(0.009 - aa, 0.009 + aa, gap)) * min(1.0, 0.022 / aa);
    float bevel = smoothstep(0.006, 0.034, gap);
    float detail = 1.0 - smoothstep(0.018, 0.11, fwidth(s) + fwidth(u));
    float h = pvH(id + 3.1), tint = pvH(id + 5.7);
    float scan = dot(texture2D(uSlab, p * 0.41).rgb, vec3(0.333));
    float mean = dot(texture2D(uSlab, vec2(0.5), 12.0).rgb, vec3(0.333));
    vec3 c = mix(vec3(0.177, 0.187, 0.196), vec3(0.223, 0.212, 0.189), tint);
    c *= clamp(scan / max(mean, 0.01), 0.64, 1.34) * (0.83 + 0.33 * h);
    c *= (1.0 - border * 0.15) * (0.8 + 0.20 * bevel);
    float moss = smoothstep(-0.78, -0.06, sd + 0.36 * (wtNoise(p * 1.9) - 0.5));
    c *= 1.0 - 0.25 * moss;
    vec3 dirt = mix(vec3(0.052, 0.043, 0.032), vec3(0.029, 0.042, 0.016), moss);
    rough = 0.64 + 0.13 * tint + 0.14 * cut + 0.055 * moss;
    relief = detail * (0.005 * bevel - 0.004 * cut + 0.005 * border + 0.002 * h);
    return mix(c, dirt, cut * 0.96);
  }
`;
