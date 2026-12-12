// Builders for the southwest district (moved verbatim from places.js).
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


B.xiaoxiang = (p, g, lv) => {
  const { w, d } = p;
  collide(g.add(A.enclosure(w, d, { h: 3.2, gateW: 3.4 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3.4, d: 2.4, plaque: '瀟湘館', colMat: MAT.columnGreen });
  gh.position.z = d / 2; g.add(gh);
  // 一明两暗 small three-bay hall
  const main = A.hall({ w: 10, d: 6, h: 3.3, bays: 3, roofType: 'juanpeng', colMat: MAT.columnGreen, latticeMat: MAT.latticeGreen, plaque: p.plaque, couplet: p.couplet,
    lanterns: false, hangMat: MAT.hangLatticeGreen, sillMat: MAT.wall, paint: 'su', lattice: 'binglie', tone: 'green' });
  furnish('xiaoxiang', main, { w: 10, d: 6, h: 3.3, platform: 0.6 });
  // 第十七回贾政：'若能月夜坐此窗下读书，不枉虚生一世' — 黛玉 reads by the window
  addProp(p, 'daiyu_read', 0.7, -3.6, 1.3, 0.2, (levels.xiaoxiang ?? heightAt(p.x, p.z)) + 0.6);
  main.position.z = -3; g.add(collide(main));
  // 曲折游廊 from gate to hall
  g.add(A.corridor([[-1.5, d / 2 - 2], [-6, 9], [-6, 3], [-4, 1.2]], { colMat: MAT.columnGreen }));
  // 后院: two little 退步 rooms, pear + banana
  const back = A.hall({ w: 6, d: 4, h: 2.8, bays: 2, roofType: 'yingshan', colMat: MAT.columnGreen, latticeMat: MAT.latticeGreen, platform: 0.4,
    plaque: '梨花春雨', lanterns: false, hangMat: MAT.hangLatticeGreen, paint: 'su', lattice: 'binglie', tone: 'green' }); // 第十八回所列四字匾之一，置于梨花后院（位置为推测）
  // 院内卵石路由 terrain.js 铺在苔地上，东支过泉处架一块石板。
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.13, 1.04), MAT.stone);
  slab.position.set(4.8, 0.205, 5.77); slab.rotation.y = 0.49;
  slab.userData.walkSlab = { w: 1.68, d: 1.04, h: 0.13 }; g.add(slab);
  back.position.set(6, 0, -d / 2 + 4); g.add(collide(back));
  furnish('tuiwu', back, { w: 6, d: 4, h: 2.8, platform: 0.4 });
  addFlora(p, 'pear', -7, -d / 2 + 5, 2, 2);
  addFlora(p, 'banana', -0.6, -d / 2 + 4, 3, 1.25);
  // 后院墙下忽开一隙，得泉一派，开沟仅尺许，灌入墙内，绕阶缘屋至前院，盘旋竹下而出
  const spring = new THREE.CatmullRomCurve3([
    [-3, -d / 2 + 0.3], [-3.5, -d / 2 + 3], [-1, -7.4], [3, -7.2], [6.25, -6], [6.3, -2.5], [5.6, 1.2], [3.5, 3], [5, 6], [8.5, 7.5],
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
  // 竹夹路，廊内、泉沟及后院退步留空。院门外分林，正对匾额留一线。
  for (const [x, z, n, r] of [
    [-10.9, 4.4, 67, 3.1], [-10, 11, 64, 3.6], [-10.1, -3.4, 52, 3.6],
    [-2.5, 4.2, 26, 1.55], [-2, 12.5, 22, 1.5], [3.85, 13.4, 19, 0.85],
    [11.1, 3.2, 54, 2.7], [11.6, -3.8, 46, 2.6], [12.4, 10.7, 32, 1.9],
    [-7.8, 23.5, 118, 5.35], [8.5, 23, 116, 5.4],
    [-21, 7, 128, 5.6], [-21, -6, 137, 5.7], [21, 5, 122, 5.6], [21, -8, 131, 5.6],
    [-7, -23, 96, 5.5], [5, -23, 102, 5.6],
  ]) addFlora(p, 'bamboo', x, z, n, r);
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
  const wing = { w: 7, d: 5.5, h: 2.7, platform: 0.3 };
  furnish('liangfang', hut(-12, -2, 7, Math.PI / 2), wing);
  furnish('nongju', hut(12, 0, 7, -Math.PI / 2), wing);
  // 两溜青篱
  g.add(A.fence([[-w / 2 - 3, d / 2 + 2], [-4, d / 2 + 3], [-2, d / 2 + 8]], { mat: BAMBOO.fence }));
  g.add(A.fence([[w / 2 + 3, d / 2 + 2], [4, d / 2 + 3], [2, d / 2 + 8]], { mat: BAMBOO.fence }));
  // 土井 + 桔槔
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 0.7, 12, 1, true), MAT.stone);
  const [wx, wz] = [w / 2 + 6, d / 2 + 4];
  // The well may sit on a slope outside the flattened court; anchor its mechanism to the same datum.
  const wellY = heightAt(...toWorld(p, wx, wz)) - levels[p.id];
  well.position.set(wx, wellY + 0.35, wz); g.add(well);
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.63, 0.82, 12), MAT.stone);
  rim.rotation.x = -Math.PI / 2; rim.position.set(wx, wellY + 0.7, wz); g.add(rim);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.63, 0.66, 12), MAT.dark);
  shaft.position.set(wx, wellY + 0.36, wz); g.add(shaft);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3, 6), MAT.wood); post.position.set(wx + 2, wellY + 1.5, wz); g.add(post);
  const sweep = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 6, 6), MAT.wood);
  sweep.rotation.z = 1.2;
  // Align one end with the shaft and pin the beam to the top of the post.
  const sn = Math.sin(1.2), cs = Math.cos(1.2);
  sweep.position.set(wx + 3 * sn, wellY + 3 - (3 - 2 / sn) * cs, wz); g.add(sweep);
  const ropeH = sweep.position.y + 3 * cs - wellY - 0.71;
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, ropeH, 6), BAMBOO.fence);
  rope.position.set(wx, wellY + 0.71 + ropeH / 2, wz); g.add(rope);
  const weight = new THREE.Mesh(new THREE.DodecahedronGeometry(0.23), MAT.stone);
  weight.position.set(wx + 5.8 * sn, sweep.position.y - 2.8 * cs, wz); g.add(weight);
  // 酒幌, 石碣
  const flag = wineFlag(p.plaque); flag.position.set(-w / 2 - 3, 0, d / 2 + 4); g.add(flag);
  addProp(p, 'bei', 6, d / 2 + 6, 2.2, 0);
  // 石碣 inscription (路旁有一石碣，亦为留题之备)
  const tx = T.coupletTexture('稻香村', { bg: '#8d8a80', fg: '#2b2a26', border: '#8d8a80' });
  const ins = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5 / tx.userData.aspect), new THREE.MeshStandardMaterial({ map: tx }));
  ins.userData.keepSeparate = true; ins.position.set(6, 1.35, d / 2 + 6.38); g.add(ins);
  // 鹅鸭鸡类 pen and a vegetable plot fence
  g.add(A.fence([[9, 8], [9, 6], [17, 6], [17, 14], [9, 14], [9, 9.4]], { h: 0.9, mat: BAMBOO.fence }));
  for (let row = 0; row < 5; row++) for (let cell = 0; cell < 10; cell++)
    addFlora(p, 'crops', 10 + cell * 0.66, 7 + row * 1.48, 1, 0.09);
  // 几百株杏花, 桑榆槿柘
  // 杏林围在泥墙外，空出三间茅屋、鸡场和酒幌前的来路。
  for (const [x, z, n, r] of [[-27,-7,13,6],[-14,-23,13,5.5],[0,-24,16,6],[14,-23,12,5],
    [27,-8,14,6],[11,26,10,6],[-11,26,11,6]]) addFlora(p, 'apricot', x, z, n, r);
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
    place(pg, x, z, rot);
    // Flowers follow the two beams, at a fixed height above the trellis even on a slope.
    for (const side of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.09), BAMBOO.live);
      beam.position.set(0, 2.56, side * 1.3); pg.add(beam);
      for (let i = 0; i < len; i++) {
        const [fx, fz] = toWorld({ x, z, rot }, i + 0.5 - len / 2, side * 0.85);
        flora.push({ type: flower, x: fx, z: fz, n: 2, r: 0.5, onTop: pg.position.y + 2.66 - heightAt(fx, fz) });
      }
    }
    return pg;
  };
  const root = new THREE.Group();
  root.add(pergola(-133, -14, 12, 0.3, 'tumi'));
  root.add(pergola(-131, -28, 10, -0.1, 'muxiang'));
  const pav = A.pavilion({ n: 6, r: 2.2, h: 3, plaque: '牡丹亭' });
  place(pav, -118, -38, 0.6); root.add(collide(pav));
  for (const [x, z] of [[-123,-38],[-117,-43],[-113,-39]]) flora.push({ type: 'peony', x, z, n: 20, r: 2.2 });
  flora.push({ type: 'shaoyao', x: -138, z: -44, n: 80, r: 6 });
  const rose = A.wall([[-3, 4], [-3, -4], [5, -4], [5, 4]], { h: 2.2, t: 0.4, baseH: 0.4 });
  place(rose, -116, -56, 0.3); root.add(rose);
  flora.push({ type: 'rose', x: -115, z: -56, n: 70, r: 3.5 });
  flora.push({ type: 'banana', x: -108, z: -64, n: 14, r: 5 });
  // this group is placed in world coords directly
  g.userData.world = root;
  labels.push({ place: p, pos: new THREE.Vector3(p.x, heightAt(p.x, p.z) + 8, p.z) });
};
