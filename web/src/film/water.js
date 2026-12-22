// The stream: mirrored scene broken by ripples, green depth, soft shore.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { HAZE, time } from './look.js';

export function pool(depth, w, sun, hidden, size = [190, 120], res = [1280, 720], plain = []) {
  const shader = { name: 'pool', uniforms: { tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null }, uDepth: { value: null }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector4() } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv4; varying vec3 vW; void main() { vUv4 = textureMatrix * vec4(position, 1.); vec4 p = modelMatrix * vec4(position, 1.); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* glsl */`uniform sampler2D tDiffuse, uDepth; uniform float uTime; uniform vec3 uSun, color; uniform vec4 uBox; varying vec4 vUv4; varying vec3 vW;${HAZE}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float hgt(vec2 p) { float t = uTime; return .50 * ns(p * vec2(.55, .9) + vec2(t * .22, t * .05)) + .26 * ns(p * vec2(1.5, 2.3) - vec2(t * .30, -t * .11)) + .07 * ns(p * vec2(3.3, 4.6) + vec2(t * .45, t * .21)); }
void main() {
  vec3 V = cameraPosition - vW; float d = length(V); V /= d; vec2 p = vW.xz; float e = .10 + d * .006, h = hgt(p);
  vec3 N = normalize(vec3(-(hgt(p + vec2(e, 0.)) - h) / e * .021, 1., -(hgt(p + vec2(0., e)) - h) / e * .021));
  vec2 uv = vUv4.xy / vUv4.w + N.xz * vec2(.55, 1.1) * min(1., 9. / d + .25);
  vec3 refl = texture2D(tDiffuse, clamp(uv, .002, .998)).rgb; float F = .02 + .98 * pow(1. - max(dot(N, V), 0.), 5.);
  vec2 q = (vec2(p.x, -p.y) - uBox.xy) * uBox.zw; float dep = (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) ? texture2D(uDepth, q).r * 2.2 : 2.;
  vec3 body = mix(vec3(.055, .085, .050), color, smoothstep(.0, 1.1, dep));
  vec3 c = mix(body, refl, F) + vec3(1., .82, .6) * 5.5 * pow(max(dot(N, normalize(V + uSun)), 0.), 900.) * .5;
  gl_FragColor = vec4(haze(c, d), smoothstep(.0, .30, dep) * .96 + F * .04);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` };
  const o = new Reflector(new THREE.PlaneGeometry(...size), { textureWidth: res[0], textureHeight: res[1], multisample: 4, clipBias: .002, color: 0x000000, shader });
  const u = o.material.uniforms; u.color.value = new THREE.Color(.009, .021, .015); u.uDepth.value = depth; u.uTime = time; u.uSun.value = sun; u.uBox.value = new THREE.Vector4(w.x0, w.y0, 1 / (w.nx * w.g), 1 / (w.ny * w.g));
  o.material.transparent = true; o.rotation.x = -Math.PI / 2;
  const mirror = o.onBeforeRender;  // small plants never show in the mirror
  o.onBeforeRender = function (...a) { if (o.still) return; const v = hidden.filter((h) => h.visible); v.forEach((h) => { h.visible = false; }); plain.forEach((h) => { h.visible = h.count > 0; }); mirror.apply(o, a); plain.forEach((h) => { h.visible = false; }); v.forEach((h) => { h.visible = true; }); };
  return o;
}
