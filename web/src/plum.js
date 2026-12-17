// 栊翠庵，第四十九回「十數株紅梅如胭脂一般，映著雪色」。
// One old trunk, successive lateral forks, then short fruiting spurs. All
// blossoms sit on these shoots and share their wind motion. No extra meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function plumTree(tube) {
  const V = THREE.Vector3, bark = '#a5988c', wood = [], blooms = [];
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

  function flowers(points, start) {
    for (let i = start; i < points.length; i++) {
      // Offset clusters along the internode, with an occasional terminal bud.
      const p = points[i].clone().lerp(points[i - 1], random() * 0.48);
      if (random() < 0.4) continue;
      const size = 0.23 + random() * 0.08;
      const card = new THREE.PlaneGeometry(size, size);
      card.rotateZ(random() * 6.28).rotateX((random() - 0.5) * 1.85).rotateY(random() * Math.PI);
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
    flowers(main, 4);
    for (let j = 0; j < 4; j++) {
      const side = (j % 2 ? 1 : -1), a = angle + side * (0.58 + random() * 0.88);
      const twig = branch(main[j + 2], a, 0.54 + random() * 0.45, 0.4 + random() * 0.81, 4,
        (0.028 - 0.004 * j) * (1 - k * 0.095), 0.003, 4);
      flowers(twig, 1);
      for (let m = 1; m <= 2; m++) {
        const spur = branch(twig[m + 1], a + side * (m === 1 ? -1.2 : 0.89),
          0.19 + random() * 0.3, 0.69 + random() * 0.72, 2, 0.006, 0.0018, 3);
        flowers(spur, 1);
      }
    }
  }
  return { wood: mergeGeometries(wood), flower: mergeGeometries(blooms), tex: 'small' };
}

// Small clusters, five overlapping round petals, a darker calyx and yellow
// stamens. The centre flower always lies on the branch attachment point.
export function plumBlossoms() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const g = canvas.getContext('2d');
  g.scale(2, 2);
  for (let i = 6; i >= 0; i--) {
    const a = 2.4 * i, distance = Math.sqrt(i) * 35;
    g.save();
    g.translate(128 + Math.cos(a) * distance, 128 + Math.sin(a) * distance * 0.83);
    g.rotate(a);
    if (i > 0 && i % 4 === 1) {
      g.fillStyle = '#ab1737'; g.beginPath(); g.ellipse(0, 0, 7, 9, 0, 0, Math.PI * 2); g.fill();
    } else {
      const size = 19 + 3 * Math.cos(i * 4.7);
      const gradient = g.createRadialGradient(0, 0, 0, 0, 0, size);
      gradient.addColorStop(0, '#8a1937');
      gradient.addColorStop(0.72, i % 3 ? '#b31d3b' : '#c12c46');
      gradient.addColorStop(1, '#d94355');
      g.fillStyle = gradient;
      for (let k = 0; k < 5; k++) {
        g.rotate(2 * Math.PI / 5);
        g.beginPath(); g.ellipse(0, size * 0.54, size * 0.34, size * 0.51, 0, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#ffda91';
      for (let k = 0; k < 8; k++) {
        g.rotate(Math.PI / 4);
        g.beginPath(); g.arc(0, size * (0.23 + (k % 2) * 0.07), 1.05, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }
  return canvas;
}
