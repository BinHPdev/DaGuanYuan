"""怡红院。第十七回：「院中點襯幾塊山石，一邊种著數本芭蕉，那一邊乃是一棵西府海棠，其勢若傘」；第二十六回：「一溜回廊上吊著各色籠子……上面小小五間抱廈」。
Facing -y; the camera stands inside the gate looking +y."""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection
from ..lib import mats, plants, kit
from .xiaoxiang import wall
from . import tingyuan
def ground(x, y): return .05 * np.sin(x * .8 + 1) * np.sin(y * .6) + .10 * np.clip((np.abs(x) - 1.5) / .8, 0, 1) - .04

def build(coll, rng, eye):
    c = collection('怡红院', coll); X = np.arange(6) * 2.55 - 6.375
    kit.hall(c, X, .6, 2.1, 5.8, .62, 3.25, rng, 'red', 'red', 'flower', 'hipgable', 2.35, over=1.25, plaq='怡紅快綠')
    kit.hall(c, np.arange(6) * 3.3 - 8.25, 6.4, 7.4, 13.4, .62, 4.5, rng, 'red', 'red', 'rhomb', 'gable', 3.4, over=1.2, seats=False, room='怡紅後')
    for s in (-1, 1): kit.gallery(c, (s * 8.7, -14.2), (s * 8.7, .9), .42, rng, 1.8, 2.75, "red", (s > 0, s < 0), cages=6)
    g = Builder('院地'); x, y = np.meshgrid(np.linspace(-24, 24, 240), np.linspace(-26, 24, 240), indexing='ij'); g.grid(np.stack([x, y, ground(x, y)], -1), mats.moss_dark()); g.box((0, -9.0, .0), (2.5, 17, .10), mats.paving()); g.box((0, -1.65, .0), (15.5, 1.5, .10), mats.paving())
    for s in (-1, 1):
        y = -17.5
        while y < -2.6: L = rng.uniform(.8, 1.3); g.box((s * 1.36, y + L / 2, .03), (.20, L - .01, .22), mats.stone('grey'), tint=rng.uniform(), bevel=.02); y += L
    g.build(c); w = Builder('粉牆'); [wall(w, a, q, 3.0, rng) for a, q in (((-11.4, -17), (-11.4, 16)), ((11.4, -17), (11.4, 16)))]; w.build(c)
    P = lambda x, y, dz=0: (x, y, float(ground(np.array(x), np.array(y))) + dz)
    plants.put(c, plants.haitang('海棠', 4, 6.8), P(4.6, -5.2, .30), .6, 1.0)
    B = [plants.banana('芭蕉%d' % i, i, h) for i, h in enumerate((2.9, 2.4, 3.3, 2.0))]
    for x, y, k, s in ((-5.6, -5.4, 0, 1.0), (-4.6, -6.5, 1, 1.0), (-6.7, -6.6, 2, 1.0), (-5.4, -7.5, 3, 1.0), (-6.9, -4.5, 1, 1.1), (-4.3, -4.6, 3, 1.1), (-7.4, -8.2, 0, .85)): plants.put(c, B[k], P(x, y, .30), rng.uniform(0, 6.28), s)
    A, D = (-7.4, -3.0, -9.0, -3.4), (2.7, 7.4, -8.8, -2.8); S = tingyuan.stock(); ba = [(-5.6, -5.4), (-4.6, -6.5), (-6.7, -6.6), (-5.4, -7.5), (-6.7, -4.5), (-4.3, -4.6), (-6.8, -8.2)]   # 「院中點襯幾塊山石，一邊種著數本芭蕉，那一邊乃是一棵西府海棠」
    tingyuan.bed(c, *A, rng, S, [(-3.8, -8.1, 2.4, 3), (-5.3, -8.5, 1.4, 5)], 'mu', 2, [(x, y, .25) for x, y in ba], kind='white'); tingyuan.bed(c, *D, rng, S, [(3.6, -7.8, 1.8, 7), (6.4, -7.9, 2.6, 3), (6.6, -3.7, 1.3, 5)], 'mu', 6, [(4.6, -5.2, .35)], kind='white')
    tingyuan.floor(c, [(-7.5, 7.5, -15.5, -.5)], [(-1.5, 1.5, -18, 0), A, D, (-7.75, 7.75, -2.4, 0)]); [tingyuan.vat(c, s * 2.3, -3.2) for s in (-1, 1)]
    plants.crane(c, P(-2.2, -7.4, .08), -2.5, 'alert', .92); plants.crane(c, P(-1.95, -4.6, .08), -.5, 'alert', 1.0)
    f = Builder('落花'); n = 4200; a, r = rng.uniform(0, 6.283, n), 3.6 * np.sqrt(rng.uniform(0, 1, n)); q = np.stack([4.5 + r * np.cos(a), -5.4 + r * np.sin(a)], 1); z = np.maximum(ground(q[:, 0], q[:, 1]) + .025, np.where((q[:, 0] > 2.7) & (q[:, 0] < 7.4) & (q[:, 1] > -8.8) & (q[:, 1] < -2.8), .355, .062)); t = rng.uniform(0, 6.283, n); d = np.stack([np.cos(t), np.sin(t), rng.uniform(-.1, .3, n)], 1); v, F = plants._leaves(np.column_stack([q, z]), d, np.tile(V(0, 0, 1), (n, 1)), np.full(n, .019), np.full(n, .016), rng); f.add(v, F, mats.haitang(), np.repeat(rng.uniform(0, .5, n), 8)); f.build(c)
    W = [plants.willow('院柳%d' % i, h, i + 21, 520) for i, h in enumerate((9.5, 8.6))]
    for i, (x, y) in enumerate(((-13.5, -6), (13.6, 1), (-13.8, 5), (13.4, -10), (-10, 18), (3, 19), (11, 18))): plants.put(c, W[i % 2], (x, y, 0), rng.uniform(0, 6.28), 1.1)
    T = plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0')
    for x, y, k, s in ((-17, 9, 0, 2.3), (17, 9, 1, 2.6), (-7, 21, 1, 2.8), (8, 22, 0, 2.6), (-18, -3, 1, 2.2), (18, -5, 0, 2.2), (0, 25, 1, 3)): plants.put(c, T[k], (x, y, 0), rng.uniform(0, 6.28), s)
    J = plants.scan('jacaranda_tree', 'jacaranda_tree_LOD0')
    for x, y, s in ((-13, 21, .78), (-2, 26, .92), (10, 22, .80), (20, 17, .74), (-23, 14, .74), (24, 4, .6), (-24, 0, .6)): plants.put(c, J[0], (x, y, -.2), rng.uniform(0, 6.28), s)
    lit = [plants.litter('院落叶%d' % i, i + 50, 16, .5) for i in range(3)]
    for _ in range(160): x, y = rng.uniform(-7.4, 7.4), rng.uniform(-16, -2.6); plants.put(c, lit[rng.integers(3)], (x, y, max(P(x, y)[2], .06) + .01), rng.uniform(0, 6.28), .6)
    return c
