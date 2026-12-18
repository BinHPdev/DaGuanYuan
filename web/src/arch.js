import { buildStair } from './towerStairs.js';
// Procedural kit of Qing-style garden architecture. Every builder returns a THREE.Group
// whose local origin is the ground centre of the structure and whose front faces +z.
import * as THREE from 'three';
import * as T from './textures.js';
import { taihuRock, preloadVariants } from './rocks.js';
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
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTpW = (modelMatrix * vec4(transformed, 1.0)).xyz;' +
          ' vTpN = normalize(mat3(modelMatrix) * objectNormal);'
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vTpW; varying vec3 vTpN;' +
          ' uniform float uTpScale;' +
          '\nfloat tpHash(float n){ return fract(sin(n) * 43758.5453); }'
      )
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
    if (parts.vertex) sh.vertexShader = parts.vertex(sh.vertexShader);
    if (parts.uv) sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 silkUV;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nsilkUV=uv;');
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + AW_GLSL + (parts.common || ''));
    fs = parts.replaceMap
      ? fs.replace('#include <map_fragment>', parts.replaceMap)
      : fs.replace(
          '#include <map_fragment>',
          '#include <map_fragment>\nfloat awRough = -1.0;\n' + (parts.map || '')
        );
    if (parts.replaceMap) fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\nfloat awRough = -1.0;\n' + (parts.map || ''));
    fs = fs.replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nif (awRough >= 0.0) roughnessFactor = awRough;\n' +
        (parts.rough || '')
    );
    if (parts.normal) fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + parts.normal);
    if (parts.emissive) fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + parts.emissive);
    if (parts.specular) fs = fs.replace('#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\nmaterial.specularColor *= ' + parts.specular + '; material.specularColorBlended *= ' + parts.specular + ';');
    const bounce = ['tile','rg','gz','timberEnds'].includes(key) ? ''
      : key === 'ptEave' ? eaveBounce : shadeBounce;
    fs=fs.replace('#include <opaque_fragment>',(parts.lacquer ? bounce+(parts.finish || '') : (parts.finish || '')+bounce)+'\n#include <opaque_fragment>');
    sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'aw' + key;
  return mat;
}

// Limit the broad daylight shoulder before AgX and the aerial grade.
// Keep skylight diffuse even when Three substitutes scene.environmentIntensity.
const clayLight = `
float clayShoulder(float x) {
  float excess = max(x-0.145,0.0);
  return x-excess*excess/(0.052+excess);
}`;
const matteClay = `outgoingLight = totalDiffuse + totalEmissiveRadiance
  + 0.12*reflectedLight.directSpecular + 0.12*reflectedLight.indirectSpecular;`;

// All levels use four rows by four courses. Near UVs carry a whole-period
// offset so the normal map only adds lap relief to the modelled cross-section.
function tileWeather(mat) {
  mat.userData.roofTile = true;
  mat.defines = { ...mat.defines, WET_RMIN: '0.84', WET_SHEEN_K: '0.12' };
  return shade(mat, 'tile', {}, {
    vertex: vs => vs
      .replace('#include <common>', '#include <common>\nattribute float ridgeRun; varying float vRidgeRun;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRidgeRun = ridgeRun;'),
    common: clayLight + 'varying float vRidgeRun;',
    specular: '0.08',
    finish: `${matteClay}
    if(vMapUv.y<240.0 && diffuseColor.g<0.32) {
      // Neutralise sky bounce after direct + environment lighting. Keep night black.
      float luma = dot(outgoingLight,vec3(0.22,0.71,0.07));
      // Measure incident light independently of the pan pigment. Compress
      // daylight in shade around 0.10 linear, preserving black at night.
      float daylight = 0.0;
      #if NUM_DIR_LIGHTS > 0
        daylight = smoothstep(3.0,7.0,directionalLights[0].color.g);
      #endif
      float incident = reflectedLight.directDiffuse.g/max(diffuseColor.g,0.001);
      float shade = max(backSlope,daylight*(1.0-smoothstep(0.08,0.65,incident)));
      float lifted = 0.1265*luma/(0.007+luma);
      float sunlit = clayShoulder(1.22*luma);
      float value = mix(sunlit,lifted,shade)*patina;
      // Apply after the daylight shoulder so it cannot flatten the roll crests.
      value *= mix(1.015,1.035,shade)*(1.0+rollTone);
      value *= 1.0-rootAO*mix(0.16,0.09,shade);
      float shadeK = 1.0-smoothstep(0.035,0.15,luma);
      vec3 clay = mix(outgoingLight,vec3(luma),0.88+0.08*shadeK);
      vec3 tint = mix(vec3(1.020,1.0,0.947),vec3(1.018,1.0,0.936),shadeK);
      clay *= mix(tint,vec3(0.88,1.0,0.54),mossK)+warmK*vec3(0.068,0.012,-0.058);
      outgoingLight = clay * (value / max(1e-7,dot(clay,vec3(0.22,0.71,0.07))));
    } else if(vMapUv.y>240.0) {
      if (vMapUv.x>4.5) outgoingLight *= 0.42;
      float peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
      float excess=max(0.0,peak-0.105);
      outgoingLight *= (0.105+0.055*excess/(0.055+excess))/max(0.105,peak);
    }`,
    map: `
    float backSlope = 0.0;
    float patina = 1.0;
    float rollVisibility = 1.0;
    float rollTone = 0.0;
    float mossK = 0.0, warmK = 0.0;
    float courseWidth = fwidth(vMapUv.y)*4.0;
    // Four pitches per atlas repeat. Share the continuous UV footprint with snow.
    float footprint = fwidth(vMapUv.x)*4.0;
    float pitchPx = 1.0/max(footprint,1e-5);
    float resolvedRoll = smoothstep(1.5,3.0,pitchPx);
    float panK = 0.0, lap = 0.0, mortar = 0.0;
    float rootAO = 0.0;
    {
      float grit = awN(wpW.xz*36.0 + wpW.y);
      float cloud = awN(wpW.xz*0.31 + wpW.y*0.04);
      float closeK = 1.0-smoothstep(10.0,23.0,length(vViewPosition));
      // Ends skip the roof's weathering. Drip U runs from centre to rim.
      if (vMapUv.y>240.0) {
        vec2 p = vMapUv-vec2(0.0,256.0);
        if (p.x>2.0) {
          float edge = smoothstep(3.73,3.98,p.x);
          float ao = smoothstep(-0.65,0.0,p.y);
          diffuseColor.rgb = vec3(0.155,0.154,0.145)*(1.02+0.10*grit-0.16*edge-0.08*ao);
        } else {
          float r=length(p);
          float petal=0.39+0.10*cos(6.0*atan(p.y,p.x+0.00001));
          float line=min(abs(r-petal),min(abs(r-0.70),abs(r-0.14)));
          float relief=1.0-smoothstep(0.02,0.065+fwidth(r),line);
          float bead = smoothstep(0.66,0.78,r)*(1.0-smoothstep(0.88,0.93,r));
          diffuseColor.rgb=vec3(0.087,0.085,0.078)*(0.88+0.10*grit+0.08*cloud+0.32*bead
            +0.18*relief*closeK);
        }
      } else {
        // A 64-period offset marks the large hall without another material.
        vec2 tile = vec2(vMapUv.x,mod(vMapUv.y,64.0))*4.0;
        float runM = tile.y * 0.30;
        // Keep a broad fundamental when mip filtering loses the clay profile.
        // At 5–8 px/pitch the narrow fillets and normals contribute less.
        float detailK = smoothstep(8.0,18.0,pitchPx);
        rollVisibility = resolvedRoll*mix(0.36,1.0,detailK);
        rollTone = -resolvedRoll*mix(0.23,0.34,detailK)*cos(6.2831853*tile.x);
        // Average the baked cavity colour as well as procedural edges.
        diffuseColor.rgb = mix(vec3(0.060,0.059,0.052),diffuseColor.rgb,rollVisibility);
        float row = floor(tile.x);
        float offset = abs(fract(tile.x)-0.5);
        // A pan straddles the UV wrap. Both halves share its index.
        float pan = floor(tile.x+0.5);
        float inPan = step(0.21,offset);
        float id = mix(row,pan,inPan);
        float phase = 0.20*mod(id,2.0)+0.06*awH(vec2(id,7.1));
        phase = mix(phase+0.07*pow(offset/0.21,2.0),0.54+0.12*awH(vec2(pan,5.4)),inPan);
        tile.y += phase;
        lap = fract(tile.y+0.4)-0.4;
        row = id+inPan*419.0;
        float fired = awH(vec2(row,floor(tile.y)));
        float fine = resolvedRoll*(1.0-smoothstep(0.24,0.76,courseWidth));
        float blur = clamp(0.45*footprint,0.008,0.10);
        panK = smoothstep(0.21-blur,0.21+blur,offset)*rollVisibility;
        rootAO = panK*(1.0-smoothstep(0.25,0.35,offset));
        float strip = 0.06*(awH(vec2(row,19.3))-0.5)*(2.0*awN(vec2(row,runM/2.8))-1.0);
        // Metre-scale deposits survive all LODs, independent of tile resolution.
        vec2 stainUV = wpW.xz*0.57 + wpW.y*0.09;
        float old = smoothstep(0.54,0.71,awN(stainUV)+0.19*(awN(stainUV*3.7)-0.5));
        float dampEdge = 1.0-smoothstep(0.65,1.18,min(runM/0.50,vRidgeRun/0.60));
        float grain = (grit-0.5)*(1.0-smoothstep(0.01,0.035,length(fwidth(wpW))));
        warmK = fine*step(0.94,awH(vec2(row+71.0,floor(tile.y))));
        patina = (1.065+strip*resolvedRoll-0.25*old-0.19*dampEdge+0.12*grain)
               * (1.0+fine*0.45*(fired-0.5)-0.055*warmK);
        // Filter the 20 mm lap and its 40 mm upper bevel together.
        float aa = clamp(courseWidth*0.5,0.003,0.17);
        mortar = (1.0-smoothstep(0.033-blur,0.033+blur,abs(offset-0.21)))*detailK;
        float joint = smoothstep(-0.067-aa,-0.067+aa,lap)-smoothstep(-aa,aa,lap);
        float bevel = smoothstep(-aa,aa,lap)-smoothstep(0.0,0.133+aa,max(0.0,lap));
        patina *= 1.0+fine*(1.0-mortar)*(-0.42*joint+0.21*bevel)+0.08*mortar;
        // One soft 2–6 cm deposit per 12 cm cell, at most 19.64% coverage.
        vec2 patchUV = wpW.xz/0.12;
        vec2 cell = floor(patchUV);
        vec2 center = 0.25+0.5*vec2(awH(cell),awH(cell+7.3));
        float radius = mix(0.010,0.030,awH(cell+21.7));
        float dust = 1.0-smoothstep(0.35*radius,radius,length(fract(patchUV)-center)*0.12);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.076,0.068,0.058),0.12*dust*closeK);
        // One broken deposit per 3.5 m, restricted to the lower half.
        float along = runM+3.5*awH(vec2(pan,32.7));
        vec2 slot = vec2(pan,floor(along/3.5));
        float span = 0.30+0.90*awH(slot+9.1);
        float centerM = 0.7+2.1*awH(slot+21.0);
        float distM = abs(mod(along,3.5)-centerM)+0.08*(grit-0.5);
        float lower = 1.0-smoothstep(0.44,0.50,runM/max(0.01,runM+vRidgeRun));
        mossK = inPan*panK*lower
              *(1.0-smoothstep(0.5*span-0.08,0.5*span+0.08,distM));
      }
      awRough=0.90+0.04*grit;
    }`,
    normal: `
    #ifdef USE_NORMALMAP_TANGENTSPACE
      if(vMapUv.y >= 128.0) {
        float t = lap;
        float edge = clamp(courseWidth*0.4,0.009,0.10);
        float slope = 0.48*smoothstep(-edge,edge,t)*(1.0-smoothstep(0.0,0.133,t))
                    -0.024/edge*(1.0-smoothstep(0.0,edge,abs(t)));
        if (vMapUv.y>240.0 && vMapUv.x>2.0) {
          normal = normalize(vNormal)*faceDirection;
        } else if (vMapUv.y>240.0) {
          // A 4 mm flower and concentric beads on the clay face only.
          vec2 p = vMapUv-vec2(0.0,256.0);
          float r = length(p);
          float a = atan(p.y,p.x+0.00001);
          float flower = r-0.39-0.10*cos(6.0*a);
          float ring = r-(r>0.44 ? 0.70 : 0.14);
          float d = abs(flower)<abs(ring) ? flower : ring;
          vec2 grad = p/max(r,0.01);
          if(abs(flower)<abs(ring)) grad += vec2(-grad.y,grad.x)*0.6*sin(6.0*a)/max(r,0.2);
          float k = (1.0-smoothstep(0.02,0.13,fwidth(r))) * (1.0-smoothstep(0.0,0.09,abs(d)));
          normal = normalize(tbn*vec3(grad*clamp(d*24.0,-1.0,1.0)*k,1.0));
        }
        else {
          vec2 grain=wpW.xz+wpW.y*vec2(0.37,-0.29);
          float strength=0.10*(1.0-smoothstep(0.006,0.02,length(fwidth(grain))));
          vec2 chips=vec2(awN(grain*26.0),awN(grain*26.0+5.3))-0.5;
          normal=normalize(tbn*vec3(vec2(0.0,slope*(1.0-mortar)*0.85*(1.0-smoothstep(7.0,15.0,length(vViewPosition))))+chips*strength,1.0));
        }
      }
    #endif`,
  });
}

// 灰塑 ridges (正脊 / 垂脊 / 戗脊): fine grey plaster with a light dusting on top.
function ridgeWeather(mat, tone = 0) {
  mat.userData.ridgeCap = tone !== 2;
  mat.envMapIntensity = 0.06;
  mat.defines = { ...(mat.defines || {}), WET_RMIN: '0.84', WET_SHEEN_K: '0.0' };
  return shade(mat, 'rg', {}, {
    uv: true,
    common: clayLight + 'varying vec2 silkUV;',
    specular: '0.08',
    finish: `${matteClay}
    if (diffuseColor.g<0.29) {
      float luma = dot(outgoingLight,vec3(0.22,0.71,0.07));
      float value = clayShoulder((silkUV.y>=2.0 ? 1.22 : 0.83)*luma);
      #if NUM_DIR_LIGHTS > 0
        float day = smoothstep(3.0,7.0,directionalLights[0].color.g);
        float incident = reflectedLight.directDiffuse.g/max(diffuseColor.g,0.001);
        // Overcast snow uses a weaker sun. Retain diffuse fill on the vertical wall.
        bool hipWall = silkUV.y>=2.0 && silkUV.y<4.0;
        if (hipWall) day = smoothstep(0.45,1.4,directionalLights[0].color.g);
        float shade = day*(1.0-smoothstep(0.08,0.65,incident));
        value = mix(value,(hipWall ? 0.155 : 0.11)*luma/(0.007+luma),shade);
      #endif
      outgoingLight = mix(outgoingLight,vec3(luma),0.94)*vec3(1.03,1.0,0.94)
        * (value/max(luma,1e-7))*courseTone;
    }`,
    map: `float courseTone = 1.0;
    {
      // Ridge and hip caps carry metres along the curve in this UV band.
      if (silkUV.y > 4.0) {
        float lap = silkUV.x / 0.32;
        float aa = max(0.01, fwidth(lap));
        float joint = 1.0-smoothstep(0.012,0.035+aa,abs(fract(lap+0.5)-0.5));
        diffuseColor.rgb *= 1.0-0.35*joint*(1.0-smoothstep(0.1,0.6,aa));
      }
      vec2 grainUV = (wpW.xz + wpW.y*vec2(0.73,-0.67))*52.0;
      float grain = (awN(grainUV)-0.5)*(1.0-smoothstep(0.5,1.4,length(fwidth(grainUV))));
      diffuseColor.rgb *= 1.0 + 0.12*grain;
      float cloud = awN(wpW.xz*0.31 + wpW.y*0.04);
      courseTone = 0.93+0.24*(smoothstep(0.21,0.79,cloud)-0.5)+0.09*grain;
      // Hard, downward-facing bevels and the recessed 当沟 receive less sky.
      if (silkUV.y < -0.5 && silkUV.y > -9.0) {
        courseTone *= silkUV.y > -2.5 ? 0.66 : silkUV.y > -4.5 ? 0.91 : 1.0;
      }
      // The wall of a hip ridge lies below the bright cap. Keep beasts distinct.
      if (silkUV.y < -10.0) courseTone *= 0.42;
      else if (silkUV.y >= 2.0 && silkUV.y < 4.0) courseTone *= 0.82;
      else if (silkUV.y >= 0.0 && silkUV.y < 2.0) courseTone *= 0.62;
      else if (silkUV.y >= 5.0) courseTone *= 1.12;
      courseTone *= mix(0.44,1.0,smoothstep(-0.65,-0.08,wnW.y));
      awRough = 0.985 + 0.03*grain;
    }`,
  });
}

// Add diffuse bounce only in daylight shadows, retaining the mortar contrast.
const columnBounce = `
#if NUM_DIR_LIGHTS > 0
  {
    float day = smoothstep(2.0,6.0,directionalLights[0].color.g);
    float low = 1.0-smoothstep(0.025,0.15,max(outgoingLight.r,outgoingLight.g));
    outgoingLight += 1.15*day*low*(0.24*diffuseColor.rgb+vec3(0.006));
  }
#endif
`;
const daylightBounce = fill => `
#if NUM_DIR_LIGHTS > 0
  {
    float day = smoothstep(2.0,6.0,directionalLights[0].color.g);
    float incident = dot(reflectedLight.directDiffuse,vec3(1.0))/max(0.001,dot(diffuseColor.rgb,vec3(1.0)));
    float low = (1.0-smoothstep(0.025,0.15,max(outgoingLight.r,outgoingLight.g)))
              * (1.0-smoothstep(0.04,0.42,incident));
    outgoingLight += 1.15*day*low*(${fill});
  }
#endif
`;
const shadeBounce = daylightBounce('0.36*diffuseColor.rgb+vec3(0.016)');
// Fade the extra timber fill out in deep shade, before the painted midtones.
const eaveBounce = daylightBounce(
  '0.36*diffuseColor.rgb+vec3(0.016)+vec3(0.013,0.013,0.012)*(1.0-smoothstep(0.004,0.032,max(outgoingLight.r,outgoingLight.g)))'
);
const brickBounce = daylightBounce(
  '0.52*mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(0.333))),0.75)+vec3(0.020,0.024,0.023)'
);
const pierBounce = daylightBounce(
  '0.68*mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(0.333))),0.75)+vec3(0.027,0.031,0.030)'
);
// Compress strong direct reflections before AgX desaturates red lacquer.
const redShoulder = `if(diffuseColor.r>2.0*diffuseColor.g) {
  float r = outgoingLight.r;
  float excess = max(0.0,r-0.108);
  float shoulder = min(r,0.108)+0.088*excess/(0.088+excess);
  // Bound neutral sky fill before AgX. Keep the warm channels in proportion in shade.
  vec2 tint = mix(vec2(.205,.162),vec2(.107,.087),smoothstep(.055,.168,shoulder));
  outgoingLight = shoulder*vec3(1.,mix(tint,clamp(outgoingLight.gb/max(r,.001),tint*.8,tint*1.2),.28));
}`;

const woodScan = texSet('arch/wood_peeling_paint_weathered');
function lacquerWeather(mat, { foot = 0, paint = 1, key = '' } = {}) {
  const greenColumn = key==='greenColumn', rail = key==='r';
  const gallery = key==='gallery';
  const gate = key.startsWith('gate'), leaf = key.startsWith('gateLeaf');
  const green = greenColumn || key.endsWith('Green');
  const column = foot && paint && !rail;
  const wearFinish = `
    ${greenColumn ? '' : `
    // Keep the palace lacquer calibration outside the Yihong enclosure.
    float courtRed = float(all(lessThan(abs(wpW.xz-vec2(98.,76.)),vec2(20.,18.))));
    outgoingLight *= mix(1.,.84,courtRed)*(1.+.19*(awN(vec2(wpW.x+wpW.z,wpW.y*1.42))-.5));
    outgoingLight *= 1.-.37*smoothstep(.75,1.,vMapUv.y);`}
    float greyWear = dot(outgoingLight,vec3(.22,.71,.07));
    outgoingLight = mix(outgoingLight,.69*mix(outgoingLight,greyWear*vec3(1.24,1.,.83),.22),splash);
    // Use the local, already weathered paint as the light meter. No ambient floor.
    const vec3 wearY = vec3(.2126,.7152,.0722);
    const vec3 earth = vec3(1.42,.94,.67);
    float paintY = dot(outgoingLight,wearY);
    float groundY = paintY*${greenColumn ? '1.73' : 'min(1.78,1.14+10.8*paintY)'};
    float over = max(groundY-.075,0.);
    groundY -= over*over/(.025+over);
    vec3 exposedGround = groundY*earth/dot(earth,wearY);
    outgoingLight = mix(outgoingLight,exposedGround,chip)*(1.-.26*curl);`;
  const greenFinish = `{
    float rawG = outgoingLight.g*${gate ? '1.24' : '.90'};
    float excess = max(0.,rawG-${gate ? '.064' : '.047'});
    float g = rawG-excess*excess/(${gate ? '.026' : '.024'}+excess);
    outgoingLight = g*mix(vec3(.54,1.,.64),outgoingLight/max(.001,outgoingLight.g),.12);
  }`;
  return shade(mat, 'lq'+foot+paint+(gate || greenColumn || rail || gallery ? key : ''), { uWd: { value: woodScan.map }, uWdN: { value: woodScan.normal } }, {
    lacquer: !!paint,
    specular: rail ? '0.035' : paint ? '0.09' : null,
    finish: paint ? (column || gallery ? columnBounce : '') + (green ? greenFinish : redShoulder)
      + (gallery ? 'outgoingLight *= .84*(.94+.12*awN(vec2(wpW.x+wpW.z,wpW.y*1.42)));' : '')
      + (column ? wearFinish : '') + (gate ? leaf ? `
        outgoingLight *= boardTone * ${green ? 'vec3(1.05,1.18,1.17)' : 'vec3(1.)'};
        outgoingLight = mix(outgoingLight,dot(outgoingLight,vec3(.21,.72,.07))*vec3(.75,.56,.39),silt*.88);
      ` : green ? 'outgoingLight *= vec3(.91,1.03,1.01);' : 'outgoingLight *= .86;' : '') : null,
    common: `uniform sampler2D uWd, uWdN;
      vec3 awTpW(){ vec3 b = pow(abs(normalize(wnW)), vec3(4.0)); return b / (b.x + b.y + b.z); }`,
    map: `vec3 awTp = awTpW();
    ${leaf ? 'float boardTone, silt, bevel;' : ''}
    ${column ? 'float splash, chip, curl;' : ''}
    {
      vec2 uX = vec2(wpW.y * 0.8, wpW.z * 1.6), uZ = vec2(wpW.y * 0.8, wpW.x * 1.6), uY = wpW.xz * 1.2;
      vec3 sd = texture2D(uWd, uX).rgb * awTp.x + texture2D(uWd, uY).rgb * awTp.y + texture2D(uWd, uZ).rgb * awTp.z;
      float sl = dot(sd, vec3(0.33));
      // Recover metres per UV from the surface gradients, even after static batching.
      float metres = length(vec2(dFdx(wpW.y),dFdy(wpW.y))) / max(length(vec2(dFdx(vMapUv.y),dFdy(vMapUv.y))),0.00001);
      float foot = ${foot ? '1.0-smoothstep(0.10,0.35,vMapUv.y*metres)' : '0.0'};
      ${rail ? `// Pond bridge posts use phased longitudinal UVs at 1.39 m per repeat.
      // Anchor those to the low bridge decks, leaving regular box UVs alone.
      float phased = 1.0-smoothstep(0.01,0.04,abs(metres-1.39));
      foot = mix(foot,1.0-smoothstep(0.80,1.06,wpW.y),phased)
           *smoothstep(0.31,0.50,metres)*(1.0-awTp.y);` : ''}
      float sun = smoothstep(0.38,0.92,dot(wnW,normalize(vec3(0.5,0.3,0.8))));
      float fb = awN(vec2((wpW.x+wpW.z)*5.0,wpW.y*3.0));
      vec3 paint = diffuseColor.rgb;
      vec3 faded = paint.r>paint.g ? vec3(0.116,0.015,0.011) : vec3(0.022,0.060,0.046);
      paint = mix(paint,faded,${rail ? '0.30*sun*(0.65+0.35*fb)' : paint ? '0.16*max(foot,sun)*fb' : '0.0'});
      // The old ground absorbs some diffuse light under the lacquer.
      paint *= ${paint ? '0.68*(0.965+0.07*fb)' : '0.92+0.16*fb'};
      ${greenColumn ? `float exposed=sun*(1.0-smoothstep(8.0,20.0,length(vViewPosition)));
      float grey=dot(paint,vec3(0.21,0.72,0.07));
      paint=mix(paint,vec3(grey),0.10*exposed);
      paint=mix(paint,vec3(0.069,0.112,0.089)*0.32,exposed*(0.13+0.13*fb));` : ''}
      float bare = smoothstep(0.13,0.23,sl)*max(foot,0.5*sun)*${paint ? '0.38' : '0.0'};
      diffuseColor.rgb = mix(paint,paint*vec3(.76,.64,.55),bare) * ${column ? '1.0' : '(1.0-0.35*foot)'};
      ${column ? `// Recover shaft dimensions from the UV Jacobian after batching.
      vec2 du = vec2(dFdx(vMapUv.x),dFdy(vMapUv.x));
      vec2 dv = vec2(dFdx(vMapUv.y),dFdy(vMapUv.y));
      float jac = max(abs(du.x*dv.y-du.y*dv.x),1e-9);
      float shaftH = abs(dFdy(wpW.y)*du.x-dFdx(wpW.y)*du.y)/jac;
      float height = vMapUv.y*shaftH;
      float wear = smoothstep(1.6,2.,shaftH)*(1.-awTp.y);
      float tide = .18*(awN(wpW.xz*9.)-.5)+.07*(fb-.5);
      splash = wear*(1.-smoothstep(.60,.90,height-tide*max(0.,1.-abs(height-.75)/.15)));
      vec3 tangentU = dFdx(wpW)*dv.y-dFdy(wpW)*dv.x;
      float girth = max(.5,length(tangentU)/jac);
      vec2 axisXZ = wpW.xz-normalize(wnW.xz+vec2(1e-6))*girth*.159155;
      float seed = awH(floor(axisXZ*2.+.5));
      // Stagger the second patch around the shaft, favouring the sunny side up high.
      float row = step(.355,height);
      float upper = row*step(.72,seed);
      float centre = mix(.225+.02*seed,.48+.035*seed,row)+upper*(.28+.38*fract(seed*17.));
      float phase = .24*(seed-.5)+row*mix(.26*fract(seed*13.)-.13,.44,step(.55,seed));
      float along = (fract(vMapUv.x-phase+.5)-.5)*girth;
      vec2 pt = vec2(along,height-centre);
      float rag = .72*(awN(pt*54.+seed*11.)-.5)+.42*(awN(pt*127.+4.8)-.5);
      float radius = .055+.015*fract(seed*19.+row*.37);
      float halfH = .09+.018*fract(seed*23.+row*.61);
      vec2 q = abs(vec2(pt.x+.11*pt.y,pt.y*radius/halfH));
      float edge = max(q.x,q.y+.38*q.x)-radius*(1.+.65*rag);
      float aa = clamp(.36*fwidth(edge),.002,.008);
      float visible = wear*mix(1.,sun,upper);
      chip = visible*(1.-smoothstep(-aa,aa,edge));
      curl = visible*step(q.x,q.y+.38*q.x)*step(0.,pt.y)
        *(1.-smoothstep(.003,.007,abs(edge*halfH/radius-.005)));` : ''}
      ${gate ? leaf ? `
      float board = 5.*vMapUv.x;
      float dist = abs(fract(board+.5)-.5)*.236;
      float aa = max(.0006,.118*fwidth(board));
      float joint = (1.-smoothstep(.004-aa,.004+aa,dist))*min(1.,.006/aa);
      bevel = joint*sign(fract(board+.5)-.5);
      float fibre = awN(vec2(board*24.,wpW.y*1.7)+fb*.36);
      boardTone = (.91+.17*vMapUv.y+.15*(fibre-.5)+.095*(awH(vec2(floor(board),2.))-.5))*(1.-.55*joint);
      vec2 edgeM = min(vMapUv,1.-vMapUv)*vec2(1.18,metres);
      boardTone *= mix(.86,1.,smoothstep(.09,.102,min(edgeM.x,edgeM.y)));
      float splashTip = pow(max(0.,cos(4.4*board+fb)),12.);
      float line = .27+.105*awN(vec2(board*1.3,3.2))+.045*(fibre-.5)+.14*splashTip;
      silt = 1.-smoothstep(line-.045,line+.045,vMapUv.y*metres);
      ` : '' : `
      float cr = abs(awF(vec2(wpW.y * 2.5, (wpW.x + wpW.z) * 7.0)) - 0.5);
      float crack = (1.0 - smoothstep(0.0, 0.014, cr)) * (0.3 + 0.7 * foot) * ${paint ? '1.0' : '0.4'};
      diffuseColor.rgb *= 1.0 - crack * 0.6;`}
      float top = awTp.y * step(0.0, wnW.y);
      ${rail ? `// On a rotated handrail U runs across the 78 mm section.
      vec2 dy = vec2(dFdx(wpW.y),dFdy(wpW.y));
      vec2 du = vec2(dFdx(vMapUv.x),dFdy(vMapUv.x));
      vec2 dv = vec2(dFdx(vMapUv.y),dFdy(vMapUv.y));
      // Solve dy = heightU*du + heightV*dv even on oblique spans.
      vec2 perp = vec2(dv.y,-dv.x);
      float det = dot(du,perp);
      float heightU = abs(det)>1e-10 ? dot(dy,perp)/det : 0.0;
      float alongU = smoothstep(0.045,0.07,abs(heightU));
      float below = mix((1.0-vMapUv.y)*metres,
        (heightU>0.0 ? 1.0-vMapUv.x : vMapUv.x)*abs(heightU),alongU);
      float rim = (1.0-smoothstep(0.006,0.029,below))
          *max(alongU,1.0-smoothstep(0.12,0.32,metres))*(1.0-awTp.y);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.323,0.275,0.246),0.25*max(top,rim));` :
      `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.06, 0.04), top * ${paint ? '0.035' : '0.12'});`}
      awRough = clamp(${greenColumn ? '0.16*exposed+' : ''}mix(0.5, 0.78, awN(wpW.xz * 3.0 + wpW.y * 2.0)) + bare * 0.15 + foot * 0.12 + top * 0.15, 0.0, 1.0);
    }`,
    normal: `{
      vec3 tx = texture2D(uWdN, vec2(wpW.y * 0.8, wpW.z * 1.6)).xyz * 2.0 - 1.0;
      vec3 tz = texture2D(uWdN, vec2(wpW.y * 0.8, wpW.x * 1.6)).xyz * 2.0 - 1.0;
      vec3 nW = inverseTransformDirection(normal, viewMatrix);
      ${leaf ? 'nW += .16*bevel*cross(vec3(0.,1.,0.),wnW);' : ''}
      nW = normalize(nW + ${paint ? '0.018' : '0.35'} * (vec3(0.0, tx.x, tx.y) * awTp.x + vec3(tz.y, tz.x, 0.0) * awTp.z));
      normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
    }`,
  });
}

// 彩画 / 斗拱 / 椽头: soot and dust at low frequency in world space, roughness that varies.
function paintWeather(mat, key = '') {
  return shade(mat, key === 's' || key === 'b' ? 'ptEave' : 'pt', {}, {
    map: `{
      float g1 = awF(wpW.xz * 0.6 + wpW.y * 0.9), g2 = awN(vec2(wpW.x + wpW.z, wpW.y) * 3.0);
      diffuseColor.rgb *= 0.72 + 0.4 * g1;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.05, 1.0, 0.92), 0.25 * g2);
      diffuseColor.rgb *= 1.0-0.16*max(wnW.y,0.0)*g2;
      #ifndef USE_ROUGHNESSMAP
        awRough = 0.64 + 0.26*g2;
      #endif
    }`,
  });
}

// 门窗: actual 5 cm recess on hall panels, with single-plane parallax for distant and legacy panes along the
// view ray; the bars' flanks show at an angle and cast a soft shadow on the paper. At night only the
// paper glows — unevenly (warm centre, dark corners), per-bay random strength, ~1/3 of bays dark —
// so the bars read as black silhouettes.
const glowU = { value: 0 };
function latticeShade(mat, paper, palace = false) {
  const pc = new THREE.Color(paper || '#cfc6b0').multiplyScalar(0.68);
  return shade(mat, palace ? 'palaceLat' : 'lat', { uGlow: glowU, uPaper: { value: pc }, uGlowC: { value: new THREE.Color(0.75, 0.33, 0.1) } }, {
    specular: palace ? '0.08' : '0.35',
    common: 'uniform float uGlow; uniform vec3 uPaper, uGlowC;',
    replaceMap: `float lwPaper = 0.0; vec2 lwUvP = vMapUv;
    {
      bool backing = vMapUv.x>3.5;
      bool layered = vMapUv.x>1.5;
      vec2 paneUV = vMapUv-vec2(backing?4.0:(layered?2.0:0.0),0.0);
      lwUvP = paneUV;
      vec4 L = texture2D(map, paneUV);
      vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
      vec2 s0 = dFdx(paneUV), s1 = dFdy(paneUV);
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
      float lpx = max(length(dFdx(paneUV * lts)), length(dFdy(paneUV * lts)));
      float lmin = smoothstep(1.2, 3.5, lpx);
      vec3 lBase = diffuseColor.rgb;
      float e = texture2D(map, paneUV, 2.0).a;
      vec3 lBarRGB = mix(L.rgb, L.rgb / max(L.a, 0.08), lmin);               // un-premultiply the minified bars
      vec3 lBar = lBase * lBarRGB * mix(mix(0.5, 1.0, smoothstep(0.6, 0.97, e)), 0.85, lmin); // rounded, shadowed bar edges
      vec3 lPap; float lPapG = 0.0;
      vec4 sd = texture2D(map, paneUV + duv * 0.02);
      if (sd.a > 0.5 && lmin < 0.5) lPap = lBase * sd.rgb * 0.4;              // flank of a 2 cm deep bar
      else {
        lwUvP = paneUV + duv * 0.045;
        float shd = texture2D(map, lwUvP + vec2(0.004, 0.012), 3.0).a;
        float pn = 0.9 + 0.1 * awN(lwUvP * vec2(90.0, 160.0)) - 0.06 * awF(lwUvP * vec2(6.0, 9.0));
        lPap = lBase * uPaper * 0.58 * pn * (1.0 - mix(0.65, 0.3, lmin) * clamp(shd * 1.6, 0.0, 1.0));
        lPapG = 1.0 - clamp(shd * 1.2, 0.0, 0.8);
      }
      float lk = mix(step(0.5, L.a), clamp(L.a, 0.0, 1.0), lmin);
      diffuseColor.rgb = mix(lPap, lBar, lk);
      if (layered && length(vViewPosition)<70.0) {
        if (backing) {
          float shadow = texture2D(map,paneUV+vec2(0.012,0.017),2.5).a;
          diffuseColor.rgb = uPaper * (0.46-0.31*shadow);
          lPapG = 0.8-0.6*shadow; lk = 0.0;
        } else {
          if (L.a<0.5) discard;
          diffuseColor.rgb = lBar;
          lk = 1.0;
        }
      } else if (backing) discard;
      lwPaper = lPapG * (1.0 - lk);
    }`,
    map: palace ? 'awRough = 0.93;' : 'awRough = lwPaper > 0.0 ? 0.9 : 0.6;',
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
      // Sun-faded paint.
      diffuseColor.rgb = mix(
        diffuseColor.rgb,
        vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(1.1, 0.9, 0.85),
        0.1 * awF(wpW.xz * 3.0 + wpW.y * 2.0)
      );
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
// Build the two common Taihu libraries alongside the synchronous paint/wood canvases.
export const stonesReady = preloadVariants(() => new Worker(new URL('./rocks.js', import.meta.url), { type: 'module' }));
const materialStart = performance.now();
const tileF = T.tilePBR('#686864');
const lacquerRed = T.woodPBR('#73302a', { lacquer: true }), lacquerGreen = T.woodPBR('#2b4238', { lacquer: true, seed: 8 });
const woodPlain = T.woodPBR('#5e4330', { seed: 11 }), woodDark = T.woodPBR('#4e3828', { seed: 12 });
const pendingLattice = new WeakMap();
export function prepareLattices(root) {
  root.traverseVisible(o => pendingLattice.get(o.material)?.());
}
const PALACE_LEAF = '#542923';
const latticeFor = (pattern, frame, paper, skirt = true, w = 0.8, h = 2.4) => {
  // Many patterns only serve as dimension templates for leafOf. Generate the
  // full-resolution canvas once, before Three selects the first colour program.
  const m = latticeShade(std({ side: THREE.DoubleSide, roughness: 0.75 }), paper, frame === PALACE_LEAF);
  m.onBeforeRender = () => {
    m.map = T.latticePattern(pattern, frame, paper, { skirt, w, h });
    pendingLattice.delete(m);
    delete m.onBeforeRender;
  };
  pendingLattice.set(m, m.onBeforeRender);
  m.userData.lat = [pattern, frame, paper];
  return m;
};

// A leaf's own lattice: same pattern and colours, drawn for the leaf's height/width (bucketed to 0.5)
// so the 棂条 are equal-width and square. 槛窗 leaves (skirt = false) sit on the 槛墙: all 格心, no 裙板.
const LEAF = new Map();
function leafOf(m, w, h, skirt = true) {
  const L = m?.userData?.lat; if (!L) return m;
  const qw = Math.max(0.4, Math.round(w * 5) / 5), qh = Math.max(0.4, Math.round(h * 2.5) / 2.5), key = m.uuid + qw + 'x' + qh + skirt;
  if (!LEAF.has(key)) {
    const x = latticeFor(L[0], L[1], L[2], skirt, qw, qh);
    x.name = (m.name || 'lattice') + (skirt ? 'Door' : 'Win') + qw + 'x' + qh;
    if (m.userData.wettable) wettable(x);
    LEAF.set(key, x);
  }
  return LEAF.get(key);
}
const doorFor = (frame, paper) => {
  const t = T.doorTexture(frame, paper);
  return latticeShade(std({ map: t, side: THREE.DoubleSide, roughness: 0.75 }), t.userData.paper);
};
const painted = (t, o = {}, key = '') =>
  paintWeather(
    std({
      map: t,
      normalMap: t.userData.relief || T.reliefNormal(t, 2.5),
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.75,
      ...(t.userData.orm
        ? { roughness: 1, metalness: 1, roughnessMap: t.userData.orm, metalnessMap: t.userData.orm }
        : {}),
      ...o,
    }),
    key
  );

function greyTile() {
  return tileWeather(std({ ...tileF, color: tileF.color.clone(), side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.15 }));
}

export const MAT = {
  tile: greyTile(),
  tileGreen: greyTile(),
  tileGold: greyTile(),
  thatch: std({ color: '#d3cfc7', roughness: 1, map: T.thatchTexture(), side: THREE.DoubleSide }),
  ridge: ridgeWeather(std({ color: '#5c6062', roughness: 0.99 })),            // 灰塑 ridge body
  eaveTile: ridgeWeather(std({ color: '#64686a', roughness: 0.99 }), 2),     // 檐口 筒瓦/勾头/滴水 (fired clay)
  eaveTileGreen: std({ color: '#64686a', roughness: 0.9 }),
  column: lacquerWeather(std({ ...lacquerRed, roughness: 0.6 }), { foot: 1 }),
  columnPlain: lacquerWeather(std({ ...woodPlain, roughness: 0.8 }), { foot: 1, paint: 0 }), // 并无朱粉涂饰
  columnGreen: lacquerWeather(std({ ...lacquerGreen, roughness: 0.75 }), { foot: 1, key:'greenColumn' }),
  beam: painted(T.beamTexture(), {}, 'b'),
  beamPlain: lacquerWeather(std({ ...woodDark }), { paint: 0, key: 'bp' }),
  lattice: latticeFor('bubujin', '#7c2f2b'),
  latticeGreen: latticeFor('binglie', '#2f5a50', '#cfc6b0'), // 潇湘馆: 冰裂纹
  wall: triplanarPBR(std({}), 'painted_plaster_wall', { scale: 0.3, tint: '#f7f4ec', grime: true, rough: 1.0, stain: 'arch/worn_mossy_plasterwall' }),
  wallMud: shade(std({ map: T.thatchTexture(true), roughness: 1 }), 'earth', {}, {
    replaceMap: `{
      vec2 uvMud=vec2(abs(wnW.x)>abs(wnW.z)?wpW.z:wpW.x,wpW.y);
      if(abs(wnW.y)>0.7) uvMud=wpW.xz;
      float height=length(vec2(dFdx(wpW.y),dFdy(wpW.y)))/max(length(vec2(dFdx(vMapUv.y),dFdy(vMapUv.y))),0.00001);
      float splash=(1.0-smoothstep(0.05,0.40,vMapUv.y*height))*(1.0-abs(wnW.y));
      float fleck=awN(uvMud*52.0);
      diffuseColor.rgb*=texture2D(map,uvMud*0.74).rgb*(0.72+0.32*awF(uvMud*2.4));
      diffuseColor.rgb*=1.0-0.58*splash*smoothstep(0.28,0.64,fleck+splash*0.29);
    }`
  }),
  brick: triplanarPBR(std({}), 'brick_wall_08', { scale: 0.45, tint: '#c3c6c9', key: 'b' }),
  // 虎皮石: 乱石砌 rubble, grey-brown
  tiger: triplanarPBR(std({}), 'arch/stone_wall', {
    scale: 0.42, tint: '#b2aca2', desat: 0.6, rough: 1.0, key: 't',
  }),
  stone: triplanarPBR(std({}), 'concrete_floor_worn_001', { scale: 0.4, tint: '#cbc5b6', grime: true, edge: true }),
  // 汉白玉仅取扫描法线和粗糙度，水平面在世界坐标中错缝铺砌。
  marble: triplanarPBR(std({}), 'marble_rock_02', {
    scale: 0.4, tint: '#c9c5bb', normalScale: 0.31, rough: 0.88, edge: true, key: 'm',
  }),
  wood: lacquerWeather(std({ ...woodPlain }), { paint: 0, key: 'w' }),
  galleryRail: lacquerWeather(std({ ...lacquerRed, roughness: .6 }), { key: 'gallery' }),
  redRail: lacquerWeather(std({ ...lacquerRed, roughness: 0.77 }), { key: 'r', foot: 1 }),
  bamboo: std({ color: '#8a9a50' }),
  gold: std({ color: '#8c7444', metalness: 0.25, roughness: 0.6 }),
  dark: std({ color: '#2a2622' }),
  eave: std({ color: '#392f29', roughness: 0.94, side: THREE.DoubleSide }),
  eaveGreen: std({ color: '#392f29', roughness: 0.94, side: THREE.DoubleSide }),
  soffit: painted(T.soffitTexture(), { side: THREE.DoubleSide }, 's'),
  door: doorFor('#7c2f2b'),
  doorGreen: doorFor('#2f5a50', '#cfc6b0'),
  hangLattice: std({ map: T.hangingLatticeTexture('#7c2f2b'), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }),
  hangLatticeGreen: std({ map: T.hangingLatticeTexture('#2f5a50'), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }),
  beamRich: painted(T.richBeamTexture(), {}, 'r'),
  beamHexi: painted(T.beamPaint('hexi'), { roughness: 0.65 }, 'h'),
  dianban: lacquerWeather(std({ ...lacquerRed }), { key: 'd' }),            // 垫板
  dougong: painted(T.dougongTexture('#3e5c88'), {}, 'd'),
  dougongTop: painted(T.dougongTexture('#3a7468', 52), {}, 'd'),
  kanqiang: triplanarPBR(std({}), 'brick_wall_08', { scale: 0.55, tint: '#bfc2c5', key: 'k' }), // 槛墙: grey brick (86 版)
  paving: triplanarPBR(std({}), 'large_grey_tiles', { scale: 0.42, normalScale: 0.18, tint: '#b9b7b0', joints: true, key: 'pv' }),
  pebble: triplanarPBR(std({}), 'multicolored_pebble_floor', { scale: 0.7 }),
  ridgeDark: ridgeWeather(std({ color: '#5c6062', roughness: 0.99 }), 1),  // 吻兽 / 当沟 / 脊帽: matching 灰塑, matte
  latticePlain: latticeFor('bubujin', '#5e4330'),
  doorPlain: doorFor('#5e4330', '#cfc6b0'),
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
  gateGreen: lacquerWeather(std({ ...lacquerGreen }), { key:'gateGreen' }),
  gateRed: lacquerWeather(std({ ...lacquerRed }), { key:'gateRed' }),
  gateLeafGreen: lacquerWeather(std({ ...lacquerGreen }), { key:'gateLeafGreen' }),
  gateLeafRed: lacquerWeather(std({ ...lacquerRed }), { key:'gateLeafRed' }),
  zanWood: std({ color: '#50331f' }),
  zanFlower: std({ color: '#785739' }),
  doorStud: std({ color: '#8c7444', metalness: 0.4, roughness: 0.5 }),
};
for (const [k, m] of Object.entries(MAT)) if (m && m.isMaterial) m.name = k;
// Warm limewash over the weathered plaster scan.
MAT.wall = triplanarPBR(std({}), 'painted_plaster_wall', {
  scale: 0.3,
  grime: true,
  rough: 1.0,
  scanDesat: 0.9, normalScale: .24,
  stain: 'arch/worn_mossy_plasterwall',
  key: 'cw',
});
function addBounce(mat, bounce, tag) {
  const previous = mat.onBeforeCompile;
  const cache = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => cache() + '|' + tag;
  mat.onBeforeCompile = function(shader,renderer) {
    previous.call(this,shader,renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',bounce+'\n#include <opaque_fragment>');
  };
}
for (const mat of [MAT.brick,MAT.kanqiang,MAT.wall,
  MAT.hangLattice,MAT.hangLatticeGreen,MAT.hangLatticePlain,MAT.zanWood,MAT.zanFlower,MAT.floor,MAT.tiger]) {
  if (mat === MAT.brick) addBounce(mat, pierBounce, 'pierBounce');
  else if (mat === MAT.kanqiang) addBounce(mat, brickBounce, 'brickBounce');
  else if (mat === MAT.wall) addBounce(mat,shadeBounce+`{
    // Keep lit limewash off the shoulder of the daylight grade.
    float lit = smoothstep(.34,.67,dot(outgoingLight,vec3(.2126,.7152,.0722)));
    outgoingLight *= 1.-.16*lit;
    float limeY = dot(outgoingLight,vec3(.2126,.7152,.0722));
    float excessY = max(0.,limeY-.92);
    vec3 lime = outgoingLight*(1.-excessY*excessY/((.24+excessY)*max(limeY,.001)));
    outgoingLight = mix(outgoingLight,mix(lime,dot(lime,vec3(.2126,.7152,.0722))*vec3(1.05,1.,.91),.84),westWall*lit);
    outgoingLight *= mix(vec3(1.),vec3(.742,.673,.60),plasterDamp);
  }`, 'limewash');
  else if (mat===MAT.zanWood || mat===MAT.zanFlower) {
    const flower = mat===MAT.zanFlower;
    addBounce(mat,`{
      float lightK = dot(outgoingLight,vec3(.21,.72,.07));
      outgoingLight = vec3(.074,.041,.022)*${flower ? '1.24' : '1.'}
        *smoothstep(0.,.027,lightK)*(.87+.24*smoothstep(.03,.27,lightK));
    }`,flower?'petal':'zan');
  } else addBounce(mat, shadeBounce, 'bounce');
}
for (const mat of [MAT.eave, MAT.eaveGreen]) addBounce(mat, eaveBounce, 'eaveBounce');
MAT.wall.color.setRGB(1.045, 1.02125, 1.00225); MAT.wall.name = 'wall';
// Lattice families by name for hall({ lattice }) — 步步锦, 灯笼框, 冰裂纹, 龟背锦, 万字.
const LATTICE = {};
export function latticeMat(pattern = 'bubujin', tone = 'red') { return latticeMat_(pattern, tone); }
function latticeMat_(pattern = 'bubujin', tone = 'red') {
  const key = pattern + tone;
  const frames = {
    palace: [PALACE_LEAF, '#cfc6b0'],
    red: ['#581b19', '#cfc6b0'],
    green: ['#2f5a50', '#cfc6b0'],
    plain: ['#5e4330', '#cfc6b0'],
    white: ['#7f7a70', '#f3efe4'],
  };
  return (LATTICE[key] ||= wettable(latticeFor(pattern, ...(frames[tone] || frames.red))));
}

const PAINT = { hexi: () => MAT.beamHexi, su: () => MAT.beamRich, xuanzi: () => MAT.beam, plain: () => MAT.beamPlain };
MAT.louchuang = [0, 1, 2, 3].map((k) => std({ map: T.louchuangTexture(k) }));
export const archMaterialMs = performance.now() - materialStart;
// rain: everything outdoors darkens and turns glossy (triplanar sets already handle it)
for (const m of Object.values(MAT).flat()) if (m.isMeshStandardMaterial && !m.userData.tp && !m.emissive?.getHex()) wettable(m);
// Paper windows and door panes glow warm from the lamps inside at night (window paper lets lamplight through).
// k: 0 off … ~0.5 lamplit night. Only the paper layer glows; see latticeShade.
export function setWindowGlow(k) { glowU.value = k; }
// Lanterns light up at night / 元宵: main.js changes MAT.lantern.emissiveIntensity.
export const lanternSpots = []; // filled from mesh.userData.lantern after placement

const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
// Closed half cylinders, unit length along X. Wall copings use six facets.
const ridgeCap = segments => new THREE.CylinderGeometry(1,1,1,segments,1,false,0,Math.PI).rotateZ(Math.PI/2);
const RIDGE_CAP = ridgeCap(10), WALL_CAP = ridgeCap(6);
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
  if (type === 'yingshan' && opts.ridge === 'guolong') type = 'juanpeng';
  const a = w / 2, b = d / 2;
  const p = opts.p ?? (type === 'thatch' ? 1.15 : 1.7);
  const lift = opts.lift ?? (type === 'thatch' || type === 'yingshan' ? 0 : Math.min(0.55, b * 0.085));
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
    if (type === 'juanpeng' && opts.ridge === 'guolong') {
      // Fit the circular crown to the slope at the shoulder.
      const run = 0.15*b, slope = p*H/(0.85*b+0.5*p*run);
      const R = run*Math.hypot(1,slope)/slope;
      const join = H-R+Math.sqrt(R*R-run*run);
      y = s<0.85 ? join*(s/0.85)**p : H-R+Math.sqrt(R*R-z*z);
    } else if (type === 'juanpeng') {
      // Round off the last 15% of the slope at the crest.
      y = H * (s < 0.85
        ? Math.pow(s / 0.85, p) * 0.94
        : 0.94 + 0.06 * Math.sin(((s - 0.85) / 0.15) * Math.PI / 2));
    } else y = H * Math.pow(s, p);
    if (lift && (type === 'cuanjian' || type === 'xieshan' || type === 'wudian')) {
      // Quadratic from the inner third. Bound the gradient on the diagonal too.
      const sweep = t => Math.max(0,1.5*t-0.5)**2;
      if (type === 'cuanjian') {
        const sector = 2*Math.PI/sides;
        const angle = Math.atan2(z,x);
        const local = angle-sector*Math.round(angle/sector);
        const half = a*Math.tan(sector/2);
        const along = Math.hypot(x,z)*Math.abs(Math.sin(local));
        y += Math.min(lift,0.11*half)*sweep(along/half);
      } else {
        const height = Math.min(lift,0.11/Math.hypot(1/a,1/b));
        y += height*sweep(Math.abs(x)/a)*sweep(Math.abs(z)/b);
      }
    }
    return y;
  };
  const faces = roofFaces(a, b, type, sides, opts);
  const g = tileSkin(faces, yAt, type, 0, false);
  g.userData.yAt = yAt;
  return g;
}

// Each course overlaps the one below. The lower cut is uneven and carries
// tapered wisps beyond the solid 25 cm eave, including on low garden walls.
function reedCourses(w,b,yAt) {
  const pos=[],uv=[],idx=[], rows=Math.ceil(b/0.55), n=Math.ceil(w/0.115);
  let seed=291;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  for(const side of [-1,1]) for(let j=0;j<rows;j++) {
    const z0=b*j/rows,z1=b*(j+1)/rows;
    const point=(x,y,z,t)=>{
      pos.push(side*x,y,side*z);uv.push(x/1.18+j*0.37,t);
      return pos.length/3-1;
    };
    for(let i=0;i<=n;i++) {
      const x=w*(i/n-0.5), z=z1+0.045+rand()*0.06;
      const y=yAt(0,z1)+0.02+rand()*0.045, bottom=y-(j===rows-1?0.25:0.17);
      const a=point(x,yAt(0,z0)-0.04,z0,1);
      point(x,y,z,0); point(x,bottom,z+rand()*0.03,0.87);
      point(x,yAt(0,z0)-0.25,z0,0);
      if(i) idx.push(a-4,a,a-3,a-3,a,a+1,a-3,a+1,a-2,a-2,a+1,a+2);
      if(!i || i===n) idx.push(a,a+1,a+2,a,a+2,a+3);
      if(j===rows-1) for(let k=0;k<6;k++) {
        const X=x+rand()*0.1, Y=y-rand()*0.19;
        const m=point(X,Y,z-0.06,0.56);
        point(X+0.029,Y,z-0.06,0.56);
        point(X+rand()*0.056,Y-0.04-rand()*0.11,z+0.06+rand()*0.18,0.05);
        idx.push(m,m+1,m+2);
      }
    }
  }
  return surface(pos,uv,idx);
}

// Full roof assembly: surface + ridge + gable infill.
export function roof(w, d, H, type, mat = MAT.tile, opts = {}) {
  const grp = new THREE.Group();
  if (type === 'yingshan' && opts.ridge === 'guolong') type = 'juanpeng';
  const geo = roofGeometry(w, d, H, type, opts);
  const yAt = geo.userData.yAt;
  const a = w / 2,
    b = d / 2;
  const detail = opts.detail ?? (w > 3 && type !== 'thatch');
  const faces = roofFaces(a, b, type, opts.sides || 4, opts);
  if (mat === MAT.thatch || type === 'thatch') {
    const straw = reedCourses(w, b, yAt);
    straw.userData.yAt = yAt;
    grp.add(new THREE.Mesh(straw, MAT.thatch));
    grp.add(new THREE.Mesh(geo.clone().translate(0, -0.25, 0), MAT.soffit));
    const rods = [];
    for (const side of [-1, 1])
      for (let z = 0.38; z < b; z += 1.12) {
        rods.push(
          new THREE.CylinderGeometry(0.038, 0.042, w + 0.08, 6)
            .rotateZ(Math.PI / 2)
            .translate(0, yAt(0, z) + 0.085, side * z)
        );
      }
    if (rods.length) grp.add(new THREE.Mesh(mergeGeometries(rods), MAT.bamboo));
    const ridge = cyl(0.16, w + 0.18, MAT.thatch, 8);
    ridge.rotation.z = Math.PI / 2;
    grp.add(at(ridge, 0, H, 0));
  } else {
    // Each level replaces the entire skin, including on short garden walls.
    const small = faces[0].pitch <= SMALL_PITCH;
    const skin = roofRange(
      [
        geo,
        small ? emptyTileLevel() : tileSkin(faces, yAt, type, 3, false),
        tileSkin(faces, yAt, type, 4, detail),
        tileSkin(faces, yAt, type, small ? 5 : 6, false),
      ],
      mat
    );
    skin.userData.small = small;
    skin.geometry.userData.yAt = yAt;
    grp.add(skin);
  }
  if (detail && type !== 'thatch' && mat !== MAT.thatch) {
    // 游廊折角的上翘脊盖只铺灰陶，檐底木板沿原分角线收口。
    const soffit = faces.some(f => f.joint)
      ? tileSkin(faces.map(f => ({ ...f, joint: 0 })), yAt, type, 0, false)
      : geo.clone();
    grp.add(new THREE.Mesh(soffit.translate(0, -0.14, 0), MAT.soffit));
    grp.add(roofRange([eaveFrame(faces, yAt, false), eaveFrame(faces, yAt, true)], timberEnds));
  }
  if (detail && type === 'xieshan') grp.add(gable(a, b, H, yAt));
  if (mat !== MAT.thatch && (type === 'xieshan' || type === 'yingshan' || type === 'wudian' || (opts.mainRidge && opts.ridge !== 'guolong'))) {
    const rl = type === 'wudian' ? Math.max(0.5, w - d) : type === 'xieshan' ? w - 1.1 * (d / 2) : w;
    const large = opts.grade === 'da';
    const width = large ? 0.40 : 0.29;
    const radius = width/2 + (detail ? 0.02 : 0);
    const seat = large ? 0.32 : 0.21;
    const course = large ? 0.078 : 0.065;
    if (detail) {
      // Two 45° undersides. Split their normals at the arris so a long
      // vertical face cannot average the shadow away.
      const levels = [-0.04, seat-2*course, seat-course, seat];
      const widths = [width-0.15, width-0.054, width];
      for (let j=0; j<3; j++) {
        const height = levels[j+1]-levels[j];
        const band = new THREE.BoxGeometry(rl,height,widths[j],1,j ? 2 : 1,1).toNonIndexed();
        const { position, uv } = band.attributes;
        for (let i=0; i<position.count; i++) {
          const y = position.getY(i), z = position.getZ(i);
          if (j && y === 0) position.setY(i,0.022-height/2);
          if (j && y < 0) position.setZ(i,z-Math.sign(z)*0.022);
          uv.setY(i,-2*(j+1));
        }
        band.computeVertexNormals();
        grp.add(at(new THREE.Mesh(band,MAT.ridge),0,H+levels[j]+height/2,0));
      }
    } else {
      grp.add(at(box(rl,seat+0.04,width,MAT.ridge),0,H+(seat-0.04)/2,0));
    }
    // Closed semicircle ends give small ridges a flush termination.
    const cap = (detail ? RIDGE_CAP : WALL_CAP).clone().scale(rl,radius,radius);
    const { uv, position, normal } = cap.attributes;
    for (let i=0; i<uv.count; i++) {
      const end = Math.abs(normal.getX(i)) > 0.9;
      // Turn the two outermost arc segments under the round shoulder.
      // Move the end fan rim with them, leaving its centre on the axis.
      if (detail && Math.abs(position.getZ(i)) > radius*0.93) {
        const sign = Math.sign(position.getZ(i));
        const rim = position.getY(i) < 0.001;
        position.setXYZ(i,position.getX(i),rim ? 0 : 0.020,sign*(rim ? radius-0.020 : radius));
        if (!end) normal.setXYZ(i,0,rim ? -0.8 : 0,sign*(rim ? 0.6 : 1));
      }
      const capUp = detail && position.getY(i)<0.021 ? 0 : position.getY(i)/radius;
      uv.setXY(i,position.getX(i)+rl/2,(end ? 7 : 5)+capUp);
    }
    grp.add(at(new THREE.Mesh(cap,MAT.ridgeDark),0,H+seat,0));
    if (detail && type === 'yingshan' && (opts.ridge ?? 'qingshui') === 'qingshui') {
      for (const sign of [-1,1]) {
        const tail = box(0.29,0.095,0.16,MAT.ridgeDark);
        tail.rotation.z = sign*0.18;
        grp.add(at(tail,sign*(rl/2-0.09),H+seat+radius-0.02,0));
      }
    }
    if (detail && large) for (const sx of [-1,1]) grp.add(wen(sx,sx*(rl/2+0.15),H));
  }
  if (detail && (type === 'xieshan' || type === 'wudian')) {
    const inner = type === 'xieshan' ? a - 0.55 * b : Math.max(0, a - b);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        // 戗脊 / 垂脊 following the hip line |z| = b - a + |x| down to the corner
        const x0 = inner,
          z0 = type === 'xieshan' ? 0.45 * b : 0;
        const hip = ridgeTube(t => {
          const x = x0 + (a - x0) * t,
            z = z0 + (b - z0) * t;
          return [sx * x, yAt(sx * x, sz * z), sz * z];
        }, opts.grade === 'da');
        grp.add(hip);
        if (type === 'xieshan')
          grp.add(
            ridgeTube(t => {
              const z = 0.45 * b * t;
              return [sx * inner, yAt(sx * inner * 0.999, sz * z) + 0.0, sz * z];
            }, opts.grade === 'da')
          );
        // 走兽 on the lower end of the hip
        if (opts.grade !== 'da') continue;
        const span = Math.hypot(a-x0,b-z0);
        if (span < 1.3) continue;
        const nBeast = w>14 && span>2.1 ? 5 : 3;
        const spacing = Math.min(0.49,(span-0.36)/nBeast);
        const ang = Math.atan2(sz * (b - z0), sx * (a - x0));
        // Interpolate the actual crown vertices, including the final straight chord.
        const crown = hip.geometry.userData.crown;
        for (let k = 0; k <= nBeast; k++) {
          const sample = (1-(0.18+spacing*k)/span)*(crown.length-1);
          const i = Math.floor(sample);
          const bst = new THREE.Mesh(k === 0 ? XIANREN_GEO : BEAST_GEO, MAT.ridgeDark);
          bst.position.lerpVectors(crown[i],crown[i+1],sample-i);
          bst.rotation.y = -ang;
          if (!k) bst.scale.y = 0.78;
          grp.add(bst);
        }
      }
  }
  if (detail && type === 'cuanjian') {
    const sides = opts.sides || 4,
      sector = (Math.PI * 2) / sides;
    for (let k = 0; k < sides; k++) {
      const ang = (k + 0.5) * sector,
        R = a / Math.cos(sector / 2);
      grp.add(
        ridgeTube(t => {
          const x = Math.cos(ang) * R * t,
            z = Math.sin(ang) * R * t;
          return [x, yAt(x, z), z];
        }, opts.grade === 'da')
      );
    }
  }
  if (type === 'cuanjian') {
    // 攒尖各脊汇入瓦座，座上收颈，承鎏金宝珠。
    const seat = new THREE.LatheGeometry(
      [
        [0.37, -0.32],
        [0.27, -0.1],
        [0.3, -0.05],
        [0.3, 0],
        [0.18, 0.05],
        [0.14, 0.11],
        [0.21, 0.16],
        [0.21, 0.2],
        [0, 0.2],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      16
    );
    grp.add(at(new THREE.Mesh(seat, MAT.ridgeDark), 0, H, 0));
    grp.add(at(cyl(0.24, 0.045, MAT.gold, 16), 0, H + 0.21, 0));
    const pearl = new THREE.LatheGeometry(
      [
        [0.14, 0.22],
        [0.2, 0.3],
        [0.215, 0.395],
        [0.19, 0.475],
        [0.11, 0.54],
        [0.04, 0.61],
        [0, 0.715],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      16
    );
    grp.add(at(new THREE.Mesh(pearl, MAT.gold), 0, H, 0));
  }
  if (type === 'yingshan' || type === 'juanpeng' || type === 'thatch') {
    // gable walls under the roof ends
    const shape = new THREE.Shape();
    const b = d / 2 - (opts.overhang ?? 0.9);
    const yAt = geo.userData.yAt;
    shape.moveTo(-b, 0);
    for (let i = 0; i <= 16; i++) {
      const z = -b + (i / 16) * 2 * b;
      shape.lineTo(z, yAt(0, z) - 0.05);
    }
    shape.lineTo(b, 0);
    const sg = new THREE.ShapeGeometry(shape);
    for (const sx of [-1, 1]) {
      const gw = new THREE.Mesh(sg, opts.gableMat || (type === 'thatch' ? MAT.wallMud : MAT.wall));
      gw.rotation.y = Math.PI / 2;
      gw.position.x = sx * (w / 2 - (opts.overhang ?? 0.9) + 0.05);
      gw.material.side = THREE.DoubleSide;
      grp.add(gw);
      if (opts.ridge === 'guolong') {
        const outline = new THREE.Shape();
        for (let i=0;i<=32;i++) {
          const z = d*(i/32-0.5);
          outline[i ? 'lineTo' : 'moveTo'](z,yAt(0,z)+0.006);
        }
        for (let i=32;i>=0;i--) {
          const z = d*(i/32-0.5);
          outline.lineTo(z,yAt(0,z)-0.26);
        }
        const board = new THREE.ExtrudeGeometry(outline,{depth:0.095,bevelEnabled:false});
        grp.add(at(new THREE.Mesh(board,MAT.beamPlain),sx*w/2,0,0,sx*Math.PI/2));
      }
    }
  }
  return grp;
}

// Sweep the square bed, projecting fillets and semicircular cover along the hip.
function ridgeTube(f, large) {
  const h = large ? 0.445 : 0.32; // 38 cm exposed wall below the cap on 大式
  const profile = [[-0.11,-0.045],[-0.11,h-0.065],[-0.13,h-0.045],[-0.13,h-0.02]];
  for (let i=0;i<=6;i++) profile.push([-0.11*Math.cos(i*Math.PI/6),h+0.11*Math.sin(i*Math.PI/6)]);
  profile.push([0.13,h-0.02],[0.13,h-0.045],[0.11,h-0.065],[0.11,-0.045]);
  const [x0,,z0]=f(0), [x1,,z1]=f(1), len=Math.hypot(x1-x0,z1-z0);
  const dx=(z0-z1)/len, dz=(x1-x0)/len;
  const pos=[], uv=[], idx=[], crown=[], n=profile.length;
  const steps=Math.max(4,Math.min(14,Math.ceil(len/0.54)));
  for (let i=0;i<=steps;i++) {
    const t=i/steps, [x,y,z]=f(t);
    profile.forEach(([u,v],j)=>{
      pos.push(x+dx*u,y+v,z+dz*u);
      if (j===7) crown.push(new THREE.Vector3(x,y+v,z));
      // V=2..3 records wall height, V=5..6 the cap's radial up component.
      uv.push(t*len,j>=4 && j<=10 ? 5+Math.sin((j-4)*Math.PI/6)
        : 2+Math.min(1,(v+0.045)/(h-0.02)));
      if (i && j) {
        const k=i*n+j;
        idx.push(k-n-1,k-n,k-1,k-1,k-n,k);
      }
    });
  }
  for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(profile.map(p=>new THREE.Vector2(...p)),[])) {
    const k=steps*n;
    idx.push(a,b,c,k+c,k+b,k+a);
  }
  const geometry = surface(pos,uv,idx);
  geometry.userData.crown = crown;
  return new THREE.Mesh(geometry,MAT.ridge);
}

// 正吻: ridge-end dragon head swallowing the ridge — the open jaws wrap around the cap.
const WEN_GEO = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.lineTo(0.72, 0);
  sh.quadraticCurveTo(0.91, 0.02, 0.88, 0.18);
  sh.lineTo(0.73, 0.13);
  sh.lineTo(0.17, 0.16);
  sh.quadraticCurveTo(0.02, 0.41, 0.22, 0.64);
  sh.lineTo(0.61, 0.68);
  sh.lineTo(0.72, 0.54);
  sh.lineTo(0.84, 0.67);
  sh.quadraticCurveTo(0.68, 0.86, 0.36, 0.89);
  sh.lineTo(0.30, 0.99);
  sh.lineTo(0.04, 0.98);
  // Curl back, leaving sky between the tip and the neck.
  sh.bezierCurveTo(-0.27, 1.30, -0.62, 0.92, -0.37, 0.72);
  sh.quadraticCurveTo(-0.22, 0.63, -0.21, 0.86);
  sh.bezierCurveTo(-0.46, 0.78, -0.30, 1.14, -0.14, 0.88);
  sh.quadraticCurveTo(-0.02, 0.70, -0.12, 0.42);
  sh.lineTo(0, 0);

  const g = new THREE.ExtrudeGeometry(sh, {
    depth: 0.42, curveSegments: 4, bevelSegments: 1, bevelSize: 0.018, bevelThickness: 0.024,
  }).translate(0,0,-0.21);
  const uv = g.attributes.uv;
  for (let i=0;i<uv.count;i++) uv.setY(i,-10);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const scaleY = 0.53/(max.y-min.y);
  return g.translate(0,-min.y,0).scale(0.73,scaleY,1);
})();
function wen(sx, x, y) {
  const m = new THREE.Mesh(WEN_GEO, MAT.ridgeDark);
  return at(m,x,y,0,sx > 0 ? Math.PI : 0);
}
// 走兽 (seated beast) and 仙人 (rider) silhouettes for the hip ridge ends.
const BEAST_GEO = mergeGeometries([
  new THREE.BoxGeometry(0.255,0.045,0.15).translate(0,0.0225,0),
  new THREE.SphereGeometry(1,8,5).scale(0.114,0.102,0.078).translate(-0.025,0.12,0),
  new THREE.CylinderGeometry(0.055,0.071,0.16,7).translate(0.066,0.16,0),
  new THREE.SphereGeometry(1,8,5).scale(0.079,0.072,0.074).translate(0.081,0.249,0),
  new THREE.BoxGeometry(0.075,0.044,0.09).translate(0.146,0.234,0),
  ...[-1,1].map(side=>new THREE.ConeGeometry(0.025,0.068,5).translate(0.053,0.318,side*0.04)),
].map(part=>part.toNonIndexed()));
const XIANREN_GEO = (() => {
  const parts = [
    new THREE.CylinderGeometry(0.05, 0.08, 0.28, 6).translate(0, 0.14, 0),
    new THREE.SphereGeometry(0.05, 6, 4).translate(0, 0.32, 0),
    new THREE.BoxGeometry(0.22, 0.08, 0.1).translate(0.03, 0.04, 0),
  ];
  return mergeGeometries(parts.map(part => part.toNonIndexed()));
})();

// Mark the ornaments separately from the cap, including after static batching.
for (const geo of [BEAST_GEO,XIANREN_GEO]) {
  const uv = geo.attributes.uv;
  for (let i=0;i<uv.count;i++) uv.setY(i,-11);
}

// main.batch() flattens static transforms into keepSeparate clones. Collect
// those clones by material once, after the containing group has been populated.
class RoofRange extends THREE.Mesh {
  updateMatrixWorld(force) {
    if (this.parent?.name === 'batched' && !this.packed) {
      const pieces = this.parent.children.filter(
        o => o instanceof RoofRange && !o.packed && o.material === this.material
      );
      this.pack(pieces);
    }
    super.updateMatrixWorld(force);
  }
  pack(pieces) {
    // Write directly into typed arrays. A full garden's index list is too
    // large for an intermediate JS array plus transformed geometry clones.
    const g = new THREE.BufferGeometry(),
      records = [];
    const vertices = pieces.reduce((n, p) => n + p.geometry.attributes.position.count, 0);
    const indices = pieces.reduce((n, p) => n + p.geometry.index.count, 0);
    const source = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);
    for (const [key, attr] of Object.entries(this.geometry.attributes)) {
      g.setAttribute(key, new THREE.BufferAttribute(new Float32Array(vertices * attr.itemSize), attr.itemSize));
    }
    let base = 0,
      offset = 0,
      capacity = 0,
      shadow = 0;
    for (const piece of pieces) {
      piece.updateMatrix();
      const part = piece.geometry.clone().applyMatrix4(piece.matrix);
      // Displacements are vectors, so bake rotation and scale without translation.
      part.attributes.snowShift?.applyMatrix3(new THREE.Matrix3().setFromMatrix4(piece.matrix));
      part.computeBoundingSphere();
      for (const [key, attr] of Object.entries(part.attributes)) {
        g.attributes[key].array.set(attr.array, base * attr.itemSize);
      }
      for (let i = 0; i < part.index.count; i++) source[offset + i] = base + part.index.array[i];
      const { counts, ends, small } = piece.userData;
      records.push({ sphere: part.boundingSphere, offset, counts, ends, small, level: -1 });
      base += part.attributes.position.count;
      offset += part.index.count;
      shadow += counts[0];
      capacity += Math.max(...counts) + ends;
      piece.packed = true;
      piece.visible = false;
    }
    this.position.set(0, 0, 0);
    this.quaternion.identity();
    this.scale.setScalar(1);
    this.visible = true;
    this.geometry = g;
    // Immutable source indices. Shadows only select the fixed prefix, never
    // overwrite the colour pass or depend on which camera rendered last.
    const output = new source.constructor(shadow + capacity);
    let start = 0;
    for (const { offset, counts } of records) {
      output.set(source.subarray(offset, offset + counts[0]), start);
      start += counts[0];
    }
    g.setIndex(new THREE.BufferAttribute(output, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, shadow);
    this.pool = {
      records,
      source,
      shadow,
      count: 0,
      frustum: new THREE.Frustum(),
      clip: new THREE.Matrix4(),
    };
  }
  raycast(raycaster, hits) {
    if (this.visible) super.raycast(raycaster, hits);
  }
  onBeforeShadow(renderer, scene, camera, shadowCamera, g) {
    g.setDrawRange(0, this.pool?.shadow ?? this.userData.counts[0]);
  }
  onBeforeRender(renderer, scene, camera, g) {
    const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    this.worldToLocal(eye);
    if (!this.pool) {
      const { counts, ends } = this.userData;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const level = roofLevel(eye.distanceTo(g.boundingSphere.center), counts.length, this.userData.small);
      const { start, count } = roofSlice(level, counts, ends);
      g.setDrawRange(start, count);
      return;
    }
    const { records, source, shadow, frustum, clip } = this.pool;
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld);
    frustum.setFromProjectionMatrix(clip);
    let changed = false;
    for (const r of records) {
      const level = frustum.intersectsSphere(r.sphere)
        ? roofLevel(eye.distanceTo(r.sphere.center), r.counts.length, r.small)
        : -1;
      if (level !== r.level) changed = true;
      r.level = level;
    }
    if (changed) {
      let dst = shadow;
      for (const { level, offset, counts, ends } of records) {
        if (level < 0) continue;
        const { start, count: n } = roofSlice(level, counts, ends);
        g.index.array.set(source.subarray(offset + start, offset + start + n), dst);
        dst += n;
      }
      this.pool.count = dst - shadow;
      g.index.clearUpdateRanges();
      if (dst > shadow) g.index.addUpdateRange(shadow, dst - shadow);
      g.index.needsUpdate = true;
    }
    g.setDrawRange(shadow, this.pool.count);
  }
}
function roofLevel(d, n, small) {
  // Beyond 24 m the normal-mapped skin carries all small rolls.
  if (small) return d < 12 ? 4 : d < 21 ? 3 : d < 24 ? 2 : 0;
  if (n === 2) return d < 30 ? 1 : 0;
  return d < 15 ? 4 : d < 30 ? 3 : d < 33 ? 2 : d < 35 ? 1 : 0;
}
// Layout: far | 3 segments | 4 segments | projecting ends | 5–6 segments.
// Both adjacent skins can include the same end range without duplicating it.
function roofSlice(level, c, ends) {
  if (level === 0) return { start: 0, count: c[0] };
  if (level === 1) return { start: c[0], count: c[1] };
  const mid = c[0] + c[1];
  if (level === 4) return { start: mid + c[2] - ends, count: ends + c[3] };
  return { start: mid, count: c[2] - (level === 2 ? ends : 0) };
}
function roofRange(levels, material) {
  const counts = levels.map(g => g.index.count);
  const ends = levels[2]?.userData.endCount || 0;
  const mesh = new RoofRange(mergeGeometries(levels), material);
  mesh.userData = { keepSeparate: true, shadow: true, counts, ends };
  mesh.geometry.setDrawRange(0, counts[0]);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// Centre spacing in metres. The framing keeps its own structural spacing.
const SMALL_PITCH = 0.13;
const HALL_PITCH = 0.18;
function roofFaces(a, b, type, sides, opts) {
  const faces = [];
  const hip = type === 'xieshan' || type === 'wudian';
  const end = type === 'xieshan' ? Math.min(a, 0.55 * b) : Math.min(a, b);
  function add(nx, nz, r, half, depth, taper, side = false) {
    // u runs left to right seen from outside. v measures horizontal run uphill.
    const bounds = v => {
      const span = half - taper * Math.min(v, end);
      if (opts.miter) {
        const z = nz * (r - v),
          [l, h] = opts.miter;
        const lo = -half + l * z,
          hi = half + h * z;
        if (lo > hi) return [(nz * (lo + hi)) / 2, (nz * (lo + hi)) / 2];
        return nz > 0 ? [lo, hi] : [-hi, -lo];
      }
      return [-span, span];
    };
    // Only the incoming segment owns the cover at a corridor turn.
    const joint = opts.miter?.[1] ? (nz > 0 ? 2 : 1) : 0;
    faces.push({
      pitch: opts.pitch ?? HALL_PITCH,
      strongWeathering: opts.strongWeathering,
      guolong: opts.ridge === 'guolong',
      mainRidge: opts.mainRidge,
      nx,
      nz,
      depth,
      bounds,
      side,
      joint,
      miter: opts.miter,
      point: (u, v) => [nx * (r - v) + nz * u, nz * (r - v) - nx * u],
    });
  }
  if (type === 'cuanjian') {
    const t = Math.tan(Math.PI / sides);
    for (let k = 0; k < sides; k++) {
      const angle = (k * 2 * Math.PI) / sides;
      add(Math.cos(angle), Math.sin(angle), a, a * t, a, t);
    }
  } else
    for (const sign of [-1, 1]) {
      add(0, sign, b, a, hip ? Math.min(a, b) : b, hip ? 1 : 0);
      if (hip) add(sign, 0, a, b, end, 1, true);
    }
  return faces;
}

function surface(pos, uv, index, colors) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (colors) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// Keep the same index layout without allocating the unused intermediate skin.
function emptyTileLevel() {
  const geo = surface([], [], []);
  geo.setAttribute('snowShift', new THREE.Float32BufferAttribute([], 3));
  geo.setAttribute('snowSlope', new THREE.Float32BufferAttribute([], 1));
  geo.setAttribute('ridgeRun', new THREE.Float32BufferAttribute([], 1));
  return geo;
}

function tileSkin(faces, yAt, type, segments, ends) {
  const near = segments > 0;
  const pos = [],
    uv = [],
    idx = [];
  const snowShift = [], snowSlope = [], ridgeRun = [];
  const snowOverhang = 0.118;
  const pitch = faces[0].pitch,
    radius = pitch * 0.21;
  const lipTop = radius + 0.028;
  const lipBottom = lipTop - 0.10;
  const radial = [],
    endIndices = [];
  // Whole atlas periods preserve the sampled clay and lap normals.
  const uvBase = (near ? 128 : 0) + (faces[0].strongWeathering ? 64 : 0);
  function relief(u) {
    if (!near) return 0;
    const x = Math.abs(u - Math.round(u / pitch) * pitch);
    if (x <= radius + 1e-7) return Math.sqrt(Math.max(0,radius*radius-x*x));
    // 圆弧板瓦，夹垄灰在两侧各收进 2 mm。
    const half = pitch/2-radius-0.002, sag = 0.20*pitch-0.01;
    const R = (half*half+sag*sag)/(2*sag);
    return R-0.20*pitch-Math.sqrt(Math.max(0,R*R-(pitch/2-x)**2));
  }
  for (const f of faces) {
    const { point, bounds, depth, side, nx, nz } = f;
    const [left, right] = bounds(0);
    const lo = Math.min(left, bounds(depth)[0]),
      hi = Math.max(right, bounds(depth)[1]);
    // Clip the roll profile before the bisector. Only the flat bedding
    // continues to the centre under the cap, including at re-entrant turns.
    const hip = type === 'xieshan' || type === 'wudian' || type === 'cuanjian';
    const [startCut, endCut] = f.miter || [0, 0];
    const leftCut = nz > 0 ? startCut : endCut;
    const rightCut = nz > 0 ? endCut : startCut;
    const clearance = turn => {
      if (hip) return 0.12;
      return turn ? 0.065 * Math.hypot(1, turn) : 0;
    };
    const marginL = clearance(leftCut), marginR = clearance(rightCut);
    const sample = (u, v) => {
      const [x, z] = point(u, v);
      // At the break in a 歇山, sample the upper gable and lower hip independently.
      return yAt(type === 'xieshan' && !side && v >= 0.55 * depth ? x * 0.999999 : x, z);
    };
    const xs = [];
    if (near) {
      for (let i = Math.floor(lo / pitch) - 1; i <= Math.ceil(hi / pitch) + 1; i++) {
        const u = i*pitch, mid = u-pitch/2;
        const quarter = (pitch/2-radius)*0.56;
        xs.push(mid-quarter,mid,mid+quarter);
        if (segments>=5) xs.push(u-radius-0.002);
        const cap = segments>=5 ? 4 : 2;
        for (let k=0;k<=cap;k++) xs.push(u-radius*Math.cos(Math.PI*k/cap));
        if (segments>=5) xs.push(u+radius+0.002);
      }
    } else {
      const n = Math.max(6, Math.ceil((hi - lo) / 0.42));
      for (let i = 0; i <= n; i++) xs.push(lo + ((hi - lo) * i) / n);
    }
    const rows = [0],
      step = segments >= 5 ? (pitch <= SMALL_PITCH ? 1.08 : 0.90) : segments === 3 ? 1.04 : 0.74;
    // Split in arc length, including the steeper ends of the swept corners.
    for (let v = 0; v < depth - 1e-7;) {
      let next = Math.min(depth, v + (near ? step : 0.44));
      if (type === 'xieshan' && !side && v < depth * 0.55) next = Math.min(next, depth * 0.55);
      if (type === 'juanpeng' && v < depth * 0.85) next = Math.min(next, depth * 0.85);
      if (f.guolong && v>=depth*0.85) next=Math.min(next,v+0.05*depth);
      if (near) {
        const edge = bounds(next)[1];
        for (let j = 0; j < 8; j++) {
          const dy = Math.max(...[0, edge, edge * 0.85].map(u => Math.abs(sample(u, next) - sample(u, v))));
          const len = Math.hypot(next - v, dy);
          if (len <= step + 0.019) break;
          next = v + ((next - v) * (step + 0.01)) / len;
        }
      }
      rows.push(next);
      v = next;
    }
    let last,
      distance = 0;
    // 卷棚 has one tangent across each row. Fade it to horizontal at the
    // curved crown. Zero tags ordinary roofs, one a level rolled crown.
    const snowSlopeAt = v => {
      if (type !== 'juanpeng') return 0;
      const a = Math.max(0, v - 0.02), b = Math.min(depth, v + 0.02);
      return 1 + (sample(0, b) - sample(0, a)) / (b - a)
        * (1 - THREE.MathUtils.smoothstep(v / depth, 0.6, 0.85));
    };
    // The eave tangent is (nz,0,-nx). Rotate the radial up vector with the roof slope.
    const emit = (u, v, arc, slope = snowSlopeAt(v)) => {
      const [x, z] = point(u, v),
        k = pos.length / 3;
      const [l, h] = bounds(v);
      const seat = Math.min(marginL ? (u - l) / marginL : 2, marginR ? (h - u) / marginR : 2);
      const free = THREE.MathUtils.smoothstep(seat, 0.58, 1.25);
      // 罗锅筒瓦 pass over a raised continuous bed, leaving only 3 mm fluting.
      const crown = f.guolong ? THREE.MathUtils.smoothstep(v/depth,0.82,1) : 0;
      const roll = relief(u)*free*(1-0.96*crown)+radius*crown;
      pos.push(x, sample(u, v) + roll, z);
      if (slope) snowSlope[k] = slope;
      ridgeRun[k] = type === 'juanpeng' && !f.guolong && !f.mainRidge ? 1 : depth-v;
      // Fill pans to the same level as the crowns. Follow the mitre at the lip.
      const over = snowOverhang * Math.max(0, 1 - v / 0.32);
      const [low, high] = bounds(v - over);
      const [ex, ez] = point(THREE.MathUtils.clamp(u, low, high), v - over);
      snowShift[3 * k] = ex - x;
      const ripple = near ? 0.005*Math.cos(2*Math.PI*u/pitch)*Math.min(1,v/0.32) : 0;
      const drift = type === 'yingshan' && depth<1 ? 0.045*Math.sin(Math.PI*0.5*v/depth) : 0;
      snowShift[3 * k + 1] = radius + 0.042 + ripple + drift - roll - 0.014*over/snowOverhang;
      snowShift[3 * k + 2] = ez - z;
      uv.push((u / pitch + 0.5) / 4, arc / 1.2 + uvBase);
      if (f.guolong && Math.abs(depth-v)<1e-6) {
        radial.push(k,0,1,0);
      } else if (near) {
        const t = (u - Math.round(u / pitch) * pitch) / radius;
        if (crown < 0.01 && free > 0.99 && Math.abs(t) <= 1.000001) {
          const a = Math.max(0, v - 0.01),
            b = Math.min(depth, v + 0.01);
          const slope = (sample(u, b) - sample(u, a)) / (b - a);
          const up = Math.sqrt(Math.max(0, 1 - t * t) / (1 + slope * slope));
          radial.push(k, nz * t + nx * slope * up, up, -nx * t + nz * slope * up);
        }
      }
      return k;
    };
    const cut = hip || leftCut || rightCut;
    for (let j = 0; j < rows.length; j++) {
      const v = rows[j],
        [l, h] = bounds(v),
        prevArc = distance;
      if (j) distance += Math.hypot(v - rows[j - 1], sample(0, v) - sample(0, rows[j - 1]));
      const row = [];
      const slope = snowSlopeAt(v);
      let prev = -Infinity;
      for (let i = 0; i < xs.length; i++) {
        const u = THREE.MathUtils.clamp(xs[i], l, h);
        row.push(u - prev < 1e-6 ? row[i - 1] : emit(u, v, distance, slope));
        prev = u;
        if (!i || !last) continue;
        const a = last[i - 1],
          b = last[i],
          c = row[i - 1],
          d = row[i];
        if (a === b && c === d && !cut) continue;
        // Clip each crossing cell against u = bound(v). Preserve the longitudinal
        // edges of the tube right up to the cut, including cells between two rows.
        if (cut) {
          const v0 = rows[j - 1],
            [l0, h0] = bounds(v0),
            x0 = xs[i - 1],
            x1 = xs[i];
          if (x1 <= Math.min(l0, l) || x0 >= Math.max(h0, h)) continue;
          if (x0 < Math.max(l, l0) || x1 > Math.min(h, h0)) {
            let poly = [
              [x0, 0],
              [x1, 0],
              [x1, 1],
              [x0, 1],
            ];
            for (const [start, end, sign] of [
              [l0, l, 1],
              [h0, h, -1],
            ]) {
              const input = poly;
              poly = [];
              const delta = ([x, t]) => sign * (x - start - (end - start) * t);
              for (let k = 0; k < input.length; k++) {
                const P = input[k],
                  Q = input[(k + 1) % input.length],
                  dp = delta(P),
                  dq = delta(Q);
                if (dp >= 0) poly.push(P);
                if (dp * dq < 0) poly.push(P.map((x, m) => x + ((Q[m] - x) * dp) / (dp - dq)));
              }
            }
            const pts = poly.map(([x, t]) => emit(x, v0 + (v - v0) * t, prevArc + (distance - prevArc) * t));
            for (let k = 2; k < pts.length; k++) idx.push(pts[0], pts[k - 1], pts[k]);
            continue;
          }
        }
        if (a !== b) idx.push(a, b, c);
        if (c !== d) idx.push(b, d, c);
      }
      last = row;
    }
    // Only the incoming segment owns the rounded seam cover.
    if (f.joint) {
      const edge = v => bounds(v)[f.joint - 1];
      const cover = pos.length / 3;
      const stretch = Math.hypot(1, (edge(depth) - edge(0)) / depth);
      const eaveY = sample(edge(0), 0);
      for (let j = 0; j < rows.length; j++) {
        const v = rows[j],
          u = edge(v);
        for (let t = 0; t <= 6; t++) {
          const angle = (Math.PI * t) / 6,
            dx = -0.081 * Math.cos(angle) * stretch;
          // 游廊折角沿分角线出挑，脊顶上翘，两侧收至瓦口木下沿。
          const nose = j === 0 ? 0.028 + 0.055 * Math.sin(angle) : 0;
          const run = v - nose / stretch;
          const [x, z] = point((j ? u : edge(run)) + dx, run);
          // Bury both skirts below the pans and lift the spine above the
          // converging crowns, including on the inside of a pitched turn.
          const rise = t === 0 || t === 6 ? -0.026 : 0.032 + 0.067 * Math.sin(angle);
          const lip = t === 0 || t === 6 ? -0.09 : 0.045 * Math.sin(angle);
          pos.push(x, sample(u, v) + rise + (j === 0 ? lip : 0), z);
          uv.push((0.5 - 0.23 * Math.cos(angle)) / 4, 128 + (v * stretch) / 1.2);
          const k = pos.length / 3 - 1;
          if (j && t) idx.push(k - 8, k - 7, k - 1, k - 7, k, k - 1);
        }
      }
      // Close the exposed eave end, including the gap between adjacent drums.
      const cap = pos.length / 3;
      for (let t = 0; t <= 6; t++) {
        const p = (cover + t) * 3;
        pos.push(pos[p], pos[p + 1], pos[p + 2]);
        uv.push(3 + Math.abs(t - 3) / 3, 256 + (pos[p + 1] - eaveY) / pitch);
        if (t >= 2) idx.push(cap, cap + t, cap + t - 1);
      }
    }
    // Folded snow lip on every skin, including the undecorated wall caps.
    const rounded = segments >= 4;
    const lipSteps = Math.max(1, Math.ceil((right - left) / (rounded ? 0.24 : 0.65)));
    const profile = rounded
      ? [[snowOverhang,lipTop],[0.138,lipTop-0.022],[0.136,lipBottom],[0.022,lipBottom+0.012]]
      : [[snowOverhang,lipTop],[0.136,lipBottom]];
    for (let j = 0; j <= lipSteps; j++) {
      const u = left + ((right - left) * j) / lipSteps;
      const [x, z] = point(u, 0);
      const y = sample(u, 0);
      const k = pos.length / 3;
      const tileU = (u / pitch + 0.5) / 4;
      const wave = 0.5+0.29*Math.sin(5.1*u+nx)+0.21*Math.sin(11*u+nz);
      const seed = Math.sin(j*12.9898+left*78.233+nz)*43758.5453;
      const gap = seed-Math.floor(seed)<0.10;
      const thickness = gap ? 0 : 0.06+0.04*wave;
      // All rings coincide in dry weather.
      for (const [out, rise] of profile) {
        const reach = gap ? snowOverhang : out+(out>snowOverhang ? 0.035*wave : 0);
        const [lo, hi] = bounds(-reach);
        const [ex, ez] = point(THREE.MathUtils.clamp(u,lo,hi),-reach);
        const v = pos.length/3;
        pos.push(x,y,z);
        // A negative V tags the folded snow edge. Interpolate its curved normals.
        uv.push(tileU,-1.0+0.5*(lipTop-rise)/(lipTop-lipBottom));
        const angle = rounded ? Math.PI*(v-k)/(profile.length-1) : (v === k ? 0.6 : 2.0);
        radial.push(v,nx*Math.sin(angle),Math.cos(angle),nz*Math.sin(angle));
        snowShift[3*v] = ex-x;
        snowShift[3*v+1] = lipTop-thickness*(lipTop-rise)/(lipTop-lipBottom);
        snowShift[3*v+2] = ez-z;
        if (j && v>k) {
          const prev = v-profile.length;
          idx.push(prev-1,prev,v-1,v-1,prev,v);
        }
      }
    }
    if (!ends) continue;
    const drum = 0.21*pitch;
    const [outerL, outerR] = bounds(-0.078);
    const first = Math.max(left, outerL) + drum + marginL,
      lastU = Math.min(right, outerR) - drum - marginR;
    for (let i = Math.ceil(first / pitch); i * pitch <= lastU; i++) {
      const u = i * pitch,
        y = sample(u, 0);
      const vertex = (du, dy, out) => {
        const [lo, hi] = bounds(-out);
        const [x, z] = point(THREE.MathUtils.clamp(u + du, lo, hi), -out);
        pos.push(x, y + dy, z);
        uv.push(du / drum, 256 + dy / drum);
        return pos.length / 3 - 1;
      };
      // 勾头外缘起线，正面的花瓣和内圈用切线空间浮雕。
      const count = 10;
      const ring = (r, out, side = false) => {
        const start = pos.length / 3;
        for (let k = 0; k < count; k++) {
          const a = (k * 2 * Math.PI) / count;
          const kSide = vertex(r * Math.cos(a), r * Math.sin(a), out);
          if (side) uv[2*kSide] = 5+Math.cos(a)*0.1;
        }
        return start;
      };
      const back = ring(drum, 0.065, true),
        front = ring(drum, 0.090, true);
      // The projecting half-tile joins the back of the 25 mm disc to the slope.
      const neck = pos.length/3;
      for (let k=0;k<=count/2;k++) {
        const angle = k*2*Math.PI/count;
        const joint = vertex(drum*Math.cos(angle),drum*Math.sin(angle),0);
        uv[2*joint] = 5;
        if (k) endIndices.push(neck+k-1,neck+k,back+k-1,neck+k,back+k,back+k-1);
      }
      const rim = ring(drum, 0.090);
      const center = vertex(0, 0, 0.094);
      for (let k = 0; k < count; k++) {
        const j = (k + 1) % count;
        endIndices.push(back + k, back + j, front + k, back + j, front + j, front + k);
        // The material rounds off the rim and supplies the concentric beads.
        endIndices.push(rim + k, rim + j, center);
      }
      if (u + pitch > lastU) continue;
      const drop = sample(u + pitch / 2, 0) - y;
      // 如意滴水以垄距为单位。尖端垂下 68 mm。
      const plate = (x, h, rim) => {
        const out = 0.087 + 0.142 * h - 0.022 * x * x;
        const k = vertex(pitch * (0.5 + 0.73 * x), drop - 0.136 * h, out);
        uv[2 * k] = 3 + rim;
        uv[2 * k + 1] = 256 - h / 0.3;
        return k;
      };
      const mid = plate(0, 0.21, 0);
      const outline = [
        [-0.23, 0],
        [-0.40, 0.20],
        [-0.28, 0.36],
        [-0.16, 0.32],
        [0, 0.50],
        [0.16, 0.32],
        [0.28, 0.36],
        [0.40, 0.20],
        [0.23, 0],
      ];
      for (const [x, h] of outline) plate(x, h, 1);
      for (let k = 0; k < outline.length; k++)
        endIndices.push(mid, mid + 1 + k, mid + 1 + ((k + 1) % outline.length));
    }
  }
  const geo = surface(pos, uv, endIndices.length ? idx.concat(endIndices) : idx);
  // Leave zero displacement for ridge covers, clay ornaments and the lower lip.
  const shift = new Float32Array(pos.length);
  for (let i = 0; i < snowShift.length; i++) shift[i] = snowShift[i] ?? 0;
  geo.setAttribute('snowShift', new THREE.BufferAttribute(shift, 3));
  const slopes = new Float32Array(pos.length / 3);
  for (let i = 0; i < snowSlope.length; i++) slopes[i] = snowSlope[i] ?? 0;
  geo.setAttribute('snowSlope', new THREE.BufferAttribute(slopes, 1));
  const runs = new Float32Array(pos.length/3).fill(1);
  for (let i=0; i<ridgeRun.length; i++) runs[i] = ridgeRun[i] ?? 1;
  geo.setAttribute('ridgeRun', new THREE.BufferAttribute(runs, 1));
  geo.userData.endCount = endIndices.length;
  const normals = geo.attributes.normal;
  for (let i = 0; i < radial.length; i += 4)
    normals.setXYZ(radial[i], radial[i + 1], radial[i + 2], radial[i + 3]);
  return geo;
}

// One coloured batch for the round 檐椽, square 飞椽 and 连檐.
const timberEnds = shade(
  std({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.93 }),
  'timberEnds',
  {},
  {
    uv: true,
    common: 'varying vec2 silkUV;',
    specular: '0.004',
    finish: `if (silkUV.x < -1.5 && diffuseColor.g < 0.3) {
      float knee = silkUV.x < -2.5 ? 0.032 : 0.024;
      float peak = max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
      float hot = max(0.0,peak-knee);
      outgoingLight *= (knee+0.014*hot/(0.014+hot))/max(knee,peak);
    }
    if (silkUV.x >= -1.5) {
      ${daylightBounce('0.24*diffuseColor.rgb+vec3(0.025,0.025,0.023)*(1.0-smoothstep(0.006,0.045,max(outgoingLight.r,outgoingLight.g)))')}
    }`,
    map: `{
    // Cap UVs are unit-disc coordinates.
    float radius=length(silkUV);
    float aa=max(fwidth(radius),0.012);
    float ring=1.0-smoothstep(0.035,0.035+aa,abs(radius-0.78));
    diffuseColor.rgb *= 1.0+0.12*ring*max(0.0,1.0-aa);
  }`,
  }
);
function eaveFrame(faces, yAt, near) {
  const rafterSpacing = 0.24; // 椽距独立于瓦垄
  const pos = [],
    uv = [],
    idx = [],
    colors = [],
    normals = [];
  const clay = new THREE.Color('#55595c').multiplyScalar(0.55),
    fascia = new THREE.Color('#373636').multiplyScalar(0.46);
  const wood = new THREE.Color('#3e2420'),
    green = new THREE.Color('#2f5a50'),
    celadon = new THREE.Color('#38504e');
  for (const { point, bounds, depth, nx, nz } of faces) {
    const [l, h] = bounds(0);
    function put(u, v, dy, c, shade = 1, s = 2, t = 2) {
      const [x, z] = point(u, v);
      pos.push(x, yAt(...point(u, Math.max(0, v))) + dy, z);
      uv.push(s, t);
      colors.push(c.r * shade, c.g * shade, c.b * shade);
      return pos.length / 3 - 1;
    }
    const n = Math.max(1, Math.ceil((h - l) / (near ? rafterSpacing : 0.48)));
    // 连檐 sits forward of the backing board but behind the drips.
    const seam = -0.030;
    for (const [top, bottom, c, v] of [
      [0, -0.142, clay, 0],
      [seam, seam - 0.022, fascia, -0.012],
    ]) {
      for (let i = 0; i <= n; i++) {
        const u = l + ((h - l) * i) / n;
        const tag = c === fascia ? -3 : -2;
        const k = put(u, v, top, c, 0.58, tag);
        put(u, v, bottom, c, 1, tag);
        if (i) idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    }
    if (!near) continue;
    function members(round, offset, front, length) {
      const [left, right] = bounds(front),
        inset = round ? 0.05 : 0.035,
        r = round ? 0.036 : 0.026,
        count = round ? 9 : 4;
      const back = Math.min(length, depth);
      if (back <= front) return;
      const [endL, endR] = bounds(back);
      // Solve the two linear end planes for each longitudinal edge independently.
      const limit = x => {
        let t = 1;
        if (x < endL) t = Math.min(t, (x - left) / (endL - left));
        if (x > endR) t = Math.min(t, (right - x) / (right - endR));
        return front + (back - front) * t;
      };
      for (let i = Math.ceil((left + inset) / rafterSpacing); i * rafterSpacing <= right - inset; i++) {
        const u = i * rafterSpacing;
        const section = Array.from({ length: count }, (_, j) => {
          const a = ((j + (round ? 0 : 0.5)) * 2 * Math.PI) / count;
          const scale = round ? 1 : Math.SQRT2;
          return [scale * Math.cos(a), scale * Math.sin(a)];
        });
        const cap = pos.length / 3;
        for (const [x, y] of section) {
          const k = put(
            u + r * x,
            front,
            offset + r * y,
            round ? celadon : green,
            round ? 0.41 : 0.32,
            round ? x : 2,
            round ? y : 2
          );
          normals.push(k, nx, 0, nz);
        }
        for (let j = 1; j < count - 1; j++) idx.push(cap, cap + j, cap + j + 1);
        // Duplicate all square corners. The round sides share a continuous radial normal.
        const start = pos.length / 3;
        for (let j = 0; j < count; j++) {
          // The square top is flush against the soffit, behind the fascia.
          if (!round && j === 0) continue;
          for (const [x, y] of round ? [section[j]] : [section[j], section[(j + 1) % count]]) {
            const along = u + r * x,
              stop = limit(along);
            for (const v of [front, stop]) {
              const k = put(along, v, offset + r * y, wood, 0.62);
              if (round) normals.push(k, nz * x, y, -nx * x);
            }
          }
          const a = start + (round ? j * 2 : (j - 1) * 4),
            b = round ? start + 2 * ((j + 1) % count) : a + 2;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
    members(true, -0.247, 0.22, 1.17);
    members(false, -0.175, 0.105, 0.64);
  }
  const geo = surface(pos, uv, idx, colors);
  for (let i = 0; i < normals.length; i += 4)
    geo.attributes.normal.setXYZ(normals[i], normals[i + 1], normals[i + 2], normals[i + 3]);
  return geo;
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
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const z = -zb + (i / 16) * 2 * zb;
      pts.push(new THREE.Vector3(sx * (inner + 0.02), yAt(inner * 0.995, z) - 0.02, z));
    }
    const bf = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.12, 4), MAT.bofeng);
    bf.scale.set(1, 1, 1); g.add(bf);
  }
  return g;
}

// Hanging lanterns: 'red' 瓜棱纱灯 or 'palace' hexagonal 宫灯. Geometry is shared module-wide (batched).
const LANTERN = (() => {
  // 瓜棱 body: an ellipsoid of revolution whose 12 bamboo ribs press the gauze in (melon lobes)
  const prof = [];
  for (let i = 0; i <= 14; i++) {
    const t = -Math.PI / 2 + (i / 14) * Math.PI;
    prof.push(new THREE.Vector2(Math.max(0.1, Math.cos(t) * 0.27), Math.sin(t) * 0.31));
  }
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
    for (let i = 0; i <= 10; i++) {
      const p = prof[Math.round(i * 1.4)];
      const r = p.x * (1 - 0.07 * Math.max(0, (p.x - 0.1) / 0.17)) + 0.004;
      pts.push(new THREE.Vector3(Math.sin(phi) * r, p.y, Math.cos(phi) * r));
    }
    ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0045, 3).toNonIndexed());
  }
  for (const y of [0.31, -0.31]) { // 上下口 wooden rings
    ribs.push(new THREE.CylinderGeometry(0.112, 0.112, 0.05, 14, 1, true).translate(0, y, 0).toNonIndexed());
    ribs.push(new THREE.TorusGeometry(0.112, 0.012, 4, 14).rotateX(Math.PI / 2).translate(0, y + Math.sign(y) * 0.025, 0).toNonIndexed());
    ribs.push(new THREE.CircleGeometry(0.112, 14).rotateX(Math.sign(y) * -Math.PI / 2).translate(0, y + Math.sign(y) * 0.025, 0).toNonIndexed());
  }
  const frame = mergeGeometries(
    ribs.map(g => {
      for (const k of Object.keys(g.attributes))
        if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      return g;
    })
  );
  // 流苏: a knot and a bundle of fine silk threads, slightly splayed
  const th = [
    new THREE.SphereGeometry(0.022, 6, 4).translate(0, -0.37, 0).toNonIndexed(),
    new THREE.CylinderGeometry(0.016, 0.022, 0.05, 6).translate(0, -0.41, 0).toNonIndexed(),
  ];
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
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    pf.push(
      new THREE.BoxGeometry(0.035, 0.56, 0.035)
        .translate(Math.sin(a) * 0.29, 0, Math.cos(a) * 0.29)
        .toNonIndexed()
    );
  }
  for (const y of [0.29, -0.29]) {
    const high=y>0;
    pf.push(new THREE.CylinderGeometry(high?0.34:0.31, high?0.31:0.34, 0.08, 6).translate(0, y, 0).toNonIndexed());
    pf.push(new THREE.CylinderGeometry(high?0.2:0.3, high?0.3:0.2, 0.08, 6).translate(0, y + Math.sign(y) * 0.07, 0).toNonIndexed());
  }
  const pFrame = mergeGeometries(
    pf.map(g => {
      for (const k of Object.keys(g.attributes))
        if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      return g;
    })
  );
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
    for (let k = 0; k < 6; k += 2) {
      const t = new THREE.Mesh(LANTERN.tassel, MAT.lanternTassel);
      const a = (k / 6) * Math.PI * 2;
      t.position.set(Math.sin(a) * 0.31, -0.02, Math.cos(a) * 0.31);
      t.scale.setScalar(0.75);
      g.add(t);
    }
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
// UV bands distinguish bars and their recessed lining without a second material batch.
function latticePanel(w,h,material) {
  const front=new THREE.PlaneGeometry(w,h);
  if(!material?.userData?.lat) return new THREE.Mesh(front,material);
  const lining=front.clone().translate(0,0,-0.05);
  for (const [geo,offset] of [[front,2],[lining,4]]) {
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)+offset);
  }
  return new THREE.Mesh(mergeGeometries([front,lining]),material);
}

function frameRect(g, mat, cx, cy, z, w, h, n = 1) {
  const t = 0.105, dp = 0.14;
  g.add(at(box(w, t, dp, mat), cx, cy + h / 2, z)); g.add(at(box(w, t, dp, mat), cx, cy - h / 2, z));
  for (let k = 0; k <= n; k++) g.add(at(box(t, h, dp, mat), cx - w / 2 + (k / n) * w, cy, z));
}

// Four 隔扇 leaves (frame + 格心 lattice + 绦环板/裙板); middle two swing inward by `open` radians.
function doorLeaves(pw, wh, lmat, fmat, open, cx, y0, z) {
  const g = new THREE.Group();
  const lw = pw / 4, lh = wh - 0.16;
  const leaf = () => {
    const L = new THREE.Group();
    L.add(at(latticePanel(lw - 0.1, lh - 0.1, leafOf(lmat, lw - 0.1, lh - 0.1, true)), 0, lh / 2, 0));
    frameRect(L, fmat, 0, lh / 2, -0.01, lw, lh, 1);
    { // 抹头 between 绦环板 and 裙板, where latticePattern draws it
      const pw_ = lw - 0.1, ph_ = lh - 0.1, CH = Math.max(0.4, Math.round(ph_ * 2.5) / 2.5) * 640;
      const t2 = CH * 2 / 3 + 26 + 110 + 13, f = 1 - t2 / CH;
      L.add(at(box(pw_, 0.045, 0.05, fmat), 0, 0.05 + f * ph_, 0.03));
    }
    return L;
  };
  for (let k = 0; k < 4; k++) {
    const L = leaf();
    if (k === 1 || k === 2) {
      const pullX = (k===1 ? 1 : -1)*(lw/2-0.053);
      const pullY = Math.min(1.03,lh*0.51);
      const boss = new THREE.SphereGeometry(0.042,8,3,0,2*Math.PI,0,Math.PI/2).rotateX(Math.PI/2);
      L.add(at(new THREE.Mesh(boss,MAT.doorStud),pullX,pullY,0.061));
      L.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.043,0.007,4,12),MAT.doorStud),pullX,pullY-0.045,0.087));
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
    const uv=[];
    for(let i=0;i<pos.length;i+=3) uv.push((w>d?pos[i]/w:pos[i+2]/d)+0.5,pos[i+1]/h);
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    COPING.set(key, geo);
  }
  return new THREE.Mesh(COPING.get(key), mat);
}

const platformStone = triplanarPBR(std({}), 'concrete_floor_worn_001',
  { scale:0.4, tint:'#cbc5b6', grime:true, edge:true, key:'platform' });
// Keep the porch's two joint patterns and leave horizontal treads and other stonework alone.
function porchStone(key) {
  const mat = triplanarPBR(std({}), 'concrete_floor_worn_001',
    { scale:0.4, tint:'#cbc5b6', grime:true, edge:true, key });
  addBounce(mat, daylightBounce(
    '(1.0-smoothstep(0.1,0.5,abs(wnW.y)))*(0.24*diffuseColor.rgb+vec3(0.044,0.044,0.042))'
  ), 'porchBounce');
  return mat;
}
const porchCap = porchStone('platform'), porchStep = porchStone('');
function stonePlatform(g, w, h, d, stone) {
  if(stone===MAT.stone) stone=platformStone;
  const cap = Math.min(0.17, h * 0.32), foot = Math.min(0.14, h * 0.23);
  const edge = 0.43, body = h - cap - foot;
  g.add(at(rbox(w - 0.035, foot, d - 0.035, stone, 0.015), 0, foot / 2, 0));
  g.add(at(box(w - 0.105, body, d - 0.105, stone === MAT.marble ? stone : MAT.brick), 0, foot + body / 2, 0));
  g.add(at(box(w - edge * 2, cap, d - edge * 2, stone), 0, h - cap / 2, 0));
  for (const sign of [-1, 1]) {
    const nx = Math.ceil(w / 1.65), nz = Math.ceil((d - 2 * edge) / 1.65);
    const dx = w / nx, dz = (d - 2 * edge) / nz;
    for (let i = 0; i < nx; i++)
      g.add(at(coping(dx-0.005, cap, edge, stone), (i + 0.5) * dx - w / 2, h - cap, sign * (d - edge) / 2));
    for (let i = 0; i < nz; i++)
      g.add(at(coping(edge, cap, dz-0.005, stone), sign * (w - edge) / 2, h - cap, (i + 0.5) * dz - d / 2 + edge));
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
  w = 12, d = 7, h = 3.6, bays = 3, roofType = 'xieshan', roofMat = MAT.tile, pitch = HALL_PITCH,
  strongWeathering = false, mainRidge = false, ridge, grade,
  colMat = MAT.column, beamMat = MAT.beamRich, latticeMat = MAT.lattice, wallMat = MAT.wall,
  platform = 0.6, platMat = MAT.stone, frontOpen = false, backWall = true, sideWalls = true,
  corridor = 0, roofH, plaque, plaqueOpts, couplet, dougong = false, lanterns = 'red', steps = true,
  doorMat, hangMat = MAT.hangLattice, sillMat = MAT.kanqiang, rustic = false, unpainted = false, openCenter = false,
  paint, lattice, tone, doorOpen = 1.15, attachedPorch = false,
} = {}) {
  // paint: 'hexi' | 'su' | 'xuanzi' | 'plain'  ·  lattice: 'bubujin' | 'denglong' | 'binglie' | 'guibei' | 'wanzi'
  if (paint && PAINT[paint]) beamMat = PAINT[paint]();
  const palaceDoors = lattice === 'wanzi' && paint === 'hexi' && dougong;
  if (palaceDoors) lattice = 'linghua'; // 和玺 + 斗拱 = the 正殿: palace 正搭斜交菱花
  if (lattice) {
    const finish = tone || (latticeMat === MAT.latticeGreen ? 'green' : unpainted ? 'plain' : 'red');
    latticeMat = latticeMat_(lattice, palaceDoors ? 'palace' : finish);
  }
  const frameMat =
    unpainted || rustic
      ? MAT.frameWood
      : tone === 'green' || latticeMat === MAT.latticeGreen || colMat === MAT.columnGreen
        ? MAT.frameGreen
        : MAT.frameRed;
  const g = new THREE.Group();
  const W = w + corridor * 2, D = d + corridor * 2;
  const masonry = !rustic && (platMat === MAT.stone || platMat === MAT.marble);
  if (attachedPorch) {
    // 抱厦的后沿止于正房阶条石前缘，避免两座台明和地砖重面闪烁。
    const deck = new THREE.Group();
    stonePlatform(deck, W + 1.2, platform, D, platMat === MAT.stone ? porchCap : platMat);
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
    const stepMat = attachedPorch && platMat === MAT.stone ? porchStep : platMat;
    if (masonry) stairCheeks(g, bw0, platform, D / 2 + 0.6, n, stepMat, twoSided);
    for (let k = 0; k < n; k++) {
      const rise = platform * (n - k) / n;
      const z = D / 2 + 0.6 + 0.17 + k * 0.34;
      g.add(at(rbox(bw0, rise, 0.34, stepMat, 0.019), 0, rise / 2, z));
      if (twoSided) g.add(at(rbox(bw0, rise, 0.34, stepMat, 0.019), 0, rise / 2, -z));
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
    if (db) {
      g.add(at(box(W, db, 0.22, unpainted ? MAT.wood : MAT.dianban), 0, top - pb - db / 2, z));
      g.add(at(box(W + 0.1, pb, 0.36, unpainted ? MAT.beamPlain : MAT.dougong), 0, top - pb / 2, z));
    }
  }
  for (const x of [-W / 2, W / 2]) {
    g.add(at(perBay(box(0.3, bh, D, bm), Math.max(1, Math.round(D / bw))), x, beamY, 0));
    if (db) {
      g.add(at(box(0.22, db, D, unpainted ? MAT.wood : MAT.dianban), x, top - pb - db / 2, 0));
      g.add(at(box(0.36, pb, D + 0.1, unpainted ? MAT.beamPlain : MAT.dougong), x, top - pb / 2, 0));
    }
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
      if (center && openCenter) { /* passage */ } else if ((center || palaceDoors) && !rustic) {
        // 隔扇门: four leaves with real frames; the two middle leaves stand open so the interior shows
        g.add(doorLeaves(pw, wh, latticeMat, frameMat, center ? doorOpen : 0, cx, y0, d / 2 - 0.08));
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
          g.add(at(latticePanel(lw - 0.08, wht - 0.1, leafOf(latticeMat, lw - 0.08, wht - 0.1, false)), cx - pw / 2 + (k + 0.5) * lw, wy, d / 2 - 0.06));
        }
        frameRect(g, frameMat, cx, wy, d / 2 - 0.07, pw, wht, 4);
      }
    }
    // 倒挂楣子 under the front beam (outer row when there is a corridor)
    if (!rustic) g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(pw, 0.34), hangMat), cx, beamY - bh / 2 - 0.17, D / 2));
  }
  // roof
  const oh = 1.3 + (dougong ? 0.3 : 0);
  const rH = roofH ?? Math.max(2.2, D * 0.42);
  if (roofType !== 'none') {
    const r = roof(W + oh * 2, D + oh * 2, rH, roofType, roofMat, {
      pitch,
      strongWeathering, mainRidge, ridge,
      // 配殿用旋子彩画和宫灯。苏式院落即使面阔超过 16 m 也平收。
      grade: grade ?? (dougong === true || paint === 'hexi' || (paint === 'xuanzi' && lanterns === 'palace')
        ? 'da' : 'xiao'),
      overhang: oh,
      detail: !rustic && roofType !== 'thatch',
    });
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
    addPlaque(g, plaque, {
      y: top - stack / 2 - 0.08 - ph * 0.14,
      z: D / 2 + 0.24,
      height: ph,
      width: bw * 0.7,
      style: tone === 'green' || colMat === MAT.columnGreen ? 'wood' : 'lacquer',
      ...plaqueOpts,
    });
  }
  if (couplet)
    addCouplet(g, couplet, {
      y: y0,
      h: wh,
      x: (bw / 2) * (bays > 1 ? 1 : 0.6),
      z: D / 2 + colR + 0.04,
      style: tone === 'green' || colMat === MAT.columnGreen ? 'wood' : 'lacquer',
    });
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
  const m = new THREE.MeshStandardMaterial({
    map: t,
    roughness: 0.45,
    metalness: 0.05,
    alphaTest: t.userData.alpha ? 0.5 : 0,
    emissive: '#ffffff',
    emissiveMap: t,
  });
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
    const t = T.coupletTexture(text, { style, bg: style === 'wood' ? '#b9a888' : undefined });
    if (style === 'wood') {
      const ctx = t.image.getContext('2d');
      for (let i=0;i<16;i++) {
        const cx = (i*47)%110, cy = (i*173)%t.image.height;
        const stain = ctx.createRadialGradient(cx,cy,0,cx,cy,14+i);
        stain.addColorStop(0,'rgba(67,45,21,0.23)');
        stain.addColorStop(1,'rgba(67,45,21,0)');
        ctx.fillStyle = stain;
        ctx.fillRect(cx-30,cy-30,60,60);
      }
    }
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
export function lou({
  pitch = HALL_PITCH, stairSide = 0, w = 14, d = 8, h1 = 3.8, h2 = 3.4, bays = 5,
  roofType = 'xieshan', plaque, roofMat = MAT.tile, paint, lattice, tone, dougong = false,
} = {}) {
  const g = new THREE.Group();
  const low = hall({ w, d, h: h1, bays, roofType: 'none', roofMat, paint, lattice, tone });
  // 腰檐取代底层屋面，保留底层隔扇和灯具。
  g.add(low);
  // 三间配阁也用和玺，腰檐与上檐均按小式平收。
  const grade = dougong === true || (paint === 'hexi' && bays >= 5) ? 'da' : 'xiao';
  const skirt = roof(w + 3.2, d + 3.2, 1.2, 'wudian', roofMat, { pitch, p: 1.3, grade });
  skirt.position.y = 0.6 + h1;
  // punch the centre: skirt roof is cosmetic, upper storey sits above
  g.add(skirt);
  const up = hall({ pitch, grade, dougong, w: w - 1, d: d - 1, h: h2, bays, roofType, roofMat, platform: 0.3, platMat: MAT.wood, plaque, paint, lattice, tone });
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
  const rr = roof(width, width, r * 0.62 + 0.7, 'cuanjian', roofMat, { pitch: SMALL_PITCH, sides: n, p: 1.8 });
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
        const c = roof(l + 0.3, t + 0.7, 0.35, 'yingshan', cap, { pitch: SMALL_PITCH, p: 1.2, overhang: 0.0, gableMat: mat, detail: false });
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
export function gateHouse({
  studs = false, pitch = SMALL_PITCH, w = 3.6, d = 2.6, h = 3.4, plaque, roofMat = MAT.tile, colMat = MAT.column,
} = {}) {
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
  const r = roof(w + 2, d + 2, 1.5, 'juanpeng', roofMat, { pitch, overhang: 1, gableMat: MAT.brick });
  r.position.y = h; g.add(r);
  if (plaque) addPlaque(g, plaque, { y: h - 0.42, z: d / 2 + 0.2, height: 0.56, width: w * 0.62, style: colMat === MAT.columnGreen ? 'wood' : 'lacquer' });
  // door frame, two leaves standing open with optional 门钉, four 门簪 on the lintel, 抱鼓石 at the jambs
  const dw = Math.min(w - 0.6, 2.4), dh = h - 1.0, greenGate = colMat === MAT.columnGreen;
  const leafMat = greenGate ? MAT.gateLeafGreen : MAT.gateLeafRed;
  const frame = greenGate ? MAT.gateGreen : MAT.gateRed;
  // Return the courtyard plaster into the opening.
  for (const sign of [-1,1])
    g.add(at(box(0.32,h-0.4,0.62,MAT.wall),sign*(w/2+0.085),(h-0.4)/2,0));
  g.add(at(box(dw + 0.3, 0.22, 0.3, frame), 0, dh + 0.11, 0)); // 中槛
  g.add(at(box(w, 0.18, 0.24, MAT.beam), 0, h - 0.09, 0));
  g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(dw, 0.6),
    colMat === MAT.columnGreen ? MAT.hangLatticeGreen : MAT.hangLattice), 0, dh + 0.52, 0));
  for (const sx of [-1, 1]) {
    const jamb = (w-dw)/2-0.07;
    g.add(at(box(jamb,dh,0.3,frame),sx*(dw+jamb)/2,dh/2,0));
  }
  for (let k = 0; k < 4; k++) {
    const x = -dw*0.36+k*dw*0.24, y = dh+0.11;
    // Turn the bevel with the barrel. Shallow domes end on the face plane.
    const profile = [[0.072,0.145],[0.072,0.274],[0.062,0.285],[0,0.285]];
    const zan = new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),16);
    g.add(at(new THREE.Mesh(zan.rotateX(Math.PI/2),MAT.zanWood),x,y,0));
    for (let j=0;j<=6;j++) {
      const a = j*Math.PI/3, r = j ? 0.034 : 0;
      const petal = new THREE.SphereGeometry(1,8,2,0,2*Math.PI,0,Math.PI/2)
        .rotateX(Math.PI/2).scale(j ? 0.021 : 0.012,0.012,j ? 0.005 : 0.008).rotateZ(a);
      // Soften the vertical rim normals where the shallow carving meets the end grain.
      const normal = petal.attributes.normal;
      for (let i=0;i<normal.count;i++) {
        const n = new THREE.Vector3().fromBufferAttribute(normal,i);
        n.z += 1.5;
        n.normalize().toArray(normal.array,3*i);
      }
      g.add(at(new THREE.Mesh(petal,MAT.zanFlower),x+r*Math.cos(a),y+r*Math.sin(a),0.285));
    }
  }
  const bosses = [];
  if (studs) for (let r = 0; r < 5; r++)
    for (let c = 0; c < 3; c++)
      bosses.push(
        new THREE.SphereGeometry(0.035, 8, 3, 0, 2 * Math.PI, 0, Math.PI / 2)
          .rotateX(Math.PI / 2)
          .translate(-dw / 4 + 0.18 + (c * (dw / 2 - 0.36)) / 2, 0.5 + (r * (dh - 1)) / 4, 0.04)
          .toNonIndexed()
      );
  const studGeo = studs ? mergeGeometries(bosses) : null;
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(sx * dw / 2, 0, -0.02);
    const leaf = new THREE.Group(); leaf.position.x = -sx * dw / 4;
    leaf.add(at(box(dw / 2 - 0.02, dh - 0.02, 0.07, leafMat), 0, dh / 2, 0));
    if (studs) leaf.add(at(new THREE.Mesh(studGeo, MAT.doorStud), 0, 0, 0));
    const pull = -sx * (dw / 4 - 0.2);
    const plate = cyl(studs ? 0.085 : 0.029, 0.04, MAT.doorStud, 10);
    plate.rotation.x = Math.PI / 2;
    leaf.add(at(plate, pull, 1.09, 0.05));
    if (studs) {
      // Raised brows and muzzle of the bronze lion mask.
      for(const side of [-1,1]) {
        const brow=new THREE.SphereGeometry(1,8,4).scale(0.038,0.017,0.013).rotateZ(side*0.36);
        leaf.add(at(new THREE.Mesh(brow,MAT.doorStud),pull+side*0.032,1.115,0.071));
      }
      leaf.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.028,8,5),MAT.doorStud),pull,1.083,0.076));
    }
    leaf.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.061, 0.009, 5, 16), MAT.doorStud), pull, 1.03, 0.068));
    piv.add(leaf); piv.rotation.y = -sx * 1.35; g.add(piv);
    // 抱鼓石连座不高于门扇的五分之一。
    const x = sx*(dw/2+0.2), height = Math.min(dh/5,0.65), radius = 0.4*height;
    const drum = cyl(radius,0.18,MAT.stone,20);
    drum.rotation.z = Math.PI/2;
    g.add(at(drum,x,height-radius,0.34));
    for (const [i,width] of [0.29,0.23,0.27].entries())
      g.add(at(box(width,height/15,2*radius+width-0.19,MAT.stone),x,(i+0.5)*height/15,0.34));
    for (const side of [-1,1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(radius*0.80,0.006,4,20),MAT.brick);
      g.add(at(rim,x+side*0.089,height-radius,0.34,Math.PI/2));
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
  const c = roof(w + 0.3, t + 1.0, 0.45, 'yingshan', MAT.tile, { pitch: SMALL_PITCH, p: 1.2, overhang: 0, gableMat: mat });
  c.position.y = h; g.add(c);
  return g;
}

// 游廊: covered corridor along a polyline.
export function corridor(
  points,
  { crossing, raised = false, w = 2.4, h = 2.8, colMat = MAT.columnGreen, roofMat = MAT.tile } = {}
) {
  // 绿柱灰顶的回廊 (86 版北京大观园)
  const g = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i],
      [x1, z1] = points[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0),
      ang = Math.atan2(z1 - z0, x1 - x0);
    const seg = new THREE.Group();
    const n = Math.max(1, Math.round(len / (raised ? 3.5 : 3)));
    if (!raised) for (let k = 0; k <= n; k++)
      for (const s of [-1, 1])
        seg.add(at(cyl(0.12, h, colMat, 8), -len / 2 + (k / n) * len, h / 2 + 0.3, (s * w) / 2));
    const floor = at(box(len + 0.3, 0.3, w + 0.4, MAT.stone), 0, 0.15, 0);
    const bay = crossing?.[i];
    if (bay !== undefined) floor.userData.walkSlab = { w: len + 0.3, d: w + 0.4, h: 0.3 };
    seg.add(floor);
    for (const s of [-1, 1]) {
      seg.add(at(perBay(box(len, 0.3, 0.2, MAT.beam), n), 0, h + 0.15, (s * w) / 2));
      if (raised) continue; // Flyway bays share geometry and follow the junctions below.
      // Leave a complete bay between posts for the crossing; retain both side benches.
      const bench = (start, end) => {
        if (end <= start) return;
        const width = ((end - start) * len) / n,
          x = ((start + end) * len) / (2 * n) - len / 2;
        seg.add(at(box(width, 0.08, 0.35, MAT.redRail), x, 0.85, (s * w) / 2));
        seg.add(at(box(width, 0.25, 0.06, MAT.redRail), x, 0.685, (s * w) / 2));
        for (let k = start; k < end; k++)
          for (const t of [0.2, 0.8])
            seg.add(at(box(0.1, 0.51, 0.25, MAT.redRail), ((k + t) * len) / n - len / 2, 0.555, (s * w) / 2));
      };
      if (bay === undefined) bench(0, n);
      else {
        bench(0, bay);
        bench(bay + 1, n);
        const step = at(
          box(len / n, 0.15, 0.4, MAT.stone),
          ((bay + 0.5) * len) / n - len / 2,
          0.075,
          s * (w / 2 + 0.4)
        );
        step.userData.walkSlab = { w: len / n, d: 0.4, h: 0.15 };
        seg.add(step);
      }
      for (let k = 0; k < n; k++) {
        const hl = new THREE.Mesh(
          new THREE.PlaneGeometry(len / n - 0.24, 0.3),
          colMat === MAT.columnGreen ? MAT.hangLatticeGreen : MAT.hangLattice
        );
        hl.position.set(-len / 2 + (k + 0.5) * (len / n), h - 0.15, (s * w) / 2);
        seg.add(hl);
      }
    }
    // A shared angle bisector trims both roof slopes and the eave at a turn.
    const direction = k => Math.atan2(points[k + 1][1] - points[k][1], points[k + 1][0] - points[k][0]);
    // Both segments use the same signed half-angle at their common endpoint.
    const cutAt = k => (k === 0 || k === points.length - 1 ? 0 : Math.tan((direction(k) - direction(k - 1)) / 2));
    const miter = [cutAt(i), -cutAt(i + 1)];
    const r = roof(len, w + 1.6, 1.1, 'juanpeng', roofMat, {
      pitch: SMALL_PITCH,
      overhang: 0.8,
      detail: true,
      miter,
    });
    r.position.y = h + 0.3;
    r.children.filter(c => c.geometry?.type === 'ShapeGeometry').forEach(c => (c.visible = false));
    seg.add(r);
    seg.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    seg.rotation.y = -ang;
    g.add(seg);
  }
  return g;
}

// 垂花门的倒挂莲苞。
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
    if (!stone) seg.add(at(box(len, 0.35, 0.12, mat), 0, 0.25, 0));
    if (stone) {
      seg.add(at(box(len, 0.09, 0.19, mat), 0, 0.045, 0));
      seg.add(at(box(len, 0.065, 0.17, mat), 0, 0.45, 0));
    }
    const n = Math.max(1, Math.round(len / 1.6));
    for (let k = 0; k <= n; k++) {
      const x = -len / 2 + (k / n) * len;
      if (stone && k<n && len/n>0.2) {
        // The ends of each panel meet the post faces, with local UVs for the joints.
        seg.add(at(box(len/n-0.2,0.35,0.12,mat),x+len/(2*n),0.25,0));
      }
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
        seg.add(at(box(0.15,0.14,0.15,mat),x,postH+0.07,0));
        seg.add(at(box(0.18,0.06,0.18,mat),x,postH+0.17,0));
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
