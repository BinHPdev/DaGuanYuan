// Builds every scenic spot of 大观园 from layout.json using the procedural kit.
// Returns the scene group plus side-channel requests for flora, AI props, colliders and labels.
import * as THREE from 'three';
import L from './layout.json';
import * as A from './arch.js';
import { MAT } from './arch.js';
import { heightAt, addFlat, GROUND } from './terrain.js';
import * as T from './textures.js';
import { furnish } from './interiors.js';
import { taihuRock, rockMaterial, rockVariants, massifGeometry, mirrorStoneGeometry } from './rocks.js';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stoneArchBridge, masonry, oldWoodMat } from './details.js';

export const flora = [];   // {type, x, z, n, r} or {type, pts:[[x,z]...]}
export const props = [];   // {model, x, y, z, rot, height}
export const labels = [];
export const animatedTextures = []; // [texture, speed] scrolled each frame by main.js  // {place, pos: Vector3}
const colliderOwners = []; // objects whose userData marks collision geometry
const lateFlora = [];      // flora requests appended after all places (keeps the seeded scatter elsewhere stable)

const P = Object.fromEntries(L.places.map((p) => [p.id, p]));

// Register terrain flattening for every footprint BEFORE the terrain mesh is built.
const FOOT = {
  zhengmen: [14, 8], xiaoxiang: null, daoxiang: null, hengwu: null, yihong: null, qiushuang: null, liaofeng: null,
  zhengdian: [40, 30], paifang: [10, 5], longcui: [12, 12], tubi: [10, 8], luxue: [10, 7], houmen: [5, 4], huajing: [0, 0], jiayin: null,
};
const levels = {};
export function registerFlats() {
  for (const p of L.places) {
    let f = FOOT[p.id];
    if (f === undefined) continue;
    if (f === null) f = [p.w / 2 + 2, p.d / 2 + 2];
    if (!f[0]) continue;
    levels[p.id] = addFlat(p.x, p.z, f[0], f[1], -p.rot);
  }
  levels.zhengdian = addFlat(P.zhengdian.x, P.zhengdian.z, 40, 30, 0, GROUND + 0.6);
}

// Helpers -------------------------------------------------------------------
// Bamboo as it really weathers: culms go from grey-green to straw and then grey-brown, with darker
// nodes every 30–40 cm. MAT.bamboo (a flat #8a9a50) read as fluorescent plastic, so the bamboo
// structures built here use these instead.
function bambooTexture(base, node, rings = 4) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 90; i++) { // fibres along the culm
    const v = Math.random();
    x.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.04 + Math.random() * 0.08})` : `rgba(255,250,230,${0.03 + Math.random() * 0.06})`;
    x.fillRect(Math.random() * 64, 0, 1 + Math.random() * 2, 256);
  }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(40,30,20,${0.05 + Math.random() * 0.12})`; x.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 6, 3 + Math.random() * 18); } // weather spots
  for (let k = 0; k < rings; k++) { // nodes
    const y = (k + 0.5) * (256 / rings) + (Math.random() - 0.5) * 8;
    x.fillStyle = node; x.fillRect(0, y - 2, 64, 4);
    x.fillStyle = 'rgba(255,245,215,0.18)'; x.fillRect(0, y + 2, 64, 2);
    x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, y - 7, 64, 5);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
const BAMBOO = {
  dry: new THREE.MeshStandardMaterial({ map: bambooTexture('#86704a', '#4e3e26'), roughness: 0.75 }),      // 枯竹: 藕香榭竹桥, 凹晶馆竹栏
  live: new THREE.MeshStandardMaterial({ map: bambooTexture('#7d8255', '#585a36'), roughness: 0.65 }),     // cut green culms gone olive: 花障, 架
  fence: new THREE.MeshStandardMaterial({ map: bambooTexture('#8c7d58', '#5f5236', 6), roughness: 0.8 }),  // weathered 篱
};
function place(obj, x, z, rot = 0, y) {
  obj.position.set(x, y ?? heightAt(x, z), z);
  obj.rotation.y = rot;
  return obj;
}
// local (x,z) of a group at (ox,oz,rot) -> world
function toWorld(p, lx, lz) {
  const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
  return [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
}
function addFlora(p, type, lx, lz, n, r) { const [x, z] = toWorld(p, lx, lz); flora.push({ type, x, z, n, r }); }
function addProp(p, model, lx, lz, height, rot = 0, y) {
  const [x, z] = toWorld(p, lx, lz);
  props.push({ model, x, z, y: y ?? heightAt(x, z), rot: (p.rot || 0) + rot, height, place: p.id });
}
function label(p, top) { labels.push({ place: p, pos: new THREE.Vector3(p.x, (levels[p.id] ?? heightAt(p.x, p.z)) + top, p.z) }); }
function collide(obj) { colliderOwners.push(obj); return obj; }

// White stone tablet with an inscription (镜面白石 / 石碣).
function inscription(text, w = 2.2) {
  const t = T.plaqueTexture(text, { bg: '#e9e6dc', fg: '#3a3a3a' });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / t.userData.aspect), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 })); // lit like the stone it is set into (no self-glow)
  m.userData.keepSeparate = true;
  return m;
}

// Wine flag (酒幌) on a bamboo pole.
function wineFlag(text) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 8, 6), BAMBOO.dry);
  pole.position.y = 4; pole.rotation.z = 0.12; g.add(pole);
  const c = document.createElement('canvas'); c.width = 128; c.height = 360;
  const x = c.getContext('2d');
  x.fillStyle = '#e8dcc0'; x.fillRect(0, 0, 128, 360);
  x.fillStyle = '#2a4a8a'; x.fillRect(0, 0, 128, 18); x.fillRect(0, 342, 128, 18);
  x.fillStyle = '#20202a'; x.font = 'bold 72px "Kaiti SC","STKaiti",serif'; x.textAlign = 'center';
  [...text].forEach((ch, i) => x.fillText(ch, 64, 90 + i * 80));
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.5), new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide }));
  flag.position.set(0.9, 6.3, 0); flag.userData.keepSeparate = true; g.add(flag);
  return g;
}

// Builders per place -----------------------------------------------------------
const B = {};

B.zhengmen = (p, g) => {
  // 正门五间，上面筒瓦泥鳅脊（卷棚），门栏窗槅皆是细雕新鲜花样，并无朱粉涂饰，一色水磨群墙，下面白石台矶，凿成西番草花样。
  const gate = A.hall({ w: 17, d: 6.5, h: 4.2, bays: 5, roofType: 'juanpeng', roofH: 2.3, colMat: MAT.columnPlain, beamMat: MAT.beamPlain,
    latticeMat: MAT.latticePlain, doorMat: MAT.doorPlain, hangMat: MAT.hangLatticePlain, sillMat: MAT.brick, unpainted: true, openCenter: true,
    lanterns: false, platMat: MAT.marble, platform: 0.9, plaque: p.plaque, frontOpen: false, backWall: false, sideWalls: true });
  g.add(gate);
  // 西番草 carving band on the white-stone base
  const band = new THREE.Mesh(new THREE.BoxGeometry(18.3, 0.28, 7.8), new THREE.MeshStandardMaterial({ map: T.xifancaoTexture(), color: '#d6d0c0', roughness: 0.85 }));
  band.position.y = 0.55; g.add(band);
  addProp(p, 'shishi', -5, 6.2, 2.4, 0);
  addProp(p, 'shishi', 5, 6.2, 2.4, 0);
  label(p, 12);
};

B.houmen = (p, g) => { g.add(A.gateHouse({ w: 4, d: 3, plaque: '' })); label(p, 7); };

// Engraved inscription on stone: dark-filled characters cut into the face (transparent canvas).
function carvedText(text, w = 2.6, fill = '#26302a') {
  const chars = [...text], cw = 170, H = 200;
  const c = document.createElement('canvas'); c.width = cw * chars.length + 40; c.height = H;
  const x = c.getContext('2d');
  x.font = '600 150px "Kaiti SC","STKaiti","KaiTi",serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  chars.forEach((ch, i) => {
    const cx = c.width - 20 - cw * (i + 0.5); // 右起横书
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillText(ch, cx + 3, H / 2 + 4); // cut edge catching light
    x.fillStyle = fill; x.fillText(ch, cx, H / 2);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * H / c.width),
    new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.25, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.userData.keepSeparate = true;
  return m;
}

// Instanced stones for a rockery: collect [variantIndex, matrix] then emit one InstancedMesh per variant.
function rockery(variants) {
  const buckets = variants.map(() => []);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const H = variants.map((g) => { g.computeBoundingBox(); return g.boundingBox.max.y; });
  return {
    height: (vi) => H[vi],
    add(vi, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) { E.set(rx, ry, rz); Q.setFromEuler(E); buckets[vi].push(M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)).clone()); },
    addQ(vi, x, y, z, q, sx, sy, sz) { buckets[vi].push(M.compose(P.set(x, y, z), q, S.set(sx, sy, sz)).clone()); },
    build(mat) {
      const grp = new THREE.Group();
      variants.forEach((geo, vi) => {
        if (!buckets[vi].length) return;
        const im = new THREE.InstancedMesh(geo, mat, buckets[vi].length);
        buckets[vi].forEach((m, i) => im.setMatrixAt(i, m));
        im.computeBoundingSphere(); im.userData.keepSeparate = true; im.userData.shadow = true;
        grp.add(im);
      });
      return grp;
    },
  };
}

// ---- 叠山 helpers (翠嶂) ------------------------------------------------------------------
// Highest surface point of an SDF column (massif-local), or null.
function sdfTop(sdf, x, z, y0, y1 = -0.5) {
  for (let y = y0; y > y1; y -= 0.12) if (sdf(x, y, z) < 0) return y;
  return null;
}
function sdfGrad(sdf, x, y, z, e = 0.05) {
  const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}
// Small ivy-like leaf (alpha card).
let _leafTex = null;
function vineLeafTexture() {
  if (_leafTex) return _leafTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.translate(32, 60);
  x.fillStyle = '#fff';
  x.beginPath(); x.moveTo(0, 0);
  x.bezierCurveTo(-30, -14, -26, -46, -4, -56); x.lineTo(0, -60); x.lineTo(4, -56);
  x.bezierCurveTo(26, -46, 30, -14, 0, 0); x.fill();
  x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -2); x.lineTo(0, -52); x.stroke();
  _leafTex = new THREE.CanvasTexture(c); _leafTex.colorSpace = THREE.SRGBColorSpace;
  return _leafTex;
}
// 藤萝: thin woody stems that creep over the stone surface (projected onto the SDF each step) and
// hang over ledges, with small leaves turned out from the rock. Returns a Group in massif-local space.
function crawlVines(sdf, starts, rnd) {
  const stems = [], leaves = [];
  for (const [sx, sz, len] of starts) {
    const y0 = sdfTop(sdf, sx, sz, 12);
    if (y0 === null) continue;
    let p = [sx, y0 + 0.02, sz], wander = (rnd() - 0.5) * 2;
    const pts = [new THREE.Vector3(...p)];
    let L = 0;
    while (L < len && p[1] > 0.15) {
      wander += (rnd() - 0.5) * 0.9; wander = Math.max(-1.6, Math.min(1.6, wander));
      const q = [p[0] + Math.sin(wander) * 0.09, p[1] - 0.11, p[2] + Math.cos(wander) * 0.03 + 0.02];
      for (let it = 0; it < 3; it++) { const d = sdf(...q), g = sdfGrad(sdf, ...q); for (let k = 0; k < 3; k++) q[k] -= g[k] * (d - 0.025); }
      if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) > 0.6) break;
      L += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      p = q; pts.push(new THREE.Vector3(...p));
      // leaves: in tufts, more near the top of the run
      if (rnd() < 0.85 - (L / len) * 0.35) {
        const g = sdfGrad(sdf, ...p), n = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) leaves.push([p[0] + g[0] * 0.04 + (rnd() - 0.5) * 0.16, p[1] + (rnd() - 0.5) * 0.12, p[2] + g[2] * 0.04 + (rnd() - 0.5) * 0.16, g, 0.08 + rnd() * 0.09]);
      }
    }
    if (pts.length < 4) continue;
    stems.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.011 + rnd() * 0.008, 3, false));
  }
  const grp = new THREE.Group();
  if (stems.length) {
    const sm = new THREE.Mesh(mergeGeometries(stems), new THREE.MeshStandardMaterial({ color: '#2c2619', roughness: 0.95 }));
    sm.userData.keepSeparate = true; grp.add(sm);
  }
  if (leaves.length) {
    const lg = new THREE.PlaneGeometry(1, 1); lg.translate(0, 0.5, 0);
    const im = new THREE.InstancedMesh(lg, new THREE.MeshStandardMaterial({ map: vineLeafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 }), leaves.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), col = new THREE.Color();
    leaves.forEach(([x, y, z, g, s], i) => {
      N.set(g[0] + (rnd() - 0.5) * 0.6, g[1] + 0.3 + (rnd() - 0.5) * 0.6, g[2] + (rnd() - 0.5) * 0.6).normalize();
      Q.setFromUnitVectors(Z, N); Q2.setFromAxisAngle(Z, (rnd() - 0.5) * 2.4 + Math.PI); Q.multiply(Q2);
      im.setMatrixAt(i, M.compose(P.set(x, y, z), Q, S.set(s, s * 1.1, s)));
      const v = rnd();
      im.setColorAt(i, col.setRGB(0.065 + 0.045 * v, 0.1 + 0.05 * v, 0.035 + 0.015 * v).multiplyScalar(v < 0.08 ? 0.65 : 1)); // linear: dark ivy greens // dark, low-sat ivy greens; a few older, darker
    });
    im.computeBoundingSphere(); im.userData.keepSeparate = true; grp.add(im);
  }
  return grp;
}
// 书带草 (Ophiopogon) tufts: arching dark strap leaves, instanced.
let _tuftGeo = null;
function tuftGeometry() {
  if (_tuftGeo) return _tuftGeo;
  const parts = [], rnd = (() => { let s = 99; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  for (let b = 0; b < 11; b++) {
    const a = rnd() * Math.PI * 2, lean = 0.5 + rnd() * 0.7, h = 0.22 + rnd() * 0.18, w = 0.012;
    const pos = [], col = [], idx = [];
    const SEG = 4;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, out = Math.sin(t * lean * 1.4) * h * 0.9, y = h * Math.sin(t * Math.PI * 0.5) * (1 - 0.35 * t * lean);
      const cx = Math.cos(a) * out, cz = Math.sin(a) * out, px = -Math.sin(a) * w * (1 - t * 0.8), pz = Math.cos(a) * w * (1 - t * 0.8);
      pos.push(cx - px, y, cz - pz, cx + px, y, cz + pz);
      const sh = 0.55 + 0.45 * t;
      for (let k = 0; k < 2; k++) col.push(0.14 * sh, 0.2 * sh, 0.1 * sh);
      if (i) { const q = (i - 1) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    g.computeVertexNormals();
    parts.push(g);
  }
  _tuftGeo = mergeGeometries(parts);
  return _tuftGeo;
}

B.cuizhang = (p, g) => {
  // 第十七回：遂命開門，只見迎面一帶翠嶂擋在前面……往前一望，見白石峻嶒，或如鬼怪，或如猛獸，縱橫拱立，
  // 上面苔蘚成斑，藤蘿掩映，其中微露羊腸小徑……逶迤進入山口。抬頭忽見山上有鏡面白石一塊，正是迎面留題處。
  // 一带 = one continuous screen: three long, interlocking rock masses (west, east, and a back one the
  // 羊肠小径 tunnels through), sunk into the ground, with a few 太湖立峰 set on and before them,
  // rubble and 书带草 at the foot, creepers over the faces, and the 镜面白石 on the slope by the path.
  let sd = 4711; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const gy = (lx, lz) => { const [x, z] = toWorld(p, lx, lz); return heightAt(x, z) - (levels.cuizhang ?? heightAt(p.x, p.z)); };
  // path centreline in local coords (layout path: (0,146)→(0,132)→(-8,118)→(-4,104))
  const PATH = [[0, 22], [0, 8], [-8, -6], [-4, -20]];
  const pathD = (x, z) => { let d = Infinity; for (let i = 0; i < PATH.length - 1; i++) { const [ax, az] = PATH[i], [bx, bz] = PATH[i + 1], dx = bx - ax, dz = bz - az; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz)); } return d; };
  const pathX = (lz) => (lz >= 8 ? 0 : lz <= -6 ? -8 : ((lz - 8) / 14) * 8);
  const clear = (lx, lz, rad) => pathD(lx, lz) > 1.4 + rad;
  const mat = rockMaterial();
  const NS = new ImprovedNoise();
  const masses = [];
  // [centre x, centre z, yaw, len, height, depth, seed, tunnel over the path?]
  for (const [cx, cz, ry, len, height, depth, seed, tunnel] of [
    [-10.8, 0.2, 0.06, 12.5, 7.2, 7.0, 31, false],   // west: highest, the skyline seen from the gate
    [6.2, 0.9, -0.05, 15.0, 6.2, 6.5, 57, false],    // east
    [-5.2, -6.6, 0.12, 10.0, 5.4, 5.2, 83, true],    // back: the path threads a cave under it
  ]) {
    const c = Math.cos(ry), s = Math.sin(ry), baseY = gy(cx, cz) - 0.25;
    // corridor for the 小径 in this mass's frame: an open cleft, or an arched cave 2.6–3 m high
    const carve = (x, y, z) => {
      const px = cx + x * c + z * s, pz = cz - x * s + z * c;
      // a rough V-cleft: wider toward the top, its walls broken by two scales of noise
      const hw = 1.35 + 0.35 * NS.noise(px * 0.4, pz * 0.4, seed) + 0.3 * NS.noise(px * 1.3, y * 1.1, pz * 1.3) + (tunnel ? 0 : 0.16 * Math.max(0, y - 1.5));
      const dd = pathD(px, pz) - hw;
      if (!tunnel) return dd;
      const ceil = 2.9 - 1.1 * Math.min(1, Math.max(0, pathD(px, pz) / hw)) ** 2 + 0.3 * NS.noise(px * 0.8, pz * 0.8, 3.3);
      return Math.max(dd, y - ceil);
    };
    const { geometry, sdf } = massifGeometry({ seed, len, height, depth, step: 0.19, caves: tunnel ? 1 : 2, carve });
    const m = new THREE.Mesh(geometry, mat);
    m.position.set(cx, baseY, cz); m.rotation.y = ry;
    m.castShadow = m.receiveShadow = true; m.userData.shadow = true; m.userData.keepSeparate = true;
    g.add(m);
    masses.push({ m, sdf, cx, cz, ry, c, s, len, depth, height, baseY });
    // creepers: start along the upper front (+z, toward the gate) and some on the back
    const starts = [];
    for (let i = 0; i < Math.round(len * 1.6); i++) {
      const x = (r() - 0.5) * (len - 1.5), z = (r() < 0.75 ? 1 : -1) * depth * (0.1 + r() * 0.25);
      const [wx, wz] = [cx + x * c + z * s, cz - x * s + z * c];
      if (Math.hypot(wx - 3.6, wz - 6.2) < 3) continue; // keep the 留题 face clear
      starts.push([x, z, 1.2 + r() * 3.2]);
    }
    const vg = crawlVines(sdf, starts, r); vg.position.copy(m.position); vg.rotation.y = ry; g.add(vg); // sibling, not child: batch() clones kept meshes recursively
  }
  // surface height of the screen at a local point (or the ground)
  const screenTop = (lx, lz) => {
    let best = null;
    for (const M of masses) {
      const dx = lx - M.cx, dz = lz - M.cz, x = dx * M.c - dz * M.s, z = dx * M.s + dz * M.c;
      if (Math.abs(x) > M.len / 2 + 1 || Math.abs(z) > M.depth / 2 + 1) continue;
      const y = sdfTop(M.sdf, x, z, M.height * 1.2 + 0.4);
      if (y !== null) best = Math.max(best ?? -1e9, M.baseY + y);
    }
    return best;
  };
  // 太湖立峰: eight variants (different seeds), half as many peaks as before, each scaled differently
  const taihu = rockVariants(8, 'taihu', 40), huang = rockVariants(2, 'huang', 30), small = [...rockVariants(4, 'huang', 26), ...rockVariants(2, 'taihu', 26)];
  const vars = [...taihu, ...huang, ...small], TH = [0, 1, 2, 3, 4, 5, 6, 7], HU = [8, 9], SM = [10, 11, 12, 13, 14, 15];
  const R = rockery(vars);
  // [x, z, scale, height mult, variant, on the screen?]
  for (const [lx, lz, sc, tall, vi, onTop] of [
    [-14.2, 3.2, 1.3, 1.6, 0, false], [-6.9, 3.4, 1.05, 1.75, 3, false], [1.6, 3.9, 1.15, 1.4, 5, false], [11.6, 3.3, 1.1, 1.6, 6, false],
    [-11.5, -0.8, 1.0, 1.25, 1, true], [8.0, 0.0, 0.95, 1.2, 7, true],
  ]) {
    if (!clear(lx, lz, sc * 0.8)) continue;
    const y = onTop ? (screenTop(lx, lz) ?? gy(lx, lz)) - 0.45 : gy(lx, lz) - 0.35;
    R.add(TH[vi], lx, y, lz, sc * (0.85 + r() * 0.3), sc * tall, sc * (0.7 + r() * 0.3), r() * 6.283, (r() - 0.5) * 0.18, (r() - 0.5) * 0.18);
  }
  // half-buried blocks bridging the joints between the masses and wedging the peaks
  for (const [lx, lz, s] of [[-3.0, 3.6, 1.3], [-2.4, -2.6, 1.1], [-8.3, -3.6, 1.2], [0.9, -3.2, 1.0], [-15.8, 1.0, 1.4], [13.8, 1.8, 1.3], [-13.0, 3.9, 0.9], [10.6, 4.0, 0.9]]) {
    if (!clear(lx, lz, s * 0.7)) continue;
    const vi = r() < 0.5 ? HU[Math.floor(r() * 2)] : TH[Math.floor(r() * 8)];
    R.add(vi, lx, gy(lx, lz) - s * 0.35, lz, s * (1.1 + r() * 0.4), s * (0.6 + r() * 0.3), s * (0.8 + r() * 0.3), r() * 6.28, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3);
  }
  // rubble at the foot of the screen, front and back, and along the 小径
  for (let i = 0; i < 46; i++) {
    const front = r() < 0.65, lx = (r() - 0.5) * 32, lz = front ? 3.2 + r() * 2.2 : -4.5 - r() * 2.0 - (lx < -1 && lx > -11 ? 3.5 : 0);
    if (!clear(lx, lz, 0.3)) continue;
    const s = 0.22 + r() * r() * 0.6;
    R.add(SM[Math.floor(r() * 6)], lx, gy(lx, lz) - s * 0.3, lz, s * (0.9 + r() * 0.5), s * (0.5 + r() * 0.4), s * (0.9 + r() * 0.5), r() * 6.28, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4);
  }
  for (let i = 0; i < 18; i++) {
    const lz = -12 + r() * 30, side = r() < 0.5 ? -1 : 1, lx = pathX(lz) + side * (1.55 + r() * 0.8);
    if (!clear(lx, lz, 0.05)) continue;
    const s = 0.18 + r() * 0.3;
    R.add(SM[Math.floor(r() * 6)], lx, gy(lx, lz) - s * 0.25, lz, s, s * 0.6, s, r() * 6.28);
  }
  // 镜面白石 on the slope right of the path, its dressed face turned to the gate
  {
    const geo = mirrorStoneGeometry(13, 3.9, 3.7, 1.9);
    const m = new THREE.Mesh(geo, mat);
    const lx = 3.6, lz = 6.2;
    m.position.set(lx, gy(lx, lz) - 0.4, lz); m.rotation.set(-0.05, -0.28, 0.02);
    const ins = carvedText(p.plaque, 2.4); ins.position.set(0, 3.7 * 0.52, geo.userData.faceZ + 0.012); m.add(ins);
    g.add(m);
    for (const [dx, dz, s] of [[-2.0, 0.3, 0.75], [1.9, 0.5, 0.6], [0.4, -1.0, 0.9], [-0.7, 1.1, 0.45]]) {
      const x = lx + dx, z = lz + dz; if (!clear(x, z, s * 0.5)) continue;
      R.add(HU[Math.floor(r() * 2)], x, gy(x, z) - s * 0.3, z, s, s * 0.7, s, r() * 6.28, (r() - 0.5) * 0.3, 0);
    }
  }
  g.add(R.build(mat));
  // 书带草 where stone meets soil: front and back foot of the screen, around the boulders, by the path
  {
    const pts = [];
    for (const M of masses) for (let i = 0; i < M.len * 9; i++) {
      const x = (r() - 0.5) * (M.len + 1);
      for (const sideZ of [1, -1]) {
        if (sideZ < 0 && r() < 0.5) continue;
        // walk in from outside until the stone is close, at knee height
        let z = sideZ * (M.depth / 2 + 1.2), hit = false;
        for (; Math.abs(z) > 0.2; z -= sideZ * 0.15) if (M.sdf(x, 0.3 - M.baseY + gy(M.cx, M.cz), z) < 0.25) { hit = true; break; }
        if (!hit) continue;
        const zz = z + sideZ * (0.1 + r() * 0.7);
        const lx = M.cx + x * M.c + zz * M.s, lz = M.cz - x * M.s + zz * M.c;
        if (!clear(lx, lz, -0.6)) continue;
        pts.push([lx, lz]);
      }
    }
    for (let i = 0; i < 60; i++) { const lz = -10 + r() * 30, lx = pathX(lz) + (r() < 0.5 ? -1 : 1) * (1.45 + r() * 1.2); if (clear(lx, lz, -0.3)) pts.push([lx, lz]); }
    const im = new THREE.InstancedMesh(tuftGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), pts.length);
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
    pts.forEach(([lx, lz], i) => { const s = 0.7 + r() * 0.9; E.set(0, r() * 6.28, 0); Q.setFromEuler(E); im.setMatrixAt(i, M4.compose(P.set(lx, gy(lx, lz) - 0.03, lz), Q, S.set(s, s * (0.8 + r() * 0.5), s))); });
    im.computeBoundingSphere(); im.userData.keepSeparate = true;
    g.add(im);
  }
  // ground-level undergrowth at the foot of the screen
  // (queued after every other request so the seeded flora layout elsewhere in the garden is unchanged)
  for (const [lx, lz] of [[-12, 5], [8, 5.2], [12.5, 4.6], [-10, -5.5], [6, -4.5]]) { const [x, z] = toWorld(p, lx, lz); lateFlora.push({ type: 'vines', x, z, n: 4, r: 1.8 }); }
  label(p, 12);
};

B.qinfangting = (p, g) => {
  // 俯而视之，则清溪泻雪，石磴穿云，白石为栏，环抱池沿，石桥三港，兽面衔吐。桥上有亭。
  // Three arched water passages (三港) through a white-stone bridge running N–S over the E–W stream.
  const deckY = 1.7, len = 26, w = 6;
  const s2 = new THREE.Shape();
  s2.moveTo(-len / 2, -1.8); s2.lineTo(len / 2, -1.8); s2.lineTo(len / 2, deckY); s2.lineTo(-len / 2, deckY); s2.closePath();
  for (const zc of [-7, 0, 7]) {
    const r = zc === 0 ? 2.6 : 2.1, h = new THREE.Path();
    h.moveTo(zc - r, -1.7); h.lineTo(zc - r, -0.6); h.absarc(zc, -0.6, r, Math.PI, 0, true); h.lineTo(zc + r, -1.7); h.closePath();
    s2.holes.push(h);
  }
  const bgeo = new THREE.ExtrudeGeometry(s2, { depth: w, bevelEnabled: false, curveSegments: 20 });
  bgeo.translate(0, 0, -w / 2); bgeo.rotateY(Math.PI / 2);
  g.add(new THREE.Mesh(bgeo, MAT.marble));
  // 兽面衔吐: a beast mask carved in low relief on each arch's keystone, both faces — the stone itself,
  // weathered darker, with a dark open mouth (the earlier free-standing heads on white spout columns read
  // as lamp posts from the path, so they are gone)
  { const K = masonry();
    for (const zc of [-7, 0, 7]) for (const sx of [-1, 1]) {
      const crown = -0.6 + (zc === 0 ? 2.6 : 2.1), x = sx * (w / 2 + 0.05);
      K.block(x, crown + 0.32, zc, 0.12, 0.72, 0.62, 0, 0, 0, 0.62);              // keystone face
      K.block(x + sx * 0.06, crown + 0.42, zc, 0.08, 0.34, 0.44, 0, 0, 0, 0.55);  // brow / snout
      for (const dz of [-0.17, 0.17]) K.block(x + sx * 0.08, crown + 0.6, zc + dz, 0.07, 0.1, 0.1, 0, 0, 0, 0.5); // eyes
    }
    g.add(K.build());
    for (const zc of [-7, 0, 7]) for (const sx of [-1, 1]) {
      const crown = -0.6 + (zc === 0 ? 2.6 : 2.1);
      const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.12), MAT.dark);
      mouth.position.set(sx * (w / 2 + 0.115), crown + 0.2, zc); mouth.rotation.y = sx * Math.PI / 2; g.add(mouth);
    } }
  // 石磴: stone steps down at both ends
  for (const sz of [-1, 1]) for (let k = 0; k < 4; k++) {
    const st = new THREE.Mesh(new THREE.BoxGeometry(w, deckY - k * 0.4, 0.5), MAT.marble);
    st.position.set(0, (deckY - k * 0.4) / 2 + 0.0, sz * (len / 2 + 0.25 + k * 0.5)); g.add(st);
  }
  for (const sx of [-1, 1]) {
    const b = A.balustrade([[sx * (w / 2 - 0.2), -len / 2], [sx * (w / 2 - 0.2), len / 2]]);
    b.position.y = deckY; g.add(b);
  }
  const pav = A.pavilion({ n: 4, r: 2.9, h: 3.4, platform: 0.3, plaque: p.plaque });
  pav.position.y = deckY; g.add(pav);
  // 第四十回：说笑之间，已来至沁芳亭子上……贾母倚柱坐下，命刘姥姥也坐在旁边
  addProp(p, 'jiamu', -1.55, 1.75, 1.25, 0.5, deckY + 0.3);
  addProp(p, 'liulaolao', 0.2, 2.05, 1.2, -0.3, deckY + 0.3);
  A.addCouplet(pav, p.couplet, { y: 0.3, h: 3.4, x: 2.05, z: 2.05 + 0.2 });
  label(p, 13);
};

B.xiaoxiang = (p, g, lv) => {
  const { w, d } = p;
  collide(g.add(A.enclosure(w, d, { h: 3.2, gateW: 3.4 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3.4, d: 2.4, plaque: '瀟湘館', colMat: MAT.columnGreen });
  gh.position.z = d / 2; g.add(gh);
  // 一明两暗 small three-bay hall
  const main = A.hall({ w: 10, d: 6, h: 3.3, bays: 3, roofType: 'juanpeng', colMat: MAT.columnGreen, latticeMat: MAT.latticeGreen, plaque: p.plaque, couplet: p.couplet,
    hangMat: MAT.hangLatticeGreen, sillMat: MAT.wall, paint: 'su', lattice: 'binglie', tone: 'green' });
  furnish('xiaoxiang', main, { w: 10, d: 6, h: 3.3, platform: 0.6 });
  // 第十七回贾政：'若能月夜坐此窗下读书，不枉虚生一世' — 黛玉 reads by the window
  addProp(p, 'daiyu_read', 0.7, -3.6, 1.3, 0.2, (levels.xiaoxiang ?? heightAt(p.x, p.z)) + 0.6);
  main.position.z = -3; g.add(collide(main));
  // 曲折游廊 from gate to hall
  g.add(A.corridor([[-1.5, d / 2 - 2], [-6, 9], [-6, 3], [-4, 1.2]], { colMat: MAT.columnGreen }));
  // 后院: two little 退步 rooms, pear + banana
  const back = A.hall({ w: 6, d: 4, h: 2.8, bays: 2, roofType: 'yingshan', colMat: MAT.columnGreen, latticeMat: MAT.latticeGreen, platform: 0.4,
    plaque: '梨花春雨', lanterns: false, hangMat: MAT.hangLatticeGreen, paint: 'su', lattice: 'binglie', tone: 'green' }); // 第十八回所列四字匾之一，置于梨花后院（位置为推测）
  // 阶下石子漫成甬路
  const path = A.pavement(2.2, 12, MAT.pebble, 2.2); path.position.set(1.5, 0.04, d / 2 - 7.5); g.add(path);
  back.position.set(6, 0, -d / 2 + 4); g.add(collide(back));
  addFlora(p, 'pear', -7, -d / 2 + 5, 2, 2);
  addFlora(p, 'banana', -3, -d / 2 + 4, 3, 1.6);
  // 后院墙下忽开一隙，得泉一派，开沟仅尺许，灌入墙内，绕阶缘屋至前院，盘旋竹下而出
  const spring = new THREE.CatmullRomCurve3([
    [-3, -d / 2 + 0.3], [-3.5, -d / 2 + 3], [-1, -7.4], [3, -7.2], [5.7, -6], [5.8, -2.5], [5.6, 1.2], [3.5, 3], [5, 6], [8.5, 7.5],
    [9.5, 11], [7, 14], [10.5, 16.2], [w / 2 - 0.3, d / 2 - 1.5],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.4);
  const ribbon = (half, y, mat) => {
    const N = 160, pos = [], idx = [], uv = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, pt = spring.getPointAt(t), tg = spring.getTangentAt(t);
      const nx = -tg.z, nz = tg.x;
      pos.push(pt.x + nx * half, y, pt.z + nz * half, pt.x - nx * half, y, pt.z - nz * half);
      uv.push(0, t * 40, 1, t * 40);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  };
  // 开沟仅尺许 (~0.3 m): a dark stone bed between two lines of laid curb stones, shallow running water inside
  g.add(ribbon(0.2, 0.045, new THREE.MeshStandardMaterial({ color: '#4a4a44', roughness: 0.95, map: T.pebbleTexture(), side: THREE.DoubleSide })));
  {
    const N = Math.round(spring.getLength() / 0.32), curb = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.16, 0.12), MAT.stone, N * 2);
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
    let k = 0;
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N, pt = spring.getPointAt(t), tg = spring.getTangentAt(t);
      for (const side of [-1, 1]) {
        const off = 0.25 + (Math.random() - 0.5) * 0.03;
        E.set((Math.random() - 0.5) * 0.08, Math.atan2(-tg.z, tg.x) + (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.08); Q.setFromEuler(E);
        curb.setMatrixAt(k++, M4.compose(P3.set(pt.x - tg.z * side * off, 0.05 + Math.random() * 0.02, pt.z + tg.x * side * off), Q, S3.set(0.9 + Math.random() * 0.25, 0.8 + Math.random() * 0.4, 1)));
      }
    }
    curb.computeBoundingSphere(); curb.userData.keepSeparate = true; curb.userData.shadow = true; g.add(curb);
  }
  // flowing ripple streaks scrolled along the strip (v runs along the stream)
  const fc = document.createElement('canvas'); fc.width = 32; fc.height = 128;
  const fx = fc.getContext('2d'); fx.fillStyle = '#1e2a24'; fx.fillRect(0, 0, 32, 128);
  for (let i = 0; i < 26; i++) { fx.fillStyle = `rgba(190,205,200,${0.06 + Math.random() * 0.16})`; fx.fillRect(Math.random() * 30, Math.random() * 128, 1 + Math.random() * 2, 4 + Math.random() * 12); }
  const flowTex = new THREE.CanvasTexture(fc); flowTex.wrapS = flowTex.wrapT = THREE.RepeatWrapping; flowTex.colorSpace = THREE.SRGBColorSpace;
  animatedTextures.push([flowTex, 0.6]);
  const brook = ribbon(0.15, 0.075, new THREE.MeshStandardMaterial({ map: flowTex, roughness: 0.06, metalness: 0, envMapIntensity: 1.4, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  brook.userData.keepSeparate = true; g.add(brook);
  // the gap at the foot of the back wall where the spring comes in
  const gap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.7), new THREE.MeshStandardMaterial({ color: '#1d2226' }));
  gap.position.set(-3, 0.22, -d / 2); g.add(gap);
  // 千百竿翠竹
  addFlora(p, 'bamboo', -9, 8, 220, 5);
  addFlora(p, 'bamboo', 9, 8, 200, 5);
  addFlora(p, 'bamboo', 0, d / 2 + 6, 260, 9);
  addFlora(p, 'bamboo', -w / 2 - 6, 0, 300, 7);
  addFlora(p, 'bamboo', w / 2 + 6, 0, 300, 7);
  addFlora(p, 'bamboo', 0, -d / 2 - 6, 260, 9);
  addProp(p, 'shizu', 5, 9, 1.8, 1);
  label(p, 11);
};

B.daoxiang = (p, g) => {
  const { w, d } = p;
  // 黄泥筑就矮墙，墙头皆用稻茎掩护
  collide(g.add(A.enclosure(w, d, { h: 1.9, t: 0.6, mat: MAT.wallMud, base: MAT.wallMud, baseH: 0, cap: MAT.thatch, gateW: 2.6 })) && g.children.at(-1));
  const hut = (x, z, ww, r = 0) => {
    const h = A.hall({ w: ww, d: 5.5, h: 2.7, bays: 3, roofType: 'thatch', roofMat: MAT.thatch, colMat: MAT.columnPlain, beamMat: MAT.beamPlain,
      wallMat: MAT.wallMud, latticeMat: A.MAT.lattice, platform: 0.3, platMat: MAT.wallMud, roofH: 2.8, rustic: true, steps: false });
    h.position.set(x, 0, z); h.rotation.y = r; g.add(collide(h)); return h;
  };
  const main = hut(0, -8, 11);
  furnish('daoxiang', main, { w: 11, d: 5.5, h: 2.7, platform: 0.3 });
  A.addPlaque(main, '稻香村', { y: 2.3, z: 3.3, width: 2.6, bg: '#4a3a24', fg: '#e3d3a2' });
  hut(-12, -2, 7, Math.PI / 2);
  hut(12, 0, 7, -Math.PI / 2);
  // 两溜青篱
  g.add(A.fence([[-w / 2 - 3, d / 2 + 2], [-4, d / 2 + 3], [-2, d / 2 + 8]], { mat: BAMBOO.fence }));
  g.add(A.fence([[w / 2 + 3, d / 2 + 2], [4, d / 2 + 3], [2, d / 2 + 8]], { mat: BAMBOO.fence }));
  // 土井 + 桔槔
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 0.7, 12, 1, true), MAT.stone);
  const [wx, wz] = [w / 2 + 6, d / 2 + 4];
  well.position.set(wx, 0.35, wz); well.material.side = THREE.DoubleSide; g.add(well);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3, 6), MAT.wood); post.position.set(wx + 2, 1.5, wz); g.add(post);
  const sweep = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 6, 6), MAT.wood);
  sweep.position.set(wx + 1.2, 3, wz); sweep.rotation.z = 1.2; g.add(sweep);
  // 酒幌, 石碣
  const flag = wineFlag(p.plaque); flag.position.set(-w / 2 - 3, 0, d / 2 + 4); g.add(flag);
  addProp(p, 'bei', 6, d / 2 + 6, 2.2, 0);
  // 石碣 inscription (路旁有一石碣，亦为留题之备)
  const tx = T.coupletTexture('稻香村', { bg: '#8d8a80', fg: '#2b2a26', border: '#8d8a80' });
  const ins = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5 / tx.userData.aspect), new THREE.MeshStandardMaterial({ map: tx }));
  ins.userData.keepSeparate = true; ins.position.set(6, 1.35, d / 2 + 6.38); g.add(ins);
  // 鹅鸭鸡类 pen and a vegetable plot fence
  g.add(A.fence([[8, -4], [16, -4], [16, 6], [8, 6], [8, -4]], { h: 0.9, mat: BAMBOO.fence }));
  // 几百株杏花, 桑榆槿柘
  addFlora(p, 'apricot', 0, 0, 90, w * 0.9);
  addFlora(p, 'mulberry', -w / 2 - 8, 6, 10, 6);
  addFlora(p, 'mulberry', w / 2 + 8, 6, 10, 6);
  addFlora(p, 'crops', -30, 30, 300, 18);
  label(p, 9);
};

B.huajing = (p, g) => {
  // 荼蘼架 / 木香棚 (pergolas), 牡丹亭, 芍药圃, 蔷薇院, 芭蕉坞 along the path north of the village.
  const pergola = (x, z, len, rot, flower) => {
    const pg = new THREE.Group();
    for (let i = 0; i <= len / 2.5; i++) for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6), BAMBOO.live);
      c.position.set(-len / 2 + i * 2.5, 1.3, s * 1.3); pg.add(c);
    }
    for (let i = 0; i <= len / 0.6; i++) {
      const sl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 3.2), BAMBOO.live); sl.position.set(-len / 2 + i * 0.6, 2.62, 0); pg.add(sl);
    }
    const pos = place(pg, x, z, rot); pos.position.y = heightAt(x, z);
    flora.push({ type: flower, x, z, n: Math.round(len * 4), r: len / 2, onTop: 2.8, rot });
    return pg;
  };
  const root = new THREE.Group();
  root.add(pergola(-133, -14, 12, 0.3, 'tumi'));
  root.add(pergola(-131, -28, 10, -0.1, 'muxiang'));
  const pav = A.pavilion({ n: 6, r: 2.2, h: 3, plaque: '牡丹亭' });
  place(pav, -118, -38, 0.6); root.add(collide(pav));
  flora.push({ type: 'peony', x: -118, z: -38, n: 60, r: 7 });
  flora.push({ type: 'shaoyao', x: -138, z: -44, n: 80, r: 6 });
  const rose = A.wall([[-3, 4], [-3, -4], [5, -4], [5, 4]], { h: 2.2, t: 0.4, baseH: 0.4 });
  place(rose, -116, -56, 0.3); root.add(rose);
  flora.push({ type: 'rose', x: -115, z: -56, n: 70, r: 3.5 });
  flora.push({ type: 'banana', x: -108, z: -64, n: 14, r: 5 });
  // this group is placed in world coords directly
  g.userData.world = root;
  labels.push({ place: p, pos: new THREE.Vector3(p.x, heightAt(p.x, p.z) + 8, p.z) });
};

B.liaoting = (p, g) => {
  // 忽闻水声潺湲，泻出石洞，上则萝薜倒垂，下则落花浮荡 —— a rock tunnel (港洞) the stream flows out of.
  const st = L.water.streams[1].pts, [ax, az] = st[2], [bx, bz] = st[3];
  const dir = Math.atan2(bx - ax, bz - az); // local +z along the flow
  const tunnel = new THREE.Group(); tunnel.rotation.y = dir - (p.rot || 0);
  const sh = new THREE.Shape();
  sh.moveTo(-8, -1.8); sh.lineTo(8, -1.8);
  for (let i = 0; i <= 12; i++) { const t = i / 12, x = 8 - t * 16; sh.lineTo(x, 4.6 + Math.sin(t * Math.PI) * 1.4 + Math.sin(t * 17) * 0.4); }
  sh.closePath();
  const hole = new THREE.Path(); hole.moveTo(-3.6, -1.7); hole.lineTo(-3.6, 0.6); hole.absarc(0, 0.6, 3.6, Math.PI, 0, true); hole.lineTo(3.6, -1.7); hole.closePath();
  sh.holes.push(hole);
  const tg = new THREE.ExtrudeGeometry(sh, { depth: 9, bevelEnabled: true, bevelThickness: 0.8, bevelSize: 0.8, bevelSegments: 2, curveSegments: 16 });
  tg.translate(0, 0, -4.5);
  // the core wears the same weathered-stone shader as the 太湖石, a shade darker and damp
  const coreCol = new THREE.Color('#8f908a'), cc = new Float32Array(tg.attributes.position.count * 3), cu = new Float32Array(tg.attributes.position.count * 2);
  for (let i = 0; i < cc.length; i += 3) { cc[i] = coreCol.r; cc[i + 1] = coreCol.g; cc[i + 2] = coreCol.b; }
  for (let i = 0; i < cu.length / 2; i++) cu[i * 2] = (tg.attributes.position.getY(i) + 1.8) / 8; // height fraction for the mud band
  tg.setAttribute('color', new THREE.BufferAttribute(cc, 3)); tg.setAttribute('uv', new THREE.BufferAttribute(cu, 2));
  const rockMat = rockMaterial(); // damp grotto stone: the shared shader already darkens toward the waterline
  tunnel.add(new THREE.Mesh(tg, rockMat));
  // craggy stones along both faces break the slab into a rock mass; the arch lip stays open
  const lipY = (x) => 0.6 + Math.sqrt(Math.max(0, 3.6 * 3.6 - x * x));
  let seed = 31;
  for (const side of [-1, 1]) {
    for (let x = -8.2; x <= 8.2; x += 1.45) {
      if (side < 0 && Math.abs(x) < 2.2) continue; // leave the 匾灯 clear
      const top = 4.6 + Math.sin(((8 - x) / 16) * Math.PI) * 1.4;
      const s = 1.2 + Math.random() * 0.9;
      const y = Math.abs(x) < 4.2 ? Math.max(lipY(x) + s * 0.25, top - s * 1.1) : -1.6 + Math.random() * (top - 0.6);
      const r = taihuRock(s, seed++, { tall: 0.9 + Math.random() * 0.5, mat: rockMat });
      r.position.set(x + (Math.random() - 0.5) * 0.5, y, side * (5.0 + Math.random() * 0.6)); r.rotation.y = Math.random() * 6.28; tunnel.add(r);
      if (Math.abs(x) >= 4.4) { // second course down the flanks
        const r2 = taihuRock(1.3 + Math.random() * 0.8, seed++, { tall: 1.1, mat: rockMat });
        r2.position.set(x + (Math.random() - 0.5) * 0.8, top - 1.2 - Math.random(), side * (4.6 + Math.random() * 0.5)); tunnel.add(r2);
      }
    }
  }
  for (let i = 0; i < 7; i++) { // 峰石 on the crown for a ragged skyline
    const r = taihuRock(1.1 + Math.random() * 0.8, seed++, { tall: 1.15 + Math.random() * 0.4, mat: rockMat });
    r.position.set(-6 + i * 2 + (Math.random() - 0.5), 5.0 + Math.random() * 0.5, (Math.random() - 0.5) * 6); tunnel.add(r);
  }
  // 萝薜倒垂: strands of 薜荔 of uneven length hanging over both lips, longest at the shoulders
  const vineMat = new THREE.MeshStandardMaterial({ map: T.vineStrandTexture(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.85 });
  const strand = new THREE.PlaneGeometry(1, 1); strand.translate(0, -0.5, 0);
  for (const side of [-1, 1]) for (let i = 0; i < 46; i++) {
    const x = -4.4 + Math.random() * 8.8, shoulder = Math.min(1, Math.abs(x) / 3.6);
    const len = 0.8 + Math.random() * 1.4 + shoulder * 1.8, wd = 0.35 + Math.random() * 0.3;
    const v = new THREE.Mesh(strand, vineMat);
    v.scale.set(wd, len, 1);
    v.position.set(x, lipY(Math.min(Math.abs(x), 3.55)) + 0.35 + Math.random() * 0.4, side * (5.25 + Math.random() * 0.5));
    v.rotation.y = (Math.random() - 0.5) * 0.9; v.rotation.z = (Math.random() - 0.5) * 0.12;
    v.userData.keepSeparate = true; tunnel.add(v);
  }
  // 匾灯 '蓼汀花溆' over the upstream mouth (元妃舟入石港所见): a small lit board set into the rock
  const pl = A.addPlaque(tunnel, p.plaque, { y: 4.95, z: -5.75, height: 0.62, lamp: true, tilt: 0.05 }); pl.rotation.y = Math.PI;
  g.add(tunnel);
  flora.push({ type: 'vines', x: p.x, z: p.z, n: 40, r: 7, onTop: 6 });
  // 两行垂柳，杂着桃杏
  // (kept clear of the two mouths so the grotto reads from the water)
  flora.push({ type: 'willow', pts: L.water.streams[1].pts.slice(1, 5), n: 16, off: 6, clear: true });
  flora.push({ type: 'peach', pts: L.water.streams[1].pts.slice(1, 5), n: 12, off: 9, clear: true });
  flora.push({ type: 'apricot', pts: L.water.streams[1].pts.slice(2, 5), n: 8, off: 11, clear: true });
  flora.push({ type: 'petals', pts: L.water.streams[1].pts.slice(1, 5), n: 400, off: 2.5 });
  label(p, 11);
};

B.hengwu = (p, g) => {
  const { w, d } = p;
  // 一色水磨砖墙，清瓦花堵
  collide(g.add(A.enclosure(w, d, { h: 3.4, mat: MAT.brick, base: MAT.brick, baseH: 0, gateW: 3.4 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3.4, d: 2.4, plaque: '蘅蕪苑' }); gh.position.z = d / 2; g.add(gh);
  // 迎面突出插天的大玲珑山石 … 竟把里面所有房屋悉皆遮住
  addProp(p, 'linglong', 0, d / 2 - 5, 8.5, 0);
  addProp(p, 'shizu', -4, d / 2 - 6, 3, 0.7);
  addProp(p, 'shizu', 4, d / 2 - 7, 2.6, 2.1);
  // 五间清厦连着卷棚，四面出廊，绿窗油壁
  const main = A.hall({ w: 15, d: 7, h: 3.5, bays: 5, roofType: 'juanpeng', corridor: 1.4, colMat: MAT.columnGreen, paint: 'plain', lattice: 'binglie', tone: 'white',
    plaque: p.plaque, couplet: p.couplet });
  furnish('hengwu', main, { w: 15, d: 7, h: 3.5, platform: 0.6 });
  main.position.z = -d / 2 + 7; g.add(collide(main));
  g.add(A.pavement(w - 2, d - 2, MAT.paving));
  // 超手游廊 on both sides
  g.add(A.corridor([[-w / 2 + 2.2, d / 2 - 3], [-w / 2 + 2.2, -d / 2 + 9]]));
  g.add(A.corridor([[w / 2 - 2.2, d / 2 - 3], [w / 2 - 2.2, -d / 2 + 9]]));
  // 异草: vines everywhere, 一株花木也无
  flora.push({ type: 'vines', x: p.x, z: p.z + 3, n: 160, r: 12 });
  // 第四十回：賈母忙命攏岸，順著雲步石梯上去，一同進了蘅蕪苑 —— irregular stone slabs laid up the bank
  // from the 西溪 waterline to the gate, wandering a little and flanked by 山石 like a mountain stair.
  {
    let sd = 9173; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const lv = levels.hengwu ?? heightAt(p.x, p.z);
    const gyW = (x, z) => heightAt(x, z) - lv;
    const huang = rockVariants(2, 'huang', 30), taihu = rockVariants(4, 'taihu', 40);
    const R = rockery([...huang, ...taihu]);
    const curve = new THREE.CatmullRomCurve3([[-2.6, 7.4], [-2.0, 4.8], [-0.6, 2.6], [-0.4, 0.4]].map(([x, z]) => new THREE.Vector3(x, 0, d / 2 + z)));
    const N = 10, y0 = -lv + 0.2, y1 = 0.02; // water surface is world y = 0
    let prevTop = -Infinity;
    for (let k = 0; k < N; k++) {
      const t = k / (N - 1), c = curve.getPointAt(1 - t), tg = curve.getTangentAt(1 - t);
      const ground = gyW(p.x + c.x, p.z + c.z);
      // each tread stands a hand's breadth proud of the bank and never lower than the one below
      let top = Math.max(y0 + (y1 - y0) * t, Math.min(ground + 0.3, y1), prevTop + 0.08);
      top = Math.min(top, y1); prevTop = top;
      const vi = k % 2, H = R.height(vi);
      const sy = Math.max(0.22, (top - Math.max(ground, -lv - 0.6) + 0.2) / H);
      R.add(vi, c.x + (r() - 0.5) * 0.2, top - H * sy, c.z, 0.95 + r() * 0.25, sy, 0.5 + r() * 0.1, Math.atan2(tg.x, tg.z) + (r() - 0.5) * 0.3, (r() - 0.5) * 0.04, (r() - 0.5) * 0.04);
      // 山石 flanking the stair
      for (const side of [-1, 1]) if (r() < 0.6) {
        const vi2 = 2 + Math.floor(r() * 4), s2 = 0.3 + r() * 0.3, off = 1.35 + r() * 0.5;
        const x2 = c.x - tg.z * side * off, z2 = c.z + tg.x * side * off;
        R.add(vi2, x2, gyW(p.x + x2, p.z + z2) - 0.15, z2, s2, s2 * (0.8 + r() * 0.6), s2, r() * 6.28);
      }
    }
    g.add(R.build(rockMaterial()));
  }
  label(p, 12);
};

B.zhengdian = (p, g) => {
  // 第十七回：崇阁巍峨，层楼高起，面面琳宫合抱，迢迢复道萦纡，青松拂檐，玉栏绕砌，金辉兽面，彩焕螭头。
  // 第十八回：正殿匾"顾恩思义"及联；正楼曰大观楼，东面飞楼曰缀锦阁，西面斜楼曰含芳阁；月台。
  // 月台 (marble terrace) in front of the main hall
  const terrace = new THREE.Mesh(new THREE.BoxGeometry(34, 1.4, 14), MAT.marble);
  terrace.position.set(0, 0.7, 13); g.add(terrace);
  const bal = A.balustrade([[-3, 20], [-17, 20], [-17, 6], [17, 6], [17, 20], [3, 20]]); bal.position.y = 1.4; g.add(bal);
  for (const sx of [-1, 1]) { // 两陛: side stairs
    const st = new THREE.Mesh(new THREE.BoxGeometry(5, 0.7, 3), MAT.marble); st.position.set(sx * 11, 0.35, 21.5); g.add(st);
  }
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(5, 0.7, 3), MAT.marble); ramp.position.set(0, 0.35, 21.5); g.add(ramp);
  // 正殿 · 顾恩思义 — seven bays, 斗拱, green glazed tiles
  const hallMain = A.hall({ w: 26, d: 12, h: 5.2, bays: 7, roofType: 'xieshan', roofMat: MAT.tile, dougong: true, paint: 'hexi', lattice: 'wanzi',
    platform: 1.4, platMat: MAT.marble, plaque: '顧恩思義', plaqueOpts: { width: 4.4 }, lanterns: 'palace', roofH: 5.2,
    couplet: ['天地啟宏慈赤子蒼頭同感戴', '古今垂曠典九州萬國被恩榮'] });
  furnish('zhengdian', hallMain, { w: 26, d: 12, h: 5.2, platform: 1.4 });
  hallMain.position.z = 0; g.add(collide(hallMain));
  // 大观楼 behind, flanked by 缀锦阁 (east) and 含芳阁 (west)
  const main = A.lou({ w: 22, d: 10, h1: 4.6, h2: 4.0, bays: 7, roofType: 'xieshan', roofMat: MAT.tile, plaque: '大觀樓', paint: 'hexi' });
  main.position.set(0, 0, -22); g.add(collide(main));
  const east = A.lou({ w: 10, d: 7, h1: 3.8, h2: 3.4, bays: 3, roofType: 'xieshan', roofMat: MAT.tile, plaque: '綴錦閣', paint: 'hexi' });
  east.position.set(25, 0, -16); east.rotation.y = -Math.PI / 2; g.add(collide(east));
  const west = A.lou({ w: 10, d: 7, h1: 3.8, h2: 3.4, bays: 3, roofType: 'xieshan', roofMat: MAT.tile, plaque: '含芳閣', paint: 'hexi' });
  west.position.set(-25, 0, -16); west.rotation.y = Math.PI / 2; g.add(collide(west));
  // 复道萦纡: corridors tie hall, tower and side pavilions together
  g.add(A.corridor([[-13.5, -2], [-21, -2], [-21, -11]]));
  g.add(A.corridor([[13.5, -2], [21, -2], [21, -11]]));
  g.add(A.corridor([[-25, -21], [-25, -26], [-11, -26]]));
  g.add(A.corridor([[25, -21], [25, -26], [11, -26]]));
  g.add(A.corridor([[-17, 8], [-26, 8], [-26, 22], [-12, 24]]));
  g.add(A.corridor([[17, 8], [26, 8], [26, 22], [12, 24]]));
  // 东西配殿
  for (const sx of [-1, 1]) {
    const side = A.hall({ w: 12, d: 6, h: 3.8, bays: 3, roofType: 'xieshan', roofMat: MAT.tile, lanterns: 'palace', paint: 'xuanzi' });
    side.position.set(sx * 31, 0, 14); side.rotation.y = -sx * Math.PI / 2; g.add(collide(side));
  }
  addProp(p, 'ding', 0, 27, 2.6, 0);
  // 月台上铜鹿、铜鹤各一对（86 版北京大观园顾恩思义殿前陈设，research/refs.md）
  const ty = (levels.zhengdian ?? 1.5) + 1.4;
  for (const sx of [-1, 1]) {
    addProp(p, 'tonglu', sx * 7, 14, 1.9, sx * 0.3, ty);
    addProp(p, 'tonghe', sx * 12, 10, 2.3, sx * 0.3, ty);
  }
  addProp(p, 'shishi', -4.5, 24.5, 2.4, 0);
  addProp(p, 'shishi', 4.5, 24.5, 2.4, 0);
  // 青松拂檐
  addFlora(p, 'pine', -36, -4, 8, 6);
  addFlora(p, 'pine', 36, -4, 8, 6);
  addFlora(p, 'pine', 0, -32, 8, 14);
  { const pv = A.pavement(52, 30, MAT.paving, 3); pv.position.set(0, 0.04, 8); g.add(pv); }
  label(p, 24);
};

B.paifang = (p, g) => {
  addProp(p, 'paifang', 0, 0, 9.5, 0);
  const pl = A.addPlaque(g, '省親別墅', { y: 6.1, z: 0.65, width: 3.1, bg: '#1d3a5a' }); // 元妃命将'天仙宝境'换作'省亲别墅'（第十八回）
  // 次额与背面额依北京大观园(1987 剧组所建)牌坊：正面'芳岸''玉津'，背面'国恩家庆''云影''波光'（research/refs.md）
  for (const [t, x] of [['芳岸', -3.3], ['玉津', 3.3]]) A.addPlaque(g, t, { y: 4.7, z: 0.6, x, width: 1.4, bg: '#1d3a5a' });
  for (const [t, x, w] of [['國恩家慶', 0, 3.1], ['雲影', 3.3, 1.4], ['波光', -3.3, 1.4]]) A.addPlaque(g, t, { y: x ? 4.7 : 6.1, z: -0.65, x, width: w, bg: '#1d3a5a' }).rotation.y = Math.PI;
  pl.userData.paifangPlaque = true;
  label(p, 13);
};

B.qinfangzha = (p, g) => {
  // 第十七回：至一大桥前，见水如晶帘一般奔入。原来这桥便是通外河之闸，引泉而入者。
  // A dressed-stone arch bridge over the sluice: the channel is lined with coursed 条石 walls (压顶 on top),
  // and on the upstream (+z, outer-river) side a pair of grooved 闸槽 posts each bank hold the old timber
  // 闸板 (raised, the spring pouring over the weir below), with 绞关石 for the windlass on both banks.
  const br = stoneArchBridge({ span: 11, w: 4.6, rise: 2.6, ext: 2 });
  br.position.y = 0.2; g.add(br);
  const half = 3.7; // channel half-width under the arch
  const W = masonry();
  for (const sx of [-1, 1]) {
    // channel walls (along z) from below the water up to the bank, under the arch and past the 闸槽
    const wallG = (() => { const k = masonry(); k.wall(-4.4, 3.6, -1.2, 0.62, 0, 0.9, { course: 0.4 }); const m = k.build(); m.rotation.y = Math.PI / 2; m.position.x = sx * (half + 1.05); return m; })();
    g.add(wallG);
    // 闸槽: two posts each bank with the slot between them, on the outer-river side of the arch
    for (const dz of [-0.17, 0.17]) W.block(sx * (half + 0.35), 0.85, 3.2 + dz, 0.5, 3.3, 0.24);
    W.block(sx * (half + 0.35), 2.6, 3.2, 0.62, 0.22, 0.7);
    // 绞关石: squat blocks on the bank holding the windlass drum, a dark socket in each
    for (const dz of [2.55, 3.85]) W.block(sx * (half + 1.6), 1.15, dz, 0.62, 0.62, 0.5);
  }
  g.add(W.build());
  // windlass drums and the timber gate boards (闸板), raised clear of the weir
  const wood = oldWoodMat();
  for (const sx of [-1, 1]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 10), wood); drum.rotation.x = Math.PI / 2; drum.position.set(sx * (half + 1.6), 1.25, 3.2); g.add(drum);
    for (const dz of [2.55, 3.85]) { const hole = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), MAT.dark); hole.position.set(sx * (half + 1.6) - sx * 0.315, 1.2, dz); hole.rotation.y = -sx * Math.PI / 2; g.add(hole); }
  }
  for (let k = 0; k < 4; k++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2 * half + 0.75, 0.26, 0.1), wood);
    b.position.set(0, 1.45 + k * 0.27, 3.2 + (k % 2 ? 0.015 : -0.015)); b.rotation.z = (Math.random() - 0.5) * 0.01; g.add(b);
  }
  // inscription cut into the arch's spandrel (no separate white tablet)
  const s = carvedText(p.plaque, 2.2, '#2c2a26'); s.position.set(0, 3.15, 2.31); g.add(s);
  const s2 = carvedText(p.plaque, 2.2, '#2c2a26'); s2.position.set(0, 3.15, -2.31); s2.rotation.y = Math.PI; g.add(s2);
  flora.push({ type: 'peach', x: p.x - 26, z: p.z + 12, n: 7, r: 6 });
  flora.push({ type: 'petals', x: p.x - 18, z: p.z + 6, n: 120, r: 9 });
  label(p, 10);
};

B.yihong = (p, g) => {
  const { w, d } = p;
  // 粉墙环护
  collide(g.add(A.enclosure(w, d, { h: 3.4, gateW: 3.6 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3.6, d: 2.6, plaque: '怡紅院' }); gh.position.z = d / 2; g.add(gh);
  // 竹篱花障编就的月洞门 outside, among 碧桃
  const mg = A.moonGate({ w: 6, h: 3, r: 1.35, t: 0.35, mat: BAMBOO.fence }); mg.position.z = d / 2 + 8; g.add(mg);
  addProp(p, 'yahuan_tray', 3.2, d / 2 + 4.5, 1.55, 0.3); // a maid bringing tea to 怡红院
  addFlora(p, 'peach', -6, d / 2 + 10, 6, 5);
  addFlora(p, 'peach', 7, d / 2 + 10, 6, 5);
  // 两边都是游廊相接
  g.add(A.corridor([[-2.4, d / 2 - 1.5], [-w / 2 + 2, d / 2 - 1.5], [-w / 2 + 2, -2]]));
  g.add(A.corridor([[2.4, d / 2 - 1.5], [w / 2 - 2, d / 2 - 1.5], [w / 2 - 2, -2]]));
  // main hall with 抱厦
  const yard = A.pavement(w - 6, 12, MAT.paving); yard.position.z = 6; g.add(yard);
  const main = A.hall({ w: 17, d: 8, h: 3.8, bays: 5, roofType: 'xieshan', lanterns: 'palace', paint: 'su', lattice: 'guibei' });
  furnish('yihong', main, { w: 17, d: 8, h: 3.8, platform: 0.6 });
  main.position.z = -6; g.add(collide(main));
  // the 抱厦 is the facade one sees, so the '怡紅快綠' board hangs on its 额枋
  const baosha = A.hall({ w: 7, d: 3.4, h: 3.3, bays: 3, roofType: 'juanpeng', frontOpen: true, backWall: false, sideWalls: false, platform: 0.6, lanterns: false, paint: 'su', plaque: p.plaque });
  baosha.position.z = -6 + 4 + 1.6; g.add(baosha);
  // 一边种着数本芭蕉，那一边乃是一棵西府海棠
  addFlora(p, 'banana', -5.5, 4, 6, 2.2);
  addFlora(p, 'haitang', 5.5, 4.5, 1, 0.1);
  addProp(p, 'shizu', -1.5, 6.5, 1.8, 0.4);
  addProp(p, 'shizu', 2.5, 8.5, 1.3, 2.2);
  // 后院满架蔷薇、宝相
  // 院中满架蔷薇、宝相: two bamboo trellises in the back court, roses climbing over them
  for (const tz of [-d / 2 + 3, -d / 2 + 6]) {
    const tr = new THREE.Group();
    const len = w - 8;
    for (let i = 0; i <= len / 2; i++) for (const sz of [-0.8, 0.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6), BAMBOO.live); post.position.set(-len / 2 + i * 2, 1.2, sz); tr.add(post);
    }
    for (let i = 0; i <= len / 0.5; i++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.9), BAMBOO.live); sl.position.set(-len / 2 + i * 0.5, 2.42, 0); tr.add(sl); }
    for (const sz of [-0.8, 0.8]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), BAMBOO.live); rail.position.set(0, 2.38, sz); tr.add(rail); }
    tr.position.z = tz; g.add(tr);
    for (let i = 0; i < 14; i++) {
      const [x, z] = toWorld(p, -len / 2 + (i + 0.5) * (len / 14), tz);
      flora.push({ type: 'rose', x, z, n: 1, r: 0.2, onTop: 2.0 });       // over the top
      flora.push({ type: 'rose', x, z, n: 2, r: 0.9 });                   // climbing at the base
    }
  }
  addFlora(p, 'willow', -w / 2 - 4, 0, 4, 6); // 绿柳周垂
  addFlora(p, 'willow', w / 2 + 4, 0, 4, 6);
  label(p, 12);
};

B.qiushuang = (p, g) => {
  const { w, d } = p;
  collide(g.add(A.enclosure(w, d, { h: 3.2, gateW: 3.2 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3.2, d: 2.4, plaque: '秋爽齋' }); gh.position.z = d / 2; g.add(gh);
  const main = A.hall({ w: 12, d: 7, h: 3.8, bays: 3, roofType: 'xieshan', plaque: '曉翠堂', couplet: p.couplet, paint: 'su', lattice: 'denglong' }); furnish('qiushuang', main, { w: 12, d: 7, h: 3.8, platform: 0.6 });
  main.position.z = -5; g.add(collide(main));
  A.addPlaque(gh, '桐剪秋風', { y: 2.2, z: -1.35, width: 2.2 }).rotation.y = Math.PI; // 第十八回四字匾之一，梧桐所在（位置为推测）
  const yard = A.pavement(w - 2, d - 10, MAT.paving); yard.position.z = 4; g.add(yard);
  addFlora(p, 'wutong', -8, 3, 3, 3);
  addFlora(p, 'banana', 8, 4, 4, 2);
  label(p, 11);
};

B.liaofeng = (p, g) => {
  const { w, d } = p;
  collide(g.add(A.enclosure(w, d, { h: 3.2, gateW: 3 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3, d: 2.2, plaque: '蓼風軒' }); gh.position.z = d / 2; g.add(gh);
  const main = A.hall({ w: 10, d: 6, h: 3.3, bays: 3, roofType: 'juanpeng', plaque: '暖香塢', paint: 'su', lattice: 'bubujin' }); main.position.z = -4; g.add(collide(main));
  addFlora(p, 'plum', 6, 4, 2, 2);
  label(p, 10);
};

B.zhuijin = (p, g) => {
  const isle = new THREE.Mesh(new THREE.CylinderGeometry(9, 10.5, 2.4, 20), MAT.stone);
  isle.position.y = -0.4; isle.scale.z = 0.8; g.add(isle);
  const grass = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 8.8, 0.1, 20), new THREE.MeshStandardMaterial({ color: '#6f8c42' }));
  grass.position.y = 0.85; grass.scale.z = 0.8; g.add(grass);
  const lou = A.lou({ w: 10, d: 7, h1: 3.4, h2: 3.2, bays: 3, roofType: 'xieshan', plaque: '綴錦樓' });
  lou.position.y = 0.3; g.add(collide(lou));
  const pl = A.addPlaque(g, p.plaque, { y: 2.3, z: 7.2, width: 2.4 });
  g.add(A.zigzagBridge([[0, 7], [3, 11], [-1, 15], [2, 19]]));
  flora.push({ type: 'lotus', x: p.x - 8, z: p.z + 10, n: 80, r: 12 });
  label(p, 14);
};

B.ouxiang = (p, g) => {
  // 盖在池中，四面有窗，左右有曲廊可通，亦是跨水接岸，后面又有曲折竹桥暗接
  const plat = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 10), MAT.stone); plat.position.y = 0.7; g.add(plat);
  for (const x of [-6, -2, 2, 6]) for (const z of [-4, 0, 4]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.4, 8), MAT.stone); c.position.set(x, -0.6, z); g.add(c); }
  const h = A.hall({ w: 10, d: 6.5, h: 3.4, bays: 3, roofType: 'xieshan', wallMat: MAT.lattice, platform: 0.3, plaque: p.plaque, couplet: p.couplet, paint: 'su', lattice: 'guibei' });
  h.position.y = 0.95; g.add(collide(h));
  const bal = A.balustrade([[-7, 5], [-7, -5], [7, -5], [7, 5], [-7, 5]], { mat: MAT.redRail, h: 0.8 }); bal.position.y = 0.95; g.add(bal);
  // 曲廊 to the east and west shores; 竹桥 behind towards 芦雪广
  const cl = A.corridor([[-7, 0], [-14, 0], [-17, 6], [-24, 7]]); cl.position.y = 0.6; g.add(cl);
  g.add(A.zigzagBridge([[3, 5], [5, 12], [-2, 18], [-8, 26], [-12, 33]], { deck: BAMBOO.dry, rail: BAMBOO.dry, y: 0.55 }));
  flora.push({ type: 'lotus', x: p.x + 14, z: p.z - 4, n: 220, r: 18 });
  flora.push({ type: 'osmanthus', x: p.x - 30, z: p.z + 10, n: 2, r: 2 }); // 那山坡下两棵桂花
  label(p, 10);
};

B.aojing = (p, g) => {
  const h = A.hall({ w: 8, d: 5, h: 2.9, bays: 3, roofType: 'juanpeng', plaque: p.plaque, platform: 0.5, paint: 'plain', lattice: 'binglie' });
  g.add(collide(h));
  const bal = A.fence([[-12, 4.5], [-5, 4.5]], { mat: BAMBOO.dry }); g.add(bal);
  g.add(A.fence([[5, 4.5], [14, 4.5]], { mat: BAMBOO.dry }));
  label(p, 8);
};

B.luxue = (p, g) => {
  // 一带几间，茅檐土壁，槿篱竹牖
  const h = A.hall({ w: 13, d: 5.5, h: 2.7, bays: 4, roofType: 'thatch', roofMat: MAT.thatch, wallMat: MAT.wallMud, colMat: MAT.columnPlain,
    beamMat: MAT.beamPlain, latticeMat: MAT.latticeGreen, platform: 0.4, platMat: MAT.wallMud, roofH: 2.6, rustic: true, steps: false });
  g.add(collide(h));
  A.addPlaque(h, p.plaque, { y: 2.2, z: 3.1, width: 2.4, bg: '#4a3a24', fg: '#e3d3a2' });
  A.addPlaque(h, '荻蘆夜雪', { y: 2.2, z: 3.1, x: 4.4, width: 2.0, bg: '#4a3a24', fg: '#e3d3a2' }); // 第十八回四字匾之一（位置为推测）
  // 第四十九回：丫鬟婆子正在那里扫雪开径
  addProp(p, 'yahuan_sweep', -5, 8.5, 1.55, 0.6);
  g.add(A.fence([[-9, 6], [9, 6], [9, -5]], { mat: MAT.wood }));
  // 四面都是芦苇掩覆，一条去径逶迤穿芦度苇过去，便是藕香榭的竹桥了
  for (const [dx, dz, n, r] of [[0, -8, 220, 12], [10, -15, 140, 9], [-13, 0, 140, 7], [13, 2, 130, 7], [-8, 9, 100, 6], [9, 10, 100, 6]]) flora.push({ type: 'reed', x: p.x + dx, z: p.z + dz, n, r });
  label(p, 8);
};

B.longcui = (p, g) => {
  collide(g.add(A.enclosure(22, 20, { h: 3.2, gateW: 3 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3, d: 2.2, plaque: p.plaque }); gh.position.z = 10; g.add(gh);
  const hall = A.hall({ w: 11, d: 7, h: 3.6, bays: 3, roofType: 'xieshan', plaque: '佛殿', lanterns: 'palace', paint: 'xuanzi', lattice: 'wanzi' }); hall.position.z = -4; g.add(collide(hall));
  const yard = A.pavement(18, 8, MAT.paving); yard.position.z = 5; g.add(yard);
  addFlora(p, 'plum', 0, 4, 14, 7); // 十数株红梅
  label(p, 11);
};

B.tubi = (p, g) => {
  // 山之高脊 … 敞厅；厅前平台
  const terr = new THREE.Mesh(new THREE.BoxGeometry(16, 0.6, 7), MAT.stone); terr.position.set(0, 0.3, 6); g.add(terr);
  const h = A.hall({ w: 12, d: 7, h: 3.6, bays: 3, roofType: 'xieshan', frontOpen: true, sideWalls: false, plaque: '凸碧山莊', paint: 'xuanzi' });
  g.add(collide(h));
  const bal = A.balustrade([[-8, 2.5], [-8, 9.5], [8, 9.5], [8, 2.5]]); bal.position.y = 0.6; g.add(bal);
  addFlora(p, 'pine', 0, -8, 6, 8);
  label(p, 10);
};

B.xingye = (p, g) => {
  const jetty = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 14), MAT.wood); deck.position.set(0, 0.6, 5); jetty.add(deck);
  for (let z = -1; z <= 11; z += 3) for (const x of [-1.8, 1.8]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.4, 6), MAT.dark); c.position.set(x, -0.4, z); jetty.add(c); }
  g.add(jetty);
  const pav = A.pavilion({ n: 4, r: 2, h: 2.8, plaque: p.plaque, seat: false }); pav.position.set(0, GROUND - 0.2, -4); g.add(pav);
  // 两只棠木舫
  const [ax, az] = toWorld(p, -4, 9); props.push({ model: 'fang', x: ax, z: az, y: 0, rot: (p.rot || 0) + Math.PI / 2, height: 3.4, place: p.id, floating: true });
  const [bx, bz] = toWorld(p, 4.5, 12); props.push({ model: 'fang', x: bx, z: bz, y: 0, rot: (p.rot || 0) + Math.PI / 2 + 0.2, height: 3.4, place: p.id, floating: true });
  label(p, 8);
};

B.gongdu = (p, g) => {
  // 沁芳闸桥边桃花底下一块石上: 宝玉 reads 会真记, 黛玉 joins him with her flower hoe set aside
  addProp(p, 'shizu', 0, -1.2, 1.1, 0.5);
  addProp(p, 'baoyu_read', -0.9, 0.3, 1.25, 0.5);
  addProp(p, 'daiyu_read', 0.9, 0.2, 1.3, -0.5);
  addFlora(p, 'peach', -2, -7, 3, 2.5);
  addFlora(p, 'peach', 5, -4, 2, 1.5);
  label(p, 6);
};

B.huazhong = (p, g) => {
  // 花冢: a small earth mound strewn with petals at the corner of the garden
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7a6248', roughness: 1 }));
  mound.scale.y = 0.45; g.add(mound);
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 1.3;
    const pet = new THREE.Mesh(new THREE.CircleGeometry(0.05, 5), new THREE.MeshStandardMaterial({ color: i % 3 ? '#f0a3b5' : '#e3485f', side: THREE.DoubleSide }));
    pet.rotation.x = -Math.PI / 2; pet.position.set(Math.cos(a) * r, 0.62 * Math.sqrt(Math.max(0, 1 - (r / 1.4) ** 2)) + 0.02, Math.sin(a) * r); g.add(pet);
  }
  addProp(p, 'daiyu_burial', 1.8, 1.4, 1.65, -2.3);
  addFlora(p, 'peach', -3, -6, 3, 2.5);
  label(p, 5);
};

B.dicui = (p, g) => {
  // 盖造在池中水上，四面雕镂槅子糊着纸；四面俱是游廊曲桥
  const plat = new THREE.Mesh(new THREE.BoxGeometry(7, 0.5, 7), MAT.stone); plat.position.y = 0.7; g.add(plat);
  for (const x of [-3, 3]) for (const z of [-3, 3]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 2.4, 8), MAT.stone); c.position.set(x, -0.6, z); g.add(c); }
  const h = A.hall({ w: 4.6, d: 4.6, h: 3.0, bays: 1, roofType: 'xieshan', wallMat: MAT.lattice, platform: 0.3, plaque: p.plaque, steps: false, lanterns: 'palace', paint: 'su', lattice: 'binglie' });
  h.position.y = 0.95; g.add(collide(h));
  g.add(A.zigzagBridge([[0, 3.5], [3, 7], [-1, 10], [2, 13.5]]));
  g.add(A.zigzagBridge([[-3.5, 0], [-8, 2], [-12, -1], [-17, 1]]));
  addProp(p, 'baochai_fan', 2.2, 14.5, 1.6, 0.8);
  flora.push({ type: 'shaoyao', x: p.x + 4, z: p.z + 19, n: 40, r: 4 });
  label(p, 8);
};

B.jiayin = (p, g) => {
  // 第七十五回：嘉蔭堂前月台上，焚著斗香，秉著風燭……賈母且在嘉蔭堂中吃茶少歇……方扶著人上山來……從下逶迤而上，
  // 不過百余步，至山之峰脊上，便是這座敞廳（凸碧山庄）。A five-bay hall at the foot of the 大主山, facing the
  // pond, with a stone 月台 before it; the hill path to 凸碧山庄 starts at its west end.
  const h = A.hall({ w: 15, d: 7.5, h: 3.7, bays: 5, roofType: 'xieshan', plaque: p.plaque, paint: 'su', lattice: 'bubujin', lanterns: 'palace', platform: 0.75, platMat: MAT.stone });
  h.position.z = -2.4; g.add(collide(h));
  // 月台: dressed-stone terrace one step below the hall platform, coursed blocks round its edge
  const K = masonry();
  const tw = 11, td = 4.2, ty = 0.55, tz = 3.6;
  for (const sz of [-1, 1]) K.wall(-tw / 2, tw / 2, -0.4, ty - 0.2, tz + sz * (td / 2 - 0.2), 0.4, { course: 0.32, cap: true });
  const side = masonry();
  side.wall(-td / 2 + 0.4, td / 2 - 0.4, -0.4, ty - 0.2, 0, 0.4, { course: 0.32 });
  for (const sx of [-1, 1]) { const m = side.build(); m.rotation.y = Math.PI / 2; m.position.set(sx * (tw / 2 - 0.2), 0, tz); g.add(m); }
  g.add(K.build());
  const top = A.pavement(tw - 0.6, td - 0.6, MAT.paving); top.position.set(0, ty - 0.12, tz); g.add(top);
  const fill = new THREE.Mesh(new THREE.BoxGeometry(tw - 0.7, ty + 0.4, td - 0.7), MAT.stone); fill.position.set(0, (ty - 0.4) / 2 - 0.04, tz); g.add(fill);
  for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(3.2, ty - k * 0.18, 0.34), MAT.stone); st.position.set(0, (ty - k * 0.18) / 2, tz + td / 2 + 0.17 + k * 0.34); g.add(st); }
  // 斗香 incense stand on the terrace (中秋)
  const ding = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.5, 12), new THREE.MeshStandardMaterial({ color: '#4a4136', metalness: 0.5, roughness: 0.55 }));
  ding.position.set(0, ty + 0.25, tz + 0.4); g.add(ding);
  addFlora(p, 'pine', -9, -6, 3, 4);
  addFlora(p, 'osmanthus', 8, -4, 3, 3); // 中秋：桂花
  label(p, 10);
};

B.fengyao = (p, g) => {
  // 第四十九回：只見蜂腰扳橋上一個人打著傘走來。A flat timber plank bridge whose deck pinches in at the
  // middle (蜂腰, "wasp-waisted"): long boards splay from a broad landing at each bank to a narrow
  // middle, on timber trestles; a single low rail on the downstream side. Spans local x.
  const span = 15, yD = 0.82, endW = 2.7, midW = 0.8, wood = oldWoodMat();
  const nB = 5, bw = endW / nB;
  for (let i = 0; i < nB; i++) {
    const oEnd = -endW / 2 + bw * (i + 0.5), oMid = oEnd * (midW / endW);
    for (const sx of [-1, 1]) {
      const x0 = sx * span / 2, x1 = 0, len = Math.hypot(x1 - x0, oMid - oEnd);
      const b = new THREE.Mesh(new THREE.BoxGeometry(len + 0.05, 0.07, bw * (midW / endW + 1) / 2 - 0.025), wood);
      b.position.set((x0 + x1) / 2, yD + (Math.random() - 0.5) * 0.012, (oEnd + oMid) / 2);
      b.rotation.y = -Math.atan2(oMid - oEnd, x1 - x0); g.add(b);
    }
  }
  // trestles: cross-beam on two posts every ~3.7 m, posts driven into the bed
  for (const x of [-span / 2 + 0.2, -span / 4, 0, span / 4, span / 2 - 0.2]) {
    const wv = endW + (midW - endW) * (1 - Math.abs(x) / (span / 2));
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, wv + 0.4), wood); beam.position.set(x, yD - 0.12, 0); g.add(beam);
    for (const sz of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.4, 7), wood); post.position.set(x, yD - 1.25, sz * (wv / 2 + 0.05)); post.rotation.z = (Math.random() - 0.5) * 0.04; g.add(post); }
  }
  // low hand rail on one side
  const rz = (x) => -(endW + (midW - endW) * (1 - Math.abs(x) / (span / 2))) / 2 - 0.05;
  for (let k = 0; k <= 6; k++) { const x = -span / 2 + 0.4 + (k / 6) * (span - 0.8); const ps = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.08), wood); ps.position.set(x, yD + 0.37, rz(x)); g.add(ps); }
  for (const sx of [-1, 1]) {
    const xa = sx * (span / 2 - 0.4), xb = 0, za = rz(xa), zb = rz(0), len = Math.hypot(xb - xa, zb - za);
    const rl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 6), wood); rl.rotation.z = Math.PI / 2; rl.rotation.y = -Math.atan2(zb - za, xb - xa);
    rl.position.set((xa + xb) / 2, yD + 0.72, (za + zb) / 2); g.add(rl);
  }
  // stone landings on both banks
  const K = masonry();
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) K.block(sx * (span / 2 + 0.5 + k * 0.42), yD - 0.12 - k * 0.12, 0, 0.44, 0.22, endW + 0.4 - k * 0.2);
  g.add(K.build());
  label(p, 5);
};

// Whole-garden enclosure: 雪白粉墙，下面虎皮石，随势砌去.
function gardenWall(root) {
  const [x0, x1] = L.bounds.x, [z0, z1] = L.bounds.z;
  const segs = [
    { pts: [[x0, z1], [x0, z0]], gaps: [] },
    { pts: [[x0, z0], [x1, z0]], gaps: [] },
    { pts: [[x1, z0], [x1, z1]], gaps: [[0, (-132 - z0 - 6) / (z1 - z0), (-132 - z0 + 6) / (z1 - z0)], [0, (122 - z0 - 6) / (z1 - z0), (122 - z0 + 6) / (z1 - z0)]] },
    { pts: [[x1, z1], [x0, z1]], gaps: [[0, (x1 - 153) / (x1 - x0), (x1 - 147) / (x1 - x0)], [0, (x1 - 9) / (x1 - x0), (x1 + 9) / (x1 - x0)]] },
  ];
  for (const s of segs) {
    // build in 6 m pieces so the wall follows the terrain ("随势砌去")
    const [[ax, az], [bx, bz]] = s.pts;
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 6);
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const gp = s.gaps.filter(([, a, b]) => b > t0 && a < t1).map(([, a, b]) => [0, (a - t0) / (t1 - t0), (b - t0) / (t1 - t0)]);
      const pa = [ax + (bx - ax) * t0, az + (bz - az) * t0], pb = [ax + (bx - ax) * t1, az + (bz - az) * t1];
      const mx = (pa[0] + pb[0]) / 2, mz = (pa[1] + pb[1]) / 2;
      const w = A.wall([[pa[0] - mx, pa[1] - mz], [pb[0] - mx, pb[1] - mz]], { h: 4.6, t: 0.7, gaps: gp, baseH: 1.2 });
      w.position.set(mx, Math.max(heightAt(mx, mz), GROUND) - 0.2, mz);
      root.add(collide(w));
    }
  }
  // water gates (水门) where the stream passes the east wall
  for (const z of [-132, 122]) {
    const arch = A.archBridge({ span: 8, w: 1.2, rise: 2.4, mat: MAT.wall, rail: MAT.wall });
    arch.position.set(x1, 0.4, z); arch.rotation.y = Math.PI / 2; root.add(arch);
  }
}

// ---------------------------------------------------------------------------
export function buildPlaces() {
  const root = new THREE.Group();
  root.name = 'places';
  for (const p of L.places) {
    const g = new THREE.Group();
    g.name = p.id;
    const fn = B[p.id];
    if (!fn) continue;
    fn(p, g, levels[p.id]);
    if (g.userData.world) { root.add(g.userData.world); continue; }
    let y = levels[p.id] ?? heightAt(p.x, p.z);
    if (['ouxiang', 'zhuijin', 'xingye', 'dicui'].includes(p.id)) y = 0;
    if (p.id === 'qinfangting' || p.id === 'liaoting' || p.id === 'qinfangzha' || p.id === 'fengyao') y = 0;
    g.position.set(p.x, y, p.z);
    g.rotation.y = p.rot || 0;
    root.add(g);
  }
  gardenWall(root);
  flora.push(...lateFlora);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.keepSeparate || !!o.userData.shadow; o.receiveShadow = true; } });
  return root;
}

// Collision segments in world xz, gathered from walls/halls after the scene is placed.
export function collectColliders(root) {
  root.updateMatrixWorld(true);
  const segs = [];
  const v = new THREE.Vector3();
  const pushBox = (mesh) => {
    const bb = mesh.geometry.boundingBox || (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox);
    const c = [[bb.min.x, bb.min.z], [bb.max.x, bb.min.z], [bb.max.x, bb.max.z], [bb.min.x, bb.max.z]].map(([x, z]) => {
      v.set(x, 0, z).applyMatrix4(mesh.matrixWorld); return [v.x, v.z];
    });
    for (let i = 0; i < 4; i++) segs.push([...c[i], ...c[(i + 1) % 4]]);
  };
  for (const owner of colliderOwners) {
    owner.traverse((o) => {
      if (!o.isMesh || o.geometry.type !== 'BoxGeometry') return;
      const p = o.geometry.parameters;
      // wall bodies and hall platforms are the tallest/largest boxes; use thick boxes only
      if (p.height > 1.5 && (p.width > 1.5 || p.depth > 1.5)) pushBox(o);
    });
  }
  return segs;
}
