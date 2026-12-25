"""藕香榭。第三十八回：「蓋在池中，四面有窗，左右有曲廊可通，亦是跨水接岸，後面又有曲折竹橋暗接」。
Origin = centre of the water hall, water at z=0. The bamboo bridge is on -y; the camera stands beside its landing."""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection
from ..lib import mats, arch, roof, plants, kit
from .qinfang import plaque
F = 1.05

def shore(x, y):
    """Negative in the pond."""
    return np.maximum(np.maximum(np.abs(x) - 25 - 2 * np.sin(y * .23), y - 21 - 1.8 * np.sin(x * .19 + 1)), -y - 18.6 - 1.4 * np.sin(x * .27 + 2.2))
def ground(x, y):
    d = shore(x, y); z = np.where(d < 0, np.maximum(d * .5, -2.2) - .08, .62 * (1 - np.exp(-np.maximum(d, 0) * 1.3)) - .08 + .03 * np.maximum(d - 1, 0)); hill = lambda cx, cy, r, h: h * np.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / r ** 2)); return z + .07 * np.sin(x * .8 + y * .5) * np.clip(d, 0, 1) + (hill(-20, 44, 17, 6.5) + hill(22, 50, 21, 5.0)) * np.clip(d / 6, 0, 1)

def waterhall(c, rng):
    b = Builder('藕香榭'); X, Y = [-4.8, -1.6, 1.6, 4.8], [-3.5, -1.25, 1.25, 3.5]; H = 3.25; top = F + H; st, wh = mats.stone('grey'), mats.stone('white')
    for x in X:
        for y in Y:
            for k in range(4): b.box((x, y, -1.6 + .62 * k + .31), (.50 - .015 * k, .50 - .015 * k, .61), st, tint=rng.uniform(), bevel=.03)
            if abs(x) > 4 or abs(y) > 3: arch.column(b, x, y, F, top, .14, 'red', 'white')
    b.box((0, 0, F - .06), (10.7, 8.1, .10), mats.paving())
    for s in (-1, 1):
        for i in range(8): b.box((-5.35 + 10.7 * (i + .5) / 8, s * 4.0, F - .11), (10.7 / 8 - .01, .42, .24), wh, tint=rng.uniform(), bevel=.02)
        for i in range(6): b.box((s * 5.3, -3.8 + 7.6 * (i + .5) / 6, F - .11), (.42, 7.6 / 6 - .01, .24), wh, tint=rng.uniform(), bevel=.02)
    for i in range(3):
        for s in (-1, 1):
            kit.frieze(b, (X[i], s * 3.5), (X[i + 1], s * 3.5), top); kit.frieze(b, (s * 4.8, Y[i]), (s * 4.8, Y[i + 1]), top)
            if i != 1 or s > 0: kit.bench(b, (X[i], s * 3.5), (X[i + 1], s * 3.5), (0, s), F, 'red')
            if i != 1: kit.bench(b, (s * 4.8, Y[i]), (s * 4.8, Y[i + 1]), (s, 0), F, 'red')
    ix, iy = 3.35, 2.15  # the glazed room, windows on all four sides
    for s in (-1, 1):
        for x in (-ix, -1.15, 1.15, ix): arch.column(b, x, s * iy, F, top + .3, .10, 'red', 'grey')
        for u, v, door in ((-ix, -1.15, 0), (-1.15, 1.15, 1), (1.15, ix, 0)):
            p, q = ((u, s * iy), (v, s * iy)) if s < 0 else ((v, s * iy), (u, s * iy)); sg = 1 if q[0] > p[0] else -1; p, q = (p[0] + sg * .1, p[1]), (q[0] - sg * .1, q[1])
            if not (door and s < 0): kit.leafed(b, p, q, F + (.05 if door else .62), F + 2.55, 'red', 4, 'warm', .34 if door else 0, 'ice')
            if not door: b.beam((*p, F + .30), (*q, F + .30), .14, .60, mats.lacquer('dark'), bevel=.01)
            kit.pane(b, p, q, F + 2.62, top - .02, 'red', 'lantern')
        for u, v in ((-iy, -.7), (-.7, .7), (.7, iy)):
            p, q = ((s * ix, u + .08), (s * ix, v - .08)); p, q = (p, q) if s > 0 else (q, p)
            if u != -.7: kit.leafed(b, p, q, F + .62, F + 2.55, 'red', 2, 'warm', 0, 'ice'); b.beam((*p, F + .30), (*q, F + .30), .14, .60, mats.lacquer('dark'), bevel=.01)
            kit.pane(b, p, q, F + 2.62, top - .02, 'red', 'lantern')
    b.box((0, 0, top + .42), (9.5, 6.9, .05), mats.lacquer('dark')); n = 9
    for s in (-1, 1): b.beam((-5, s * 3.5, top + .04), (5, s * 3.5, top + .04), .26, .10, mats.lacquer('red')); b.beam((s * 4.8, -3.7, top + .04), (s * 4.8, 3.7, top + .04), .26, .10, mats.lacquer('red')); [arch.dougong(b, (-4.8 + 9.6 * k / 12, s * 3.5, top + .09), (0, s), 1, .9) for k in range(13)]; [arch.dougong(b, (s * 4.8, -3.5 + 7 * k / 9, top + .09), (s, 0), 1, .9) for k in range(1, 9)]
    from . import shinei
    shinei.furnish('藕香榭', c, -ix + .1, ix - .1, -iy + .1, iy - .1, F, H)
    b.build(c); arch.flush_painted(b, c); r = Builder('榭顶'); roof.hipgable(r, 12.3, 9.7, 3.0, 0, rng, .62, .42, 4); r.build(c, (0, 0, top + .16)); plaque(c, '藕香榭', (0, -3.74, top - .36), 0, 1.7, .52)

def sills(c):
    """The landings between the hall and its two galleries: 「左右有曲廊可通」."""
    b = Builder('廊口')
    for s in (-1, 1):
        b.box((s * 5.93, 0, F - .06), (.96, 2.0, .10), mats.paving())
        for e in (-1, 1): b.box((s * 5.93, e * 1.07, F - .10), (.96, .26, .22), mats.stone('grey'), bevel=.02); kit.bench(b, (s * 5.42, e * .95), (s * 6.42, e * .95), (0, e), F, 'red')
    b.build(c)

def build(coll, rng, eye):
    c = collection('藕香榭', coll); waterhall(c, rng)
    for s in (-1, 1):  # 左右曲廊，跨水接岸
        P = [(s * 6.4, 0), (s * 12.0, 0), (s * 15.4, 4.2 if s > 0 else 3.4), (s * 22.5, 5.4 if s > 0 else 4.2), (s * 27.5, 5.4 if s > 0 else 4.2)]
        for i in range(4): kit.gallery(c, P[i], P[i + 1], F, rng, 1.9, 2.75, 'red', (True, True), True, 1.7, 0, .55)
    kit.bamboo_bridge(c, [(4.2, -20.2), (4.2, -14.6), (-.9, -12.4), (-.9, -8.4), (0, -4.0)], .86, rng)
    n = 380; g = np.linspace(-1, 1, n); xs = 95 * np.sign(g) * np.abs(g) ** 1.5; X, Y = np.meshgrid(xs, xs, indexing='ij'); t = Builder('地'); t.grid(np.stack([X, Y, ground(X, Y)], -1), mats.earth()); t.build(c); w = Builder('水'); w.grid(np.stack([*np.meshgrid(np.linspace(-60, 60, 2), np.linspace(-40, 40, 2), indexing='ij'), np.zeros((2, 2))], -1), mats.water(), .5, False); w.build(c)
    P = lambda x, y, dz=0: (x, y, float(ground(np.array(float(x)), np.array(float(y)))) + dz); D = lambda x, y: float(shore(np.array(float(x)), np.array(float(y)))); far = lambda x, y, r: math.hypot(x - eye[0], y - eye[1]) > r; view = lambda x, y: y < -2 and abs((x - eye[0]) - (y - eye[1]) * -.42) < 1.6 + (y - eye[1]) * .40
    R = plants.scan('rock_moss_set_01') + plants.scan('rock_moss_set_02')
    for _ in range(420):
        x, y = rng.uniform(-30, 30), rng.uniform(-22, 25); d = D(x, y)
        if abs(d) < .55 and far(x, y, 2.4) and not (2.6 < x < 5.8 and y < 0): plants.put(c, R[rng.integers(len(R))], P(x, y, -.1), rng.uniform(0, 6.28), rng.uniform(.22, .62), rng.normal(0, .2, 2))
    RD = [plants.reeds('芦苇%d' % i, i, 34, h) for i, h in enumerate((2.0, 2.5, 1.7))]; m = 0
    for _ in range(4000):
        x, y = rng.uniform(-29, 29), rng.uniform(-22, 24); d = D(x, y)
        if not -2.0 < d < .5 or not far(x, y, 1.7) or (2.7 < x < 5.7 and y < -10) or math.sin(x * .55 + y * .3) + rng.normal(0, .3) < .05 or (y < 0 and view(x, y) and y < -14): continue
        plants.put(c, RD[rng.integers(3)], (x, y, max(P(x, y)[2], -.6) + .35), rng.uniform(0, 6.28), rng.uniform(.8, 1.15)); m += 1
        if m > 330: break
    L = []
    for cx, cy, rx, ry, k in ((-9.5, -9.5, 6.5, 3.6, 330), (10.5, -8.5, 5.2, 3.0, 260), (-16, -3.5, 4, 2.4, 130), (17, -2.5, 4.5, 3, 150), (1.8, -15.5, 1.7, 1.6, 26), (0, 13, 14, 3, 200)):
        a, r = rng.uniform(0, 6.283, k), np.sqrt(rng.uniform(0, 1, k)); L += [(u, v) for u, v in zip(cx + rx * r * np.cos(a), cy + ry * r * np.sin(a)) if D(u, v) < -.6 and not (-1.9 < u < 1 and -13 < v < -4)]
    plants.lotus_bed(c, L, rng, .6); gr = plants.scan('grass_medium_01', 'large|mid|tall') + plants.scan('grass_medium_02'); sh = plants.scan('shrub_02') + plants.scan('searsia_lucida', '_[a-e]_LOD0')
    N = 24000; q = np.stack([rng.uniform(-50, 50, N), rng.uniform(-30, 55, N)], 1); d = shore(q[:, 0], q[:, 1]); dist = np.hypot(*(q - np.array(eye[:2])).T); q = q[(d > .1) & (dist > 1.0) & (rng.uniform(size=N) < np.clip(24 / dist, .25, 1))]
    for x, y in q: plants.put(c, gr[rng.integers(len(gr))], P(x, y, -.015), rng.uniform(0, 6.28), rng.uniform(1, 1.8))
    for _ in range(520):
        x, y = rng.uniform(-60, 60), rng.uniform(-6, 62)
        if D(x, y) > 1.5 and not (y < 8 and abs(x) < 30): plants.put(c, sh[rng.integers(len(sh))], P(x, y, -.05), rng.uniform(0, 6.28), rng.uniform(.7, 1.5))
    T = plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0'); J = plants.scan('jacaranda_tree', 'jacaranda_tree_LOD0'); W = [plants.willow('柳%d' % i, h, i + 31, 620) for i, h in enumerate((8.6, 9.4))]
    for x, y, k in ((11.2, -17.4, 1), (12.6, -16.8, 0), (12.0, -18.3, 2), (1.2, -18.8, 2), (.2, -18.2, 1), (-1.4, -18.6, 0), (14.4, -15.4, 1)): plants.put(c, RD[k], (x, y, 0), rng.uniform(0, 6.28), rng.uniform(.8, 1.0))
    for x, y, i in ((-28, 9, 0), (28.5, 10, 1), (-13, 24, 1), (12, 24.5, 0), (-30, -7, 1), (30, -6, 0), (22, 23, 1)): plants.put(c, W[i], P(x, y), rng.uniform(0, 6.28), 1.0)
    for i in range(60):
        x = rng.uniform(-44, 44); y = rng.uniform(26, 36); plants.put(c, T[rng.integers(2)], P(x, y, -.1), rng.uniform(0, 6.28), rng.uniform(1.4, 2.3))
    for i in range(130):
        x, y = rng.uniform(-85, 85), rng.uniform(25, 85) if i < 95 else rng.uniform(-10, 25)
        if D(x, y) < 4: continue
        if y > 48 and rng.uniform() < .4: plants.put(c, J[0], P(x, y, -.2), rng.uniform(0, 6.28), rng.uniform(.5, .75))
        else: plants.put(c, T[rng.integers(2)], P(x, y, -.1), rng.uniform(0, 6.28), rng.uniform(1.6, 2.6))
    return c
