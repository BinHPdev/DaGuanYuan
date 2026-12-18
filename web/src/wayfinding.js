// Discreet visitor aids, separate from the novel's inscriptions. Each arrow takes
// its bearing from the outgoing path at a fork, not a straight line through walls.
import * as THREE from 'three';
import { MAT } from './arch.js';
import { heightAt } from './terrain.js';
import { landing } from './axisFloors.js';
import L from './layout.json';

const bridge = L.places.find(p => p.id === 'qinfangting');
const bridgeZ = bridge.z - landing.center;
const forks = [
  // [post X, post Z, junction, [name, next waypoint] ...]
  [2.8, 137.5, [0, 140], ['翠嶂', [-8, 118]], ['怡紅院', [30, 142]]],
  // Just inside the north parapet, out of the left turn taken by the guided walk.
  [bridge.x + 0.75, bridgeZ - landing.depth / 2 + 0.36, [bridge.x, bridgeZ],
    ['瀟湘館', [-landing.halfWidth, bridgeZ]], ['櫳翠庵', [landing.halfWidth, bridgeZ]]],
  // Follow gardenRoute's gate approaches rather than pointing to the back walls.
  [-30, 60, [-33, 63], ['瀟湘館', [-39, 67]], ['蓼風軒', [-36, 47]]],
  [43, 49, [42, 46], ['滴翠亭', [32, 39]], ['怡紅院', [50, 46]]],
  [82, -14, [85, -14], ['荇葉渚', [82, -21]], ['秋爽齋', [90, -14]]],
];

// One atlas and material for all inscriptions. The reverse face has its own
// outward-facing plane so that a physical direction never reverses its lettering.
function inscriptionAtlas(names) {
  const sheet = document.createElement('canvas');
  const w = 512, h = 128;
  sheet.width = w;
  sheet.height = names.length * h;
  const ctx = sheet.getContext('2d');
  ctx.font = 'bold 84px "Kaiti SC","STKaiti","KaiTi","Songti SC","Noto Serif CJK SC",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [i, name] of names.entries()) {
    ctx.save();
    ctx.translate(0, i * h);
    ctx.fillStyle = '#533b29';
    ctx.fillRect(0, 0, w, h);
    for (let j = 0; j < h; j++) {
      ctx.strokeStyle = j % 3 ? '#eed19b11' : '#2a1a124d';
      ctx.beginPath(); ctx.moveTo(0, j);
      ctx.bezierCurveTo(180, j + 5 * Math.sin(j * 0.4), 335, j + 7 * Math.sin(j * 0.27), w, j);
      ctx.stroke();
    }
    ctx.strokeStyle = '#bf9c61';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [x, y] of [[27, 9], [485, 9], [485, 21], [498, 21], [498, 107], [485, 107],
      [485, 119], [27, 119], [27, 107], [14, 107], [14, 21], [27, 21]]) ctx.lineTo(x, y);
    ctx.closePath(); ctx.stroke();
    for (const [k, glyph] of [...name].entries()) {
      const x = w / 2 + (k - (name.length - 1) / 2) * 116;
      ctx.fillStyle = '#2a170d'; ctx.fillText(glyph, x + 1, 68);
      ctx.fillStyle = '#f7e8c3'; ctx.fillText(glyph, x, 65);
    }
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.83 });
}

export function buildSigns() {
  const signs = new THREE.Group();
  signs.name = 'wayfinding';
  const names = [...new Set(forks.flatMap(([, , , ...arms]) => arms.map(([name]) => name)))];
  const ink = inscriptionAtlas(names);
  const outline = new THREE.Shape();
  outline.moveTo(0, -0.122);
  outline.lineTo(0.97, -0.122);
  outline.lineTo(1.12, 0);
  outline.lineTo(0.97, 0.122);
  outline.lineTo(0, 0.122);
  outline.closePath();
  const plank = new THREE.ExtrudeGeometry(outline, {
    depth: 0.056, bevelEnabled: true, bevelSegments: 1, bevelThickness: 0.006, bevelSize: 0.005,
  }).translate(0, 0, -0.028);
  const post = new THREE.BoxGeometry(0.126, 1.79, 0.126);
  const finial = new THREE.CylinderGeometry(0.04, 0.14, 0.085, 4).rotateY(Math.PI / 4);
  const pin = new THREE.SphereGeometry(0.016, 8, 5);
  function add(parent, geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  for (const [x, z, [jx, jz], ...arms] of forks) {
    const g = new THREE.Group();
    signs.add(g);
    const onBridge = jx === bridge.x && jz === bridgeZ;
    g.position.set(x, onBridge ? landing.top : heightAt(x, z), z);
    add(g, new THREE.BoxGeometry(0.245, 0.26, 0.245), MAT.stone, 0, onBridge ? 0.13 : 0.065, 0);
    add(g, post, MAT.columnPlain, 0, 0.895, 0);
    add(g, finial, MAT.beamPlain, 0, 1.82, 0);
    add(g, new THREE.BoxGeometry(0.155, 0.026, 0.155), MAT.doorStud, 0, 1.766, 0);
    for (const [i, [name, [tx, tz]]] of arms.entries()) {
      const arm = new THREE.Group();
      arm.position.y = 1.58 - i * 0.32;
      arm.rotation.y = Math.atan2(jz - tz, tx - jx);
      g.add(arm);
      add(arm, plank, MAT.beamPlain, 0, 0, 0);
      const label = new THREE.PlaneGeometry(0.85, 0.214);
      const uv = label.attributes.uv;
      for (let k = 0; k < uv.count; k++) {
        uv.setY(k, 1 - (names.indexOf(name) + 0.012 + (1 - uv.getY(k)) * 0.976) / names.length);
      }
      for (const side of [-1, 1]) {
        add(arm, label, ink, 0.532, 0, side * 0.035).rotation.y = side < 0 ? Math.PI : 0;
        add(arm, pin, MAT.doorStud, 1.005, 0, side * 0.034);
      }
    }
  }
  return signs;
}
