"""院門: every court its own gate, after its master's rank and temper. Forms follow research/refs.md (怡紅院 ref05, 秋爽齋 ref12) and the novel.
All face -y, stand at (0, y) and leave a clear way 1.5 m wide or more; `wall` runs from the gate to half width w on both sides."""
import math
import numpy as np
from ..lib.core import Builder, V, unit
from ..lib import mats, arch, roof, kit
from .qinfang import plaque
from . import xiaoxiang
from .paifang import dish

def tablet(c, s, at, w, h, back=False, ink=(.030, .034, .032)):
    """石匾: letters cut in a pale slab let into the masonry."""
    b = Builder('石匾'); e = 1 if back else -1; b.box(at, (w, .10, h), mats.stone('marble'), bevel=.012, tint=.8); [b.box((at[0], at[1] + e * .02, at[2] + q * (h / 2 + .035)), (w + .16, .13, .07), mats.stone('grey'), bevel=.012) for q in (-1, 1)]; [b.box((at[0] + q * (w / 2 + .035), at[1] + e * .02, at[2]), (.07, .13, h), mats.stone('grey'), bevel=.012) for q in (-1, 1)]; b.build(c)
    kit.text(c, s, (at[0], at[1] + e * .056, at[2]), h * .72, mats.plain('ink_%d' % (ink[0] * 1000), *ink, .6), (math.pi / 2, 0, math.pi if back else 0))
def drum(b, x, y, s=1.):
    """門墩: a small drum stone before the door post."""
    m = mats.stone('white'); b.box((x, y, .14), (.30 * s, .74 * s, .28), m, bevel=.02, tint=.6); b.box((x, y, .31), (.26 * s, .62 * s, .08), m, bevel=.02, tint=.5)
    for e in (-1, 1): dish(b, (x, y, .35 + .25 * s), V(e, 0, 0), V(0, 0, 1), [(.25 * s, 0), (.25 * s, .08), (.235 * s, .105), (.19 * s, .105), (.175 * s, .085), (.16 * s, .10), (.09 * s, .112), (.05 * s, .135), (.001, .14)], m, 6)
def leaf(b, x, y0, y1, z0, z1, kind, side, studs=True):
    """A plank door standing open, along y."""
    m = mats.lacquer(kind); b.box((x, (y0 + y1) / 2, (z0 + z1) / 2), (.06, y1 - y0, z1 - z0), m, bevel=.008); g = mats.lacquer('gold')
    if studs: [b.lathe((x - side * (.03 + .022 * q), yy, zz), [(.022, -.010), (.024, 0), (.018, .012), (.001, .018)], g, 8) for q in (0,) for yy in np.linspace(y0 + .12, y1 - .12, 4) for zz in np.linspace(z0 + .25, z1 - .25, 6)]

def chuihua(c, y, rng, wall, w, h, text='怡紅院'):
    """垂花門 of three bays: beams in 金線蘇彩, hanging posts that end in lotus buds, green doors in a red frame."""
    b = Builder('垂花門'); st = mats.stone('white'); rd, gn, gd = (mats.lacquer(k) for k in ('red', 'green', 'gold')); F = .30; top = F + 3.35; X = (-3.75, -1.62, 1.62, 3.75); yf = y - 1.0
    b.box((0, y, F / 2 - .1), (8.3, 2.3, F + .2), st, bevel=.02); b.box((0, y, F - .01), (8.0, 2.0, .05), mats.paving()); [arch.stairs(b, -1.5, 1.5, y + s * (1.15 + .32 * 2), .32, 0, F - .02, 2, st, -s, .26) for s in (-1, 1)]
    for x in X: b.box((x, y, (F + top) / 2), (.24, .24, top - F), gn, bevel=.02); b.box((x, y, F + .07), (.36, .36, .14), st, bevel=.02); [b.beam((x, y - 1.12, z), (x, y + 1.12, z), .13, .20, rd, bevel=.012) for z in (top - .12, top - .80)]
    for s in (-1, 1):   # hanging posts before and behind, with their beams
        q = y + s * 1.0
        for x in X:
            b.box((x, q, top - .44), (.17, .17, 1.06), rd, bevel=.015); [b.box((x, q, z), (.185, .185, .05), gd) for z in (top - .10, top - .72)]
            b.lathe((x, q, top - 1.36), [(.004, 0), (.05, .03), (.085, .09), (.10, .17), (.085, .24), (.06, .28), (.10, .31), (.115, .35), (.09, .39)], mats.lacquer('gold'), 12); [b.lathe((x + .062 * math.cos(a), q + .062 * math.sin(a), top - 1.31), [(.004, 0), (.030, .05), (.036, .11), (.020, .20)], gn if i % 2 else rd, 6) for i, a in enumerate(np.linspace(0, 2 * math.pi, 9)[:-1])]
        for a, d in zip(X[:-1], X[1:]):
            arch.painted(b, (a + .08, q, top - .16), (d - .08, q, top - .16), .15, .30); arch.painted(b, (a + .08, q, top - .72), (d - .08, q, top - .72), .13, .22); n = max(3, round((d - a) / .42)); L = (d - a - .2) / n
            for i in range(n): u = a + .1 + L * (i + .5); b.box((u, q, top - .46), (L - .03, .035, .25), gn if i % 2 else mats.lacquer('red'), bevel=.004); kit.scrollwork(b, u - L * .38, u + L * .38, q + s * .022, top - .54, .16, gd)
            for e, k in ((a + .08, 1), (d - .08, -1)): [b.beam((e, q, top - .86 - .07 * j), (e + k * (.46 - .13 * j), q, top - .86 - .07 * j), .05, .065, gn if j % 2 else gd, bevel=.01) for j in range(3)]
    z1 = F + 2.62   # the door bay, wide open; windows over a brick dado on either side
    for s in (-1, 1):
        b.box((s * 1.42, y, F + 1.33), (.14, .20, 2.66), rd, bevel=.01); b.box((s * 1.34, y - .11, F + 1.33), (.025, .02, 2.6), gd); leaf(b, s * 1.28, y + .08, y + 1.02, F + .06, z1 - .04, 'green', s); drum(b, s * 1.42, y - .52 + 0, .9) if False else None
        b.box((s * 2.68, y, F + .5), (1.9, .30, 1.0), mats.brick()); b.box((s * 2.68, y, F + 1.03), (1.96, .36, .07), st, bevel=.012); kit.pane(b, (s * 2.68 - .84, y), (s * 2.68 + .84, y), F + 1.18, z1 - .06, 'green', 'step', .20); [b.box((s * 2.68, y, z), (1.86, .13, .09), rd) for z in (F + 1.12, z1 - .02)]; [b.box((s * 2.68 + e * .89, y, F + 1.87), (.09, .13, 1.55), rd) for e in (-1, 1)]
    b.box((0, y, z1 + .05), (3.0, .20, .16), rd, bevel=.01); b.box((0, y, F + .06), (2.7, .12, .10), rd, bevel=.01); b.box((0, y, z1 + .43), (7.4, .06, .62), gn); [b.lathe((x, y - .10, z1 + .05), [(.001, 0)], gd, 6) if False else dish(b, (x, y - .10, z1 + .05), V(0, -1, 0), V(0, 0, 1), [(.075, 0), (.075, .06), (.055, .08), (.03, .10), (.001, .105)], gd, 6) for x in (-.9, -.3, .3, .9)]   # 門簪
    b.box((0, y, top + .06), (8.0, 2.3, .06), mats.lacquer('red')); b.build(c); arch.flush_painted(b, c); d = Builder('門墩'); [drum(d, s * 1.62, y - .58 - 1.0 + .2, 1.) for s in (-1, 1)]; o = d.build(c); o.location.z = F - .02
    r = Builder('垂花門頂'); roof.gable(r, 8.7, 3.9, 1.25, 0, rng, True, bargeboard='red'); r.build(c, (0, y, top + .10)); plaque(c, text, (0, yf - .16, top - .34), 0, 2.1, .66); [kit.lantern(c, (s * 2.68, yf + .02, top - .86), .95) for s in (-1, 1)]
    q = Builder('前垣'); wall(q, (-w, y), (-3.95, y), h, rng); wall(q, (3.95, y), (w, y), h, rng); q.build(c)

def moon(c, y, rng, wall, w, h, text='秋爽齋'):
    """圓洞門: a round opening framed in ground brick, the wall rising over it in an arc; leaves of green edged with red."""
    b = Builder('圓洞門'); R, zc, t, B = 1.42, 1.52, .22, 3.0; th = np.linspace(0, 2 * math.pi, 97); C, S = np.cos(th), np.sin(th); topz = lambda x: np.where(np.abs(x) < 2.05, h + .12 + 1.0 * (np.cos(np.clip(np.abs(x) / 2.05, 0, 1) * math.pi) + 1) / 2 * 1.0, h + .12); O = []
    for a, s in zip(C, S):   # out from the ring to the edge of the panel
        k = R
        while abs(a * k) < B and -.05 < zc + s * k < float(topz(a * k)): k += .01
        O.append((np.clip(a * k, -B, B), max(zc + s * k, -.05)))
    O = np.array(O); I = np.stack([R * C, zc + R * S], 1); G = lambda P, d: np.column_stack([P[:, 0], np.full(len(P), y + d), P[:, 1]]); pl = mats.plaster(0.); mid = (I + O) / 2
    b.grid(np.stack([G(I, -t), G(mid, -t), G(O, -t)]), pl, .5, False, False); b.grid(np.stack([G(I, t), G(mid, t), G(O, t)]), pl, .5, False, True); b.grid(np.stack([G(O, -t), G(O, t)]), pl, .5, False, False); br, rd, gn = mats.stone('grey'), mats.lacquer('red'), mats.lacquer('green')
    for i in range(30):  # 磨磚門套
        a = np.linspace(i / 30, (i + 1) / 30, 5) * 2 * math.pi + .004; a[-1] -= .008
        for s in (-1, 1): q = np.stack([np.column_stack([r * np.cos(a), np.full(5, y + s * d), zc + r * np.sin(a)]) for r, d in ((R - .02, t - .02), (R - .02, t + .05), (R + .27, t + .05), (R + .27, t - .01))]); b.grid(q, br, rng.uniform(.3, .8), False, s > 0)
    ring = lambda r0, r1, d0, d1, m: [b.grid(np.stack([np.column_stack([r * C, np.full(97, y + d), zc + r * S]) for r, d in ((r1, d0), (r0, d0), (r0, d1), (r1, d1))]), m, .5, False)]
    ring(R - .02, R + .01, -t - .03, t + .03, br); ring(R - .12, R - .01, -.09, .09, rd)
    for s in (-1, 1):  # the leaves, drawn aside
        zz = np.linspace(-1, 1, 25) * math.sqrt((R - .10) ** 2 - .80 ** 2); xx = np.sqrt((R - .10) ** 2 - zz ** 2); e = [np.stack([np.column_stack([s * np.full(25, .80), np.full(25, y + d), zc + zz]), np.column_stack([s * xx, np.full(25, y + d), zc + zz])]) for d in (-.03, .03)]; b.grid(e[0], gn, .5, False, s < 0); b.grid(e[1], gn, .5, False, s > 0); b.box((s * .80, y, zc), (.05, .08, 2 * math.sqrt((R - .10) ** 2 - .64)), rd, bevel=.008)
        k = .19; cx = s * 1.06; [b.add([(cx - k, y + d, zc + .05), (cx, y + d, zc + .05 - k), (cx + k, y + d, zc + .05), (cx, y + d, zc + .05 + k)], [[0, 1, 2, 3][::q]], mats.dye(), mats.tone('crimson')) for d, q in ((-.034, 1),)]
    for s in (-1, 1): b.box((s * (B + 1.46) / 2, y, .12), (B - 1.46, .50, .5), br, bevel=.02)   # footing, in line with the wall's
    b.box((0, y, .06), (2.5, .80, .16), br, bevel=.02); b.box((0, y, .10), (1.9, .52, .22), mats.stone('white'), bevel=.02); [b.box((0, y + s * .62, .0), (2.9, .5, .14), br, bevel=.02) for s in (-1, 1)]
    x = np.linspace(-B, B, 61); z = topz(x); P = np.column_stack([x, np.full(61, y), z])   # coping that follows the arc
    for i in range(60): b.beam(P[i], P[i + 1] + (P[i + 1] - P[i]) * .02, .66, .07, br, bevel=.01, tint=.4); b.beam(P[i] + V(0, 0, .07), P[i + 1] + V(0, 0, .07), .50, .07, mats.tile(), tint=.5)
    [b.tube([p + V(0, -.36, .06), p + V(0, -.12, .15), p + V(0, .12, .15), p + V(0, .36, .06)], .055, mats.tile(), 8, rng.uniform(.3, .7)) for p in P[::2]]; b.tube(P + V(0, 0, .19), .075, mats.tile(), 8); b.build(c)
    for s, k in ((-1, '和'), (1, '仁')): kit.text(c, k, (s * 1.06, y - .038, zc + .05), .20, mats.plain('ink_30', .030, .034, .032, .6), (math.pi / 2, 0, 0))
    tablet(c, text, (0, y - t - .01, zc + R + .27 + .30), 1.35, .42); q = Builder('前垣'); wall(q, (-w, y), (-B + .02, y), h, rng); wall(q, (B - .02, y), (w, y), h, rng); q.build(c)

def brick(c, y, rng, wall, w, h, text='蘅蕪苑', back=None, door='green', wide=2.0):
    """磨磚門樓: all in ground grey brick, 「一色水磨磚牆，清瓦花堵」; the ornament is only cut, never painted."""
    b = Builder('磨磚門樓'); g, br, st = mats.stone('grey'), mats.brick(), mats.stone('white'); o = wide / 2; P = .78; z1 = 2.75
    for s in (-1, 1):
        x = s * (o + P / 2); b.box((x, y, 1.62), (P, .92, 3.3), br); b.box((x, y, .32), (P + .10, 1.02, .74), g, bevel=.02, tint=.5); b.box((x, y, 3.30), (P + .08, 1.0, .10), g, bevel=.015); b.box((s * (o - .05), y, 1.45), (.12, .22, 2.7), mats.lacquer(door), bevel=.01); leaf(b, s * (o - .15), y + .10, y + .10 + o * .92, .22, z1 - .05, door, s); drum(b, s * (o - .02) + s * .10, y - .72, .95)
    W = wide + 2 * P; b.box((0, y, z1 + .12), (wide, .30, .24), mats.lacquer(door), bevel=.01); b.box((0, y, z1 + .72), (W, .80, .98), br)
    for s in (-1, 1): b.box((0, y + s * .42, z1 + .28), (W + .10, .10, .09), g, bevel=.012); b.box((0, y + s * .42, z1 + 1.17), (W + .10, .10, .09), g, bevel=.012); [kit.scrollwork(b, *sorted((q * .82, q * (W / 2 - .12))), y + s * .43, z1 + .62, .26, g) for q in (-1, 1)] if s < 0 else None
    for k in range(4): b.box((0, y, z1 + 1.26 + .075 * k), (W + .14 + .16 * k, .96 + .17 * k, .072), g, bevel=.01, tint=.35 + .12 * (k % 2))   # corbelled cornice
    for x in np.arange(-W / 2, W / 2 + .1, .24): [b.box((x, y + s * .66, z1 + 1.42), (.09, .16, .09), g, tint=.7) for s in (-1, 1)]
    b.box((0, y, .05), (wide, 1.5, .18), st, bevel=.02); b.box((0, y, .17), (wide - .1, .12, .12), mats.lacquer(door)); [b.box((0, y + s * 1.0, -.02), (wide + .7, .6, .14), st, bevel=.02) for s in (-1, 1)]; b.build(c); r = Builder('門樓頂'); roof.gable(r, W + .9, 2.5, .95, 0, rng, False, bargeboard='dark'); r.build(c, (0, y, z1 + 1.56))
    tablet(c, text, (0, y - .43, z1 + .73), 1.45, .50); back and tablet(c, back, (0, y + .43, z1 + .73), 1.1, .50, True); q = Builder('前垣'); wall(q, (-w, y), (-W / 2 + .05, y), h, rng); wall(q, (W / 2 - .05, y), (w, y), h, rng); q.build(c)

def bamboo(c, y, rng, wall, w, h, text='瀟湘館'):
    """瀟湘館: a light gate of green posts jointed like bamboo, lattice under the eaves, a plain board with green letters."""
    b = Builder('竹門'); gn, st = mats.lacquer('green'), mats.stone('grey'); top = 3.25
    for x in (-1.35, 1.35):
        for q in (-.95, .95): z = np.linspace(.16, top, 60); r = .088 + .010 * np.exp(-((z % .52 - .26) / .025) ** 2); b.tube(np.column_stack([np.full(60, x), np.full(60, y + q), z]), r, gn, 14); b.lathe((x, y + q, .08), [(.17, 0), (.17, .05), (.13, .11), (.10, .14)], st, 14)
        b.box((x, y, 1.62), (.30, .56, 3.1), mats.plaster(0.)); b.box((x, y, .5), (.36, .62, .9), mats.brick()); [b.beam((x, y - .95, z), (x, y + .95, z), .09, .14, gn, bevel=.01) for z in (top - .08, top - .62)]
        s = np.sign(x); b.box((s * 1.14, y, 1.42), (.12, .16, 2.6), gn, bevel=.01); leaf(b, s * 1.03, y + .08, y + 1.02, .20, 2.66, 'green', s, False); [b.box((s * 1.0, y + .55, zz), (.02, .80, .05), mats.lacquer('dark')) for zz in (.7, 1.5, 2.3)]
    for s in (-1, 1): kit.frieze(b, (-1.35, y + s * .95), (1.35, y + s * .95), top, 'green', .30)
    b.box((0, y, 2.76), (2.5, .16, .16), gn, bevel=.01); kit.pane(b, (-1.1, y), (1.1, y), 2.86, top + .05, 'green', 'step', .16); b.box((0, y, .02), (3.3, 2.5, .20), st, bevel=.02); b.box((0, y, .17), (2.1, .10, .10), gn); b.build(c); arch.flush_painted(b, c)
    r = Builder('竹門頂'); roof.gable(r, 4.3, 3.5, 1.15, 0, rng, True, bargeboard='dark'); r.build(c, (0, y, top + .02)); q = Builder('木匾'); q.box((0, y - 1.06, top - .28), (1.55, .05, .50), mats.lacquer('dark'), bevel=.01, rot=None); q.build(c); kit.text(c, text, (0, y - 1.092, top - .28), .36, mats.plain('ink_green', .13, .42, .22, .5), (math.pi / 2, 0, 0))
    q = Builder('前垣'); wall(q, (-w, y), (-1.45, y), h, rng); wall(q, (1.45, y), (w, y), h, rng); q.build(c)

def shanmen(c, y, rng, wall, w, h, text='櫳翠庵'):
    """山門 of the nunnery: brick below, plaster above, a hipped roof on brackets."""
    b = Builder('山門'); st, dk = mats.stone('grey'), mats.lacquer('dark'); F = .16; top = F + 3.3; b.box((0, y, F / 2 - .05), (6.0, 3.9, F + .1), st, bevel=.02); [b.box((0, y + s * 2.15, -.02), (3.2, .5, .16), st, bevel=.02) for s in (-1, 1)]
    for s in (-1, 1): b.box((s * 2.0, y, F + 1.65), (1.5, 2.8, 3.3), mats.plaster(F)); b.box((s * 2.0, y, F + .45), (1.58, 2.88, .9), mats.brick()); b.box((s * 1.18, y - 1.2, (F + top) / 2), (.20, .20, top - F), mats.lacquer('red'), bevel=.015); leaf(b, s * 1.12, y - 1.05, y - .02, F + .05, F + 2.55, 'red', s); drum(b, s * 1.35, y - 1.75, .95)
    b.beam((-1.2, y - 1.2, F + 2.66), (1.2, y - 1.2, F + 2.66), .18, .22, mats.lacquer('red')); b.box((0, y - 1.2, F + .05), (2.2, .12, .10), dk)
    for s in (-1, 1): kit.frieze(b, (-2.7, y + s * 1.45), (2.7, y + s * 1.45), top, 'green', .22); [arch.dougong(b, (-2.6 + 5.2 * k / 7, y + s * 1.45, top + .02), (0, s), 1, .9) for k in range(8)]; b.beam((-2.8, y + s * 1.45, top), (2.8, y + s * 1.45, top), .2, .12, mats.lacquer('red'))
    b.build(c); arch.flush_painted(b, c); r = Builder('山門頂'); roof.hipgable(r, 7.8, 5.4, 1.9, 0, rng, .5, .34, 3); r.build(c, (0, y, top + .28)); plaque(c, text, (0, y - 1.70, top - .32), 0, 1.9, .58); kit.lantern(c, (0, y - .3, top - .1), 1.)
    q = Builder('前垣'); wall(q, (-w, y), (-2.7, y), h, rng); wall(q, (2.7, y), (w, y), h, rng); q.build(c)

def passage(c, rng, z=0.):
    """暖香塢 is reached by an alley: 「穿入一條夾道，東西兩邊皆有過街門，門樓上里外皆嵌著石頭匾」, 穿雲 cut on the outer side and 度月 on the inner. The road comes in from the east here, so that is the gate that stands over it."""
    import bpy
    from mathutils import Matrix
    q = bpy.data.collections.new('_過街門'); brick(q, 0, rng, xiaoxiang.wall, 3.12, 2.6, '穿雲', '度月', 'red', 2.4); M = Matrix.Translation((10., -14.0, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')
    for o in list(q.objects): o.matrix_basis = (M @ o.matrix_basis) if not o.parent else o.matrix_basis; c.objects.link(o)
    w = Builder('夾道牆'); xiaoxiang.wall(w, (10., -16.9), (-3.0, -16.9), 2.6, rng); w.box((3.5, -16.9, -.40), (13.2, .46, .9), mats.stone('grey')); w.build(c, (0, 0, z))
