import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// 第十七回「竹篱花障編就的月洞門」。竹篾弯成的双圈入土收脚，
// 门心与院门同轴，圈内不设门槛。用实编篱透出后方的粉墙、柳影。
export function bambooMoon() {
  const pieces = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const up = V(0, 1, 0);
  let seed = 1723;
  const rand = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  function paint(geo, hex) {
    const c = new THREE.Color(hex).multiplyScalar(.86 + .23 * rand());
    const rgb = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    geo.deleteAttribute('uv');
    geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    pieces.push(geo);
  }
  const cane = 0x9e874d, split = 0xb79e65, cord = 0x62462c;
  function stick(a, b, r, color = cane) {
    const d = b.clone().sub(a);
    const mid = a.clone().lerp(b, .5);
    const geo = new THREE.CylinderGeometry(r * .96, r, d.length() + .003, r < .02 ? 5 : 7, 1, r < .02);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
    paint(geo.translate(mid.x, mid.y, mid.z), color);
  }
  const R = 1.59, Y = 1.25;
  const point = (a, r, z) => V(r * Math.sin(a), Y + r * Math.cos(a), z);
  for (const z of [-.064, .064]) {
    for (const r of [R, R + .063]) {
      const geo = new THREE.TorusGeometry(r, .035, 7, 76, 5.32);
      geo.rotateZ(Math.PI / 2 - 2.66);
      paint(geo.translate(0, Y, z), r === R ? split : cane);
    }
  }
  // Lashings bridge the two faces of the bent frame.
  for (let i = -10; i <= 10; i++) {
    const a = i * .239;
    const p = point(a, R + .031, 0);
    for (const offset of [-.014, 0, .014]) {
      const loop = new THREE.TorusGeometry(.105, .009, 4, 12);
      // Orient ring in the radial / depth plane, stacked along the tangent.
      loop.scale(1.1, .8, 1).rotateY(Math.PI / 2).rotateZ(-a);
      paint(loop.translate(p.x + offset * Math.cos(a), p.y - offset * Math.sin(a), 0), cord);
    }
  }
  const crown = x => 2.97 - .30 * (x - 1.65);
  for (const side of [-1, 1]) {
    const P = (x, y, z = 0) => V(side * x, y, z);
    for (const x of [1.68, 2.96, 4.24]) {
      const h = crown(x);
      stick(P(x, -.24), P(x, h + .09), .071);
      for (let y = .28 + rand() * .22; y < h; y += .41) stick(P(x, y), P(x, y + .021), .078, split);
      for (const y of [.22, 1.21, h]) stick(P(x, y - .037), P(x, y + .037), .082, cord);
    }
    for (const y of [.22, 1.21]) {
      const start = Math.sqrt(1.62 ** 2 - (y - Y) ** 2);
      stick(P(start, y), P(4.31, y), .047);
    }
    stick(P(1.68, crown(1.68)), P(4.33, crown(4.33)), .055);
    // Diamond lattice clipped analytically to the sloping upper rail and lower sill.
    for (const slope of [-1.23, 1.23]) {
      for (let b = -5; b < 9; b += .42) {
        const foot = (.22 - b) / slope, head = (crown(0) - b) / (slope + .30);
        const a = Math.max(1.68, Math.min(foot, head));
        const end = Math.min(4.24, Math.max(foot, head));
        if (end > a) stick(P(a, b + slope * a, slope * .017), P(end, b + slope * end, slope * .017), .021, split);
      }
    }
    // Return the low spandrels into the circular rim.
    for (let x = 1.32; x < 1.65; x += .104) {
      const dy = Math.sqrt(1.64 ** 2 - x ** 2);
      if (Y - dy > .22) stick(P(x, .22), P(x, Y - dy), .019, split);
      stick(P(x, Y + dy), P(x, crown(1.68)), .019, split);
    }
  }
  stick(V(-1.68, crown(1.68), 0), V(1.68, crown(1.68), 0), .055);
  for (let i = -12; i <= 12; i++) {
    const x = i * .104;
    stick(V(x, Y + Math.sqrt(1.64 ** 2 - x ** 2), 0), V(x, crown(1.68), 0), .019, split);
  }

  // Rose canes start at the feet of the screen, turn onto the top rail, then trail.
  function oval(p, w, h, d, angle, color) {
    const geo = new THREE.SphereGeometry(1, 5, 3);
    geo.scale(w, h, d).rotateX(rand() * .66 - .33).rotateZ(angle);
    paint(geo.translate(p.x, p.y, p.z), color);
  }
  function foliage(p, face) {
    for (const sign of [-1, 1]) {
      const a = sign * (.45 + rand() * 1.7);
      const h = .075 + rand() * .074;
      oval(p.clone().add(V(-Math.sin(a) * h, Math.cos(a) * h, 0)), .052, h, .015, a,
        [0x506531, 0x6a813f, 0x415d35, 0x859049][Math.floor(rand() * 4)]);
    }
    if (rand() > .115 || p.y < .6) return;
    const color = rand() < .55 ? 0xeaa596 : 0xf7dcc1;
    for (let i = 0; i < 5; i++) {
      const a = i * 2 * Math.PI / 5;
      oval(p.clone().add(V(-.042 * Math.sin(a), .042 * Math.cos(a), face * .036)), .038, .05, .016, a, color);
    }
    oval(p.clone().add(V(0, 0, face * .05)), .025, .025, .019, 0, 0xd9a343);
  }
  for (const [side, x, end, face] of [[-1, 4.19, 2.8, 1], [-1, 2.91, -.27, 1], [1, 4.12, 3.21, 1],
    [1, 1.79, 1.03, 1], [-1, 3.66, 1.35, -1], [1, 2.85, .44, -1]]) {
    const top = t => 2.97 - .3 * Math.max(0, t - 1.65);
    const path = new THREE.CatmullRomCurve3([
      V(x, -.15, .14), V(x - .18, .77, .105), V(x + .09, 1.58, .15),
      V(x - .14, top(x), .11), V(end, top(end) + .035, .15),
      V(end - .08, top(end) - (end > 2 ? .64 : .13), .21),
    ]);
    const samples = path.getSpacedPoints(Math.ceil(path.getLength() / .115));
    let prev;
    for (const v of samples) {
      v.x *= side; v.z *= face;
      if (prev) stick(prev, v, .013, 0x635231);
      if (v.y > .12) foliage(v, face);
      prev = v;
    }
  }
  const mesh = new THREE.Mesh(mergeGeometries(pieces), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .87 }));
  mesh.name = '怡红院·竹篱花障';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
