import {roofMap,roofGLSL} from './shelter.js';
// Atmosphere: exponential height fog (patched into every built-in shader), rain streaks around the
// camera, and a small pool of point lights that follow the lanterns nearest the camera.
import * as THREE from 'three';

// ---------------------------------------------------------------- height fog
// FogExp2 density, but thinned with altitude so mist pools over the water and between the halls
// while the roofs and the hills stay readable. uFogHeight (world y where density halves) is shared.
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth; varying vec3 vFogW;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogW = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW;
  uniform float fogNear; uniform float fogFar;
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  {
    // integrate density exp(-y/H) along the view ray from the camera to the fragment.
    // fogNear packs two numbers: H (height scale, < 1000) + 1000 × start distance in metres
    // (the first \`start\` metres of the ray are clear air, so the garden's middle ground keeps its contrast).
    float fStart = floor(fogNear / 1000.0);
    float H = max(fogNear - fStart * 1000.0, 0.5);
    float y0 = cameraPosition.y, y1 = vFogW.y, dy = y1 - y0;
    float k = abs(dy) > 0.01 ? H * (exp(-max(y0, 0.0) / H) - exp(-max(y1, 0.0) / H)) / dy : exp(-max(y0, 0.0) / H);
    float base = 0.18;                                   // thin haze everywhere (aerial perspective)
    float optical = fogFar * max(vFogDepth - fStart, 0.0) * (base + (1.0 - base) * k);
    float fogFactor = 1.0 - exp(-optical);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(fogFactor, 0.0, 1.0));
  }
#endif`;
// A plain THREE.Fog carries the parameters (three.js only uploads near/far for it):
// near = height scale H in metres, far = density per metre.
//        start (optional) = clear distance before the fog begins, packed into near as H + 1000·start.
export function makeFog(color, density, H = 6, start = 0) { return new THREE.Fog(color, H + 1000 * Math.round(start), density); }
export function setFog(fog, density, H = 6, start = 0) { fog.far = density; fog.near = Math.min(H, 999) + 1000 * Math.round(start); }

// ---------------------------------------------------------------- rain
export function buildRain(count = 9000) {
  const R = 34, Hh = 22;
  const pos = new Float32Array(count * 2 * 3), seed = new Float32Array(count * 2), end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() * 2 - 1) * R, y = Math.random() * Hh, z = (Math.random() * 2 - 1) * R, s = Math.random();
    for (let e = 0; e < 2; e++) { pos.set([x, y, z], (i * 2 + e) * 3); seed[i * 2 + e] = s; end[i * 2 + e] = e; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uRoofHeight:roofMap, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(0.9, 0.3) }, uBright: { value: 0.11 } },
    vertexShader: `
${roofGLSL}
attribute float aSeed, aEnd; uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; varying float vA; varying float vE;
      void main(){
        const float R = 34.0, H = 22.0, speed = 9.0;
        vec3 p = position;
        p.y = mod(p.y - uTime * speed * (0.85 + 0.3 * aSeed) - uCam.y, H) + uCam.y - H * 0.35;
        p.xz += uWind * (H - p.y + uCam.y) * 0.08;
        p.xz = mod(p.xz - uCam.xz + R, 2.0 * R) - R + uCam.xz;   // wrap around the camera
        float dry=step(p.y,roofY(p.xz));
        float len = 0.55 + 0.35 * aSeed;
        p.y += aEnd * len; p.xz -= uWind * aEnd * len * 0.12;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = (1.-dry)*(1.0 - smoothstep(6.0, R, -mv.z)) * (0.5 + 0.5 * aSeed); vE = aEnd;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uBright; varying float vA; varying float vE;
      void main(){ gl_FragColor = vec4(vec3(0.75, 0.8, 0.85) * uBright * vA * (0.3 + 0.7 * vE), 1.0); }`,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false; lines.visible = false; lines.renderOrder = 5;
  lines.userData.update = (dt, cam) => { mat.uniforms.uTime.value += dt; mat.uniforms.uCam.value.copy(cam.position); };
  return lines;
}

// ---------------------------------------------------------------- lantern lights
// A fixed pool (so shaders never recompile while the camera moves); each refresh moves them onto the
// lanterns nearest the camera. ~2700 K, physical falloff (decay 2), 22 m range: each lit lantern
// throws a visible pool on the paving below it. Two more "spill" lights sit low in front of the
// nearest lantern rows (= the lit 明间 doorway behind them) and wash the steps and the ground warm.
// The whole pool is hidden by day so daytime shaders do not pay for inactive lights.
// The finite-range falloff is already zero outside the cutoff sphere.
// Avoid normalizing the direction and evaluating pow() there. Keep all
// outputs defined for materials that do not branch on light.visible.
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace(
  'vec3 lVector = pointLight.position - geometryPosition;',
  `vec3 lVector = pointLight.position - geometryPosition;
    if (pointLight.distance > 0.0 && dot(lVector, lVector) >= pointLight.distance * pointLight.distance) {
      light.direction = vec3(0.0, 1.0, 0.0);
      light.color = vec3(0.0);
      light.visible = false;
      return;
    }`);

export function buildLanternLights(scene, n = 10, nSpill = 2) {
  const pool = [], spill = [];
  for (let i = 0; i < n; i++) {
    const l = new THREE.PointLight('#ffb46b', 0, 22, 2); // ≈2700 K
    l.visible = false; scene.add(l); pool.push(l);
  }
  for (let i = 0; i < nSpill; i++) {
    const l = new THREE.PointLight('#ffa257', 0, 16, 2); // ≈2400 K, lamp-lit room behind paper
    l.visible = false; scene.add(l); spill.push(l);
  }
  let spots = [], rows = [], doors = [], level = 0, tAcc = 1;
  // group lanterns hanging under one eave (same height, < 6 m apart) into rows → row centre
  function buildRows() {
    const used = new Uint8Array(spots.length); rows = [];
    for (let i = 0; i < spots.length; i++) {
      if (used[i]) continue;
      const row = [spots[i]]; used[i] = 1;
      for (let grow = true; grow;) {
        grow = false;
        for (let j = 0; j < spots.length; j++) {
          if (used[j]) continue;
          const s = spots[j];
          if (row.some((r) => Math.abs(r[1] - s[1]) < 0.3 && (r[0] - s[0]) ** 2 + (r[2] - s[2]) ** 2 < 36)) { row.push(s); used[j] = 1; grow = true; }
        }
      }
      const c = row.reduce((a, s) => [a[0] + s[0] / row.length, a[1] + s[1] / row.length, a[2] + s[2] / row.length], [0, 0, 0]);
      rows.push([c[0], c[1] - 1.9, c[2], row.length]);
    }
  }
  const pick = (list, p, k) => list.map((s) => [(s[0] - p.x) ** 2 + (s[1] - p.y) ** 2 + (s[2] - p.z) ** 2, s]).sort((a, b) => a[0] - b[0]).slice(0, k);
  return {
    pool, spill,
    setSpots(s) { spots = s; buildRows(); },
    setDoors(d) { doors = d; },
    setLevel(v, spillLevel = v, rain = false) {
      for (const l of pool) l.distance = rain ? 30 : 22;
      for (const l of spill) l.distance = rain ? 24 : 16;
      level = v; this.spillLevel = spillLevel; tAcc = 1;
      for (const l of [...pool, ...spill]) { l.visible = v > 0; if (!v) l.intensity = 0; }
    },
    update(dt, cam, force = false) {
      if (!level || !spots.length) return;
      tAcc += dt; if (tAcc < 0.4 && !force) return; tAcc = 0;
      const p = cam.position, R = 90;
      const near = pick(spots, p, n);
      pool.forEach((l, i) => {
        const s = near[i];
        if (!s || s[0] > R * R) { l.intensity = 0; return; }
        l.position.set(s[1][0], s[1][1] - 0.35, s[1][2]);
        l.intensity = level * 14 * Math.min(1, 1.6 * (1 - Math.sqrt(s[0]) / R)); // fade only near the edge of the pool
      });
      const nr = pick(rows.concat(doors), p, spill.length);
      spill.forEach((l, i) => {
        const s = nr[i];
        if (!s || s[0] > 60 * 60) { l.intensity = 0; return; }
        l.position.set(s[1][0], s[1][1], s[1][2]);
        l.intensity = (this.spillLevel ?? level) * 10 * Math.min(1, s[1][3] / 3) * (1 - Math.sqrt(s[0]) / 60);
      });
    },
  };
}
