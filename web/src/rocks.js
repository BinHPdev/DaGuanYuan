// Procedural garden stones: 太湖石 (pale, water-worn, perforated limestone) and 黄石 (blocky
// yellow stone). Each variant is a signed-distance field polygonised once with marching cubes,
// so the Taihu holes (瘦、漏、透、皱) are real tunnels, not painted. Crevices are darkened by an
// ambient-occlusion pass baked into vertex colours; moss, lichen and rain streaks are added in
// the fragment shader from world-space noise.
import * as THREE from 'three';
import { texSet, wetUniform, WET_GLSL, WET_APPLY } from './pbr.js';
import { edgeTable, triTable } from 'three/examples/jsm/objects/MarchingCubes.js';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const NOISE = new ImprovedNoise();
const n3 = (x, y, z) => NOISE.noise(x, y, z); // ~[-1,1]
function fbm(x, y, z, oct = 3) {
  let a = 0, f = 1, w = 0.5;
  for (let i = 0; i < oct; i++) { a += w * n3(x * f, y * f, z * f); f *= 2.03; w *= 0.5; }
  return a;
}

function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- SDFs
function capsuleDist(px, py, pz, a, b) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz)));
  return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h);
}

function makeTaihuSDF(seed, fine = true) {
  const r = mulberry(seed);
  const o = [r() * 50, r() * 50, r() * 50];
  // tall, leaning, slender ("瘦") body made of a few blended lobes
  const lobes = [];
  const nl = 3 + Math.floor(r() * 3);
  for (let i = 0; i < nl; i++) {
    const t = i / (nl - 1);
    lobes.push({ c: [(r() - 0.5) * 0.55, -0.75 + t * 1.5, (r() - 0.5) * 0.45], rr: [0.38 + r() * 0.25, 0.35 + r() * 0.2, 0.3 + r() * 0.2] });
  }
  // through-holes ("漏/透"): wormy tunnels
  const tunnels = [];
  const nt = fine ? 3 + Math.floor(r() * 3) : 1;
  for (let i = 0; i < nt; i++) {
    const c = [(r() - 0.5) * 0.5, (r() - 0.5) * 1.3, (r() - 0.5) * 0.3];
    const th = r() * Math.PI * 2, ph = (r() - 0.5) * 0.9;
    const d = [Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph)];
    tunnels.push({ a: [c[0] - d[0], c[1] - d[1], c[2] - d[2]], b: [c[0] + d[0], c[1] + d[1], c[2] + d[2]], rad: fine ? 0.11 + r() * 0.08 : 0.2 });
  }
  // surface pockets: spheres centred just inside the lobe surfaces
  const dents = [];
  if (fine) for (let i = 0; i < 14; i++) {
    const L = lobes[Math.floor(r() * lobes.length)], th = r() * Math.PI * 2, ph = (r() - 0.5) * 2.2;
    dents.push([L.c[0] + Math.cos(th) * Math.cos(ph) * L.rr[0], L.c[1] + Math.sin(ph) * L.rr[1] * 0.8, L.c[2] + Math.sin(th) * Math.cos(ph) * L.rr[2], 0.07 + r() * 0.09]);
  }
  return (x, y, z) => {
    // domain warp for organic, wrinkled ("皱") forms
    const wx = x + 0.15 * n3(x * 1.7 + o[0], y * 1.7, z * 1.7);
    const wy = y + 0.12 * n3(x * 1.7, y * 1.7 + o[1], z * 1.7);
    const wz = z + 0.15 * n3(x * 1.7, y * 1.7, z * 1.7 + o[2]);
    let d = Infinity, k = 0.25;
    for (const L of lobes) {
      const dx = (wx - L.c[0]) / L.rr[0], dy = (wy - L.c[1]) / L.rr[1], dz = (wz - L.c[2]) / L.rr[2];
      const e = (Math.hypot(dx, dy, dz) - 1) * Math.min(L.rr[0], L.rr[1], L.rr[2]);
      // smooth union
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    // vertical erosion grooves and fine pitting
    d += 0.035 * Math.sin(Math.atan2(wz, wx) * 7 + 3 * n3(wx * 2, wy * 0.5, wz * 2));
    d += (fine ? 0.045 : 0.035) * fbm(wx * 3.1 + o[1], wy * 3.1, wz * 3.1 + o[2], fine ? 3 : 2);
    // tunnels and cellular pits
    for (const T of tunnels) {
      const td = capsuleDist(wx, wy, wz, T.a, T.b) - T.rad * (1 + 0.3 * n3(wx * 4, wy * 4, wz * 4));
      d = Math.max(d, -td);
    }
    // rounded solution pockets (dents) on the surface
    for (const D of dents) { const dd = Math.hypot(wx - D[0], wy - D[1], wz - D[2]) - D[3]; d = Math.max(d, -dd); }
    return d;
  };
}

function makeHuangSDF(seed) {
  const r = mulberry(seed);
  const o = [r() * 50, r() * 50, r() * 50];
  const half = [0.6 + r() * 0.35, 0.35 + r() * 0.3, 0.5 + r() * 0.3];
  return (x, y, z) => {
    const wx = x + 0.08 * n3(x * 2 + o[0], y * 2, z * 2), wz = z + 0.08 * n3(x * 2, y * 2, z * 2 + o[2]);
    // rounded box
    const qx = Math.abs(wx) - half[0], qy = Math.abs(y) - half[1], qz = Math.abs(wz) - half[2];
    const rad = 0.12;
    let d = Math.hypot(Math.max(qx + rad, 0), Math.max(qy + rad, 0), Math.max(qz + rad, 0)) + Math.min(Math.max(qx, qy, qz) + rad, 0) - rad;
    // horizontal bedding layers + chipped faces
    d += 0.03 * Math.abs(Math.sin(y * 18 + 2 * n3(x * 1.5, y * 1.5, z * 1.5 + o[1])));
    d += 0.06 * fbm(x * 2.4 + o[0], y * 2.4, z * 2.4);
    // a couple of planar cleavage cuts
    d = Math.max(d, (x * 0.8 + y * 0.6) - half[0] * 0.95);
    return d;
  };
}

// ---------------------------------------------------------------- marching cubes
const CORNER = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
const EDGE = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];

function polygonise(sdf, N = 44, B = 1.25) {
  return polygoniseBox(sdf, [-B, -B, -B], [B, B, B], (2 * B) / N);
}

// Marching cubes over an axis-aligned box [lo, hi] with cubic cells of size `step`. The field is
// clamped to a closed shell 1.5 cells inside the box, so a shape that touches the box is capped.
function polygoniseBox(sdf, lo, hi, step) {
  const Nx = Math.max(2, Math.round((hi[0] - lo[0]) / step)), Ny = Math.max(2, Math.round((hi[1] - lo[1]) / step)), Nz = Math.max(2, Math.round((hi[2] - lo[2]) / step));
  const Sx = Nx + 1, Sy = Ny + 1, Sz = Nz + 1, SXY = Sx * Sy;
  const field = new Float32Array(Sx * Sy * Sz);
  const m = step * 1.5;
  for (let k = 0; k < Sz; k++) for (let j = 0; j < Sy; j++) for (let i = 0; i < Sx; i++) {
    const x = lo[0] + i * step, y = lo[1] + j * step, z = lo[2] + k * step;
    const edge = Math.max(lo[0] + m - x, x - hi[0] + m, lo[1] + m - y, y - hi[1] + m, lo[2] + m - z, z - hi[2] + m);
    field[i + j * Sx + k * SXY] = Math.max(sdf(x, y, z), edge);
  }
  const F = (i, j, k) => field[i + j * Sx + k * SXY];
  const pos = [], idx = [], cache = new Map();
  const vid = (i, j, k, e) => {
    const [a, b] = EDGE[e];
    const ca = CORNER[a], cb = CORNER[b];
    const ia = [i + ca[0], j + ca[1], k + ca[2]], ib = [i + cb[0], j + cb[1], k + cb[2]];
    const l = ia[0] + ia[1] + ia[2] <= ib[0] + ib[1] + ib[2] ? ia : ib;
    const axis = ca[0] !== cb[0] ? 0 : ca[1] !== cb[1] ? 1 : 2;
    const key = (l[0] + l[1] * Sx + l[2] * SXY) * 3 + axis;
    let v = cache.get(key);
    if (v !== undefined) return v;
    const va = F(...ia), vb = F(...ib);
    const t = va / (va - vb || 1e-6);
    v = pos.length / 3;
    pos.push(lo[0] + (ia[0] + (ib[0] - ia[0]) * t) * step, lo[1] + (ia[1] + (ib[1] - ia[1]) * t) * step, lo[2] + (ia[2] + (ib[2] - ia[2]) * t) * step);
    cache.set(key, v);
    return v;
  };
  for (let k = 0; k < Nz; k++) for (let j = 0; j < Ny; j++) for (let i = 0; i < Nx; i++) {
    let ci = 0;
    for (let c = 0; c < 8; c++) if (F(i + CORNER[c][0], j + CORNER[c][1], k + CORNER[c][2]) < 0) ci |= 1 << c;
    if (!edgeTable[ci]) continue;
    const base = ci * 16;
    for (let t = 0; triTable[base + t] !== -1; t += 3) {
      idx.push(vid(i, j, k, triTable[base + t]), vid(i, j, k, triTable[base + t + 1]), vid(i, j, k, triTable[base + t + 2]));
    }
  }
  return { pos, idx };
}

// Drop floating crumbs: keep connected pieces holding ≥ 8 % of the triangles.
function largestPiece(pos, idx) {
  const n = pos.length / 3, par = new Int32Array(n);
  for (let i = 0; i < n; i++) par[i] = i;
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]); par[b] = a; par[find(c)] = a; }
  const count = new Map();
  for (let t = 0; t < idx.length; t += 3) { const r = find(idx[t]); count.set(r, (count.get(r) || 0) + 1); }
  const total = idx.length / 3, keep = new Set([...count].filter(([, c]) => c >= total * 0.08).map(([r]) => r));
  const remap = new Int32Array(n).fill(-1), P = [], I = [];
  for (let t = 0; t < idx.length; t += 3) {
    if (!keep.has(find(idx[t]))) continue;
    for (let k = 0; k < 3; k++) {
      const v = idx[t + k];
      if (remap[v] < 0) { remap[v] = P.length / 3; P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); }
      I.push(remap[v]);
    }
  }
  return { pos: P, idx: I };
}

// Normals from the SDF gradient, baked cavity AO in the vertex colour (stone tint × occlusion),
// uv.x = height fraction above the base (mud band), uv.y = cavity depth 0..1 (moss collects there).
// `ao` = the probe distances along the normal, in the SDF's own units.
function shadeSDF(sdf, pos, idx, base, seed, ao = [0.06, 0.14, 0.28], tintF = 3) {
  const n = pos.length / 3;
  const nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const e = ao[0] * 0.15;
  let y0 = Infinity, y1 = -Infinity;
  for (let v = 0; v < n; v++) { y0 = Math.min(y0, pos[v * 3 + 1]); y1 = Math.max(y1, pos[v * 3 + 1]); }
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    nor[v * 3] = gx; nor[v * 3 + 1] = gy; nor[v * 3 + 2] = gz;
    // ambient occlusion: how quickly the field opens up along the normal
    let o = 0;
    for (const s of ao) o += Math.max(0, s - sdf(x + gx * s, y + gy * s, z + gz * s)) / s;
    const occ = Math.max(0.28, 1 - o * 0.42);
    const tint = 0.92 + 0.12 * n3(x * tintF + seed, y * tintF, z * tintF);
    col[v * 3] = base.r * occ * tint; col[v * 3 + 1] = base.g * occ * tint; col[v * 3 + 2] = base.b * occ * tint;
    uv[v * 2] = (y - y0) / (y1 - y0 || 1);
    uv[v * 2 + 1] = Math.min(1, Math.max(0, (1 - occ) / 0.55));
  }
  // fix winding against the gradient
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
    const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
    if (fx * nor[a] + fy * nor[a + 1] + fz * nor[a + 2] < 0) { const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function buildVariant(kind, seed, res) {
  const fine = !res || res > 30;
  const sdf = kind === 'huang' ? makeHuangSDF(seed) : makeTaihuSDF(seed, fine);
  const raw = polygonise(sdf, res || (kind === 'huang' ? 34 : 54), kind === 'huang' ? 1.25 : 1.45);
  const { pos, idx } = largestPiece(raw.pos, raw.idx);
  const base = kind === 'huang' ? new THREE.Color('#9a9282') : new THREE.Color('#a2a49e');
  const g = shadeSDF(sdf, pos, idx, base, seed);
  // sit the stone on y = 0 with a little of it buried
  g.computeBoundingBox();
  const bb = g.boundingBox;
  g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y - (bb.max.y - bb.min.y) * 0.06, -(bb.min.z + bb.max.z) / 2);
  // normalise so the larger horizontal half-extent is 1
  g.computeBoundingBox();
  const s = 1 / Math.max(g.boundingBox.max.x, g.boundingBox.max.z, 0.01);
  g.scale(s, s, s);
  g.computeBoundingSphere();
  g.userData.kind = kind;
  return g;
}

// ---------------------------------------------------------------- 叠山 massif
// A long, low rock mass for a stacked rockery screen (翠嶂), built the way a 叠山 is: blocks of stone
// (rounded, tilted, each with its own wrinkled surface) laid in rough courses that follow an undulating
// skyline envelope, wedged against each other with only a slight blend so the joints read as creases,
// a few blocks jutting out or perched on top; through-caves and pockets cut into the pile. Built in
// metres in its own frame (x along the screen, y up from the ground at 0, z through it); the base runs
// ~1.4 m below 0 so it can be sunk into the slope. `carve(x, y, z)` (same frame, > 0 outside) cuts a
// negative volume, e.g. a path corridor or a cave the path threads. Returns { geometry, sdf }.
export function massifGeometry({ seed = 1, len = 12, height = 6, depth = 6, step = 0.2, caves = 2, carve = null, tint = '#a3a49d' } = {}) {
  const r = mulberry(seed);
  const o = [r() * 50, r() * 50, r() * 50];
  // skyline: two or three humps with a notch or two
  const hump = [r() * 6.28, r() * 6.28, 0.6 + r() * 0.8];
  const env = (x) => {
    const t = x / len + 0.5;
    const e = 0.5 + 0.32 * Math.sin(Math.PI * t) + 0.16 * Math.sin(t * 9.0 * hump[2] + hump[0]) + 0.1 * Math.sin(t * 17 + hump[1]);
    return Math.max(0.25, Math.min(1, e)) * height;
  };
  const stones = [];
  for (let y = -1.2; y < height; ) {
    const ch = 0.55 + r() * 0.6; // course height
    let x = -len / 2 + 0.4 + r() * 0.8;
    while (x < len / 2 - 0.4) {
      const hx = 0.5 + r() * 0.85;
      const cx = x + hx;
      const top = env(cx);
      if (y + ch * 0.4 < top) {
        // narrower toward the top of the pile; 1–2 stones through the depth low down
        const fill = Math.max(0.3, 1 - Math.max(0, y) / (top + 0.01) * 0.6);
        const nz = y < top * 0.45 && r() < 0.7 ? 2 : 1;
        for (let k = 0; k < nz; k++) {
          const hz = (depth * 0.5 * fill) / nz * (0.75 + r() * 0.45);
          const cz = nz === 2 ? (k ? 1 : -1) * hz * 0.8 : (r() - 0.5) * depth * 0.25 * fill;
          const hy = ch * (0.5 + r() * 0.25) * (y + ch > top ? 0.85 : 1);
          const jut = r() < 0.12 ? 0.6 + r() * 0.8 : 0; // a block sticking out of the face
          stones.push({ c: [cx + (r() - 0.5) * 0.4, y + hy * 0.95, cz + (r() < 0.5 ? -1 : 1) * jut], h: [hx, hy, hz], ry: (r() - 0.5) * 0.7, rz: (r() - 0.5) * 0.35, rx: (r() - 0.5) * 0.25, rad: Math.min(hx, hy, hz) * (0.35 + r() * 0.3), n: r() * 40 });
        }
      }
      x += hx * 2 * (0.82 + r() * 0.2);
    }
    y += ch * (0.8 + r() * 0.15);
  }
  // perched stones on top for a broken skyline
  for (let i = 0; i < Math.round(len / 3.5); i++) {
    const cx = (r() - 0.5) * (len - 2.5), hy = 0.4 + r() * 0.6, top = env(cx);
    stones.push({ c: [cx, top + hy * 0.5, (r() - 0.6) * depth * 0.25], h: [0.5 + r() * 0.6, hy, 0.5 + r() * 0.6], ry: r() * 3, rz: (r() - 0.5) * 0.5, rx: (r() - 0.5) * 0.4, rad: 0.25, n: r() * 40 });
  }
  for (const S of stones) {
    const cy = Math.cos(S.ry), sy = Math.sin(S.ry), cz = Math.cos(S.rz), sz = Math.sin(S.rz), cx = Math.cos(S.rx), sx = Math.sin(S.rx);
    S.m = [cy, sy, cz, sz, cx, sx];
    S.R = Math.hypot(...S.h) + 0.3;
  }
  const tunnels = [];
  for (let i = 0; i < caves; i++) {
    const c = [(r() - 0.5) * (len - 4), 0.5 + r() * height * 0.3, (r() - 0.5) * 0.6];
    const th = (r() - 0.5) * 1.1, ph = (r() - 0.5) * 0.4; // mostly through the screen (along z)
    const d = [Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph)], L = depth * 0.8;
    tunnels.push({ a: [c[0] - d[0] * L, c[1] - d[1] * L, c[2] - d[2] * L], b: [c[0] + d[0] * L, c[1] + d[1] * L, c[2] + d[2] * L], rad: 0.5 + r() * 0.45 });
  }
  const pockets = [];
  for (let i = 0; i < Math.round(len * 1.2); i++) {
    const S = stones[Math.floor(r() * stones.length)], f = r() < 0.5 ? 1 : -1;
    pockets.push([S.c[0] + (r() - 0.5) * S.h[0], S.c[1] + (r() - 0.5) * S.h[1], S.c[2] + f * S.h[2] * 0.9, 0.18 + r() * 0.32]);
  }
  const K = 0.16; // joint blend: small, so the courses read as separate stones
  const sdf = (x, y, z) => {
    const w = 0.22, wx = x + w * n3(x * 0.7 + o[0], y * 0.7, z * 0.7), wy = y + w * 0.7 * n3(x * 0.7, y * 0.7 + o[1], z * 0.7), wz = z + w * n3(x * 0.7, y * 0.7, z * 0.7 + o[2]);
    let d = 1e9;
    for (const S of stones) {
      let px = wx - S.c[0], py = wy - S.c[1], pz = wz - S.c[2];
      if (px * px + py * py + pz * pz > (S.R + Math.max(0, Math.min(d, 3)) + K + 0.35) ** 2) continue; // margin covers the per-stone noise (no seams)
      const [cy, sy, cz, sz, cx, sx] = S.m;
      let t = px * cy - pz * sy; pz = px * sy + pz * cy; px = t;       // yaw
      t = px * cz - py * sz; py = px * sz + py * cz; px = t;           // roll
      t = py * cx - pz * sx; pz = py * sx + pz * cx; py = t;           // pitch
      const qx = Math.abs(px) - S.h[0] + S.rad, qy = Math.abs(py) - S.h[1] + S.rad, qz = Math.abs(pz) - S.h[2] + S.rad;
      let e = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - S.rad;
      e += 0.09 * n3(px * 1.6 + S.n, py * 1.6, pz * 1.6);             // each stone its own lumps
      const h = Math.max(K - Math.abs(d - e), 0) / K;
      d = Math.min(d, e) - h * h * K * 0.25;
    }
    // weathering: wrinkles and solution grooves at two scales
    d += 0.07 * fbm(wx * 1.4 + o[1], wy * 1.4, wz * 1.4 + o[2], 3);
    d += 0.035 * Math.abs(n3(wx * 3.2, wy * 1.2 + o[0], wz * 3.2));
    for (const T of tunnels) d = Math.max(d, -(capsuleDist(wx, wy, wz, T.a, T.b) - T.rad * (1 + 0.35 * n3(wx * 1.3, wy * 1.3, wz * 1.3))));
    for (const P of pockets) d = Math.max(d, -(Math.hypot(wx - P[0], wy - P[1], wz - P[2]) - P[3]));
    if (carve) d = Math.max(d, -carve(x, y, z));
    return d;
  };
  const top = height * 1.12 + 0.8;
  const raw = polygoniseBox(sdf, [-len / 2 - 0.9, -1.5, -depth / 2 - 1.6], [len / 2 + 0.9, top, depth / 2 + 1.6], step);
  const { pos, idx } = largestPiece(raw.pos, raw.idx);
  const g = shadeSDF(sdf, pos, idx, new THREE.Color(tint), seed, [0.15, 0.4, 0.9], 0.9);
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.kind = 'massif';
  return { geometry: g, sdf };
}
function smoothClamp(v, a, b) { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }

// A pale stone with one face dressed flat for an inscription (镜面白石): an irregular, weathered
// block everywhere except an oval on the front (+z) face that has been ground smooth.
// Units: metres, base at y ≈ 0, face toward +z. Returns geometry for rockMaterial().
export function mirrorStoneGeometry(seed = 7, w = 3.8, h = 3.6, t = 1.9) {
  const r = mulberry(seed), o = [r() * 40, r() * 40, r() * 40];
  const fz = t * 0.36; // the dressed face plane
  const sdf = (x, y, z) => {
    const wx = x + 0.22 * n3(x * 0.6 + o[0], y * 0.6, z * 0.6), wy = y + 0.18 * n3(x * 0.6, y * 0.6 + o[1], z * 0.6);
    const dx = wx / (w / 2), dy = (wy - h * 0.46) / (h / 2), dz = z / (t / 2);
    let d = (Math.hypot(dx, dy * 1.05, dz) - 1) * Math.min(w, h, t) * 0.5;
    d += 0.12 * fbm(x * 1.1 + o[2], y * 1.1, z * 1.1, 3) + 0.05 * Math.sin(y * 7 + 2 * n3(x, y, z)); // weathered, ribbed
    // the ground face: flat within the oval, blending back into the natural surface outside it
    const ov = Math.hypot(x / (w * 0.36), (y - h * 0.52) / (h * 0.3));
    const face = z - fz - 0.35 * smoothClamp(ov, 0.75, 1.35) - 0.08 * smoothClamp(ov, 0.9, 1.3) * n3(x * 2, y * 2, o[0]);
    d = Math.max(d, face);
    return d;
  };
  const raw = polygoniseBox(sdf, [-w / 2 - 0.6, -0.8, -t / 2 - 0.6], [w / 2 + 0.6, h + 0.5, t / 2 + 0.6], 0.07);
  const { pos, idx } = largestPiece(raw.pos, raw.idx);
  const g = shadeSDF(sdf, pos, idx, new THREE.Color('#b9b8b0'), seed, [0.08, 0.2, 0.4], 1.5);
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.faceZ = fz;
  return g;
}

// ---------------------------------------------------------------- material
const GLSL_NOISE = /* glsl */ `
  float rk_h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float rk_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(rk_h(i), rk_h(i + vec3(1,0,0)), f.x), mix(rk_h(i + vec3(0,1,0)), rk_h(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(rk_h(i + vec3(0,0,1)), rk_h(i + vec3(1,0,1)), f.x), mix(rk_h(i + vec3(0,1,1)), rk_h(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float rk_f(vec3 p){ return 0.5 * rk_n(p) + 0.25 * rk_n(p * 2.07) + 0.125 * rk_n(p * 4.13); }
`;

// 太湖石 / 黄石 surface. Albedo comes from the per-vertex colour (stone tint × baked cavity AO)
// times the luminance of a photoscanned rock face (site/rock_face_03, desaturated to grey), so the
// stone reads as weathered grey-white limestone rather than bone china. On top of that:
//   · pits and crevices darkened again from the scan's own AO and a curvature-ish noise,
//   · moss/lichen (site/mossy_rock, site/lichen_rock) on top faces and on the shaded north (−z) side,
//   · a muddy splash band at the foot (uv.x = height fraction, 0 at the base) and a dark, algae-green
//     waterline for anything standing in the pond (world y ≈ 0),
//   · rain wetness from pbr.js.
let MATERIAL = null;
export function rockMaterial() {
  if (MATERIAL) return MATERIAL;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const rs = texSet('site/rock_face_03'), ms = texSet('site/mossy_rock'), ls = texSet('site/lichen_rock');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRkMap: { value: rs.map }, uRkNor: { value: rs.normal }, uRkOrm: { value: rs.orm }, uRkMoss: { value: ms.map }, uRkLich: { value: ls.map }, uWet: wetUniform });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRkW; varying vec3 vRkN; varying float vRkH; varying float vRkC;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 rkw = vec4(transformed, 1.0);
        mat3 rkm = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          rkw = instanceMatrix * rkw; rkm = rkm * mat3(instanceMatrix);
        #endif
        vRkW = (modelMatrix * rkw).xyz;
        vRkN = normalize(rkm * objectNormal);
        vRkH = uv.x; vRkC = uv.y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRkW; varying vec3 vRkN; varying float vRkH; varying float vRkC; uniform sampler2D uRkMap, uRkNor, uRkOrm, uRkMoss, uRkLich;\n#define wpW vRkW\n#define wnW vRkN\n' + WET_GLSL + GLSL_NOISE + `
        vec3 rkB(){ vec3 b = pow(abs(normalize(vRkN)), vec3(4.0)); return b / (b.x + b.y + b.z); }
        vec4 rkT(sampler2D t, float s){ vec3 b = rkB(); vec3 p = vRkW * s; return texture2D(t, p.zy) * b.x + texture2D(t, p.xz) * b.y + texture2D(t, p.xy) * b.z; }
        // cheap single lookup on the dominant plane, for secondary layers
        vec4 rkT1(sampler2D t, float s){ vec3 a = abs(vRkN), p = vRkW * s; vec2 uv = a.x > a.y && a.x > a.z ? p.zy : (a.y > a.z ? p.xz : p.xy); return texture2D(t, uv); }
        vec4 rkOrm;
        // 横向层理: bedding planes of the limestone, roughly level but wandering; returns 1 on a seam
        float rkBedY(vec3 p){ return p.y * 1.5 + 1.3 * rk_n(vec3(p.x * 0.22, 0.0, p.z * 0.22)) + 0.35 * rk_n(p * 0.9); }
        // a soft darker parting between courses (no drawn seam lines: thin seams read as pencil dashes)
        float rkPart(float by){ float f = fract(by), fw = fwidth(by); return (1.0 - smoothstep(0.0, 0.16 + fw, min(f, 1.0 - f))) * (1.0 - smoothstep(0.1, 0.35, fw)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rp = vRkW;
        vec3 Nw = normalize(vRkN);
        float grain = rk_f(rp * 2.6);
        // scanned rock face → grey luminance detail at two scales (anti-tiling), mean ≈ 1
        float l1 = dot(rkT(uRkMap, 0.42).rgb, vec3(0.30, 0.59, 0.11));
        float l2 = dot(rkT1(uRkMap, 1.37).rgb, vec3(0.30, 0.59, 0.11));
        float l3 = dot(rkT1(uRkMap, 0.093).rgb, vec3(0.30, 0.59, 0.11));
        float det = (l1 * 0.6 + l2 * 0.4) / 0.40 * mix(1.0, l3 / 0.40, 0.45);
        diffuseColor.rgb *= mix(1.0, det, 0.85);
        rkOrm = rkT(uRkOrm, 0.42);
        float scanAO = rkOrm.r;
        diffuseColor.rgb *= 0.55 + 0.45 * scanAO;
        // large-scale tonal drift: some stones (and parts of stones) bluer, some warmer
        // 冷暖交杂: blue-grey, warm grey and iron-stained ochre stones side by side, drifting within a stone
        float drift = rk_n(rp * 0.2 + 11.0), drift2 = rk_n(rp * 0.075 + 23.0); // low-frequency: single octave is enough
        vec3 tone = mix(vec3(0.89, 0.97, 1.08), vec3(1.08, 1.0, 0.88), smoothstep(0.3, 0.7, drift));
        tone = mix(tone, vec3(1.13, 0.97, 0.78), smoothstep(0.52, 0.74, drift2) * 0.8);
        diffuseColor.rgb *= tone;
        // bedding: alternate courses a shade lighter/darker on the steep faces, with dark seams between them
        float steepB = 1.0 - abs(Nw.y);
        float bedW = smoothstep(0.3, 0.75, steepB);
        if (bedW > 0.001) {
          float by = rkBedY(rp);
          float bedK = rk_h(vec3(floor(by), 3.1, 7.7));
          diffuseColor.rgb *= mix(1.0, (0.94 + 0.12 * bedK) * (1.0 - 0.1 * rkPart(by)), bedW);
        }
        diffuseColor.rgb *= 0.88 + 0.2 * grain;
        // dark rain streaks running down steep faces
        float steep = 1.0 - abs(Nw.y);
        float streak = rk_n(vec3(rp.x * 6.0, rp.y * 0.45, rp.z * 6.0));
        diffuseColor.rgb *= 1.0 - 0.34 * smoothstep(0.48, 0.85, streak) * steep;
        // 水渍: tea-coloured run-off stains below ledges and hollows (cavity above → streak below)
        float runoff = smoothstep(0.55, 0.9, rk_n(vec3(rp.x * 3.0, rp.y * 0.3 + 4.0, rp.z * 3.0))) * steep * (0.4 + 0.6 * smoothstep(0.1, 0.6, vRkC));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.66, 0.56), runoff * 0.55);
        // moss: tops and the shaded north (−z) side, broken up by noise; colour from the scan, kept dark and low-sat
        // moss: the shaded north (−z) side, hollows and overhang lips (baked cavity in vRkC), and only
        // thin patches on sunny tops — 苔蘚成斑, in spots, never a green coat
        float north = smoothstep(0.0, 0.75, -Nw.z) * smoothstep(-0.7, 0.3, Nw.y);
        float cav = smoothstep(0.15, 0.75, vRkC);
        float mossBase = max(max(smoothstep(0.6, 0.95, Nw.y) * 0.4, north * 0.8), cav * 0.95);
        float mossN = rk_f(rp * 0.7 + 7.0) + 0.25 * (grain - 0.45) + 0.12 * cav;
        float moss = mossBase * smoothstep(0.42, 0.6, mossN);
        if (moss > 0.001) {
          vec3 mc = rkT1(uRkMoss, 0.6).rgb;
          mc = mix(vec3(dot(mc, vec3(0.333))), mc, 0.55) * vec3(0.62, 0.72, 0.42);
          mc *= mix(1.0, 0.7, cav); // moss in the hollows is darker, damper
          diffuseColor.rgb = mix(diffuseColor.rgb, mc, moss * 0.85);
        }
        // lichen crust: pale grey-yellow flecks from the lichen scan, mostly on lit faces
        vec3 lc = rkT1(uRkLich, 0.9).rgb;
        float lich = smoothstep(0.30, 0.48, dot(lc, vec3(0.333))) * smoothstep(0.35, 0.65, rk_n(rp * 0.5 + 3.0)) * (0.5 + 0.5 * max(Nw.y, 0.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.42, 0.34), lich * 0.45 * (1.0 - cav));
        // mud splash at the foot of every stone
        float mud = (1.0 - smoothstep(0.0, 0.07 + 0.05 * grain, vRkH)) * smoothstep(-0.2, 0.4, rp.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.48, 0.38), mud * 0.8);
        // 石根入土: a wider soil-and-moss collar where the stone goes into the ground, so it reads as sunk, not set down
        float rootB = (1.0 - smoothstep(0.0, 0.16 + 0.08 * grain, vRkH)) * smoothstep(-0.2, 0.4, rp.y);
        if (rootB > 0.001) {
          vec3 soil = mix(vec3(0.16, 0.13, 0.09), vec3(0.12, 0.14, 0.08), smoothstep(0.4, 0.7, rk_n(rp * 1.7 + 5.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, soil, rootB * rootB * 0.6);
        }
        // waterline: soaked dark stone with an algae band where stones stand in the pond and streams
        float under = 1.0 - smoothstep(-0.05, 0.08, rp.y);
        float band = smoothstep(-0.12, 0.02, rp.y) * (1.0 - smoothstep(0.05, 0.32 + 0.12 * grain, rp.y));
        diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(-0.1, 0.25, -rp.y + 0.3 * (1.0 - smoothstep(0.0, 0.6, rp.y)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.065, 0.035), band * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.07, 0.05), under * 0.6);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // procedural bump from world-space noise (Mikkelsen surface gradient)
          float bh = rk_f(vRkW * 5.0) * 0.5;
          vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
          float dhx = dFdx(bh), dhy = dFdy(bh);
          vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx);
          float det = dot(dpdx, r1);
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          normal = normalize(abs(det) * normal - grad * 0.25);
          // scanned high-frequency normal, triplanar (whiteout blend), two scales
          vec3 b = rkB(), N = normalize(vRkN);
          vec3 p = vRkW * 0.42;
          vec3 tx = texture2D(uRkNor, p.zy).xyz * 2.0 - 1.0, ty = texture2D(uRkNor, p.xz).xyz * 2.0 - 1.0, tz = texture2D(uRkNor, p.xy).xyz * 2.0 - 1.0;
          vec3 acc = vec3(0.0, tx.y, tx.x) * b.x + vec3(ty.x, 0.0, ty.y) * b.y + vec3(tz.x, tz.y, 0.0) * b.z;
          // second, finer scale on a rotated lattice (breaks the 2.4 m repeat on big stones)
          vec3 p2 = vec3(vRkW.x * 0.8 - vRkW.z * 0.6, vRkW.y, vRkW.x * 0.6 + vRkW.z * 0.8) * 1.63 + 0.37;
          vec3 ux = texture2D(uRkNor, p2.zy).xyz * 2.0 - 1.0, uy = texture2D(uRkNor, p2.xz).xyz * 2.0 - 1.0, uz = texture2D(uRkNor, p2.xy).xyz * 2.0 - 1.0;
          acc += (vec3(0.0, ux.y, ux.x) * b.x + vec3(uy.x, 0.0, uy.y) * b.y + vec3(uz.x, uz.y, 0.0) * b.z) * 0.55;
          vec3 wN = normalize(N + acc * 1.15);
          normal = normalize(normal + (viewMatrix * vec4(wN - N, 0.0)).xyz * (gl_FrontFacing ? 1.0 : -1.0));
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(0.82 + 0.16 * rkOrm.g, 0.85, 0.98);
        roughnessFactor = mix(roughnessFactor, 0.45, 1.0 - smoothstep(-0.05, 0.22, vRkW.y));`)
      .replace('#include <lights_fragment_begin>', WET_APPLY + '\n#include <lights_fragment_begin>')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('(gl_FrontFacing ? 1.0 : -1.0)', '1.0');
  };
  m.customProgramCacheKey = () => 'rocks-v7';
  MATERIAL = m;
  return m;
}

// For meshes that did not come from the marching-cubes builder (e.g. the generated 玲珑石 GLB):
// add the attributes rockMaterial() expects — a stone-tint vertex colour darkened in concave
// regions (mesh-curvature AO) and uv.x = height fraction above the base.
export function prepareRockGeometry(src, tint = '#a2a49e') {
  if (src.userData.rkReady) return src;
  // weld UV seams so the normals (and the curvature estimate) are smooth across the whole stone
  // (GLTF attributes may be interleaved/quantised: copy positions out as plain floats first)
  const sp = src.attributes.position, flat = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i++) { flat[i * 3] = sp.getX(i); flat[i * 3 + 1] = sp.getY(i); flat[i * 3 + 2] = sp.getZ(i); }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(flat, 3));
  if (src.index) geo.setIndex(Array.from(src.index.array));
  geo = mergeVertices(geo, 1e-4);
  geo.computeVertexNormals();
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
  geo.computeBoundingBox();
  const bb = geo.boundingBox, hy = bb.max.y - bb.min.y || 1;
  const conc = new Float32Array(n), cnt = new Float32Array(n);
  const idx = geo.index ? geo.index.array : null;
  const tri = idx ? idx.length / 3 : n / 3;
  const ed = (a, b) => {
    const dx = pos.getX(b) - pos.getX(a), dy = pos.getY(b) - pos.getY(a), dz = pos.getZ(b) - pos.getZ(a);
    const l2 = dx * dx + dy * dy + dz * dz || 1e-9;
    // (n_b - n_a)·(p_b - p_a) < 0 → concave
    const k = ((nor.getX(b) - nor.getX(a)) * dx + (nor.getY(b) - nor.getY(a)) * dy + (nor.getZ(b) - nor.getZ(a)) * dz) / Math.sqrt(l2);
    conc[a] += k; conc[b] += k; cnt[a]++; cnt[b]++;
  };
  for (let t = 0; t < tri; t++) {
    const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
    ed(a, b); ed(b, c); ed(c, a);
  }
  const base = new THREE.Color(tint), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let v = 0; v < n; v++) {
    const k = cnt[v] ? conc[v] / cnt[v] : 0;
    const occ = THREE.MathUtils.clamp(1 + k * 0.9, 0.35, 1.08);
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    const tint2 = 0.92 + 0.12 * n3(x * 3, y * 3, z * 3);
    col[v * 3] = base.r * occ * tint2; col[v * 3 + 1] = base.g * occ * tint2; col[v * 3 + 2] = base.b * occ * tint2;
    uv[v * 2] = (y - bb.min.y) / hy;
    uv[v * 2 + 1] = THREE.MathUtils.clamp((1 - occ) / 0.55, 0, 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.userData.rkReady = true;
  return geo;
}

// ---------------------------------------------------------------- variants
const VARIANTS = {};
function ensure(kind, count, res = 0) {
  const list = (VARIANTS[kind + res] ||= []);
  while (list.length < count) list.push(buildVariant(kind, (kind === 'huang' ? 900 : 100) + list.length * 37, res));
  return list;
}

// Shared geometries for instancing. kind: 'taihu' | 'huang' | 'mixed'; res: marching-cubes grid
// (0 = hero quality ~15k tris; 18–22 = light versions for hundreds of instances).
export function rockVariants(n = 6, kind = 'taihu', res = 0) {
  if (kind === 'mixed') return [...ensure('taihu', Math.ceil(n * 0.66), res), ...ensure('huang', Math.max(1, Math.floor(n * 0.34)), res)];
  return ensure(kind, n, res).slice(0, n);
}

// Drop-in replacement for arch.js rock(size, seed, mat): radius-ish `size`, base at y≈0.
// opts: { kind: 'taihu'|'huang', tall: height multiplier, mat }
export function taihuRock(size = 1, seed = 1, opts = {}) {
  if (opts && opts.isMaterial) opts = { mat: opts };
  const kind = opts.kind || 'taihu';
  const list = ensure(kind, kind === 'huang' ? 2 : 4);
  const geo = list[Math.abs(seed | 0) % list.length];
  const mesh = new THREE.Mesh(geo, opts.mat && opts.mat.vertexColors ? opts.mat : rockMaterial());
  const tall = opts.tall ?? (kind === 'taihu' ? 1.15 : 0.8);
  mesh.scale.set(size, size * tall, size);
  mesh.rotation.y = (seed * 2.399) % (Math.PI * 2);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
