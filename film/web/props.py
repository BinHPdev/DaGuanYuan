"""Small stonework along the roads, set out when the garden is put together, like the lawn: no tile needs a new bake for it.
卵石鑲邊 inside the kerbs, 花街 roundels where roads meet, 石凳 and 石燈 beside the way. Heights and light are read from the baked tiles."""
import hashlib, json, math, os
import bpy, bmesh, numpy as np
from film.lib.core import Builder, V, unit
from film.lib import mats
from film.world import yuan as Y, garden as G
from film.web import shore
G_ = 3.0  # light range, as in export.py
RGB = dict(pebble=(.24, .225, .19), stone_grey=(.20, .197, .185), stone_white=(.40, .39, .355), huajie=(.200, .196, .178), mortar=(.085, .08, .068), tile_grey=(.085, .09, .092), lamp_paper=(.62, .50, .30), cane_old=(.30, .235, .12), petal_fall=(.74, .40, .40))
key = lambda n: hashlib.md5(n.encode()).hexdigest()[:10]; plate = lambda n: mats.plain(n, *RGB[n], .85)

def pack(b, pts, rng, r=.031):
    """River pebbles bedded in mortar, each its own size and grey."""
    a = np.arange(6) * math.pi / 3
    for x, y in pts:
        s, t, q, h = r * rng.uniform(.8, 1.15), r * rng.uniform(.62, .95), rng.uniform(0, math.pi), rng.uniform(.010, .019); c, n = math.cos(q), math.sin(q); P = [(x + k * (s * math.cos(i) * c - t * math.sin(i) * n), y + k * (s * math.cos(i) * n + t * math.sin(i) * c), z) for k, z in ((1., .001), (.72, h * .8)) for i in a] + [(x, y, h)]
        b.add(P, [[i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i] for i in range(6)] + [[6 + i, 6 + (i + 1) % 6, 12] for i in range(6)], mats.pebble(), rng.uniform(.15, 1.), True)
def strip(near=True):
    """0.6 m of border, along x."""
    rng = np.random.default_rng(4); b = Builder('s'); b.box((0, 0, -.021), (.612, .25, .05), plate('mortar') if near else mats.pebble(), tint=.55)
    if near: pack(b, [(-.3 + .0545 * (i + .5) + (.027 if j % 2 else 0) + rng.normal(0, .004), -.094 + .0625 * j + rng.normal(0, .004)) for i in range(11) for j in range(4)], rng)
    return b
def roundel(near=True):
    """A round of 花街 in a ring of cut stone, with a border of pebbles."""
    rng = np.random.default_rng(6); b = Builder('r'); a = np.linspace(0, 2 * math.pi, 49); ring = lambda R: np.stack([np.stack([r * np.cos(a), r * np.sin(a), 0 * a + z], 1) for r, z in R]); b.grid(ring([(1.24, .010), (.8, .010), (.4, .010), (.001, .010)]), mats.huajie(), .5, False, True)
    for i in range(16): t = np.linspace(i / 16, (i + 1) / 16, 5) * 2 * math.pi + .006; t[-1] -= .012; b.grid(np.stack([np.stack([r * np.cos(t), r * np.sin(t), 0 * t + z], 1) for r, z in ((1.47, -.04), (1.47, .012), (1.462, .018), (1.238, .018), (1.23, .006))]), mats.stone('white'), rng.uniform(.2, .8), False, True)
    b.grid(ring([(1.70, -.05), (1.70, .003), (1.46, .003)]), plate('mortar') if near else mats.pebble(), .55, False, True)
    if near: [pack(b, [((1.505 + .062 * j) * math.cos(u), (1.505 + .062 * j) * math.sin(u)) for u in (np.arange(n) + .5 * (j % 2)) / n * 2 * math.pi], rng) for j, n in ((0, 168), (1, 175), (2, 182))]
    return b
RIM, NRIM = 2.67, 28   # the landings are discs of 2.6 m
def rim():
    """圓緣石: one of the cut kerb stones round a landing where roads meet; its circle's centre lies on +y."""
    b = Builder('k'); t = np.linspace(-1, 1, 5) * (math.pi / NRIM - .0012); b.grid(np.stack([np.stack([r * np.sin(t), RIM - r * np.cos(t), 0 * t + z], 1) for r, z in ((RIM + .09, -.16), (RIM + .09, .052), (RIM + .076, .066), (RIM - .076, .066), (RIM - .09, .052), (RIM - .09, -.06))]), mats.stone('grey'), .5, False, True); return b
def bench():
    """石凳: a slab on two scrolled feet."""
    b = Builder('b'); st = mats.stone('white'); b.box((0, 0, .425), (1.36, .40, .09), st, tint=.6, bevel=.02); b.box((0, 0, .365), (1.22, .32, .04), st, tint=.5, bevel=.01)
    for s in (-1, 1): b.box((s * .44, 0, .20), (.15, .30, .32), st, tint=.5, bevel=.02); b.box((s * .44, 0, .03), (.22, .36, .10), st, tint=.45, bevel=.02); [b.lathe((s * .44, q * .16, .13), [(.001, 0), (.055, .01), (.06, .05), (.05, .09), (.001, .10)], st, 10) for q in (-1, 1)]
    return b
def lamp():
    """石燈: plinth, shaft, a fire box with four windows, a tiled cap and a jewel."""
    b = Builder('l'); st = mats.stone('white'); sq = lambda z, w, h, t=.5, bv=.012: b.box((0, 0, z + h / 2), (w, w, h), st, tint=t, bevel=bv); sq(-.06, .50, .18, .45, .02); sq(.12, .38, .07); b.lathe((0, 0, .19), [(.15, 0), (.155, .03), (.105, .08), (.095, .30), (.105, .42), (.155, .47), (.16, .50)], st, 8, .55, smooth=False); sq(.69, .42, .06, .6); sq(.75, .34, .03)
    [b.box((x * .125, y * .125, .92), (.055, .055, .28), st, tint=.55, bevel=.006) for x in (-1, 1) for y in (-1, 1)]; [b.box((x * .125, y * .125, .92), (.20 if y else .012, .012 if y else .20, .25), plate('lamp_paper')) for x, y in ((1, 0), (-1, 0), (0, 1), (0, -1))]; sq(1.06, .33, .04)
    sq(1.095, .56, .035, .35, .008); P = [[(x * w, y * w, z) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))] for w, z in ((.262, 1.128), (.17, 1.185), (.095, 1.255), (.05, 1.31))]; [b.grid(np.array([[r[i], r[i + 1]] for r in P]), mats.stone('grey'), .4, False, True) for i in range(4)]; b.lathe((0, 0, 1.30), [(.06, 0), (.035, .02), (.05, .05), (.058, .09), (.035, .14), (.001, .175)], st, 10); return b
PROPS = dict(卵石邊=([strip(), strip(False)], 40), 花街心=([roundel(), roundel(False)], 60), 石凳=([bench()], 75), 石燈=([lamp()], 75), 竹籬=([shore.fence()], 95), 步石=([shore.step()], 60), 竹欄=([shore.rail()], 95), 圓緣石=([rim()], 95), 落英0=([shore.petals(), shore.petals(34, .60, 9)], 38), 落英1=([shore.petals(52, .75, 8), shore.petals(20, .70, 5)], 38))

def outward(me, flat):
    """The page draws only the outer side of a face: turn them all that way. flat: things that lie on the ground and are only seen from above."""
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
    if flat: bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.z < -.02])
    bm.to_mesh(me); bm.free()
def write(out, sky0):
    """The four things as shared prototypes, in the format of the plants."""
    srgb = lambda x: np.where(x < .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
    for name, (L, far) in PROPS.items():
        blob, M, T, lods, R = bytearray(), {}, {}, [], 0.
        for li, b in enumerate(L):
            o = b.build(bpy.data.collections.new('_p')); me = o.data; outward(me, name in ('卵石邊', '花街心', '步石', '落英0', '落英1')); me.calc_loop_triangles(); lt = me.loop_triangles; n = len(lt); lp = np.empty(n * 3, 'i4'); lt.foreach_get('loops', lp); mi = np.empty(n, 'i4'); lt.foreach_get('material_index', mi); mi = np.repeat(mi, 3); lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); p = co.reshape(-1, 3)[lv[lp]]; no = np.empty(len(me.loops) * 3, 'f4'); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)[lp]; ti = np.empty(len(me.vertices), 'f4'); me.attributes['tint'].data.foreach_get('value', ti); ti = ti[lv[lp]]; R = max(R, float(np.linalg.norm(p, axis=1).max())); parts = []
            for i, m in enumerate(me.materials):
                k = mi == i; q, w = p[k][:, [0, 2, 1]] * [1, 1, -1], no[k][:, [0, 2, 1]] * [1, 1, -1]; lo = q.min(0); d = np.maximum(q.max(0) - lo, 1e-6); c = np.array(RGB[m.name]) * ((.55 + .9 * ti[k]) if m.name == 'pebble' else (.80 + .40 * ti[k]))[:, None]; tall = name in ('石凳', '石燈', '竹籬', '竹欄'); l = sky0 * (.62 + .38 * w[:, 1]) * (np.clip(.45 + q[:, 1] * 1.6, .45, 1) if tall else 1.)
                r = np.zeros(len(q), dtype=[('p', '<u2', 4), ('u', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('l', 'u1', 4)]); r['p'][:, :3] = np.round((q - lo) / d * 65535); r['n'][:, :3] = np.round(np.clip(w, -1, 1) * 127); r['c'][:, :3] = np.round(np.clip(srgb(c), 0, 1) * 255); r['l'][:, :3] = np.round(np.sqrt(np.clip(l / G_, 0, 1)) * 255)[:, None]
                u, inv = np.unique(r.view(f'V{r.dtype.itemsize}'), return_inverse=True); ix = inv.astype('<u4').ravel(); K = f'p{li}_{i}'; M[K] = dict(v=[len(blob), len(u)], i=[len(blob) + len(u) * 28, len(ix)], lo=lo.tolist(), size=d.tolist()); blob += u.tobytes() + ix.tobytes(); parts.append([K, m.name]); T[m.name] = dict(vertex=1, rough=.75, **(dict(detail=f'../common/{m.name}_d.webp', detailN=f'../common/{m.name}_dn.webp') if os.path.exists(f'{out}/common/{m.name}_dn.webp') else {}))
            lods.append(parts); bpy.data.objects.remove(o)
        json.dump(dict(range=G_, meshes=M, materials=T, lods=lods, far=far, r=R), open(f'{out}/common/{key(name)}.json', 'w'), separators=(',', ':')); open(f'{out}/common/{key(name)}.bin', 'wb').write(blob)

class Floor:
    """The walking grid of all tiles as one: the true height of what was baked, NaN where one cannot stand. Cells taken by a bench are remembered in scene.json and given back at the next run."""
    def __init__(self, out, tiles):
        self.out, self.w, self.a, self.J = out, {}, {}, {}
        for t in tiles:
            J = json.load(open(f'{out}/{t}/scene.json')); w = J['walk']
            with open(f'{out}/{t}/scene.bin', 'rb') as f: f.seek(w['off']); a = np.frombuffer(f.read(w['nx'] * w['ny'] * 2), '<u2').copy()
            for i, v in J.get('taken', []): a[i] = v
            self.w[t], self.a[t], self.J[t] = w, a.reshape(w['ny'], w['nx']), J; J['taken'] = []
    def cell(self, x, y): t = f"y{int((x - Y.X_) // Y.SIDE_)}{int((y - Y.Y_) // Y.SIDE_)}"; w = self.w.get(t); return (t, int((y - w['y0']) / w['g']), int((x - w['x0']) / w['g'])) if w else None
    def __call__(self, x, y):
        c = self.cell(x, y)
        if not c or not (0 <= c[1] < self.a[c[0]].shape[0] and 0 <= c[2] < self.a[c[0]].shape[1]): return math.nan
        v = self.a[c[0]][c[1], c[2]] / 1000 - 10; return v if v > -5 else math.nan
    def lift(self, x, y, r):
        """The floor of a landing: never below its paving."""
        for t in {self.cell(x + a, y + b)[0] for a in (-r, r) for b in (-r, r)}:
            w, a = self.w[t], self.a[t]; j, i = np.mgrid[:w['ny'], :w['nx']]; u, v = w['x0'] + (i + .5) * w['g'], w['y0'] + (j + .5) * w['g']; k = (np.hypot(u - x, v - y) < r) & (a > 0); z = np.round((Y.soil(u[k], v[k]) + 10.095) * 1000).astype(a.dtype); a[k] = np.where((z > a[k]) & (z < a[k] + 160), z, a[k])
    def take(self, x, y, a, hx, hy):
        for u in np.arange(-hx, hx + .01, .07):
            for v in np.arange(-hy, hy + .01, .07):
                c = self.cell(x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a)); t, j, i = c; n = j * self.w[t]['nx'] + i
                if self.a[t][j, i]: self.J[t]['taken'].append([n, int(self.a[t][j, i])]); self.a[t][j, i] = 0
    def save(self):
        for t, a in self.a.items():
            f = f'{self.out}/{t}/scene.'; w = self.w[t]
            with open(f + 'bin', 'r+b') as h: h.seek(w['off']); h.write(a.astype('<u2').tobytes())
            open(f + 'json.new', 'w').write(json.dumps(self.J[t], ensure_ascii=False, separators=(',', ':'))); os.replace(f + 'json.new', f + 'json')

def quat(R):
    """Rotation matrix (Blender axes) to the quaternion of the same turn in the page's axes."""
    from mathutils import Matrix
    q = Matrix(R.tolist()).to_quaternion(); return q.x, q.z, -q.y, q.w
def frame(d, n): n = unit(n); d = unit(d - n * (d @ n)); return np.stack([d, np.cross(n, d), n], 1)

def lay(F, plants_):
    """Where everything goes: {name: [(x, y, z, quaternion)]}. plants_: (x, y, r) of the trees and shrubs that stand there."""
    from mathutils.kdtree import KDTree
    A = Y.ROADS + Y.LINKS; out = {k: [] for k in PROPS}; hub = Y.landings(); K = KDTree(len(plants_)); [K.insert((*q[:2], 0), i) for i, q in enumerate(plants_)]; K.balance()
    court = lambda x, y, m: any(float(Y.rect(x, y, k)) < m for k in G.FOOT) or bool(Y.paved(x, y)) or bool(Y.alley(x, y)); wet = lambda x, y: float(G.water(x, y))
    for h in hub:   # a landing that straddles two tiles is known to the walking grid of one only
        if wet(*h) >= 1.6: F.lift(*h, 2.55)
    free = lambda x, y, m, r: wet(x, y) > m and not court(x, y, 1.2) and float(Y.hollow(x, y)) > .6 and min(float(G.seg(x, y, P)) for P in A) > 1.85 and all(math.hypot(*(np.array((x, y)) - h)) > 2.75 for h in hub) and all(d > plants_[i, 2] + r for _, i, d in K.find_range((x, y, 0), 3.5)) and all(math.hypot(o[0] - x, o[1] - y) > 6 for k in ('石凳', '石燈') for o in out[k])
    def stand(name, x, y, d, hx, hy):
        z = [F(x + u * d[0] - v * d[1], y + u * d[1] + v * d[0]) for u in (-hx, 0, hx) for v in (-hy, 0, hy)]
        if np.isnan(z).any() or max(z) - min(z) > .12: return False
        out[name].append((x, y, min(z) + .01, quat(frame(V(*d, 0), V(0, 0, 1))))); F.take(x, y, math.atan2(d[1], d[0]), hx, hy); return True
    for h in hub:   # roundels lie on the landing's own slope
        if wet(*h) < 2.2 or court(*h, 1.9): continue
        a = np.linspace(0, 6.283, 25)[:-1]; Q = np.concatenate([h + r * np.stack([np.cos(a), np.sin(a)], 1) for r in (.5, 1.1, 1.66)]); z = np.array([F(*q) for q in Q])
        if np.isnan(z).any(): continue
        M = np.column_stack([Q - h, np.ones(len(Q))]); c = np.linalg.lstsq(M, z, rcond=None)[0]; e = z - M @ c
        if np.abs(e).max() > .09 or np.hypot(*c[:2]) > .2: continue
        out['花街心'].append((*h, c[2] + max(0, np.percentile(e, 95)) + .004, quat(frame(V(1, 0, c[0]), V(-c[0], -c[1], 1)))))
    for h in hub:   # a kerb closes the landing wherever no road leaves it
        if wet(*h) < 1.6: continue
        u = np.arange(2 * NRIM) * math.pi / NRIM; p = h + RIM * np.stack([np.cos(u), np.sin(u)], 1); z = Y.soil(*p.T) + .095; ok = (G.water(*p.T) > -.8) & (np.min([G.seg(*p.T, P) for P in A], 0) > 1.28) & np.array([not court(*q, .2) for q in p]); ok = [ok[i - 1] and ok[i] and ok[i + 1 - 2 * NRIM] for i in range(0, 2 * NRIM, 2)]
        for i in range(NRIM):
            if ok[i] and (ok[i - 1] or ok[i + 1 - NRIM]): k = 2 * i; a, c = p[k - 1], p[k + 1]; za, zc = z[k - 1], z[k + 1]; out['圓緣石'].append((*p[k], max(z[k], (za + zc) / 2), quat(frame(V(*(c - a), zc - za), V(0, 0, 1)))))
    n = 0
    for pi, P in enumerate(A):
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.linspace(0, s[-1], max(3, int(s[-1] / .6))); Q = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1); k = np.ones(13) / 13
        if len(Q) > 28: Q[6:-6] = np.stack([np.convolve(Q[:, i], k, 'valid') for i in (0, 1)], 1)   # the line the paving takes
        for e in (-1, 1):
            nq = unit(np.gradient(Q, axis=0)); C = Q + e * .99 * np.stack([-nq[:, 1], nq[:, 0]], 1); u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); m = max(1, round(u[-1] / .6)); E = np.stack([np.interp(np.linspace(0, u[-1], m + 1), u, C[:, i]) for i in (0, 1)], 1); z = np.array([F(*q) for q in E]); so = Y.soil(*((E[:-1] + E[1:]) / 2).T)
            for a, b, za, zb, zs in zip(E[:-1], E[1:], z[:-1], z[1:], so):
                c = (a + b) / 2; zc = F(*c); L = np.linalg.norm(b - a)
                if np.isnan([za, zb, zc]).any() or not .035 < zc - zs < .17 or abs(zb - za) > .13 or abs(zc - (za + zb) / 2) > .02 or wet(*c) < 1.5 or court(*c, .15) or any(float(G.seg(*c, q)) < 1.25 for j, q in enumerate(A) if j != pi) or any(np.hypot(*(c - h)) < 2.5 for h in hub): continue
                d = V(*(b - a), zb - za); w = np.array([-d[1], d[0]]) / L; zl, zr = F(*(c + w * .10)), F(*(c - w * .10)); cr = 0. if np.isnan([zl, zr]).any() or abs(zl - zr) > .04 else (zl - zr) / .20; out['卵石邊'].append((*c, max(zc, (za + zb) / 2) + .003, quat(frame(d, np.cross(unit(d), V(*w, cr))))))
        for g in np.arange(9, s[-1] - 6, 17):   # by turns a bench and a lamp, on alternate sides
            what, r, hx, hy = (('石凳', .75, .70, .22), ('石燈', .35, .26, .26))[n % 2]; ok = False
            for off in (0, 1.2, -1.2, 2.4, -2.4, 3.6, -3.6, 5, -5, 6.5, -6.5):
                for e in ((1, -1) if n // 2 % 2 else (-1, 1)):
                    i = np.clip(np.interp(g + off, t, np.arange(len(t))), 1, len(Q) - 2); j = int(i); c = Q[j] + (Q[j + 1] - Q[j]) * (i - j); d = unit(Q[j + 1] - Q[j - 1]); x, y = c + e * (2.35 if what == '石凳' else 1.98) * np.array([-d[1], d[0]])
                    if not ok and free(x, y, 1.3, r): ok = stand(what, x, y, d, hx, hy)
                if ok: break
            n += ok
    return out
