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
          if (uv.y>4.0) {
            // The flat end fan shares the curved rim's displacement.
            float capUp = uv.y>6.5 ? uv.y-7.0 : vSnowUp;
            transformed.y += 0.105*uSnow*smoothstep(0.0,0.65,capUp);
          }`);
    }
    if (tile) {
      // The shift is baked per vertex for both the normal-mapped and solid skins.
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uSnow;
          attribute vec3 snowShift; varying vec3 vBed;
          attribute float snowSlope; varying float vSnowSlope;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vBed = (modelViewMatrix * vec4(transformed+snowShift,1.0)).xyz;
          vSnowSlope = snowSlope;
          transformed += uSnow * snowShift;`);
      // Keep the dry rolls curved. Only a snow-covered slope follows the filled bed.
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBed; varying float vSnowSlope;')
        .replace('#include <aomap_fragment>', `
        if (vMapUv.y<240.0) {
          float cavity = texture2D(aoMap,vAoMapUv).r;
          reflectedLight.indirectDiffuse *= mix(1.0,cavity,0.55*rollVisibility*(1.0-snowWeight));
        }`)
        .replace('#include <lights_physical_fragment>', `
        vec3 bedX = dFdx(vBed), bedY = dFdy(vBed);
        vec3 planeN = cross(bedX,bedY);
        vec3 uphill = dFdx(vMapUv.x)*bedY-dFdy(vMapUv.x)*bedX;
        if (vMapUv.y<0.0) {
          normal = normalize(vNormal)*faceDirection;
        } else if (vMapUv.y<240.0 && dot(planeN,planeN)>1e-18) {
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
          float dryRelief = mix(0.39,0.085,backSlope);
          normal = normalize(mix(bed,normal,rollVisibility*dryRelief));
          if (snowWeight>0.0) {
            // Transverse gradient only. No course bevels or clay side normals
            // in the snow, even where the rolled roof turns over its crown.
            vec3 across = cross(uphill,bed)/max(length(uphill),1e-9);
            if (vSnowSlope>0.5) {
              vec3 vertical = viewMatrix[1].xyz;
              across = normalize(cross(uphill,vertical));
              bed = normalize(vertical+(vSnowSlope-1.0)*cross(across,vertical));
            }
            vec3 snowN = normalize(bed-0.028*snowRoll*sin(snowPhase)*across);
            normal = normalize(mix(normal,snowN,snowWeight));
          }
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
        ${tile || ridge ? 'float snowWeight = 0.0;' : ''}
        ${tile ? `float snowPhase = 6.2831853*vMapUv.x*4.0;
        float snowRoll = resolvedRoll*(vSnowSlope>0.5 ? 0.32 : 1.0);
        float trough = 0.0;` : ''}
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
            // The crown is at half a pitch. Keep this phase across all LODs.
            if (vMapUv.y>=0.0) trough = snowRoll*(0.5+0.5*cos(snowPhase));
            snowC = ${snowAlbedoGLSL}*(0.93+0.09*n1+0.05*n2);
            cover = uSnow*uSnowAll*uSnowAmt*(1.0-shelterK);
          } else {
            // Leave the vertical clay faces visible under the projecting snow.
            float cap = 1.0-smoothstep(0.80,1.0,abs(vMapUv.x));
            float rim = smoothstep(0.35,0.85,vMapUv.y-256.0);
            cover = uSnow*uSnowAmt*(1.0-shelterK)*max(cap*rim,smoothstep(0.5,0.85,up));
          }` : ''}
          ${ridge ? `// Only the continuous cap arcs carry V=5..6. Exclude
          // the end fans, mouldings and beasts sharing these materials.
          cover = silkUV.y>4.5 && silkUV.y<6.5
            ? uSnow*uSnowAmt*smoothstep(0.08,0.55,up) : 0.0;` : ''}
          ${tile || ridge ? "snowWeight = clamp(cover,0.0,1.0);" : ""}
          ${rock ? "rockSnow = clamp(cover,0.0,1.0);" : ""}
          diffuseColor.rgb = mix(diffuseColor.rgb, snowC, clamp(cover, 0.0, 1.0));
        }`);
    if (tile || ridge) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
        if (snowWeight > 0.0) {
          // Broad skylight keeps the lee blue even in a cast shadow.
          // Limit directional contrast before adding the filtered troughs.
          float sun = reflectedLight.directDiffuse.g/max(0.01,diffuseColor.g);
          float lit = smoothstep(0.02,0.34,sun);
          vec3 lee = vec3(0.50,0.72,1.02);
          vec3 ice = mix(lee,vec3(1.65,2.38,3.40),lit);
          ${ridge ? 'ice = max(ice,vec3(1.35,1.65,2.05));' : ''}
          ${tile ? `if (vMapUv.y<0.0) {
            // Negative V follows the rolled front from its crest to the return.
            float edge = clamp(2.0*(vMapUv.y+1.0),0.0,1.0);
            // Hold the white face through the upper two thirds, then shade the return.
            ice = mix(vec3(1.75,2.24,2.82),lee*0.32,smoothstep(0.60,0.86,edge));
          } else if (vMapUv.y<240.0) {
            // A fixed lee target made sunny troughs three times darker than
            // their neighbours. Keep contrast relative on both exposures.
            ice *= 1.0+snowRoll*0.085-vec3(0.29,0.25,0.20)*trough;
            if (vSnowSlope<0.5) {
              // One stable offset per roll. Two atlas repeats span 2.4 m,
              // so the even UV offsets at LOD changes preserve the phase.
              float rollId = floor(vMapUv.x*4.0);
              float drift = 2.0*snH(vec2(rollId,17.0))-1.0;
              float wave = sin(3.14159265*vMapUv.y+6.2831853*snN(vec2(rollId*0.16,9.0)));
              ice *= 1.0+resolvedRoll*(0.04*drift+0.03*wave);
            }
          }` : ''}
          ice *= clamp(diffuseColor.g/0.807,0.86,1.07);
          outgoingLight = mix(outgoingLight,ice,snowWeight);
        }
        #include <opaque_fragment>`);
    }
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
