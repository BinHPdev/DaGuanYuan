"""全園: every scene placed from research/layout.json. Each place is one collection built at the origin (front to -y) and instanced.
Layout (x, z south) maps to Blender (x, -z)."""
import json, math, os, re, time, bpy
import numpy as np
from ..lib.core import Builder, V, FILM, collection, unit
from ..lib import mats, arch, roof, plants, kit
from . import qinfang, xiaoxiang, ouxiang, cuizhang, zhengmen, daoxiang, xingqin, paifang, shinei, menlou, yuetai, zha
L = json.load(open(os.path.join(os.path.dirname(FILM), 'research', 'layout.json'))); PL = {p['id']: p for p in L['places']}
sm = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1)); G0 = 1.0
STREAMS = [(np.array(s['pts'], float) * [1, -1], s['width'] / 2) for s in L['water']['streams']]; POND = L['water']['pond']; HILLS = [(h['x'], -h['z'], h['r'], h['h']) for h in L['hills']]; PATHS = [np.array(p, float) * [1, -1] for p in L['paths']]
# half width, front extent (-y), back extent (+y) of each compound that needs level ground
FOOT = {'zhengmen': (10, 6, 6), 'cuizhang': (22, 5, 7), 'xiaoxiang': (14, 16, 14), 'daoxiang': (19, 24, 15), 'hengwu': (13, 18, 13), 'zhengdian': (28, 15, 32), 'paifang': (13, 11, 9), 'yihong': (13, 18, 17), 'qiushuang': (12, 14, 11), 'zhuijin': (9, 8, 8), 'liaofeng': (11, 12, 9), 'luxue': (9, 6, 6), 'longcui': (14, 7, 19), 'tubi': (9, 7, 7), 'jiayin': (11, 7, 8), 'xingye': (4, 4, 4)}

def seg(x, y, P):
    """Distance from points to a polyline."""
    d = np.full(np.shape(x), 1e9)
    for a, b in zip(P[:-1], P[1:]): e = b - a; t = np.clip(((x - a[0]) * e[0] + (y - a[1]) * e[1]) / (e @ e), 0, 1); d = np.minimum(d, np.hypot(x - a[0] - t * e[0], y - a[1] - t * e[1]))
    return d
def water(x, y):
    """Signed distance to the shore, negative in water."""
    x, y = np.asarray(x, float), np.asarray(y, float); w = 1.1 * np.sin(x * .19 + y * .11) + .7 * np.sin(y * .31 - x * .23); u, v = (x - POND['cx']) / POND['rx'], (y + POND['cz']) / POND['rz']; r = np.hypot(u, v) + 1e-6; d = (r - 1) * POND['rz'] * (1 + .5 * np.abs(u / r)) + 1.6 * w
    for P, h in STREAMS: d = np.minimum(d, seg(x, y, P) - h - .5 * w)
    return np.minimum(d, np.maximum(np.abs(x) - 13, np.abs(y + 76) - 12.2))  # pool around 沁芳亭
def local(x, y, p):
    a = p.get('rot') or 0; dx, dy = x - p['x'], y + p['z']; return dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a)
def hills(x, y): return sum(h * np.exp(-1.5 * ((x - cx) ** 2 + (y - cy) ** 2) / r ** 2) for cx, cy, r, h in HILLS)
def rect(x, y, k):
    w, f, b = FOOT[k]; u, v = local(x, y, PL[k]); return np.maximum(np.abs(u) - w, np.maximum(-v - f, v - b))
LEVEL = {k: G0 + (float(hills(PL[k]['x'], -PL[k]['z'])) if k in ('tubi', 'longcui', 'jiayin') else .25) for k in FOOT}; LEVEL['longcui'] = min(LEVEL['longcui'], G0 + 2.6)
def height(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); d = water(x, y); land = G0 * (1 - np.exp(-np.maximum(d, 0) * .9)) + (hills(x, y) + .16 * np.sin(x * .13) * np.sin(y * .17) * ((np.abs(x) < 182) & (np.abs(y) < 152))) * sm(d / 9)
    for k in FOOT: w = 1 - sm(rect(x, y, k) / 6); land = land * (1 - w) + LEVEL[k] * w
    return np.where(d < 0, np.maximum(d * .55, -2.2), np.minimum(land, np.maximum(d, 0) * 1.6 + .0))
H = lambda x, y: float(height(np.array(float(x)), np.array(float(y))))

def new(name): return bpy.data.collections.new(name)
def inst(parent, col, x, y, z=0.0, rot=0.0):
    o = bpy.data.objects.new(col.name, None); o.instance_type = 'COLLECTION'; o.instance_collection = col; o.location = (x, y, z); o.rotation_euler[2] = rot; parent.objects.link(o); return o

FLOOR = True  # yard() lays its own soil; the walkable garden has real ground there
def yard(c, w, y0, y1, rng, h=2.6, gate=True, mat=None):   # gate: True for a plain one, or a builder from menlou.py
    b = Builder('院牆'); W = lambda p, q: xiaoxiang.wall(b, p, q, h, rng); W((-w, y0), (-w, y1)); W((w, y0), (w, y1)); W((-w, y1), (w, y1))
    if callable(gate): gate(c, y0, rng, xiaoxiang.wall, w, h)
    else: W((-w, y0), (-2.2, y0)); W((2.2, y0), (w, y0)); b.box((0, y0 / 2, .02), (2.2, -y0, .10), mats.paving())
    if FLOOR: b.box((0, (y0 + y1) / 2, -.12), (2 * w, y1 - y0, .3), mats.moss_dark())
    if gate is True:
        for s in (-1, 1): b.box((s * 1.75, y0, 1.6), (.7, 1.5, 3.2), mats.plaster(0.)); b.beam((s * 1.35, y0, 0), (s * 1.35, y0, 3.2), .16, .16, mats.lacquer('dark'), up=(1, 0, 0))
        r = Builder('院門頂'); roof.gable(r, 5.0, 3.0, 1.05, 0, rng, True, bargeboard='dark'); r.build(c, (0, y0, 3.2))
    b.build(c)

ZHEDAI = [(-3.1, -8.7), (-3.1, -5.9), (.9, -2.5), (-2.7, 1.9), (-1, 5.3), (-1, 8.7)]   # 折帶朱欄板橋, from the road of 稻香村 to the gate of 蘅蕪苑
GALLERIES = [(-6.4, 0), (-12, 0), (-15.4, 3.4), (-22.5, 4.2), (-28, 4.2)], [(6.4, 0), (12.5, 0), (15.5, 5), (15.5, 14), (18.5, 21), (19.5, 27.4), (24.6, 28.6)]   # 藕香榭: 「左右有曲廊可通」
def deck_bridge(c, pts, z, rng, rail='red', w=1.7):
    """A plank bridge along pts. At a fold both decks are cut on the mitre and each pair of rails meets in one post."""
    b = Builder('板橋'); m = mats.lacquer(rail); P = [V(*p) for p in pts]; D = [(q - p) / np.linalg.norm(q - p) for p, q in zip(P[:-1], P[1:])]; K = [0.]   # K: how far along the deck a fold runs per metre across
    for d, e in zip(D[:-1], D[1:]): t = math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]); K.append(math.tan(t / 2))
    K.append(0.)
    for i, (p, d) in enumerate(zip(P, D)):
        n = np.linalg.norm(P[i + 1] - p); s = V(-d[1], d[0]); at = lambda t, o, h: (*(p + d * t + s * o), h); lo, hi = lambda o: K[i] * o, lambda o: n - K[i + 1] * o; h = w / 2
        for t in np.arange(-abs(K[i]) * h + .12, n + abs(K[i + 1]) * h, .24):
            o = np.linspace(-h, h, 41); k = o[(t >= lo(o) - .02) & (t <= hi(o) + .02)]
            if len(k) > 4: b.beam(at(t, k[0], z), at(t, k[-1], z), .22, .07, mats.lacquer('raw'), tint=rng.uniform())
        for o in (-h, h):
            a, e = lo(o), hi(o); L = e - a; b.beam(at(a, o, z - .12), at(e, o, z - .12), .14, .18, mats.lacquer('raw')); b.beam(at(a, o, z + .92), at(e, o, z + .92), .09, .08, m)
            if L > .5: arch.lattice(b, at(a, o, 0)[:2], at(e, o, 0)[:2], z + .12, z + .80, rail, .30)
            r = max(1, round(L / 2))
            for k in range(r + (i == len(D) - 1)): t = a + L * k / r; b.beam(at(t, o, -2.), at(t, o, z + 1.08), .14, .14, m, up=(*d, 0))
    b.build(c)

def compounds(rng, only=None):
    """id -> collection, front facing -y, ground at z=0 (water level for structures standing in water). only: ids to build, all by default."""
    C = {}; K = lambda n: C.setdefault(n, new('景_' + n)); X = lambda n, w: np.arange(n + 1) * w - n * w / 2; want = lambda *n: only is None or any(k in only for k in n)
    if want('zhengmen'): zhengmen.gate(K('zhengmen'), rng)
    if want('cuizhang'): cuizhang.screen(K('cuizhang'), np.random.default_rng(12), 21)
    if want('qinfangting'): q = K('qinfangting'); qinfang.bridge(q, rng); qinfang.pavilion(q, qinfang.DECK + .24, rng)
    if want('xiaoxiang'): c = K('xiaoxiang'); xiaoxiang.house(c, rng); yard(c, 13, -15, 13, rng); [kit.gallery(c, (s * 7.6, -13), (s * 7.6, 2), .35, rng, 1.6, 2.6, 'green', (s > 0, s < 0)) for s in (1,)]
    if want('yihong'): c = K('yihong'); kit.hall(c, X(5, 2.55), .6, 2.1, 5.8, .62, 3.25, rng, 'red', 'red', 'step', 'hipgable', 2.35, over=1.25, plaq='怡紅快綠'); kit.hall(c, X(5, 3.3), 6.4, 7.4, 13.4, .62, 4.5, rng, 'red', 'red', 'step', 'gable', 3.4, over=1.2, seats=False, room='怡紅後'); yard(c, 12, -17, 16, rng, 2.9); [kit.gallery(c, (s * 9.6, -15), (s * 9.6, .9), .42, rng, 1.8, 2.75, 'red', (s > 0, s < 0)) for s in (-1, 1)]
    if want('ouxiang'): c = K('ouxiang'); ouxiang.waterhall(c, rng); A, B = GALLERIES; [kit.gallery(c, a, b_, ouxiang.F, rng, 1.9, 2.75, 'red', (True, True), True, 1.7, 0, .55) for P in (A, B) for a, b_ in zip(P[:-1], P[1:])]; ouxiang.sills(c); kit.bamboo_bridge(c, [(-3.4, -24.5), (-3.4, -17), (2.6, -13.5), (-.9, -9), (0, -4.0)], .86, rng)
    if want('daoxiang', 'luxue'): g0 = daoxiang.ground; daoxiang.ground = lambda x, y: 0 * np.asarray(x, float); h1, h2 = daoxiang.cottage('茅堂', 8.4, 4.4, rng), daoxiang.cottage('茅屋', 6.2, 3.8, rng); daoxiang.ground = g0
    if want('daoxiang'):
        c = K('daoxiang'); daoxiang.ground = lambda x, y: 0 * np.asarray(x, float); [plants.put(c, o, (x, y, .02), r) for o, x, y, r in ((h1, -2.6, 6.2, .06), (h2, -11.2, 5, .55), (h2, 7.6, 7, -.42), (h2, 1.5, 12.2, .1))]; daoxiang.mud_wall(c, [(-17.5, 3.5), (-15.5, -1.2), (-9, -2.6), (-1.6, -2.4)], rng); daoxiang.mud_wall(c, [(1.5, -2.4), (7, -2.7), (13.4, -1.4), (15.6, 4)], rng); daoxiang.well(c, (7.2, -5.1, 0), rng); daoxiang.banner(c, (2.5, -3.3, 0)); daoxiang.ground = g0
        b = Builder('田'); u, v = np.meshgrid(np.linspace(-18, 18, 260), np.linspace(-23, -7, 60), indexing='ij'); z = .10 + .12 * np.sin(u * 4.6) * (np.abs(u % 9 - 4.5) < 4.1) * (np.abs(v % 8 - 4) < 3.7); b.grid(np.stack([u, v, z], -1), mats.soil()); b.build(c); S = {0: [plants.cabbage('遠菜', 3)], 1: [plants.rape('遠菜花', 3)], 2: [plants.tuft('遠韭', 3, 30, .32, .05, .008)]}
        for u in np.arange(-17.7, 17.8, .62):
            for v in np.arange(-22.6, -7.4, .55):
                if abs(u % 9 - 4.5) < 4.1 and abs(v % 8 - 4) < 3.7: plants.put(c, S[int((u + 18) // 9 + 2 * ((v + 24) // 8)) % 3][0], (u, v, .14), rng.uniform(0, 6.28), rng.uniform(1.2, 1.6))
    if want('hengwu'):
        c = K('hengwu'); kit.hall(c, X(5, 2.75), .8, 2.4, 7.4, .60, 3.2, rng, 'green', 'green', 'step', 'rolled', 2.5, over=1.2, plaq='蘅芷清芬', glass='green'); yard(c, 12, -17, 12, rng, 2.9); [kit.gallery(c, (s * 9.4, -15), (s * 9.4, 1.2), .40, rng, 1.8, 2.7, 'green', (s > 0, s < 0)) for s in (-1, 1)]; R = plants.pale_rocks(plants.scan('rock_moss_set_01') + plants.scan('rock_moss_set_02'))
        for _ in range(70): i = int(rng.integers(len(R))); r = rng.uniform() ** .7; a = rng.uniform(0, 6.28); z = rng.uniform(0, 5.0 * (1 - r) + .6); plants.rock_at(c, R[i], (4.8 * r * math.cos(a), -7.4 + 2.2 * r * math.sin(a), z), (math.pi / 2 + rng.normal(0, .3), rng.normal(0, .3), rng.uniform(0, 6.28)), rng.uniform(1.6, 2.6) / max(R[i].dimensions))
    if want('zhengdian', 'paifang'):
        paifang.archway(K('paifang'), 0, rng); b = Builder('牌坊廣場'); b.box((0, 0, -.06), (25, 20, .22), mats.paving()); b.box((0, -10.1, -.02), (25.6, .4, .24), mats.stone('white')); b.build(C['paifang']); c = K('zhengdian'); xingqin.terrace(c, rng, 1.55, 11.5, -10.5, 11, 0); kit.tower(c, (0, 3.6, 0), [(17.5, 10.6, 4.3, 'full'), (14.5, 7.6, 1.45, 'attic')], rng, 1.65, 7, 3, 'warm', ('顧恩思義', 1), 3.3, pattern='step'); kit.tower(c, (0, 23, 0), [(19, 11.5, 4.6, 'full'), (16.4, 8.9, 4.2, 'full'), (13.8, 6.3, 3.9, 'full')], rng, 4.6, 5, 3, 'warm', ('大觀樓', 2), 3.4, pattern='step')
        b = Builder('樓基'); b.box((0, 23, 2.2), (22, 14.5, 4.75), mats.ashlar()); b.box((0, -4, -.1), (46, 24, .32), mats.paving()); arch.balustrade(b, [(-10.8, 30, 4.58), (-10.8, 16, 4.58), (10.8, 16, 4.58), (10.8, 30, 4.58)], rng=rng)
        for s, nm in ((1, '綴錦閣'), (-1, '含芳閣')): x = s * 21.5; b.box((x, 12, .3), (12.5, 10.5, .95), mats.ashlar()); kit.tower(c, (x, 12, 0), [(10.2, 8.2, 4.1, 'full'), (7.8, 5.8, 3.7, 'full')], rng, .8, 3, 3, 'warm', (nm, 1), 2.6, pattern='step'); kit.gallery(c, (s * 9.6, 22.5), (s * 21.5, 22.5), 9.0, rng, 1.9, 2.7, 'red', (True, True), False, .2, 0, .4); kit.gallery(c, (s * 21.5, 22.5), (s * 21.5, 16.4), 9.0, rng, 1.9, 2.7, 'red', (True, True), False, .2, 0, .4); kit.gallery(c, (s * 13.4, -14), (s * 13.4, 6), .30, rng, 2.0, 2.9, 'red', (s > 0, s < 0))
        b.build(c)
    if want('qiushuang'): c = K('qiushuang'); kit.hall(c, X(3, 3.2), 0, 1.6, 7, .6, 3.4, rng, 'red', 'dark', 'step', 'hipgable', 2.6, plaq='秋爽齋'); yard(c, 11, -13, 10, rng, gate=menlou.moon); kit.gallery(c, (-8.8, -11.5), (-8.8, 3), .4, rng, 1.8, 2.7, 'red', (False, True))
    if want('zhuijin'): kit.tower(K('zhuijin'), (0, 0, 0), [(11.4, 8.6, 3.9, 'full'), (9.0, 6.2, 3.5, 'full')], rng, .8, 3, 3, 'warm', ('紫菱洲', 1), 2.7, pattern='step'); b = Builder('臺'); b.box((0, 0, -.45), (13.5, 10.7, 2.48), mats.ashlar()); yuetai.zhuijin(b, rng); [b.box((-6.75 - .17 - .34 * i, 2.5, .53 - .265 * i - .25), (.36, 2.8, .5), mats.stone('grey')) for i in range(2)]; b.build(C['zhuijin'])
    if want('liaofeng'): c = K('liaofeng'); kit.hall(c, X(3, 3.0), 0, 1.5, 6.4, .6, 3.2, rng, 'red', 'dark', 'step', 'rolled', 2.3, plaq='暖香塢'); yard(c, 10, -11, 8.6, rng, gate=lambda *a: menlou.brick(*a, '暖香塢', None, 'red', 1.9)); menlou.passage(c, rng, float(height(PL['liaofeng']['x'] + 10., -PL['liaofeng']['z'] - 14.)) - LEVEL['liaofeng'] + .02); kit.gallery(c, (8, -9.5), (8, 2), .4, rng, 1.7, 2.6, 'red', (True, False))
    if want('luxue'): c = K('luxue'); q = daoxiang.cottage('蘆雪', 8.4, 4.4, rng); plants.put(c, q, (0, 0, .05), 0, 1.15); shinei.mark(c, '蘆雪', (-4.0 * 1.15, -2.04 * 1.15), (4.0 * 1.15, 2.05 * 1.15), .05 + .08 * 1.15, 3.6); plants.put(c, h2, (10.9, 3.0, .05), -.4)
    if want('longcui'): c = K('longcui'); kit.hall(c, X(5, 2.4), 9, 10.4, 16, .75, 3.6, rng, 'red', 'dark', 'step', 'hipgable', 2.8, plaq='苦海慈航'); kit.hall(c, X(3, 2.3) + 8.6, 3.5, 4.4, 7.6, .4, 2.8, rng, 'green', 'dark', 'step', 'rolled', 1.6, over=.8, seats=False, room='耳房'); yard(c, 13.2, -5, 18, rng, 2.8, menlou.shanmen)
    if want('tubi'): kit.hall(K('tubi'), X(5, 2.5), -3.5, -2, 3.5, .7, 3.5, rng, 'red', 'red', 'step', 'hipgable', 2.8, plaq='凸碧山莊'); yuetai.tubi(C['tubi'], np.random.default_rng(75))
    if want('jiayin'): kit.hall(K('jiayin'), X(5, 3.2), -3, -1.4, 5, .7, 3.9, rng, 'red', 'red', 'step', 'hipgable', 3.1, plaq='嘉蔭堂'); yuetai.jiayin(C['jiayin'], np.random.default_rng(76))
    if want('aojing'): c = K('aojing'); kit.hall(c, X(3, 2.7), -2.4, -1.2, 2.8, 1.25, 2.9, rng, 'green', 'green', 'step', 'rolled', 1.9, over=1.0, plaq='凹晶溪館', steps=False); b = Builder('臨水臺'); b.box((0, .2, -.35), (10.4, 7.8, 2.8), mats.ashlar()); yuetai.aojing(b, rng); b.build(c)
    for n in ('xingye', 'dicui'):
        if not want(n): continue
        c = K(n); z = .35 if n == 'xingye' else 1.2; qinfang.pavilion(c, z, rng); b = Builder('亭臺'); b.box((0, 0, z / 2 - .75), (8.0, 8.0, z + 1.5), mats.ashlar()); b.box((0, 0, z - .05), (8.3, 8.3, .16), mats.stone('white'), bevel=.03); b.build(c)
        for o in [o for o in c.objects if o.name.startswith(('匾_', '字_'))]: bpy.data.objects.remove(o)
    if want('fengyao'): deck_bridge(K('fengyao'), [(-9.5, 0), (9.5, 0)], 1.35, rng, 'dark', 2.0)
    if want('zhedai'): deck_bridge(K('zhedai'), ZHEDAI, 1.35, rng, 'red', 1.8)
    if want('qinfangzha'): zha.sluice(K('qinfangzha'), rng)
    return C

def crossings(c, rng):
    """平石橋: a low stone bridge wherever a path meets a stream and no named bridge stands there."""
    n = 0
    for P in PATHS:
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.arange(0, s[-1], .25); Q = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1); wet = np.flatnonzero(water(Q[:, 0], Q[:, 1]) < 1.1)
        for j in np.split(wet, np.where(np.diff(wet) > 1)[0] + 1):
            if len(j) < 12 or j[0] == 0 or j[-1] == len(Q) - 1: continue
            a, b_ = Q[j[0]], Q[j[-1]]; m = (a + b_) / 2; L_ = float(np.linalg.norm(b_ - a)) + 1.4
            if L_ > 26 or any(math.hypot(m[0] - PL[k]['x'], m[1] + PL[k]['z']) < 15 for k in WET) or math.hypot(m[0] + 102, m[1] - 74) < 16: continue
            k = max(1, round(L_ / 5)); w = L_ / k; b = Builder('平石橋'); arch.archbody(b, 1.5, -L_ / 2, L_ / 2, G0 + .28, [(w * (i - (k - 1) / 2), w * .36, .95) for i in range(k)], mats.ashlar()); b.box((0, 0, G0 + .30), (3.1, L_ + .3, .08), mats.paving()); [b.box((0, q * (L_ / 2 + y), G0 + t - .4), (2.9, 2 * e, .8), mats.stone('grey'), bevel=.02) for q in (-1, 1) for y, e, t in ((.18, .20, .262), (.40, .34, .13))]; [arch.balustrade(b, [(q * 1.38, -L_ / 2, G0 + .32), (q * 1.38, L_ / 2, G0 + .32)], rng=rng) for q in (-1, 1)]; b.build(c, (*m, 0), math.atan2(b_[1] - a[1], b_[0] - a[0]) - math.pi / 2); n += 1
    print('crossings', n)

WET = ('qinfangting', 'ouxiang', 'dicui', 'aojing', 'fengyao', 'zhedai', 'qinfangzha')
def greener(objs):
    """Pull the olive scanned foliage toward summer green, a slightly different green on every tree."""
    for m in {s.material for o in objs for s in o.material_slots if s.material and 'leaves' in s.material.name}:
        t = m.node_tree; r = t.nodes.new('ShaderNodeObjectInfo').outputs['Random']
        def span(lo, hi, k): a = t.nodes.new('ShaderNodeMath'); a.operation = 'MULTIPLY'; a.inputs[1].default_value = k; f = t.nodes.new('ShaderNodeMath'); f.operation = 'FRACT'; q = t.nodes.new('ShaderNodeMapRange'); q.inputs[3].default_value, q.inputs[4].default_value = lo, hi; t.links.new(r, a.inputs[0]); t.links.new(a.outputs[0], f.inputs[0]); t.links.new(f.outputs[0], q.inputs[0]); return q.outputs[0]
        for l in [l for l in t.links if l.from_node.type == 'TEX_IMAGE' and l.from_socket.name == 'Color' and l.from_node.image and l.from_node.image.colorspace_settings.name == 'sRGB']:
            a, b = l.from_socket, l.to_socket; h = t.nodes.new('ShaderNodeHueSaturation'); t.links.new(span(.545, .600, 1), h.inputs[0]); t.links.new(span(.75, 1.05, 7.3), h.inputs[1]); t.links.new(span(.65, 1.15, 13.7), h.inputs[2]); t.links.new(a, h.inputs['Color']); t.links.new(h.outputs[0], b)

def mountains(c):
    """遠山借景: ridges beyond the city, north and west."""
    a, r = np.meshgrid(np.linspace(-.35, math.pi + .35, 500), np.linspace(600, 3000, 90), indexing='ij'); X, Y = r * np.cos(a), r * np.sin(a); f = sum(np.abs(np.sin(X * k * .0021 + i * 1.7 + 1.3 * np.sin(Y * k * .0017 + i)) * np.cos(Y * k * .0019 - i * 2.1 + .9 * np.sin(X * k * .0023))) ** .8 / k for i, k in enumerate((1, 2.1, 4.3, 8.9, 18, 37))); b = Builder('遠山'); b.grid(np.stack([X, Y, -6 + (140 * f * sm((r - 700) / 1900))], -1), mats.plain('遠山', .035, .060, .040, .95)); b.build(c)

def city(c, rng):
    """第十六回: the garden is carved out of the two Jia mansions inside the capital, so streets and courtyards surround it."""
    roof.FAR = True; g = Builder('街'); m = mats.earth()
    for x0, x1, y0, y1 in ((-600, 600, -520, -153), (-600, 600, 153, 640), (-600, -183, -153, 153), (183, 600, -153, 153)): g.box(((x0 + x1) / 2, (y0 + y1) / 2, G0 - .02), (x1 - x0, y1 - y0, .16), m)
    g.build(c); V_ = []
    def house(b, r, x, y, w, d, h, turn=False, rise=1.7):
        q = Builder('頂'); roof.gable(q, w + .8, d + 1.5, rise, 0, rng, True, bargeboard='dark'); r.append((q, (x, y, h + .15), math.pi / 2 if turn else 0)); a, e = (d, w) if turn else (w, d); b.box((x, y, h / 2), (a, e, h), mats.brick()); s = V(0, -1, 0) if not turn else V(-1 if x > 0 else 1, 0, 0); f = V(x, y, 0) + s * ((d / 2) + .03); t = V(1, 0, 0) if not turn else V(0, 1, 0); b.beam(f - t * (w * .42) + V(0, 0, h * .48), f + t * (w * .42) + V(0, 0, h * .48), .08, h * .78, mats.lacquer('dark'))
    for k in range(4):
        col = new('_民居%d' % k); b = Builder('民居'); r = []; w, d = 27, 30; house(b, r, 0, 9, 15 + k % 2 * 3, 6.2, 3.7, rise=2.1); house(b, r, 0, -12.2, 21, 4.4, 3.1); [house(b, r, s * 9.6, -1.6, 9.5 + k, 4.8, 3.2, True) for s in (-1, 1)]
        if k > 1: house(b, r, 0, -2.2, 10, 4.6, 3.3)
        for p, q in (((-w / 2, -d / 2), (-w / 2, d / 2)), ((w / 2, -d / 2), (w / 2, d / 2)), ((-w / 2, d / 2), (w / 2, d / 2)), ((-w / 2, -d / 2), (w / 2, -d / 2))): b.beam((*p, 1.2), (*q, 1.2), .4, 2.4, mats.brick()); b.beam((*p, 2.45), (*q, 2.45), .7, .16, mats.tile())
        b.box((0, 0, .06), (w, d, .1), mats.paving()); b.build(col)
        for q, l, a in r: o = q.build(col, l); o.rotation_euler[2] = a
        V_.append(col)
    F = new('_府'); b = Builder('府'); r = []  # 寧榮二府: a deep axis of halls with side courts
    for i, (y, w, h) in enumerate(((-62, 18, 3.8), (-38, 24, 4.6), (-10, 28, 5.4), (20, 24, 4.6), (48, 24, 4.4))):
        q = Builder('府頂'); roof.hipgable(q, w + 2.4, 13, 3.3, 0, rng, .5, .35, 3); r.append((q, (0, y, h + .7), 0)); b.box((0, y, .4), (w + 1.5, 11.5, .8), mats.ashlar()); b.box((0, y, .8 + h / 2), (w, 8, h), mats.brick()); [arch.column(b, x, y - 4.9, .8, h + .8, .19, 'red', 'grey') for x in np.linspace(-w / 2, w / 2, 6)]; b.box((0, y - 4.05, .8 + h * .45), (w * .94, .12, h * .8), mats.lacquer('red'))
        for s in (-1, 1): house(b, r, s * 21, y + 12, 17, 5.6, 3.5, True); house(b, r, s * 38, y + 2, 17, 6, 3.6); house(b, r, s * 38, y + 14, 15, 5, 3.2)
    for s in (-1, 1): b.beam((s * 50, -72, 1.6), (s * 50, 72, 1.6), .5, 3.2, mats.brick()); b.beam((s * 50, -72, 3.3), (s * 50, 72, 3.3), .9, .2, mats.tile())
    for y in (-72, 72): b.beam((-50, y, 1.6), (50, y, 1.6), .5, 3.2, mats.brick()); b.beam((-50, y, 3.3), (50, y, 3.3), .9, .2, mats.tile())
    b.box((0, 0, .05), (100, 144, .1), mats.paving()); b.build(F)
    for q, l, a in r: o = q.build(F, l); o.rotation_euler[2] = a
    for x in (-56, 56): inst(c, F, x, -232, G0)
    spots = []
    for i in range(-18, 19):
        for j in range(-15, 19):
            x, y = i * 30.5 + 3 * (i // 4), j * 35 + 4 * (j // 3)
            if abs(x) < 204 and abs(y) < 176 or abs(x) < 126 and -325 < y < -140 or rng.uniform() < .05: spots.append((x, y)) if max(abs(x) - 204, abs(y) - 176) > 0 and not (abs(x) < 126 and -325 < y < -140) else None; continue
            inst(c, V_[rng.integers(4)], x, y, G0, rng.choice([0, 0, 0, math.pi / 2 * 0]) + rng.normal(0, .008))
            if rng.uniform() < .65: spots.append((x + rng.uniform(-4, 4), y + rng.uniform(-6, 3)))
    roof.FAR = False; return np.array(spots)

EYES = ((60, -186), (34, -22))
# 一鏡到底: camera (x, y, z), look-at (x, y, z). Over the gate and the rock screen, past 沁芳亭, down the stream, across the pond, up to 大觀樓.
TAKE = [((4, -232, 52), (0, -120, 6)), ((3, -196, 34), (0, -96, 5)), ((3, -160, 20), (1, -76, 4)), ((9, -122, 14), (1, -76, 5)), ((15, -97, 7), (0, -74, 5)), ((13, -76, 4.4), (2, -52, 4)), ((3.5, -55, 3.6), (4, -28, 3.6)), ((4.4, -36, 5.4), (8, 0, 4)), ((7, -16, 4.6), (12, 24, 5)), ((8, 4, 3.2), (-10, 38, 6)), ((9, 24, 3.0), (-8, 52, 8)), ((12, 44, 4.5), (10, 86, 7)), ((11, 60, 9), (10, 104, 10)), ((10, 70, 17), (10, 130, 15)), ((10, 72, 23), (10, 139, 15))]
def track(n):
    """Camera and look-at for n frames: centripetal-ish spline, constant speed, eased at both ends."""
    P = np.array([(*a, *b) for a, b in TAKE], float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); u = np.linspace(0, len(P) - 1 - 1e-6, 4000); i = u.astype(int); t = (u - i)[:, None]; a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]; S = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3); L_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S[:, :3], axis=0), axis=1) / (6 + S[:-1, 2]) ** .8)]); w = np.linspace(0, 1, n); e = .12; w = np.where(w < e, w ** 2 / (2 * e), np.where(w > 1 - e, 1 - e - (1 - w) ** 2 / (2 * e) + 0, w - e / 2)) / (1 - e); return np.stack([np.interp(w * L_[-1], L_, S[:, k]) for k in range(6)], 1)
def build(coll, rng, near=14.0):
    if '全園' in bpy.data.collections: return bpy.data.collections['全園']  # several shots share one build
    t0 = time.time(); c = collection('全園', coll); C = compounds(rng); print(f'compounds {time.time() - t0:.0f}s')
    for k, col in C.items(): p = PL[k]; x, y = p['x'], -p['z']; inst(c, col, x, y, 0.0 if k in WET else LEVEL[k] - .02, p.get('rot') or 0)
    n, m = 700, 600; xs = np.concatenate([[-3300, -1500, -520, -400, -310], np.linspace(-235, 235, n), [310, 400, 520, 1500, 3300]]); ys = np.concatenate([[-420, -330, -260], np.linspace(-205, 205, m), [260, 330, 420, 560, 1500, 3300]]); X, Y = np.meshgrid(xs, ys, indexing='ij'); g = Builder('地形'); g.grid(np.stack([X, Y, height(X, Y)], -1), mats.park()); g.build(c); w = Builder('水面'); w.grid(np.stack([*np.meshgrid([-215, 215], [-175, 175], indexing='ij'), np.zeros((2, 2))], -1).astype(float), mats.water(), .5, False); w.build(c)
    r = Builder('甬路')
    for P in PATHS:
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.arange(0, s[-1], .8); Q = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1); k = np.ones(9) / 9
        if len(Q) > 20: Q[4:-4] = np.stack([np.convolve(Q[:, i], k, 'valid') for i in (0, 1)], 1)
        d = unit(np.gradient(Q, axis=0)); S = np.stack([-d[:, 1], d[:, 0]], 1); off = np.linspace(-1.05, 1.05, 5); E = Q[:, None] + S[:, None] * off[None, :, None]; Z = height(E[..., 0], E[..., 1]) + .07; ok = water(Q[:, 0], Q[:, 1]) > 1.1
        for j in np.split(np.arange(len(Q)), np.where(np.diff(ok.astype(int)) != 0)[0] + 1):
            if not ok[j[0]] or len(j) < 3: continue
            zc = Z[j][:, 2]; steep = np.abs(np.gradient(zc, .8)) > .20
            for q in np.split(np.arange(len(j)), np.where(np.diff(steep.astype(int)) != 0)[0] + 1):
                e = j[max(q[0] - 1, 0):q[-1] + 2]
                if len(e) < 2: continue
                if not steep[q[0]]: r.grid(np.concatenate([E[e], Z[e][..., None]], -1), mats.paving(), .5, True, True); continue
                z_ = Z[e][:, 2]; k = max(2, int(abs(z_[-1] - z_[0]) / .15)); T_ = np.interp(np.linspace(0, len(e) - 1, k), np.arange(len(e)), z_)
                for i, f in enumerate(np.linspace(0, len(e) - 1, k)):  # 石磴
                    m_ = np.array([np.interp(f, np.arange(len(e)), Q[e][:, a]) for a in (0, 1)]); sd = S[e[int(f)]]; run = .8 * (len(e) - 1) / k; r.beam((*(m_ - sd * 1.05), T_[i] - .08), (*(m_ + sd * 1.05), T_[i] - .08), run * 1.12, .20, mats.stone('grey'), bevel=.015, tint=rng.uniform())
    r.build(c); crossings(c, rng); W = Builder('園牆'); kit.garden_wall(W, (-4.5, 0), (4.5, 0), 0, rng, 3.4); W = W.build(new('_牆')); mountains(c); bpy.context.scene.render.use_simplify = True; bpy.context.scene.cycles.texture_limit_render = '1024'
    for a, b_, ax in (((-180, -150), (-10, -150), 0), ((10, -150), (180, -150), 0), ((-180, 150), (180, 150), 0), ((-180, -150), (-180, 150), 1), ((180, -150), (180, 150), 1)):
        a, b_ = V(*a), V(*b_); k = int(np.linalg.norm(b_ - a) / 9)
        for i in range(k):
            p, q = a + (b_ - a) * i / k, a + (b_ - a) * (i + 1) / k; e = (p + q) / 2
            if float(water(*e)) > 4: plants.put(c, W, (e[0], e[1], H(*e) - .1), ax * math.pi / 2, (np.linalg.norm(q - p) / 9, 1, 1))
    print(f'land {time.time() - t0:.0f}s')
    low = track(160); sight = np.concatenate([low[(low[:, 1] > -150) & (low[:, 1] < -78)][:, :2] * (1 - f) + np.array([[1, -76]]) * f for f in np.linspace(0, 1, 9)]); low = np.concatenate([low[(low[:, 2] < 16) & (low[:, 1] > -150)][:, :2], sight[::3]])
    def free(x, y, m):  # clearance mask for planting
        d = water(x, y) > max(m, .6); d &= (np.abs(np.abs(x) - 180) > 1.2 + m * .4) & (np.abs(np.abs(y) - 150) > 1.2 + m * .4)
        for k in FOOT: d &= rect(x, y, k) > m
        for k in WET: d &= np.hypot(x - PL[k]['x'], y + PL[k]['z']) > (9 if k in ('dicui', 'aojing', 'qinfangting') else 5) + m
        for P in PATHS: d &= seg(x, y, P) > 1.3 + m * .5
        for e in EYES: d &= np.hypot(x - e[0], y - e[1]) > near
        for e in low: d &= np.hypot(x - e[0], y - e[1]) > 5.5
        return d
    def sow(n, m, box=(-178, 178, -148, 148)): x, y = rng.uniform(box[0], box[1], n), rng.uniform(box[2], box[3], n); k = free(x, y, m); return x[k], y[k]
    def lay(src, x, y, lo, hi, sink=.1, tilt=.03): [plants.put(c, src[rng.integers(len(src))], (a, b_, z - sink), rng.uniform(0, 6.28), rng.uniform(lo, hi), rng.normal(0, tilt, 2)) for a, b_, z in zip(x, y, height(x, y))]
    T = plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0'); greener(T); PN = [plants.pine('園松%d' % i, i + 3, h, l, .008) for i, (h, l) in enumerate(((9.5, .28), (8, -.3), (11, .2)))]; WL = [plants.willow('園柳%d' % i, h, i + 3, 620) for i, h in enumerate((8.6, 7.6, 9.4))]; HT = [plants.haitang('園棠%d' % i, i + 4, 5.6, 6, None, 60, .2, 1.2) for i in range(2)]; XH = [plants.haitang('園杏%d' % i, i + 60, 5.4, 6, mats.xinghua(), 60, .04, 1.55) for i in range(2)]; HM = [plants.haitang('園梅', 80, 4.6, 6, mats.hongmei(), 70, 0, 1.5, .12)]; BB = [plants.bamboo('園竹%d' % i, i, h, .032, 2.4) for i, h in enumerate((9.5, 8.2, 10.4))]; SH = plants.scan('searsia_lucida', '_[a-e]_LOD0') + plants.scan('shrub_02'); GR = plants.scan('grass_medium_01', 'large|mid|tall'); RK = plants.scan('rock_moss_set_01') + plants.scan('rock_moss_set_02')
    x, y = sow(5200, 2.4); hz = hills(x, y); k = np.sin(x * .07 + 1) * np.sin(y * .06) + rng.normal(0, .45, len(x)); up = hz > 2.2; k = np.where(water(x, y) < 5.5, -.5, k); f = (~up) & (k > .12); lay(T, x[f], y[f], 1.5, 2.5); f = (~up) & (k < -.95); lay(WL, x[f][:60], y[f][:60], .9, 1.2); lay(PN, x[up], y[up], .7, 1.15); f = (~up) & (k > -.10) & (k < .0); lay(HT, x[f], y[f], .85, 1.15)
    x, y = sow(30000, .7); d = water(x, y); f = (d < 2.6) & (rng.uniform(size=len(x)) < .20); lay(WL, x[f], y[f], .85, 1.15); x, y = rng.uniform(-178, 178, 60000), rng.uniform(-148, 148, 60000); d = water(x, y); ok = (np.abs(d - .1) < .55) & (np.hypot(x, y + 76) > 17); lay(RK, x[ok][:2600], y[ok][:2600], .25, .75, .15, .2)
    x, y = sow(26000, .8); f = rng.uniform(size=len(x)) < .32 + .3 * (hills(x, y) > 1.5); lay(SH, x[f], y[f], .7, 1.5, .05); x, y = sow(26000, .3); lay(GR, x, y, 1.2, 2.4, .02); x, y = sow(60000, .25, (-26, 42, -146, 78)); tr = track(90); tr = tr[tr[:, 2] < 16]; f = np.min(np.hypot(x[:, None] - tr[None, :, 0], y[:, None] - tr[None, :, 1]), 1) < 21; lay(GR, x[f], y[f], .8, 1.7, .02); print('near grass', int(f.sum()))
    q = PL['xiaoxiang']; u, v = rng.uniform(-22, 22, 2600), rng.uniform(-22, 22, 2600); f = (np.abs(u) > 1.4) & ~((np.abs(u) < 7.4) & (v > -2.2) & (v < 10)) & (np.abs(np.abs(u) - 13) > .6) & (np.abs(v + 15) > .7) & (water(q['x'] + u, -q['z'] + v) > 1); u, v = u[f][:1300], v[f][:1300]; lay(BB, q['x'] + u, -q['z'] + v, .75, 1.1, .05)
    q = PL['daoxiang']; u, v = rng.uniform(-34, 34, 900), rng.uniform(-10, 36, 900); a = q['rot']; x, y = q['x'] + u * math.cos(a) - v * math.sin(a), -q['z'] + u * math.sin(a) + v * math.cos(a); f = ~((np.abs(u) < 18) & (v < 14)) & (water(x, y) > 1.2) & (np.abs(x) < 178); lay(XH, x[f][:260], y[f][:260], .8, 1.2)
    q = PL['longcui']; a = np.linspace(0, 6.28, 17)[:-1]; pts = [(u, v) for u, v in [(-9, -8), (-5.5, -9), (6, -8.5), (10, -9.5), (-13, -9), (14, -7), (-6, 2), (6, 2.4), (-9, 5), (-3.6, 3.5), (3.8, 6), (-10, -1.5)]]; lay(HM, q['x'] + np.array([p[0] for p in pts], float), -q['z'] + np.array([p[1] for p in pts], float), .9, 1.2)
    q = PL['yihong']; B = [plants.banana('園蕉', 2, 3.0)]; lay(B, q['x'] + V(5.5, 6.8, 4.6, 6.2), -q['z'] + V(6, 7.4, 7.8, 9.4), .9, 1.15); lay([HT[0]], q['x'] + V(-5), -q['z'] + V(6), 1.2, 1.25)
    e = PL['zhengdian']; lay(PN, e['x'] + V(-14, 14.5, -31, 31, -17, 17.5), -e['z'] + V(-13, -12.5, -6, -4, 8, 8.5), .95, 1.3); L_ = []
    for cx, cy, rx, ry, k in ((-6, 22, 15, 6, 900), (38, 24, 16, 7, 1000), (-34, 48, 9, 8, 500), (52, 42, 12, 8, 700), (12, 62, 15, 5, 700), (10, -69, 4, 4, 90), (-10, -84, 3, 3, 60)): a, r_ = rng.uniform(0, 6.283, k), np.sqrt(rng.uniform(0, 1, k)); x, y = cx + rx * r_ * np.cos(a), cy + ry * r_ * np.sin(a); ok = (water(x, y) < -.8) & (np.hypot(x - 20, y - 16) > 6.5) & ~((np.abs(x + 26) < 8) & (np.abs(y - 36) < 7)); L_ += list(zip(x[ok], y[ok]))
    plants.lotus_bed(c, L_, rng, .6); [plants.put(c, T[i % len(T)], (a, b_, G0), rng.uniform(0, 6.28), rng.uniform(1.3, 2.3)) for i, (a, b_) in enumerate(city(c, rng))]
    print(f'planted {time.time() - t0:.0f}s, {len(c.objects)} objects'); return c
