// 「見水如晶帘一般奔入」: the thin sheets of water that run over the sills of 沁芳閘, and the foam at their feet.
import * as THREE from 'three';
import { HAZE, time } from './look.js';

/** list: [x, z, dx, dz, half, h]: middle of the lip, the way the water runs, half the width, height above the stream. light: brightness of the sky. */
export function falls(list, light) {
  const noise = /* glsl */`
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }`;
  const make = (body) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: time, uL: { value: light } },
    vertexShader: 'attribute vec3 aF; varying vec3 vF, vW, vN; void main() { vF = aF; vN = normalize(normalMatrix * normal); vec4 p = modelMatrix * vec4(position, 1.); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float uTime, uL; varying vec3 vF, vW, vN;${HAZE}${noise}
void main() { vec3 c; float a; float t = uTime;${body} float d = length(cameraPosition - vW); gl_FragColor = vec4(haze(c * uL, d), a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  // vF: metres across, metres run since the lip (below 0 on the sill), share of the drop
  const sheet = make(`
float x = vF.x, s = vF.y, q = clamp(vF.z, 0., 1.), v = 3.2 * sqrt(q + .02), w = x + .05 * sin(s * 3. + x * 2.);
float thread = .55 * ns(vec2(w * 15., v - t * 2.1)) + .30 * ns(vec2(w * 37. + 7., v * 1.7 - t * 3.3)) + .15 * ns(vec2(w * 80., v * 3. - t * 4.6));
float lines = ns(vec2(x * 11., 3.)) * .5 + ns(vec2(x * 29., 9.)) * .5;   // the lip is not quite even: some threads are always there
float k = smoothstep(.34, .74, thread * .72 + lines * .36), film = s < 0. ? 1. : 0.; float glint = pow(ns(vec2(w * 50., v * 6. - t * 7.)), 9.) * 2.2;
c = mix(vec3(.30, .40, .38), vec3(1.02, 1.08, 1.08), k) + glint; a = mix(mix(.34, .92, k), mix(.10, .95, k), q);
if (film > .5) { float r = ns(vec2(x * 7., s * 5. - t * 2.4)); c = mix(vec3(.10, .14, .12), vec3(.75, .84, .84), smoothstep(.45, .95, r) * .8); a = .55; }
a *= smoothstep(0., .05, vF.x + H) * smoothstep(0., .05, H - vF.x);`.replaceAll('H', list[0][4].toFixed(3)));
  const foam = make(`
float s = vF.y, f = 1. - s, r = ns(vec2(vF.x * 5.5, s * 7. - t * .8)) * .6 + ns(vec2(vF.x * 14. + 3., s * 17. - t * 1.5)) * .4, b = ns(vec2(vF.x * 34., s * 46. - t * 2.2));
a = smoothstep(.98 - f * .85, 1.12 - f * .60, r + .28 * b) * smoothstep(0., .12, s) * smoothstep(0., .22, 1. - abs(vF.z)) * .9; c = vec3(.92, .98, .98) * (.72 + .4 * b);`);
  const out = new THREE.Group(), grid = (nx, ny, at) => { const p = [], f = [], ix = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [a, b] = at(i / nx, j / ny); p.push(...a); f.push(...b); if (i < nx && j < ny) { const k = j * (nx + 1) + i; ix.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  for (const [x, z, dx, dz, half, h] of list) {
    const pt = (u, s, y) => [x + dx * s - dz * u, y, z + dz * s + dx * u];
    const a = new THREE.Mesh(grid(40, 26, (i, j) => { const u = (i * 2 - 1) * half, s = j < .35 ? (j / .35 - 1) * 1.6 : 0, q = j < .35 ? 0 : (j - .35) / .65; return [pt(u, s + .46 * Math.sqrt(q) + .03 * Math.sin(u * 9 + q * 4) * q, (h + .035) * (1 - q)), [u, s < 0 ? s : q, q]]; }), sheet);
    const b = new THREE.Mesh(grid(12, 12, (i, j) => { const e = i * 2 - 1; return [pt(e * (half + .15 + .5 * j), .28 + 2.6 * j, .022), [e * half, j, e]]; }), foam);
    a.renderOrder = 3; b.renderOrder = 2; out.add(a, b);
  }
  return out;
}
