// Per-species phenology. Change existing mesh state only at a season boundary.
// Colours are linear multipliers on the scan/atlas and original spring vertex tints.
import * as THREE from 'three';

const evergreen = new Set(['pine', 'outerPine', 'osmanthus', 'bamboo']);
const fall = {
  willow: [1.87, 0.91, 0.47], wutong: [3.55, 1.1, 0.55], generic: [2.16, 0.79, 0.61],
  outer: [2.04, 0.87, 0.72], pear: [2.4, 0.62, 0.47], peach: [2.2, 0.75, 0.49],
  apricot: [2.8, 0.94, 0.38], mulberry: [2.54, 0.91, 0.63], haitang: [2.7, 0.63, 0.62],
  banana: [1.58, 0.85, 0.66], reed: [1.12, 1.02, 0.81], lotus: [2.63, 1.08, 0.49],
  crops: [1.81, 1.05, 0.56], vines: [1.32, 0.82, 0.67],
};
const spring = [1, 1, 1];
function palette(type, season) {
  if (['generic', 'huai', 'yu', 'courtHuai', 'wutong', 'mulberry', 'outer'].includes(type)) {
    if (season === 'spring') return [1.38, 1.27, 0.98];
    if (season === 'summer') return [1.27, 1.16, 1.04];
  }
  if (season === 'spring') return spring;
  if (type === 'vines' && (season === 'winter' || season === 'autumn')) return [0.8, 1.08, 0.9]; // 愈冷逾苍翠
  if (evergreen.has(type)) {
    if (season === 'winter') return [0.75, 0.84, 1.01];
    if (season === 'autumn') return [1.08, 0.95, 0.86];
    return [0.77, 0.97, 0.9];
  }
  if (season === 'winter') return type === 'willow' ? [1.68, 0.95, 0.91] : [1.46, 0.81, 0.62];
  if (season === 'autumn') return fall[type] || [1.42, 0.85, 0.62];
  return type === 'willow' ? [0.84, 0.9, 0.74] : [0.72, 0.94, 0.79];
}

// Summer foliage reuses spring flower placements. Preserve the original baked AO,
// including on the shaded side of a crown, without the spring petal colour.
function leafyColours(original, shrub) {
  const result = original.clone();
  for (let i = 0; i < result.count; i++) {
    const r = original.getX(i), g = original.getY(i), b = original.getZ(i);
    if (shrub && r < g) continue;
    const value = Math.max(r, g, b);
    result.setXYZ(i, 0.054 * value, 0.094 * value, 0.032 * value);
  }
  return result;
}

export function bindPhenology(group, { spec, leafMap, winterWillow, bareWood, seedHead }) {
  const updates = [], tinted = new Set(), winterWood = new WeakMap();
  // LOD changes and seasonal changes must both respect the other visibility gate.
  const active = (mesh, show) => {
    mesh.userData.dormant = !show;
    mesh.visible = show && mesh.count !== 0;
  };
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const [type, part, lod] = mesh.name.split('-');
    const mat = mesh.material, sp = spec[type];
    if (part === 'wood') {
      // Plum, crabapple, peach and apricot already have fine flowering shoots.
      if (sp && !sp.fl && !evergreen.has(type) && !lod) {
        const wood = mesh.geometry;

        updates.push(s => {
          if (s === 'winter' && !winterWood.has(wood)) winterWood.set(wood, bareWood(sp, wood));
          mesh.geometry = s === 'winter' ? winterWood.get(wood) : wood;
        });
      }
      return;
    }
    if (type === 'petals') {
      updates.push(s => { mesh.visible = s === 'spring'; });
      return;
    }
    if (type === 'lotus') {
      const flower = mesh.geometry;
      let pod;
      updates.push(s => {
        active(mesh, s !== 'winter');
        if (part === 'bud') {
          mesh.geometry = s === 'autumn' ? (pod ||= seedHead()) : flower;
        }
      });
      if (part === 'bud') return;
    }
    if (sp?.shrub || part === 'flower') {
      const geo = mesh.geometry, original = geo.attributes.color, map = mat.map;
      let summer;
      updates.push(s => {
        const inBloom = s === 'spring' || (s === 'winter' && type === 'plum') ||
          (s === 'summer' && ['rose', 'tumi', 'muxiang'].includes(type)) || type === 'vines';
        active(mesh, s !== 'winter' || type === 'plum' || type === 'vines');
        geo.setAttribute('color', inBloom ? original : (summer ||= leafyColours(original, sp.shrub)));
        if (map && part === 'flower') mat.map = inBloom ? map : leafMap(sp.shrub);
      });
    } else if ((sp && !evergreen.has(type)) || type === 'banana' || type === 'crops') {
      // Flower sprays already include the new foliage. Mature leaves
      // return when the petal geometry switches to summer shoots.
      updates.push(s => { active(mesh, s !== 'winter' && !(sp?.fl && part === 'leaf' && s === 'spring')); });
    }
    // LOD controls the visibility of the willow and bamboo tiles. Their near and
    // far materials are shared across tiles, so only update each material once.
    if (tinted.has(mat)) return;
    tinted.add(mat);
    const base = mat.color.clone(), map = mat.map;
    updates.push(s => {
      if (type === 'willow') mat.map = s === 'winter' ? winterWillow(lod === 'far') : map;
      // Bloom colours are baked into the atlas. Bypass the winter foliage palette.
      if (type === 'plum' && part === 'flower' && (s === 'spring' || s === 'winter')) mat.color.copy(base);
      else mat.color.setRGB(...palette(type, s)).multiply(base);
    });
  });
  return s => { for (const update of updates) update(s); };
}
