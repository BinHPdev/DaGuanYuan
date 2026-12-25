"""Overview of the continuous garden for web/src/film/garden.js, made from whichever tiles are baked.
Run: Blender -b --factory-startup -P film/web/yuan_index.py   Output: web/public/film/yuan/{index.json,land.bin,trees.bin,land.webp,land_l.webp,depth.webp}"""
import sys, os, json, math; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, ROOT)
import bpy, numpy as np
from film.world import yuan as Y, garden as G
from film.web.places import DAY
OUT = os.path.join(ROOT, 'web/public/film/yuan'); tiles = [t for t in Y.TILES if os.path.exists(f'{OUT}/{t}/scene.json')]; assert tiles, 'no tile baked yet'
def save(a, name, q=90):
    h, w = a.shape[:2]; b = np.ones((h, w, 4), 'f4'); b[..., :3] = a; im = bpy.data.images.new(name, w, h, alpha=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(b.ravel()); im.file_format = 'WEBP'; im.filepath_raw = f'{OUT}/{name}.webp'; im.save(quality=q); bpy.data.images.remove(im)
def read(p, n):
    im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; im.scale(n, n); a = np.empty(n * n * 4, 'f4'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(n, n, 4)[..., :3]
X0, Y0, NX, NY, S = Y.X_, Y.Y_, Y.NX, Y.NY, Y.SIDE_
# ground: heights every 2 m, colour and light mosaics
g = 2.0; nx, ny = int(NX * S / g) + 1, int(NY * S / g) + 1; X, Q = np.meshgrid(X0 + np.arange(nx) * g, Y0 + np.arange(ny) * g); np.round((Y.height(X, Q) + 10) * 1000).astype('<u2').tofile(f'{OUT}/land.bin')
n = 160; col, lig = np.full((NY * n, NX * n, 3), np.nan, 'f4'), np.full((NY * n, NX * n, 3), np.nan, 'f4')
for t in tiles: i, j = int(t[1]), int(t[2]); s = np.s_[j * n:(j + 1) * n, i * n:(i + 1) * n]; col[s] = read(f'{OUT}/{t}/ground.webp', n); lig[s] = read(f'{OUT}/{t}/ground_l.webp', n)
for a, f in ((col, 'land'), (lig, 'land_l')): m = np.isnan(a[..., 0]); a[m] = np.nanmean(a, (0, 1)); save(a, f)
d = .3; dx, dy = round(NX * S / d), round(NY * S / d); X, Q = np.meshgrid(X0 + (np.arange(dx) + .5) * d, Y0 + (np.arange(dy) + .5) * d); z = np.where(G.water(X, Q) < 1, Y.height(X, Q), 1.); save(np.repeat(np.clip(-z / 2.2, 0, 1)[..., None], 3, 2), 'depth')
# weeds out, garden shrubs in: tiles baked before the change are put right in place, no plant needs a new bake for it
import hashlib; from film.lib import plants
key = lambda n: hashlib.md5(n.encode()).hexdigest()[:10]; keys = lambda mid, pat='.*': [key(o.data.name) for o in plants.scan(mid, pat)]; there = lambda K: [k for k in K if os.path.exists(f'{OUT}/common/{k}.json')]
WEED = set(keys('weed_plant_02') + keys('grass_medium_01') + keys('grass_medium_02')); WILD = set(keys('searsia_lucida') + keys('shrub_02') + keys('shrub_03') + keys('shrub_04')); SHRUB = there([key(n) for n in ('黃楊0', '杜鵑0', '黃楊1', '黃楊0', '杜鵑1', '黃楊1')]); SEDGE = there([key('書帶草%d' % i) for i in range(3)]); assert len(SEDGE) == 3 and len(SHRUB) == 6, 'bake y30 first'
FERN = set(keys('fern_02'))
def inside(a): return np.any([Y.rect_yard(a[:, 0], -a[:, 2], k) for k in Y.YARD] + [Y.rect(a[:, 0], -a[:, 2], 'daoxiang') < 0], 0)   # within a court; everywhere else there is mown lawn
def off_road(a): return np.min([G.seg(a[:, 0], -a[:, 2], P) for P in Y.ROADS + Y.LINKS], 0)
def weed(t):
    J = json.load(open(f'{OUT}/{t}/scene.json')); raw = open(f'{OUT}/{t}/scene.bin', 'rb').read(); E = {}; n = 0
    if not any(e['p'] in WEED | WILD for e in J['instances']): return 0
    for e in J['instances']:
        a = np.frombuffer(raw, '<f4', e['m'][1] * 9, e['m'][0]).reshape(-1, 9).copy()
        if e['p'] in WEED: n += len(a); rng = np.random.default_rng(len(a)); a = a[inside(a) & (rng.uniform(size=len(a)) < .45)]; a[:, 7] = rng.uniform(.75, 1.15, len(a)); [E.setdefault(SEDGE[i], []).append(a[i::3]) for i in range(3)]   # inside the courts: cushions of 書帶草 where the weeds stood
        elif e['p'] in FERN and t != 'y30': rng = np.random.default_rng(len(a)); a = a[inside(a) | (off_road(a) > 6) & (rng.uniform(size=len(a)) < .35)]; E.setdefault(e['p'], []).append(a)   # none by the roads
        elif e['p'] in WILD: n += len(a); a = a[~(Y.rect_yard(a[:, 0], -a[:, 2], 'hengwu') | Y.rect_yard(a[:, 0], -a[:, 2], 'xiaoxiang'))]; a[:, 7] = np.clip(a[:, 7], .8, 1.25); h = (np.abs(a[:, 0] * 7 + a[:, 2] * 3)).astype(int) % 6; h[(Y.rect(a[:, 0], -a[:, 2], 'daoxiang') < 3) & np.isin(h, (1, 4))] = 0; [E.setdefault(SHRUB[i], []).append(a[h == i]) for i in range(6)]   # 稻香村 keeps plain green hedges; 蘅蕪苑 has no flower or tree, 「一株花木也無」, nor do any grow under the bamboo
        else: E.setdefault(e['p'], []).append(a)
    B = bytearray(raw); L = []
    for p, v in E.items():
        a = np.concatenate(v)
        if p in SEDGE or p in SHRUB:   # nothing on the roads
            d = np.full(len(a), 99.); [np.minimum(d, G.seg(a[:, 0], -a[:, 2], P), out=d) for P in Y.ROADS + Y.LINKS]; a = a[d > (1.4 if p in SEDGE else 2.1)]
        if len(a): L.append(dict(p=p, m=[len(B), len(a)])); B += a.astype('<f4').tobytes()
    J['instances'] = L
    for name, data in (('scene.bin', bytes(B)), ('scene.json', json.dumps(J, ensure_ascii=False, separators=(',', ':')).encode())): open(f'{OUT}/{t}/{name}.new', 'wb').write(data)
    for name in ('scene.bin', 'scene.json'): os.replace(f'{OUT}/{t}/{name}.new', f'{OUT}/{t}/{name}')
    return n
def ways():
    """Middle lines of the paved roads as yuan.roads lays them, and the landings."""
    L = []
    for P in Y.ROADS + Y.LINKS:
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.linspace(0, s[-1], max(3, int(s[-1] / .6))); Q = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1); k = np.ones(13) / 13
        if len(Q) > 28: Q[6:-6] = np.stack([np.convolve(Q[:, i], k, 'valid') for i in (0, 1)], 1)
        L.append(Q)
    return L, Y.landings()
def bury(t, by=.09):
    """The ground is a lattice of 0.4 m and on uneven slopes it came up between the slabs as patches of grass: under the paving it is pressed down. Once for each baked tile."""
    J = json.load(open(f'{OUT}/{t}/scene.json')); m = J['meshes'].get('ground')
    if not m or m.get('buried'): return 0
    f = open(f'{OUT}/{t}/scene.bin', 'r+b'); f.seek(m['v'][0]); v = np.frombuffer(f.read(28 * m['v'][1]), np.dtype([('p', '<u2', 4), ('r', 'u1', 20)])).copy(); q = v['p'][:, :3] / 65535 * m['size'] + m['lo']; x, y = q[:, 0], -q[:, 2]; k = np.zeros(len(q), bool); L, hub = ways()
    for Q in L:
        d = Q[1:] - Q[:-1]; n = (d ** 2).sum(1)
        for a, e, w in zip(Q[:-1], d, n): u = ((x - a[0]) * e[0] + (y - a[1]) * e[1]) / w; k |= (u >= 0) & (u <= 1) & (np.hypot(x - a[0] - u * e[0], y - a[1] - u * e[1]) < 1.02)
    for h in hub: k |= np.hypot(x - h[0], y - h[1]) < 2.4
    k &= (G.water(x, y) > 1.75) & ~Y.paved(x, y)
    if k.any():   # the box of the mesh is let down a little to make room
        lo = m['lo'][1] - by; size = m['size'][1] + by; h = q[:, 1] - by * k; v['p'][:, 1] = np.clip(np.round((h - lo) / size * 65535), 0, 65535); f.seek(m['v'][0]); f.write(v.tobytes()); m['lo'][1], m['size'][1] = lo, size
    f.close(); m['buried'] = 1; open(f'{OUT}/{t}/scene.json.new', 'w').write(json.dumps(J, ensure_ascii=False, separators=(',', ':'))); os.replace(f'{OUT}/{t}/scene.json.new', f'{OUT}/{t}/scene.json')
    return int(k.sum())
print('ground pressed down under the roads', {t: n for t in tiles if (n := bury(t))})
print('weeded', {t: n for t in tiles if (n := weed(t))})
MOSS = set(keys('rock_moss_set_01') + keys('rock_moss_set_02'))
def boulders(t):
    """Brown field stones outside the courts go: lake stone takes their place."""
    J = json.load(open(f'{OUT}/{t}/scene.json')); f = f'{OUT}/{t}/scene.bin'; n = 0; L = []; green = {key('岸葦%d' % i): key('青葦%d' % i) for i in range(2)}   # and the reeds are in leaf
    for e in J['instances']: n += e['p'] in green; e['p'] = green.get(e['p'], e['p'])
    with open(f, 'r+b') as h:
        for e in J['instances']:
            if e['p'] in FERN and t in ('y11', 'y12', 'y01', 'y02'):   # no ferns before the farm gate
                h.seek(e['m'][0]); a = np.frombuffer(h.read(e['m'][1] * 36), '<f4').reshape(-1, 9); b = a[Y.rect(a[:, 0], -a[:, 2], 'daoxiang') > 0]; n += len(a) - len(b); h.seek(e['m'][0]); h.write(b.tobytes()); e['m'][1] = len(b)
            if e['p'] in MOSS:
                h.seek(e['m'][0]); a = np.frombuffer(h.read(e['m'][1] * 36), '<f4').reshape(-1, 9); b = a[inside(a)]; n += len(a) - len(b); h.seek(e['m'][0]); h.write(b.tobytes()); e['m'][1] = len(b)
            if e['p'] in SEDGE:   # no tufts on the track through the fields of 稻香村, nor among the crops
                h.seek(e['m'][0]); a = np.frombuffer(h.read(e['m'][1] * 36), '<f4').reshape(-1, 9); u, v = G.local(a[:, 0], -a[:, 2], G.PL['daoxiang']); b = a[~((v < -5.5) & (v > -24) & (np.abs(u) < 19) | (v <= 9) & (v > -24) & (np.abs(u) < 1.9))]; n += len(a) - len(b); h.seek(e['m'][0]); h.write(b.tobytes()); e['m'][1] = len(b)
            if e['p'] in SHRUB:   # nor a shrub on a landing
                h.seek(e['m'][0]); a = np.frombuffer(h.read(e['m'][1] * 36), '<f4').reshape(-1, 9); b = a[np.min([np.hypot(a[:, 0] - q[0], a[:, 2] + q[1]) for q in Y.landings()], 0) > 3.5]; b = b[off_road(b) > 2.1] if len(b) else b; n += len(a) - len(b); h.seek(e['m'][0]); h.write(b.tobytes()); e['m'][1] = len(b)
            if e['m'][1]: L.append(e)
    if n: J['instances'] = L; open(f'{OUT}/{t}/scene.json.new', 'w').write(json.dumps(J, ensure_ascii=False, separators=(',', ':'))); os.replace(f'{OUT}/{t}/scene.json.new', f'{OUT}/{t}/scene.json')
    return n
print('boulders', sum(boulders(t) for t in tiles))
for f in os.listdir(OUT + '/common'):   # bark of an early bake, still without its fine grain
    if f.endswith('.json') and '"bark"' in (s := open(f'{OUT}/common/{f}').read()):
        J = json.loads(s); m = J['materials'].get('bark')
        if m and 'detail' not in m: m.update(rough=.9, detail='../common/bark_d.webp', detailN='../common/bark_dn.webp'); json.dump(J, open(f'{OUT}/common/{f}', 'w'), separators=(',', ':'))
# stonework along the roads, on the heights of the baked floors
from film.web import props, shore
from film.world import zha
floor, STAND = props.Floor(OUT, tiles), []
for t in tiles:
    b = open(f'{OUT}/{t}/scene.bin', 'rb').read()
    for e in floor.J[t]['instances']:
        far = json.load(open(f"{OUT}/common/{e['p']}.json"))['far']; a = np.frombuffer(b, '<f4', e['m'][1] * 9, e['m'][0]).reshape(-1, 9)
        if far > 1000 or e['p'] in SHRUB: STAND.append(np.stack([a[:, 0], -a[:, 2], np.full(len(a), .45) if far > 1000 else .6 * a[:, 7]], 1))
LAID = props.lay(floor, STAND := np.concatenate(STAND)); STAND = np.concatenate([STAND, [(o[0], o[1], .8) for k in ('石凳', '石燈') for o in LAID[k]]])
LAID.update(shore.lay(floor, STAND, props.quat, props.frame, lambda x, y: np.min([G.seg(x, y, P) for P in Y.ROADS + Y.LINKS], 0))); floor.save(); TREES = {k: LAID.pop(k) for k in list(LAID) if k[0] == '園'}; print('trees set', {k: len(v) for k, v in TREES.items()}); shore.write(OUT, json.load(open(f'{OUT}/{tiles[0]}/scene.json'))['sky0'], props.key); props.write(OUT, json.load(open(f'{OUT}/{tiles[0]}/scene.json'))['sky0']); print('stonework', {k: len(v) for k, v in LAID.items()})
# a short lawn, and 書帶草 edging every road
def turf(t):
    b, rng = Y.box(t), np.random.default_rng(900 + Y.TILES.index(t)); x, y = rng.uniform(b[0], b[1], 70000), rng.uniform(b[2], b[3], 70000); r = np.full(len(x), 99.)
    for P in Y.ROADS + Y.LINKS + list(G.PATHS): r = np.minimum(r, G.seg(x, y, P))
    ok = (r > 1.75) & (G.water(x, y) > .3) & (rng.uniform(size=len(x)) < np.clip(1.25 - r / 11, .10, .85))
    for k in G.FOOT: ok &= Y.rect(x, y, k) > (.3 if k != 'zhengmen' else -99)
    q = G.PL['zhengmen']; u, v = x - q['x'], y + q['z']; ok &= ~((np.abs(u) < 7.4) & (v > -31) & (v < 11)) & ~((np.abs(u) < 34) & (v > .2) & (v < 42)) & ~Y.paved(x, y) & (Y.hollow(x, y) > .2)
    x, y = x[ok], y[ok]; n = len(x); ex, ey = Y.edging(b, rng); m = len(ex); x, y = np.concatenate([x, ex]), np.concatenate([y, ey]); z = Y.height(x, y); L = read(f'{OUT}/{t}/ground_l.webp', 256).mean(-1) ** 2 * 3 / sky0; g_ = np.clip(L[((y - b[2]) / 60 * 256).astype(int).clip(0, 255), ((x - b[0]) / 60 * 256).astype(int).clip(0, 255)], .25, 1.25); a = rng.uniform(0, 6.283, n + m); kind = np.concatenate([rng.integers(0, len(GR), n), len(GR) + rng.integers(0, 3, m)])
    q = np.stack([x, z - .015, -y, 0 * x, np.sin(a / 2), 0 * x, np.cos(a / 2), np.concatenate([rng.uniform(.55, .95, n), rng.uniform(.8, 1.2, m)]), g_], 1).astype('<f4'); B, E = bytearray(), []
    for i, p in enumerate(GR + SEDGE): s = q[kind == i]; E.append(dict(p=p, off=len(B), n=len(s))); B += s.tobytes()
    for k, v in LAID.items():
        v = [o for o in v if b[0] <= o[0] < b[1] and b[2] <= o[1] < b[3]]
        near = lambda x, y, w=np.linspace(0, 6.283, 13)[:-1]: np.percentile(L[((y - b[2] + 2.7 * np.sin(w)) / 60 * 256).astype(int).clip(0, 255), ((x - b[0] + 2.7 * np.cos(w)) / 60 * 256).astype(int).clip(0, 255)], 65)   # the ground is dark under the paving: take the light beside the road
        if v: s = np.array([(o[0], o[2], -o[1], *o[3], o[4] if len(o) > 4 else 1., float(np.clip(near(o[0], o[1]), .35, 1.1))) for o in v], '<f4'); E.append(dict(p=props.key(k), off=len(B), n=len(s))); B += s.tobytes()
    open(f'{OUT}/{t}/turf.bin', 'wb').write(B); return [e for e in E if e['n']]
sky0 = json.load(open(f'{OUT}/{tiles[0]}/scene.json'))['sky0']; GR = there(keys('grass_medium_01', 'large')); TURF = {t: turf(t) for t in tiles}; print('turf', len(GR), 'kinds', sum(e['n'] for v in TURF.values() for e in v))
# trees and other plants seen from any distance
big, blob, T = {}, bytearray(), []
for t in tiles:
    J = json.load(open(f'{OUT}/{t}/scene.json')); b = open(f'{OUT}/{t}/scene.bin', 'rb').read()
    for e in J['instances']:
        if e['p'] not in big: big[e['p']] = (json.load(open(f"{OUT}/common/{e['p']}.json"))['far'] > 1000, [])
        if big[e['p']][0]: big[e['p']][1].append(b[e['m'][0]:e['m'][0] + e['m'][1] * 36])
for k, v in TREES.items(): big.setdefault(key(k), (True, []))[1].append(np.array([(o[0], o[2], -o[1], *o[3], o[4], 1.) for o in v], '<f4').tobytes())
def headroom(p):
    """The same willow with its strands cut at head height, for trees that stand over a road."""
    J = json.load(open(f'{OUT}/common/{p}.json')); raw = bytearray(open(f'{OUT}/common/{p}.bin', 'rb').read()); D = np.dtype([('p', '<u2', 4), ('u', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('l', 'u1', 4)])
    for L in J['lods']:
        for k, mat in L:
            m = J['meshes'][k]; v = np.frombuffer(bytes(raw[m['v'][0]:m['v'][0] + 28 * m['v'][1]]), D)['p'][:, :3] / 65535 * m['size'] + m['lo']; i = np.frombuffer(bytes(raw[m['i'][0]:m['i'][0] + 4 * m['i'][1]]), '<u4').reshape(-1, 3)
            q = v[i].mean(1); cut = 2.75 + .45 * np.sin(q[:, 0] * 3.1 + 1.3 * np.sin(q[:, 2] * 2.3)) * np.sin(q[:, 2] * 3.7); i = i[(v[i][:, :, 1].min(1) > cut) | (np.hypot(q[:, 0], q[:, 2]) < 1.1) & (mat != 'willow_leaf')]; raw[m['i'][0]:m['i'][0] + i.size * 4] = i.astype('<u4').tobytes(); m['i'] = [m['i'][0], int(i.size)]
    open(f'{OUT}/common/{p}h.bin', 'wb').write(raw); json.dump(J, open(f'{OUT}/common/{p}h.json', 'w'), separators=(',', ':')); return p + 'h'
OVER = Y.ROADS + Y.LINKS + [np.array(q, float) + (G.PL['zhedai']['x'], -G.PL['zhedai']['z']) for q in [G.ZHEDAI]] + [np.array(q, float) + (G.PL['ouxiang']['x'], -G.PL['ouxiang']['z']) for q in G.GALLERIES] + [np.array([(1.5, -119.5), (0, -60)])]
for p in [p for p, (far, L) in big.items() if far and 'willow_leaf' in json.load(open(f'{OUT}/common/{p}.json'))['materials']]:
    a = np.frombuffer(b''.join(big[p][1]), '<f4').reshape(-1, 9); near = np.min([G.seg(a[:, 0], -a[:, 2], P) for P in OVER], 0) < 5.6 * a[:, 7]; big[p] = (True, [a[~near].tobytes()]); print('willow', p, len(a), 'over a road', int(near.sum()))
    if near.any(): big[headroom(p)] = (True, [a[near].tobytes()])
big = {p: q for p, q in big.items() if not q[0] or sum(map(len, q[1]))}
for p, (far, L) in big.items():
    if far: b = b''.join(L); T.append(dict(p=p, off=len(blob), n=len(b) // 36)); blob += b
open(f'{OUT}/trees.bin', 'wb').write(blob)
# ridges on the horizon, north and west, as in the film's aerial view
a, r = np.meshgrid(np.linspace(-.5, math.pi + .6, 260), np.linspace(520, 2400, 36), indexing='ij'); x, y = r * np.cos(a), r * np.sin(a); f = sum(np.abs(np.sin(x * k * .0021 + i * 1.7 + 1.3 * np.sin(y * k * .0017 + i)) * np.cos(y * k * .0019 - i * 2.1 + .9 * np.sin(x * k * .0023))) ** .8 / k for i, k in enumerate((1, 2.1, 4.3, 8.9, 18))); z = -4 + 150 * f * G.sm((r - 540) / 1500)
_, rot, sun = DAY; az, el = math.radians(sun[0]), math.radians(sun[1])
spots = [  # id, name, x, z, yaw, line from the novel
    ('zhengmen', '正門', 0, 169, 0, '只見迎面一帶翠嶂擋在前面。'), ('qinfang', '沁芳亭', .4, 101, 0, '白石為欄，環抱池沿，石橋三港，獸面銜吐。橋上有亭。'), ('xiaoxiang', '瀟湘館', -58, 76, 0, '只見兩邊翠竹夾路，土地下蒼苔布滿，中間羊腸一條石子漫的路。'), ('yihong', '怡紅院', 98, 53.5, math.pi, '院中點襯幾塊山石，一邊种著數本芭蕉，那一邊乃是一棵西府海棠，其勢若傘。'),
    ('xingqin', '省親別墅', 10, -76, 0, '正面現出一座玉石牌坊來，上面龍蟠螭護，玲瓏鑿就。'), ('hengwu', '蘅蕪苑', -114.1, -65.4, -0.06, ''), ('daoxiang', '稻香村', -115.8, 44.5, .25, ''), ('ouxiang', '藕香榭', -29.6, -8.6, 0, ''), ('longcui', '櫳翠庵', 41, 42.5, 0, ''), ('qiushuang', '秋爽齋', 87, -14, -math.pi / 2, ''), ('zhuijin', '紫菱洲', 46, -75.5, math.pi, ''), ('liaofeng', '暖香塢', -80, -20.6, 0, ''), ('tubi', '凸碧山莊', -40, -72, 0.4, ''), ('jiayin', '嘉蔭堂', -26, -66.8, 0, '嘉蔭堂前月台上，焚著斗香，秉著風燭，陳獻著瓜餅及各色果品。'), ('aojing', '凹晶溪館', -27, -39.8, 0.39, '因洼而近水，故顏其額曰“凹晶溪館”。'), ('luxue', '蘆雪庵', -40, 7, 0, '一帶幾間，茅檐土壁，槿篱竹牖，推窗便可垂釣，四面都是蘆葦掩覆。'), ('dicui', '滴翠亭', 19.6, 8, 0, ''), ('zha', '沁芳閘', 151.6, -119, -1.0, '見水如晶帘一般奔入。原來這橋便是通外河之閘，引泉而入者。')]
ROOMS = {}
for t in tiles:
    for r in json.load(open(f'{OUT}/{t}/scene.json')).get('rooms', []): ROOMS[r['name'], round(r['at'][0]), round(r['at'][1])] = r
def lum(r):
    """Mean light falling on what stands in a room, from the baked files: how far the eye opens up in there."""
    s = w = 0.; X, Z, y0 = r['at'][0], -r['at'][1], r['at'][2]; c, e = r['u']
    for t in tiles:
        b = Y.box(t); q = r['half'][0] + 1
        if not (b[0] - q < r['at'][0] < b[1] + q and b[2] - q < r['at'][1] < b[3] + q): continue
        J = json.load(open(f'{OUT}/{t}/scene.json')); f = np.memmap(f'{OUT}/{t}/scene.bin', 'u1', 'r')
        for k, m in J['meshes'].items():
            if k[0] != '室' or 'glow' in k: continue
            v = np.frombuffer(f[m['v'][0]:m['v'][0] + 28 * m['v'][1]].tobytes(), np.dtype([('p', '<u2', 4), ('u', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('l', 'u1', 4)])); i = np.frombuffer(f[m['i'][0]:m['i'][0] + 4 * m['i'][1]].tobytes(), '<u4').reshape(-1, 3); p = v['p'][:, :3] / 65535 * m['size'] + m['lo']; P = p[i]; a = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); g = P.mean(1); dx, dy = g[:, 0] - X, Z - g[:, 2]; ok = (np.abs(dx * c + dy * e) < r['half'][0]) & (np.abs(dy * c - dx * e) < r['half'][1]) & (g[:, 1] > y0 - .05) & (g[:, 1] < y0 + r['h'])
            L = ((v['l'][:, :3] / 255.) ** 2 * J['materials'][k].get('range', 3)) @ np.array([.2126, .7152, .0722]); s += (L[i].mean(1) * a * ok).sum(); w += (a * ok).sum()
    return round(float(s / w), 5) if w else None
for r in ROOMS.values(): r['lum'] = lum(r); print('room', r['name'], r['lum'])
C = json.load(open(f'{OUT}/{tiles[0]}/scene.json'))
json.dump(dict(range=C['range'], sky0=C['sky0'], exposure=1.15, falls=[[round(float(v), 3) for v in (x, -y, -math.cos(a), math.sin(a), w, h)] for x, y, a, w, h in zha.falls()], rooms=list(ROOMS.values()), haze=[40, 520, .50, .56, .60, .34], sun=C['sun'], courts=[dict(at=[PL['x'], PL['z']], rot=PL.get('rot') or 0, box=Y.YARD[k][:3]) for k in Y.YARD for PL in [G.PL[k]]], tiles={t: dict(box=Y.box(t), turf=TURF[t]) for t in tiles}, land=dict(x0=X0, y0=Y0, nx=nx, ny=ny, g=g), depth=dict(x0=X0, y0=Y0, nx=dx, ny=dy, g=d), trees=T, ridge=dict(n=x.shape[0], m=x.shape[1], p=np.round(np.stack([x, z, -y], -1), 1).ravel().tolist()), spots=[dict(id=i, name=n_, at=[x_, z_, round(w, 3)], text=s) for i, n_, x_, z_, w, s in spots]), open(f'{OUT}/index.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('INDEX', len(tiles), 'tiles', sum(t['n'] for t in T), 'trees')
