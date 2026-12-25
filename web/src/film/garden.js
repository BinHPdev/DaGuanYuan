// The whole garden as one walk. Tiles of 60 m are written by film/web/export.py, the overview by film/web/yuan_index.py.
// Tiles around the walker are loaded in full; everything else is the overview: ground mosaic, small buildings, distant trees.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { baked, dome, setHaze } from './look.js';
import { pool } from './water.js';
import { falls } from './falls.js';
import { unpack, SWAY, LOD, hit } from './scene.js';

const IN = 30, OUT = 62, STEP = 9, HALF = 58, FAR = 42, PLAIN = [[/grass/, 17]],  // metres to the plainest version; blossom changed nearer than FAR looks dark
   get = async (u, k) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r[k](); };

export async function loadGarden(base, renderer, progress, start) {
  const I = await get(base + 'index.json', 'json'), scene = new THREE.Scene(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); setHaze(I.haze);
  const images = new Map(), uploads = [];
  const image = (f, srgb, edge) => { const key = f + (srgb ? '|s' : ''); if (!images.has(key)) images.set(key, (async () => {  // decoded off the main thread
    const b = await createImageBitmap(await get(base + f, 'blob'), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(b); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    if (!edge) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.userData.key = key; await new Promise((ok) => uploads.push(() => { renderer.initTexture(t); b.close?.(); ok(); })); return t; })()); return images.get(key); };
  const flush = (n) => { while (n-- > 0 && uploads.length) uploads.shift()(); };
  const pump = setInterval(() => flush(4), 8);  // until the walk begins

  const material = async (m, dir, extra = {}) => { const at = (f) => (f.startsWith('../common/') ? f.slice(3) : dir + f), t = (k) => (m[k] ? image(at(m[k]), k === 'map', !m.plant && !k.startsWith('detail')) : undefined), [map, normalMap, light, detail, detailN] = await Promise.all(['map', 'normal', 'light', 'detail', 'detailN'].map(t));
    return baked({ range: m.range || I.range, sky0: I.sky0, map, normalMap, light, detail, detailN, rough: m.rough, metal: m.metal, vertex: m.vertex, plant: m.plant, leaf: m.leaf, cut: m.cut, gain: m.gain, emit: m.emit, ...extra }); };

  // ---------- sky, sun, overview ----------
  const sky = await new HDRLoader().loadAsync(base + 'common/sky.hdr'); sky.mapping = THREE.EquirectangularReflectionMapping; scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(sky).texture; scene.add(dome(sky, true)); progress(.08);
  const sun = new THREE.DirectionalLight(new THREE.Color(...I.sun.color), I.sun.strength), dir = new THREE.Vector3(...I.sun.dir); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -HALF, right: HALF, top: HALF, bottom: -HALF, near: 1, far: 330 }); sun.shadow.mapSize.setScalar(renderer.capabilities.maxTextureSize >= 16384 ? 8192 : 4096); Object.assign(sun.shadow, { normalBias: .05, bias: -.0006, radius: 3 }); scene.add(sun, sun.target);
  const [land, trees, depth] = await Promise.all([get(base + 'land.bin', 'arrayBuffer'), get(base + 'trees.bin', 'arrayBuffer'), new THREE.TextureLoader().loadAsync(base + 'depth.webp')]); depth.generateMipmaps = false; depth.minFilter = THREE.LinearFilter;
  const ground = await material({ map: 'land.webp', light: 'land_l.webp', rough: .95 }, ''), farMat = await material({ vertex: 1, rough: .8 }, '');
  const G = I.land, hz = new Uint16Array(land), Hz = (i, j) => hz[j * G.nx + i] / 1000 - 10, tiles = new Map();
  const attr = (g, n, alb, light) => { const f = (v) => { const a = new Uint8Array(n * 4); for (let i = 0; i < n; i++) a.set(v, i * 4); return new THREE.BufferAttribute(a, 4, true); }; g.setAttribute('aAlb', f(alb)); g.setAttribute('aLight', f(light)); };
  for (const [name, t] of Object.entries(I.tiles)) {
    const [x0, x1, y0, y1] = t.box, i0 = Math.round((x0 - G.x0) / G.g), j0 = Math.round((y0 - G.y0) / G.g), n = Math.round((x1 - x0) / G.g) + 1, p = [], uv = [], ix = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * G.g, y = y0 + j * G.g; p.push(x, Hz(i0 + i, j0 + j), -y); uv.push((x - G.x0) / ((G.nx - 1) * G.g), (y - G.y0) / ((G.ny - 1) * G.g)); if (i && j) { const a = (j - 1) * n + i - 1; ix.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); attr(g, n * n, [255, 255, 255, 0], [148, 148, 148, 0]);
    const o = new THREE.Mesh(g, ground); o.receiveShadow = true; o.name = 'land'; scene.add(o); tiles.set(name, { name, box: t.box, land: o, state: 0 });
  }
  { // country beyond, and ridges on the horizon
    const flat = await material({ vertex: 1, rough: .95 }, ''), ring = new THREE.Shape([[-3000, -3000], [3000, -3000], [3000, 3000], [-3000, 3000]].map((p) => new THREE.Vector2(...p))); ring.holes.push(new THREE.Path([[-209.5, -179.5], [-209.5, 179.5], [209.5, 179.5], [209.5, -179.5]].map((p) => new THREE.Vector2(...p))));
    const g = new THREE.ShapeGeometry(ring); g.rotateX(-Math.PI / 2); g.translate(0, .9, 0); attr(g, g.attributes.position.count, [66, 76, 40, 0], [148, 148, 148, 0]); scene.add(new THREE.Mesh(g, flat));
    const R = I.ridge, q = new THREE.BufferGeometry(), ix = []; for (let i = 1; i < R.n; i++) for (let j = 1; j < R.m; j++) { const a = (i - 1) * R.m + j - 1; ix.push(a, a + 1, a + R.m + 1, a, a + R.m + 1, a + R.m); }
    q.setAttribute('position', new THREE.Float32BufferAttribute(R.p, 3)); q.setIndex(ix); q.computeVertexNormals(); attr(q, R.n * R.m, [58, 74, 52, 0], [148, 148, 148, 0]); const o = new THREE.Mesh(q, flat); o.material.side = THREE.DoubleSide; scene.add(o);
  }
  await Promise.all([...tiles.values()].map(async (t) => { const J = await get(`${base}${t.name}/far.json`, 'json'); if (!J.meshes.far) return; const o = new THREE.Mesh(unpack(J, await get(`${base}${t.name}/far.bin`, 'arrayBuffer'), 'far'), farMat); o.castShadow = o.receiveShadow = true; o.name = 'far'; scene.add(o); t.far = o; })); progress(.2);

  // ---------- plants: one set of instance buffers for the whole garden ----------
  const groups = new Map(), small = [], plain = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), wide = new Set(I.trees.map((t) => t.p));
  const group = (p) => { if (!groups.has(p)) groups.set(p, (async () => {
    const [J, bin] = await Promise.all([get(`${base}common/${p}.json`, 'json'), get(`${base}common/${p}.bin`, 'arrayBuffer')]), all = J.lods.flat().map((x) => x[1]).join(), tree = J.far > 1000, count = tree ? (I.trees.find((t) => t.p === p)?.n || 4000) : 7000, first = hit(LOD, all, 14), cuts = J.lods.length > 2 ? [first, hit(PLAIN, all, FAR)] : J.lods.length > 1 ? [first] : [];
    const lods = await Promise.all(J.lods.map((parts) => Promise.all(parts.map(async ([k, mn]) => {
      const g = unpack(J, bin, k), h = J.meshes[k].lo[1] + J.meshes[k].size[1], big = /island|willow|bark|searsia|bamboo|haitang|xinghua|hongmei|tree_leaf/.test(mn), m = J.materials[mn], low = /grass|weed|fern/.test(mn);
      const o = new THREE.InstancedMesh(g, await material(m, 'common/', { sway: m.leaf ? hit(SWAY, mn, 0) : 0, bend: m.leaf ? (big ? .55 : low ? .75 : 0) : 0, height: low ? -2 : h }), count);
      g.setAttribute('iL', new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage)); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.count = 0; o.name = mn; scene.add(o); if (J.far < 100) small.push(o); return o; }))));
    const mirror = J.lods.length > 1 && J.far >= 100 ? lods.at(-1).map((l) => {  // what the water shows: every plant in view, in its plainest version
      const g = new THREE.BufferGeometry(); g.index = l.geometry.index; for (const [k, a] of Object.entries(l.geometry.attributes)) if (k !== 'iL') g.setAttribute(k, a); g.setAttribute('iL', new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage)); g.boundingSphere = l.geometry.boundingSphere;
      const o = new THREE.InstancedMesh(g, l.material, count); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.receiveShadow = true; o.count = 0; o.visible = false; o.name = l.name + '~'; scene.add(o); return o; }) : null;
    if (mirror) { plain.push(...mirror); small.push(...lods.flat()); }
    return { p, lods, mirror, cuts, far: J.far, r: J.r, count, lists: new Map() }; })().then((g) => { live.push(g); dirty = true; return g; })); return groups.get(p); };
  const live = []; let dirty = true, shaded = null;
  const list = (buf, off, n) => { const a = new Float32Array(buf, off, n * 9), m = new Float32Array(n * 16); for (let i = 0; i < n; i++) { const k = i * 9; M.compose(P.set(a[k], a[k + 1], a[k + 2]), q.set(a[k + 3], a[k + 4], a[k + 5], a[k + 6]), S.setScalar(a[k + 7])).toArray(m, i * 16); } return { a, m, n }; };
  await Promise.all(I.trees.map(async (t) => { (await group(t.p)).lists.set('all', list(trees, t.off, t.n)); })); progress(.4);

  const pl = [0, 1].map(() => new THREE.Plane()), VP = new THREE.Matrix4(), key = new Float32Array(16);
  /** Write the plants to draw: those in view, or with shadow = true all within reach of the sun's camera. */
  function fill(cam, shadow) {
    const c = cam.position; if (!shadow) { const v = VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; if (!dirty && v.every((x, i) => Math.abs(x - key[i]) < 1e-4)) return; key.set(v); dirty = false; pl[0].setComponents(v[3] + v[0], v[7] + v[4], v[11] + v[8], v[15] + v[12]).normalize(); pl[1].setComponents(v[3] - v[0], v[7] - v[4], v[11] - v[8], v[15] - v[12]).normalize(); }
    for (const g of live) {
      let seen = 0; const cnt = g.lods.map(() => 0), reach = shadow ? Math.min(g.far, HALF * 1.45) : g.far;
      for (const { a, m, n } of g.lists.values()) for (let i = 0; i < n; i++) {
        const k = i * 9, x = a[k], z = a[k + 2], dx = x - c.x, dz = z - c.z, r = g.r * a[k + 7] + .4, d = Math.max(0, Math.hypot(dx, dz) - (g.r > 14 ? r : 0)); if (d > reach) continue;
        if (!shadow && (pl[0].distanceToPoint(P.set(x, a[k + 1], z)) < -r || pl[1].distanceToPoint(P) < -r)) continue;
        let l = 0; while (l < g.cuts.length && d > g.cuts[l]) l++; if (shadow && l === 2) l = 1; const w = cnt[l]; if (w >= g.count) continue; cnt[l]++; const s = shadow || g.far > 1000 ? 1 : Math.min(1, (g.far - d) / (g.far * .2));
        for (const o of g.lods[l]) { const t = o.instanceMatrix.array; for (let j = 0; j < 16; j++) t[w * 16 + j] = m[i * 16 + j]; if (s < 1) for (let j = 4; j < 7; j++) t[w * 16 + j] *= s; o.geometry.attributes.iL.array[w] = a[k + 8]; }
        if (!shadow && g.mirror && seen < g.count) { for (const o of g.mirror) { const t = o.instanceMatrix.array; for (let j = 0; j < 16; j++) t[seen * 16 + j] = m[i * 16 + j]; o.geometry.attributes.iL.array[seen] = a[k + 8]; } seen++; }
      }
      const sent = (o, n) => { o.count = n; for (const [e, s] of [[o.instanceMatrix, 16], [o.geometry.attributes.iL, 1]]) { e.clearUpdateRanges(); e.addUpdateRange(0, n * s); e.needsUpdate = true; } }; if (!shadow) g.mirror?.forEach((o) => sent(o, seen));
      g.lods.forEach((L, l) => L.forEach((o) => { o.count = cnt[l]; o.visible = cnt[l] > 0; o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, cnt[l] * 16); o.instanceMatrix.needsUpdate = true; const e = o.geometry.attributes.iL; e.clearUpdateRanges(); e.addUpdateRange(0, cnt[l]); e.needsUpdate = true; }));
    }
  }
  const blind = new THREE.PerspectiveCamera(1, 1, .01, .02), tiny = new THREE.WebGLRenderTarget(1, 1);
  function shade(cam) {  // the sun's map follows the walker in steps; between them it stays still
    const c = cam.position; if (shaded && Math.hypot(c.x - shaded.x, c.z - shaded.z) < STEP && !shaded.stale) return; shaded = { x: c.x, z: c.z }; sun.target.position.set(c.x, 2, c.z); sun.position.copy(dir).multiplyScalar(160).add(sun.target.position); fill(cam, true); dirty = true;
    blind.position.set(c.x, 900, c.z); renderer.shadowMap.needsUpdate = true; const rt = renderer.getRenderTarget(), w = water.visible; water.visible = false; renderer.setRenderTarget(tiny); renderer.render(scene, blind); renderer.setRenderTarget(rt); water.visible = w;
  }

  // ---------- tiles ----------
  const paper = new THREE.Color(.04, .04, .038);  // daylight through window paper: stronger for eyes used to a room
  const inner = [], thin = [];  // from a few steps away only the upper faces of the straws are drawn
  const vertexMats = new Map(), away = (t, x, y) => Math.hypot(Math.max(t.box[0] - x, 0, x - t.box[1]), Math.max(t.box[2] - y, 0, y - t.box[3]));
  async function open(t) {
    t.state = 1; const dirn = `${t.name}/`, [J, bin] = await Promise.all([get(base + dirn + 'scene.json', 'json'), get(base + dirn + 'scene.bin', 'arrayBuffer')]), set = new THREE.Group(), own = [];
    await Promise.all(Object.entries(J.materials).filter(([k]) => J.meshes[k]).map(async ([k, m]) => { let mt; if (m.vertex) { if (!vertexMats.has(k)) vertexMats.set(k, material(m, '')); mt = await vertexMats.get(k); } else { mt = await material(m, dirn); own.push(mt); } await new Promise((ok) => uploads.push(() => {
      if (/gauze|^(室)?paper$/.test(k)) mt.emissive = paper; if (k === 'cloth') mt.side = THREE.DoubleSide;  /* the wine flag is one sheet */ const g = unpack(J, bin, k), add = (g) => { const o = new THREE.Mesh(g, mt); o.receiveShadow = true; o.castShadow = k[0] !== '室'; if (!o.castShadow) inner.push(o); o.name = k; set.add(o); return o; }, B = J.meshes[k].parts;
      if (!B) add(g); else for (const [at, n, x, y, z, r, few] of B) { const h = new THREE.BufferGeometry(); for (const [a, v] of Object.entries(g.attributes)) h.setAttribute(a, v); h.setIndex(g.index); h.setDrawRange(at, n); h.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r); const o = add(h); if (few) thin.push({ o, n, few }); }  // blocks share one set of buffers
      ok(); })); }));
    for (const e of J.instances) if (!wide.has(e.p)) (await group(e.p)).lists.set(t.name, list(bin, ...e.m));
    const T = I.tiles[t.name].turf; if (T?.length) { const b = await get(base + dirn + 'turf.bin', 'arrayBuffer'); for (const e of T) (await group(e.p)).lists.set(t.name + '~', list(b, e.off, e.n)); }
    const w = J.walk; t.walk = w; t.grid = new Uint16Array(bin.slice(w.off, w.off + w.nx * w.ny * 2)); t.set = set; t.own = own; scene.add(set); t.land.visible = false; if (t.far) t.far.visible = false; t.state = 2; dirty = true; if (shaded) shaded.stale = true;
  }
  function close(t) {
    for (let i = thin.length; i--;) if (thin[i].o.parent === t.set) thin.splice(i, 1); for (let i = inner.length; i--;) if (inner[i].parent === t.set) inner.splice(i, 1); scene.remove(t.set); t.set.traverse((o) => o.geometry?.dispose()); for (const m of t.own) { for (const x of [m.map, m.normalMap, m.userData.light]) if (x) { x.dispose(); images.delete(x.userData.key); } m.dispose(); } for (const g of live) { g.lists.delete(t.name); g.lists.delete(t.name + '~'); } t.set = t.grid = null; t.land.visible = true; if (t.far) t.far.visible = true; t.state = 0; dirty = true; if (shaded) shaded.stale = true;
  }
  /** Keep the tiles around (x, z) loaded. Resolves when those now asked for are in. A journey (go = true) keeps its goal loaded until the walker is there. */
  let goal = null; const around = (x, z, go) => { if (go) goal = [x, z]; else if (goal && Math.hypot(x - goal[0], z - goal[1]) < 8) goal = null; const y = -z, wait = []; for (const t of tiles.values()) { const d = away(t, x, y); if (t.state === 0 && d < IN) t.job = open(t); if (t.state === 1 && d < IN) wait.push(t.job); if (t.state === 2 && d > OUT && !(goal && away(t, goal[0], -goal[1]) < OUT)) close(t); } return Promise.all(wait); };
  const wet = []; for (let j = 0; j < G.ny; j += 4) for (let i = 0; i < G.nx; i += 4) if (Hz(i, j) < -.1) wet.push(new THREE.Vector3(G.x0 + i * G.g, 0, -(G.y0 + j * G.g)));
  const water = pool(depth, I.depth, dir, small, [424, 364], [1024, 576], plain); scene.add(water); if (I.falls?.length) scene.add(falls(I.falls, I.sky0));
  const floor = (x, z) => { const y = -z; for (const t of tiles.values()) { const [a, b, c, d] = t.box; if (x < a || x >= b || y < c || y >= d) continue; if (t.state !== 2) return -9; const w = t.walk, i = Math.floor((x - w.x0) / w.g), j = Math.floor((y - w.y0) / w.g); return i < 0 || j < 0 || i >= w.nx || j >= w.ny ? -9 : t.grid[j * w.nx + i] / 1000 - 10; } return -9; };
  let n = 0; const total = [...tiles.values()].filter((t) => away(t, start[0], -start[1]) < IN).length, watch = setInterval(() => { n = [...tiles.values()].filter((t) => t.state === 2).length; progress(.4 + .6 * n / total); }, 200); await around(start[0], start[1]); clearInterval(watch); clearInterval(pump);
  return { scene, paper, floor, around, J: { ...I, at: [0, 0], links: [], start }, rooms: I.rooms || [], tiles, cull(cam) { const c = cam.position; water.still = c.z > 147 || !wet.some((p) => (c.y > 4 || Math.hypot(p.x - c.x, p.z - c.z) < 60) && pl[0].distanceToPoint(p) > -8 && pl[1].distanceToPoint(p) > -8) || I.courts.some((k) => { const s = Math.sin(k.rot), o = Math.cos(k.rot), dx = c.x - k.at[0], dy = k.at[1] - c.z, u = dx * o + dy * s, v = dy * o - dx * s; return Math.abs(u) < k.box[0] && v > -k.box[1] && v < k.box[2]; }); for (const { o, n, few } of thin) { const b = o.geometry.boundingSphere; o.geometry.drawRange.count = b.center.distanceTo(c) - b.radius > 5 ? few : n; } for (const o of inner) { const b = o.geometry.boundingSphere; o.visible = b.center.distanceTo(c) - b.radius < 26; }  // furniture is drawn only near the house
    flush(1); shade(cam); fill(cam, false); } };
}
