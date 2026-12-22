"""Timber frame, stonework and lattice parts shared by every building."""
import math, os
import numpy as np
from .core import V, unit, ASSETS, Builder
from . import mats

def column(b, x, y, z0, z1, r=.16, kind='red', base='white'):
    b.lathe((x, y, z0), [(r * 1.9, 0), (r * 1.9, .05), (r * 1.75, .06), (r * 1.62, .12), (r * 1.3, .165), (r * 1.18, .18)], mats.stone(base), 24)
    z = np.linspace(z0 + .17, z1, 9); k = np.linspace(0, 1, 9); b.tube(np.stack([np.full(9, x), np.full(9, y), z], 1), r * (1 - .09 * k ** 1.6), mats.lacquer(kind), 24)

def painted(b, a, c, w, h):
    """Beam with the painted scheme UV-mapped on its long faces."""
    a, c = V(*a), V(*c); d = unit(c - a); L = np.linalg.norm(c - a); s = np.cross(V(0, 0, 1), d); u = V(0, 0, 1); b.beam(a, c, w, h, mats.lacquer('green'), bevel=.015)
    for sg in (1, -1): b.uvq = getattr(b, 'uvq', []) + [(np.array([a + s * sg * (w / 2 + .003) + u * y * (h / 2 - .012) + d * x for x, y in ((.02, -1), (L - .02, -1), (L - .02, 1), (.02, 1))])[::sg], [(0, 0), (1, 0), (1, 1), (0, 1)][::sg])]

def flush_painted(b, coll, loc=(0, 0, 0), rot=0):
    import bpy
    q = getattr(b, 'uvq', [])
    if not q: return
    me = bpy.data.meshes.new(b.name + '_paint'); me.from_pydata(np.concatenate([p for p, _ in q]), [], [list(range(i * 4, i * 4 + 4)) for i in range(len(q))]); uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.array([k for _, u in q for k in u], 'f4').ravel()); me.materials.append(mats.caihua()); o = bpy.data.objects.new(me.name, me); o.location = loc; o.rotation_euler[2] = rot; coll.objects.link(o)

def dougong(b, p, d, tiers=2, s=1.0):
    """斗拱 set at p facing outward d."""
    d = unit(V(*d, 0)); w = V(-d[1], d[0], 0); R = np.stack([w, d, V(0, 0, 1)], 1); g, bl = mats.lacquer('green'), mats.lacquer('green'); p = V(*p); bx = lambda x, y, z, a, c, h, m=g: b.box(p + (w * x + d * y + V(0, 0, z)) * s, (a * s, c * s, h * s), m, R, bevel=.008)
    bx(0, 0, .05, .20, .20, .10); z = .12
    for t in range(tiers):
        L = .42 + .10 * t
        for k in range(t + 1): 
            y = k * .15; bx(0, y, z + .035, L, .07, .09)
            for sx in (-1, 1): bx(sx * (L / 2 - .05), y, z + .105, .10, .10, .055)
        bx(0, .07 * (t + 1), z + .035, .07, .30 + .30 * t, .085); bx(0, .15 * (t + 1), z + .105, .10, .10, .055); z += .135
    return z * s

def lattice(b, a, c, z0, z1, kind='green', cell=.16, th=.026, frame=.05):
    """步步锦-like openwork between two posts."""
    a, c = V(*a, 0), V(*c, 0); d = unit(c - a); L = np.linalg.norm(c - a); m = mats.lacquer(kind); at = lambda x, z: a + d * x + V(0, 0, z); H = z1 - z0
    for z in (z0 + frame / 2, z1 - frame / 2): b.beam(at(0, z), at(L, z), frame, frame, m)
    for x in (frame / 2, L - frame / 2): b.beam(at(x, z0), at(x, z1), frame, frame, m, up=d)
    n = max(2, round(L / cell)); rows = max(1, round(H / cell)); 
    for r in range(1, rows): b.beam(at(0, z0 + H * r / rows), at(L, z0 + H * r / rows), th, th, m)
    for r in range(rows):
        for i in range(n + 1):
            if (i + r) % 2: x = L * i / n; b.beam(at(x, z0 + H * r / rows), at(x, z0 + H * (r + 1) / rows), th, th, m, up=d)

def balustrade(b, path, bay=1.55, h=.98, rng=None, ends=True):
    """汉白玉栏板望柱 along a polyline that may climb."""
    m = mats.stone('white'); path = [V(*p) for p in path]
    def post(p):
        t = rng.uniform(.2, .8); b.box(p + V(0, 0, (h + .06) / 2), (.20, .20, h + .06), m, tint=t, bevel=.014); q = p + V(0, 0, h + .06)
        b.lathe(q, [(.085, 0), (.065, .025), (.10, .055), (.085, .085), (.075, .10), (.105, .16), (.112, .22), (.095, .28), (.055, .325), (.012, .345)], m, 20, t)
    for i in range(len(path) - 1):
        p, q = path[i], path[i + 1]; L = np.linalg.norm((q - p)[:2]); n = max(1, round(L / bay))
        for j in range(n):
            a, c = p + (q - p) * j / n, p + (q - p) * (j + 1) / n; d = unit(c - a); t = rng.uniform(.2, .8); lo = lambda u, z: a + (c - a) * u + V(0, 0, z)
            if j or i == 0: post(a)
            g = .1 / max(np.linalg.norm(c - a), .1); A, C = g, 1 - g
            b.beam(lo(A, .05), lo(C, .05), .25, .10, m, tint=t, bevel=.01); b.beam(lo(A, .33), lo(C, .33), .10, .46, m, tint=t, bevel=.008); b.beam(lo(A + .06, .33), lo(C - .06, .33), .135, .30, m, tint=t, bevel=.012)
            pts = np.linspace(A, C, 5); b.tube([lo(u, .80) for u in pts], .062, m, 14, t); b.beam(lo(A, .585), lo(C, .585), .12, .05, m, tint=t)
            for u in (A + .02, .5, C - .02): b.lathe(lo(u, .60), [(.05, 0), (.066, .04), (.040, .075), (.058, .11), (.066, .15)], m, 12, t)
        post(q)

def stairs(b, x0, x1, y0, dy, z0, z1, n, m, sign=1, cheek=.32):
    """n steps from (y0, z0) at the bottom, climbing toward +dy*sign to z1."""
    r = (z1 - z0) / n; rng = np.random.default_rng(int(abs(y0) * 100))
    for i in range(n):
        y = y0 + sign * dy * (i + .5); x = x0
        while x < x1 - .05:
            w = min(rng.uniform(1.0, 1.6), x1 - x); w = x1 - x if x1 - x - w < .5 else w; b.box((x + w / 2, y, z0 + r * (i + 1) - (r * 1.6) / 2), (w - .008, dy * 1.12, r * 1.6), m, tint=rng.uniform(.1, .9), bevel=.014); x += w
        b.box(((x0 + x1) / 2, y, (z0 - .6 + z0 + r * i) / 2), (x1 - x0 - .02, dy, max(r * i + .6, .1)), m)
    if cheek:
        for x in (x0 - cheek / 2, x1 + cheek / 2):
            a, c = V(x, y0 - sign * .15, z0 + .10), V(x, y0 + sign * dy * n, z1 + .06); b.beam(a, c, cheek, .22, m, bevel=.02)
            y_ = np.array([y0, y0 + sign * dy * n]); b.add([(x + s * (cheek / 2 - .01), yy, zz) for s in (-1, 1) for yy, zz in ((y_[0], z0 - .5), (y_[1], z0 - .5), (y_[1], z1), (y_[0], z0 + .1))], [[0, 1, 2, 3], [7, 6, 5, 4]], m)

def archbody(b, half, y0, y1, top, arches, m, bottom=-1.6, spring=-.35):
    """Bridge body across x with arches [(yc, r, rise)] cut through; ring stones and intrados included."""
    ys = np.unique(np.concatenate([np.linspace(y0, y1, 40)] + [yc + r * np.cos(np.linspace(0, math.pi, 33)) for yc, r, _ in arches] + [np.array([yc - r - 1e-4, yc + r + 1e-4]) for yc, r, _ in arches])); ys = ys[(ys >= y0) & (ys <= y1)]; lo = np.full(len(ys), bottom)
    for yc, r, h in arches:
        k = np.abs(ys - yc) <= r + 1e-9; lo[k] = spring + h * np.sqrt(np.clip(1 - ((ys[k] - yc) / r) ** 2, 0, 1))
    hi = np.interp(ys, *top) if isinstance(top, tuple) else np.full(len(ys), top)
    P = lambda x: (np.stack([np.full(len(ys), x), ys, lo], 1), np.stack([np.full(len(ys), x), ys, hi], 1))
    for x, fl in ((-half, True), (half, False)): l, h_ = P(x); b.grid(np.stack([l, h_], 0), m, .5, False, fl)
    (l0, h0), (l1, h1) = P(-half), P(half); b.grid(np.stack([l0, l1], 0), m, .5, False); b.grid(np.stack([h0, h1], 0), m, .5, False, True)
    for k, fl in ((0, False), (-1, True)): b.grid(np.stack([np.stack([l0[k], h0[k]]), np.stack([l1[k], h1[k]])], 0), m, .5, False, fl)
    w = mats.stone('white')
    for yc, r, h in arches:  # voussoirs stand proud of the face
        n = 2 * int(r * 3.3) + 1
        for i in range(n):
            a = np.linspace(math.pi * i / n + .008, math.pi * (i + 1) / n - .008, 3)
            for sx in (-1, 1):
                Q = [(sx * (half + e), yc + (r + k) * math.cos(q), spring + (h + k) * math.sin(q)) for e in (-.1, .055) for k in (0, .34) for q in a]; t = ((i * 37) % 11) / 11
                b.add(Q, [[0, 1, 4, 3], [1, 2, 5, 4], [6, 9, 10, 7], [7, 10, 11, 8], [3, 4, 10, 9], [4, 5, 11, 10], [0, 6, 7, 1], [1, 7, 8, 2], [0, 3, 9, 6], [2, 8, 11, 5]], w, t)
        for sx in (-1, 1): beast(b, V(sx * (half + .06), yc, spring + h + .30), sx)

def beast(b, c, sx):
    """獸面 keystone: brow, muzzle, eyes, horns and mane curls."""
    m = mats.stone('white'); at = lambda x, y, z: c + V(sx * x, y, z)
    b.box(at(.02, 0, .02), (.12, .50, .52), m, bevel=.05); b.lathe(at(.05, 0, -.06), [(.02, -.10), (.13, -.08), (.17, 0), (.15, .08), (.05, .13)], m, 16)
    for s in (-1, 1):
        b.lathe(at(.11, s * .11, .09), [(.01, -.05), (.05, -.03), (.058, 0), (.05, .03), (.01, .05)], m, 12); b.tube([at(.09, s * .03, .15), at(.13, s * .12, .19), at(.09, s * .22, .15)], [.03, .04, .015], m, 8); b.tube([at(.07, s * .10, .22), at(.10, s * .17, .32), at(.06, s * .25, .36)], [.035, .026, .008], m, 8)
        for k in range(4): a = -.9 + k * .55; b.lathe(at(.05, s * (.21 + .03 * math.cos(a)), -.12 + k * .085), [(.012, -.04), (.045, -.02), (.045, .02), (.012, .04)], m, 10)
    b.box(at(.10, 0, -.155), (.10, .20, .03), mats.plain('mouth', .02, .02, .018, .9))
