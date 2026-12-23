"""潇湘馆。第四十回：「兩邊翠竹夾路，土地下蒼苔布滿，中間羊腸一條石子漫的路」；第十七回：「小小兩三間房舍，一明兩暗」。
Origin = middle of the front step; the house stands north (+y), the path comes from the south gate (-y)."""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection, unit
from ..lib import mats, arch, roof, plants, kit
from . import shinei
from .qinfang import plaque
F0 = .48   # floor level

def path_x(y): return .95 * np.sin((y + 1.0) * .40) * np.clip(-(y + 1.0) / 4, 0, 1)
def ground(x, y): return .06 * np.sin(x * .9 + .5) * np.sin(y * .7) + .10 * (1 - np.exp(-np.abs(x - path_x(y)) * 1.2)) - .05

def leafed(b, p, q, z0, z1, kind='dark', panes=2, glass='green', apron=.30):
    """槅扇 / 槛窗 leaves between posts, with lattice upper and panelled lower part."""
    p, q = V(*p, 0), V(*q, 0); L = np.linalg.norm(q - p); d = (q - p) / L; n = V(d[1], -d[0], 0); H = z1 - z0; m = mats.lacquer(kind)
    for i in range(panes):
        a, c = p + d * (L * i / panes + .012), p + d * (L * (i + 1) / panes - .012); za = z0 + H * apron
        for u in (a + d * .035, c - d * .035): b.beam(u + V(0, 0, z0), u + V(0, 0, z1), .07, .065, m, up=d, bevel=.008)
        for z in (z0 + .04, za - .03, za + .06, z1 - .04): b.beam(a + V(0, 0, z), c + V(0, 0, z), .065, .07, m, bevel=.008)
        if apron > .05: b.beam(a + V(0, 0, (z0 + za) / 2), c + V(0, 0, (z0 + za) / 2), .03, za - z0, m); w = np.linalg.norm(c - a); b.beam(a + d * .13 + n * .02 + V(0, 0, (z0 + za) / 2), c - d * .13 + n * .02 + V(0, 0, (z0 + za) / 2), .025, (za - z0) * .55, m, bevel=.01)
        arch.lattice(b, (a + d * .07)[:2], (c - d * .07)[:2], za + .09, z1 - .08, kind, .125, .018, .022); g = np.stack([np.stack([a - n * .02 + V(0, 0, z), c - n * .02 + V(0, 0, z)]) for z in (za, z1)]); b.grid(g, mats.gauze(glass), .5, False)

def blind(b, p, q, z0, z1, rng):
    """湘帘: split-bamboo blind, hem slightly bowed."""
    p, q = V(*p, 0), V(*q, 0); d = q - p; n = unit(V(d[1], -d[0], 0)); N = int((z1 - z0) / .017)
    for i in range(N): z = z1 - (i + .5) * .017; o = n * (.05 * (1 - (z - z0) / (z1 - z0)) ** 2 + .004 * math.sin(i * .3)); b.beam(p + o + V(0, 0, z), q + o + V(0, 0, z), .005, .0115, mats.reed(), tint=rng.uniform(0, 1))
    for t in (.12, .5, .88): b.beam(p + d * t + n * .008 + V(0, 0, z1), p + d * t + n * .058 + V(0, 0, z0), .03, .006, mats.lacquer('green'), up=d)
    b.tube([p - d * .02 + n * .055 + V(0, 0, z0), q + d * .02 + n * .055 + V(0, 0, z0)], .018, mats.reed(), 10, .2); b.tube([p - d * .02 + V(0, 0, z1 + .02), q + d * .02 + V(0, 0, z1 + .02)], .028, mats.reed(), 10, .3)

def house(coll, rng):
    b = Builder('正房'); X = [-4.75, -1.65, 1.65, 4.75]; H = 3.15; top = F0 + H; y0, y1, y2 = 1.0, 2.45, 7.0; w = mats.stone('grey')
    b.box((0, 4.0, F0 / 2 - .3), (11.0, 7.4, F0 + .55), mats.brick()); 
    for i in range(8): x0 = -5.5 + 11 * i / 8; b.box((x0 + 11 / 16, .50, F0 - .07), (11 / 8 - .008, .62, .15), w, tint=rng.uniform(), bevel=.014)
    b.box((0, 4.2, F0 - .01), (10.9, 6.9, .04), mats.paving()); arch.stairs(b, -1.25, 1.25, -.78, .32, 0, F0 - .02, 3, w, 1, .28)
    for x in X: arch.column(b, x, y0, F0, top, .125, 'green', 'grey'); arch.column(b, x, y1, F0, top + .45, .13, 'green', 'grey')
    for i in range(3):
        a, c = X[i], X[i + 1]; arch.painted(b, (a, y0, top - .16), (c, y0, top - .16), .15, .28); arch.lattice(b, (a + .12, y0), (c - .12, y0), top - .62, top - .33, 'green', .15); b.beam((a, y1, top + .34), (c, y1, top + .34), .16, .30, mats.lacquer('dark'))
        for e, s in ((a + .12, 1), (c - .12, -1)): b.beam((e, y0, top - .95), (e + s * .40, y0, top - .62), .04, .045, mats.lacquer('green')); b.beam((e, y0, top - .62), (e, y0, top - .95), .045, .045, mats.lacquer('green'), up=(1, 0, 0))
        if i == 1: kit.opened(b, (a + .14, y1), (c - .14, y1), F0 + .03, F0 + 2.62, 'dark', 'green', .34); arch.lattice(b, (a + .14, y1), (c - .14, y1), F0 + 2.68, top + .16, 'dark', .14); shinei.rolled_blind(b, -.78, .78, y1 - .16, F0 + 2.60)
        else:
            b.beam((a + .1, y1, F0 + .46), (c - .1, y1, F0 + .46), .26, .92, mats.brick()); b.beam((a + .1, y1 - .03, F0 + .955), (c - .1, y1 - .03, F0 + .955), .36, .07, w, bevel=.01); leafed(b, (a + .14, y1), (c - .14, y1), F0 + 1.0, F0 + 2.62, 'dark', 4, 'green', 0.0); arch.lattice(b, (a + .14, y1), (c - .14, y1), F0 + 2.68, top + .16, 'dark', .14)
            # 坐凳栏杆 along the veranda
            arch.lattice(b, (a + .12, y0), (c - .12, y0), F0 + .06, F0 + .40, 'green', .17); b.beam((a + .1, y0, F0 + .44), (c - .1, y0, F0 + .44), .34, .06, mats.lacquer('dark'), bevel=.012)
    for s in (-1, 1): b.box((s * 4.95, (y1 + y2) / 2, F0 + 1.9), (.36, y2 - y1 + .3, 3.9), mats.plaster(F0)); b.box((s * 4.95, (y1 + y2) / 2, F0 + .45), (.42, y2 - y1 + .36, .95), mats.brick()); b.beam((s * 4.75, y0, top - .16), (s * 4.75, y1, top - .10), .12, .24, mats.lacquer('dark'))
    b.box((0, y2, F0 + 1.9), (9.6, .3, 3.9), mats.brick()); b.beam((-5.2, y0, top + .07), (5.2, y0, top + .07), .2, .2, mats.lacquer('dark')); b.box((0, 4, top + .62), (9.6, 5.8, .05), mats.lacquer('dark')); ob = b.build(coll); arch.flush_painted(b, coll)
    shinei.furnish('有鳳來儀', coll, -4.76, 4.76, y1 + .10, y2 - .16, F0 + .012, H + .22)
    r = Builder('正房屋面'); roof.gable(r, 11.4, 8.4, 2.55, 0, rng, True, bargeboard='dark'); r.build(coll, (0, 4.0, top + .02)); plaque(coll, '有鳳來儀', (0, y0 - .16, top - .40), 0, 1.75, .48)
    # the first line hangs on the viewer's right
    for x, t in ((1.65, '寶鼎茶閒煙尚綠'), (-1.65, '幽窗棋罷指猶涼')): couplet(coll, t, (x, y0 - .15, F0 + 1.62))

def couplet(coll, text, loc):
    import glob
    b = Builder('联'); b.box((0, 0, 0), (.27, .035, 1.95), mats.plain('plaque', .006, .012, .022, .3), bevel=.008); o = b.build(coll, loc); f = glob.glob('/System/Library/AssetsV2/com_apple_MobileAsset_Font8/*/AssetData/Kaiti.ttc')
    for i, ch in enumerate(text):
        c = bpy.data.curves.new(ch, 'FONT'); c.body = ch; c.size = .21; c.extrude = .005; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.font = bpy.data.fonts.load(f[0], check_existing=True) if f else c.font; t = bpy.data.objects.new(ch, c); c.materials.append(mats.lacquer('gold')); t.parent = o; t.location = (0, -.024, .80 - i * .267); t.rotation_euler = (math.pi / 2, 0, 0); coll.objects.link(t)

def wall(b, p, q, h, rng):
    """粉垣 with rubble footing and a small tiled coping."""
    p, q = V(*p, 0), V(*q, 0); L = np.linalg.norm(q - p); d = (q - p) / L; b.beam(p + V(0, 0, h / 2 - .1), q + V(0, 0, h / 2 - .1), .36, h + .2, mats.plaster(0.)); b.beam(p + V(0, 0, .12), q + V(0, 0, .12), .46, .5, mats.stone('grey'), bevel=.02)
    for sg in (1, -1): n = V(-d[1], d[0], 0) * sg; S = roof.Slope(p + d * L / 2 - n * .42 + V(0, 0, h), d * sg, n, L / 2, .42, .30, None); roof.tiles(b, S, .20, .058, rng)
    roof.ridge(b, np.stack([p + d * L * t + V(0, 0, h + .29) for t in np.linspace(0, 1, 12)]), .15, .2, 0, 0, rng)

def pebbles(b, y0, y1, half, rng, path_x=path_x, ground=ground):
    """卵石 set close by dart throwing, each a flattened ellipsoid."""
    u, v = np.meshgrid(np.linspace(0, 2 * math.pi, 9)[:-1], np.array([.12, .5, .95, 1.4]), indexing='xy'); S = np.stack([np.cos(u) * np.sin(v), np.sin(u) * np.sin(v), np.cos(v)], -1).reshape(-1, 3); S = np.vstack([S, [0, 0, 1]]); F = [[r * 8 + j, (r + 1) * 8 + j, (r + 1) * 8 + (j + 1) % 8, r * 8 + (j + 1) % 8] for r in range(3) for j in range(8)] + [[j, (j + 1) % 8, 32, 32] for j in range(8)]; F = np.array(F)
    P = []; g = .062; ys = np.arange(y0, y1, g * .87)
    for i, y in enumerate(ys):
        for x in np.arange(-half, half, g) + (i % 2) * g / 2: P.append((x + rng.normal(0, .008), y + rng.normal(0, .008)))
    P = np.array(P); n = len(P); a = rng.uniform(0, 3.14, n); s = np.stack([rng.uniform(.026, .044, n), rng.uniform(.021, .031, n), rng.uniform(.014, .024, n)], 1); Q = S[None] * s[:, None]; X = Q[..., 0] * np.cos(a)[:, None] - Q[..., 1] * np.sin(a)[:, None] + P[:, :1]; Y = Q[..., 0] * np.sin(a)[:, None] + Q[..., 1] * np.cos(a)[:, None] + P[:, 1:]; X = X + path_x(Y); Z = Q[..., 2] + ground(X, Y) + .012 - .02 * (np.abs(P[:, :1]) / half) ** 2
    flower = (np.hypot(((P[:, 1] * 1.0) % 1.5) - .75, P[:, 0]) < .30) & (np.hypot(((P[:, 1]) % 1.5) - .75, P[:, 0]) > .17); t = np.where(flower, rng.uniform(.8, 1, n), rng.uniform(0, .72, n)); b.add(np.stack([X, Y, Z], -1).reshape(-1, 3), (F[None] + (np.arange(n) * 33)[:, None, None]).reshape(-1, 4), mats.pebble(), np.repeat(t, 33), True)
    for sg in (-1, 1):  # tiles set on edge
        y = y0
        while y < y1: L = rng.uniform(.24, .34); f = lambda y_: V(path_x(y_) + sg * (half + .03), y_, float(ground(path_x(y_) + half, y_)) + .015); b.beam(f(y), f(y + L - .008), .045, .12, mats.stone('grey'), tint=rng.uniform(), bevel=.006); y += L

def build(coll, rng, eye):
    c = collection('潇湘馆', coll); house(c, rng); g = Builder('苔地'); X, Y = np.meshgrid(np.linspace(-26, 26, 260), np.linspace(-24, 26, 260), indexing='ij'); g.grid(np.stack([X, Y, ground(X, Y)], -1), mats.moss()); g.build(c)
    p = Builder('石子路'); pebbles(p, -16, -.8, .48, rng); p.build(c); w = Builder('粉垣')
    for a, q in (((-13, -15), (-13, 14)), ((13, -15), (13, 14)), ((-13, 14), (13, 14))): wall(w, a, q, 2.7, rng)
    w.build(c); B = [plants.bamboo('竹%d' % i, i, H, r) for i, (H, r) in enumerate(((9.5, .029), (8.4, .026), (10.4, .032), (7.4, .022), (9.0, .027)))]; n = 0; taken = []
    while n < 760:
        x, y = rng.uniform(-12.4, 12.4), rng.uniform(-14.5, 13); d = abs(x - path_x(y)); dens = np.sin(x * 1.1 + 2) * np.sin(y * .8) + rng.normal(0, .5)
        if d < .85 or abs(x) < 6.4 and -1.6 < y < 9.4 or abs(x) < 2.2 + .0 * y and y > -3.4 or dens < -.35 or math.hypot(x - eye[0], y - eye[1]) < 1.1: continue
        k = (y - eye[1]) / (1.0 - eye[1])  # keep the view from the lens to the door open
        if 0 < k < 1 and abs(x - eye[0] * (1 - k)) < .55 + 2.1 * k: continue
        plants.put(c, B[rng.integers(5)], (x, y, float(ground(x, y)) - .03), rng.uniform(0, 6.283), rng.uniform(.72, 1.08), rng.normal(0, .035, 2)); n += 1
    lit = [plants.litter('落叶%d' % i, i) for i in range(5)]; ms = plants.scan('moss_01', 'large|medium|_[a-z]$') if False else None; fern = plants.scan('fern_02'); gr = plants.scan('grass_medium_02'); rock = plants.scan('rock_moss_set_02')
    for _ in range(900):
        x, y = rng.uniform(-12, 12), rng.uniform(-15, 0.2)
        if abs(x - path_x(y)) < .5 and rng.uniform() < .75: continue
        plants.put(c, lit[rng.integers(5)], (x, y, float(ground(x, y)) + .012), rng.uniform(0, 6.28), rng.uniform(.7, 1.2))
    for _ in range(420):
        x, y = rng.uniform(-9, 9), rng.uniform(-14, 0); d = abs(x - path_x(y))
        if d < .62: continue
        s = fern if rng.uniform() < .22 and d > 1 else gr; plants.put(c, s[rng.integers(len(s))], (x, y, float(ground(x, y)) - .01), rng.uniform(0, 6.28), rng.uniform(.45, .9))
    for x, y, s in ((2.5, -4.6, .5), (3.3, -4.2, .32), (-2.6, -6.6, .42), (-2.2, -2.4, .55), (-3.1, -2.7, .35), (4.4, -1.6, .6)): plants.put(c, rock[rng.integers(len(rock))], (x, y, -.12), rng.uniform(0, 6.28), s)
    return c
