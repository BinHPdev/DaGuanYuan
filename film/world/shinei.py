"""室內: what stands in the halls. Sources in research/interiors.md; every line quoted there is from research/yuanwen.
A room is given by its walls: x0..x1, the window wall at y0 (south, towards -y), the back wall at y1, floor z and height h."""
import math
import numpy as np
from types import SimpleNamespace as NS
from ..lib.core import Builder, V, unit
from ..lib import mats, arch, kit, plants
T = mats.tone

class On(Builder):
    """Draw into another builder from a place of one's own: loc, turned by rot about z, scaled."""
    def __init__(self, b, loc=(0, 0, 0), rot=0., s=1.): self.b, self.o, self.k = b, V(*loc), s; c, n = math.cos(rot), math.sin(rot); self.R = np.array([[c, -n, 0], [n, c, 0], [0, 0, 1]])
    def add(self, verts, faces, mat, tint=.5, smooth=False): self.b.add(np.asarray(verts, float).reshape(-1, 3) * self.k @ self.R.T + self.o, faces, mat, tint, smooth)
wood = lambda k='dark': mats.lacquer(k)
def dyed(p, c, size, col, bevel=.01, m=None): p.box(c, size, m or mats.dye(), tint=T(col), bevel=bevel)

# ---------- furniture; each stands on z = 0 with its front to -y ----------
def table(p, L=1.6, D=.7, H=.83, m=None, top=None, stretch=True, apron=.11):
    """方桌 / 書案: waisted, straight legs ending in hoof feet."""
    m = m or wood(); p.box((0, 0, H - .02), (L, D, .04), m, bevel=.012); p.box((0, 0, H - .055), (L - .07, D - .07, .035), m)
    if top: p.box((0, 0, H + .001), (L - .12, D - .12, .012), top, bevel=.003, tint=.7)
    for x in (-1, 1):
        for y in (-1, 1):
            q = V(x * (L / 2 - .06), y * (D / 2 - .06), 0); p.beam(q + V(0, 0, .05), q + V(0, 0, H - .07), .058, .058, m, up=(1, 0, 0), bevel=.012); p.box(q + V(-x * .012, -y * .012, .028), (.078, .078, .056), m, bevel=.02)
    for s in (-1, 1):
        p.box((0, s * (D / 2 - .06), H - .07 - apron / 2), (L - .16, .024, apron), m, bevel=.008); p.box((s * (L / 2 - .06), 0, H - .07 - apron / 2), (.024, D - .16, apron), m, bevel=.008)
        if stretch: p.box((0, s * (D / 2 - .06), H - .07 - apron - .09), (L - .16, .026, .026), m, bevel=.008); p.box((s * (L / 2 - .06), 0, H - .07 - apron - .09), (.026, D - .16, .026), m, bevel=.008)
        if stretch: [p.box((x, s * (D / 2 - .06), H - .07 - apron - .045), (.022, .022, .07), m) for x in np.linspace(-L / 4, L / 4, 3)]
def altar(p, L=2.6, D=.45, H=.92, m=None):
    """翹頭案: long side table with upturned ends and carved end panels."""
    m = m or wood(); p.box((0, 0, H - .025), (L, D, .05), m, bevel=.012)
    for s in (-1, 1):
        x = s * (L / 2 - .012); p.beam((x - s * .10, 0, H - .004), (x + s * .015, 0, H + .055), D, .036, m, up=(0, 1, 0) if 0 else (0, 0, 1), bevel=.01); x = s * (L / 2 - .32)
        for y in (-1, 1): p.box((x, y * (D / 2 - .05), (H - .05) / 2), (.075, .05, H - .05), m, bevel=.012); p.box((s * (L / 2 - .32) - s * .0, y * (D / 2 - .05), H - .11), (.52, .022, .12), m, bevel=.01)
        p.box((x, 0, .045), (.09, D + .02, .07), m, bevel=.015); p.box((x, 0, H * .55), (.022, D - .14, H * .52), m); [p.tube([(x + e * .016, .09 * math.cos(a), H * .55 + .20 * math.sin(a)) for a in np.linspace(0, 6.283, 17)], .010, m, 5, .7, False) for e in (-1, 1)]
    p.box((0, 0, H - .10), (L - .7, .022, .08), m, bevel=.01)
def chair(p, kind='official', m=None, cushion='indigo'):
    """官帽椅 / 圈椅."""
    m = m or wood(); w, d, h = .58, .47, .49; p.box((0, 0, h - .02), (w, d, .045), m, bevel=.014); r = .017
    if cushion: dyed(p, (0, -.005, h + .02), (w - .09, d - .09, .035), cushion, .015)
    for x in (-1, 1):
        for y in (-1, 1): p.tube([(x * (w / 2 - .03) * 1.05, y * (d / 2 - .03) * 1.05, 0), (x * (w / 2 - .03), y * (d / 2 - .03), h)], r, m, 8)
        p.tube([(x * (w / 2 - .03), -d / 2 + .03, .15), (x * (w / 2 - .03), d / 2 - .03, .15)], .012, m, 6)
    p.box((0, -d / 2 + .035, .07), (w - .06, .05, .026), m, bevel=.008); p.tube([(-w / 2 + .03, d / 2 - .03, .20), (w / 2 - .03, d / 2 - .03, .20)], .012, m, 6); p.box((0, -d / 2 + .03, h - .085), (w - .09, .016, .07), m, bevel=.006)
    if kind == 'round':
        a = np.linspace(-.35, math.pi + .35, 25); R = np.stack([(w / 2 + .02) * np.cos(a), -.03 + (d / 2 + .02) * np.sin(a) * 1.05, .74 + .20 * np.clip(np.sin(a), 0, 1) ** 1.4], 1); p.tube(R, .019, m, 9)
        for x in (-1, 1): p.tube([(x * (w / 2 - .03), d / 2 - .03, h), (x * (w / 2 - .05), d / 2 - .0, .90)], .015, m, 8); p.tube([(x * (w / 2 - .03), -d / 2 + .05, h), (x * (w / 2 + .0), -d / 2 + .09, .745)], .014, m, 8)
        top = .93
    else:
        top = 1.10
        for x in (-1, 1): p.tube([(x * (w / 2 - .03), d / 2 - .03, h), (x * (w / 2 - .03), d / 2 - .02, .80), (x * (w / 2 - .035), d / 2 + .05, top)], .016, m, 8); p.tube([(x * (w / 2 - .03), d / 2 - .02, .76), (x * (w / 2 + .0), 0, .73), (x * (w / 2 + .0), -d / 2 + .05, .715)], .015, m, 8); p.tube([(x * (w / 2 - .01), -d / 2 + .06, h), (x * w / 2, -d / 2 + .08, .715)], .013, m, 8)
        x = np.linspace(-w / 2 - .06, w / 2 + .06, 13); p.tube(np.stack([x, np.full(13, d / 2 + .05), top + .02 * np.cos(x * 9)], 1), .020, m, 9)
    z = np.linspace(h, top - .01, 7); y = d / 2 - .03 + .03 * np.sin(np.linspace(0, 3.4, 7)) + np.linspace(0, .07, 7) ** 1; p.grid(np.stack([np.stack([np.full(7, sx * .075), y, z], 1) for sx in (-1, 1)]), m, .6, True); p.grid(np.stack([np.stack([np.full(7, sx * .075), y + .012, z], 1) for sx in (1, -1)]), m, .6, True)
def stool(p, col='celadon', m=None):
    """繡墩: a drum with bosses and a ring of cloth on top."""
    m = m or mats.glaze(); p.lathe((0, 0, 0), [(.135, 0), (.15, .02), (.185, .12), (.20, .24), (.185, .36), (.15, .455), (.14, .47)], m, 28, T(col)); [p.tube([(r * math.cos(a), r * math.sin(a), z) for a in np.linspace(0, 6.283, 29)], .006, m, 5, T('gold'), False) for r, z in ((.168, .07), (.168, .41))]
    p.lathe((0, 0, .468), [(.150, 0), (.152, .012), (.13, .024), (.01, .026)], mats.dye(), 24, T('crimson'))
def bench(p, L=1.1, m=None): m = m or wood('raw'); p.box((0, 0, .45), (L, .22, .045), m, bevel=.012); [p.beam((x * (L / 2 - .12) + x * .05, y * .10, 0), (x * (L / 2 - .12), y * .05, .43), .045, .045, m, up=(1, 0, 0), bevel=.008) for x in (-1, 1) for y in (-1, 1)]; [p.box((x * (L / 2 - .10), 0, .22), (.03, .15, .03), m) for x in (-1, 1)]
def cushion(p, c, s, col, trim='gold', rot=0): q = On(p, c, rot); u = np.linspace(-1, 1, 11); X, Y = np.meshgrid(u, u, indexing='ij'); f = np.clip((1 - X ** 4) * (1 - Y ** 4), 0, 1) ** .45; [q.grid(np.stack([X * s[0] / 2 * (1 - .05 * (1 - np.abs(Y))), Y * s[1] / 2 * (1 - .05 * (1 - np.abs(X))), g * f * s[2] / 2 + s[2] / 2], -1), mats.dye(), T(col), True, g < 0) for g in (1, -1)]; e = [(-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1)]; q.tube([(x * s[0] / 2 * .99, y * s[1] / 2 * .99, s[2] / 2) for x, y in e], .007, mats.dye(), 5, T(trim), False)
def couch(p, rng, L=2.0, D=1.02, m=None, seat='indigo', roll='crimson', tea=True, plain=False):
    """羅漢榻 with a low table and two seats."""
    m = m or wood(); H = .44; p.box((0, 0, H - .03), (L, D, .06), m, bevel=.014); p.box((0, 0, H - .085), (L - .06, D - .06, .05), m); [p.box((x * (L / 2 - .06), y * (D / 2 - .06), .19), (.10, .10, .38), m, bevel=.03) for x in (-1, 1) for y in (-1, 1)]
    for s in (-1, 1): p.box((0, s * (D / 2 - .05), H - .15), (L - .2, .03, .10), m, bevel=.012)
    p.box((0, D / 2 - .03, H + .19), (L, .035, .38), m, bevel=.015); [p.box((x * (L / 2 - .02), .06, H + .14), (.035, D - .14, .28), m, bevel=.015) for x in (-1, 1)]
    if not plain: arch.lattice(p, (-L / 2 + .1, D / 2 - .055), (L / 2 - .1, D / 2 - .055), H + .05, H + .33, 'dark', .13, .014, .02)
    dyed(p, (0, -.01, H + .025), (L - .1, D - .1, .05), seat, .02)
    if tea: q = On(p, (0, .02, H + .05)); table(q, .62, .52, .27, m, None, False, .05); teaset(On(q, (0, 0, .27)), rng)
    for s in (-1, 1): cushion(p, (s * (L / 2 - .33), .10, H + .05), (.50, .50, .09), roll); q = On(p, (s * (L / 2 - .33), D / 2 - .17, H + .20)); q.tube([(-.22, 0, 0), (-.20, 0, 0), (.20, 0, 0), (.22, 0, 0)], [.05, .085, .085, .05], mats.dye(), 14, T(roll))
def drape(p, a, c, z0, z1, col, rng, folds=9, amp=.045, gather=1., m=None, trim=None):
    """Hanging cloth from a to c (x, y); gather < 1 pulls the foot together towards a."""
    a, c = V(*a, 0), V(*c, 0); L = np.linalg.norm(c - a); d = (c - a) / L; n = V(-d[1], d[0], 0); k = folds * 6 + 1; u = np.linspace(0, 1, k); v = np.linspace(0, 1, 9); P = []; ph = rng.uniform(0, 6)
    for t in v: g = 1 - (1 - gather) * np.sin(min(t * 1.45, 1) * math.pi / 2) ** 1.5; P.append(a + d * (u * L * g)[:, None] + n * (amp * (.35 + .65 * t) * np.sin(u * folds * 6.283 + ph + .5 * np.sin(t * 3)))[:, None] + V(0, 0, z1 - (z1 - z0) * t))
    P = np.stack(P); tn = np.full(P.shape[:2], T(col)); [p.grid(P + n * e * .003, m or mats.dye(), tn.ravel(), True, e < 0) for e in (-1, 1)]
    if trim: [p.tube(P[r], .008, mats.dye(), 5, T(trim), False) for r in (-1,)]
def bed(p, rng, col='onion', quilt=('crimson', 'pink'), L=2.15, D=1.45, H=2.35, m=None, fine=True):
    """架子床: four posts and a canopy, low lattice rails, gauze curtains tied back."""
    m = m or wood(); s0 = .46; p.box((0, 0, s0 - .04), (L, D, .08), m, bevel=.015); p.box((0, -D / 2 + .04, s0 - .15), (L - .2, .03, .16), m, bevel=.015); [p.box((x * (L / 2 - .06), y * (D / 2 - .06), .20), (.11, .11, .40), m, bevel=.03) for x in (-1, 1) for y in (-1, 1)]
    X = [-L / 2 + .05, L / 2 - .05] + ([-L / 2 + .55, L / 2 - .55] if fine else [])
    for i, x in enumerate(X): [p.box((x, y, (s0 + H) / 2), (.05, .05, H - s0), m, bevel=.012) for y in ((-D / 2 + .05, D / 2 - .05) if i < 2 else (-D / 2 + .05,))]
    p.box((0, 0, H + .02), (L + .06, D + .06, .05), m, bevel=.015); y0 = -D / 2 + .05; y1 = D / 2 - .05; kd = 'dark'
    arch.lattice(p, (-L / 2 + .08, y1), (L / 2 - .08, y1), s0 + .02, s0 + .42, kd, .13, .015, .025); [arch.lattice(p, (x, y0 + .03), (x, y1 - .03), s0 + .02, s0 + .42, kd, .13, .015, .025) for x in (-L / 2 + .05, L / 2 - .05)]
    if fine: [arch.lattice(p, (a, y0), (c, y0), s0 + .02, s0 + .42, kd, .12, .015, .025) for a, c in ((-L / 2 + .08, -L / 2 + .53), (L / 2 - .53, L / 2 - .08))]
    arch.lattice(p, (-L / 2 + .08, y0), (L / 2 - .08, y0), H - .26, H - .02, kd, .12, .015, .025)
    drape(p, (-L / 2 + .03, y0 - .06), (0, y0 - .06), s0 - .05, H - .20, col, rng, 7, .035, .22); drape(p, (L / 2 - .03, y0 - .06), (0, y0 - .06), s0 - .05, H - .20, col, rng, 7, .035, .22); drape(p, (-L / 2 + .1, y1 - .04), (L / 2 - .1, y1 - .04), s0 + .05, H - .04, col, rng, 14, .018); [drape(p, (x, y0 + .1), (x, y1 - .1), s0 + .05, H - .04, col, rng, 9, .018) for x in (-L / 2 + .09, L / 2 - .09)]
    drape(p, (-L / 2, y0 - .08), (L / 2, y0 - .08), H - .30, H + .02, quilt[0], rng, 16, .014, trim='gold'); dyed(p, (0, 0, s0 + .05), (L - .14, D - .14, .10), 'bone', .03)
    for i, q in enumerate(quilt): u, v = np.meshgrid(np.linspace(0, 1, 15), np.linspace(0, 1, 9), indexing='ij'); p.grid(np.stack([-.32 + 1.24 * u, -D / 2 + .12 + (D - .24) * v if i == 0 else D / 2 - .5 + .38 * v, s0 + .12 + .05 * i + .055 * np.sin(np.pi * v) ** .4 * np.sin(np.pi * np.clip(u, .03, .97)) ** .3 + .008 * np.sin(u * 17 + v * 9)], -1), mats.dye(), T(q), True)
    for y in (-.26, .26): q = On(p, (-L / 2 + .30, y, s0 + .19)); q.box((0, 0, 0), (.24, .46, .15), mats.dye(), tint=T(quilt[-1]), bevel=.05); [q.box((0, e * .232, 0), (.17, .012, .10), mats.dye(), tint=T('gold'), bevel=.02) for e in (-1, 1)]
def books(p, rng, L, D=.22, H=.26, lying=.75):
    """線裝書 in blue cases, mostly lying, along a shelf from x = 0."""
    x = .02; C = ('indigo', 'navy', 'blue', 'slate', 'tan', 'indigo')
    while x < L - .16:
        w = rng.uniform(.15, .18)
        if rng.uniform() < lying:
            z = 0; n = int(rng.integers(2, 7))
            for _ in range(n):
                h = rng.uniform(.025, .055)
                if z + h > H: break
                c = T(C[rng.integers(len(C))]); o = rng.normal(0, .008, 2); p.box((x + w / 2 + o[0], o[1], z + h / 2), (w - .006, D - .02, h - .010), mats.dye(), tint=T('paper')); [p.box((x + w / 2 + o[0], o[1], z + e), (w, D, .005), mats.dye(), tint=c) for e in (.004, h - .004)]; p.box((x + w / 2 + o[0], o[1] + D / 2 - .003, z + h / 2), (w, .006, h - .004), mats.dye(), tint=c); z += h
            x += w + rng.uniform(.01, .04)
        else:
            for _ in range(int(rng.integers(3, 7))):
                t = rng.uniform(.018, .034)
                if x + t > L: break
                h = min(H - .01, rng.uniform(.20, .25)); p.box((x + t / 2, 0, h / 2), (t - .002, D - .05, h), mats.dye(), tint=T(C[rng.integers(len(C))])); x += t
            x += .02
def shelf(p, rng, W=1.1, H=2.0, D=.34, n=4, m=None, full=True):
    """書架, stacked with books."""
    m = m or wood(); [p.box((x * (W / 2 - .02), y * (D / 2 - .02), H / 2), (.04, .04, H), m, bevel=.008) for x in (-1, 1) for y in (-1, 1)]; Z = np.linspace(.14, H - .03, n + 1)
    for i, z in enumerate(Z):
        p.box((0, 0, z), (W - .02, D - .01, .028), m, bevel=.006)
        if i < n and full: books(On(p, (-W / 2 + .06, 0, z + .014)), rng, W - .12, .22, Z[1] - Z[0] - .08)
        if i < n: [p.box((x * (W / 2 - .02), 0, z + .10), (.014, D - .06, .014), m) for x in (-1, 1)]
VASES = dict(mei=[(.045, 0), (.05, .01), (.075, .10), (.10, .20), (.098, .25), (.06, .30), (.028, .32), (.028, .335), (.038, .345)], gu=[(.055, 0), (.05, .02), (.030, .12), (.040, .14), (.040, .18), (.030, .20), (.045, .30), (.085, .37)], bottle=[(.05, 0), (.055, .012), (.10, .08), (.105, .12), (.07, .18), (.03, .23), (.024, .33), (.032, .35)], jar=[(.06, 0), (.11, .06), (.135, .14), (.12, .21), (.075, .245), (.08, .265)], bowl=[(.035, 0), (.036, .015), (.075, .045), (.095, .085), (.092, .086), (.070, .050), (.01, .025)], drum=[(.20, 0), (.27, .12), (.31, .28), (.29, .42), (.22, .52), (.23, .55), (.20, .55), (.18, .50)])
def vase(p, kind='mei', col='celadon', s=1., seg=20): p.lathe((0, 0, 0), [(r * s, z * s) for r, z in VASES[kind]], mats.glaze(), seg, T(col))
def flowers(p, rng, z, n=6, col='white', h=.35, spread=.2, r=.05, leaf='leaf'):
    """A bunch of chrysanthemums: domes of narrow petals on thin stems."""
    for i in range(n):
        a = 2.4 * i + rng.uniform(-.3, .3); R = spread * math.sqrt((i + .4) / n); c = V(R * math.cos(a), R * math.sin(a), z + h * rng.uniform(.75, 1.1) - R * .5); p.tube([(0, 0, z - .06), c * V(.45, .45, 0) + V(0, 0, z + (c[2] - z) * .55), c], .0045, mats.dye(), 4, T('leaf'), False); m = 34; k = np.arange(m) + .5; ph = np.arccos(1 - 1.25 * k / m); th = k * 2.39996; d = np.stack([np.sin(ph) * np.cos(th), np.sin(ph) * np.sin(th), np.cos(ph)], 1)
        v, f = plants._leaves(np.repeat(c[None], m, 0), d, np.roll(d, 1, 1) + .01, np.full(m, r * 1.25), np.full(m, r * .42), rng, .3, .3); p.add(v, f, mats.dye(), T(col), True)
        e = rng.uniform(0, 6.283, 4); b0 = np.outer(rng.uniform(.3, .8, 4), c - V(0, 0, z)) + V(0, 0, z); v, f = plants._leaves(b0, np.stack([np.cos(e), np.sin(e), np.full(4, .2)], 1), np.tile(V(0, 0, 1), (4, 1)), np.full(4, .10), np.full(4, .05), rng); p.add(v, f, mats.dye(), T(leaf), True)
def teaset(p, rng, col='white', cups=2):
    p.box((0, 0, .008), (.36, .24, .016), wood('wood'), bevel=.006); g = mats.glaze(); q = On(p, (-.07, .02, .016)); q.lathe((0, 0, 0), [(.035, 0), (.058, .03), (.060, .06), (.035, .085), (.036, .09), (.012, .10), (.014, .112), (.004, .12)], g, 18, T(col)); q.tube([(.05, 0, .045), (.085, 0, .06), (.10, 0, .088)], [.013, .009, .007], g, 7, T(col)); q.tube([(-.053, 0, .075), (-.092, 0, .07), (-.090, 0, .035), (-.055, 0, .026)], .006, g, 6, T(col))
    for i in range(cups): q = On(p, (.10, -.05 + .10 * i, .016)); q.lathe((0, 0, 0), [(.045, 0), (.05, .006), (.012, .008)], g, 14, T(col)); q.lathe((0, 0, .008), [(.018, 0), (.036, .03), (.040, .045), (.036, .045), (.012, .038)], g, 14, T(col))
def study(p, rng, L=1.3, many=1):
    """筆墨紙硯 on a desk top of length L."""
    d = mats.dye(); p.box((-.05 * L, -.05, .003), (.55, .36, .004), d, tint=T('ash')); p.box((-.05 * L, -.05, .007), (.40, .28, .004), d, tint=T('paper')); p.box((L * .22, -.06, .018), (.20, .14, .035), d, tint=T('black'), bevel=.012); p.box((L * .22, -.05, .037), (.13, .08, .003), mats.glaze(), tint=T('ink')); p.box((L * .22 + .16, -.06, .014), (.03, .09, .02), d, tint=T('ink'))
    for i in range(many):
        q = On(p, (L * (.36 - .13 * i), .14 + .04 * (i % 2), 0)); r = .055 + .02 * (i % 3); q.lathe((0, 0, 0), [(r, 0), (r, .15), (r * .9, .15), (r * .88, .03)], (wood('wood'), mats.glaze())[i % 2], 16, (.5, T('celadon'))[i % 2])
        for k in range(8 + 6 * (many > 1)): a = rng.uniform(0, 6.283); e = V(math.cos(a), math.sin(a), 0) * r * rng.uniform(.2, .75); t = e * 1.5 + V(0, 0, rng.uniform(.24, .31)); q.tube([e + V(0, 0, .04), t], .0045, d, 5, T(('tan', 'straw', 'brown')[k % 3]), False); q.tube([t, t + unit(t - e) * .02, t + unit(t - e) * .045], [.006, .0075, .001], d, 6, T('bone'))
    books(On(p, (-L * .44, .10, 0)), rng, .36, .22, .22, 1.); p.beam((-L * .05 + .16, -.20, .014), (-L * .05 - .10, -.17, .02), .008, .008, d, tint=T('tan'))
def burner(p, s=1., m=None, lid=True):
    """鼎: three-legged incense burner."""
    m = m or mats.bronze(); q = On(p, s=s); q.lathe((0, 0, .11), [(.02, 0), (.09, .02), (.125, .08), (.115, .14), (.13, .155), (.13, .17), (.105, .17)], m, 24); [q.tube([(.085 * math.cos(a), .085 * math.sin(a), .13), (.105 * math.cos(a), .105 * math.sin(a), .06), (.09 * math.cos(a), .09 * math.sin(a), 0)], [.024, .015, .021], m, 8) for a in (.5, 2.6, 4.7)]; [q.tube([(x * .118, -.03, .27), (x * .135, -.03, .34), (x * .135, .03, .34), (x * .118, .03, .27)], .010, m, 6) for x in (-1, 1)]
    if lid: q.lathe((0, 0, .28), [(.115, 0), (.10, .035), (.05, .065), (.022, .075), (.030, .095), (.012, .12)], m, 20)
def qin(p, rng):
    """古琴 on its table."""
    table(p, 1.35, .46, .68, wood(), None, False, .07); q = On(p, (0, 0, .71)); t = np.linspace(-.61, .61, 25); w = .095 - .012 * (t + .61) - .016 * np.exp(-((t - .33) / .05) ** 2) - .012 * np.exp(-((t + .30) / .09) ** 2); u = np.linspace(-1, 1, 9); G = np.stack([np.stack([t, w * a, 0 * t + .055 - .022 * a * a], 1) for a in u]); q.grid(G, mats.dye(), T('black'), True, True); q.grid(np.stack([np.stack([t, w * a, 0 * t], 1) for a in (-1, 1)]), mats.dye(), T('black')); [q.grid(np.stack([G[i], G[i] * V(1, 1, 0)]), mats.dye(), T('black'), False, i == 0) for i in (0, -1)]
    for i in range(7): y = -.05 + .0165 * i; q.tube([(-.60, y * .8, .058), (.56, y, .066)], .0012, mats.dye(), 3, T('bone'), False)
    q.box((.53, 0, .060), (.012, .13, .016), wood()); [q.lathe((x, -.078, .040), [(.006, 0), (.005, .003)], mats.dye(), 8, T('white')) for x in np.linspace(-.5, .45, 13)]
def candle(p, h=1.45, lit=True):
    """燭臺 with a gauze shade."""
    m = wood('red'); p.tube([(0, 0, .05), (0, 0, h)], .017, m, 9); [p.beam((0, 0, .06), (.20 * math.cos(a), .20 * math.sin(a), .02), .03, .035, m, bevel=.008) for a in np.arange(4) * math.pi / 2]; p.lathe((0, 0, h), [(.05, 0), (.10, .02), (.10, .03)], wood('gold'), 18); a = np.linspace(0, 6.283, 7); R = lambda r, z: [(r * math.cos(t), r * math.sin(t), h + z) for t in a]
    p.grid(np.array([R(.105, .05), R(.135, .36)]), mats.glow(1., .52, .20, 2.4) if lit else mats.dye(), T('paper'), False); [p.beam(R(.108, .05)[k], R(.138, .36)[k], .014, .014, m) for k in range(6)]; [p.beam(R(r, z)[k], R(r, z)[k + 1], .016, .016, m) for r, z in ((.108, .05), (.138, .36)) for k in range(6)]

# ---------- on walls, floors and ceilings ----------
def mosaic(p, K, cell, o, u, w, m=None):
    """Colour picture: K holds dye numbers, rows from the foot up; equal neighbours in a row become one face."""
    o, u, w = (np.asarray(a, float) for a in (o, u, w)); V_, F, C = [], [], []; nx = K.shape[1]
    for j, r in enumerate(K):
        e = np.concatenate([[0], np.flatnonzero(np.diff(r)) + 1, [nx]])
        for a, b in zip(e[:-1], e[1:]):
            if r[a] < 0: continue
            n = len(V_); V_ += [o + u * ((x - nx / 2) * cell) + w * (y * cell) for x, y in ((a, j), (b, j), (b, j + 1), (a, j + 1))]; F.append([n, n + 1, n + 2, n + 3]); C += [(r[a] + .5) / len(mats.DYES)] * 4
    p.add(np.array(V_), F, m or mats.dye(), np.array(C))
ix = lambda k: list(mats.DYES).index(k)
def weave(p, f, W, D, z, dy=.022, dx=.003, least=.0056):
    """A flat coloured pattern f(X, Y) -> dye numbers, cut into strips whose slanting sides follow the outlines; rows get finer where the outline changes."""
    x = np.arange(int(W / dx) + 1) * dx - W / 2; n = int(D / dy); V_, C = [], []; row = lambda y: f(*np.meshgrid(x, [min(max(y, -D / 2 + 1e-4), D / 2 - 1e-4)]))[0]; g = np.random.default_rng(int(W * 100 + D * 10)); N = len(mats.DYES)
    def runs(y): r = row(y); c = np.flatnonzero(np.diff(r)) + 1; return r[np.concatenate([[0], c])], np.concatenate([[-W / 2], (x[c] + x[c - 1]) / 2, [W / 2]])
    def strip(y0, y1, A, B, v):
        (ka, a), (kb, b) = A, B; same = len(ka) == len(kb) and (ka == kb).all()
        if (not same or np.abs(a - b).max() > max(.012, 2.2 * (y1 - y0))) and y1 - y0 > least: m = (y0 + y1) / 2; M = runs(m); strip(y0, m, A, M, v); strip(m, y1, M, B, v); return
        if not same: ka, a = runs((y0 + y1) / 2); b = a
        for i, k in enumerate(ka): V_.extend([(a[i], y0, z), (a[i + 1], y0, z), (b[i + 1], y1, z), (b[i], y1, z)]); C.extend([(k + v) / N] * 4)
    Y = np.linspace(-D / 2, D / 2, n + 1); R = [runs(y) for y in Y]; v = .5
    for j in range(n): v = .5 + .8 * (v - .5) + g.normal(0, .07); v = min(max(v, .25), .75); strip(Y[j], Y[j + 1], R[j], R[j + 1], v)   # 色差 of one batch of yarn after another
    p.add(np.array(V_), np.arange(len(V_)).reshape(-1, 4), mats.dye(), np.array(C))
def rug(p, W, D, ground='wine', edge='navy', fig='gold', second='crimson'):
    """團花地毯: scrolls and small roundels round one medallion, inside a key border."""
    def f(X, Y):
        K = np.full(X.shape, ix(ground)); e = np.minimum(W / 2 - np.abs(X), D / 2 - np.abs(Y)); s = .46; q = np.round(Y / (s * .87)); o = (q % 2) * s / 2; u = X - s * np.round((X - o) / s) - o; v = Y - q * s * .87; r, a = np.hypot(u, v), np.arctan2(v, u)
        K[np.abs(r - .186 - .016 * np.cos(6 * a)) < .0055] = ix('rust' if ground in ('wine', 'crimson') else second)   # 纏枝 between the roundels
        l = .118 * (.80 + .20 * np.abs(np.cos(4 * a))); K[r < l] = ix(fig); K[r < l - .009] = ix(second); l = .080 * (.66 + .34 * np.abs(np.cos(4 * a + .785))); K[r < l] = ix(fig); K[r < l - .008] = ix(edge); K[r < .026] = ix(fig); K[r < .015] = ix(second)
        r = np.hypot(X, Y); a = np.arctan2(Y, X); R = min(W, D) * .27; w = max(.006, .012 * R); lobe = lambda n, k, ph=0.: (1 - k) + k * np.abs(np.cos(n * a / 2 + ph)); B = R * 1.06 * lobe(16, .07); K[r < B + .04] = ix(ground); K[r < B] = ix(fig); K[r < B - w] = ix(edge)
        c = 24; t = (a / (2 * np.pi) * c + .5) % 1 - .5; K[np.hypot(r - R * .905, t * 2 * np.pi * R * .905 / c) < R * .030] = ix(fig); K[np.abs(r - R * .84) < w * .6] = ix(fig)
        for q_, n, k, ph, col in ((.78, 12, .22, 0., 'teal' if edge != 'teal' else 'navy'), (.62, 12, .26, 1.571, second), (.45, 8, .24, 0., 'rust'), (.31, 8, .28, 1.571, ground)): l = R * q_ * lobe(n, k, ph); K[r < l] = ix(fig); K[r < l - w] = ix(col)
        K[r < R * .13] = ix(fig); K[r < R * .10] = ix(edge); K[r < R * .05] = ix(fig)
        c = .026; K[e < .27] = ix(edge); t = np.where(W / 2 - np.abs(X) < D / 2 - np.abs(Y), Y, X); g = np.floor(t / c).astype(int) % 8; h = (e / c).astype(int); K[(e > .078) & (e < .208) & (((h == 3) | (h == 6)) & (g < 6) | (g == 0) | (g == 5) & (h > 3))] = ix(fig); K[e < .052] = ix(fig); K[e < .042] = ix(second); K[(e > .250) & (e < .27)] = ix(fig); return K
    p.box((0, 0, .008), (W, D, .014), mats.dye(), tint=T(edge)); weave(p, f, W, D, .0165)
def floor(b, r, s=.56):
    """方磚墁地: ground tiles laid close, courses broken by half."""
    m = mats.jinzhuan(); g = np.random.default_rng(int(abs(r.cx) * 10) + 3); w, d = r.x1 - r.x0, r.y1 - r.y0; ny = max(2, round(d / s)); dy = d / ny; nx = max(2, round(w / s)); dx = w / nx; k = 4; b.box((r.cx, r.cy, r.z), (w, d, .006), mats.lacquer('dark'))
    for j in range(ny):
        for i in range(nx + j % 2):
            x0 = r.x0 + (i - .5 * (j % 2)) * dx; x1 = min(x0 + dx, r.x1) - .0015; x0 = max(x0, r.x0) + .0015; y0 = r.y0 + j * dy + .0015; X, Y = np.meshgrid(np.linspace(x0, x1, k), np.linspace(y0, y0 + dy - .003, k), indexing='ij'); b.grid(np.stack([X, Y, np.full(X.shape, r.z + .005)], -1), m, float(np.clip(g.normal(.5, .22), 0, 1)), False)
def coiled(b, x, y, z0, z1, R=.19, dx=.0125):
    """瀝粉貼金雲龍柱: carved dragons in gilt gesso, two round the column and several up it, waves at the foot, clouds at the head."""
    from ..lib import relief
    arch.column(b, x, y, z0, z1, R - .004, 'red', 'white'); W = math.pi * R; n = int(W / dx) + 1; h0, h1, g = z0 + .23, z1 - .05, .035; foot, head = .26, .30; k = max(1, round((h1 - h0 - foot - head) / (W / .735))); hh = (h1 - h0 - foot - head - g * (k + 1)) / k; rows, z = [], h0
    for t, (crop, h) in enumerate([(relief.WAVES, foot)] + [(relief.WHOLE, hh)] * k + [(relief.CLOUD, head)]):
        m = int(h / dx) + 1; e = np.minimum(np.arange(m), np.arange(m)[::-1])[:, None]; f = np.minimum(np.arange(n), np.arange(n)[::-1])[None]; rows.append((np.concatenate([(q := relief.cut(crop, n, m, bool((t + s) % 2)) * np.clip(np.minimum(e, f) / 3, 0, 1))[:, (1 if s else 0):] for s in (0, 1)], 1), np.linspace(z, z + h, m))); z += h + g
    for Z, h in rows:
        c = Z.copy()
        for _ in range(10): c = np.pad(c, 1, 'edge'); c = (c[1:-1, 1:-1] + c[:-2, 1:-1] + c[2:, 1:-1] + c[1:-1, :-2] + c[1:-1, 2:]) / 5
        a = np.linspace(-math.pi, math.pi, Z.shape[1]); q = R + .024 * Z; b.grid(np.stack([x + q * np.cos(a), y + q * np.sin(a), np.repeat(h[:, None], len(a), 1)], -1), mats.gesso(), np.clip(.20 + .52 * Z + (Z - c) * 4.2, .02, 1).ravel(), True, True)
    z = h0 - g / 2
    for h in [foot] + [hh] * k + [head, 0]: b.lathe((x, y, z - .012), [(R, 0), (R + .014, .004), (R + .014, .020), (R, .024)], wood('gold'), 32); z += h + g
def fbm(x, y, s, n=5): return sum(np.sin(x * f * 1.7 + s + 1.9 * np.sin(y * f * 1.3 + s * k)) * np.cos(y * f * 1.9 - s * 1.3 + 1.7 * np.sin(x * f * 1.1 + k)) / f ** .9 for k, f in ((k, 1.93 ** k) for k in range(n))) / 1.9
def landscape(W, H, seed=1, rain=True, d=.0125):
    """Ink landscape as heights of ink 0..1. rain: soft horizontal dabs, cloud-wrapped hills after 米芾's 煙雨."""
    X, Y = np.meshgrid(np.arange(int(W / d)) * d, np.arange(int(H / d)) * d); I = .05 + .04 * fbm(X * 2, Y * 2, seed); g = np.random.default_rng(seed)
    for k in range(5):  # far to near
        f = k / 4; base = H * (.66 - .15 * k); amp = H * (.20 - .02 * k); x = X[0] / W; c = g.uniform(.15, .85); rd = base + amp * (np.exp(-((x - c) / g.uniform(.12, .22)) ** 2) + .55 * np.exp(-((x - g.uniform(0, 1)) / .16) ** 2) + .10 * fbm(x * 6, 0 * x, seed + k) - .25); h = rd[None] - Y; dep = np.clip(h / (H * (.17 - .01 * k)), 0, 9); ink = (.22 + .15 * k) * np.exp(-dep * 1.6) * (1 + .5 * fbm(X * 7, Y * 9, seed + 7 * k))
        dab = (np.sin(X * 95 + 3 * np.sin(Y * 160 + k)) * np.sin(Y * 170 + 2.1 * np.sin(X * 40 + k)) > .15) * np.exp(-dep * 2.4) * .30 * (.5 + f); I = np.where(h > 0, np.maximum(ink + (dab if rain else dab * .5), I * .55), I)
    y = H * .10; I = np.where(Y < y + .03 * fbm(X * 4, 0 * X, seed + 3), .10 + .06 * (np.sin(Y * 210 + 4 * np.sin(X * 9)) > .75), I)
    for _ in range(9):  # wet trees by the water
        cx, h = g.uniform(.04, .96) * W, g.uniform(.09, .17) * H; cy = H * .11; t = np.hypot((X - cx) / (h * .42), (Y - cy - h * .72) / (h * .38)) + .35 * fbm(X * 30, Y * 34, cx * 9); I = np.where(t < 1, np.maximum(I, .72 - .35 * t), I); I = np.where((np.abs(X - cx - .012 * np.sin(Y * 30)) < .007) & (Y > cy) & (Y < cy + h * .6), .8, I)
    cx = .66 * W; I = np.where((np.abs(Y - H * .062 - .5 * ((X - cx) / .1) ** 2 * .01) < .006) & (np.abs(X - cx) < .09), .8, I); return np.clip(I, 0, 1), d
def bamboo_ink(W, H, seed=2, d=.0125):
    X, Y = np.meshgrid(np.arange(int(W / d)) * d, np.arange(int(H / d)) * d); I = np.full(X.shape, .04); g = np.random.default_rng(seed)
    for _ in range(4):
        x0, k, t = g.uniform(.2, .8) * W, g.uniform(-.10, .10), g.uniform(.45, .8); c = x0 + k * Y; I = np.where((np.abs(X - c) < .011) & (np.abs((Y * 5.5) % 1 - .5) < .465) & (Y < H * g.uniform(.8, 1)), t, I)
        for _ in range(34): ly = g.uniform(.25, .97) * H; lx = x0 + k * ly + g.normal(0, .10); a = g.uniform(-2.5, -.6); L = g.uniform(.09, .17); u = ((X - lx) * math.cos(a) + (Y - ly) * math.sin(a)) / L; v = (-(X - lx) * math.sin(a) + (Y - ly) * math.cos(a)) / L; I = np.where((u > 0) & (u < 1) & (np.abs(v) < .11 * np.sin(np.pi * np.clip(u, 0, 1)) ** .7), np.maximum(I, g.uniform(.45, .95)), I)
    return I, d
def scroll(p, W, H, art, border='tan', edge='indigo'):
    """掛軸 hanging on a wall whose room side is -y; origin at the foot of the mount."""
    d = mats.dye(); T0, T1 = H * .13, H * .20; p.box((0, -.010, (H + T0 + T1) / 2), (W + .16, .006, H + T0 + T1), d, tint=T(border)); [p.box((0, -.0145, z), (W + .16, .003, .03), d, tint=T(edge)) for z in (T0 - .03, H + T0 + .03)]; [p.box((x * W * .22, -.0145, H + T0 + T1 * .52), (.022, .003, T1 * .8), d, tint=T(edge)) for x in (-1, 1)]
    p.tube([(-W / 2 - .13, -.02, 0), (W / 2 + .13, -.02, 0)], .022, wood(), 10); [p.tube([(x * (W / 2 + .12), -.02, 0), (x * (W / 2 + .165), -.02, 0)], .027, d, 10, T('bone')) for x in (-1, 1)]; p.tube([(-W / 2 - .09, -.016, H + T0 + T1), (W / 2 + .09, -.016, H + T0 + T1)], .013, wood(), 8)
    I, s = art; ny, nx = I.shape; x = (np.arange(nx) / (nx - 1) - .5) * W; z = np.arange(ny) / (ny - 1) * H + T0; p.grid(np.stack([np.repeat(x[None], ny, 0), np.full(I.shape, -.0165), np.repeat(z[:, None], nx, 1)], -1), mats.inkwash(), I.ravel(), False, True)
def couplet(c, b, text, x, y, z, h=1.9, w=.30, size=None, ground='paper', col='ink'):
    """One line of a pair, on a paper scroll or a board, facing -y."""
    b.box((x, y - .012, z + h / 2), (w, .012, h), mats.dye(), tint=T(ground)); [b.tube([(x - w / 2 - .03, y - .015, z + q), (x + w / 2 + .03, y - .015, z + q)], .014, wood(), 8) for q in (0, h)]; s = size or h * .92 / (len(text) * 1.16)
    kit.text(c, text, (x, y - .022, z + h / 2), s, mats.plain('ink', .012, .012, .013, .8) if col == 'ink' else mats.lacquer('gold'), font='Kaiti', vertical=True, gap=1.16, extrude=.0015)
def window_wall(b, r): pass
def coffer(b, r, z, cell=.62, fields=('pine', 'gold', 'navy')):
    """井口天花: painted panels between a grid of ribs."""
    nx, ny = max(3, round((r.x1 - r.x0) / cell)), max(3, round((r.y1 - r.y0) / cell)); X, Y = np.linspace(r.x0, r.x1, nx + 1), np.linspace(r.y0, r.y1, ny + 1); a, d = X[1] - X[0], Y[1] - Y[0]; g = mats.dye(); b.box(((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, z + .05), (r.x1 - r.x0, r.y1 - r.y0, .02), g, tint=T(fields[0]))
    [b.box((x, (r.y0 + r.y1) / 2, z), (.075, r.y1 - r.y0, .09), wood('green'), bevel=.012) for x in X]; [b.box(((r.x0 + r.x1) / 2, y, z + .004), (r.x1 - r.x0, .075, .082), wood('green'), bevel=.012) for y in Y]; t = np.linspace(0, 6.283, 33)[:-1]
    for i in range(nx):
        for j in range(ny):
            c = V((X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2, z + .038); f = min(a, d) / 2
            for k, (q, w, col) in enumerate(((.70, 0, fields[1]), (.655, 0, fields[2]), (.50, .10, fields[1]), (.455, .10, 'teal'), (.30, .22, fields[1]), (.25, .22, 'crimson'), (.08, 0, fields[1]))): rr = f * q * (1 - w + w * np.cos(8 * t) ** 2); b.add(np.stack([c[0] + rr * np.cos(t), c[1] - rr * np.sin(t), np.full(32, c[2] - .0015 * k)], 1), [list(range(32))], g, T(col))   # 圓光
            for sx in (-1, 1):
                for sy in (-1, 1): [b.add([c + V(sx * f * u, sy * f * v, -.0015 * k) for u, v in (((.84, .84), (.84, o), (.70, .70), (o, .84)) if sx * sy < 0 else ((.84, .84), (o, .84), (.70, .70), (.84, o)))], [[0, 1, 2, 3]], g, T(col)) for k, (o, col) in enumerate(((.44, fields[1]), (.52, 'teal')))]   # 岔角
def ceiling(b, r, z, kind='paper'):
    c = ((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, z + .03); w, d = r.x1 - r.x0, r.y1 - r.y0
    if kind == 'coffer': return coffer(b, r, z)
    b.box(c, (w, d, .02), mats.dye(), tint=T('white' if kind == 'paper' else 'bone')); n = max(2, round(w / 1.6)); [b.box((r.x0 + w * i / n, c[1], z + .005), (.045, d, .045), wood()) for i in range(n + 1)]; m = max(2, round(d / 1.6)); [b.box((c[0], r.y0 + d * i / m, z + .006), (w, .045, .045), wood()) for i in range(m + 1)]
def lining(b, r, col=None, dado=None):
    """Finish of the inner walls: white by default."""
    m = mats.dye(); t = T(col or 'white'); H = r.h + .05; y = r.y1 - .015
    if r.back: b.box(((r.x0 + r.x1) / 2, y, r.z + H / 2), (r.x1 - r.x0, .02, H), m, tint=t)
    if r.sides: [b.box((x, (r.y0 + r.y1) / 2, r.z + H / 2), (.02, r.y1 - r.y0, H), m, tint=t) for x in (r.x0 + .012, r.x1 - .012)]
    if dado and r.back: b.box(((r.x0 + r.x1) / 2, y - .015, r.z + .42), (r.x1 - r.x0, .02, .84), wood(dado)); b.box(((r.x0 + r.x1) / 2, y - .03, r.z + .86), (r.x1 - r.x0, .05, .05), wood(dado), bevel=.012)
def partition(b, r, x, rng, door=.9, pattern='step', kind='dark', at=.5, glass='green', top=2.55):
    """碧紗櫥 across the room at x, with a way through."""
    y0, y1 = r.y0 + .05, r.y1 - .03; c = y0 + (y1 - y0) * at; H = r.z + min(top, r.h - .25)
    for a, d in ((y0, c - door / 2), (c + door / 2, y1)):
        if d - a > .25: kit.leafed(b, (x, a), (x, d), r.z + .03, H, kind, max(1, round((d - a) / .55)), glass, .34, pattern)
    b.beam((x, y0, H + .03), (x, y1, H + .03), .09, .07, wood(kind), bevel=.01); b.beam((x, y0, r.z + r.h - .02), (x, y1, r.z + r.h - .02), .09, .08, wood(kind)); arch.lattice(b, (x, y0), (x, y1), H + .06, r.z + r.h - .06, kind, .16, .016, .03) if r.z + r.h - H > .25 else None
    [b.beam((x, q, r.z), (x, q, H), .075, .075, wood(kind), up=(1, 0, 0), bevel=.01) for q in (c - door / 2, c + door / 2)]
def rolled_blind(b, x0, x1, y, z): [b.tube([(x0, y, z + q), (x1, y, z + q)], .045 - .01 * i, mats.reed(), 12, .4) for i, q in enumerate((0, .055))]; [b.tube([(x, y - .05, z - .05), (x, y - .05, z + .12)], .006, mats.dye(), 5, T('leaf')) for x in (x0 + .15, x1 - .15)]
def lamp(r, x, y, z, e=14, col=(1, .62, .32)): kit.lamp(r.c, (x, y, r.z + z), e, col, .12); r.c.objects[-1]['room'] = 1
def hang(r, x, y, s=1.1): kit.lantern(r.c, (x, y, r.z + r.h - .02), s); lamp(r, x, y, r.h - .62 * s - .15, 20)

# ---------- the rooms ----------
def screen(b, x, y, z, n, w, h, rng, art=None, col='navy', fold=.16, frame='dark', gold=True):
    """圍屏: folding panels, front to -y."""
    pts = [V(x - n * w / 2 * .98 + i * w * .98, y + (fold if i % 2 else 0), z) for i in range(n + 1)]
    for i, (p, q) in enumerate(zip(pts[:-1], pts[1:])):
        d = q - p; L = np.linalg.norm(d); o = On(b, (p + q) / 2, math.atan2(d[1], d[0])); m = wood(frame); [o.box((s * (L / 2 - .025), 0, h / 2), (.045, .04, h), m, bevel=.008) for s in (-1, 1)]; [o.box((0, 0, q_), (L, .036, .05), m, bevel=.008) for q_ in (.10, h * .24, h * .80, h - .025)]
        if art == 'long':
            from ..lib import relief
            for z0, z1, c_, dx in ((.265, .775, (0, 1, .10, .90), .0105), (.115, .225, relief.WAVES, .010), (.825, .965, relief.CLOUD, .010)): relief.panel(o, c_, L - .09, h * (z1 - z0), .030, dx, (0, -.004, h * z0), (1, 0, 0), (0, 0, 1), mats.gesso(), 1, .55)
            o.box((0, .004, h * .53), (L - .08, .012, h * .86), m); continue
        o.box((0, 0, h * .17), (L - .08, .018, h * .13), m); o.box((0, 0, h * .89), (L - .08, .018, h * .15), mats.dye(), tint=T('gold' if gold else 'paper')); o.box((0, 0, h * .52), (L - .08, .014, h * .53), mats.dye(), tint=T(col))
        if art: I, s = art(L - .16, h * .50, i); ny, nx = I.shape; X, Z = np.meshgrid((np.arange(nx) / (nx - 1) - .5) * (L - .16), h * .27 + np.arange(ny) / (ny - 1) * h * .50); o.grid(np.stack([X, np.full(X.shape, -.0095), Z], -1), mats.inkwash(), I.ravel(), False, True)
        elif gold: cl = V(0, -.009, h * .52); t = np.linspace(0, 6.283, 25)[:-1]; [o.add(np.stack([r * f(t) * np.cos(t), np.full(24, cl[1] - .002 * k), cl[2] + g * h + r * f(t) * np.sin(t)], 1), [list(range(24))], mats.dye(), T(c)) for g in (-.17, 0, .17) for k, (r, f, c) in enumerate(((.105, lambda t: 1 + .1 * np.cos(8 * t), 'gold'), (.075, lambda t: 1 + .18 * np.cos(6 * t), 'crimson'), (.035, lambda t: 1 + 0 * t, 'gold')))]
def fan(p, s=1):
    """雉尾扇: rows of barred pheasant feathers on a long staff."""
    p.lathe((0, 0, 0), [(.17, 0), (.15, .05), (.05, .10), (.03, .16)], wood('gold'), 16); p.tube([(0, 0, .1), (0, 0, 1.75)], .017, wood('red'), 9); c = V(0, 0, 1.78); d = mats.dye()
    for k, (R, n) in enumerate(((.62, 17), (.44, 13), (.27, 9))):
        for i in range(n):
            a = (i / (n - 1) - .5) * 3.5; e = V(math.sin(a), 0, math.cos(a)); w = V(math.cos(a), 0, -math.sin(a)); f = R * .088 + .012
            for j, (u0, u1, col) in enumerate(((.30, .55, 'brown'), (.55, .62, 'straw'), (.62, .80, 'rust'), (.80, .86, 'gold'), (.86, 1., 'navy'))): y = -.004 * k - .001 * (i % 2); v = [c + e * R * u0 - w * f * (.6 + .4 * u0) + V(0, y, 0), c + e * R * u0 + w * f * (.6 + .4 * u0) + V(0, y, 0), c + e * R * u1 + w * f * (.45 if u1 == 1. else .6 + .4 * u1) + V(0, y, 0), c + e * R * u1 - w * f * (.45 if u1 == 1. else .6 + .4 * u1) + V(0, y, 0)]; p.add(v, [[0, 1, 2, 3]], d, T(col)); p.add(np.array(v) + V(0, .02 - 2 * y, 0), [[3, 2, 1, 0]], d, T(col))
    p.lathe(c - V(0, 0, .06), [(.02, 0), (.09, .03), (.09, .09), (.02, .12)], wood('gold'), 18)
def throne(p, rng):
    """寶座: a broad gilt seat with a stepped back."""
    g, m = wood('gold'), wood('dark'); p.box((0, 0, .42), (1.55, .95, .09), m, bevel=.02); p.box((0, 0, .34), (1.48, .88, .07), g, bevel=.015); [p.box((x * .66, y * .37, .17), (.13, .13, .34), g, bevel=.04) for x in (-1, 1) for y in (-1, 1)]; p.box((0, 0, .03), (1.6, 1.0, .06), m, bevel=.015); cushion(p, (0, -.02, .465), (1.36, .82, .11), 'yellow', 'crimson')
    for x, w, h in ((0, .52, .86), (-.45, .38, .68), (.45, .38, .68)): p.box((x, .43, .47 + h / 2), (w, .06, h), g, bevel=.02); p.box((x, .396, .47 + h / 2), (w - .12, .012, h - .14), mats.dye(), tint=T('crimson')); r = min(w, h) * .27; t = np.linspace(0, 6.283, 25)[:-1]; [p.add(np.stack([x + q * r * (1 + a * np.cos(8 * t)) * np.cos(t), np.full(24, .388 - .002 * k), .47 + h / 2 + q * r * (1 + a * np.cos(8 * t)) * np.sin(t)], 1), [list(range(24))], mats.dye(), T(c)) for k, (q, a, c) in enumerate(((1., .08, 'gold'), (.72, .15, 'crimson'), (.42, .10, 'gold')))]
    for s in (-1, 1): [p.box((s * .72, y, .47 + h / 2), (.06, .34, h), g, bevel=.02) for y, h in ((.24, .46), (-.12, .34))]; q = On(p, (s * .49, .16, .57)); q.tube([(-.19, 0, 0), (-.17, 0, .0), (.17, 0, .0), (.19, 0, 0)], [.05, .09, .09, .05], mats.dye(), 14, T('yellow'))

def zhengdian(r, b, g):
    cx, z = r.cx, r.z; ceiling(b, r, z + r.h, 'coffer'); rug(On(b, (cx, r.y0 + 2.45, z)), 5.0, 4.0); y = r.y1 - 1.75
    for i, (w, d) in enumerate(((5.2, 3.0), (4.7, 2.7))): b.box((cx, r.y1 - d / 2 - .05, z + .09 + .16 * i), (w, d, .17), wood('red'), bevel=.02); b.box((cx, r.y1 - d / 2 - .05, z + .165 + .16 * i), (w + .04, d + .04, .03), wood('gold'), bevel=.01)
    q = z + .34; throne(On(b, (cx, y + .25, q)), g); screen(b, cx, r.y1 - .55, q, 5, .78, 2.25, g, 'long', frame='gold'); [fan(On(b, (cx + s * 1.95, y + .35, q))) for s in (-1, 1)]; rug(On(b, (cx, y - .55, q)), 1.9, .75, 'navy', 'wine')
    for s in (-1, 1):
        p = On(b, (cx + s * 1.35, y - .35, q)); table(p, .42, .42, .74, wood('red'), None, False, .09); burner(On(p, (0, 0, .74)), 1.15); burner(On(b, (cx + s * 2.95, r.y0 + 3.2, z)), 2.2); candle(On(b, (cx + s * 2.25, y - .75, q)), 1.5)
        for k in (0, 1): coiled(b, cx + s * 3.15, r.y0 + 1.55 + k * 3.3, z, z + r.h)
        x = r.x1 if s > 0 else r.x0; p = On(b, (x - s * .55, r.cy, z), s * math.pi / 2 * -1); altar(p, 2.6, .46, .9, wood('red')); vase(On(p, (0, 0, .9)), 'gu', 'blue', 1.5); vase(On(p, (-.75, 0, .9)), 'jar', 'yellow', 1.2); vase(On(p, (.75, 0, .9)), 'jar', 'yellow', 1.2)
        for j in (0, 1, 2): chair(On(b, (cx + s * (3.95 + .82 * (j % 3)), r.y0 + .62, z), math.pi), 'official', wood('red'), 'yellow') if j < 2 else None
        hang(r, cx + s * 2.0, r.y0 + 1.5, 1.45); hang(r, cx + s * 4.9, r.cy, 1.3); lamp(r, cx + s * 2.0, y - .5, 1.9, 9)
        [rolled_blind(b, cx + s * a, cx + s * c_, r.y0 + .10, z + 2.62) for a, c_ in ((1.6, 3.3), (3.7, 5.4))]
    couplet(r.c, b, '天地啟宏慈赤子蒼頭同感戴', cx + 2.55, r.y1 - .42, z + .55, 2.6, .34, None, 'navy', 'gold'); couplet(r.c, b, '古今垂曠典九州萬國被恩榮', cx - 2.55, r.y1 - .42, z + .55, 2.6, .34, None, 'navy', 'gold')

def xiaoxiang(r, b, g):
    """一明兩暗: 桌椅 in the middle, the study by the east window, the bed at the west."""
    z = r.z; lining(b, r); ceiling(b, r, z + r.h); a, c = r.x0 + 3.05, r.x1 - 3.05; partition(b, r, a, g, .85, at=.36); partition(b, r, c, g, .95, at=.45)
    p = On(b, (r.cx, r.y1 - .36, z)); altar(p, 2.0, .42, .88); burner(On(p, (0, 0, .88)), .8); vase(On(p, (-.62, 0, .88)), 'mei', 'celadon'); [p.tube([(-.62, 0, 1.2), (-.60 + q, .02 * k, 1.42 + .05 * k), (-.62 + q * 2.1, .02 * k, 1.62 + .06 * k)], [.005, .004, .002], mats.dye(), 5, T('brown')) for k, q in enumerate((-.08, .03, .10))]; books(On(p, (.42, 0, .88)), g, .5, .22, .2, 1.); scroll(On(b, (r.cx, r.y1 - .03, z + 1.12)), .78, 1.28, bamboo_ink(.78, 1.28, 5))
    couplet(r.c, b, '寶鼎茶閒煙尚綠', r.cx + .72, r.y1 - .03, z + 1.22, 1.55, .24); couplet(r.c, b, '幽窗棋罷指猶涼', r.cx - .72, r.y1 - .03, z + 1.22, 1.55, .24); qin(On(b, (r.cx + .55, r.y0 + 2.15, z), math.pi / 2 * 0 + .0), g); stool(On(b, (r.cx + .55, r.y0 + 2.75, z)), 'celadon'); chair(On(b, (r.cx - 1.05, r.y0 + 2.9, z), math.pi / 2), 'round', cushion='onion'); chair(On(b, (r.cx - 1.05, r.y0 + 2.0, z), math.pi / 2), 'round', cushion='onion')
    x = (c + r.x1) / 2 + .05; p = On(b, (x, r.y0 + .55, z), math.pi); table(p, 1.75, .74, .82); study(On(p, (0, 0, .822)), g, 1.6, 2); chair(On(b, (x, r.y0 + 1.32, z)), 'round', cushion='onion'); [shelf(On(b, (c + .72 + 1.18 * i, r.y1 - .22, z)), g, 1.12, 2.15) for i in (0, 1)]; shelf(On(b, (r.x1 - .22, r.cy + .15, z), -math.pi / 2), g, 1.1, 2.15)   # 「書架上磊著滿滿的書」
    x = (r.x0 + a) / 2 - .05; bed(On(b, (x, r.y1 - .86, z)), g, 'azure', ('jade', 'white'), 2.1, 1.4, 2.3); p = On(b, (x - .2, r.y0 + .48, z), math.pi); table(p, 1.1, .55, .78); vase(On(p, (.32, 0, .78)), 'bottle', 'white', .8); q = On(p, (-.1, .08, .78)); q.lathe((0, 0, 0), [(.07, 0), (.02, .02), (.02, .10)], wood(), 14); q.box((0, 0, .24), (.27, .02, .27), wood(), bevel=.01); q.box((0, -.012, .24), (.22, .004, .22), mats.dye(), tint=T('silver')); stool(On(b, (x - .2, r.y0 + 1.05, z)), 'azure'); candle(On(b, (a - .35, r.y0 + .5, z)), 1.35)
    lamp(r, r.cx, r.cy, 2.2, 9); lamp(r, (c + r.x1) / 2, r.cy, 2.1, 9); lamp(r, x, r.cy - .4, 2.0, 7)

def qiushuang(r, b, g):
    """「探春素喜闊朗，這三間屋子并不曾隔斷」."""
    z = r.z; lining(b, r); ceiling(b, r, z + r.h); p = On(b, (r.cx, r.cy - .25, z)); table(p, 2.9, 1.25, .84, wood('wood'), mats.stone('marble')); d = On(p, (0, 0, .848)); study(On(d, (.75, -.25, 0)), g, 1.2, 3); study(On(d, (-.75, .15, 0), math.pi), g, 1.1, 3); [books(On(d, (-1.3 + .5 * i, .45 - .9 * (i % 2), 0)), g, .42, .24, .22, 1.) for i in range(5)]; [d.box((-.95 + .23 * i, -.05 + .1 * (i % 2), .02), (.15, .11, .035), mats.dye(), tint=T('ink'), bevel=.012) for i in range(6)]
    q = On(d, (1.25, .38, 0)); q.lathe((0, 0, 0), [(.12, 0), (.14, .02), (.14, .20), (.13, .20), (.12, .05)], mats.glaze(), 20, T('celadon'))
    for k in range(44): a, e = g.uniform(0, 6.283), .11 * math.sqrt(g.uniform()); s = V(e * math.cos(a), e * math.sin(a), .05); t = s * V(1.9, 1.9, 0) + V(0, 0, g.uniform(.30, .40)); q.tube([s, t], .0045, mats.dye(), 5, T(('tan', 'straw', 'brown', 'black')[k % 4]), False); q.tube([t, t + unit(t - s) * .02, t + unit(t - s) * .05], [.006, .0085, .001], mats.dye(), 6, T('bone'))   # 「筆如樹林一般」
    chair(On(b, (r.cx, r.cy + .78, z)), 'round', wood('wood'), 'navy'); chair(On(b, (r.cx - .7, r.cy - 1.3, z), math.pi), 'official', wood('wood'), 'navy'); chair(On(b, (r.cx + .7, r.cy - 1.3, z), math.pi), 'official', wood('wood'), 'navy')
    p = On(b, (r.x0 + .06, r.cy, z), math.pi / 2); scroll(On(p, (0, 0, 1.05)), 1.25, 1.35, landscape(1.25, 1.35, 11), 'ash', 'navy'); w = On(b, (r.x0 + .36, r.cy, z), math.pi / 2); altar(w, 2.5, .44, .88); burner(On(w, (0, 0, .88)), 1.35)   # 西牆 《煙雨圖》, 「案上設著大鼎」
    for s, t in ((1, '煙霞閒骨格'), (-1, '泉石野生涯')): y = r.cy + s * .98; p.box((s * .98, -.012, 1.98), (.34, .012, 1.7), mats.dye(), tint=T('paper')); kit.text(r.c, t, (r.x0 + .085, y, z + 1.98), .27, mats.plain('ink', .012, .012, .013, .8), (math.pi / 2, 0, math.pi / 2), 'Kaiti', True, 1.18, .0015)
    p = On(b, (r.x0 + 1.55, r.y1 - .40, z)); table(p, .62, .5, .92, wood(), None, True, .09); q = On(p, (0, 0, .92)); q.lathe((0, 0, 0), [(.10, 0), (.11, .02), (.24, .06), (.27, .075), (.26, .078), (.02, .04)], mats.glaze(), 28, T('azure'))
    for k in range(16): a = k * 2.4; e = .16 * math.sqrt(k / 16); s = V(e * math.cos(a), e * math.sin(a), .08 + .05 * (1 - e / .16)); q.lathe(s, [(.008, 0), (.032, .02), (.034, .045), (.018, .07)], mats.dye(), 9, T('yellow')); [q.tube([s + V(.015 * math.cos(h), .015 * math.sin(h), .055), s + V(.024 * math.cos(h), .024 * math.sin(h), .085), s + V(.010 * math.cos(h), .010 * math.sin(h), .115)], [.010, .008, .003], mats.dye(), 5, T('yellow')) for h in np.arange(5) * 1.2566]   # 佛手
    p = On(b, (r.x1 - 3.3, r.y1 - .36, z)); m = wood('red'); [p.box((s * .30, 0, .62), (.045, .045, 1.24), m, bevel=.01) for s in (-1, 1)]; [p.box((s * .30, 0, .03), (.07, .36, .05), m, bevel=.015) for s in (-1, 1)]; [p.box((0, 0, h), (.76 if h > 1.2 else .6, .045, .05), m, bevel=.012) for h in (.24, 1.25)]; [p.tube([(s * .09, 0, 1.23), (s * .02, 0, 1.08)], .004, mats.dye(), 5, T('crimson')) for s in (-1, 1)]
    for s in (-1, 1): t = np.linspace(0, 1, 14); u = np.concatenate([np.stack([s * .27 * t, .86 + .20 * (1 - t) + .05 * np.sin(3 * t)], 1), np.stack([s * .27 * t[::-1], .86 + .02 * np.sin(6 * t[::-1])], 1)]); u = u if s < 0 else u[::-1]; p.add([(x, -.014, h) for x, h in u], [list(range(28))], mats.glaze(), T('white')); p.add([(x, .014, h) for x, h in u], [list(range(28))[::-1]], mats.glaze(), T('white'))   # 白玉比目磬
    q = On(b, (r.cx + 2.0, r.cy - .5, z)); q.lathe((0, 0, 0), [(.20, 0), (.24, .02), (.24, .05), (.17, .07)], wood(), 20); vase(On(q, (0, 0, .06)), 'drum', 'celadon', 1.0, 32); flowers(q, g, .60, 26, 'white', .42, .34, .062)   # 「斗大的一個汝窯花囊，插著滿滿的一囊水晶球兒的白菊」
    bed(On(b, (r.x1 - .86, r.y1 - 1.25, z), -math.pi / 2), g, 'onion', ('azure', 'white'), 2.15, 1.45, 2.4); lamp(r, r.cx, r.cy, 2.5, 16); lamp(r, r.x0 + 1.4, r.cy, 2.1, 7); lamp(r, r.x1 - 1.6, r.cy, 2.1, 7)

def hengwu(r, b, g):
    """「雪洞一般，一色玩器全無」."""
    z = r.z; lining(b, r, 'white'); ceiling(b, r, z + r.h); p = On(b, (r.cx, r.cy + .55, z)); table(p, 1.7, .75, .82, wood('wood')); vase(On(p, (-.45, .05, .82)), 'jar', 'bone', 1.0); flowers(On(p, (-.45, .05, 0)), g, 1.07, 5, 'yellow', .30, .13, .045); books(On(p, (.10, .08, .82)), g, .2, .24, .09, 1.); p.lathe((.55, 0, .82), [(.10, 0), (.11, .01), (.11, .10), (.10, .115), (.02, .125)], wood('red'), 24); teaset(On(p, (.12, -.2, .82)), g, 'white', 1); chair(On(b, (r.cx, r.cy + 1.2, z)), 'official', wood('wood'), None); [stool(On(b, (r.cx + s * .75, r.cy - .25, z)), 'white') for s in (-1, 1)]
    bed(On(b, (r.x0 + .95, r.cy + .2, z), math.pi / 2), g, 'azure', ('ash', 'white'), 2.1, 1.4, 2.25, wood('wood'), False); x = r.x1 - 2.4; q = On(b, (x, r.y1 - .62, z)); couch(q, g, 2.0, 1.0, wood('wood'), 'ash', 'white', False, True); p = On(b, (r.x1 - .5, r.y0 + 1.2, z), -math.pi / 2); table(p, 1.1, .6, .80, wood('wood')); study(On(p, (0, 0, .80)), g, .9); candle(On(b, (x - 1.4, r.y1 - .5, z)), 1.4)
    lamp(r, r.cx, r.cy, 2.3, 14); lamp(r, r.x0 + 2, r.cy, 2.2, 9); lamp(r, r.x1 - 2, r.cy, 2.2, 9)

def curio(p, rng, W=1.6, H=2.2, D=.32, m=None):
    """多寶格: uneven compartments, each with its own antique."""
    m = m or wood(); [p.box((s * W / 2, 0, H / 2), (.045, D, H), m, bevel=.008) for s in (-1, 1)]; [p.box((0, 0, h), (W, D, .035), m, bevel=.006) for h in (.03, .55, H - .02)]; p.box((0, -D / 2 + .02, .29), (W - .06, .025, .48), m, bevel=.01); [p.box((s * W * .25, -D / 2 + .004, .29), (W * .40, .012, .34), wood('gold' if s else 'dark'), bevel=.01) for s in (-1, 1)]; C = [(-W / 2, -W * .12, .57, 1.05), (-W * .12, W * .22, .57, .92), (W * .22, W / 2, .57, 1.22), (-W / 2, -W * .20, 1.05, 1.62), (-W * .20, W * .22, .92, 1.46), (W * .22, W / 2, 1.22, 1.72), (-W / 2, -W * .02, 1.62, H - .03), (-W * .02, W * .22, 1.46, H - .03), (W * .22, W / 2, 1.72, H - .03)]
    K = ('mei', 'bottle', 'jar', 'gu', 'bowl'); O = ('celadon', 'blue', 'crimson', 'yellow', 'jade', 'white', 'azure', 'rose')
    for i, (a, c, z0, z1) in enumerate(C):
        p.box(((a + c) / 2, 0, z0), (c - a, D - .02, .024), m, bevel=.005); p.box((c, 0, (z0 + z1) / 2), (.024, D - .02, z1 - z0), m, bevel=.005) if c < W / 2 - .01 else None; [p.box((x, -D / 2 + .03, z1 - .045), (.07, .015, .05), m, bevel=.01) for x in (a + .05, c - .05)]; q = On(p, ((a + c) / 2, 0, z0 + .013)); k = int(rng.integers(7)); h = z1 - z0 - .10
        if k < 5: s = min(h / max(e[1] for e in VASES[K[k]]), 1.15, (c - a) * .42 / max(e[0] for e in VASES[K[k]])); q.lathe((0, 0, 0), [(.09, 0), (.10, .012), (.07, .024)], wood(), 14); vase(On(q, (0, 0, .024)), K[k], O[int(rng.integers(len(O)))], s)
        elif k == 5: burner(q, min(h / .42, 1.))
        else: books(On(q, (-(c - a) / 2 + .03, 0, 0)), rng, c - a - .06, .2, h, 1.)
def yihong_front(r, b, g):
    """「四面皆是雕空玲瓏木板……或有貯書處，或有設鼎處」, 「連地下踩的磚，皆是碧綠鑿花」."""
    z = r.z; lining(b, r, 'bone'); ceiling(b, r, z + r.h, 'coffer'); tiles(b, r); w = (r.x1 - r.x0) / 5
    for i, k in ((1, 'flower'), (4, 'lantern')): x = r.x0 + w * i; openwork(b, r, x, k)
    x = r.cx; p = On(b, (x, r.y1 - .30, z)); [curio(On(b, (x + s * 2.35, r.y1 - .20, z)), g, 1.5, 2.3) for s in (-1, 1)]; mirror(On(b, (x, r.y1 - .10, z)))
    for s in (-1, 1): chair(On(b, (x + s * 1.75, r.y0 + .75, z), -s * math.pi / 2), 'official', None, 'crimson'); q = On(b, (x + s * 1.80, r.y0 + 1.45, z)); table(q, .42, .42, .74, None, None, False); vase(On(q, (0, 0, .74)), ('gu', 'bottle')[s > 0], ('crimson', 'blue')[s > 0], 1.)
    burner(On(b, (x + 1.0, r.y1 - .62, z)), 1.5); rug(On(b, (x, r.y0 + 1.25, z + .012)), 2.3, 1.5, 'crimson', 'teal'); x = r.x0 + w / 2; p = On(b, (x, r.y1 - .5, z)); table(p, 1.15, .6, .82); study(On(p, (0, 0, .82)), g, 1.0, 2); chair(On(b, (x, r.y1 - 1.15, z), math.pi), 'round', None, 'crimson'); x = r.x1 - w / 2; shelf(On(b, (x, r.y1 - .22, z)), g, 1.25, 2.25); stool(On(b, (x, r.y0 + 1.1, z)), 'rose')
    wallset(On(b, (r.x0 + .03, r.cy, z), math.pi / 2)); wallset(On(b, (r.x1 - .03, r.cy, z), -math.pi / 2), 1); [hang(r, r.cx + s * 1.15, r.cy, 1.0) for s in (-1, 1)]; lamp(r, r.x0 + 1.2, r.cy, 2.2, 8); lamp(r, r.x1 - 1.2, r.cy, 2.2, 8)
def tiles(b, r, c=.30):
    """碧綠鑿花磚: green glazed floor tiles with a cut flower."""
    m = mats.glaze(); nx, ny = int((r.x1 - r.x0) / c), int((r.y1 - r.y0) / c); a, d = (r.x1 - r.x0) / nx, (r.y1 - r.y0) / ny; t = np.linspace(0, 6.283, 13)[:-1]; b.box((r.cx, r.cy, r.z + .003), (r.x1 - r.x0, r.y1 - r.y0, .006), mats.dye(), tint=T('slate'))
    for i in range(nx):
        for j in range(ny): o = V(r.x0 + a * (i + .5), r.y0 + d * (j + .5), r.z + .008); b.box(o, (a - .006, d - .006, .010), m, tint=T(('jade', 'leaf')[(i + j) % 2])); q = a * (.27 + .10 * np.cos(4 * t)); b.add(o + np.stack([q * np.cos(t), q * np.sin(t), np.full(12, .0062)], 1), [list(range(12))], m, T(('leaf', 'jade')[(i + j) % 2]))
def openwork(b, r, x, pat, door=.95):
    """雕空玲瓏木板 with a moon gate."""
    y0, y1 = r.y0 + .04, r.y1 - .02; c = (y0 + y1) / 2 - .1; H = min(r.h - .05, 2.95); R = 1.0; zc = 1.12; m = wood(); a = np.linspace(-math.pi * .5 + .62, math.pi * 1.5 - .62, 45); [b.tube([(x + e, c + R * math.cos(t), r.z + zc + R * math.sin(t)) for t in a], .032, m, 8, .6) for e in (-.03, .03)]; [b.beam((x, y0, r.z + h), (x, y1, r.z + h), .08, .07, m, bevel=.01) for h in (H - .03,)]; [b.beam((x, y, r.z), (x, y, r.z + H), .07, .07, m, up=(1, 0, 0), bevel=.01) for y in (y0, y1)]
    for A, B in kit._lines(y1 - y0, H, {'flower': 'rhomb', 'lantern': 'rhomb'}[pat], .20 if pat == 'flower' else .26, None):
        P = np.linspace(0, 1, 40)[:, None] * (B - A) + A; o = np.hypot(P[:, 0] + y0 - c, P[:, 1] - zc) > R + .01; o &= ~((P[:, 1] < zc) & (np.abs(P[:, 0] + y0 - c) < .62))
        for s in np.split(np.arange(40), np.flatnonzero(np.diff(o.astype(int))) + 1):
            if o[s[0]] and len(s) > 1: b.beam((x, y0 + P[s[0]][0], r.z + P[s[0]][1]), (x, y0 + P[s[-1]][0], r.z + P[s[-1]][1]), .022, .03, m, up=(1, 0, 0)); [b.box((x, y0 + q[0], r.z + q[1]), (.045, .05, .05), wood('gold'), bevel=.015) for q in (P[s[0]],)]
def mirror(p):
    """「卻是一架玻璃大鏡相照」, set in a carved 紫檀 frame."""
    m = wood(); p.box((0, 0, 1.22), (1.25, .07, 2.0), m, bevel=.02); p.box((0, -.04, 1.26), (.98, .012, 1.72), mats.plain('mirror', .60, .64, .65, .04)); [p.box((s * .55, -.045, 1.24), (.05, .02, 1.86), wood('gold'), bevel=.008) for s in (-1, 1)]; [p.box((0, -.045, h), (1.1, .02, .05), wood('gold'), bevel=.008) for h in (.34, 2.16)]; p.box((0, -.05, .12), (1.5, .42, .10), m, bevel=.03); p.box((0, -.02, 2.28), (.9, .06, .16), m, bevel=.05)
def wallset(p, k=0):
    """Antiques let into the wall: 琴, 劍, 懸瓶, 桌屏."""
    m = wood(); d = mats.dye(); p.box((0, -.02, 1.55), (1.9, .05, 1.5), m, bevel=.015); p.box((0, -.046, 1.55), (1.8, .006, 1.4), d, tint=T('teal' if k else 'wine'))
    p.box((-.72, -.06, 1.55), (.15, .03, 1.15), d, tint=T('black'), bevel=.03) if not k else [p.box((-.70, -.06, 1.50), (.05, .03, .9), d, tint=T('leaf'), bevel=.012), p.box((-.70, -.06, 1.98), (.19, .04, .04), wood('gold'), bevel=.012), p.tube([(-.70, -.06, 2.0), (-.70, -.06, 2.16)], .016, d, 8, T('brown'))]
    for x, z, kd, c in ((-.25, 1.02, 'mei', 'celadon'), (.25, 1.55, 'bottle', 'blue'), (.68, 1.05, 'gu', 'crimson'), (-.28, 1.70, 'jar', 'yellow'), (.68, 1.72, 'mei', 'white')): q = On(p, (x, -.07, z)); q.box((0, 0, -.012), (.24, .09, .024), wood('gold'), bevel=.008); P = np.array(VASES[kd]); Z = np.concatenate([P[:, 1], P[::-1, 1]]); X = np.concatenate([P[:, 0], -P[::-1, 0]]); a = np.linspace(0, math.pi, 11); q.grid(np.stack([np.stack([r * np.cos(a), -.35 * r * np.sin(a), np.full(11, h)], 1) for r, h in P]), mats.glaze(), T(c), True, False)
def yihong_back(r, b, g):
    """「有一副最精緻的床帳」."""
    z = r.z; lining(b, r, 'bone'); ceiling(b, r, z + r.h, 'coffer'); tiles(b, r, .36); w = (r.x1 - r.x0) / 5; [openwork(b, r, r.x0 + w * i, k) for i, k in ((2, 'flower'), (3, 'lantern'))]; bed(On(b, (r.x0 + w, r.y1 - 1.1, z)), g, 'onion', ('crimson', 'pink'), 2.6, 1.8, 2.75); [candle(On(b, (r.x0 + w + s * 1.75, r.y1 - 1.6, z)), 1.5) for s in (-1, 1)]; rug(On(b, (r.x0 + w, r.y1 - 2.95, z + .014)), 2.6, 1.6, 'wine', 'teal'); burner(On(b, (r.x0 + .6, r.y0 + 1.0, z)), 1.8)
    x = r.cx; altar(On(b, (x, r.y1 - .4, z)), 2.4, .46, .92); q = On(b, (x, r.y1 - .4, z + .92)); vase(On(q, (-.8, 0, 0)), 'mei', 'crimson', 1.3); vase(On(q, (.8, 0, 0)), 'gu', 'blue', 1.3); burner(q, 1.1); scroll(On(b, (x, r.y1 - .03, z + 1.35)), 1.1, 1.75, landscape(1.1, 1.75, 23, False), 'azure', 'navy'); p = On(b, (x, r.cy, z)); table(p, 1.0, 1.0, .82, None, mats.stone('marble')); teaset(On(p, (0, 0, .83)), g); [stool(On(b, (x + .85 * math.cos(a), r.cy + .85 * math.sin(a), z)), 'rose') for a in (.8, 2.35, 3.95, 5.5)]
    x = r.x1 - w; couch(On(b, (x, r.y1 - .75, z)), g, 2.4, 1.15, None, 'crimson', 'gold'); [curio(On(b, (r.x1 - .2, r.cy + s * .9 - .3, z), -math.pi / 2), g, 1.6, 2.4) for s in (-1, 1)]; rug(On(b, (x, r.cy - .3, z + .014)), 2.4, 1.8, 'crimson', 'navy'); mirror(On(b, (r.x0 + 2 * w + .10, r.y1 - 1.1, z), math.pi / 2 * 1)); [hang(r, r.x0 + w * k, r.cy, 1.25) for k in (1, 2.5, 4)]; lamp(r, r.x0 + w, r.y1 - 2.2, 1.9, 10)

def reeds(b, r):
    """蘆蓆頂棚 on poles under a straw roof: up from the walls, then level; and daylight from the two paper windows."""
    y = np.array([r.y0 - .1, r.y0 + .30, r.cy - 1.25, r.cy - .75, r.cy, r.cy + .75, r.cy + 1.25, r.y1 - .30, r.y1 + .1]); z = r.z + r.h + np.array([.0, .22, .58, .70, .70, .70, .58, .22, .0]); x = np.linspace(r.x0 - .04, r.x1 + .04, 37); m = mats.reed()
    for j in range(len(y) - 1):
        for i in range(0, 36, 4): k = slice(i, i + 5); b.grid(np.stack([np.stack([x[k], np.full(5, y[j + t]), np.full(5, z[j + t])], -1) for t in (0, 1)]), m, .52 + .22 * ((i // 4 + j) % 2) , False, True)   # mats laid this way and that
    for q in np.linspace(r.x0 + .5, r.x1 - .5, 6): b.tube(np.stack([np.full(9, q), y, z - .045], -1), .038, wood('raw'), 8)
    [lamp(r, s * 2.0 * (r.x1 - r.x0) / 8 + r.cx, r.y0 + .42, 1.45, 16, (.86, .93, 1.)) for s in (-1, 1)]
def daoxiang(r, b, g):
    """「裡面紙窗木榻，富貴氣象一洗皆盡」. A straw roof above, no ceiling."""
    z, m = r.z, wood('raw'); reeds(b, r); q = On(b, (r.x1 - 1.35, r.y1 - .62, z)); couch(q, g, 2.0, 1.05, m, 'straw', 'indigo', True, True); p = On(b, (r.cx - .2, r.cy + .25, z)); table(p, 1.05, 1.05, .80, m, None, False); teaset(On(p, (.1, 0, .80)), g, 'brown'); vase(On(p, (-.3, .25, .80)), 'jar', 'brown', .8); [p.tube([(-.3, .25, 1.0), (-.3 + a, .25, 1.25), (-.3 + a * 2.2, .25, 1.45)], [.005, .004, .002], mats.dye(), 5, T('brown')) for a in (-.07, .02, .09)]; [bench(On(b, (r.cx - .2 + x, r.cy + .25 + y, z), a), 1.0, m) for x, y, a in ((0, .78, 0), (0, -.78, 0), (-.8, 0, math.pi / 2))]
    x = r.x0 + .06; h = On(b, (x, r.cy - .3, z), math.pi / 2); h.tube([(.7, -.10, .02), (.55, -.04, 1.75)], .016, m, 8); h.box((.70, -.13, .06), (.16, .05, .11), mats.dye(), tint=T('slate')); h.lathe((-.35, -.10, 1.55), [(.30, 0), (.17, .06), (.05, .13), (.005, .17)], mats.reed(), 26); v, f = plants._leaves(np.stack([g.uniform(-.62, -.08, 420), np.full(420, -.06), g.uniform(.75, 1.45, 420)], 1), np.stack([g.normal(0, .12, 420), g.uniform(-.25, 0, 420), np.full(420, -1.)], 1), np.tile(V(0, -1, 0), (420, 1)), np.full(420, .30), np.full(420, .012), g); h.add(v, f, mats.reed(), .4, True)   # 蓑衣斗笠
    [b.lathe((r.x0 + .4 + .55 * i, r.y1 - .38, z), [(.16, 0), (.25, .15), (.26, .34), (.17, .50), (.18, .54), (.15, .54), (.14, .48)], mats.dye(), 22, T(('brown', 'rust', 'slate')[i])) for i in range(3)]; s = On(b, (r.x0 + 2.45, r.y1 - .30, z)); altar(s, 1.3, .38, .85, m); books(On(s, (-.45, 0, .85)), g, .5, .22, .2, 1.); vase(On(s, (.35, 0, .85)), 'mei', 'bone', .9)
    b.box((r.cx, r.cy, z + .006), (3.2, 2.6, .012), mats.reed(), tint=.6); lamp(r, r.cx, r.cy - .2, 2.0, 18)

def longcui(r, b, g):
    """佛堂: 「龕焰猶青，爐香未燼」."""
    z = r.z; lining(b, r, 'bone'); ceiling(b, r, z + r.h); y = r.y1 - .85; b.box((r.cx, y, z + .45), (3.4, 1.3, .9), wood('red'), bevel=.03); [b.box((r.cx, y, z + h), (3.5, 1.4, .06), wood('gold'), bevel=.015) for h in (.06, .88)]; m = wood('red')
    for s in (-1, 1): b.box((r.cx + s * 1.15, y + .15, z + 1.95), (.10, .10, 2.1), m, bevel=.02); b.box((r.cx + s * 1.15, y - .40, z + 1.95), (.10, .10, 2.1), m, bevel=.02); drape(b, (r.cx + s * 1.12, y - .44), (r.cx + s * .15, y - .44), z + .95, z + 2.75, 'yellow', g, 7, .03, .25, trim='gold')
    b.box((r.cx, y - .12, z + 3.0), (2.6, .75, .10), wood('gold'), bevel=.03); arch.lattice(b, (r.cx - 1.1, y - .42), (r.cx + 1.1, y - .42), z + 2.65, z + 2.93, 'red', .15); seated(On(b, (r.cx, y + .1, z + .90)))
    p = On(b, (r.cx, y - 1.05, z)); altar(p, 2.2, .45, .86, wood('red')); burner(On(p, (0, 0, .86)), 1.0, lid=False); [p.tube([(x, 0, 1.0), (x * 1.3, 0, 1.38)], .003, mats.dye(), 4, T('rust')) for x in (-.02, 0, .02)]
    for s in (-1, 1): q = On(p, (s * .5, 0, .86)); q.lathe((0, 0, 0), [(.06, 0), (.02, .03), (.02, .14), (.05, .16), (.05, .17)], wood('gold'), 14); q.lathe((0, 0, .17), [(.022, 0), (.022, .12), (.006, .125)], mats.dye(), 10, T('crimson')); q.lathe((0, 0, .30), [(.002, 0), (.009, .014), (.001, .045)], mats.glow(1., .55, .18, 9.), 8); vase(On(p, (s * .85, 0, .86)), 'gu', 'blue', 1.0); lamp(r, r.cx + s * .5, y - 1.25, 1.45, 5)
    for x in (-1.0, 0, 1.0): b.lathe((r.cx + x, y - 2.2, z), [(.26, 0), (.31, .05), (.30, .11), (.24, .15), (.02, .155)], mats.reed(), 26, .55)   # 蒲團
    x = r.x1 - 1.5; couch(On(b, (x, r.y1 - .65, z)), g, 1.9, 1.0, wood('wood'), 'ash', 'slate', True, True); q = On(b, (x - 1.5, r.y1 - .45, z)); table(q, .55, .45, .78, wood('wood')); q.lathe((0, 0, .78), [(.03, 0), (.06, .06), (.055, .10), (.05, .10), (.02, .02)], mats.glaze(), 18, T('jade')); b.lathe((x - .2, r.y0 + .9, z), [(.12, 0), (.16, .1), (.15, .30), (.17, .34), (.12, .34)], mats.dye(), 18, T('rust')); b.lathe((x - .2, r.y0 + .9, z + .35), [(.05, 0), (.11, .05), (.10, .13), (.04, .17), (.01, .19)], mats.dye(), 18, T('slate'))   # 風爐
    x = r.x0 + 1.4; [shelf(On(b, (r.x0 + .72 + 1.2 * i, r.y1 - .22, z)), g, 1.15, 2.1, .34, 5) for i in (0, 1)]; p = On(b, (x, r.cy - .5, z)); table(p, 1.2, .6, .8, wood('wood')); study(On(p, (0, 0, .8)), g, 1.0); chair(On(b, (x, r.cy + .1, z)), 'official', wood('wood'), 'ash'); lamp(r, r.cx, r.cy - .3, 2.4, 10); lamp(r, x, r.cy, 2.2, 6); lamp(r, r.x1 - 1.6, r.cy, 2.2, 6)
def seated(p):
    """A plain gilt seated figure on a lotus."""
    m = wood('gold'); [p.lathe((0, 0, z0), pr, m, 30) for z0, pr in ((0, [(.42, 0), (.46, .04), (.36, .10), (.30, .14), (.38, .20), (.47, .28), (.40, .30)]),)]
    for k in range(16): a = k * math.pi / 8; c = V(.42 * math.cos(a), .42 * math.sin(a), .20); p.tube([c * V(.8, .8, 1) - V(0, 0, .04), c * V(1.03, 1.03, 1) + V(0, 0, .02), c * V(1.10, 1.10, 1) + V(0, 0, .09)], [.05, .07, .01], m, 8)
    u, v = np.meshgrid(np.linspace(0, 6.283, 33), np.linspace(0, 1, 23)); sz = .29 + v * 1.0; rx = np.interp(v, (0, .10, .22, .34, .50, .62, .68, .72, .76, .84, .92, .97, 1), (.44, .43, .31, .21, .235, .21, .10, .070, .10, .118, .10, .062, .002)); ry = np.interp(v, (0, .10, .22, .34, .50, .62, .68, .72, .76, .84, .92, .97, 1), (.31, .30, .20, .145, .135, .11, .07, .065, .10, .125, .11, .06, .002)); fold = 1 + .02 * np.sin(u * 9 + v * 30) * (v < .62); p.grid(np.stack([rx * fold * np.cos(u), ry * fold * np.sin(u) - .06 * (1 - v) * (v < .3), sz], -1), m, .6, True, True)
    for s in (-1, 1): p.tube([(s * .20, 0, .87), (s * .29, -.03, .68), (s * .24, -.15, .55), (s * .04, -.24, .52)], [.06, .062, .050, .032], m, 10)
    t = np.linspace(0, 6.283, 41)[:-1]; [p.add(np.stack([q * (1 + .03 * np.cos(20 * t)) * np.cos(t), np.full(40, .19 - .006 * k), 1.15 + q * (1 + .03 * np.cos(20 * t)) * np.sin(t)], 1), [list(range(40))], mats.dye(), T(c)) for k, (q, c) in enumerate(((.36, 'gold'), (.31, 'teal'), (.24, 'gold')))]

def liaofeng(r, b, g):
    """暖香塢: 惜春 at work on the picture of the garden; 「畫繒立在壁間，用紗罩著」."""
    z = r.z; lining(b, r); ceiling(b, r, z + r.h); p = On(b, (r.cx - .4, r.cy + .1, z)); table(p, 2.4, 1.05, .82, wood('wood')); I, d = landscape(1.9, .75, 31, False); ny, nx = I.shape; X, Y = np.meshgrid((np.arange(nx) / (nx - 1) - .5) * 1.9, (np.arange(ny) / (ny - 1) - .5) * .75); p.grid(np.stack([X, Y, np.full(X.shape, .825)], -1), mats.inkwash(), I.ravel(), False, False)
    for i in range(9): q = On(p, (-.95 + .13 * (i % 5), .43 + .08 * (i // 5) - .02, .825), s=.42); vase(q, 'bowl', ('white', 'white', 'blue', 'white', 'rose')[i % 5], 1.); q.lathe((0, 0, .045), [(.07, 0), (.001, .002)], mats.glaze(), 12, T(('crimson', 'teal', 'yellow', 'jade', 'ink', 'azure', 'rust', 'gold', 'violet')[i]))
    study(On(p, (.95, .25, .82), 0, .8), g, .6, 2); chair(On(b, (r.cx - .4, r.cy + .95, z)), 'round', wood('wood'), 'crimson'); w = On(b, (r.cx + 1.7, r.y1 - .10, z)); [w.box((s * .82, -.05, .95), (.05, .05, 1.9), wood(), bevel=.01) for s in (-1, 1)]; [w.box((0, -.05, h), (1.7, .05, .05), wood(), bevel=.01) for h in (.42, 1.88)]; I, d = landscape(1.5, 1.35, 41, False); ny, nx = I.shape; X, Z = np.meshgrid((np.arange(nx) / (nx - 1) - .5) * 1.58, .46 + np.arange(ny) / (ny - 1) * 1.38); w.grid(np.stack([X, np.full(X.shape, -.05), Z], -1), mats.inkwash(), I.ravel() * .8, False, True); drape(w, (-.80, -.10), (.1, -.10), .44, 1.9, 'white', g, 8, .02, .5)
    bed(On(b, (r.x0 + .85, r.cy + .55, z), math.pi / 2), g, 'pink', ('rust', 'white'), 2.0, 1.35, 2.25); b.lathe((r.cx + .9, r.y0 + 1.0, z), [(.20, 0), (.27, .05), (.30, .20), (.26, .28), (.28, .30), (.22, .30), (.18, .22)], mats.bronze(), 26); b.lathe((r.cx + .9, r.y0 + 1.0, z + .24), [(.19, 0), (.10, .04), (.01, .05)], mats.glow(1., .20, .04, 3.), 14); drape(b, (r.cx - 1.75, r.y0 + .10), (r.cx - 1.25, r.y0 + .10), z + .05, z + 2.55, 'crimson', g, 5, .05, .6, trim='gold'); lamp(r, r.cx, r.cy, 2.2, 14); lamp(r, r.x0 + 1.6, r.cy, 2.1, 7)   # 「打起猩紅氈帘」

def zhuijin(r, b, g):
    """紫菱洲: 迎春's rooms, a chessboard and one quiet book."""
    z = r.z; ceiling(b, r, z + r.h); screen(b, r.cx, r.y1 - .55, z, 6, .62, 2.05, g, lambda w, h, i: landscape(w, h, 50 + i, False), 'paper', gold=False); couch(On(b, (r.cx, r.y1 - 1.35, z)), g, 2.0, 1.0, None, 'violet', 'azure', False); p = On(b, (r.cx - 1.9, r.cy - .3, z)); table(p, .8, .8, .74, wood('wood')); p.box((0, 0, .765), (.5, .5, .05), wood('wood'), bevel=.01); [p.box((0, y, .7915), (.45, .003, .002), mats.dye(), tint=T('ink')) for y in np.linspace(-.22, .22, 19)]; [p.box((x, 0, .7915), (.003, .45, .002), mats.dye(), tint=T('ink')) for x in np.linspace(-.22, .22, 19)]
    for k in range(46): i, j = g.integers(1, 18, 2); p.lathe((-.22 + i * .02444, -.22 + j * .02444, .792), [(.009, 0), (.0105, .003), (.004, .006)], mats.glaze(), 7, T(('ink', 'white')[k % 2]))
    [stool(On(b, (r.cx - 1.9 + x, r.cy - .3 + y, z)), 'violet') for x, y in ((0, -.75), (0, .75))]; p = On(b, (r.cx + 1.9, r.cy - .3, z), -math.pi / 2); table(p, 1.2, .6, .8); books(On(p, (-.1, 0, .8)), g, .2, .24, .06, 1.); study(On(p, (.1, 0, .8)), g, .8); chair(On(b, (r.cx + 1.25, r.cy - .3, z), math.pi / 2), 'round', None, 'violet'); lamp(r, r.cx, r.cy, 2.7, 14); hang(r, r.cx, r.cy - .6, 1.1)

def roundtable(p, R=.8, m=None): m = m or wood(); p.lathe((0, 0, .78), [(R * .97, 0), (R, .012), (R, .035), (R * .97, .045), (.001, .0455)], m, 44); p.lathe((0, 0, .68), [(R * .80, 0), (R * .80, .10)], m, 36); [p.tube([(R * .78 * math.cos(a), R * .78 * math.sin(a), .70), (R * .86 * math.cos(a), R * .86 * math.sin(a), .45), (R * .60 * math.cos(a), R * .60 * math.sin(a), .12), (R * .72 * math.cos(a), R * .72 * math.sin(a), 0)], [.035, .032, .022, .03], m, 9) for a in np.arange(6) * math.pi / 3]
def feast(p, rng, R=.8):
    """Moon-cakes, fruit, wine cups round a table top at z = 0."""
    q = mats.glaze(); d = mats.dye()
    for k in range(7):
        a = k * .8976; o = On(p, (R * .42 * math.cos(a) * (k > 0), R * .42 * math.sin(a) * (k > 0), 0)); o.lathe((0, 0, 0), [(.05, 0), (.055, .012), (.115, .032), (.118, .036), (.02, .02)], q, 20, T(('white', 'celadon')[k % 2]))
        if k % 3 == 0: [o.lathe((.05 * math.cos(t) * (i > 0), .05 * math.sin(t) * (i > 0), .025 + .028 * (i == 0)), [(.034, 0), (.036, .008), (.034, .026), (.02, .029), (.001, .029)], d, 14, T('amber')) for i, t in enumerate(np.arange(5) * 1.57)]
        elif k % 3 == 1: [o.lathe((.045 * math.cos(t) * (i > 0), .045 * math.sin(t) * (i > 0), .02 + .035 * (i == 0)), [(.006, 0), (.030, .018), (.028, .042), (.004, .055)], d, 10, T('crimson')) for i, t in enumerate(np.arange(5) * 1.57)]
        else: [o.lathe((rng.uniform(-.05, .05), rng.uniform(-.05, .05), .02 + .012 * (i % 3)), [(.003, 0), (.014, .010), (.012, .022), (.002, .028)], d, 8, T('violet')) for i in range(16)]
    for k in range(8): a = k * .7854 + .39; o = On(p, (R * .78 * math.cos(a), R * .78 * math.sin(a), 0)); o.lathe((0, 0, 0), [(.018, 0), (.010, .010), (.028, .035), (.026, .035), (.005, .014)], q, 12, T('white')); o.beam((.05, -.08, .006), (.06, .10, .006), .006, .006, d, tint=T('bone'))
def tubi(r, b, g):
    """「凡桌椅形式皆是圓的，特取團圓之意」, 「又用一架大圍屏隔作兩間」."""
    z = r.z; lining(b, r); ceiling(b, r, z + r.h); screen(b, r.cx, r.y1 - 1.15, z, 8, .72, 2.2, g, lambda w, h, i: landscape(w, h, 70 + i, False), 'paper', gold=True); screen(b, r.x0 + 1.0, r.y1 - .5, z, 2, .6, 1.8, g)
    for x, R in ((r.cx, .95), (r.x0 + 1.9, .7), (r.x1 - 1.9, .7)):
        p = On(b, (x, r.y0 + 1.9, z)); roundtable(p, R); feast(On(p, (0, 0, .826)), g, R); n = 8 if R > .8 else 6; [stool(On(b, (x + (R + .32) * math.cos(a), r.y0 + 1.9 + (R + .32) * math.sin(a), z)), 'azure') for a in np.arange(n) * 6.283 / n + .39 if abs(math.sin(a) + 1) > .12 or R < .8]
    [hang(r, r.cx + s * 2.2, r.cy - .4, 1.2) for s in (-1, 0, 1)]; [candle(On(b, (r.cx + s * 3.6, r.y1 - 1.6, z)), 1.5) for s in (-1, 1)]
def jiayin(r, b, g):
    z = r.z; lining(b, r); ceiling(b, r, z + r.h, 'coffer'); p = On(b, (r.cx, r.y1 - .45, z)); altar(p, 3.2, .5, .95); burner(On(p, (0, 0, .95)), 1.3); [vase(On(p, (s * 1.1, 0, .95)), 'mei', 'blue', 1.3) for s in (-1, 1)]; scroll(On(b, (r.cx, r.y1 - .03, z + 1.35)), 1.4, 1.7, landscape(1.4, 1.7, 91), 'tan', 'navy'); q = On(b, (r.cx, r.y1 - 1.25, z)); couch(q, g, 2.2, 1.05, None, 'crimson', 'gold'); rug(On(b, (r.cx, r.cy - .6, z)), 4.4, 3.0, 'crimson', 'navy')
    for s in (-1, 1):
        for j in range(3): chair(On(b, (r.cx + s * 2.75, r.y0 + 1.1 + 1.3 * j, z), -s * math.pi / 2), 'official', None, 'crimson'); (table(On(b, (r.cx + s * 2.80, r.y0 + 1.75 + 1.3 * j, z)), .45, .42, .74, None, None, False), teaset(On(b, (r.cx + s * 2.80, r.y0 + 1.75 + 1.3 * j, z + .74), math.pi / 2, .9), g, 'white', 1)) if j < 2 else None
        x = r.x1 - 1.2 if s > 0 else r.x0 + 1.2; curio(On(b, (x, r.y1 - .22, z)), g, 1.8, 2.4); hang(r, r.cx + s * 2.0, r.cy, 1.3); lamp(r, x, r.cy, 2.4, 10); p = On(b, (x, r.cy, z)); roundtable(p, .55); vase(On(p, (0, 0, .826)), 'bottle', 'jade', 1.0)
def aojing(r, b, g):
    z = r.z; lining(b, r); ceiling(b, r, z + r.h); couch(On(b, (r.cx, r.y1 - .62, z)), g, 1.9, .95, wood('wood'), 'azure', 'white'); scroll(On(b, (r.cx, r.y1 - .03, z + 1.15)), 1.0, 1.15, landscape(1.0, 1.15, 77), 'ash', 'slate')
    for s in (-1, 1): p = On(b, (r.cx + s * 1.1, r.y0 + .95, z)); p.lathe((0, 0, 0), [(.17, 0), (.195, .06), (.20, .20), (.195, .38), (.18, .43), (.165, .441)], mats.cane(), 20); p.lathe((0, 0, .436), [(.166, 0), (.160, .006), (.001, .0065)], mats.reed(), 24, .6); [p.tube([(.205 * math.cos(a), .205 * math.sin(a), h) for a in np.linspace(0, 6.283, 25)], .010, mats.reed(), 6, .3, False) for h in (.10, .22, .34)]   # 湘妃竹墩
    p = On(b, (r.x1 - .55, r.cy, z), -math.pi / 2); table(p, 1.3, .55, .8, wood('wood')); study(On(p, (0, 0, .8)), g, 1.1); shelf(On(b, (r.x0 + .22, r.cy, z), math.pi / 2), g, 1.2, 1.9); lamp(r, r.cx, r.cy, 2.0, 11)
def luxue(r, b, g):
    """蘆雪庵: 「籠地炕」「擁爐作詩」, rhyme cards on the wall."""
    z, m = r.z, wood('raw'); reeds(b, r); p = On(b, (r.cx - .3, r.cy + .35, z)); table(p, 1.7, .9, .55, m, None, False); study(On(p, (0, .1, .55)), g, 1.2, 2); feast(On(p, (.1, -.18, .55), 0, .7), g, .5); [bench(On(b, (r.cx - .3 + x, r.cy + .35 + y, z), a), 1.3, m) for x, y, a in ((0, .72, 0), (0, -.72, 0), (-1.15, 0, math.pi / 2))]; b.lathe((r.x1 - 1.1, r.cy - .3, z), [(.24, 0), (.34, .06), (.36, .24), (.30, .32), (.33, .35), (.26, .35), (.22, .24)], mats.bronze(), 28); b.lathe((r.x1 - 1.1, r.cy - .3, z + .28), [(.24, 0), (.12, .05), (.01, .06)], mats.glow(1., .34, .09, 1.1), 16); [b.tube([(r.x1 - 1.1 - .33, r.cy - .3 + y, z + .37), (r.x1 - 1.1 + .33, r.cy - .3 + y, z + .37)], .007, mats.bronze(), 6) for y in np.linspace(-.24, .24, 9)]
    couch(On(b, (r.x1 - 1.25, r.y1 - .62, z)), g, 1.9, 1.0, m, 'straw', 'rust', False, True); s = On(b, (r.x0 + 1.1, r.y1 - .03, z)); s.box((0, -.02, 1.45), (1.1, .008, .62), mats.dye(), tint=T('paper')); b.box((r.cx, r.cy, z + .006), (3.6, 2.8, .012), mats.reed(), tint=.6); lamp(r, r.cx, r.cy, 2.0, 11); lamp(r, r.x1 - 1.1, r.cy - .3, .9, 3); [b.lathe((r.x0 + .4 + .5 * i, r.y1 - .4, z), [(.14, 0), (.22, .14), (.23, .30), (.15, .44), (.12, .44)], mats.dye(), 20, T(('rust', 'slate')[i])) for i in range(2)]
def ouxiang(r, b, g):
    """The glazed room in the middle; the two bamboo tables stand outside it by the rail: 「欄杆外另放著兩張竹案」."""
    z = r.z; p = On(b, (r.cx, r.cy, z)); roundtable(p, .82, wood('wood')); feast(On(p, (0, 0, .826)), g, .82)
    for k in range(5): a = k * 1.2566 + .3; q = On(p, (.33 * math.cos(a), .33 * math.sin(a), .86), a); q.lathe((0, 0, 0), [(.03, 0), (.055, .012), (.04, .03), (.004, .036)], mats.dye(), 14, T('rust')); [q.tube([(.03 * c, .045 * s_, .01), (.055 * c, .085 * s_, .035), (.075 * c, .10 * s_, .0)], [.007, .006, .002], mats.dye(), 5, T('rust')) for c in (-.8, 0, .8) for s_ in (-1, 1)]   # 螃蟹
    [stool(On(b, (r.cx + 1.2 * math.cos(a), r.cy + 1.2 * math.sin(a), z)), 'celadon') for a in (.2, 1.0, 2.1, 2.95, 3.6, 5.8)]
    for s in (-1, 1): q = On(b, (r.cx + s * 2.3, r.y1 + .72, z)); [q.tube([(x * .45, y * .20, 0), (x * .45, y * .20, .76)], .02, mats.cane(), 8) for x in (-1, 1) for y in (-1, 1)]; [q.tube([(-.52, y, .77), (.52, y, .77)], .014, mats.cane(), 7, .5 + .3 * math.sin(i * 7)) for i, y in enumerate(np.linspace(-.24, .24, 18))]; teaset(On(q, (-.12, 0, .785)), g) if s < 0 else feast(On(q, (0, 0, .785), 0, .6), g, .38)
    [vase(On(b, (r.x0 + .3 if s < 0 else r.x1 - .3, r.y1 - .35, z)), 'drum', 'azure', .8, 28) for s in (-1, 1)]; [flowers(On(b, (r.x0 + .3 if s < 0 else r.x1 - .3, r.y1 - .35, z)), g, .46, 14, ('yellow', 'white')[s > 0], .38, .26, .055) for s in (-1, 1)]; hang(r, r.cx, r.cy, 1.2)
def side(r, b, g):
    """耳房: 「寶釵坐在榻上，黛玉便坐在妙玉的蒲團上」."""
    z = r.z; lining(b, r); ceiling(b, r, z + r.h); couch(On(b, (r.cx + .9, r.y1 - .6, z)), g, 1.9, .95, wood('wood'), 'ash', 'slate', True, True); [b.lathe((r.cx - .6 + .8 * k, r.y0 + 1.1, z), [(.26, 0), (.31, .05), (.30, .11), (.24, .15), (.02, .155)], mats.reed(), 26, .55) for k in (0, 1)]; shelf(On(b, (r.x0 + .75, r.y1 - .22, z)), g, 1.1, 1.9, .34, 4); q = On(b, (r.x0 + .5, r.cy - .2, z)); table(q, .5, .5, .7, wood('wood')); vase(On(q, (0, 0, .7)), 'mei', 'celadon'); lamp(r, r.cx, r.cy, 2.0, 8)

ROOMS = {'顧恩思義': zhengdian, '有鳳來儀': xiaoxiang, '秋爽齋': qiushuang, '蘅芷清芬': hengwu, '怡紅快綠': yihong_front, '怡紅後': yihong_back, '茅堂': daoxiang, '苦海慈航': longcui, '耳房': side, '暖香塢': liaofeng, '紫菱洲': zhuijin, '凸碧山莊': tubi, '嘉蔭堂': jiayin, '凹晶溪館': aojing, '蘆雪': luxue, '藕香榭': ouxiang}
def mark(c, name, lo, hi, z, h, rot=0., at=None):
    """An empty box that tells the exporter: this is indoors. It moves with the building."""
    import bpy
    e = bpy.data.objects.new('室', None); e.location = at or ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, z); e.rotation_euler[2] = rot; e.scale = ((hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, h); e['room'] = name; c.objects.link(e)
TILED = {'顧恩思義', '有鳳來儀', '秋爽齋', '蘅芷清芬', '怡紅快綠', '怡紅後', '苦海慈航', '暖香塢', '紫菱洲', '凸碧山莊', '嘉蔭堂'}   # the others have earth or boards
def furnish(name, c, x0, x1, y0, y1, z, h, back=True, sides=True, b=None):
    if name not in ROOMS: return
    r = NS(c=c, x0=x0, x1=x1, y0=y0, y1=y1, z=z, h=h, cx=(x0 + x1) / 2, cy=(y0 + y1) / 2, back=back, sides=sides); own = b or Builder('室內'); name in TILED and floor(own, r); ROOMS[name](r, own, np.random.default_rng(sum(map(ord, name))))
    if b is None: own.build(c); mark(c, name, (x0, y0), (x1, y1), z, h)
