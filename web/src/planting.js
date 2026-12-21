// Site-specific limits for the scattered plants. Built in the same local frames as
// the halls, so eaves and the two mountain landings stay clear after a rotation.
import L from './layout.json';
import { polyDist } from './terrain.js';

const courts = Object.fromEntries(L.places.map(p => [p.id, p]));
function local(p, x, z) {
  const c = Math.cos(p.rot), s = Math.sin(p.rot);
  return [(x - p.x) * c - (z - p.z) * s, (x - p.x) * s + (z - p.z) * c];
}

const landings = [
  [[-45.33, -84.95], [-45.91, -86.33], [-47.47, -90.01]],
  [[-46.44, -61.91], [-45.55, -59.04], [-44.67, -56.18], [-42.46, -55.81], [-39.59, -56.7], [-34.82, -58.18]],
];
export function clearLanding(x, z) {
  return x > -31 || x < -50 || z < -94 || z > -52 || landings.every(line => polyDist(x, z, line) > 3);
}

// The back row at 凸碧山庄 and the trees flanking 嘉荫堂 previously
// scattered into the halls. Keep the wings of the palace free of pine trunks.
export function clearHall(x, z) {
  const { tubi, jiayin, zhengdian } = courts;
  if (Math.abs(x - tubi.x) < 12 && Math.abs(z - tubi.z) < 14) {
    const [a, b] = local(tubi, x, z);
    if (Math.abs(a) < 8.9 && b > -5.5 && b < 10.5) return false;
  }
  if (Math.abs(x - jiayin.x) < 9.3 && Math.abs(z - jiayin.z + 2.4) < 5.5) return false;
  const a = Math.abs(x - zhengdian.x), b = z - zhengdian.z;
  return !((a < 30 && b > -28 && b < -14) || (Math.abs(a - 31) < 5.8 && Math.abs(b - 14) < 7.8));
}

// 蘅芜苑「一株花木也无」. Keep the fragrant ground cover at the base
// of the three rocks and in irregular drifts by the side galleries.
export function herbBed(x, z) {
  const [a, b] = local(courts.hengwu, x, z);
  if (Math.abs(a) > courts.hengwu.w / 2 || Math.abs(b) > courts.hengwu.d / 2) return true;
  const side = Math.abs(a);
  return b > -1.8 && b < 12.4 && (
    side > 8.9 + 1.5 * Math.sin(b * 0.7 + a * 0.3) ||
    Math.hypot(a, b - 9.5) < 4.1 ||
    Math.hypot(side - 4.1, b - (a < 0 ? 9 : 8)) < 2.3
  );
}

export function bambooHeight(x, z) {
  const p = courts.xiaoxiang, [a, b] = local(p, x, z);
  return Math.abs(a) < p.w / 2 && Math.abs(b) < p.d / 2 ? 0.69 : 0.91;
}

// 芦雪广：芦苇掩覆四面，留出槿篱内的工作场地和篱门。
export function reedBed(x, z) {
  const [a, b] = local(courts.luxue, x, z);
  return Math.abs(a) > 9.4 || b < -4.1 || (b > 6.5 && Math.abs(a) > 2.1);
}

// 蓼汀花溆 sits directly on water level. The rock crown has a curved profile
// independent of the stream bed underneath (places/northwest.js).
const [[ax, az], [bx, bz]] = L.water.streams[1].pts.slice(2, 4);
const tunnel = { ...courts.liaoting, rot: Math.atan2(bx - ax, bz - az) };
export function crownLevel(x, z) {
  const [a, b] = local(tunnel, x, z);
  if (Math.abs(a) > 7.5 || Math.abs(b) > 4.4) return null;
  const t = (8 - a) / 16;
  return 4.47 + Math.sin(t * Math.PI) * 1.4 + Math.sin(t * 17) * 0.4;
}
