"""沁芳亭·沁芳桥。第十七回：「白石為欄，環抱池沿，石橋三港，獸面銜吐。橋上有亭。」 Origin = bridge centre, water at z=0."""
import math
import numpy as np
from ..lib.core import Builder, V, collection
from ..lib import mats, arch, roof

DECK, SPAN, HALF = 1.95, 11.2, 2.5      # deck height, half length of the bridge, half width of the side spans
PLAT = 4.3                              # half size of the widened centre carrying the pavilion

def plaque(coll, text, loc, rotz, w=1.9, h=.72):
    import bpy, glob
    b = Builder('匾_' + text); b.box((0, 0, 0), (w, .07, h), mats.plain('plaque', .006, .012, .022, .3), bevel=.01)
    for s in (-1, 1): b.beam((-w / 2 - .05, -.02, s * h / 2), (w / 2 + .05, -.02, s * h / 2), .12, .10, mats.lacquer('gold'), bevel=.025); b.beam((s * w / 2, -.02, -h / 2), (s * w / 2, -.02, h / 2), .12, .10, mats.lacquer('gold'), up=(1, 0, 0), bevel=.025)
    import mathutils
    o = b.build(coll, loc, rotz); o.rotation_euler[0] = -.20; c = bpy.data.curves.new('字_' + text, 'FONT'); f = glob.glob('/System/Library/AssetsV2/com_apple_MobileAsset_Font8/*/AssetData/Libian.ttc'); c.body = text[::-1]
    if f: c.font = bpy.data.fonts.load(f[0], check_existing=True)
    c.size = h * .78; c.extrude = .012; c.bevel_depth = .003; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.space_character = 1.15; t = bpy.data.objects.new(c.name, c); t.data.materials.append(mats.lacquer('gold')); t.parent = o; t.location = (0, -.05, 0); t.rotation_euler = (math.pi / 2, 0, 0); coll.objects.link(t)

def pavilion(coll, z, rng):
    b = Builder('沁芳亭'); a, c, H = 3.25, 1.35, 3.55; P = [-a, -c, c, a]; top = z + H
    posts = [(x, y) for x in P for y in P if abs(x) == a or abs(y) == a]
    for x, y in posts: arch.column(b, x, y, z, top, .165 if abs(x) == abs(y) else .15)
    sides = [((s, -a), (s, a)) for s in (-a, a)] + [((-a, s), (a, s)) for s in (-a, a)]
    for p, q in sides:
        p, q = V(*p), V(*q); u = (q - p) / (2 * a); out = V(*(p + q) / 2) / a; at = lambda t, h, o=0: V(*(p + u * t + out * o), h); B = [0, a - c, a + c, 2 * a]
        for i in range(3):
            arch.painted(b, at(B[i], top - .20), at(B[i + 1], top - .20), .20, .36); arch.lattice(b, p + u * (B[i] + .14), p + u * (B[i + 1] - .14), top - .80, top - .42)
            for e, s in ((B[i] + .15, 1), (B[i + 1] - .15, -1)):  # openwork spandrel brackets
                for k in range(4): b.beam(at(e, top - .80 - k * .11), at(e + s * (.52 - k * .13), top - .80 - k * .11), .05, .05, mats.lacquer('green'))
                b.beam(at(e, top - 1.2), at(e + s * .52, top - .80), .05, .05, mats.lacquer('gold'))
            entry = abs(out[1]) > .5 and i == 1
            if not entry:  # 欄杆榻板: seat board, lattice below, curved back rail leaning out
                arch.lattice(b, p + u * (B[i] + .16), p + u * (B[i + 1] - .16), z + .06, z + .42, 'red', .18); b.beam(at(B[i] + .1, z + .465, .02), at(B[i + 1] - .1, z + .465, .02), .46, .07, mats.lacquer('red'), bevel=.012)
                n = int((B[i + 1] - B[i] - .3) / .125)
                for k in range(n + 1): t = B[i] + .15 + (B[i + 1] - B[i] - .3) * k / n; b.tube([at(t, z + .50, .18), at(t, z + .66, .25), at(t, z + .82, .28), at(t, z + .96, .36)], .017, mats.lacquer('red'), 6)
                b.beam(at(B[i] + .08, z + .97, .37), at(B[i + 1] - .08, z + .97, .37), .075, .06, mats.lacquer('red'), bevel=.015)
        b.beam(at(-.15, top + .03), at(2 * a + .15, top + .03), .30, .10, mats.lacquer('red'))
        n = 8
        for k in range(1, n): arch.dougong(b, at(2 * a * k / n, top + .08), out, 2, .92)
    for sx in (-1, 1):
        for sy in (-1, 1):
            arch.dougong(b, (sx * a, sy * a, top + .08), (sx, sy), 2, 1.15)
    b.box((0, 0, top + .30), (2 * a, 2 * a, .06), mats.lacquer('dark'))
    roof.pyramid(b, 4.75, 3.05, top + .26, rng, beasts=5); b.build(coll); arch.flush_painted(b, coll)
    plaque(coll, '沁芳', (0, -a - .42, top - .02), 0); plaque(coll, '沁芳', (0, a + .42, top - .02), math.pi)

def bridge(coll, rng):
    b = Builder('沁芳桥'); M = mats.ashlar(); w = mats.stone('white')
    arch.archbody(b, PLAT, -PLAT, PLAT, DECK, [(0, 2.75, 1.75)], M)
    for s in (-1, 1): arch.archbody(b, HALF, min(s * PLAT, s * SPAN), max(s * PLAT, s * SPAN), DECK, [(s * 7.7, 2.05, 1.45)], M)
    b.box((0, 0, DECK + .01), (2 * PLAT - .1, 2 * PLAT - .1, .06), mats.paving()); 
    for s in (-1, 1):
        b.box((0, s * (PLAT + SPAN) / 2, DECK + .01), (2 * HALF - .1, SPAN - PLAT, .06), mats.paving())
        for sx in (-1, 1):  # string course and drip moulding, cutwaters at the piers
            b.beam((sx * (HALF + .05), s * (PLAT + .1), DECK - .02), (sx * (HALF + .05), s * SPAN, DECK - .02), .26, .17, w, bevel=.025); b.beam((sx * (PLAT + .05), -PLAT - .15, DECK - .02), (sx * (PLAT + .05), PLAT + .15, DECK - .02), .26, .17, w, bevel=.025); b.beam((sx * (HALF - .1), s * (PLAT + .05), DECK - .02), (sx * (PLAT + .15), s * (PLAT + .05), DECK - .02), .26, .17, w, bevel=.025)
            for k in range(5): a = math.pi / 4; q = 1.22 - .05 * k; b.box((sx * (PLAT - .05), s * 3.62, -1.0 + k * .33), (q, q, .32), w, np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]), rng.uniform(0, 1), .02)
        for k, (hw, z0) in enumerate(((3.98, .0), (3.80, .15))): b.box((0, 0, DECK + z0 + .11), (2 * hw, 2 * hw, .15), w, tint=.6, bevel=.012)
        x = HALF - .12; q = PLAT - .12; D = DECK + .03
        for sx in (-1, 1):
            arch.balustrade(b, [(sx * x, s * (SPAN + 3.6), .72), (sx * x, s * SPAN, D), (sx * x, s * q, D), (sx * q, s * q, D)], rng=rng)
        arch.stairs(b, -HALF + .25, HALF - .25, s * (SPAN + 3.5), .35, .70, DECK, 9 if False else 10, w, -s, .0)
        b.box((0, s * (SPAN + 1.7), -.2), (2 * HALF - .05, 3.5, 1.7), M)
    b.box((0, 0, DECK + .335), (6.7, 6.7, .03), mats.paving())  # 方砖墁地, framed by the white kerb
    for sx in (-1, 1): arch.balustrade(b, [(sx * (PLAT - .12), -PLAT + .12, DECK + .03), (sx * (PLAT - .12), PLAT - .12, DECK + .03)], rng=rng)
    b.build(coll)

def build(coll, rng):
    c = collection('沁芳亭桥', coll); bridge(c, rng); pavilion(c, DECK + .24, rng); return c
