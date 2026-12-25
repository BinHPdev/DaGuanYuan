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

def willow(name, H=8.0, seed=1, strands=620, floor=.4, lush=False):
    """垂柳: leaning trunk, arching limbs, curtains of strands with individual leaves. lush: strands from the main boughs too, so the crown is covered."""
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
    fine = [l for l in limbs if l[2] >= 2] + [l for l in limbs if l[2] == 1] * (4 if lush else 0); LP, LD, LL, LW = [], [], [], []
    for s in range(strands):
        P, _, dep = fine[rng.integers(len(fine))]; i = int(rng.integers(3, len(P) - 1)); p = P[i] + (P[i + 1] - P[i]) * rng.uniform(); a = math.atan2(p[1] - T[-1][1], p[0] - T[-1][0]) + rng.normal(0, .7); o = V(math.cos(a), math.sin(a), 0); reach = rng.uniform(.15, .8); drop = min(rng.gamma(5, .62) * (.55 if dep == 1 else 1), max(p[2] - floor - abs(rng.normal(0, .8)), .5)); u = np.linspace(0, 1, 22); sway = rng.normal(0, .10, 2)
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

def bamboo(name, seed, H=9.0, r=.026, fat=1.0):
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
    P, D, L, W = map(np.array, (LP, LD, LL, LW)); L = L * fat ** .5; W = W * fat; v, f = _leaves(P, D, rng.normal(0, .5, (len(P), 3)) + V(0, 0, 1), L, W, rng, .18, .5); b.add(v, f, lf, np.repeat(np.clip(rng.normal(.5, .22, len(P)), 0, 1), 8), True); return b.build(bpy.data.collections.new('_' + name))

def litter(name, seed, n=60, R=.5):
    """Fallen bamboo leaves lying flat, as a patch to instance."""
    rng = np.random.default_rng(seed); b = Builder(name); P = np.stack([rng.uniform(-R, R, n), rng.uniform(-R, R, n), rng.uniform(.004, .02, n)], 1); a = rng.uniform(0, 6.283, n); v, f = _leaves(P, np.stack([np.cos(a), np.sin(a), rng.uniform(-.03, .1, n)], 1), np.tile(V(0, 0, 1), (n, 1)), rng.uniform(.08, .15, n), rng.uniform(.011, .018, n), rng, .1, .3); b.add(v, f, mats.dry_leaf(), np.repeat(rng.uniform(0, 1, n), 8), True); return b.build(bpy.data.collections.new('_' + name))

def _grow(b, m, rng, p, d, L, r, bend, seg=8, n=12, jit=.06, taper=.62, flare=False):
    P = [p]
    for i in range(n): d = unit(d + bend * (i / n) / n * 1.6 + rng.normal(0, jit, 3)); P.append(P[-1] + d * L / n)
    P = np.array(P); R = r * (1 - taper * np.linspace(0, 1, n + 1) ** .9)
    if flare: R[0] *= 1.7; R[1] *= 1.2
    b.tube(P, R, m, seg, .5, True, .05 if seg > 7 else 0, rng); return P, R

def haitang(name, seed, H=6.6, twigs=9, flower=None, per=78, leafy=.22, rise=1.0, droop=1.0):
    """西府海棠：「其勢若傘，絲垂翠縷，葩吐丹砂」— spreading crown, drooping twigs, clusters from red bud to pale open flower."""
    rng = np.random.default_rng(seed); b = Builder(name); bk = mats.bark(); T, R = _grow(b, bk, rng, V(0, 0, -.3), V(.08, .03, 1), H * .27, H * .030, V(.3, .1, 0), 14, flare=True); tw = []
    for i in range(7):
        a = i * 2 * math.pi / 7 + rng.uniform(-.3, .3); o = V(math.cos(a), math.sin(a), 0); q, r = _grow(b, bk, rng, T[int(rng.integers(8, 13))], unit(o + V(0, 0, rng.uniform(.75, 1.25) * rise)), H * rng.uniform(.44, .54), H * .015, o * .9 - V(0, 0, .75 * droop), 9)
        for _ in range(11):
            j = int(rng.integers(2, 13)); a2 = a + rng.normal(0, .95); o2 = V(math.cos(a2), math.sin(a2), 0); q2, r2 = _grow(b, bk, rng, q[j], unit(o2 + V(0, 0, rng.uniform(.3, 1.5))), H * rng.uniform(.17, .30), r[j] * .55, o2 * .6 - V(0, 0, .9 * droop), 6)
            for _ in range(twigs): j2 = int(rng.integers(3, 13)); a3 = a2 + rng.normal(0, 1.1); o3 = V(math.cos(a3), math.sin(a3), 0); q3, _ = _grow(b, bk, rng, q2[j2], unit(o3 + V(0, 0, rng.uniform(-.1, .9))), H * rng.uniform(.07, .15), .006, o3 * .2 - V(0, 0, 2.6 * droop), 4, 8); tw.append(q3)
    tw = np.array(tw); N = len(tw); k = per; i = np.repeat(np.arange(N), k); f = rng.uniform(1.5, 7.95, N * k); i0 = f.astype(int); w = (f - i0)[:, None]; C = tw[i, i0] * (1 - w) + tw[i, i0 + 1] * w; C = C + rng.normal(0, .035, C.shape) - V(0, 0, 1) * rng.uniform(.01, .07, len(C))[:, None]; keep = rng.uniform(size=len(C)) < np.repeat(rng.uniform(.45, 1, N), k); C = C[keep]; n = len(C)
    ax = unit(rng.normal(0, .8, (n, 3)) + V(0, 0, -.25)); u = unit(np.cross(ax, rng.normal(0, 1, (n, 3)))); v = np.cross(ax, u); age = np.clip(rng.beta(1.6, 1.8, n), 0, 1); op = .25 + 1.05 * age; S = rng.uniform(.021, .030, n) * (.55 + .45 * age); VV, tt = [], []
    for j in range(5):
        a = 2 * math.pi * j / 5; D = np.cos(a) * u + np.sin(a) * v; E = -np.sin(a) * u + np.cos(a) * v; d = D * np.sin(op)[:, None] + ax * np.cos(op)[:, None]; s = S[:, None]; VV.append(np.stack([C, C + d * s * .62 + E * s * .46 + ax * s * .10, C + d * s, C + d * s * .62 - E * s * .46 + ax * s * .10], 1)); tt.append(np.repeat(1 - age, 4))
    P = np.concatenate(VV).reshape(-1, 3); b.add(P, np.arange(len(P)).reshape(-1, 4), flower or mats.haitang(), np.concatenate(tt), True)
    m = int(n * leafy); q = C[rng.integers(0, n, m)] + rng.normal(0, .045, (m, 3)); v_, f_ = _leaves(q, rng.normal(0, 1, (m, 3)) - V(0, 0, .5), rng.normal(0, .5, (m, 3)) + V(0, 0, 1), rng.uniform(.045, .08, m), rng.uniform(.022, .036, m), rng, .15, .6); b.add(v_, f_, mats.tree_leaf(), np.repeat(rng.uniform(.4, 1, m), 8), True); return b.build(bpy.data.collections.new('_' + name))

def banana(name, seed, H=2.3):
    """芭蕉: sheathed stem, arching paddle leaves torn along the side veins."""
    rng = np.random.default_rng(seed); b = Builder('s'); P_, F_, U_ = [], [], []; n0 = 0; z = np.linspace(-.15, H * .62, 12); b.tube(np.stack([.05 * np.sin(z), 0 * z, z], 1), np.linspace(.115, .062, 12) * (1 + .05 * np.sin(z * 9)), None, 14); top = V(.05 * math.sin(H * .62), 0, H * .62)
    for li in range(10):
        a = li * 2.4 + rng.normal(0, .25); age = li / 9; L = H * rng.uniform(.72, .95) * (1 - .30 * (age > .85)); el = 1.42 - 1.05 * (1 - age) ** 1.1 + rng.normal(0, .06); o = V(math.cos(a), math.sin(a), 0); S = V(-math.sin(a), math.cos(a), 0); t = np.linspace(0, 1, 49); th = el - (1.0 + .9 * (1 - age)) * t ** 1.6; dl = L * 1.22 / 48; M = top - V(0, 0, .25 * (1 - age)) + np.cumsum((o[None] * np.cos(th)[:, None] + V(0, 0, 1) * np.sin(th)[:, None]) * dl, 0); T = o[None] * np.cos(th)[:, None] + V(0, 0, 1) * np.sin(th)[:, None]; N = np.cross(T, S); N = np.where(N[:, 2:] < 0, -N, N); b.tube(M[::3], np.linspace(.026, .006, 17), None, 7)
        s0 = 9; wd = .29 * H / 2.3 * np.sin(np.pi * np.clip((t - .17) / .83, 0, 1) ** .62) ** .55
        for sg in (-1, 1):
            c = np.unique(np.concatenate([[s0, 48], rng.choice(np.arange(13, 46), int(rng.integers(3, 9)), False)]))
            for g0, g1 in zip(c[:-1], c[1:]):
                r = np.arange(g0, g1 + 1); x = np.linspace(0, 1, 7); fo = rng.uniform(-.15, .45) if g1 - g0 < 9 else .28; cur = rng.uniform(.4, 1.5) * (1.5 - age); ph = fo - cur * x ** 1.5; dx = np.concatenate([[0], np.diff(x)]); cx, cz = np.cumsum(np.cos(ph) * dx), np.cumsum(np.sin(ph) * dx); sh = np.where((r == g1) & (g1 < 48), .012, 0) / dl
                Q = (M[r] - T[r] * (sh * dl)[:, None])[:, None] + S[None, None] * (sg * wd[r][:, None] * cx[None])[..., None] + N[r][:, None] * (wd[r][:, None] * cz[None] + .010 * np.sin(r * 1.9)[:, None] * x[None])[..., None] + T[r][:, None] * (.07 * x[None] ** 1.3)[..., None]; h, w = Q.shape[:2]; i = np.arange(h * w).reshape(h, w) + n0; P_.append(Q.reshape(-1, 3)); U_.append(np.stack(np.broadcast_arrays(t[r][:, None], x[None]), -1).reshape(-1, 2)); F_ += np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)[:, ::sg].tolist(); n0 += h * w
    vs = np.concatenate(b.v); F_ += [[j + n0 for j in f] for f in b.f]; return uvmesh(name, np.concatenate(P_ + [vs]), F_, np.concatenate(U_ + [np.full((len(vs), 2), .03)]), mats.banana_leaf(), .5)

def reeds(name, seed, n=34, H=2.3, R=.55):
    """芦苇 clump: stalks, long arching blades, feathery plumes."""
    rng = np.random.default_rng(seed); b = Builder(name); lf = mats.reed_leaf(); LP, LD, LL, LW = [], [], [], []
    for _ in range(n):
        p = V(rng.normal(0, R * .5), rng.normal(0, R * .5), -.5); h = H * rng.uniform(.7, 1.1) + .5; a = rng.uniform(0, 6.283); o = V(math.cos(a), math.sin(a), 0); k = np.linspace(0, 1, 12); q = p + V(0, 0, 1) * (h * k)[:, None] + o * (h * .13 * rng.uniform(.3, 1.4) * k ** 2.4)[:, None]; tn = rng.uniform(0, 1); b.tube(q, .0055 * (1 - .6 * k), lf, 5, tn, False)
        for j in range(4, 11):
            aa = rng.uniform(0, 6.283); d = V(math.cos(aa), math.sin(aa), 0); L = rng.uniform(.35, .65); u = np.linspace(0, 1, 9); c = q[j] + d * (L * u * .8)[:, None] + V(0, 0, 1) * (L * (.85 * u - 1.0 * u ** 2.3))[:, None]; s = V(-d[1], d[0], 0); w = .013 * np.sin(np.pi * np.clip(u * .93 + .07, 0, 1)) ** .7; b.grid(np.stack([c - s * w[:, None], c + s * w[:, None]], 0), lf, np.clip(tn + rng.normal(0, .15), 0, 1))
        if rng.uniform() < .62: m = 130; t = rng.uniform(0, 1, m); LP.append(q[-1] + o * (t * .10)[:, None] + V(0, 0, 1) * (t * .27 - .05)[:, None]); aa = rng.uniform(0, 6.283, m); LD.append(np.stack([np.cos(aa), np.sin(aa), rng.uniform(.3, 1.6, m)], 1) + o * 1.1); LL.append(rng.uniform(.05, .12, m) * (1.15 - t)); LW.append(np.full(m, .0035))
    P, D, L, W = map(np.concatenate, (LP, LD, LL, LW)); v, f = _leaves(P, D, rng.normal(0, 1, (len(P), 3)), L, W, rng); b.add(v, f, mats.plume(), np.repeat(rng.uniform(0, 1, len(P)), 8), True); return b.build(bpy.data.collections.new('_' + name))

def crane(coll, loc, rot=0.0, pose='preen', s=1.0):
    """仙鹤，preening or alert."""
    b = Builder('仙鹤'); w, k, rd = mats.plume_white(), mats.plain('crane_black', .012, .012, .014, .5), mats.plain('crane_red', .45, .02, .015, .6); u = np.linspace(0, 1, 13); body = np.stack([-.34 + .66 * u, 0 * u, .80 + .10 * u + .03 * np.sin(u * 3.1)], 1); b.tube(body, .118 * np.sin(np.pi * np.clip(u * .90 + .07, 0, 1)) ** .75, w, 16)
    for sg in (-1, 1):
        for r in range(5):
            for c_ in range(7): x = .20 - c_ * .075 - r * .012; h = .905 - r * .030 + .03 * math.sin((x + .34) * 4); y = sg * (.045 + .078 * math.sin(min(1.45, .35 + r * .27))); b.tube([(x, y, h), (x - .05, y + sg * .008, h - .008), (x - .115, y + sg * .004, h - .022)], [.012, .020, .003], w, 6)
    for i in range(16): a = (i - 7.5) / 7.5; b.tube([(-.10, a * .09, .90 - abs(a) * .05), (-.32, a * .105, .86 - abs(a) * .07), (-.52 - .05 * math.cos(a * 2), a * .07, .66 - abs(a) * .05)], [.012, .022, .004], k, 6)
    for sg in (-1, 1): b.tube([(-.02, sg * .05, .74), (.00, sg * .06, .55), (-.035, sg * .06, .40), (0, sg * .06, .02)], [.026, .013, .015, .009], k, 8); [b.tube([(0, sg * .06, .02), (.10 * math.cos(q), sg * .06 + .10 * math.sin(q), .005)], [.009, .004], k, 5) for q in (-.5, 0, .5, 3.1)]
    N = [(.28, 0, .90), (.42, 0, 1.02), (.45, 0, 1.18), (.38, 0, 1.32), (.38, 0, 1.44), (.45, 0, 1.51)] if pose == 'alert' else [(.28, 0, .90), (.43, .02, 1.00), (.47, .06, 1.15), (.38, .12, 1.27), (.24, .17, 1.24), (.13, .17, 1.12)]
    t = np.linspace(0, 5, 26); N = np.stack([np.interp(t, range(6), [p[i] for p in N]) for i in range(3)], 1); N[1:-1] = (N[:-2] + N[1:-1] * 2 + N[2:]) / 4; r = np.interp(t, [0, .6, 2, 4.4, 4.8, 5], [.075, .048, .030, .026, .036, .022]); b.tube(N[:9], r[:9], w, 12); b.tube(N[8:23], r[8:23], k, 12); b.tube(N[22:], r[22:], w, 12); d = unit(N[-1] - N[-4]); b.tube([N[-1], N[-1] + d * .07, N[-1] + d * .17], [.016, .010, .002], mats.plain('beak', .20, .19, .13, .5), 8); b.lathe(N[-2] + V(0, 0, .022), [(.022, 0), (.018, .010), (.004, .014)], rd, 10); o = b.build(coll, loc, rot); o.scale = (s, s, s); return o

_pale = {}
def pale_rocks(srcs, moss=.8, white=.6):
    out = []
    for o in srcs:
        if (o.name, moss) not in _pale:
            d = o.data.copy(); d.name = '%s_%03d' % (o.data.name, moss * 100)
            for i, m in enumerate(d.materials):
                if m: d.materials[i] = _pale.setdefault((m.name, moss, white), None) or _pale.__setitem__((m.name, moss, white), mats.pale(m, moss, white)) or _pale[(m.name, moss, white)]
            _pale[(o.name, moss)] = bpy.data.objects.new('白石_' + o.name, d)
        out.append(_pale[(o.name, moss)])
    return out

def rock_at(coll, src, centre, rot, s):
    """Place a rock by the centre of its bounding box, so tilted pieces stay where they are put."""
    from mathutils import Euler, Vector
    bb = np.array([v[:] for v in src.bound_box]); c = Vector((bb.min(0) + bb.max(0)) / 2); R = Euler(rot).to_matrix(); o = bpy.data.objects.new(src.name, src.data); o.rotation_euler = rot; o.scale = (s, s, s); o.location = Vector(centre) - R @ (c * s); coll.objects.link(o); return o

def cabbage(name, seed, R=.20):
    rng = np.random.default_rng(seed); b = Builder(name)
    for li in range(15):
        a = li * 2.4 + rng.normal(0, .15); k = li / 14; L = R * (1.15 - .55 * k); el0 = .25 + 1.0 * k; u, v = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(0, 1, 7)); w = L * .62 * np.sin(np.pi * (v * .84 + .10)) ** .7; th = el0 + (.5 * k - .35) * v * 1.4; y = np.cos(th) * v * L; z = np.sin(th) * v * L + .22 * w * u ** 2 * 1.4 + .012 * np.sin(u * 7 + li) * v; x = u * w; b.grid(np.stack([x * -math.sin(a) + y * math.cos(a), x * math.cos(a) + y * math.sin(a), z + .015], -1), mats.cabbage(), np.clip(.25 + .6 * k + rng.normal(0, .08), 0, 1))
    return b.build(bpy.data.collections.new('_' + name))

def rape(name, seed, H=.95):
    """菜花: leafy stems topped with yellow racemes."""
    rng = np.random.default_rng(seed); b = Builder(name); LP, LD, FP = [], [], []
    for _ in range(7):
        a = rng.uniform(0, 6.283); o = V(math.cos(a), math.sin(a), 0); h = H * rng.uniform(.7, 1.1); u = np.linspace(0, 1, 7); p = V(*rng.normal(0, .05, 2), 0); q = p + V(0, 0, 1) * (h * u)[:, None] + o * (.16 * u ** 1.6)[:, None]; b.tube(q, .006 * (1 - .5 * u), mats.cabbage(), 5, .5, False)
        for j in range(1, 5): aa = rng.uniform(0, 6.283); LP += [q[j]] * 2; LD += [V(math.cos(aa), math.sin(aa), .5), V(-math.cos(aa), -math.sin(aa), .3)]
        m = 34; t = rng.uniform(0, 1, m); aa = rng.uniform(0, 6.283, m); r = .045 * (1.1 - t); FP.append(q[-1] + V(0, 0, 1) * (t * .16 - .08)[:, None] + np.stack([np.cos(aa) * r, np.sin(aa) * r, 0 * r], 1))
    P, D = np.array(LP), np.array(LD); v, f = _leaves(P, D, np.tile(V(0, 0, 1), (len(P), 1)), rng.uniform(.12, .24, len(P)), rng.uniform(.04, .07, len(P)), rng, .15, .3); b.add(v, f, mats.cabbage(), np.repeat(rng.uniform(0, .7, len(P)), 8), True)
    C = np.concatenate(FP); n = len(C); ax = unit(rng.normal(0, .6, (n, 3)) + V(0, 0, .6)); u = unit(np.cross(ax, rng.normal(0, 1, (n, 3)))); w = np.cross(ax, u); Q = np.stack([C + u * .013, C + w * .013, C - u * .013, C - w * .013], 1).reshape(-1, 3); Q2 = np.stack([C + (u + w) * .006, C + (w - u) * .006, C - (u + w) * .006, C + (u - w) * .006], 1); b.add(Q, np.arange(4 * n).reshape(-1, 4), mats.rape_flower(), np.repeat(rng.uniform(0, 1, n), 4)); return b.build(bpy.data.collections.new('_' + name))

def tuft(name, seed, n=26, H=.32, R=.035, w=.006, mat=None):
    """韭 / 稻秧: a tuft of narrow arching blades."""
    rng = np.random.default_rng(seed); a = rng.uniform(0, 6.283, n); o = np.stack([np.cos(a), np.sin(a), 0 * a], 1); b = Builder(name); v, f = _leaves(o * R * rng.uniform(0, 1, n)[:, None], o * rng.uniform(.08, .5, n)[:, None] + V(0, 0, 1), o, H * rng.uniform(.7, 1.1, n), np.full(n, w * 1.6), rng, .15, .3); b.add(v, f, mat or mats.cabbage(), np.repeat(rng.uniform(0, .8, n), 8), True); return b.build(bpy.data.collections.new('_' + name))

def sedge(name, seed, n=70, H=.26):
    """書帶草: a dense dark cushion of narrow blades that bend over to the ground, the usual edging of a garden road."""
    rng = np.random.default_rng(seed); b = Builder(name); a = rng.uniform(0, 6.283, n); o = np.stack([np.cos(a), np.sin(a), 0 * a], 1); s = np.stack([-o[:, 1], o[:, 0], 0 * a], 1); L = H * rng.uniform(.75, 1.25, n); w = rng.uniform(.0035, .0055, n); q = rng.uniform(.35, 1.15, n); R = .05 * rng.uniform(0, 1, n)[:, None] * o; P = []
    for t, k in ((0, .7), (.35, 1), (.68, .8), (1., .06)): c = R + o * (L * q * t ** 1.4)[:, None] + V(0, 0, 1) * (L * (t - .62 * q * t ** 2.4))[:, None] - V(0, 0, .01); P += [c - s * (w * k)[:, None], c + s * (w * k)[:, None]]
    v = np.stack(P, 1).reshape(-1, 3); i = np.arange(n)[:, None] * 8; f = np.concatenate([i + np.array(q) for q in ([0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6])]); b.add(v, f, mats.sedge(), np.repeat(rng.uniform(0, 1, n), 8), True); return b.build(bpy.data.collections.new('_' + name))

def bush(name, seed, R=.55, H=.8, flower=None, blooms=60, leaves=2600, size=.045):
    """A garden shrub kept in shape by the shears: a leafy dome, in flower if a petal material is given (杜鵑、牡丹、黃楊)."""
    rng = np.random.default_rng(seed); b = Builder(name)
    for _ in range(7): a, q = rng.uniform(0, 6.283), rng.uniform(.2, .6); b.tube([(0, 0, -.05), (R * q * .4 * math.cos(a), R * q * .4 * math.sin(a), H * .35), (R * q * math.cos(a), R * q * math.sin(a), H * .7)], [.014, .010, .005], mats.bark(), 5)
    L = [(V(0, 0, H * .52), V(R, R, H * .50))] + [(V(R * .5 * math.cos(a), R * .5 * math.sin(a), H * rng.uniform(.4, .62)), V(R * .58, R * .58, H * .36)) for a in rng.uniform(0, 6.283, 5)]; n = leaves; k = rng.integers(0, len(L), n); u = unit(rng.normal(0, 1, (n, 3))); u[:, 2] = np.where(u[:, 2] < -.45, -u[:, 2], u[:, 2]); c, r = (np.stack([L[i][j] for i in k]) for j in (0, 1)); p = c + u * r * rng.uniform(.80, 1.02, n)[:, None]; m = p[:, 2] > .04; p, u = p[m], u[m]; n = len(p)
    d = unit(u * .55 + rng.normal(0, .6, (n, 3)) + V(0, 0, .25)); v, f = _leaves(p, d, u, size * rng.uniform(.7, 1.3, n), size * .52 * rng.uniform(.8, 1.2, n), rng, .2, .5); b.add(v, f, mats.tree_leaf(), np.repeat(np.clip(.25 + .5 * (p[:, 2] / H) + rng.normal(0, .15, n), 0, 1), 8), True)
    if flower:
        i = rng.choice(np.flatnonzero(u[:, 2] > -.1), blooms, False)
        for c, g in zip(p[i], u[i]):   # each bloom two rings of petals
            e = unit(np.cross(g, V(.3, .5, .8))); h = np.cross(g, e); c = c + g * .015
            for ring, (m, tilt, l) in enumerate(((6, .55, .036), (5, 1.1, .026))): t = np.arange(m) * 6.283 / m + ring * .5; o = np.cos(t)[:, None] * e + np.sin(t)[:, None] * h; v, f = _leaves(np.repeat(c[None], m, 0), o + g * tilt, np.repeat(g[None], m, 0), np.full(m, l * size / .045 * 1.25), np.full(m, l * size / .045 * 1.0), rng, .1, .1); b.add(v, f, flower, np.repeat(rng.uniform(0, 1, m), 8), True)
    return b.build(bpy.data.collections.new('_' + name))

def goose(coll, loc, rot=0.0, s=1.0, swim=False):
    b = Builder('鹅'); w, o = mats.plume_white(), mats.plain('goose_orange', .62, .22, .03, .5); u = np.linspace(0, 1, 13); z0 = .10 if swim else .30; b.tube(np.stack([-.30 + .52 * u, 0 * u, z0 + .06 - .03 * np.sin(u * 3.1) + .07 * (1 - u) ** 4], 1), .125 * np.sin(np.pi * np.clip(u * .88 + .08, 0, 1)) ** .7, w, 16)
    for sg in (-1, 1):
        for r in range(4):
            for c in range(5): x = .10 - c * .07; b.tube([(x, sg * (.07 + r * .014), z0 + .14 - r * .035), (x - .05, sg * (.082 + r * .014), z0 + .135 - r * .035), (x - .12, sg * (.075 + r * .01), z0 + .13 - r * .035)], [.012, .021, .003], w, 6)
        if not swim: b.tube([(0, sg * .05, z0), (.0, sg * .055, .02), (.07, sg * .06, .008)], [.014, .011, .012], o, 6)
    t = np.linspace(0, 1, 10); N = np.stack([.18 + .10 * np.sin(t * 3.0), 0 * t, z0 + .08 + .40 * t], 1); b.tube(N, np.interp(t, [0, .3, .85, 1], [.07, .036, .030, .034]), w, 12); h = N[-1]; b.tube([h - V(.02, 0, 0), h + V(.03, 0, .01), h + V(.07, 0, 0)], [.032, .040, .024], w, 10); b.tube([h + V(.06, 0, 0), h + V(.10, 0, -.005), h + V(.145, 0, -.012)], [.024, .018, .008], o, 8); ob = b.build(coll, loc, rot); ob.scale = (s, s, s); return ob

def pine(name, seed, H=8.0, lean=.25, thick=.0022):
    """古松: crooked trunk, level boughs, cloud pads of real needles."""
    rng = np.random.default_rng(seed); b = Builder(name); bk = mats.bark(); T, R = _grow(b, bk, rng, V(0, 0, -.3), V(lean, rng.uniform(-.1, .1), 1), H, H * .034, V(-lean * 1.6, .2, .1), 14, 18, .13, .75, True); tips, dirs = [], []
    for i in range(15):
        j = int(6 + 12 * (i / 14) ** .9); a = i * 2.4 + rng.normal(0, .3); o = V(math.cos(a), math.sin(a), 0); L = H * rng.uniform(.26, .42) * (1.15 - .75 * i / 14); q, r = _grow(b, bk, rng, T[min(j, 18)], unit(o + V(0, 0, rng.uniform(-.05, .3))), L, R[min(j, 18)] * .55, o * .4 + V(0, 0, .25), 8, 12, .12)
        for k in range(11):
            m = int(rng.integers(4, 13)); a2 = a + rng.normal(0, 1.0); o2 = V(math.cos(a2), math.sin(a2), 0); q2, _ = _grow(b, bk, rng, q[m], unit(o2 + V(0, 0, rng.uniform(.1, .6))), L * rng.uniform(.18, .38), r[m] * .5, V(0, 0, .5), 5, 7); n = 26; u = rng.uniform(1.5, 6.95, n); i0 = u.astype(int); w = (u - i0)[:, None]; p = q2[i0] * (1 - w) + q2[i0 + 1] * w + np.stack([rng.normal(0, .13, n), rng.normal(0, .13, n), rng.uniform(0, .07, n)], 1); tips.append(p); dirs.append(unit(np.stack([rng.normal(0, .5, n), rng.normal(0, .5, n), np.full(n, .9)], 1)))
    P, D = np.concatenate(tips), np.concatenate(dirs); k = 30; p = np.repeat(P, k, 0); d = unit(np.repeat(D, k, 0) * .55 + rng.normal(0, .55, (len(p), 3))); s = unit(np.cross(d, rng.normal(0, 1, (len(p), 3)))) * thick; L = rng.uniform(.07, .12, len(p))[:, None]; Q = np.stack([p - s, p + s, p + d * L], 1).reshape(-1, 3); b.add(Q, np.arange(len(Q)).reshape(-1, 3), mats.needle(), np.repeat(np.repeat(rng.uniform(0, 1, len(P)), k), 3)); return b.build(bpy.data.collections.new('_' + name))
