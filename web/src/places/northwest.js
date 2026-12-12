// Builders for the northwest district (moved verbatim from places.js).
/* eslint-disable no-unused-vars */
import * as THREE from 'three';
import L from '../layout.json';
import * as A from '../arch.js';
import { MAT } from '../arch.js';
import { heightAt, addFlat, GROUND } from '../terrain.js';
import * as T from '../textures.js';
import { furnish, moonFeast } from '../interiors.js';
import { taihuRock, rockMaterial, rockVariants, massifGeometry, mirrorStoneGeometry } from '../rocks.js';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stoneArchBridge, masonry, oldWoodMat } from '../details.js';
import {
  B, BAMBOO, P, addFlora, addProp, animatedTextures, bambooTexture, carvedText, collide, colliderOwners, crawlVines, flora, inscription, label, labels, lateFlora, levels, place, props, rockery, sdfGrad, sdfTop, toWorld, tuftGeometry, vineLeafTexture, wineFlag,
} from './_kit.js';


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
  const main = A.hall({ w: 15, d: 7, h: 3.5, bays: 5, roofType: 'juanpeng', corridor: 1.4, colMat: MAT.columnGreen, lanterns: false, paint: 'plain', lattice: 'binglie', tone: 'green',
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
      // tread stones stay slab-like (≤ 0.85 m thick): a deep bank used to stretch the bottom one into a tall box
      const sy = Math.min(0.85 / H, Math.max(0.22, (top - Math.max(ground, -lv - 0.6) + 0.2) / H));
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

B.liaofeng = (p, g) => {
  const { w, d } = p;
  collide(g.add(A.enclosure(w, d, { h: 3.2, gateW: 3 })) && g.children.at(-1));
  const gh = A.gateHouse({ w: 3, d: 2.2, plaque: '蓼風軒' }); gh.position.z = d / 2; g.add(gh);
  const main = A.hall({ w: 10, d: 6, h: 3.3, bays: 3, roofType: 'juanpeng', plaque: '暖香塢', paint: 'su', lattice: 'bubujin' }); main.position.z = -4; g.add(collide(main));
  furnish('liaofeng', main, { w: 10, d: 6, h: 3.3, platform: 0.6 });
  addFlora(p, 'plum', 5.4, 3, 1, 0.2);
  addFlora(p, 'plum', 8.2, 5.5, 1, 0.2);
  label(p, 10);
};

B.aojing = (p, g) => {
  const h = A.hall({ w: 8, d: 5, h: 2.9, bays: 3, roofType: 'juanpeng', plaque: p.plaque, platform: 0.5, paint: 'plain', lattice: 'binglie' });
  // The ground falls away sharply towards the pond. Carry the front apron on stone
  // piles and turn its entry steps towards the higher western bank.
  const apron = 0.55;
  h.position.y = apron; g.add(collide(h));
  furnish('aojing', h, { w: 8, d: 5, h: 2.9, platform: 0.5 });
  function slab(x, y, z, w, d, thickness) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), MAT.stone);
    m.position.set(x, y - thickness / 2, z);
    m.userData.walkSlab = { w, d, h: thickness };
    g.add(m);
  }
  slab(-1, apron, 4.5, 13, 2.8, 0.32);
  slab(0, apron - 0.01, 0, 9.2, 6.2, 1.45);
  for (const x of [-6.8, -4, -1.2, 1.6, 4.6]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.64, 3.9, 0.64), MAT.stone);
    pier.position.set(x, apron - 2.27, 5.35); g.add(pier);
  }
  for (let i = 0; i < 4; i++) slab(-7.5 - (i + 0.5) * 0.4, apron - (i + 1) * 0.17, 4.3, 0.4, 2.4, 2);
  const bal = A.fence([[-7.5, 5.8], [5.4, 5.8], [5.4, 3.1]], { mat: BAMBOO.dry });
  bal.position.y = apron; g.add(bal);
  label(p, 8);
};

B.tubi = (p, g) => {
  // 山之高脊 … 敞厅；厅前平台
  const terr = new THREE.Mesh(new THREE.BoxGeometry(16, 0.6, 7), MAT.stone); terr.position.set(0, 0.3, 6); terr.userData.walkSlab = { w: 16, d: 7, h: 0.6 }; g.add(terr);
  const h = A.hall({ w: 12, d: 7, h: 3.6, bays: 3, roofType: 'xieshan', frontOpen: true, sideWalls: false, plaque: '凸碧山莊', paint: 'xuanzi' });
  g.add(collide(h));
  for (const side of [-1, 1]) {
    const bal = A.balustrade([[side*8, 2.5], [side*8, 9.5], [side*1.6, 9.5]]);
    bal.position.y = 0.6; g.add(bal);
  }
  for (let i=0; i<3; i++) {
    const h = 0.15 * (3-i);
    const step = new THREE.Mesh(new THREE.BoxGeometry(3, h, 0.4), MAT.stone);
    step.position.set(0,h/2,9.7+i*0.4);
    step.userData.walkSlab = {w:3, d:0.4, h};
    g.add(step);
  }
  moonFeast(h);
  furnish('tubi', h, { w: 12, d: 7, h: 3.6, platform: 0.6 });
  // Keep the ridge pines clear of the open hall and its moon-viewing terrace.
  for (const [x, z] of [[-11,-3],[-8,-9],[-3,-12],[3,-10],[9,-8],[12,-2]])
    addFlora(p, 'pine', x, z, 1, 0.45);
  label(p, 10);
};

B.jiayin = (p, g) => {
  // 第七十五回：嘉蔭堂前月台上，焚著斗香，秉著風燭……賈母且在嘉蔭堂中吃茶少歇……方扶著人上山來……從下逶迤而上，
  // 不過百余步，至山之峰脊上，便是這座敞廳（凸碧山庄）。A five-bay hall at the foot of the 大主山, facing the
  // pond, with a stone 月台 before it; the hill path to 凸碧山庄 starts at its west end.
  const h = A.hall({ w: 15, d: 7.5, h: 3.7, bays: 5, roofType: 'xieshan', plaque: p.plaque, paint: 'su', lattice: 'bubujin', lanterns: 'palace', platform: 0.75, platMat: MAT.stone });
  h.position.z = -2.4; g.add(collide(h));
  furnish('jiayin', h, { w: 15, d: 7.5, h: 3.7, platform: 0.75 });
  // 月台: dressed-stone terrace one step below the hall platform, coursed blocks round its edge
  const K = masonry();
  const tw = 11, td = 4.2, ty = 0.55, tz = 3.6;
  for (const sz of [-1, 1]) K.wall(-tw / 2, tw / 2, -0.4, ty - 0.2, tz + sz * (td / 2 - 0.2), 0.4, { course: 0.32, cap: true });
  const side = masonry();
  side.wall(-td / 2 + 0.4, td / 2 - 0.4, -0.4, ty - 0.2, 0, 0.4, { course: 0.32 });
  for (const sx of [-1, 1]) { const m = side.build(); m.rotation.y = Math.PI / 2; m.position.set(sx * (tw / 2 - 0.2), 0, tz); g.add(m); }
  g.add(K.build());
  const top = A.pavement(tw - 0.6, td - 0.6, MAT.paving); top.position.set(0, ty - 0.12, tz); top.userData.walkSlab = { w: tw, d: td, h: 0.24 }; g.add(top);
  const fill = new THREE.Mesh(new THREE.BoxGeometry(tw - 0.7, ty + 0.4, td - 0.7), MAT.stone); fill.position.set(0, (ty - 0.4) / 2 - 0.04, tz); g.add(fill);
  for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(3.2, ty - k * 0.18, 0.34), MAT.stone); st.position.set(0, (ty - k * 0.18) / 2, tz + td / 2 + 0.17 + k * 0.34); st.userData.walkSlab = {w:3.2,d:0.35,h:ty-k*0.18}; g.add(st); }
  // 斗香 incense stand on the terrace (中秋)
  const ding = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.5, 12), new THREE.MeshStandardMaterial({ color: '#4a4136', metalness: 0.5, roughness: 0.55 }));
  ding.position.set(0, ty + 0.25, tz + 0.4); g.add(ding);
  addFlora(p, 'pine', -12, -8, 1, 0.25);
  addFlora(p, 'pine', -13, -2, 1, 0.25);
  addFlora(p, 'osmanthus', 11, -6, 1, 0.25);
  addFlora(p, 'osmanthus', 10.7, -1.5, 1, 0.25); // 中秋：桂花
  label(p, 10);
};

// 折带朱栏板桥 —— 第十七回「忽見柳陰中又露出一個折帶朱欄板橋來，度過橋去，諸路可通，便見一所清涼瓦舍」。
// Three plank spans folded in plan, laid low over the 西溪 (deck 0.45 m above the water) on stone piers,
// with a vermilion 寻杖 railing (0.9 m) and stone treads down to each bank. Spans the stream square to
// its flow, on the 蓼汀花溆 → 蘅芜苑 path.
B.zhedai = (p, g) => {
  const st = L.water.streams[1].pts;
  // the stream segment under the bridge
  let best = 0, bd = Infinity;
  for (let i = 0; i < st.length - 1; i++) {
    const [ax, az] = st[i], [bx, bz] = st[i + 1], l2 = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / l2));
    const d = Math.hypot(p.x - ax - t * (bx - ax), p.z - az - t * (bz - az));
    if (d < bd) { bd = d; best = i; }
  }
  const [ax, az] = st[best], [bx, bz] = st[best + 1];
  const flow = Math.atan2(bz - az, bx - ax);
  const yaw = -(flow + Math.PI / 2) - (p.rot || 0);       // local +x runs across the stream
  // The north end stands 1.25 m above the south bank. Grade the three spans together
  // so the original red rails and the boards clear both banks.
  const W = 1.8, DECK = 1.94, RAIL = 0.9, grade = 0.085;
  const pts = [[-7.4, 0.3], [-2.6, 1.8], [2.5, -1.7], [7.4, -0.2]]; // 三折
  const parts = { red: [], wood: [], stone: [] };
  const Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), Yax = new THREE.Vector3(0, 1, 0);
  const put = (list, geo, x, y, z, ry = 0) => { geo.applyMatrix4(Mx.compose(V.set(x, y, z), Q.setFromAxisAngle(Yax, ry), S1)); list.push(geo); };
  const bx_ = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0), a = -Math.atan2(z1 - z0, x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const c = Math.cos(a), s = Math.sin(a);
    const at = (u, v) => [cx + u * c + v * s, cz - u * s + v * c]; // segment-local (u along, v across) → bridge-local
    // deck: transverse planks over two stringers
    const nP = Math.round((len + 0.2) / 0.3);
    for (let k = 0; k < nP; k++) {
      const u = -len / 2 - 0.1 + (k + 0.5) * ((len + 0.2) / nP), [x, z] = at(u, 0);
      put(parts.wood, bx_(((len + 0.2) / nP) - 0.025, 0.07, W + 0.1), x, DECK - 0.035 + ((k * 37) % 5) * 0.003, z, a);
    }
    for (const v of [-W / 2 + 0.18, W / 2 - 0.18]) { const [x, z] = at(0, v); put(parts.wood, bx_(len + 0.3, 0.22, 0.16), x, DECK - 0.18, z, a); }
    // vermilion railing: 望柱 every ~1.3 m, 寻杖 (top rail), 中枋, 地栿 and short 栏杆 bars between
    for (const v of [-W / 2 + 0.05, W / 2 - 0.05]) {
      const n = Math.max(2, Math.round(len / 1.3));
      for (let k = 0; k <= n; k++) {
        if (i > 0 && k === 0) continue; // shared post at the fold
        const [x, z] = at(-len / 2 + (k / n) * len, v);
        put(parts.red, bx_(0.11, RAIL + 0.12, 0.11), x, DECK + (RAIL + 0.12) / 2, z, a);
        put(parts.red, bx_(0.15, 0.06, 0.15), x, DECK + RAIL + 0.15, z, a);
      }
      const [x, z] = at(0, v);
      put(parts.red, bx_(len, 0.075, 0.09), x, DECK + RAIL - 0.04, z, a);
      put(parts.red, bx_(len, 0.07, 0.06), x, DECK + 0.42, z, a);
      put(parts.red, bx_(len, 0.08, 0.1), x, DECK + 0.04, z, a);
      const nb = Math.round(len / 0.32);
      for (let k = 1; k < nb; k++) { const [bx2, bz2] = at(-len / 2 + (k / nb) * len, v); put(parts.red, bx_(0.035, 0.42, 0.035), bx2, DECK + 0.63, bz2, a); }
    }
  }
  // stone piers (条石墩) under every fold and pier pairs at mid-span
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    if (i === 0 || i === pts.length - 1) continue;
    put(parts.stone, bx_(0.7, 4.4, W + 0.4), x, DECK - 0.25 - 2.2, z, 0);
    put(parts.stone, bx_(0.85, 0.12, W + 0.55), x, DECK - 0.26, z, 0);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], x = (x0 + x1) / 2, z = (z0 + z1) / 2, a = -Math.atan2(z1 - z0, x1 - x0);
    put(parts.stone, bx_(0.45, 4.4, W - 0.2), x, DECK - 0.25 - 2.2, z, a);
  }
  // bank ends: an abutment block and stone treads stepping to the ground on each side
  const grp = new THREE.Group(); grp.rotation.y = yaw; g.add(grp);
  grp.userData.walkBridge = { points: pts, w: W, y: DECK, grade };
  for (const list of Object.values(parts)) for (const geo of list) {
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) pos.setY(k, pos.getY(k) + grade * pos.getX(k));
    geo.computeVertexNormals();
  }
  grp.updateMatrixWorld(true);
  const cY = Math.cos(yaw + (p.rot || 0)), sY = Math.sin(yaw + (p.rot || 0));
  const world = (x, z) => [p.x + x * cY + z * sY, p.z - x * sY + z * cY];
  for (const end of [0, pts.length - 1]) {
    const [x, z] = pts[end], dir = end === 0 ? -1 : 1;
    function tread(tx, y, w, d, h) {
      put(parts.stone, bx_(w, h, d), tx, y - h / 2, z, 0);
      const surface = new THREE.Group();
      surface.position.set(tx, y - h / 2, z);
      surface.userData.walkSlab = { w, d, h };
      grp.add(surface);
    }
    let top = DECK + grade * x - 0.02;
    tread(x + dir * 0.35, top, 1.3, W + 0.7, top + 1.7);
    for (let k = 0; k < 5; k++) {
      const tx = x + dir * (1.15 + k * 0.42), [wx, wz] = world(tx, z), gy = heightAt(wx, wz);
      if (Math.abs(gy - top) < 0.1 && k > 0) break;
      const next = gy > top ? Math.min(gy, top + 0.17) : Math.max(gy, top - 0.17);
      const h = Math.max(0.18, next - Math.min(gy, next) + 0.3);
      tread(tx, next, 0.46, W + 0.5 - k * 0.06, h);
      top = next;
      if (Math.abs(gy - next) < 0.04) break;
    }
  }
  const strip = (l) => mergeGeometries(l.map((q) => { const n = q.index ? q.toNonIndexed() : q; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; }));
  const mats = { red: MAT.redRail, wood: oldWoodMat ? oldWoodMat() : MAT.wood, stone: MAT.stone };
  for (const k of ['stone', 'wood', 'red']) { const m = new THREE.Mesh(strip(parts[k]), mats[k]); m.userData.keepSeparate = true; m.userData.shadow = true; grp.add(m); }
  // 柳陰: the bridge stands in the 两行垂柳 that B.liaoting plants along this reach of the stream (no extra
  // flora requests here: any new request shifts the seeded garden-wide scatter in flora.js)
  label(p, 4);
};
