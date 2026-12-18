// Shared helpers and side-channel arrays for the per-district builders (moved verbatim from places.js).
import * as THREE from 'three';
import L from '../layout.json';
import * as A from '../arch.js';
import { MAT } from '../arch.js';
import { heightAt, addFlat, GROUND } from '../terrain.js';
import * as T from '../textures.js';
import { furnish } from '../interiors.js';
import { taihuRock, rockMaterial, rockVariants, massifGeometry, mirrorStoneGeometry } from '../rocks.js';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stoneArchBridge, masonry, oldWoodMat } from '../details.js';


export const flora = [];   // {type, x, z, n, r} or {type, pts:[[x,z]...]}
export const props = [];   // {model, x, y, z, rot, height}
export const labels = [];
export const animatedTextures = []; // [texture, speed] scrolled each frame by main.js  // {place, pos: Vector3}
export const colliderOwners = []; // objects whose userData marks collision geometry
export const lateFlora = [];      // flora requests appended after all places (keeps the seeded scatter elsewhere stable)

export const P = Object.fromEntries(L.places.map((p) => [p.id, p]));
export const levels = {};

// Helpers -------------------------------------------------------------------
// Bamboo as it really weathers: culms go from grey-green to straw and then grey-brown, with darker
// nodes every 30–40 cm. MAT.bamboo (a flat #8a9a50) read as fluorescent plastic, so the bamboo
// structures built here use these instead.
export function bambooTexture(base, node, rings = 4) {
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
export const BAMBOO = {
  dry: new THREE.MeshStandardMaterial({ map: bambooTexture('#86704a', '#4e3e26'), roughness: 0.75 }),      // 枯竹: 藕香榭竹桥, 凹晶馆竹栏
  live: new THREE.MeshStandardMaterial({ map: bambooTexture('#7d8255', '#585a36'), roughness: 0.65 }),     // cut green culms gone olive: 花障, 架
  fence: new THREE.MeshStandardMaterial({ map: bambooTexture('#8c7d58', '#5f5236', 6), roughness: 0.8 }),  // weathered 篱
};
export function place(obj, x, z, rot = 0, y) {
  obj.position.set(x, y ?? heightAt(x, z), z);
  obj.rotation.y = rot;
  return obj;
}
// local (x,z) of a group at (ox,oz,rot) -> world
export function toWorld(p, lx, lz) {
  const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0);
  return [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
}
export function addFlora(p, type, lx, lz, n, r) { const [x, z] = toWorld(p, lx, lz); flora.push({ type, x, z, n, r }); }
export function addProp(p, model, lx, lz, height, rot = 0, y) {
  const [x, z] = toWorld(p, lx, lz);
  props.push({ model, x, z, y: y ?? heightAt(x, z), rot: (p.rot || 0) + rot, height, place: p.id });
}
export function label(p, top) { labels.push({ place: p, pos: new THREE.Vector3(p.x, (levels[p.id] ?? heightAt(p.x, p.z)) + top, p.z) }); }
export function collide(obj) { colliderOwners.push(obj); return obj; }

// White stone tablet with an inscription (镜面白石 / 石碣).
export function inscription(text, w = 2.2) {
  const t = T.plaqueTexture(text, { bg: '#e9e6dc', fg: '#3a3a3a' });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / t.userData.aspect), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 })); // lit like the stone it is set into (no self-glow)
  m.userData.keepSeparate = true;
  return m;
}

// Wine flag (酒幌) on a bamboo pole.
export function wineFlag(text) {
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
export const B = {};

// Engraved inscription on stone: dark-filled characters cut into the face (transparent canvas).
export function carvedText(text, w = 2.6, fill = '#26302a') {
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
export function rockery(variants) {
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
export function sdfTop(sdf, x, z, y0, y1 = -0.5) {
  for (let y = y0; y > y1; y -= 0.12) if (sdf(x, y, z) < 0) return y;
  return null;
}
export function sdfGrad(sdf, x, y, z, e = 0.05) {
  const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}
// Small ivy-like leaf (alpha card).
export let _leafTex = null;
export function vineLeafTexture() {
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
export function crawlVines(sdf, starts, rnd) {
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
export let _tuftGeo = null;
export function tuftGeometry() {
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
