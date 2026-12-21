// Procedural garden stones: 太湖石 (pale, water-worn, perforated limestone) and 黄石 (blocky
// yellow stone). Each variant is a signed-distance field polygonised once with marching cubes,
// so the Taihu holes (瘦、漏、透、皱) are real tunnels, not painted. Crevices are darkened by an
// ambient-occlusion pass stored in the UVs; moss, lichen and rain streaks are added in
// the fragment shader from world-space noise.
import * as THREE from 'three';
import { texSet, wetUniform, WET_GLSL, WET_APPLY } from './pbr.js';
import { edgeTable, triTable } from 'three/examples/jsm/objects/MarchingCubes.js';
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js';
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const rockBuildMs = { variants: 0, massifs: 0, mirror: 0 };

// SDF inputs are bounded garden coordinates, well inside the range of squared doubles.
const length3 = (x, y, z) => Math.sqrt(x*x + y*y + z*z);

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
  return length3(pax - bax * h, pay - bay * h, paz - baz * h);
}

// Irregular inclined beds. Interpolate offsets across each contact, then
// erode their ends laterally. Cut tunnels after bedding to interrupt it.
function bedding(seed, amplitude) {
  const r = mulberry(seed ^ 0x5417), angle = r()*Math.PI*2;
  const dip = Math.tan((2+6*r())*Math.PI/180);
  const dx = Math.cos(angle)*dip, dz = Math.sin(angle)*dip;
  const edges = [], offsets = [];
  for (let h=-6+r(); h<32; h+=0.15+0.45*r()) {
    edges.push(h);
    offsets.push((r()*0.65+0.35)*(edges.length%2 ? 1 : -1));
  }
  return (x,y,z) => {
    const h = y + dx*x + dz*z + 0.15*n3(x*0.7,seed,z*0.7);
    let i=0;
    while (i+2<edges.length && h>edges[i+1]) i++;
    const t = smoothClamp((h-edges[i])/(edges[i+1]-edges[i]),.16,.84);
    const mask = smoothClamp(n3(x*0.85+seed,h*0.6,z*0.85),-0.18,0.18);
    return amplitude * mask * THREE.MathUtils.lerp(offsets[i],offsets[i+1],t);
  };
}

function makeTaihuSDF(seed, fine = true) {
  const beds = bedding(seed,0.072);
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
    dents.push([L.c[0] + Math.cos(th) * Math.cos(ph) * L.rr[0], L.c[1] + Math.sin(ph) * L.rr[1] * 0.8, L.c[2] + Math.sin(th) * Math.cos(ph) * L.rr[2], 0.04 + r() * 0.06]);
  }
  return (x, y, z) => {
    // domain warp for organic, wrinkled ("皱") forms
    const wx = x + 0.15 * n3(x * 1.7 + o[0], y * 1.7, z * 1.7);
    const wy = y + 0.12 * n3(x * 1.7, y * 1.7 + o[1], z * 1.7);
    const wz = z + 0.15 * n3(x * 1.7, y * 1.7, z * 1.7 + o[2]);
    let d = Infinity, k = 0.25;
    for (const L of lobes) {
      const dx = (wx - L.c[0]) / L.rr[0], dy = (wy - L.c[1]) / L.rr[1], dz = (wz - L.c[2]) / L.rr[2];
      const e = (length3(dx, dy, dz) - 1) * Math.min(L.rr[0], L.rr[1], L.rr[2]);
      // smooth union
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    // vertical erosion grooves and fine pitting
    d += 0.035 * Math.sin(Math.atan2(wz, wx) * 7 + 3 * n3(wx * 2, wy * 0.5, wz * 2));
    d += (fine ? 0.023 : 0.018) * fbm(wx * 3.1 + o[1], wy * 3.1, wz * 3.1 + o[2], fine ? 3 : 2);
    d += beds(x*1.9,y*1.9,z*1.9);
    // tunnels and cellular pits
    const tunnelNoise = 0.3 * n3(wx * 4, wy * 4, wz * 4);
    for (const T of tunnels) {
      const td = capsuleDist(wx, wy, wz, T.a, T.b) - T.rad * (1 + tunnelNoise);
      d = Math.max(d, -td);
    }
    // rounded solution pockets (dents) on the surface
    for (const D of dents) { const dd = length3(wx - D[0], wy - D[1], wz - D[2]) - D[3]; d = Math.max(d, -dd); }
    return d;
  };
}

function makeHuangSDF(seed) {
  const beds = bedding(seed,0.042);
  const r = mulberry(seed);
  const o = [r() * 50, r() * 50, r() * 50];
  const half = [0.6 + r() * 0.35, 0.35 + r() * 0.3, 0.5 + r() * 0.3];
  return (x, y, z) => {
    const wx = x + 0.08 * n3(x * 2 + o[0], y * 2, z * 2), wz = z + 0.08 * n3(x * 2, y * 2, z * 2 + o[2]);
    // rounded box
    const qx = Math.abs(wx) - half[0], qy = Math.abs(y) - half[1], qz = Math.abs(wz) - half[2];
    const rad = 0.12;
    let d = length3(Math.max(qx + rad, 0), Math.max(qy + rad, 0), Math.max(qz + rad, 0)) + Math.min(Math.max(qx, qy, qz) + rad, 0) - rad;
    // horizontal bedding layers + chipped faces
    d += beds(x,y,z);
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
  // Reuse the sampled field for massif normals and AO. Nine full evaluations
  // per vertex would repeat every stone and tunnel test during loading.
  function sample(x,y,z) {
    const u=(x-lo[0])/step, v=(y-lo[1])/step, w=(z-lo[2])/step;
    const i=Math.floor(u), j=Math.floor(v), k=Math.floor(w);
    if (i<0 || j<0 || k<0 || i>=Nx || j>=Ny || k>=Nz) return sdf(x,y,z);
    const a=u-i, b=v-j, c=w-k;
    const n=i+j*Sx+k*SXY;
    const row = t => field[t]*(1-a) + field[t+1]*a;
    return ((1-b)*row(n)+b*row(n+Sx))*(1-c) + ((1-b)*row(n+SXY)+b*row(n+SXY+Sx))*c;
  }
  return { pos, idx, sample };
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

function meanCurvature(pos,nor,idx) {
  const n = pos.length/3;
  const conc = new Float32Array(n), cnt = new Float32Array(n);
  const tri = idx ? idx.length / 3 : n / 3;
  const ed = (a, b) => {
    const dx = pos[3*b] - pos[3*a], dy = pos[3*b+1] - pos[3*a+1], dz = pos[3*b+2] - pos[3*a+2];
    const l2 = dx * dx + dy * dy + dz * dz || 1e-9;
    // (n_b - n_a)·(p_b - p_a) < 0 → concave
    const k = ((nor[3*b] - nor[3*a]) * dx + (nor[3*b+1] - nor[3*a+1]) * dy + (nor[3*b+2] - nor[3*a+2]) * dz) / Math.sqrt(l2);
    conc[a] += k; conc[b] += k; cnt[a]++; cnt[b]++;
  };
  for (let t = 0; t < tri; t++) {
    const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
    ed(a, b); ed(b, c); ed(c, a);
  }
  for (let v=0;v<n;v++) conc[v] /= cnt[v] || 1;
  return conc;
}

// Probe along the SDF gradient. Keep tint in RGB and pack cavity depth
// with the vertical distance from the nearest lip in UV.y.
function shadeSDF(sdf, pos, idx, base, seed, ao = [0.06, 0.14, 0.28], tintF = 3) {
  const n = pos.length / 3;
  const nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const e = ao[0] * 0.15;
  let y0 = Infinity, y1 = -Infinity;
  for (let v = 0; v < n; v++) { y0 = Math.min(y0, pos[v * 3 + 1]); y1 = Math.max(y1, pos[v * 3 + 1]); }
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = length3(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    nor[v * 3] = gx; nor[v * 3 + 1] = gy; nor[v * 3 + 2] = gz;
    // ambient occlusion: how quickly the field opens up along the normal
    let o = 0, farOcclusion = 0;
    for (const s of ao) {
      farOcclusion = Math.max(0, 1 - sdf(x + gx * s, y + gy * s, z + gz * s) / s);
      o += farOcclusion;
    }
    // Warped fields are not unit distance. A shallow gradient on an open
    // face is not occlusion. Require obstruction at the longest probe too.
    const cavity = smoothClamp(o,0.55,1.65)*smoothClamp(farOcclusion,.18,.72);
    const tint = 0.98 + 0.006 * n3(x * tintF + seed, y * tintF, z * tintF);
    col[v * 3] = base.r * tint; col[v * 3 + 1] = base.g * tint; col[v * 3 + 2] = base.b * tint;
    uv[v * 2] = (y - y0) / (y1 - y0 || 1);
    uv[v * 2 + 1] = cavity;
  }
  // The gradient can also flatten on a convex lobe. Only inward turns
  // of the mesh normals qualify for deep shade.
  const curvature = meanCurvature(pos,nor,idx);
  for (let v=0;v<n;v++) uv[2*v+1] *= smoothClamp(-curvature[v],0,.18);
  // Filter isolated AO spikes over connected edges only. Never bleed
  // across a narrow opening onto the opposite wall.
  const sum = new Float32Array(n), weights = new Float32Array(n);
  for (let i=0;i<idx.length;i++) {
    const a=idx[i], b=idx[i%3===2 ? i-2 : i+1];
    const w=Math.max(0,1-length3(pos[3*a]-pos[3*b],pos[3*a+1]-pos[3*b+1],pos[3*a+2]-pos[3*b+2])/.26);
    sum[a]+=w*uv[2*b+1]; weights[a]+=w;
    sum[b]+=w*uv[2*a+1]; weights[b]+=w;
  }
  for(let i=0;i<n;i++) uv[2*i+1]=(10*uv[2*i+1]+sum[i])/(10+weights[i]);
  // Sweep down from exposed lips. Store the closest uphill source as
  // a height fraction alongside cavity AO (batching retains only one UV).
  const lips = new Map(), cell = ao[0]*2.2;
  const order = Uint32Array.from({length:n},(_,i)=>i);
  order.sort((a,b)=>pos[3*b+1]-pos[3*a+1]);
  for (const v of order) {
    const key = Math.floor(pos[3*v]/cell)*4096 + Math.floor(pos[3*v+2]/cell);
    const h = uv[2*v];
    const ny = nor[3*v+1];
    // Catch the underside of an overhang or a recessed channel, not every upward face.
    if ((ny < -0.28 && ny > -0.92) || (Math.abs(ny)<0.48 && uv[2*v+1]>0.42)) lips.set(key,h);
    // Reserve .75 in the fractional channel for columns without an uphill lip.
    const drop = lips.has(key) ? lips.get(key)-h : 1.5;
    uv[2*v+1] = -(1+Math.round(255*uv[2*v+1])+0.5*drop);
  }
  // Average connected SDF gradients without welding across cave walls.
  const smooth = new Float32Array(n*3);
  for(let i=0;i<idx.length;i++){
    const a=3*idx[i], b=3*idx[i%3===2 ? i-2 : i+1];
    const w=Math.max(0,nor[a]*nor[b]+nor[a+1]*nor[b+1]+nor[a+2]*nor[b+2]);
    for(let k=0;k<3;k++){
      smooth[a+k]+=w*nor[b+k];
      smooth[b+k]+=w*nor[a+k];
    }
  }
  for(let a=0;a<n*3;a+=3){
    for(let k=0;k<3;k++) nor[a+k]+=smooth[a+k]*.32;
    const len=length3(nor[a],nor[a+1],nor[a+2])||1;
    for(let k=0;k<3;k++) nor[a+k]/=len;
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

// Far silhouette only. Two six-sided rims and domed caps share the
// displacement field and smooth normals of the close stones (24 triangles).
function distantBlock() {
  const pos=[0,-1,0, 0,1,0], idx=[];
  for(let i=0;i<6;i++){
    const x=Math.cos(i*Math.PI/3), z=Math.sin(i*Math.PI/3);
    pos.push(x,-.72,z,x,.72,z);
    const a=2+i*2, b=2+(i+1)%6*2;
    idx.push(0,a,b,1,b+1,a+1,a,a+1,b,b,a+1,b+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setIndex(idx);
  return g;
}

export function bankBlock(seed, coarse = false, natural = true) {
  const r=mulberry(seed), phase=r()*31, lean=.26*(r()-.5);
  const amplitude=.12+.06*r(), round=natural ? .76+.22*r() : .52+.18*r();
  const box=coarse ? distantBlock() : new THREE.BoxGeometry(2,2,2,6,6,6);
  box.deleteAttribute('uv');
  box.deleteAttribute('normal');
  box.clearGroups();
  const g=mergeVertices(box), p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const radius=length3(x,y,z);
    const k=1-round+round/radius;
    const ripple=n3(phase+1.65*x,1.1*y,1.22*z+phase);
    const shift=amplitude*ripple;
    const bed=y+.085*Math.sin(phase+x*3+z);
    const groove=coarse ? 0 : .09*Math.exp(-65*(Math.abs(bed)-1/3)**2);
    const hollow=(natural ? -.045 : .085)*Math.max(y,0)*Math.max(0,1-x*x-z*z);
    // x,z are half-extents, y spans one full height. Reduce displacement
    // along the long axis before the instance stretches the stone.
    p.setXYZ(i,x*(k+shift-groove*.5)+lean*y,
      .5+.5*y*(k+2*shift)-hollow+.045*x,
      z*(k+2*shift-groove));
  }
  // Match both LODs to the same physical envelope after rounding.
  g.computeBoundingBox();
  const size=g.boundingBox.getSize(new THREE.Vector3());
  g.center().scale(2/size.x,1/size.y,2/size.z).translate(0,.5,0);
  g.computeVertexNormals();
  return g;
}

export function bankTint(rand, spread=.15) {
  const t=rand(), gain=1+spread*(2*rand()-1);
  const c=new THREE.Color('#75736b');
  return c.lerp(new THREE.Color(t>.94 ? '#786f60' : '#696c66'),
    t>.94 ? .76 : (.94-t)**2).multiplyScalar(gain);
}

// uv.x carries the material family alongside the local height fraction.
// 2 = mixed (sized by details.js), 4 = bank, 6 = high cliff.
export function revetmentBlock(seed, coarse=false, family=4) {
  const g = bankBlock(seed,coarse,family!==6), p = g.attributes.position;
  const uv = [], colors = [];
  for (let i=0;i<p.count;i++) {
    const h = THREE.MathUtils.clamp(p.getY(i),0,1);
    colors.push(1,1,1);
    const hollow = smoothClamp(h,.64,.82)*(1-smoothClamp(Math.hypot(p.getX(i),p.getZ(i)),.25,.79));
    uv.push(family+h, .65*(1-smoothClamp(h,0,.28))+.42*hollow);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return g;
}

function bankVariant(seed, res) {
  const r = mulberry(seed), parts = [];
  let seat=0;
  for (let tier=0;tier<2;tier++) {
    const block = revetmentBlock(seed+tier,res>0 && res<=9,2);
    const width = .68+.32*r(), h = width*(.88+.42*r());
    block.scale(width,h,width/(1.58+.36*r()));
    block.rotateX((r()-.5)*.279).rotateZ((r()-.5)*.279);
    block.rotateY((r()-.5)*.85);
    block.translate(tier ? .18 : -.18,seat,tier ? -.15*r() : .10);
    seat=h*(.61+.18*r());
    const c = bankTint(r,.05), colors = block.attributes.color;
    for (let i=0;i<colors.count;i++) colors.setXYZ(i,c.r,c.g,c.b);
    parts.push(block);
  }
  const g = mergeGeometries(parts);
  g.computeBoundingSphere();
  g.userData.kind = 'mixed';
  return g;
}

function buildVariant(kind, seed, res) {
  if (kind === 'mixed') return bankVariant(seed, res);
  const fine = !res || res > 30;
  const sdf = kind === 'huang' ? makeHuangSDF(seed) : makeTaihuSDF(seed, fine);
  const raw = polygonise(sdf, res || (kind === 'huang' ? 32 : 42), kind === 'huang' ? 1.25 : 1.45);
  const { pos, idx } = largestPiece(raw.pos, raw.idx);
  const base = kind === 'huang' ? new THREE.Color('#938e82') : new THREE.Color('#989384');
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
export function massifGeometry({ seed = 1, len = 12, height = 6, depth = 6, step = 0.2, caves = 2, carve = null, tint = '#989384' } = {}) {
  const start = performance.now();
  step = Math.min(step, 0.16);
  const beds = bedding(seed, Math.min(0.105, 1.5*step));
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
          stones.push({ c: [cx + (r() - 0.5) * 0.4, y + hy * 0.95, cz + (r() < 0.5 ? -1 : 1) * jut], h: [hx, hy, hz], ry: (r() - 0.5) * 0.7, rz: (r() - 0.5) * 0.35, rx: (r() - 0.5) * 0.25, rad: Math.min(hx, hy, hz) * (0.18 + r() * 0.21), n: r() * 40 });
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
  const K = 0.095; // joint blend
  for (const S of stones) {
    const cy = Math.cos(S.ry), sy = Math.sin(S.ry), cz = Math.cos(S.rz), sz = Math.sin(S.rz), cx = Math.cos(S.rx), sx = Math.sin(S.rx);
    S.m = [cy, sy, cz, sz, cx, sx];
    // The rotated rounded box fits inside its half-diagonal. Add the blend
    // width and the maximum 0.09 * noise displacement for early rejection.
    S.bound = length3(...S.h) + K + 0.18;
    S.maxRange = length3(...S.h) + K + 0.65 + 3; // original far-field cutoff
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
  const sdf = (x, y, z) => {
    const w = 0.22, wx = x + w * n3(x * 0.7 + o[0], y * 0.7, z * 0.7), wy = y + w * 0.7 * n3(x * 0.7, y * 0.7 + o[1], z * 0.7), wz = z + w * n3(x * 0.7, y * 0.7, z * 0.7 + o[2]);
    let d = 1e9;
    for (const S of stones) {
      let px = wx - S.c[0], py = wy - S.c[1], pz = wz - S.c[2];
      const range = Math.min(S.maxRange, S.bound + Math.max(0, d));
      if (px * px + py * py + pz * pz > range * range) continue;
      const m = S.m, cy = m[0], sy = m[1], cz = m[2], sz = m[3], cx = m[4], sx = m[5];
      let t = px * cy - pz * sy; pz = px * sy + pz * cy; px = t;       // yaw
      t = px * cz - py * sz; py = px * sz + py * cz; px = t;           // roll
      t = py * cx - pz * sx; pz = py * sx + pz * cx; py = t;           // pitch
      const qx = Math.abs(px) - S.h[0] + S.rad, qy = Math.abs(py) - S.h[1] + S.rad, qz = Math.abs(pz) - S.h[2] + S.rad;
      let e = length3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - S.rad;
      if (e > d + K + 0.18) continue; // even the most negative noise cannot reach the blend
      e += 0.09 * n3(px * 1.6 + S.n, py * 1.6, pz * 1.6);             // each stone its own lumps
      const h = Math.max(K - Math.abs(d - e), 0) / K;
      d = Math.min(d, e) - h * h * K * 0.25;
    }
    // weathering: wrinkles and solution grooves at two scales
    d += 0.035 * fbm(wx * 1.4 + o[1], wy * 1.4, wz * 1.4 + o[2], 3);
    d += 0.035 * Math.abs(n3(wx * 3.2, wy * 1.2 + o[0], wz * 3.2));
    d += beds(x,y,z);
    if (d > 1.6) return carve ? Math.max(d, -carve(x, y, z)) : d; // larger than any tunnel or pocket radius
    const tunnelNoise = 0.35 * n3(wx * 1.3, wy * 1.3, wz * 1.3);
    for (const T of tunnels) d = Math.max(d, -(capsuleDist(wx, wy, wz, T.a, T.b) - T.rad * (1 + tunnelNoise)));
    for (const P of pockets) d = Math.max(d, -(length3(wx - P[0], wy - P[1], wz - P[2]) - P[3]));
    if (carve) d = Math.max(d, -carve(x, y, z));
    return d;
  };
  const top = height * 1.12 + 0.8;
  const raw = polygoniseBox(sdf, [-len / 2 - 0.9, -1.5, -depth / 2 - 1.6], [len / 2 + 0.9, top, depth / 2 + 1.6], step);
  const { pos, idx } = largestPiece(raw.pos, raw.idx);
  const g = shadeSDF(raw.sample, pos, idx, new THREE.Color(tint), seed, [0.15, 0.4, 0.9], 0.9);
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.kind = 'massif';
  rockBuildMs.massifs += performance.now() - start;
  return { geometry: g, sdf };
}
function smoothClamp(v, a, b) { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }

// 断口只沿外缘倒角。正面单独展 UV，侧面避开题字。
export function mirrorStoneGeometry(seed=7,w=1.38,h=2.04,t=0.33) {
  const r=mulberry(seed);
  const outline=[[-.42,.08],[-.19,0],[.36,.035],[.48,.19],[.42,.57],[.49,.68],
    [.39,.72],[.36,.91],[.09,.935],[-.14,1],[-.36,.97],[-.32,.88],
    [-.5,.82],[-.42,.56],[-.48,.43]];
  const shape=new THREE.Shape(outline.map(([x,y])=>new THREE.Vector2(w*x,h*y)));
  const g=new THREE.ExtrudeGeometry(shape,{depth:t-.05,bevelSize:.024,bevelThickness:.025,bevelSegments:1});
  g.translate(0,0,-t+.025);
  const {position,uv,normal}=g.attributes, colors=[];
  for(let i=0;i<position.count;i++){
    const front=normal.getZ(i)>.999;
    uv.setXY(i,front ? .5+position.getX(i)/w : .01,position.getY(i)/h);
    const k=front ? .55 : .18+.06*r();
    colors.push(k,k,k);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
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

// Keep the limestone tint independent of cavities and scanned relief.
// UV.x encodes the family and height. UV.y carries occlusion and drip distance.
let MATERIAL = null;
export function rockMaterial() {
  if (MATERIAL) return MATERIAL;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  m.shadowSide = THREE.FrontSide;
  const rs = texSet('site/rock_boulder_dry'), ms = texSet('site/mossy_rock'), ls = texSet('site/lichen_rock');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRkMap: { value: rs.map }, uRkNor: { value: rs.normal }, uRkOrm: { value: rs.orm }, uRkMoss: { value: ms.map }, uRkLich: { value: ls.map }, uWet: wetUniform });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRkW; varying vec3 vRkN; varying float vRkH, vRkFoot; varying float vRkC, vRkBank; varying vec2 vRkDrop, vRkOrigin;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRkBank = floor(uv.x*0.5);
        vRkH = uv.x-2.0*vRkBank;
        #ifdef USE_INSTANCING
          // buildBankRocks also samples radii up to 2.3 m. Limit the size of
          // individual ledges and seat the submerged course at the waterline.
          if (vRkBank == 1.0) {
            // The six mixed geometries repeat along every stream. Vary their
            // tint by instance position, stable across the distance switch.
            vec2 cell = instanceMatrix[3].xz;
            float variation = fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
            vColor.rgb *= mix(0.91,1.09,variation);
            float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
            float sz = length(instanceMatrix[2].xyz);
            float fit = min(1.0, 1.03 / max(sx,sz));
            transformed *= fit;
            // details.js applies an extra flat factor to the waterline scatter.
            // Undo that compression in both LODs, preserving dry outcrops.
            float foot = instanceMatrix[3].y;
            if (foot < -0.24) {
              float rise = clamp(sx*fit,0.32,0.70);
              transformed = position*rise/vec3(sx,sy,sz);
              float lift = -foot - 0.46*rise;
              transformed += lift * vec3(instanceMatrix[0].y,instanceMatrix[1].y,instanceMatrix[2].y)
                           / max(vec3(sx*sx,sy*sy,sz*sz),vec3(1e-6));
            }
          }
        #endif
        vec4 rkw = vec4(transformed, 1.0);
        mat3 rkm = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          rkw = instanceMatrix * rkw; rkm = rkm * mat3(instanceMatrix);
        #endif
        vRkW = (modelMatrix * rkw).xyz;
        vRkOrigin = vRkW.xz-(rkm*transformed).xz;
        vec3 scale2 = vec3(dot(rkm[0],rkm[0]), dot(rkm[1],rkm[1]), dot(rkm[2],rkm[2]));
        vRkFoot = transformed.y*length(rkm[1]);
        vRkN = normalize(rkm * (objectNormal / max(scale2, vec3(1e-8))));
        vRkC = uv.y<0.0 ? (floor(-uv.y)-1.0)/255.0 : uv.y;
        float fallH = uv.y<0.0 ? 2.0*fract(-uv.y) : 1.5;
        vRkDrop = fallH<=1.0 ? vec2(fallH,1.0) : vec2(0.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRkW; varying vec3 vRkN; varying float vRkH, vRkFoot; varying float vRkC, vRkBank; varying vec2 vRkDrop, vRkOrigin; uniform sampler2D uRkMap, uRkNor, uRkOrm, uRkMoss, uRkLich;\n#define wpW vRkW\n#define wnW vRkN\n' + WET_GLSL + GLSL_NOISE + `
        vec3 rkB(){ vec3 b = pow(abs(normalize(vRkN)), vec3(4.0)); return b / (b.x + b.y + b.z); }
        vec4 rkT(sampler2D t, float s){ vec3 b = rkB(); vec3 p = vRkW * s; return texture2D(t, p.zy) * b.x + texture2D(t, p.xz) * b.y + texture2D(t, p.xy) * b.z; }
        // cheap single lookup on the dominant plane, for secondary layers
        vec2 rkPlane(){
          vec3 a = abs(vRkN);
          return a.x > a.y && a.x > a.z ? vRkW.zy : (a.y > a.z ? vRkW.xz : vRkW.xy);
        }
        vec4 rkT1(sampler2D t, float s){ return texture2D(t, rkPlane()*s); }
        vec4 rkOrm;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rp = vRkW;
        vec3 Nw = normalize(vRkN);
        float grain = rk_f(rp * 2.6);
        const vec3 rkLum = vec3(0.2126,0.7152,0.0722);
        float bankK = step(0.5,vRkBank), cliffK = step(2.5,vRkBank);
        float scaleA = mix(1.12,0.68,bankK);
        float l1 = dot(rkT(uRkMap,scaleA).rgb,rkLum);
        float l2 = dot(rkT1(uRkMap,mix(3.4,1.37,bankK)).rgb,rkLum);
        float meanRock = max(0.02,dot(textureLod(uRkMap,vec2(0.5),14.0).rgb,rkLum));
        float contrast = (l1*0.62+l2*0.38)/meanRock-1.0;
        float detailK = 1.0+mix(0.16,0.20,bankK)*contrast*inversesqrt(0.018+contrast*contrast);
        rkOrm = rkT(uRkOrm,scaleA);
        vec3 stoneBase = diffuseColor.rgb;
        float warp = rk_n(vec3(rp.xz*0.72,rp.y*0.23));
        float steep = 1.0-smoothstep(0.29,0.45,abs(Nw.y));
        float pixelM = max(length(dFdx(rp)),length(dFdy(rp)));
        float closeK = 1.0-smoothstep(0.018,0.085,pixelM);
        // One warped bed. A narrow step in the height field catches grazing light.
        float faceR = 1.-smoothstep(.46,.83,abs(Nw.y));
        float bedMask = smoothstep(.45,.64,rk_n(rp*.68+13.7));
        float bedWave = sin(18.48*(rp.y+.68*(warp-.5)+.09*(grain-.44)));
        float bedK = faceR*bedMask*(1.-smoothstep(.05,.14,pixelM));
        float band = bedK*bedWave;
        float ledge = bedK*(smoothstep(-.42,.42,bedWave)-.5);
        // Project each cluster onto both vertical planes, blending at corners.
        // Centre the first cell on the stone, with short independent runs on larger massifs.
        vec2 localR = rp.xz-vRkOrigin;
        vec2 cellR = floor(localR/1.72+.5);
        vec2 section = rp.y/1.86+.13*cellR;
        vec2 lane = cellR+37.*floor(section);
        vec2 stoneKey = floor(vRkOrigin*8.+.5);
        vec2 keyR = vec2(rk_h(vec3(lane.x,stoneKey+2.3)),rk_h(vec3(lane.y,stoneKey+7.1)));
        vec2 trackR = localR-cellR*1.72-.63*(keyR-.5);
        vec2 grooveR = vec2(0.);
        for(int k=0;k<3;k++){
          float j = float(k);
          vec2 hR = fract(keyR*(13.7+4.6*j)+.317*j);
          vec2 yR = (fract(section)-.5)*1.86-.28*(hR-.5);
          vec2 endR = .30+.43*fract(hR*7.1);
          vec2 widthR = .021+.018*fract(hR*3.7);
          vec2 bendR = .038*sin(5.*yR+31.*hR)+.012*sin(6.4*yR+17.*keyR);
          vec2 depthR = abs(trackR-(j-1.)*.18-.075*(hR-.5)+bendR);
          vec2 runR = 1.-smoothstep(endR-.09,endR+.03,abs(yR));
          if(k==2) runR *= step(vec2(.42),keyR);
          grooveR = max(grooveR,runR*(1.-smoothstep(.22*widthR,1.78*widthR,depthR)));
        }
        float flute = faceR*mix(grooveR.x,grooveR.y,smoothstep(.47,.87,abs(Nw.x)))
          *(1.-smoothstep(.028,.085,pixelM));
        float grit = clamp(3.6*(rk_n(rp*29.)-.5),-1.,1.)*(1.-smoothstep(.012,.044,pixelM));
        // Linear light modulation before the daylight grade.
        float strata = (1.-.245*flute)*(1.+.105*band+.063*grit);
        vec2 cliff = vec2(abs(Nw.x)>abs(Nw.z)?rp.z:rp.x,rp.y);
        float patchK = smoothstep(0.54,0.62,rk_n(rp*.83+4.3))*steep*closeK;
        float pit=0.0, rimPit=0.0;
        if (patchK>0.0) {
          // Uniform spacing per outcrop, with a few more closely spaced beds.
          float spacing = .18+.42*pow(rk_h(vec3(floor(vRkOrigin*10.+.5),3.71)),1.44);
          vec2 pore = cliff/spacing+0.10*vec2(rk_n(rp*24.0),rk_n(rp*29.0+2.4));
          float best=2.0, low=0.0, depthP=.01;
          for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
            vec2 nearCell=vec2(float(i),float(j));
            vec3 idP=vec3(floor(pore)+nearCell,8.4);
            float sizeK=rk_h(idP);
            if (sizeK<0.19) continue;
            vec2 dc=(fract(pore)-nearCell-0.5-0.59*(vec2(rk_h(idP+2.1),rk_h(idP+4.5))-0.5))*spacing;
            float rad=min(.34*spacing,.026+.068*pow((sizeK-0.19)/0.81,1.55));
            float edgeP=length(vec2(dc.x+(rk_h(idP+7.8)-.5)*1.6*dc.y,dc.y*(0.83+.76*rk_h(idP+6.4))))-rad;
            if(edgeP<best){best=edgeP; depthP=rad; low=smoothstep(0.0,rad,-dc.y);}
          }
          float aaP=0.003+0.39*pixelM;
          // Soften the entire bowl, leaving a light lip below.
          float wallWidth=depthP*mix(.76,1.1,low);
          pit=patchK*(1.0-smoothstep(-wallWidth-aaP,aaP,best));
          rimPit=patchK*low*(1.0-smoothstep(0.002,0.009+aaP,abs(best-0.006)));
        }
        // A small raised lip follows the same channel as the normal depression.
        float bankLip = 4.*flute*(1.-flute);
        vec3 bedP = vec3(rp.x,1.6*rp.y+.48*warp+.12*rp.z,rp.z)*1.65;
        vec3 tilt = vec3(rk_n(bedP),rk_n(bedP+3.6),rk_n(bedP+7.1))-.5;
        // Use the geometric normal before grain perturbs the lighting.
        float shadeFace = 0.0;
        #if NUM_DIR_LIGHTS > 0
          vec3 rockSun = transformDirectionByInverseViewMatrix(directionalLights[0].direction,viewMatrix);
          shadeFace = 1.0-smoothstep(-0.42,0.0,dot(Nw,rockSun));
        #endif
        float shelterK = max(smoothstep(0.56,0.88,Nw.y),shadeFace);
        // The albedo scan itself contains pale blotches. Retain its fine
        // variations without boosting the bright tail on exposed faces.
        float bareFace = (1.0-bankK)*(1.0-shelterK);
        detailK = mix(detailK,1.0+min(0.08,0.13*contrast*inversesqrt(0.018+contrast*contrast)),bareFace);
        float reliefK = (1.0+0.16*rimPit+0.012*bankLip)*detailK*(0.96+0.04*rkOrm.r)*strata;

        // Only SDF columns with a real uphill lip can feed a wash. Keep
        // the distance independent of missing neighbours at triangle edges.
        float fall = vRkDrop.x * length(vec2(dFdx(rp.y),dFdy(rp.y))) /
          max(0.00001,vRkDrop.y*length(vec2(dFdx(vRkH),dFdy(vRkH))));
        // An elongated, warped wash tapers as water disperses below each lip.
        float blur = max(length(dFdx(rp.xz)),length(dFdy(rp.xz)));
        float streak = 0.0;
        if (vRkDrop.y>0.55 && fall<2.0 && blur<0.10 && abs(Nw.y)<0.68) {
          float wash = rk_n(vec3(rp.xz*3.2,rp.y*0.48)+4.7);
          float run = 0.52+1.42*warp;
          float tail = smoothstep(0.0,run,fall);
          float radius = (0.31+0.16*grain)*(1.0-0.68*tail);
          float dist = abs(wash-0.68+0.16*(grain-0.44));
          streak = smoothstep(0.55,0.93,vRkDrop.y)*(1.0-tail)
                 * (1.0-smoothstep(0.0,radius+blur,dist))
                 * (1.0-smoothstep(0.018,0.10,blur))*(1.0-smoothstep(0.25,0.68,abs(Nw.y)));
        }
        float north = smoothstep(0.0,0.75,-Nw.z)*smoothstep(-0.7,0.3,Nw.y);
        float cav = smoothstep(0.48,0.94,vRkC+0.11*(grain-0.44)+0.04*(detailK-1.0));
        float upRock = smoothstep(0.42,0.84,Nw.y);
        // A single 2 m noise cell breaks colonies across bedding planes.
        float mossN = 0.875*rk_n(rp*0.5+7.0)+0.22*(grain-0.44);
        float habitat = 0.72*upRock+0.55*north+0.62*vRkC;
        float moss = habitat*smoothstep(0.33,0.56,mossN);
        float tide = smoothstep(0.21,0.3,rp.y)*(1.0-smoothstep(0.34,0.6,rp.y));
        float pocket = upRock*smoothstep(0.035,0.24,vRkC);
        float bankMoss = max(max(pocket,north),0.72*tide)*smoothstep(0.31,0.49,mossN);
        moss = min(0.92,mix(moss,bankMoss,bankK))*max(shelterK,cav);
        vec3 mc = rkT1(uRkMoss,0.6).rgb;
        mc = mix(vec3(0.089,0.145,0.048),vec3(0.047,0.058,0.026),bankK)
           * clamp(0.81+dot(mc,rkLum)*2.1,0.82,1.32);
        // Start at the 128 px mip of the 1K scan. Filter out individual
        // grains while keeping the larger colonies (about 4 cm mean chord).
        float footprint = max(length(dFdx(rp)),length(dFdy(rp)));
        float lichLod = log2(max(8.0,footprint*0.32*1024.0));
        float crust = dot(textureLod(uRkLich,rkPlane()*0.32,lichLod).rgb,rkLum);
        float colony = shelterK*(0.50+0.50*smoothstep(0.1,0.85,vRkH))
                     * smoothstep(0.39,0.61,mossN);
        float lich = smoothstep(0.074,0.135,crust+0.034*(grain-0.44))*(1.0-cav)*(1.0-bankK);
        // Thin the exposed colonies spatially, keeping their internal detail.
        float mottling = smoothstep(0.42,0.51,grain+0.24*(warp-0.5));
        lich *= mix(0.62*colony,mottling,bareFace);
        vec3 weathered = mix(stoneBase,mc,moss);
        vec3 pale = mix(dot(weathered,rkLum)*vec3(1.20,1.22,1.08),weathered*1.10,bareFace);
        vec3 surface = mix(weathered,pale,lich)*(1.0-0.15*streak);
        // Retain the scan and ambient fill even on backlit concave faces.
        float cavityAO = 1.0-mix(0.48,0.34,bankK)*cav;
        float earth = 1.0-smoothstep(0.20,0.44,vRkFoot+0.08*(grain-0.44));
        surface *= mix(vec3(1.0),mix(vec3(1.09),vec3(1.14,1.09,1.02),bankK),upRock);
        surface *= mix(vec3(1.0),mix(vec3(.59,.57,.54),vec3(0.69,0.56,0.43),bankK),earth);
        reliefK *= (1.0-0.55*pit)*(1.0-0.36*max(-Nw.y,0.0));
        diffuseColor.rgb = surface*reliefK*cavityAO;
        // wetSurface projects the water onto world y=0.
        float soaked = 1.0-smoothstep(0.24,0.26,rp.y+0.018*(grain-0.44));
        float submerged = 1.0-step(0.0,rp.y);
        float immersion = smoothstep(0.0,0.10,-rp.y);
        float absorption = (1.0-0.35*soaked)*(1.0-submerged*(0.64+0.23*immersion));
        diffuseColor.rgb *= absorption*mix(vec3(1.0),vec3(0.93,0.97,0.81),submerged);
        float rockSnow = 0.0;
        // ROCK_SNOW_SURFACE`)
      .replace('#include <opaque_fragment>', `
        // Scale the lighting of the bare stone, so the scan and bedding
        // keep their full contrast even in direct sun. Snow keeps its own light.
        float litY = dot(outgoingLight,rkLum);
        vec3 dryLight;
        if (bankK < 0.5) {
          float tintY = clamp(dot(surface,rkLum)/0.25,0.32,1.72);
          float limitY = 0.218*absorption*reliefK*tintY;
          float ratio = litY/limitY;
          vec3 bounced = surface*reliefK*absorption*mix(0.14,0.061,cav);
          dryLight = (outgoingLight+bounced)*inversesqrt(2.10+ratio*ratio);
          // Keep the sunlit limestone close to grey across imported and SDF stones.
          float stoneY = dot(dryLight,rkLum);
          vec3 limestone = stoneY*vec3(1.094,1.,.795);
          dryLight = mix(limestone,dryLight,.14+.48*moss);
        } else {
          float limitY = mix(0.167-0.015*cliffK,0.063,moss)*absorption*min(reliefK,1.10);
          limitY *= 0.55+0.45*min(1.0,dot(diffuseColor.rgb,rkLum)/(0.162*absorption));
          float ratio = litY/limitY;
          dryLight = outgoingLight*inversesqrt(2.10+ratio*ratio);
        }
        // Contact under each ledge follows the local height of the block.
        dryLight *= 1.0-0.44*bankK*(1.0-smoothstep(0.06,0.31,vRkH));
        // Tint after specular and diffuse lighting, never lift a shadow.
        vec3 waterHue = vec3(0.01938,0.03689,0.02624);
        vec3 underwater = waterHue*min(1.0,dot(dryLight,rkLum)/dot(waterHue,rkLum));
        dryLight = mix(dryLight,underwater,submerged*(0.66+0.34*immersion));
        dryLight *= mix(vec3(1.0),vec3(1.12,1.03,0.89),bankK);
        dryLight = max(dryLight,vec3(0.021,0.023,0.025)*max(cav,pit)*absorption);
        outgoingLight = mix(dryLight,outgoingLight,rockSnow);
        #include <opaque_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // procedural bump from world-space noise (Mikkelsen surface gradient)
          float bh = rk_f(vRkW * 5.0)*0.08 - 0.075*pit - .115*flute + .041*ledge;
          vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
          float dhx = dFdx(bh), dhy = dFdy(bh);
          vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx);
          float det = dot(dpdx, r1);
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
          normal = normalize(abs(det) * normal - grad * 0.14);
          // scanned high-frequency normal, triplanar (whiteout blend), two scales
          vec3 b = rkB(), N = normalize(vRkN);
          vec3 p = vRkW * scaleA;
          vec3 tx = texture2D(uRkNor, p.zy).xyz * 2.0 - 1.0, ty = texture2D(uRkNor, p.xz).xyz * 2.0 - 1.0, tz = texture2D(uRkNor, p.xy).xyz * 2.0 - 1.0;
          vec3 acc = vec3(0.0, tx.y, tx.x) * b.x + vec3(ty.x, 0.0, ty.y) * b.y + vec3(tz.x, tz.y, 0.0) * b.z;
          // Second, finer scale on a rotated lattice breaks the main repeat.
          vec3 p2 = vec3(vRkW.x * 0.8 - vRkW.z * 0.6, vRkW.y, vRkW.x * 0.6 + vRkW.z * 0.8) * 1.63 + 0.37;
          vec3 ux = texture2D(uRkNor, p2.zy).xyz * 2.0 - 1.0, uy = texture2D(uRkNor, p2.xz).xyz * 2.0 - 1.0, uz = texture2D(uRkNor, p2.xy).xyz * 2.0 - 1.0;
          acc += (vec3(0.0, ux.y, ux.x) * b.x + vec3(uy.x, 0.0, uy.y) * b.y + vec3(uz.x, uz.y, 0.0) * b.z) * 0.55;
          vec3 facet = normalize(N+0.53*tilt);
          vec3 wN = normalize(mix(N,facet,mix(0.88,0.5,bankK))+acc*mix(0.28,0.66,bankK));
          normal = normalize(normal + (viewMatrix * vec4(wN - N, 0.0)).xyz * (gl_FrontFacing ? 1.0 : -1.0));
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(0.82 + 0.16 * rkOrm.g, 0.85, 0.98);
        roughnessFactor = mix(roughnessFactor, 0.35, soaked);`)
      .replace('#include <lights_fragment_begin>', WET_APPLY + '\n#include <lights_fragment_begin>')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        // Attenuate both sky and direct highlights after the physical BRDF.
        float stoneSpec = mix(0.46,0.32,bankK)*(1.0-0.4*soaked);
        reflectedLight.directSpecular *= stoneSpec;
        reflectedLight.indirectSpecular *= stoneSpec;`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('(gl_FrontFacing ? 1.0 : -1.0)', '1.0');
  };
  m.customProgramCacheKey = () => 'rocks-v19';
  MATERIAL = m;
  return m;
}

// For meshes that did not come from the marching-cubes builder (e.g. the generated 玲珑石 GLB):
// add the attributes rockMaterial() expects — stone tint, curvature AO in uv.y, and
// uv.x = height fraction above the base.
export function prepareRockGeometry(src, tint = '#989384') {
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
  const curvature = meanCurvature(pos.array,nor.array,geo.index?.array);
  const base = new THREE.Color(tint), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let v = 0; v < n; v++) {
    const k = curvature[v];
    const occ = THREE.MathUtils.clamp(1 + k * 0.9, 0.35, 1.08);
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
    const tint2 = 0.98 + 0.006 * n3(x * 3, y * 3, z * 3);
    col[v * 3] = base.r * tint2; col[v * 3 + 1] = base.g * tint2; col[v * 3 + 2] = base.b * tint2;
    uv[v * 2] = (y - bb.min.y) / hy;
    // Curvature alone gives no depth evidence on imported meshes.
    uv[v * 2 + 1] = THREE.MathUtils.clamp((1 - occ) / 0.55, 0, 0.60);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.userData.rkReady = true;
  return geo;
}

// ---------------------------------------------------------------- variants
const VARIANTS = {};

// Transfer the indexed meshes without copying their arrays. On worker failure
// ensure() still builds exactly the same deterministic library on demand.
export function preloadVariants(createWorker) {
  return new Promise(resolve => {
    let worker;
    const finish = () => { worker?.terminate(); resolve(); };
    try {
      worker = createWorker();
      worker.onerror = finish;
      worker.onmessage = ({ data }) => {
        rockBuildMs.worker = data.ms;
        for (const [key, meshes] of Object.entries(data.library)) {
          VARIANTS[key] ??= meshes.map(({ attributes, index }) => {
            const g = new THREE.BufferGeometry();
            for (const [name, { array, itemSize }] of Object.entries(attributes))
              g.setAttribute(name, new THREE.BufferAttribute(array, itemSize));
            g.setIndex(new THREE.BufferAttribute(index, 1));
            g.userData.kind = 'taihu';
            g.computeBoundingBox();
            g.computeBoundingSphere();
            return g;
          });
        }
        finish();
      };
      worker.postMessage([0, 40]);
    } catch { finish(); }
  });
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => {
    const library = {}, buffers = [];
    for (const res of data) {
      library['taihu' + res] = ensure('taihu', 8, res).map(g => {
        const index = g.index.array;
        buffers.push(index.buffer);
        const attributes = {};
        for (const [name, { array, itemSize }] of Object.entries(g.attributes)) {
          attributes[name] = { array, itemSize };
          buffers.push(array.buffer);
        }
        return { attributes, index };
      });
    }
    self.postMessage({ library, ms: rockBuildMs.variants }, buffers);
  };
}

function ensure(kind, count, res = 0) {
  const start = performance.now();
  const list = (VARIANTS[kind + res] ||= []);
  while (list.length < count) list.push(buildVariant(kind, (kind === 'huang' ? 900 : kind === 'taihu' ? 100 + res * 11 : 1700) + list.length * 37, res));
  rockBuildMs.variants += performance.now() - start;
  return list;
}

// Shared geometries for instancing. kind: 'taihu' | 'huang' | 'mixed'; res: marching-cubes grid
// (0 = hero quality 42 cells across; 18–22 = light versions for hundreds of instances).
export function rockVariants(n = 6, kind = 'taihu', res = 0) {
  return ensure(kind, n, res).slice(0, n);
}

// Drop-in replacement for arch.js rock(size, seed, mat): radius-ish `size`, base at y≈0.
// opts: { kind: 'taihu'|'huang', tall: height multiplier, mat }
export function taihuRock(size = 1, seed = 1, opts = {}) {
  if (opts && opts.isMaterial) opts = { mat: opts };
  const kind = opts.kind || 'taihu';
  const list = ensure(kind, kind === 'huang' ? 2 : 8);
  const geo = list[Math.abs(seed | 0) % list.length];
  const mesh = new THREE.Mesh(geo, opts.mat && opts.mat.vertexColors ? opts.mat : rockMaterial());
  const tall = opts.tall ?? (kind === 'taihu' ? 1.15 : 0.8);
  mesh.scale.set(size, size * tall, size);
  mesh.rotation.y = (seed * 2.399) % (Math.PI * 2);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
