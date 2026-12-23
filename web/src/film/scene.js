// Loads a package written by film/web/export.py and builds the scene.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { baked, dome, setHaze } from './look.js';
import { pool } from './water.js';

export const SWAY = [[/willow_leaf/, .22], [/bamboo_leaf/, .06], [/ivy/, 0], [/needle/, .015], [/haitang|tree_leaf|banana/, .03], [/island|searsia/, .05], [/grass|weed|fern|shrub/, .05], [/lotus/, .02]];
export const LOD = [[/xinghua|haitang|hongmei/, 11], [/island|jacaranda/, 24], [/bamboo|culm/, 11], [/banana/, 14], [/willow|bark/, 26], [/searsia|shrub_02/, 13], [/rock|boulder/, 13], [/grass/, 9]];
export const hit = (table, s, or) => (table.find(([r]) => r.test(s)) || [0, or])[1];

/** One mesh of a package: 28-byte vertices written by emit() in export.py. */
export function unpack(J, bin, k) {
  const { v: [o, n], i: [io, ni], lo, size } = J.meshes[k], B = 28, g = new THREE.BufferGeometry(), dv = new DataView(bin, o, n * B), p = new Float32Array(n * 3), uv = new Float32Array(n * 2), nor = new Int8Array(n * 4), alb = new Uint8Array(n * 4), li = new Uint8Array(n * 4), raw = new Uint8Array(bin, o, n * B);
  for (let i = 0; i < n; i++) { const b = i * B; for (let a = 0; a < 3; a++) p[i * 3 + a] = lo[a] + dv.getUint16(b + a * 2, true) / 65535 * size[a]; uv[i * 2] = dv.getFloat32(b + 8, true); uv[i * 2 + 1] = dv.getFloat32(b + 12, true); for (let a = 0; a < 4; a++) { nor[i * 4 + a] = dv.getInt8(b + 16 + a); alb[i * 4 + a] = raw[b + 20 + a]; li[i * 4 + a] = raw[b + 24 + a]; } }
  const at = (a, s, q) => new THREE.BufferAttribute(a, s, q), quad = (a) => { const b = new THREE.InterleavedBuffer(a, 4); return new THREE.InterleavedBufferAttribute(b, 3, 0, true); };
  g.setAttribute('position', at(p, 3)); g.setAttribute('uv', at(uv, 2)); g.setAttribute('normal', quad(nor)); g.setAttribute('aAlb', at(alb, 4, true)); g.setAttribute('aLight', quad(li)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin.slice(io, io + ni * 4)), 1)); g.computeBoundingSphere(); return g;
}

export async function load(base, renderer, progress) {
  const J = await (await fetch(base + 'scene.json')).json(), names = new Set(); setHaze(J.haze);
  for (const m of Object.values(J.materials)) for (const k of ['map', 'normal', 'light', 'detail', 'detailN']) if (m[k]) names.add(m[k] + (k === 'map' ? '|s' : ''));
  let done = 0; const total = names.size + (J.water ? 3 : 2), tick = (v) => { progress(++done / total); return v; };
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), tl = new THREE.TextureLoader(), T = {};
  const tex = async (n) => { const [f, s] = n.split('|'), t = await tl.loadAsync(base + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (s) t.colorSpace = THREE.SRGBColorSpace; T[n] = tick(t); };
  const [bin, sky, depth] = await Promise.all([fetch(base + 'scene.bin').then((r) => r.arrayBuffer()).then(tick), new HDRLoader().loadAsync(base + 'sky.hdr').then(tick), J.water ? tl.loadAsync(base + 'depth.webp').then(tick) : null, ...[...names].map(tex)]);
  if (depth) { depth.generateMipmaps = false; depth.minFilter = THREE.LinearFilter; }

  const geometry = (k) => unpack(J, bin, k);
  const material = (n, extra = {}) => { const m = J.materials[n], t = (k, s = '') => (m[k] ? T[m[k] + s] : undefined); return baked({ range: m.range || J.range, sky0: J.sky0, map: t('map', '|s'), normalMap: t('normal'), light: t('light'), detail: t('detail'), detailN: t('detailN'), rough: m.rough, metal: m.metal, vertex: m.vertex, plant: m.plant, leaf: m.leaf, cut: m.cut, gain: m.gain, emit: m.emit, ...extra }); };

  const scene = new THREE.Scene(); sky.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(sky).texture; scene.add(dome(sky));
  const sun = new THREE.DirectionalLight(new THREE.Color(...J.sun.color), J.sun.strength), dir = new THREE.Vector3(...J.sun.dir); sun.position.copy(dir).multiplyScalar(90); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -J.sun.half[0], right: J.sun.half[0], top: J.sun.half[1], bottom: -J.sun.half[1], near: 1, far: 190 }); sun.shadow.mapSize.setScalar(renderer.capabilities.maxTextureSize >= 16384 ? 8192 : 4096); sun.shadow.normalBias = .045; sun.shadow.bias = -.0006; sun.shadow.radius = 3; scene.add(sun);

  for (const k of Object.keys(J.meshes)) if (!/^p\d+_/.test(k)) { const o = new THREE.Mesh(geometry(k), material(k)); o.castShadow = o.receiveShadow = true; if (k === 'outer') o.castShadow = false; o.name = k; scene.add(o); }

  // Plants: every frame the visible ones are written into instance buffers, near and far version apart.
  const groups = [], small = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  for (const e of J.instances) {
    const all = e.lods.flat().map((x) => x[1]).join(), cut = e.lods.length > 1 ? hit(LOD, all, 14) : Infinity, n = e.m.length, mats = new Float32Array(n * 16);
    e.m.forEach((a, i) => { M.compose(P.set(a[0], a[1], a[2]), q.set(a[3], a[4], a[5], a[6]), S.setScalar(a[7])).toArray(mats, i * 16); });
    const lods = e.lods.map((parts) => parts.map(([k, mn]) => {
      const g = geometry(k), h = J.meshes[k].lo[1] + J.meshes[k].size[1], tree = /island|willow|bark|searsia|bamboo|haitang|tree_leaf/.test(mn), leaf = J.materials[mn].leaf;
      const o = new THREE.InstancedMesh(g, material(mn, { sway: leaf ? hit(SWAY, mn, 0) : 0, bend: leaf ? (tree ? .55 : /grass|weed|fern/.test(mn) ? .75 : 0) : 0, height: /grass|weed|fern/.test(mn) ? -2 : h }), n);
      g.setAttribute('iL', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage)); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.name = mn; scene.add(o); if (e.far < 100) small.push(o); return o;
    }));
    groups.push({ e, n, mats, lods, cut, far: e.far, r: e.r });
  }
  const pl = [0, 1].map(() => new THREE.Plane()), VP = new THREE.Matrix4(), key = new Float32Array(16); let force = true;
  function cull(cam) {
    VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const v = VP.elements;
    if (!force && v.every((x, i) => Math.abs(x - key[i]) < 1e-4)) return; key.set(v);
    pl[0].setComponents(v[3] + v[0], v[7] + v[4], v[11] + v[8], v[15] + v[12]).normalize(); pl[1].setComponents(v[3] - v[0], v[7] - v[4], v[11] - v[8], v[15] - v[12]).normalize(); const c = cam.position;
    for (const G of groups) {
      const cnt = G.lods.map(() => 0);
      for (let i = 0; i < G.n; i++) {
        const a = G.e.m[i], r = G.r * a[7] + .4, dx = a[0] - c.x, dz = a[2] - c.z, d = Math.hypot(dx, dz); P.set(a[0], a[1], a[2]);
        if (!force && (d > G.far || pl[0].distanceToPoint(P) < -r || pl[1].distanceToPoint(P) < -r)) continue;
        const l = force ? 0 : d > G.cut ? 1 : 0, k = cnt[l]++, s = force ? 1 : Math.min(1, (G.far - d) / (G.far * .2));
        for (const o of G.lods[l]) { const t = o.instanceMatrix.array; for (let j = 0; j < 16; j++) t[k * 16 + j] = G.mats[i * 16 + j]; if (s < 1) for (const j of [4, 5, 6]) t[k * 16 + j] *= s; o.geometry.attributes.iL.array[k] = a[8]; }
      }
      G.lods.forEach((L, l) => L.forEach((o) => { o.count = cnt[l]; o.visible = cnt[l] > 0; o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, cnt[l] * 16); o.instanceMatrix.needsUpdate = true; o.geometry.attributes.iL.needsUpdate = true; }));
    }
    force = false;
  }
  if (depth) scene.add(pool(depth, J.walk, dir, small));
  const w = J.walk, grid = new Uint16Array(bin.slice(w.off, w.off + w.nx * w.ny * 2));
  const floor = (x, z) => { const i = Math.floor((x - w.x0) / w.g), j = Math.floor((-z - w.y0) / w.g); return i < 0 || j < 0 || i >= w.nx || j >= w.ny ? -9 : grid[j * w.nx + i] / 1000 - 10; };
  return { scene, cull, floor, J };
}
