"""蘅蕪苑。第十七回：「迎面突出插天的大玲瓏山石來……一株花木也無。只見許多异草……或垂山巔，或穿石隙，甚至垂檐繞柱」「五間清廈連著卷棚，四面出廊，綠窗油壁」；第四十回：「都結了實，似珊瑚豆子一般」。"""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection, unit
from ..lib import mats, plants, kit
from .cuizhang import cast
def path_x(y): return 3.4 + .8 * np.sin((y + 14) * .35)
def ground(x, y): return .05 * np.sin(x * .9) * np.sin(y * .7) + .07 * (1 - np.exp(-np.maximum(np.abs(x - path_x(y)) - .5, 0) * 2))

def build(coll, rng, eye):
    c = collection('蘅蕪苑', coll); X = np.arange(6) * 2.75 - 6.875; kit.hall(c, X, .8, 2.4, 7.4, .60, 3.2, rng, 'green', 'green', 'lantern', 'rolled', 2.5, over=1.2, plaq='蘅芷清芬', glass='green'); g = Builder('苔地'); x, y = np.meshgrid(np.linspace(-26, 26, 240), np.linspace(-26, 24, 240), indexing='ij'); g.grid(np.stack([x, y, ground(x, y)], -1), mats.moss_dark()); g.build(c)
    from .xiaoxiang import pebbles
    p = Builder('曲徑'); pebbles(p, -19, -1.2, .50, rng, path_x, ground); p.build(c)
    for s in (-1, 1): kit.gallery(c, (s * 9.2, -15), (s * 9.2, 1.2), .40, rng, 1.9, 2.75, 'green', (s > 0, s < 0))
    w = Builder('水磨磚牆')
    for s in (-1, 1): w.box((s * 11.6, -2, 1.45), (.42, 34, 3.1), mats.brick()); w.beam((s * 11.6, -19, 3.05), (s * 11.6, 15, 3.05), .62, .14, mats.tile(), bevel=.02)
    w.build(c); R = plants.pale_rocks(plants.scan('rock_moss_set_01') + plants.scan('rock_moss_set_02'), .75, .5); dim = [max(o.dimensions) for o in R]
    for px, py, h, r0 in ((-1.8, -6.2, 5.6, 1.7), (-3.4, -5.7, 5.0, 1.6), (-.6, -5.6, 4.4, 1.2), (-5.9, -6.4, 4.2, 1.3), (.2, -7.0, 3.6, 1.1), (-2.8, -7.6, 3.4, 1.3), (-7.2, -5.2, 2.8, .9), (-4.8, -8.0, 2.2, 1.0), (1.2, -5.8, 2.0, .7)):
        z = -.1
        while z < h:
            f = z / h
            for _ in range(3 if f < .5 else 2): i = int(rng.integers(len(R))); s = rng.uniform(1.7, 2.6) * (1 - .22 * f) / dim[i]; a = rng.uniform(0, 6.283); q = r0 * (1 - f) ** .8 * .7; plants.rock_at(c, R[i], (px + q * math.cos(a), py + q * math.sin(a), z + .4 - .5 * f), (math.pi / 2 * (rng.uniform() < .85) + rng.normal(0, .22), rng.normal(0, .22), rng.uniform(0, 6.28)), s)
            z += rng.uniform(.6, .85)
    for _ in range(26):
        x, y = rng.uniform(-8, 7.6), rng.uniform(-12.5, -1.6); i = int(rng.integers(len(R)))
        if abs(x - path_x(y)) > 1.15 and math.hypot(x - eye[0], y - eye[1]) > 3: plants.rock_at(c, R[i], (x, y, .12), (rng.normal(0, .4), rng.normal(0, .4), rng.uniform(0, 6.28)), rng.uniform(.4, 1.3) / dim[i])
    bpy.context.view_layer.update(); b = Builder('异草仙藤'); rays = 260000; ex, ey, ez = eye; tx, tz = rng.uniform(-9.5, 10.5, rays), rng.uniform(-.4, 6.6, rays); ty = np.full(rays, -5.0); ty[tx > 7.4] = -9; o = np.stack([tx + rng.normal(0, .8, rays), np.full(rays, -15.5), tz + rng.uniform(0, 1.2, rays)], 1); d = unit(np.stack([tx, ty + 8, tz], 1) - o); m = np.sin(tx * 1.1 + 1.2 * np.sin(tz)) * .5 + np.sin(tz * 1.3 + tx * .5) * .5 + rng.normal(0, .15, rays); k = m > .10; h = cast(rng, int(k.sum()), o[k].tolist(), d[k].tolist()); h = h[h[:, 1] < 3]; p, nn = h[:, :3], unit(h[:, 3:]); face = (nn * unit(p - np.array(eye))).sum(1) > 0; nn[face] *= -1; rock = (p[:, 0] < 2.4) & (p[:, 1] < -3.2) & (p[:, 2] > .15); q = np.sin(p[:, 0] * 2.3 + p[:, 2] * 1.4) + np.sin(p[:, 0] * .9 + 1.3) + rng.normal(0, .2, len(p)); eave = ~rock & (((p[:, 1] < -7) & (p[:, 0] > 7) & (p[:, 2] > .5)) | ((p[:, 1] > -1.4) & (p[:, 2] > 3.35))) & (q > .75); gnd = ~rock & (p[:, 2] < .14) & (np.abs(p[:, 0] - path_x(p[:, 1])) > .66) & (rng.uniform(size=len(p)) < .8); S = rock | eave | gnd; p, nn = p[S], nn[S]; n = len(p); print('leaves', n)
    dd = V(0, 0, -.8) + rng.normal(0, .6, (n, 3)); dd = dd - nn * (dd * nn).sum(1)[:, None] * .8 + nn * .2; big = rng.choice([.7, 1.0, 1.45], n); v, f = plants._leaves(p + nn * rng.uniform(.01, .09, n)[:, None], dd, nn, rng.uniform(.05, .09, n) * big, rng.uniform(.035, .06, n) * big, rng, .12, .4); b.add(v, f, mats.ivy(), np.repeat(rng.uniform(0, 1, n), 8), True)
    hi = np.where((p[:, 2] > 1.5) & (nn[:, 2] < .5))[0]; octa = V(1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1).reshape(6, 3); of = np.array([[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]); BP = []
    for i in rng.choice(hi, min(620, len(hi)), False):
        L = min(rng.uniform(.4, 1.9), p[i, 2] - .5); u = np.linspace(0, 1, 11); s = p[i] + nn[i] * (.10 + .10 * u[:, None]) - V(0, 0, 1) * (L * u)[:, None] + np.stack([.05 * np.sin(u * 5 + i), .03 * np.cos(u * 4 + i), 0 * u], 1); b.tube(s, .005, mats.lacquer('raw'), 4, .5, False); m = int(L * 30); t = rng.integers(0, 11, m); a = rng.uniform(0, 6.283, m); v, f = plants._leaves(s[t] + rng.normal(0, .012, (m, 3)), np.stack([np.cos(a), np.sin(a), rng.uniform(-1.1, -.2, m)], 1), rng.normal(0, .4, (m, 3)) + V(0, -.4, .8), rng.uniform(.05, .09, m), rng.uniform(.03, .055, m), rng, .12, .4); b.add(v, f, mats.ivy(), np.repeat(rng.uniform(.3, 1, m), 8), True)
        if rng.uniform() < .55: e = s[rng.integers(4, 11, 3)]; [BP.append(w_ + np.stack([rng.normal(0, .020, 11), rng.normal(0, .020, 11), -rng.uniform(0, .11, 11)], 1)) for w_ in e]
    BP = np.concatenate(BP); Q = (BP[:, None] + octa[None] * .0115).reshape(-1, 3); b.add(Q, (of[None] + np.arange(len(BP))[:, None, None] * 6).reshape(-1, 3), mats.berry(), .5, True); b.build(c); fe = plants.scan('fern_02'); gr = plants.scan('grass_medium_02')
    for _ in range(3000):
        x, y = rng.uniform(-8, 8), rng.uniform(-17, -.6)
        if abs(x - path_x(y)) < .66 or math.hypot(x - ex, y - ey) < 1.1: continue
        s = fe if rng.uniform() < .35 else gr; plants.put(c, s[rng.integers(len(s))], (x, y, float(ground(x, y))), rng.uniform(0, 6.28), rng.uniform(.5, 1.0))
    T = plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0'); J = plants.scan('jacaranda_tree', 'jacaranda_tree_LOD0')
    for x, y, s in ((-10, 20, .75), (2, 24, .9), (13, 19, .75), (-22, 8, .7), (23, 6, .7)): plants.put(c, J[0], (x, y, 0), rng.uniform(0, 6.28), s)
    for i in range(14): plants.put(c, T[i % 2], (rng.choice([-1, 1]) * rng.uniform(14, 22), rng.uniform(-12, 18), 0), rng.uniform(0, 6.28), rng.uniform(1.8, 2.6))
    return c
