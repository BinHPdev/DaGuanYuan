import { paths } from './paths.js';
// Garden-scale detail: bridges where paths cross water, 湖石驳岸 bank rocks, stepping stones,
// and the 元宵 lantern field (第十八回: 两边石栏上皆系水晶玻璃各色风灯 … 每一株悬灯数盏).
import * as THREE from 'three';
import L from './layout.json';
import * as A from './arch.js';
import { MAT } from './arch.js';
import { heightAt, waterDepthMetric, polyDist, PAVE } from './terrain.js';
import { rockVariants, rockMaterial } from './rocks.js';
import { triplanarPBR } from './pbr.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

let seed = 777;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------------------------------------------------------------- 条石 stonework kit
// Dressed-stone (条石) masonry for bridges, sluice walls and abutments: every block is real geometry
// (a bevelled box, instanced), laid in courses with staggered joints (错缝), each block a slightly
// different shade and a hair out of line, over a photoscanned weathered-limestone surface.
let kseed = 4242; // own stream: the bank-rock scatter below keeps its seeded layout
const krnd = () => ((kseed = (kseed * 16807) % 2147483647) / 2147483647);
let _blockMat = null, _faceMat = null, _woodMat = null;
export function stoneBlockMat() {
  if (_blockMat) return _blockMat;
  _blockMat = triplanarPBR(new THREE.MeshStandardMaterial({ roughness: 1 }), 'marble_rock_02', { scale: 0.55, tint: '#c4c0b4', desat: 0.8, grime: true, rough: 1.0, normalScale: 1.2, key: 'blk' });
  return _blockMat;
}
// Spandrel / infill faces where single blocks are not modelled: the slab-joint scan reads as coursed ashlar.
export function ashlarFaceMat() {
  if (_faceMat) return _faceMat;
  _faceMat = triplanarPBR(new THREE.MeshStandardMaterial({ roughness: 1 }), 'large_grey_tiles', { scale: 0.85, tint: '#bdb9ae', desat: 0.45, grime: true, rough: 1.0, key: 'ashf' });
  return _faceMat;
}
// Old, grey, checked timber (闸板, 板桥): procedural grain, no paint.
export function oldWoodMat() {
  if (_woodMat) return _woodMat;
  const c = document.createElement('canvas'); c.width = 128; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#5f584e'; x.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 160; i++) { const v = Math.random(); x.fillStyle = v < 0.6 ? `rgba(30,24,18,${0.05 + Math.random() * 0.12})` : `rgba(200,195,185,${0.04 + Math.random() * 0.08})`; x.fillRect(Math.random() * 128, 0, 0.6 + Math.random() * 1.8, 512); }
  for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(20,16,12,${0.25 + Math.random() * 0.3})`; const xx = Math.random() * 128, yy = Math.random() * 512; x.fillRect(xx, yy, 1, 20 + Math.random() * 90); } // checks
  for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(40,32,24,0.35)'; x.beginPath(); x.ellipse(Math.random() * 128, Math.random() * 512, 3 + Math.random() * 4, 6 + Math.random() * 8, 0, 0, Math.PI * 2); x.fill(); } // knots
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, 'rgba(60,70,40,0.25)'); g.addColorStop(0.25, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 512); // damp, algae-stained end
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  _woodMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 });
  return _woodMat;
}
const BLOCK_GEO = new RoundedBoxGeometry(1, 1, 1, 2, 0.035);
const CYL_GEO = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
// Collects stone blocks (centre, size, rotation) and emits one InstancedMesh.
export function masonry() {
  const list = [], cyl = [];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();
  const api = {
    block(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, shade) { list.push([x, y, z, sx, sy, sz, rx, ry, rz, shade ?? (0.82 + krnd() * 0.24)]); },
    cyl(x, y, z, r, h, rx = 0, rz = 0) { cyl.push([x, y, z, r, h, rx, rz]); },
    // a wall of coursed blocks filling the box [x0,x1]×[y0,y1], thickness t centred on z, staggered joints
    wall(x0, x1, y0, y1, z, t, { course = 0.42, len = [0.8, 1.5], cap = true } = {}) {
      let y = y0, row = 0;
      while (y < y1 - 0.05) {
        const h = Math.min(course * (0.85 + krnd() * 0.3), y1 - y);
        let x = x0 - (row % 2 ? len[0] * 0.5 : 0);
        while (x < x1 - 0.05) {
          const l = len[0] + krnd() * (len[1] - len[0]);
          const a = Math.max(x, x0), b = Math.min(x + l, x1);
          if (b - a > 0.12) api.block((a + b) / 2, y + h / 2, z + (krnd() - 0.5) * 0.03, b - a - 0.012, h - 0.012, t, 0, (krnd() - 0.5) * 0.01, (krnd() - 0.5) * 0.008);
          x += l;
        }
        y += h; row++;
      }
      if (cap) for (let x = x0; x < x1 - 0.05;) { const l = Math.min(1.1 + krnd() * 0.6, x1 - x); api.block(x + l / 2, y1 + 0.11, z, l - 0.012, 0.22, t + 0.14); x += l; } // 压顶石
    },
    build(mat = stoneBlockMat()) {
      const g = new THREE.Group();
      if (list.length) {
        const im = new THREE.InstancedMesh(BLOCK_GEO, mat, list.length);
        list.forEach(([x, y, z, sx, sy, sz, rx, ry, rz, sh], i) => {
          E.set(rx, ry, rz); Q.setFromEuler(E);
          im.setMatrixAt(i, M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)));
          im.setColorAt(i, col.setRGB(sh, sh * (0.98 + krnd() * 0.03), sh * (0.95 + krnd() * 0.05)));
        });
        im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; im.userData.keepSeparate = true; im.userData.shadow = true;
        g.add(im);
      }
      if (cyl.length) {
        const im = new THREE.InstancedMesh(CYL_GEO, mat, cyl.length);
        cyl.forEach(([x, y, z, r, h, rx, rz], i) => { E.set(rx, 0, rz); Q.setFromEuler(E); im.setMatrixAt(i, M.compose(P.set(x, y, z), Q, S.set(r * 2, h, r * 2))); im.setColorAt(i, col.setRGB(0.95, 0.94, 0.9)); });
        im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; im.userData.keepSeparate = true; im.userData.shadow = true;
        g.add(im);
      }
      return g;
    },
  };
  return api;
}

// 石拱桥 in dressed stone: a round(ish) arch with a ring of 券脸石 (voussoirs, keystone proud),
// coursed-ashlar spandrels, 压顶 coping along both edges, transverse deck slabs following the hump,
// and 望柱栏板 (posts with caps and panels between). Spans local x, crosses the water along z.
// Deck height: y(x) = deck(x); the extruded core sits from y = -1.5 up to the deck.
export function stoneArchBridge({ span = 10, w = 3.6, rise = 2.2, rail = true, ext = 2 } = {}) {
  const g = new THREE.Group();
  const L = span / 2 + ext;
  const deck = (x) => rise * 0.9 * Math.cos(Math.min(1, Math.abs(x) / L) * Math.PI / 2) ** 1.4 + 0.3;
  const a = span * 0.32, yb = -0.5, crown = deck(0) - 0.75; // intrados: half-ellipse from the springing yb up to crown
  const intr = (x) => yb + (crown - yb) * Math.sqrt(Math.max(0, 1 - (x / a) ** 2));
  // core (spandrels): coursed-ashlar face material
  const s = new THREE.Shape();
  s.moveTo(-L, -1.5);
  for (let i = 0; i <= 32; i++) { const x = -L + (i / 32) * 2 * L; s.lineTo(x, deck(x) - 0.12); }
  s.lineTo(L, -1.5);
  const hole = new THREE.Path();
  hole.moveTo(-a, -1.6); hole.lineTo(-a, yb);
  for (let i = 1; i < 24; i++) { const t = i / 24, x = -a + t * 2 * a; hole.lineTo(x, intr(x)); }
  hole.lineTo(a, yb); hole.lineTo(a, -1.6); hole.closePath();
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: w - 0.1, bevelEnabled: false, curveSegments: 24 });
  geo.translate(0, 0, -(w - 0.1) / 2);
  const core = new THREE.Mesh(geo, ashlarFaceMat()); core.castShadow = core.receiveShadow = true;
  g.add(core);
  const K = masonry();
  // 券脸石: voussoirs on both faces, radial to the ellipse, keystone proud and taller
  const NV = 17;
  for (const sz of [-1, 1]) for (let i = 0; i < NV; i++) {
    const t0 = i / NV, t1 = (i + 1) / NV, th0 = Math.PI * (1 - t0), th1 = Math.PI * (1 - t1), thm = (th0 + th1) / 2;
    const px = a * Math.cos(thm), py = yb + (crown - yb) * Math.sin(thm);
    const nx = Math.cos(thm) / a, ny = Math.sin(thm) / (crown - yb), nl = Math.hypot(nx, ny); // ellipse normal
    const ang = Math.atan2(ny / nl, nx / nl) - Math.PI / 2;
    const arc = Math.hypot(a * (Math.cos(th1) - Math.cos(th0)), (crown - yb) * (Math.sin(th1) - Math.sin(th0)));
    const key = i === (NV - 1) / 2, depth = key ? 0.75 : 0.55;
    K.block(px + (nx / nl) * depth / 2, py + (ny / nl) * depth / 2, sz * (w / 2 - 0.12 + (key ? 0.06 : 0.03)), arc - 0.02, depth, 0.3, 0, 0, ang);
  }
  // 压顶 coping and 望柱栏板 along both edges, deck slabs across
  const NS = Math.max(8, Math.round((2 * L) / 1.15));
  for (let i = 0; i < NS; i++) {
    const x0 = -L + (i / NS) * 2 * L, x1 = -L + ((i + 1) / NS) * 2 * L, xm = (x0 + x1) / 2, y0 = deck(x0), y1 = deck(x1);
    const ang = Math.atan2(y1 - y0, x1 - x0), len = Math.hypot(x1 - x0, y1 - y0);
    for (const sz of [-1, 1]) K.block(xm, (y0 + y1) / 2 - 0.08, sz * (w / 2 - 0.12), len - 0.015, 0.26, 0.36, 0, 0, ang);
    // slabs: two per segment, slightly uneven
    for (const k of [0.25, 0.75]) { const x = x0 + (x1 - x0) * k, y = deck(x); K.block(x, y - 0.04, 0, len / 2 - 0.02, 0.1, w - 0.62, (krnd() - 0.5) * 0.01, 0, ang + (krnd() - 0.5) * 0.006, 0.78 + krnd() * 0.18); }
  }
  if (rail) {
    const NP = Math.max(4, Math.round((2 * L) / 1.7));
    for (const sz of [-1, 1]) {
      const zc = sz * (w / 2 - 0.14);
      for (let i = 0; i <= NP; i++) {
        const x = -L + 0.35 + (i / NP) * (2 * L - 0.7), y = deck(x) + 0.05;
        K.block(x, y + 0.55, zc, 0.2, 1.1, 0.2);                       // 望柱
        K.block(x, y + 1.17, zc, 0.15, 0.14, 0.15, 0, 0.785, 0);       // 柱头 (turned 45°)
        K.cyl(x, y + 1.3, zc, 0.07, 0.14);
        if (i < NP) {
          const xa = x + 0.12, xb = -L + 0.35 + ((i + 1) / NP) * (2 * L - 0.7) - 0.12, ya = deck(xa) + 0.05, yb2 = deck(xb) + 0.05;
          const ang = Math.atan2(yb2 - ya, xb - xa), len = Math.hypot(xb - xa, yb2 - ya);
          K.block((xa + xb) / 2, (ya + yb2) / 2 + 0.36, zc, len, 0.6, 0.08, 0, 0, ang);           // 栏板
          K.block((xa + xb) / 2, (ya + yb2) / 2 + 0.7, zc, len, 0.09, 0.13, 0, 0, ang);           // 寻杖
        }
      }
      // 抱鼓石 at the four ends
      for (const sx of [-1, 1]) K.cyl(sx * (L + 0.25), deck(sx * L) + 0.4, zc, 0.38, 0.16, Math.PI / 2, 0);
    }
  }
  g.add(K.build());
  g.userData.deck = deck;
  g.userData.walkArch = { halfLength: L, w };
  return g;
}

// Crossing points of a path polyline with a stream polyline.
function segIntersect(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: a[0] + t * r[0], z: a[1] + t * r[1], dir: Math.atan2(s[1], s[0]) };
}

export function buildBridges() {
  const g = new THREE.Group(); g.name = 'bridges';
  const fy = L.places.find((q) => q.id === 'fengyao');
  const zd = L.places.find((q) => q.id === 'zhedai');
  const skip = [[0, 76], [163, -126.5], [-102, -74], ...(fy ? [[fy.x, fy.z]] : []), ...(zd ? [[zd.x, zd.z]] : [])]; // 沁芳桥, 沁芳闸, 蓼汀花溆 港洞, 蜂腰板桥, 折带朱栏板桥 built in places/
  const done = [];
  for (const path of L.paths) for (let i = 0; i < path.length - 1; i++) {
    for (const s of L.water.streams) for (let k = 0; k < s.pts.length - 1; k++) {
      const hit = segIntersect(path[i], path[i + 1], s.pts[k], s.pts[k + 1]);
      if (!hit) continue;
      if (skip.some(([x, z]) => Math.hypot(hit.x - x, hit.z - z) < 14)) continue;
      if (done.some((d) => Math.hypot(hit.x - d.x, hit.z - d.z) < 10)) continue;
      done.push(hit);
      const span = s.width + 6;
      const arch = done.length % 2 === 0;
      const br = arch
        ? stoneArchBridge({ span: span - 3, w: 2.8, rise: 1.8, ext: 2 })
        : A.zigzagBridge([[-span / 2 - 1, 0], [-span / 6, 1.2], [span / 6, -1.2], [span / 2 + 1, 0]], { y: 0.75 });
      br.position.set(hit.x, arch ? 0.1 : 0, hit.z);
      br.rotation.y = -(hit.dir + Math.PI / 2); // span across the stream
      g.add(br);
    }
  }
  return g;
}

// 湖石驳岸: a continuous stacked revetment of Taihu and yellow stones along every water edge,
// big stones at the waterline (partly submerged), smaller ones stacked behind and above;
// plus scattered garden stones. One InstancedMesh per stone variant (few draw calls).
export function buildBankRocks() {
  const variants = rockVariants(6, 'mixed', 16);
  const buckets = variants.map(() => []);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Euler();
  const add = (x, z, s, y, flat = 0.7, vi) => {
    const v = vi ?? Math.floor(rnd() * variants.length);
    E.set((rnd() - 0.5) * 0.35, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.35); Q.setFromEuler(E);
    S.set(s * (0.85 + rnd() * 0.4), s * flat * (0.75 + rnd() * 0.5), s * (0.85 + rnd() * 0.4));
    P.set(x, y, z);
    if (paths.some(path => polyDist(x,z,path) < 1.2 + s * 1.12)) return;
    buckets[v].push(M.compose(P, Q, S).clone());
  };
  const FOOT = { zhengdian: 36, zhengmen: 12, paifang: 8, longcui: 14, tubi: 10 }; // building footprints without w/d in layout
  const southWalk = L.places.find(p => p.id === 'dicui');
  const skip = (x, z) => (Math.abs(x) < 12 && Math.abs(z - 59.7) < 3.2)
    || Math.hypot(x - southWalk.x - 1, z - southWalk.z - 11.5) < 5.2
    || L.places.some((q) => ((q.type === 'scene' || q.id === 'dicui') && Math.hypot(q.x - x, q.z - z) < 8)
    || (q.w && Math.abs(q.x - x) < Math.max(q.w, q.d) / 2 + 2 && Math.abs(q.z - z) < Math.max(q.w, q.d) / 2 + 2) || (FOOT[q.id] && Math.hypot(q.x - x, q.z - z) < FOOT[q.id]))
    || Math.hypot(x - 0, z - 76) < 15 || Math.hypot(x - 163, z + 126.5) < 9 || Math.hypot(x + 102, z + 74) < 9 || Math.hypot(x - 4.5, z - 30.6) < 9;
  // waterline course: dense, overlapping, partly underwater
  for (let x = -178; x <= 178; x += 1.25) for (let z = -148; z <= 148; z += 1.25) {
    const jx = x + (rnd() - 0.5) * 0.9, jz = z + (rnd() - 0.5) * 0.9;
    const w = waterDepthMetric(jx, jz);
    if (w > -0.4 && w < 0.7 && !skip(jx, jz) && rnd() < 0.8) {
      // sizes far more uneven than before (a few big half-sunk boulders among many small ones)
      const u = rnd(), s = 0.4 + u * u * u * 1.9;
      add(jx, jz, s, -0.45 - rnd() * 0.25 - (s - 0.4) * 0.35 + (0.7 - w) * 0.15, 0.62);
    } else if (w > -1.7 && w < -0.6 && !skip(jx, jz) && rnd() < 0.38) {
      // second course stacked behind, on the bank lip
      const s = 0.45 + rnd() * 0.5;
      add(jx, jz, s, Math.max(heightAt(jx, jz), 0.2) - s * 0.25, 0.7);
    }
  }
  // 路旁置石：以一峰为主，低石顺坡收脚。只在转折处点景，院内由各院单独布置。
  const outcrops = [
    // x, z, bearing of the receding stones, scale
    [-29, 71, 0.4, 1.05], [-84, 76, 2.1, 0.74], [-116, -19, 0.6, 0.84],
    [-139, -45, 1.9, 1.12], [-89, -78, 0.3, 1.15], [-69, -85, 2.3, 1.25],
    [-56, -74, 0.4, 0.92], [53, -81, 0.34, 0.88], [83, -104, 0.6, 1.04],
    [111, -132, 2.6, 0.82], [123, -45, 0.7, 1.14], [94, 10, 0.5, 0.8],
    [67, 35, 2.9, 0.92], [34, 53, 1.1, 1.13], [-44, 42, 2.8, 0.76],
  ];
  for (const [cx, cz, angle, scale] of outcrops) {
    const c = Math.cos(angle), t = Math.sin(angle);
    for (const [a,b,size,aspect] of [[0,0,1,1.65],[1.12,0.28,0.77,0.93],[-0.74,0.7,0.58,0.68],[1.94,0.12,0.45,0.58]]) {
      const x = cx + scale*(c*a-t*b), z = cz + scale*(t*a+c*b);
      if (skip(x,z) || waterDepthMetric(x,z)>-2 ||
          PAVE.some(([u,v,w,d])=>Math.abs(x-u)<w+2 && Math.abs(z-v)<d+2)) continue;
      const radius = size * scale;
      add(x,z,radius,heightAt(x,z)-radius*0.16,aspect);
    }
  }
  const group = new THREE.Group(); group.name = 'bankRocks';
  const mat = rockMaterial();
  // Same six seed shapes on a coarser marching grid past the near bank.
  const distant=rockVariants(6,'mixed',9), levels=[];
  variants.forEach((geo,vi)=>{
    const list=buckets[vi];
    if(!list.length)return;
    const pair=[geo,distant[vi]].map(shape=>{
      const im=new THREE.InstancedMesh(shape,mat,list.length);
      im.receiveShadow=true;
      list.forEach((m,i)=>im.setMatrixAt(i,m));
      im.computeBoundingSphere();
      group.add(im);
      return im;
    });
    pair[1].count=0;
    levels.push({list,pair});
  });
  const last=new THREE.Vector3(1e5,0,0),at=new THREE.Vector3();
  group.userData.update=(pos)=>{
    if(last.distanceToSquared(pos)<4)return;
    last.copy(pos);
    for(const {list,pair} of levels){
      pair[0].count=pair[1].count=0;
      for(const m of list){
        const d2=at.setFromMatrixPosition(m).distanceToSquared(pos);
        const im=pair[d2<48*48?0:1];
        im.setMatrixAt(im.count++,m);
      }
      for(const im of pair)im.instanceMatrix.needsUpdate=true;
    }
  };
  return group;
}

// 元宵 lanterns: wind lamps along the stream railings and lamps hung in the willows.
export function buildLanternField() {
  const pts = [];
  for (const s of L.water.streams) for (let k = 0; k < s.pts.length - 1; k++) {
    const [ax, az] = s.pts[k], [bx, bz] = s.pts[k + 1];
    const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let d = 0; d < len; d += 5) for (const side of [-1, 1]) {
      const x = ax + (bx - ax) * (d / len) + nx * side * (s.width / 2 + 1.2), z = az + (bz - az) * (d / len) + nz * side * (s.width / 2 + 1.2);
      if (Math.abs(x) > 176 || Math.abs(z) > 146 || waterDepthMetric(x, z) > -0.5) continue;
      pts.push([x, heightAt(x, z) + 1.1, z]);
    }
  }
  const pd = L.water.pond;
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2, x = pd.cx + Math.cos(a) * pd.rx * 1.06, z = pd.cz + Math.sin(a) * pd.rz * 1.08;
    if (waterDepthMetric(x, z) < -0.5) pts.push([x, heightAt(x, z) + 1.1, z]);
  }
  // lamps in trees: a few per willow along the banks
  for (const s of L.water.streams) for (let k = 0; k < s.pts.length - 1; k++) {
    for (let j = 0; j < 4; j++) {
      const t = rnd(), [ax, az] = s.pts[k], [bx, bz] = s.pts[k + 1];
      const x = ax + (bx - ax) * t + (rnd() - 0.5) * (s.width + 8), z = az + (bz - az) * t + (rnd() - 0.5) * (s.width + 8);
      if (waterDepthMetric(x, z) > -1.5 || Math.abs(x) > 176 || Math.abs(z) > 146) continue;
      for (let q = 0; q < 3; q++) pts.push([x + (rnd() - 0.5) * 3, heightAt(x, z) + 2.6 + rnd() * 2, z + (rnd() - 0.5) * 3]);
    }
  }
  const geo = new THREE.SphereGeometry(0.22, 8, 6);
  const colors = ['#ff6a3a', '#ffd27a', '#ff8fb0', '#9fe0ff', '#fff2c0'];
  const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ toneMapped: false }), pts.length);
  const M = new THREE.Matrix4(), c = new THREE.Color();
  pts.forEach(([x, y, z], i) => { M.makeTranslation(x, y, z); im.setMatrixAt(i, M); im.setColorAt(i, c.set(colors[i % colors.length]).multiplyScalar(2)); });
  im.name = 'lanternField';
  im.visible = false;
  return { mesh: im, points: pts };
}

// Soft additive glow sprites for every lantern (building lanterns + field), shown at night.
export function buildGlow(points, size = 2.2) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,200,140,1)'); gr.addColorStop(0.3, 'rgba(255,140,70,0.45)'); gr.addColorStop(1, 'rgba(255,100,40,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, size, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  pts.visible = false;
  return pts;
}
