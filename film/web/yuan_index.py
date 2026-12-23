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
# turf where people walk, thick beside the roads
def turf(t):
    b, rng = Y.box(t), np.random.default_rng(900 + Y.TILES.index(t)); x, y = rng.uniform(b[0], b[1], 70000), rng.uniform(b[2], b[3], 70000); r = np.full(len(x), 99.)
    for P in Y.ROADS + list(G.PATHS): r = np.minimum(r, G.seg(x, y, P))
    patchy = .75 + .45 * np.sin(x * .9 + 1.3 * np.sin(y * .6)) * np.sin(y * 1.1 + np.sin(x * .5)); ok = (r > 1.5) & (G.water(x, y) > .3) & (rng.uniform(size=len(x)) < np.clip(1.3 - r / 12, .12, .8) * patchy)
    for k in G.FOOT: ok &= Y.rect(x, y, k) > (.3 if k != 'zhengmen' else -99)
    ok &= ~((np.abs(x) < 7.2) & (y > -178) & (y < -137)) & ~Y.paved(x, y) & (Y.hollow(x, y) > .2)
    x, y = x[ok], y[ok]; z = Y.height(x, y); n = len(x); L = read(f'{OUT}/{t}/ground_l.webp', 256).mean(-1) ** 2 * 3 / sky0; g_ = np.clip(L[((y - b[2]) / 60 * 256).astype(int).clip(0, 255), ((x - b[0]) / 60 * 256).astype(int).clip(0, 255)], .25, 1.25); a = rng.uniform(0, 6.283, n); kind = rng.integers(0, len(GR), n)
    q = np.stack([x, z - .015, -y, 0 * x, np.sin(a / 2), 0 * x, np.cos(a / 2), rng.uniform(.8, 1.9, n), g_], 1).astype('<f4'); B, E = bytearray(), []
    for i, p in enumerate(GR): s = q[kind == i]; E.append(dict(p=p, off=len(B), n=len(s))); B += s.tobytes()
    open(f'{OUT}/{t}/turf.bin', 'wb').write(B); return [e for e in E if e['n']]
sky0 = json.load(open(f'{OUT}/{tiles[0]}/scene.json'))['sky0']; from film.lib import plants; import hashlib
GR = [p for p in (hashlib.md5(o.data.name.encode()).hexdigest()[:10] for o in plants.scan('grass_medium_01', 'large|mid|tall') + plants.scan('grass_medium_02')) if os.path.exists(f'{OUT}/common/{p}.json')]; TURF = {t: turf(t) for t in tiles}; print('turf', len(GR), 'kinds', sum(e['n'] for v in TURF.values() for e in v))
# trees and other plants seen from any distance
big, blob, T = {}, bytearray(), []
for t in tiles:
    J = json.load(open(f'{OUT}/{t}/scene.json')); b = open(f'{OUT}/{t}/scene.bin', 'rb').read()
    for e in J['instances']:
        if e['p'] not in big: big[e['p']] = (json.load(open(f"{OUT}/common/{e['p']}.json"))['far'] > 1000, [])
        if big[e['p']][0]: big[e['p']][1].append(b[e['m'][0]:e['m'][0] + e['m'][1] * 36])
for p, (far, L) in big.items():
    if far: b = b''.join(L); T.append(dict(p=p, off=len(blob), n=len(b) // 36)); blob += b
open(f'{OUT}/trees.bin', 'wb').write(blob)
# ridges on the horizon, north and west, as in the film's aerial view
a, r = np.meshgrid(np.linspace(-.5, math.pi + .6, 260), np.linspace(520, 2400, 36), indexing='ij'); x, y = r * np.cos(a), r * np.sin(a); f = sum(np.abs(np.sin(x * k * .0021 + i * 1.7 + 1.3 * np.sin(y * k * .0017 + i)) * np.cos(y * k * .0019 - i * 2.1 + .9 * np.sin(x * k * .0023))) ** .8 / k for i, k in enumerate((1, 2.1, 4.3, 8.9, 18))); z = -4 + 150 * f * G.sm((r - 540) / 1500)
_, rot, sun = DAY; az, el = math.radians(sun[0]), math.radians(sun[1])
spots = [  # id, name, x, z, yaw, line from the novel
    ('zhengmen', '正門', 0, 169, 0, '只見迎面一帶翠嶂擋在前面。'), ('qinfang', '沁芳亭', .4, 101, 0, '白石為欄，環抱池沿，石橋三港，獸面銜吐。橋上有亭。'), ('xiaoxiang', '瀟湘館', -58, 76, 0, '只見兩邊翠竹夾路，土地下蒼苔布滿，中間羊腸一條石子漫的路。'), ('yihong', '怡紅院', 98, 53.5, math.pi, '院中點襯幾塊山石，一邊种著數本芭蕉，那一邊乃是一棵西府海棠，其勢若傘。'),
    ('xingqin', '省親別墅', 10, -76, 0, '正面現出一座玉石牌坊來，上面龍蟠螭護，玲瓏鑿就。'), ('hengwu', '蘅蕪苑', -110.4, -85.2, .4, ''), ('daoxiang', '稻香村', -115.8, 44.5, .25, ''), ('ouxiang', '藕香榭', -29.6, -8.6, 0, ''), ('longcui', '櫳翠庵', 41, 42.5, 0, ''), ('qiushuang', '秋爽齋', 87, -14, -math.pi / 2, ''), ('zhuijin', '紫菱洲', 46, -75.5, math.pi, ''), ('liaofeng', '暖香塢', -80, -20.6, 0, ''), ('tubi', '凸碧山莊', -46, -83, .3, ''), ('jiayin', '嘉蔭堂', -26, -66.8, 0, '嘉蔭堂前月台上，焚著斗香，秉著風燭，陳獻著瓜餅及各色果品。'), ('aojing', '凹晶溪館', -34.5, -57.4, .31, '因洼而近水，故顏其額曰“凹晶溪館”。'), ('luxue', '蘆雪庵', -40, 7, 0, '一帶幾間，茅檐土壁，槿篱竹牖，推窗便可垂釣，四面都是蘆葦掩覆。'), ('dicui', '滴翠亭', 19.6, 8, 0, ''), ('zha', '沁芳閘', 150, -113, -.82, '')]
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
json.dump(dict(range=C['range'], sky0=C['sky0'], exposure=1.15, rooms=list(ROOMS.values()), haze=[40, 520, .50, .56, .60, .34], sun=C['sun'], courts=[dict(at=[PL['x'], PL['z']], rot=PL.get('rot') or 0, box=Y.YARD[k][:3]) for k in Y.YARD for PL in [G.PL[k]]], tiles={t: dict(box=Y.box(t), turf=TURF[t]) for t in tiles}, land=dict(x0=X0, y0=Y0, nx=nx, ny=ny, g=g), depth=dict(x0=X0, y0=Y0, nx=dx, ny=dy, g=d), trees=T, ridge=dict(n=x.shape[0], m=x.shape[1], p=np.round(np.stack([x, z, -y], -1), 1).ravel().tolist()), spots=[dict(id=i, name=n_, at=[x_, z_, round(w, 3)], text=s) for i, n_, x_, z_, w, s in spots]), open(f'{OUT}/index.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('INDEX', len(tiles), 'tiles', sum(t['n'] for t in T), 'trees')
