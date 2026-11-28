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
import { stoneArchBridge, masonry, oldWoodMat } from '../details.js';
import {
  B, BAMBOO, P, addFlora, addProp, animatedTextures, bambooTexture, carvedText, collide, colliderOwners, crawlVines, flora, inscription, label, labels, lateFlora, levels, place, props, rockery, sdfGrad, sdfTop, toWorld, tuftGeometry, vineLeafTexture, wineFlag,
} from './_kit.js';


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
