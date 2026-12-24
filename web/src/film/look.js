// Shared look: haze, tone curve, and the shader patch that feeds Cycles-baked light into standard materials.
import * as THREE from 'three';

export let HAZE = '';
/** [start, end, r, g, b, amount], as in the film's grade. Call before any material is made. */
export function setHaze([a, b, r, g, bl, k]) { HAZE = /* glsl */`
vec3 haze(vec3 c, float d) { return mix(c, vec3(${[r, g, bl].map((v) => v.toFixed(4))}), ${k.toFixed(4)} * clamp((d - ${a.toFixed(2)}) / ${(b - a).toFixed(2)}, 0., 1.)); }`; }
export const time = { value: 0 };

// Blender's "AgX - Medium High Contrast" look, applied where three's AgX leaves it neutral.
{
  const k = 'color = agxDefaultContrastApprox( color );', c = THREE.ShaderChunk;
  if (!c.tonemapping_pars_fragment.includes(k)) throw new Error('three.js changed its AgX code; update look.js');
  c.tonemapping_pars_fragment = c.tonemapping_pars_fragment.replace(k, `${k}
	color = pow( max( color, 0. ), vec3( 1.18 ) );
	color = mix( vec3( dot( color, vec3( .2126, .7152, .0722 ) ) ), color, 1.10 );`);
}

const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('shader chunk missing: ' + a); return s.replace(a, b); };

/** Material whose diffuse ambient comes from a bake; the environment map only adds reflections. */
export function baked({ range, sky0, map, normalMap, light, detail, detailN, rough = .7, metal = 0, vertex, plant, leaf, cut, bend = 0, sway = 0, height = 1, gain = 1, emit }) {
  const m = new THREE.MeshStandardMaterial({ ...(map && { map }), ...(normalMap && { normalMap }), roughness: rough, metalness: metal, side: plant && leaf ? THREE.DoubleSide : THREE.FrontSide, alphaTest: cut ? .42 : 0 });
  if (emit) m.emissive.setRGB(...emit);
  if (normalMap && plant) m.normalScale.setScalar(.8);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uBake: { value: light }, uD: { value: detail }, uDN: { value: detailN }, uTime: time });
    s.vertexShader = swap(s.vertexShader, '#include <common>', `#include <common>
attribute vec3 aLight; attribute vec4 aAlb; varying vec3 vBake, vAlb, vWP, vWN; uniform float uTime;
#ifdef USE_INSTANCING
attribute float iL;
#endif`);
    s.vertexShader = swap(s.vertexShader, '#include <beginnormal_vertex>', `#include <beginnormal_vertex>
${bend ? `objectNormal = normalize(mix(objectNormal, normalize(position - vec3(0., ${(height * .5).toFixed(3)}, 0.)), ${bend.toFixed(2)}));` : ''}`);
    s.vertexShader = swap(s.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>
vBake = aLight * aLight * ${range.toFixed(2)}; vAlb = pow(aAlb.rgb, vec3(2.2)); vWN = normalize(mat3(modelMatrix) * objectNormal + vec3(1e-4, 2e-4, 1e-4));
#ifdef USE_INSTANCING
vBake *= iL;
${sway ? `{ vec2 o = instanceMatrix[3].xz; float f = aAlb.a * aAlb.a * ${sway.toFixed(3)}, w = uTime * 1.1 + o.x * .21 + o.y * .17;
transformed.x += f * (sin(w) + .4 * sin(w * 2.7 + position.y * 1.3)); transformed.z += f * .7 * (cos(w * .83) + .4 * sin(w * 3.1 + position.x * 1.7)); }` : ''}
#endif
vWP = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    let f = swap(s.fragmentShader, '#include <common>', `#include <common>
varying vec3 vBake, vAlb, vWP, vWN; uniform sampler2D uBake, uD, uDN;${HAZE}
vec3 triW() { vec3 w = pow(abs(vWN) + .01, vec3(6.)); return w / (w.x + w.y + w.z); }`);
    f = swap(f, '#include <color_fragment>', `#include <color_fragment>
${leaf && bend === .55 ? 'if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > smoothstep(.7, 2.4, length(vViewPosition))) discard;' : ''}
${vertex || plant ? `diffuseColor.rgb *= vAlb * ${gain.toFixed(2)};` : ''}
${detail ? `vec3 tw = triW(); vec3 q = vWP * .5; diffuseColor.rgb *= 2. * (texture2D(uD, q.zy).rgb * tw.x + texture2D(uD, q.xz).rgb * tw.y + texture2D(uD, q.xy).rgb * tw.z);` : ''}`);
    f = swap(f, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${detail ? `{ vec3 a = texture2D(uDN, q.zy).xyz * 2. - 1., b = texture2D(uDN, q.xz).xyz * 2. - 1., c = texture2D(uDN, q.xy).xyz * 2. - 1.;
vec3 dn = vec3(0., a.y, a.x) * tw.x + vec3(b.x, 0., b.y) * tw.y + vec3(c.x, c.y, 0.) * tw.z; normal = normalize(normal + mat3(viewMatrix) * dn); }` : ''}`);
    f = swap(f, '#include <lights_fragment_maps>', `#include <lights_fragment_maps>
vec3 bk = ${light ? `texture2D(uBake, vMapUv).rgb; bk = bk * bk * ${range.toFixed(2)};` : 'vBake;'}
bk = max(bk, vec3(.083, .079, .070) * ${sky0.toFixed(4)}); irradiance += bk * PI; iblIrradiance = vec3(0.); radiance *= clamp(dot(bk, vec3(.3333)) / ${sky0.toFixed(4)}, 0., 1.);`);
    f = swap(f, '#include <lights_fragment_end>', `#include <lights_fragment_end>
${leaf ? 'reflectedLight.directDiffuse += max(dot(-geometryNormal, directLight.direction), 0.) * directLight.color * diffuseColor.rgb * vec3(1.10, 1.12, .50) * 1.05 * RECIPROCAL_PI;' : ''}`);
    s.fragmentShader = swap(f, '#include <tonemapping_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb, length(vViewPosition));\n#include <tonemapping_fragment>');
  };
  m.userData.light = light; m.customProgramCacheKey = () => [!!map, !!normalMap, !!light, !!detail, vertex, plant, leaf, cut, bend, sway, gain, height.toFixed(2)].join();
  return m;
}

/** Sky dome sampled from the same HDRI as the film, with the film's haze over it. */
export function dome(tex, low = false) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: tex } },
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `uniform sampler2D t; varying vec3 d;${HAZE}
void main() { vec3 n = normalize(d); vec2 uv = vec2(atan(n.z, n.x) * .15915494 + .5, asin(clamp(n.y, -1., 1.)) * .31830989 + .5);
vec3 c = textureLod(t, uv, 0.).rgb; gl_FragColor = vec4(mix(c, haze(c, 1e5), ${low ? 'exp(-max(n.y, 0.) * 9.)' : '1.'}), 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m); o.frustumCulled = false; o.renderOrder = -1; return o;
}
