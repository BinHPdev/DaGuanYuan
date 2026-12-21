// 正门五间，桶瓦泥鰍脊。第十七回的气派在材质和进深，门窗木作不施朱粉。
import * as THREE from 'three';
import { hall, MAT, latticeMat } from '../arch.js';
import { reliefNormal, xifancaoTexture } from '../textures.js';
import { heightAt } from '../terrain.js';

const bay = 4.1, depth = 8, platform = 1.08, h = 5.2;
const top = platform + h, face = depth / 2, screen = face - 1.48;
const edge = face + 0.6, end = 2.5 * bay + 0.6;

function place(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function block(parent, mat, x, y, z, w, h, d) {
  return place(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
}

// 第七十五回「園之正門俱已大開，吊著羊角大燈」。The pale horn follows
// the existing evening lamp levels and participates in nearby point lighting.
function hornLamps(g) {
  const horn = new THREE.MeshStandardMaterial({ color: '#e5c78a', roughness: 0.78, emissive: '#ffb65d' });
  Object.defineProperty(horn, 'emissiveIntensity', { get: () => MAT.lantern.emissiveIntensity });
  const profile = [[0.19, -0.42], [0.32, -0.3], [0.36, -0.18], [0.36, 0.18], [0.32, 0.3], [0.19, 0.42]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const shade = new THREE.LatheGeometry(profile, 16);
  for (const x of [-bay, bay]) {
    const lamp = new THREE.Group();
    lamp.position.set(x, top - 1.61, face + 0.58); g.add(lamp);
    block(lamp, MAT.wood, 0, 1.12, -0.27, 0.08, 0.1, 0.84);
    place(lamp, shade, horn, 0, 0, 0).userData.lantern = true;
    place(lamp, new THREE.CylinderGeometry(0.015, 0.015, 0.65, 6), MAT.dark, 0, 0.76, 0);
    for (const s of [-1, 1]) {
      place(lamp, new THREE.CylinderGeometry(0.23, 0.23, 0.08, 16), MAT.lanternRib, 0, s * 0.44, 0);
      place(lamp, new THREE.CylinderGeometry(0.363, 0.363, 0.018, 16), MAT.doorStud, 0, s * 0.18, 0);
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4;
      const line = profile.map(({x, y}) => new THREE.Vector3(x * Math.cos(a), y, x * Math.sin(a)));
      place(lamp, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 10, 0.009, 4), MAT.lanternRib, 0, 0, 0);
    }
    place(lamp, new THREE.CylinderGeometry(0.024, 0.06, 0.29, 8), MAT.lanternRib, 0, -0.62, 0);
  }
}

// Separate carved panels so a scroll never stretches across the entire 22 m plinth.
function stylobate(g) {
  const t = xifancaoTexture();
  const ctx = t.image.getContext('2d');
  // Acanthus leaves grow from the existing C-scrolls, with a shadow below the cuts.
  for (const [offset, shade] of [[1.4, '#796f6188'], [-0.6, '#eee8dccc']]) {
    ctx.fillStyle = shade;
    for (let x = 0; x < 512; x += 64) {
      ctx.save();
      ctx.translate(x + 5, 34 + offset);
      for (const angle of [-1.26, -0.98, -0.7]) {
        ctx.save(); ctx.rotate(angle); ctx.beginPath();
        ctx.moveTo(0, 0); ctx.quadraticCurveTo(10, -9, 19, -5);
        ctx.quadraticCurveTo(16, -1, 0, 0); ctx.fill(); ctx.restore();
      }
      ctx.restore();
    }
  }
  const relief = new THREE.MeshStandardMaterial({ map: t, color: '#c8c6bf', normalMap: reliefNormal(t, 4), roughness: 0.86 });
  for (const s of [-1, 1]) {
    for (const [y, thick, lip] of [[0.14, 0.23, 0.12], [0.34, 0.09, 0.07], [0.82, 0.08, 0.07], [0.96, 0.16, 0.13]]) {
      block(g, MAT.marble, 0, y, s * (edge + lip / 2 - 0.01), end * 2 + lip * 2, thick, lip + 0.02);
      block(g, MAT.marble, s * (end + lip / 2 - 0.01), y, 0, lip + 0.02, thick, edge * 2 - 0.05);
    }
    const start = bay / 2 + 0.26, span = (end - start) / 3;
    for (let k = 0; k < 3; k++) {
      const c = s * (start + span * (k + 0.5));
      for (const side of [-1, 1]) block(g, relief, c, 0.58, side * edge, span - 0.06, 0.4, 0.065);
      block(g, relief, s * end, 0.58, (k - 1) * 3, 2.94, 0.4, 0.065).rotation.y = Math.PI / 2;
    }
    // 两面垂带石已随 hall 的踏跺生成，避免两套石件相互穿插。
  }
}

function timberRoof(g) {
  // Exposed tie beams over the through-passage, with a boarded ceiling resting on them.
  block(g, MAT.wood, 0, top + 0.11, 0, bay * 5, 0.12, depth);
  for (let k = -5; k <= 5; k += 2) {
    block(g, MAT.beamPlain, k * bay / 2, top - 0.14, 0, 0.33, 0.4, depth);
  }
  for (const s of [-1, 1]) {
    block(g, MAT.beamPlain, 0, top - 0.29, s * (face + 1.24), bay * 5 + 2.54, 0.085, 0.15);
    // Natural timber tails below the tile course, without the standard blue and green paint.
    for (let i = -38; i <= 38; i++) {
      const tail = place(g, new THREE.CylinderGeometry(0.073, 0.073, 1.48, 8), MAT.wood,
        i * 0.295, top - 0.14, s * (face + 0.6));
      tail.rotation.x = s * (Math.PI / 2 + 0.135);
    }
  }
}

function screens(g) {
  const lintel = top - 0.72;
  const clear = bay - 0.52;
  for (const x of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map(n => n * bay)) {
    // 前后檐柱自带鼓镜，内排木柱单独落在白石础上。
    place(g, new THREE.CylinderGeometry(0.32, 0.36, 0.17, 16), MAT.marble, x, platform + 0.085, screen);
    place(g, new THREE.CylinderGeometry(0.23, 0.24, h - 0.17, 16), MAT.columnPlain, x, platform + (h + 0.17) / 2, screen);
    block(g, MAT.beamPlain, x, top - 0.22, (face + screen) / 2, 0.24, 0.36, face - screen);
  }
  block(g, MAT.beamPlain, 0, top - 0.35, screen, bay * 5, 0.72, 0.32);
  for (const n of [-2, -1, 1, 2]) {
    const x = n * bay, w = clear / 4;
    block(g, MAT.brick, x, platform + 0.51, screen, clear + 0.1, 1.02, 0.36);
    block(g, MAT.stone, x, platform + 1.05, screen, clear + 0.1, 0.1, 0.48);
    const y0 = platform + 1.1, split = lintel - 0.72;
    for (const y of [y0, split, lintel]) block(g, MAT.frameWood, x, y, screen, clear, 0.1, 0.17);
    for (let k = 0; k <= 4; k++) {
      const tx = x - clear / 2 + k * w;
      block(g, MAT.frameWood, tx, (lintel + y0) / 2, screen, 0.09, lintel - y0, 0.15);
      if (k === 4) break;
      place(g, new THREE.PlaneGeometry(w, split - y0), latticeMat('linghua', 'plain'), tx + w / 2, (y0 + split) / 2, screen);
      place(g, new THREE.PlaneGeometry(w, lintel - split), MAT.hangLatticePlain, tx + w / 2, (split + lintel) / 2, screen);
    }
  }
  // The pair of opened door leaves swing inward. A clear central path leads to 翠嶂.
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * clear / 2, platform + 0.04, screen);
    pivot.rotation.y = -s * 1.38;
    g.add(pivot);
    const w = clear / 2, height = lintel - platform - 0.07;
    block(pivot, MAT.beamPlain, -s * w / 2, height / 2, 0, w, height, 0.105);
    for (const y of [0.14, 0.96, height - 0.8, height - 0.14]) {
      block(pivot, MAT.wood, -s * w / 2, y, 0, w, 0.12, 0.16);
      for (let k = 1; k <= 4; k++) place(pivot, new THREE.SphereGeometry(0.039, 8, 6), MAT.doorStud, -s * k * w / 5, y, 0.085);
    }
    // 板门拼缝与门轴，轴销落在门枕上，铜环以穿鼻连接背板。
    for (let j = 1; j < 6; j++) {
      const seam = -s * w * j / 6;
      block(pivot, MAT.dark, seam, height / 2, 0.053, 0.007, height - 0.12, 0.003);
    }
    for (const y of [0.1, height - 0.1]) {
      place(pivot, new THREE.CylinderGeometry(0.083, 0.083, 0.28, 12), MAT.doorStud, 0, y, 0);
      block(pivot, MAT.doorStud, -s * 0.22, y, 0.088, 0.44, 0.062, 0.02);
    }
    const x = -s * (w - 0.28);
    place(pivot, new THREE.CylinderGeometry(0.037, 0.037, 0.096, 10), MAT.doorStud, x, 1.452, 0.138).rotation.x = Math.PI / 2;
    place(pivot, new THREE.CylinderGeometry(0.165, 0.165, 0.05, 8), MAT.doorStud, x, 1.43, 0.08).rotation.x = Math.PI / 2;
    place(pivot, new THREE.TorusGeometry(0.112, 0.022, 6, 20), MAT.doorStud, x, 1.34, 0.145);
  }
}

export function entrance(p, base) {
  const g = hall({ w: 5 * bay, d: depth, h, bays: 5, platform, roofType: 'yingshan', ridge: 'guolong', roofH: 2.92,
    colMat: MAT.columnPlain, beamMat: MAT.beamPlain, hangMat: MAT.hangLatticePlain, unpainted: true,
    openCenter: true, frontOpen: true, backWall: false, lanterns: false, platMat: MAT.marble,
    plaque: p.plaque, plaqueOpts: { width: 3.66, height: 1.36, y: top - 0.97, z: face + 0.35 } });
  // Walk registration uses d for the window line and halfD for the platform edge.
  Object.assign(g.userData.walkHall, { frontOpen: false, d: screen * 2 });
  g.traverse(o => {
    if (o.material === MAT.eave) o.material = MAT.beamPlain;
    if (o.material === MAT.soffit) o.material = MAT.wood;
  });
  timberRoof(g);
  screens(g);
  stylobate(g);
  hornLamps(g);
  // The forecourt follows the ground beyond the flattened entrance, down to the public road.
  function pave(x, z, w, d, mat, lift) {
    const geo = new THREE.PlaneGeometry(w, d, Math.ceil(w), Math.ceil(d)).rotateX(-Math.PI / 2);
    const v = geo.attributes.position;
    for (let i = 0; i < v.count; i++) v.setY(i, heightAt(p.x + x + v.getX(i), p.z + z + v.getZ(i)) - base + lift);
    geo.computeVertexNormals();
    place(g, geo, mat, x, 0, z);
  }
  pave(0, 10.5, 30, 15, MAT.paving, 0.043);
  pave(0, 12.2, bay, 11.6, MAT.marble, 0.06);
  for (const s of [-1, 1]) {
    pave(s * (bay / 2 + 0.17), 12.2, 0.34, 11.6, MAT.stone, 0.07);
    pave(s * 15.3, 10.5, 0.6, 15, MAT.stone, 0.048);
    // White plaster and rubble dado meet a dressed brick pier below the gable.
    block(g, MAT.tiger, s * 11.5, 0.58, 2.15, 1.3, 1.16, 1.04);
    block(g, MAT.brick, s * 11.5, 2.84, 2.15, 1.12, 3.36, 0.92);
    block(g, MAT.stone, s * 11.5, 4.49, 2.15, 1.36, 0.15, 1.16);
    block(g, MAT.marble, s * 5.25, 0.12, 7.42, 2.02, 0.2, 2.15);
  }
  return g;
}
