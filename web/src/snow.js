import { wetUniform } from './pbr.js';
import { roofMap, roofGLSL, shadeUnderRoof } from './shelter.js';
// 第四十九回 琉璃世界白雪红梅: snow settles on every upward-facing surface; flakes fall around the viewer.
// A shared uniform drives all materials so switching season is instant.
import * as THREE from 'three';

// Same linear snow albedo on the frozen margin and the stones above it.
export const snowAlbedoGLSL = 'vec3(0.776, 0.807, 0.839)';
export const snowUniform = { value: 0 };

// Patch a material so that upward-facing fragments blend toward snow. amount scales coverage
// (foliage holds less snow; red plum blossoms none, so 红梅 stays vivid against the white).
export function snowify(mat, amount = 1, allFaces = false) {
  if (!mat || mat.userData.snowPatched || !(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial || mat.isMeshPhongMaterial)) return;
  const tile = !!mat.userData.roofTile;
  const ridge = !!mat.userData.ridgeCap;
  mat.userData.snowPatched = true;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    shadeUnderRoof(sh);
    sh.uniforms.uSnow = snowUniform;
    sh.uniforms.uSnowAmt = { value: amount };
    sh.uniforms.uSnowAll = { value: tile || allFaces ? 1 : 0 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vSnowUp; varying vec3 vSnowW;')
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        {
          // Three already applied the inverse scale of each instance.
          vSnowUp = normalize(transformedNormal * mat3(viewMatrix)).y;
        }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 sw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            sw = instanceMatrix * sw;
          #endif
          vSnowW = (modelMatrix * sw).xyz;
        }`);
    if (ridge) {
      // UV band 5..6 tags continuous caps. Their shared vertices lift together.
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uSnow;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (uv.y>4.0) transformed.y += 0.068*uSnow*smoothstep(-0.06,0.90,vSnowUp);`);
    }
    if (tile) {
      // The shift is baked per vertex for both the normal-mapped and solid skins.
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uSnow;
          attribute vec3 snowShift; varying vec3 vBed;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vBed = (modelViewMatrix * vec4(transformed+snowShift,1.0)).xyz;
          transformed += uSnow * snowShift;`);
      // Keep the dry rolls curved. Only a snow-covered slope follows the filled bed.
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBed;')
        .replace('#include <aomap_fragment>', `
        if (vMapUv.y<240.0) {
          float cavity = texture2D(aoMap,vAoMapUv).r;
          reflectedLight.indirectDiffuse *= mix(cavity,1.0,snowWeight);
        }`)
        .replace('#include <lights_physical_fragment>', `
        vec3 planeN = cross(dFdx(vBed),dFdy(vBed));
        if (vMapUv.y<0.0) {
          normal = normalize(vNormal)*faceDirection;
        } else if (vMapUv.y<240.0 && dot(planeN,planeN)>1e-18) {
          float distant = smoothstep(14.0,34.0,length(vViewPosition));
          vec3 bed = normalize(planeN);
          // Use the continuous roof plane for grazing light, so adjacent
          // roll normals cannot alternate between lit and shadowed slopes.
          #if NUM_DIR_LIGHTS > 0
            vec3 sunView = directionalLights[0].direction;
            float sunUp = dot(sunView,viewMatrix[1].xyz);
            // Even the shallow eave faces away if its incidence falls below horizontal.
            backSlope = 1.0-smoothstep(sunUp-0.22,sunUp,dot(bed,sunView));
            backSlope *= smoothstep(3.0,7.0,directionalLights[0].color.g);
          #endif
          float flatten = mix(0.51,0.90,distant);
          normal = normalize(mix(normal,bed,mix(flatten,0.96,backSlope)));
          if (snowWeight>0.5) normal = normalize(mix(normal,bed,0.85));
        }
        #include <lights_physical_fragment>`);
    }
    const rock = sh.fragmentShader.includes('// ROCK_SNOW_SURFACE');
    const hook = rock ? '// ROCK_SNOW_SURFACE' : '#include <color_fragment>';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vSnowUp; varying vec3 vSnowW;
uniform float uSnow, uSnowAmt, uSnowAll;
float snH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float snN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(snH(i), snH(i+vec2(1,0)), f.x), mix(snH(i+vec2(0,1)), snH(i+vec2(1,1)), f.x), f.y); }`)
      .replace(hook, `${hook}
        ${tile ? 'float snowWeight = 0.0;' : ''}
        if (uSnow > 0.0) {
          float up = gl_FrontFacing ? vSnowUp : -vSnowUp;
          // Wind-driven drift on ordinary surfaces. Roof faces use the filled sheet below.
          float n1 = snN(vSnowW.xz * 0.21), n2 = snN(vSnowW.xz * 1.7 + 3.1);
          float lo = 0.3 + 0.06 * n1 + 0.12 * n2;
          float cover = (1.0-shelterK) * uSnow * uSnowAmt * max(smoothstep(lo, lo + 0.22, up), uSnowAll);
          // snow is not paint-white: albedo ~0.8, low-frequency brightness drift, slight blue where
          // it faces the open sky, a warmer, denser crust on the flats
          vec3 snowC = ${snowAlbedoGLSL} * (0.95 + 0.07 * n1 + 0.03 * n2);
          snowC = mix(snowC * vec3(0.95, 0.98, 1.04), snowC * vec3(1.03, 1.0, 0.96), smoothstep(0.9, 1.0, up) * n1);
          ${tile ? `if (vMapUv.y < 240.0) {
            float u = vMapUv.x*4.0;
            float pan = (0.5+0.5*cos(6.2831853*u))*(1.0-smoothstep(0.2,0.55,fwidth(u)));
            snowC = ${snowAlbedoGLSL}*(0.95+0.07*n1+0.03*n2-0.024*pan);
            cover = uSnow*uSnowAll*uSnowAmt*(1.0-shelterK);
            snowWeight = cover;
          } else {
            // Leave the vertical clay faces visible under the projecting snow.
            float cap = 1.0-smoothstep(0.80,1.0,abs(vMapUv.x));
            float rim = smoothstep(0.35,0.85,vMapUv.y-256.0);
            cover = uSnow*uSnowAmt*(1.0-shelterK)*max(cap*rim,smoothstep(0.5,0.85,up));
          }` : ''}
          ${ridge ? 'cover = uSnow*uSnowAmt*(1.0-shelterK)*smoothstep(0.16,0.62,up);' : ''}
          ${rock ? "rockSnow = clamp(cover,0.0,1.0);" : ""}
          diffuseColor.rgb = mix(diffuseColor.rgb, snowC, clamp(cover, 0.0, 1.0));
        }`);
  };
  // Coverage and all-face flags are uniforms shared by the same shader source.
  mat.customProgramCacheKey = () => (prevKey ? prevKey() : '') + (tile ? '|snowRoof' : ridge ? '|snowCap' : '|snow3');
  mat.needsUpdate = true;
}

// The overcast rain preset has only a weak directional fill. Keep the two
// shadow samplers bound but give cached sun shadows zero weight in rain.
// Skip both depth passes even when a camera jump invalidates the maps.
const weatherScenes = new WeakSet();
function bindRainShadows(scene) {
  if (weatherScenes.has(scene)) return;
  weatherScenes.add(scene);
  const previous = scene.onBeforeRender;
  const paused = new Map();
  scene.onBeforeRender = function (...args) {
    previous.apply(this, args);
    if (wetUniform.value > 0) {
      for (const light of this.children) {
        if (!light.isDirectionalLight || !light.castShadow || light.intensity > 0.05) continue;
        const shadow = light.shadow;
        if (!shadow.map) continue; // allow initial allocation
        if (!paused.has(shadow)) paused.set(shadow, [shadow.autoUpdate, shadow.intensity]);
        shadow.intensity = 0;
        shadow.autoUpdate = shadow.needsUpdate = false;
      }
    } else if (paused.size) {
      for (const [shadow, [auto, intensity]] of paused) {
        shadow.autoUpdate = auto;
        shadow.intensity = intensity;
        shadow.needsUpdate = true;
      }
      paused.clear();
    }
  };
}

// Walk the scene once and patch materials; callers can tag meshes with userData.snowAmt.
export function snowifyScene(root) {
  if (root.isScene) bindRainShadows(root);
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noSnow) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) snowify(m, o.userData.snowAmt ?? m.userData.snowAmt ?? 1, !!o.userData.snowAll);
  });
}

// Falling flakes in a box that follows the camera.
export function buildSnowfall(count = 6000) {
  const box = 90, pos = new Float32Array(count * 3), spd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * box; pos[i * 3 + 1] = Math.random() * 40; pos[i * 3 + 2] = (Math.random() - 0.5) * box;
    spd[i] = 0.8 + Math.random() * 1.2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.22, transparent: true, depthWrite: false, opacity: 0.9 }));
  pts.material.onBeforeCompile=sh=>{
    sh.uniforms.uRoofHeight=roofMap;
    sh.vertexShader=roofGLSL+sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec3 flake=(modelMatrix*vec4(transformed,1.)).xyz;
      if(flake.y < roofY(flake.xz)) gl_Position=vec4(2.,2.,2.,1.);`);
  };
  pts.frustumCulled = false; pts.visible = false;
  pts.userData.update = (dt, t, cam) => {
    const p = geo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      p[i * 3 + 1] -= spd[i] * dt;
      p[i * 3] += Math.sin(t * 0.7 + i) * 0.3 * dt;
      if (p[i * 3 + 1] < -2) p[i * 3 + 1] += 40;
    }
    geo.attributes.position.needsUpdate = true;
    pts.position.set(Math.round(cam.position.x / 10) * 10, cam.position.y - 20, Math.round(cam.position.z / 10) * 10);
  };
  return pts;
}
