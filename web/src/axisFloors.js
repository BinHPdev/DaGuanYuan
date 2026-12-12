// Local coordinates in metres. Both sites face south.
export const bridge = { top: 1.7, end: 13, tread: 0.37, rise: 0.16, count: 5 };
export const court = { top: 1.4, end: 20, tread: 0.36, rise: 0.17, count: 8 };
export const stairs = [-11, 0, 11];

export function stepHeight(spec, z) {
  const i = Math.floor((z - spec.end) / spec.tread);
  return i >= spec.count ? 0 : spec.top - Math.max(i, 0) * spec.rise;
}

export function axisFloor(x, z, places, base) {
  const b = places.qinfangting, p = places.zhengdian;
  const bx = Math.abs(x - b.x), bz = Math.abs(z - b.z);
  if (bx <= 3 && bz < bridge.end + bridge.count * bridge.tread) {
    return stepHeight(bridge, bz) + (Math.max(bx, bz) < 2.2 ? 0.3 : 0);
  }
  const dx = x - p.x, dz = z - p.z;
  if (dz >= -6.6 && dz <= court.end && Math.abs(dx) <= (dz < 6.6 ? 13.6 : 17)) return base + court.top;
  if (dz > court.end && dz < court.end + court.count * court.tread && stairs.some(s => Math.abs(dx - s) <= 2.5)) return base + stepHeight(court, dz);
  return 0;
}
