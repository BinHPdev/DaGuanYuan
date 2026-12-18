import { contactShade } from './contactShade.js';
import { bakeRoomLight, lightRooms, setRoomDay } from './roomLight.js';
import { towerStep, registerFurniture, clearOfFurniture } from './indoorWalk.js';
import {bakeShelter,roofHeight} from './shelter.js';
import {soundscape} from './soundscape.js';
import {BokehPass} from 'three/examples/jsm/postprocessing/BokehPass.js';
import './experience.css';
import { bakeCourtShade, courtMap } from './courtShade.js';
import { makeGuide } from './guide.js';
import { buildSigns } from './wayfinding.js';
import { route, arrivals } from './gardenRoute.js';
import { buildWalkMap } from './walk.js';
import { setupPeople } from './people.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import L from './layout.json';
import { groundUniforms, buildTerrain, heightAt, GROUND } from './terrain.js';
import { buildWater } from './water.js';
import { registerFlats, buildPlaces, flora, props, labels, collectColliders } from './places.js';
import { buildFlora, setSeason } from './flora.js';
import { FIGURES, placeProps } from './props.js';
import { interiorViews, placeInteriorModels, setInteriorLight } from './interiors.js';
import { animatedTextures } from './places.js';
import { snowUniform, snowifyScene, buildSnowfall } from './snow.js';
import { initDynamics, updateDynamics } from './dynamics.js';
import { waterDepthMetric } from './terrain.js';
import { buildBridges, buildBankRocks, buildLanternField, buildGlow } from './details.js';
import { rockBuildMs } from './rocks.js';
import { archMaterialMs, prepareLattices, stonesReady, MAT, setWindowGlow, lantern as archLantern } from './arch.js';
import { buildGrass } from './grass.js';
import { makeFog, setFog, buildRain, buildLanternLights } from './atmosphere.js';
import { wetUniform } from './pbr.js';
import * as PBR from './pbr.js'; // optional exports (wetRefl) are read with ?. so older pbr.js keeps working
import { createSky, HDRI, DUSK_HORIZON } from './sky.js';
import { buildBackdrop, OUTER_HAZE } from './backdrop.js';

const $ = (id) => document.getElementById(id);
const app = $('app');

const buildMs = { rocks: rockBuildMs, archMaterials: archMaterialMs };
function measureBuild(name, build) {
  const start = performance.now();
  const result = build();
  buildMs[name] = performance.now() - start;
  return result;
}

// ---------------------------------------------------------------- renderer & scene
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // r186: PCF with a soft Vogel-disk kernel (PCFSoft was removed)
// The shadow map follows the camera but is redrawn only when the camera has moved far enough or the
// lighting changed (see updateShadowFrustum) — the frame never re-renders 5M triangles for shadows.
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.AgXToneMapping; // softer highlight roll-off than ACES, no hue shift on foliage
renderer.toneMappingExposure = 1.0;
renderer.domElement.className = 'gl';
// per-frame totals (the composer renders several passes; info is reset once per frame in tick())
renderer.info.autoReset = false;
const frameInfo = { calls: 0, triangles: 0 };
app.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.environmentIntensity = 1.0;
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.3, 2500);
camera.position.set(115, 150, 255);

// Sky dome + image-based light from CC0 HDRIs (sky.js). The dome shows the HDRI's own clouds; the
// PMREM of the same (sun-clipped, re-levelled) HDRI lights every PBR material.
const skySys = createSky(renderer);
const sky = skySys.mesh;
for (const id of Object.values(HDRI)) skySys.preload(id); // all four skies decode in the background
scene.add(sky);
// barely-there fill only: the sky light comes from the HDRI now
const hemi = new THREE.HemisphereLight('#c3d0dc', '#4f5440', 0.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0dc', 6.5);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 1, far: 1200 });
sun.shadow.bias = -0.00015;
sun.shadow.normalBias = 0.1;
sun.shadow.radius = 2.5;
scene.add(sun, sun.target);
// Two-level sun shadow. `sun` (above) is the near level: a 4096² box that follows the camera (≈ ±60 m
// at eye level, so contact shadows under eaves, at column feet and under the lions are crisp).
// `sunFar` carries no light; it only owns a static 2048² shadow map over the whole garden. The patched
// lights chunk below uses the near map inside its box and the far map outside it (soft hand-over at
// the box edge), so halls 200 m away still stand in their own shadows. The far map is redrawn only
// when the time of day changes.
const sunFar = new THREE.DirectionalLight('#ffffff', 0);
sunFar.castShadow = true;
sunFar.shadow.mapSize.set(2048, 2048);
Object.assign(sunFar.shadow.camera, { left: -215, right: 215, top: 215, bottom: -215, near: 350, far: 950 });
// Preserve the world-space bias across the shorter depth interval.
sunFar.shadow.bias = -0.0004 * (1399 / 600); sunFar.shadow.normalBias = 0.25; sunFar.shadow.radius = 2;
sunFar.shadow.autoUpdate = false; sunFar.shadow.needsUpdate = true;
scene.add(sunFar, sunFar.target);
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;',
  `#if ( UNROLLED_LOOP_INDEX == 0 ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )
		if ( directLight.visible && receiveShadow ) {
			vec3 sc0 = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w;
			vec2 se = min( sc0.xy, 1.0 - sc0.xy );
			float inNear = smoothstep( 0.0, 0.06, min( se.x, se.y ) ) * step( sc0.z, 1.0 );
			float sNear = 1.0;
			if ( inNear > 0.0 ) {
				#if defined( SHADOWMAP_TYPE_PCF )
				// Day: bilinearly interpolate a 5x5 tent [1 2 3 2 1] in shadow texel space.
				// Pair neighbouring weights into nine hardware PCF reads, with no screen noise.
				if ( directionalLightShadow.shadowRadius == 2.5 ) {
					vec2 sizePCF = directionalLightShadow.shadowMapSize;
					vec2 p = sc0.xy * sizePCF - 0.5;
					vec2 f = fract(p), baseUV = floor(p) + 0.5;
					vec2 a = 3.0 - 2.0*f, b = 1.0 + 2.0*f;
					vec2 weights[3] = vec2[3](a, vec2(5.0), b);
					vec2 offsets[3] = vec2[3](-2.0 + (2.0-f)/a, (2.0+f)/5.0, 2.0 + f/b);
					float visibility = 0.0;
					for (int sy = 0; sy < 3; ++sy) {
						for (int sx = 0; sx < 3; ++sx) {
							vec2 uvPCF = (baseUV + vec2(offsets[sx].x, offsets[sy].y)) / sizePCF;
							visibility += weights[sx].x * weights[sy].y * texture(directionalShadowMap[ i ], vec3(uvPCF, sc0.z + directionalLightShadow.shadowBias));
						}
					}
					sNear = mix(1.0, visibility / 81.0, directionalLightShadow.shadowIntensity);
				} else
				#endif
				sNear = getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] );
			}
			float sFar = 1.0;
			if ( inNear < 1.0 ) {
				DirectionalLightShadow fsh = directionalLightShadows[ 1 ];
				#if defined( SHADOWMAP_TYPE_PCF )
				// one hardware-filtered tap is plenty for the far level (it only covers what is > 60 m away)
				vec3 fc = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w; fc.z += fsh.shadowBias;
				if ( all( greaterThanEqual( fc, vec3( 0.0 ) ) ) && all( lessThanEqual( fc, vec3( 1.0 ) ) ) ) sFar = mix( 1.0, texture( directionalShadowMap[ 1 ], fc ), fsh.shadowIntensity );
				#else
				sFar = getShadow( directionalShadowMap[ 1 ], fsh.shadowMapSize, fsh.shadowIntensity, fsh.shadowBias, fsh.shadowRadius, vDirectionalShadowCoord[ 1 ] );
				#endif
			}
			directLight.color *= mix( sFar, sNear, inNear );
		}
		#elif UNROLLED_LOOP_INDEX != 1
		// sunFar has zero intensity. Its map was already sampled by the first light.
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif`);
// The point-light loop is unrolled. Skip the physical BRDF outside each lamp’s finite range.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  'RE_Direct( directLight,', 'if (directLight.visible) RE_Direct( directLight,');
scene.fog = makeFog('#cfd8d6', 0.0016, 9, 45);
// distant silhouettes (府邸屋脊 / tree line / 西山) between the garden wall and the sky
const backdrop = measureBuild('backdrop', () => buildBackdrop(scene.fog));
scene.add(backdrop);

// Each time of day is a photographic setup: HDRI + its calibrated sky level (cos-weighted mean
// radiance), a sun/moon DirectionalLight in lux-like units (three divides by π), and an exposure.
// Daylight ratio: shadowed ground ≈ sky, lit ground ≈ sun·sin(elev)/π + sky → 1/5…1/7 on a clear day.
//   sat/haze: visible-sky saturation and horizon haze; ground: albedo of the land seen from above
//   water: deep and shallow colours, with the sky supplied separately by onSky
const TIMES = [
  // fogS: clear-air distance before the fog starts; bd: haze per metre for the distant layers (backdrop.js);
  // env: environment (sky) light multiplier; fill: an extra cool sky fill [colour, intensity] for the shadows
  // Keep ground bounce at its previous energy while increasing direct daylight.
  { name: '昼', hdri: 'day', elev: 38, az: 40, sun: '#fff8ef', int: 9.8, bounceInt: 7.7, sky: 0.30, exp: 1.10, sat: 0.40, haze: 0.85, ground: '#5d5f63', cloud: 0.5,
    fogD: 0.0016, fogH: 9, fogS: 45, bd: 0.0012, env: 1.0, fill: ['#a8adb4', 0.16, '#636568'], water: ['#1c2a22', '#34483c'], grade: { sat: 1.06, vig: 0.085, grain: 0.02 } },
  { name: '暮', hdri: 'dusk', elev: 7, az: 240, sun: '#ffbf8f', int: 5.4, sky: 0.15, exp: 2.27, sat: 0.62, haze: 0.14, ground: '#5e5548', cloud: 0.6,
    fogD: 0.0010, fogH: 9, fogS: 155, bd: 0.0012, env: 0.48, fill: ['#928d87', 0.12], wk: 0.25,
    water: ['#252d31', '#444c4c'], grade: { sat: 0.95, vig: 0.13, grain: 0.02 } },
  { name: '元宵', hdri: 'night', elev: 30, az: 60, sun: '#a9bde6', int: 0.22, sky: 0.016, exp: 2.88, sat: 0.45, haze: 0.7, ground: '#3a3a38', night: true, yuanxiao: true, stars: 0.5, tint: '#b8c6ff',
    fogD: 0.0035, fogH: 8, fogS: 30, bd: 0.0022, water: ['#04070a', '#0a0f12'], grade: { sat: 0.9, satLo: 0.7, redKeep: 0.8, cool: 0.55, vig: 0.12, grain: 0.03 } },
  { name: '雪', hdri: 'overcast', elev: 22, az: 200, sun: '#fff0e0', int: 1.8, tint: '#dfe8ff', sky: 0.7, exp: 0.85, sat: 0.35, haze: 0.7, ground: '#c8ccd0', snow: true, cloud: 0.85,
    fogD: 0.0045, fogH: 10, fogS: 25, bd: 0.0028, water: ['#2a3438', '#4a565a'], grade: { sat: 0.95, vig: 0.1, grain: 0.02 } },
  // 第四十五回「秋窗风雨夕」: 黄昏后连绵秋雨，满园湿透，各处掌灯 — the overcast HDRI at dusk level
  { name: '雨', hdri: 'overcast', elev: 9, az: 230, sun: '#8d96a2', int: 0.05, sky: 0.075, exp: 2.3, sat: 0.4, haze: 0.85, ground: '#4a4a46', rain: true, cloud: 1.0, tint: '#d4e0f0',
    fogD: 0.011, fogH: 7, fogS: 0, bd: 0.004, fill: ['#8094ad', 0.22, '#575a60'], water: ['#05090a', '#0c1213'], grade: { sat: 0.9, satLo: 0.9, redKeep: 0.8, cool: 0.35, vig: 0.12, grain: 0.03 } },
  { name: '月夜', hdri: 'night', elev: 38, az: 120, sun: '#a9c0ea', int: 0.3, sky: 0.021, exp: 3.28, sat: 0.4, haze: 0.7, ground: '#383a3a', night: true, stars: 0.8, fill: ['#9eb4d8',.06,'#62554a'], tint: '#b8c6ff',
    fogD: 0.0035, fogH: 8, fogS: 30, bd: 0.0022, water: ['#03060a', '#080d11'], grade: { sat: 0.9, satLo: 0.8, redKeep: 0.8, cool: 0.68, vig: 0.12, grain: 0.03 } },
];
const query=new URLSearchParams(location.search);
const seasons=['spring','summer','autumn','winter'];
let chosenSeason=seasons.includes(query.get('season'))?query.get('season'):'spring';
let timeIdx = 0, skyReady = null;
let bloomPass = null, gradePass = null;
let reflectionDirty = true;
const water = measureBuild('water', () => buildWater(new THREE.Vector3(0, 1, 0)));
// Mirror clear pixels and the sky substitution must use the same linear colour.
const dayMirror = new THREE.Color('#aab4c0');
{
  const m = water.material;
  m.uniforms.uGardenWater = { value: false };
  m.uniforms.uDayWater = { value: false };
  m.uniforms.uDayMirror = { value: dayMirror };
  const patch = (source, replacement) => {
    const next = m.fragmentShader.replace(source, replacement);
    if (next === m.fragmentShader) console.warn('[water] unmatched shader fragment:', source);
    m.fragmentShader = next;
  };
  m.fragmentShader = 'uniform bool uGardenWater, uDayWater; uniform vec3 uDayMirror;\n' + m.fragmentShader;
  patch('vec3 d = (c-fogColor) / max(vec3(0.01),fogColor);', `
          vec3 clearRGB = uDayWater ? uDayMirror : fogColor;
          vec3 d = (c-clearRGB) / max(vec3(0.01),clearRGB);`);
  patch('vec3 sky = skyG * skyGain;', `
      if (uDayWater) {
        float down = smoothstep(0.36, 0.72, v.y);
        skyGain = mix(vec3(0.88, 1.04, 0.78), vec3(0.84, 1.02, 0.76), nearView);
        base *= mix(vec3(0.85, 1.13, 0.86), vec3(1.00, 1.05, 1.53), down);
      } else if (uGardenWater) {
        // The reflected hemisphere includes the orange band below the blue zenith.
        float grazing = 1.0 - smoothstep(0.04, 0.65, v.y);
        float exposed = smoothstep(0.04, 0.48, depth);
        skyG = mix(skyG, vec3(0.65, 0.19, 0.044), 0.30 * grazing * exposed);
        skyGain = mix(vec3(1.12, 1.04, 0.92), vec3(0.92, 0.80, 0.68), nearView);
        base *= mix(0.55, 0.78, grazing) * mix(0.55, 1.0, exposed);
      }
      vec3 sky = skyG * skyGain;`);
  patch('min(fres,0.22)', 'min(fres, uGardenWater ? 0.085 : 0.22)');
  // Raise the reflection floor only on exposed water, before transmission.
  patch('float alpha = 1.0 - transmission * (1.0 - fr);', `
        if (uDayWater) {
          float openSky = smoothstep(0.05, 0.14, refl.g) * (1.0 - shore);
          fr = max(fr, mix(0.17, 0.23, smoothstep(0.25, 0.68, v.y)) * openSky);
        }
        if (uGardenWater && !uDayWater) {
          float openSky = smoothstep(0.08, 0.29, refl.r) * (1.0 - shore);
          float farWater = 1.0 - smoothstep(0.06, 0.56, v.y);
          fr = max(fr, mix(0.045, 0.080, farWater) * openSky);
          // Preserve dark reflected silhouettes and limit grazing sky glare.
          fr = min(fr, mix(0.32, 0.12, openSky));
          fr = max(fr, 0.24 * (1.0 - openSky) * (1.0 - shore));
        }
        float alpha = 1.0 - transmission * (1.0 - fr);`);
  patch('if (foamMask > 0.02) {', `
        if (uGardenWater && !uDayWater) foamMask *= smoothstep(0.12, 0.40, depth);
        if (foamMask > 0.02) {`);
  patch('vec3 col = base * (alpha - fr) + refl * fr;', `
      if (uGardenWater && !uDayWater) {
        float bank = max(shore, 1.0 - smoothstep(0.02, 0.32, depth));
        vec3 edgeTint = vec3(0.016, 0.014, 0.012) * lvl;
        base = mix(base, min(base, edgeTint), bank);
        refl = mix(refl, min(refl, edgeTint), max(bank, cover));
      }
      if (uDayWater) refl = mix(refl, min(refl, shoreTint), cover);
      vec3 col = base * (alpha - fr) + refl * fr;
      if (uDayWater) {
        float Y = dot(col, vec3(0.2126,0.7152,0.0722)) / max(alpha, 0.001);
        float excess = max(Y - 0.115, 0.0);
        float knee = 0.115 + excess / (1.0 + 32.0 * excess);
        col *= mix(1.0, min(1.0, knee / max(Y, 0.001)), nearView);
      }`);
}
const sunDir = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color(), _c2 = new THREE.Color();
const dot3 = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
// sky colours for the water's high-camera fallback (see updateWaterFallback)
const waterSky = { hor: new THREE.Color(), zen: new THREE.Color(), ok: false, base: [new THREE.Color(), new THREE.Color()] };
function applyTime(i) {
  reflectionDirty = true;
  const t = TIMES[i];
  const phi = THREE.MathUtils.degToRad(90 - t.elev), theta = THREE.MathUtils.degToRad(t.az);
  const dir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
  sunDir.copy(dir);
  sun.color.set(t.sun); sun.intensity = t.int;
  sun.shadow.radius = i === 0 ? 2.5 : 4;
  hemi.intensity = t.fill ? t.fill[1] : 0;
  // ground bounce seen by the env map (and the dome below the horizon): albedo × (sun + sky)
  const groundL = _c.set(t.ground).multiplyScalar((t.bounceInt ?? t.int) * Math.sin(THREE.MathUtils.degToRad(t.elev)) / Math.PI + t.sky);
  setFog(scene.fog, t.fogD, t.fogH ?? 8, t.fogS ?? 0);
  backdrop.userData.uniforms.uSun.value.copy(dir);
  backdrop.userData.uniforms.uCityDay.value = i === 0;
  backdrop.userData.uniforms.uCityDusk.value = i === 1;
  backdrop.userData.city.userData.setWoodland(i === 0 || i === 1);
  const density = t.bd ?? 0.0016;
  backdrop.userData.uniforms.uDens.value = density;
  for (const hill of backdrop.userData.hills) hill.visible = density < 0.0022;
  // lamp-lit paper windows in the city outside the wall (backdrop.js), a few per lane at night
  if (backdrop.userData.uniforms?.uWin) backdrop.userData.uniforms.uWin.value = t.yuanxiao ? 0.7 : t.night ? 0.35 : t.rain ? 0.4 : i === 1 ? 0.05 : 0;
  scene.environmentIntensity = t.env ?? 1;
  // cool sky fill: shadows lit by the blue sky, not by the warm sun (dusk), and a faint cold ambient in the rain
  if (t.fill) { hemi.color.set(t.fill[0]); hemi.groundColor.set(t.fill[2] || '#2c2a26'); }
  const look = { sunDir: dir, sunCol: new THREE.Color(t.sun).multiplyScalar(t.night ? 1 : t.int / 9), moon: !!t.night, disk: i === 1, dusk: i === 1, stars: t.stars || 0, sat: t.sat, haze: t.haze };

  const onSky = (envTex, st) => {
    if (TIMES[timeIdx] !== t) return;
    scene.environment = envTex;
    reflectionDirty = true; // discard any reflection captured before the HDRI finished loading
    // Keep the distant plain and skyline tied to the dome, independently of local scattering.
    const fogC = st.horizon.clone();
    // 元宵: the lamp smoke over the garden takes a faint warm glow
    if (t.yuanxiao) fogC.lerp(_c2.setRGB(1.0, 0.55, 0.3).multiplyScalar(dot3(fogC) * 1.4), 0.45);
    backdrop.userData.uniforms.uFog.value.copy(fogC);
    if (i === 0) scene.fog.color.setRGB(0.21, 0.255, 0.32);
    else scene.fog.color.copy(fogC);
    skySys.setLook({ ...look, fog: fogC, ground: fogC.clone().multiplyScalar(i === 1 ? 1 : 0.92) });
    if (i === 0) {
      waterSky.hor.copy(dayMirror);
      waterSky.zen.setRGB(0.39, 0.46, 0.53);
    } else {
      waterSky.hor.copy(st.horizon);
      waterSky.zen.copy(st.zenith);
    }
    waterSky.ok = true;
    // uSkyTop/uSkyHor are aliases of water.js uSkyZenith/uSkyHorizon (same uniform objects)
    water.material.uniforms.uSkyTop.value.copy(waterSky.zen).convertLinearToSRGB();   // the water squares these (pre-linearised)
    water.material.uniforms.uSkyHor.value.copy(waterSky.hor).convertLinearToSRGB();
    renderer.shadowMap.needsUpdate = true;
  };
  skyReady = skySys.set({ id: HDRI[t.hdri], sunDir: dir, skyLevel: t.sky, sat: t.sat, ground: groundL.clone(), tint: t.tint }, onSky);
  wetUniform.value = t.rain ? 1 : 0;
  if (rain) { rain.visible = !!t.rain; rain.material.uniforms.uBright.value = 0.11 / t.exp * 1.4; }
  // lamps: building lanterns + doorway spill (rain / nights); 元宵 brightest
  lanternLights.setLevel(t.rain ? 0.62 : t.yuanxiao ? 1.3 : t.night ? 0.8 : 0, t.rain ? 1.05 : t.yuanxiao ? 1.2 : t.night ? 0.7 : 0, t.rain);
  lanternLights.update(0, camera, true);
  renderer.toneMappingExposure = t.exp;
  // the water's sun glint has a fixed strength: point it away when there is no sun (overcast / night)
  water.material.uniforms.uSun.value.copy(t.night || t.rain ? new THREE.Vector3(0, -1, 0) : dir);
  water.material.uniforms.uSky.value.set(t.night ? '#1a2131' : t.rain ? '#3a4148' : i === 1 ? '#c9a58c' : '#a9bcc6');
  water.material.uniforms.uDayWater.value = i === 0;
  water.material.uniforms.uGardenWater.value = i === 0 || i === 1;
  water.material.uniforms.uRain.value = t.rain ? 1 : 0;
  water.material.uniforms.uDeep.value.set(t.water[0]); water.material.uniforms.uShallow.value.set(t.water[1]);
  waterSky.ok = false;
  // 元宵: every lantern lit, 风灯 along the banks; 月夜: only building lanterns, dimmer. Lamp bodies are
  // the only things above the bloom threshold, so they (and their reflections) are what glows.
  // lamp bodies: bright enough to read as lit paper, not so bright that the tone curve flattens them
  // into a red blob (the shape and the gold caps must stay visible)
  MAT.lantern.emissiveIntensity = t.yuanxiao ? 1.6 : t.night ? 0.6 : t.rain ? 0.7 : i === 1 ? 0.25 : 0;
  // a lit lantern is seen by its own glow; its point light sits a hand below it and would otherwise
  // blow the red gauze out to pink-white, so the body's diffuse colour drops out when it is lit
  if (!MAT.lantern.userData.dayColor) MAT.lantern.userData.dayColor = MAT.lantern.color.clone();
  MAT.lantern.color.copy(MAT.lantern.userData.dayColor).multiplyScalar(t.night || t.rain ? 0.12 : 1);
  if (fengdeng) fengdeng.setLevel(t.rain ? 1 : t.yuanxiao ? 1 : t.night ? 0.8 : 0, i === 0);
  setWindowGlow(t.yuanxiao ? 0.8 : t.night ? 0.35 : t.rain ? 0.45 : i === 1 ? 0.06 : 0);
  people?.stage.reset();
  setRoomDay(t.night ? .28 : t.rain ? .54 : 1);
  if (gradePass) {
    const u = gradePass.uniforms, g = t.grade;
    u.uGrain.value = g.grain; u.uVig.value = g.vig; u.uSat.value = g.sat;
    u.uSatLo.value = g.satLo ?? 1; u.uRedKeep.value = g.redKeep ?? 0; u.uCool.value = g.cool ?? 0;
    u.uContrast.value = i === 0 ? 0 : (t.night || i === 1) ? 0.04 : 0.18;
    u.uToe.value = i === 0 ? 0.015 : (t.night || i === 1) ? 0.02 : 0.05;
    u.uWarm.value = i === 0 ? 0.01 : 0.025;
    u.uDay.value = i === 0;
    u.uDusk.value = i === 1;
    u.uRain.value = !!t.rain;
  }
  setInteriorLight(!!(t.night || t.rain), !!t.yuanxiao);
  snowUniform.value = t.snow ? 1 : 0;
  $('light').selectedIndex=i;
  $('season').value=t.snow?'winter':chosenSeason;
  setSeason($('season').value);
  renderer.shadowMap.needsUpdate=true;
  water.material.uniforms.uSnow.value = t.snow ? 1 : 0; // pond and streams freeze
  // round additive glow sprites read as fake: off; the boat lamps keep a small bright core only
  if (boatGlow) { boatGlow.visible = !!t.yuanxiao; boatGlow.material.size = 0.45; }
  if (snowfall) snowfall.visible = !!t.snow;
  if (grassRef) grassRef.visible = !t.snow; // 雪盖住草地
  if (lotusGroup) lotusGroup.forEach((o) => (o.visible = !t.snow && chosenSeason!=='winter')); // 荷叶 gone in winter
  if (lanternField) { lanternField.mesh.visible = !!t.yuanxiao; fieldGlow.visible = false; buildingGlow.visible = false; }
  if (festival) festival.visible = !!t.yuanxiao;
  $('b-time').textContent = '时辰：' + t.name;
  updateShadowFrustum(true);
  if (bloomPass) { bloomPass.enabled = !!(t.night || t.rain); bloomPass.strength = t.yuanxiao ? 0.55 : t.rain ? 0.25 : 0.3; bloomPass.threshold = t.yuanxiao ? 0.95 : t.rain ? 2.4 : 1.5; bloomPass.radius = 0.45; }
  waterSky.base[0].set(t.water[0]); waterSky.base[1].set(t.water[1]);
  sunFar.shadow.needsUpdate = true;
}

// ---------------------------------------------------------------- water from above
// The planar mirror is only rendered below 28 m. Above that (and partly already from a pavilion-roof
// height) the pond would show only its near-black body colour; real water seen from the air mirrors
// the sky. By day / dusk the body colours are pulled toward the HDRI horizon colour (grey-blue-green).
// If water.js exposes its own sky uniforms (uSkyZenith / uSkyHorizon) it handles this itself.
const _wd = new THREE.Color(), _ws = new THREE.Color();
const WATER_FB = [0.3, 0.38]; // fraction of the horizon radiance the deep / shallow body shows from above
function updateWaterFallback() {
  const u = water.material.uniforms, t = TIMES[timeIdx];
  if (u.uSkyZenith || !waterSky.ok || t.night || t.rain || t.snow) return;
  const h = camera.position.y - Math.max(heightAt(camera.position.x, camera.position.z), 0);
  const k = (0.3 + 0.7 * THREE.MathUtils.smoothstep(h, 10, 70)) * (t.wk ?? 1);
  const H = waterSky.hor.toArray(), tea = [0.054, 0.0504, 0.0252]; // shader tea × 0.6 at lvl 1.2
  // targets for the shader's deep / mid colours, solved back through its mix(u, tea, 0.6) * 0.2 / 0.26
  _wd.setRGB(...[0.8, 1.0, 0.98].map((m, i) => Math.max(0, (H[i] * WATER_FB[0] * m / 0.2 - tea[i]) / 0.4)));
  _ws.setRGB(...[0.85, 1.0, 0.9].map((m, i) => Math.max(0, (H[i] * WATER_FB[1] * m / 0.26 - tea[i]) / 0.4)));
  // keep the shader's brightness level (lvl = lum(uShallow) / 0.21, capped 1.2) at the top, so the bed and
  // the tea tint do not sink when the colours change
  const ls = dot3(_ws); if (ls < 0.26) _ws.multiplyScalar(0.26 / Math.max(ls, 1e-4));
  u.uDeep.value.copy(waterSky.base[0]).lerp(_wd, k);
  u.uShallow.value.copy(waterSky.base[1]).lerp(_ws, k);
}

// ---------------------------------------------------------------- camera-following sun shadow
// An orthographic shadow box around the part of the ground the camera is looking at: small (sharp
// contact shadows) at eye level, large from the air. Texel-snapped in light space so it does not
// swim; redrawn only after the camera moved ≈ a tenth of the box (shadowMap.autoUpdate stays off).
const shadowLast = { c: new THREE.Vector3(1e9, 0, 0), ext: 0 };
const _sv = new THREE.Vector3(), _sd = new THREE.Vector3(), _sr = new THREE.Vector3(), _su = new THREE.Vector3();
function updateShadowFrustum(force = false) {
  if (force) { // the far level: whole garden, fixed box, follows only the sun direction
    sunFar.target.position.set(0, 0, 0); sunFar.position.copy(sunDir).multiplyScalar(650);
    sunFar.target.updateMatrixWorld(); sunFar.updateMatrixWorld();
    sunFar.shadow.camera.updateProjectionMatrix(); sunFar.shadow.needsUpdate = true;
  }
  const cp = camera.position;
  const above = Math.max(1, cp.y - Math.max(heightAt(cp.x, cp.z), 0));
  const ext = THREE.MathUtils.clamp(above * 2.2 + 40, 60, 460);
  camera.getWorldDirection(_sd);
  // centre: where the view ray meets the ground, but never further than half a box from the camera
  let t = _sd.y < -0.02 ? (cp.y - 1) / -_sd.y : ext * 0.5;
  t = Math.min(t, ext * 0.5);
  _sv.set(cp.x + _sd.x * t, 0, cp.z + _sd.z * t);
  _sv.y = Math.max(heightAt(_sv.x, _sv.z), 0);
  if (!force && _sv.distanceTo(shadowLast.c) < ext / 10 && Math.abs(ext - shadowLast.ext) < ext * 0.15) return;
  shadowLast.c.copy(_sv); shadowLast.ext = ext;
  // light-space basis; snap the centre to whole shadow texels across the light direction
  const texel = (2 * ext) / sun.shadow.mapSize.x;
  _sr.crossVectors(sunDir, Math.abs(sunDir.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
  _su.crossVectors(_sr, sunDir).normalize();
  const a = Math.round(_sv.dot(_sr) / texel) * texel, b = Math.round(_sv.dot(_su) / texel) * texel, c = _sv.dot(sunDir);
  _sv.copy(_sr).multiplyScalar(a).addScaledVector(_su, b).addScaledVector(sunDir, c);
  sun.target.position.copy(_sv); sun.position.copy(_sv).addScaledVector(sunDir, 600);
  sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 1200 });
  sun.shadow.camera.updateProjectionMatrix();
  renderer.shadowMap.needsUpdate = true;
}

// ---------------------------------------------------------------- world
registerFlats();
const terrain = measureBuild('terrain', () => buildTerrain());
// The outer skirt covers the distant plain. Retain its field variation beneath a grey-green wash.
const skirtColors = terrain.getObjectByName('terrainSkirt')?.geometry.attributes.color;
if (skirtColors) {
  const field = new THREE.Color('#5d6150').multiplyScalar(0.45);
  for (let i = 0; i < skirtColors.count; i++) {
    _c.fromBufferAttribute(skirtColors, i).lerp(field, 0.84);
    skirtColors.setXYZ(i, _c.r, _c.g, _c.b);
  }
}
// Skirt shares the garden shader. Only constrain day / dusk radiance beyond the
// belt, leaving the entrance paving, near ground, rain and snow untouched.
const shadeTerrain = terrain.material.onBeforeCompile;
terrain.material.onBeforeCompile = function (sh, renderer) {
  shadeTerrain.call(this, sh, renderer);
  sh.uniforms.uOuterSun = backdrop.userData.uniforms.uSun;
  sh.uniforms.uOuterSky = backdrop.userData.uniforms.uFog;
  sh.uniforms.uCityDay = backdrop.userData.uniforms.uCityDay;
  sh.uniforms.uCityDusk = backdrop.userData.uniforms.uCityDusk;
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uOuterSky, uOuterSun; uniform bool uCityDay, uCityDusk;\n' + OUTER_HAZE + DUSK_HORIZON)
    .replace('#include <opaque_fragment>', `
      float outerField = (uCityDay || uCityDusk) ? smoothstep(25.0, 75.0, max(abs(wpW.x)-180.0, abs(wpW.z)-150.0)) : 0.0;
      float fieldShade = clamp(dot(outgoingLight, vec3(0.21,0.72,0.07)), 0.0, 0.25);
      outgoingLight = mix(outgoingLight, vec3(0.042,0.059,0.039) * (0.84 + fieldShade), outerField);
      #include <opaque_fragment>`)
    .replace('#include <fog_fragment>', `
      #include <fog_fragment>
      if (uCityDay && outerField > 0.0) {
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uOuterSky, outerField * outerMist(wpW));
      }`)
    // terrain.js adds its rim fog AFTER fog_fragment. Resolve dusk after that blend.
    .replace('#include <dithering_fragment>', `
      #include <dithering_fragment>
      if (uCityDusk && outerField > 0.0) {
        vec3 air = duskLand(normalize(wpW - cameraPosition), uOuterSun, length(wpW.xz), uOuterSky);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, air, outerField * outerMist(wpW));
      }`);
};
scene.add(terrain, water);
const waitForStones = performance.now();
await stonesReady;
buildMs.waitForStones = performance.now() - waitForStones;
const placesRoot = measureBuild('places', () => buildPlaces());
placesRoot.add(buildSigns());
scene.add(placesRoot);
const colliders = collectColliders(placesRoot);
bakeShelter(placesRoot);
bakeRoomLight(placesRoot);
const rooms=interiorViews(placesRoot);
placesRoot.traverse(o=>{
  if(o.userData.tableSize) registerFurniture(o,null,...o.userData.tableSize);
});
const bridges = measureBuild('bridges', () => buildBridges(batch)), bankRocks = measureBuild('bankRocks', () => buildBankRocks(placesRoot, bridges));
measureBuild('revetment', () => scene.add(bridges, bankRocks));
let lanternField = null, fieldGlow = null, buildingGlow = null;

const exclusions = L.places.filter((p) => p.w).map((p) => ({ x: p.x, z: p.z, hw: (Math.abs(Math.cos(p.rot || 0)) * p.w + Math.abs(Math.sin(p.rot || 0)) * p.d) / 2 + 1, hd: (Math.abs(Math.sin(p.rot || 0)) * p.w + Math.abs(Math.cos(p.rot || 0)) * p.d) / 2 + 1 }));
for (const [id, hw, hd] of [['zhengdian', 34, 26], ['zhengmen', 14, 10], ['paifang', 9, 5], ['longcui', 12, 12], ['tubi', 10, 10], ['luxue', 9, 6], ['qinfangting', 5, 15], ['cuizhang', 16, 10], ['aojing', 6, 5], ['qinfangzha', 9, 6], ['gongdu', 6, 6], ['huazhong', 5, 5], ['dicui', 6, 20], ['liaoting', 9, 11]]) {
  const p = L.places.find((q) => q.id === id); exclusions.push({ x: p.x, z: p.z, hw, hd });
}
exclusions.push({ x: 0, z: 59.7, hw: 10, hd: 2.6 });
const floraGroup = measureBuild('flora', () => buildFlora(flora, exclusions));
scene.add(floraGroup);
// Broadleaf shaders add their own sky bounce after lighting. Limit the result
// once per shared crown material, before distance fog and AgX.
const crownMaterials = new Set();
floraGroup.traverse(o => {
  if (!o.isMesh || !/-(leaf|leaves|strands|core|flower)(-far)?$/.test(o.name) || o.name.startsWith('lotus-')) return;
  const mat = o.material;
  if (crownMaterials.has(mat)) return;
  crownMaterials.add(mat);
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => key() + '|eveningCrown';
  mat.onBeforeCompile = function (sh, renderer) {
    compile.call(this, sh, renderer);
    sh.uniforms.uEveningCrown = backdrop.userData.uniforms.uCityDusk;
    sh.fragmentShader = 'uniform bool uEveningCrown;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      if (uEveningCrown) {
        float lumC = dot(outgoingLight, vec3(0.2126,0.7152,0.0722));
        outgoingLight *= 0.27 / (1.0 + 40.0 * lumC);
        #if NUM_DIR_LIGHTS > 0
          float tip = smoothstep(0.70, 0.98, (normal * mat3(viewMatrix)).y);
          float litTip = smoothstep(0.16, 0.55, dot(normal, directionalLights[0].direction));
          outgoingLight += vec3(0.045,0.017,0.005) * tip * litTip;
        #endif
      }
      #include <opaque_fragment>`);
  };
});
measureBuild('courtShade', () => bakeCourtShade(groundUniforms.uCanopy.value, colliders));
groundUniforms.uCanopy.value = courtMap.value;

// Static batching: merge every non-instanced mesh of the architecture by material.
function batch(root) {
  root.updateMatrixWorld(true);
  const byMat = new Map();
  const keep = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    if (o.userData.lantern) { const v = new THREE.Vector3(); o.getWorldPosition(v); lanternSpots.push([v.x, v.y, v.z]); }
    if (o.userData.keepSeparate) { keep.push(o); return; }
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    // Preserve shared vertices (roof rolls, shafts and mouldings). Mixed
    // batches need a sequential index for geometry authored as triangle soup.
    if (!g.index) {
      const n = g.attributes.position.count;
      const ids = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
      for (let i=0;i<n;i++) ids[i]=i;
      g.setIndex(new THREE.BufferAttribute(ids,1));
    }
    const keepAttrs = o.material.vertexColors ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
    for (const k of Object.keys(g.attributes)) if (!keepAttrs.includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups();
    (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(g);
  });
  const out = new THREE.Group(); out.name = 'batched';
  // Only split dense opaque batches. Frustum and shadow culling now reject
  // distant courtyards independently, without splitting transparent layers.
  function emit(mat,geos) {
    if (!mat.transparent && geos.length > 1 && geos.reduce((n,g)=>n+g.index.count,0)>135000) {
      const cells = new Map();
      for (const g of geos) {
        if (!g.boundingSphere) g.computeBoundingSphere();
        const {x,z}=g.boundingSphere.center;
        const id=Math.floor((x+180)/90)*10+Math.floor((z+150)/100);
        if (!cells.has(id)) cells.set(id,[]);
        cells.get(id).push(g);
      }
      if (cells.size>1) {
        for (const group of cells.values()) emit(mat,group);
        return;
      }
    }
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.castShadow = m.receiveShadow = true;
    out.add(m);
  }
  for (const [mat,geos] of byMat) emit(mat,geos);
  for (const k of keep) { k.updateMatrixWorld(true); const c = k.clone(); k.matrixWorld.decompose(c.position, c.quaternion, c.scale); out.add(c); }
  return out;
}
scene.remove(placesRoot);
const lanternSpots = [];
const PLACE0 = Object.fromEntries(L.places.map((p) => [p.id, p]));
let snowfall = null, lotusGroup = null, boatGlow = null, grassRef = null, rain = null, fengdeng = null;
const lanternLights = buildLanternLights(scene, 4, 2);
let people;
const walkMap = measureBuild('walkMap', () => buildWalkMap(PLACE0, [placesRoot, bridges], colliders));
const galleries = new Map();
placesRoot.updateMatrixWorld(true);
placesRoot.traverse(o => {
  const spec=o.userData.gallery;
  if (spec?.id) galleries.set(spec.id, {...spec, world:o.matrixWorld.clone(), local:o.matrixWorld.clone().invert()});
});
const batched = measureBuild('batch', () => batch(placesRoot));
// Patch only hall interiors. The roof, garden wall and ornamental trees
// have no need for the additional irradiance sampler.
placesRoot.traverse(o=>{if(o.userData.interiorRoom)lightRooms(o)});
scene.add(batched);
const grass = measureBuild('grass', () => buildGrass(renderer, terrain, [batched, bridges, bankRocks]));
water.material.uniforms.uCover.value = grass.userData.occlusion.texture;
water.material.uniforms.uCoverSize.value = grass.userData.occlusion.size;
scene.add(grass);
grassRef = grass;
let furniture;
placeInteriorModels(placesRoot, scene, camera, (holder,slot,width,depth) => {
  if(holder) {
    lightRooms(holder);
    registerFurniture(holder,slot,width,depth);
  }
  reflectionDirty = true;
  renderer.shadowMap.needsUpdate = true;
}).then(group => { furniture = group; });
lanternField = buildLanternField();
fieldGlow = buildGlow(lanternField.points, 3.4);
buildingGlow = buildGlow(lanternSpots, 4.5);
scene.add(lanternField.mesh, fieldGlow, buildingGlow);
// 第十八回：船上亦系各种精致盆景诸灯 — lamps strung along the pleasure boats on 元宵 night
const boatLamps = [];
for (const pr of props) if (pr.model === 'fang') for (let k = -3; k <= 3; k++) boatLamps.push([pr.x + Math.sin(pr.rot) * k * 1.2, 2.6 + (k % 2) * 0.2, pr.z + Math.cos(pr.rot) * k * 1.2]);
boatGlow = buildGlow(boatLamps, 3.0);
scene.add(boatGlow);
snowfall = buildSnowfall();
scene.add(snowfall);
rain = buildRain();
scene.add(rain);
// 沁芳亭 had no lamps, so on the rain night the bridge was the one dark spot on the 正门 → 怡红院 path.
// 第四十五回 the maids go about the rainy garden with 灯笼; here: four gauze lanterns under the
// pavilion's side beams and four paper 风灯 on stone posts at the bridge-end balusters. They join
// lanternSpots, so the nearest-lantern point lights land on them and pool on the wet deck.
{
  const p = PLACE0.qinfangting;
  if (p) {
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.rot || 0;
    const lampSpots = [];
    for (const [x, z] of [[2.1, 1.0], [2.1, -1.0], [-2.1, 1.0], [-2.1, -1.0]]) { const l = archLantern('palace'); l.position.set(x, 4.45, z); g.add(l); }
    const frame = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
    const wood = new THREE.Color('#403124'), bronze = new THREE.Color('#5a4a30');
    const paper = new THREE.MeshStandardMaterial({ color: '#3a2e22', emissive: '#ff7a1e', emissiveIntensity: 0, roughness: 0.8 });
    // Temper direct sun and specular glare on the matte paper and old wood.
    for (const mat of [frame, paper]) {
      const isPaper = mat === paper;
      mat.customProgramCacheKey = () => isPaper ? 'windLampPaper' : 'windLampFrame';
      mat.onBeforeCompile = sh => {
        sh.uniforms.uLampDay = backdrop.userData.uniforms.uCityDay;
        sh.fragmentShader = 'uniform bool uLampDay;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
          if (uLampDay) {
            vec3 limit = diffuseColor.rgb * ${isPaper ? 'vec3(1.38, 1.27, 1.10)' : 'vec3(0.83)'};
            vec3 excess = max(outgoingLight - 0.72 * limit, vec3(0.0));
            outgoingLight += excess / (1.0 + excess / (0.28 * limit)) - excess;
          }
          #include <opaque_fragment>`);
      };
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * 2.8, z = sz * 12.4;
      const part = (geo, mat, dx, y, dz, tint = wood) => {
        if (mat === frame) {
          const colors = new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3);
          for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
          geo.setAttribute('color', colors);
        }
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x + dx, 1.7 + y, z + dz);
        g.add(mesh);
        return mesh;
      };
      const stone = (bottom, top, y, height) =>
        part(new THREE.CylinderGeometry(top, bottom, height, 8), MAT.marble, 0, y + height / 2, 0);
      stone(0.19, 0.19, 0, 0.08);
      stone(0.175, 0.125, 0.08, 0.09);
      stone(0.135, 0.135, 0.17, 0.04);
      stone(0.11, 0.11, 0.21, 1.17);
      stone(0.135, 0.135, 1.38, 0.04);
      stone(0.12, 0.19, 1.42, 0.09);
      stone(0.20, 0.20, 1.51, 0.04);
      for (const y of [1.565, 2.035])
        part(new THREE.BoxGeometry(0.41, 0.03, 0.41), frame, 0, y, 0);
      for (const i of [-1, 1]) {
        for (const j of [-1, 1])
          part(new THREE.BoxGeometry(0.03, 0.44, 0.03), frame, i * 0.17, 1.8, j * 0.17);
        part(new THREE.BoxGeometry(0.32, 0.44, 0.008), paper, 0, 1.8, i * 0.16);
        part(new THREE.BoxGeometry(0.008, 0.44, 0.32), paper, i * 0.16, 1.8, 0);
      }
      lampSpots.push(new THREE.Vector3(x, 1.7 + 1.8 + 0.35, z));
      const radius = Math.SQRT2 * 0.24;
      part(new THREE.ConeGeometry(radius, 0.22, 4), frame, 0, 2.16, 0).rotation.y = Math.PI / 4;
      for (const i of [-1, 1]) for (const j of [-1, 1]) {
        const axis = new THREE.Vector3(i * 0.24, -0.22, j * 0.24);
        const rib = part(new THREE.CylinderGeometry(0.016, 0.012, axis.length(), 6),
          frame, i * 0.12, 2.16, j * 0.12);
        rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
      }
      part(new THREE.SphereGeometry(0.045, 10, 6), frame, 0, 2.30, 0, bronze);
    }
    const b = batch(g); scene.add(b);
    g.updateMatrixWorld(true);
    for (const v of lampSpots) { v.applyMatrix4(g.matrixWorld); lanternSpots.push([v.x, v.y, v.z]); }
    const frameBatch = b.children.find(mesh => mesh.material === frame);
    fengdeng = { group: b, setLevel: (v, day) => {
      frameBatch.material = day ? frame : MAT.beamPlain;
      paper.color.set(day ? '#b9ae94' : '#3a2e22');
      paper.emissive.set(day ? '#000000' : '#ff7a1e');
      paper.emissiveIntensity = day ? 0 : v * 0.22;
    } };
  }
}
lanternLights.setSpots(lanternSpots);
// 第十八回「處處燈光相映」: on 元宵 night every hall carries a string of small gauze lamps along its front
// eave (on the line of its hanging lanterns, a little above and past both ends), every bridge a row on
// each railing, and the bank lamps glow warm amber instead of party colours. One InstancedMesh, emissive
// only (no extra point lights); the lamp bodies sit just over the bloom threshold, so they glow and
// mirror in the pond without blowing out into discs.
const festival = (() => {
  const pts = [];
  // rows of hanging lanterns under one eave (same height, chained < 6 m apart)
  const used = new Uint8Array(lanternSpots.length);
  for (let i = 0; i < lanternSpots.length; i++) {
    if (used[i]) continue;
    const row = [lanternSpots[i]]; used[i] = 1;
    for (let grow = true; grow;) {
      grow = false;
      for (let j = 0; j < lanternSpots.length; j++) {
        if (used[j]) continue; const q = lanternSpots[j];
        if (row.some((r) => Math.abs(r[1] - q[1]) < 0.3 && (r[0] - q[0]) ** 2 + (r[2] - q[2]) ** 2 < 36)) { row.push(q); used[j] = 1; grow = true; }
      }
    }
    if (row.length < 2) continue;
    let a = row[0], b = row[1], best = -1;
    for (const p of row) for (const q of row) { const d = (p[0] - q[0]) ** 2 + (p[2] - q[2]) ** 2; if (d > best) { best = d; a = p; b = q; } }
    const len = Math.sqrt(best), dx = (b[0] - a[0]) / len, dz = (b[2] - a[2]) / len, ext = 1.6, step = 0.85;
    const n = Math.max(2, Math.round((len + 2 * ext) / step));
    for (let k = 0; k <= n; k++) {
      const t = -ext + (len + 2 * ext) * k / n, f = (k % 4) / 4; // sag between hooks every 4 lamps
      pts.push([a[0] + dx * t, a[1] + 1.05 - 0.16 * Math.sin(Math.PI * f), a[2] + dz * t]);
    }
  }
  // courtyard walls (3.2 m): a string under the coping on the outer face, the gate gap left dark
  for (const pl of L.places) {
    if (pl.type !== 'courtyard' || !pl.w) continue;
    const y = heightAt(pl.x, pl.z) + 2.85, cs = Math.cos(pl.rot || 0), sn = Math.sin(pl.rot || 0), hw = pl.w / 2 + 0.45, hd = pl.d / 2 + 0.45;
    const sides = [[-hw, hd, hw, hd], [hw, hd, hw, -hd], [hw, -hd, -hw, -hd], [-hw, -hd, -hw, hd]];
    for (const [x0, z0, x1, z1] of sides) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 1.5);
      for (let k = 0; k <= n; k++) {
        const lx = x0 + (x1 - x0) * k / n, lz = z0 + (z1 - z0) * k / n;
        if (lz > 0 && Math.abs(lz - hd) < 0.01 && Math.abs(lx) < 2.6) continue; // gate
        pts.push([pl.x + lx * cs + lz * sn, y - 0.12 * Math.sin(Math.PI * (k % 3) / 3), pl.z - lx * sn + lz * cs]);
      }
    }
  }
  // bridges: a lamp on every other baluster of both railings
  const box = new THREE.Box3(), inv = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const br of bridges.children) {
    br.updateMatrixWorld(true);
    // At festival time, follow the folds instead of hanging lamps in the air
    // along the bounding box of a crooked bridge.
    if(br.userData.walkBridge){
      for(const [x,y,z] of br.userData.walkBridge.lamps){
        v.set(x,y,z).applyMatrix4(br.matrixWorld);
        pts.push(v.toArray());
      }
      continue;
    }
    inv.copy(br.matrixWorld).invert(); box.makeEmpty();
    br.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv); box.union(bb); } });
    if (box.isEmpty()) continue;
    const L0 = box.max.x - box.min.x, n = Math.max(2, Math.round(L0 / 1.6));
    for (const zz of [box.min.z + 0.15, box.max.z - 0.15]) for (let k = 0; k <= n; k++) {
      const x = box.min.x + L0 * k / n;
      v.set(x, br.userData.deck(x)+1.55, zz).applyMatrix4(br.matrixWorld);
      pts.push(v.toArray());
    }
  }
  const geo = new THREE.SphereGeometry(0.22, 8, 6); geo.scale(1, 1.3, 1);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), Math.max(1, pts.length));
  const M = new THREE.Matrix4(), c = new THREE.Color();
  pts.forEach(([x, y, z], i) => { M.makeTranslation(x, y, z); mesh.setMatrixAt(i, M); mesh.setColorAt(i, c.setRGB(1.0, 0.24 + 0.1 * ((i * 7) % 5) / 4, 0.04).multiplyScalar(3.4)); });
  mesh.count = pts.length; mesh.visible = false; mesh.name = 'festivalLamps'; mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
})();
// the bank / willow lamps (details.js): warm amber and red gauze, not party colours
if (lanternField?.mesh?.instanceColor) {
  const c = new THREE.Color(), warm = ['#ff7a2a', '#ffa848', '#ff5a24', '#ff8c38'];
  for (let i = 0; i < lanternField.mesh.count; i++) lanternField.mesh.setColorAt(i, c.set(warm[i % warm.length]).multiplyScalar(2.2));
  lanternField.mesh.instanceColor.needsUpdate = true;
}
// doorway spill for gates and courtyard entrances (the front is +z rotated by rot, as in viewFor)
lanternLights.setDoors(L.places.filter((p) => ['gate', 'courtyard', 'palace', 'temple', 'thatch_hall', 'hilltop_hall', 'village'].includes(p.type)).map((p) => {
  const off = (p.d ? p.d / 2 : p.type === 'gate' ? 3.5 : 6) + 1.2, x = p.x + Math.sin(p.rot || 0) * off, z = p.z + Math.cos(p.rot || 0) * off;
  return [x, Math.max(heightAt(x, z), GROUND) + 1.4, z, 3];
}));
lotusGroup = floraGroup.children.filter((o) => o.userData.lotus);

const showPeople = query.get('people') !== '0';
const propsReady = placeProps(showPeople ? props : props.filter(slot => !FIGURES.has(slot.model)), scene);
// Generate only panels used by the assembled garden while prop models load.
measureBuild('lattices', () => prepareLattices(scene));
initDynamics({ scene, camera, terrain, water, flora: floraGroup, heightAt, waterDepthMetric, layout: L, getSeason: () => $('season').value, getTimeMode: () => TIMES[timeIdx].name });
const fireflyPts = scene.children.find((o) => o.isPoints && o.geometry?.attributes?.aSeed && o.material?.uniforms?.uScale) || null;
applyTime(0);

// ---------------------------------------------------------------- controls
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 0, 0);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI * 0.47;
orbit.minDistance = 8; orbit.maxDistance = 700;
orbit.update();

let mode = 'orbit';
const keys = new Set();
function measureTools() {
  document.documentElement.style.setProperty('--tools-end', ($('tools').getBoundingClientRect().bottom + 10) + 'px');
}
new ResizeObserver(measureTools).observe($('tools'));
addEventListener('resize', measureTools);
const EYE = 1.6;
const walk = { yaw: 0, pitch: 0, eyeY: 0 };
const guide = makeGuide(route, walkMap.floor, EYE, camera, walk, $('guide'));
$('b-guide').onclick = () => {
  const rejoin = mode === 'walk';
  setMode('walk', false);
  $('card').hidden = true;
  guide.start(rejoin);
};
const settings=$('garden-options'),lens=$('lens'), joystick=$('walkpad');
const ambience=soundscape();
const stick={x:0,y:0,id:null};
const busy = () => settings.open || people?.busy || !$('about').hidden;
let drag = null;
function resetStick(){
  stick.x=stick.y=0;stick.id=null;
  joystick.style.removeProperty('--jx');joystick.style.removeProperty('--jy');
}
function stopInput() { keys.clear(); drag = null; if(stick.id!==null)resetStick(); }
function steer(e){
  if(e.pointerId!==stick.id)return;
  const r=joystick.getBoundingClientRect();
  const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
  const k=Math.max(33,Math.hypot(x,y));
  stick.x=x/k;stick.y=y/k;
  joystick.style.setProperty('--jx',stick.x*33+'px');
  joystick.style.setProperty('--jy',stick.y*33+'px');
}
joystick.addEventListener('pointerdown',e=>{
  if(!matchMedia('(pointer:coarse)').matches || busy() || stick.id!==null)return;
  joystick.setPointerCapture(e.pointerId);stick.id=e.pointerId;steer(e);
});
joystick.addEventListener('pointermove',steer);
joystick.addEventListener('lostpointercapture',e=>{if(e.pointerId===stick.id)resetStick()});
addEventListener('blur', stopInput);
addEventListener('keydown', e => {
  if (!lens.hidden && e.code==='Escape') { togglePhoto(); return; }
  if (busy() || e.altKey || e.metaKey || e.ctrlKey || e.target.matches?.('input,textarea,select')) return;
  if (!e.repeat && e.code==='KeyH' && lens.hidden){toggleHud();return}
  if (!e.repeat && e.code==='KeyP') {togglePhoto();return}
  if (!lens.hidden && !/^(Key[WASD]|Arrow)/.test(e.code)) return;
  if (e.code === 'KeyF' && !e.repeat) { mode === 'walk' ? $('b-orbit').click() : setMode('walk'); return; }
  if (mode !== 'walk') return;
  if (guide.active && e.code === 'Space' && !e.repeat) { e.preventDefault(); $('guide').querySelector('.play').click(); return; }
  if (guide.active && /^(Key[WASD]|Arrow|Escape)/.test(e.code)) guide.stop();
  if (e.code.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
document.querySelectorAll('#walkpad button').forEach(b => {
  b.addEventListener('pointerdown', e => {
    if (busy()) return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    keys.add(b.dataset.k);
  });
  for (const ev of ['lostpointercapture', 'pointerup', 'pointercancel']) b.addEventListener(ev, () => keys.delete(b.dataset.k));
});
renderer.domElement.addEventListener('pointerdown', e => {
  if (busy() || drag) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
  if (mode === 'walk') renderer.domElement.setPointerCapture(e.pointerId);
});
addEventListener('pointermove', e => {
  if (busy() || drag?.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  drag.x = e.clientX; drag.y = e.clientY;
  if (mode === 'walk') {
    if (guide.active && drag.moved > 3) guide.pause();
    walk.yaw -= dx * 0.004;
    walk.pitch = THREE.MathUtils.clamp(walk.pitch - dy * 0.003, -1.35, 1.35);
  }
});
addEventListener('pointercancel', e => { if (drag?.id === e.pointerId) drag = null; });
addEventListener('pointerup', e => {
  if (drag?.id !== e.pointerId) return;
  if (!busy() && lens.hidden && drag.moved < 6) pick(e);
  drag = null;
});

let gallery=null;
function leaveGallery(){
  gallery=null;
  $('descend').hidden=true;
}
$('gallery').onchange=e=>{
  const [id,foot]=e.target.value.split('-');
  const level=galleries.get(id);
  if(!level) return;
  settings.close();
  e.target.value='';
  if(foot){
    const {a,sign,front}=level.stair;
    const at=new THREE.Vector3(a*sign,0,front+1.25).applyMatrix4(level.world);
    const aim=new THREE.Vector3(a*sign,3.2,front-3).applyMatrix4(level.world);
    return setWalkPose(at.x,walkMap.floor(at.x,at.z)+EYE,at.z,aim.x,aim.y,aim.z);
  }
  // Look down the gaps between the three towers and the rear of the hall.
  const main=level.id==='daguan';
  const x=main?-8.6:0;
  const at=new THREE.Vector3(x,level.y+EYE,level.d/2+.2).applyMatrix4(level.world);
  const side=level.id==='hanfang'?-15:level.id==='zhuijin'?15:-23;
  const target=new THREE.Vector3(side,level.y-2,level.d/2+28).applyMatrix4(level.world);
  setWalkPose(at.x,at.y,at.z,target.x,target.y,target.z);
  gallery=level;
  $('descend').hidden=false;
};
$('descend').onclick=()=>{
  if(!gallery)return;
  const front=new THREE.Vector3(0,0,gallery.d/2+3).applyMatrix4(gallery.world);
  const spot=walkMap.nearest(front.x,front.z);
  if(!spot)return enterPlace(PLACE.zhengdian);
  const center=new THREE.Vector3().setFromMatrixPosition(gallery.world);
  setWalkPose(spot.x,spot.y+EYE,spot.z,center.x,spot.y+3,center.z);
};
function setWalkPose(x, y, z, lookX, lookY, lookZ) {
  leaveGallery();
  guide.stop();
  if (mode !== 'walk') setMode('walk', false);
  camera.fov = 46;
  camera.updateProjectionMatrix();
  stopInput();
  flight = null;
  $('card').hidden = true;
  camera.position.set(x, y, z);
  walk.eyeY = y;
  walk.yaw = Math.atan2(x - lookX, z - lookZ);
  walk.pitch = Math.atan2(lookY - y, Math.hypot(x - lookX, z - lookZ));
  camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
}
// Local (right, front, target right, target front, height above floor).
const closeViews = {
  zhengmen: [0, 9.6, 0, 2, 4.4], cuizhang: [0, 13.3, -0.3, 3.3, 2.2],
  qinfangting: [0, 6.8, 0, 0, 2.8], zhengdian: [4, 15, 0, 6, 4.5],
  xiaoxiang: [1.5, 7.4, 0, 0, 2.7], yihong: [0, 10.8, 3.8, 3.5, 3],
  hengwu: [6, 2, 2, -5, 2.6], dicui: [2.7, 7.2, 0, 0, 3],
  paifang: [3, 10, 0, 0, 5], huazhong: [2.5, 4, 1.5, 1.3, 1],
  gongdu: [0, 3, -0.9, 0.3, 1], ouxiang: [5, 12, 0, 0, 2.6],
  tubi: [0, 7.3, 0, 36, -1.1], longcui: [0, 8, -5, 3, 3.1],
};
function enterPlace(p, close = false) {
  if (close) {
    const [x,z,tx,tz,h] = closeViews[p.id] || [1.4, p.d ? p.d*0.24 : 5.5, 0, 0, 2.6];
    const a = p.rot || 0, c = Math.cos(a), s = Math.sin(a);
    const spot = walkMap.nearest(p.x + c*x + s*z, p.z - s*x + c*z);
    if (spot) {
      setWalkPose(spot.x, spot.y + EYE, spot.z, p.x + c*tx + s*tz, spot.y + h, p.z - s*tx + c*tz);
      camera.fov = 46;
      camera.updateProjectionMatrix();
      return;
    }
  }
  const distance = { zhengmen: 12, qinfangting: 11, zhengdian: 24, dicui: 9, cuizhang: 12 }[p.id] ?? (p.d ? p.d / 2 - 4 : 8);
  const x = p.x + distance * Math.sin(p.rot || 0);
  const z = p.z + distance * Math.cos(p.rot || 0);
  const spot = walkMap.nearest(x, z);
  if (spot) setWalkPose(spot.x, spot.y + EYE, spot.z, p.x, spot.y + EYE + 0.3, p.z);
}
function collide(x, z, r = 0.45) {
  for (const [ax, az, bx, bz] of colliders) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz);
    if (d < r) { const k = (r - d) / (d || 1); x += (x - px) * k; z += (z - pz) * k; }
  }
  return [x, z];
}

function setMode(m, land = true) {
  if(m !== 'walk' || !land) leaveGallery();
  guide.stop();
  const from = mode;
  stopInput();
  if (m !== 'tour' && autoplay) {
    clearInterval(autoplay); autoplay = null; $('t-play').textContent = '自动';
  }
  mode = m;
  camera.fov = m === 'walk' ? 46 : 38;
  camera.near = m === 'walk' ? 0.1 : 0.3;
  camera.updateProjectionMatrix();
  $('b-orbit').setAttribute('aria-pressed', m === 'orbit');
  $('b-walk').setAttribute('aria-pressed', m === 'walk');
  $('b-tour').setAttribute('aria-pressed', m === 'tour');
  orbit.enabled = m === 'orbit';
  $('walkpad').hidden = m !== 'walk';
  $('tour').hidden = m !== 'tour';
  $('hint').hidden = m === 'tour';
  $('hint').textContent = m === 'walk' ? 'WASD / 方向键行走 · Shift 快走 · 拖动环顾 · 小地图移步 · F 返回鸟瞰'
    : '拖动旋转 · 滚轮缩放 · 点击景点看原文 · F 第一人称';
  if (m === 'walk') {
    flight = null;
    if (land && from !== 'walk') {
      const current = from === 'tour' ? stops[tourIdx] : !$('card').hidden && PLACE[$('card').dataset.place];
      enterPlace(current || PLACE.zhengmen);
    }
  }
  if (m === 'orbit') { flyTo(null); orbit.target.set(camera.position.x, 0, camera.position.z).lerp(new THREE.Vector3(), 0.0); }
  if (m === 'tour') goStop(tourIdx);
}
$('b-orbit').onclick = () => { setMode('orbit'); overview(); };
$('b-walk').onclick = () => setMode('walk');
$('b-tour').onclick = () => setMode('tour');
$('b-time').onclick = () => applyTime((timeIdx = (timeIdx + 1) % TIMES.length));
function setTime(i) { timeIdx = i; applyTime(i); }
let showLabels = true;
$('b-labels').onclick = () => { showLabels = !showLabels; $('b-labels').setAttribute('aria-pressed', showLabels); $('labels').hidden = !showLabels; };
$('b-about').onclick = () => ($('about').hidden = false);
$('about-close').onclick = () => ($('about').hidden = true);

function overview() { flyTo({ pos: new THREE.Vector3(115, 150, 255), target: new THREE.Vector3(0, 0, 0) }); }

// ---------------------------------------------------------------- camera flights
let flight = null;
function flyTo(f, dur = 2.6) {
  if (!f) { flight = null; return; }
  const target0 = mode === 'orbit' ? orbit.target.clone() : camera.position.clone().add(new THREE.Vector3(0, 0, -10).applyQuaternion(camera.quaternion));
  flight = { p0: camera.position.clone(), t0: target0, p1: f.pos, t1: f.target, t: 0, dur };
}
function viewFor(p, dist) {
  const ty = (p.id === 'qinfangting' ? 2 : heightAt(p.x, p.z)) + 3;
  const target = new THREE.Vector3(p.x, ty, p.z);
  const D = dist ?? (p.type === 'scene' ? 7 : p.w ? Math.max(p.w, p.d) * 1.15 + 14 : 30);
  const a = (p.rot || 0) + 0.35;
  const pos = new THREE.Vector3(p.x + Math.sin(a) * D, ty + D * 0.55, p.z + Math.cos(a) * D);
  pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + 4);
  return { pos, target };
}

// ---------------------------------------------------------------- info card
const PLACE = Object.fromEntries(L.places.map((p) => [p.id, p]));
function enterRoom(id){
  const room=rooms[id];
  if(!room)return;
  settings.close();
  const [x,y,z]=room.eye;
  const floor=walkMap.floor(x,z);
  const h=floor!==null && Math.abs(floor+EYE-y)<.5 ? floor+EYE : y;
  setWalkPose(x,h,z,...room.target);
}
for(const [id,room] of Object.entries(rooms))$('room').add(new Option(room.title,id));
$('room').onchange=e=>{enterRoom(e.target.value);e.target.value=''};
// Eye-level details inaccessible from a building-centred camera.
// Each point must be on a walkable surface, with a clear line along the path.
const gardenDetails={
  gate:['xiaoxiang','潇湘馆 · 竹掩粉垣',-58,79,-58,3.25,73],
  walk:['xiaoxiang','潇湘馆 · 翠竹夹路',-58,70,-56.6,3.1,56],
  stream:['xiaoxiang','潇湘馆 · 竹下清泉',-56.6,62,-51,2.1,63],
  well:['daoxiang','稻香村 · 土井桔槔',-108.65,43,-107.18,2.87,37.2],
  tumi:['huajing','花径 · 荼蘼架',-132.65,-13.15,-131.3,3,-21.3],
  muxiang:['huajing','花径 · 木香棚',-131,-22.8,-130.8,3.15,-29.5],
  moon:['yihong','怡红院 · 竹篱花障',98,43,98,2.6,52],
  roses:['yihong','怡红院 · 蔷薇架',84,89.75,100,3,89.75],
};
function detailPose(id){
  const [,,x,z,...target]=gardenDetails[id];
  const floor=walkMap.floor(x,z);
  if(floor!==null)setWalkPose(x,floor+EYE,z,...target);
}
const outdoor=document.createElement('optgroup');
outdoor.label='庭园细看';
for(const [id,[,name]] of Object.entries(gardenDetails))outdoor.append(new Option(name,'detail-'+id));
$('destinations').append(outdoor);
const indoor=document.createElement('optgroup');
indoor.label='入室细看';
for(const [id,room] of Object.entries(rooms))indoor.append(new Option(room.title,'room-'+id));
for (const p of L.places) $('destinations').add(new Option(p.name.split('·')[0], p.id));
$('destinations').append(indoor);
$('destinations').onchange = e => {
  if(e.target.value.startsWith('detail-')){
    detailPose(e.target.value.slice(7));e.target.value='';e.target.blur();return;
  }
  if(e.target.value.startsWith('room-')){
    enterRoom(e.target.value.slice(5));e.target.value='';e.target.blur();return;
  }
  const p = PLACE[e.target.value];
  if (!p) return;
  e.target.value = '';
  e.target.blur();
  enterPlace(p, true);
};
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function showCard(p) {
  const c = $('card');
  c.innerHTML = `<button class="close" aria-label="关闭">×</button>
    <h2>${esc(p.name)}</h2>
    <div class="meta">${p.resident ? '居者 · ' + esc(p.resident) + '　' : ''}第${p.chapter}回</div>
    ${p.plaque ? `<div class="plaque">${esc(p.plaque)}</div>` : ''}
    ${p.couplet ? `<div class="couplet">${esc(p.couplet[0])}，${esc(p.couplet[1])}。</div>` : ''}
    <blockquote>${esc(p.quote)}</blockquote>
    ${p.note ? `<div class="note">${esc(p.note)}</div>` : ''}`;
  if(p.id==='daoxiang'){
    const note=document.createElement('p');
    note.className='note';
    note.textContent='篱外取水 · 桔槔用木架支起长杆，长端系桶，短端悬石。汲水时压低长端，提桶时便可借石重省力。';
    c.append(note);
  }
  c.dataset.place = p.id;
  const visit = document.createElement('button');
  visit.className = 'btn primary visit';
  visit.textContent = '第一人称 · 到此漫步';
  visit.onclick = () => enterPlace(p);
  const detail = document.createElement('button');
  detail.className = 'btn visit';
  detail.textContent = '近看细部';
  detail.onclick = () => enterPlace(p, true);
  c.append(visit, detail);
  for(const [id,[place,name]] of Object.entries(gardenDetails)){
    if(place!==p.id)continue;
    const btn=document.createElement('button');
    btn.className='btn visit';
    btn.textContent=name.split(' · ')[1];
    btn.onclick=()=>detailPose(id);
    c.append(btn);
  }
  const connected={tuiwu:'xiaoxiang',liangfang:'daoxiang',nongju:'daoxiang',chashi:'longcui'};
  for(const [id,room] of Object.entries(rooms)){
    if((connected[id]||id)!==p.id)continue;
    const inside=document.createElement('button');
    inside.className='btn visit';
    inside.textContent='入室 · '+room.title.split(' · ').at(-1);
    inside.onclick=()=>enterRoom(id);
    c.append(inside);
  }
  const view=document.createElement('button');
  view.className='btn visit';
  view.textContent='俯看全景';
  view.onclick=()=>{setMode('orbit');flyTo(viewFor(p));c.hidden=true};
  c.append(view);
  c.hidden = false;
  c.querySelector('.close').onclick = () => (c.hidden = true);
}
const ray = new THREE.Raycaster();
function pick(e) {
  if (e.target !== renderer.domElement) return;
  const m = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(m, camera);
  const hit = ray.intersectObjects([terrain, batched], true)[0];
  if (!hit) return;
  let best = null, bd = Infinity;
  for (const p of L.places) { const d = Math.hypot(p.x - hit.point.x, p.z - hit.point.z) - (p.w ? Math.max(p.w, p.d) / 2 : 6); if (d < bd) { bd = d; best = p; } }
  if (best && bd < 14) showCard(best);
}

// ---------------------------------------------------------------- labels
const lblEls = labels.map((l) => {
  const el = document.createElement('div');
  el.className = 'lbl';
  el.innerHTML = esc(l.place.name.split('·')[0]) + (l.place.resident ? `<small>${esc(l.place.resident)}</small>` : '');
  el.onclick = () => { showCard(l.place); if (mode === 'orbit') flyTo(viewFor(l.place)); };
  $('labels').appendChild(el);
  return { el, pos: l.pos };
});
const tmpV = new THREE.Vector3();
function updateLabels() {
  if (!showLabels) return;
  const eyeLevel = camera.position.y - heightAt(camera.position.x, camera.position.z) < 8; // near the ground labels would show through walls
  for (const { el, pos } of lblEls) {
    tmpV.copy(pos).project(camera);
    const dist = camera.position.distanceTo(pos);
    const vis = tmpV.z < 1 && Math.abs(tmpV.x) < 1.05 && Math.abs(tmpV.y) < 1.05 && dist < (mode === 'walk' || eyeLevel ? 45 : 900);
    el.hidden = !vis;
    if (vis) { el.style.left = ((tmpV.x + 1) / 2) * innerWidth + 'px'; el.style.top = ((1 - tmpV.y) / 2) * innerHeight + 'px'; el.style.opacity = dist > 420 ? 0.75 : 1; }
  }
}

// ---------------------------------------------------------------- tour (第十七回)
const stops = L.places.filter((p) => p.tour).sort((a, b) => a.tour - b.tour);
const tourTarget = new THREE.Vector3();
let tourIdx = 0, autoplay = null;
function goStop(i) {
  tourIdx = (i + stops.length) % stops.length;
  const p = stops[tourIdx];
  $('t-step').textContent = `第 ${tourIdx + 1} / ${stops.length} 站`;
  $('t-name').textContent = p.name;
  $('t-quote').textContent = p.quote;
  $('card').hidden = true;
  const dist = { zhengmen: 34, cuizhang: 30, qinfangting: 26, paifang: 26, qinfangzha: 26, zhengdian: 70, huajing: 40, liaoting: 30 }[p.id];
  const view = viewFor(p, dist);
  tourTarget.copy(view.target);
  flyTo(view, 3.2);
}
$('t-prev').onclick = () => goStop(tourIdx - 1);
$('t-next').onclick = () => goStop(tourIdx + 1);
$('t-play').onclick = () => {
  if (autoplay) { clearInterval(autoplay); autoplay = null; $('t-play').textContent = '自动'; return; }
  $('t-play').textContent = '暂停';
  autoplay = setInterval(() => goStop(tourIdx + 1), 9000);
};

// ---------------------------------------------------------------- minimap
const mm = $('mm'), mx = mm.getContext('2d');
const MMW = mm.width, MMH = mm.height, pad = 14;
const sx = (x) => pad + ((x - L.bounds.x[0]) / (L.bounds.x[1] - L.bounds.x[0])) * (MMW - pad * 2);
const sz = (z) => pad + ((z - L.bounds.z[0]) / (L.bounds.z[1] - L.bounds.z[0])) * (MMH - pad * 2);
const mmBase = document.createElement('canvas'); mmBase.width = MMW; mmBase.height = MMH;
(function drawBase() {
  const g = mmBase.getContext('2d');
  g.fillStyle = '#e7dfcb'; g.fillRect(0, 0, MMW, MMH);
  g.fillStyle = '#c9cfae'; g.fillRect(sx(-180), sz(-150), sx(180) - sx(-180), sz(150) - sz(-150));
  for (const h of L.hills) { g.fillStyle = 'rgba(95,110,70,0.35)'; g.beginPath(); g.arc(sx(h.x), sz(h.z), (h.r / 360) * (MMW - pad * 2), 0, 7); g.fill(); }
  g.strokeStyle = '#5f8b93'; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of L.water.streams) { g.lineWidth = s.width * 0.55; g.beginPath(); s.pts.forEach(([x, z], i) => (i ? g.lineTo(sx(x), sz(z)) : g.moveTo(sx(x), sz(z)))); g.stroke(); }
  const pd = L.water.pond; g.fillStyle = '#5f8b93';
  g.beginPath(); g.ellipse(sx(pd.cx), sz(pd.cz), pd.rx * (MMW - pad * 2) / 360, pd.rz * (MMH - pad * 2) / 300, 0, 0, 7); g.fill();
  g.strokeStyle = '#3a3a34'; g.lineWidth = 2; g.strokeRect(sx(-180), sz(-150), sx(180) - sx(-180), sz(150) - sz(-150));
  g.beginPath();
  route.forEach(([x,z],i) => i && !arrivals.has(i) ? g.lineTo(sx(x),sz(z)) : g.moveTo(sx(x),sz(z)));
  g.strokeStyle = '#faf0c9'; g.lineWidth = 4; g.stroke();
  g.strokeStyle = '#946636'; g.lineWidth = 1.4; g.stroke();
  for (const p of L.places) {
    g.fillStyle = p.resident ? '#9b3a2a' : '#2c3a3a';
    g.beginPath(); g.arc(sx(p.x), sz(p.z), p.resident ? 4.5 : 3, 0, 7); g.fill();
  }
  g.fillStyle = '#2c3a3a'; g.font = '15px "Kaiti SC","STKaiti",serif'; g.textAlign = 'center';
  g.fillText('北', MMW - 12, 18);
})();
function drawMinimap() {
  mx.drawImage(mmBase, 0, 0);
  if (guide.active) {
    mx.beginPath(); mx.moveTo(sx(camera.position.x), sz(camera.position.z));
    for (let n=1; n<=30; n++) {
      if (guide.crosses(guide.distance,guide.distance+n)) break;
      const [x,z] = guide.sample(Math.min(guide.length,guide.distance+n));
      mx.lineTo(sx(x),sz(z));
    }
    mx.strokeStyle = '#a22f26'; mx.lineWidth = 4; mx.stroke();
  }
  const x = sx(camera.position.x), z = sz(camera.position.z);
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const a = Math.atan2(dir.z, dir.x);
  mx.fillStyle = 'rgba(155,58,42,0.25)';
  mx.beginPath(); mx.moveTo(x, z); mx.arc(x, z, 34, a - 0.45, a + 0.45); mx.closePath(); mx.fill();
  mx.fillStyle = '#9b3a2a'; mx.beginPath(); mx.arc(x, z, 5, 0, 7); mx.fill();
}
mm.addEventListener('click', (e) => {
  const r = mm.getBoundingClientRect();
  const px = ((e.clientX - r.left) / r.width) * MMW, pz = ((e.clientY - r.top) / r.height) * MMH;
  const wx = L.bounds.x[0] + ((px - pad) / (MMW - pad * 2)) * 360, wz = L.bounds.z[0] + ((pz - pad) / (MMH - pad * 2)) * 300;
  if (busy()) return;
  if (mode === 'walk') {
    guide.stop();
    const place = L.places.find(p => Math.hypot(p.x - wx, p.z - wz) < 5);
    if (place) return enterPlace(place);
    const spot = walkMap.nearest(wx, wz);
    if (spot) {
      leaveGallery();
      stopInput();
      walk.eyeY = spot.y + EYE;
      camera.position.set(spot.x, walk.eyeY, spot.z);
    }
    return;
  }
  if (mode === 'tour') setMode('orbit');
  flyTo({ pos: new THREE.Vector3(wx + 40, heightAt(wx, wz) + 55, wz + 60), target: new THREE.Vector3(wx, heightAt(wx, wz), wz) });
});

// ---------------------------------------------------------------- loop
// ---------------------------------------------------------------- post-processing
// 高: multisampled render + ground-truth AO + bloom for lanterns at night; 中: plain render.
// The main pass also writes a depth texture: GTAO reads it (normals reconstructed from depth) instead
// of re-rendering the whole 5M-triangle scene into its own normal/depth G-buffer, and runs at half res.
const rt = new THREE.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: 2 }); // 2× MSAA: 4× cost ~25% of the frame for little visible gain
rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height);
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const aoPass = new GTAOPass(scene, camera, innerWidth / 2, innerHeight / 2);
const updateContact = contactShade(aoPass.gtaoMaterial);
aoPass.setGBuffer(rt.depthTexture); // normals from depth; no extra scene pass
{
  const setSize0 = aoPass.setSize.bind(aoPass), render0 = aoPass.render.bind(aoPass);
  aoPass.setSize = (w, h) => setSize0(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  // the composer ping-pongs its two targets: read depth from whichever one the scene was drawn into
  aoPass.render = (r, wb, rb, dt, mask) => {
    updateContact(quality !== "mid" && sun.intensity > 3, sunDir, camera);
    const d = rb.depthTexture || rt.depthTexture;
    aoPass.gtaoMaterial.uniforms.tDepth.value = d; aoPass.pdMaterial.uniforms.tDepth.value = d;
    render0(r, wb, rb, dt, mask);
  };
}
// AO is a contact effect: fade it out by 250–420 m (far depth is too coarse to reconstruct normals
// from, and produced barcode streaks on the distant silhouettes) and skip that work entirely beyond.
{
  const m = aoPass.gtaoMaterial;
  m.fragmentShader = m.fragmentShader
    .replace('vec3 viewPos = getViewPosition(vUv, depth);', 'vec3 viewPos = getViewPosition(vUv, depth);\n\t\t\tif (-viewPos.z > 420.0) { discard; return; }')
    .replace('ao = pow(ao, scale);', 'ao = pow(ao, scale);\n\t\t\tao = mix(ao, 1.0, smoothstep(250.0, 420.0, -viewPos.z));');
  m.needsUpdate = true;
}
// contact shadow scale: ~0.9 m world radius (column feet, plinth roots, lion and censer bases, tree
// roots), a steeper curve (scale) and full blend so the corners actually go dark
// (radius / scale kept small: GTAO darkens creases and contact only — the sky fill lights the rest of a shadow)
aoPass.updateGtaoMaterial({ radius: 0.85, distanceExponent: 1.1, thickness: 2.0, scale: 2.2, samples: 8, distanceFallOff: 0.1 });
aoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 8 });
aoPass.blendIntensity = 0.85;
composer.addPass(aoPass);
// half-res bloom; the threshold sits above everything but lamp bodies and their reflections
bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.45, 0.55, 1.6);
bloomPass.enabled = false;
{ const s0 = bloomPass.setSize.bind(bloomPass); bloomPass.setSize = (w, h) => s0(Math.round(w / 2), Math.round(h / 2)); }
composer.addPass(bloomPass);
let bokeh;
const outputPass=new OutputPass();
composer.addPass(outputPass);
// Final grade (display space): a gentle S-curve, warm highlights / cool shadows, a faint vignette and
// fine grain. No chromatic aberration (it reads as a cheap lens filter, not a camera).
// Input, eye-level value and tangent, aerial value and tangent. Blending
// Hermite data also blends derivatives, including between camera heights.
const dayKnots = [
  [0.000, 0.000, 1.47, 0.000, 1.47],
  [0.070, 0.091, 0.82, 0.091, 0.82],
  [0.150, 0.154, 0.86, 0.154, 0.86],
  [0.300, 0.298, 1.10, 0.328, 1.16],
  [0.400, 0.408, 0.96, 0.441, 0.89],
  [0.500, 0.486, 0.78, 0.518, 0.85],
  [0.525, 0.509, 1.12, 0.540, 1.02],
  [0.545, 0.536, 1.57, 0.562, 1.17],
  [0.690, 0.764, 1.57, 0.773, 1.54],
  [0.720, 0.798, 0.73, 0.802, 0.71],
  [1.000, 1.000, 0.79, 1.000, 0.79]
];
const daySegments = dayKnots.slice(1).map(([x, y, m, air, slope], i) => {
  const [x0, y0, m0, air0, slope0] = dayKnots[i];
  const eye = [y0, m0, y, m].map(v => v.toFixed(3));
  const high = [air0, slope0, air, slope].map(v => v.toFixed(3));
  return `if (x <= ${x.toFixed(3)}) return hermiteDay(x - ${x0.toFixed(3)}, ${(x - x0).toFixed(3)},
    mix(vec4(${eye}), vec4(${high}), uAerial));`;
}).join('\n');
gradePass = new ShaderPass({
  uniforms: { uAerial: { value: 0 }, uDay: { value: false }, uDusk: { value: false }, uRain: { value: false }, tDiffuse: { value: null }, uSat: { value: 1.0 }, uSatLo: { value: 1.0 }, uRedKeep: { value: 0.0 }, uCool: { value: 0.0 }, uContrast: { value: 0.18 }, uToe: { value: 0.05 }, uVig: { value: 0.1 }, uWarm: { value: 0.025 }, uGrain: { value: 0.015 }, uCA: { value: 0.0 }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform bool uDay, uDusk, uRain; uniform float uAerial, uSat, uSatLo, uRedKeep, uCool, uContrast, uToe, uVig, uWarm, uGrain, uCA, uT; varying vec2 vUv;
    float gh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float hermiteDay(float dx, float h, vec4 k) {
      float t = dx / h;
      return k.x + t * (h*k.y + t * ((3.0-2.0*t)*(k.z-k.x) - h*((2.0-t)*k.y+(1.0-t)*k.w)));
    }
    float dayTone(float x) {
      ${daySegments}
      return 1.0;
    }
    void main(){
      vec2 q0 = vUv - 0.5; float e = dot(q0, q0);
      vec4 t = texture2D(tDiffuse, vUv); vec3 c = t.rgb;
      if (uCA > 0.0) { c.r = texture2D(tDiffuse, vUv - q0 * uCA * e * 8.0).r; c.b = texture2D(tDiffuse, vUv + q0 * uCA * e * 8.0).b; }
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // selective saturation: darks and mid-tones take uSatLo (rain / night foliage and paving go grey),
      // lamp-lit highlights keep their colour, and red hues (朱红 lacquer, lantern gauze) are protected
      float redness = smoothstep(0.1, 0.35, (c.r - max(c.g, c.b)) / max(c.r, 1e-3));
      float sk = uSat * mix(mix(uSatLo, 1.0, smoothstep(0.35, 0.85, l)), 1.0, redness * uRedKeep);
      if (uDusk) {
        float foliage = smoothstep(0.02, 0.12, c.g - c.b) * (1.0 - smoothstep(0.04, 0.19, c.r - c.g));
        // Yellow to yellow-green, with soft shoulders toward orange and green.
        float hue = 60.0 + 60.0 * (c.g - c.r) / max(max(c.g,c.r) - c.b, 0.001);
        float willow = smoothstep(44.0, 60.0, hue) * (1.0 - smoothstep(100.0, 118.0, hue));
        sk *= (1.0 - 0.32 * foliage) * (1.0 - 0.40 * willow * smoothstep(0.015, 0.07, c.g - c.b));
      }
      c = mix(vec3(l), c, sk);
      // cool cast in the unlit greys (blue hour), fading out toward the lamp-lit highlights
      c = mix(c, l * vec3(0.86, 0.97, 1.2), uCool * (1.0 - smoothstep(0.15, 0.6, l)) * (1.0 - redness));
      if (uDay) {
        float y = clamp(l, 0.0, 1.0);
        float value = dayTone(y) * (1.0 - uVig * smoothstep(0.25, 0.85, e * 2.2));
        float noiseDay = gh(vUv * vec2(1931.0, 1213.0) + fract(uT) * 91.7) - 0.5;
        value += noiseDay * uGrain * (1.2-y) * min(1.0, min(y/0.15, (1.0-y)/0.06));
        c += (c-y) * (0.14 + 0.09*uAerial);
        c *= y > 0.0 ? value/y : 0.0;
        float blue = smoothstep(0.0, 0.055, c.b-c.r) * (1.0-smoothstep(0.15, 0.25, y));
        vec3 chroma = (c-value) * (1.0-0.26*blue);
        vec3 warmth = uWarm * (vec3(1.0,0.45,-0.6)*smoothstep(0.45,1.0,y)
          + vec3(-0.5,0.0,0.7)*(1.0-smoothstep(0.0,0.35,y)));
        chroma += warmth - dot(warmth, vec3(0.2126,0.7152,0.0722));
        // Compress out-of-gamut chroma together so clipping cannot change luminance.
        float hi = max(max(chroma.r,chroma.g),chroma.b);
        float lo = min(min(chroma.r,chroma.g),chroma.b);
        float scale = min((1.0-value)/max(hi,1e-6), value/max(-lo,1e-6));
        gl_FragColor = vec4(value + chroma * min(1.0,scale), t.a);
        return;
      } else {
        c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
      }
      c -= uToe * c * (1.0 - smoothstep(0.0, 0.32, c));
      c += uWarm * vec3(1.0, 0.45, -0.6) * smoothstep(0.45, 1.0, l) + uWarm * vec3(-0.5, 0.0, 0.7) * (1.0 - smoothstep(0.0, 0.35, l));
      if (uDusk) {
        float lift = 0.045 + 0.050 * smoothstep(0.025, 0.155, l);
        c += vec3(lift) * (1.0 - smoothstep(0.24, 0.54, l));
      }
      if (uRain) {
        // Open the lowest stop most, tapering to zero at mid-grey. Neutral lift tames shadow chroma.
        float y = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0);
        float lift = 0.045 + 0.10 * (1.0 - exp(-48.0 * y));
        c += vec3(0.96, 1.0, 1.06) * lift * exp(-6.3 * max(y - 0.06, 0.0));
      }
      vec2 q = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.25, 0.85, dot(q, q) * 2.2);
      // film grain, stronger in the shadows
      float gn = gh(vUv * vec2(1931.0, 1213.0) + fract(uT) * 91.7) - 0.5;
      c += gn * uGrain * (1.2 - l);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), t.a);
    }`,
});
composer.addPass(gradePass);
// Planar reflection of the garden in the pond and streams (0.6× resolution, high quality only). In the
// rain the same texture is handed to the wet paving (PBR.wetRefl, if pbr.js provides it).
const reflectionScale = 0.6;
const reflector = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: Math.round(innerWidth * reflectionScale), textureHeight: Math.round(innerHeight * reflectionScale), clipBias: 0.02, multisample: 2 });
reflector.rotateX(-Math.PI / 2); reflector.position.y = 0.02; reflector.updateMatrixWorld();
water.material.uniforms.uRefl.value = reflector.getRenderTarget().texture;
const reflInv = new THREE.Matrix4().copy(reflector.matrixWorld).invert();
// Wet paving does not mirror a lamp as a sharp disc: the micro-relief of the wet stone smears it along
// the view direction into a long vertical streak. The wet materials get a copy of the mirror image
// smeared vertically (in the mirror camera's screen space, i.e. toward / away from the viewer), the
// pond keeps the sharp one.
const streakRT = new THREE.WebGLRenderTarget(Math.round(innerWidth * 0.3), Math.round(innerHeight * 0.3), { type: THREE.HalfFloatType });
const streakQuad = new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms: { tSrc: { value: null }, uLen: { value: 0.19 }, uGain: { value: 1.12 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tSrc; uniform float uLen, uGain; varying vec2 vUv;
    void main(){
      vec3 acc = vec3(0.0); float wsum = 0.0;
      // Quadratic spacing concentrates taps near bright lamp cores.
      for (int i = -10; i <= 10; i++) {
        float u = float(i) / 10.0;
        float t = u * abs(u);
        float w = exp(-abs(t) * 3.0) * max(abs(u), 0.025);
        vec2 uv = vUv + vec2(0.0, t * uLen);
        acc += texture2D(tSrc, uv).rgb * w; wsum += w;
      }
      vec3 smear = acc / wsum;
      vec3 c = texture2D(tSrc, vUv).rgb;
      // keep the broad mirror image (sky sheen, lit windows) and add the smeared lamps on top of a dimmed sharp core
      gl_FragColor = vec4(max(c * 0.35, smear * uGain * 2.4) + smear * 0.0, 1.0);
    }`,
  depthTest: false, depthWrite: false,
}));
const reflBg = new THREE.Color();
// wetSurface follows the terrain grid. Group submerged vertices into 10 m
// patches so the frustum can reject whole reaches before testing sight lines.
const waterPatches = new Map();
{
  const { position, bedDepth } = water.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    if (bedDepth.getX(i) <= 0) continue;
    const p = new THREE.Vector3().fromBufferAttribute(position, i);
    const key = Math.floor(p.x / 10) + ',' + Math.floor(p.z / 10);
    if (!waterPatches.has(key)) waterPatches.set(key, { box: new THREE.Box3(), points: [] });
    const patch = waterPatches.get(key);
    patch.box.expandByPoint(p);
    patch.points.push(p);
  }
}
// Approximate the south wall and gate screens, leaving the centre bay and
// the side gate open. The rock screen behind the centre bay blocks low rays.
const southWall = L.bounds.z[1], gate = PLACE.zhengmen, rocks = PLACE.cuizhang;
const waterScreens = [
  [southWall, L.bounds.x[0], gate.x - 10.4, 5],
  [southWall, gate.x + 10.4, 147, 5],
  [southWall, 153, L.bounds.x[1], 5],
  [gate.z, gate.x - 10.4, gate.x - 2, 5],
  [gate.z, gate.x + 2, gate.x + 10.4, 5],
  [rocks.z, rocks.x - 16, rocks.x + 13, 6],
];
function clearWaterRay(p, distance) {
  // March from the water toward the eye, using the existing height grid.
  const { width, height, widthSegments: nx, heightSegments: nz } = terrain.geometry.parameters;
  const grid = terrain.geometry.attributes.position, eye = camera.position;
  if (eye.z > rocks.z) {
    for (const [z, left, right, top] of waterScreens) {
      if (eye.z <= z || p.z >= z) continue;
      const t = (z - p.z) / (eye.z - p.z);
      const x = p.x + (eye.x - p.x) * t;
      if (x >= left && x <= right && eye.y * t < top) return false;
    }
  }
  for (let d = 2; d < distance; d += 2) {
    const t = d / distance;
    const x = Math.round(((p.x + (eye.x - p.x) * t) / width + 0.5) * nx);
    const z = Math.round(((p.z + (eye.z - p.z) * t) / height + 0.5) * nz);
    if (x < 0 || x > nx || z < 0 || z > nz) continue;
    if (grid.getY(z * (nx + 1) + x) > eye.y * t + 0.15) return false;
  }
  return true;
}
const _frus = new THREE.Frustum(), _pv = new THREE.Matrix4();
const waterView = new THREE.Matrix4();
let waterVisible = false;
function waterInView() {
  camera.updateMatrixWorld();
  _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  // Static terrain and water footprint. Cache visibility independently of captures.
  if (waterView.equals(_pv)) return waterVisible;
  waterView.copy(_pv);
  _frus.setFromProjectionMatrix(_pv);
  for (const { box, points } of waterPatches.values()) {
    if (!_frus.intersectsBox(box) || box.distanceToPoint(camera.position) > 260) continue;
    for (const p of points) {
      if (!_frus.containsPoint(p)) continue;
      const distance = p.distanceTo(camera.position);
      if (distance < 260 && clearWaterRay(p, distance)) return waterVisible = true;
    }
  }
  return waterVisible = false;
}
// Each cached mirror retains the capture pose until the next render.
const reflLast = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion(), n: 0 };
// LOD groups are populated by the main camera. Avoid replaying the distant
// foliage, and cull static building batches by their closest possible point.
const mirrorOmit = floraGroup.children.filter(o => /(^outer|-far$|-flower$|^petals$)/.test(o.name));
const mirrorBounds = new THREE.Sphere();
function renderReflection() {
  // 元宵: the lamp strings mirror in the pond even from a pavilion-roof / low-flight height
  const camH = camera.position.y - Math.max(heightAt(camera.position.x, camera.position.z), 0);
  const low = camH < (TIMES[timeIdx].yuanxiao ? 60 : 28);
  const wr = PBR.wetRefl;
  const wetOn = !!(wr && low && TIMES[timeIdx].rain);
  if (wr) wr.k.value = 0; // wet materials must not sample the target being rendered (GL feedback loop); set again below
  // Re-evaluate immediately on a station jump or turn. Otherwise reuse the
  // projection: reflections are sampled in world space, not screen space.
  const shift = camera.position.distanceToSquared(reflLast.p);
  const turn = camera.quaternion.angleTo(reflLast.q);
  const changed = timeIdx !== reflLast.time || camera.fov !== reflLast.fov || reflectionDirty;
  const need = low && water.visible && waterInView();
  water.material.uniforms.uReflK.value = need ? 1 : 0;
  if (!need) { reflLast.time = null; return; }
  const stable = shift < 1e-6 && turn < 1e-5;
  const night = TIMES[timeIdx].night;
  // Ignore transient actor shadow updates. Capture jumps immediately and walk every other frame.
  const jump = shift > 1 || turn > 0.12;
  const interval = stable ? (night ? 16 : Infinity) : jump ? 1 : 2;
  if (!changed && ++reflLast.n < interval) {
    if (wr && wr.tex.value) wr.k.value = wetOn ? 1 : 0;
    return;
  }
  reflectionDirty = false;
  reflLast.n=0;
  reflLast.time=timeIdx; reflLast.fov=camera.fov;
  reflLast.p.copy(camera.position); reflLast.q.copy(camera.quaternion);
  // the mirror skips what is invisible or sub-pixel in it: grass blades, rain / snow particles, the dome
  // (the fog colour stands in for the sky). Lanterns and lit windows stay — they are what reflects at night.
  // from above 28 m (元宵 only) the dark night trees and bank stones are left out too: what has to
  // mirror there is the lamps and the lit halls
  const hide = [water, grassRef, rain, snowfall, sky, backdrop, ...(camH >= 28 ? [floraGroup, bankRocks] : [])].filter((o) => o && o.visible);
  if (camH < 28) for (const o of mirrorOmit) if (o.visible) hide.push(o);
  for (const o of batched.children) {
    if (!o.visible || !o.isMesh || o.isInstancedMesh) continue;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    mirrorBounds.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
    if (mirrorBounds.distanceToPoint(camera.position) > (night ? 145 : 85)) hide.push(o);
  }
  hide.forEach((o) => (o.visible = false));
  const bg = scene.background; scene.background = reflBg.copy(timeIdx === 0 ? dayMirror : scene.fog.color);
  // Only the full scene should populate the cached shadow maps.
  const pendingShadow = renderer.shadowMap.needsUpdate;
  renderer.shadowMap.needsUpdate = false;
  try {
    reflector.onBeforeRender(renderer, scene, camera);
  } finally {
    renderer.shadowMap.needsUpdate = pendingShadow;
    scene.background = bg;
    hide.forEach((o) => (o.visible = true));
  }
  water.material.uniforms.uReflMat.value.copy(reflector.material.uniforms.textureMatrix.value).multiply(reflInv);
  if (wr) {
    let tex = reflector.getRenderTarget().texture;
    if (wetOn) {
      const src = reflector.getRenderTarget();
      if (streakRT.width !== src.width || streakRT.height !== src.height) streakRT.setSize(src.width, src.height);
      streakQuad.material.uniforms.tSrc.value = tex;
      const prev = renderer.getRenderTarget(); renderer.setRenderTarget(streakRT); streakQuad.render(renderer); renderer.setRenderTarget(prev);
      tex = streakRT.texture;
    }
    wr.tex.value = tex; wr.mat.value.copy(water.material.uniforms.uReflMat.value); wr.k.value = wetOn ? 1 : 0;
  }
}
let quality = query.get("quality") || (() => { try { return localStorage.getItem('dgy-quality') || 'high'; } catch { return 'high'; } })();
function resizeRender(){
  const dpr=quality==='mid'?Math.min(devicePixelRatio,1):quality==='ultra'?Math.min(Math.max(1.25,devicePixelRatio),2):Math.min(devicePixelRatio,1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth,innerHeight);
  composer.setPixelRatio(dpr);
  composer.setSize(innerWidth,innerHeight);
  reflector.getRenderTarget().setSize(Math.max(1, Math.round(innerWidth * reflectionScale)), Math.max(1, Math.round(innerHeight * reflectionScale)));
  reflectionDirty = true;
}
function setQuality(q) {
  quality=['mid','high','ultra'].includes(q)?q:'high';
  try { if(!query.has('quality'))localStorage.setItem('dgy-quality',quality) } catch {}
  $('quality').value=quality;
  $('b-quality').textContent='画质：'+({high:'高',mid:'流畅',ultra:'极致'})[quality];
  aoPass.updateGtaoMaterial({samples:quality==='ultra'?20:8});
  resizeRender();
}
$('b-quality').onclick=()=>setQuality(({mid:'high',high:'ultra',ultra:'mid'})[quality]);
$('quality').onchange=e=>setQuality(e.target.value);
$('b-settings').onclick=()=>{stopInput();settings.showModal()};
$('return-garden').onclick=()=>settings.close();
$('light').onchange=e=>setTime(e.target.selectedIndex);
$('season').onchange=e=>{
  chosenSeason=e.target.value;
  setTime(TIMES[timeIdx].snow&&chosenSeason!=='winter'?0:timeIdx);
};
$('volume').oninput=e=>ambience.enable(e.target.valueAsNumber/100);
const themes={xiaoxiang:['autumn',4],yihong:['spring',0],ouxiang:['summer',0],tubi:['autumn',1],longcui:['winter',3],paifang:['winter',2]};
$('theme').onchange=e=>{
  const id=e.target.value;
  if(!themes[id])return;
  settings.close();e.target.value='';
  const [season,light]=themes[id];
  chosenSeason=season;setTime(light);enterPlace(PLACE[id],true);
};
const scenesByTime={
  reading:['spring',0],flowers:['spring',0],society:['autumn',0],visit:['autumn',0],
  feast:['autumn',0],tea:['autumn',0],moon:['autumn',5],
};
function showEpisode(id){
  if(!Object.hasOwn(scenesByTime,id)||!people)return;
  settings.close();
  chosenSeason=scenesByTime[id][0];
  setTime(scenesByTime[id][1]);
  people.perform(id);
}
$('episode').onchange=e=>{showEpisode(e.target.value);e.target.value=''};
function toggleHud(){
  $('restore-hud').hidden=!document.body.classList.toggle('immersive');
}
$('restore-hud').onclick=toggleHud;
let oldFov=38,wasPlaying=false;
function ensureBokeh(focus) {
  if (bokeh) return;
  bokeh = new BokehPass(scene, camera, { focus, aperture: 0.00008, maxblur: 0.003 });
  composer.insertPass(bokeh, composer.passes.indexOf(outputPass));
}
function focusPhoto(){
  const focal=$('focal').valueAsNumber,focus=$('focus').valueAsNumber;
  $('mm-out').value=focal+' mm';$('m-out').value=focus+' m';
  camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(12/focal));
  camera.updateProjectionMatrix();
  const enabled = mode === 'tour' && !flight && $('blur').checked;
  if(enabled) ensureBokeh(focus);
  if(bokeh){
    bokeh.uniforms.maxblur.value=.009;
    bokeh.enabled=enabled;
    bokeh.uniforms.focus.value=focus;
    bokeh.uniforms.aperture.value=.00024*(focal/35)**2;
  }
}
function togglePhoto(){
  stopInput();
  if(lens.hidden){
    settings.close();wasPlaying=guide.playing;
    if(wasPlaying)guide.pause();
    if(mode==='tour'&&autoplay)$('t-play').click();
    oldFov=camera.fov; lens.hidden=false;focusPhoto();
  }else{
    lens.hidden=true;document.body.classList.remove('clean-shot');
    camera.fov=oldFov;camera.updateProjectionMatrix();
    if(bokeh)bokeh.enabled=false;
    if(wasPlaying&&guide.active&&!draggedPhoto) $('guide').querySelector('.play').click();
  }
  draggedPhoto=false;
  document.body.classList.toggle('photograph',!lens.hidden);
}
let draggedPhoto=false;
renderer.domElement.addEventListener('pointerdown',()=>{if(!lens.hidden)draggedPhoto=true});
$('take-photo').onclick=$('leave-lens').onclick=togglePhoto;
$('clear-lens').onclick=()=>document.body.classList.add('clean-shot');
$('finder').onclick=()=>document.body.classList.remove('clean-shot');
for(const id of ['blur','focal','focus'])$(id).oninput=focusPhoto;
$('save-shot').onclick=()=>renderer.domElement.toBlob(blob=>{
  if(!blob)return;
  const link=document.createElement('a');
  link.download='大观园-'+TIMES[timeIdx].name+'-'+Date.now()+'.png';
  link.href=URL.createObjectURL(blob);link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
});
setQuality(quality);
snowifyScene(scene);
applyTime(timeIdx);

let last = performance.now();
function walkFrame(dt) {
  const pressed = (k, a) => Number(keys.has(k) || keys.has(a));
  const forward = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown') - stick.y;
  const side = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft') + stick.x;
  if (forward || side) {
    const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4.5 : 2.1) * dt / Math.max(1,Math.hypot(forward, side));
    const c = Math.cos(walk.yaw), s = Math.sin(walk.yaw);
    const { x, z } = camera.position;
    const dx = (c * side - s * forward) * speed, dz = (-s * side - c * forward) * speed;
    const move = (u, v) => {
      const next=towerStep(galleries,gallery,x+u,z+v,walk.eyeY-EYE);
      if(next===false)return false;
      if(next){
        gallery=next.level;
        $('descend').hidden=false;
        camera.position.x=x+u; camera.position.z=z+v;
        walk.eyeY=next.foot+EYE;
        return true;
      }
      if(gallery)leaveGallery();
      const [xx, zz] = collide(x + u, z + v, 0.33);
      if (Math.abs(xx) > 178 || zz < -148 || zz > 160) return false;
      const floor = walkMap.floor(xx, zz);
      if (floor === null || Math.abs(floor + EYE - walk.eyeY) > 0.52 || !clearOfFurniture(xx,floor,zz)) return false;
      camera.position.x = xx;
      camera.position.z = zz;
      walk.eyeY = floor + EYE;
      return true;
    };
    // Slide along banks and stair risers when the diagonal step is blocked.
    if (!move(dx, dz) && (!dx || !move(dx, 0)) && dz) move(0, dz);
  }
  camera.position.y = THREE.MathUtils.damp(camera.position.y, walk.eyeY, 14, dt);
  camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
}
const previousPosition=new THREE.Vector3();
let adaptation=0, gait=0, bob=0;
function tick() {
  camera.position.y-=bob; bob=0;
  previousPosition.copy(camera.position);
  const now = performance.now(); const dt = Math.min((now - last) / 1000, 0.05); last = now;
  water.material.uniforms.uTime.value += dt;
  sky.position.copy(camera.position);
  updateShadowFrustum();
  updateWaterFallback();
  if (grassRef) grassRef.visible = !TIMES[timeIdx].snow && camera.position.y - heightAt(camera.position.x, camera.position.z) < 40; // blades are sub-pixel from higher up
  for (const [t, v] of animatedTextures) t.offset.y -= v * dt; // flowing water strips
  updateDynamics(dt, now / 1000);
  // no fireflies in the autumn rain (dynamics.js treats any dark water-sky tint as night)
  if (TIMES[timeIdx].rain && fireflyPts) fireflyPts.visible = false;
  if (snowfall.visible) snowfall.userData.update(dt, now / 1000, camera);
  if (rain.visible) rain.userData.update(dt, camera);
  lanternLights.update(dt, camera);
  people?.stage.light(lanternLights.pool);
  gradePass.uniforms.uT.value = now / 1000;
  if (busy()) stopInput();
  else if (flight) {
    flight.t += dt / flight.dur;
    const k = flight.t >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * flight.t);
    camera.position.lerpVectors(flight.p0, flight.p1, k);
    const tg = new THREE.Vector3().lerpVectors(flight.t0, flight.t1, k);
    if (mode === 'orbit') orbit.target.copy(tg);
    camera.lookAt(tg);
    if (flight.t >= 1) flight = null;
  } else if (mode === 'orbit') orbit.update();
  if (mode === 'walk' && !busy()) {
    if (guide.playing) guide.tick(dt);
    else walkFrame(dt);
  }
  const pos=camera.position, distance=Math.hypot(pos.x-previousPosition.x,pos.z-previousPosition.z);
  const moved=mode==='walk'&&distance<.5&&distance>.001?distance:0;
  const roof=roofHeight(pos.x,pos.z);
  const cover=roof>pos.y+.1?1:0;
  adaptation=THREE.MathUtils.damp(adaptation,cover,cover?1.25:3.5,dt);
  const weather=TIMES[timeIdx];
  // From above, the outer field shader alone supplies distance haze.
  const aerial = THREE.MathUtils.smoothstep(pos.y, 12, 55);
  gradePass.uniforms.uAerial.value = aerial;
  if (timeIdx === 0) scene.fog.far = weather.fogD * (1 - aerial);
  renderer.toneMappingExposure=weather.exp*(1+adaptation*(weather.night||weather.rain?.12:.31));
  if(moved&&$('stride').checked&&lens.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    gait+=moved;
    bob=Math.sin(gait*8.26)*.009; pos.y+=bob;
  }
  ambience.update(pos,camera.rotation.y,moved,adaptation,weather,$('season').value);
  bankRocks.userData.update(pos);
  furniture?.userData.update();
  people?.update(dt);
  updateLabels();
  drawMinimap();
  const stopped = mode === 'tour' && !flight;
  if (lens.hidden) {
    if (stopped) {
      const focus = pos.distanceTo(tourTarget);
      ensureBokeh(focus);
      bokeh.uniforms.focus.value = focus;
      bokeh.uniforms.aperture.value = 0.00008;
      bokeh.uniforms.maxblur.value = 0.003;
    }
  } else {
    $('blur').disabled = $('focus').disabled = !stopped;
    if (stopped && $('blur').checked && !bokeh?.enabled) focusPhoto();
  }
  if (bokeh) bokeh.enabled = stopped && (lens.hidden || $('blur').checked);
  renderer.info.reset();
  if (quality !== 'mid' || bokeh?.enabled) { renderReflection(); composer.render(dt); } else { water.material.uniforms.uReflK.value = 0; if (PBR.wetRefl) PBR.wetRefl.k.value = 0; renderer.render(scene, camera); }
  frameInfo.calls = renderer.info.render.calls; frameInfo.triangles = renderer.info.render.triangles;
  requestAnimationFrame(tick);
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  resizeRender();
});
measureBuild('firstFrame', tick);
propsReady.then(group => {
  if (showPeople) people = setupPeople({ group, camera, renderer, mode: () => mode, setMode, setWalkPose, keys, scene });
  renderer.shadowMap.needsUpdate = true;
  reflectionDirty = true;
  snowifyScene(scene);
  const initialMode = new URLSearchParams(location.search).get('mode');
  if(query.has('episode'))showEpisode(query.get('episode'));
  if(query.has('room'))enterRoom(query.get('room'));
  if(initialMode==='photo')togglePhoto();
  if (initialMode === 'walk') setMode('walk');
  if (initialMode === 'guide') $('b-guide').click();
  // keep the loading screen until the first HDRI sky is in (no flash of an unlit garden)
  Promise.resolve(skyReady).catch(() => {}).then(() => { const l = $('loading'); l.style.opacity = 0; setTimeout(() => (l.hidden = true), 700); }); });
// ?time=雨 / 暮 / 元宵 / 雪 / 月夜 opens straight into that time of day
{ const q = new URLSearchParams(location.search).get('time'); const i = q ? TIMES.findIndex((t) => t.name === q) : -1; if (i > 0) setTime(i); }
// Frame statistics for the loop harness: draw calls / triangles of the last frame, and the luminance
// percentiles (sRGB 0–255, Rec.709 luma) and mean HSV saturation of what is on screen. The canvas keeps
// its drawing buffer, so it is read back once, scaled down to 320 px wide.
const statsCv = document.createElement('canvas');
function frameStats() {
  const src = renderer.domElement, W = 320, H = Math.max(1, Math.round(320 * src.height / src.width));
  statsCv.width = W; statsCv.height = H;
  const g = statsCv.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data, n = W * H, hist = new Uint32Array(256);
  let satSum = 0;
  for (let i = 0; i < n; i++) {
    const r = px[i * 4], gg = px[i * 4 + 1], b = px[i * 4 + 2];
    hist[Math.min(255, Math.round(0.2126 * r + 0.7152 * gg + 0.0722 * b))]++;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    satSum += mx > 0 ? (mx - mn) / mx : 0;
  }
  const pct = (q) => { let acc = 0; const k = q * n; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= k) return v; } return 255; };
  return { calls: frameInfo.calls, triangles: frameInfo.triangles, p5: pct(0.05), p50: pct(0.5), p95: pct(0.95), sat: +(satSum / n).toFixed(3) };
}
// _dbg: perf probes for the loop harness (toggle AO / bloom / MSAA from page.evaluate)
window.__dgy = { rooms, galleries, enterRoom, clearOfFurniture, get gallery(){return gallery?.id}, roofHeight, get skyReady(){return skyReady}, get quality(){return quality}, get season(){return $('season').value}, guide, walkMap, collide, setWalkPose, get mode() { return mode; }, get people() { return people; }, camera, scene, renderer, _dbg: { buildMs, waterSky, TIMES, water, get ao() { return aoPass; }, get bloom() { return bloomPass; }, get composer() { return composer; } }, setMode, goStop, flyTo, viewFor, PLACE, applyTime: setTime, setQuality, setTimeByName: (n) => setTime(Math.max(0, TIMES.findIndex((t) => t.name === n))), orbit, showCard, stats: frameStats, get flight() { return flight; } };
