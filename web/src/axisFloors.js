// Local coordinates in metres. Both sites face south.
export const bridge = { top: 1.7, end: 13, tread: 0.37, rise: 0.16, count: 5 };
// North stair meets a low transverse stone crossing over the 中池南出 channel.
// Measured along local -z from the bridge centre, its southern edge is flush with the last riser.
export const foot = bridge.end + bridge.count * bridge.tread;
export const landing = { center: foot + 1.45, depth: 2.9, halfWidth: 8, top: bridge.top - bridge.count * bridge.rise };
export const porch = { half: (2.9 + 0.6) / Math.SQRT2, rise: 0.3, tread: 0.38, width: 3.45 };
export const court = { top: 1.4, end: 20, tread: 0.36, rise: 0.175, count: 8 };
export const stairs = [-11, 0, 11];

export function stepHeight(spec, z) {
  const i = Math.floor((z - spec.end) / spec.tread);
  return i >= spec.count ? 0 : spec.top - Math.max(i, 0) * spec.rise;
}

export function axisFloor(x, z, places, base) {
  const b = places.qinfangting, p = places.zhengdian;
  const bx = Math.abs(x - b.x), bz = Math.abs(z - b.z);
  if (bx <= landing.halfWidth && z <= b.z - foot && z >= b.z - foot - landing.depth) return landing.top;
  if (bx <= 3 && bz <= foot) {
    if (Math.max(bx, bz) <= porch.half) return bridge.top + porch.rise;
    if (bx <= porch.width / 2 && bz <= porch.half + porch.tread) return bridge.top + porch.rise / 2;
    return stepHeight(bridge, bz) || landing.top;
  }
  const dx = x - p.x, dz = z - p.z;
  if (dz >= -6.6 && dz <= court.end && Math.abs(dx) <= (dz < 6.6 ? 13.6 : 17)) return base + court.top;
  if (dz > court.end && dz < court.end + court.count * court.tread && stairs.some(s => Math.abs(dx - s) <= 2.5)) return base + stepHeight(court, dz);
  return 0;
}
