"""連園: the whole garden as one continuous, walkable place, made tile by tile for film/web/export.py.
Positions come from research/layout.json through garden.py; courts that have a film scene use that scene's own buildings and planting.
World axes: Blender metres, z up, north = +y, water at z = 0. Tiles are 60 m squares named y<i><j>, i west to east, j south to north."""
import math, bpy, bmesh
import numpy as np
from types import SimpleNamespace as NS
from mathutils import Matrix
from ..lib.core import Builder, V, collection, unit
from ..lib import mats, arch, roof, plants, kit
from . import garden as G, xiaoxiang, yihong, hengwu, daoxiang, xingqin, zhengmen, cuizhang, longcui, menlou, tingyuan as ty, zha
SIDE_, NX, NY, X_, Y_ = 60, 7, 6, -210, -180
def box(name): i, j = int(name[1]), int(name[2]); return X_ + SIDE_ * i, X_ + SIDE_ * (i + 1), Y_ + SIDE_ * j, Y_ + SIDE_ * (j + 1)
TILES = [f'y{i}{j}' for j in range(NY) for i in range(NX)]

# ---------- the plan: a few places move by metres so that film courts, gates and roads meet ----------
G.FLOOR = False; PL = G.PL; PL['zhengdian'].update(z=-114); PL['hengwu'].update(z=-107); del G.FOOT['paifang'], G.FOOT['cuizhang']
G.FOOT.update(zhengmen=(36, 30, 41), zhengdian=(29, 0, 34), hengwu=(13, 19, 16), xiaoxiang=(14, 16, 15), yihong=(13, 18, 17)); G.LEVEL.update(zhengdian=1.25, zhengmen=1.25, hengwu=1.25)
_rect = G.rect
def rect(x, y, k):
    d = _rect(x, y, k)
    if k == 'zhengdian': u, v = G.local(x, y, PL[k]); d = np.minimum(d, np.maximum(np.abs(u) - 15.5, np.maximum(-v - 35, v - 2)))
    return d
G.rect = rect
def gate_ground(u, v): return np.where(v > .2, cuizhang.ground(u + .9, v - 21.5) - .05, zhengmen.ground(u, np.minimum(v, .2)))
RELIEF = {'zhengmen': gate_ground, 'xiaoxiang': xiaoxiang.ground, 'yihong': yihong.ground, 'hengwu': hengwu.ground, 'daoxiang': lambda u, v: np.where(v < -6.6, -.35, daoxiang.ground(u, v)), 'zhengdian': lambda u, v: 0 * u - .01}
def hollow(x, y): u, v = G.local(x, y, PL['aojing']); return np.maximum(np.maximum(-7.6 - u, u - 5.9), np.maximum(-v - 4.6, v - 3.7))   # 凹晶溪館 lies in a hollow dug out of the foot of the hill
def height(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); z = G.height(x, y); w = 1 - G.sm(hollow(x, y) / 4.5); z = z * (1 - w) + np.minimum(z, 1.0) * w
    for k, f in RELIEF.items():
        w = 1 - G.sm(rect(x, y, k) / 5)
        if np.any(w > 0): u, v = G.local(x, y, PL[k]); z = z + w * f(u, v)
    return shelf(x, y, z) if SHELF else z
SHELF = []   # roads that cross a hillside lie on a level bench cut into it: (points, their heights, half width, slope beyond)
def shelf(x, y, z):
    x, y, z = np.broadcast_arrays(x, y, z); z = np.array(z, float); lo, hi = np.min([o[0].min(0) for o in SHELF], 0) - 6, np.max([o[0].max(0) for o in SHELF], 0) + 6; m = (x > lo[0]) & (x < hi[0]) & (y > lo[1]) & (y < hi[1])
    if not m.any(): return z
    u, v, c = x[m], y[m], z[m]
    for q, hq, r, o, *court in SHELF:
        D, h = np.full(len(u), 99.), np.zeros(len(u))
        for a, b, ha, hb in zip(q[:-1], q[1:], hq[:-1], hq[1:]): e = b - a; t = np.clip(((u - a[0]) * e[0] + (v - a[1]) * e[1]) / (e @ e), 0, 1); d = np.hypot(u - a[0] - t * e[0], v - a[1] - t * e[1]); k = d < D; D[k] = d[k]; h[k] = (ha + t * (hb - ha))[k]
        w = 1 - G.sm((D - r) / o)
        if court and court[0]: w = w * G.sm(rect(u, v, court[0]) / .7)
        c = c * (1 - w) + h * w
    z[m] = c; return z
H = lambda x, y: float(height(np.array(float(x)), np.array(float(y))))
P_ = lambda *a: np.array(a, float).reshape(-1, 2)
G.PATHS[:] = [P_(*p) for p in (
    (1.5, -119.5, 0, -110, -2, -100, 0, -88.4), (-30, -108.5, -14, -107, 0, -106, 14, -107, 30, -108.5),                                        # out of the rock screen, down to 沁芳亭
    (-30, -108.5, -42, -101, -56, -92, -61, -82, -58, -73.5), (30, -108.5, 46, -104, 64, -100, 75, -88, 79, -70, 86, -56, 98, -55),              # by the side roads to 瀟湘館 and 怡紅院
    (0, -63.4, -16, -61, -34, -70, -58, -73.5), (0, -63.4, 20, -56, 38, -46, 42, -39.4), (38, -46, 28, -40, 14, -33, 4, -30.5, -6, -27, -16, -21, -30, -10, -40, -6),
    (-58, -73.5, -74, -70, -80, -56, -86, -40, -100, -44, -116, -43), (-42, -101, -62, -103, -86, -103, -108, -103, -131, -78, -120, -54, -116, -43),         # west to 稻香村
    (-100, -44, -97, -30, -97, -12, -101, 2, -116, 7, -131, 14, -131, 32, -126, 50, -112, 64, -114.1, 68.7), (-107.8, 86.3, -110, 88),
    (-110, 88, -96, 92, -92, 110, -84, 127, -60, 131, -34, 127, -23, 106, -14, 88, -4, 78, 10, 77),                                             # over the great hill
    (10, 78.6, 10, 73), (10, 77, 30, 79, 42, 98, 80, 112, 98, 118, 107, 119, 120, 103, 128, 103, 140, 114), (30, 79, 44, 76, 51, 69),
    (140, 114, 134, 95, 129, 78, 118, 50, 108, 33, 91, 29, 86.5, 14, 88, 0, 96, -20, 91, -40, 92, -52, 98, -55), (86.5, 14, 91.5, 14), (140, 114, 156, 106, 165, 99),
    (-34, -70, -41, -56, -42, -30, -40, -6, -30.5, -5.5, -29.6, 11.4), (-40, -6, -52, -6, -52, 12, -61, 20, -80, 20, -80, 23.4),
    (-36, 60, -44, 78, -48, 88), (-4, 78, -14, 71, -26, 68.6, -33, 70, -40.4, 70), (96, -20, 80, 6, 70, 26), (14, -33, 19, -12, 20, 2.6))]
# short links to gates: paved like the roads, but unknown to the planting so that its random draws stay the same in every tile
OLD = {(-36., 60.): P_(-39.4, 59.1, -44, 58.6, -48.2, 61.4, -48.8, 70, -47.4, 79, -48, 88), (-4., 78.): P_(-4, 78, -14, 71, -26, 68.6, -31, 71.2, -37, 73.4, -48.4, 73.6)}   # laid anew round the west end of 凹晶溪館; the planting still knows the old line, so that nothing else moves
def bench(P, at):
    """An even grade along P through the given heights: at = [(share of the length, height or None for the lie of the land)]."""
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.linspace(0, s[-1], int(s[-1] / .6)); Q = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1); k = np.ones(13) / 13; Q[6:-6] = np.stack([np.convolve(Q[:, i], k, 'valid') for i in (0, 1)], 1); a, h = zip(*[(q * s[-1], H(*Q[min(int(q * len(Q)), len(Q) - 1)]) if z is None else z) for q, z in at])
    return Q, np.convolve(np.pad(np.interp(t, a, h), 4, 'edge'), np.ones(9) / 9, 'valid')
SHELF.append(bench(OLD[-4., 78.], [(0, None), (.03, None), (.42, 4.52), (.56, 4.52), (.97, None), (1, None)]) + (1.7, 3.6))   # below the terrace of 嘉蔭堂
SHELF.append((P_(140, 114, 140, 114.1), [H(140, 114)] * 2, 2.8, 3.))   # a landing on the slope behind 怡紅院
ROADS = [OLD.get(tuple(p[0]), p) if len(p) in (3, 5) else p for p in G.PATHS]
OLD['稻'] = ROADS[9] = P_(-94.4, -42.4, -94.6, -37, -95.8, -30, -98.7, -20, -101.1, -11, -102.6, -3, -103.4, 3, -108, 7.6, -118, 9.6, -131, 14, -131, 32, -126, 50, -112, 64, -114.1, 68.7)   # along the foot of the hill, by the fields of 稻香村; the old line went over its steep flank
def terrace(k, a, b, o=5., court=None, at=None):
    """Cut a level bed for the part of road k between the points nearest to a and b, where it crosses a steep hillside: without it one end of each step hangs in the air. It keeps the lie of the land along the road, or the heights at = (shares of the length, heights), and leaves the court beside it alone."""
    P = ROADS[k]; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.linspace(0, s[-1], int(s[-1] / .6)); Q = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1); w = np.ones(13) / 13; Q[6:-6] = np.stack([np.convolve(Q[:, i], w, 'valid') for i in (0, 1)], 1)
    i, j = sorted(int(np.argmin(np.hypot(*(Q - e).T))) for e in (a, b)); Q = Q[i:j + 1]; h = height(Q[:, 0], Q[:, 1]); m = np.convolve(np.pad(h if at is None else np.interp(np.linspace(0, 1, len(Q)), *at), 7, 'edge'), np.ones(15) / 15, 'valid'); e = G.sm(np.minimum(np.arange(len(Q)), np.arange(len(Q))[::-1]) / 7.); return Q, h * (1 - e) + m * e, 1.75, o, court
SHELF += [terrace(*q) for q in ((9, (-94.4, -41.6), (-103.4, 4), 5., 'daoxiang', ((0, .22, .5, .75, 1), (3.4, 1.7, 1.6, 2.2, 2.4))), (11, (-97, 92), (-39, 128), 5., 'hengwu'), (13, (120, 103), (139.4, 113.4), 4.), (15, (139.5, 111), (135, 98), 3.), (19, (-50, -6), (-52, 11.5), 4., 'luxue'), (20, (-45.5, 59), (-48.6, 67), 3.))]
OLD['閘'] = ROADS[17] = P_(140, 114, 147.5, 110.2, 153, 108.9, 156.6, 109.2, 158.9, 110.6, 160.1, 112.4, 160.6, 114.3, *zha.FOOT_S)   # to the steps of 沁芳閘; the old line ended in the grass
ROADS[15] = np.concatenate([P_(140, 114, 142, 108.5, 140, 101), ROADS[15][1:]])   # leaves the landing well clear of the flight from the west; the two used to run into each other
OLD['岸'] = P_(*zha.FOOT_N, 165.4, 138.6, 165.2, 140.4, 163.9, 141.7, 161.5, 142, 157, 140.6, 150, 138, 136, 134, 122, 129.6, 111, 124.5, 107, 119)   # and back along the north bank
OLD['洲'] = ROADS[14] = P_(30, 79, 44, 76, 50.2, 69.8, 51.7, 66.7)   # right up to the steps of 紫菱洲
OLD['塢'] = P_(-80, 20, -88, 19.4, -92.8, 22, -94, 30, -93.6, 42, -97, 53, -104, 60.4, -112, 64)   # from 暖香塢 to 折帶朱欄板橋: 「度過橋去，諸路可通」
OLD['廊'] = P_(-54.4, 40.3, -57.6, 38.8, -59.4, 32, -61, 20)   # from the west gallery of 藕香榭
OLD['翠'] = P_(38, -46, 50, -49, 64, -50, 78, -47, 91, -40)   # between 櫳翠庵 and 怡紅院
OLD['橋'] = ROADS[10] = P_(-112, 86, -112, 88); ROADS[11] = np.concatenate([ROADS[10][1:], ROADS[11][1:]])   # from the bridge straight to the gate of 蘅蕪苑, and the round landing before it
NEW = ('塢', '廊', '翠', '橋', '洲')
def alley(x, y): u, v = x - PL['liaofeng']['x'], y + PL['liaofeng']['z']; return -4 < u < 11.5 and -18 < v < -11
def clear(x, y): return min(float(G.seg(x, y, P)) for P in OLD.values()) > 1.5 and float(hollow(x, y)) > .2 and not alley(x, y)
LINKS = [P_(42, -39.4, 42, -36.6), P_(98, -55, 98, -58.7), OLD['岸']] + [OLD[k] for k in NEW[:3]]
# courts with their own soil: wall lines in local metres (half width, front, back)
YARD = {'xiaoxiang': (13, 15, 14, 'moss'), 'yihong': (11.4, 17, 16, 'moss_dark'), 'hengwu': (11.6, 18, 15, 'moss'), 'longcui': (13.2, 5, 18, 'moss_dark'), 'qiushuang': (11, 13, 10, 'moss_dark'), 'liaofeng': (10, 11, 8.6, 'moss_dark')}

def rect_yard(x, y, k): w, f, b, _ = YARD[k]; u, v = G.local(x, y, PL[k]); return (np.abs(u) < w) & (v > -f) & (v < b)

# ---------- places ----------
def frame(k): p = PL[k]; a = 0. if k in ('zhengmen', 'zhengdian') else p.get('rot') or 0.; return Matrix.Translation((p['x'], -p['z'], 0. if k in G.WET else G.LEVEL[k])) @ Matrix.Rotation(a, 4, 'Z')
def bare(o):
    """Keep only what a film scene built into its ground (paving, kerbs); the soil itself is the garden's."""
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == 0], context='FACES'); n = len(bm.faces); bm.to_mesh(o.data); bm.free(); return n
def film(k, W):
    from film.web import places as pl  # shared with the single scenes
    c = collection('景_' + k, W); R = np.random.default_rng; w, f, b, _ = YARD.get(k, (0, 0, 0, 0))
    if k == 'xiaoxiang': xiaoxiang.build(c, R(5), (float(xiaoxiang.path_x(-11.2)) + .10, -11.2, 1.42)); menlou.bamboo(c, -15, R(105), xiaoxiang.wall, 13, 2.7)
    if k == 'yihong': yihong.build(c, R(7), (-1, -14.6, 1.55)); r = R(107); menlou.chuihua(c, -17, r, xiaoxiang.wall, 11.4, 3.0); q = Builder('後牆'); xiaoxiang.wall(q, (-11.4, 16), (11.4, 16), 3.0, r); q.build(c)
    if k == 'hengwu': hengwu.build(c, R(20), (5.4, -16.2, 1.6)); r = R(120); menlou.brick(c, -18, r, xiaoxiang.wall, 11.6, 3.0); q = Builder('後牆'); xiaoxiang.wall(q, (-11.6, 15), (11.6, 15), 3.0, r); [xiaoxiang.wall(q, (s * 11.6, -18), (s * 11.6, 15), 3.0, r) for s in (-1, 1)]; q.build(c)
    if k == 'daoxiang': daoxiang.build(c, R(16), (99, 99, 1)); w, f, b = 18.6, 23.4, 15
    if k == 'zhengdian': xingqin.build(c, R(18), (-10.6, -43, 1.9)); pl.thin_towers(c.all_objects); w, f, b = 34, 34.2, 34
    if k == 'zhengmen': zhengmen.build(c, R(14), (-6.0, -15.2, 1.35)); w, f, b = 35, 29, 41
    bpy.context.view_layer.update(); tilt = lambda x, y: abs(x) < w + .7 and -f - .7 < y < b + .7
    for o in list(c.all_objects):
        n = o.name.split('.')[0]; m = [x.name for x in o.data.materials if x] if o.type == 'MESH' else []
        if o.type == 'LIGHT' and not o.get('room') or n in ('水', '稻田水', '坡地', '苔地') or any('jacaranda' in x for x in m) or (n in ('地', '院地') and not bare(o)): bpy.data.objects.remove(o); continue
        plant = m and all(pl.GREEN.search(x) for x in m)
        if plant and not tilt(o.location.x, o.location.y) and 'ivy' not in m: bpy.data.objects.remove(o); continue
        if n == '地': o.name = o.data.name = '鋪地'
        if n in ('地', '院地', '田畦'):  # trim long paving to the court
            bm = bmesh.new(); bm.from_mesh(o.data); e = 18.45 if n == '田畦' else w; bmesh.ops.delete(bm, geom=[t for t in bm.faces if abs((q := t.calc_center_median()).x) > e or not -f < q.y < b], context='FACES'); bm.to_mesh(o.data); bm.free()
    return c
FILM = ('xiaoxiang', 'yihong', 'hengwu', 'daoxiang', 'zhengdian', 'zhengmen'); PLAIN = ('ouxiang', 'qinfangting', 'qiushuang', 'zhuijin', 'liaofeng', 'luxue', 'longcui', 'tubi', 'jiayin', 'aojing', 'xingye', 'dicui', 'fengyao', 'zhedai', 'qinfangzha')
REACH = {'zhengdian': (30, 36, 35), 'zhengmen': (37, 31, 42), 'ouxiang': (30, 27, 31), 'qinfangting': (20, 15, 15), 'fengyao': (11, 3, 3), 'zhedai': (7, 11, 11), 'qinfangzha': (4, 10, 10), 'dicui': (6, 16, 6), 'aojing': (8, 7, 7)}
def touches(k, b, m):
    w, f, d = (13, 17, 17) if k == 'qinfangzha' else REACH.get(k) or G.FOOT[k]; M = frame(k); q = [M @ V3 for V3 in map(_v, ((-w, -f), (w, -f), (w, d), (-w, d)))]; return max(p.x for p in q) > b[0] - m and min(p.x for p in q) < b[1] + m and max(p.y for p in q) > b[2] - m and min(p.y for p in q) < b[3] + m
def _v(p): from mathutils import Vector; return Vector((*p, 0))
def owner(k): return f"y{int((PL[k]['x'] - X_) // SIDE_)}{int((-PL[k]['z'] - Y_) // SIDE_)}"

def garnish(k, c, rng):
    """Paving, beds and planting for courts without a film scene, after what the novel says grows there."""
    put = lambda S, pts, z=.03, lo=.9, hi=1.15: [plants.put(c, S[i % len(S)], (x, y, z), rng.uniform(0, 6.28), rng.uniform(lo, hi)) for i, (x, y) in enumerate(pts)]
    if k not in YARD: return
    S = ty.stock(); w, f, b, _ = YARD[k]; X = w - .5
    if k == 'longcui':   # 「有十數株紅梅」, in two beds on either side of the way to the hall
        ty.walk(c, -2.9, 7.3); A, B = (-11.4, -3.6, -3.4, 7.2), (3.4, 12., -3.4, 2.4); put([plants.haitang('紅梅%d' % i, i + 80, h, 6, mats.hongmei(), 72, 0, 1.5, .12) for i, h in enumerate((4.8, 5.4))], P := [(-9, -2), (-5.2, 2.6), (4.8, 1.0), (-9.5, 5), (-5.4, 5.9), (10.8, -2.3), (-7.2, .4), (7.9, -.6)], .32)
        ty.bed(c, *A, rng, S, [(-8.2, 2.2, 2.5, 3), (-4.6, -2.2, 1.7, 5)], 'hy', 7, [(x, y, .3) for x, y in P]); ty.bed(c, *B, rng, S, [(9.3, .9, 2.1, 7)], 'hy', 5, [(x, y, .3) for x, y in P]); ty.floor(c, [(-X, X, -3., 7.)], [(-1.2, 1.2, -9, 9), A, B, (5., 12.3, 2.5, 9)]); ty.burner(c, 2.35, 5.6)
    if k == 'qiushuang':   # 「桐剪秋風」, 「蕉下客」
        ty.walk(c, -12., -2.4); A, B, C = (3.9, 8.6, -8., -3.6), (-6.6, -2.6, -8.4, -4.2), (6.2, 10.2, -12., -8.9); T = plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0'); ba = [(5.8, -4.9), (7.4, -5.6), (6.4, -6.8), (4.9, -6.2)]; put([plants.banana('秋蕉', 2, 3.0)], ba, .32); put(T, [(-4.6, -6.2), (8.2, -10.4)], .30, 1.25, 1.4)
        ty.bed(c, *A, rng, S, [(4.7, -7.3, 1.7, 5), (7.9, -4.3, 2.3, 3)], 'hy', 2, [(x, y, .3) for x, y in ba], kind='white'); ty.bed(c, *B, rng, S, [(-3.4, -7.6, 1.9, 7)], 'fl', 4, [(-4.6, -6.2, .3)], kind='white'); ty.bed(c, *C, rng, S, [], 'hy', 3, [(8.2, -10.4, .3)], kind='white')
        ty.floor(c, [(-7.5, X, -12.5, 0.)], [(-1.2, 1.2, -13, -2.), A, B, C]); ty.vat(c, 2.4, -3.0); ty.vat(c, -2.4, -3.0)
    if k == 'liaofeng':
        ty.walk(c, -10., -2.4); A, B = (-8.6, -3.2, -10., -3.4), (2.9, 6.2, -9.4, -4.4); put([plants.haitang('蓼棠', 9, 4.8)], [(-5.6, -4.9), (-6.6, -8.4)], .32)
        ty.bed(c, *A, rng, S, [(-4.4, -6.8, 2.3, 7), (-7.7, -6.3, 1.7, 5)], 'mu', 6, [(-5.6, -4.9, .3), (-6.6, -8.4, .3)]); ty.bed(c, *B, rng, S, [(4.6, -6.6, 2.0, 3)], 'fl', 5); ty.floor(c, [(-X, 7., -10.5, 0.)], [(-1.2, 1.2, -13, -2.), A, B]); [ty.vat(c, s * 2.2, -2.9) for s in (-1, 1)]

def place(k, W):
    ty.BAKE = True
    rng = np.random.default_rng(1000 + sum(map(ord, k)))
    if k in FILM: c = film(k, W)
    else:
        c = G.compounds(rng, (k,))[k]; W.children.link(c); garnish(k, c, rng)
        if k == 'qinfangzha': zha.grove(c, frame(k), height, rng)
        if k == 'dicui': G.deck_bridge(c, [(0, -13.8), (0, -4.0)], 1.12, rng, 'red', 1.8)
    M = frame(k)
    for o in c.all_objects:
        if not o.parent: o.matrix_basis = M @ o.matrix_basis  # letters move with their board
    return c

# ---------- roads, bridges, walls ----------
def soil(x, y, st=.4):
    """Top of the ground as it is meshed (a 0.4 m lattice), whichever way its squares are split."""
    u, v = (np.asarray(x, float) + 224) / st, (np.asarray(y, float) + 194) / st; i, j = np.floor(u), np.floor(v); u, v = u - i, v - j; a, b, c, d = (height((i + p) * st - 224, (j + q) * st - 194) for p, q in ((0, 0), (1, 0), (0, 1), (1, 1)))
    return np.maximum(np.where(u > v, a + u * (b - a) + v * (d - b), a + v * (c - a) + u * (d - c)), np.where(u + v < 1, a + u * (b - a) + v * (c - a), d + (1 - u) * (c - d) + (1 - v) * (b - d)))
def landings():
    """Where roads meet: the middles of the round paved landings, 2.6 m in radius."""
    A = ROADS + LINKS; hub = []
    for i, P in enumerate(A):
        for e in (P[0], P[-1]):
            if not paved(*e) and any(float(G.seg(e[0], e[1], q)) < 1.4 for j, q in enumerate(A) if j != i) and not any(np.hypot(*(e - h)) < 1. for h in hub): hub.append(e)
    return hub
def roads(c, inside, rng):
    r = Builder('甬路'); pv, st = mats.paving(), mats.stone('grey'); hub = landings(); PATHS = ROADS + LINKS
    for h in hub:
        if not inside(*h) or float(G.water(*h)) < 1.6: continue
        a = np.linspace(0, 2 * math.pi, 33); q = h + np.linspace(0, 2.6, 11)[:, None, None] * np.stack([np.cos(a), np.sin(a)], 1); r.grid(np.dstack([q, soil(q[..., 0], q[..., 1]) + .095]), pv, .5, False)
    for pi, P in enumerate(PATHS):
        others = [q for j, q in enumerate(PATHS) if j != pi]
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.linspace(0, s[-1], max(3, int(s[-1] / .6))); step = t[1]; Q = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1); k = np.ones(13) / 13
        if len(Q) > 28: Q[6:-6] = np.stack([np.convolve(Q[:, i], k, 'valid') for i in (0, 1)], 1)
        d = unit(np.gradient(Q, axis=0)); S = np.stack([-d[:, 1], d[:, 0]], 1); off = np.linspace(-1.15, 1.15, 5); E = Q[:, None] + S[:, None] * off[None, :, None]; Z = soil(E[..., 0], E[..., 1]); ZC = np.stack([np.convolve(np.pad(z, 3, 'edge'), np.ones(7) / 7, 'valid') for z in Z.T], 1) + .07 + .002 * (pi % 6); up = np.pad(np.maximum(0, (Z + .055 - ZC).max(1)), 4); up = np.max([up[j:len(up) - 4 + j] for j in range(5)], 0); ZC = ZC + np.convolve(up, np.ones(5) / 5, 'valid')[:, None]; zc = ZC.mean(1)  # lies on the slope, across as well as along
        ok = (G.water(Q[:, 0], Q[:, 1]) > 1.1) & inside(Q[:, 0], Q[:, 1]) & ~paved(Q[:, 0], Q[:, 1]); steep = np.abs(np.gradient(zc, step)) > .20; near = lambda n: np.convolve(np.pad(steep.astype(float), n), np.ones(2 * n + 1), 'valid') > 0; lift = np.convolve(np.pad((np.maximum(ZC, Z + .04).max(1) - zc) * near(2), 1, 'edge'), np.ones(3) / 3, 'valid') * near(1); f = lambda i, o, h=0.: (*(Q[i] + S[i] * o), float(np.interp(o, off, ZC[i])) + h)
        clear = lambda p: all(np.hypot(*(p - h)) > 2.5 for h in hub) and all(float(G.seg(p[0], p[1], q)) > 1.2 for q in others)  # no kerb across another road
        kerb = {q: [s[-1] > 5 and clear(Q[i] + S[i] * q * 1.24) and ok[i] and not steep[i] for i in range(len(Q))] for q in (-1, 1)}; run = lambda q, i: any(all(kerb[q][max(j, 0):j + 3]) for j in range(i - 2, i + 1))  # nor single stones left over
        for i in range(len(Q) - 1):
            if not ok[i] or (float(G.water(*Q[i])) > 1.6 and any(max(np.hypot(*(Q[i] - h)), np.hypot(*(Q[i + 1] - h))) < 2.2 for h in hub)): continue  # the landing covers it
            if not steep[i]: r.grid(np.array([[f(i, o) for o in off], [f(i + 1, o) for o in off]]), pv, .5, False, True); [r.beam(f(i, q * 1.24, .0), f(i + 1, q * 1.24, .0), .18, .16, st, tint=rng.uniform(), bevel=.018) for q in (-1, 1) if kerb[q][i] and run(q, i)]; continue
            [r.beam(f(i, q * 1.27, lift[i] - .13), f(i + 1, q * 1.27, lift[i + 1] - .13), .22, .52, st, tint=.4 + .2 * (i % 2), bevel=.02) for q in (-1, 1)]   # 垂帶 on either side of the flight
            n = max(1, int(np.ceil(abs(zc[i + 1] - zc[i]) / .16)))
            for a in range(n):  # 石磴
                u = (a + .5) / n; m = Q[i] * (1 - u) + Q[i + 1] * u; z = (zc[i] + lift[i]) * (1 - u) + (zc[i + 1] + lift[i + 1]) * u; h = .42 + 2 * lift[i]; r.beam((*(m - S[i] * 1.2), z + .02 - h / 2), (*(m + S[i] * 1.2), z + .02 - h / 2), step / n * 1.15, h, st, bevel=.02, tint=rng.uniform())
    if r.v: r.build(c)
    t = collection('橋', c); G.crossings(t, np.random.default_rng(5))
    q = Builder('接岸橋'); arch.archbody(q, 1.42, -7.2, 7.2, .84, [(-4.5, 1.5, .8), (0, 1.5, .8), (4.5, 1.5, .8)], mats.ashlar()); q.box((0, 0, .87), (2.96, 14.7, .08), mats.paving())  # from the north steps of 沁芳亭 to both banks of the stream
    for a in ([(-1.3, -7.2, .9), (-1.3, 7.2, .9)], [(1.3, -7.2, .9), (1.3, -4.5, .9)], [(1.3, 1.5, .9), (1.3, 7.2, .9)]): arch.balustrade(q, a, rng=np.random.default_rng(6))
    q.build(t, (1.5, -61.5, 0), -math.pi / 2)
    for o in list(t.all_objects):
        if not inside(np.array(o.location.x), np.array(o.location.y)): bpy.data.objects.remove(o)
def wall_line(): e = 50.6, -145.06; return [((-180, -150), (-e[0], e[1])), ((e[0], e[1]), (180, -150)), ((-180, 150), (180, 150)), ((-180, -150), (-180, 150)), ((180, -150), (180, 150))]
def walls(c, inside, rng):
    b, near = Builder('園牆'), Builder('園牆隣')
    for p, q in wall_line():
        p, q = V(*p), V(*q); n = round(np.linalg.norm(q - p) / 6)
        for i in range(n):
            a, e = p + (q - p) * i / n, p + (q - p) * (i + 1) / n; m = (a + e) / 2
            if float(G.water(*m)) < 1.2: continue
            if inside(*m): kit.garden_wall(b, a, e, H(*m) - .1, rng, 3.4)
            elif inside(*m, 4): kit.garden_wall(near, a, e, H(*m) - .1, np.random.default_rng(1), 3.4)  # belongs to the next tile, but stops a walker here too
    if b.v: b.build(c)
    if near.v: near.build(c)['ghost'] = 1

# ---------- planting: one list for the whole garden, the same whichever tile asks ----------
def plan():
    rng = np.random.default_rng(77); O = []
    def free(x, y, m):
        d = G.water(x, y) > max(m, .6)
        for p, q in wall_line(): d &= G.seg(x, y, np.array([p, q], float)) > .8 + m * .5
        for k in G.FOOT: d &= rect(x, y, k) > m * .8
        for k in G.WET: w, f, b = REACH[k]; u, v = G.local(x, y, PL[k]); d &= np.maximum(np.abs(u) - w, np.maximum(-v - f, v - b)) > -2 + m * .4
        for P in G.PATHS: d &= G.seg(x, y, P) > 1.4 + m * .55
        return d
    def sow(n, m): x, y = rng.uniform(-208, 208, n), rng.uniform(-178, 178, n); k = free(x, y, m); return x[k], y[k]
    def lay(src, x, y, lo, hi, sink=.1, tilt=.03): z = height(x, y); n = len(x); O.extend(zip([src] * n, rng.integers(0, 99, n), x, y, z - sink, rng.uniform(0, 6.28, n), rng.uniform(lo, hi, n), rng.normal(0, tilt, n), rng.normal(0, tilt, n)))
    def apart(x, y, r):  # drop what stands too close to an earlier one
        keep, cell = [], {}
        for i, (a, b) in enumerate(zip(x, y)):
            c = (int(a // r), int(b // r)); near = [q for u in (-1, 0, 1) for v in (-1, 0, 1) for q in cell.get((c[0] + u, c[1] + v), ())]
            if all((x[q] - a) ** 2 + (y[q] - b) ** 2 > r * r for q in near): keep.append(i); cell.setdefault(c, []).append(i)
        return np.array(keep, int)
    out = lambda x, y: (np.abs(x) > 181) | (np.abs(y) > 151)
    x, y = sow(5200, 2.6); k = apart(x, y, 5.2); x, y = x[k], y[k]; hz = G.hills(x, y); k = np.sin(x * .07 + 1) * np.sin(y * .06) + rng.normal(0, .45, len(x)); w = G.water(x, y); up = (hz > 2.2) & ~out(x, y); k = np.where(w < 5.5, -.5, k); k = np.where(out(x, y), 1, k)
    f = ~up & (k > .16); lay('T', x[f], y[f], 1.5, 2.4); f = up & (rng.uniform(size=len(x)) < .55); lay('PN', x[f], y[f], .7, 1.15); f = ~up & (k > -.12) & (k < .0); lay('HT', x[f], y[f], .85, 1.15); f = up & (rng.uniform(size=len(x)) < .18); lay('T', x[f], y[f], 1.2, 1.9)
    x, y = sow(30000, .7); d = G.water(x, y); f = d < 2.8; x, y = x[f], y[f]; k = apart(x, y, 6.5); lay('WL', x[k], y[k], .85, 1.15)
    x, y = rng.uniform(-208, 208, 90000), rng.uniform(-178, 178, 90000); d = G.water(x, y); f = (np.abs(d - .1) < .5) & (np.maximum(np.abs(x) - 4, np.abs(np.abs(y + 76) - 12.2) - 2) > 0)
    for P in G.PATHS: f &= G.seg(x, y, P) > 1.9
    x, y = x[f], y[f]; k = apart(x, y, .62); lay('RK', x[k], y[k], .25, .75, .15, .2)
    x, y = sow(16000, .9); f = rng.uniform(size=len(x)) < .30 + .3 * (G.hills(x, y) > 1.5); lay('SH', x[f], y[f], .7, 1.5, .05)
    hill = G.hills(x, y); f = (hill > 3) & (rng.uniform(size=len(x)) < .12); lay('RK', x[f], y[f], .8, 1.9, .35, .15)
    q = PL['xiaoxiang']; u, v = rng.uniform(-22, 22, 2600), rng.uniform(-23, 21, 2600); x, y = q['x'] + u, -q['z'] + v; f = free(x, y, .7) & (np.maximum(np.abs(u) - 13.6, np.maximum(-15.6 - v, v - 14.6)) > 0); lay('BB', x[f][:620], y[f][:620], .75, 1.1, .05)  # 「有千百竿翠竹遮映」
    q = PL['daoxiang']; u, v = rng.uniform(-36, 36, 1400), rng.uniform(-12, 38, 1400); a = q['rot']; x, y = q['x'] + u * math.cos(a) - v * math.sin(a), -q['z'] + u * math.sin(a) + v * math.cos(a); f = free(x, y, 1.6) & (np.abs(x) < 178); x, y = x[f], y[f]; k = apart(x, y, 2.6); lay('XH', x[k], y[k], .8, 1.2)  # 「有幾百株杏花」
    for cx, cy, rx, ry, n in ((-8, 24, 14, 6, 700), (38, 24, 16, 7, 800), (-36, 50, 8, 8, 350), (52, 42, 12, 8, 500), (14, 60, 15, 5, 500), (8, -68, 3.5, 3, 50), (-10, -84, 3, 3, 50)):  # 荷
        a, r = rng.uniform(0, 6.283, n), np.sqrt(rng.uniform(0, 1, n)); x, y = cx + rx * r * np.cos(a), cy + ry * r * np.sin(a); f = G.water(x, y) < -.8
        for k in G.WET: w_, f_, b_ = REACH[k]; u, v = G.local(x, y, PL[k]); f &= np.maximum(np.abs(u) - min(w_, 9), np.maximum(-v - f_, v - b_)) > .6
        O.extend(('LOTUS', 0, p, q_, 0., 0., 1., 0., 0.) for p, q_ in zip(x[f], y[f]))
    for (x, y) in P_(-9, 7, 15, 25, 27, 33, 36, 8, -44, 46, 64, 30, 60, 52):  # 蘆葦 by the banks
        u, v = x + rng.normal(0, 5, 60), y + rng.normal(0, 5, 60); d = G.water(u, v); f = (d > -1.4) & (d < .3); lay('RD', u[f], v[f], .8, 1.1, 0)
    # last, so that the draws above stay the same: nothing grows on the forecourt of 省親別墅 or in the view of its archway, no shrub leans over a road
    e = PL['zhengdian']; court = lambda o: abs(o[2] - e['x']) < 17 and -50 < o[3] + e['z'] < -30 and o[0] in ('T', 'WL', 'HT', 'PN', 'SH', 'XH')
    road = lambda o: o[0] == 'SH' and min(float(G.seg(o[2], o[3], P)) for P in G.PATHS) < 2.4
    # round 沁芳閘 peach trees and nothing else, open to the view of the falling water, and room for the new roads
    lay('HT', *np.array(PEACH := [p[:2] for p in zha.PEACH]).T, .9, 1.05); O[-len(PEACH):] = [(*o[:6], p[2], o[7], o[8]) for o, p in zip(O[-len(PEACH):], zha.PEACH)]; keep = {id(o) for o in O[-len(PEACH):]}
    def sluice(o):
        if o[0] == 'LOTUS' or id(o) in keep or not (100 < o[2] < 182 and 100 < o[3] < 146): return False
        x, y = zha.local(o[2], o[3]); r = min(float(G.seg(o[2], o[3], OLD[k])) for k in ('閘', '岸')); tree = o[0] in ('T', 'WL', 'HT', 'PN', 'XH'); return r < (4.6 if o[0] == 'T' and o[2] > 150 else 2.9 if tree else 2.3) or max(abs(x) - 5.5, abs(y) - 13) < (2.5 if tree else .5) or tree and (math.hypot(o[2] - 154, o[3] - 115.5) < 9.5 or math.hypot(o[2] - zha.MOUND[0], o[3] - zha.MOUND[1]) < 6 or -22 < x < 0 and abs(y) < 9) or not tree and (math.hypot(o[2] - 154, o[3] - 115.5) < 5.5 or math.hypot(o[2] - zha.MOUND[0], o[3] - zha.MOUND[1]) < 3)
    crowd = lambda o: o[0] in ('T', 'PN', 'WL', 'HT', 'XH') and min(float(G.seg(o[2], o[3], OLD[k])) for k in NEW) < (3.4 if o[0] == 'T' else 2.9) or o[0] in ('RD', 'RK') and min(float(G.seg(o[2], o[3], OLD[k])) for k in NEW) < 2.4   # room for the roads laid later
    return [o for o in O if not court(o) and not road(o) and not sluice(o) and not crowd(o)]

def sources():
    memo = {}; X = {
        'T': lambda: plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0'), 'PN': lambda: [plants.pine('園松%d' % i, i + 3, h, l, .008) for i, (h, l) in enumerate(((9.5, .28), (8, -.3)))], 'WL': lambda: [plants.willow('垂楊%d' % i, h, i + 3, 1500, lush=True) for i, h in enumerate((8.6, 9.4))],
        'HT': lambda: [plants.haitang('園棠', 4, 5.6, 6, None, 60, .2, 1.2)], 'XH': lambda: [plants.haitang('園杏%d' % i, i + 60, 5.4, 6, mats.xinghua(), 60, .04, 1.55) for i in range(2)], 'BB': lambda: [plants.bamboo('園竹%d' % i, i, h, .032, 2.4) for i, h in enumerate((9.5, 8.2))],
        'SH': bushes, 'RK': lambda: plants.scan('rock_moss_set_01') + plants.scan('rock_moss_set_02'), 'RD': lambda: [plants.reeds('岸葦%d' % i, i, 34, h) for i, h in enumerate((2.0, 2.4))]}
    return lambda k: memo.setdefault(k, None) or memo.__setitem__(k, X[k]()) or memo[k]

def paved(x, y): u, v = G.local(x, y, PL['zhengdian']); return (np.abs(u) < 12.8) & (v > -52.4) & (v < 1)   # the flagged court with the archway
def bushes(): from ..lib.plants import bush; hy = [bush('黃楊%d' % i, i + 9, .62, .72, leaves=3600, size=.052) for i in range(2)]; fl = [bush('杜鵑%d' % i, i + 1, .55, .75, mats.dujuan(), 130) for i in range(2)]; return [hy[0], fl[0], hy[1], hy[0], fl[1], hy[1]]   # garden shrubs, clipped and in flower
def edging(b, rng):
    """書帶草 along both sides of every road inside the box b: x, y. Leaves out crossings, landings, bridges, courts and flagged ground."""
    A = ROADS + LINKS; hub = landings(); out = []
    for P in A:
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.linspace(0, s[-1], max(3, int(s[-1] / .6))); Q = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1); k = np.ones(13) / 13
        if len(Q) > 28: Q[6:-6] = np.stack([np.convolve(Q[:, i], k, 'valid') for i in (0, 1)], 1)   # the line the paving takes
        u = np.arange(0, s[-1], .21); q = np.stack([np.interp(u, t, Q[:, i]) for i in (0, 1)], 1); d = unit(np.gradient(q, axis=0)); n = np.stack([-d[:, 1], d[:, 0]], 1)
        for e in (-1, 1): out += [q + n * e * (1.47 + .19 * r) + rng.normal(0, .035, q.shape) for r in range(2)]
    for h in hub: a = np.arange(0, 6.28, .07); out += [h + (2.93 + .19 * r) * np.stack([np.cos(a), np.sin(a)], 1) + rng.normal(0, .035, (len(a), 2)) for r in range(2)]   # and round the landings
    q = np.concatenate(out); q = q[(q[:, 0] >= b[0]) & (q[:, 0] < b[1]) & (q[:, 1] >= b[2]) & (q[:, 1] < b[3])]; x, y = q.T; ok = (G.water(x, y) > .4) & ~paved(x, y) & (hollow(x, y) > .2)
    for P in A: ok &= G.seg(x, y, P) > 1.36
    for h in hub: ok &= np.hypot(x - h[0], y - h[1]) > 2.75
    for k in G.FOOT: ok &= rect(x, y, k) > .1
    return x[ok], y[ok]

def build(W, name, log, margin=14.0):
    """Everything that stands in or casts sky-shade on one tile. Objects that another tile will export carry o['ghost']."""
    b = box(name); m = margin; inside = lambda x, y, e=0.: (x >= b[0] - e) & (x < b[1] + e) & (y >= b[2] - e) & (y < b[3] + e); rng = np.random.default_rng(500 + TILES.index(name)); src = sources()
    for k in FILM + PLAIN:
        if not touches(k, b, 6): continue
        c = place(k, W)
        if owner(k) != name:
            for o in c.all_objects: o['ghost'] = 1
        log('place', k, 'own' if owner(k) == name else 'neighbour')
    c = collection('地物', W); roads(c, inside, rng); walls(c, inside, rng); g = Builder('地'); st = .4; n = round((SIDE_ + 2 * m) / st) + 1; X, Y = np.meshgrid(np.linspace(b[0] - m, b[1] + m, n), np.linspace(b[2] - m, b[3] + m, n), indexing='ij'); g.grid(np.stack([X, Y, height(X, Y)], -1), mats.park()); o = g.build(c); me = o.data
    ce = np.empty(len(me.polygons) * 3, 'f4'); me.polygons.foreach_get('center', ce); ce = ce.reshape(-1, 3); mi = np.zeros(len(ce), 'i4')
    for k, (w, f, d, mt) in YARD.items():
        u, v = G.local(ce[:, 0], ce[:, 1], PL[k]); q = (np.abs(u) < w) & (v > -f) & (v < d)
        if q.any(): me.materials.append(getattr(mats, mt)()); mi[q] = len(me.materials) - 1
    me.polygons.foreach_set('material_index', mi); w = Builder('水面'); w.grid(np.stack([*np.meshgrid([b[0] - m, b[1] + m], [b[2] - m, b[3] + m], indexing='ij'), np.zeros((2, 2))], -1).astype(float), mats.water(), .5, False); w.build(c)
    L = []
    for k, i, x, y, z, rz, s, t0, t1 in plan():
        if not inside(x, y, m if k in ('T', 'PN', 'WL', 'HT', 'XH', 'BB') else 0) or k != 'LOTUS' and not clear(x, y): continue
        if k == 'LOTUS': L.append((x, y)); continue
        S = src(k); plants.put(c, S[i % len(S)], (x, y, z), rz, s, (t0, t1))
    if L: plants.lotus_bed(c, L, rng, .6)
    q = Builder('基'); q.box((b[0] + 1, b[2] + 1, -7), (.4, .4, .4), mats.ashlar()); q.box((b[0] + 2, b[2] + 1, -7), (.4, .4, .4), mats.stone('grey')); q.build(c)  # a tile is never empty
    log('planted'); return NS(ground=height, shore=G.water)
