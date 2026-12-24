"""The water's edge and the hills, set out when the garden is put together (see props.py): no tile needs a new bake.
湖石驳岸 along the banks with lawn between, 「桃柳相間」, 蘆葦 and a bamboo fence round 蘆雪庵, rock and pine on the slopes of 凸碧."""
import json, math, os
import bpy, bmesh, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from film.lib.core import Builder, V, unit
from film.lib import mats
from film.world import yuan as Y, garden as G, zha, hushi
VERSION = 2   # raise it to have the prototypes made again
#        length, height, depth, seed
ROCKS = {'岸石0': (2.3, 1.05, 1.1, 3), '岸石1': (1.8, .80, 1.0, 8), '岸石2': (1.5, 1.30, .9, 15), '岸石3': (2.7, .62, 1.2, 21), '岸石4': (1.1, .55, .8, 34), '岸石5': (1.4, .95, .9, 42)}

def stone(L, H, D, seed, d=.04):
    """A lake stone lying on a bank: long along x, its back (y > 0) in the earth, z = 0 at the water."""
    rng = np.random.default_rng(seed); F = hushi.warped((-L * .85, -D, -.62), (L * .85, D, H * 1.35), d, rng, .20, .7); n = max(3, round(L / .5))
    for i in range(n):
        t = (i + .5) / n - .5; h = H * (1 - 1.1 * abs(t + rng.normal(0, .12))) * rng.uniform(.75, 1.1); a = rng.uniform(-.5, .5); c, s = math.cos(a), math.sin(a)
        F.ball((t * L * .82, rng.normal(0, .10 * D), h * .32 - .16), (L / n * rng.uniform(.7, 1.0), D * rng.uniform(.34, .48), h * .62 + .22), .10, R=np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]))
    F.ball((0, .1 * D, -.38), (L * .46, D * .52, .30), .12); hushi.eyes(F, rng, 5, .42, (.12, 9)); hushi.weather(F, rng, .52, .95); F.f[:, :, 0] = np.maximum(F.f[:, :, 0], .02)
    o = F.mesh('岸石', mats.taihu(), bpy.data.collections.new('_岸'), adapt=.12, r=.10); bm = bmesh.new(); bm.from_mesh(o.data); left = set(bm.verts); P = []   # one stone, no crumbs beside it
    while left:
        a = [left.pop()]; Q = list(a)
        while a:
            for e in a.pop().link_edges:
                for v in e.verts:
                    if v in left: left.discard(v); a.append(v); Q.append(v)
        P.append(Q)
    P.sort(key=len); bmesh.ops.delete(bm, geom=[v for Q in P[:-1] for v in Q], context='VERTS'); bm.to_mesh(o.data); bm.free(); return o

def thin(o, n):
    """A copy of the mesh of o with about n triangles."""
    q = bpy.data.objects.new('t', o.data.copy()); bpy.context.scene.collection.objects.link(q); q.data.calc_loop_triangles(); m = q.modifiers.new('d', 'DECIMATE'); m.ratio = min(1., n / len(q.data.loop_triangles)); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(q); return me

def shade(me, src, rng, moss=1.):
    """Colour and open sky for each vertex: pale worn ridges, dark hollows, streaks, moss on top, a dark wet foot."""
    me.calc_loop_triangles(); n = len(me.vertices); co = np.empty(n * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); no = np.empty(n * 3, 'f4'); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); ti = np.empty(n, 'f4'); me.attributes['tint'].data.foreach_get('value', ti)
    a = np.arange(40) * 2.39996; z = 1 - 2 * (np.arange(40) + .5) / 40; D = np.stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z], 1); sky = np.zeros(n)
    for i in range(n):
        p, m = Vector(co[i] + no[i] * .012), no[i]; w = D @ m; s = 0.
        for d, k in zip(D, w):
            if k > .05 and (d[2] < -.05 or src.ray_cast(p, Vector(d), 1.6)[0] is None): s += k * (1. if d[2] > -.05 else .22)
        sky[i] = s / w[w > .05].sum()
    f = lambda s, p: sum(np.sin(co @ (rng.normal(0, 1, 3) * s) + rng.uniform(0, 6.28)) for _ in range(p)) / p ** .5 * .7
    ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)[:, None]; mix = lambda k, a, b: a * (1 - k) + np.array(b) * k
    c = np.ones((n, 3)) * (.255, .256, .243); c = mix(ramp(f(2.2, 5), -.2, .9) * .5, c, (.185, .182, .165)); c = mix((1 - ramp(ti, .26, .52)) * .9, c, (.055, .055, .048)); c = mix(ramp(ti, .55, .85) * .5, c, (.345, .342, .322)); c = mix(ramp(np.sin(co[:, 0] * 11 + 2 * f(1.5, 4)) + .5 * f(3, 4), .55, 1.3) * .5, c, (.095, .093, .08))
    c = mix(ramp(no[:, 2], .45, .9) * ramp(f(2.6, 6), .0, .8) * .75 * moss, c, (.062, .088, .024)); wet = 1 - ramp(co[:, 2] + .05 * f(3, 4), .02, .17); c = mix(wet * .72, c, (.040, .046, .030)); return c, sky

def write(out, sky0, key):
    """The stones as shared prototypes, in the format of the plants."""
    srgb = lambda x: np.where(x < .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055); reeds(out, key)
    for name, a in ROCKS.items():
        f = f'{out}/common/{key(name)}.json'
        if os.path.exists(f) and json.load(open(f)).get('version') == VERSION: continue
        o = stone(*a); blob, M, lods = bytearray(), {}, []; me0 = thin(o, 9000); me0.calc_loop_triangles(); T = BVHTree.FromPolygons([v.co[:] for v in me0.vertices], [t.vertices[:] for t in me0.loop_triangles])
        for li, n in enumerate((5200, 900, 160)):
            me = thin(o, n); c, sky = shade(me, T, np.random.default_rng(a[3])); lt = me.loop_triangles; ix = np.empty(len(lt) * 3, '<i4'); lt.foreach_get('vertices', ix); p = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', p); w = np.empty_like(p); me.vertices.foreach_get('normal', w); q, w = (x.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1] for x in (p, w)); lo = q.min(0); d = q.max(0) - lo
            r = np.zeros(len(q), dtype=[('p', '<u2', 4), ('u', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('l', 'u1', 4)]); r['p'][:, :3] = np.round((q - lo) / d * 65535); r['n'][:, :3] = np.round(np.clip(w, -1, 1) * 127); r['c'][:, :3] = np.round(np.clip(srgb(c), 0, 1) * 255); r['l'][:, :3] = np.round(np.sqrt(np.clip(sky0 * sky / 3., 0, 1)) * 255)[:, None]
            K = f'p{li}_0'; M[K] = dict(v=[len(blob), len(q)], i=[len(blob) + len(q) * 28, len(ix)], lo=lo.tolist(), size=d.tolist()); blob += r.tobytes() + ix.astype('<u4').tobytes(); lods.append([[K, 'taihu']])
        json.dump(dict(range=3., version=VERSION, meshes=M, materials=dict(taihu=dict(vertex=1, rough=.8, detail='../common/taihu_d.webp', detailN='../common/taihu_dn.webp')), lods=lods, far=150, r=max(a[:3])), open(f, 'w'), separators=(',', ':')); open(f[:-4] + 'bin', 'wb').write(blob); print('stone', name, [x['i'][1] // 3 for x in M.values()])

def reeds(out, key):
    """The reeds of the banks in their summer green: stems and leaves turned, the plumes kept pale."""
    for i in range(2):
        f = f'{out}/common/{key("岸葦%d" % i)}'; t = f'{out}/common/{key("青葦%d" % i)}'; J = json.load(open(f + '.json')); b = bytearray(open(f + '.bin', 'rb').read())
        for L in J['lods']:
            for k, m in L:
                v = J['meshes'][k]['v']; a = np.frombuffer(b, 'u1', v[1] * 28, v[0]).reshape(-1, 28); c = a[:, 20:23] / 255.; y = np.frombuffer(a[:, 2:4].tobytes(), '<u2') / 65535; g = (c @ np.array([.3, .59, .11]))[:, None]
                c = g * np.array([.80, 1.06, .46]) * (.62 + .30 * y[:, None]) if m == 'reed_leaf' else g * np.array([1.0, .93, .78]); a = a.copy(); a[:, 20:23] = np.clip(c * 255, 0, 255); b[v[0]:v[0] + v[1] * 28] = a.tobytes()
        open(t + '.bin', 'wb').write(b); json.dump(J, open(t + '.json', 'w'), separators=(',', ':')); t = f'{out}/common/{key("蓼花%d" % i)}'
        for L in J['lods']:   # 蓼花: the same stems with rose-red spikes
            for k, m in L:
                if m == 'plume': v = J['meshes'][k]['v']; a = np.frombuffer(b, 'u1', v[1] * 28, v[0]).reshape(-1, 28).copy(); g = a[:, 20:23].mean(1, keepdims=True) / 255; a[:, 20:23] = np.clip(g * np.array([1.12, .47, .55]) * 255, 0, 255); b[v[0]:v[0] + v[1] * 28] = a.tobytes()
        open(t + '.bin', 'wb').write(b); json.dump(J, open(t + '.json', 'w'), separators=(',', ':'))
def step():
    """步石: a flat slab let into the lawn."""
    b = Builder('s'); b.box((0, 0, -.02), (1.30, .52, .15), mats.stone('grey'), tint=.5, bevel=.03); return b
def fence():
    """槿籬竹牖: 1.2 m of bamboo fence, two rails and crossed laths."""
    b = Builder('f'); m = mats.plain('cane_old', *RGB['cane_old'], .7); [b.tube([(x, 0, -.25), (x, 0, 1.14)], .032, m, 7, .6) for x in (-.6, .6)]; [b.tube([(-.62, y, z), (.62, y, z)], .018, m, 6, .5) for z in (.22, .96) for y in (-.03, .03)]
    for i in range(8): x = -.6 + .15 * i; [b.tube([(min(max(x + o, -.6), .6), e * .012, z0) for o, z0 in ((0, .04), (s * .45, 1.06))], .011, m, 5, .45 + .05 * (i % 4)) for e, s in ((1, 1), (-1, -1)) if -.62 < x + s * .45 < .62]
    return b
def rail():
    """竹欄: 1.5 m of low bamboo railing for the edge of the pond."""
    b = Builder('r'); m = mats.plain('cane_old', *RGB['cane_old'], .7); [b.tube([(x, 0, -.5), (x, 0, .86)], .038, m, 8, .55) for x in (-.75, .75)]; [b.tube([(-.78, 0, z), (.78, 0, z)], r, m, 7, t) for z, r, t in ((.80, .030, .6), (.62, .018, .45), (.16, .022, .5))]
    [b.tube([(x, 0, .16), (x, 0, .62)], .014, m, 6, .4 + .2 * (i % 2)) for i, x in enumerate(np.linspace(-.6, .6, 7))]; return b
RGB = dict(cane_old=(.30, .235, .12))
FENCE = (((-7.6, 4.0), (-7.6, -5.0), (-1.3, -5.0)), ((1.3, -5.0), (6.6, -5.0), (6.6, -1.4)))   # round the yard of 蘆雪庵, open at the gate

def petals(n=95, r=.62, seed=7):
    """落英: petals of one gust, lying on the ground or on the stream, thinning towards the rim."""
    b = Builder('p'); rng = np.random.default_rng(seed); m = mats.plain('petal_fall', .74, .40, .40, .8)
    for _ in range(n):
        q, w = r * rng.uniform(0, 1) ** .62, rng.uniform(0, 6.283); x, y = q * math.cos(w), q * math.sin(w); a = rng.uniform(0, 6.283); L, W = rng.uniform(.017, .027), rng.uniform(.013, .020); c, s = math.cos(a), math.sin(a); z = [rng.uniform(.000, .004)] + [rng.uniform(.002, .010) for _ in range(4)]
        b.add([(x + u * c - v * s, y + u * s + v * c, h) for (u, v), h in zip(((-L * .5, 0), (0, -W * .5), (L * .5, -W * .16), (L * .5, W * .16), (0, W * .5)), z)], [[0, 1, 2, 3, 4]], m, rng.uniform(0, 1))
    return b
def lay(F, plants_, quat, frame, floor_free):
    """{prototype: [(x, y, z, quaternion, scale)]}. F: heights of the baked floors. plants_: (x, y, r) of what grows there already. floor_free: roads, as (x, y) -> distance."""
    rng = np.random.default_rng(1791); out = {}; R = list(ROCKS); K = KDTree(len(plants_)); [K.insert((*q[:2], 0), i) for i, q in enumerate(plants_)]; K.balance(); near = lambda x, y, r: any(d < r for _, i, d in K.find_range((x, y, 0), r) if plants_[i, 2] > .4)
    put = lambda k, *a: out.setdefault(k, []).append(a); up = V(0, 0, 1)
    def deck(x, y, r):   # a bridge, a gallery or a terrace above
        a = np.linspace(0, 6.283, 9)[:-1]; P = [(x, y)] + [(x + e * r * math.cos(t), y + e * r * math.sin(t)) for t in a for e in (.5, 1.)]; z = np.array([F(*p) for p in P]); s = Y.height(*np.array(P).T); return bool((z > np.maximum(s, 0) + .16).any())
    def court(x, y): return np.min([Y.rect(x, y, k) for k in G.FOOT], 0)
    wave = lambda x, y: .5 * np.sin(x * .21 + 1.3 * np.sin(y * .13)) + .5 * np.sin(y * .24 + 1.1 * np.sin(x * .17 + 2)) + .35 * np.sin(x * .61 + y * .47)
    # ---- 驳岸: points on the line where water meets land
    n = 260000; x, y = rng.uniform(-184, 184, n), rng.uniform(-154, 154, n); d = G.water(x, y); k = np.abs(d) < 1.2; x, y, d = x[k], y[k], d[k]; grad = lambda x, y, e=.25: unit(np.stack([G.water(x + e, y) - G.water(x - e, y), G.water(x, y + e) - G.water(x, y - e)], 1))
    for _ in range(3): g = grad(x, y); z = Y.height(x, y); s = np.clip((.12 - z) * .9, -.5, .5); x, y = x + g[:, 0] * s, y + g[:, 1] * s   # to where the soil comes out of the water
    z = Y.height(x, y); g = grad(x, y); road = floor_free(x, y); k = (np.abs(z - .12) < .10) & (road > 2.35) & (court(x, y) > .5) & (np.maximum(np.abs(x) - 5, np.abs(y + 76) - 16) > 0); x, y, g, road = x[k], y[k], g[k], road[k]; done = {}; w = wave(x, y) + .9 * np.clip(1 - (road - 2) / 9, 0, 1) + rng.normal(0, .12, len(x))
    for i in np.argsort(-w):
        if w[i] < -.18: break
        big = w[i] > .45; name = R[rng.choice(6, p=(.27, .2, .2, .17, .06, .1) if big else (.05, .2, .05, .3, .3, .1))]; s = rng.uniform(.85, 1.25) if big else rng.uniform(.7, 1.0); r = ROCKS[name][0] * s * .5; c = int(x[i] // 4), int(y[i] // 4)
        if any(math.hypot(x[i] - a, y[i] - b) < (r + q) * .80 for u in (-1, 0, 1) for v in (-1, 0, 1) for a, b, q in done.get((c[0] + u, c[1] + v), ())) or road[i] < r + 1.75 or deck(x[i], y[i], r + .5): continue
        done.setdefault(c, []).append((x[i], y[i], r)); t = V(g[i][1], -g[i][0], 0); a = rng.normal(0, .16); t = V(t[0] * math.cos(a) - t[1] * math.sin(a), t[0] * math.sin(a) + t[1] * math.cos(a), 0); put(name, x[i], y[i], rng.uniform(-.06, .05), quat(frame(t, up)), s)
        if big and rng.uniform() < .42:   # a second stone behind and above
            u, v = V(x[i], y[i], 0)[:2] + g[i] * rng.uniform(.8, 1.15) + t[:2] * rng.normal(0, .5); m = R[rng.choice((1, 2, 4, 5))]; q = rng.uniform(.7, 1.05)
            if floor_free(np.array([u]), np.array([v]))[0] > 2.6 and not near(u, v, 1.0) and not deck(u, v, 1.) and court(u, v) > .6: put(m, u, v, Y.H(u, v) - .18 * q, quat(frame(V(*(t[:2] + rng.normal(0, .3, 2)), 0), up)), q); F.take(u, v, math.atan2(t[1], t[0]), .42 * ROCKS[m][0] * q, .25)
    def before(x, y, m=9.):   # the open ground a hall looks out on
        o = np.zeros(np.shape(x), bool)
        for k in ('tubi', 'jiayin', 'aojing'): w = (G.FOOT.get(k) or (7, 6, 6))[:2]; u, v = G.local(x, y, G.PL[k]); o |= (np.abs(u) < w[0] * .8) & (v < 0) & (v > -w[1] - m)
        return o
    # ---- 桃柳相間
    x, y = rng.uniform(-176, 176, 60000), rng.uniform(-146, 146, 60000); d = G.water(x, y); road = floor_free(x, y); k = (d > 1.6) & (d < 3.6) & (road > 2.9) & (court(x, y) > 2.5) & ~before(x, y); T = []
    for u, v in zip(x[k], y[k]):
        if all((u - a) ** 2 + (v - b) ** 2 > 90 for a, b in T) and not near(u, v, 3.3) and not deck(u, v, 2.5) and Y.hollow(u, v) > 1: T.append((u, v)); put('園杏%d' % (len(T) % 2) if len(T) % 3 else '園棠', u, v, Y.H(u, v) - .08, quat(frame(unit(V(*rng.normal(0, 1, 2), 0)), up)), rng.uniform(.62, .82)); F.take(u, v, 0, .28, .28)
    # ---- rock and pine on the slopes
    x, y = rng.uniform(-130, 70, 40000), rng.uniform(-10, 146, 40000); h = G.hills(x, y); road = floor_free(x, y); k = (h > 1.6) & (road > 2.6) & (court(x, y) > 1.2) & (G.water(x, y) > 2.5) & (Y.hollow(x, y) > 1.) & ~before(x, y); e = .3; gx, gy = (Y.height(x + e, y) - Y.height(x - e, y)) / 2 / e, (Y.height(x, y + e) - Y.height(x, y - e)) / 2 / e; w = wave(x * 1.6, y * 1.6) + .8 * np.clip(1 - (road - 2.6) / 5, 0, 1) + .8 * np.clip(np.hypot(gx, gy) - .3, 0, .6); S = []; P = []
    for i in np.flatnonzero(k)[np.argsort(-w[k])]:
        if len(S) >= 330: break
        name = R[rng.integers(6)]; s = rng.uniform(.8, 1.45); r = ROCKS[name][0] * s * .5
        if any(math.hypot(x[i] - a, y[i] - b) < (r + q) * .86 for a, b, q in S) or road[i] < r + 1.75 or near(x[i], y[i], .5) or deck(x[i], y[i], r): continue
        S.append((x[i], y[i], r)); t = V(gy[i], -gx[i], 0); t = unit(t if np.hypot(*t[:2]) > .05 else V(*rng.normal(0, 1, 2), 0)); a = rng.normal(0, .35); t = V(t[0] * math.cos(a) - t[1] * math.sin(a), t[0] * math.sin(a) + t[1] * math.cos(a), 0); put(name, x[i], y[i], min(Y.H(x[i] + e_ * r * .8 * t[0], y[i] + e_ * r * .8 * t[1]) for e_ in (-1, 0, 1)) - .16 * s, quat(frame(t, up)), s); F.take(x[i], y[i], math.atan2(t[1], t[0]), .85 * r, .28 * s)
    for i in rng.permutation(np.flatnonzero(k & (h > 2.4) & (road > 3.2))):
        if len(P) >= 46: break
        if all(math.hypot(x[i] - a, y[i] - b) > 6.5 for a, b in P) and not near(x[i], y[i], 3.6) and all(math.hypot(x[i] - a, y[i] - b) > q + .5 for a, b, q in S) and not deck(x[i], y[i], 2.): P.append((x[i], y[i])); put('園松%d' % (len(P) % 2), x[i], y[i], Y.H(x[i], y[i]) - .1, quat(frame(unit(V(*rng.normal(0, 1, 2), 0)), up)), rng.uniform(.6, .95)); F.take(x[i], y[i], 0, .25, .25)
    # ---- 蘆雪庵: 「四面都是蘆葦掩覆，一條去徑逶迤穿蘆度葦過去」
    q = G.PL['luxue']; ox, oy = q['x'], -q['z']; x, y = ox + rng.uniform(-24, 24, 16000), oy + rng.uniform(-22, 20, 16000); d = G.water(x, y); u, v = x - ox, y - oy; yard = np.maximum(np.maximum(-8.1 - u, u - 7.1), np.maximum(-5.6 - v, v - 5.4)); hut = np.hypot(u - 10.9, v - 3.) - 4.6; r = np.minimum(np.minimum(yard, hut), 99); away = np.hypot(u / 23, v / 20)
    k = (r > .3) & (floor_free(x, y) > 1.95) & (np.hypot(x + 28.5, y - 12) > 5.5) & (d > -1.5) & (rng.uniform(size=len(x)) < np.clip(1.35 - away, 0, 1) * np.where(d < 1.5, 1., .75)) & (np.min([Y.rect(x, y, j) for j in G.FOOT if j != 'luxue'], 0) > .8); C = {}; m = 0
    for a, b, dd in zip(x[k], y[k], d[k]):
        c = int(a // .7), int(b // .7)
        if m >= 900 or any((a - p) ** 2 + (b - o) ** 2 < .42 for i in (-1, 0, 1) for j in (-1, 0, 1) for p, o in C.get((c[0] + i, c[1] + j), ())) or deck(a, b, .7): continue
        C.setdefault(c, []).append((a, b)); m += 1; low = .34 + .5 * min(1., max(0., (floor_free(np.array([a]), np.array([b]))[0] - 1.9) / 3.5)); put('青葦%d' % (m % 2), a, b, Y.H(a, b) - .03, quat(frame(unit(V(*rng.normal(0, 1, 2), 0)), up)), low * rng.uniform(.85, 1.15))   # low by the road, tall behind
    # ---- 凹晶: 「就是池沿，沿上一帶竹欄相接，直通著那邊藕香榭的路徑」
    q = G.PL['aojing']; n = 0
    for e in (-1, 1):
        a = q['rot'] or 0.; u, v = e * 6.1, -3.4; p = V(q['x'] + u * math.cos(a) - v * math.sin(a), -q['z'] + u * math.sin(a) + v * math.cos(a)); last = None; gap, got = 0, False
        for _ in range(60): g = grad(p[:1], p[1:])[0]; p = p + g * (1.15 - float(G.water(*p))) * .6
        for _ in range(16):
            g = grad(p[:1], p[1:])[0]; t = np.array([-g[1], g[0]]); t = t * (np.sign(t @ np.array([math.cos(a), math.sin(a)])) or 1) * e if last is None else t * np.sign(t @ last); o = p + t * 1.5; go = grad(o[:1], o[1:])[0]; o = o + go * (1.15 - float(G.water(*o))) * .8; d = o - p; last = t; c = (p + o) / 2; L = float(np.linalg.norm(d)); p = o; h = [Y.H(*(c + d * f)) for f in (-.5, .5)]
            if floor_free(c[:1], c[1:])[0] < 1.95 or deck(*c, .5) or court(*c) < .3 or near(*c, .5):
                gap += 1
                if gap > 2 and got: break
                continue
            gap, got = 0, True
            put('竹欄', *c, sum(h) / 2, quat(frame(V(*d, h[1] - h[0]), up)), L / 1.5); F.take(*c, math.atan2(d[1], d[0]), L / 2, .06); n += 1
    print('竹欄', n)
    # ---- 紫菱洲: 「岸上的蓼花葦葉，池內的翠荇香菱」
    q = G.PL['zhuijin']; ox, oy = q['x'], -q['z']; x, y = ox + rng.uniform(-21, 21, 9000), oy + rng.uniform(-21, 21, 9000); d = G.water(x, y); k = (d > -1.1) & (d < 2.2) & (floor_free(x, y) > 2.1) & (Y.rect(x, y, 'zhuijin') > .4) & (np.hypot(x - ox, y - oy) < 21) & (np.sin(x * .5 + 1) * np.sin(y * .43) > -.25); C = []
    for a, b in zip(x[k], y[k]):
        if len(C) < 230 and all((a - p) ** 2 + (b - o) ** 2 > .5 for p, o in C) and not deck(a, b, .5): C.append((a, b)); red = math.sin(a * .7 + b * .5) > -.1; put(('蓼花%d' if red else '青葦%d') % (len(C) % 2), a, b, Y.H(a, b) - .03, quat(frame(unit(V(*rng.normal(0, 1, 2), 0)), up)), rng.uniform(.30, .46) if red else rng.uniform(.45, .7))
    x, y = ox + rng.uniform(-17, 17, 5000), oy + rng.uniform(-17, 17, 5000); d = G.water(x, y); k = (d < -1.6) & (d > -9) & (np.sin(x * .8 + 2 * np.sin(y * .5)) * np.sin(y * .7 + 1) > .25) & (Y.rect(x, y, 'zhuijin') > -.5); n = 0
    for a, b in zip(x[k][:420], y[k][:420]):
        if not deck(a, b, .3): n += 1; put('lotus_leaf_%d' % (100 + n % 6), a, b, .012, quat(frame(unit(V(*rng.normal(0, 1, 2), 0)), up)), rng.uniform(.28, .5))
    # ---- 落英: 「樹頭上桃花吹下一大半來，落的滿身滿書滿地皆是」 round the peach trees of 沁芳閘, and fewer under those along the banks
    A = np.concatenate([np.stack([p[0] + 3.5 * p[2] * q * np.cos(w_), p[1] + 3.5 * p[2] * q * np.sin(w_)], 1) for p, n in [(p, 34) for p in zha.PEACH] + [((*p, .75), 9) for p in T] + [((*zha.MOUND, .55), 7)] for q, w_ in [(np.sqrt(rng.uniform(0, 1, n)), rng.uniform(0, 6.283, n))]]); a, b = A.T; e = .3; g_ = Y.height(a, b); up_ = np.stack([(Y.height(a - e, b) - Y.height(a + e, b)) / 2 / e, (Y.height(a, b - e) - Y.height(a, b + e)) / 2 / e, 1 + 0 * a], 1)
    ok = (np.abs(g_) > .12) & (np.hypot(a - zha.STONE[0], b - zha.STONE[1]) > 1.35) & (np.hypot((a - zha.MOUND[0]) / 1.15, b - zha.MOUND[1]) > 1.25)
    for x_, y_, h, m in zip(a[ok], b[ok], g_[ok], up_[ok]): f_ = F(x_, y_); on = h > 0 and f_ == f_ and .025 < f_ - h < .3; put('落英%d' % rng.integers(2), x_, y_, .014 if h < 0 else f_ + .008 if on else h + .016, quat(frame(unit(V(*rng.normal(0, 1, 2), 0)), up if on or h < 0 else unit(m))), rng.uniform(.8, 1.25))
    h = Y.H(*zha.STONE) + .418
    for u, v, k_ in ((.55, .12, .55), (-.1, -.25, .5), (-.75, .15, .42)): c, s_ = math.cos(.35), math.sin(.35); put('落英1', zha.STONE[0] + u * c - v * s_, zha.STONE[1] + u * s_ + v * c, h, quat(frame(V(1, 0, 0), up)), k_)
    a, b = zha.world(rng.uniform(-26, -3.4, 4000), rng.uniform(-7, 7, 4000)); k = np.flatnonzero((Y.height(a, b) < -.35) & (np.sin(a * .9 + 1.7 * np.sin(b * .8)) * np.sin(b * 1.1 + np.sin(a * .5)) > .25))[:95]   # 「那花瓣浮在水面，飄飄蕩蕩」
    for n, i in enumerate(k): put('落英%d' % (n % 2), a[i], b[i], .014, quat(frame(unit(V(*rng.normal(0, 1, 2), 0)), up)), rng.uniform(.7, 1.3))
    for L in FENCE:
        for a, b in zip(L[:-1], L[1:]):
            a, b = V(*a), V(*b); n = round(float(np.linalg.norm(b - a)) / 1.2); t = (b - a) / np.linalg.norm(b - a); s = float(np.linalg.norm(b - a)) / n / 1.2
            for i in range(n): c = a + (b - a) * (i + .5) / n; X_, Y_ = ox + c[0], oy + c[1]; put('竹籬', X_, Y_, Y.H(X_, Y_), quat(frame(V(*t, 0), up)), s); F.take(X_, Y_, math.atan2(t[1], t[0]), .6, .07)
    for i in range(3): a, b = ox + rng.normal(0, .05), oy - 3.75 - .72 * i; put('步石', a, b, Y.H(a, b) + .012, quat(frame(unit(V(1, rng.normal(0, .05), 0)), up)), 1.)
    return out
