import { courtMap } from './courtShade.js';
// Photoscanned CC0 PBR sets (Poly Haven, see assets/CC0_SOURCES.md) and the shared "wet" state for rain.
// Every set is diff.jpg (sRGB albedo), nor.jpg (OpenGL normal), orm.jpg (R = AO, G = roughness).
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const BASE = (import.meta.env?.BASE_URL || '/') + 'tex/';
const cache = {};
export function texSet(id) {
  if (cache[id]) return cache[id];
  const ld = (f, srgb) => {
    const t = loader.load(BASE + id + '/' + f);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return (cache[id] = { map: ld('diff.jpg', true), normal: ld('nor.jpg'), orm: ld('orm.jpg') });
}

// Rain: 0 dry … 1 soaked. Wet surfaces darken (porous albedo absorbs), roughness drops, and flat
// up-facing areas collect puddles that turn almost mirror-like.
export const wetUniform = { value: 0 };

// Planar reflection of the scene for wet ground / puddles. main.js fills it from the pond Reflector:
//   tex = reflector render target texture, mat = world -> reflection uv (same as water uReflMat), k = 0..1.
// With tex null or k = 0 nothing changes (a 1×1 black texture stands in for null).
export const wetRefl = { tex: { value: null }, mat: { value: new THREE.Matrix4() }, k: { value: 0 } };
const BLACK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); BLACK.needsUpdate = true;
export const wetReflUniforms = {
  uWetReflTex: { get value() { return wetRefl.k.value > 0 && wetRefl.tex.value ? wetRefl.tex.value : BLACK; }, set value(v) {} },
  uWetReflMat: wetRefl.mat,
  uWetReflK: wetRefl.k,
};

// GLSL shared by every wet-aware material. Needs world position wpW and world normal wnW.
export const WET_GLSL = `
uniform float uWet;
uniform sampler2D uWetReflTex; uniform mat4 uWetReflMat; uniform float uWetReflK;
float wtHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wtNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(wtHash(i), wtHash(i+vec2(1,0)), f.x), mix(wtHash(i+vec2(0,1)), wtHash(i+vec2(1,1)), f.x), f.y); }
// returns puddle amount (0..1) for an up-facing surface; multi-scale so the rims meander
float wtPuddle(vec3 wp, vec3 wn){
  float up = smoothstep(0.85, 0.98, wn.y);
  float n = wtNoise(wp.xz * 0.21) * 0.5 + wtNoise(wp.xz * 0.83 + 3.7) * 0.3 + wtNoise(wp.xz * 3.1 + 7.1) * 0.14 + wtNoise(wp.xz * 9.0) * 0.06;
  return up * smoothstep(0.5, 0.6, n) * uWet;
}`;
// apply wetness after albedo/roughness are known (inserted before <lights_fragment_begin>, i.e. after
// <lights_physical_fragment> has filled `material`, so the material is refreshed at the end)
// Macros a material may define (mat.defines) before this block:
//   WET_SHEEN_K  0..1 scales the grazing sky sheen and the puddles (terrain sets it to 0 on grass/soil)
//   WET_RMIN     wet roughness floor (roof tiles 0.3, so the course seams don't turn into a mirror grid)
export const WET_APPLY = `
  #ifndef WET_SHEEN_K
    #define WET_SHEEN_K 1.0
  #endif
  #ifndef WET_RMIN
    #define WET_RMIN 0.22
  #endif
  if (uWet > 0.0) {
    float wsky = uWet * (0.55 + 0.45 * smoothstep(-0.2, 0.6, wnW.y));
    float pud = wtPuddle(wpW, wnW) * float(WET_SHEEN_K);
    // very rough dielectrics (soil, thatch, mossy stone: roughness > 0.85) soak up water instead of
    // filming over: their sheen fades out
    float wRoughK = 1.0 - 0.75 * smoothstep(0.85, 1.0, roughnessFactor) * (1.0 - metalnessFactor);
    diffuseColor.rgb *= mix(1.0, 0.55, wsky);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, pud);
    roughnessFactor = mix(roughnessFactor, max(roughnessFactor * 0.3, float(WET_RMIN)), wsky);
    roughnessFactor = mix(roughnessFactor, 0.16, pud); // r1 integration: 0.07 gave round bloom orbs under each lamp; not lower: point lamps would turn every pebble into a pin-prick glint
    vec3 wV = normalize(vViewPosition);
    float wNoV = clamp(dot(normalize(normal), wV), 0.0, 1.0);
    float wF = 0.02 + 0.98 * pow(1.0 - wNoV, 5.0);
    float wUp = smoothstep(0.55, 0.95, wnW.y);
    float wSheen = float(WET_SHEEN_K) * wRoughK;
    #ifdef USE_FOG
      totalEmissiveRadiance += fogColor * wF * wsky * wUp * (0.1 + 0.45 * pud) * wSheen; // overcast sky sheen at grazing angles
    #endif
    if (uWetReflK > 0.0) {
      vec4 rc = uWetReflMat * vec4(wpW, 1.0);
      vec3 nW = inverseTransformDirection(normal, viewMatrix);
      vec2 ruv = rc.xy / rc.w + clamp(nW.xz - wnW.xz, -0.3, 0.3) * mix(0.035, 0.01, pud) + (wtNoise(wpW.xz * 6.0) - 0.5) * 0.004;
      float amt = uWetReflK * wUp * (pud * mix(0.45, 1.0, wF) + (wsky - pud) * 0.35 * wF * wSheen);
      totalEmissiveRadiance += min(texture2D(uWetReflTex, ruv).rgb, vec3(1.5)) * clamp(amt, 0.0, 1.0);
    }
    material.diffuseColor = diffuseColor.rgb;
    material.diffuseContribution = diffuseColor.rgb * (1.0 - metalnessFactor);
    material.roughness = min(max(roughnessFactor, 0.0525) + geometryRoughness, 1.0);
  }`;

// Any material whose shader uses WET_GLSL (terrain, rocks, our own sets) gets the reflection uniforms
// bound automatically: Material#onBeforeCompile is wrapped so that, after the user's hook ran, the
// uniforms are added when the fragment shader declares uWetReflTex. The wrapper keeps the original
// function's toString() so three's default program cache key is unchanged.
{
  const proto = THREE.Material.prototype, base = proto.onBeforeCompile;
  if (!proto.__dgyWetHook) {
    Object.defineProperty(proto, '__dgyWetHook', { value: true });
    Object.defineProperty(proto, 'onBeforeCompile', {
      configurable: true,
      get() { return this.__obc || base; },
      set(fn) {
        if (typeof fn !== 'function') { this.__obc = fn; return; }
        const w = function (sh, r) {
          fn.call(this, sh, r);
          if (sh.fragmentShader.includes('uWetReflTex') && !sh.uniforms.uWetReflTex) Object.assign(sh.uniforms, wetReflUniforms);
        };
        w.toString = () => fn.toString();
        this.__obc = w;
      },
    });
  }
}

const TP_VERT = (sh) => sh.vertexShader
  .replace('#include <common>', '#include <common>\nvarying vec3 wpW; varying vec3 wnW;')
  .replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec4 tw = vec4(transformed, 1.0); mat3 tm = mat3(modelMatrix);
      #ifdef USE_INSTANCING
        tw = instanceMatrix * tw; tm = tm * mat3(instanceMatrix);
      #endif
      wpW = (modelMatrix * tw).xyz; wnW = normalize(tm * objectNormal); }`);

// Triplanar sampling of a photoscanned set in world space (no UV stretching on walls, rocks, terrain).
// opts: scale (repeats per metre), tint (multiplies albedo), normalScale, rough (multiplier),
//   grime (plaster weathering from uv.v: rising damp, rain streaks below the coping, large water stains),
//   desat (0..1 pulls the tinted result toward grey), scanDesat (same, on the scan only, so the tint survives), stain ('group/id' scan whose albedo modulates at low frequency)
//   edge: worn, lighter, rougher arrises wherever the geometry is bevelled (found from normal curvature, so
//     it survives batching and any yaw); joints: moss/grime in the scan's joints (low AO) on up-facing
//     paving, hairline cracks and a few settled, darker slabs
export function triplanarPBR(mat, id, { scale = 0.5, tint = null, normalScale = 1, rough = 1, grime = false, desat = 0, scanDesat = 0, stain = null, edge = false, joints = false, key = '' } = {}) {
  const s = texSet(id), st = stain ? texSet(stain) : null;
  mat.map = s.map; // so USE_MAP and vMapUv exist
  mat.userData.tp = s;
  if (tint) mat.color = new THREE.Color(tint);
  mat.roughness = rough;
  mat.onBeforeCompile = (sh) => {
    if (joints) sh.uniforms.uCourtMap=courtMap;
    Object.assign(sh.uniforms, { uTpScale: { value: scale }, uTpNor: { value: s.normal }, uTpOrm: { value: s.orm }, uTpNs: { value: normalScale }, uWet: wetUniform, uTpStain: { value: st ? st.map : BLACK } }, wetReflUniforms);
    sh.vertexShader = TP_VERT(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 wpW; varying vec3 wnW; uniform float uTpScale, uTpNs; uniform sampler2D uTpNor, uTpOrm, uTpStain;
        ${joints ? 'uniform sampler2D uCourtMap;' : ''}
        float tpHash(float n){ return fract(sin(n) * 43758.5453); }
        ${WET_GLSL}
        vec3 tpW(){ vec3 b = pow(abs(normalize(wnW)), vec3(4.0)); return b / (b.x + b.y + b.z); }
        vec4 tpSample(sampler2D t, vec3 b){ vec3 p = wpW * uTpScale;
          return texture2D(t, p.zy) * b.x + texture2D(t, p.xz) * b.y + texture2D(t, p.xy) * b.z; }`)
      .replace('#include <map_fragment>', `
        vec3 tpB = tpW();
        { vec4 tpS = tpSample(map, tpB);
          ${scanDesat ? `tpS.rgb = mix(tpS.rgb, vec3(dot(tpS.rgb, vec3(0.3, 0.55, 0.15))), ${scanDesat.toFixed(3)});` : ''}
          diffuseColor *= tpS; }
        ${desat ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), ${desat.toFixed(3)});` : ''}
        ${st ? `{ // low-frequency stains from a weathered-plaster scan (vertical faces only)
          vec3 p = wpW * uTpScale * 0.33;
          vec3 sc = texture2D(uTpStain, p.zy + 0.37).rgb * tpB.x + texture2D(uTpStain, p.xy).rgb * tpB.z + vec3(0.62) * tpB.y;
          float sl = dot(sc, vec3(0.33));
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.0), sc / max(sl, 0.01), 0.3) * clamp(sl / 0.24, 0.45, 1.12), 0.6); // linear scan, mean ~0.24
        }` : ''}
        ${grime ? `{
          float gv = vMapUv.y, side = 1.0 - tpB.y;
          float hz = (wpW.x + wpW.z);
          // 返潮: rising damp — a dark, faintly green band whose upper edge wanders
          float dampTop = 0.14 + 0.22 * wtNoise(vec2(hz * 0.3, 1.3)) + 0.08 * wtNoise(vec2(hz * 1.7, 4.1));
          float damp = 1.0 - smoothstep(dampTop - 0.06, dampTop + 0.05, gv);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.45, 0.37) * (0.8 + 0.4 * wtNoise(vec2(hz * 3.0, gv * 8.0))), damp * side * 0.95);
          diffuseColor.rgb *= 1.0 - 0.18 * side * (1.0 - smoothstep(0.0, 0.05, abs(gv - dampTop))) ; // tide line
          diffuseColor.rgb *= mix(1.0, mix(0.7, 1.0, smoothstep(0.0, 0.06, gv)), side); // splash line at the foot
          // 雨痕: streaks hanging from the coping, varying length and strength along the wall
          float col = floor(hz * 4.0);
          float len = 0.25 + 0.6 * tpHash(col * 1.7) * wtNoise(vec2(hz * 0.5, 2.0));
          float streak = smoothstep(0.35, 0.8, tpHash(col)) * smoothstep(1.0 - len, 1.0, gv) * (0.4 + 0.6 * wtNoise(vec2(hz * 9.0, gv * 3.0)));
          diffuseColor.rgb *= 1.0 - streak * 0.45 * side;
          // 水渍: big soft blotches
          float blot = wtNoise(vec2(hz * 0.45, wpW.y * 0.6)) * 0.6 + wtNoise(vec2(hz * 1.4, wpW.y * 1.8)) * 0.4;
          diffuseColor.rgb *= 1.0 - smoothstep(0.5, 0.85, blot) * 0.26 * side;
        }` : ''}
        float tpRoughAdd = 0.0;
        ${joints ? `{ // 铺地: moss and dirt in the joints, cracks, settled slabs (up-facing only)
          float up = smoothstep(0.7, 0.95, normalize(wnW).y);
          vec2 shade = texture2D(uCourtMap,wpW.xz/vec2(420.,360.)+0.5).rg;
          float ao = tpSample(uTpOrm, tpB).r;
          float jt = (1.0 - smoothstep(0.42, 0.7, ao)) * up;
          float mz = wtNoise(wpW.xz * 0.35) * 0.6 + wtNoise(wpW.xz * 1.7 + 4.0) * 0.4;   // where it stays damp
          mz += 0.18 * shade.g + 0.08 * shade.r;
          diffuseColor.rgb *= 1.0 - up * (0.11 * shade.g + 0.055 * shade.r);
          float mossJ = jt * smoothstep(0.25, 0.6, mz) * (0.6 + 0.4 * wtNoise(wpW.xz * 9.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.06, 0.03) * (0.8 + 0.5 * wtNoise(wpW.xz * 5.0)), clamp(mossJ * 1.3, 0.0, 0.9));
          diffuseColor.rgb *= 1.0 - jt * 0.25;
          // settled slabs: big soft darker patches that also hold water
          float sink = smoothstep(0.62, 0.8, wtNoise(wpW.xz * 0.55 + 17.0)) * up;
          diffuseColor.rgb *= 1.0 - sink * 0.16;
          // hairline cracks, only in a few places
          float cn = wtNoise(wpW.xz * 2.2) * 0.65 + wtNoise(wpW.xz * 5.1 + 2.0) * 0.35;
          float crack = (1.0 - smoothstep(0.0, 0.018, abs(cn - 0.5))) * smoothstep(0.66, 0.8, wtNoise(wpW.xz * 0.27 + 5.0)) * up;
          diffuseColor.rgb *= 1.0 - crack * 0.55;
          tpRoughAdd += mossJ * 0.15 + crack * 0.1;
        }` : ''}
        ${edge ? `{ // 阶条石 / 台明 arrises: chipped, lighter, rougher, on bevels only
          vec3 nN = normalize(wnW);
          float curv = length(fwidth(nN)) / max(length(fwidth(wpW)), 1e-4);
          float ed = smoothstep(7.0, 18.0, curv);
          float chip = smoothstep(0.35, 0.7, wtNoise(wpW.xz * 13.0 + wpW.y * 7.0) * 0.6 + wtNoise((wpW.xz + wpW.y) * 41.0) * 0.4);
          diffuseColor.rgb *= 1.0 + ed * (0.18 + 0.22 * chip);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.6, 0.56), ed * (1.0 - chip) * 0.35 * step(nN.y, 0.5)); // grime caught under the nosing
          tpRoughAdd += ed * 0.1;
        }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
        vec4 tpO = tpSample(uTpOrm, tpB); roughnessFactor = clamp(roughnessFactor * tpO.g + tpRoughAdd, 0.0, 1.0);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= mix(1.0, tpO.r, 0.8);
        ${joints ? 'reflectedLight.indirectDiffuse *= 1.0 - 0.42 * texture2D(uCourtMap,wpW.xz/vec2(420.,360.)+0.5).g * tpB.y;' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 p = wpW * uTpScale, N = normalize(wnW);
          vec3 tx = texture2D(uTpNor, p.zy).xyz * 2.0 - 1.0, ty = texture2D(uTpNor, p.xz).xyz * 2.0 - 1.0, tz = texture2D(uTpNor, p.xy).xyz * 2.0 - 1.0;
          vec3 wN = N + uTpNs * (vec3(0.0, tx.y, tx.x) * tpB.x + vec3(ty.x, 0.0, ty.y) * tpB.y + vec3(tz.x, tz.y, 0.0) * tpB.z);
          normal = normalize((viewMatrix * vec4(normalize(wN), 0.0)).xyz);
          #ifdef DOUBLE_SIDED
            normal *= faceDirection;
          #endif
        }`)
      .replace('#include <lights_fragment_begin>', WET_APPLY + '\n#include <lights_fragment_begin>');
  };
  mat.customProgramCacheKey = () => 'tpPBR' + id + (grime ? 'g' : '') + (edge ? 'e' : '') + (joints ? 'j' : '') + (stain || '') + desat + 's' + scanDesat + key;
  return mat;
}

// Wetness only (for materials with their own UV textures: roof tiles, timber, lacquer).
export function wettable(mat) {
  if (mat.userData.wettable) return mat;
  mat.userData.wettable = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uWet = wetUniform;
    Object.assign(sh.uniforms, wetReflUniforms);
    if (!sh.vertexShader.includes('varying vec3 wpW')) {
      sh.vertexShader = TP_VERT(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wpW; varying vec3 wnW;');
    }
    if (!sh.fragmentShader.includes('float wtPuddle')) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + WET_GLSL);
    if (!sh.fragmentShader.includes('wsky = uWet')) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', WET_APPLY + '\n#include <lights_fragment_begin>');
  };
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + 'wet';
  return mat;
}
