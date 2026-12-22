"""省親別墅。第十七回：「崇閣巍峨，層樓高起……迢迢复道縈紆，青松拂檐，玉欄繞砌」「一座玉石牌坊來，上面龍蟠螭護，玲瓏鑿就」；第十八回：「庭燎燒空……火樹琪花」。
Axis along y: archway at y=-24, terrace hall at y=0, 大觀樓 behind, 綴錦閣 east (+x), 含芳閣 west."""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection, unit
from ..lib import mats, arch, roof, plants, kit

def paifang(c, y, rng):
    b = Builder('玉石牌坊'); w = mats.stone('white'); X = [-6.3, -2.7, 2.7, 6.3]; Ht = [5.0, 6.3, 6.3, 5.0]
    for x, h in zip(X, Ht):
        b.box((x, 0, h / 2), (.58, .58, h), w, bevel=.05, tint=.6); b.box((x, 0, .2), (1.1, 2.3, .4), w, bevel=.04)
        for s in (-1, 1):
            a = np.linspace(0, 2 * math.pi, 29); b.lathe((x, s * .78, .42), [(.40, 0), (.44, .06), (.40, .16)], w, 20); P = [np.stack([np.full(29, x + sx * .17), s * .74 + r * np.cos(a), .92 + r * np.sin(a)], 1) for sx, r in ((-1, .02), (-1, .40), (-.8, .47), (.8, .47), (1, .40), (1, .02))]; b.grid(np.stack(P), w, .6)
        t = np.linspace(0, 1, 90); q = t * 2 * math.pi * 3.2; R = .37 + .03 * np.sin(q * 2.5); path = np.stack([x + R * np.cos(q), R * np.sin(q), 1.35 + (h - 2.7) * t], 1); b.tube(path, .085 * np.sin(np.pi * np.clip(t * .93 + .05, 0, 1)) ** .5, w, 10, .75)  # coiling dragon
        for i in range(3, 88, 3): d = unit(V(math.cos(q[i]), math.sin(q[i]), .5)); b.tube([path[i], path[i] + d * .10, path[i] + d * .16 + V(0, 0, .05)], [.035, .022, .004], w, 5, .75)
        hd = path[-1]; b.lathe(hd - V(0, 0, .08), [(.03, 0), (.11, .05), (.13, .12), (.09, .20), (.02, .24)], w, 12, .75); [b.tube([hd + V(0, 0, .10), hd + V(.10 * s, -.10, .24), hd + V(.16 * s, -.06, .36)], [.03, .022, .005], w, 6, .75) for s in (-1, 1)]
    for i in range(3):
        a, d = X[i] + .28, X[i + 1] - .28; mid = i == 1; z = 3.75 if mid else 3.05
        b.beam((a, 0, z), (d, 0, z), .46, .50, w, bevel=.04); b.beam((a, 0, z + 1.25), (d, 0, z + 1.25), .46, .46, w, bevel=.04); b.beam((a, 0, z + .63), (d, 0, z + .63), .16, .80, w)
        for s in (-1, 1):
            f = Builder('f') if False else b; yy = s * .245
            for zz, hh in ((z, .34), (z + 1.25, .30)): kit.scrollwork(b, a + .15, d - .15, yy, zz, hh, w)
            if not mid: kit.scrollwork(b, a + .2, d - .2, s * .10, z + .63, .62, w)
            for e, g in ((a, 1), (d, -1)): b.tube([(e, yy * .3, z - .95), (e + g * .16, yy * .3, z - .55), (e + g * .55, yy * .3, z - .32), (e + g * .95, yy * .3, z - .26)], [.05, .10, .09, .03], w, 8)
        n = 8 if mid else 5; top = z + 1.50; [arch.dougong(b, (a + (d - a) * k / n, s * .12, top), (0, s), 2, .95) for k in range(n + 1) for s in (-1, 1)]
    b.box((0, -.10, 4.38), (3.3, .14, .84), mats.plain('plaque', .006, .012, .022, .3), bevel=.02)
    for s in (-1, 1): b.beam((-1.7, -.14, 4.38 + s * .43), (1.7, -.14, 4.38 + s * .43), .12, .09, mats.lacquer('gold'), bevel=.02); b.beam((s * 1.68, -.14, 3.92), (s * 1.68, -.14, 4.84), .12, .09, mats.lacquer('gold'), up=(1, 0, 0), bevel=.02)
    b.build(c, (0, y, 0)); g = bpy.data.materials.new('x') if False else mats.lacquer('gold'); kit.text(c, '省親別墅', (0, y - .185, 4.38), .60, g)
    lac = roof.LAC; roof.TILE = lambda: mats.stone('white'); roof.LAC = lambda k='red': mats.stone('white'); r = Builder('牌坊頂')
    for i, (zz, ww) in enumerate(((4.98, 4.5), (5.68, 6.6), (4.98, 4.5))): q = Builder('頂'); roof.hipgable(q, ww, 2.5, .95, 0, rng, .34, .24, 0); q.build(c, ((X[i] + X[i + 1]) / 2, y, zz + .02))
    roof.TILE, roof.LAC = mats.tile, lac

def terrace(c, rng, z, x, y0, y1, xs):
    """月台: white stone base with balustrade and two stairs (兩陛) flanking a carved ramp."""
    b = Builder('月台'); w = mats.stone('white'); b.box((0, (y0 + y1) / 2, z / 2 - .2), (2 * x, y1 - y0, z + .4 - .12), mats.ashlar()); b.box((0, (y0 + y1) / 2, z - .06), (2 * x + .3, y1 - y0 + .3, .14), w, bevel=.03); b.box((0, (y0 + y1) / 2, .10), (2 * x + .5, y1 - y0 + .5, .24), w, bevel=.03); b.box((0, (y0 + y1) / 2, z + .012), (2 * x - .5, y1 - y0 - .5, .02), mats.paving())
    n = 9; g = 2.6; r0 = 1.35
    for s in (-1, 1):
        u = sorted((s * r0, s * g)); arch.stairs(b, u[0], u[1], y0 - .15 - .34 * n, .34, 0, z, n, w, 1, .0); arch.balustrade(b, [(s * (g + .18), y0 - .34 * n - .2, .06), (s * (g + .18), y0 + .1, z), (s * (x - .15), y0 + .1, z), (s * (x - .15), y1, z)], rng=rng)
        for k in np.arange(g + 1.2, x - .2, 1.55): b.tube([(s * k, y0 - .05, z - .10), (s * k, y0 - .30, z - .08), (s * k, y0 - .46, z - .12)], [.10, .10, .055], w, 10, .7); [b.tube([(s * k + q * .05, y0 - .28, z), (s * k + q * .09, y0 - .22, z + .10)], [.022, .006], w, 5, .7) for q in (-1, 1)]  # 螭首
    a, e = V(0, y0 - .34 * n - .2, .08), V(0, y0, z + .02); d = unit(e - a); b.beam(a, e, 2 * r0 - .1, .22, w, bevel=.03); kk = np.linspace(.05, .95, 70); L = np.linalg.norm(e - a); up = V(0, -d[2], d[1]); b.tube(np.stack([a + d * L * k + up * .13 + V(.50 * math.sin(k * 15), 0, 0) for k in kk]), .13 * np.sin(np.pi * kk) ** .5, w, 10, .8)
    for k in np.linspace(.06, .94, 15):  # clouds round the ramp dragon
        for sx in (-1, 1): q = np.linspace(0, 4.4, 14); rr = .20 * np.exp(-q * .3); o = a + d * L * k + up * .125 + V(sx * (.92 + .1 * math.sin(k * 40)), 0, 0); b.tube(np.stack([o + V(1, 0, 0) * (u * math.cos(t) * sx) + d * (u * math.sin(t)) for u, t in zip(rr, q)]), np.linspace(.022, .038, 14), w, 6, .8)
    b.build(c)

def ding(c, loc, s=1.0):
    b = Builder('鼎'); m = mats.bronze(); b.lathe((0, 0, .42), [(.05, 0), (.34, .06), (.46, .22), (.47, .42), (.43, .56), (.50, .60), (.50, .66), (.40, .66), (.38, .5)], m, 28)
    for k in range(3): a = k * 2.094 + .5; b.tube([(.44 * math.cos(a), .44 * math.sin(a), 0), (.36 * math.cos(a), .36 * math.sin(a), .25), (.32 * math.cos(a), .32 * math.sin(a), .55)], [.085, .055, .09], m, 10)
    for sg in (-1, 1): b.tube([(sg * .45, -.14, 1.06), (sg * .50, -.14, 1.36), (sg * .50, .14, 1.36), (sg * .45, .14, 1.06)], .035, m, 8)
    b.lathe((0, 0, 1.0), [(.36, 0), (.30, .02), (.02, .05)], mats.glow(1, .30, .06, 9.0), 16); o = b.build(c, loc); o.scale = (s, s, s); kit.lamp(c, (loc[0], loc[1], loc[2] + 1.5 * s), 45, (1, .45, .15), .15)

def lampstand(c, loc, rng):
    """火樹: a tiered stand of small lanterns."""
    b = Builder('燈樹'); m = mats.lacquer('red'); x, y, z = loc; b.tube([(0, 0, 0), (0, 0, 3.5)], .045, m, 9); b.lathe((0, 0, 0), [(.42, 0), (.40, .10), (.16, .18), (.08, .34)], mats.stone('white'), 18)
    for k, (h, r, n) in enumerate(((1.75, .78, 7), (2.45, .58, 6), (3.10, .38, 5))):
        for j in range(n): a = 2 * math.pi * j / n + k * .4; e = V(r * math.cos(a), r * math.sin(a), h + .12); b.tube([(0, 0, h - .10), e * V(.6, .6, 0) + V(0, 0, h + .10), e], .014, mats.lacquer('gold'), 6); kit.lantern(c, (x + e[0], y + e[1], z + e[2]), 1.05, 'small')
    kit.lantern(c, (x, y, z + 3.98), .9); b.build(c, loc); kit.lamp(c, (x, y, z + 2.2), 35)

def build(coll, rng, eye):
    c = collection('省親別墅', coll); b = Builder('地'); T = 1.55
    b.box((0, 0, -.1), (150, 150, .18), mats.moss_dark()); b.box((0, -26, -.02), (25, 52, .12), mats.paving()); b.box((0, -26, .0), (3.6, 52, .12), mats.paving())
    b.build(c); paifang(c, -24.5, rng); terrace(c, rng, T, 11.5, -10.5, 11, 0)
    kit.tower(c, (0, 3.6, 0), [(17.5, 10.6, 4.3, 'full'), (14.5, 7.6, 1.45, 'attic')], rng, T + .1, 7, 3, plaq=('顧恩思義', 1), rise=3.3)
    kit.tower(c, (0, 24, 0), [(19, 11.5, 4.6, 'full'), (16.4, 8.9, 4.2, 'full'), (13.8, 6.3, 3.9, 'full')], rng, 4.6, 5, 3, plaq=('大觀樓', 2), rise=3.4, pattern='rhomb'); f = Builder('樓基'); f.box((0, 24, 2.2), (22, 14.5, 4.75), mats.ashlar()); arch.balustrade(f, [(-10.8, 17, 4.58), (10.8, 17, 4.58)], rng=rng); arch.balustrade(f, [(-10.8, 17, 4.58), (-10.8, 31, 4.58)], rng=rng)
    for s, nm in ((1, '綴錦閣'), (-1, '含芳閣')):
        x = s * 21.5; f.box((x, 12, .3), (12.5, 10.5, .95), mats.ashlar()); kit.tower(c, (x, 12, 0), [(10.2, 8.2, 4.1, 'full'), (7.8, 5.8, 3.7, 'full')], rng, .8, 3, 3, plaq=(nm, 1), rise=2.6, pattern='rhomb'); kit.gallery(c, (s * 9.6, 23.5), (s * 21.5, 23.5), 9.0, rng, 1.9, 2.7, 'red', (True, True), False, .2, 0, .4); kit.gallery(c, (s * 21.5, 23.5), (s * 21.5, 16.4), 9.0, rng, 1.9, 2.7, 'red', (True, True), False, .2, 0, .4)
        kit.gallery(c, (s * 13.2, -34), (s * 13.2, 3), .35, rng, 2.0, 2.9, 'red', (s > 0, s < 0))
        for y in np.arange(-32.7, 3, 2.64): kit.lantern(c, (s * 12.2, y, 3.0), 1.0)
        for y in (-30, -21, -12, -3): kit.lamp(c, (s * 12.6, y, 2.4), 28)
        for y in (-20, -14.8): lampstand(c, (s * 5.4, y, .04), rng)
        ding(c, (s * 7.2, -7.6, T), 1.05); plants.crane(c, (s * 9.6, -8.4, T), -math.pi / 2, 'alert', 1.15)
        for i in range(3): kit.lamp(c, (s * (17 + i * 3.5), 6.6, 3.8), 30); kit.lamp(c, (s * (18 + i * 3), 8.0, 9), 18)
    f.build(c)
    for x in np.linspace(-7.5, 7.5, 7): kit.lantern(c, (x, -2.35, T + 4.35), 1.25)
    for x in (-6.5, -2.2, 2.2, 6.5): kit.lamp(c, (x, -2.6, T + 3.1), 45); kit.lamp(c, (x, 17.4, 7.4), 40)
    for z, w in ((13.9, 7), (19.4, 5.5)):
        for x in np.linspace(-w, w, 6): kit.lantern(c, (x, 24 - (4.0 if z < 15 else 2.7) - .9, z - .5), 1.1)
        for x in (-w * .7, 0, w * .7): kit.lamp(c, (x, 24 - (4.0 if z < 15 else 2.7) - 1.2, z - 1.4), 40)
    for x in (-4.5, 0, 4.5): kit.lantern(c, (x, -24.9, 3.45 if x == 0 else 2.75), 1.35); kit.lamp(c, (x, -25.6, 2.3), 26)
    pn = [plants.pine('松%d' % i, i + 3, h, l) for i, (h, l) in enumerate(((9.5, .28), (8.0, -.3), (11, .2)))]
    for x, y, k, s in ((-10.6, -13.5, 0, 1.0), (10.9, -13.2, 1, 1.05), (-13.5, 9, 2, 1.0), (13.6, 8.5, 0, 1.1), (-29, 4, 2, 1.0), (29, 3, 1, 1.3), (-16, 31, 2, 1.3), (17, 32, 2, 1.35), (-30, 24, 0, 1.4), (31, 24, 2, 1.2)): plants.put(c, pn[k], (x, y, 0), rng.uniform(0, 6.28), s)
    TT = plants.scan('jacaranda_tree', 'jacaranda_tree_LOD0')
    for x, y, s in ((-40, 34, .8), (40, 36, .8), (-20, 48, .85), (22, 50, .9), (0, 56, .95), (-48, 10, .7), (48, 8, .7)): plants.put(c, TT[0], (x, y, 0), rng.uniform(0, 6.28), s)
    return c
