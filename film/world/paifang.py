"""玉石牌坊。第十七回：「正面現出一座玉石牌坊來」；第十八回：賈妃命換「省親別墅」。
Form: the one that stands in the Beijing 大觀園: 三間四柱冲天式, plain white marble, no roofs. Chamfered posts rise past the beams to lotus caps, cloud boards
(雲板) run through them, one framed name slab hangs in each bay, and stepped 抱鼓石 hold every post front and back. Real size 11 × 8 m, here × K.
Names as there: 省親別墅 with 芳岸 and 玉津 in gold on the front, 國恩家慶 with 雲影 and 波光 in blue behind. Front to -y, centred on the origin."""
import math
import numpy as np
from ..lib.core import Builder, V, unit
from ..lib import mats, kit
K = 1.42; X = (-5.1, -2.12, 2.12, 5.1); T = (.70, .78, .78, .70); H = (6.15, 7.10, 7.10, 6.15)   # post centres, thickness, height below the cap
BAYS = ((0, 1, 3.72, 1.30, ('芳岸', '波光')), (1, 2, 4.72, 1.52, ('省親別墅', '國恩家慶')), (2, 3, 3.72, 1.30, ('玉津', '雲影')))   # posts, underside, height of the slab, front and back names

def star(C, n=120):
    """Outline of a union of circles (x, y, r), seen from the origin, which all of it can see."""
    A = np.linspace(0, 2 * math.pi, n, endpoint=False); R = np.full(n, .01)
    for x, y, r in C:
        p = x * np.cos(A) + y * np.sin(A); q = r * r - (x * x + y * y - p * p); R = np.where(q > 0, np.maximum(R, p + np.sqrt(np.maximum(q, 0))), R)
    return np.stack([R * np.cos(A), R * np.sin(A)], 1)

def slab(b, P, t, o, u, w, m, soft=.03, tint=.7, caps=True):
    """Outline P (counter-clockwise) in the plane of u, w, cut from a stone t thick, with rounded edges."""
    P = np.asarray(P, float); o, u, w = (np.asarray(a, float) for a in (o, u, w)); n = np.cross(u, w); e = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)); q = np.stack([-e[:, 1], e[:, 0]], 1); k = len(P); R = []
    for h, a in [(-1, a) for a in (0, .5, 1)] + [(1, a) for a in (1, .5, 0)]: s = 1 - math.sin(a * math.pi / 2); c = 1 - math.cos(a * math.pi / 2); Q = P + q * soft * s; R.append(o + Q[:, :1] * u + Q[:, 1:] * w + n * h * (t / 2 - soft * c))
    r = len(R); F = [[i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j] for i in range(r - 1) for j in range(k)]; b.add(np.concatenate(R), F, m, tint, True)
    if not caps: return R
    b.add(R[-1], [list(range(k))], m, tint); b.add(R[0], [list(range(k))[::-1]], m, tint)

def dish(b, o, u, w, prof, m, petals=0, tint=.7, seg=48):
    """Round boss: prof [(radius, height)] from the rim to the middle, on the face whose outward normal is u × w; the inner part may be petalled."""
    o, u, w = (np.asarray(a, float) for a in (o, u, w)); n = np.cross(u, w); a = np.linspace(0, 2 * math.pi, seg + 1); P = []
    for r, h in prof: k = 1 + (.16 * np.cos(petals * a) if petals and .02 < r < prof[0][0] * .42 else 0 * a); P.append(o + (r * k * np.cos(a))[:, None] * u + (r * k * np.sin(a))[:, None] * w + h * n)
    b.grid(np.stack(P, 1), m, tint, True)

CLOUD = [(0, 0, .235), (.20, .03, .19), (-.10, .15, .15), (-.10, -.14, .14), (.12, .15, .14), (.12, -.12, .13)]
def cloud(b, at, d, size, m):
    """雲板: a lobed board growing out of a post along d, its eye ringed on both faces."""
    d = np.asarray(d, float); z = V(0, 0, 1); a = .16; u = d * math.cos(a) + z * math.sin(a); w = z * math.cos(a) - d * math.sin(a); o = np.asarray(at, float) + d * .33 * size; P = star([(x * size, y * size, r * size) for x, y, r in CLOUD]); slab(b, P, .20 * size + .05, o, u, w, m, .035)
    b.beam(o - d * .42 * size, o, .19 * size + .04, .26 * size, m, bevel=.03, tint=.65)
    for s, f in ((.70, .020), (.36, .045)): slab(b, P * V(s, s * .92), .20 * size + .05 + 2 * f, o + u * .03 * size, u, w, m, .014, .62 if s > .5 else .8)

def fist(b, at, d, m):
    """霸王拳: the beam's stepped end showing outside the post."""
    d = np.asarray(d, float); u = V(-d[1], d[0], 0); at = np.asarray(at, float)
    for z, h, l in ((-.17, .17, .13), (0, .17, .20), (.17, .17, .13)): b.beam(at + V(0, 0, z) - d * .05, at + V(0, 0, z) + d * l, .30, h + .004, m, bevel=.03, tint=.7)

DRUM = (.90, 1.08, .37); LOBES = [(.06, 2.28, .17), (.22, 2.04, .18), (.40, 1.80, .18), (.58, 1.56, .18), DRUM, (1.20, .66, .17), (1.38, .48, .16), (1.60, .33, .17)]
def drumstone(b, x, y, s, m):
    """抱鼓石: a stepped cloud buttress along y with a drum in the middle of its slope, on a low plinth."""
    z = np.linspace(.16, 2.44, 260); d = np.interp(z, (.16, .50, 1.1, 2.3, 2.45), (1.60, 1.36, .80, .06, .02))
    for cy, cz, r in LOBES: q = r * r - (z - cz) ** 2; d = np.where(q > 0, np.maximum(d, cy + np.sqrt(np.maximum(q, 0))), d)
    P = np.concatenate([np.stack([d, z], 1), [(-.10, 2.44), (-.10, .16)]]); g = V(0, s, 0)
    R = slab(b, P, .40, (x, y, 0), g, V(0, 0, 1), m, .045, caps=False)
    for q, back in ((R[0], False), (R[-1], True)): e = q[:260]; b.grid(np.stack([np.stack([e[:, 0], y - s * .055 + 0 * e[:, 1], e[:, 2]], 1), e], 1), m, .7, False, back)
    b.box((x, y + s * .90, .11), (.56, 1.98, .14), m, bevel=.04, tint=.65); b.box((x, y + s * .90, .02), (.68, 2.14, .12), m, bevel=.03, tint=.6)
    for e in (-1, 1): dish(b, (x + e * .185, y + s * DRUM[0], DRUM[1]), V(0, e, 0), V(0, 0, 1), [(.35, 0), (.35, .05), (.33, .066), (.265, .066), (.245, .040), (.225, .040), (.205, .058), (.14, .050), (.12, .066), (.085, .080), (.062, .048), (.055, .085), (.03, .105), (.001, .110)], m, 8)

def cap(b, x, y, z, r, m):
    """Two tiers of lotus petals on a beaded neck."""
    a = np.linspace(0, 2 * math.pi, 121); f = np.abs(np.cos(a * 6)) ** .55; g = np.abs(np.sin(a * 6)) ** .55; P = []
    for h, q, amp, w in ((0, 1.02, 0, f), (.03, 1.12, 0, f), (.08, 1.12, 0, f), (.11, .98, 0, f), (.13, .90, .02, f), (.20, .92, .17, f), (.30, .96, .22, f), (.38, .94, .16, f), (.43, .84, .02, f), (.46, .86, 0, f), (.50, .86, 0, f), (.53, .84, .03, g), (.62, .90, .20, g), (.74, .98, .26, g), (.84, .97, .22, g), (.90, .88, .08, g), (.91, .80, 0, g), (.94, .78, 0, g), (.955, .70, 0, g), (.96, .01, 0, g)): q = r * (q + amp * w); P.append(np.stack([x + q * np.cos(a), y + q * np.sin(a), np.full(121, z + h)], 1))
    b.grid(np.stack(P, 1), m, .7, True)

def archway(c, y, rng):
    m = mats.stone('marble'); b = Builder('玉石牌坊'); up = V(0, 0, 1); b.box((0, 0, .02), (12.4, 4.6, .12), m, bevel=.03, tint=.6)
    for i, x in enumerate(X):
        t, h = T[i], H[i]; b.box((x, 0, h / 2), (t, t, h), m, bevel=.10, tint=.7); [drumstone(b, x, s * (t / 2 - .02), s, m) for s in (-1, 1)]
        b.lathe((x, 0, h - .02), [(t * .50, 0), (t * .50, .05), (t * .44, .09)], m, 32, .65); cap(b, x, 0, h + .05, t * .44, m); inner = i in (1, 2)
        for d in (V(1, 0, 0), V(-1, 0, 0)): cloud(b, V(x, 0, h - .42) + d * t / 2, d, 1., m)
        for d in (V(0, 1, 0), V(0, -1, 0)): cloud(b, V(x, 0, h - .78) + d * t / 2, d, .86, m); (cloud(b, V(x, 0, 5.02) + d * t / 2, d, .74, m) if inner else fist(b, V(x, 0, 4.62) + d * t / 2, d, m))
        if not inner: fist(b, V(x + math.copysign(t / 2, x), 0, 4.62), V(math.copysign(1, x), 0, 0), m)
    for i, j, z, h, names in BAYS:
        a, d = X[i] + T[i] / 2 - .03, X[j] - T[j] / 2 + .03; q, L = (a + d) / 2, d - a; low, top = .34, .27; f = h - low - top; zc = z + low + f / 2
        b.box((q, 0, z + low / 2), (L, .56, low), m, bevel=.03, tint=.7); b.box((q, 0, z + h - top / 2), (L, .60, top), m, bevel=.05, tint=.72); b.box((q, 0, zc), (L, .34, f + .02), mats.stone('carved'), tint=.72)
        for s in (-1, 1):   # a raised frame with notched corners round the sunk field
            for g in (-1, 1): b.box((q + g * (L / 2 - .07), s * .19, zc), (.14, .12, f + .02), m, bevel=.02, tint=.7); b.box((q, s * .19, zc + g * (f / 2 - .035)), (L - .1, .12, .07), m, bevel=.02, tint=.7)
            w, k = L / 2 - .21, f / 2 - .10; n = .08; O = [(-w + n, -k), (w - n, -k), (w - n, -k + n), (w, -k + n), (w, k - n), (w - n, k - n), (w - n, k), (-w + n, k), (-w + n, k - n), (-w, k - n), (-w, -k + n), (-w + n, -k + n)]
            for A, B in zip(O, O[1:] + O[:1]): A, B = np.array(A), np.array(B); e = unit(B - A) * .014; b.beam((q + A[0] - e[0], s * .176, zc + A[1] - e[1]), (q + B[0] + e[0], s * .176, zc + B[1] + e[1]), .028, .028, m, up=(0, 1, 0), tint=.75)
        if j - i == 1 and abs(q) > 1:   # cloud crest on the side beams, leaning on the inner post
            g = -math.copysign(1, q); o = V(q + g * (L / 2 - .02), 0, z + h - .04); C = [(-.15, .21, .20), (-.46, .15, .155), (-.70, .10, .12), (-.88, .06, .10)]; xs = np.linspace(-1.0, 0, 90); hh = np.full(90, .075)
            for cx, cz, r in C: v = r * r - (xs - cx) ** 2; hh = np.where(v > 0, np.maximum(hh, cz + np.sqrt(np.maximum(v, 0))), hh)
            P = np.concatenate([[(-1.0, -.05), (0, -.05)], np.stack([xs, hh], 1)[::-1]]); u = V(g, 0, 0); slab(b, P, .42, o, u, up, m, .03)
    ob = b.build(c, (0, y, 0)); ob.scale = (K,) * 3; gold = mats.plain('gilt', .78, .47, .10, .34); blue = mats.plain('stone_blue', .022, .060, .260, .55)
    for i, j, z, h, names in BAYS:
        q = (X[i] + X[j]) / 2 * K; zc = (z + .34 + (h - .61) / 2) * K; size = (.56 if len(names[0]) > 2 else .54) * K
        kit.text(c, names[0], (q, y - .185 * K, zc), size, gold, gap=1.34, extrude=.022); kit.text(c, names[1], (q, y + .185 * K, zc), size, blue, rot=(math.pi / 2, 0, math.pi), gap=1.34, extrude=.022)
