import { Vector3 } from 'three';
import { axisFloor, foot, landing } from './axisFloors.js';
import { heightAt, GROUND } from './terrain.js';

// Register explicit walking surfaces before batching removes the building hierarchy.
// A walk query never raycasts through the roof, props, or several million garden triangles.
export function buildWalkMap(places, roots, colliders) {
  const surfaces = [];
  const local = new Vector3();
  const world = (obj, x, z) => {
    const v = local.set(x, 0, z).applyMatrix4(obj.matrixWorld);
    return [v.x, v.z];
  };
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse(o => {
      const { walkHall: hall, walkBridge: bridge, walkArch: arch, walkSlab: slab, deck } = o.userData;
      if (!hall && !bridge && !arch && !slab && !['xingye', 'dicui', 'ouxiang', 'fengyao', 'zhuijin'].includes(o.name)) return;
      const base = o.matrixWorld.elements[13];
      const inverse = o.matrixWorld.clone().invert();
      function register(fn) { surfaces.push({ inverse, base, fn }); }
      if (slab) {
        register((x, z) => Math.abs(x) <= slab.w / 2 + 1e-5 && Math.abs(z) <= slab.d / 2 + 1e-5 ? slab.h / 2 : null);
      } else if (hall) {
        // The upper storey has no public stairs. Its floor must not lift visitors off the lower one.
        if (o.position.y > 3) return;
        const { halfW, halfD, platform, steps, stairWidth, w, d, bays, frontOpen } = hall;
        register((x, z) => {
          if (Math.abs(x) <= halfW && Math.abs(z) <= halfD) return platform;
          if (hall.twoSided) z = Math.abs(z);
          if (!steps || Math.abs(x) > stairWidth / 2 || z < halfD) return null;
          const i = Math.floor((z - halfD) / 0.34);
          return i < steps ? platform * (1 - i / steps) : null;
        });
        // Window bays consist of many short meshes, too small for collectColliders.
        if (!frontOpen) {
          const a = -w / 2 + Math.floor(bays / 2) * w / bays;
          const b = a + w / bays;
          if (a > -w / 2) colliders.push([...world(o, -w / 2, d / 2), ...world(o, a, d / 2)]);
          if (b < w / 2) colliders.push([...world(o, b, d / 2), ...world(o, w / 2, d / 2)]);
        }
      } else if (bridge) {
        const { points, w, y, grade = 0 } = bridge;
        for (const [x,z,u,v] of bridge.rails || []) colliders.push([...world(o,x,z),...world(o,u,v)]);
        for (let i = 1; i < points.length; i++) {
          const [ax, az] = points[i - 1], [bx, bz] = points[i];
          const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
          register((x, z) => {
            const t = ((x - ax) * dx + (z - az) * dz) / len;
            const across = ((x - ax) * dz - (z - az) * dx) / len;
            return t >= -0.55 && t <= len + 0.55 && Math.abs(across) < w / 2 - 0.19 ? y + grade * x : null;
          });
        }
      } else if (arch) {
        register((x, z) => Math.abs(x) <= arch.halfLength && Math.abs(z) <= arch.w / 2 - 0.2 ? deck(x) : null);
      } else if (o.name === 'xingye') {
        register((x, z) => {
          if (Math.max(Math.abs(x), Math.abs(z + 4)) <= 2.6 / Math.SQRT2) return GROUND + 0.3;
          return Math.abs(x) <= 1.8 && z >= -2 && z <= 12 ? 0.75 : null;
        });
      } else if (o.name === 'fengyao') {
        register((x, z) => Math.abs(x) <= 8 && Math.abs(z) <= 0.32 + 0.12 * Math.abs(x) ? 0.855 : null);
      } else if (o.name === 'zhuijin') {
        register((x, z) => Math.hypot(x, z / 0.8) < 8.8 ? 0.9 : null);
      } else {
        const [w, d] = o.name === 'dicui' ? [3.5, 3.5] : [7, 5];
        register((x, z) => Math.abs(x) <= w && Math.abs(z) <= d ? 0.95 : null);
      }
    });
  }
  const q = places.qinfangting;
  const north = q.z - foot - landing.depth + 0.16;
  colliders.push([q.x - landing.halfWidth, north, q.x + landing.halfWidth, north]);
  for (const side of [-1, 1]) {
    const x = q.x + side * 2.8;
    const join = q.z - foot - 0.12;
    colliders.push([x, join, x, q.z + foot], [x, join, q.x + side * landing.halfWidth, join]);
    const seat = q.x + side * 2.05;
    colliders.push([seat, q.z - 2.1, seat, q.z + 2.1]);
  }

  function floor(x, z) {
    let y = axisFloor(x, z, places, GROUND + 0.6);
    for (const { inverse, base, fn } of surfaces) {
      local.set(x, 0, z).applyMatrix4(inverse);
      const h = fn(local.x, local.z);
      if (h !== null) y = Math.max(y, base + h);
    }
    const ground = heightAt(x, z);
    return y > 0 || ground >= 0.14 ? Math.max(y, ground) : null;
  }

  function nearest(x, z) {
    for (let r = 0; r <= 60; r++) {
      const n = Math.max(1, r * 6);
      for (let i = 0; i < n; i++) {
        const angle = i * Math.PI * 2 / n;
        const xx = x + Math.sin(angle) * r, zz = z + Math.cos(angle) * r;
        if (Math.abs(xx) > 178 || zz < -148 || zz > 160) continue;
        const h = floor(xx, zz);
        if (h !== null) return { x: xx, y: h, z: zz };
      }
    }
    return null;
  }
  return { floor, nearest };
}
