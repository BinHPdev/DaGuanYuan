"""庭院: what stands and lies inside the court walls. Patterned pebble paving, flower beds behind a stone kerb, single peaks of lake stone, clipped shrubs.
All in the local metres of each place: the gate at y < 0, the hall at y = 0 and beyond."""
import math
import numpy as np
from ..lib.core import Builder, V
from ..lib import mats, plants
from . import hushi
BAKE = False  # the web bake reads colours at the vertices: give it the mean of the pattern there

def stock():
    """The shrubs every tile shares: same names, same seeds as in cuizhang.py and yuan.py."""
    return dict(hy=[plants.bush('黃楊%d' % i, i + 9, .62, .72, leaves=3600, size=.052) for i in range(2)], fl=[plants.bush('杜鵑%d' % i, i + 1, .55, .75, mats.dujuan(), 130) for i in range(2)], mu=[plants.bush('牡丹%d' % i, i + 5, .5, .75, mats.mudan(), 26, 1500, .075) for i in range(2)], cao=[plants.sedge('書帶草%d' % i, i) for i in range(3)])

def floor(c, areas, holes=(), z=.055):
    """花街鋪地 over the areas (x0, x1, y0, y1) less the holes, in half-metre squares whose colour is read at their middles."""
    b = Builder('花街'); m = mats.huajie()
    for x0, x1, y0, y1 in areas:
        for i in range(math.floor(x0 * 2), math.ceil(x1 * 2)):
            for j in range(math.floor(y0 * 2), math.ceil(y1 * 2)):
                p, q = i / 2 + .25, j / 2 + .25
                if any(h[0] < p < h[1] and h[2] < q < h[3] for h in holes): continue
                b.add([(p + sx * .25, q + sy * .25, z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [(p, q, z)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], m, 0. if BAKE else .5)
    b.build(c)

def walk(c, y0, y1, w=1.1, kind='grey', x=0.):
    """甬路: flagstones between two kerbs."""
    b = Builder('院路'); b.box((x, (y0 + y1) / 2, .02), (2 * w, y1 - y0, .10), mats.paving()); n = max(1, round((y1 - y0) / 1.1)); L = (y1 - y0) / n; [b.box((x + s * (w + .09), y0 + L * (i + .5), .03), (.18, L - .012, .14), mats.stone(kind), tint=.3 + .4 * ((i * 7 + s) % 3) / 2, bevel=.015) for s in (-1, 1) for i in range(n)]; b.build(c)

def bed(c, x0, x1, y0, y1, rng, S, peaks=(), shrubs='hy', n=6, keep=(), h=.34, kind='grey'):
    """花臺: soil held by a moulded stone kerb, its edge sewn with 書帶草. peaks: (x, y, H, seed); keep: (x, y, r) left free for trees set by the caller."""
    b = Builder('花臺'); st = mats.stone(kind); b.box(((x0 + x1) / 2, (y0 + y1) / 2, h / 2 - .1), (x1 - x0 - .2, y1 - y0 - .2, h + .10), mats.moss_dark())
    for p, q in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
        p, q = V(*p, 0), V(*q, 0); L = np.linalg.norm(q - p); k = max(1, round(L / 1.25)); d = (q - p) / k
        for i in range(k): a, e = p + d * i, p + d * (i + 1); g = unit_(d) * .006; t = rng.uniform(.25, .75); b.beam(a + g + V(0, 0, h / 2 - .06), e - g + V(0, 0, h / 2 - .06), .15, h - .02, st, tint=t, bevel=.01); b.beam(a + g + V(0, 0, h + .01), e - g + V(0, 0, h + .01), .24, .085, st, tint=t + .1, bevel=.02)
    for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)): b.box((x, y, h / 2 + .01), (.27, .27, h + .16), st, bevel=.025, tint=.5)
    b.build(c); taken = [(p[0], p[1], p[2] * .27) for p in peaks] + list(keep)
    for x, y, H, seed in peaks: hushi.peak(c, (x, y, h - .12), rng.uniform(-.5, .5), H, seed)
    free = lambda x, y, r: all(math.hypot(x - a, y - e) > q + r for a, e, q in taken)
    for _ in range(400):
        if n <= 0: break
        x, y = rng.uniform(x0 + .6, x1 - .6), rng.uniform(y0 + .6, y1 - .6)
        if free(x, y, .42): k = S[shrubs]; plants.put(c, k[rng.integers(len(k))], (x, y, h - .03), rng.uniform(0, 6.28), rng.uniform(.8, 1.05)); taken.append((x, y, .42)); n -= 1
    P = [(x, y) for x in np.arange(x0 + .26, x1 - .2, .27) for y in (y0 + .26, y1 - .26)] + [(x, y) for y in np.arange(y0 + .5, y1 - .4, .27) for x in (x0 + .26, x1 - .26)] + [(rng.uniform(x0 + .4, x1 - .4), rng.uniform(y0 + .4, y1 - .4)) for _ in range(int((x1 - x0) * (y1 - y0) * 3))]
    for x, y in P:
        if free(x, y, -.05): plants.put(c, S['cao'][rng.integers(3)], (x + rng.normal(0, .03), y + rng.normal(0, .03), h - .02), rng.uniform(0, 6.28), rng.uniform(.75, 1.1))
def unit_(d): return d / np.linalg.norm(d)

def vat(c, x, y, r=.52, z=.05):
    """大缸 for goldfish, on a carved stone ring."""
    b = Builder('魚缸'); b.lathe((x, y, z), [(r * .95, 0), (r * .98, .06), (r * .84, .10), (r * .84, .16), (r * .92, .20), (r * .92, .24)], mats.stone('white'), 28); b.lathe((x, y, z + .24), [(r * .62, 0), (r * .80, .12), (r * .97, .34), (r, .48), (r * .94, .60), (r * .97, .64), (r * .97, .69), (r * .86, .69), (r * .84, .60)], mats.lacquer('dark'), 32); b.lathe((x, y, z + .82), [(r * .85, 0), (.001, .001)], mats.plain('缸水', .012, .022, .018, .08), 28); b.build(c)
def burner(c, x, y, z=.05):
    """銅香爐 before a Buddha hall: three legs, two ears, a pierced lid."""
    b = Builder('香爐'); m = mats.bronze(); b.box((x, y, z + .22), (1.0, 1.0, .44), mats.stone('white'), bevel=.03); b.box((x, y, z + .47), (1.16, 1.16, .08), mats.stone('white'), bevel=.02); z += .51
    for a in (.5, 2.6, 4.7): b.tube([(x + .24 * math.cos(a), y + .24 * math.sin(a), z + .34), (x + .31 * math.cos(a), y + .31 * math.sin(a), z + .18), (x + .27 * math.cos(a), y + .27 * math.sin(a), z)], [.07, .05, .06], m, 10)
    b.lathe((x, y, z + .26), [(.05, 0), (.26, .05), (.36, .18), (.37, .30), (.32, .40), (.30, .44), (.38, .47), (.38, .51), (.30, .51)], m, 32); b.lathe((x, y, z + .77), [(.34, 0), (.33, .06), (.25, .17), (.12, .25), (.05, .28), (.07, .33), (.06, .39), (.001, .43)], m, 28)
    for s in (-1, 1): b.tube([(x + s * .34, y, z + .70), (x + s * .45, y, z + .78), (x + s * .46, y, z + .98), (x + s * .40, y, z + 1.04)], .030, m, 8)
    b.build(c)

def grand(c, spec, rng, d=.055):
    """「迎面突出插天的大玲瓏山石來，四面群繞各式石塊」. spec: (x, y, H, R) of every peak, the tallest first."""
    s = np.array(spec); lo = s[:, :2].min(0) - 2.4; hi = s[:, :2].max(0) + 2.4; F = hushi.warped((*lo, -.4), (*hi, s[:, 2].max() * 1.18), d, rng, .40)
    for x, y, H, R in spec: hushi.heap(F, x, y, H, R, rng, 1.35)
    hushi.eyes(F, rng, 5 * len(spec), 1.0); W = [.20 * F.noise(rng, .8) for _ in range(3)]; F.stones(rng, 1.25, .20, .06, .10, squash=(1, 1, 1.4), warp=W); hushi.weather(F, rng, .95, 1.1); return F.mesh('玲瓏山石', mats.taihu(), c, adapt=.05, r=.2)
