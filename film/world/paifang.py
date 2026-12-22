"""玉石牌坊。第十七回：「正面現出一座玉石牌坊來，上面龍蟠螭護，玲瓏鑿就」；第十八回：額先書「天仙寶境」，賈妃命換「省親別墅」。
Form: 五間六柱十一樓, the highest rank of Ming and Qing stone archways (the type of the 明十三陵 archway), scaled to this court.
Front to -y, centred on the origin, about 24 m wide and 13 m tall. All stone: brackets, rafters and tiles too."""
import math
import numpy as np
from ..lib.core import Builder, V, unit
from ..lib import mats, arch, roof, kit, carve
X = [-10.2, -6.9, -2.95, 2.95, 6.9, 10.2]; W = [.70, .80, .92, .92, .80, .70]; OPEN = [4.05, 4.85, 5.70, 4.85, 4.05]; PANEL = [.84, .98, 1.34, .98, .84]

def hip(name, L, D, rise, rng, beasts):
    """廡殿頂 of stone tiles with dragon-tail finials."""
    b = Builder(name); hx, hy = L / 2, D / 2; m = roof.TILE()
    for o, r, i, h, e in (((0, -hy, 0), (1, 0, 0), (0, 1, 0), hx, hx - hy), ((hx, 0, 0), (0, 1, 0), (-1, 0, 0), hy, 0.), ((0, hy, 0), (-1, 0, 0), (0, -1, 0), hx, hx - hy), ((-hx, 0, 0), (0, -1, 0), (1, 0, 0), hy, 0.)):
        S = roof.Slope(o, r, i, h, hy, rise, e, .30, .22, min(1.3, h * .45)); roof.tiles(b, S, .20, .060, rng); roof.under(b, S, rng, overhang=.5); roof.ridge(b, roof.hipline(S, 1, .02)[:-1] - V(0, 0, .09), .14, .22, beasts, .30, rng)
    e = max(hx - hy, .12); roof.ridge(b, np.stack([V(x, 0, rise + .02) for x in np.linspace(-e - .10, e + .10, 14)]), .18, .34, 0, 0, rng)
    for s in (-1, 1):  # 吻獸: open jaws on the ridge, tail curling up and in
        c = V(s * (e + .02), 0, rise + .30); k = np.linspace(0, 1, 16); P = c + np.stack([s * .20 * np.sin(k * 3.0) - s * .30 * k ** 2, 0 * k, k * .62 * (1 if L > 4 else .7)], 1); b.tube(P, .15 * (1 - .8 * k) + .012, m, 10, .6); q = np.linspace(0, 4.5, 14); b.tube(np.stack([P[-1] + V(-s * .11 * (1 - math.cos(t)) * math.exp(-t * .2), 0, .11 * math.sin(t) * math.exp(-t * .2)) for t in q]), .032, m, 7, .6)
    return b, rise

def archway(c, y, rng):
    w = mats.stone('jade'); keep = mats.lacquer, roof.TILE, roof.LAC; mats.lacquer = lambda k='red': w; roof.TILE = lambda: w; roof.LAC = lambda k='red': w
    try: _build(c, y, rng, w)
    finally: mats.lacquer, roof.TILE, roof.LAC = keep
    g = mats.lacquer('gold'); kit.text(c, '省親別墅', (0, y - .40, OPEN[2] + .62 + PANEL[2] / 2), .74, g)

def _build(c, y, rng, w):
    b = Builder('玉石牌坊'); top = [o + .62 + p + .70 + .16 for o, p in zip(OPEN, PANEL)]; H = [top[0], max(top[0], top[1]), max(top[1], top[2]), top[2], top[1], top[0]]
    b.box((0, 0, .05), (22.8, 4.4, .16), w, bevel=.03)
    for i, x in enumerate(X):
        k = W[i]; inner = 0 < i < 5; h = H[i] + (.55 if inner else .1)
        # 夾柱石: a 須彌座 block clamping each post, dragons on its faces, a crouching beast on either shoulder
        for z0, z1, a, d in ((.10, .30, k + .72, 2.30), (.30, .42, k + .60, 2.16), (.42, 1.62, k + .48, 2.02), (1.62, 1.72, k + .60, 2.14), (1.72, 1.90, k + .70, 2.26)): b.box((x, 0, (z0 + z1) / 2), (a, d, z1 - z0), w, bevel=.025, tint=.6)
        for s in (-1, 1):
            yy = s * 1.02; q = np.linspace(0, 1, 60); g = 1 if (i + (s > 0)) % 2 else -1; fw = (k + .48) * .30; P = np.stack([x + g * fw * np.sin(q * 5.6 - .3) * (1.1 - .45 * q), np.full(60, yy - s * .02), .60 + .66 * q], 1); carve.dragon(b, P, (0, s, 0), .078, w, .8, horns=False)  # 螭
            for u, v in ((-.33, .62), (.33, .62), (-.33, 1.28), (.33, 1.28), (.34, .95), (-.34, .95)): carve.cloud(b, (x + u * (k + .48), yy + s * .004, v), (1 if u < 0 else -1, 0, 0), (0, 0, 1), .23, w)
            for e in (-1, 1): b.tube([(x + e * (k + .40) / 2, yy, .50), (x + e * (k + .40) / 2, yy, 1.54)], .022, w, 6)
            for zz in (.50, 1.54): b.tube([(x - (k + .40) / 2, yy, zz), (x + (k + .40) / 2, yy, zz)], .022, w, 6)
            carve.guardian(b, (x, s * .74, 1.90), (0, s), .78 if inner else .66, w)
            kit.scrollwork(b, -.80, .80, 0, 0, .9, w) if False else None
        if inner:  # 盤龍柱: round shafts with a full dragon climbing each
            r = k * .46; b.lathe((x, 0, 1.88), [(r * 1.25, 0), (r * 1.30, .10), (r * 1.05, .20), (r, .26), (r * .96, h - 2.3), (r * 1.10, h - 2.18), (r * 1.10, h - 2.06), (r, h - 1.98), (r, h - 1.88)], w, 36, .6); lim = min(OPEN[i - 1], OPEN[i]) - .25
            q = np.linspace(0, 1, 160); a = q * 2 * math.pi * 2.1 * (1 if x > 0 else -1); a = a - a[-1] - math.pi / 2; o = np.stack([np.cos(a), np.sin(a), 0 * a], 1); zz = 2.15 + (lim - 2.45) * q; P = np.stack([x + 0 * q, 0 * q, zz], 1) + o * (r + .085 + .02 * np.sin(q * 30))[:, None]; P[-14:, 1] -= np.linspace(0, .22, 14); P[-14:, 2] += np.linspace(0, .10, 14); carve.dragon(b, P, o, .150, w, .85)
            for j in range(11): t = rng.uniform(0, 6.28); z = 2.2 + (lim - 2.3) * j / 10; o = V(math.cos(t), math.sin(t), 0); carve.cloud(b, V(x, 0, z) + o * (r + .015), V(-math.sin(t), math.cos(t), 0), V(0, 0, 1), .30, w)
        else: b.box((x, 0, (1.88 + h) / 2), (k * .86, k * .86, h - 1.88), w, bevel=.07, tint=.6); [carve.cloud(b, (x, s * k * .435, 2.3 + .42 * j), (1 if j % 2 else -1, 0, 0), (0, 0, 1), .26, w) for s in (-1, 1) for j in range(int((h - 2.9) / .42))]
    for i in range(5):
        a, d = X[i] + W[i] * .42, X[i + 1] - W[i + 1] * .42; m = (a + d) / 2; L = d - a; mid = i == 2; z0 = OPEN[i]; z1 = z0 + .62; z2 = z1 + PANEL[i]; z3 = z2 + .70
        b.box((m, 0, z0 + .30), (L + .1, .62, .60), w, bevel=.05); b.box((m, 0, (z1 + z2) / 2), (L + .1, .26 if not mid else .40, PANEL[i] + .06), w); b.box((m, 0, z2 + .34), (L + .1, .68, .68), w, bevel=.05); b.box((m, 0, z3 + .07), (L + .5, .92, .16), w, bevel=.03)
        for s in (-1, 1):
            n = (0, s, 0)
            for zc, hh, dy, r in ((z0 + .30, .15, .31, .074), (z2 + .34, .17, .34, .084)):  # 二龍戲珠 on both architraves
                if L > 2.6:
                    for g in (-1, 1): q = np.linspace(0, 1, 90); xx = m + g * (L / 2 - .22 - (L / 2 - .78) * q); carve.dragon(b, np.stack([xx, np.full(90, s * dy), zc + hh * .72 * np.sin(q * 11 + 1.2) * (1 - .4 * q)], 1), n, r, w, .85)
                    carve.pearl(b, (m, s * (dy + .02), zc - .02), .085, w)
                else: q = np.linspace(0, 1, 90); carve.dragon(b, np.stack([m - s * (L / 2 - .2 - (L - .75) * q), np.full(90, s * dy), zc + hh * .7 * np.sin(q * 12)], 1), n, r * .95, w, .85)
                for e in (-1, 1): b.tube([(a + .05, s * (dy - .015), zc + e * .255), (d - .05, s * (dy - .015), zc + e * .255)], .020, w, 6)
            if mid:  # 額: framed name tablet with two 螭 on the borders
                f = s * .23; P = PANEL[2]; zc = (z1 + z2) / 2; b.box((0, s * .24, zc), (3.75, .16, P - .08), w, bevel=.03); b.box((0, s * .315, zc), (3.32, .05, P - .32), mats.plain('jade_ground', .010, .030, .060, .35))
                for e in (-1, 1): b.tube([(-1.66, s * .34, zc + e * (P / 2 - .15)), (1.66, s * .34, zc + e * (P / 2 - .15))], .030, w, 8); b.tube([(e * 1.66, s * .34, z1 + .15), (e * 1.66, s * .34, z2 - .15)], .030, w, 8); q = np.linspace(0, 1, 50); carve.dragon(b, np.stack([e * (2.18 + .13 * np.sin(q * 9)), np.full(50, s * .24), z1 + .12 + (P - .42) * q], 1), n, .055, w, .85, horns=False)
            else:
                k = max(2, round(L / .66))
                for j in range(k): carve.cloud(b, (a + L * (j + .5) / k, s * .145, (z1 + z2) / 2 - .05), (1 if (j + (s > 0)) % 2 else -1, 0, 0), (0, 0, 1), .70, w)
                b.box((m, s * .14, z1 + .06), (L, .05, .08), w); b.box((m, s * .14, z2 - .06), (L, .05, .08), w)
            for e, g in ((a, 1), (d, -1)):  # 雀替
                q = np.linspace(0, 1, 16); lo = z0 - .78 * (1 - q) ** 1.7 - .10 - .05 * np.sin(q * 9.4); xx = e + g * (.02 + min(1.25, L * .33) * q); b.grid(np.stack([np.stack([xx, np.full(16, s * .10), z0 + 0 * q], 1), np.stack([xx, np.full(16, s * .10), lo], 1), np.stack([xx, 0 * q, lo], 1)]), w, .6, False, g * s > 0); carve.cloud(b, (e + g * .34, s * .115, z0 - .34), (g, 0, 0), (0, 0, 1), .44, w)
        # 樓: a taller roof over each bay
        up = (.62, .74, .98, .74, .62)[i]; ln = L * (.60 if mid else .62); nb = 5 if mid else 3; zb = z3 + .15
        for e in np.linspace(-ln / 2, ln / 2, 4 if mid else 3): b.box((m + e, 0, zb + up / 2), (.20, .52, up), w, bevel=.02)
        b.box((m, 0, zb + up / 2), (ln, .14, up), w); b.box((m, 0, zb + up + .05), (ln + .35, .86, .13), w, bevel=.02)
        for s in (-1, 1):
            [carve.cloud(b, (m + e, s * .09, zb + up / 2 - .04), (e and np.sign(e) or 1, 0, 0), (0, 0, 1), up * .62, w) for e in ((np.arange(3) - 1) * ln / 3 if mid else (np.arange(2) - .5) * ln / 2)]; [arch.dougong(b, (m - ln / 2 + ln * k / nb, s * .24, zb + up + .10), (0, s), 2, 1.0) for k in range(nb + 1)]
        [arch.dougong(b, (m + g * (ln / 2 + .06), 0, zb + up + .10), (g, 0), 2, 1.0) for g in (-1, 1)]; q, rs = hip('樓頂', ln + 1.75, 2.75 if mid else 2.45, (1.18, .98)[not mid], rng, 3 if mid else 2); q.build(c, (m, y, zb + up + .40))
        if mid: carve.pearl(b, (0, 0, zb + up + .40 + rs + .48), .17, w)
    for i, x in enumerate(X):  # 夾樓 over the inner posts, 邊樓 at the two ends
        inner = 0 < i < 5; z = H[i] + (.55 if inner else .10) if inner else H[i] + .02; b.box((x, 0, z + .04), (1.05, .86, .14), w, bevel=.02)
        for s in (-1, 1): [arch.dougong(b, (x + e, s * .24, z + .10), (0, s), 1, .95) for e in (-.32, .32)]
        q, _ = hip('夾樓', 1.95, 1.90, .62, rng, 0); q.build(c, (x, y, z + .30))
    b.build(c, (0, y, 0))
