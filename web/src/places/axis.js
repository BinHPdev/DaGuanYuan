import { entrance } from './entrance.js';
import { bridge, court, stairs, stepHeight, foot, landing, porch } from '../axisFloors.js';
// Builders for the axis district (moved verbatim from places.js).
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
import { stoneBlockMat, masonry, oldWoodMat } from '../details.js';
import { triplanarPBR } from '../pbr.js';
import {
  B, BAMBOO, P, addFlora, addProp, animatedTextures, bambooTexture, collide, colliderOwners, crawlVines, flora, inscription, label, labels, lateFlora, levels, place, props, rockery, sdfGrad, sdfTop, toWorld, tuftGeometry, vineLeafTexture, wineFlag,
} from './_kit.js';


const terraceStone = key => triplanarPBR(new THREE.MeshStandardMaterial(), 'marble_rock_02',
  { key, tint: '#c9c5bb', normalScale: 0.24, rough: 0.9 });

const ashlar = terraceStone('ashlar'), treadStone = terraceStone('tread');

// Actual blocks share one material batch. Keep the walking surface at its original elevation.
function course(g, x, y, z, span, height, depth, n, alongZ = false, stagger = false, material = ashlar) {
  const pitch = span / n;
  for (let i = 0; i < n + Number(stagger); i++) {
    const a = Math.max(0, i - (stagger ? 0.5 : 0)) * pitch;
    const b = Math.min(span, (i + (stagger ? 0.5 : 1)) * pitch);
    const offset = (a + b - span) / 2;
    const block = new THREE.Mesh(new THREE.BoxGeometry(b - a - 0.005, height, depth), material);
    if (alongZ) block.rotation.y = -Math.PI / 2;
    block.position.set(x + (alongZ ? 0 : offset), y, z + (alongZ ? offset : 0));
    g.add(block);
  }
}

function palaceCourt(p, g) {
  const paving = (key, tint) => triplanarPBR(new THREE.MeshStandardMaterial(), 'large_grey_tiles',
    { key, tint, scale: 0.42, joints: true, normalScale: 0.22 });
  const brick = paving('square', '#afaca6'), road = paving('road', '#c3c0b7'), kerb = paving('kerb', '#928f88');
  // The palace court ends at z=23. The narrower paved forecourt continues through the arch.
  function strip(left, right, start, end, mat) {
    // Only the approach beyond the palace flat needs terrain subdivisions.
    const cols = end <= 23 ? 1 : Math.ceil(right-left);
    const rows = end <= 23 ? 1 : Math.ceil((end-start)*2);
    const geo = new THREE.PlaneGeometry(right-left,end-start,cols,rows).rotateX(-Math.PI/2);
    const {position, uv} = geo.attributes;
    for (let i=0; i<position.count; i++) {
      const x = position.getX(i)+(left+right)/2, z = position.getZ(i)+(start+end)/2;
      const y = heightAt(p.x+x,p.z+z)-levels.zhengdian;
      position.setXYZ(i,x,y+0.055,z);
      uv.setXY(i,x,z);
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo,mat));
  }
  strip(-26,26,-7,20,brick);
  for (const [start,end,w] of [[20,23,26],[23,44,16]]) {
    strip(-w,-2.44,start,end,brick);
    strip(-2.44,-2.1,start,end,kerb);
    strip(-2.1,2.1,start,end,road);
    strip(2.1,2.44,start,end,kerb);
    strip(2.44,w,start,end,brick);
  }
  // Recess the backing behind the joints so they cannot see through the terrace.
  const backing = new THREE.Mesh(new THREE.BoxGeometry(33.94,court.top-0.09,13.34),MAT.stone);
  backing.position.set(0,(court.top-0.09)/2,13.3);
  g.add(backing);
  // Four shader courses on continuous faces leave room for a real 30 mm lip
  // without increasing the triangle count. Keep the original deck boundary.
  const capH = 0.12, h = court.top-capH;
  for (const side of [-1,1]) {
    course(g,0,h/2,13.3+side*6.45,34,h,0.5,1);
    course(g,side*16.75,h/2,13.3,12.4,h,0.5,1,true);
    course(g,0,court.top-capH/2,13.3+side*6.465,34.06,capH,0.53,32);
    course(g,side*16.765,court.top-capH/2,13.3,12.4,capH,0.53,12,true);
  }
  const deck = A.pavement(33,12.4,paving('deck', '#b9b7b0'));
  deck.position.set(0,court.top-0.04,13.3);
  g.add(deck);
}

function flight(g, spec, x, width, sign = 1) {
  for (let i = 0; i < spec.count; i++) {
    const z = spec.end + (i + 0.5) * spec.tread;
    const h = stepHeight(spec, z);
    if (spec === court) {
      course(g,x,h/2,sign*z,width,h,spec.tread,5,false,i%2===1,treadStone);
      continue;
    }
    const step = new THREE.Mesh(new THREE.BoxGeometry(width, h, spec.tread), MAT.marble);
    step.position.set(x, h / 2, sign * z);
    g.add(step);
  }
}

B.zhengmen = (p, g, base) => {
  g.add(collide(entrance(p, base)));
  for (const s of [-1, 1]) addProp(p, 'shishi', s * 5.25, 7.42, 2.58, -s * 0.08, base + 0.31);
  label(p, 12);
};

B.houmen = (p, g) => { g.add(A.gateHouse({ pitch: 0.18, w: 4, d: 3, plaque: '' })); label(p, 7); };

// Free-standing timber sign in a stepped stone socket. Two outward-facing
// boards read top to bottom, including on the return path.
function pathMarker(text) {
  const g = new THREE.Group();
  const block = (mat, w, h, d, y) => {
    const piece = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    piece.position.y = y;
    g.add(piece);
  };
  block(MAT.stone, 0.51, 0.34, 0.37, 0);
  block(MAT.marble, 0.45, 0.065, 0.31, 0.194);
  block(oldWoodMat(), 0.17, 0.24, 0.15, 0.34);
  block(MAT.beamPlain, 0.414, 0.07, 0.185, 0.47);
  block(MAT.wood, 0.362, 1.13, 0.125, 1.055);
  block(MAT.beamPlain, 0.426, 0.064, 0.194, 1.637);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.71, 0.085, 4, 1, false, Math.PI / 4), MAT.wood);
  cap.scale.set(0.46, 1, 0.23); cap.position.y = 1.705; g.add(cap);
  const map = T.coupletTexture(text, { style: 'wood', bg: '#493326', fg: '#eadbb2', border: '#ab8950' });
  const face = new THREE.MeshStandardMaterial({ map, roughness: 0.79 });
  for (const side of [-1, 1]) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.075 * map.userData.aspect, 1.075), face);
    board.position.set(0, 1.055, side * 0.064);
    board.rotation.y = side > 0 ? 0 : Math.PI;
    g.add(board);
    for (const x of [-0.154, 0.154]) {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.031, 1.1, 0.018), MAT.beamPlain);
      stile.position.set(x, 1.055, side * 0.065); g.add(stile);
    }
  }
  return g;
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
    [-4.1, -6.6, 0.12, 13.2, 7.7, 6.2, 83, true],    // back: the path threads a cave under it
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
      if (Math.hypot(wx - 3.6, wz - 6.2) < 3) continue; // 露出镜面白石本色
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
    if (!clear(lx, lz, 0.05) || Math.hypot(lx - 1.95, lz - 8.8) < 0.8) continue;
    const s = 0.18 + r() * 0.3;
    R.add(SM[Math.floor(r() * 6)], lx, gy(lx, lz) - s * 0.25, lz, s, s * 0.6, s, r() * 6.28);
  }
  // 镜面白石 on the slope right of the path, its dressed face turned to the gate
  {
    const geo = mirrorStoneGeometry(13, 3.9, 3.7, 1.9);
    const m = new THREE.Mesh(geo, mat);
    const lx = 3.6, lz = 6.2;
    m.position.set(lx, gy(lx, lz) - 0.4, lz); m.rotation.set(-0.05, -0.28, 0.02);
    // Leave the white stone uninscribed. The name belongs on the separate waymarker.
    g.add(m);
    for (const [dx, dz, s] of [[-2.0, 0.3, 0.75], [1.9, 0.5, 0.6], [0.4, -1.0, 0.9], [-0.7, 1.1, 0.45]]) {
      const x = lx + dx, z = lz + dz; if (!clear(x, z, s * 0.5)) continue;
      R.add(HU[Math.floor(r() * 2)], x, gy(x, z) - s * 0.3, z, s, s * 0.7, s, r() * 6.28, (r() - 0.5) * 0.3, 0);
    }
  }
  g.add(R.build(mat));
  // The path turns west just beyond this marker. Its base sits clear of the
  // paving and its face looks back towards people entering from the south.
  const marker = pathMarker(p.plaque);
  marker.position.set(1.95, gy(1.95, 8.8), 8.8);
  marker.rotation.y = -0.48;
  g.add(marker);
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

// 券脸石. Each wedge bears directly against its neighbours along a normal
// to the elliptical intrados. The crown block projects under the carved mask.
function archRing(radius, rise) {
  const g = new THREE.Group(), n = 21;
  const point = (a, d) => {
    const x = Math.cos(a), y = Math.sin(a);
    const l = Math.hypot(rise * x, radius * y);
    return new THREE.Vector2(radius * x + d * rise * x / l, rise * y + d * radius * y / l);
  };
  for (let i = 0; i < n; i++) {
    const key = i === (n - 1) / 2;
    const a = Math.PI * i / n + 0.005, b = Math.PI * (i + 1) / n - 0.005;
    const d = key ? 0.39 : 0.304;
    const shape = new THREE.Shape([point(a, 0.009), point((a+b)/2, 0.009), point(b, 0.009),
      point(b, d), point((a+b)/2, d), point(a, d)]);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: key ? 0.142 : 0.093, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 1,
    });
    g.add(new THREE.Mesh(geo, key ? MAT.marble : stoneBlockMat()));
  }
  return g;
}

// 兽面衔吐. Nostrils and the dark throat are recessed behind the curled lip.
// All relief is in local coordinates: +Z points out from the bridge face.
function archMask() {
  const g = new THREE.Group(), stone = stoneBlockMat();
  const oval = (x, y, z, a, b, c, mat = stone, angle = 0) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 7), mat);
    m.position.set(x, y, z); m.scale.set(a, b, c); m.rotation.z = angle; g.add(m);
  };
  const curl = (side, pts, r) => {
    const path = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(side*x, y, z)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(path, 10, r, 6, false), MAT.marble));
  };
  oval(0, 0.31, 0.1, 0.287, 0.239, 0.11);
  for (const side of [-1, 1]) {
    oval(side*0.195, 0.252, 0.159, 0.108, 0.127, 0.073);
    oval(side*0.12, 0.34, 0.195, 0.071, 0.046, 0.034, MAT.stone, side*0.32);
    oval(side*0.12, 0.338, 0.221, 0.023, 0.024, 0.013, MAT.dark);
    curl(side, [[0.014,0.368,0.2],[0.13,0.407,0.21],[0.24,0.449,0.138],[0.36,0.405,0.06],[0.32,0.345,0.066],[0.281,0.371,0.088]], 0.03);
    curl(side, [[0.077,0.235,0.263],[0.19,0.204,0.246],[0.28,0.217,0.178],[0.35,0.273,0.06]], 0.019);
    oval(side*0.054, 0.273, 0.285, 0.023, 0.015, 0.012, MAT.dark);
  }
  oval(0, 0.282, 0.218, 0.111, 0.059, 0.078);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.087, 0.023, 7, 20), stone);
  lip.position.set(0, 0.137, 0.24); lip.scale.set(1.36, 0.91, 1); g.add(lip);
  oval(0, 0.137, 0.202, 0.104, 0.078, 0.031, MAT.dark);
  oval(0, 0.073, 0.149, 0.138, 0.046, 0.106);
  return g;
}

// Three slim east-facing outlets fall onto the existing foam sources in water.js.
// Sample at equal time intervals so the highlights accelerate during the fall.
function archWater() {
  const data = new Uint8Array(8 * 64 * 4);
  for (let i = 0; i < 512; i++) {
    const y = Math.floor(i / 8), x = i % 8;
    const k = Math.round(162 + 48 * Math.cos(x * Math.PI / 2) + 37 * Math.sin((y + 2*x) * Math.PI / 8));
    data.set([k, k, k, 255], i * 4);
  }
  const map = new THREE.DataTexture(data, 8, 64);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  animatedTextures.push([map, 1.96]);
  return new THREE.MeshStandardMaterial({ map, color: '#cef0e9', roughness: 0.19, transparent: true, opacity: 0.56, depthWrite: false });
}

function waterJet(height, mat) {
  const end = Math.sqrt(2 * (height + 0.055) / 9.81);
  const path = new THREE.Curve();
  path.getPoint = (u, target = new THREE.Vector3()) => {
    const t = u * end;
    return target.set(0, -4.905 * t * t, 0.94 * t);
  };
  const tube = new THREE.TubeGeometry(path, 20, 0.043, 8, false);
  const { position, uv } = tube.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = path.getUtoTmapping(uv.getX(i)), t = u * end;
    // Continuity: cross-sectional area falls as the jet speeds up.
    const r = 0.043 * Math.sqrt(0.94 / Math.hypot(0.94, 9.81 * t));
    const p = path.getPoint(u);
    const v = new THREE.Vector3().fromBufferAttribute(position, i).sub(p).setLength(r).add(p);
    position.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, uv.getY(i), u);
  }
  return new THREE.Mesh(tube, mat);
}

B.qinfangting = (p, g) => {
  // 俯而视之，则清溪泻雪，石磴穿云，白石为栏，环抱池沿，石桥三港，兽面衔吐。桥上有亭。
  // Three arched water passages (三港) through a white-stone bridge running N–S over the E–W stream.
  const deckY = bridge.top, len = bridge.end * 2, w = 6;
  // Segmental openings leave stone above each crown for the carved keystone.
  const rise = z => z === 0 ? 1.62 : 1.38;
  const s2 = new THREE.Shape();
  s2.moveTo(-len / 2, -1.8); s2.lineTo(len / 2, -1.8); s2.lineTo(len / 2, deckY); s2.lineTo(-len / 2, deckY); s2.closePath();
  for (const zc of [-7, 0, 7]) {
    const r = zc === 0 ? 2.6 : 2.1, h = new THREE.Path();
    h.moveTo(zc - r, -1.7); h.lineTo(zc - r, -0.6); h.absellipse(zc, -0.6, r, rise(zc), Math.PI, 0, true, 0); h.lineTo(zc + r, -1.7); h.closePath();
    s2.holes.push(h);
  }
  const bgeo = new THREE.ExtrudeGeometry(s2, { depth: w, bevelEnabled: false, curveSegments: 20 });
  bgeo.translate(0, 0, -w / 2); bgeo.rotateY(Math.PI / 2);
  g.add(new THREE.Mesh(bgeo, MAT.marble));
  const mask = archMask(), water = archWater(), K = masonry();
  const rings = [archRing(2.1, rise(7)), archRing(2.6, rise(0))];
  for (const zc of [-7, 0, 7]) for (const side of [-1, 1]) {
    const face = new THREE.Group();
    face.position.set(side * (w / 2 - 0.018), -0.6, zc);
    face.rotation.y = side * Math.PI / 2;
    face.add(rings[zc === 0 ? 1 : 0].clone());
    const carving = mask.clone(); carving.position.y = rise(zc); face.add(carving);
    if (side > 0) {
      const outletY = rise(zc) + 0.137;
      const jet = waterJet(outletY - 0.6, water);
      jet.position.set(0, outletY, 0.217); face.add(jet);
    }
    g.add(face);
  }
  // 迎水分水尖、背水圆墩。Tie alternating courses into the two solid webs.
  for (const zc of [-3.75, 3.75]) for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const y = -0.56 + i * 0.33, x = sx * (w / 2 - 0.04);
      if (sx < 0) K.block(x, y, zc, 0.94, 0.32, 0.94, 0, Math.PI/4, 0, 0.74 + i*0.045);
      else K.cyl(x, y, zc, 0.605, 0.32);
    }
    K.block(sx * (w / 2 + 0.21), 0.674, zc, 0.955, 0.155, 1.39, 0, 0, 0, 0.95);
  }
  g.add(K.build());
  // 石磴 and sloping handrails. Both flights end at the same elevation as the paved banks.
  function stone(x, y, z, width, h, d, tilt = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, h, d), MAT.marble);
    m.position.set(x, y, z); m.rotation.x = tilt; g.add(m);
  }
  const run = foot - bridge.end, drop = deckY - landing.top;
  const railX = w / 2 - 0.2;
  for (const sz of [-1, 1]) {
    flight(g, bridge, 0, w, sz);
    stone(0, deckY + porch.rise / 4, sz * (porch.half + porch.tread / 2), porch.width, porch.rise / 2, porch.tread);
    for (const sx of [-1, 1]) {
      for (const offset of [0.22, 0.8]) {
        stone(sx * railX, deckY + offset - drop / 2, sz * (bridge.end + run / 2),
          0.165, 0.12, Math.hypot(run, drop), sz * Math.atan2(drop, run));
      }
      // Short vertical posts bear on individual stair treads. Socket each foot
      // into the step and trim the top against the sloping handrail.
      for (const i of [1, 2, 3]) {
        const start = deckY - i * bridge.rise;
        const end = start + 0.72, z = sz * (bridge.end + (i + 0.5) * bridge.tread);
        const d = i === 2 ? 0.138 : 0.092;
        stone(sx * railX, (start + end) / 2, z, d, end - start, d);
        stone(sx * railX, start + 0.044, z, d + 0.055, 0.088, d + 0.055);
      }
      if (sz > 0) {
        stone(sx * railX, landing.top + 0.49, foot, 0.22, 0.98, 0.22);
        stone(sx * railX, landing.top + 0.99, foot, 0.28, 0.085, 0.28);
      }
    }
  }
  // The northern flight would otherwise end over open water. Carry a transverse 石板桥 on
  // piers, leaving the feeder stream open below. Both ends join the bank paths.
  const { center, depth, halfWidth, top } = landing;
  stone(0, -0.87, -bridge.end - run / 2, w, 1.74, run);
  stone(0, top - 0.185, -center, halfWidth * 2, 0.37, depth);
  for (const x of [-6, -3, 0, 3, 6]) {
    stone(x, -0.67, -center, 0.56, 2.18, depth - 0.45);
    stone(x, top - 0.465, -center, 0.86, 0.19, depth - 0.22);
  }
  const outer = A.balustrade([[-halfWidth, -foot - depth + 0.16], [halfWidth, -foot - depth + 0.16]]);
  outer.position.y = top; g.add(outer);
  for (const sx of [-1, 1]) {
    const wing = A.balustrade([[sx * railX, -foot - 0.12], [sx * halfWidth, -foot - 0.12]]);
    wing.position.y = top; g.add(wing);
    const b = A.balustrade([[sx * railX, -len / 2], [sx * railX, len / 2]]);
    b.position.y = deckY; g.add(b);
    // A thin string course below the coping and a shallow framed lozenge
    // on the inner face of each panel, clear of the four lamp standards.
    stone(sx * (w / 2 + 0.015), deckY - 0.085, 0, 0.128, 0.135, len);
    const bays = Math.round(len / 1.6), pitch = len / bays;
    for (let i = 0; i < bays; i++) {
      const z = (i + 0.5) * pitch - len / 2;
      const x = sx * (railX - 0.064);
      if (i && i < bays - 1) {
        for (const sign of [-1, 1]) {
          stone(x, deckY + 0.25 + sign * 0.11, z, 0.019, 0.019, pitch - 0.38);
          stone(x, deckY + 0.25, z + sign * (pitch - 0.4) / 2, 0.019, 0.208, 0.019);
        }
        const boss = new THREE.Mesh(new THREE.OctahedronGeometry(1), MAT.marble);
        boss.position.set(x, deckY + 0.25, z); boss.scale.set(0.026, 0.078, 0.19); g.add(boss);
      }
      // Abacus under each short support, aligned with the centre of the bay.
      stone(sx * railX, deckY + 0.724, z, 0.149, 0.047, 0.186);
      stone(sx * railX, deckY + 0.499, z, 0.138, 0.046, 0.154);
    }
  }
  const pav = A.pavilion({ n: 4, r: 2.9, h: 3.4, platform: porch.rise, plaque: p.plaque });
  pav.position.y = deckY; g.add(pav);
  // 第四十回：说笑之间，已来至沁芳亭子上……贾母倚柱坐下，命刘姥姥也坐在旁边
  addProp(p, 'jiamu', -1.55, 1.75, 1.25, 0.5, deckY + 0.3);
  addProp(p, 'liulaolao', 0.2, 2.05, 1.2, -0.3, deckY + 0.3);
  A.addCouplet(pav, p.couplet, { y: 0.3, h: 3.4, x: 2.05, z: 2.05 + 0.2 });
  label(p, 13);
};

B.zhengdian = (p, g) => {
  // 第十七回：崇阁巍峨，层楼高起，面面琳宫合抱，迢迢复道萦纡，青松拂檐，玉栏绕砌，金辉兽面，彩焕螭头。
  // 第十八回：正殿匾"顾恩思义"及联；正楼曰大观楼，东面飞楼曰缀锦阁，西面斜楼曰含芳阁；月台。
  // 月台 (marble terrace) in front of the main hall
  palaceCourt(p, g);
  for (const sx of [-1, 1]) {
    for (const path of [[[13.6, 20], [17, 20], [17, 6.6], [13.6, 6.6]], [[2.6, 20], [8.4, 20]]]) {
      const bal = A.balustrade(path.map(([x, z]) => [sx * x, z]));
      bal.position.y = court.top; g.add(bal);
    }
  }
  for (const x of stairs) flight(g, court, x, 5);
  // 正殿 · 顾恩思义 — seven bays, 斗拱, green glazed tiles
  const hallMain = A.hall({
    strongWeathering: true,
    pitch: 0.23, w: 26, d: 12, h: 5.2, bays: 7, roofType: 'xieshan', roofMat: MAT.tile, dougong: true, paint: 'hexi', lattice: 'wanzi',
    platform: court.top, steps: false, platMat: MAT.marble, plaque: '顧恩思義', plaqueOpts: { width: 4.4 }, lanterns: 'palace', roofH: 5.2,
    couplet: ['天地啟宏慈赤子蒼頭同感戴', '古今垂曠典九州萬國被恩榮'] });
  furnish('zhengdian', hallMain, { w: 26, d: 12, h: 5.2, platform: 1.4 });
  hallMain.position.z = 0; g.add(collide(hallMain));
  // 大观楼 behind, flanked by 缀锦阁 (east) and 含芳阁 (west)
  const main = A.lou({ pitch: 0.23, stairSide: 1, w: 22, d: 10, h1: 4.6, h2: 4.0, bays: 7, roofType: 'xieshan', roofMat: MAT.tile, plaque: '大觀樓', paint: 'hexi' });
  main.position.set(0, 0, -22); g.add(collide(main));
  const east = A.lou({ stairSide: -1, w: 10, d: 7, h1: 3.8, h2: 3.4, bays: 3, roofType: 'xieshan', roofMat: MAT.tile, plaque: '綴錦閣', paint: 'hexi' });
  east.position.set(25, 0, -16); east.rotation.y = -Math.PI / 2; g.add(collide(east));
  const west = A.lou({ stairSide: 1, w: 10, d: 7, h1: 3.8, h2: 3.4, bays: 3, roofType: 'xieshan', roofMat: MAT.tile, plaque: '含芳閣', paint: 'hexi' });
  west.position.set(-25, 0, -16); west.rotation.y = Math.PI / 2; g.add(collide(west));
  main.userData.gallery.id = 'daguan';
  west.userData.gallery.id = 'hanfang';
  east.userData.gallery.id = 'zhuijin';
  // 复道萦纡: corridors tie hall, tower and side pavilions together
  g.add(A.corridor([[-13.5, -2], [-21, -2], [-21, -11]], {crossing:{0:0}}));
  g.add(A.corridor([[13.5, -2], [21, -2], [21, -11]], {crossing:{0:0}}));
  g.add(A.corridor([[-25, -21], [-25, -26], [-11, -26]]));
  g.add(A.corridor([[25, -21], [25, -26], [11, -26]]));
  g.add(A.corridor([[-17, 8], [-26, 8], [-26, 22], [-12, 24]], {crossing:{0:0,1:2,2:2}}));
  g.add(A.corridor([[17, 8], [26, 8], [26, 22], [12, 24]], {crossing:{0:0,1:2,2:2}}));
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
  label(p, 24);
};

// ---- 玉石牌坊 ------------------------------------------------------------------------------
// 第十七回「只見正面現出一座玉石牌坊來，上面龍蟠螭護，玲瓏鑿就」。形制依北京大观园实景
// (research/refs_web/realsee/shengqinbieshu)：四柱三间冲天式，无屋顶；方柱出头戴莲瓣，柱前后夹
// 卷云戗石（抱鼓）；明间大额枋上是字牌和上枋，次间低一级；额为白石刻字填金。
// 次额「芳岸」「玉津」与背面「國恩家慶」「雲影」「波光」借自北京实景园（1987 年剧组所建），非原著。
let _pfMats = null;
function paifangMaterials() {
  if (_pfMats) return _pfMats;
  // Both plain blocks and carved panels share the same stone and rain streaks.
  const stone = (bumpMap = null) => triplanarPBR(
    new THREE.MeshStandardMaterial({ bumpMap, bumpScale: 0.011 }), 'marble_rock_02',
    { scale: 0.45, tint: '#c9c5bb', rough: 0.88, normalScale: 0.31, key: 'pf' }
  );
  // carved faces (额枋、花板): relief drawn into a canvas used as albedo shading + bump
  const carve = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, w, h);
    draw(x, w, h);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  // 额枋: a sunk panel with 旋子-style whorls at each end and a running 螭 scroll in the middle
  const beamBump = carve(1024, 128, (x, w, h) => {
    x.strokeStyle = '#d8d8d8'; x.lineWidth = 6; x.strokeRect(10, 10, w - 20, h - 20);
    x.fillStyle = '#5a5a5a'; x.fillRect(22, 22, w - 44, h - 44);
    x.lineCap = 'round';
    for (const cx of [90, w - 90]) for (const r of [40, 27, 14]) { x.strokeStyle = '#c8c8c8'; x.lineWidth = 7; x.beginPath(); x.arc(cx, h / 2, r, 0, Math.PI * 2); x.stroke(); }
    x.strokeStyle = '#bdbdbd'; x.lineWidth = 9;
    for (let i = 0; i < 10; i++) { // 卷草 scroll
      const x0 = 170 + i * 69;
      x.beginPath(); x.moveTo(x0, h / 2 + 22);
      x.bezierCurveTo(x0 + 20, h / 2 - 34, x0 + 52, h / 2 - 30, x0 + 46, h / 2 - 2);
      x.bezierCurveTo(x0 + 42, h / 2 + 18, x0 + 22, h / 2 + 10, x0 + 28, h / 2 - 6);
      x.stroke();
    }
  });
  // Keep the silhouette of the braces, with the same dressed finish as the posts.
  _pfMats = { plain: stone(), beam: stone(beamBump) };
  return _pfMats;
}
// White-stone inscription board: characters cut in and filled with gold, read right to left.
function stoneGoldPlaque(text, w, h) {
  const chars = [...text], n = chars.length;
  const H = 220, W = Math.round(H * w / h);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  // Match the adjoining stone after the linear albedo adjustment.
  x.fillStyle = '#635e55';
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '90,86,78' : '250,248,240'},${0.03 + Math.random() * 0.05})`; x.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 10, 1 + Math.random() * 4); }
  // raised frame with a sunk field
  x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 5; x.strokeRect(12, 12, W - 24, H - 24);
  x.strokeStyle = 'rgba(60,56,50,0.45)'; x.lineWidth = 3; x.strokeRect(19, 19, W - 38, H - 38);
  const cw = Math.min((W - 60) / n, H * 0.82);
  x.font = `bold ${Math.round(cw * 0.8)}px "Kaiti SC","STKaiti","KaiTi",serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  chars.forEach((ch, i) => {
    const cx = W / 2 + ((n - 1) / 2 - i) * cw; // 右起
    x.fillStyle = 'rgba(40,34,24,0.7)'; x.fillText(ch, cx + 4, H / 2 + 5);   // cut edge in shadow
    x.fillStyle = '#a07a26'; x.fillText(ch, cx, H / 2);                     // 填金
    x.fillStyle = 'rgba(255,236,170,0.35)'; x.fillText(ch, cx - 1.5, H / 2 - 2);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.userData.keepSeparate = true;
  return m;
}
function paifangGeometry() {
  const plain = [], beam = [];
  const boxAt = (list, w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); list.push(b); return b; };
  const PW = 0.66;                                   // 方柱 0.66 m
  const cols = [[-5.05, 5.7], [-2.05, 7.1], [2.05, 7.1], [5.05, 5.7]]; // [x, shaft height]
  for (const [cx, hgt] of cols) {
    boxAt(plain, PW, hgt, PW, cx, hgt / 2, 0);
    boxAt(plain, PW + 0.5, 0.38, PW + 0.5, cx, 0.11, 0);     // 柱础 / 夹杆石座
    // 仰覆莲共用腰线。每瓣两点托住圆唇、一点收进瓣沟，上下错半瓣。
    boxAt(plain,0.88,0.11,0.88,cx,hgt+0.055,0);
    const lotus = new THREE.BufferGeometry();
    const vertices = [], lotusUV = [], indices = [];
    const n = 24;
    for (let i=0;i<n;i++) {
      const lower = i%3===0 ? 0 : 1, upper = i%3===1 ? 0 : 1;
      const profile = [
        [0.19,0.11], [0.34+0.10*lower,0.20-0.067*lower],
        [0.32+0.10*lower,0.265], [0.30,0.35],
        [0.32+0.10*upper,0.435], [0.34+0.10*upper,0.50+0.067*upper],
        [0.09,0.54],
      ];
      for (const [j,[r,y]] of profile.entries()) {
        const angle = (i+(j>3 ? 0.5 : 0))*2*Math.PI/n;
        vertices.push(cx+r*Math.sin(angle),hgt+y,r*Math.cos(angle));
        lotusUV.push(i/n,j/6);
        if (j===0) continue;
        const a = i*7+j, b = ((i+1)%n)*7+j;
        indices.push(a-1,b-1,a,a,b-1,b);
      }
    }
    lotus.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    lotus.setAttribute('uv',new THREE.Float32BufferAttribute(lotusUV,2));
    lotus.setIndex(indices);
    lotus.computeVertexNormals();
    plain.push(lotus,new THREE.SphereGeometry(0.15,8,6).translate(cx,hgt+0.65,0));
    // 戗石 front and back: a tall wedge whose face rolls into a scroll at the foot
    const sh = new THREE.Shape();
    const L = hgt > 6 ? 1.9 : 1.6, Ht = hgt > 6 ? 3.1 : 2.6;
    sh.moveTo(0, -0.06); sh.lineTo(L, -0.24); sh.lineTo(L, 0.32);
    sh.bezierCurveTo(L + 0.05, 0.85, L * 0.55, 0.75, L * 0.55, 1.1);
    sh.bezierCurveTo(L * 0.5, 1.6, 0.25, Ht * 0.7, 0.12, Ht); sh.lineTo(0, Ht); sh.closePath();
    const ex = new THREE.ExtrudeGeometry(sh, { depth: 0.46, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 10 });
    // shape (u,v) metres → texture 0..1
    const uv = ex.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (L + 0.1), uv.getY(i) / Ht);
    for (const s of [1, -1]) {
      const g = ex.clone();
      g.translate(0, 0, -0.23);                 // centre the slab on the column axis
      g.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2); // shape u runs along ±z
      g.translate(cx, 0, s * PW / 2);
      plain.push(g);
    }
  }
  // 明间: 大额枋 · 字牌 · 上枋 (出头 past the columns)
  const cIn = 2.05 - PW / 2, sIn = 5.05 - PW / 2;
  boxAt(beam, 4.1 + PW + 0.6, 0.62, 0.5, 0, 5.05, 0);
  boxAt(plain, cIn * 2, 0.9, 0.34, 0, 5.81, 0);     // 字牌 back plate
  boxAt(beam, 4.1 + PW + 0.9, 0.42, 0.56, 0, 6.47, 0);
  boxAt(plain, 4.1 + PW + 1.0, 0.1, 0.62, 0, 6.73, 0);
  // 花板 under the 大额枋 (thin openwork-looking slab) and 雀替 at the column heads
  boxAt(beam, cIn * 2, 0.32, 0.26, 0, 4.58, 0);
  for (const s of [-1, 1]) {
    const q = new THREE.Shape(); q.moveTo(0, 0); q.lineTo(0.9, 0); q.bezierCurveTo(0.6, -0.08, 0.3, -0.25, 0, -0.5); q.lineTo(0, 0);
    const qg = new THREE.ExtrudeGeometry(q, { depth: 0.22, bevelEnabled: false, curveSegments: 6 }); qg.translate(0, 0, -0.11);
    if (s > 0) qg.rotateY(Math.PI);
    qg.translate(s * cIn, 4.42, 0); plain.push(qg);
  }
  // 次间: 额枋 · 字牌 · 上枋, one step lower
  for (const s of [-1, 1]) {
    const cx = s * 3.55, span = 3.0 - PW;
    boxAt(beam, span + 0.2, 0.5, 0.44, cx, 3.75, 0);
    boxAt(plain, span, 0.72, 0.3, cx, 4.36, 0);
    boxAt(beam, span + 0.9, 0.36, 0.5, cx + s * 0.35, 4.9, 0);
    boxAt(plain, span + 1.0, 0.08, 0.56, cx + s * 0.35, 5.12, 0);
  }
  const merge = (l) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
  return { plain: merge(plain), beam: merge(beam) };
}

B.paifang = (p, g) => {
  // The palace flattening overlaps the gateway. Seat the bases on the finished paving.
  levels.paifang = heightAt(p.x,p.z)+0.045;
  const M = paifangMaterials(), G = paifangGeometry();
  for (const k of ['plain', 'beam']) {
    const m = new THREE.Mesh(G[k], M[k]); m.userData.keepSeparate = true; m.userData.shadow = true; g.add(m);
  }
  // 额: white stone, carved and gilded. 元妃命将'天仙寶境'换作'省親別墅'（第十八回）
  const pl = stoneGoldPlaque('省親別墅', 3.0, 0.78); pl.position.set(0, 5.81, 0.175); g.add(pl);
  for (const [t, x] of [['芳岸', -3.55], ['玉津', 3.55]]) { const m = stoneGoldPlaque(t, 2.0, 0.62); m.position.set(x, 4.36, 0.155); g.add(m); }
  for (const [t, x, w, y, h] of [['國恩家慶', 0, 3.0, 5.81, 0.78], ['雲影', 3.55, 2.0, 4.36, 0.62], ['波光', -3.55, 2.0, 4.36, 0.62]]) {
    const m = stoneGoldPlaque(t, w, h); m.position.set(x, y, -(x ? 0.155 : 0.175)); m.rotation.y = Math.PI; g.add(m);
  }
  pl.userData.paifangPlaque = true;
  label(p, 13);
};
