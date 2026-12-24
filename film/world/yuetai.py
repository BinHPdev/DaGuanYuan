"""月台: the open terraces before 嘉蔭堂 and 凸碧山莊, laid for the Mid-Autumn night of chapters 75 and 76."""
import math
import numpy as np
from ..lib.core import Builder, V
from ..lib import mats, arch
from . import shinei as s

def deck(b, x0, x1, y0, y1, z, gap, rng, steps, deep=.6):
    """A stone platform with 欄板 on three sides and steps in front. gap: (middle, half width) of the way up."""
    w, g = mats.stone('white'), mats.stone('grey'); b.box(((x0 + x1) / 2, (y0 + y1) / 2, (z - deep) / 2 - .06), (x1 - x0 - .12, y1 - y0 - .06, z + deep - .12), mats.ashlar()); b.box(((x0 + x1) / 2, (y0 + y1) / 2 + .1, z - .03), (x1 - x0 - .5, y1 - y0 - .3, .06), mats.paving())
    for a, c in (((x0, y1), (x0, y0)), ((x0, y0), (x1, y0)), ((x1, y0), (x1, y1))):
        a, c = V(*a, z - .07), V(*c, z - .07); n = max(1, round(np.linalg.norm(c - a) / 1.3)); d = (c - a) / n; [b.beam(a + d * i + d * .004, a + d * (i + 1) - d * .004, .44, .14, w, tint=rng.uniform(.3, .8), bevel=.014) for i in range(n)]
    e = .02; m, h = gap; arch.balustrade(b, [(m - h, y0 + e, z), (x0 + e, y0 + e, z), (x0 + e, y1 - .1, z)], rng=rng); arch.balustrade(b, [(m + h, y0 + e, z), (x1 - e, y0 + e, z), (x1 - e, y1 - .1, z)], rng=rng); arch.stairs(b, m - h + .1, m + h - .1, y0 - .22 - .33 * steps, .33, 0, z - .02, steps, w, 1, .26)

def douxiang(p):
    """斗香: sticks of incense bound in tiers, wide at the foot, a tall one lit in the middle."""
    d = mats.dye(); p.lathe((0, 0, 0), [(.23, 0), (.25, .03), (.25, .07), (.20, .09)], mats.bronze(), 24); z = .08
    for R, h, n, col in ((.19, .26, 30, 'tan'), (.145, .24, 24, 'amber'), (.10, .22, 18, 'tan')):
        [p.tube([(R * .96 * math.cos(a), R * .96 * math.sin(a), z), (R * math.cos(a), R * math.sin(a), z + h)], .011, d, 5, s.T(col), False) for a in np.arange(n) * 6.283 / n]; p.lathe((0, 0, z), [(R * .92, 0), (R * .92, h - .01), (.001, h - .008)], d, 20, s.T('brown')); [p.tube([((R + .012) * math.cos(a), (R + .012) * math.sin(a), z + h * k) for a in np.linspace(0, 6.283, 25)], .009, d, 5, s.T(c), False) for k, c in ((.25, 'crimson'), (.75, 'gold'))]; z += h - .01
    p.tube([(0, 0, z), (0, 0, z + .34)], .013, d, 6, s.T('brown')); p.lathe((0, 0, z + .335), [(.013, 0), (.015, .01), (.001, .022)], mats.glow(1., .30, .08, 3.), 8)

def jiayin(c, rng):
    """「嘉蔭堂前月台上，焚著斗香，秉著風燭，陳獻著瓜餅及各色果品」."""
    b = Builder('月台'); z = .52; deck(b, -5.4, 5.4, -6.3, -3.74, z, (0, 1.5), rng, 3); p = s.On(b, (0, -5.05, z)); s.table(p, 1.5, .62, .86); douxiang(s.On(p, (0, 0, .86))); [s.feast(s.On(p, (q * .52, 0, .862)), rng, .36) for q in (-1, 1)]
    for q in (-1, 1): s.candle(s.On(b, (q * 1.25, -5.05, z)), 1.35); o = s.On(b, (q * 3.6, -5.0, z)); s.roundtable(o, .55); s.feast(s.On(o, (0, 0, .826)), rng, .5); [s.stool(s.On(b, (q * 3.6 + .92 * math.cos(a), -5.0 + .92 * math.sin(a), z)), 'azure') for a in (.5, 2.64, 3.9, 5.5)]
    b.build(c)
def tubi(c, rng):
    """「于廳前平台上列下桌椅，又用一架大圍屏隔作兩間。凡桌椅形式皆是圓的，特取團圓之意」."""
    b = Builder('月台'); z = .52; deck(b, -6.4, 6.4, -7.0, -3.74, z, (-1.27, 1.35), rng, 3, 2.6)
    for x, R, n in ((3.6, .92, 9), (-4.6, .72, 6)): p = s.On(b, (x, -5.35, z)); s.roundtable(p, R); s.feast(s.On(p, (0, 0, .826)), rng, R); [s.stool(s.On(b, (x + (R + .30) * math.cos(a), -5.35 + (R + .30) * math.sin(a), z)), 'azure') for a in np.arange(n) * 6.283 / n + .3]
    s.screen(s.On(b, (1.45, -5.45, z), math.pi / 2), 0, 0, 0, 4, .60, 2.0, rng, lambda w, h, i: s.landscape(w, h, 40 + i, False), 'paper', .14); [s.candle(s.On(b, (x, -4.15, z)), 1.4) for x in (5.7, 2.1, -5.9)]; b.build(c)
