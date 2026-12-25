"""翠嶂。第十七回：「白石峻嶒，或如鬼怪，或如猛獸，縱橫拱立，上面苔蘚成斑，藤蘿掩映，其中微露羊腸小徑」，「山上有鏡面白石一塊」。
The gate is on -y; the path climbs through a cleft that closes overhead into a cave."""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection, unit
from ..lib import mats, plants, kit
from .xiaoxiang import pebbles
from . import hushi
PLANE = -3.95   # the smooth face looks at the gate
def path_x(y): return .9 + 1.7 * np.sin((y + 1.5) * .24)
def ground(x, y): return .05 * np.sin(x * .8) * np.sin(y * .7) + (.06 + .08 * np.clip(np.maximum((np.abs(x) - 21) / 6, (y - 3.8) / 2.4), 0, 1)) * (1 - np.exp(-np.maximum(np.abs(x - path_x(y)) - .45, 0) * 1.4)) + .028 * np.maximum(y + 6, 0)

def cast(rng, n, o, d):
    dg = bpy.context.evaluated_depsgraph_get(); s = bpy.context.scene; out = []
    for i in range(n):
        ok, p, nn, _, _, _ = s.ray_cast(dg, o[i], d[i])
        if ok: out.append((*p, *nn))
    return np.array(out)

def dress(c, rng, span=25, rays=230000):
    """藤蘿: leaves laid on the real rock surface by ray casting, plus trailing strands and ferns on ledges."""
    bpy.context.view_layer.update(); x, z = rng.uniform(-span, span, rays), rng.uniform(.4, 9.5, rays); m = np.sin(x * .75 + 1.1 * np.sin(z * .6)) * .6 + np.sin(z * .9 + x * .33 + 2) * .45 + rng.normal(0, .05, rays); keep = (m > .60) & ~((np.abs(x - FACE[0]) < .75) & (np.abs(z - FACE[1]) < 1.6)); x, z = x[keep], z[keep]; n = len(x); o = np.stack([x, np.full(n, -9.), z], 1); d = unit(np.stack([rng.normal(0, .25, n), np.ones(n), rng.normal(-.12, .2, n)], 1)); h = cast(rng, n, o.tolist(), d.tolist()); h = h[(h[:, 2] > .35) & (h[:, 1] < 8.5) & ~((np.abs(h[:, 0] - FACE[0]) < .75) & (np.abs(h[:, 2] - FACE[1]) < 1.6) & (h[:, 1] < -2.2)) & ~((np.abs(h[:, 0] - path_x(h[:, 1])) < 1.7) & (h[:, 1] > -4.4) & (h[:, 2] < 3.2))]; p, nn = h[:, :3], unit(h[:, 3:]); nn = np.where((nn[:, 1:2] > 0) & (np.abs(nn[:, 2:]) < .5), -nn, nn); k = len(p)
    b = Builder('藤蘿'); q = p + nn * rng.uniform(.015, .10, k)[:, None]; dd = V(0, 0, -.8) + rng.normal(0, .6, (k, 3)); dd = dd - nn * (dd * nn).sum(1)[:, None] * .8 + nn * .15; v, f = plants._leaves(q, dd, nn, rng.uniform(.05, .085, k), rng.uniform(.045, .07, k), rng, .12, .35); b.add(v, f, mats.ivy(), np.repeat(rng.uniform(0, 1, k), 8), True)
    for i in rng.choice(k, min(k, 260), False):  # trailing strands
        if p[i, 2] < 2.2 or abs(p[i, 0] - path_x(p[i, 1])) < 1.7 or abs(p[i, 0] - FACE[0]) < .9 or abs(p[i, 0] - path_x(p[i, 1])) > 7 and rng.uniform() < .4: continue
        L = min(rng.uniform(.6, 2.2), p[i, 2] - 1.0); u = np.linspace(0, 1, 12); s = p[i] + nn[i] * (.12 + .10 * u[:, None]) - V(0, 0, 1) * (L * u)[:, None] + np.stack([.05 * np.sin(u * 5 + i), .03 * np.cos(u * 4), 0 * u], 1); b.tube(s, .006, mats.lacquer('raw'), 4, .5, False); m = int(L * 34); t = rng.uniform(0, 11, m).astype(int); a = rng.uniform(0, 6.283, m); v, f = plants._leaves(s[t] + rng.normal(0, .012, (m, 3)), np.stack([np.cos(a), np.sin(a), rng.uniform(-1.1, -.2, m)], 1), rng.normal(0, .4, (m, 3)) + V(0, -.4, .8), rng.uniform(.06, .11, m), rng.uniform(.045, .075, m), rng, .12, .4); b.add(v, f, mats.ivy(), np.repeat(rng.uniform(.2, 1, m), 8), True)
    b.build(c); n = 900; o = np.stack([rng.uniform(-span, span, n), rng.uniform(-3, 5, n), np.full(n, 14.)], 1); h = cast(rng, n, o.tolist(), [[0, 0, -1]] * n); F = plants.scan('fern_02') + [plants.sedge('書帶草%d' % i, i) for i in range(3)]
    for r in h[(h[:, 2] > .8) & (h[:, 5] > .55)]: plants.put(c, F[rng.integers(len(F))], (r[0], r[1], r[2] - .02), rng.uniform(0, 6.28), rng.uniform(.5, 1.1))

FACE = (3.75, 3.30, .50, 1.36)   # x, z, half width, half height of the smooth face on the hill
def mirror(c, F):
    """「山上有鏡面白石一塊，正是迎面留題處」: the rock itself, worn flat on one side beside the cave, with the five characters cut into it from top to bottom and filled with cinnabar that has weathered."""
    x, z, w, h = FACE; size = .43; j = lambda v, a, n: int(np.clip(round((v - F.lo[a]) / F.d), 0, n - 1))
    for i, ch in enumerate('曲徑通幽處'):
        q = z + (2 - i) * size * 1.16; col = F.f[j(x, 0, F.n[0]), :, j(q, 2, F.n[2])]; k = np.flatnonzero(col < 0); y = PLANE if not len(k) else F.lo[1] + (k[0] - col[k[0]] / max(col[k[0] - 1] - col[k[0]], 1e-6)) * F.d   # the stone's own surface under each character
        for dx, dz, dy, m in ((-.012, .012, -.012, mats.plain('刻影', .035, .030, .026, .95)), (0, 0, -.020, mats.plain('朱砂', .30, .024, .014, .85))): kit.text(c, ch, (x + dx, min(y, PLANE) + dy, q + dz), size, m, (math.pi / 2, 0, 0), extrude=.010)

def flags(b, y0, y1, half, rng, path_x, ground, m):
    """石板 laid across a winding path, each a little out of true."""
    y = y0
    while y < y1:
        L = rng.uniform(.38, .62); c = y + L / 2; x = float(path_x(c)); t = math.atan2(float(path_x(c + .1) - path_x(c - .1)), .2); cut = rng.uniform(-.25, .25) * half
        for u0, u1 in ((-half, cut), (cut, half)): u = (u0 + u1) / 2; a = -t + rng.normal(0, .012); b.box((x + u * math.cos(t), c - u * math.sin(t), float(ground(np.array(x + u), np.array(c))) + .015 + rng.normal(0, .004)), (u1 - u0 - .022, L - .022, .10), m, np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]), rng.uniform(.1, .9), .012)
        y += L

def path_out(y): return np.where(np.asarray(y) < 6.5, path_x(np.minimum(y, 6.5)), path_x(6.5) + (2.4 - path_x(6.5)) * np.clip((np.asarray(y) - 6.5) / 2, 0, 1))
def build(coll, rng, eye=(0, -17, 1.6), near=True):
    """The hill of lake stone with what stands before it: a paved way in, beds edged with 書帶草, single peaks among pine, bamboo and flowers."""
    c = collection('翠嶂', coll); g = Builder('地'); X, Y = np.meshgrid(np.linspace(-34, 34, 260), np.linspace(-22, 34, 240), indexing='ij'); g.grid(np.stack([X, Y, ground(X, Y)], -1), mats.moss_dark()); g.build(c)
    hill, F = hushi.screen(c, np.random.default_rng(12), path_x, FACE, PLANE); mirror(c, F); g_ = lambda x, y: float(ground(np.array(float(x)), np.array(float(y)))); P = lambda x, y, dz=0.: (x, y, g_(x, y) + dz)
    def on(x, y):  # top of the hill there
        i, j = round((x - F.lo[0]) / F.d), round((y - F.lo[1]) / F.d); k = np.flatnonzero(F.f[i, j] < 0); return F.lo[2] + k[-1] * F.d if len(k) else g_(x, y)
    b = Builder('山徑'); st = mats.stone('white'); flags(b, -10.9, -4.6, 1.15, rng, path_x, ground, st); flags(b, -4.6, 8.6, .82, rng, path_out, ground, st)
    for s in (-1, 1): f = lambda y, s=s: path_x(y) + s * 1.50; pebbles(b, -10.9, -5.0, .30, rng, f, ground); y = np.linspace(-10.9, -5.0, 9); [b.beam(P(float(f(y[i])) + s * .38, y[i], .05), P(float(f(y[i + 1])) + s * .38, y[i + 1], .05), .12, .16, st, tint=rng.uniform(), bevel=.015) for i in range(8)]
    b.build(c); off = lambda x, y: abs(x - float(path_x(y))); S = [plants.sedge('書帶草%d' % i, i) for i in range(3)]; tuft = lambda x, y, s=1.: plants.put(c, S[rng.integers(3)], P(x, y, -.01), rng.uniform(0, 6.28), s * rng.uniform(.85, 1.2))
    for s in (-1, 1):  # edging: along the way in and along the road
        for y in np.arange(-10.6, -4.9, .21): [tuft(float(path_x(y)) + s * (2.02 + q * .2) + rng.normal(0, .03), y + rng.normal(0, .04)) for q in range(2)]
        for x in np.arange(2.9, 21, .21): [tuft(s * x + rng.normal(0, .04) + (.9 if s > 0 else -.9) * 0, -10.35 + .2 * q + rng.normal(0, .03)) for q in range(2)]
    for x, y, H, k in ((-4.6, -7.2, 3.2, 2), (-5.7, -6.7, 2.2, 5), (6.4, -7.0, 2.8, 3), (12.6, -7.4, 3.4, 4), (13.7, -6.8, 2.0, 5), (-13.2, -7.0, 2.8, 3), (-12.2, -7.5, 1.6, 5)):   # single peaks in the beds, each with its cushion of grass
        hushi.peak(c, P(x, y, -.1), rng.uniform(0, 6.28), H if H > 1.8 else 2.2, k, 1. if H > 1.8 else .7); [tuft(x + H * .36 * math.cos(a) * rng.uniform(.9, 1.2), y + H * .34 * math.sin(a) * rng.uniform(.9, 1.2)) for a in np.arange(0, 6.28, .30)]
    fl = [plants.bush('杜鵑%d' % i, i + 1, .55, .75, mats.dujuan(), 130) for i in range(2)]; mu = [plants.bush('牡丹%d' % i, i + 5, .5, .75, mats.mudan(), 26, 1500, .075) for i in range(2)]; hy = [plants.bush('黃楊%d' % i, i + 9, .62, .72, leaves=3600, size=.052) for i in range(2)]
    for K, pts in ((mu, ((-3.4, -8.6), (-3.2, -7.6), (-4.1, -9.1), (4.6, -8.8), (5.2, -8.0), (3.9, -9.3), (4.4, -7.4))), (fl, ((-7.4, -7.4), (-8.2, -6.6), (-7.0, -6.3), (8.2, -7.2), (9.0, -6.4), (8.0, -6.1), (-15.4, -7.2), (-16.1, -6.4), (15.6, -7.0), (16.4, -6.3), (-9.0, -8.2), (9.8, -8.3))), (hy, ((-10.2, -7.6), (-10.9, -6.6), (10.7, -7.2), (11.0, -8.6), (-17.6, -7.0), (17.9, -7.0), (-19, -6.6), (19.4, -6.6), (3.6, -5.6), (-3.2, -5.4)))):
        for x, y in pts: plants.put(c, K[rng.integers(2)], P(x, y, -.02), rng.uniform(0, 6.28), rng.uniform(.85, 1.15))
    pn = [plants.pine('山松%d' % i, i + 21, h, l, .008) for i, (h, l) in enumerate(((6.2, .42), (5.0, -.40)))]; bb = [plants.bamboo('山竹%d' % i, i + 3, h, .020, 1.7) for i, h in enumerate((5.2, 4.4))]
    for x, y, i, s in ((-8.4, 2.6, 0, 1.), (8.9, 2.4, 1, 1.05), (-16.4, 1.6, 1, .95), (17.6, 1.6, 0, .9), (-1.2, 5.2, 1, .8)): plants.put(c, pn[i], (x, y, on(x, y) - .35), rng.uniform(0, 6.28), s)   # pines rooted in the clefts
    for cx, cy, n in ((-6.6, -5.6, 16), (10.0, -5.0, 18), (-14.6, -5.4, 14), (15.0, -5.2, 12)):
        for _ in range(n): x, y = cx + rng.normal(0, .55), cy + rng.normal(0, .35); plants.put(c, bb[rng.integers(2)], P(x, y, -.05), rng.uniform(0, 6.28), rng.uniform(.75, 1.1))
    dress(c, rng, 25, 300000)
    for _ in range(26):  # behind the hill: flowers in groups under pines, not a thicket
        x, y = rng.uniform(-20, 20), rng.uniform(10.5, 17)
        if abs(x - 2.4) > 3.5 and abs(abs(x) - 29) > 3: [plants.put(c, (fl + hy)[rng.integers(4)], P(x + rng.normal(0, .8), y + rng.normal(0, .6), -.02), rng.uniform(0, 6.28), rng.uniform(.8, 1.2)) for _ in range(3)]
    PN = [plants.pine('園松%d' % i, i + 3, h, l, .008) for i, (h, l) in enumerate(((9.5, .28), (8, -.3)))]
    for x, y, i, s in ((-9, 12.5, 0, .85), (13, 12.5, 1, .9), (-18, 13, 1, .85), (21, 12.5, 0, .8)): plants.put(c, PN[i], P(x, y, -.1), rng.uniform(0, 6.28), s)
    return c
