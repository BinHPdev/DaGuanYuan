// Builders for the pond district (moved verbatim from places.js).
/* eslint-disable no-unused-vars */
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
import {
  B, BAMBOO, P, addFlora, addProp, animatedTextures, bambooTexture, carvedText, collide, colliderOwners, crawlVines, flora, inscription, label, labels, lateFlora, levels, place, props, rockery, sdfGrad, sdfTop, toWorld, tuftGeometry, vineLeafTexture, wineFlag,
} from './_kit.js';


import { pondBridge, waistBridge } from './pondBridges.js';

function footbridge(points, options = {}) {
  return pondBridge(points, { wood: oldWoodMat(), stone: MAT.stone, rail: MAT.redRail, ...options });
}

// One intermediate stone tread at each high sill. Geometry and walking surface share bounds.
function tread(g, x, z, w, d, y, h) {
  const stone = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MAT.stone);
  stone.position.set(x, y + h / 2, z);
  stone.userData.walkSlab = { w, d, h };
  g.add(stone);
}

B.zhuijin = (p, g) => {
  const isle = new THREE.Mesh(new THREE.CylinderGeometry(9, 10.5, 2.4, 20), MAT.stone);
  isle.position.y = -0.4; isle.scale.z = 0.8; g.add(isle);
  const grass = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 8.8, 0.1, 20), new THREE.MeshStandardMaterial({ color: '#6f8c42' }));
  grass.position.y = 0.85; grass.scale.z = 0.8; g.add(grass);
  const lou = A.lou({ w: 10, d: 7, h1: 3.4, h2: 3.2, bays: 3, roofType: 'xieshan', plaque: '綴錦樓' });
  lou.position.y = 0.3; g.add(collide(lou));
  furnish('zhuijin', lou.children.find(o => o.userData.walkHall), { w: 10, d: 7, h: 3.4, platform: 0.6 });
  A.addPlaque(g, p.plaque, { y: 3.22, z: 3.85, width: 2.4 });
  // Turn towards the north bank after leaving 紫菱洲. The former last span stopped in the pond.
  g.add(footbridge([[0, 7], [-3, 10], [-8, 7], [-11, 8], [-16, 5]], { y: 0.73 }));
  flora.push({ type: 'lotus', x: p.x - 8, z: p.z + 10, n: 80, r: 12 });
  label(p, 14);
};

B.ouxiang = (p, g) => {
  // 盖在池中，四面有窗，左右有曲廊可通，亦是跨水接岸，后面又有曲折竹桥暗接
  const plat = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 10), MAT.stone); plat.position.y = 0.7; g.add(plat);
  for (const x of [-6, -2, 2, 6]) for (const z of [-4, 0, 4]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.4, 8), MAT.stone); c.position.set(x, -0.6, z); g.add(c); }
  const h = A.hall({ w: 10, d: 6.5, h: 3.4, bays: 3, roofType: 'xieshan', wallMat: MAT.lattice, platform: 0.3, plaque: p.plaque, couplet: p.couplet, paint: 'su', lattice: 'guibei' });
  furnish('ouxiang', h, { w: 10, d: 6.5, h: 3.4, platform: 0.3 });
  h.position.y = 0.95; g.add(collide(h));
  tread(g, 0, 4.04, 2.8, 0.38, 0.95, 0.15);
  // Open the waterside rails at both landings, leaving a clear apron in front of the hall.
  for (const line of [
    [[-7, -1.25], [-7, -5], [7, -5], [7, 5], [4.15, 5]],
    [[1.85, 5], [-7, 5], [-7, 1.25]],
  ]) {
    const bal = A.balustrade(line, { mat: MAT.redRail, h: 0.8 });
    bal.position.y = 0.95; g.add(bal);
  }
  const path = [[-7, 0], [-14, 0], [-17, 6], [-25, 8], [-27, 8.5]];
  const cl = A.corridor(path);
  cl.position.y = 0.6;
  cl.userData.walkBridge = { points: path, w: 2.4, y: 0.3 };
  g.add(cl);
  // 廊柱落在横向石梁两端，墩位跟随 corridor 的分间，末跨共用岸台。
  for (let i = 1; i < path.length; i++) {
    const [x,z] = path[i-1], dx = path[i][0]-x, dz = path[i][1]-z;
    const bays = Math.max(1, Math.round(Math.hypot(dx,dz)/3));
    const angle = -Math.atan2(dz,dx);
    for (let j = i === 1 ? 1 : 0; j < bays; j++) {
      const cx = x + j*dx/bays, cz = z + j*dz/bays;
      const support = new THREE.Group();
      support.position.set(cx,0,cz);
      support.rotation.y = angle;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46,0.24,2.78),MAT.stone);
      cap.position.y = 0.48; support.add(cap);
      for (const side of [-1,1]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.26,2.45,10),MAT.stone);
        pier.position.set(0,0.36-2.45/2,side*0.97);
        support.add(pier);
      }
      g.add(support);
    }
  }
  g.add(footbridge([[3, 5], [5, 12], [-2, 18], [-8, 26], [-9, 28]], { bamboo: BAMBOO.dry, y: 0.69 }));
  flora.push({ type: 'lotus', x: p.x + 14, z: p.z - 4, n: 220, r: 18 });
  flora.push({ type: 'osmanthus', x: p.x - 30, z: p.z + 10, n: 2, r: 2 }); // 那山坡下两棵桂花
  label(p, 10);
};

B.luxue = (p, g) => {
  // 一带几间，茅檐土壁，槿篱竹牖
  const h = A.hall({ w: 13, d: 5.5, h: 2.7, bays: 4, roofType: 'thatch', roofMat: MAT.thatch, wallMat: MAT.wallMud, colMat: MAT.columnPlain,
    beamMat: MAT.beamPlain, latticeMat: MAT.latticeGreen, platform: 0.4, platMat: MAT.wallMud, roofH: 2.6, rustic: true, steps: false });
  furnish('luxue', h, { w: 13, d: 5.5, h: 2.7, platform: 0.4 });
  g.add(collide(h));
  A.addPlaque(h, p.plaque, { y: 2.2, z: 3.1, width: 2.4, bg: '#4a3a24', fg: '#e3d3a2' });
  A.addPlaque(h, '荻蘆夜雪', { y: 2.2, z: 3.1, x: 4.4, width: 2.0, bg: '#4a3a24', fg: '#e3d3a2' }); // 第十八回四字匾之一（位置为推测）
  // 第四十九回：丫鬟婆子正在那里扫雪开径
  addProp(p, 'yahuan_sweep', -5, 8.5, 1.55, 0.6);
  // 两个篱门分别迎向来径和藕香榭竹桥。
  g.add(A.fence([[-9,6],[-1.45,6]], {mat:MAT.wood}));
  g.add(A.fence([[1.45,6],[9,6],[9,-5]], {mat:MAT.wood}));
  // 四面都是芦苇掩覆，一条去径逶迤穿芦度苇过去，便是藕香榭的竹桥了
  for (const [dx, dz, n, r] of [[0, -8, 220, 12], [10, -15, 140, 9], [-13, 0, 140, 7], [13, 2, 130, 7], [-8, 9, 100, 6], [9, 10, 100, 6]]) flora.push({ type: 'reed', x: p.x + dx, z: p.z + dz, n, r });
  label(p, 8);
};

B.dicui = (p, g) => {
  // 盖造在池中水上，四面雕镂槅子糊着纸；四面俱是游廊曲桥
  const plat = new THREE.Mesh(new THREE.BoxGeometry(7, 0.5, 7), MAT.stone); plat.position.y = 0.7; g.add(plat);
  for (const x of [-3, 3]) for (const z of [-3, 3]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 2.4, 8), MAT.stone); c.position.set(x, -0.6, z); g.add(c); }
  const h = A.hall({ w: 4.6, d: 4.6, h: 3.0, bays: 1, roofType: 'xieshan', wallMat: MAT.lattice, platform: 0.3, plaque: p.plaque, steps: false, lanterns: 'palace', paint: 'su', lattice: 'binglie' });
  furnish('dicui', h, { w: 4.6, d: 4.6, h: 3, platform: 0.3 });
  h.position.y = 0.95; g.add(collide(h));
  tread(g, 0, 3.075, 2.85, 0.35, 0.95, 0.15);
  tread(g, 0.15, 3.69, 1.8, 0.38, 0.6, 0.175);
  g.add(footbridge([[0, 3.5], [3, 7], [-1, 10], [2, 13.5]]));
  // West approach bends south to meet the west bank of the feeder stream.
  g.add(footbridge([[-3.5, 0], [-8, 2], [-12, -1], [-17, 1], [-20, 5], [-18, 10], [-20, 13]], { y: 0.67 }));
  addProp(p, 'baochai_fan', 2.2, 14.5, 1.6, 0.8);
  flora.push({ type: 'shaoyao', x: p.x + 4, z: p.z + 19, n: 40, r: 4 });
  label(p, 8);
};

B.fengyao = (p, g) => {
  waistBridge(g, oldWoodMat(), MAT.stone);
  label(p, 5);
};
