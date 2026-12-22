"""翠嶂。第十七回：「白石峻嶒，或如鬼怪，或如猛獸，縱橫拱立，上面苔蘚成斑，藤蘿掩映，其中微露羊腸小徑」，「山上有鏡面白石一塊」。
The gate is on -y; the path climbs through a cleft that closes overhead into a cave."""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, collection, unit
from ..lib import mats, plants, kit
from .xiaoxiang import pebbles
def path_x(y): return .9 + 1.7 * np.sin((y + 1.5) * .24)
def ground(x, y): return .05 * np.sin(x * .8) * np.sin(y * .7) + .14 * (1 - np.exp(-np.maximum(np.abs(x - path_x(y)) - .45, 0) * 1.4)) + .028 * np.maximum(y + 6, 0)

def screen(c, rng, span=25):
    """Peaks of stacked, mostly upright scanned rocks; low pieces keep clear of the path, high ones bridge it."""
    R = plants.pale_rocks(plants.scan('rock_moss_set_01') + plants.scan('rock_moss_set_02')); dim = [max(o.dimensions) for o in R]; H = lambda x: 5.0 + 2.3 * math.sin(x * .42 + .9) + 1.6 * math.sin(x * .93 + 2.2) + (1.5 if abs(x - 3.4) < 1.8 else 0); n = 0
    for x0 in np.arange(-span, span + .1, 1.75):
        for yb in (0, 3.0):
            px, py, h = x0 + rng.normal(0, .35), yb + rng.normal(0, .6) + .012 * x0 * x0 * -.6, max(2.4, H(x0) * (1 if yb == 0 else 1.12) * rng.uniform(.8, 1.12)); z = -.1
            while z < h:
                f = z / h; w = 1.5 * (1 - f) ** .65
                for _ in range(3 if f < .4 else 2):
                    i = int(rng.integers(len(R))); s = rng.uniform(2.7, 4.0) * (1 - .30 * f) / dim[i]; a = rng.uniform(0, 6.283); cx, cy, cz = px + w * math.cos(a) * .8, py + w * math.sin(a) * .8, z + .55 - .35 * f; r = s * dim[i] * .5
                    if abs(cx - path_x(cy)) < .72 + r * .80 and cz - r * .8 < 2.35: continue
                    up = rng.uniform() < (.6 if f < .6 else .95); plants.rock_at(c, R[i], (cx, cy, cz), ((math.pi / 2 if up else 0) + rng.normal(0, .28), rng.normal(0, .28), rng.uniform(0, 6.283)), s); n += 1
                z += rng.uniform(.7, 1.0) * (1 - .25 * f)
    for y in (.2, 1.6, 3.0): i = int(rng.integers(len(R))); plants.rock_at(c, R[i], (path_x(y), y, 3.45), (rng.normal(0, .2), rng.normal(0, .2), rng.uniform(0, 6.28)), 2.9 / dim[i])  # capstones closing the cave
    return n

def cast(rng, n, o, d):
    dg = bpy.context.evaluated_depsgraph_get(); s = bpy.context.scene; out = []
    for i in range(n):
        ok, p, nn, _, _, _ = s.ray_cast(dg, o[i], d[i])
        if ok: out.append((*p, *nn))
    return np.array(out)

def dress(c, rng, span=25, rays=230000):
    """藤蘿: leaves laid on the real rock surface by ray casting, plus trailing strands and ferns on ledges."""
    bpy.context.view_layer.update(); x, z = rng.uniform(-span, span, rays), rng.uniform(.4, 9.5, rays); m = np.sin(x * .75 + 1.1 * np.sin(z * .6)) * .6 + np.sin(z * .9 + x * .33 + 2) * .45 + rng.normal(0, .13, rays); keep = m > .34; x, z = x[keep], z[keep]; n = len(x); o = np.stack([x, np.full(n, -9.), z], 1); d = unit(np.stack([rng.normal(0, .25, n), np.ones(n), rng.normal(-.12, .2, n)], 1)); h = cast(rng, n, o.tolist(), d.tolist()); h = h[(h[:, 2] > .35) & (h[:, 1] < 8.5)]; p, nn = h[:, :3], unit(h[:, 3:]); nn = np.where((nn[:, 1:2] > 0) & (np.abs(nn[:, 2:]) < .5), -nn, nn); k = len(p)
    b = Builder('藤蘿'); q = p + nn * rng.uniform(.015, .10, k)[:, None]; dd = V(0, 0, -.8) + rng.normal(0, .6, (k, 3)); dd = dd - nn * (dd * nn).sum(1)[:, None] * .8 + nn * .15; v, f = plants._leaves(q, dd, nn, rng.uniform(.08, .15, k), rng.uniform(.07, .115, k), rng, .12, .35); b.add(v, f, mats.ivy(), np.repeat(rng.uniform(0, 1, k), 8), True)
    for i in rng.choice(k, 420, False):  # trailing strands
        if p[i, 2] < 2.2 or abs(p[i, 0] - path_x(p[i, 1])) > 7 and rng.uniform() < .4: continue
        L = min(rng.uniform(.6, 2.2), p[i, 2] - 1.0); u = np.linspace(0, 1, 12); s = p[i] + nn[i] * (.12 + .10 * u[:, None]) - V(0, 0, 1) * (L * u)[:, None] + np.stack([.05 * np.sin(u * 5 + i), .03 * np.cos(u * 4), 0 * u], 1); b.tube(s, .006, mats.lacquer('raw'), 4, .5, False); m = int(L * 34); t = rng.uniform(0, 11, m).astype(int); a = rng.uniform(0, 6.283, m); v, f = plants._leaves(s[t] + rng.normal(0, .012, (m, 3)), np.stack([np.cos(a), np.sin(a), rng.uniform(-1.1, -.2, m)], 1), rng.normal(0, .4, (m, 3)) + V(0, -.4, .8), rng.uniform(.06, .11, m), rng.uniform(.045, .075, m), rng, .12, .4); b.add(v, f, mats.ivy(), np.repeat(rng.uniform(.2, 1, m), 8), True)
    b.build(c); n = 900; o = np.stack([rng.uniform(-span, span, n), rng.uniform(-3, 5, n), np.full(n, 14.)], 1); h = cast(rng, n, o.tolist(), [[0, 0, -1]] * n); F = plants.scan('fern_02') + plants.scan('grass_medium_02') + plants.scan('shrub_03')
    for r in h[(h[:, 2] > .8) & (h[:, 5] > .55)]: plants.put(c, F[rng.integers(len(F))], (r[0], r[1], r[2] - .02), rng.uniform(0, 6.28), rng.uniform(.5, 1.1))

def mirror_stone(c, x, z):
    # search the rock face around (x, z) for the flattest patch, so the slab sits in it unobstructed
    dg = bpy.context.evaluated_depsgraph_get(); best = None
    for dx in np.arange(-3.4, 2.6, .3):
        for dz in np.arange(-.5, 1.9, .25):
            ys = [r[1].y if r[0] else 9. for r in (bpy.context.scene.ray_cast(dg, (x + dx + u, -12, z + dz + w), (0, 1, 0)) for u in (-1.1, -.6, 0, .6, 1.1) for w in (-.4, 0, .4))]; k = (np.percentile(ys, 80) - min(ys)) + .10 * abs(dx + .6) + .1 * abs(dz)
            if best is None or k < best[0]: best = (k, x + dx, z + dz, min(ys) - .34)
    _, x, z, y = best; print('鏡面白石', [round(float(v), 2) for v in best])
    b = Builder('鏡面白石'); rng = np.random.default_rng(2); a = np.linspace(0, 2 * math.pi, 41)[:-1]; r = 1 + .06 * np.sin(3 * a + 1) + .04 * np.sin(5 * a) + rng.normal(0, .012, 40); sx, sz = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .7 * 1.22 * r, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .75 * .50 * r; R = np.stack([np.stack([sx * k, np.full(40, d), sz * k], 1) for k, d in ((1.12, .9), (1.10, .10), (1.0, .0))]); R = np.concatenate([R, R[:, :1]], 1); b.grid(R, mats.stone('grey'), .9, False, True); b.add(R[-1][:-1], [list(range(40))], mats.stone('white'), .1); o = b.build(c, (x, y, z)); o.rotation_euler = (-.06, 0, 0); kit.text(c, '曲徑通幽處', (x, y - .012, z), .37, mats.plain('cinnabar', .20, .018, .012, .7), (math.pi / 2 - .06, 0, 0)); return y

def build(coll, rng, eye=(0, -17, 1.6), near=True):
    c = collection('翠嶂', coll); g = Builder('地'); X, Y = np.meshgrid(np.linspace(-34, 34, 260), np.linspace(-22, 34, 240), indexing='ij'); g.grid(np.stack([X, Y, ground(X, Y)], -1), mats.moss_dark()); g.build(c); p = Builder('羊腸小徑'); pebbles(p, -20, 7, .46, rng, path_x, ground); p.build(c); screen(c, rng); dress(c, rng); mirror_stone(c, 2.9, 4.35)
    P = lambda x, y, dz=0: (x, y, float(ground(np.array(float(x)), np.array(float(y)))) + dz); R = plants.pale_rocks(plants.scan('rock_moss_set_01') + plants.scan('rock_moss_set_02')); T = plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0'); J = plants.scan('jacaranda_tree', 'jacaranda_tree_LOD0')
    for _ in range(46):
        x, y = rng.uniform(-16, 16), rng.uniform(-6.5, -2.4)
        if abs(x - path_x(y)) > 1.5: plants.put(c, R[rng.integers(len(R))], P(x, y, -.12), rng.uniform(0, 6.28), rng.uniform(.18, .52), rng.normal(0, .25, 2))
    gr = plants.scan('grass_medium_02'); fe = plants.scan('fern_02'); wd = plants.scan('weed_plant_02'); lit = [plants.litter('山落叶%d' % i, i + 70, 14, .5) for i in range(3)]
    for _ in range(13000):
        x, y = rng.uniform(-17, 17), rng.uniform(-18, -1.5); d = abs(x - path_x(y))
        if d < .62 or math.hypot(x - eye[0], y - eye[1]) < 1.1: continue
        r = rng.uniform(); S = fe if r < .16 else wd if r < .26 else lit if r < .30 else gr; plants.put(c, S[rng.integers(len(S))], P(x, y, -.01), rng.uniform(0, 6.28), rng.uniform(.5, 1.05))
    for _ in range(170):
        x, y = rng.uniform(-9, 11), rng.uniform(8.5, 26); S = plants.scan('shrub_02') + plants.scan('searsia_lucida', '_[a-e]_LOD0')
        if abs(x - path_x(y)) > .9 or y > 15: plants.put(c, S[rng.integers(len(S))], P(x, y, -.05), rng.uniform(0, 6.28), rng.uniform(.8, 1.6))
    for x, y, k, s in ((-7.5, 2, 0, 1.7), (7.8, 2.5, 1, 1.8), (-14, 1, 1, 2.0), (14.5, 1.5, 0, 2.0), (-20, 0, 0, 2.2), (21, 0, 1, 2.2), (-2.6, 7, 1, 2.3), (5, 8, 0, 2.5), (-11, 8, 0, 2.6), (12, 8, 1, 2.6)): plants.put(c, T[k], P(x, y, 1.2 if y < 4 else .3), rng.uniform(0, 6.28), s)
    for x, y, s in ((-9, 16, .62), (1, 19, .72), (11, 16, .66), (-21, 14, .7), (22, 15, .7), (-30, 6, .6), (31, 6, .6)): plants.put(c, J[0], P(x, y, -.2), rng.uniform(0, 6.28), s)
    return c
