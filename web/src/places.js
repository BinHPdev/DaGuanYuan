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
import {
  B, BAMBOO, P, addFlora, addProp, animatedTextures, bambooTexture, carvedText, collide, colliderOwners, crawlVines, flora, inscription, label, labels, lateFlora, levels, place, props, rockery, sdfGrad, sdfTop, toWorld, tuftGeometry, vineLeafTexture, wineFlag,
} from './places/_kit.js';
import './places/axis.js';
import './places/southwest.js';
import './places/northwest.js';
import './places/east.js';
import './places/pond.js';
export { flora, props, labels, animatedTextures };


// Register terrain flattening for every footprint BEFORE the terrain mesh is built.
const FOOT = {
  zhengmen: [14, 8], xiaoxiang: null, daoxiang: null, hengwu: null, yihong: null, qiushuang: null, liaofeng: null,
  zhengdian: [40, 30], paifang: [10, 5], longcui: [12, 12], tubi: [10, 8], luxue: [10, 7], houmen: [5, 4], huajing: [0, 0], jiayin: null,
};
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

// Whole-garden enclosure: 雪白粉墙，下面虎皮石，随势砌去.
function gardenWall(root) {
  const [x0, x1] = L.bounds.x, [z0, z1] = L.bounds.z;
  const segs = [
    { pts: [[x0, z1], [x0, z0]], gaps: [] },
    { pts: [[x0, z0], [x1, z0]], gaps: [] },
    { pts: [[x1, z0], [x1, z1]], gaps: [[0, (-132 - z0 - 6) / (z1 - z0), (-132 - z0 + 6) / (z1 - z0)], [0, (122 - z0 - 6) / (z1 - z0), (122 - z0 + 6) / (z1 - z0)]] },
    // The entrance has five 4.1 m bays and a 0.15 m outer cheek on each side.
    { pts: [[x1, z1], [x0, z1]], gaps: [[0, (x1 - 153) / (x1 - x0), (x1 - 147) / (x1 - x0)], [0, (x1 - 10.4) / (x1 - x0), (x1 + 10.4) / (x1 - x0)]] },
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
    if (p.id === 'qinfangting' || p.id === 'liaoting' || p.id === 'qinfangzha' || p.id === 'fengyao' || p.id === 'zhedai') y = 0;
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
      const {furnitureRadius:r,screenWidth:w}=o.userData;
      if (r || w) {
        const n=r ? 12 : 1;
        let prev;
        for (let i=0;i<=n;i++) {
          const a=i*2*Math.PI/n;
          v.set(r ? r*Math.cos(a) : (i-0.5)*w,0,r ? r*Math.sin(a) : 0).applyMatrix4(o.matrixWorld);
          if (prev) segs.push([...prev,v.x,v.z]);
          prev=[v.x,v.z];
        }
      }
      if (!o.isMesh || o.geometry.type !== 'BoxGeometry') return;
      const p = o.geometry.parameters;
      // wall bodies and hall platforms are the tallest/largest boxes; use thick boxes only
      if (p.height > 1.5 && (p.width > 1.5 || p.depth > 1.5)) pushBox(o);
    });
  }
  return segs;
}
