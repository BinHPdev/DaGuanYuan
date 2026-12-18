// 栊翠庵，第四十九回「十數株紅梅如胭脂一般，映著雪色」。
// One old trunk, successive lateral forks, then short fruiting spurs. All
// blossoms sit on these shoots and share their wind motion. No extra meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function plumTree(tube) {
  const V = THREE.Vector3, bark = '#897565', wood = [], blooms = [];
  let seed = 49017;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const trunk = [[0,-0.4,0],[0,0.08,0],[0.11,0.53,-0.03],[0.04,0.84,0.07],
    [0.13,1.12,0.12],[0.35,1.38,0.07],[0.46,1.72,-0.05],[0.36,2.03,-0.09],
    [0.47,2.24,-0.18],[0.42,2.51,-0.34]].map(p => new V(...p));
  wood.push(tube(trunk, 0.181, 0.026, 9, bark));

  function branch(base, az, length, rise, steps, thickness, tip, sides) {
    const points = [base], sweep = (random() - 0.5) * 1.22;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1), a = az + sweep * t + (random() - 0.5) * 0.52;
      const e = rise + (t - 0.5) * 0.58 + (random() - 0.5) * 0.43;
      const tangent = new V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      points.push(points[i].clone().addScaledVector(tangent, length / steps));
    }
    wood.push(tube(points, thickness, tip, sides, bark));
    return points;
  }

  function flowers(points, i) {
    const count = 2;
    const axis = points[i].clone().sub(points[i-1]).normalize();
    const align = new THREE.Quaternion().setFromUnitVectors(new V(1, 1, 0).normalize(), axis);
    const roll = random() * Math.PI;
    for (let j = 0; j < count; j++) {
      const p = points[i-1].clone().lerp(points[i], (j + 0.15 + random()*0.7) / count);
      // Spread the smaller flowers over more of the shoot at the same card count.
      const size = 0.50 + random() * 0.15;
      const card = new THREE.PlaneGeometry(size, size);
      card.applyQuaternion(align);
      card.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(axis, roll + j * 1.57));
      card.translate(p.x, p.y, p.z);
      const n = new V(p.x - 0.22, 0.45 + 0.33 * (p.y - 2), p.z).normalize();
      const color = new Float32Array(12);
      const light = 0.79 + random() * 0.36;
      for (let j = 0; j < 4; j++) {
        card.attributes.normal.setXYZ(j, n.x, n.y, n.z);
        color.set([light, light, light], 3 * j);
      }
      card.setAttribute('color', new THREE.BufferAttribute(color, 3));
      blooms.push(card);
    }
  }
  for (let k = 0; k < 6; k++) {
    const angle = 2.39996 * k + 2.82;
    const main = branch(trunk[k + 4], angle, 1.76 - k * 0.127, 0.51 + 0.058 * k, 6, 0.082 - k * 0.011, 0.007, 6);
    for (let j = 0; j < 4; j++) {
      const side = (j % 2 ? 1 : -1), a = angle + side * (0.58 + random() * 0.88);
      const twig = branch(main[j + 2], a, 0.54 + random() * 0.45, 0.4 + random() * 0.81, 4,
        (0.028 - 0.004 * j) * (1 - k * 0.095), 0.003, 4);
      flowers(twig, 2 + (j + k) % 3);
      for (let m = 1; m <= 2; m++) {
        const spur = branch(twig[m + 1], a + side * (m === 1 ? -1.2 : 0.89),
          0.19 + random() * 0.3, 0.69 + random() * 0.72, 2, 0.006, 0.0018, 3);
        if (m === 2) flowers(spur, 2);
      }
    }
  }
  return { wood: mergeGeometries(wood), flower: mergeGeometries(blooms), tex: 'small' };
}

// The real shoot runs along the rising diagonal after the canvas Y flip.
// Keep each corolla isolated, including the one over the attachment point.
export function plumBlossoms() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const g = canvas.getContext('2d');
  g.scale(2, 2);
  const flowers = [[22, 231], [78, 214], [47, 172], [105, 177],
    [149, 203], [76, 116], [128, 128], [183, 143],
    [105, 57], [165, 81], [228, 89], [207, 23]];
  function dot(x, y, radius, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fill();
  }
  flowers.forEach(([x, y], i) => {
    g.save();
    g.translate(x, y);
    g.rotate(i * 2.4);
    const radius = 16.5 + 1.3 * Math.cos(i * 4.7);
    for (let k = 0; k < 5; k++) {
      g.rotate(2 * Math.PI / 5);
      dot(0, radius * 0.51, radius * 0.49, '#b0303c');
    }
    dot(0, 0, 4.2, '#c85560');
    for (let k = 0; k < 5; k++) {
      g.rotate(2 * Math.PI / 5);
      dot(0, 3.2, 0.85, '#ffda91');
    }
    g.restore();
  });
  dot(28, 122, 8, '#982a40');
  dot(159, 27, 9, '#a02c40');
  dot(224, 164, 7, '#982a40');
  return canvas;
}
