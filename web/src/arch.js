import { buildStair } from './towerStairs.js';
// Procedural kit of Qing-style garden architecture. Every builder returns a THREE.Group
// whose local origin is the ground centre of the structure and whose front faces +z.
import * as THREE from 'three';
import * as T from './textures.js';
import { taihuRock } from './rocks.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { triplanarPBR, wettable, texSet } from './pbr.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });

// World-space (triplanar) texturing for boxes whose UVs would otherwise stretch (walls, platforms,
// masonry). grime: darken toward the bottom (splash) and add rain streaks below the coping, from uv.v.
export function worldMapped(mat, scale = 0.5, { grime = false } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTpScale = { value: scale };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTpW; varying vec3 vTpN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTpW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTpN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTpW; varying vec3 vTpN; uniform float uTpScale;\nfloat tpHash(float n){ return fract(sin(n) * 43758.5453); }')
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec3 tpB = pow(abs(normalize(vTpN)), vec3(4.0)); tpB /= (tpB.x + tpB.y + tpB.z);
          vec4 tpC = texture2D(map, vTpW.zy * uTpScale) * tpB.x + texture2D(map, vTpW.xz * uTpScale) * tpB.y + texture2D(map, vTpW.xy * uTpScale) * tpB.z;
          diffuseColor *= tpC;
        #endif
        ${grime ? `
        #ifdef USE_MAP
          float gv = vMapUv.y;
          float side = 1.0 - tpB.y;
          diffuseColor.rgb *= mix(1.0, mix(0.68, 1.0, smoothstep(0.0, 0.28, gv)) * vec3(1.0, 0.97, 0.9).r, side);
          float col = floor((vTpW.x + vTpW.z) * 7.0);
          float streak = step(0.72, tpHash(col)) * smoothstep(0.55, 0.98, gv) * (0.5 + 0.5 * tpHash(col + 3.1));
          diffuseColor.rgb *= 1.0 - streak * 0.22 * side;
        #endif` : ''}`);
  };
  mat.customProgramCacheKey = () => 'tp' + (grime ? 'g' : '') + scale;
  return mat;
}

// ---------------------------------------------------------------- weathering shaders
// Everything below works in world space (wpW / wnW), so a merged batch of a thousand beams still gets
// unique dirt. Scans: assets/CC0_SOURCES.md (arch/*).
const AW_VERT = (vs) => vs
  .replace('#include <common>', '#include <common>\nvarying vec3 wpW; varying vec3 wnW;')
  .replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec4 tw = vec4(transformed, 1.0); mat3 tm = mat3(modelMatrix);
      #ifdef USE_INSTANCING
        tw = instanceMatrix * tw; tm = tm * mat3(instanceMatrix);
      #endif
      wpW = (modelMatrix * tw).xyz; wnW = normalize(tm * objectNormal); }`);
const AW_GLSL = `
varying vec3 wpW; varying vec3 wnW;
float awH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float awN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(awH(i), awH(i+vec2(1,0)), f.x), mix(awH(i+vec2(0,1)), awH(i+vec2(1,1)), f.x), f.y); }
float awF(vec2 p){ return awN(p) * 0.5 + awN(p * 2.03 + 1.7) * 0.3 + awN(p * 4.1 + 3.1) * 0.2; }`;
// Inject GLSL snippets after the given chunks. parts: { common, map (after map_fragment), rough (after
// roughnessmap_fragment), normal (after normal_fragment_maps), emissive (after emissivemap_fragment), replaceMap }
function shade(mat, key, uniforms, parts) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = AW_VERT(sh.vertexShader);
    if (parts.uv) sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 silkUV;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nsilkUV=uv;');
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + AW_GLSL + (parts.common || ''));
    fs = parts.replaceMap ? fs.replace('#include <map_fragment>', parts.replaceMap) : fs.replace('#include <map_fragment>', '#include <map_fragment>\nfloat awRough = -1.0;\n' + (parts.map || ''));
    if (parts.replaceMap) fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\nfloat awRough = -1.0;\n' + (parts.map || ''));
    fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (awRough >= 0.0) roughnessFactor = awRough;\n' + (parts.rough || ''));
    if (parts.normal) fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + parts.normal);
    if (parts.emissive) fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + parts.emissive);
    sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'aw' + key;
  return mat;
}

// 屋面: no per-tile value blocks — value varies ±6 % in long strips down each tube row; the course
// overlaps come from the normal map / AO only. Moss and dust settle in the 板瓦 gullies following
// large world-space noise (more on north slopes and the flatter eave part), streaks run down the slope,
// lime bloom near the ridge. Wet: roughness floor 0.3 (WET_RMIN) and the course steps are flattened out
// of the normal so the sky sheen runs along the tube rows instead of forming a grid.
const roofScan = texSet('arch/grey_roof_tiles_02');
function tileWeather(mat, glaze = 0) {
  mat.defines = { ...(mat.defines || {}), WET_RMIN: '0.3' };
  return shade(mat, 'tile' + glaze, { uRoofScan: { value: roofScan.map }, uRoofScanO: { value: roofScan.orm } }, {
    common: 'uniform sampler2D uRoofScan, uRoofScanO; float awGully, awTube, awRingD;',
    map: `{
      vec2 tu = vMapUv * 4.0, tid = floor(tu);
      float cx = fract(tu.x) - 0.5;
      float tube = 1.0 - smoothstep(0.2, 0.27, abs(cx)), gully = 1.0 - tube;
      awGully = gully; awTube = tube;
      // 瓦节: each 筒瓦 (one course, ~25 cm) laps onto the next. The joints are re-drawn here per tube row
      // with a random offset (rows are laid independently), and the baked, row-aligned course step is
      // flattened in the normal below. A lime 捉节 bead and a shadow groove; every tile its own value.
      float rowO = awH(vec2(tid.x, 3.7));
      float cv = tu.y + rowO, cj = fract(cv);
      float tileId = floor(cv);
      float fw = fwidth(cv), near = 1.0 - smoothstep(0.05, 0.14, fw);   // fade out once a course is < ~10 px
      float groove = (1.0 - smoothstep(0.0, 0.06, cj)) * (0.6 + 0.4 * (1.0 - smoothstep(0.0, 0.02, cj))) * near;            // shadow under the lap
      float bead = smoothstep(0.06, 0.075, cj) * (1.0 - smoothstep(0.085, 0.11, cj)) * near;
      awRingD = (smoothstep(0.0, 0.04, cj) - smoothstep(0.05, 0.11, cj)) * near;
      vec2 tk = vec2(tid.x, tileId);
      float tv = awH(tk + 0.37);
      diffuseColor.rgb *= mix(vec3(1.0), (0.8 + 0.36 * tv) * mix(vec3(1.0), vec3(0.97, 1.0, 1.04), awH(tk + 5.1)), tube); // fired-clay batches
      diffuseColor.rgb *= 1.0 - tube * (groove * 0.6);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.24, 0.23), tube * bead * 0.2);
      // 板瓦 courses show between the tubes too: a faint value step per pan tile
      diffuseColor.rgb *= mix(1.0, 0.92 + 0.14 * awH(vec2(tid.x + 0.5, floor(tu.y * 1.0 + 0.5)) + 9.0), gully * near);
      // long, row-correlated value strips (±6 %) and a faint warm/cool drift between rows
      float strip = awN(vec2(tid.x * 1.37 + 3.0, tu.y * 0.11)) * 0.7 + awN(vec2(tid.x * 0.61, tu.y * 0.35 + 9.0)) * 0.3;
      diffuseColor.rgb *= (0.94 + 0.12 * strip) * mix(vec3(1.0), vec3(1.025, 1.0, 0.965), awN(vec2(tid.x * 0.23, tu.y * 0.05)));
      vec4 sc = texture2D(uRoofScan, wpW.xz * 0.35 + vec2(wpW.y * 0.17, 0.0));
      diffuseColor.rgb *= mix(1.0, clamp(dot(sc.rgb, vec3(0.33)) / 0.2, 0.75, 1.25), 0.22); /* linear scan, mean ~0.2 */
      // rain streaks: soft, long, follow the tube rows
      float streak = smoothstep(0.4, 0.8, awF(vec2(tu.x * 2.6, tu.y * 0.07 + awH(vec2(tid.x, 7.0)) * 13.0)));
      streak *= 0.6 + 0.4 * awF(wpW.xz * 0.3 + 3.0);
      diffuseColor.rgb *= 1.0 - streak * 0.3;
      // moss & dust: world-scale patches, north slopes and the flat eave part, mostly in the gullies
      float flatS = smoothstep(0.5, 0.9, wnW.y);
      float north = 0.72 + 0.28 * smoothstep(0.15, -0.5, wnW.z);
      float mN = awF(wpW.xz * 0.23 + 2.0) * 0.65 + awF(wpW.xz * 0.9 + 7.0) * 0.35;
      float moss = smoothstep(0.24, 0.52, mN * (0.65 + 0.5 * flatS) * north + 0.16 * flatS) * (gully * 0.95 + 0.3 * tube);
      moss *= 0.5 + 0.5 * awN(wpW.xz * 6.0);
      vec3 mossC = mix(vec3(0.05, 0.06, 0.035), vec3(0.09, 0.09, 0.05), awN(wpW.xz * 3.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, mossC, moss * ${(0.8 - glaze * 0.35).toFixed(2)});
      float dustN = awF(wpW.xz * 0.4 + 11.0);
      float dust = gully * smoothstep(0.3, 0.6, dustN * (0.75 + 0.45 * flatS)) * (0.5 + 0.5 * awN(vec2(tu.x * 3.0, tu.y * 0.6)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.15) * (0.85 + 0.3 * awN(wpW.xz * 7.0)), dust * 0.6); // wind-blown loess in the gullies
      float lich = tube * smoothstep(0.62, 0.8, awN(wpW.xz * 9.0 + 2.0) * 0.6 + awN(wpW.xz * 23.0) * 0.4) * (0.4 + 0.6 * north);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.033, 0.03), lich * 0.5);                                   // dark lichen spots on the tubes
      // large patches: sun-bleached areas and darker re-laid / damp areas (several metres across)
      float patchN = awF(wpW.xz * 0.12 + 31.0);
      diffuseColor.rgb *= 0.86 + 0.26 * patchN;
      float ridgeW = smoothstep(0.78, 0.45, wnW.y) * smoothstep(0.45, 0.8, awF(wpW.xz * 1.1 + 5.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.26, 0.25), ridgeW * 0.25 * tube);
      awRough = ${glaze ? 'mix(0.82, 0.38, tube * smoothstep(0.12, 0.0, abs(cx)) * (1.0 - moss))' : 'mix(0.92, 0.8, tube)'} * mix(0.94, 1.05, texture2D(uRoofScanO, wpW.xz * 0.35).g);
      awRough = clamp(awRough + moss * 0.08 + dust * 0.05, 0.0, 1.0);
    }`,
    normal: `
    #ifdef USE_NORMALMAP_TANGENTSPACE
    {
      vec3 mN2 = mapN;
      float wetK = clamp(uWet * 1.5, 0.0, 1.0);
      mN2.y *= mix(mix(1.0, 0.25, awTube), 0.12, wetK);                  // baked (row-aligned) course steps: off on the tubes, flat in the wet
      mN2.y += awTube * awRingD * 1.4 * (1.0 - 0.85 * wetK);             // staggered 瓦节 laps instead
      mN2.xy *= 1.0 - 0.55 * awGully * clamp(uWet, 0.0, 1.0); // water films fill the gullies
      normal = normalize(tbn * mN2);
    }
    #endif`,
  });
}

// 灰塑 ridges (正脊 / 垂脊 / 戗脊): lime-plastered, chalky grey with soot, lime runs and weathered tops.
function ridgeWeather(mat, tone = 0) {
  mat.defines = { ...(mat.defines || {}), WET_RMIN: '0.45' };
  return shade(mat, 'rg' + tone, {}, {
    map: `{
      float hz = wpW.x + wpW.z;
      float g1 = awF(vec2(hz * 1.3, wpW.y * 2.0)), g2 = awF(vec2(hz * 6.0, wpW.y * 9.0));
      diffuseColor.rgb *= 0.8 + 0.35 * g1;
      float lime = smoothstep(0.55, 0.8, awF(vec2(hz * 4.0, wpW.y * 0.8 + 3.0)));       // lime runs
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.335, 0.32), lime * 0.35);
      float soot = smoothstep(0.4, 0.75, g2) * 0.3;
      diffuseColor.rgb *= 1.0 - soot;
      float topF = smoothstep(0.6, 0.95, wnW.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.2, 0.19) * (0.8 + 0.4 * g2), topF * 0.6); // dusty top, no lacquer sheen
      awRough = clamp(0.88 + 0.1 * g2 + topF * 0.05, 0.0, 1.0);
    }`,
  });
}

// 油饰 (lacquered timber): low-saturation 朱/绿 over 地仗. Scanned peeling paint gives the wear mask,
// grain normal and roughness; columns (foot = 1) get a faded, mud-splashed, cracked base 0–0.6 m.
const woodScan = texSet('arch/wood_peeling_paint_weathered');
function lacquerWeather(mat, { foot = 0, paint = 1, key = '' } = {}) {
  return shade(mat, 'lq' + foot + paint, { uWd: { value: woodScan.map }, uWdN: { value: woodScan.normal } }, {
    common: `uniform sampler2D uWd, uWdN;
      vec3 awTpW(){ vec3 b = pow(abs(normalize(wnW)), vec3(4.0)); return b / (b.x + b.y + b.z); }`,
    map: `vec3 awTp = awTpW();
    {
      vec2 uX = vec2(wpW.y * 0.8, wpW.z * 1.6), uZ = vec2(wpW.y * 0.8, wpW.x * 1.6), uY = wpW.xz * 1.2;
      vec3 sd = texture2D(uWd, uX).rgb * awTp.x + texture2D(uWd, uY).rgb * awTp.y + texture2D(uWd, uZ).rgb * awTp.z;
      float sl = dot(sd, vec3(0.33));
      float gv = vMapUv.y;
      float foot = ${foot ? '1.0 - smoothstep(0.04, 0.17, gv)' : '0.0'};
      vec3 paint = diffuseColor.rgb;
      float pl = dot(paint, vec3(0.3, 0.55, 0.15));
      // sun- and splash-faded 地仗 at the foot: chalky, grey-brown, blotchy
      float fb = awF(vec2((wpW.x + wpW.z) * 5.0, wpW.y * 3.0));
      paint = mix(paint, mix(vec3(pl) * vec3(1.15, 1.0, 0.85), vec3(0.3, 0.27, 0.23), 0.6) * (0.8 + 0.4 * fb), clamp(foot * (0.7 + 0.5 * fb), 0.0, 0.85)); // 磨白: rubbed down to the chalky 地仗
      // the whole shaft: vertical runs of dirt and uneven fading
      paint *= 0.78 + 0.4 * awF(vec2((wpW.x + wpW.z) * 9.0, wpW.y * 0.35)) * (0.7 + 0.3 * awF(vec2(wpW.y * 1.5, (wpW.x + wpW.z) * 4.0)));
      float bare = smoothstep(mix(0.1, 0.045, foot), mix(0.14, 0.075, foot), sl) /* scan is linear: median 0.04 */ * ${paint ? '1.0' : '0.0'};
      vec3 woodc = vec3(0.13, 0.085, 0.05) * (0.6 + 4.0 * sd.r);
      diffuseColor.rgb = mix(paint, woodc, bare * 0.85);
      ${foot ? `float splash = 1.0 - smoothstep(0.0, 0.1, gv);
      float sp = awN(vec2(wpW.x + wpW.z, wpW.y) * vec2(35.0, 55.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.058, 0.045), splash * smoothstep(0.3, 0.6, sp + splash * 0.5) * 0.9);` : ''}
      float cr = abs(awF(vec2(wpW.y * 2.5, (wpW.x + wpW.z) * 7.0)) - 0.5);
      float crack = (1.0 - smoothstep(0.0, 0.014, cr)) * (0.3 + 0.7 * foot) * ${paint ? '1.0' : '0.4'};
      diffuseColor.rgb *= 1.0 - crack * 0.6;
      float top = awTp.y * step(0.0, wnW.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.16, 0.14), top * 0.55);
      awRough = clamp(mix(0.5, 0.78, awN(wpW.xz * 3.0 + wpW.y * 2.0)) + bare * 0.15 + foot * 0.12 + top * 0.15, 0.0, 1.0);
    }`,
    normal: `{
      vec3 tx = texture2D(uWdN, vec2(wpW.y * 0.8, wpW.z * 1.6)).xyz * 2.0 - 1.0;
      vec3 tz = texture2D(uWdN, vec2(wpW.y * 0.8, wpW.x * 1.6)).xyz * 2.0 - 1.0;
      vec3 nW = inverseTransformDirection(normal, viewMatrix);
      nW = normalize(nW + 0.55 * (vec3(0.0, tx.x, tx.y) * awTp.x + vec3(tz.y, tz.x, 0.0) * awTp.z));
      normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
    }`,
  });
}

// 彩画 / 斗拱 / 椽头: soot and dust at low frequency in world space, roughness that varies.
function paintWeather(mat, key = '') {
  return shade(mat, 'pt', {}, {
    map: `{
      float g1 = awF(wpW.xz * 0.6 + wpW.y * 0.9), g2 = awN(vec2(wpW.x + wpW.z, wpW.y) * 3.0);
      diffuseColor.rgb *= 0.72 + 0.4 * g1;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.05, 1.0, 0.92), 0.25 * g2);
      awRough = clamp(0.62 + 0.3 * g2, 0.0, 1.0);
    }`,
  });
}

// 门窗: alpha-cut 棂条 in front, 窗纸 4.5 cm behind. One plane: the paper is found by parallax along the
// view ray; the bars' flanks show at an angle and cast a soft shadow on the paper. At night only the
// paper glows — unevenly (warm centre, dark corners), per-bay random strength, ~1/3 of bays dark —
// so the bars read as black silhouettes.
const glowU = { value: 0 };
function latticeShade(mat, paper) {
  const pc = new THREE.Color(paper || '#efe6cf').multiply(new THREE.Color('#d8d0bc'));
  return shade(mat, 'lat', { uGlow: glowU, uPaper: { value: pc }, uGlowC: { value: new THREE.Color(0.75, 0.33, 0.1) } }, {
    common: 'uniform float uGlow; uniform vec3 uPaper, uGlowC;',
    replaceMap: `float lwPaper = 0.0; vec2 lwUvP = vMapUv;
    {
      vec4 L = texture2D(map, vMapUv);
      vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
      vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
      float det = s0.x * s1.y - s1.x * s0.y;
      vec2 duv = vec2(0.0);
      if (abs(det) > 1e-14) {
        vec3 Pu = (q0 * s1.y - q1 * s0.y) / det, Pv = (q1 * s0.x - q0 * s1.x) / det;
        vec3 Nn = normalize(cross(Pu, Pv)), V = normalize(vViewPosition);
        if (dot(Nn, V) < 0.0) Nn = -Nn;
        float nv = max(dot(Nn, V), 0.2);
        vec3 lat = -(V - Nn * nv) / nv;
        duv = vec2(dot(lat, Pu) / max(dot(Pu, Pu), 1e-6), dot(lat, Pv) / max(dot(Pv, Pv), 1e-6));
        duv = clamp(duv, vec2(-0.3), vec2(0.3));
      }
      // Up close the bars are a hard alpha cut; once the 棂条 shrink below a few pixels the mip's alpha
      // is bar coverage, so bars and paper are blended by it (otherwise dense 菱花 reads as a solid board).
      vec2 lts = vec2(textureSize(map, 0));
      float lpx = max(length(dFdx(vMapUv * lts)), length(dFdy(vMapUv * lts)));
      float lmin = smoothstep(1.2, 3.5, lpx);
      vec3 lBase = diffuseColor.rgb;
      float e = texture2D(map, vMapUv, 2.0).a;
      vec3 lBarRGB = mix(L.rgb, L.rgb / max(L.a, 0.08), lmin);               // un-premultiply the minified bars
      vec3 lBar = lBase * lBarRGB * mix(mix(0.5, 1.0, smoothstep(0.6, 0.97, e)), 0.85, lmin); // rounded, shadowed bar edges
      vec3 lPap; float lPapG = 0.0;
      vec4 sd = texture2D(map, vMapUv + duv * 0.02);
      if (sd.a > 0.5 && lmin < 0.5) lPap = lBase * sd.rgb * 0.4;              // flank of a 2 cm deep bar
      else {
        lwUvP = vMapUv + duv * 0.045;
        float shd = texture2D(map, lwUvP + vec2(0.004, 0.012), 3.0).a;
        float pn = 0.9 + 0.1 * awN(lwUvP * vec2(90.0, 160.0)) - 0.06 * awF(lwUvP * vec2(6.0, 9.0));
        lPap = lBase * uPaper * pn * (1.0 - mix(0.65, 0.3, lmin) * clamp(shd * 1.6, 0.0, 1.0));
        lPapG = 1.0 - clamp(shd * 1.2, 0.0, 0.8);
      }
      float lk = mix(step(0.5, L.a), clamp(L.a, 0.0, 1.0), lmin);
      diffuseColor.rgb = mix(lPap, lBar, lk);
      lwPaper = lPapG * (1.0 - lk);
    }`,
    map: 'awRough = lwPaper > 0.0 ? 0.9 : 0.6;',
    emissive: `if (uGlow > 0.0 && lwPaper > 0.0) {
      vec2 bay = floor(vec2(wpW.x * 0.93 + wpW.z * 1.07, wpW.y * 0.3) / 1.6); // roughly one or two leaves
      float on = step(0.34, awH(bay + 0.5));
      float inten = 0.3 + 0.8 * awH(bay + 3.1);
      vec2 c = (lwUvP - vec2(0.5, 0.6)) * vec2(1.6, 1.15);
      float fall = exp(-dot(c, c) * 7.0);
      float mottle = 0.75 + 0.5 * awF(lwUvP * vec2(5.0, 7.0) + bay);
      totalEmissiveRadiance += uGlowC * uGlow * on * inten * fall * mottle * lwPaper;
    }`,
  });
}

function gauzeShade(mat) {
  return shade(mat, 'gz', {}, {
    uv: true,
    common: 'varying vec2 silkUV; float transmissionMask;',
    map: `{
      float wv = awN(vec2(wpW.x + wpW.z, wpW.y) * 260.0) * 0.5 + awN(vec2(wpW.x - wpW.z, wpW.y) * 90.0) * 0.5; // silk weave / slubs
      diffuseColor.rgb *= 0.86 + 0.22 * wv;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.1, 0.9, 0.85), 0.1 * awF(wpW.xz * 3.0 + wpW.y * 2.0)); // sun-faded
      // The silk is brightest midway between ribs. A six-petal roundel on
      // each palace panel is inked dark enough to silhouette when backlit.
      vec2 p=vec2(fract(silkUV.x)-0.5, silkUV.y-0.5);
      float lightK=(1.0-0.58*pow(abs(p.y)*2.0,2.0))*(1.0-0.32*pow(2.0*abs(p.x),4.0));
      float foil=0.0;
      if(silkUV.x<7.0){
        p.y*=1.72;
        float r=length(p);
        float flower=0.18+0.045*cos(6.0*atan(p.y,p.x+1e-6));
        float line=min(abs(r-flower),min(abs(r-0.29),abs(r-0.062)));
        line=min(line,abs(max(abs(p.x)-0.38,abs(p.y)-0.76)));
        float aa=max(fwidth(r),0.004);
        foil=(1.0-smoothstep(0.007,0.01+aa,line))*(1.0-smoothstep(0.025,0.11,aa));
      }
      diffuseColor.rgb=mix(diffuseColor.rgb*(0.6+0.5*lightK),vec3(0.51,0.265,0.065),foil);
      transmissionMask=lightK*(1.0-0.74*foil);
      awRough = 0.93-0.41*foil;
    }`,
    emissive: `{
      float ndv = abs(dot(normalize(normal), normalize(vViewPosition)));
      float capF = 1.0 - 0.75 * pow(abs(normalize(wnW).y), 2.0);
      totalEmissiveRadiance *= 1.24 * transmissionMask * (0.12 + 0.88 * pow(ndv, 1.6)) * capF;
      // 红绢 by day: skylight through the thin silk keeps the face a clear red even in the eave shadow.
      // Uses the (night-dimmed) albedo, so it fades by itself when main.js darkens the lantern colour.
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.75, 0.7) * 0.22 * (0.35 + 0.65 * pow(ndv, 1.2)) * capF;
    }`,
  });
}
const tileF = T.tilePBR('#8c9198');
const lacquerRed = T.woodPBR('#8c323d', { lacquer: true }), lacquerGreen = T.woodPBR('#356663', { lacquer: true, seed: 8 });
const woodPlain = T.woodPBR('#5e4330', { seed: 11 }), woodDark = T.woodPBR('#4e3828', { seed: 12 });
const latticeFor = (pattern, frame, paper, skirt = true, w = 0.8, h = 2.4) => {
  const t = T.latticePattern(pattern, frame, paper, { skirt, w, h });
  const m = latticeShade(std({ map: t, side: THREE.DoubleSide, roughness: 0.75 }), t.userData.paper);
  m.userData.lat = [pattern, frame, paper];
  return m;
};
// A leaf's own lattice: same pattern and colours, drawn for the leaf's height/width (bucketed to 0.5)
// so the 棂条 are equal-width and square. 槛窗 leaves (skirt = false) sit on the 槛墙: all 格心, no 裙板.
const LEAF = new Map();
function leafOf(m, w, h, skirt = true) {
  const L = m?.userData?.lat; if (!L) return m;
  const qw = Math.max(0.4, Math.round(w * 5) / 5), qh = Math.max(0.4, Math.round(h * 2.5) / 2.5), key = m.uuid + qw + 'x' + qh + skirt;
  if (!LEAF.has(key)) { const x = latticeFor(L[0], L[1], L[2], skirt, qw, qh); x.name = (m.name || 'lattice') + (skirt ? 'Door' : 'Win') + qw + 'x' + qh; if (m.userData.wettable) wettable(x); LEAF.set(key, x); }
  return LEAF.get(key);
}
const doorFor = (frame, paper) => { const t = T.doorTexture(frame, paper); return latticeShade(std({ map: t, side: THREE.DoubleSide, roughness: 0.75 }), t.userData.paper); };
const painted = (t, o = {}, key = '') => paintWeather(std({ map: t, normalMap: T.reliefNormal(t, 2.5), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.75, ...o }), key);

export const MAT = {
  tile: tileWeather(std({ map: tileF.map, normalMap: tileF.normalMap, color: '#5f646a', side: THREE.DoubleSide, roughness: 0.85 })),
  tileGreen: tileWeather(std({ map: tileF.map, normalMap: tileF.normalMap, color: '#6d7f6c', side: THREE.DoubleSide, roughness: 0.6 }), 1),
  tileGold: tileWeather(std({ map: tileF.map, normalMap: tileF.normalMap, color: '#9c8656', side: THREE.DoubleSide, roughness: 0.55, metalness: 0.05 }), 1),
  thatch: std({ color: '#c1b59d', roughness: 1, map: T.thatchTexture(), side: THREE.DoubleSide }),
  ridge: ridgeWeather(std({ color: '#74777a', roughness: 0.9 })),            // 灰塑 ridge body
  eaveTile: ridgeWeather(std({ color: '#4e5256', roughness: 0.88 }), 2),     // 檐口 筒瓦/勾头/滴水 (fired clay)
  eaveTileGreen: std({ color: '#4d6552', roughness: 0.55 }),
  column: lacquerWeather(std({ ...lacquerRed, roughness: 0.6 }), { foot: 1 }),
  columnPlain: lacquerWeather(std({ ...woodPlain, roughness: 0.8 }), { foot: 1, paint: 0 }), // 并无朱粉涂饰
  columnGreen: lacquerWeather(std({ ...lacquerGreen, roughness: 0.6 }), { foot: 1 }),
  beam: painted(T.beamTexture(), {}, 'b'),
  beamPlain: lacquerWeather(std({ ...woodDark }), { paint: 0, key: 'bp' }),
  lattice: latticeFor('bubujin', '#7e2c34'),
  latticeGreen: latticeFor('binglie', '#2f5a58', '#f1ecd9'), // 潇湘馆: 冰裂纹
  wall: triplanarPBR(std({}), 'painted_plaster_wall', { scale: 0.3, tint: '#f7f4ec', grime: true, rough: 1.0, stain: 'arch/worn_mossy_plasterwall' }),
  wallMud: worldMapped(std({ map: T.stoneTexture('#a88d5e', 25, 0.2), roughness: 1 }), 0.4, { grime: true }),
  brick: triplanarPBR(std({}), 'brick_wall_08', { scale: 0.45, tint: '#c3c6c9', key: 'b' }),
  tiger: triplanarPBR(std({}), 'arch/stone_wall', { scale: 0.42, tint: '#b2aca2', desat: 0.6, rough: 1.0, key: 't' }), // 虎皮石: 乱石砌 rubble, grey-brown
  stone: triplanarPBR(std({}), 'concrete_floor_worn_001', { scale: 0.4, tint: '#cbc5b6', grime: true, edge: true }),
  marble: triplanarPBR(std({}), 'large_grey_tiles', { scale: 0.4, tint: '#dcd5c3', grime: true, rough: 0.9, desat: 0.2, edge: true, key: 'm' }), // 汉白玉 slabs with joints, 灰黄包浆
  wood: lacquerWeather(std({ ...woodPlain }), { paint: 0, key: 'w' }),
  redRail: lacquerWeather(std({ ...lacquerRed, roughness: 0.6 }), { key: 'r' }),
  bamboo: std({ color: '#8a9a50' }),
  gold: std({ color: '#8c7444', metalness: 0.25, roughness: 0.6 }),
  dark: std({ color: '#2a2622' }),
  eave: painted(T.eaveTexture2('#6c7279'), { roughness: 0.8 }, 'e'),
  eaveGreen: painted(T.eaveTexture2('#5a6a5a'), { roughness: 0.7 }, 'e'),
  soffit: painted(T.soffitTexture(), { side: THREE.DoubleSide }, 's'),
  door: doorFor('#7e2c34'),
  doorGreen: doorFor('#2f5a58', '#f1ecd9'),
  hangLattice: std({ map: T.hangingLatticeTexture('#7e2c34'), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }),
  hangLatticeGreen: std({ map: T.hangingLatticeTexture('#2f5a58'), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }),
  beamRich: painted(T.richBeamTexture(), {}, 'r'),
  beamHexi: painted(T.beamPaint('hexi'), { roughness: 0.65 }, 'h'),
  dianban: lacquerWeather(std({ ...lacquerRed }), { key: 'd' }),            // 垫板
  dougong: painted(T.dougongTexture('#3e5c88'), {}, 'd'),
  dougongTop: painted(T.dougongTexture('#3a7468', 52), {}, 'd'),
  kanqiang: triplanarPBR(std({}), 'brick_wall_08', { scale: 0.55, tint: '#bfc2c5', key: 'k' }), // 槛墙: grey brick (86 版)
  paving: triplanarPBR(std({}), 'large_grey_tiles', { scale: 0.42, tint: '#d8d8d4', joints: true, key: 'pv' }),
  pebble: triplanarPBR(std({}), 'multicolored_pebble_floor', { scale: 0.7 }),
  ridgeDark: ridgeWeather(std({ color: '#3b3e41', roughness: 0.9 }), 1),  // 吻兽 / 当沟 / 脊帽: dark grey 灰塑, matte
  latticePlain: latticeFor('bubujin', '#5e4330'),
  doorPlain: doorFor('#5e4330', '#efe6cf'),
  hangLatticePlain: std({ map: T.hangingLatticeTexture('#5e4330'), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }),
  // 纱灯: silk gauze over a bamboo frame. Matte, dull dark red by day; lit, it glows from inside —
  // brightest where you look through the gauze face-on, darker toward the silhouette and the caps. By day the
  // red silk lets some skylight through (gauzeShade), so it never goes muddy brown under the eave.
  // main.js still drives MAT.lantern.emissiveIntensity (night / rain / 元宵).
  lantern: gauzeShade(std({ color: '#93302a', emissive: '#ff5a26', emissiveIntensity: 0.0, roughness: 0.93 })),
  lanternRib: std({ color: '#3a2a1c', roughness: 0.7 }),         // 竹骨 / 木圈
  lanternTassel: std({ color: '#5a1c16', roughness: 0.85 }),     // 流苏
  lanternGold: std({ color: '#c9a04a', metalness: 0.5, roughness: 0.4 }),
  shanhua: painted(T.shanhuaTexture(), { roughness: 0.75 }, 'sh'),
  bofeng: lacquerWeather(std({ ...lacquerRed, roughness: 0.6 }), { key: 'bf' }),   // 博缝板
  floor: triplanarPBR(std({}), 'large_grey_tiles', { scale: 0.55, tint: '#a8a7a2', rough: 0.8, key: 'f' }), // interior 方砖
  frameRed: lacquerWeather(std({ ...lacquerRed, roughness: 0.6 }), { key: 'fr' }),
  frameGreen: lacquerWeather(std({ ...lacquerGreen, roughness: 0.6 }), { key: 'fg' }),
  frameWood: lacquerWeather(std({ ...woodPlain }), { paint: 0, key: 'fw' }),
  doorStud: std({ color: '#8c7444', metalness: 0.4, roughness: 0.5 }),
};
for (const [k, m] of Object.entries(MAT)) if (m && m.isMaterial) m.name = k;
// 冷白粉墙 (#dcdbe0 lit): the plaster scan is warm grey (linear mean ≈ 0.4), so it is mostly desaturated and
// lifted to a lime-wash albedo of ≈ 0.6 with a faint blue cast; 返潮 and 雨痕 come from grime.
MAT.wall = triplanarPBR(std({}), 'painted_plaster_wall', { scale: 0.3, grime: true, rough: 1.0, scanDesat: 0.9, stain: 'arch/worn_mossy_plasterwall', key: 'cw' });
MAT.wall.color.setRGB(1.36, 1.44, 1.76); MAT.wall.name = 'wall';
// Lattice families by name for hall({ lattice }) — 步步锦, 灯笼框, 冰裂纹, 龟背锦, 万字.
const LATTICE = {};
export function latticeMat(pattern = 'bubujin', tone = 'red') { return latticeMat_(pattern, tone); }
function latticeMat_(pattern = 'bubujin', tone = 'red') {
  const key = pattern + tone;
  const frames = { red: ['#7e2c34', '#efe6cf'], green: ['#2f5a58', '#f1ecd9'], plain: ['#5e4330', '#efe6cf'], white: ['#7f7a70', '#f3efe4'] };
  return (LATTICE[key] ||= wettable(latticeFor(pattern, ...(frames[tone] || frames.red))));
}
const PAINT = { hexi: () => MAT.beamHexi, su: () => MAT.beamRich, xuanzi: () => MAT.beam, plain: () => MAT.beamPlain };
MAT.louchuang = [0, 1, 2, 3].map((k) => std({ map: T.louchuangTexture(k) }));
// rain: everything outdoors darkens and turns glossy (triplanar sets already handle it)
for (const m of Object.values(MAT).flat()) if (m.isMeshStandardMaterial && !m.userData.tp && !m.emissive?.getHex()) wettable(m);
// Paper windows and door panes glow warm from the lamps inside at night (window paper lets lamplight through).
// k: 0 off … ~0.5 lamplit night. Only the paper layer glows; see latticeShade.
export function setWindowGlow(k) { glowU.value = k; }
// Lanterns light up at night / 元宵: main.js changes MAT.lantern.emissiveIntensity.
export const lanternSpots = []; // filled from mesh.userData.lantern after placement

const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const RIDGE_CAP = new THREE.CylinderGeometry(0.24, 0.24, 1, 10, 1, true, 0, Math.PI).rotateZ(Math.PI / 2); // unit length along x, top half
// Stone blocks with a small rounded arris (~3.5 cm): catches a highlight line and the edge-wear shader.
const RB = new Map();
const rbox = (w, h, d, m, r = 0.035) => {
  if (!m?.userData?.tp) return box(w, h, d, m);
  const k = [w, h, d, r].map((v) => v.toFixed(3)).join(',');
  if (!RB.has(k)) RB.set(k, new RoundedBoxGeometry(w, h, d, 1, Math.min(r, h / 2 - 0.001, w / 2 - 0.001, d / 2 - 0.001)));
  return new THREE.Mesh(RB.get(k), m);
};
const cyl = (r, h, m, seg = 10) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
// Repeat a beam painting once per bay along the beam's long axis (u of the box's long faces).
function perBay(mesh, n) {
  if (n <= 1 || !mesh.material.map) return mesh;
  const uv = mesh.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * n);
  mesh.material.map.wrapS = THREE.RepeatWrapping; mesh.material.map.needsUpdate = true;
  return mesh;
}
function at(mesh, x, y, z, ry = 0) { mesh.position.set(x, y, z); mesh.rotation.y = ry; return mesh; }

// ---------------------------------------------------------------- roofs
// Height-field roof over a w×d footprint (eave overhang included). Concave Chinese
// profile y = H·s^p (gentle at eaves, steep near ridge) plus 翼角 corner lift.
export function roofGeometry(w, d, H, type = 'xieshan', opts = {}) {
  const a = w / 2, b = d / 2;
  const p = opts.p ?? (type === 'thatch' ? 1.15 : 1.7);
  const lift = opts.lift ?? (type === 'thatch' || type === 'yingshan' ? 0 : Math.min(1.2, b * 0.18));
  const nx = Math.max(12, Math.round(w * 2)), nz = Math.max(12, Math.round(d * 2.4));
  const pos = [], uv = [], idx = [];
  const sides = opts.sides || 4; // for cuanjian
  const sAt = (x, z) => {
    const sz = (b - Math.abs(z)) / b;
    if (type === 'wudian') return Math.min((a - Math.abs(x)) / b, sz);
    if (type === 'xieshan') {
      const inner = a - 0.55 * b;
      if (Math.abs(x) < inner) return sz;
      return Math.min(sz, (a - Math.abs(x)) / b);
    }
    if (type === 'cuanjian') {
      const r = Math.hypot(x, z), ang = Math.atan2(z, x);
      const sector = (Math.PI * 2) / sides;
      const local = ((ang + Math.PI * 2 + sector / 2) % sector) - sector / 2;
      return 1 - (r * Math.cos(local)) / a;
    }
    return sz; // yingshan / juanpeng / thatch
  };
  const yAt = (x, z) => {
    let s = Math.max(0, Math.min(1, sAt(x, z)));
    let y;
    if (type === 'juanpeng') y = H * (s < 0.85 ? Math.pow(s / 0.85, p) * 0.94 : 0.94 + 0.06 * Math.sin(((s - 0.85) / 0.15) * Math.PI / 2));
    else y = H * Math.pow(s, p);
    if (lift) {
      let corner;
      if (type === 'cuanjian') {
        const ang = Math.atan2(z, x), sector = (Math.PI * 2) / sides;
        const local = ((ang + Math.PI * 2) % sector) / sector;
        // 角梁在半个扇区处。以边心为最低点，让雨水沿瓦沟向下排。
        corner = Math.pow(Math.sin(local * Math.PI), 6);
      } else if (type === 'yingshan' || type === 'juanpeng' || type === 'thatch') corner = 0;
      else corner = Math.pow(Math.abs(x) / a, 10) * Math.pow(Math.abs(z) / b, 6);
      y += lift * corner * Math.pow(1 - s, 3);
    }
    return y;
  };
  if (type === 'cuanjian') {
    // polar grid
    const nr = 14, na = sides * 8;
    for (let i = 0; i <= nr; i++) {
      for (let j = 0; j <= na; j++) {
        const ang = (j / na) * Math.PI * 2 + Math.PI / sides;
        const sector = (Math.PI * 2) / sides;
        const local = ((ang + Math.PI * 2 + sector / 2) % sector) - sector / 2;
        const R = (a / Math.cos(local)) * (1 - i / nr);
        const x = Math.cos(ang) * R, z = Math.sin(ang) * R;
        pos.push(x, yAt(x, z), z);
        uv.push(j / 2, i / 2);
      }
    }
    for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) {
      const k = i * (na + 1) + j;
      idx.push(k, k + na + 1, k + 1, k + 1, k + na + 1, k + na + 2);
    }
  } else {
    for (let i = 0; i <= nz; i++) {
      for (let j = 0; j <= nx; j++) {
        const x = -a + (j / nx) * w, z = -b + (i / nz) * d;
        // laid by hand: the tile courses sag and swell by a centimetre or two (not at the eave line)
        const edge = Math.min(1, (a - Math.abs(x)) / 0.6, (b - Math.abs(z)) / 0.6);
        const jit = type === 'thatch' ? 0 : 0.014 * edge * (Math.sin(x * 2.3 + z * 0.7) * Math.sin(z * 1.9 - x * 0.4) + 0.5 * Math.sin(x * 5.7 + 1.3) * Math.sin(z * 3.1));
        pos.push(x, yAt(x, z) + jit, z);
        uv.push(x / 1.1, z / 1.0);
      }
    }
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
      const k = i * (nx + 1) + j;
      idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.yAt = yAt;
  return g;
}

// Full roof assembly: surface + ridge + gable infill.
export function roof(w, d, H, type, mat = MAT.tile, opts = {}) {
  const grp = new THREE.Group();
  const geo = roofGeometry(w, d, H, type, opts);
  const m = new THREE.Mesh(geo, mat);
  grp.add(m);
  const yAt = geo.userData.yAt;
  const a = w / 2, b = d / 2;
  if (type === 'thatch') {
    // Overlapping reed courses. Close the cut edges against a darker underside.
    const under = geo.clone().translate(0, -0.22, 0);
    grp.add(new THREE.Mesh(under, MAT.soffit));
    for (const side of [-1, 1]) {
      const rows = Math.ceil(b / 0.58);
      for (let i = 0; i < rows; i++) {
        const z0 = b * i / rows, z1 = b * (i + 1) / rows;
        const y0 = yAt(0, z0), y1 = yAt(0, z1);
        const layer = box(w, 0.23, Math.hypot(z1 - z0, y1 - y0) + 0.12, mat);
        layer.rotation.x = side * Math.atan2(y0 - y1, z1 - z0);
        layer.position.set(0, (y0 + y1) / 2 - 0.09, side * (z0 + z1) / 2);
        grp.add(layer);
      }
      const count = Math.ceil(w / 0.13);
      for (let i = 0; i < count; i++) {
        const x = (i + 0.5) * w / count - a;
        const bundle = box(w / count, 0.25, 0.38 + 0.09 * Math.sin(i * 38.7), mat);
        bundle.rotation.x = side * Math.atan2(yAt(x, b - 0.4), 0.4);
        bundle.position.set(x, -0.055 + 0.025 * Math.cos(i * 13), side * (b - 0.09));
        grp.add(bundle);
      }
    }
    const ridge = cyl(0.19, w + 0.18, mat, 10);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.y = H;
    grp.add(ridge);
  }
  const detail = opts.detail ?? (w > 3 && type !== 'thatch');
  if (detail) {
    // rafters seen from below
    const under = new THREE.Mesh(geo.clone().translate(0, -0.17, 0), MAT.soffit);
    grp.add(under);
    // eave fascia with 瓦当/滴水
    grp.add(new THREE.Mesh(fasciaGeometry(w, d, type, yAt, opts.sides || 4), mat === MAT.tileGreen ? MAT.eaveGreen : MAT.eave));
    // real 筒瓦 tubes with 勾头 ends along the eaves (silhouette scallop)
    const et = opts.eaveTiles === false ? null : eaveTiles(w, d, type, yAt, opts.sides || 4);
    if (et) grp.add(new THREE.Mesh(et, mat === MAT.tileGreen ? MAT.eaveTileGreen : MAT.eaveTile));
  }
  if (detail && type === 'xieshan') grp.add(gable(a, b, H, yAt));
  if (type === 'xieshan' || type === 'yingshan' || type === 'wudian') {
    const rl = type === 'wudian' ? Math.max(0.5, w - d) : type === 'xieshan' ? w - 1.1 * (d / 2) : w;
    const rh = Math.min(0.6, 0.25 + d * 0.02);
    grp.add(at(box(rl, rh, 0.42, MAT.ridge), 0, H + rh / 2 - 0.05, 0));
    grp.add(at(new THREE.Mesh(RIDGE_CAP.clone().scale(rl, 1, 1), MAT.ridgeDark), 0, H + rh - 0.1, 0)); // rounded 脊帽 (筒瓦 cap), not a flat glossy strip
    grp.add(at(box(rl, 0.06, 0.46, MAT.ridgeDark), 0, H + rh * 0.35, 0)); // 当沟 band
    for (const sx of [-1, 1]) grp.add(wen(rh * 2.4, sx, sx * rl / 2, H - 0.05));
  }
  if (detail && (type === 'xieshan' || type === 'wudian')) {
    const inner = type === 'xieshan' ? a - 0.55 * b : Math.max(0.25, a - b);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      // 戗脊 / 垂脊 following the hip line |z| = b - a + |x| down to the corner
      const x0 = type === 'xieshan' ? inner : inner, z0 = type === 'xieshan' ? 0.45 * b : 0;
      grp.add(ridgeTube((t) => { const x = x0 + (a * 0.97 - x0) * t, z = z0 + (b * 0.97 - z0) * t; return [sx * x, yAt(sx * x, sz * z), sz * z]; }, 0.11));
      if (type === 'xieshan') grp.add(ridgeTube((t) => { const z = 0.45 * b * t; return [sx * inner, yAt(sx * inner * 0.999, sz * z) + 0.0, sz * z]; }, 0.1));
      // 走兽 on the lower end of the hip
      const nBeast = w > 14 ? 5 : 3, ang = Math.atan2(sz * (b - z0), sx * (a - x0));
      for (let k = 0; k <= nBeast; k++) {
        const t = 0.66 + k * (0.26 / nBeast), x = x0 + (a * 0.97 - x0) * t, z = z0 + (b * 0.97 - z0) * t;
        const bst = new THREE.Mesh(k === nBeast ? XIANREN_GEO : BEAST_GEO, MAT.ridgeDark);
        bst.position.set(sx * x, yAt(sx * x, sz * z) + 0.16, sz * z); bst.rotation.y = -ang;
        grp.add(bst);
      }
      // 垂兽 at the upper end of the hip
      const tx = x0 + (a * 0.97 - x0) * 0.5, tz = z0 + (b * 0.97 - z0) * 0.5;
      const cs = new THREE.Mesh(BEAST_GEO, MAT.ridgeDark); cs.scale.setScalar(1.7);
      cs.position.set(sx * tx, yAt(sx * tx, sz * tz) + 0.2, sz * tz); cs.rotation.y = -ang; grp.add(cs);
    }
  }
  if (detail && type === 'cuanjian') {
    const sides = opts.sides || 4, sector = (Math.PI * 2) / sides;
    for (let k = 0; k < sides; k++) {
      const ang = (k + 0.5) * sector, R = (a / Math.cos(sector / 2)) * 0.97;
      grp.add(ridgeTube((t) => { const x = Math.cos(ang) * R * t, z = Math.sin(ang) * R * t; return [x, yAt(x, z), z]; }, 0.09));
    }
  }
  if (type === 'cuanjian') {
    // 攒尖各脊汇入瓦座，座上收颈，承鎏金宝珠。
    const seat = new THREE.LatheGeometry([[0.37, -0.32], [0.27, -0.10], [0.30, -0.05],
      [0.30, 0], [0.18, 0.05], [0.14, 0.11], [0.21, 0.16], [0.21, 0.20], [0, 0.20]]
      .map(([r, y]) => new THREE.Vector2(r, y)), 16);
    grp.add(at(new THREE.Mesh(seat, MAT.ridgeDark), 0, H, 0));
    grp.add(at(cyl(0.24, 0.045, MAT.gold, 16), 0, H + 0.21, 0));
    const pearl = new THREE.LatheGeometry([[0.14, 0.22], [0.20, 0.30], [0.215, 0.395],
      [0.19, 0.475], [0.11, 0.54], [0.04, 0.61], [0, 0.715]]
      .map(([r, y]) => new THREE.Vector2(r, y)), 16);
    grp.add(at(new THREE.Mesh(pearl, MAT.gold), 0, H, 0));
  }
  if (type === 'yingshan' || type === 'juanpeng' || type === 'thatch') {
    // gable walls under the roof ends
    const shape = new THREE.Shape();
    const b = d / 2 - (opts.overhang ?? 0.9);
    const yAt = geo.userData.yAt;
    shape.moveTo(-b, 0);
    for (let i = 0; i <= 16; i++) { const z = -b + (i / 16) * 2 * b; shape.lineTo(z, yAt(0, z) - 0.05); }
    shape.lineTo(b, 0);
    const sg = new THREE.ShapeGeometry(shape);
    for (const sx of [-1, 1]) {
      const gw = new THREE.Mesh(sg, opts.gableMat || (type === 'thatch' ? MAT.wallMud : MAT.wall));
      gw.rotation.y = Math.PI / 2;
      gw.position.x = sx * (w / 2 - (opts.overhang ?? 0.9) + 0.05);
      gw.material.side = THREE.DoubleSide;
      grp.add(gw);
    }
  }
  return grp;
}

// Vertical ribbon along the eave line, textured with tile ends.
function fasciaGeometry(w, d, type, yAt, sides) {
  const a = w / 2, b = d / 2, pts = [];
  if (type === 'cuanjian') {
    const sector = (Math.PI * 2) / sides;
    for (let i = 0; i <= sides * 8; i++) {
      const ang = (i / (sides * 8)) * Math.PI * 2 + Math.PI / sides;
      const local = ((ang + Math.PI * 2 + sector / 2) % sector) - sector / 2;
      const R = a / Math.cos(local);
      pts.push([Math.cos(ang) * R, Math.sin(ang) * R]);
    }
  } else {
    const n = 24;
    const edge = (x0, z0, x1, z1) => { for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * (i / n), z0 + (z1 - z0) * (i / n)]); };
    edge(-a, b, a, b); edge(a, b, a, -b); edge(a, -b, -a, -b); edge(-a, -b, -a, b); pts.push([-a, b]);
  }
  if (type === 'cuanjian') pts.reverse(); // match the outward winding of the rectangular fascia
  const pos = [], uv = [], idx = [];
  let u = 0;
  pts.forEach(([x, z], i) => {
    const y = yAt(x * 0.999, z * 0.999);
    if (i) u += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    pos.push(x, y + 0.05, z, x, y - 0.42, z);
    uv.push(u / 2.2, 1, u / 2.2, 0);
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function ridgeTube(f, r) {
  const pts = []; for (let i = 0; i <= 10; i++) { const [x, y, z] = f(i / 10); pts.push(new THREE.Vector3(x, y + r * 0.6, z)); }
  // upturned tip (仙人走兽 end) at the eave
  const last = pts[pts.length - 1], prev = pts[pts.length - 2];
  pts.push(last.clone().add(last.clone().sub(prev).setY(0).multiplyScalar(0.6)).add(new THREE.Vector3(0, 0.35, 0)));
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, r, 5), MAT.ridge);
}

// 正吻: ridge-end dragon head swallowing the ridge — open jaw at the bottom, curled tail and 剑把 on top.
const WEN_GEO = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.lineTo(0.55, 0); sh.lineTo(0.6, 0.12); sh.lineTo(0.35, 0.18); sh.lineTo(0.62, 0.32); // open jaw facing the ridge
  sh.quadraticCurveTo(0.7, 0.62, 0.45, 0.78); sh.lineTo(0.5, 0.95); sh.quadraticCurveTo(0.1, 1.05, -0.05, 0.86); // head and curled tail
  sh.quadraticCurveTo(-0.28, 0.72, -0.18, 0.5); sh.quadraticCurveTo(-0.05, 0.62, 0.02, 0.5); sh.lineTo(0, 0);
  const eye = new THREE.Path(); eye.absarc(0.4, 0.55, 0.05, 0, Math.PI * 2, true); sh.holes.push(eye);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false, curveSegments: 3 });
  g.translate(0, 0, -0.15);
  return g;
})();
function wen(h, sx, x, y) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(WEN_GEO, MAT.ridgeDark);
  m.scale.set(-sx * h, h, 1); // jaw faces the ridge centre
  g.add(m);
  g.add(at(cyl(0.035, h * 0.35, MAT.ridgeDark, 5), -sx * h * 0.05, h * 1.08, 0)); // 剑把
  g.position.set(x, y, 0);
  return g;
}
// 走兽 (seated beast) and 仙人 (rider) silhouettes for the hip ridge ends.
const BEAST_GEO = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(-0.1, 0); sh.lineTo(0.12, 0); sh.lineTo(0.12, 0.08); sh.quadraticCurveTo(0.14, 0.2, 0.08, 0.24); sh.lineTo(0.13, 0.3);
  sh.lineTo(0.03, 0.31); sh.quadraticCurveTo(-0.02, 0.2, -0.08, 0.16); sh.quadraticCurveTo(-0.14, 0.1, -0.1, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: false, curveSegments: 3 }); g.translate(0, 0, -0.045); g.rotateY(Math.PI / 2);
  return g;
})();
const XIANREN_GEO = (() => {
  const g = mergeGeometries([new THREE.CylinderGeometry(0.05, 0.08, 0.28, 6).translate(0, 0.14, 0), new THREE.SphereGeometry(0.05, 6, 4).translate(0, 0.32, 0),
    new THREE.BoxGeometry(0.22, 0.08, 0.1).translate(0.03, 0.04, 0)].map((x) => x.toNonIndexed()));
  return g;
})();

// 檐口 tiles along every eave edge (merged per roof): a half-round 筒瓦 ending in a round 勾头 (瓦当)
// with a thick rim, and between each pair of tubes a pointed 滴水 hanging from the 板瓦 gully.
// One template ≈ 60 triangles.
const EAVE_TILE_GEO = (() => {
  const len = 0.85, r = 0.078;
  // built along +y (later turned so +y → +z, the eave end); half tube open underneath
  const tube = new THREE.CylinderGeometry(r, r, len, 8, 1, true, Math.PI / 2, Math.PI).toNonIndexed();
  const rim = new THREE.CylinderGeometry(r * 1.12, r * 1.12, 0.035, 10, 1, true).translate(0, len / 2 + 0.0175, 0).toNonIndexed();
  const face = new THREE.CircleGeometry(r * 1.12, 10).rotateX(-Math.PI / 2).translate(0, len / 2 + 0.035, 0).toNonIndexed();
  const boss = new THREE.CircleGeometry(r * 0.55, 8).rotateX(-Math.PI / 2).translate(0, len / 2 + 0.045, 0).toNonIndexed(); // raised centre
  const t = mergeGeometries([tube, rim, face, boss]);
  t.rotateX(Math.PI / 2); // +y → +z ; the open side of the half tube now faces down (-y)
  t.translate(0, -0.045, 0); // bedded: the tube's centre line sits just above the roof skin
  // 滴水: pointed drip plate between this tube and the next (+x side), hanging below the eave line
  const sh = new THREE.Shape();
  sh.moveTo(-0.1, 0); sh.lineTo(0.1, 0); sh.lineTo(0.1, -0.035);
  sh.quadraticCurveTo(0.06, -0.06, 0.0, -0.125); sh.quadraticCurveTo(-0.06, -0.06, -0.1, -0.035); sh.closePath();
  const drip = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: false, curveSegments: 2 });
  drip.rotateX(-0.35); // leans out a little
  drip.translate(0.1375, -0.02, len / 2 - 0.005);
  const g = mergeGeometries([t, drip.index ? drip.toNonIndexed() : drip]);
  return g;
})();
function eaveTiles(w, d, type, yAt, sides) {
  if (type === 'thatch') return null;
  const a = w / 2, b = d / 2, step = 0.275, len = 0.85, list = [];
  const tube = EAVE_TILE_GEO;
  const edges = []; // [x0,z0,x1,z1, inward nx,nz]
  if (type === 'cuanjian') {
    const sector = (Math.PI * 2) / sides, R = a / Math.cos(sector / 2);
    for (let k = 0; k < sides; k++) {
      const a0 = (k + 0.5) * sector, a1 = (k + 1.5) * sector, am = (k + 1) * sector;
      edges.push([Math.cos(a0) * R, Math.sin(a0) * R, Math.cos(a1) * R, Math.sin(a1) * R, -Math.cos(am), -Math.sin(am)]);
    }
  } else {
    edges.push([-a, b, a, b, 0, -1], [a, -b, -a, -b, 0, 1]);
    if (type === 'xieshan' || type === 'wudian') edges.push([a, b, a, -b, -1, 0], [-a, -b, -a, b, 1, 0]);
  }
  const m = new THREE.Matrix4(), dir = new THREE.Vector3(), upV = new THREE.Vector3(0, 1, 0), xL = new THREE.Vector3(), yL = new THREE.Vector3();
  for (const [x0, z0, x1, z1, nx, nz] of edges) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / step);
    const margin = type === 'yingshan' || type === 'juanpeng' ? 0.2 : Math.min(1.2, L * 0.12);
    for (let i = 0; i <= n; i++) {
      const t = (i * step) / L, dl = t * L;
      if (dl < margin || dl > L - margin) continue;
      const px = x0 + (x1 - x0) * t + nx * 0.02, pz = z0 + (z1 - z0) * t + nz * 0.02;
      const qx = px + nx * len, qz = pz + nz * len;
      const y1 = yAt(px * 0.999, pz * 0.999) + 0.05, y2 = yAt(qx, qz) + 0.05;
      dir.set(px - qx, y1 - y2, pz - qz).normalize();
      // explicit basis (z = down the slope to the eave, y ≈ up) so the half tubes never come out upside down
      xL.crossVectors(upV, dir).normalize(); yL.crossVectors(dir, xL);
      m.makeBasis(xL, yL, dir).setPosition((px + qx) / 2, (y1 + y2) / 2, (pz + qz) / 2);
      list.push(tube.clone().applyMatrix4(m));
    }
  }
  return list.length ? mergeGeometries(list) : null;
}

// 歇山 gable: red 山花 triangle with gold ribbons, framed by 博缝板 boards following the roof profile.
function gable(a, b, H, yAt) {
  const g = new THREE.Group();
  const inner = a - 0.55 * b, zb = 0.45 * b, yb = yAt(inner * 1.001, zb * 0.999);
  const sh = new THREE.Shape(); sh.moveTo(-zb, yb);
  for (let i = 0; i <= 20; i++) { const z = -zb + (i / 20) * 2 * zb; sh.lineTo(z, yAt(inner * 0.995, z) - 0.06); }
  sh.lineTo(zb, yb); sh.closePath();
  const geo = new THREE.ShapeGeometry(sh);
  // map uv to the triangle's bounding box
  const uv = geo.attributes.uv, P = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (P.getX(i) + zb) / (2 * zb), (P.getY(i) - yb) / Math.max(0.1, H - yb));
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(geo, MAT.shanhua); m.material.side = THREE.DoubleSide;
    m.rotation.y = sx * Math.PI / 2; m.position.x = sx * (inner - 0.05); g.add(m);
    // 博缝板 along the top edge
    const pts = []; for (let i = 0; i <= 16; i++) { const z = -zb + (i / 16) * 2 * zb; pts.push(new THREE.Vector3(sx * (inner + 0.02), yAt(inner * 0.995, z) - 0.02, z)); }
    const bf = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.12, 4), MAT.bofeng);
    bf.scale.set(1, 1, 1); g.add(bf);
  }
  return g;
}

// Hanging lanterns: 'red' 瓜棱纱灯 or 'palace' hexagonal 宫灯. Geometry is shared module-wide (batched).
const LANTERN = (() => {
  // 瓜棱 body: an ellipsoid of revolution whose 12 bamboo ribs press the gauze in (melon lobes)
  const prof = [];
  for (let i = 0; i <= 14; i++) { const t = -Math.PI / 2 + (i / 14) * Math.PI; prof.push(new THREE.Vector2(Math.max(0.1, Math.cos(t) * 0.27), Math.sin(t) * 0.31)); }
  prof[0].x = prof[14].x = 0.1;
  const body = new THREE.LatheGeometry(prof, 48);
  const P = body.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), y = P.getY(i), phi = Math.atan2(x, z);
    const rr = Math.hypot(x, z), k = (rr - 0.1) / 0.17;                      // lobes fade into the caps
    const f = 1 - 0.07 * Math.max(0, k) * (1 - Math.pow(Math.sin(phi * 6), 2));
    P.setXYZ(i, x * f, y, z * f);
  }
  body.computeVertexNormals();
  const ribs = [];
  for (let k = 0; k < 12; k++) {
    const phi = (k / 12) * Math.PI * 2, pts = [];
    for (let i = 0; i <= 10; i++) { const p = prof[Math.round(i * 1.4)]; const r = p.x * (1 - 0.07 * Math.max(0, (p.x - 0.1) / 0.17)) + 0.004; pts.push(new THREE.Vector3(Math.sin(phi) * r, p.y, Math.cos(phi) * r)); }
    ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0045, 3).toNonIndexed());
  }
  for (const y of [0.31, -0.31]) { // 上下口 wooden rings
    ribs.push(new THREE.CylinderGeometry(0.112, 0.112, 0.05, 14, 1, true).translate(0, y, 0).toNonIndexed());
    ribs.push(new THREE.TorusGeometry(0.112, 0.012, 4, 14).rotateX(Math.PI / 2).translate(0, y + Math.sign(y) * 0.025, 0).toNonIndexed());
    ribs.push(new THREE.CircleGeometry(0.112, 14).rotateX(Math.sign(y) * -Math.PI / 2).translate(0, y + Math.sign(y) * 0.025, 0).toNonIndexed());
  }
  const frame = mergeGeometries(ribs.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
  // 流苏: a knot and a bundle of fine silk threads, slightly splayed
  const th = [new THREE.SphereGeometry(0.022, 6, 4).translate(0, -0.37, 0).toNonIndexed(), new THREE.CylinderGeometry(0.016, 0.022, 0.05, 6).translate(0, -0.41, 0).toNonIndexed()];
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2, rr = 0.008 + (k % 3) * 0.004, l = 0.26 + ((k * 7) % 5) * 0.012;
    const c = new THREE.CylinderGeometry(0.0022, 0.0022, l, 3, 1, true);
    c.rotateZ(Math.sin(a) * 0.06); c.rotateX(Math.cos(a) * 0.06);
    th.push(c.translate(Math.sin(a) * rr, -0.435 - l / 2, Math.cos(a) * rr).toNonIndexed());
  }
  const tassel = mergeGeometries(th);
  // 宫灯: hexagonal gauze body with posts, carved top and bottom rims
  const pBody = new THREE.CylinderGeometry(0.29, 0.29, 0.5, 6, 1, true);
  for (const [geo, panels, offset] of [[pBody,6,0],[body,12,8]]) {
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*panels+offset);
  }
  const pf = [];
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; pf.push(new THREE.BoxGeometry(0.035, 0.56, 0.035).translate(Math.sin(a) * 0.29, 0, Math.cos(a) * 0.29).toNonIndexed()); }
  for (const y of [0.29, -0.29]) {
    const high=y>0;
    pf.push(new THREE.CylinderGeometry(high?0.34:0.31, high?0.31:0.34, 0.08, 6).translate(0, y, 0).toNonIndexed());
    pf.push(new THREE.CylinderGeometry(high?0.2:0.3, high?0.3:0.2, 0.08, 6).translate(0, y + Math.sign(y) * 0.07, 0).toNonIndexed());
  }
  const pFrame = mergeGeometries(pf.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
  const rims = mergeGeometries([-1,1].map(side =>
    new THREE.CylinderGeometry(0.344,0.344,0.012,6,1,true).translate(0,side*0.325,0)));
  const string = new THREE.CylinderGeometry(0.006, 0.006, 0.5, 4).translate(0, 0.25 + 0.31, 0);
  return { body, frame, tassel, pBody, pFrame, string, rims };
})();
export function lantern(kind = 'red') {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(LANTERN.string, MAT.dark));
  if (kind === 'palace') {
    g.add(new THREE.Mesh(LANTERN.pBody, MAT.lantern));
    g.add(new THREE.Mesh(LANTERN.pFrame, MAT.lanternRib));
    g.add(new THREE.Mesh(LANTERN.rims, MAT.lanternGold));
    for (let k = 0; k < 6; k += 2) { const t = new THREE.Mesh(LANTERN.tassel, MAT.lanternTassel); const a = (k / 6) * Math.PI * 2; t.position.set(Math.sin(a) * 0.31, -0.02, Math.cos(a) * 0.31); t.scale.setScalar(0.75); g.add(t); }
    const t = new THREE.Mesh(LANTERN.tassel, MAT.lanternTassel); t.position.y = 0.0; g.add(t);
  } else {
    g.add(new THREE.Mesh(LANTERN.body, MAT.lantern));
    g.add(new THREE.Mesh(LANTERN.frame, MAT.lanternRib));
    g.add(new THREE.Mesh(LANTERN.tassel, MAT.lanternTassel));
  }
  g.children[1].userData.lantern = true;
  return g;
}

// 雀替: carved bracket at a column head — scrolled lower edge with pierced cut-outs.
const queTiGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(0.95, 0); s.quadraticCurveTo(0.9, -0.08, 0.78, -0.1);
  s.bezierCurveTo(0.7, -0.22, 0.58, -0.08, 0.52, -0.2); s.bezierCurveTo(0.45, -0.34, 0.3, -0.24, 0.24, -0.36);
  s.bezierCurveTo(0.18, -0.46, 0.06, -0.42, 0, -0.5); s.closePath();
  for (const [x, y, r] of [[0.36, -0.15, 0.045], [0.12, -0.25, 0.05]]) { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 3 });
  g.translate(0, 0, -0.06);
  return g;
})();

// Thin frame boxes around a w×h opening split into `n` vertical panes.
function frameRect(g, mat, cx, cy, z, w, h, n = 1) {
  const t = 0.07, dp = 0.1;
  g.add(at(box(w, t, dp, mat), cx, cy + h / 2, z)); g.add(at(box(w, t, dp, mat), cx, cy - h / 2, z));
  for (let k = 0; k <= n; k++) g.add(at(box(t, h, dp, mat), cx - w / 2 + (k / n) * w, cy, z));
}

// Four 隔扇 leaves (frame + 格心 lattice + 绦环板/裙板); middle two swing inward by `open` radians.
function doorLeaves(pw, wh, lmat, fmat, open, cx, y0, z) {
  const g = new THREE.Group();
  const lw = pw / 4, lh = wh - 0.16;
  const leaf = () => {
    const L = new THREE.Group();
    L.add(at(new THREE.Mesh(new THREE.PlaneGeometry(lw - 0.1, lh - 0.1), leafOf(lmat, lw - 0.1, lh - 0.1, true)), 0, lh / 2, 0));
    frameRect(L, fmat, 0, lh / 2, 0.02, lw, lh, 1);
    { // 抹头 between 绦环板 and 裙板, where latticePattern draws it
      const pw_ = lw - 0.1, ph_ = lh - 0.1, CH = Math.max(0.4, Math.round(ph_ * 2.5) / 2.5) * 640;
      const t2 = CH - Math.min(CH * 0.4, 600) + 26 + 110 + 13, f = 1 - t2 / CH;
      L.add(at(box(pw_, 0.045, 0.05, fmat), 0, 0.05 + f * ph_, 0.03));
    }
    return L;
  };
  for (let k = 0; k < 4; k++) {
    const L = leaf();
    if (k === 1 || k === 2) {
      const sgn = k === 1 ? 1 : -1;               // leaf 1 hinges on its left edge, leaf 2 on its right
      const pivot = new THREE.Group();
      pivot.position.set(cx - sgn * (pw / 2 - lw), y0 + 0.16, z);
      L.position.x = sgn * lw / 2; pivot.add(L); pivot.rotation.y = sgn * open; // swing inward (-z)
      g.add(pivot);
    } else {
      L.position.set(cx - pw / 2 + (k + 0.5) * lw, y0 + 0.16, z);
      g.add(L);
    }
  }
  return g;
}

// Thin pavement slab (courtyard paving, pebble path).
export function pavement(w, d, mat = MAT.paving, repeat = 3) {
  const geo = new THREE.BoxGeometry(w, 0.08, d);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / repeat, uv.getY(i) * d / repeat);
  const m = new THREE.Mesh(geo, mat); m.position.y = 0.04;
  return m;
}

// ---------------------------------------------------------------- halls
// 台明：下承土衬石，中段砖砌退进，上口阶条石分缝。面层与柱础、踏跺共用
// 既有石材批次。长条石仅上口倒棱，直立的拼缝在顶面形成一条窄 V 槽。
const COPING = new Map();
function coping(w, h, d, mat) {
  const key = [w, h, d].join(':');
  if (!COPING.has(key)) {
    const pos = [], bevel = 0.012;
    const ring = (i, y, inset) => [
      (i === 0 || i === 3 ? -1 : 1) * (w / 2 - inset), y,
      (i < 2 ? -1 : 1) * (d / 2 - inset),
    ];
    const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    const base = i => ring(i, 0, 0), lip = i => ring(i, h - bevel, 0), top = i => ring(i, h, bevel);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(base(i), lip(i), lip(j), base(j));
      quad(lip(i), top(i), top(j), lip(j));
    }
    quad(top(0), top(3), top(2), top(1));
    quad(base(0), base(1), base(2), base(3));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    COPING.set(key, geo);
  }
  return new THREE.Mesh(COPING.get(key), mat);
}

function stonePlatform(g, w, h, d, stone) {
  const cap = Math.min(0.17, h * 0.32), foot = Math.min(0.14, h * 0.23);
  const edge = 0.43, body = h - cap - foot;
  g.add(at(rbox(w - 0.035, foot, d - 0.035, stone, 0.015), 0, foot / 2, 0));
  g.add(at(box(w - 0.105, body, d - 0.105, stone === MAT.marble ? stone : MAT.brick), 0, foot + body / 2, 0));
  g.add(at(box(w - edge * 2, cap, d - edge * 2, stone), 0, h - cap / 2, 0));
  for (const sign of [-1, 1]) {
    const nx = Math.ceil(w / 1.65), nz = Math.ceil((d - 2 * edge) / 1.65);
    const dx = w / nx, dz = (d - 2 * edge) / nz;
    for (let i = 0; i < nx; i++)
      g.add(at(coping(dx, cap, edge, stone), (i + 0.5) * dx - w / 2, h - cap, sign * (d - edge) / 2));
    for (let i = 0; i < nz; i++)
      g.add(at(coping(edge, cap, dz, stone), sign * (w - edge) / 2, h - cap, (i + 0.5) * dz - d / 2 + edge));
  }
}

// 方础上起低鼓镜，柱身从镜面起算。图形按柱半径和础高缩放。
const BASE_DRUM = new THREE.LatheGeometry([
  [1.38, 0], [1.38, 0.16], [1.24, 0.26], [1.22, 0.36],
  [1.28, 0.53], [1.27, 0.72], [1.17, 0.95], [1.11, 1], [0, 1],
].map(([r, y]) => new THREE.Vector2(r, y)), 16);

function columnBase(g, x, y, z, r, stone) {
  const height = Math.min(0.19, r * 0.85), foot = height * 0.42;
  g.add(at(coping(3 * r, foot, 3 * r, stone), x, y, z));
  const drum = new THREE.Mesh(BASE_DRUM, stone);
  drum.scale.set(r, height - foot, r);
  g.add(at(drum, x, y + foot, z));
  return height;
}

// 垂带石夹住踏跺两侧（秋爽斋实景 p023_h3），不占用原来的通行净宽。
// 上边顺着各级前沿连成斜面，下缘落地。
function stairCheeks(g, width, height, depth, n, stone, twoSided) {
  const run = (n - 1) * 0.34, rise = height / n, thick = 0.19;
  const geo = rbox(thick, height, run, stone, 0.016).geometry.clone();
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getZ(i) / run + 0.5;
    pos.setY(i, (pos.getY(i) + height / 2) * (1 - t * (height - rise) / height));
  }
  geo.computeVertexNormals();
  for (const side of [-1, 1]) {
    const x = side * (width + thick) / 2;
    for (const sign of twoSided ? [-1, 1] : [1]) {
      g.add(at(rbox(thick, height, 0.34, stone, 0.016), x, height / 2, sign * (depth + 0.17)));
      g.add(at(new THREE.Mesh(geo, stone), x, 0, sign * (depth + 0.34 + run / 2), sign > 0 ? 0 : Math.PI));
    }
  }
}

// A timber-frame hall. w = width (along x), d = depth, h = column height.
export function hall({
  w = 12, d = 7, h = 3.6, bays = 3, roofType = 'xieshan', roofMat = MAT.tile,
  colMat = MAT.column, beamMat = MAT.beamRich, latticeMat = MAT.lattice, wallMat = MAT.wall,
  platform = 0.6, platMat = MAT.stone, frontOpen = false, backWall = true, sideWalls = true,
  corridor = 0, roofH, plaque, plaqueOpts, couplet, dougong = false, lanterns = 'red', steps = true,
  doorMat, hangMat = MAT.hangLattice, sillMat = MAT.kanqiang, rustic = false, unpainted = false, openCenter = false,
  paint, lattice, tone, doorOpen = 1.15, attachedPorch = false,
} = {}) {
  // paint: 'hexi' | 'su' | 'xuanzi' | 'plain'  ·  lattice: 'bubujin' | 'denglong' | 'binglie' | 'guibei' | 'wanzi'
  if (paint && PAINT[paint]) beamMat = PAINT[paint]();
  if (lattice === 'wanzi' && paint === 'hexi' && dougong) lattice = 'linghua'; // 和玺 + 斗拱 = the 正殿: palace 正搭斜交菱花
  if (lattice) latticeMat = latticeMat_(lattice, tone || (latticeMat === MAT.latticeGreen ? 'green' : unpainted ? 'plain' : 'red'));
  const frameMat = unpainted || rustic ? MAT.frameWood : (tone === 'green' || latticeMat === MAT.latticeGreen || colMat === MAT.columnGreen) ? MAT.frameGreen : MAT.frameRed;
  const g = new THREE.Group();
  const W = w + corridor * 2, D = d + corridor * 2;
  const masonry = !rustic && (platMat === MAT.stone || platMat === MAT.marble);
  if (attachedPorch) {
    // 抱厦的后沿止于正房阶条石前缘，避免两座台明和地砖重面闪烁。
    const deck = new THREE.Group();
    stonePlatform(deck, W + 1.2, platform, D, platMat);
    g.add(at(deck, 0, 0, 0.6));
  } else if (masonry) stonePlatform(g, W + 1.2, platform, D + 1.2, platMat);
  else g.add(at(rbox(W + 1.2, platform, D + 1.2, platMat), 0, platform / 2, 0));
  g.userData.walkHall = { halfW: W / 2 + 0.6, halfD: D / 2 + 0.6, platform, w, d, bays, frontOpen };
  const y0 = platform;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, d - (attachedPorch ? 0.75 : 0.3)).rotateX(-Math.PI / 2), MAT.floor);
  g.add(at(fl, 0, y0 + 0.01, attachedPorch ? 0.225 : 0));
  if (steps && platform > 0.35) {
    const n = Math.max(2, Math.round(platform / 0.18)), bw0 = Math.min(w / bays, 4.5);
    const twoSided = openCenter && !backWall;
    Object.assign(g.userData.walkHall, { steps: n, stairWidth: bw0, twoSided });
    if (masonry) stairCheeks(g, bw0, platform, D / 2 + 0.6, n, platMat, twoSided);
    for (let k = 0; k < n; k++) {
      const rise = platform * (n - k) / n;
      const z = D / 2 + 0.6 + 0.17 + k * 0.34;
      g.add(at(rbox(bw0, rise, 0.34, platMat, 0.019), 0, rise / 2, z));
      if (twoSided) g.add(at(rbox(bw0, rise, 0.34, platMat, 0.019), 0, rise / 2, -z));
    }
  }
  const bw = w / bays;
  const colR = Math.max(0.16, h * 0.05);
  const xs = []; for (let i = 0; i <= bays; i++) xs.push(-w / 2 + i * bw);
  if (corridor) { xs.unshift(-W / 2); xs.push(W / 2); }
  const zs = corridor ? [-D / 2, -d / 2, d / 2, D / 2] : [-d / 2, d / 2];
  for (const x of xs) for (const z of zs) {
    if (attachedPorch && z < 0) continue; // 后端梁头接正房额枋，窗前不重立柱
    const baseH = rustic ? 0 : columnBase(g, x, y0, z, colR, masonry ? platMat : MAT.stone);
    g.add(at(cyl(colR, h - baseH, colMat, masonry ? 16 : 10), x, y0 + (h + baseH) / 2, z));
  }
  // beams: 大额枋 + 垫板 + 平板枋 (painted); rustic halls keep plain beams
  const bh = rustic ? 0.4 : 0.42, db = rustic ? 0 : 0.18, pb = rustic ? 0 : 0.12;
  const top = y0 + h;
  const beamY = top - db - pb - bh / 2;
  const bm = rustic ? MAT.beamPlain : beamMat;
  for (const z of [-D / 2, D / 2]) {
    g.add(at(perBay(box(W, bh, 0.3, bm), bays + (corridor ? 2 : 0)), 0, beamY, z)); // one painted panel per bay
    if (db) { g.add(at(box(W, db, 0.22, unpainted ? MAT.wood : MAT.dianban), 0, top - pb - db / 2, z)); g.add(at(box(W + 0.1, pb, 0.36, unpainted ? MAT.beamPlain : MAT.dougong), 0, top - pb / 2, z)); }
  }
  for (const x of [-W / 2, W / 2]) {
    g.add(at(perBay(box(0.3, bh, D, bm), Math.max(1, Math.round(D / bw))), x, beamY, 0));
    if (db) { g.add(at(box(0.22, db, D, unpainted ? MAT.wood : MAT.dianban), x, top - pb - db / 2, 0)); g.add(at(box(0.36, pb, D + 0.1, unpainted ? MAT.beamPlain : MAT.dougong), x, top - pb / 2, 0)); }
  }
  // 斗拱 row along the four sides
  let dgH = 0;
  if (dougong) {
    dgH = 0.5;
    // 柱头科落在柱心，平身科逐间等分。斗口承十字拱，向外挑出承檐枋。
    const bracket = (x, z, ry) => {
      const unit = new THREE.Group();
      unit.add(at(box(0.28, 0.17, 0.28, MAT.dougong), 0, 0.085, 0));
      unit.add(at(box(0.68, 0.11, 0.15, MAT.dougongTop), 0, 0.225, 0));
      unit.add(at(box(0.15, 0.14, 0.95, MAT.dougong), 0, 0.27, 0.16));
      for (const dx of [-0.24, 0.24]) unit.add(at(box(0.15, 0.12, 0.17, MAT.dougong), dx, 0.34, 0));
      unit.add(at(box(0.55, 0.11, 0.17, MAT.dougongTop), 0, 0.395, 0.52));
      g.add(at(unit, x, top, z, ry));
    };
    for (const sign of [-1, 1]) {
      for (let i = 1; i < xs.length; i++) {
        const span = xs[i] - xs[i - 1], count = Math.max(1, Math.round(span / 0.95));
        for (let k = 0; k < count; k++) bracket(xs[i - 1] + span * k / count, sign * D / 2, sign > 0 ? 0 : Math.PI);
      }
      bracket(W / 2, sign * D / 2, sign > 0 ? 0 : Math.PI);
      const count = Math.max(1, Math.round(D / 0.95));
      for (let k = 1; k < count; k++) bracket(sign * W / 2, -D / 2 + D * k / count, sign * Math.PI / 2);
      g.add(at(box(W + 1.24, 0.16, 0.21, MAT.dougongTop), 0, top + 0.52, sign * (D / 2 + 0.52)));
      g.add(at(box(0.21, 0.16, D + 0.82, MAT.dougongTop), sign * (W / 2 + 0.52), top + 0.52, 0));
    }
  }
  // 雀替 at front column heads
  if (!rustic) for (const x of xs) for (const sx of [-1, 1]) {
    if ((sx < 0 && x <= -W / 2 + 0.01) || (sx > 0 && x >= W / 2 - 0.01)) continue;
    const q = new THREE.Mesh(queTiGeo, unpainted ? MAT.wood : MAT.gold);
    q.position.set(x + sx * colR * 0.8, beamY - bh / 2, D / 2); q.scale.x = sx * Math.min(1, bw / 3.2);
    g.add(q);
  }
  // walls / doors / windows
  const wh = beamY - bh / 2 - y0;
  if (backWall) g.add(at(box(w, wh, 0.3, wallMat), 0, y0 + wh / 2, -d / 2));
  if (sideWalls) for (const sx of [-1, 1]) g.add(at(box(0.3, wh, d, wallMat), sx * w / 2, y0 + wh / 2, 0));
  const dm = doorMat || (latticeMat === MAT.latticeGreen ? MAT.doorGreen : MAT.door);
  for (let i = 0; i < bays; i++) {
    const cx = -w / 2 + (i + 0.5) * bw, pw = bw - colR * 2;
    if (!frontOpen) {
      const center = i === Math.floor(bays / 2);
      if (center && openCenter) { /* passage */ } else if (center && !rustic) {
        // 隔扇门: four leaves with real frames; the two middle leaves stand open so the interior shows
        g.add(doorLeaves(pw, wh, latticeMat, frameMat, doorOpen, cx, y0, d / 2 - 0.08));
        g.add(at(box(pw + 0.1, 0.16, 0.24, frameMat), cx, y0 + 0.08, d / 2 - 0.08)); // 下槛
      } else if (center || rustic) {
        g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(pw, wh), center ? dm : latticeMat), cx, y0 + wh / 2, d / 2 - 0.05));
      } else {
        // 槛墙 (grey brick) + 槛窗 with frame
        g.add(at(box(pw, 0.85, 0.32, sillMat), cx, y0 + 0.425, d / 2 - 0.1));
        g.add(at(box(pw + 0.06, 0.08, 0.4, MAT.stone), cx, y0 + 0.88, d / 2 - 0.1)); // 榻板
        const wy = y0 + 0.92 + (wh - 0.92) / 2, wht = wh - 0.92;
        for (let k = 0; k < 4; k++) {
          const lw = pw / 4;
          g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(lw - 0.08, wht - 0.1), leafOf(latticeMat, lw - 0.08, wht - 0.1, false)), cx - pw / 2 + (k + 0.5) * lw, wy, d / 2 - 0.06));
        }
        frameRect(g, frameMat, cx, wy, d / 2 - 0.04, pw, wht, 4);
      }
    }
    // 倒挂楣子 under the front beam (outer row when there is a corridor)
    if (!rustic) g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(pw, 0.34), hangMat), cx, beamY - bh / 2 - 0.17, D / 2));
  }
  // roof
  const oh = 1.3 + (dougong ? 0.3 : 0);
  const rH = roofH ?? Math.max(2.2, D * 0.42);
  if (roofType !== 'none') {
    const r = roof(W + oh * 2, D + oh * 2, rH, roofType, roofMat, { overhang: oh, detail: !rustic && roofType !== 'thatch' });
    r.position.y = top + dgH;
    g.add(r);
  }
  if (lanterns && !rustic) for (let i = 0; i < (bays === 1 && plaque ? 2 : bays); i++) { // flank a single-bay plaque

    // Lower halls can receive their plaque separately (紫菱洲).
    if ((plaque || roofType === 'none') && bays > 1 && i === Math.floor(bays / 2)) continue;
    const x = bays === 1 && plaque ? (i ? 1 : -1) * w * .36 : -w / 2 + (i + 0.5) * bw;
    const l = lantern(lanterns); l.position.set(x, beamY - bh / 2 - 0.75, D / 2 + 0.6); g.add(l);
    // 挂灯挑杆从额枋挑出，接住灯绳上端。
    g.add(at(box(0.055, 0.065, 0.62, frameMat), x, beamY - bh / 2 + 0.06, D / 2 + 0.4));
  }
  if (plaque) { // on the 额枋, as tall as the beam stack, overlapping the 楣子 a little
    const stack = top - (beamY - bh / 2), ph = Math.min(1.05, Math.max(0.6, stack + 0.1));
    addPlaque(g, plaque, { y: top - stack / 2 - 0.08 - ph * 0.14, z: D / 2 + 0.24, height: ph, width: bw * 0.7, style: tone === 'green' || colMat === MAT.columnGreen ? 'wood' : 'lacquer', ...plaqueOpts });
  }
  if (couplet) addCouplet(g, couplet, { y: y0, h: wh, x: bw / 2 * (bays > 1 ? 1 : 0.6), z: D / 2 + colR + 0.04, style: tone === 'green' || colMat === MAT.columnGreen ? 'wood' : 'lacquer' });
  g.userData.top = top + dgH + rH;
  return g;
}

// 匾额: a board with a little thickness, leaning forward at the top as real plaques hang.
// Size it by `height` (a hall's plaque is about as tall as the beam stack it sits on); `width` caps it.
// lamp: an unlit, self-glowing 匾灯 (蓼汀花溆) instead of a lit board.
// 匾额 face: lacquer board, gilt characters. A faint self-light (plaqueGlowUniform, default 0.1) keeps the
// gold legible in the eave shadow by day and in the rain; main.js may raise it at night (optional).
export const plaqueGlowUniform = { value: 0.1 };
function plaqueFace(t) {
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0.05, alphaTest: t.userData.alpha ? 0.5 : 0, emissive: '#ffffff', emissiveMap: t });
  if (!t.userData.gilt) { m.emissive.set(0); m.emissiveMap = null; return m; }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPlaqueGlow = plaqueGlowUniform;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uPlaqueGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 ec = totalEmissiveRadiance; float gold = smoothstep(0.08, 0.25, ec.r - ec.b); // only the gilt strokes / border
          totalEmissiveRadiance = ec * gold * uPlaqueGlow; }`);
  };
  m.customProgramCacheKey = () => 'plaqueFace';
  return m;
}
export function addPlaque(g, text, { y, z, height, width, x = 0, lamp = false, tilt = 0.1, ...o }) {
  const t = T.plaqueTexture(text, o);
  const asp = t.userData.aspect;
  let ht = height ?? (width ? width / asp : 0.7), wd = ht * asp;
  if (width && wd > width) { wd = width; ht = wd / asp; }
  const face = lamp
    ? new THREE.MeshBasicMaterial({ map: t, toneMapped: false, alphaTest: t.userData.alpha ? 0.5 : 0, side: THREE.DoubleSide })
    : plaqueFace(t);
  const grp = new THREE.Group(), lean = new THREE.Group(); // callers may yaw grp; the lean stays local
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), face);
  m.position.z = 0.04;
  m.userData.keepSeparate = true;
  lean.add(m);
  if (!t.userData.alpha) { const back = at(box(wd * 0.98, ht * 0.96, 0.07, MAT.beamPlain), 0, 0, 0); back.userData.keepSeparate = true; lean.add(back); }
  lean.rotation.x = -tilt;
  grp.add(lean);
  grp.position.set(x, y, z);
  grp.userData.plaqueSize = [wd, ht];
  g.add(grp);
  return grp;
}

export function addCouplet(g, [left, right], { y, h, x, z, style }) {
  // Right-hand board (上联) is read first and hangs on the viewer's right.
  [[left, x], [right, -x]].forEach(([text, xx]) => {
    const t = T.coupletTexture(text, { style });
    const ht = h * 0.74, wd = Math.min(0.3, ht * t.userData.aspect);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wd, ht), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
    const cy = y + h * 0.47;
    // 楹联有木胎，背面贴柱。侧看仍能见到板厚与两端小压条。
    g.add(at(box(wd + 0.014, ht + 0.024, 0.054, MAT.beamPlain), xx, cy, z - 0.03));
    for (const side of [-1, 1]) g.add(at(box(wd + 0.024, 0.022, 0.067, MAT.frameWood),
      xx, cy + side * (ht / 2 + 0.009), z - 0.03));
    m.position.set(xx, cy, z);
    m.userData.keepSeparate = true;
    g.add(m);
  });
}

// Two-storey building (楼/阁) with balcony.
export function lou({ stairSide = 0, w = 14, d = 8, h1 = 3.8, h2 = 3.4, bays = 5, roofType = 'xieshan', plaque, roofMat = MAT.tile, paint, lattice, tone } = {}) {
  const g = new THREE.Group();
  const low = hall({ w, d, h: h1, bays, roofType: 'none', roofMat, paint, lattice, tone });
  // 腰檐取代底层屋面，保留底层隔扇和灯具。
  g.add(low);
  const skirt = roof(w + 3.2, d + 3.2, 1.2, 'wudian', roofMat, { p: 1.3 });
  skirt.position.y = 0.6 + h1;
  // punch the centre: skirt roof is cosmetic, upper storey sits above
  g.add(skirt);
  const up = hall({ w: w - 1, d: d - 1, h: h2, bays, roofType, roofMat, platform: 0.3, platMat: MAT.wood, plaque, paint, lattice, tone });
  up.position.y = 0.6 + h1 + 0.9;
  g.add(up);
  // 平座出挑，栏杆落在挑出的边枋上。四角共用望柱。
  const ry = 0.6 + h1 + 1.2;
  g.userData.gallery = { w, d, y: ry };
  if (stairSide) g.userData.gallery.stair=buildStair(g,MAT,stairSide);
  // 平座从上层台明接至栏杆，四边同高。
  g.add(at(box(w+1.8, 0.2, d+1.8, MAT.wood), 0, ry-0.112, 0));
  for (const sign of [-1, 1]) {
    for (const across of [true, false]) {
      const rail = new THREE.Group();
      const gate=!across && sign===stairSide;
      const length = (across ? w : d) + 1.8 - (gate?1.9:0);
      g.add(at(rail, across ? 0 : sign * (w + 1.8) / 2, ry,
        across ? sign * (d + 1.8) / 2 : gate?-.95:0, across ? 0 : Math.PI / 2));
      rail.add(at(box(length + (across ? 0.32 : -0.32), 0.28, 0.4, MAT.wood), 0, -0.14, 0));
      for (const y of [0.16, 0.77]) rail.add(at(box(length, 0.09, 0.085, MAT.redRail), 0, y, 0));
      const count = Math.round(length / 1.55);
      for (let k = 0; k <= count; k++) {
        const x = length * (k / count - 0.5);
        if (across || (k && k < count)) rail.add(at(box(0.115, 0.94, 0.115, MAT.redRail), x, 0.47, 0));
        if (k < count) for (let j = 1; j < 5; j++)
          rail.add(at(box(0.046, 0.52, 0.046, MAT.redRail), x + length * j / (5 * count), 0.465, 0));
      }
    }
  }
  g.userData.top = up.position.y + up.userData.top;
  return g;
}

// Pavilion (亭). r is the radius through the columns, while roof() takes the distance across flats.
export function pavilion({ n = 4, r = 2.6, h = 3.2, platform = 0.5, roofMat = MAT.tile, colMat = MAT.column, plaque, plaqueOpts, seat = true } = {}) {
  const g = new THREE.Group();
  const sector = Math.PI * 2 / n, mid = r * Math.cos(sector / 2), len = 2 * r * Math.sin(sector / 2);
  const top = platform + h;
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.6, r + 0.7, platform, n, 1), MAT.stone);
  // CylinderGeometry starts at +z, the column layout at +x.
  g.add(at(plat, 0, platform / 2, 0, Math.PI / 2 - sector / 2));
  const width = 2 * (mid + 1.15);
  const rr = roof(width, width, r * 0.62 + 0.7, 'cuanjian', roofMat, { sides: n, lift: 0.72, p: 1.8 });
  g.add(at(rr, 0, top, 0));
  const yAt = rr.children[0].geometry.userData.yAt;
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * sector, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const foot = columnBase(g, x, platform, z, 0.15, MAT.stone);
    g.add(at(cyl(0.15, h - foot, colMat, 16), x, platform + (h + foot) / 2, z));
    // 角梁在柱头落座，斗与挑出的拱承接翼角下皮。
    const dh = yAt(x, z) - 0.14;
    g.add(at(box(0.32, dh, 0.32, MAT.dougong), x, top + dh / 2, z, -a));
    g.add(at(box(0.85, 0.13, 0.22, MAT.dougongTop), x, top + dh * 0.55, z, -a));
    const angle = i * sector, bay = new THREE.Group();
    g.add(at(bay, Math.cos(angle) * mid, 0, Math.sin(angle) * mid, Math.PI / 2 - angle));
    bay.add(at(box(len, 0.35, 0.22, MAT.beam), 0, top - 0.175, 0));
    bay.add(at(box(len, 0.15, 0.31, MAT.dougongTop), 0, top + 0.075, 0));
    // 檐椽从额枋放射到连檐，两端按屋面实高放样，避开角脊。
    const count = Math.round(len / 0.21), projection = width / 2 - 0.05;
    const under = (u, radius) => {
      const v = new THREE.Vector3(radius, 0, radius * u).applyAxisAngle(new THREE.Vector3(0, 1, 0), -angle);
      return new THREE.Vector3(-radius * u, top + yAt(v.x, v.z) - 0.213, radius - mid);
    };
    for (let j = 0; j < count; j++) {
      const u = ((j + 0.5) / count - 0.5) * len / mid;
      const tail = under(u, mid), tip = under(u, projection);
      const delta = tip.clone().sub(tail);
      const spar = cyl(0.054, delta.length(), MAT.columnGreen, 8);
      spar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
      spar.position.lerpVectors(tail, tip, 0.5);
      bay.add(spar);
    }
    for (const sign of [-1, 1]) {
      const q = new THREE.Mesh(queTiGeo, MAT.gold);
      q.scale.set(-sign * 0.72, 0.72, 1);
      bay.add(at(q, sign * (len / 2 - 0.1), top - 0.35, 0));
    }
    // 沁芳桥南北贯通，只在东西两侧设坐凳。
    if (seat && (n === 4 ? i % 2 === 0 : i !== 0)) {
      bay.add(at(box(len, 0.1, 0.4, MAT.redRail), 0, platform + 0.45, 0));
      for (const sign of [-1, 1]) bay.add(at(box(0.13, 0.4, 0.32, MAT.redRail), sign * len * 0.28, platform + 0.2, 0));
    }
  }
  if (plaque) addPlaque(g, plaque, { y: top - 0.45, z: mid + 0.16, height: 0.6, width: r * 1.2, style: 'cartouche', ...plaqueOpts });
  g.userData.top = platform + h + r * 0.62 + 0.7;
  return g;
}

// ---------------------------------------------------------------- walls & gates
// Wall along a polyline in the parent's coordinates. Gaps can be given as [segmentIndex, t0, t1].
export function wall(points, { h = 3, t = 0.5, mat = MAT.wall, base = MAT.tiger, baseH = 0.8, cap = MAT.tile, gaps = [], capped = true, louchuang = 0 } = {}) {
  const g = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i], [x1, z1] = points[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(z1 - z0, x1 - x0);
    let pieces = [[0, 1]];
    for (const [si, a, b] of gaps) if (si === i) pieces = pieces.flatMap(([p, q]) => {
      const out = []; if (a > p) out.push([p, Math.min(a, q)]); if (b < q) out.push([Math.max(b, p), q]); return out;
    });
    for (const [p, q] of pieces) {
      const l = (q - p) * len; if (l < 0.05) continue;
      const mid = (p + q) / 2;
      const cx = x0 + (x1 - x0) * mid, cz = z0 + (z1 - z0) * mid;
      const seg = new THREE.Group();
      seg.add(at(box(l, h - baseH, t, mat), 0, baseH + (h - baseH) / 2, 0));
      if (baseH > 0) seg.add(at(box(l + 0.02, baseH, t + 0.06, base), 0, baseH / 2, 0));
      if (capped) {
        const c = roof(l + 0.3, t + 0.7, 0.35, 'yingshan', cap, { p: 1.2, overhang: 0.0, gableMat: mat, detail: false });
        c.position.y = h; seg.add(c);
      }
      if (louchuang && l > 4 && mat === MAT.wall) {
        const n = Math.floor(l / louchuang);
        for (let k = 0; k < n; k++) {
          const x = -l / 2 + (k + 0.5) * (l / n), lm = MAT.louchuang[(i + k) % 4];
          for (const sd of [-1, 1]) {
            const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), lm);
            pane.position.set(x, baseH + (h - baseH) * 0.55, sd * (t / 2 + 0.01)); pane.rotation.y = sd < 0 ? Math.PI : 0;
            seg.add(pane);
          }
        }
      }
      seg.position.set(cx, 0, cz); seg.rotation.y = -ang;
      g.add(seg);
    }
  }
  return g;
}

// Rectangular enclosure with a gate gap centred on the front (+z) side.
export function enclosure(w, d, { gateW = 3.2, gateSide = 'front', ...wallOpts } = {}) {
  const a = w / 2, b = d / 2;
  const pts = [[-a, b], [-a, -b], [a, -b], [a, b], [-a, b]];
  const gw = gateW / w;
  const gaps = gateSide === 'front' ? [[3, 0.5 - gw / 2, 0.5 + gw / 2]] : [];
  return wall(pts, { gaps, louchuang: 6, ...wallOpts });
}

// 垂花门 / small gate house.
export function gateHouse({ w = 3.6, d = 2.6, h = 3.4, plaque, roofMat = MAT.tile, colMat = MAT.column } = {}) {
  const g = new THREE.Group();
  for (const x of [-w / 2, w / 2]) {
    g.add(at(box(0.23, 0.28, d, MAT.beam), x, h - 0.14, 0));
    for (const z of [-d / 2, d / 2]) {
      const foot = columnBase(g, x, 0, z, 0.15, MAT.stone);
      g.add(at(cyl(0.15, h - foot, colMat, 16), x, (h + foot) / 2, z));
    }
  }
  g.add(at(box(w, 0.4, 0.25, MAT.beam), 0, h - 0.2, d / 2));
  g.add(at(box(w, 0.4, 0.25, MAT.beam), 0, h - 0.2, -d / 2));
  // 垂柱木身贴额，柱端收作莲苞，金饰只压在束腰处。
  for (const sign of [-1, 1]) {
    const x = sign * (w / 2 - 0.35), z = d / 2 + 0.05;
    g.add(at(cyl(0.105, 0.35, colMat, 12), x, h - 0.575, z));
    g.add(at(cyl(0.132, 0.04, MAT.gold, 12), x, h - 0.73, z));
    const flower = new THREE.Mesh(LOTUS_FINIAL, MAT.dougongTop);
    flower.rotation.x = Math.PI;
    g.add(at(flower, x, h - 0.75, z));
  }
  const r = roof(w + 2, d + 2, 1.5, 'juanpeng', roofMat, { overhang: 1, gableMat: MAT.brick });
  r.position.y = h; g.add(r);
  if (plaque) addPlaque(g, plaque, { y: h - 0.42, z: d / 2 + 0.2, height: 0.56, width: w * 0.62, style: colMat === MAT.columnGreen ? 'wood' : 'lacquer' });
  // door frame, two leaves standing open with 门钉, four 门簪 on the lintel, 抱鼓石 at the jambs
  const dw = Math.min(w - 0.6, 2.4), dh = h - 1.0, leafMat = colMat === MAT.columnGreen ? MAT.frameGreen : MAT.frameRed;
  g.add(at(box(dw + 0.3, 0.22, 0.3, leafMat), 0, dh + 0.11, 0)); // 中槛
  g.add(at(box(w, 0.18, 0.24, MAT.beam), 0, h - 0.09, 0));
  g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(dw, 0.6),
    colMat === MAT.columnGreen ? MAT.hangLatticeGreen : MAT.hangLattice), 0, dh + 0.52, 0));
  for (const sx of [-1, 1]) g.add(at(box(0.16, dh, 0.3, leafMat), sx * (dw / 2 + 0.08), dh / 2, 0));
  for (let k = 0; k < 4; k++) {
    const zan = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 6), MAT.gold); zan.rotation.x = Math.PI / 2;
    zan.position.set(-dw * 0.36 + k * dw * 0.24, dh + 0.11, 0.25); g.add(zan);
  }
  const studs = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) studs.push(new THREE.SphereGeometry(0.035, 6, 4).translate(-dw / 4 + 0.18 + c * (dw / 2 - 0.36) / 2, 0.5 + r * (dh - 1) / 4, 0.04).toNonIndexed());
  const studGeo = mergeGeometries(studs);
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(sx * dw / 2, 0, -0.02);
    const leaf = new THREE.Group(); leaf.position.x = -sx * dw / 4;
    leaf.add(at(box(dw / 2 - 0.02, dh - 0.02, 0.07, leafMat), 0, dh / 2, 0));
    leaf.add(at(new THREE.Mesh(studGeo, MAT.doorStud), 0, 0, 0));
    const pull = -sx * (dw / 4 - 0.2);
    const plate = cyl(0.085, 0.04, MAT.doorStud, 8);
    plate.rotation.x = Math.PI / 2;
    leaf.add(at(plate, pull, 1.09, 0.05));
    leaf.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 5, 16), MAT.doorStud), pull, 1.02, 0.074));
    piv.add(leaf); piv.rotation.y = -sx * 1.35; g.add(piv);
    // 抱鼓石
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 16), MAT.stone); drum.rotation.z = Math.PI / 2;
    drum.position.set(sx * (dw / 2 + 0.2), 0.95, 0.42); g.add(drum);
    const x = sx * (dw / 2 + 0.2);
    g.add(at(rbox(0.29, 0.53, 0.93, MAT.stone), x, 0.265, 0.32));
    g.add(at(rbox(0.315, 0.085, 0.96, MAT.stone, 0.012), x, 0.57, 0.32));
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.024, 5, 20), MAT.stone);
      g.add(at(rim, x + side * 0.11, 0.95, 0.42, Math.PI / 2));
    }
  }
  return g;
}

// 月洞门: a short wall section with a circular opening.
export function moonGate({ w = 6, h = 3, r = 1.3, t = 0.5, mat = MAT.wall } = {}) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
  const hole = new THREE.Path(); hole.absarc(0, r + 0.05, r, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 32 });
  geo.translate(0, 0, -t / 2);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat));
  const c = roof(w + 0.3, t + 1.0, 0.45, 'yingshan', MAT.tile, { p: 1.2, overhang: 0, gableMat: mat });
  c.position.y = h; g.add(c);
  return g;
}

// 游廊: covered corridor along a polyline.
export function corridor(points, { crossing, w = 2.4, h = 2.8, colMat = MAT.columnGreen, roofMat = MAT.tile } = {}) {  // 绿柱灰顶的回廊 (86 版北京大观园)
  const g = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i], [x1, z1] = points[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
    const seg = new THREE.Group();
    const n = Math.max(1, Math.round(len / 3));
    for (let k = 0; k <= n; k++) for (const s of [-1, 1]) seg.add(at(cyl(0.12, h, colMat, 8), -len / 2 + (k / n) * len, h / 2 + 0.3, s * w / 2));
    const floor = at(box(len + 0.3, 0.3, w + 0.4, MAT.stone), 0, 0.15, 0);
    const bay = crossing?.[i];
    if (bay !== undefined) floor.userData.walkSlab = {w:len+0.3,d:w+0.4,h:0.3};
    seg.add(floor);
    for (const s of [-1, 1]) {
      seg.add(at(perBay(box(len, 0.3, 0.2, MAT.beam), n), 0, h + 0.15, s * w / 2));
      // Leave a complete bay between posts for the crossing; retain both side benches.
      const bench = (start,end) => {
        if (end <= start) return;
        const width = (end-start)*len/n, x = (start+end)*len/(2*n)-len/2;
        seg.add(at(box(width,0.08,0.35,MAT.redRail),x,0.85,s*w/2));
        seg.add(at(box(width,0.25,0.06,MAT.redRail),x,0.685,s*w/2));
        for (let k = start; k < end; k++) for (const t of [0.2, 0.8])
          seg.add(at(box(0.1, 0.51, 0.25, MAT.redRail), (k + t) * len / n - len / 2, 0.555, s*w/2));
      };
      if (bay === undefined) bench(0,n);
      else {
        bench(0,bay); bench(bay+1,n);
        const step = at(box(len/n,0.15,0.4,MAT.stone),(bay+0.5)*len/n-len/2,0.075,s*(w/2+0.4));
        step.userData.walkSlab = {w:len/n,d:0.4,h:0.15};
        seg.add(step);
      }
      for (let k = 0; k < n; k++) {
        const hl = new THREE.Mesh(new THREE.PlaneGeometry(len / n - 0.24, 0.3), colMat === MAT.columnGreen ? MAT.hangLatticeGreen : MAT.hangLattice);
        hl.position.set(-len / 2 + (k + 0.5) * (len / n), h - 0.15, s * w / 2); seg.add(hl);
      }
    }
    const r = roof(len + 0.6, w + 1.6, 1.1, 'juanpeng', roofMat, { overhang: 0.8, gableMat: MAT.wall, eaveTiles: false });
    r.position.y = h + 0.3;
    r.children.filter((c) => c.geometry?.type === 'ShapeGeometry').forEach((c) => (c.visible = false));
    seg.add(r);
    seg.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    seg.rotation.y = -ang;
    g.add(seg);
  }
  return g;
}

// 望柱柱头，束颈上收成莲苞。共用低面数旋转体，转折处只用一根望柱。
const LOTUS_FINIAL = new THREE.LatheGeometry(
  [[0.09, 0], [0.075, 0.045], [0.115, 0.085], [0.107, 0.145], [0.065, 0.19], [0, 0.235]]
    .map(([x, y]) => new THREE.Vector2(x, y)), 10);

// White stone balustrade along a polyline.
export function balustrade(points, { h = 0.9, mat = MAT.marble } = {}) {
  const g = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i], [x1, z1] = points[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
    const seg = new THREE.Group();
    const stone = mat === MAT.marble;
    seg.add(at(rbox(len, 0.12, 0.18, mat, 0.025), 0, h - 0.1, 0));
    seg.add(at(box(len, 0.35, 0.12, mat), 0, 0.25, 0));
    if (stone) {
      seg.add(at(box(len, 0.09, 0.19, mat), 0, 0.045, 0));
      seg.add(at(box(len, 0.065, 0.17, mat), 0, 0.45, 0));
    }
    const n = Math.max(1, Math.round(len / 1.6));
    for (let k = 0; k <= n; k++) {
      const x = -len / 2 + (k / n) * len;
      if (stone && k < n && h > 0.65) {
        const stemH = h - 0.64;
        seg.add(at(cyl(0.055, stemH, mat, 8), x + len / (2 * n), 0.48 + stemH / 2, 0));
      }
      if (k === 0 && i > 0) continue;
      if (k === n && i === points.length - 2 && x1 === points[0][0] && z1 === points[0][1]) continue;
      const postH = h + (stone ? 0.035 : 0.15);
      seg.add(at(box(0.2, postH, 0.2, mat), x, postH / 2, 0));
      if (stone) {
        seg.add(at(box(0.255, 0.14, 0.255, mat), x, 0.07, 0));
        seg.add(at(box(0.235, 0.06, 0.235, mat), x, postH, 0));
        seg.add(at(new THREE.Mesh(LOTUS_FINIAL, mat), x, postH + 0.03, 0));
      }
    }
    seg.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    seg.rotation.y = -ang;
    g.add(seg);
  }
  return g;
}

// Stone arch bridge spanning `span` along x.
export function archBridge({ span = 12, w = 3.6, rise = 2.4, mat = MAT.stone, rail = MAT.marble } = {}) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  const N = 24;
  s.moveTo(-span / 2 - 2, -1.5);
  for (let i = 0; i <= N; i++) { const t = i / N; const x = -span / 2 - 2 + t * (span + 4); s.lineTo(x, rise * Math.sin(t * Math.PI) * 0.9 + 0.3); }
  s.lineTo(span / 2 + 2, -1.5);
  const hole = new THREE.Path();
  hole.moveTo(-span * 0.32, -1.6);
  for (let i = 0; i <= N; i++) { const t = i / N; hole.lineTo(-span * 0.32 + t * span * 0.64, -1.6 + Math.sin(t * Math.PI) * (rise + 0.6)); }
  hole.lineTo(span * 0.32, -1.6);
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  geo.translate(0, 0, -w / 2);
  g.add(new THREE.Mesh(geo, mat));
  for (const sz of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([-span / 2 - 2 + t * (span + 4), sz * (w / 2 - 0.15)]); }
    for (let i = 0; i < 8; i++) {
      const [xa, za] = pts[i], [xb] = pts[i + 1];
      const ya = rise * Math.sin(((xa + span / 2 + 2) / (span + 4)) * Math.PI) * 0.9 + 0.3;
      const yb = rise * Math.sin(((xb + span / 2 + 2) / (span + 4)) * Math.PI) * 0.9 + 0.3;
      const seg = box(Math.hypot(xb - xa, yb - ya), 0.6, 0.18, rail);
      seg.position.set((xa + xb) / 2, (ya + yb) / 2 + 0.35, za);
      seg.rotation.z = Math.atan2(yb - ya, xb - xa);
      g.add(seg);
    }
  }
  return g;
}

// 折带朱栏板桥: zigzag flat plank bridge with red railings, through points.
export function zigzagBridge(points, { w = 1.8, y = 0.5, rail = MAT.redRail, deck = MAT.wood } = {}) {
  const g = new THREE.Group();
  g.userData.walkBridge = { points, w, y: y + 0.1 };
  // Meet the two handrails on the angle bisector. Extending each segment
  // by a whole deck width used to bar the path at right-angle bends.
  const normals = points.slice(1).map(([x,z], i) =>
    new THREE.Vector2(points[i][1]-z, x-points[i][0]).normalize());
  for (const side of [-1,1]) {
    const edge = points.map(([x,z],i) => {
      const n = normals[i] || normals[i-1], prev = normals[i-1] || n;
      const offset = n.clone().add(prev).multiplyScalar(side*w/2 / Math.max(0.4, 1+n.dot(prev)));
      return [x+offset.x,z+offset.y];
    });
    for (let i = 1; i < edge.length; i++) {
      const [x,z] = edge[i-1], dx = edge[i][0]-x, dz = edge[i][1]-z;
      const len = Math.hypot(dx,dz), count = Math.max(1,Math.ceil(len/1.3));
      g.add(at(box(len,0.08,0.08,rail),x+dx/2,y+0.9,z+dz/2,-Math.atan2(dz,dx)));
      for (let k = i === 1 ? 0 : 1; k <= count; k++)
        g.add(at(box(0.08,0.9,0.08,rail), x+dx*k/count,y+0.45,z+dz*k/count));
    }
  }
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i], [x1, z1] = points[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
    const seg = new THREE.Group();
    seg.add(at(box(len + w, 0.2, w, deck), 0, y, 0));
    const nPost = Math.max(1, Math.round(len / 3));
    for (let k = 0; k <= nPost; k++) seg.add(at(cyl(0.1, 2.2, MAT.dark, 6), -len / 2 + (k / nPost) * len, y - 1.0, 0));
    seg.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    seg.rotation.y = -ang;
    g.add(seg);
  }
  return g;
}

// Bamboo/wicker fence (青篱) along a polyline.
export function fence(points, { h = 1.3, mat = MAT.bamboo } = {}) {
  const g = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i], [x1, z1] = points[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(z1 - z0, x1 - x0);
    const seg = new THREE.Group();
    const n = Math.round(len / 0.35);
    const geo = new THREE.CylinderGeometry(0.04, 0.05, h, 4);
    for (let k = 0; k <= n; k++) seg.add(at(new THREE.Mesh(geo, mat), -len / 2 + (k / n) * len, h / 2, 0));
    for (const yy of [0.4, 0.95]) seg.add(at(box(len, 0.06, 0.06, mat), 0, yy, 0));
    seg.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    seg.rotation.y = -ang;
    g.add(seg);
  }
  return g;
}

// Simple rock made from a jittered icosahedron (fallback & filler for AI rocks).
export function rock(size = 1, seed = 1, mat) { return taihuRock(size, seed, { mat }); }
