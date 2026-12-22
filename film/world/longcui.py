"""櫳翠庵。第四十九回：「順著山腳剛轉過去，已聞得一股寒香拂鼻……恰是妙玉門前櫳翠庵中有十數株紅梅如胭脂一般，映著雪色，分外顯得精神」。
Gate faces -y on a rise; hills enclose it on three sides."""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection
from ..lib import mats, arch, roof, plants, kit
from .qinfang import plaque
sm = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
def path_x(y): return 2.6 * np.sin((y + 3) * .16) * sm(-(y + 3) / 6)
def ground(x, y):
    h = lambda cx, cy, r, a: a * np.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / r ** 2)); return 1.5 * sm((y + 11) / 8) + h(-24, 20, 14, 9) + h(24, 24, 15, 11) + h(0, 44, 22, 14) + h(-19, -7, 7, 2.6) + h(20, -4, 8, 3.2) + .12 * np.sin(x * .5 + 1) * np.sin(y * .45) + .16 * (1 - np.exp(-np.maximum(np.abs(x - path_x(y)) - .8, 0) * 1.6))

def build(coll, rng, eye):
    c = collection('櫳翠庵', coll); roof.SNOW = .085; Z = 1.5; g = Builder('雪地'); X, Y = np.meshgrid(np.linspace(-55, 55, 420), np.linspace(-30, 70, 380), indexing='ij'); H = ground(X, Y); g.grid(np.stack([X, Y, H + .02 * np.sin(X * 2.1 + Y) * np.sin(Y * 1.7)], -1), mats.snow()); g.build(c)
    b = Builder('山門'); b.box((0, 0, Z - .1), (5.8, 4.4, .5), mats.stone('grey'), bevel=.03); F = Z + .15; top = F + 3.3
    for s in (-1, 1): b.box((s * 2.0, 0, F + 1.65), (1.5, 3.0, 3.3), mats.plaster(F)); b.box((s * 2.0, 0, F + .45), (1.58, 3.08, .9), mats.brick()); b.beam((s * 1.2, -1.35, F), (s * 1.2, -1.35, top), .20, .20, mats.lacquer('dark'), up=(1, 0, 0), bevel=.02); kit.leafed(b, (s * 1.12, -1.2) if s < 0 else (1.10, .0), (s * 1.10, .0) if s < 0 else (1.12, -1.2), F, F + 2.5, 'dark', 1, 'warm', .5, 'step')
    b.beam((-1.2, -1.35, F + 2.62), (1.2, -1.35, F + 2.62), .18, .22, mats.lacquer('dark')); kit.frieze(b, (-2.7, -1.55), (2.7, -1.55), top, 'green', .22); [arch.dougong(b, (-2.6 + 5.2 * k / 7, -1.55, top + .02), (0, -1), 1, .9) for k in range(8)]; b.beam((-2.8, -1.55, top), (2.8, -1.55, top), .2, .12, mats.lacquer('dark')); b.build(c); arch.flush_painted(b, c); r = Builder('山門頂'); roof.hipgable(r, 7.8, 5.6, 1.9, 0, rng, .5, .34, 3); r.build(c, (0, 0, top + .28)); plaque(c, '櫳翠庵', (0, -1.78, top - .62), 0, 1.75, .56)
    w = Builder('庵牆')
    for s in (-1, 1):
        x, y = 2.7, .2
        for i in range(4): kit.garden_wall(w, (s * x, y), (s * (x + 4.4), y + .35 * i), float(ground(np.array(s * (x + 2.2)), np.array(y))) - .1, rng, 2.9, .8); x += 4.4; y += .35 * i
    w.build(c); kit.tower(c, (0, 12.5, 0), [(12.2, 7.6, 3.7, 'full')], rng, Z + .7, 5, 3, 'lit', ('苦海慈航', 0), 2.8, 1.3, 'lantern', 4); f = Builder('殿基'); f.box((0, 12.5, Z), (14, 9.6, 1.35), mats.ashlar()); f.build(c)
    for x in (-3.5, 0, 3.5): kit.lamp(c, (x, 8.4, Z + 3.0), 30)
    kit.lamp(c, (0, 1.6, F + 2.2), 45); kit.lantern(c, (0, -1.0, F + 2.5), 1.0)
    P = lambda x, y, dz=0: (x, y, float(ground(np.array(float(x)), np.array(float(y)))) + dz); M = [plants.haitang('紅梅%d' % i, i + 80, h, 6, mats.hongmei(), k, 0, 1.5, .12) for i, (h, k) in enumerate(((4.8, 74), (4.2, 80), (5.4, 70)))]
    for x, y, k, s, a in ((-6.4, -4.8, 0, 1.0, .5), (5.9, -4.2, 2, 1.0, 2.2), (-9.8, -3.0, 1, 1.05, 1), (9.6, -5.4, 1, 1.05, 4), (-4.4, -8.6, 1, .85, 3), (-12.8, -5.4, 2, 1.0, 5), (13, -2.6, 0, 1.1, .2), (-5.0, 4.6, 2, 1.1, 1.8), (5.4, 4.4, 0, 1.15, 3.7), (-10, 5.5, 0, 1.1, 2), (10.5, 6, 2, 1.1, 5), (7.4, -9.6, 0, .8, 1.2), (-15, 3, 1, 1.2, 0)): plants.put(c, M[k], P(x, y, .02), a, s)
    R = plants.scan('rock_moss_set_01') + plants.scan('rock_moss_set_02')
    for x, y, s in ((-7.6, -6.8, .5), (-8.6, -6.2, .7), (6.9, -6.4, .6), (4.6, -8.0, .35), (-3.4, -10.4, .4), (11, -8, .7), (-12, -9, .8), (14.5, -7, .9), (-15, -8, .9), (3.3, -12.6, .3)): plants.put(c, R[rng.integers(len(R))], P(x, y, -.25 * s), rng.uniform(0, 6.28), s, rng.normal(0, .06, 2))
    pn = [plants.pine('雪松%d' % i, i + 13, h, l) for i, (h, l) in enumerate(((9, .25), (7.5, -.3), (10.5, .18)))]
    for x, y, k, s in ((-15.5, -1.5, 0, 1.0), (16, -.5, 2, .95), (-9, 19, 2, 1.1), (9.5, 19.5, 0, 1.2)): plants.put(c, pn[k], P(x, y), rng.uniform(0, 6.28), s)
    for _ in range(170):
        x, y = rng.uniform(-50, 50), rng.uniform(8, 60)
        if abs(x) < 12 and y < 21: continue
        plants.put(c, pn[rng.integers(3)], P(x, y, -.1), rng.uniform(0, 6.28), rng.uniform(.7, 1.25))
    gr = plants.scan('grass_medium_02')
    for _ in range(700):
        x, y = rng.uniform(-16, 16), rng.uniform(-22, -3)
        if abs(x - path_x(y)) > 1.0 and math.hypot(x - eye[0], y - eye[1]) > 1.2: plants.put(c, gr[rng.integers(len(gr))], P(x, y, -.05), rng.uniform(0, 6.28), rng.uniform(.5, 1.0))
    p = Builder('踏雪'); s = -1; y = -23.0
    while y < -5.0: x = float(path_x(np.array(y))) + s * .13; z = float(ground(np.array(x), np.array(y))); a = np.linspace(0, 2 * math.pi, 15)[:-1]; e = [np.stack([x + .062 * k * np.cos(a) * (1 + .2 * np.sin(a)), y + .15 * k * np.sin(a), np.full(14, z + q)], 1) for k, q in ((1.9, .012), (1.35, .045), (1.0, .040), (.9, .024))]; p.grid(np.concatenate([np.stack(e), np.stack(e)[:, :1]], 1), mats.snow(), .5, True, True); s = -s; y += .52
    fl = np.stack([rng.uniform(-9, 9, 5200), rng.uniform(eye[1] + 1.0, 4, 5200), rng.uniform(0, 9, 5200)], 1); o = V(1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1).reshape(6, 3); F8 = np.array([[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]); p.add((fl[:, None] + o[None] * rng.uniform(.005, .013, len(fl))[:, None, None]).reshape(-1, 3), (F8[None] + np.arange(len(fl))[:, None, None] * 6).reshape(-1, 3), mats.snow(), .5, True); p.build(c); roof.SNOW = 0.0; mats.snow_all(); return c
