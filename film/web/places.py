"""Places that film/web/export.py can turn into walkable packages: scene, light, extent, page text and views.
Coordinates here are the scene's own Blender metres (z up, front to -y); views and links are in three.js axes (x, height, -y)."""
import math, re, bpy, bmesh, importlib.util
import numpy as np
from types import SimpleNamespace as NS
from mathutils import Vector, Euler
from film.lib.core import Builder, V
from film.lib import mats, arch, roof, plants, kit

def qinfang(W, log):
    from film.world import qinfang as Q, qinfang_site as site; Q.build(W, np.random.default_rng(3)); site.build(W, np.random.default_rng(11), (0, -13, 0)); log('film scene')
    # The film only looks west; a walker looks everywhere. Let the stream bend away into the trees in the east,
    # fill the ground behind the quay walls, and close the horizon with an earthen rise (土山) and more trees.
    sp = importlib.util.spec_from_file_location('film.world.site_film', site.__file__); film_site = importlib.util.module_from_spec(sp); sp.loader.exec_module(film_site); old_shore_, old_ground_ = film_site.shore, film_site.ground; old_ground = site.ground
    def shore(x, y):
        x, y = np.asarray(x, float), np.asarray(y, float); e = np.maximum(x - 26, 0); w = 9.0 + 5.5 * np.exp(-((x - 10) / 17) ** 2) + 1.6 * np.sin(x * .21 + .8) + .9 * np.sin(x * .47); ax = np.abs(x)
        w = np.where(ax < 5.5, 12.4, w); w = np.where(ax < 19, np.minimum(w, 13.7 + np.maximum(ax - 15.8, 0) * 1.6), w); w = w - 3.2 * np.clip(e / 24, 0, 1); yc = 2.6 * np.sin(x * .045) * np.clip((ax - 8) / 20, 0, 1) + .021 * e ** 2; slope = np.sqrt(1 + (.042 * e) ** 2)
        return np.maximum((np.abs(y - yc) - w) / slope, (-x - 56) * .8)
    site.shore = shore
    def ground(x, y): d = shore(x, y); r = np.hypot(x, np.asarray(y) * 1.12); return old_ground(x, y) + np.clip(r - 54, 0, 34) * .15 * np.clip(d / 8, 0, 1) * (1 + .35 * np.sin(np.arctan2(y, x) * 9))
    site.ground = ground
    T_ = next(o for o in W.all_objects if o.name == '地').data; q = np.empty(len(T_.vertices) * 3, 'f4'); T_.vertices.foreach_get('co', q); q = q.reshape(-1, 3); was = q[:, 2].copy(); q[:, 2] = ground(q[:, 0], q[:, 1]); T_.vertices.foreach_set('co', q.ravel()); T_.update(); moved = float(np.abs(q[:, 2] - was).max())
    gone = 0
    for o in [o for o in W.all_objects if o.type == 'MESH' and max(abs(o.location.x), abs(o.location.y)) > 6 and not any('lotus' in m.name or 'pod' in m.name for m in o.data.materials if m)]:
        x, y = o.location.x, o.location.y; rock = any(re.search('rock|boulder', m.name) for m in o.data.materials if m)
        if (rock and x > 30) or (not rock and float(shore(x, y)) < .3 and float(old_shore_(x, y)) >= .15): bpy.data.objects.remove(o); gone += 1
        else: o.location.z += float(ground(x, y)) - float(old_ground_(x, y))
    log('stream bends east; ground moved up to %.1f m, %d plants cleared' % (moved, gone))
    return site

def qinfang_after(site, protos, rng, W):
    gk = [k for k in protos if 'grass' in protos[k]['mats'][0]]
    for x, y in rng.uniform((-34, -30), (36, 32), (15000, 2)):  # the lens of the film stood elsewhere: thicken the turf where people walk
        d = float(site.shore(np.array(x), np.array(y)))
        if d > .2 and not (abs(x) < 2.9 and abs(y) > 11) and not (abs(x) < 16 and d < .9): protos[gk[rng.integers(len(gk))]]['M'].append((Vector((x, y, float(site.ground(np.array(x), np.array(y))) - .02)), Euler((0, 0, rng.uniform(0, 6.28))), Vector((1, 1, 1)) * rng.uniform(.6, 1.15)))
    tk = [k for k in protos if 'island_tree' in protos[k]['mats'][0]]
    ring = 0
    while ring < 64:  # trees where the film never looked: the east and the south, and rocks along the new bend
        t = rng.uniform(-2.9, .95); r = rng.uniform(34, 80); x, y = r * math.cos(t), r * math.sin(t)
        if abs(x) > 88 or float(site.shore(x, y)) < 2.5 or (abs(x) < 7 and y > -34) or any((x - o[0].x) ** 2 + (y - o[0].y) ** 2 < 16 for k in tk for o in protos[k]['M']): continue
        k = tk[ring % len(tk)]; o = bpy.data.objects.new('t', protos[k]['lod'][-1]); o.location = (x, y, float(site.ground(x, y)) - .1); o.rotation_euler.z = rng.uniform(0, 6.28); o.scale = (rng.uniform(1.7, 2.6),) * 3; W.objects.link(o); protos[k]['M'].append((o.location.copy(), o.rotation_euler.copy(), o.scale.copy())); ring += 1
    rk = [k for k in protos if 'rock_moss' in protos[k]['mats'][0]]
    for x in np.arange(30.5, 58, .9):
        for up in (-1, 1):
            yc = 2.6 * math.sin(x * .045) + .021 * (x - 26) ** 2; yy = yc + up * np.linspace(3, 22, 300); d = site.shore(np.full(300, x), yy); y = float(yy[np.argmax(d > -.2)]) + rng.uniform(-.3, .3)
            if rng.uniform() < .75: k = rk[rng.integers(len(rk))]; protos[k]['M'].append((Vector((x + rng.uniform(-.4, .4), y, float(site.ground(x, y)) - .12)), Euler((rng.normal(0, .15), rng.normal(0, .15), rng.uniform(0, 6.28))), Vector((1, 1, 1)) * rng.uniform(.35, .8)))

def gateway(W, y, rng, wall, w, h):
    """南面院牆 with an open gate: brick piers, plank doors swung inwards, a tiled gable, stone threshold."""
    b = Builder('前垣'); wall(b, (-w, y), (-2.0, y), h, rng); wall(b, (2.0, y), (w, y), h, rng); dk, st = mats.lacquer('dark'), mats.stone('grey')
    for s in (-1, 1):
        b.box((s * 1.72, y, .55), (.72, 1.5, 1.3), mats.brick()); b.box((s * 1.72, y, 2.2), (.66, 1.44, 2.1), mats.plaster(0.)); b.box((s * 1.25, y, 1.55), (.18, .20, 2.9), dk, bevel=.01); b.box((s * 1.25, y - .30, .22), (.30, .62, .46), st, bevel=.03)
        for k in range(6): b.box((s * 1.13, y + .20 + .175 * k, 1.42), (.045, .170, 2.5), dk, tint=rng.uniform(.3, .8), bevel=.006)
        for z in (.5, 1.4, 2.3): b.box((s * 1.095, y + .64, z), (.035, 1.02, .09), dk)
    b.box((0, y, 2.86), (2.7, .20, .24), dk, bevel=.01); b.box((0, y, 3.10), (3.3, 1.3, .12), dk); b.box((0, y, .04), (2.9, 1.7, .16), st, bevel=.02); b.box((0, y, .16), (2.3, .12, .12), dk)
    b.build(W); r = Builder('院門頂'); roof.gable(r, 4.9, 2.9, 1.05, 0, rng, True, bargeboard='dark'); r.build(W, (0, y, 3.18))

def outside(W, ground, size, box, rng, n=70):
    """Land, trees and undergrowth beyond the walls, so that the gate and the wall tops never show an edge."""
    G = next(o for o in W.all_objects if o.name == ground[0]); f = ground[1]; b = Builder('外地'); x0, x1, y0, y1 = size; k = lambda a, c: np.linspace(a, c, max(2, int((c - a) / 3)))
    for xs, ys in ((k(-95, x0), k(-95, 95)), (k(x1, 95), k(-95, 95)), (k(x0, x1), k(-95, y0)), (k(x0, x1), k(y1, 95))): X, Y = np.meshgrid(xs, ys, indexing='ij'); b.grid(np.stack([X, Y, f(X, Y)], -1), G.data.materials[0])
    o = b.build(W); bpy.ops.object.select_all(action='DESELECT'); G.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = G; bpy.ops.object.join()
    T = plants.scan('island_tree_01', 'tree_01_LOD0') + plants.scan('island_tree_02', 'tree_02_LOD0'); S = plants.scan('shrub_02') + plants.scan('searsia_lucida', '_[a-e]_LOD0'); gr = plants.scan('grass_medium_02') + plants.scan('fern_02'); a0, a1, b0, b1 = box
    out = lambda x, y, m: not (a0 - m < x < a1 + m and b0 - m < y < b1 + m); P = lambda x, y, d=0: (x, y, float(f(np.array(float(x)), np.array(float(y)))) + d); free = lambda x, y, m: not (abs(x) < m and y < b0 + 1); at = []; i = 0
    for x, y, s in ((-4.6, -13, 1.9), (4.9, -14, 2.1), (.6, -19, 2.4), (-8.5, -17, 2.3), (8.8, -18, 2.2), (-3.5, -23, 2.5), (5, -24, 2.6)): at.append((x, b0 + y)); plants.put(W, T[len(at) % 2], P(x, b0 + y, -.1), rng.uniform(0, 6.28), s)  # what one sees through the open gate
    while i < n:
        t = rng.uniform(0, 6.283); r = rng.uniform(16, 62); x, y = r * math.cos(t), r * math.sin(t) + (b0 + b1) / 2
        if not out(x, y, 2.6) or not free(x, y, 4.5 if y > b0 - 14 else 0) or any((x - p) ** 2 + (y - q) ** 2 < 20 for p, q in at): continue
        at.append((x, y)); plants.put(W, T[i % 2], P(x, y, -.1), rng.uniform(0, 6.28), rng.uniform(1.6, 2.6)); i += 1
    for _ in range(260):
        x, y = rng.uniform(-30, 30), rng.uniform(b0 - 20, b1 + 8)
        if out(x, y, .8) and free(x, y, 2.6 if y > b0 - 12 else 0): plants.put(W, S[rng.integers(len(S))], P(x, y, -.05), rng.uniform(0, 6.28), rng.uniform(.8, 1.7))
    for _ in range(2600):
        x, y = rng.uniform(-12, 12), rng.uniform(b0 - 12, b0 - .6)
        if free(x, y, 1.45): plants.put(W, gr[rng.integers(len(gr))], P(x, y, -.01), rng.uniform(0, 6.28), rng.uniform(.5, 1.1))

def road(W, y0, y1, half=1.3):
    b = Builder('門前路'); b.box((0, (y0 + y1) / 2, .0), (2 * half, y1 - y0, .10), mats.paving())
    for s in (-1, 1): b.box((s * (half + .1), (y0 + y1) / 2, .02), (.18, y1 - y0, .16), mats.stone('grey'), bevel=.02)
    b.build(W)

def xiaoxiang(W, log):
    from film.world import xiaoxiang as m; rng = np.random.default_rng(105); m.build(W, np.random.default_rng(5), (float(m.path_x(-11.2)) + .10, -11.2, 1.42)); gateway(W, -15, rng, m.wall, 13, 2.7); road(W, -26, -15.8); log('film scene')
    B = list({o.data.name: o for o in W.all_objects if o.name.startswith('竹')}.values()); n = 0
    while n < 210:  # bamboo leaning over the walls from outside
        x, y = rng.uniform(-19, 19), rng.uniform(-23, 18)
        if -13.8 < x < 13.8 and -15.9 < y < 14.8 or abs(x) < 3.2: continue
        plants.put(W, B[rng.integers(len(B))], (x, y, float(m.ground(x, y)) - .03), rng.uniform(0, 6.283), rng.uniform(.8, 1.1), rng.normal(0, .035, 2)); n += 1
    outside(W, ('苔地', m.ground), (-26, 26, -24, 26), (-13, 13, -15, 14), rng); return NS(ground=m.ground, shore=None)

def yihong(W, log):
    from film.world import yihong as m; rng = np.random.default_rng(107); m.build(W, np.random.default_rng(7), (-1, -14.6, 1.55)); gateway(W, -17, rng, m.wall, 11.4, 3.0); b = Builder('後牆'); m.wall(b, (-11.4, 16), (11.4, 16), 3.0, rng); b.build(W); road(W, -28, -17.8); log('film scene')
    outside(W, ('院地', m.ground), (-24, 24, -26, 24), (-11.4, 11.4, -17, 16), rng, 60); return NS(ground=m.ground, shore=None)

def zhengmen(W, log):
    from film.world import zhengmen as m, cuizhang as cz; m.build(W, np.random.default_rng(14), (-6.0, -15.2, 1.35)); log('film scene')
    ground = lambda x, y: np.where(np.asarray(y) > .2, cz.ground(np.asarray(x) + .9, np.asarray(y) - 21.5) - .05, m.ground(np.asarray(x), np.minimum(y, .2)))
    L = [o for o in W.all_objects if o.name.split('.')[0] == '地']; back = min(L, key=lambda o: len(o.data.materials)); b = Builder('兩翼')
    for x0, x1 in ((-60, -34.9), (33.1, 60)): X, Y = np.meshgrid(np.linspace(x0, x1, 14), np.linspace(1, 55.5, 28), indexing='ij'); b.grid(np.stack([X, Y, ground(X, Y)], -1), back.data.materials[0])
    L.append(b.build(W))
    for o in L: bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.matrix_world.identity(); o.location = (0, 0, 0)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active = back; bpy.ops.object.join(); back.name = '地'
    outside(W, ('地', ground), (-60, 60, -34, 55.5), (-34, 34, -30, 46), np.random.default_rng(114), 170); return NS(ground=ground, shore=None)

def thin_towers(objs):
    for o in objs:  # storeys and high galleries are only ever seen from twenty metres or more
        n, far = o.name.split('.')[0], o.location.y > 10; k = {'樓閣屋面': .28 if far else .55, '樓閣': .5 if far else 1, '廊顶': .28 if far else 1}.get(n, 1)
        if k < 1: o.modifiers.new('far', 'DECIMATE').ratio = k
GREEN = re.compile('lea(f|ves)|grass|fern|weed|shrub|island|searsia|willow|bark|bamboo|culm|haitang|xinghua|hongmei|needle|banana|lotus|pod|rock|boulder|cabbage|rape|reed_leaf|berry|petal|ivy')

def xingqin(W, log):
    from film.world import xingqin as m; m.build(W, np.random.default_rng(18), (-10.6, -43, 1.9)); log('film scene'); ground = lambda x, y: np.full(np.shape(x), -.01)
    G = next(o for o in W.all_objects if o.name == '地'); bm = bmesh.new(); bm.from_mesh(G.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == 0], context='FACES'); bm.to_mesh(G.data); bm.free(); b = Builder('草地'); X, Y = np.meshgrid(np.linspace(-42, 42, 90), np.linspace(-62, 42, 110), indexing='ij'); b.grid(np.stack([X, Y, ground(X, Y)], -1), mats.moss_dark()); o = b.build(W)
    bpy.ops.object.select_all(action='DESELECT'); G.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = G; bpy.ops.object.join()
    thin_towers(W.all_objects)
    outside(W, ('地', ground), (-42, 42, -62, 42), (-34, 34, -48, 38), np.random.default_rng(118), 130); return NS(ground=ground, shore=None)

every = lambda x, y: np.ones(np.shape(x), bool)
def court(w, y0, y1, out): return lambda x, y: ((np.abs(x) < w) & (y > y0) & (y < y1)) | ((np.abs(x) < 2.4) & (y > out) & (y <= y0 + .5))
fov = lambda lens: round(math.degrees(2 * math.atan(10.125 / lens)), 1)
def place(build, ground, sky, box, reach, shadow, page, walk=every, after=None, cliffs=False, tall=3.6, atlas=4096, device='GPU', grain=False): return NS(tile=False, grain=grain, device=device, atlas=atlas, cliffs=cliffs, tall=tall, build=build, ground=ground, sky=sky, box=box, reach=reach, shadow=shadow, page=page, walk=walk, after=after)

def tile(name):
    """One 60 m square of the continuous garden: late afternoon light from the south-west, the same everywhere."""
    from film.world import yuan; p = place(lambda W, log: yuan.build(W, name, log), '地', DAY, yuan.box(name), (1e9, 1e9, None), None, {}, device='CPU', cliffs=True, grain=True); p.tile = True; return p
DAY = (.50, 90, (205, 33, 5.4, (1, .87, .68), .7))

PLACES = dict(
    qinfang=place(qinfang, '地', (.42, 200, (50, 23, 5.5, (1, .82, .60), 1.0)), (-64, 64, -40, 44), (17, 17, 3.55), (46, 40), after=qinfang_after, tall=2.2, page=dict(
        title='沁芳亭', text='白石為欄，環抱池沿，石橋三港，獸面銜吐。橋上有亭。', at=[0, 76], exposure=.8, haze=[32, 200, .50, .54, .56, .42], start=[.6, 24, -.02],
        links=[['xiaoxiang', -12, 20.5, 3], ['yihong', 12, 20.5, 3], ['zhengmen', .5, 28, 3], ['xingqin', 0, -22, 3]],
        views=dict(film=[29.5, 1.5, 9.4, 1.2, 3.5, -1.2, 29.8], bridge=[.6, 2.6, 19, 0, 3.6, 0, 55], inside=[1.2, 3.8, 2.6, -3, 3.3, -6, 60], bank=[-9, 2.4, 18.5, -2, 3, 2, 55], east=[2.6, 3.9, 0, 30, 1.5, 1, 60], west=[-2.6, 3.9, 0, -30, 1.5, 0, 60], entry=[.6, 2.5, 24, .3, 3.2, 0, 55], south=[.6, 2.5, 20, 2, 3, 40, 60], ebank=[20, 2.4, 19, 2, 3, 0, 55], nbank=[-8, 2.4, -17, 1, 3, 0, 55]))),
    xiaoxiang=place(xiaoxiang, '苔地', (.55, 60, (-152, 42, 5.0, (1, .88, .68), .7)), (-26, 26, -24, 26), (13, 23, None), (32, 30), walk=court(12.7, -15, 13.7, -22), page=dict(
        title='瀟湘館', text='只見兩邊翠竹夾路，土地下蒼苔布滿，中間羊腸一條石子漫的路。', at=[-58, 56], exposure=1.25, haze=[9, 60, .40, .50, .40, .16], start=[.2, 19.5, 0],
        links=[['qinfang', 0, 21, 2]],
        views=dict(film=[.88, 1.42, 11.2, 0, 2.2, -1, fov(32)], gate=[.2, 1.6, 20.5, 0, 2.2, 0, 55], porch=[0, 2.1, -1.7, .4, 1.3, 14, 60], stairs=[-1.2, 1.6, 4.2, .8, 2.2, -1.5, 55], path=[-.4, .9, 8.2, .2, .2, 3.5, 50], up=[.3, 1.6, 7, -3, 7, -2, 65], eave=[1.0, 2.1, -1.8, -4.5, 1.7, -2.1, 60]))),
    yihong=place(yihong, '院地', (.55, 120, (-68, 34, 5.0, (1, .88, .70), .8)), (-24, 24, -26, 24), (11, 25, None), (32, 32), walk=court(11.1, -17, 15.7, -24), page=dict(
        title='怡紅院', text='院中點襯幾塊山石，一邊種著數本芭蕉，那一邊乃是一棵西府海棠，其勢若傘。', at=[98, 76], exposure=.75, haze=[14, 70, .52, .55, .54, .25], start=[0, 21.5, 0],
        links=[['qinfang', 0, 23, 2]],
        views=dict(film=[-1, 1.55, 14.6, .75, 2.95, 0, fov(25)], gate=[0, 1.6, 22, 0, 2.4, 0, 55], porch=[0, 2.2, -1.2, .5, 1.3, 14, 60], haitang=[-.5, 1.6, 9.5, 5, 3.4, 4.6, 60], banana=[-1.0, 1.6, 8.5, -6, 2.0, 5.5, 60], gallery=[8.7, 2.0, 12, 8.7, 1.9, 0, 60]))),
    zhengmen=place(zhengmen, '地', (.5, 150, (-112, 24, 5.2, (1, .85, .66), .8)), (-48, 48, -32, 54), (34, 44, None), (52, 44), cliffs=True, walk=lambda x, y: (np.abs(x) < 33) & (y > -27) & (y < 41), page=dict(
        title='大觀園正門', text='只見迎面一帶翠嶂擋在前面，其中微露羊腸小徑。', at=[0, 148], exposure=.75, haze=[26, 110, .54, .57, .57, .30], start=[0, 20, 0],
        links=[['xiaoxiang', -30, -37, 3.2], ['yihong', 30, -37, 3.2], ['qinfang', 0, -37, 4]],
        views=dict(film=[-6.0, 1.35, 15.2, .9, 3.55, 0, fov(25)], front=[0, 1.65, 20, 0, 3, 0, 55], inner=[0, 2.4, -4.4, 0, 2.6, -20, 65], left=[-2, 1.7, -9, -24, 2, -11, 60], right=[2, 1.7, -9, 24, 2, -11, 60], bend=[-24, 1.7, -11.5, -31, 1.7, -26, 60], cave=[-1.2, 1.7, -14, .8, 1.9, -22, 60], back=[0, 1.8, -34, 0, 3, -20, 60]))),
    xingqin=place(xingqin, '地', (.20, 40, (-120, 38, .10, (.55, .70, 1), 1.0), (.22, .38, .95)), (-42, 42, -62, 42), (24, 47, None), (46, 46), grain=True, device='CPU',  # the GPU kernels alone take 7 GB; this place is too heavy to add to that
        walk=lambda x, y: (np.abs(x) < 23) & (y > -46) & (y < 34), page=dict(
        title='省親別墅', text='正面現出一座玉石牌坊來，上面龍蟠螭護，玲瓏鑿就。', at=[10, -110], exposure=1.7, haze=[40, 140, .030, .050, .110, .45], start=[0, 43, 0],
        links=[['qinfang', 0, 45, 1.6]],
        views=dict(film=[-10.6, 1.9, 43, -1.6, 8.6, 0, fov(27)], front=[0, 1.7, 44, 0, 6.5, 24, 60], dragon=[-.6, 1.7, 30.5, -3.2, 3.6, 24.5, 55], under=[1.2, 1.7, 28.5, -.5, 7.6, 24.5, 70], yard=[0, 1.7, 21, 0, 6, 0, 65], terrace=[-5, 3.2, 8.5, 2, 4.5, 0, 65], back=[0, 3.3, 5, 0, 6, 25, 65], gallery=[-13.2, 2.0, 33, -13.2, 1.9, 0, 60]))),
)
