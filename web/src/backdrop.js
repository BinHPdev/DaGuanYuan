// Fields, hamlets and woodland outside the garden, backed by two hazy ridgelines.
import { DUSK_HORIZON } from './sky.js';
import * as THREE from 'three';
import * as T from './terrain.js';

const groundAt = (x, z) => (T.groundHeight || T.heightAt)(x, z);

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Shared by the garden cards and the low-poly forest lobes, before tone mapping.
export const CROWN_ALBEDO = 'vec3(0.080,0.120,0.046)';
export const CROWN_LIGHT = /* glsl */`
  reflectedLight.directDiffuse *= ao;
  reflectedLight.indirectDiffuse *= ao;
  #if NUM_DIR_LIGHTS > 0
    float daylight = smoothstep(0.3,6.0,directionalLights[0].color.g);
    float upDot = clamp((normal*mat3(viewMatrix)).y,-1.0,1.0);
    float sky = smoothstep(-0.35,0.85,upDot) * daylight;
    reflectedLight.indirectDiffuse += diffuseColor.rgb * sky * ao * 0.9;
    float through = max(0.0,-dot(normal,directionalLights[0].direction));
    vec3 transmission = diffuseColor.rgb * vec3(0.62,0.78,0.30);
    if (crownDaylight) {
      transmission *= ao * mix(0.25,1.0,ao);
      // Card normals describe the crown, independent of triangle winding.
      vec3 V = normalize(vViewPosition);
      vec3 leafNormal = normal;
      #ifdef DOUBLE_SIDED
        // On the lower shell the outward normal represents the underside.
        if (upDot < 0.0) leafNormal = -normal;
      #endif
      if (dot(-V,leafNormal) > 0.0) {
        float trans = pow(max(dot(-V,directionalLights[0].direction),0.0),3.0)*0.45+0.18;
        reflectedLight.directDiffuse += transmission * directionalLights[0].color * trans;
        // The sky remains a source even when direct sunlight fades.
        reflectedLight.indirectDiffuse += transmission * smoothstep(-0.35,0.85,abs(upDot)) * 0.35;
      }
    } else {
      reflectedLight.directDiffuse += transmission * (0.18 * through * ao * daylight);
    }
    // Ground return arrives below the occluding branches. Leave headroom
    // above the linear minimum for AgX and the vignette.
    reflectedLight.indirectDiffuse += diffuseColor.rgb * (0.35*daylight*(1.0-upDot)*0.5);
    vec3 bounce = vec3(0.017,0.024,0.012)*daylight;
    reflectedLight.indirectDiffuse += max(vec3(0.0),bounce-reflectedLight.directDiffuse-reflectedLight.indirectDiffuse);
  #endif
`;

export const LEAF_SHADE = /* glsl */`
  vec3 shadeLeaf(vec3 lightRGB, float extra) {
    float lum = dot(lightRGB,vec3(0.2126,0.7152,0.0722));
    float shade = 1.0-smoothstep(0.02,0.09,lum);
    vec3 leaf = mix(lightRGB,lum*vec3(0.92,1.0,0.98),0.45*shade);
    return mix(leaf,vec3(dot(leaf,vec3(0.2126,0.7152,0.0722))),extra);
  }
`;

// The atlas and solid lobes share the same daylight highlight rolloff.
const FOREST_RETURN = /* glsl */`
  float value = 0.040 + 0.125*outgoingLight.g/(0.17+outgoingLight.g);
  value *= mix(0.66,1.06,contact);
  outgoingLight = value*vec3(0.73+0.045*leafClump,1.0,0.28+0.04*contact);
  outgoingLight = shadeLeaf(outgoingLight,0.0);
`;

export const OUTER_HAZE = /* glsl */`
  float wallDistance(vec3 world) {
    return length(max(abs(world.xz) - vec2(180.0, 150.0), vec2(0.0)));
  }
  float outerDepth(vec3 world) {
    return distance(world, cameraPosition);
  }
  float outerMist(vec3 world) {
    return 0.94*smoothstep(205.0,1220.0,outerDepth(world));
  }
`;

const NOISE_GLSL = /* glsl */`
  float bh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float bn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(bh(i), bh(i+vec2(1,0)), f.x), mix(bh(i+vec2(0,1)), bh(i+vec2(1,1)), f.x), f.y); }
  float bfbm(vec2 p){ return bn(p) * 0.5 + bn(p * 2.07 + 13.1) * 0.27 + bn(p * 4.13 - 7.7) * 0.15 + bn(p * 8.3 + 3.3) * 0.08; }
`;

// ---------------------------------------------------------------- mid / far strips
// kind 0: tree line (槐柳 crowns, groves), kind 1: hills. The crown height is a 2-D noise of the
// strip's world xz (a circle in noise space, so it is seamless all the way round).
function ringStrip(radius, top, segs) {
  const depth = radius * Math.tan(THREE.MathUtils.degToRad(3));
  const g = new THREE.CylinderGeometry(radius, radius, top + depth, segs, 1, true);
  g.translate(0, (top - depth) / 2, 0);
  return g;
}

function stripMaterial(shared, { kind, dark, h0, amp, fine, soft }) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, fog: false, transparent: true, depthWrite: false,
    uniforms: { ...shared, uDark: { value: dark } },
    vertexShader: `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uFog, uTint, uSun; uniform bool uCityDay, uCityDusk; uniform float uDark, uDens; varying vec3 vW;
      ${DUSK_HORIZON}
      ${NOISE_GLSL}
      ${OUTER_HAZE}
      void main(){
        vec2 q = vW.xz;
        vec3 rd = normalize(vW - cameraPosition);
        float range = length(q - cameraPosition.xz);
        float h = ${h0.toFixed(1)} + bfbm(q / ${kind ? '390.0' : '95.0'}) * ${amp.toFixed(1)}
                + bn(q / 9.0) * ${fine.toFixed(1)};
        ${kind ? '' : 'if (uCityDay || uCityDusk) h = max(6.0,h) + 3.5*bn(q/4.5);'}
        h *= range / length(q);
        float a = 1.0 - smoothstep(h - ${soft.toFixed(1)}, h + ${soft.toFixed(1)}, vW.y);
        // Extend both silhouettes down into the ground depth buffer.
        ${kind ? '' : 'a *= (uCityDay || uCityDusk) ? mix(0.62,0.96,bn(q/54.0)) : smoothstep(0.19,0.39,bn(q/54.0));'}
        ${kind ? '' : 'if (uCityDay || uCityDusk) a *= smoothstep(-2.0,5.0,vW.y);'}
        if (a < 0.01) discard;
        float shade = mix(0.96, 1.0, smoothstep(h - 12.0, h, vW.y));
        vec3 color;
        if (uCityDusk) {
          color = ${kind ? 'mix(vec3(0.119,0.101,0.091), duskHorizon(rd,uSun,uFog), 0.45)' : 'mix(vec3(0.005,0.008,0.003),vec3(0.044,0.036,0.051),smoothstep(600.0,1150.0,wallDistance(vW)))'} * shade;
        } else if (uCityDay) {
          color = ${kind ? 'uFog * mix(0.85,0.76,smoothstep(0.0,h,vW.y))' : 'mix(vec3(0.049,0.068,0.057),min(0.64*uFog,vec3(0.19,0.222,0.255)),smoothstep(150.0,1150.0,wallDistance(vW)))'};
        } else {
          color = mix(uFog * uTint * uDark * shade, uFog, 1.0 - exp(-length(vW - cameraPosition) * uDens));
        }
        gl_FragColor = vec4(color, a);
      }`,
  });
}

// ---------------------------------------------------------------- near: the city outside the wall
// Low-poly 硬山 house: rectangular body + gable roof with a ridge, unit size (x = length, z = depth,
// y = height). Vertex colours: grey-white plastered walls over a darker brick foot, dark grey tile, a
// darker ridge. One InstancedMesh draws every house. `aLit` per instance: a lamp-lit paper window at
// night (main.js drives uWin).
function houseGeometry() {
  const wall = 0.56; // eave height as a fraction of the total height
  const body = new THREE.BoxGeometry(1, wall, 1, 1, 2, 1).translate(0, wall / 2, 0).toNonIndexed();
  const o = 0.045, og = 0.04; // eave overhang, gable overhang
  const ry = wall - 0.03, top = 1;
  const v = [
    // two roof slopes
    -0.5 - og, ry, 0.5 + o, 0.5 + og, ry, 0.5 + o, 0.5 + og, top, 0, -0.5 - og, ry, 0.5 + o, 0.5 + og, top, 0, -0.5 - og, top, 0,
    0.5 + og, ry, -0.5 - o, -0.5 - og, ry, -0.5 - o, -0.5 - og, top, 0, 0.5 + og, ry, -0.5 - o, -0.5 - og, top, 0, 0.5 + og, top, 0,
    // gable triangles (wall colour)
    0.5, wall, 0.5, 0.5, wall, -0.5, 0.5, top - 0.02, 0, -0.5, wall, -0.5, -0.5, wall, 0.5, -0.5, top - 0.02, 0,
  ];
  const roof = new THREE.BufferGeometry();
  roof.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  roof.computeVertexNormals();
  const ridge = new THREE.BoxGeometry(1 + 2 * og + 0.02, 0.085, 0.105).translate(0, top, 0).toNonIndexed();
  const PL = new THREE.Color('#92897e').toArray(), TL = new THREE.Color('#424548').toArray();
  const BR = [0.10, 0.10, 0.09], RG = [0.025, 0.026, 0.03];
  const paint = (g, f) => { const n = g.attributes.position.count, c = new Float32Array(n * 3), P = g.attributes.position.array; for (let i = 0; i < n; i++) c.set(f(P[i * 3 + 1], i), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); };
  paint(body, (y) => (y < wall * 0.3 ? BR : PL));
  paint(roof, (y, i) => (i >= 12 ? PL : TL));
  paint(ridge, () => RG);
  const out = new THREE.BufferGeometry();
  const P = [], N = [], C = [];
  for (const g of [body, roof, ridge]) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); C.push(...g.attributes.color.array); }
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return out;
}

// crossed tree card (two planes, each drawn from both sides with its own up-tilted normal so the
// crown is lit like a volume instead of flipping dark on its back face)
function treeCardGeometry() {
  const P = [], N = [], U = [];
  for (const a of [0, Math.PI / 2]) for (const side of [1, -1]) {
    const cx = Math.cos(a), cz = Math.sin(a), nx = -cz * side, nz = cx * side;
    const q = [[-0.5, 0, 0, 0], [0.5, 0, 1, 0], [0.5, 1, 1, 1], [-0.5, 0, 0, 0], [0.5, 1, 1, 1], [-0.5, 1, 0, 1]];
    if (side < 0) q.reverse();
    for (const [s, y, u, vv] of q) { P.push(cx * s, y, cz * s); N.push(nx * 0.55, 0.83, nz * 0.55); U.push(u, vv); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}

// procedural crown silhouettes in a 2×2 atlas: 0 槐 (broad round crown on a short trunk), 1 柳
// (drooping), 2 杨 (tall narrow poplar), 3 柏 (dark conical cypress)
const TREE_KINDS = ['huai', 'liu', 'yang', 'bai'];
function treeAtlas() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S * 2;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S * 2, S * 2);
  TREE_KINDS.forEach((kind, k) => {
    g.save(); g.translate((k % 2) * S, (1 - (k >> 1)) * S); // canvas y down; atlas row 0 is the top half → v 0.5..1
    g.beginPath(); g.rect(0, 0, S, S); g.clip();
    seed = [577, 911, 333, 1777][k];
    const leaf = (x, y, r, l, tint = [40, 54, 32]) => { g.fillStyle = `rgb(${Math.round(tint[0] * l)},${Math.round(tint[1] * l)},${Math.round(tint[2] * l)})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    g.fillStyle = '#2a2418';
    if (kind === 'huai') {
      g.beginPath(); g.moveTo(S * 0.47, S); g.lineTo(S * 0.53, S); g.lineTo(S * 0.52, S * 0.55); g.lineTo(S * 0.48, S * 0.55); g.fill();
      // several sub-crowns, not one ball
      for (const [cx, cy, rr] of [[0.5, 0.36, 0.3], [0.3, 0.46, 0.18], [0.7, 0.44, 0.2], [0.42, 0.22, 0.16], [0.62, 0.26, 0.17]])
        for (let i = 0; i < 45; i++) { const a = rnd() * 7, r = Math.sqrt(rnd()) * S * rr; leaf(S * cx + Math.cos(a) * r, S * cy + Math.sin(a) * r * 0.72, S * (0.022 + rnd() * 0.04), 0.65 + rnd() * 0.65); }
    } else if (kind === 'liu') {
      g.beginPath(); g.moveTo(S * 0.46, S); g.lineTo(S * 0.54, S); g.lineTo(S * 0.56, S * 0.5); g.lineTo(S * 0.5, S * 0.5); g.fill();
      for (let i = 0; i < 90; i++) { const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * S * 0.3; leaf(S / 2 + Math.cos(a) * rr, S * 0.34 + Math.sin(a) * rr * 0.55, S * (0.03 + rnd() * 0.035), 0.8 + rnd() * 0.5, [50, 62, 34]); }
      for (let i = 0; i < 90; i++) {
        const x = S * (0.14 + rnd() * 0.72), y0 = S * (0.26 + rnd() * 0.15), len = S * (0.22 + rnd() * 0.35);
        g.strokeStyle = `rgba(52,64,36,${0.6 + rnd() * 0.4})`; g.lineWidth = 1.5 + rnd() * 3;
        g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + (rnd() - 0.5) * 8, y0 + len * 0.5, x + (rnd() - 0.5) * 12, y0 + len); g.stroke();
      }
    } else if (kind === 'yang') {
      g.beginPath(); g.moveTo(S * 0.48, S); g.lineTo(S * 0.52, S); g.lineTo(S * 0.51, S * 0.7); g.lineTo(S * 0.49, S * 0.7); g.fill();
      for (let i = 0; i < 170; i++) { const y = S * (0.04 + rnd() * 0.74), w = S * 0.15 * Math.sin(Math.PI * Math.min(1, (y / S - 0.02) / 0.78)) + S * 0.02; leaf(S / 2 + (rnd() - 0.5) * 2 * w, y, S * (0.014 + rnd() * 0.022), 0.7 + rnd() * 0.6, [46, 58, 34]); }
    } else {
      g.beginPath(); g.moveTo(S * 0.48, S); g.lineTo(S * 0.52, S); g.lineTo(S * 0.51, S * 0.85); g.lineTo(S * 0.49, S * 0.85); g.fill();
      for (let i = 0; i < 160; i++) { const t = rnd(), y = S * (0.08 + t * 0.8), w = S * (0.03 + 0.2 * t); leaf(S / 2 + (rnd() - 0.5) * 2 * w, y, S * (0.02 + rnd() * 0.025), 0.55 + rnd() * 0.45, [28, 40, 30]); }
    }
    // Asymmetric sprays and larger edge notches survive mip filtering at roof height.
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1, h = 0.16 + rnd() * 0.46;
      const cx = 0.5 + side * (kind === 'yang' || kind === 'bai' ? 0.11 : 0.26) * (0.6 + rnd() * 0.6);
      for (let j = 0; j < 28; j++) {
        const a = rnd() * 6.28, r = rnd() * 0.115;
        leaf((cx + r * Math.cos(a)) * S, (h + r * Math.sin(a) * 0.74) * S, S * (0.016 + rnd() * 0.032), 0.8 + rnd() * 0.6);
      }
    }
    // punch small holes so the crown edge is broken, not a blob
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.ellipse(S * (0.5 + (i % 2 ? 1 : -1) * (0.13 + rnd() * 0.2)), S * (0.12 + rnd() * 0.52), 9 + rnd() * 14, 4 + rnd() * 5, rnd() - 0.5, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 140; i++) { const x = rnd() * S, y = rnd() * S * 0.8; g.beginPath(); g.arc(x, y, 1 + rnd() * 3, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// extra aerial perspective for the city (it stands outside the clear-air radius of the garden fog
// only when seen from the ground; from the air it needs its own distance haze). opts.tile: per-instance
// atlas tile (trees); opts.win: lamp-lit windows at night (houses)
function hazeify(mat, shared, opts = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCityDay = shared.uCityDay; sh.uniforms.uCityDusk = shared.uCityDusk;
    sh.uniforms.uDens = shared.uDens; sh.uniforms.uFogB = shared.uFog;
    let vs = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW; flat varying float vTreeDepth;\n')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec3 anchor = (modelMatrix * instanceMatrix[3]).xyz; vTreeDepth = length(max(abs(anchor.xz)-vec2(180.0,150.0),vec2(0.0))); vBW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW; flat varying float vTreeDepth; uniform float uDens; uniform vec3 uFogB; uniform bool uCityDay, uCityDusk;\n' + CROWN_AIR)
      .replace('#include <fog_fragment>', `
        if (uCityDusk) {
          // Opaque silhouettes share one optical path. Do not stack the garden fog on top.
          vec3 local = max(gl_FragColor.rgb, vec3(0.0));
          float energy = dot(local, vec3(0.2126, 0.7152, 0.0722));
          vec3 silhouette = vec3(0.0025, 0.0026, 0.0028) + local * (0.23 / (1.0 + 34.0 * energy));
          ${opts.canopy || opts.tile ? 'silhouette = gl_FragColor.rgb;' : ''}
          ${opts.win ? `
            // Keep roof slopes and ridge ends out of the warm direct light too.
            bool wall = abs(vLN.y)<0.01 && vLP.y<0.99 && diffuseColor.g>0.20;
            float plaster = smoothstep(0.08,0.30,vLP.y);
            silhouette = wall ? vec3(0.0074,0.0072,0.0069)*(0.78+0.22*plaster)
                              : vec3(0.0045,0.0046,0.0048);
            // Low cameras can see the same village from across the garden.
            silhouette = mix(silhouette + totalEmissiveRadiance, vec3(0.0066,0.0065,0.0062),
                             smoothstep(255.0,300.0,vTreeDepth));` : ''}
          gl_FragColor = vec4(outerAir(silhouette,uFogB,vTreeDepth,true), 1.0);
        } else if (!uCityDay) {
          #include <fog_fragment>
          float kb = 1.0 - exp(-max(length(vBW - cameraPosition) - 300.0, 0.0) * uDens * 0.12);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogB, kb);
        } else {
          gl_FragColor.rgb = outerAir(gl_FragColor.rgb,uFogB,vTreeDepth,false);
        }`);
    if (opts.canopy) {
      vs = vs.replace('#include <common>', `#include <common>
          varying float vEdge;
          uniform bool uCityDay, uCityDusk;
          ${NOISE_GLSL}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (uCityDay || uCityDusk) {
            vec3 worldLeaf = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
            vec2 q = worldLeaf.xz + worldLeaf.y * vec2(0.53,-0.72);
            float clump = 0.53*bn(q*0.22) + 0.31*bn(q*0.49) + 0.16*bn(q*1.07);
            transformed += normal * clamp((clump-0.5)*1.12,-0.26,0.26);
            transformed.y += 0.38*(bn(q*0.38+19.3)-0.5);
          }`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vEdge = dot(normalize(transformedNormal), normalize(-mvPosition.xyz));`);
      fs = fs.replace('#include <common>', '#include <common>\nvarying float vEdge;\n' + NOISE_GLSL)
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (uCityDay) diffuseColor.rgb = ${CROWN_ALBEDO} * (diffuseColor.g/0.117);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 leafUV = vBW.xz + vBW.y * vec2(0.63, -0.81);
          float leafClump = bn(leafUV * 0.82);
          if (uCityDay) {
            vec3 tilt = vec3(leafClump-0.5,0.0,bn(leafUV*0.61+11.7)-0.5);
            normal = normalize(normal + mat3(viewMatrix)*tilt*0.82);
          }`)
        .replace('#include <opaque_fragment>', `
          if (uCityDay) {
            // Diffuse return of a closed canopy, with deeper seams between lobes.
            float contact = smoothstep(0.15,0.77,leafClump+0.17*elevation);
            ${FOREST_RETURN}
          }
          float edge = abs(vEdge);
          if (!uCityDusk && edge < 0.54) {
            float fringe = 0.55 * leafClump + 0.45 * bn(leafUV * 4.8);
            if (fringe < 0.63 - edge) discard;
          }
          #include <opaque_fragment>`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          float elevation = (normal*mat3(viewMatrix)).y;
          float exposure = 0.58*leafClump
            + 0.42*smoothstep(-0.6,0.8,elevation);
          float ao = mix(0.35,1.0,exposure) * (elevation < 0.0 ? 0.7 : 1.0);
          bool crownDaylight = uCityDay;
          ${CROWN_LIGHT}`);
    }
    if (opts.tile) {
      // Keep the crown's local height independent of instance size and camera tilt.
      vs = vs.replace('#include <common>', '#include <common>\nvarying float vCrown;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vCrown = position.y;`);
      fs = fs.replace('#include <common>', '#include <common>\nvarying float vCrown;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          if (uCityDay && vCrown>0.18) {
            float variation = clamp(diffuseColor.g/0.038,0.62,1.16);
            diffuseColor.rgb = ${CROWN_ALBEDO}*variation;
          }`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          float ao = mix(0.35,1.0,smoothstep(0.18,0.96,vCrown));
          bool crownDaylight = uCityDay;
          ${CROWN_LIGHT}`);
      fs = fs.replace('#include <opaque_fragment>', `
        if (uCityDay && vCrown>0.18) {
          float leafClump = smoothstep(0.062,0.15,diffuseColor.g);
          float contact = smoothstep(0.15,0.77,leafClump+0.17*vCrown);
          ${FOREST_RETURN}
        }
        #include <opaque_fragment>`);
      // Opaque screen-door fade keeps the depth buffer correct for overlapping cards.
      vs = vs.replace('#include <common>', '#include <common>\nvarying float vTreeDistance;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vTreeDistance = distance(cameraPosition, (modelMatrix * instanceMatrix[3]).xyz);`);
      fs = fs.replace('#include <common>', '#include <common>\nvarying float vTreeDistance;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          float nearTree = min(vTreeDistance, distance(cameraPosition, vBW));
          if (!uCityDusk && nearTree < 10.0) {
            float threshold = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
            if (smoothstep(5.0, 10.0, nearTree) <= threshold) discard;
          }`);
      vs = vs.replace('#include <common>', '#include <common>\nattribute float aTile;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (vMapUv + vec2(mod(aTile, 2.0), floor(aTile / 2.0))) * 0.5;');
    }
    if (opts.canopy || opts.tile) {
      fs = LEAF_SHADE + fs.replace('#include <opaque_fragment>', `
        if (uCityDusk) {
          outgoingLight = 0.55 * mix(vec3(0.0066,0.0105,0.0034),vec3(0.012,0.019,0.006),smoothstep(0.02,0.17,diffuseColor.g));
          #if NUM_DIR_LIGHTS > 0
            float rim = 1.0-smoothstep(0.04,0.34,abs(dot(normal,normalize(vViewPosition))));
            outgoingLight += vec3(0.019,0.007,0.002)*rim*max(0.0,dot(normal,directionalLights[0].direction));
          #endif
        }
        #include <opaque_fragment>`);
    }
    if (opts.win) {
      // Local +/-Z distinguishes the two pitched faces. Project the actual
      // sun onto each instance's depth axis, independently of roof height.
      sh.uniforms.uRoofSun = shared.uSun;
      fs = fs.replace('#include <opaque_fragment>', `
          if (uCityDay) {
            float lightK = clamp(dot(outgoingLight, vec3(0.21,0.72,0.07)), 0.0, 0.48);
            float eave = 1.0 - 0.26 * smoothstep(0.28, 0.48, vLP.y);
            if (vLN.y > 0.5 && abs(vLN.z) > 0.5) {
              float sunFace = step(0.0, vRoofFacing);
              float tile = mix(0.47, 1.27, sunFace) * mix(0.86, 1.0, smoothstep(0.45, 1.0, vLP.y));
              outgoingLight = diffuseColor.rgb * tile;
            } else {
              outgoingLight = diffuseColor.rgb * (0.78 + 0.34 * lightK) * eave;
              if (abs(vLN.y)<0.01 && vLP.y<0.99) {
                float age = clamp(diffuseColor.g/0.255,0.21,1.07);
                vec3 wallTone = mix(vec3(0.192,0.216,0.232),vec3(0.344,0.272,0.191),
                  smoothstep(0.98,1.51,diffuseColor.r/max(0.001,diffuseColor.b)));
                vec3 lime = wallTone*(0.92+0.65*lightK);
                outgoingLight = min(lime*age*eave,vec3(0.37,0.335,0.276));
              }
            }
            vec3 farHouse = diffuseColor.rgb * (diffuseColor.g>0.20 ? 0.65 : 0.79);
            outgoingLight = mix(outgoingLight,farHouse,smoothstep(255.0,300.0,vTreeDepth));
          }
          #include <opaque_fragment>`);
      sh.uniforms.uWin = shared.uWin;
      vs = vs.replace('#include <common>', '#include <common>\nattribute float aLit; uniform vec3 uRoofSun; varying float vRoofFacing; varying float vLit; varying vec3 vLP; varying vec3 vLN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit; vLP = position; vLN = normal; vRoofFacing = normal.z * dot(instanceMatrix[2].xyz, uRoofSun);');
      fs = fs.replace('#include <common>', '#include <common>\nuniform float uWin; varying float vRoofFacing; varying float vLit; varying vec3 vLP; varying vec3 vLN;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uWin > 0.0 && vLit > (uCityDusk ? 0.65 : 0.0) && abs(vLN.z) > 0.6 && vLP.y > 0.2 && vLP.y < 0.46) {
            float cell = fract((vLP.x + 0.5) * 3.0 + vLit * 0.37);
            float w = step(0.3, cell) * step(cell, 0.7);
            totalEmissiveRadiance += vec3(1.0, 0.52, 0.2) * uWin * w;
          }`);
    }
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'bdhaze' + (opts.canopy ? 'c' : '') + (opts.tile ? 't' : '') + (opts.win ? 'w' : '');
}

// Allow for overhang from crowns and eaves at all four gardenWall openings.
function approach(x, z, pad = 12) {
  return (z >= 150 - pad && z <= 240 + pad && (Math.abs(x) <= 40 + pad || Math.abs(x - 150) <= 13 + pad))
    || (x >= 180 - pad && x <= 270 + pad && Math.min(Math.abs(z + 132), Math.abs(z - 122)) <= 12 + pad);
}

// Shared with the detailed trees in flora.js. Anchor the hamlets on both
// approaches to the aerial view, leaving the gates and their roads open.
export const crownDusk = { value: false };
export const crownDay = { value: true };
export const crownFog = { value: new THREE.Color() };
export const CROWN_AIR = /* glsl */`
  float forestDepth(vec3 world) {
    return length(max(abs(world.xz)-vec2(180.0,150.0),vec2(0.0)));
  }
  vec3 outerAir(vec3 rgb, vec3 mist, float depthB, bool dusk) {
    // Keep the first fields clear regardless of the overview camera altitude.
    float air = dusk ? 0.0 : 0.42*smoothstep(150.0,600.0,depthB);
    vec3 layer = mix(rgb,vec3(0.102,0.127,0.151),air);
    vec3 ridge = dusk ? vec3(0.044,0.036,0.051) : vec3(0.19,0.222,0.255);
    return mix(layer,min(ridge,0.64*mist),smoothstep(600.0,1150.0,depthB));
  }
`;

// Only ground surfaces carry the directional afterglow at the distant rim.
const PLAIN_AIR = /* glsl */`
  vec3 plainAir(vec3 land, vec3 mist, float depthB, float haze, bool dusk, vec3 sky) {
    // Preserve the ground's existing atmospheric curve independently of foliage.
    float grey = dot(land,vec3(0.2126,0.7152,0.0722));
    vec3 c = dusk ? mix(land,vec3(0.119,0.101,0.091),smoothstep(175.0,1130.0,depthB))
      : mix(mix(land,grey*vec3(0.92,1.02,1.01),smoothstep(90.0,200.0,depthB)),mist,haze);
    return dusk ? mix(c,sky,0.76*smoothstep(680.0,1490.0,depthB)) : c;
  }
`;
const villages = [
  [-348,-230], [-252,-278], [-168,-208], [-80,-255], [10,-200], [102,-273], [192,-217], [310,-288],
  [-339,263], [-236,206], [-153,274], [-73,211], [-37,303], [87,221], [176,298], [235,208], [341,265],
  [-259,-118], [-339,-22], [-244,62], [-355,138], [329,-146], [245,-53], [373,24], [299,98],
];
function inVillage(x, z) {
  const boundary = 0.8 + 0.4 * noise(x/64+3, z/64-7);
  return villages.some(([u,v]) => ((x-u)/37)**2 + ((z-v)/26)**2 < boundary);
}
function noise(x, z) {
  const hash = (i, j) => {
    const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const i = Math.floor(x), j = Math.floor(z);
  const u = THREE.MathUtils.smoothstep(x-i, 0, 1), v = THREE.MathUtils.smoothstep(z-j, 0, 1);
  const row = k => THREE.MathUtils.lerp(hash(i,k), hash(i+1,k), u);
  return THREE.MathUtils.lerp(row(j), row(j+1), v);
}
function verge(x,z) {
  return 8+7*noise(x/28,z/28);
}
function forest(x,z) {
  return 0.55 * noise(x/68, z/68) + 0.32 * noise(x/43+17, z/43-8) + 0.13*noise(x/13,z/13) > 0.51;
}
function onRoad(x,z) {
  return (z>150 && Math.abs(x-4*Math.sin(z*0.013))<6) || Math.abs(z-168-3*Math.sin(x*0.011))<6;
}
export function woodlandAt(x,z) {
  return !approach(x,z,5) && !onRoad(x,z) && forest(x,z) && villages.every(([u,v]) => Math.abs(x-u)>49 || Math.abs(z-v)>40);
}

// A single static batch for the understory and distant silhouettes.
// Sink the skirts into the rolling ground so no thin stems show through.
function landscapeBatch(shared, bushes) {
  const pos = [], rgb = [], index = [];
  function grove(x,z,r,h) {
    const y = groundAt(x,z), k = pos.length/3, phase = rnd()*6.28;
    const light = 0.75+0.38*rnd();
    const vertex = (u,v,w,l) => {
      pos.push(u,v,w);
      rgb.push(0.046*l*light,0.070*l*light,0.032*l*light,0);
    };
    vertex(x+r*0.17,y+h,z,1.36);
    const sides = 4;
    for (let i=0; i<sides; i++) {
      const a = phase+i*2*Math.PI/sides, dx = r*Math.cos(a), dz = r*Math.sin(a);
      vertex(x+dx*0.83,y+h*(0.45+0.32*rnd()),z+dz*0.78,0.95);
      vertex(x+dx,y-0.55,z+dz,0.49);
      const j=k+1+i*2, n=k+1+((i+1)%sides)*2;
      index.push(k,n,j, j,n,n+1, j,n+1,j+1);
    }
  }
  for (const [x,z,r,h] of bushes) grove(x,z,r,h);

  // Sweep a rounded section along the horizon. Each crown joins its neighbours
  // at a cosine minimum. The lower edges extend below the coarse terrain grid.
  function belt(u,v,count,bend) {
    const angle=Math.atan2(v,u)+Math.PI/2+bend;
    const tx=Math.cos(angle), tz=Math.sin(angle);
    const width=8*count+16, height=width/(8+0.5*count);
    const section=[[-1,-1],[-0.96,0.48],[-0.68,0.85],[0,1],[0.68,0.85],[0.96,0.48],[1,-1]];

    for (let i=0; i<count; i++) {
      // Retain ten draws per crown so the following courts stay in place.
      const rise=0.14+0.12*rnd(), skew=0.15*(rnd()-0.5);
      const spread=0.6+rnd(), offset=6*skew, tint=0.98+0.04*rnd();
      for (let j=0; j<=6; j++) {
        if (i && !j) continue;
        const t=j/6, f=(i+t)/count, along=(f-0.5)*width;
        const bump=Math.sin(Math.PI*(t+skew*Math.sin(Math.PI*t)))**2;
        const ripple=j ? rnd()-0.5 : 0;
        const end=Math.min(1,Math.min(f,1-f)*count);
        const taper=Math.sqrt(end*(2-end));
        const wave=noise(u/23+along/23,v/23);
        const center=5*(wave-0.5)+offset*bump;
        const radius=taper*(7+2*wave+spread*bump+0.45*ripple);
        const h=height*taper*(0.49+0.34*wave+1.65*rise*bump+0.17*ripple);
        const base=groundAt(u+tx*along,v+tz*along);
        const k=pos.length/3, stride=section.length;
        for (let n=0; n<stride; n++) {
          const [side,level]=section[n], across=center+side*radius;
          pos.push(u+tx*along-tz*across,base+(level<0 ? -7 : h*level),v+tz*along+tx*across);
          const light=tint*(0.44+0.46*Math.max(0,level)+0.18*bump+0.17*ripple);
          rgb.push(0.047*light,0.070*light,0.044*light,0);
          if ((i || j) && n) {
            const b=k+n, a=b-stride;
            index.push(a-1,a,b, a-1,b,b-1);
          }
        }
      }
    }
  }
  // Short, broken stands across the plain, with occasional courts in the gaps.
  const house = houseGeometry().attributes.position;
  for (let z=-960; z<960; z+=64) for (let x=-960; x<960; x+=64) {
    const u=x+64*rnd(), v=z+64*rnd();
    const d=Math.hypot(Math.max(0,Math.abs(u)-180),Math.max(0,Math.abs(v)-150));
    if (d<290 || d>820 || rnd()>0.48) continue;
    const a=4*noise(u/160,v/160), cs=Math.cos(a), sn=Math.sin(a);
    const count=4+Math.floor(7*rnd());
    belt(u,v,count,(a-2)*0.20);
    if (d>590 || rnd()>0.22) continue;
    const countHomes=15+Math.floor(12*rnd());
    for (let i=0; i<countHomes; i++) {
      const t=(i%6-2.5)*13+2*rnd(), w=12+Math.floor(i/6)*10+2*rnd();
      const cx=u+t*cs-w*sn, cz=v+t*sn+w*cs, y=groundAt(cx,cz)-0.25;
      const width=7+4*rnd(), depth=5+rnd(), height=5+1.5*rnd();
      const yaw=a+(rnd()-0.5)*Math.PI/7.5, co=Math.cos(yaw), si=Math.sin(yaw);
      const gain=0.92+0.16*rnd();
      for (let j=0; j<house.count-36; j++) {
        const dx=house.getX(j)*width, dz=house.getZ(j)*depth;
        index.push(pos.length/3);
        pos.push(cx+dx*co-dz*si,y+house.getY(j)*height,cz+dx*si+dz*co);
        if (j>=house.count-54 && j<house.count-42) rgb.push(0.09*gain,0.097*gain,0.105*gain,1);
        else rgb.push(0.28*gain,0.25*gain,0.21*gain,1);
      }
      grove(cx-4*si,cz+4*co,2.7+1.6*rnd(),5+3*rnd());
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,4));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    uniforms:{...shared}, vertexColors:true,
    vertexShader:`
      varying vec3 vW;
      varying vec4 vTint;
      void main(){
        vW=(modelMatrix*vec4(position,1.0)).xyz;
        vTint=color;
        gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0);
      }`,
    fragmentShader:`
      varying vec3 vW;
      varying vec4 vTint;
      uniform vec3 uFog;
      uniform bool uCityDusk;
      ${CROWN_AIR}
      ${NOISE_GLSL}
      void main(){
        // Only masonry and roofs carry the building flag.
        if (vTint.a>0.5) {
          float lum=dot(vTint.rgb,vec3(0.2126,0.7152,0.0722));
          vec3 farColor=uCityDusk ? vec3(0.0066,0.0065,0.0062)*clamp(lum/0.17,0.62,1.25) : vTint.rgb;
          gl_FragColor=vec4(outerAir(farColor,uFog,forestDepth(vW),uCityDusk),1.0);
          return;
        }
        vec3 c=uCityDusk ? vec3(0.003,0.004,0.0016)+0.064*vTint.rgb : vTint.rgb;
        c*=0.8+0.35*bn(vW.xz*0.57+vW.y*0.38);
        gl_FragColor=vec4(outerAir(c,uFog,forestDepth(vW),uCityDusk),1.0);
      }`,
  }));
  mesh.name='outerThickets';
  mesh.userData.noSnow=true;
  return mesh;
}

function buildCity(shared, distantLine) {
  const grp = new THREE.Group(); grp.name = 'city';
  seed = 4242;
  const hs = [], list = [];
  for (const [cx,cz] of villages) {
    const angle = (rnd()-0.5)*0.42, cs = Math.cos(angle), sn = Math.sin(angle);
    const target = 15+Math.floor(10*rnd());
    const lots = [];
    for (let i=-3; i<=3; i++) for(let j=-2;j<=2;j++) {
      const u=i*12.8+2*rnd()-1, v=j*9.7+2.4*rnd()-1.2;
      lots.push([u,v,rnd()+0.02*(i*i+j*j)]);
    }
    let built=0;
    for (const [u,v] of lots.sort((a,b)=>a[2]-b[2])) {
      const x=cx+u*cs+v*sn, z=cz-u*sn+v*cs;
      if (approach(x,z,7) || onRoad(x,z) || hs.some(h=>Math.hypot(h.x-x,h.z-z)<7.6)) continue;
      hs.push({x,z,y:groundAt(x,z)-0.2,w:7+4*rnd(),d:5+rnd(),
        h:5+1.4*rnd(),rot:angle+(rnd()-0.5)*Math.PI/7.5});
      if (++built===target) break;
    }
  }
  const hg = houseGeometry();
  const lit = new Float32Array(hs.length); for (let i = 0; i < hs.length; i++) lit[i] = rnd() < 0.18 ? 0.2 + rnd() * 0.8 : 0;
  hg.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 1));
  const hm = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), hs.length);
  hazeify(hm.material, shared, { win: true });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  hs.forEach((h, i) => {
    m4.compose(p.set(h.x, h.y, h.z), q.setFromAxisAngle(up, h.rot), s.set(h.w, h.h, h.d));
    hm.setMatrixAt(i, m4);
    const v = 0.92 + rnd() * 0.16, warmth = (rnd() - 0.5) * 0.035;
    hm.setColorAt(i, c.setRGB(v * (1 + 5*warmth), v, v * (1 - 5*warmth)));
  });
  hm.frustumCulled = false; hm.userData.noSnow = false; hm.name = 'cityHouses';
  grp.add(hm);

  const stems = [], bushes = [], shifts = [];
  const dark = new THREE.Color(0.064,0.096,0.037), mid = new THREE.Color(0.079,0.117,0.045);
  const inner = [], outer = [];
  // Two rings retain the wide shoulder and release triangles for garden sprays.
  function addCanopy(instances, sectors, name) {
    const xyz = [0, 1, 0, 0, -1, 0], colors = [1, 1, 1, 0.76, 0.76, 0.76], indices = [];
    const rows = 2;
    for (let row = 0; row < rows; row++) for (let j = 0; j < sectors; j++) {
      const angle = (j + row * 0.38) * 2 * Math.PI / sectors;
      const radius = [0.67, 1, 0.73][row] * (0.84 + 0.32 * rnd());
      const y = 0.68 - row * 0.67 + (rnd() - 0.5) * 0.33;
      xyz.push(radius * Math.cos(angle), y, radius * Math.sin(angle));
      const light = 0.9 + 0.11 * y;
      colors.push(light, light, light);
      const i = 2 + row * sectors + j, next = 2 + row * sectors + (j + 1) % sectors;
      if (row === 0) indices.push(0, next, i);
      if (row === rows-1) indices.push(1, i, next);
      else indices.push(i, next, i + sectors, next, next + sectors, i + sectors);
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const canopy = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), instances.length);
    const offsets = [];
    instances.forEach(([x, y, z, r, angle, tint, floor], i) => {
      m4.compose(p.set(x, y, z), q.setFromAxisAngle(up, angle),
        s.set(1.54*r, r * (0.42 + 0.16 * rnd()), r * (1.19 + 0.24 * rnd())));
      if (floor !== undefined) offsets.push([i,y,Math.min(y,floor+s.y)]);
      canopy.setMatrixAt(i, m4);
      canopy.setColorAt(i, c.lerpColors(dark, mid, tint));
    });
    shifts.push([canopy,offsets]);
    hazeify(canopy.material, shared, { canopy: true });
    canopy.name = name;
    grp.add(canopy);
    return canopy;
  }
  // Let woodland reach the eaves but keep trunks clear of walls.
  const clearRoof = (x,z) => !hs.some(h => Math.abs(x-h.x)<8 && Math.hypot(x-h.x,z-h.z)<8);
  function plant(x,z,d,small,yard=false) {
    const base = groundAt(x,z), size = small ? rnd()*0.26 : 0.54+0.46*rnd();
    const r = 1.6 + size*1.6, angle = rnd()*Math.PI*2, tint = rnd();
    const height = yard ? 3.2+2.5*rnd() : 2.8 + size*3.1 + rnd()*1.8 + 2.8*noise(x/33,z/33);
    const lobes = d < 155 ? inner : outer;
    const count = 2 + Math.floor(2.35*rnd());
    const bottom = 1.05+1.4*tint;
    const edge = !small && (!forest(x+7,z) || !forest(x-7,z) || !forest(x,z+7) || !forest(x,z-7)
      || d<verge(x,z)+9 || d>155+98*noise(x/65,z/65));
    if (edge || (!small && tint<0.17)) {
      bushes.push([x+1.1*Math.cos(angle),z+1.1*Math.sin(angle),1.7+1.15*size,1.7+1.45*tint]);
    }
    for (let j=0; j<count; j++) {
      const a = angle + j*2.4, off = j ? r*(0.88+0.51*rnd()) : 0;
      lobes.push([x + off*Math.cos(a), base+height-(j ? r*rnd()*0.77 : 0),
        z + off*Math.sin(a), j ? r*(0.58+0.36*rnd()) : r, a, tint*0.78+0.22*rnd(),
        small || yard ? undefined : base+(j === 0 ? bottom : j === 1 ? 2.5-1.4*tint : 2.5+1.6*size)]);
    }
    stems.push([x,z,base,base+height,small ? height : bottom+1.1]);
  }
  const spacing = 4.85;
  for (let z=-420; z<420; z+=spacing) for (let x=-450; x<450; x+=spacing) {
    const px = x + (0.3+0.4*rnd())*spacing, pz = z + (0.3+0.4*rnd())*spacing;
    const d = Math.max(Math.abs(px)-180, Math.abs(pz)-150);
    if (d < verge(px,pz)+2 || d > 163+98*noise(px/65,pz/65) || approach(px,pz,4)) continue;
    if (onRoad(px,pz) || inVillage(px,pz) || !forest(px,pz) || !clearRoof(px,pz)) continue;
    if (rnd()<0.035) list.push([px,pz,Math.floor(3*rnd()),0.62+0.19*rnd()]);
    else plant(px,pz,d,false);
  }
  // Invert the bent field rows in terrain.js. Plant successive short runs
  // along a single ridge, leaving the crop interiors entirely open.
  function rowTree(x,z) {
    const d = Math.max(Math.abs(x)-180, Math.abs(z)-150);
    if (d<16 || d>224 || approach(x,z,4) || onRoad(x,z) || inVillage(x,z) || !clearRoof(x,z)) return;
    for (const sign of [1,-1]) {
      const u=x+4*sign, v=z-0.7*sign;
      if (onRoad(u,v) || approach(u,v,4) || !clearRoof(u,v)) continue;
      plant(x,z,d,true);
      plant(u,v,d,true);
      break;
    }
  }
  const farmScale = 0.985**2 + 0.174**2;
  for (let row=-16; row<=16; row++) {
    for (let u=-510+rnd()*45; u<510; u+=8+rnd()*3) {
      if (noise(u/42,row*2.5)<0.55 || rnd()<0.18) continue;
      const v = row*29-2.7*Math.sin(u*0.029)+(rnd()-0.5)*0.65;
      const x = (0.985*u+0.174*v)/farmScale, z = (0.985*v-0.174*u)/farmScale;
      if (!forest(x,z)) rowTree(x,z);
    }
  }
  for (let x=-386; x<386; x+=10+rnd()*5) {
    if (rnd()<0.62) rowTree(x,176+3*Math.sin(x*0.011));
  }
  // Place fruit trees in the gaps between eaves, with taller copses at the perimeter.
  for (const h of hs) {
    const cs=Math.cos(h.rot), sn=Math.sin(h.rot);
    for (const sign of (rnd()<0.5 ? [1,-1] : [1])) {
      const u=(rnd()-0.5)*h.w, v=sign*(h.d/2+1.3+rnd());
      const x=h.x+u*cs+v*sn, z=h.z-u*sn+v*cs;
      if (!onRoad(x,z) && !approach(x,z,3)) plant(x,z,Math.max(Math.abs(x)-180,Math.abs(z)-150),true,true);
    }
  }
  for (const [cx,cz] of villages) for(let k=0;k<28;k++) {
    const a=k*2.39996, x=cx+(38+11*rnd())*Math.cos(a), z=cz+(24+10*rnd())*Math.sin(a);
    const d=Math.max(Math.abs(x)-180,Math.abs(z)-150);
    if(d>9 && !onRoad(x,z) && !approach(x,z,4) && clearRoof(x,z)) plant(x,z,d,false);
  }
  addCanopy(inner, 5, 'outerCanopy');
  addCanopy(outer, 4, 'outerCanopyFar');
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.22, 1, 3, 1, true),
    new THREE.MeshLambertMaterial({ color: '#31291f' }), stems.length);
  hazeify(trunks.material, shared);
  trunks.name = 'outerTrunks';
  grp.add(trunks);

  const card = treeCardGeometry();
  const tile = new Float32Array(list.length);
  const mat = new THREE.MeshStandardMaterial({ map: treeAtlas(), alphaTest: 0.45, roughness: 0.95, metalness: 0 });
  hazeify(mat, shared, { tile: true });
  card.setAttribute('aTile', new THREE.InstancedBufferAttribute(tile, 1));
  const tm = new THREE.InstancedMesh(card, mat, list.length);
  list.forEach(([x, z, kind, sc], i) => {
    tile[i] = kind;
    const base = [11, 10, 15, 8][kind] + rnd() * 6, hh = base * (sc || 1), wk = [1.0, 0.95, 0.45, 0.5][kind];
    m4.compose(p.set(x, groundAt(x, z) - 0.2, z), q.setFromAxisAngle(up, rnd() * Math.PI), s.set(hh * wk, hh, hh * wk));
    tm.setMatrixAt(i, m4);
    const v = 0.75 + rnd() * 0.45; tm.setColorAt(i, c.setRGB(v, v, v * 0.95));
  });
  tm.frustumCulled = false; tm.userData.snowAmt = 0.3; tm.name = 'cityTrees';
  grp.add(tm);
  const thickets = landscapeBatch(shared,bushes);
  grp.add(thickets);
  // Restore the original transforms for night, snow and rain.
  grp.userData.setWoodland = enabled => {
    distantLine.visible = thickets.visible = enabled;
    for (const [mesh,offsets] of shifts) {
      for (const [i,y,low] of offsets) mesh.instanceMatrix.array[i*16+13] = enabled ? low : y;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null;
    }
    stems.forEach(([x,z,base,top,short],i) => {
      const h = enabled ? short : top-base;
      m4.compose(p.set(x,base+h/2-0.15,z),q.identity(),s.set(1,h+0.3,1));
      trunks.setMatrixAt(i,m4);
    });
    trunks.instanceMatrix.needsUpdate = true;
    trunks.boundingSphere = null;
    grp.userData.count = grp.children.reduce((a,m)=>a+(m.isInstancedMesh ? m.count : 0),0);
  };
  grp.userData.setWoodland(true);
  return grp;
}

// Follow the same diagonals and graded grid as terrain.js. One surface
// resolves the verge, fields and ground under trees in the same colour space.
function wallLane(shared) {
  const positions = [], masks = [], indices = [];
  function grid(xs,zs,skirt) {
    const nx=xs.length;
    for (let j=0; j<zs.length; j++) for (let i=0; i<nx; i++) {
      const x=xs[i], z=zs[j], k=positions.length/3;
      const inside=Math.abs(x)<=210 && Math.abs(z)<=180;
      positions.push(x,groundAt(x,z)-(skirt && inside ? 0.15 : 0),z);
      masks.push(verge(x,z), forest(x,z) || inVillage(x,z) ? 0 : 1, approach(x,z,1) ? 0 : 1);
      if (!i || !j) continue;
      const mx=(x+xs[i-1])/2, mz=(z+zs[j-1])/2;
      if (Math.abs(mx)<(skirt ? 205 : 180) && Math.abs(mz)<(skirt ? 175 : 150)) continue;
      indices.push(k-nx-1,k-1,k-nx,k-nx,k-1,k);
    }
  }
  const axis = (h,n) => Array.from({length:n+1},(_,i)=>-h+2*h*i/n);
  // Split the inner grid into four bands to avoid sampling the garden.
  const xs=axis(210,336), zs=axis(180,288);
  for (const a of [0,-25]) {
    grid(xs,zs.slice(a,a ? undefined : 25),false);
    grid(xs.slice(a,a ? undefined : 25),zs.slice(24,-24),false);
  }
  function graded(h,n) {
    const edge=[2,10,22,38,60,90,130,185,255,345,460,610,800,1030].map(v=>v+h);
    edge.push(1500);
    return [...edge.map(v=>-v).reverse(),...axis(h-5,n),...edge];
  }
  grid(graded(210,24),graded(180,20),true);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('aLand',new THREE.Float32BufferAttribute(masks,3));
  g.setIndex(indices);
  const lane=new THREE.Mesh(g,new THREE.ShaderMaterial({
    uniforms:{...shared}, transparent:true, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
    vertexShader:`
      attribute vec3 aLand;
      varying vec3 vW, vLand;
      void main(){
        vLand=aLand;
        vW=(modelMatrix*vec4(position,1.0)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0);
      }`,
    fragmentShader:`
      uniform bool uCityDay,uCityDusk;
      uniform vec3 uFog;
      uniform vec3 uSun;
      varying vec3 vW,vLand;
      ${DUSK_HORIZON}
      ${NOISE_GLSL}
      ${OUTER_HAZE}
      ${CROWN_AIR}
      ${PLAIN_AIR}
      void main(){
        vec2 p=vW.xz;
        float d=max(abs(p.x)-180.0,abs(p.y)-150.0);
        float dirt=1.0-smoothstep(vLand.x-2.0,vLand.x+1.0,d+bn(p/2.8)-0.5);
        if (!uCityDay && !uCityDusk) {
          if (dirt<0.01) discard;
          gl_FragColor=vec4(0.15*uFog,dirt*vLand.z*0.56);
          return;
        }
        vec2 q=mat2(0.985,0.174,-0.174,0.985)*p;
        q.y+=2.7*sin(q.x*0.029);
        float depthB=wallDistance(vW);
        float fade=smoothstep(205.0,300.0,depthB);
        q += fade*vec2(32.0*bn(p/86.0),23.0*bn(p/74.0+13.0));
        float row=floor(q.y/29.0);
        q.x+=bh(vec2(row,3.0))*32.0;
        vec2 size=vec2(mix(46.0,31.0+34.0*bh(vec2(row,7.0)),fade),29.0);
        float plot=bh(floor(q/size));
        vec2 edge=abs(fract(q/size+0.5)-0.5)*size;
        float bank=(1.0-fade)*(1.0-smoothstep(0.32,0.95,min(edge.x,edge.y)));
        vec3 crop=plot<0.28 ? vec3(0.066,0.112,0.047) : plot<0.54 ? vec3(0.185,0.196,0.085)
          : plot<0.78 ? vec3(0.137,0.111,0.083) : vec3(0.103,0.145,0.063);
        float road=min(abs(p.y-168.0-3.0*sin(p.x*0.011)),p.y>150.0 ? abs(p.x-4.0*sin(p.y*0.013)) : 999.0);
        dirt=max(dirt,1.0-smoothstep(4.3,6.4,road));
        float farm=smoothstep(0.18,0.8,vLand.y)*smoothstep(12.0,21.0,d)*(1.0-0.94*fade);
        vec3 land=mix(vec3(0.091,0.119,0.066),mix(crop,vec3(0.195,0.164,0.097),bank),farm);
        land=mix(land,vec3(0.163,0.143,0.105),dirt*(1.0-fade));
        if (fade>0.0) {
          float grove=smoothstep(0.39,0.68,bfbm(p/104.0));
          land=mix(land,mix(vec3(0.108,0.132,0.084),vec3(0.047,0.070,0.058),grove),0.92*fade);
        }
        if (uCityDusk) land=vec3(0.0078,0.0076,0.0067)*(0.7+land.g*3.0);
        land*=0.89+0.21*bn(p/5.0);
        gl_FragColor=vec4(plainAir(land,uFog,outerDepth(vW),outerMist(vW),uCityDusk, duskHorizon(normalize(vW-cameraPosition),uSun,uFog)),mix(vLand.z,1.0,smoothstep(26.0,48.0,d)));
      }`,
  }));
  lane.renderOrder=-0.96;
  lane.userData.noSnow=true;
  lane.name='wallLane';
  return lane;
}

// fog: the THREE.Fog whose colour drives the layers. Returns a group: the city, two tree lines, the
// hills and a plain under everything (it sits below the pond bed, so the terrain and its skirt
// simply cover it wherever they exist).
export function buildBackdrop(fog) {
  const group = new THREE.Group(); group.name = 'backdrop';
  // uDens: haze per metre for the distant layers (main.js sets it per time of day)
  crownFog.value.copy(fog.color);
  const shared = { uSun: { value: new THREE.Vector3() }, uCityDusk: crownDusk, uCityDay: crownDay, uFog: crownFog, uTint: { value: new THREE.Color(0.9, 1.0, 0.94) }, uDens: { value: 0.0016 }, uWin: { value: 0 } };
  const layers = [
    { r: 1500, top: 160, segs: 512, kind: 1, dark: 0.38, h0: 12, amp: 123, fine: 2, soft: 2, order: -0.9 },
    { r: 1050, top: 56, segs: 384, kind: 0, dark: 0.32, h0: 2, amp: 41, fine: 6, soft: 1.6, order: -0.85 },
    { r: 600, top: 49, segs: 512, kind: 0, dark: 0.32, h0: -6, amp: 36, fine: 7, soft: 1, order: -0.8 },
  ];
  let distantLine;
  group.userData.hills = [];
  for (const L of layers) {
    const m = new THREE.Mesh(ringStrip(L.r, L.top, L.segs), stripMaterial(shared, L));
    m.frustumCulled = false; m.renderOrder = L.order; m.userData.noSnow = true;
    if (L.r === 1050) distantLine = m;
    if (L.kind === 1) group.userData.hills.push(m);
    group.add(m);
  }
  // the plain: low-saturation grey-green fields with lanes and hamlets as large soft patches
  const plain = new THREE.Mesh(new THREE.RingGeometry(150, 1900, 96, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    fog: false, uniforms: { ...shared },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      uniform vec3 uFog, uTint, uSun; uniform bool uCityDay, uCityDusk; uniform float uDens; varying vec3 vW;
      ${DUSK_HORIZON}
      ${NOISE_GLSL}
      ${OUTER_HAZE}
      ${CROWN_AIR}
      ${PLAIN_AIR}
      void main(){
        vec2 q = mat2(0.96, -0.28, 0.28, 0.96) * vW.xz;
        float plot = bh(floor(q / vec2(46.0, 28.0)));
        vec2 f = fract(q / vec2(46.0, 28.0));
        float lane = 1.0 - smoothstep(0.0, 0.04, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
        float clump = smoothstep(0.55, 0.8, bn(vW.xz / 38.0) * 0.7 + bn(vW.xz / 11.0) * 0.3);
        float L = dot(uFog, vec3(0.2126, 0.7152, 0.0722));
        vec3 field = L * mix(vec3(0.31, 0.35, 0.24), vec3(0.39, 0.43, 0.32), plot);   // grey-green fields
        vec3 c = mix(field, L * vec3(0.44, 0.46, 0.38), lane * 0.6);                 // dusty lanes
        c = mix(c, L * vec3(0.2, 0.24, 0.19), clump * 0.85);                         // tree clumps, hamlets
        float k = 1.0 - exp(-length(vW - cameraPosition) * uDens);
        if (uCityDay || uCityDusk) {
          c = plainAir(uCityDusk ? vec3(0.0078,0.0076,0.0067) : vec3(0.091,0.119,0.066),
            uFog,outerDepth(vW),outerMist(vW),uCityDusk,duskHorizon(normalize(vW-cameraPosition),uSun,uFog));
          k = 0.0;
        }
        gl_FragColor = vec4(mix(c, uFog, k), 1.0);
      }`,
  }));
  plain.position.y = -2.2; // below the pond bed (-1.6): never shows through water inside the terrain
  plain.renderOrder = -0.95; plain.userData.noSnow = true;
  group.add(plain, wallLane(shared));
  const city = buildCity(shared, distantLine);
  group.add(city);
  group.userData.uniforms = shared;
  group.userData.city = city;
  return group;
}
