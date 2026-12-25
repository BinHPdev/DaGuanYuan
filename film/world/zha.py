"""沁芳閘: the sluice bridge where the stream comes in, 「見水如晶帘一般奔入。原來這橋便是通外河之閘，引泉而入者」 (ch. 17); on its bank the peach trees and
the stone of chapter 23, 「走到沁芳閘橋邊桃花底下一塊石上坐著，展開《會真記》」, and in the corner by the wall the grave of the flowers, 「那畸角上我有一個花冢」.
Local axes of the bridge: x up the stream, y along the bridge (north), z = 0 the water."""
import math
import bpy, numpy as np
from ..lib.core import Builder, V, collection
from ..lib import mats, arch, plants
from . import shinei as s
TURN = -math.pi / 2   # from these axes to those of the place in the layout
DECK, END, SILL, ARCHES = 2.14, 8.0, .70, (-4., 0., 4.)
AT, ROT = (163., 126.5), 1.37 + TURN
C, S = math.cos(ROT), math.sin(ROT)
world = lambda x, y: (AT[0] + x * C - y * S, AT[1] + x * S + y * C)
local = lambda x, y: ((x - AT[0]) * C + (y - AT[1]) * S, -(x - AT[0]) * S + (y - AT[1]) * C)
FOOT_S, FOOT_N = world(0, -10.6), world(0, 10.6)   # where the steps come down
STONE, MOUND = (154.3, 116.3), (171.4, 114.6)
PEACH = ((149.8, 114.4, 1.0), (152.6, 113.2, .92), (156.4, 114.3, 1.06), (151.6, 117.4, .9), (157.9, 117.6, .95), (173.1, 113.4, .9), (158.6, 134.8, .95), (168.6, 135.4, 1.))   # x, y, size
def falls(): return [(*world(-2.44, y), ROT, 1.74, SILL) for y in ARCHES]   # x, y, direction, half width, height: the page hangs the falling water there

def sluice(c, rng):
    """Three arches over the stream; in each a sill the water runs over, and above it planks in the grooves of the piers, hung from a windlass."""
    b = Builder('閘'); st, g, wd, ir = mats.stone('white'), mats.stone('grey'), mats.lacquer('raw'), mats.bronze()
    arch.archbody(b, 2.4, -END, END, DECK - .04, [(y, 1.8, 1.6) for y in ARCHES], mats.ashlar()); b.box((0, 0, DECK - .02), (4.7, 2 * END, .08), mats.paving()); [arch.balustrade(b, [(q * 2.25, -END, DECK), (q * 2.25, END, DECK)], rng=rng) for q in (-1, 1)]
    [arch.stairs(b, -1.9, 1.9, q * (END + 2.45), .35, .95, DECK, 7, g, -q, .30) for q in (-1, 1)]
    for y in ARCHES:
        b.box((0, y, SILL / 2 - .75), (4.86, 3.56, SILL + 1.5), g, bevel=.03, tint=.35)   # the sill
        for i in range(4): b.box((2.86, y, .02 + .29 * i), (.11, 3.62, .275), wd, bevel=.012, tint=rng.uniform(.25, .75))
        for q in (-1, 1): b.tube([(2.95, y + q * 1.05, 1.05), (2.98, y + q * 1.05, 3.52)], .016, ir, 6); b.lathe((2.95, y + q * 1.05, 1.0), [(.05, 0), (.05, .06), (.001, .09)], ir, 10)
        b.tube([(2.98, y - 1.62, 3.62), (2.98, y + 1.62, 3.62)], .10, wd, 14, .4); [b.tube([(2.98 - .42 * math.cos(a), y + q * 1.45, 3.62 - .42 * math.sin(a)), (2.98 + .42 * math.cos(a), y + q * 1.45, 3.62 + .42 * math.sin(a))], .022, wd, 6, .6) for q in (-1, 1) for a in (.5, .5 + math.pi / 2)]   # 絞關
    for y in (-6., -2., 2., 6.):   # piers with a sharp nose against the stream, and the posts of the hoist on them
        P = [(2.3, -.42), (3.35, -.42), (4.05, 0), (3.35, .42), (2.3, .42)]; n = len(P); z0, z1 = -1.8, 1.15; b.add([(x, y + v, z) for z in (z0, z1) for x, v in P], [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)] + [list(range(n, 2 * n))], mats.ashlar(), .5)
        b.add([(2.3 + (x - 2.3) * 1.04, y + v * 1.12, z) for z in (z1, z1 + .16) for x, v in P], [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)] + [list(range(n, 2 * n)), list(range(n))[::-1]], st, .6)
        b.box((2.98, y, 2.5), (.30, .30, 2.5), st, bevel=.03, tint=.5); b.lathe((2.98, y, 3.75), [(.17, 0), (.19, .05), (.12, .09), (.15, .16), (.13, .25), (.001, .31)], st, 16)
    b.build(c, (0, 0, 0), TURN)

def rock(c, name, M, L, H, D, seed):
    """A lake stone set down with the matrix M."""
    from ..web import shore
    o = shore.stone(L, H, D, seed)
    for k in list(o.users_collection): k.objects.unlink(o)
    c.objects.link(o); o.name = name; o.matrix_basis = M

def slab(c, M, L, D, H, rng):
    """A low boulder with a worn, level top: a seat."""
    import bmesh
    from mathutils import noise, Vector
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.); o = rng.uniform(0, 50, 3)
    for v in bm.verts:
        p = v.co.copy(); q = Vector(p + Vector(o)); k = 1 + .16 * noise.noise(q * 1.1) + .07 * noise.noise(q * 2.7) + .025 * noise.noise(q * 7) + .010 * noise.noise(q * 19); e = 3.2; r = (abs(p.x) ** e + abs(p.y) ** e + abs(p.z) ** e) ** (1 / e)   # between a ball and a block
        x, y, z = (p.x / r * L / 2 * k, p.y / r * D / 2 * k, p.z / r * H * k); t = H * (.93 + .03 * noise.noise(Vector((x * 1.5, y * 1.5, o[0]))) + .008 * noise.noise(Vector((x * 9, y * 9, o[1])))); v.co = (x, y, t + (z - t) * .06 if z > t else z)
    me = bpy.data.meshes.new('桃花石'); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.append(mats.stone('grey')); ob = bpy.data.objects.new('桃花石', me); c.objects.link(ob); ob.matrix_basis = M; p = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', p); return p.reshape(-1, 3)
def grove(c, frame, height, rng):
    """The bank with the stone and the book, and the mound in the corner; the fallen petals are strewn by film/web/shore.py. frame: matrix of the place, which its caller lays on everything in c."""
    from mathutils import Matrix
    I = frame.inverted(); H = lambda x, y: float(height(np.array(float(x)), np.array(float(y)))); put = lambda x, y, z, a=0., k=1.: I @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Scale(k, 4)
    x, y = STONE; z, a = H(x, y) - .06, .35; p = slab(c, put(x, y, z, a), 1.95, 1.15, .50, rng); top = lambda u, v: float(np.max(p[np.argsort(np.hypot(p[:, 0] - u, p[:, 1] - v))[:12], 2]))
    b = Builder('會真記'); u, v = -.42, .02; t = top(u, v); q = s.On(b, (x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a), z + t), a + .3); d = mats.dye()
    for e in (-1, 1): q.box((e * .083, 0, .010), (.168, .25, .010), d, tint=s.T('indigo'), bevel=.002); q.grid(np.array([[(e * (.002 + .158 * i / 8), y_, .016 + .024 * math.sin(math.pi * min(1, .25 + i / 10))) for y_ in (-.118, .118)] for i in range(9)]), mats.plain('book_page', .60, .54, .42, .9), .7, True, e > 0); [q.box((e * (.03 + .018 * i), .004, .0405 - .0022 * abs(i - 2)), (.004, .19, .0012), mats.plain('ink_30', .030, .034, .032, .6)) for i in range(7)]
    u, v = .12, .14; t = top(u, v); q = s.On(b, (x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a), z + t), a - .2); q.box((0, 0, .045), (.18, .27, .09), d, tint=s.T('indigo'), bevel=.004); q.box((.004, 0, .045), (.176, .274, .07), mats.plain('book_page', .60, .54, .42, .9))
    # the mound, a ring of small stones, hoe, silk bag and broom against the tree
    mx, my = MOUND; n = 34; r, th = np.meshgrid(np.linspace(0, 1, 15), np.linspace(0, 2 * math.pi, n + 1), indexing='ij'); X, Y = mx + 1.15 * r * np.cos(th), my + 1.0 * r * np.sin(th); h = .50 * np.cos(r * math.pi / 2) ** 1.3 + .02 * np.sin(5 * th + 3) * np.sin(r * math.pi); Zg = height(X, Y); b.grid(np.stack([X, Y, Zg - .05 + h + .03 * (1 - r)], -1), mats.soil(), .5, True)
    for i in range(11): w = i / 11 * 6.283 + .1; X, Y = mx + 1.30 * math.cos(w), my + 1.14 * math.sin(w); rock(c, '冢石', put(X, Y, H(X, Y) - .02, w + 1.57 + rng.normal(0, .3), rng.uniform(.26, .36)), 1.4, .95, .9, 42) if i != 8 else None
    tx, ty = mx + .25, my + 1.95; z = H(tx, ty); rock(c, '冢石', put(tx, ty, z - .05, .3), 1.5, 1.30, .9, 15); w = mats.lacquer('raw'); f0, f1 = V(tx - 1.05, ty - .95, H(tx - 1.05, ty - .95)), V(tx - .22, ty - .34, z + 1.30); b.tube([f0, (f0 + f1) / 2, f1], .017, w, 8, .6); k = f0 + (f1 - f0) * .05; b.box(k + V(-.09, .06, .05), (.17, .20, .014), mats.bronze(), np.array([[.8, -.55, .2], [.55, .83, 0], [-.17, .1, .98]]), bevel=.004); b.tube([k + V(.02, -.01, .08), k + V(-.06, .04, .06)], .02, mats.bronze(), 8)
    k = f0 + (f1 - f0) * .80; g = s.On(b, k + V(-.02, .02, -.40), 0, 1.); g.lathe((0, 0, 0), [(.001, 0), (.075, .012), (.105, .07), (.10, .15), (.06, .215), (.03, .235), (.05, .27), (.062, .29)], d, 20, s.T('pink')); b.tube([k + V(-.02, .02, -.165), k + V(0, .012, -.05), k], .006, d, 5, s.T('gold'))
    f0, f1 = V(tx + .95, ty - .75, H(tx + .95, ty - .75) + .34), V(tx + .30, ty - .30, z + 1.25); b.tube([f0, f1], .014, mats.cane(), 8, .6); e = (f0 - f1) / np.linalg.norm(f0 - f1); sx = V(-e[1], e[0], 0); sx /= np.linalg.norm(sx); [b.tube([f0 - e * .10 + sx * j * .004, f0 + e * .12 + sx * j * .012, f0 + e * .40 + sx * j * .020 + V(0, 0, rng.uniform(0, .02))], .005, w, 4, rng.uniform(.4, .9)) for j in range(-9, 10)]
    b.build(c); [q for q in c.objects if q.name.startswith('會真記')][-1].matrix_basis = I
    t = collection('石碣', c); from .menlou import tablet; X, Y = world(-2.95, -10.35); Z = H(X, Y); b = Builder('碣'); b.box((0, 0, .10), (1.30, .56, .42), mats.stone('grey'), bevel=.03, tint=.4); b.box((0, 0, .72), (1.12, .30, .86), mats.stone('white'), bevel=.025, tint=.5); b.box((0, 0, 1.19), (1.24, .40, .10), mats.stone('grey'), bevel=.03, tint=.5); b.build(t); tablet(t, '沁芳閘', (0, -.13, .74), .86, .40)   # its name, by the foot of the steps
    for o in list(t.all_objects):
        if not o.parent: o.matrix_basis = put(X, Y, Z, ROT) @ o.matrix_basis
