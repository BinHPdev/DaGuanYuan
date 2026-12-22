"""The pool, banks, planting and backdrop around 沁芳亭. 堤上柳、池中莲、岸上山石。"""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection
from ..lib import mats, arch, plants

def shore(x, y):
    """Signed distance-like field: negative in water. East-west stream swelling to a pool around the bridge."""
    w = 9.0 + 5.5 * np.exp(-((x - 10) / 17) ** 2) + 1.6 * np.sin(x * .21 + .8) + .9 * np.sin(x * .47) ; w = np.where(np.abs(x) < 5.5, 12.4, w); yc = 2.6 * np.sin(x * .045); return np.maximum(np.abs(y - yc * np.clip((np.abs(x) - 8) / 20, 0, 1)) - w, (np.abs(x + 12) - 44) * .8)
def ground(x, y):
    d = shore(x, y); from_ = np.clip(d, -4, 60); z = np.where(d < 0, d * .55 - .10, .78 * (1 - np.exp(-np.maximum(d, 0) * 1.5)) - .10 + .022 * np.maximum(d - 2, 0)); z = z + .10 * np.sin(x * .7 + y * .4) * np.sin(y * .55 - x * .2) * np.clip(d / 2, 0, 1)
    hill = lambda cx, cy, r, h: h * np.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / r ** 2)); return z + (hill(-30, 38, 17, 3.6) + hill(26, 46, 20, 4.4) + hill(-44, -30, 16, 3)) * np.clip(d / 6, 0, 1)

def build(coll, rng, eye):
    c = collection('沁芳池', coll); n = 420; g = np.linspace(-1, 1, n); xs = 95 * np.sign(g) * np.abs(g) ** 1.5; X, Y = np.meshgrid(xs, xs * .95, indexing='ij'); b = Builder('地'); b.grid(np.stack([X, Y, ground(X, Y)], -1), mats.earth(), .5, True, False); t = b.build(c); 
    w = Builder('水'); w.grid(np.stack([*np.meshgrid(np.linspace(-95, 95, 2), np.linspace(-60, 60, 2), indexing='ij'), np.zeros((2, 2))], -1), mats.water(), .5, False, False); w.build(c)
    P = lambda x, y, dz=0: (x, y, float(ground(np.array(x), np.array(y))) + dz); eye = np.array(eye[:2])
    # 白石為欄，環抱池沿: dressed quay with balustrade flanking both bridgeheads
    q = Builder('池岸石栏')
    for s in (-1, 1):
        for sx in (-1, 1):
            a, e = V(sx * 2.75, s * 14.9, .72), V(sx * 11.5, s * 14.1, .72); k = V(sx * 15.6, s * 14.9, .74); arch.balustrade(q, [a, e, k], rng=rng)
            for u, v in ((a, e), (e, k)): q.beam(u - V(0, s * .02, .10), v - V(0, s * .02, .10), .52, .20, mats.stone('white'), bevel=.025); q.beam(u - V(0, 0, .85), v - V(0, 0, .85), .44, 1.35, mats.ashlar())
    q.build(c)
    near = lambda p, r: np.hypot(p[0] - eye[0], p[1] - eye[1]) < r
    # scanned boulders along the natural part of the shore
    big = plants.scan('namaqualand_boulder_02') + plants.scan('namaqualand_boulder_03') + plants.scan('namaqualand_boulder_04') + plants.scan('boulder_01'); mossy = plants.scan('rock_moss_set_01') + plants.scan('rock_moss_set_02')
    x = -60.0
    while x < 60:
        for s in (-1, 1):
            if abs(x) < 16.4 : continue
            for y in np.linspace(3, 24, 400):
                if shore(np.array(x), np.array(s * y)) > -.25: break
            if near((x, s * y), 4.5): continue
            src = mossy[rng.integers(len(mossy))] if rng.uniform() < .82 else big[rng.integers(len(big))]; sc = rng.uniform(.35, .85); plants.put(c, src, P(x, s * (y + rng.uniform(-.3, .5)), -.22 * sc), rng.uniform(0, 6.28), sc, rng.normal(0, .16, 2))
            if rng.uniform() < .8: plants.put(c, mossy[rng.integers(len(mossy))], P(x + rng.uniform(-.8, .8), s * (y - rng.uniform(.3, 1.0)), -.02), rng.uniform(0, 6.28), rng.uniform(.18, .42), rng.normal(0, .2, 2))
        x += rng.uniform(.8, 1.6)
    # ground cover, dense near the lens and near the shore
    grass = plants.scan('grass_medium_01', 'large|mid|tall'); g2 = plants.scan('grass_medium_02'); weed = plants.scan('fern_02') + plants.scan('shrub_03') + plants.scan('shrub_04'); low = plants.scan('weed_plant_02')
    N = 26000; pts = np.stack([rng.uniform(-62, 62, N), rng.uniform(-34, 40, N)], 1); d = shore(pts[:, 0], pts[:, 1]); dist = np.hypot(*(pts - eye).T); keep = (d > .15) & (rng.uniform(size=N) < np.clip(26 / np.maximum(dist, 1), .22, 1) * np.where(d < 3, 1, .75)) & ~((np.abs(pts[:, 0]) < 2.9) & (np.abs(pts[:, 1]) > 11)); pts = pts[keep]; z = ground(pts[:, 0], pts[:, 1]); clump = np.sin(pts[:, 0] * .9) * np.sin(pts[:, 1] * 1.1 + 1) + rng.normal(0, .5, len(pts))
    for (x, y), zz, k in zip(pts, z, clump):
        r = rng.uniform(); src = weed if r < .035 else low if r < .16 else (g2 if k > .35 else grass); plants.put(c, src[rng.integers(len(src))], (x, y, zz - .015), rng.uniform(0, 6.28), rng.uniform(1.0, 1.9) if src is not weed else rng.uniform(.7, 1.3), rng.normal(0, .08, 2))
    # willows on the embankment
    W = [plants.willow('柳%d' % i, H, i + 3, n) for i, (H, n) in enumerate(((8.6, 760), (7.6, 640), (9.4, 820)))]
    for i, (x, y, r, s) in enumerate(((24, -14.2, .4, .92), (-19, -15.6, 2.2, 1.0), (22, 16.8, 3.9, 1.05), (-17.5, 17, 5.2, 1.0), (-30, 14, 1.1, 1.0), (33, 14.5, .2, .95), (-40, -13.5, 4.4, 1.0), (11, 19.5, 2.6, .9), (-9.5, 20.5, 5.8, .95), (47, 13, 3.0, 1.0), (-52, 13, 3.0, 1.0))): plants.put(c, W[i % 3], P(x, y), r, s)
    # broadleaf trees behind
    T = plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0'); J = plants.scan('jacaranda_tree', 'jacaranda_tree_LOD0'); S = plants.scan('searsia_lucida', '_[a-e]_LOD0') + plants.scan('shrub_02')
    for x, y, k, s in ((-13, 24, 0, 1.7), (15, 25, 1, 2.1), (6, 27, 0, 2.0), (-24, 23, 1, 2.2), (28, 24, 0, 1.9), (-4, 30, 1, 2.3), (20, 32, 0, 2.2), (-33, 26, 0, 2.0), (38, 27, 1, 2.4), (-15, 34, 0, 2.4), (-46, 24, 1, 2.3), (50, 26, 0, 2.3), (-26, -24, 0, 1.9), (30, -26, 1, 2.0)): plants.put(c, T[k], P(x, y, -.1), rng.uniform(0, 6.28), s)
    for x, y, s in ((-8, 44, .62), (14, 48, .7), (-34, 46, .75), (36, 50, .7), (58, 42, .66), (-60, 40, .7), (0, 60, .8), (-22, 62, .8), (24, 66, .85), (48, 66, .8), (-48, 62, .8), (70, 30, .7), (-72, 28, .7)): plants.put(c, J[0], P(x, y, -.2), rng.uniform(0, 6.28), s)
    for i in range(150):
        x, y = rng.uniform(-90, 78), rng.uniform(21, 66) * (1 if rng.uniform() < .82 else -1)
        if abs(x) < 5 and abs(y) < 34 or near((x, y), 16): continue
        if abs(y) > 44 and rng.uniform() < .35: plants.put(c, J[0], P(x, y, -.2), rng.uniform(0, 6.28), rng.uniform(.5, .78))
        else: plants.put(c, T[rng.integers(2)], P(x, y, -.1), rng.uniform(0, 6.28), rng.uniform(1.6, 2.7))
    for i in range(46): x = rng.uniform(-90, -24); y = rng.uniform(-30, 30); (float(shore(np.array(x), np.array(y))) > 2) and plants.put(c, T[rng.integers(2)], P(x, y, -.1), rng.uniform(0, 6.28), rng.uniform(1.7, 2.6))
    for _ in range(700):
        x, y = rng.uniform(-75, 65), rng.uniform(15, 48) * (1 if rng.uniform() < .8 else -1); d = float(shore(np.array(x), np.array(y)))
        if d > 1.6 and not (abs(x) < 4) and (d < 4 and rng.uniform() < .35 or d > 9): plants.put(c, S[rng.integers(len(S))], P(x, y, -.05), rng.uniform(0, 6.28), rng.uniform(.7, 1.5))
    # lotus beds: a near drift at frame right, others under the far bank
    L = []
    for cx, cy, rx, ry, n in ((14.5, -10.6, 3.6, 1.5, 120), (21, 8.6, 8, 2.8, 330), (-14, 9.5, 6, 2.2, 220), (11, 11.4, 3, 1.0, 70)):
        a, r = rng.uniform(0, 6.28, n), np.sqrt(rng.uniform(0, 1, n)); X, Y = cx + rx * r * np.cos(a), cy + ry * r * np.sin(a); L += [(x, y) for x, y in zip(X, Y) if shore(np.array(x), np.array(y)) < -.5]
    plants.lotus_bed(c, L, rng); return c
