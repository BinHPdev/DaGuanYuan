"""Scanned CC0 plants/rocks as shared instances, plus generated willow and lotus."""
import bpy, math, os, re
import numpy as np
from .core import ASSETS, Builder, V, unit
from . import mats
_lib = {}

def scan(mid, pat=r'.*'):
    """Load LOD0 meshes from a Poly Haven .blend; they stay unlinked and are only instanced."""
    if mid not in _lib:
        with bpy.data.libraries.load(os.path.join(ASSETS, 'models', mid, mid + '.blend')) as (a, b): b.objects = [n for n in a.objects if not re.search(r'LOD[1-9]|geometry_nodes|geonodes|_geo$|UV', n)]
        _lib[mid] = [o for o in b.objects if o and o.type == 'MESH']
        for o in _lib[mid]: o.modifiers.clear()
        for im in bpy.data.images:
            if im.filepath.startswith('//textures'): im.filepath = os.path.join(ASSETS, 'models', mid, im.filepath[2:])
    r = [o for o in _lib[mid] if re.search(pat, o.name)]
    assert r, (mid, pat, [o.name for o in _lib[mid]]); return r

def put(coll, src, loc, rz=0.0, s=1.0, tilt=(0, 0)):
    o = bpy.data.objects.new(src.name, src.data); o.location = loc; o.rotation_euler = (tilt[0], tilt[1], rz); o.scale = (s, s, s) if np.isscalar(s) else s; coll.objects.link(o); return o

def scatter(coll, srcs, pts, rng, smin=.8, smax=1.2, tilt=.08, sink=0.0, weights=None):
    for p in pts: put(coll, srcs[rng.choice(len(srcs), p=weights)], (p[0], p[1], p[2] - sink), rng.uniform(0, 6.283), rng.uniform(smin, smax), rng.normal(0, tilt, 2))

def _leaves(P, D, N, L, W, rng, fold=.25, tw=1.0):
    """Lanceolate leaves: P base, D direction, N rough normal. Returns verts (n*8) and faces."""
    n = len(P); D = unit(D); S = unit(np.cross(D, N)); a = rng.uniform(-tw, tw, n)[:, None]; U = unit(np.cross(S, D)); S = S * np.cos(a) + U * np.sin(a); U = np.cross(S, D); L = L[:, None]; W = W[:, None]; c = rng.uniform(-.25, .35, n)[:, None]
    q = [P, P + D * L * .3 + S * W * .5 + U * W * fold, P + D * L * .3 + U * L * c * .09, P + D * L * .3 - S * W * .5 + U * W * fold, P + D * L * .66 + S * W * .38 + U * (W * fold * .7 + L * c * .43), P + D * L * .66 + U * L * c * .43, P + D * L * .66 - S * W * .38 + U * (W * fold * .7 + L * c * .43), P + D * L * .98 + U * L * c * .96]
    f = np.array([[0, 1, 2, 2], [0, 2, 3, 3], [1, 4, 5, 2], [2, 5, 6, 3], [4, 7, 5, 5], [5, 7, 6, 6]]); return np.stack(q, 1).reshape(-1, 3), (f[None] + np.arange(n)[:, None, None] * 8).reshape(-1, 4)

def willow(name, H=8.0, seed=1, strands=620, floor=.4):
    """垂柳: leaning trunk, arching limbs, curtains of strands with individual leaves."""
    rng = np.random.default_rng(seed); b = Builder(name); bk, lf = mats.bark(), mats.willow_leaf(); limbs = []
    def grow(p, d, L, r, depth, bend):
        n = 14; P = [p]; 
        for i in range(n): d = unit(d + bend * (i / n) / n * 1.6 + rng.normal(0, .055, 3)); P.append(P[-1] + d * L / n)
        P = np.array(P); R = r * (1 - .62 * np.linspace(0, 1, n + 1) ** .9)
        if depth == 0: R[0] *= 1.75; R[1] *= 1.28; R[2] *= 1.08
        b.tube(P, R, bk, 14 if depth == 0 else 9 if depth == 1 else 6, .5, True, .055 if depth < 2 else 0, rng); limbs.append((P, R, depth)); return P, R
    T, R = grow(V(0, 0, -.35), V(rng.uniform(-.16, .16), rng.uniform(-.16, .16), 1), H * .42, H * .040, 0, V(.12, 0, .1)); k = 5
    for i in range(k):
        a = i * 2 * math.pi / k + rng.uniform(-.4, .4); j = int(rng.integers(9, 15)); q, r = grow(T[j], unit(V(math.cos(a), math.sin(a), rng.uniform(1.0, 1.7))), H * rng.uniform(.42, .58), R[j] * .72, 1, V(math.cos(a), math.sin(a), -.35))
        for _ in range(4):
            m = int(rng.integers(4, 14)); a2 = a + rng.normal(0, .8); q2, r2 = grow(q[m], unit(V(math.cos(a2), math.sin(a2), rng.uniform(.3, 1.1))), H * rng.uniform(.20, .34), r[m] * .6, 2, V(math.cos(a2), math.sin(a2), -1.1))
            for _ in range(2): m2 = int(rng.integers(5, 14)); a3 = a2 + rng.normal(0, .9); grow(q2[m2], unit(V(math.cos(a3), math.sin(a3), rng.uniform(.1, .7))), H * rng.uniform(.09, .17), r2[m2] * .6, 3, V(math.cos(a3), math.sin(a3), -1.6))
    fine = [l for l in limbs if l[2] >= 2]; LP, LD, LL, LW = [], [], [], []
    for s in range(strands):
        P, _, _ = fine[rng.integers(len(fine))]; i = int(rng.integers(3, len(P) - 1)); p = P[i] + (P[i + 1] - P[i]) * rng.uniform(); a = math.atan2(p[1] - T[-1][1], p[0] - T[-1][0]) + rng.normal(0, .7); o = V(math.cos(a), math.sin(a), 0); reach = rng.uniform(.15, .8); drop = min(rng.gamma(5, .62), max(p[2] - floor - abs(rng.normal(0, .8)), .5)); u = np.linspace(0, 1, 22); sway = rng.normal(0, .10, 2)
        q = p + o * (reach * (1 - np.exp(-3.2 * u)))[:, None] + V(0, 0, 1) * (.22 * reach * np.sin(np.minimum(u * 5, math.pi)) - drop * u ** 1.12)[:, None] + np.stack([sway[0] * u ** 2 + .025 * np.sin(u * 9 + s), sway[1] * u ** 2 + .025 * np.cos(u * 8 + s), 0 * u], 1); b.tube(q, .0042 * (1 - .7 * u) + .0008, lf, 3, .85, False)
        n = int(drop / .030); v = np.sort(rng.uniform(.03, 1, n)) * 21; i0 = np.minimum(v.astype(int), 20); f = (v - i0)[:, None]; bp = q[i0] * (1 - f) + q[i0 + 1] * f; dn = unit(q[i0 + 1] - q[i0]); aa = rng.uniform(0, 6.283, n); out = np.stack([np.cos(aa), np.sin(aa), 0 * aa], 1); LP.append(bp); LD.append(dn * .9 + out * rng.uniform(.25, .75, n)[:, None] - V(0, 0, .2)); LL.append(rng.uniform(.065, .125, n) * (1 - .35 * (v / 21))); LW.append(rng.uniform(.010, .016, n))
    P, D, L, W = map(np.concatenate, (LP, LD, LL, LW)); v, f = _leaves(P, D, rng.normal(0, 1, (len(P), 3)), L, W, rng); b.add(v, f, lf, np.repeat(np.clip(rng.normal(.5, .22, len(P)), 0, 1), 8), True)
    c = bpy.data.collections.new('_' + name); o = b.build(c); return o

def uvmesh(name, V_, F, UV, mat, tint):
    me = bpy.data.meshes.new(name); me.from_pydata(V_, [], F); me.materials.append(mat); l = me.uv_layers.new(name='UVMap'); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', UV[idx].astype('f4').ravel()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); a = me.attributes.new('tint', 'FLOAT', 'POINT'); a.data.foreach_set('value', np.full(len(V_), tint, 'f4')); return bpy.data.objects.new(name, me)

def lotus_leaf(seed, R=.38, cup=.4, stem=.7):
    """Round peltate leaf. cup>0 raises the rim, stem=0 floats."""
    rng = np.random.default_rng(seed); n, m = 60, 12; a = np.linspace(0, 2 * math.pi, n + 1); r = np.linspace(0, 1, m); A, Q = np.meshgrid(a, r); ph = rng.uniform(0, 6.28, 4); rim = 1 + .045 * np.sin(3 * A + ph[0]) + .03 * np.sin(7 * A + ph[1]); w = (.15 * np.sin(2 * A + ph[2]) + .10 * np.sin(5 * A + ph[3]) + .05 * np.sin(11 * A + ph[0])) * Q ** 3
    z = R * (cup * Q ** 1.9 * .8 + w * (1.0 if stem else .10) - (.10 if stem else 0) * np.exp(-(Q / .12) ** 2) + .012 * np.abs(np.sin(10 * A)) * Q); P = np.stack([np.cos(A) * Q * R * rim, np.sin(A) * Q * R * rim, z + stem], -1).reshape(-1, 3); i = np.arange(m * (n + 1)).reshape(m, n + 1); F = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4).tolist(); UV = np.stack([A / (2 * math.pi), Q], -1).reshape(-1, 2); t = rng.uniform(.1, .9)
    if stem:
        b = Builder('s'); u = np.linspace(0, 1, 9); k = rng.normal(0, .10, 2); b.tube(np.stack([k[0] * (1 - u) ** 2, k[1] * (1 - u) ** 2, stem * (u * 1.4 - .4) - .02], 1), .0085, None, 7); vs = np.concatenate(b.v); F += [[j + len(P) for j in f] for f in b.f]; P = np.concatenate([P, vs]); UV = np.concatenate([UV, np.full((len(vs), 2), .3)])
    return uvmesh(f'lotus_leaf_{seed}', P, F, UV, mats.lotus_leaf(), t)

def lotus_flower(seed, open_=1.0, stem=1.0, R=.13):
    rng = np.random.default_rng(seed); PV, PF, PU = [], [], []; n0 = 0; layers = [(5, .25, .95), (7, .62, 1.0), (8, .98, 1.05)]
    for li, (n, tilt, s) in enumerate(layers):
        for k in range(n):
            a = 2 * math.pi * k / n + li * .5 + rng.normal(0, .07); th = tilt * open_ + rng.normal(0, .05); u, v = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(0, 1, 10)); w = .30 * np.sin(math.pi * np.clip(v, 0, 1) ** .72) ** .85 * (1 - .15 * v); x = u * w; cur = th * (1.25 - .75 * v); y = np.sin(cur) * v + .02; z = np.cos(cur) * v - .20 * u ** 2 * w * -1.6; y = y - .32 * (u ** 2) * w * 1.0; L = R * s; X, Y, Z = x * L, y * L + .012, z * L; ca, sa = math.cos(a), math.sin(a); P = np.stack([X * ca - Y * sa, X * sa + Y * ca, Z + stem], -1).reshape(-1, 3); i = np.arange(70).reshape(10, 7) + n0; PF += np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4).tolist(); PV.append(P); PU.append(np.stack([u, v], -1).reshape(-1, 2)); n0 += 70
    o = uvmesh(f'lotus_flower_{seed}', np.concatenate(PV), PF, np.concatenate(PU), mats.lotus_petal(), .5); b = Builder('st'); u = np.linspace(0, 1, 8); b.tube(np.stack([.05 * (1 - u) ** 2, 0 * u, stem * (u * 1.4 - .4)], 1), .008, mats.lotus_leaf(), 7); b.lathe((0, 0, stem), [(.012, 0), (.030, .035), (.033, .045), (.0, .046)], mats.plain('pod', .55, .42, .06, .6), 14); q = b.build(bpy.data.collections.new('_lf')); q.parent = o; o['stem'] = q.name; return o

def lotus_bed(coll, pts, rng, dens_raised=.55):
    up = [lotus_leaf(i, rng.uniform(.27, .44), rng.uniform(.15, .8), rng.uniform(.35, .95)) for i in range(12)]; fl = [lotus_leaf(100 + i, rng.uniform(.20, .36), .05, 0) for i in range(6)]; bl = [lotus_flower(i, o, s) for i, (o, s) in enumerate(((1.0, 1.0), (.8, 1.1), (.35, .95), (.12, .9)))]
    for x, y in pts:
        if rng.uniform() < dens_raised: put(coll, up[rng.integers(12)], (x, y, 0), rng.uniform(0, 6.28), rng.uniform(.8, 1.2), rng.normal(0, .13, 2))
        else: put(coll, fl[rng.integers(6)], (x, y, .012), rng.uniform(0, 6.28), rng.uniform(.8, 1.2), rng.normal(0, .015, 2))
        if rng.uniform() < .055:
            f = bl[rng.integers(4)]; r, s, t = rng.uniform(0, 6.28), rng.uniform(.9, 1.25), rng.normal(0, .06, 2); put(coll, f, (x + .1, y, 0), r, s, t); put(coll, bpy.data.objects[f['stem']], (x + .1, y, 0), r, s, t)

def bamboo(name, seed, H=9.0, r=.026):
    """One culm with nodes, drooping twigs and separate leaves."""
    rng = np.random.default_rng(seed); b = Builder(name); cm, lf = mats.culm(), mats.bamboo_leaf(); n = 34; lean = rng.uniform(0, 6.283); k = np.linspace(0, 1, n * 4 + 1); arc = H * (.05 + .16 * rng.uniform(.6, 1.2)) * k ** 3.0; d = V(math.cos(lean), math.sin(lean), 0)
    P = d * arc[:, None] + V(0, 0, 1) * (H * (k - .055 * k ** 6))[:, None]; j = np.arange(n * 4 + 1) % 4; R = r * (1 - .86 * k ** 1.35) * np.where(j == 0, 1.16, np.where(j == 1, .985, 1.0)); b.tube(P, R, cm, 10, np.tile([.95, .55, .45, .5], n + 1)[:n * 4 + 1].repeat(10) if False else .5)
    LP, LD, LL, LW = [], [], [], []
    for i in range(9, n):
        p = P[i * 4]; t = i / n
        for s in range(2 if t < .85 else 3):
            a = i * 2.4 + s * 2.2 + rng.normal(0, .4); o = V(math.cos(a), math.sin(a), 0); L = (.35 + 1.15 * math.sin(math.pi * min(1, (t - .15) * 1.12))) * rng.uniform(.6, 1.1); u = np.linspace(0, 1, 8)[:, None]; q = p + o * L * u + V(0, 0, 1) * (L * (.75 * u - 1.05 * u ** 2.1)); b.tube(q, .0055 * (1 - .8 * u[:, 0]) * (1.3 - t * .6), cm, 5, .4, False)
            for m in range(2, 8):
                for w in range(rng.integers(3, 6)): aa = rng.uniform(0, 6.283); LP.append(q[m] + rng.normal(0, .03, 3)); LD.append(o * .55 + V(math.cos(aa), math.sin(aa), 0) * .75 - V(0, 0, rng.uniform(.25, 1.1))); LL.append(rng.uniform(.09, .17)); LW.append(rng.uniform(.013, .021))
    P, D, L, W = map(np.array, (LP, LD, LL, LW)); v, f = _leaves(P, D, rng.normal(0, .5, (len(P), 3)) + V(0, 0, 1), L, W, rng, .18, .5); b.add(v, f, lf, np.repeat(np.clip(rng.normal(.5, .22, len(P)), 0, 1), 8), True); return b.build(bpy.data.collections.new('_' + name))

def litter(name, seed, n=60, R=.5):
    """Fallen bamboo leaves lying flat, as a patch to instance."""
    rng = np.random.default_rng(seed); b = Builder(name); P = np.stack([rng.uniform(-R, R, n), rng.uniform(-R, R, n), rng.uniform(.004, .02, n)], 1); a = rng.uniform(0, 6.283, n); v, f = _leaves(P, np.stack([np.cos(a), np.sin(a), rng.uniform(-.03, .1, n)], 1), np.tile(V(0, 0, 1), (n, 1)), rng.uniform(.08, .15, n), rng.uniform(.011, .018, n), rng, .1, .3); b.add(v, f, mats.dry_leaf(), np.repeat(rng.uniform(0, 1, n), 8), True); return b.build(bpy.data.collections.new('_' + name))
