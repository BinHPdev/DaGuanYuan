"""大觀園正門。第十七回：「正門五間，上面桶瓦泥鰍脊，那門欄窗槅，皆是細雕新鮮花樣，并無朱粉涂飾，一色水磨群牆，下面白石台磯，鑿成西番草花樣。左右一望，皆雪白粉牆，下面虎皮石，隨勢砌去」。"""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection, unit
from ..lib import mats, arch, roof, plants, kit
from . import cuizhang
from .qinfang import plaque
def ground(x, y): return .02 * np.sin(x * .5) * np.sin(y * .4) + .05 * np.maximum(np.abs(x) - 11, 0) * np.clip((y + 9) / 6, 0, 1) + .12 * np.clip((np.abs(x) - 6.6) / .6, 0, 1) - .04

def gate(c, rng):
    b = Builder('正門'); X = [-8.6, -5.3, -1.95, 1.95, 5.3, 8.6]; Y = [0, 2.6, 5.4]; F, H = .75, 3.85; top = F + H; w = mats.stone('white')
    b.box((0, 2.7, F / 2 - .3), (18.9, 7.3, F + .5), w); b.box((0, 2.7, F - .03), (18.6, 7.0, .06), mats.paving())
    for i in range(12): b.box((-9.6 + 19.2 * (i + .5) / 12, -1.02, F - .07), (1.592, .55, .16), w, tint=rng.uniform(), bevel=.018); b.box((-9.6 + 19.2 * (i + .5) / 12, -1.0, .06), (1.592, .42, .2), w, tint=rng.uniform(), bevel=.02)
    for s in (-1, 1): kit.scrollwork(b, s * 9.3 if s < 0 else 2.6, -2.6 if s < 0 else 9.3, -.965, .37, .40, w); b.beam((s * 2.5, -.96, .37), (s * 9.4, -.96, .37), .03, .42, w)
    arch.stairs(b, -2.0, 2.0, -1.28 - .34 * 5, .34, 0, F - .02, 5, w, 1, .36)
    for x in X:
        for j, y in enumerate(Y): arch.column(b, x, y, F, top + (.75 if j == 1 else 0), .165, 'wood', 'white')
        for y0, y1 in ((0, 2.6), (2.6, 5.4)): b.beam((x, y0, top - .1), (x, y1, top - .1), .16, .32, mats.lacquer('wood'), bevel=.012)
    for i in range(5):
        a, d = X[i], X[i + 1]
        for y in (0, 5.4): kit.frieze(b, (a, y), (d, y), top, 'wood', .36, False)
        z1 = F + 2.85
        if i != 2:
            b.beam((a + .1, 2.6, F + .5), (d - .1, 2.6, F + .5), .26, 1.0, mats.brick()); b.beam((a + .1, 2.57, F + 1.04), (d - .1, 2.57, F + 1.04), .36, .08, w, bevel=.012); kit.leafed(b, (a + .17, 2.6), (d - .17, 2.6), F + 1.08, z1, 'wood', 4, 'warm', 0, 'lantern' if i in (0, 4) else 'flower')
            arch.lattice(b, (a + .16, 0), (d - .16, 0), F + .05, F + .52, 'wood', .17); b.beam((a + .14, 0, F + .56), (d - .14, 0, F + .56), .34, .07, mats.lacquer('wood'), bevel=.012)
        else:  # the middle doors stand open on 翠嶂
            for s in (-1, 1):
                e = s * 1.78; b.beam((e, 2.6, F), (e, 2.6, z1), .14, .16, mats.lacquer('wood'), up=(0, 1, 0)); kit.leafed(b, (e - s * .06, 2.72) if s > 0 else (e + .06, 4.42), (e - s * .06, 4.42) if s > 0 else (e + .06, 2.72), F + .05, z1 - .05, 'wood', 2, 'warm', .36, 'flower')
            b.beam((-1.8, 2.6, F + .10), (1.8, 2.6, F + .10), .14, .22, mats.lacquer('wood'), bevel=.012)
        b.beam((a, 2.6, z1 + .08), (d, 2.6, z1 + .08), .16, .16, mats.lacquer('wood')); kit.pane(b, (a + .14, 2.6), (d - .14, 2.6), z1 + .18, top + .45, 'wood', 'rhomb', .15); b.beam((a, 2.6, top + .6), (d, 2.6, top + .6), .18, .30, mats.lacquer('wood'))
    for s in (-1, 1): b.box((s * 8.75, 2.7, F + H / 2 + .3), (.42, 5.8, H + .6), mats.plaster(F)); b.box((s * 8.75, 2.7, F + .6), (.50, 5.9, 1.2), mats.brick()); b.beam((-9.1, 2.7 + s * 2.7, top + .06), (9.1, 2.7 + s * 2.7, top + .06), .22, .18, mats.lacquer('wood'))
    b.box((0, 2.7, top + .7), (17, 5.2, .05), mats.lacquer('wood')); b.build(c); r = Builder('門頂'); roof.gable(r, 19.6, 8.2, 2.75, 0, rng, True, bargeboard='wood'); r.build(c, (0, 2.7, top + .06)); plaque(c, '大觀園', (0, -.24, top - .55), 0, 2.5, .82)

SIDE = np.array([(0, 9.2), (12, 9.4), (22, 10.6), (28.5, 15), (30.5, 24), (30.0, 40)], float)   # east road; the west one mirrors it
def side_roads(c, rng):
    """「我們就從此小徑游去，回來由那一邊出去」: inside the gate a paved road parts left and right alike and rounds both ends of the rock screen."""
    q = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(SIDE, axis=0), axis=1))]); t = np.linspace(0, q[-1], 240); k = np.ones(21) / 21; R = np.stack([np.convolve(np.pad(np.interp(t, q, SIDE[:, i]), 10, 'edge'), k, 'valid') for i in (0, 1)], 1); d = unit(np.gradient(R, axis=0)); n = np.stack([-d[:, 1], d[:, 0]], 1); b = Builder('左右大路'); pv, st = mats.paving(), mats.stone('grey'); half = 1.45
    hz = lambda x, y: cuizhang.ground(x + .9, y - 21.5) - .05
    for s in (-1, 1):
        L, R_ = R + n * half, R - n * half; top = np.max([hz((R[:, 0] + n[:, 0] * u) * s, R[:, 1] + n[:, 1] * u) for u in np.linspace(-1.6, 1.6, 9)], 0); top = np.convolve(np.pad(np.maximum(top, .10), 10, 'edge'), k, 'valid') + .04; f = lambda P, h=0: np.column_stack([P[:, 0] * s, P[:, 1], top + h]); b.grid(np.stack([f(L), f(R), f(R_)]), pv, .5, False, s < 0)
        for e in (L, R_):
            i = 0
            while i < 236: j = min(239, i + int(rng.integers(4, 7))); u = f(e)[[i, j]]; (abs(u[0, 0]) > 1.6) and b.beam(u[0], u[1] - (u[1] - u[0]) * .012, .20, .16, st, tint=rng.uniform(), bevel=.02); i = j
    arch.stairs(b, -2.0, 2.0, 6.35 + .34 * 5, .34, 0, .73, 5, mats.stone('white'), -1, .36); b.box((0, 9.2, .06), (4.8, 2.95, .165), pv); b.build(c)  # the gate stood without steps on its inner side
    for o in list(bpy.context.scene.collection.all_objects):  # nothing grows or lies on the road
        x, y = abs(o.location.x), o.location.y
        if o.type == 'MESH' and x < 2.6 and 6 < y < 10.8 and any(m and any(w in m.name for w in ('grass', 'fern', 'weed', 'shrub', 'searsia')) for m in o.data.materials): bpy.data.objects.remove(o); continue  # the landing by the steps
        if o.type == 'MESH' and 6 < y < 42 and x > .5 and any(m and any(w in m.name for w in ('grass', 'fern', 'weed', 'shrub', 'searsia', 'dry_leaf', 'rock', 'island', 'jacaranda')) for m in o.data.materials) and np.hypot(R[:, 0] - x, R[:, 1] - y).min() < half + (1.1 if any('rock' in m.name or 'island' in m.name or 'jacaranda' in m.name for m in o.data.materials) else .15): bpy.data.objects.remove(o)

def build(coll, rng, eye):
    cz = cuizhang.build(coll, np.random.default_rng(12), (99, 99, 1))
    for o in cz.objects: o.location.y += 21.5; o.location.x -= .9; o.location.z -= .05
    c = collection('正門', coll); gate(c, rng); b = Builder('地'); X, Y = np.meshgrid(np.linspace(-60, 60, 240), np.linspace(-34, 1, 140), indexing='ij'); b.grid(np.stack([X, Y, ground(X, Y)], -1), mats.moss_dark()); b.box((0, -15.5, -.03), (13, 29, .10), mats.paving())
    for s in (-1, 1):
        y = -30.
        while y < -1.4: L = rng.uniform(.9, 1.5); b.box((s * 6.55, y + L / 2, .0), (.26, L - .01, .20), mats.stone('white'), tint=rng.uniform(), bevel=.02); y += L
    b.build(c); w = Builder('粉牆虎皮石')
    for s in (-1, 1):
        x, y, z = 9.0, 2.7, .0
        for i in range(8): L = 5.2; x2, y2 = x + L, y + (.0 if i < 2 else .5 * math.sin(i * 1.3)); z2 = float(ground(np.array((x + x2) / 2), np.array(0.))); kit.garden_wall(w, (s * x, y), (s * x2, y2), z2, rng); x, y = x2, y2
    w.build(c); P = lambda x, y, dz=0: (x, y, float(ground(np.array(float(x)), np.array(float(min(y, 0))))) + dz)
    T = plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0'); J = plants.scan('jacaranda_tree', 'jacaranda_tree_LOD0'); W = [plants.willow('門柳', 9.6, 41, 760)]; gr = plants.scan('grass_medium_02') + plants.scan('grass_medium_01', 'large|mid|tall'); fe = plants.scan('fern_02') + plants.scan('shrub_02')
    plants.put(c, W[0], P(-12.8, -9.5), .5, 1.0); plants.put(c, W[0], P(15.5, -7), 2.4, 1.0); plants.put(c, T[0], P(-19, -5), 1, 2.6); plants.put(c, T[1], P(21, -4), 2, 2.8)
    for x, y, k in ((-14, 9, .5), (15, 8, .55), (-24, 10, .6), (26, 11, .62), (-6, 40, .8), (8, 42, .85), (-18, 34, .8), (20, 34, .8), (-36, 14, .7), (38, 12, .7), (0, 50, .95)): plants.put(c, J[0], (x, y, -.2), rng.uniform(0, 6.28), k)
    for i in range(26): plants.put(c, T[i % 2], (rng.choice([-1, 1]) * rng.uniform(11, 46), rng.uniform(5.5, 15), 0), rng.uniform(0, 6.28), rng.uniform(1.7, 2.7))
    for _ in range(5200):
        x, y = rng.choice([-1, 1]) * (6.8 + 26 * rng.uniform() ** 1.4), rng.uniform(-24, 2.0)
        if math.hypot(x - eye[0], y - eye[1]) > 1.2: S = fe if rng.uniform() < .05 else gr; plants.put(c, S[rng.integers(len(S))], P(x, y, -.01), rng.uniform(0, 6.28), rng.uniform(.6, 1.2))
    lit = [plants.litter('門前落叶%d' % i, i + 90, 9, .6) for i in range(4)]
    for _ in range(170): x, y = rng.uniform(-6.4, 6.4), rng.uniform(-22, -3); plants.put(c, lit[rng.integers(4)], (x, y, .024), rng.uniform(0, 6.28), rng.uniform(.4, .7))
    side_roads(c, np.random.default_rng(141))
    return c
