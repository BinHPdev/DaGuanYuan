"""玉石牌坊。第十七回：「正面現出一座玉石牌坊來，上面龍蟠螭護，玲瓏鑿就」；第十八回：賈妃命換「省親別墅」。
Form: 三間四柱七樓, the standard palace archway of Beijing (proportions after the 雍和宮 archways): stout square posts in 夾柱石, two architraves with carved
panels between, deep bracket sets, and seven roofs on two levels. White stone body, yellow glazed tiles. Both faces are finished alike.
Front to -y, centred on the origin, about 21 m wide and 12.5 m tall."""
import math
import numpy as np
from ..lib.core import Builder, V
from ..lib import mats, arch, roof, kit, relief
X = [-9.2, -3.75, 3.75, 9.2]; W = [.92, 1.04, 1.04, .92]; OPEN = [4.65, 5.35, 4.65]; Z = V(0, 0, 1)
FACES = ((-1, V(1, 0, 0)), (1, V(-1, 0, 0)))   # side, and the direction that reads left to right from there

def hip(c, name, at, L, D, rise, rng, beasts, wen=.62):
    """廡殿頂 of glazed tiles: calm eaves, heavy ridges, 正吻 at the ends."""
    b = Builder(name); hx, hy = L / 2, D / 2; m = roof.TILE(); k = max(hx - hy * .92, .10)
    for o, r, i, h, n, e in (((0, -hy, 0), (1, 0, 0), (0, 1, 0), hx, hy, k), ((hx, 0, 0), (0, 1, 0), (-1, 0, 0), hy, hx - k, 0.), ((0, hy, 0), (-1, 0, 0), (0, -1, 0), hx, hy, k), ((-hx, 0, 0), (0, -1, 0), (1, 0, 0), hy, hx - k, 0.)):
        S = roof.Slope(o, r, i, h, n, rise, e, .17, .12, min(1.2, h * .5)); roof.tiles(b, S, .21, .066, rng); roof.under(b, S, rng, overhang=.62); roof.ridge(b, roof.hipline(S, 1, .02)[:-1] - V(0, 0, .09), .17, .24, beasts, .10, rng)
    roof.ridge(b, np.stack([V(x, 0, rise + .02) for x in np.linspace(-k - .06, k + .06, 14)]), .22, .40, 0, 0, rng)
    P = np.array([(-.10, 0), (.62, 0), (.66, .20), (.50, .26), (.58, .40), (.44, .52), (.50, .70), (.40, .92), (.18, 1.0), (.02, .90), (.06, .74), (.20, .78), (.22, .66), (.06, .56), (-.06, .36), (-.22, .26), (-.20, .10)]) * wen; n = len(P)
    for s in (-1, 1):  # 正吻: jaws on the ridge, tail rolled inwards
        q = np.concatenate([np.stack([s * (k + .06) - s * (P[:, 0] - .30 * wen), np.full(n, y), rise + .02 + P[:, 1]], 1) for y in (-.12, .12)]); b.add(q, [[i, (i + 1) % n, n + (i + 1) % n, n + i][::s] for i in range(n)], m, .75); ctr = len(q)
        for g, y in ((0, -.12), (1, .12)): T = [(0, 1, 2), (0, 2, 16), (16, 2, 3), (16, 3, 15), (15, 3, 14), (14, 3, 4), (14, 4, 5), (14, 5, 13), (13, 5, 12), (12, 5, 6), (12, 6, 7), (12, 7, 11), (11, 7, 8), (11, 8, 10), (10, 8, 9)]; b.add(q[g * n:(g + 1) * n], [list(t)[::s * (1 if g else -1)] for t in T], m, .75)
    b.build(c, at)

def brackets(b, m, L, D, z, tiers, gap=.52):
    """斗栱 all round, on a 平板枋."""
    b.box((m, 0, z + .06), (L + .30, D + .30, .13), mats.stone('jade'), bevel=.02); z += .12; n = max(2, round(L / gap))
    for s in (-1, 1): [arch.dougong(b, (m - L / 2 + L * i / n, s * D / 2, z), (0, s), tiers, 1.08) for i in range(n + 1)]; [arch.dougong(b, (m + s * L / 2, y, z), (s, 0), tiers, 1.08) for y in ((-D / 4, D / 4) if D > .8 else (0,))]
    h = (.12 + .135 * tiers) * 1.08; b.box((m, 0, z + h / 2), (L - .05, D - .05, h), mats.stone('jade')); return z + h

def beam(b, a, d, z, h, t, w, c):
    """額枋: chamfered, with a sunk centre field of carved waves and plain 箍頭 at the ends."""
    m, L = (a + d) / 2, d - a; b.box((m, 0, z + h / 2), (L, t, h), w, bevel=.045, tint=.7); f = L * .50
    for s, u in FACES:
        y = s * (t / 2); relief.panel(b, relief.WAVES, f, h * .56, .055, .016, (m, y + s * .004, z + h * .22), u, Z, c, 2 if f > 3 else 1)
        for q in (z + h * .17, z + h * .83): b.box((m, y + s * .012, q), (f + .12, .05, .045), w, bevel=.012, tint=.8)
        for g in (-1, 1): b.box((m + g * (f / 2 + .04), y + s * .012, z + h / 2), (.045, .05, h * .70), w, bevel=.012, tint=.8); [b.box((m + g * (L / 2 - e), y + s * .010, z + h / 2), (.05, .05, h * .94), w, bevel=.012, tint=.8) for e in (.30, .42, .80)]

def archway(c, y, rng):
    w, cv = mats.stone('jade'), mats.stone('carved'); keep = mats.lacquer, roof.TILE, roof.LAC; mats.lacquer = lambda k='red': w; roof.TILE = lambda: mats.tile('gold'); roof.LAC = lambda k='red': w
    try: _build(c, y, rng, w, cv)
    finally: mats.lacquer, roof.TILE, roof.LAC = keep
    g = mats.lacquer('gold'); zc = OPEN[1] + 2.16 + .86
    kit.text(c, '省親別墅', (0, y - .50, zc), .80, g, extrude=.02); kit.text(c, '省親別墅', (0, y + .50, zc), .80, g, rot=(math.pi / 2, 0, math.pi), extrude=.02)

def _build(c, y, rng, w, cv):
    b = Builder('玉石牌坊'); top = [o + 2.02 for o in OPEN]; b.box((0, 0, .05), (21.6, 4.6, .16), w, bevel=.03)
    for i, x in enumerate(X):
        k = W[i]; h = max(top[max(i - 1, 0)], top[min(i, 2)]); b.box((x, 0, h / 2 + .8), (k, k, h - 1.6), w, bevel=.10, tint=.7)
        for z0, z1, a, d in ((.12, .34, k + 1.00, 2.70), (.34, .46, k + .84, 2.54), (.46, 1.98, k + .66, 2.34), (1.98, 2.10, k + .80, 2.50), (2.10, 2.26, k + .92, 2.62), (2.26, 2.40, k + .50, 2.0)): b.box((x, 0, (z0 + z1) / 2), (a, d, z1 - z0), w, bevel=.035, tint=.7)   # 夾柱石
        for s, u in FACES: relief.panel(b, relief.WHOLE, 1.02 if i in (1, 2) else .98, 1.36, .10, .0125, (x, s * 1.17, .54), u, Z, cv)   # 龍蟠
        for s in (-1, 1): relief.panel(b, relief.CLOUD, 1.9, 1.25, .06, .02, (x + s * (k + .66) / 2, 0, .60), V(0, s, 0), Z, cv)
    for i in range(3):
        a, d = X[i] + W[i] / 2 - .02, X[i + 1] - W[i + 1] / 2 + .02; m, L, mid = (a + d) / 2, d - a, i == 1; z = OPEN[i]; beam(b, a, d, z, .62, .74, w, cv); b.box((m, 0, z + .97), (L, .30, .72), w); beam(b, a, d, z + 1.32, .70, .84, w, cv); n = 5 if mid else 3
        for s, u in FACES:   # 花板
            for j in range(n): q = a + L * (j + .5) / n; relief.panel(b, relief.CLOUD, L / n - .26, .54, .06, .014, (q, s * .15, z + .70), u if j % 2 else u, Z, cv)
            for j in range(n + 1): b.box((np.clip(a + L * j / n, a + .06, d - .06), s * .16, z + .97), (.13, .10, .72), w, bevel=.02, tint=.8)
        for e, g in ((a, 1), (d, -1)):   # 雀替
            q = np.linspace(0, 1, 18); l = min(1.35, L * .26); lo = z - .74 * (1 - q) ** 1.5 - .08 - .035 * np.sin(q * 12.5); xx = e + g * l * q
            for s in (-1, 1): R = np.stack([np.stack([xx, np.full(18, s * .13), z + .01 + 0 * q], 1), np.stack([xx, np.full(18, s * .13), lo], 1), np.stack([xx, 0 * q, lo], 1)]); b.grid(R, w, .7, False, g * s > 0); b.tube(np.stack([xx, np.full(18, s * .14), lo + .02], 1), .028, w, 6)
        t = top[i]; half = 2.10 if mid else 1.42; h = 1.72 if mid else 1.30   # 高栱柱 and the panel between: the name in the middle bay, dragons at the sides
        for g in (-1, 1): b.box((m + g * half, 0, t + h / 2), (.34, .62, h), w, bevel=.04, tint=.75)
        b.box((m, 0, t + h / 2), (2 * half, .40, h), w); b.box((m, 0, t + .07), (2 * half, .60, .16), w, bevel=.02); b.box((m, 0, t + h - .07), (2 * half, .60, .16), w, bevel=.02)
        for s, u in FACES:
            if mid: Q, sl = relief.bordered(2 * half - .36, h - .28, .012, .22, .13, None); relief.lay(b, Q, .012, (0, s * .25, t + .14), u, Z, cv, .95); b.box((0, s * .27, t + h / 2), (2 * half - .78, .06, h - .70), mats.plain('jade_ground', .010, .026, .082, .35))
            else: relief.panel(b, relief.HEAD, 2 * half - .40, h - .30, .16, .012, (m, s * .20, t + .15), u, Z, cv)
        zz = brackets(b, m, 2 * half + .30, .74, t + h, 3); hip(c, '明樓', (m, y, zz + .02), 2 * half + 3.0, 3.5 if mid else 3.2, 1.42 if mid else 1.24, rng, 5 if mid else 4, .74 if mid else .64)
    for s in (-1, 1):   # 夾樓 over the inner posts, 邊樓 over the outer ones
        x = s * 3.62; L = 1.75; b.box((x, 0, top[1] + .02), (L + .5, .70, .16), w); zz = brackets(b, x, L, .66, top[1] + .06, 2); hip(c, '夾樓', (x, y, zz + .02), L + 1.35, 2.6, .82, rng, 2, .46); b.box((s * 4.55, 0, (top[0] + top[1]) / 2), (.9, .62, top[1] - top[0] + .1), w)
        x = s * 8.95; L = 1.62; zz = brackets(b, x, L, .66, top[0] + .02, 2); hip(c, '邊樓', (x, y, zz + .02), L + 1.7, 2.7, .86, rng, 3, .48)
    b.build(c, (0, y, 0))
