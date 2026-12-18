import { roofGLSL, shadeUnderRoof } from './shelter.js';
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
#ifdef WET_PAVING
// Integer-valued permutation keeps the metre-scale puddle boundaries stable across GPUs.
vec4 wtPerm(vec4 x){ return mod((34.0*x+1.0)*x,289.0); }
float wtBasin(vec2 p){
  vec2 i=mod(floor(p),289.0), f=smoothstep(vec2(0.),vec2(1.),fract(p));
  vec4 h=wtPerm(wtPerm(i.x+vec4(0,1,0,1))+i.y+vec4(0,0,1,1))/289.;
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
#endif
// returns puddle amount (0..1) for an up-facing surface; multi-scale so the rims meander
float wtPuddle(vec3 wp, vec3 wn){
  float up = smoothstep(0.85, 0.98, wn.y);
  #ifdef WET_PAVING
  float field = .67*wtBasin(wp.xz*.67+68.)+.25*wtBasin(wp.xz*1.46)+.08*wtBasin(wp.xz*3.4);
  return up*smoothstep(.514,.596,field);
  #else
  float n = wtNoise(wp.xz * 0.21) * 0.5 + wtNoise(wp.xz * 0.83 + 3.7) * 0.3 + wtNoise(wp.xz * 3.1 + 7.1) * 0.14 + wtNoise(wp.xz * 9.0) * 0.06;
  return up * smoothstep(0.5, 0.6, n) * uWet;
  #endif
}`;
// apply wetness after albedo/roughness are known (inserted before <lights_fragment_begin>, i.e. after
// <lights_physical_fragment> has filled `material`, so the material is refreshed at the end)
// Macros a material may define (mat.defines) before this block:
//   WET_SHEEN_K  0..1 scales the grazing sky sheen and the puddles (terrain sets it to 0 on grass/soil)
//   WET_RMIN     wet roughness floor (roof tiles 0.92, so the course seams don't turn into a mirror grid)
export const WET_APPLY = `
  #ifndef WET_SHEEN_K
    #define WET_SHEEN_K 1.0
  #endif
  #ifndef WET_RMIN
    #define WET_RMIN 0.22
  #endif
  #ifdef WET_PAVING
    float wetSpec = 1.;
  #endif
  if (uWet > 0.0) {
    #ifdef WET_PAVING
    // Large slabs can have all four corners under eaves and an open centre.
    float roof = roofY(wpW.xz);
    float wsky = uWet*smoothstep(0.7,0.95,wnW.y)*(1.0-smoothstep(0.28,0.65,roof-wpW.y));
    wetSpec = 1.-.91*wsky;
    float pud = wsky*wtPuddle(wpW,wnW);
    float wRoughK = 0.12+0.78*pud;
    diffuseColor.rgb *= mix(1.0,0.59-0.32*pud,wsky);
    roughnessFactor = mix(roughnessFactor,0.33-0.12*pud,wsky);
    #else
    float wsky = uWet * (0.55 + 0.45 * smoothstep(-0.2, 0.6, wnW.y));
    float pud = wtPuddle(wpW, wnW) * float(WET_SHEEN_K);
    // very rough dielectrics (soil, thatch, mossy stone: roughness > 0.85) soak up water instead of
    // filming over: their sheen fades out
    float wRoughK = 1.0 - 0.75 * smoothstep(0.85, 1.0, roughnessFactor) * (1.0 - metalnessFactor);
    diffuseColor.rgb *= mix(1.0, 0.55, wsky);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, pud);
    roughnessFactor = mix(roughnessFactor, max(roughnessFactor * 0.3, float(WET_RMIN)), wsky);
    roughnessFactor = mix(roughnessFactor, 0.20, pud); // r1 integration: 0.07 gave round bloom orbs under each lamp; not lower: point lamps would turn every pebble into a pin-prick glint
    #endif
    vec3 wV = normalize(vViewPosition);
    #if defined(WET_PAVING) && NUM_POINT_LIGHTS > 0
    // Measure lamp width in metres across the eye ray and stretch only along it.
    if(wsky>.01){
      vec3 upView = mat3(viewMatrix)[1];
      vec3 acrossView = normalize(cross(upView,wV)+vec3(.00001));
      vec3 reflected = reflect(-wV,upView);
      vec3 alongView = cross(reflected,acrossView);
      vec3 glow = vec3(0.);
      float pool = smoothstep(.32,.91,pud);
      float ripple = wtBasin(wpW.xz*vec2(3.1,5.7)+23.);
      float film = pool*mix(.28,1.,smoothstep(.18,.55,ripple));
      for(int j=0;j<NUM_POINT_LIGHTS;j++){
        vec3 delta = pointLights[j].position+vViewPosition;
        float dist = length(delta);
        vec3 dir = delta/max(.001,dist);
        float forward = dot(delta,reflected-upView*dot(reflected,upView));
        vec2 spread = vec2(dot(delta,acrossView),dot(dir,alongView))/mix(vec2(.22,.17),vec2(.153,.132),pool);
        float weight = smoothstep(0.,.35,forward)*step(0.,dot(delta,upView))*max(0.,dot(dir,reflected))*exp(-dot(spread,spread)-.48*pow(abs(spread.x),4.));
        // Limit the source before applying the profile so the core cannot spread by clipping.
        glow += weight*min(pointLights[j].color*1.65/(8.+dist*dist),vec3(.235,.108,.041));
      }
      totalEmissiveRadiance += wsky*(.018+.982*film)*min(glow,vec3(.235,.108,.041));
    }
    #endif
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
      vec2 ruv = rc.xy / max(rc.w,.0001) + clamp(nW.xz - wnW.xz, -0.3, 0.3) * mix(0.035, 0.01, pud) + (wtNoise(wpW.xz * 6.0) - 0.5) * 0.004;
      #ifdef WET_PAVING
      // Preserve architectural edges inside pools.
      ruv.y += (1.-pud)*(wtNoise(wpW.xz*vec2(9.,22.))-.5)*.017;
      #endif
      float amt = uWetReflK * wUp * (pud * mix(0.45, 1.0, wF) + (wsky - pud) * 0.35 * wF * wSheen);
      vec3 mirrorRGB = min(texture2D(uWetReflTex,ruv).rgb,vec3(1.5));
      #ifdef WET_PAVING
      // Suppress the low-frequency vertical smear already present in streakRT.
      vec2 dyRefl = vec2(0.,.043);
      vec3 haze = .5*(texture2D(uWetReflTex,ruv+dyRefl).rgb+texture2D(uWetReflTex,ruv-dyRefl).rgb);
      float lampHaze = smoothstep(.12,.52,haze.r-haze.b);
      mirrorRGB = clamp(1.6*mirrorRGB-1.24*haze,vec3(0.),vec3(.31))*(1.-.88*lampHaze);
      amt = uWetReflK*wUp*(smoothstep(.25,.86,pud)*(.59+.24*wF)+.012*wsky);
      float border = max(abs(ruv.x-.5),abs(ruv.y-.5));
      mirrorRGB *= (1.-smoothstep(.46,.5,border))*step(.001,rc.w);
      #endif
      totalEmissiveRadiance += mirrorRGB*clamp(amt,0.0,1.0);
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

// Attenuate reflected light before the separate wet sky and planar reflection are added.
const FOOT_DAMP = `
  vec2 footDamp(vec2 world, float d) {
    float noise = 0.72*wtNoise(world*3.1)+0.28*wtNoise(world*12.7);
    float edgeM = 0.475+0.14*(noise-0.5);
    float aa = max(0.012,0.5*fwidth(d));
    return 1.0-smoothstep(vec2(edgeM-0.055,0.053)-aa,vec2(edgeM+0.055,0.078)+aa,vec2(d));
  }
  vec3 dampTint(vec2 mask, float level) {
    return mix(vec3(1.0),level*vec3(0.90,1.04,1.02),mask.x)*(1.0-0.52*mask.y);
  }`;

// Triplanar sampling of a photoscanned set in world space (no UV stretching on walls, rocks, terrain).
// opts: scale (repeats per metre), tint (multiplies albedo), normalScale, rough (multiplier),
//   grime (plaster weathering from uv.v: rising damp, rain streaks below the coping, large water stains),
//   desat (0..1 pulls the tinted result toward grey), scanDesat (same, on the scan only, so the tint survives), stain ('group/id' scan whose albedo modulates at low frequency)
//   edge: worn, lighter, rougher arrises wherever the geometry is bevelled (found from normal curvature, so
//     it survives batching and any yaw); joints: metric slab grid, moss and contact shade on paving
export function triplanarPBR(mat, id, { scale = 0.5, tint = null, normalScale = 1, rough = 1, grime = false, desat = 0, scanDesat = 0, stain = null, edge = false, joints = false, key = '' } = {}) {
  // Pale dressed stone shares a warm base. Keep scan detail in normals and roughness.
  if (joints) mat.defines = { ...mat.defines, WET_PAVING: 1 };
  const deck = key === 'deck';
  const court = joints && key !== 'pv' && !deck;
  const gateStrip = key === 'm' || (id === 'concrete_floor_worn_001' && edge && grime);
  const terrace = key === 'ashlar' || key === 'tread';
  const dressed = key === 'pf' || key === 'm' || terrace;
  if (dressed) mat.defines = { ...mat.defines, WET_RMIN: '0.8', WET_SHEEN_K: '0.0' };
  const cutStone = dressed || (id === 'concrete_floor_worn_001' && edge);
  const s = texSet(id), st = stain ? texSet(stain) : null;
  mat.map = s.map; // so USE_MAP and vMapUv exist
  mat.userData.tp = s;
  if (tint) mat.color = new THREE.Color(tint);
  mat.roughness = rough;
  mat.onBeforeCompile = (sh) => {
    if (joints) sh.uniforms.uCourtMap=courtMap;
    if (court) sh.uniforms.uSlab = { value: key === 'road' ? 1 : key === 'kerb' ? 2 : 0 };
    Object.assign(sh.uniforms, { uTpScale: { value: scale }, uTpNor: { value: s.normal }, uTpOrm: { value: s.orm }, uTpNs: { value: normalScale }, uWet: wetUniform, uTpStain: { value: st ? st.map : BLACK } }, wetReflUniforms);
    sh.vertexShader = TP_VERT(sh);
    // The gateway is merged in local metres before placement. Its bases all start at y=0.
    if (key === 'pf') {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 pfLocal;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          pfLocal = position;
          // w=0 gives world height relative to the gateway's ground origin.
          pfLocal.y = (modelMatrix * vec4(position, 0.0)).y;`);
    }
    if (key === 'pf' && mat.bumpMap) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <bumpmap_pars_fragment>',
        THREE.ShaderChunk.bumpmap_pars_fragment
          .replace('normalize( dFdx( surf_pos.xyz ) )', 'dFdx( surf_pos.xyz )')
          .replace('normalize( dFdy( surf_pos.xyz ) )', 'dFdy( surf_pos.xyz )'));
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 wpW; varying vec3 wnW; uniform float uTpScale, uTpNs; uniform sampler2D uTpNor, uTpOrm, uTpStain;
        ${key === 'pf' ? 'varying vec3 pfLocal;' : ''}
        ${joints ? roofGLSL + 'uniform sampler2D uCourtMap;' : ''}
        ${court ? 'uniform int uSlab;' : ''}
        float tpHash(float n){ return fract(sin(n) * 43758.5453); }
        ${WET_GLSL}
        ${joints || gateStrip ? FOOT_DAMP : ''}
        vec3 tpW(){ vec3 b = pow(abs(normalize(wnW)), vec3(4.0)); return b / (b.x + b.y + b.z); }
        vec4 tpSample(sampler2D t, vec3 b){ vec3 p = wpW * uTpScale;
          return texture2D(t, p.zy) * b.x + texture2D(t, p.xz) * b.y + texture2D(t, p.xy) * b.z; }`)
      .replace('#include <map_fragment>', `
        vec3 tpB = tpW();
        ${key === 'cw' ? 'float plasterDamp = 0.;' : ''}
        ${key === 'pf' ? 'float pfRelief = 0.0;' : ''}
        ${joints || gateStrip || key === 'pf' ? 'vec3 surfaceK = vec3(1.0);' : ''}
        ${joints ? 'float pavingJoint = 0.0;' : ''}
        ${joints && key === 'pv' ? 'bool gateYard = all(lessThan(abs(wpW.xz-vec2(0.0,158.5)),vec2(15.1,7.6)));' : ''}
        ${joints ? `{
          // Horizontal scans. Replace recessed grout with nearby stone from a wider mip.
          vec2 uvStone = wpW.xz*uTpScale;
          vec3 scan = texture2D(map,uvStone).rgb;
          const vec3 lumStone = vec3(0.30,0.55,0.15);
          float intact = smoothstep(0.61,0.77,texture2D(uTpOrm,uvStone).r);
          vec3 fill = texture2D(map,uvStone+vec2(0.046,-0.039),2.0).rgb;
          scan = mix(clamp(fill,vec3(0.175),vec3(0.275)),scan,intact);
          float tone = dot(scan,lumStone);
          float grainGain = 0.34;
          diffuseColor.rgb *= clamp(1.0+grainGain*(tone/0.219-1.0),0.48,1.65)
            * mix(vec3(1.0),scan/max(tone,0.01),0.23);
        }` : dressed ? '' : `{ vec4 tpS = tpSample(map, tpB);
          ${scanDesat ? `tpS.rgb = mix(tpS.rgb, vec3(dot(tpS.rgb, vec3(0.3, 0.55, 0.15))), ${scanDesat.toFixed(3)});` : ''}
          ${key === 'cw' ? 'tpS.rgb = mix(vec3(.4),tpS.rgb,.25);' : ''}
          diffuseColor *= tpS; }`}
        ${key === 'b' ? `{
          // The grey 台明 core is MAT.brick. Restrict the treatment to the
          // 0.292 m body between the footing and coping of a 0.6 m platform.
          float hBrick = length(vec2(dFdx(wpW.y),dFdy(wpW.y))) /
            max(length(vec2(dFdx(vMapUv.y),dFdy(vMapUv.y))),0.00001);
          float plinth = (1.0-tpB.y)*(1.0-smoothstep(0.002,0.006,abs(hBrick-0.292)));
          float along = tpB.x>tpB.z ? wpW.z : wpW.x;
          float pixel = max(fwidth(along),0.0002);
          float gap = abs(mod(along+0.53,1.06)-0.53);
          float joint = clamp((0.0025+0.5*pixel-gap)/pixel,0.0,min(1.0,0.005/pixel));
          float shadow = 1.0-smoothstep(0.0,0.046,(1.0-vMapUv.y)*hBrick);
          float tone = 1.0+0.24*(tpHash(floor(along/1.06))-0.5);
          diffuseColor.rgb *= mix(1.0,tone*(1.0-0.82*joint)*(1.0-0.52*shadow),plinth);
        }` : ''}
        ${desat ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), ${desat.toFixed(3)});` : ''}
        ${key === 't' ? `{
          // tpSample already projects in world metres. Ignore segment ends in the colour field.
          float blockH = length(vec2(dFdx(wpW.y),dFdy(wpW.y))) /
            max(0.00001,length(vec2(dFdx(vMapUv.y),dFdy(vMapUv.y))));
          float ground = max(0.0,blockH-1.0);
          float exposed = vMapUv.y*blockH-ground;
          if (abs(wpW.z-150.38)<0.01 && wpW.x>12.0 && wpW.x<24.0)
            exposed = wpW.y-mix(0.939,1.097,smoothstep(15.0,21.0,wpW.x));
          float foot = (1.0-tpB.y)*(1.0-smoothstep(0.18,0.29,exposed));
          float crack = 1.0-smoothstep(0.025,0.084,dot(diffuseColor.rgb,vec3(0.3,0.55,0.15)));
          diffuseColor.rgb = max(diffuseColor.rgb,vec3(0.024))*0.62*(1.0-0.30*crack);
          diffuseColor.rgb *= mix(vec3(1.0),vec3(0.32,0.47,0.23),foot);
        }` : ''}
        ${st ? `{ // low-frequency stains from a weathered-plaster scan (vertical faces only)
          vec3 p = wpW * uTpScale * 0.33;
          vec3 sc = texture2D(uTpStain, p.zy + 0.37).rgb * tpB.x + texture2D(uTpStain, p.xy).rgb * tpB.z + vec3(0.62) * tpB.y;
          float sl = dot(sc, vec3(0.33));
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.0), sc / max(sl, 0.01), 0.3) * clamp(sl / 0.24, 0.45, 1.12), ${key === 'cw' ? '0.15' : '0.60'}); // linear scan, mean ~0.24
        }` : ''}
        ${cutStone ? `{
          float side = 1.0-tpB.y;
          float gv = clamp(vMapUv.y,0.0,1.0);
          // UV.y is 0..1 per block. Derivatives recover the height in metres after merging.
          float blockH = clamp(length(vec2(dFdx(wpW.y),dFdy(wpW.y))) /
            max(length(vec2(dFdx(vMapUv.y),dFdy(vMapUv.y))),0.00001),0.04,12.0);
          ${dressed ? `vec3 tang = vec3(wnW.z,0.0,-wnW.x);
          tang /= max(length(tang),0.001);
          float across = dot(wpW,tang);
          float blockW = clamp(length(vec2(dot(dFdx(wpW),tang),dot(dFdy(wpW),tang))) /
            max(length(vec2(dFdx(vMapUv.x),dFdy(vMapUv.x))),0.00001),0.02,80.0);
          float height = gv*blockH;
          float dirt = wtNoise(vec2(across,wpW.y)*24.0);
          ${key === 'pf' ? `
          vec3 coarse = wpW*2.8;
          float age = dot(tpB,vec3(wtNoise(coarse.zy),wtNoise(coarse.xz),wtNoise(coarse.xy)));` : `
          float age = wtNoise(wpW.xz*2.8 + wpW.y*0.6);`}
          float below = (1.0-gv)*blockH;
          ${key === 'pf' ? `
          float damp = 1.0-smoothstep(0.015,0.31+0.025*(age-0.5),pfLocal.y);` : `
          float damp = 1.0-smoothstep(0.025,0.36+0.08*age,height);`}
          // Ground splash on tall shafts and plinths. Narrow mouldings collect soot.
          // Daylight on pale stone reaches the steep part of the garden's grade
          // at ~0.46 linear radiance. Scale all pigments together before lighting.
          const float stoneK = 0.405;
          ${key === 'pf' ? `
          vec3 grainP = wpW*94.0;
          float grit = dot(tpB,vec3(wtNoise(grainP.zy),wtNoise(grainP.xz),wtNoise(grainP.xy)))-0.5;
          grit *= 1.0-smoothstep(0.6,1.6,length(fwidth(grainP)));
          diffuseColor.rgb *= stoneK*(1.0+0.19*grit+0.05*(dirt-0.5));` : `
          vec2 field = wpW.xz + wpW.y*vec2(0.61,-0.79);
          float patina = 2.0*smoothstep(0.24,0.76,
            0.64*wtNoise(field*0.72)+0.36*wtNoise(field*1.93+7.0))-1.0;
          diffuseColor.rgb *= stoneK * (0.94+0.06*age+0.06*dirt
            + vec3(0.08,0.065,0.024)*patina);`}
          float foot = side*damp${key === 'pf' ? '' : '*smoothstep(0.19,0.48,blockH)'};
          ${key === 'pf' ? `
          // Preserve the stone grain and compensate for highlight compression on sunlit marble.
          float mud = max(foot,0.85*damp*max(wnW.y,0.0));
          diffuseColor.rgb *= mix(vec3(1.0),vec3(0.53,0.53,0.51),mud);
          float ledge = smoothstep(.3,.65,pfLocal.y)*max(max(wnW.y,0.0),side*(1.0-smoothstep(0.035,0.14,below)));
          float dust = ledge*(0.23+0.35*age);
          diffuseColor.rgb *= 1.0-dust;
          diffuseColor.rgb *= mix(vec3(1.0),vec3(0.61,0.71,0.45),
            ledge*smoothstep(0.38,0.69,age+0.25*(dirt-0.5)));` : `
          diffuseColor.rgb = mix(diffuseColor.rgb,stoneK*vec3(0.254,0.216,0.162),foot*(0.48+0.12*dirt));`}
          float soot = ${key === 'pf' ? 'smoothstep(.30,.65,pfLocal.y)*side*(1.0-smoothstep(.01,.105,below))' : key === 'tread' ? '0.0' : 'side*(1.0-smoothstep(0.01,0.105,below))'};
          diffuseColor.rgb *= 1.0-(0.31+0.22*age)*max(soot,max(0.0,-wnW.y));
          #ifdef USE_BUMPMAP
            float carving = texture2D(bumpMap, vBumpMapUv).r;
            ${key === 'pf' ? `
            // Canvas values: recessed 90, flat 128, raised ornament 189–216.
            float recess = 1.0-smoothstep(0.36,0.50,carving);
            diffuseColor.rgb *= mix(vec3(1.0),vec3(0.35,0.31,0.26)*(0.78+0.44*age),recess);` : `
            float recess = 1.0-smoothstep(0.37,0.68,carving);
            diffuseColor.rgb *= mix(vec3(1.0),vec3(0.44,0.39,0.32)*(0.78+0.44*age),recess);`}
          #endif
          // Rain starts under the actual head or lintel, independent of false joints.
          ${key === 'pf' ? `
          // Each 66 cm shaft has its own irregular lanes on each face.
          bool shaft = blockH>5.0;
          float column = sign(pfLocal.x)*(abs(pfLocal.x)<3.55 ? 2.05 : 5.05);
          float faceSeed = column*13.1+round(wnW.x)*2.7+round(wnW.z)*5.3;
          // A block's top stays constant across the entire face, even over the centreline.
          if (!shaft) faceSeed = floor((pfLocal.y+below)*100.0+.5)+round(wnW.z)*5.3;
          float count = (shaft ? 3.0 : 2.0)+floor(3.0*tpHash(faceSeed));
          float lane = vMapUv.x*count;
          float pitch = (shaft ? .66 : blockW)/count;
          float seed = floor(lane)+faceSeed;
          float source = mod(floor(lane)+floor(3.0*tpHash(faceSeed+9.1)),3.0);
          vec3 starts = abs(column)<3.0 ? vec3(4.74,6.26,7.10) : vec3(3.50,4.72,5.70);
          if (shaft) below = (source<0.5 ? starts.x : source<1.5 ? starts.y : starts.z)-pfLocal.y;
          float run = shaft ? .6+2.4*tpHash(seed+8.1) : blockH*(.22+.74*tpHash(seed+8.1));
          float tRain = clamp(below/run,0.0,1.0);
          float flow = wtNoise(vec2(seed,below*4.7));
          float width = mix(0.041,0.077,tpHash(seed+2.3));
          float radius = 0.5*width*(0.92+0.16*flow)*(1.0-0.32*smoothstep(0.56,1.0,tRain));
          float x = (fract(lane)-0.5+(shaft ? .33 : .87)*(tpHash(seed+0.7)-0.5))*pitch
                  +0.009*(age-0.5)+0.004*(flow-0.5);
          float rainPixel = max(0.0005,length(vec2(dFdx(vMapUv.x),dFdy(vMapUv.x)))*(shaft ? 0.66 : blockW));
          float feather = 0.16*radius+0.5*rainPixel;
          float streak = 1.0-smoothstep(max(0.0,radius-feather),radius+feather,abs(x));
          streak *= side*min(1.0,2.0*radius/rainPixel)*smoothstep(-0.006,0.012,below)
            *(1.0-smoothstep(0.72,1.0,tRain));
          float strength = shaft ? .11+.03*tpHash(seed+4.2) : .025+.035*tpHash(seed+4.2);
          if(!shaft) streak*=smoothstep(.6,1.0,pfLocal.y)*step(.25,blockW)*step(.2,blockH);
          surfaceK *= mix(1.0,pow(1.0-strength,shaft ? 4.1 : 2.6),streak);
          // Each boss has a high central lobe and two offset shoulders.
          float endY=abs(column)<3.0 ? 4.62 : 3.39;
          float fieldY=(pfLocal.y-1.1)/(endY-1.1);
          float bend=fieldY*12.56637+faceSeed;
          float stemX=(vMapUv.x-.5)*.66-.094*sin(bend);
          float relief=.64*(1.0-smoothstep(.006,.041,abs(stemX)));
          for(int k=0;k<4;k++){
            float phase=faceSeed+float(k)*23.7;
            float sizeC=.62+.43*mod(float(k),2.0)+.09*tpHash(phase+3.1);
            vec2 c=vec2((vMapUv.x-0.5)*0.66-0.094*sin((float(k)+.34+.31*tpHash(phase+8.9))*3.14159+faceSeed),
              (fieldY*4.0-float(k)-0.34-0.31*tpHash(phase+8.9))*0.69)/sizeC;
            c.y+=c.x*(tpHash(phase+5.8)-0.5)*1.4;
            float lobe=length((c-vec2(0.0,0.055))/vec2(0.114,0.163));
            lobe=min(lobe,length((c+vec2(0.117,0.035))/vec2(0.107,0.104)));
            lobe=min(lobe,length((c-vec2(0.135,-0.056))/vec2(0.118,0.077)));
            relief=max(relief,1.0-smoothstep(0.32,1.1,lobe));
          }
          relief*=float(shaft)*side*smoothstep(0.0,0.09,fieldY)*(1.0-smoothstep(0.91,1.0,fieldY));
          pfRelief=0.006*relief; // Shallow carving, no pigment.
          ` : `
          float lane = wpW.x+wpW.z+0.008*(age-0.5);
          float wash = wtNoise(vec2(lane*4.3,wpW.y*0.85));
          float tall = smoothstep(0.24,0.55,blockH)*${key === 'tread' ? '0.0' : 'side'};
          diffuseColor.rgb *= 1.0-0.20*tall*smoothstep(0.48,0.91,wash);
          float seed = floor(lane/0.18);
          float x = mod(lane,0.18)-0.09+0.08*(tpHash(seed+0.7)-0.5);
          float width = 0.010+0.020*tpHash(seed+2.3);
          float run = 0.30+1.20*tpHash(seed+8.1);
          float aa = min(0.02,0.5*fwidth(lane));
          float streak = (1.0-smoothstep(width*0.58,width+aa,abs(x)))
            *(1.0-smoothstep(0.38,1.0,below/run))*tall*step(0.18,tpHash(seed+1.7));
          diffuseColor.rgb = mix(diffuseColor.rgb,stoneK*vec3(0.159,0.162,0.138),
            streak*(0.15+0.10*tpHash(seed+4.2))*(0.9+0.1*dirt));`}
          ${terrace ? `
          vec2 q = vec2(vMapUv.x*blockW,height);
          vec2 fw = max(fwidth(vMapUv)*vec2(blockW,blockH),vec2(0.0002));
          ${key === 'tread' ? `
          // BoxGeometry +Y has v=0 at the front (+Z). Each riser exposes 175 mm.
          float nose = (1.0-smoothstep(0.0,0.032,gv*0.36))*max(wnW.y,0.0);
          diffuseColor.rgb *= (1.0+0.26*nose)*(1.0-0.23*side);
          vec2 period = vec2(blockW,blockH);` : `
          vec2 period = vec2(blockW/max(1.0,floor(blockW/1.05+0.5)),min(blockH,0.32));
          q.x += 0.5*period.x*mod(floor(height/period.y),2.0);
          diffuseColor.rgb *= 1.0+side*0.18*(wtHash(floor(q/period))-0.5);
          float lipAA = max(0.010,0.5*fw.y);
          float lipShadow = 1.0-smoothstep(0.030-lipAA,0.030+lipAA,below);
          diffuseColor.rgb *= 1.0-0.52*side*step(0.32,blockH)*lipShadow*min(1.0,0.06/fw.y);`}
          vec2 gap = abs(mod(q+period*0.5,period)-period*0.5);
          vec2 seam = clamp((0.0025+fw*0.5-gap)/fw,vec2(0.0),min(vec2(1.0),0.005/fw));` : `
          float course = ${key === 'pf' ? 'blockH' : 'blockH/max(1.0,floor(blockH/1.08+0.5))'};
          // UV distances follow the actual blocks even on rotated balustrades.
          // Use a 12 mm core plus a filtered shadow so subpixel joints stay legible.
          float span = ${key === 'pf' ? 'blockW' : 'blockW/max(1.0,floor(blockW/1.02+0.5))'};
          vec2 period = vec2(span,course);
          vec2 q = vec2(vMapUv.x*blockW,height);
          vec2 gap = abs(mod(q+period*0.5,period)-period*0.5);
          vec2 fw = max(fwidth(vMapUv)*vec2(blockW,blockH),vec2(0.0002));
          vec2 seam = (1.0-smoothstep(vec2(0.006),vec2(0.006)+fw*0.8,gap))
            * min(vec2(1.0),sqrt(0.017/fw));`}
          float line = side*max(seam.y,seam.x*step(0.24,blockW));
          vec3 mortar = min(vec3(0.102,0.093,0.076),diffuseColor.rgb*0.23);
          diffuseColor.rgb = mix(diffuseColor.rgb,mortar,line);` : `
          float across = tpB.x>tpB.z ? wpW.z : wpW.x;
          // Coping and risers are shorter than a rain trail. Use an
          // isotropic side projection so even a shallow course reads as stone.
          vec2 faceP = vec2(across,wpW.y);
          float dirt = wtNoise(faceP*23.0);
          float damp = 1.0-smoothstep(0.015,0.13+0.04*dirt,gv*blockH);
          diffuseColor.rgb *= vec3(0.84,0.825,0.80)*(1.0+0.12*side*(dirt-0.5));
          diffuseColor.rgb *= 1.0-side*(0.19+0.24*damp);
          ${key === 'platform' ? '' : `
          // RoundedBoxGeometry top v starts at +Z. Recover tread depth from
          // the UV gradient, including rotated and statically merged stairs.
          vec2 dv = vec2(dFdx(vMapUv.y),dFdy(vMapUv.y));
          vec2 du = vec2(dFdx(vMapUv.x),dFdy(vMapUv.x));
          vec2 alongV = dFdy(wpW.xz)*du.x-dFdx(wpW.xz)*du.y;
          float depthM = length(alongV)/max(abs(du.x*dv.y-du.y*dv.x),0.000001);
          float tread = 1.0-smoothstep(0.025,0.05,abs(depthM-0.324));
          float nose = tread*max(0.0,wnW.y)*(1.0-smoothstep(0.016,0.044,gv*depthM));
          diffuseColor.rgb *= 1.0+0.32*nose;`}
          // Filter the masonry joints over their pixel footprint.
          vec2 q = vec2(across,${key === 'platform' ? 'gv*blockH' : 'wpW.y'});
          vec2 period = ${key === 'platform' ? 'vec2(1.06,0.32)' : 'vec2(1.52,1.64)'};
          vec2 gap = abs(mod(q+0.5*period,period)-0.5*period);
          vec2 fw = max(fwidth(q),vec2(0.0002));
          vec2 seam = clamp((0.0025+fw*0.5-gap)/fw,vec2(0.0),min(vec2(1.0),0.005/fw));
          diffuseColor.rgb *= 1.0-0.83*side*max(seam.x,seam.y);`}
          ${terrace ? `
          vec2 rim = min(vMapUv,1.0-vMapUv);
          vec2 bevel = smoothstep(vec2(0.0),max(fwidth(vMapUv),vec2(0.008)),rim);
          diffuseColor.rgb *= 1.0-0.23*side*(1.0-min(bevel.x,bevel.y));` : `
          // Broad horizontal slabs, shared by grey 台明 and marble 月台.
          vec2 slab = wpW.xz/vec2(1.12,0.84);
          slab.x += 0.5*mod(floor(slab.y),2.0);
          float slabTone = tpHash(dot(floor(slab),vec2(41.31,127.1)));
          float up = smoothstep(0.72,0.96,normalize(wnW).y);
          diffuseColor.rgb *= mix(1.0,0.86*(0.94+0.12*slabTone),up);
          vec2 pixel = max(fwidth(wpW.xz)/vec2(1.12,0.84),vec2(0.0001));
          vec2 joint = (1.0-smoothstep(vec2(0.006),0.008+pixel*0.75,abs(fract(slab+0.5)-0.5)))
            *min(vec2(1.0),sqrt(0.016/pixel));
          diffuseColor.rgb *= 1.0-0.77*up*max(joint.x,joint.y);`}
        }` : grime ? `{
          float gv = vMapUv.y, side = 1.0 - tpB.y;
          float hz = (wpW.x + wpW.z);
          float wallH = clamp(length(vec2(dFdx(wpW.y),dFdy(wpW.y))) /
            max(0.00001,length(vec2(dFdx(gv),dFdy(gv)))),0.1,12.0);
          float dampTop = .555+.21*(wtNoise(vec2(hz*1.27,.81))-.5)
            +.058*(wtNoise(vec2(hz*6.2,wpW.y*4.))-.5);
          float feather = mix(.08,.15,wtNoise(vec2(hz*2.4,2.7)));
          // Each plaster box starts directly on its own stone plinth, even on steps.
          float aboveBase = gv*wallH;
          float damp = 1.0-smoothstep(dampTop-.5*feather,dampTop+.5*feather,aboveBase);
          ${key === 'cw' ? 'plasterDamp = damp*side;' : 'diffuseColor.rgb *= mix(vec3(1.0),vec3(.76,.70,.62),damp*side);'}
          float len = 0.18+0.42*wtNoise(vec2(hz*8.0,1.6));
          float streak = smoothstep(0.34,0.83,wtNoise(vec2(hz*19.0,gv*3.0)));
          diffuseColor.rgb *= 1.0-side*(0.065+0.145*streak)*(1.0-smoothstep(0.01,len,(1.0-gv)*wallH));
          // 水渍: big soft blotches
          float blot = wtNoise(vec2(hz * 0.45, wpW.y * 0.6)) * 0.6 + wtNoise(vec2(hz * 1.4, wpW.y * 1.8)) * 0.4;
          diffuseColor.rgb *= 1.0 - smoothstep(0.5, 0.85, blot) * ${key === 'cw' ? '0.065' : '0.13'} * side;
        }` : ''}
        ${gateStrip ? `{
          // entrance.pave overlays pv with marble and stone at the foot of the six steps.
          vec2 delta = abs(wpW.xz-vec2(0.0,153.62))-vec2(2.24,1.02);
          vec2 wetFoot = footDamp(wpW.xz,length(max(delta,0.0)));
          if (wpW.z>=154.64 && abs(wpW.x)<=2.39 && wnW.y>0.95)
            surfaceK = dampTint(wetFoot,0.34);
        }` : ''}
        float tpRoughAdd = 0.0;
        ${joints ? `{ // 用米制砖格替代扫描图自带的宽缝。御路横排七块。
          float up = smoothstep(0.7,0.95,normalize(wnW).y);
          vec2 shade = texture2D(uCourtMap,wpW.xz/vec2(420.,360.)+0.5).rg;
          vec2 p = ${court ? 'vMapUv' : 'wpW.xz'};
          ${court ? `
          vec2 sizeM = uSlab==1 ? vec2(0.6,1.5) : uSlab==2 ? vec2(0.34,1.5) : vec2(0.64);` : deck ? 'vec2 sizeM = vec2(0.64);' : `
          // Shared pv survives batching. Bounds include the whole paved footprint.
          bool largeYard = all(lessThan(abs(p-vec2(98.0,70.0)),vec2(17.1,6.1))) || gateYard;
          vec2 sizeM = vec2(largeYard ? 0.64 : 0.48);`}
          vec2 cell = p/sizeM;
          ${court ? `if (uSlab==1) cell.x+=3.5;
          else if (uSlab==2) cell.x=(abs(p.x)-2.1)/0.34;` : ''}
          vec2 tileId = floor(cell);
          vec2 gap = abs(fract(cell+0.5)-0.5)*sizeM;
          // Only the gate yard and the terrace seen from the top stair need the grazing-angle boost.
          float forecourt = ${deck ? '1.0' : court ? '1.0-smoothstep(23.0,26.0,p.y)' : 'float(gateYard)'};
          vec2 footprint = vec2(length(vec2(dFdx(cell.x),dFdy(cell.x))),
                                length(vec2(dFdx(cell.y),dFdy(cell.y))));
          vec2 fw = max(mix(fwidth(p),footprint*sizeM,forecourt),vec2(0.0002));
          vec2 widthM = 0.00525+0.0045*vec2(wtHash(vec2(floor(cell.x+0.5),3.7)),
                                          wtHash(vec2(8.3,floor(cell.y+0.5))));
          // Integrate both dark shoulders separately from the pale grout.
          vec2 fade = 1.0-smoothstep(vec2(0.025),vec2(0.115),footprint);
          vec2 outer = 0.5*widthM+0.002;
          vec2 seam = fade*min(vec2(1.),2.*outer/fw)*(1.0-smoothstep(outer-0.5*fw,outer+0.5*fw,gap));
          vec2 grout = fade*clamp((0.5*(widthM+fw)-gap)/fw,vec2(0.0),min(vec2(1.0),widthM/fw));
          float jt = max(seam.x,seam.y)*up;
          float coreJ = max(grout.x,grout.y)*up;
          float resolved = 1.0-smoothstep(0.25,0.96,max(fw.x/sizeM.x,fw.y/sizeM.y));
          // Compensate for the shallow daylight response around mid-grey.
          float sampleK = 2.*wtHash(tileId)-1.;
          float slab = sampleK*(.20-.05*sampleK);
          float temp = 0.08*(wtHash(tileId+17.8)-0.5);
          vec3 tileTint = vec3(1.0+temp,1.0,1.0-temp)*(1.0+slab);
          // Linear albedo before illumination. The exposed outer deck is paler
          // than the inner paving leading to the hall (world z = -109.4).
          float baseK = ${court ? 'mix(.205,.254,smoothstep(14.,26.,p.y))' : deck ? 'mix(0.224,0.308,smoothstep(-103.0,-98.0,p.y))' : 'gateYard ? .236 : (largeYard ? .166 : .246)'};
          diffuseColor.rgb *= baseK*mix(vec3(0.98),tileTint,resolved);
          ${key === 'pv' ? `
          // pv uses world xz. 抱厦 local z=-0.30+0.60, rotated by pi at (98,76).
          // Foot z=74.0175. Three treads and cheeks start at the cap and reach z=72.98.
          float porchD = max(abs(p.x-98.0)-5.5825,abs(p.y-75.7)-1.6825);
          float stairD = max(abs(p.x-98.0)-1.19,abs(p.y-73.49)-0.51);
          float gateD = max(abs(p.x)-10.97,abs(p.y-148.0)-4.72);
          float gateSteps = max(abs(p.x)-2.24,abs(p.y-153.62)-1.02);
          float lionD = max(abs(abs(p.x)-5.25)-1.01,abs(p.y-155.42)-1.075);
          float distBase = min(min(porchD,stairD),min(lionD,min(gateD,gateSteps)));` : deck ? `
          // World z: hall ends at -109.4, the 530 mm coping ends at -108.9.
          float distBase = max(abs(p.x-10.0)-13.6,p.y+108.9);` : `
          // palaceCourt.strip stores unscaled local (x,z) metres relative to (10,-116).
          vec2 a = abs(p);
          float post = max(min(abs(a.x-2.05),abs(a.x-5.05)),abs(p.y-32.0))-0.58;
          float stepD = max(min(a.x,abs(a.x-11.0))-2.5,abs(p.y-21.44)-1.44);
          float baseD = max(a.x-17.0,abs(p.y-13.3)-6.7);
          float hallD = max(a.x-13.5825,a.y-6.5825);
          float distBase = min(hallD,min(stepD,baseD));`}
          // courtMap green is (1-r/4)^2/(1+r), about 0.58 at 40 cm.
          float fringe = wtNoise(wpW.xz*5.3)-0.5;
          vec2 footMask = footDamp(wpW.xz,distBase)*up;
          float wall = smoothstep(0.53,0.68,shade.g+0.07*fringe);
          ${court ? `// Keep the existing gateway base treatment on the approach.
          wall = max(wall,1.0-smoothstep(0.29,0.48,post+0.12*fringe));` : ''}
          ${key === 'pv' ? `if (largeYard) {
            footMask = max(footMask,up*vec2(wall,smoothstep(0.86,0.94,shade.g)));
          }` : ''}
          float contact = max(wall,footMask.x);
          float cover = smoothstep(0.28,0.65,roofY(wpW.xz)-wpW.y);
          vec2 dxRoof = vec2(0.30,0.0);
          float nearRoof = max(max(roofY(wpW.xz+dxRoof),roofY(wpW.xz-dxRoof)),
                               max(roofY(wpW.xz+dxRoof.yx),roofY(wpW.xz-dxRoof.yx)));
          float drip = smoothstep(0.28,0.65,nearRoof-wpW.y);
          float mz = 0.68*wtNoise(wpW.xz*0.32)+0.32*wtNoise(wpW.xz*1.43+4.0);

          float blotch = smoothstep(.43,.65,.58*wtNoise(wpW.xz*.22+3.7)
            +.42*wtNoise(wpW.xz*.46));
          // Continuous wetting crosses slab boundaries. Only a single selected corner can spall.
          vec2 corner = step(vec2(0.5),vec2(wtHash(tileId+3.9),wtHash(tileId-12.2)));
          vec2 toCorner = abs(fract(cell)-corner)*sizeM;
          float chip = step(0.925,wtHash(tileId+42.0))*(1.0-smoothstep(0.045,0.065+fw.x,
            toCorner.x+toCorner.y*(0.85+0.5*fringe)))*resolved;
          jt = max(jt,chip*up);
          float axis = 1.0-smoothstep(1.6,2.15,abs(wpW.x-10.0));
          axis *= 1.0-smoothstep(33.0,36.0,abs(wpW.z+99.0));
          diffuseColor.rgb *= (1.07-.32*blotch)*(1.0-0.34*drip*(1.0-cover))
            *(1.0+0.04*axis)*(1.0-0.055*shade.r);
          ${key === 'pv' ? `if (abs(p.x)<=3.01 && abs(p.y-76.0)<=13.01) diffuseColor.rgb*=0.91;` : ''}
          float shadeK = max(contact,max(cover,max(shade.r,shade.g)));
          float mossJ = jt*smoothstep(0.15,0.70,shadeK)*smoothstep(0.32,0.68,mz)
            * (0.6+0.4*wtNoise(wpW.xz*9.0));
          diffuseColor.rgb = mix(diffuseColor.rgb,mix(vec3(.043,.041,.037),vec3(.081,.077,.069),coreJ)*(1.0-0.38*uWet),jt);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.038,0.052,0.022),mossJ*0.78);
          pavingJoint = jt;
          float mossFoot = footMask.x*jt*smoothstep(0.26,0.72,wtNoise(wpW.xz*9.0));
          surfaceK = mix(vec3(1.0),vec3(0.65,0.70,0.64),contact);
          diffuseColor.rgb *= mix(vec3(1.0),vec3(0.75,1.08,0.56),mossFoot);
          diffuseColor.rgb *= mix(1.0,0.90,forecourt*(1.0-uWet));
          tpRoughAdd += mossJ * 0.15;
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
        vec4 tpO = ${joints || key === 'pf' ? 'vec4(0.97,0.88,0.0,1.0)' : 'tpSample(uTpOrm, tpB)'}; roughnessFactor = clamp(roughnessFactor * tpO.g + tpRoughAdd, 0.0, 1.0);
        ${key === 'cw' ? `float westWall = 0.;
        // Xiaoxiang front wall west of the opening, including the plaster return.
        #if NUM_DIR_LIGHTS > 0
          westWall = smoothstep(-73.1,-72.6,wpW.x)*(1.-smoothstep(-59.7,-59.55,wpW.x))
                *(1.-smoothstep(.32,.48,abs(wpW.z-73.)))*smoothstep(6.,9.,directionalLights[0].color.g);
        #endif
        roughnessFactor = mix(roughnessFactor,max(roughnessFactor,.93),westWall);` : ''}
        ${dressed ? 'roughnessFactor = 0.83 + 0.07 * tpO.g;' : ''}
        ${key === 'tread' ? 'roughnessFactor -= 0.24*tpB.y*(1.0-smoothstep(0.0,0.032,vMapUv.y*0.36));' : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        ${key === 'cw' ? 'reflectedLight.indirectSpecular *= 1.-.85*westWall;' : ''}
        reflectedLight.indirectDiffuse *= mix(1.0, tpO.r, 0.8);
        ${joints ? `// The narrow lamp image replaces most of the broad wet GGX lobe.
        reflectedLight.directSpecular *= wetSpec;` : ''}
        ${joints ? 'reflectedLight.indirectDiffuse *= 1.0 - 0.08 * texture2D(uCourtMap,wpW.xz/vec2(420.,360.)+0.5).g * tpB.y;' : ''}
        ${joints || gateStrip || key === 'pf' ? `
        reflectedLight.directDiffuse *= surfaceK;
        reflectedLight.indirectDiffuse *= surfaceK;
        reflectedLight.directSpecular *= surfaceK;
        reflectedLight.indirectSpecular *= surfaceK;` : ''}`)
      .replace('#include <normal_fragment_maps>', key === 'pf' ? `#include <normal_fragment_maps>
        {
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 rx = cross(dy,normal), ry = cross(normal,dx);
          float det = dot(dx,rx);
          vec3 grad = dFdx(pfRelief)*rx+dFdy(pfRelief)*ry;
          normal = normalize(normal-grad*sign(det)/max(abs(det),1e-8));
        }` : joints ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
        { vec3 p = wpW * uTpScale, N = normalize(wnW);
          vec3 tx = texture2D(uTpNor, p.zy).xyz * 2.0 - 1.0, ty = texture2D(uTpNor, p.xz).xyz * 2.0 - 1.0, tz = texture2D(uTpNor, p.xy).xyz * 2.0 - 1.0;
          vec3 wN = N + uTpNs * (vec3(0.0, tx.y, tx.x) * tpB.x + vec3(ty.x, 0.0, ty.y) * tpB.y + vec3(tz.x, tz.y, 0.0) * tpB.z);
          #ifndef USE_BUMPMAP
          normal = normalize((viewMatrix * vec4(normalize(wN), 0.0)).xyz);
          #ifdef DOUBLE_SIDED
            normal *= faceDirection;
          #endif
          #endif
        }`)
      .replace('#include <lights_fragment_begin>', WET_APPLY + '\n#include <lights_fragment_begin>');
    if (joints || cutStone) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
        if (uWet>0.0 && wnW.y>0.55) {
          ${joints ? 'outgoingLight *= 1.0-.25*pavingJoint*uWet;' : ''}
          float peak = max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
          float limit = 0.32+0.13*(1.0-exp(-max(peak-0.32,0.0)/0.13));
          outgoingLight *= mix(1.0,min(1.0,limit/max(peak,0.001)),uWet);
        }
        #include <opaque_fragment>`);
    }
    if (joints) shadeUnderRoof(sh);
  };
  mat.customProgramCacheKey = () => 'tpPBR' + id + (cutStone ? 'cut' : '') + (grime ? 'g' : '') + (edge ? 'e' : '') + (joints ? 'j' : '') + (stain || '') + desat + 's' + scanDesat + (court ? 'court' : key);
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
