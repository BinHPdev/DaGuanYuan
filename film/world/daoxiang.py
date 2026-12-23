"""稻香村。第十七回：「一帶黃泥筑就矮牆，牆頭皆用稻莖掩護。有幾百株杏花，如噴火蒸霞一般。里面數楹茅屋……下面分畦列畝，佳蔬菜花，漫然無際」。
Fields on -y, village on a rise at y>=0, hills folding round behind."""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection, unit
from ..lib import mats, plants, kit, arch
sm = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
def lane(y): return .8 * np.sin((y + 3) * .16)
def ground(x, y):
    h = lambda cx, cy, r, a: a * np.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / r ** 2)); return .7 * sm((y + 6.5) / 4.5) + (h(-20, 36, 17, 10) + h(14, 44, 21, 12.5) + h(38, 22, 15, 6.5) + h(-42, 16, 15, 6)) * sm((y - 6) / 14 + np.maximum(np.abs(x) - 18, 0) / 10) + .06 * np.sin(x * .6) * np.sin(y * .5)
ROWS = [(-33, -23.2), (-22.4, -14.6), (-13.8, -7.2)]; COLS = [(-46, -36.8), (-36, -27.8), (-27, -18.8), (-18, -10), (-9.2, -1.0), (1.2, 9.6), (10.4, 18.4), (19.2, 27.4), (28.2, 36.4), (37.2, 46)]
KIND = [['rape', 'leek', 'rape', 'rice', 'cabbage', 'leek', 'rice', 'rape', 'cabbage', 'rape'], ['cabbage', 'rice', 'rape', 'rape', 'leek', 'rape', 'rape', 'cabbage', 'leek', 'rape'], ['rape', 'rape', 'leek', 'rape', 'cabbage', 'leek', 'cabbage', 'rape', 'rape', 'leek']]

def field_z(x, y):
    z = .06 + .02 * np.sin(x * 3) * np.sin(y * 2.3)
    for j, (y0, y1) in enumerate(ROWS):
        for i, (x0, x1) in enumerate(COLS):
            e = np.minimum(np.minimum(x - x0, x1 - x), np.minimum(y - y0, y1 - y)); q = sm(e / .28); p = -.16 + 0 * x if KIND[j][i] == 'rice' else -.10 + .20 * sm(.5 + 1.1 * np.sin((x - x0) / (x1 - x0) * 2 * np.pi * round((x1 - x0) / 1.35) - np.pi / 2)); z = z * (1 - q) + p * q
    return z

def cottage(name, L, D, rng):
    c = bpy.data.collections.new('_' + name); b = Builder(name); H = 2.35; md, wd = mats.mud(), mats.lacquer('raw'); hx, hy = L / 2, D / 2; dw = .62; wall = lambda x0, x1, z0, z1: b.box(((x0 + x1) / 2, -hy, (z0 + z1) / 2), (x1 - x0, .32, z1 - z0), md)
    for sg in (-1, 1):
        ww = (sg * 1.5, sg * (hx - .7)); a, d = min(ww), max(ww); wall(min(sg * dw, a if sg > 0 else d), max(sg * dw, a if sg > 0 else d), 0, H); wall(min(d if sg > 0 else a, sg * hx), max(d if sg > 0 else a, sg * hx), 0, H); wall(a, d, 0, .95); wall(a, d, 1.95, H)
        b.beam((a, -hy + .02, .98), (d, -hy + .02, .98), .22, .07, wd); b.beam((a, -hy + .02, 1.93), (d, -hy + .02, 1.93), .22, .07, wd); arch.lattice(b, (a, -hy), (d, -hy), 1.0, 1.92, 'raw', .19, .022, .05); b.grid(np.stack([np.array([(a, -hy + .002, z), (d, -hy + .002, z)]) for z in (1.0, 1.92)]), mats.paper(), .5, False)
        b.box((sg * (hx - .02), 0, H / 2), (.34, D, H), md); ys = np.linspace(-hy, hy, 15); up = H + .10 + 2.0 * (1 - (np.abs(ys) / (D / 2 + 1.05)) ** 1.18)   # the gable goes up into the straw
        for x, f in ((hx + .13, sg), (hx - .2, -sg)): b.grid(np.stack([np.stack([np.full(15, sg * x), ys, np.full(15, H - .02)], -1), np.stack([np.full(15, sg * x), ys, up], -1)]), md, .5, False, f > 0)
    wall(-dw, dw, 2.05, H); b.box((0, hy, H / 2), (L, .3, H), md); [b.box((0, s * hy, H + .40), (L, .26, .84), md) for s in (-1, 1)]
    from . import shinei
    lived = name in shinei.ROOMS
    for k in range(5): t = rng.uniform(); b.box(*(((-dw - .02, -hy + .20 + k * .245, 1.02), (.05, .235, 2.02)) if lived else ((-dw + .12 + k * .25 + .0, -hy + .03, 1.02), (.235, .05, 2.02))), wd, tint=t)  # the door, open or shut
    if lived: shinei.furnish(name, c, -hx + .19, hx - .19, -hy + .17, hy - .15, .08, H, b=b)
    for x in (-dw - .04, dw + .04): b.beam((x, -hy - .06, 0), (x, -hy - .06, 2.1), .12, .12, wd, up=(1, 0, 0), bevel=.02)
    b.beam((-dw - .2, -hy - .06, 2.08), (dw + .2, -hy - .06, 2.08), .13, .13, wd, bevel=.02); b.box((0, -hy - .45, .05), (1.7, .6, .16), mats.stone('grey'), bevel=.03); b.box((0, 0, -.05), (L + .9, D + 1.0, .24), mats.mud())
    for i in range(int(L / 1.6) + 1): x = -hx + .1 + i * (L - .2) / int(L / 1.6); b.tube([(x, -hy - .85, H + .02), (x, 0, H + 1.72)], .05, wd, 8); b.tube([(x, -hy - .62, 0), (x + rng.normal(0, .02), -hy - .62, H + .16)], .062, wd, 9, .5, True, .06, rng)
    b.beam((-hx - .3, -hy - .62, H + .16), (hx + .3, -hy - .62, H + .16), .11, .11, wd, bevel=.03); kit.thatched(b, L + 1.1, D + 2.1, 2.0, H + .02, rng); o = b.build(c); return o

def mud_wall(c, pts, rng):
    b = Builder('黃泥牆')
    for p, q in zip(pts[:-1], pts[1:]):
        p, q = V(*p), V(*q); L = np.linalg.norm(q - p); d = (q - p) / L; n = V(-d[1], d[0]); N = max(3, int(L / .22)); s = np.linspace(0, L, N); base = p + d * s[:, None]; z = ground(base[:, 0], base[:, 1]); h = 1.62 + .05 * np.sin(s * 1.7 + p[0]); sec = [(-.24, -.3), (-.235, .4), (-.205, 1.0), (-.18, 1.0001), (-.17, None), (.17, None), (.18, 1.0001), (.205, 1.0), (.235, .4), (.24, -.3)]
        P = np.stack([np.column_stack([base + n * (o + rng.normal(0, .010, N))[:, None], z + (h if t is None else np.minimum(t, h))]) for o, t in sec], 1); b.grid(P, mats.mud(), .5, True); [b.add(P[k], [list(range(10))[::f]], mats.mud()) for k, f in ((0, 1), (-1, -1))]
        t = Builder('牆頭稻莖'); kit.thatched(t, L + .1, .95, .26, 0, rng, .10, 900); m = (p + q) / 2; t.build(c, (m[0], m[1], float(ground(m[0], m[1])) + 1.60), math.atan2(d[1], d[0]))
    b.build(c)

def well(c, loc, rng):
    """土井 with 轆轤, and a 桔槔 sweep beside it."""
    b = Builder('土井'); st, wd = mats.stone('grey'), mats.lacquer('raw'); b.lathe((0, 0, 0), [(.78, -.2), (.78, .10), (.62, .12), (.60, .52), (.44, .54), (.42, -.6)], st, 18); b.lathe((0, 0, -.5), [(.42, 0), (.41, .02)], mats.water(), 18)
    for s in (-1, 1): b.tube([(s * .78, -.25, -.1), (s * .66, 0, 1.18)], .045, wd, 8); b.tube([(s * .78, .25, -.1), (s * .66, 0, 1.18)], .045, wd, 8)
    b.tube([(-.95, 0, 1.12), (.85, 0, 1.12)], .035, wd, 8); b.tube([(-.36, 0, 1.12), (.36, 0, 1.12)], .12, wd, 14); a = np.linspace(0, 14 * math.pi, 110); b.tube(np.stack([-.26 + .5 * a / a[-1], .135 * np.cos(a), 1.12 + .135 * np.sin(a)], 1), .013, mats.reed(), 5, .6); b.tube([(.24, -.135, 1.12), (.24, -.135, .40)], .012, mats.reed(), 5, .6); b.tube([(-.95, 0, 1.12), (-.95, .22, .90), (-1.16, .22, .90)], .022, wd, 7); b.lathe((.24, -.135, .14), [(.11, 0), (.14, .26), (.125, .26), (.10, .03)], wd, 14)
    b.tube([(2.2, .4, -.2), (2.15, .4, 1.6), (2.0, .4, 2.35)], [.09, .075, .05], wd, 9, .5, True, .07, rng); b.tube([(2.15, .4, 1.6), (2.4, .4, 2.35)], [.06, .04], wd, 8); b.tube([(4.3, .5, 1.15), (2.2, .4, 2.12), (-.05, .15, 3.25)], [.07, .055, .028], wd, 9, .4, True, .05, rng); b.tube([(-.05, .15, 3.25), (-.05, .12, .75)], .014, mats.reed(), 5); R = plants.scan('namaqualand_boulder_05'); o = b.build(c, loc, -.5); plants.put(c, R[0], (loc[0] + 4.3 * math.cos(.5), loc[1] - 4.3 * math.sin(.5) + .4, loc[2] + .85), .3, .5)

def banner(c, loc):
    """酒幌: 「用竹竿挑在樹梢」."""
    b = Builder('酒幌'); x, y, z = loc; b.tube([(0, 0, -.3), (.05, 0, 3), (.25, 0, 5.4)], [.045, .036, .022], mats.cane(), 9, .7); b.tube([(-.05, 0, 5.05), (1.25, -.05, 5.20)], .018, mats.cane(), 7, .7); u, v = np.meshgrid(np.linspace(0, 1, 14), np.linspace(0, 1, 26), indexing='ij'); X = .38 + .74 * u; Y = -.04 + .10 * np.sin(v * 4 + u * 2.2) * v; b.grid(np.stack([X, Y, 5.10 + .08 * u - 2.05 * v], -1), mats.cloth()); b.build(c, loc); kit.text(c, '杏帘在望', (x + .75, y - .16, z + 4.12), .40, mats.paper(), (math.pi / 2, 0, 0), 'Kaiti', True, 1.12, .003)

def build(coll, rng, eye):
    c = collection('稻香村', coll); P = lambda x, y, dz=0: (x, y, float(ground(np.array(float(x)), np.array(float(y)))) + dz)
    g = Builder('坡地'); X, Y = np.meshgrid(np.linspace(-80, 80, 300), np.linspace(-6.6, 90, 240), indexing='ij'); g.grid(np.stack([X, Y, ground(X, Y)], -1), mats.earth()); g.build(c); f = Builder('田畦'); X, Y = np.meshgrid(np.linspace(-46.5, 46.5, 900), np.linspace(-34, -6.5, 150), indexing='ij'); Z = field_z(X, Y); k = np.abs(X - lane(Y) * .0) < 1.5; f.grid(np.stack([X, Y, Z], -1), mats.soil()); f.build(c); w = Builder('稻田水')
    veg = {'cabbage': [plants.cabbage('菜%d' % i, i, r) for i, r in enumerate((.20, .23, .17))], 'rape': [plants.rape('菜花%d' % i, i, h) for i, h in enumerate((.95, 1.1, .8))], 'leek': [plants.tuft('韭%d' % i, i, 30, .30, .04, .006) for i in range(3)], 'rice': [plants.tuft('秧%d' % i, i + 9, 16, .30, .02, .005, mats.reed_leaf()) for i in range(3)]}; stepx = {'cabbage': .42, 'rape': .34, 'leek': .20, 'rice': .26}
    for j, (y0, y1) in enumerate(ROWS):
        for i, (x0, x1) in enumerate(COLS):
            kd = KIND[j][i]; S = veg[kd]
            if kd == 'rice': w.box(((x0 + x1) / 2, (y0 + y1) / 2, -.045), (x1 - x0 - .3, y1 - y0 - .3, .01), mats.water())
            far = max(0, min(abs(x0 - eye[0]), abs(x1 - eye[0])) - 12) / 30 + (0 if j == 0 else .1); st = stepx[kd] * (1 + min(far, .6)); beds = [x0 + (b_ + .5) * (x1 - x0) / round((x1 - x0) / 1.35) for b_ in range(round((x1 - x0) / 1.35))]; xs = np.arange(x0 + .4, x1 - .3, st) if kd == 'rice' else np.concatenate([[b_ + o for o in np.arange(-.36, .37, max(st, .24))] for b_ in beds])
            for x in xs:
                for y in np.arange(y0 + .35, y1 - .3, st):
                    if rng.uniform() < .05 or math.hypot(x - eye[0], y - eye[1]) < 1.0: continue
                    u, v = x + rng.normal(0, .025), y + rng.normal(0, .025); plants.put(c, S[rng.integers(3)], (u, v, float(field_z(np.array(u), np.array(v))) - .01), rng.uniform(0, 6.28), rng.uniform(.8, 1.2), rng.normal(0, .06, 2))
    w.build(c); H = [cottage('茅堂', 8.4, 4.4, rng), cottage('茅屋', 6.2, 3.8, rng)]
    for o, x, y, r in ((H[0], -2.6, 6.2, .06), (H[1], -11.2, 5.0, .55), (H[1], 7.6, 7.0, -.42)): plants.put(c, o, P(x, y, .02), r)
    from . import shinei
    shinei.mark(c, '茅堂', (-4.0, -2.04), (4.0, 2.05), 0, 3.2, .06, P(-2.6, 6.2, .10)); mud_wall(c, [(-17.5, 3.5), (-15.5, -1.2), (-9, -2.6), (-1.6, -2.4)], rng); mud_wall(c, [(1.5, -2.4), (7, -2.7), (13.4, -1.4), (15.6, 4)], rng); well(c, P(7.2, -5.1), rng); banner(c, P(2.5, -3.3)); b = Builder('柴門')
    for x in (-1.55, 1.45): b.tube([(x, -2.4, .3), (x, -2.4, 3.0)], .085, mats.lacquer('raw'), 10, .5, True, .06, rng)
    b.beam((-1.8, -2.4, 2.72), (1.7, -2.4, 2.72), .12, .12, mats.lacquer('raw'), bevel=.03); kit.thatched(b, 3.9, 1.5, .5, 2.85, rng, .16, 800, (-.05, -2.4)); b.build(c, (0, 0, P(0, -2.4)[2] - .05)); s = Builder('石碣'); s.box((0, 0, .72), (.74, .20, 1.44), mats.stone('grey'), bevel=.05); s.box((0, 0, .08), (1.0, .46, .22), mats.stone('grey'), bevel=.04); q = P(-3.2, -4.0); s.build(c, q, .12); kit.text(c, '稻香村', (q[0] + .01, q[1] - .106, q[2] + .78), .34, mats.plain('cinnabar', .20, .018, .012, .7), (math.pi / 2, 0, .12), 'Libian', True)
    A = [plants.haitang('杏%d' % i, i + 60, h, 6, mats.haitang() if i == 1 else mats.xinghua(), p, .04, 1.55) for i, (h, p) in enumerate(((5.6, 60), (4.9, 66), (6.3, 56)))]; n = 0; Q = []
    while n < 330:
        x, y = rng.uniform(-48, 48), rng.uniform(-3.5, 52)
        if abs(x) < 16 and y < 9.6 or -10 < x < 5 and y < 12 or (abs(x) < 18 and y < -1) or any((x - a) ** 2 + (y - b_) ** 2 < 5.0 for a, b_ in Q): continue
        Q.append((x, y)); plants.put(c, A[rng.integers(3)], P(x, y), rng.uniform(0, 6.28), rng.uniform(.8, 1.2)); n += 1
    for x, y, k, s in ((3.6, .8, 1, .95), (-7.0, -.3, 0, .85), (12.2, 2.0, 2, .85), (-14.0, 1.6, 1, .9), (4.6, 12.0, 2, 1.0), (-10.4, 11.8, 0, 1.0)): plants.put(c, A[k], P(x, y), rng.uniform(0, 6.28), s)
    hd = plants.scan('shrub_02') + plants.scan('searsia_lucida', '_[c-g]_LOD0')  # 兩溜青籬: living hedges of young shoots
    for off in (-3.75, -4.9):
        for x in np.arange(-34, 34, .26):
            if abs(x) < 1.9 or 4.6 < x < 11.4 or (-4.2 < x < -2): continue
            plants.put(c, hd[rng.integers(len(hd))], P(x + rng.normal(0, .1), off + .5 * math.sin(x * .28) + (0.05 * max(abs(x) - 14, 0)), -.05), rng.uniform(0, 6.28), rng.uniform(.75, 1.15))
    gr = plants.scan('grass_medium_01', 'large|mid|tall') + plants.scan('grass_medium_02'); wd = plants.scan('weed_plant_02')
    for _ in range(9000):
        x, y = rng.uniform(-40, 40), rng.uniform(-6.4, 26)
        if abs(x) < 1.1 and y < 3 or -7.2 < x < 2 and 3.4 < y < 9 or abs(x) < 15 and -2 < y < 10 and rng.uniform() < .8: continue
        S = wd if rng.uniform() < .1 else gr; plants.put(c, S[rng.integers(len(S))], P(x, y, -.015), rng.uniform(0, 6.28), rng.uniform(.6, 1.3))
    for _ in range(3000):  # grass on the baulks between plots
        i = rng.integers(len(COLS) - 1); x = (COLS[i][1] + COLS[i + 1][0]) / 2 + rng.normal(0, .22); y = rng.uniform(-33, -7)
        if abs(x) < .75 and rng.uniform() < .9 or math.hypot(x - eye[0], y - eye[1]) < 1.2: continue
        plants.put(c, gr[rng.integers(len(gr))], (x, y, .05), rng.uniform(0, 6.28), rng.uniform(.4, .8))
    for x, y, r, s in ((.4, -9.5, 1.2, 1), (-.3, -10.4, 1.5, .95), (.5, -11.4, 1.3, 1.05), (-.2, -12.6, 1.7, .9), (.9, -8.2, .8, 1)): plants.goose(c, (x, y, .07), r, s)
    T = plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0'); J = plants.scan('jacaranda_tree', 'jacaranda_tree_LOD0')
    for _ in range(80):
        x, y = rng.uniform(-75, 75), rng.uniform(44, 80); plants.put(c, J[0] if rng.uniform() < .35 else T[rng.integers(2)], P(x, y, -.2), rng.uniform(0, 6.28), rng.uniform(.5, .75) if False else 1.9 if rng.uniform() < 0 else 1.0); o = c.objects[-1]; k = rng.uniform(.5, .75) if 'jacaranda' in o.name else rng.uniform(1.8, 2.7); o.scale = (k, k, k)
    return c
