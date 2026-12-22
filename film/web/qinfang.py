"""Turn the 沁芳亭 film scene into a real-time package for web/walk.html.
Run: Blender -b --factory-startup -P film/web/qinfang.py [-- plants]   (plants: reuse the baked architecture and ground)
Architecture keeps its geometry. Cycles bakes albedo and sky/bounce light into vertices (dense parts) or atlases (large flat parts);
the sun stays real-time. Foliage is thinned: a share of the leaves is kept and enlarged. Output: web/public/film/qinfang/"""
import sys, os, json, math, time, re; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, ROOT)
import bpy, bmesh, numpy as np
from mathutils.bvhtree import BVHTree
from film import stage
from film.lib.core import collection, ASSETS, Builder
from film.lib import mats, plants
from film.world import qinfang as Q, qinfang_site as site
OUT = os.path.join(ROOT, 'web/public/film/qinfang'); os.makedirs(OUT, exist_ok=True); T0 = time.time(); log = lambda *a: print(f'EXP {time.time() - T0:5.0f}s', *a, flush=True)
ATLAS = {'ashlar', 'paving', 'caihua', 'plaque', 'mouth'}      # large faces with a pattern: textures
SKY, ROT, SUN = .42, 200, (50, 23, 5.5, (1, .82, .60), 1.0)     # same light as the film shot
rng = np.random.default_rng(7); CACHE = os.path.join(ROOT, 'film/out/web_qinfang.npz'); FAST = sys.argv[-1] == 'plants' and os.path.exists(CACHE)

# ---------- scene ----------
S = stage.reset(); W = collection('world'); Q.build(W, np.random.default_rng(3)); site.build(W, np.random.default_rng(11), (0, -13, 0)); stage.sky('kloppenheim_03_puresky', SKY, ROT, SUN); c = S.cycles; c.max_bounces = 5; c.use_denoising = False; c.sample_clamp_indirect = 4; log('film scene')

# The film only looks west; a walker looks everywhere. Let the stream bend away into the trees in the east,
# fill the ground behind the quay walls, and close the horizon with an earthen rise (土山) and more trees.
import importlib.util; sp = importlib.util.spec_from_file_location('film.world.site_film', site.__file__); film_site = importlib.util.module_from_spec(sp); sp.loader.exec_module(film_site); old_shore_, old_ground_ = film_site.shore, film_site.ground; old_ground = site.ground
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
objs = [o for o in W.all_objects]; fixed = {'沁芳亭', '沁芳桥', '池岸石栏', '沁芳亭_paint'}
for o in objs:
    if o.type == 'FONT': o.data.resolution_u = 2; o.data.bevel_depth = 0
    for s in o.material_slots:  # bakes need diffuse colour on metals too
        for n in (s.material.node_tree.nodes if s.material and s.material.use_nodes else []):
            if n.type == 'BSDF_PRINCIPLED':
                i = n.inputs['Metallic']; [s.material.node_tree.links.remove(l) for l in list(i.links)]; i.default_value = 0

def arrays(me):
    """Triangulated corner arrays of a mesh."""
    me.calc_loop_triangles(); n = len(me.loop_triangles); g = lambda s, a, k, t='f4': (lambda q: (s.foreach_get(a, q), q.reshape(-1, k) if k > 1 else q)[1])(np.empty(len(s) * k, t)); L = g(me.loop_triangles, 'loops', 3, 'i4').ravel(); m = np.repeat(g(me.loop_triangles, 'material_index', 1, 'i4'), 3); lv = g(me.loops, 'vertex_index', 1, 'i4'); co = g(me.vertices, 'co', 3)
    r = dict(pos=co[lv[L]], nor=g(me.corner_normals, 'vector', 3)[L], mat=m, vi=lv[L]); r['uv'] = g(me.uv_layers.active.uv, 'vector', 2)[L] if me.uv_layers.active else np.zeros((len(L), 2), 'f4')
    for a in ('alb', 'sky', 'bounce'):
        if a in me.color_attributes: r[a] = g(me.color_attributes[a].data, 'color', 4)[L, :3]
    return r
def real(o):
    """Evaluated copy in world space."""
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); return me

# ---------- output buffer ----------
blob, MESH, MATS = bytearray(), {}, {}
srgb = lambda x: np.where(x < .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055); R_ = 3.0  # light range
def emit(name, A, k, light=None):
    """Quantise, weld and append the corners selected by k. Light is stored as sqrt(l / 3)."""
    p, n = A['pos'][k][:, [0, 2, 1]] * [1, 1, -1], A['nor'][k][:, [0, 2, 1]] * [1, 1, -1]; lo, hi = p.min(0), p.max(0); d = np.maximum(hi - lo, 1e-6); N = len(p)
    al = A.get('alb'); al = np.ones((N, 3)) if al is None else al[k]; li = light[k] if light is not None else np.ones((N, 3)); rec = np.zeros(N, dtype=[('p', '<u2', 4), ('u', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('l', 'u1', 4)])
    rec['p'][:, :3] = np.round((p - lo) / d * 65535); rec['u'] = np.round(A['uv'][k], 4); rec['n'][:, :3] = np.round(np.clip(n, -1, 1) * 127); rec['c'][:, :3] = np.round(np.clip(srgb(al), 0, 1) * 255); rec['c'][:, 3] = np.round(np.clip(A['flex'][k], 0, 1) * 255) if 'flex' in A else 0; rec['l'][:, :3] = np.round(np.sqrt(np.clip(li / R_, 0, 1)) * 255)
    u, inv = np.unique(rec.view(f'V{rec.dtype.itemsize}'), return_inverse=True); off = len(blob); b = u.tobytes(); blob.extend(b); ix = inv.astype('<u4').ravel(); io = len(blob); blob.extend(ix.tobytes()); MESH[name] = dict(v=[off, len(u)], i=[io, len(ix)], lo=lo.tolist(), size=d.tolist()); return len(ix) // 3
def save(img, name, q=88):
    """numpy float (h, w, 3|4) bottom-up, already display-encoded, to webp."""
    h, w = img.shape[:2]; a = np.ones((h, w, 4), 'f4'); a[..., :img.shape[2]] = img; im = bpy.data.images.new(name, w, h, alpha=True); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(a.ravel()); im.file_format = 'WEBP'; im.filepath_raw = os.path.join(OUT, name + '.webp'); im.save(quality=q); bpy.data.images.remove(im); return name + '.webp'
def pix(im): a = np.empty(im.size[0] * im.size[1] * 4, 'f4'); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)

# ---------- baking ----------
def bake(o, kind, samples, target, passes=None, margin=6):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; c.samples = samples; b = S.render.bake; b.target = target; b.margin = margin; b.use_clear = True
    bpy.ops.object.bake(type=kind, **({'pass_filter': passes} if passes else {}), target=target, margin=margin)
sun = bpy.data.objects['sun']
def vbake(o, samples=64, sky_only=False):
    me = o.data
    for a in ('alb', 'sky', 'bounce'):
        if a not in me.color_attributes: me.color_attributes.new(a, 'FLOAT_COLOR', 'CORNER')
    act = lambda a: setattr(me.color_attributes, 'active_color', me.color_attributes[a])
    act('alb'); bake(o, 'DIFFUSE', 1, 'VERTEX_COLORS', {'COLOR'}); act('sky'); sun.hide_render = True; bake(o, 'DIFFUSE', samples, 'VERTEX_COLORS', {'DIRECT'}); sun.hide_render = False
    if not sky_only: act('bounce'); bake(o, 'DIFFUSE', samples, 'VERTEX_COLORS', {'INDIRECT'})
def ibake(o, size, lsize, samples=128, normal=True):
    res = {}
    for key, kind, sz, sp, ps in (('alb', 'DIFFUSE', size, 2, {'COLOR'}), ('nor', 'NORMAL', size, 2, None), ('sky', 'DIFFUSE', lsize, samples, {'DIRECT'}), ('bounce', 'DIFFUSE', lsize, samples, {'INDIRECT'})):
        if key == 'nor' and not normal: continue
        im = bpy.data.images.new('b_' + key, sz, sz, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        for s in o.material_slots: t = s.material.node_tree; n = t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = im; [setattr(x, 'select', False) for x in t.nodes]; n.select = True; t.nodes.active = n
        sun.hide_render = key == 'sky'; bake(o, kind, sp, 'IMAGE_TEXTURES', ps); res[key] = pix(im)[..., :3].copy()
    sun.hide_render = False; return res
def mesh_ob(name, me): o = bpy.data.objects.new(name, me); W.objects.link(o); return o

# ---------- foliage thinning ----------
def islands(tri, nv):
    """Connected component label per vertex."""
    l = np.arange(nv); e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]]])
    while True:
        m = np.minimum(l[e[:, 0]], l[e[:, 1]]); n = l.copy(); np.minimum.at(n, e[:, 0], m); np.minimum.at(n, e[:, 1], m); n = n[n]
        if (n == l).all(): return l
        l = n
LEAF = re.compile('lea(f|ves)|grass|fern|weed|shrub|twig|petal', re.I)
def cards(co, uv, tint, tv, tl, keep, seed, by_size=False):
    """Replace every small island (a leaf, twig or blade) by one textured quad in its own plane, with the UVs fitted to it."""
    lab = islands(tv, len(co)); used = np.unique(tv); own = lab[used]; ids, k = np.unique(own, return_inverse=True); n = len(ids); p = co[used].astype(float); vuv = np.zeros((len(co), 2)); vuv[tv.ravel()] = uv[tl.ravel()]; w = vuv[used]
    num = np.bincount(k, minlength=n).astype(float); mean = lambda a: np.stack([np.bincount(k, a[:, i], n) / num for i in range(a.shape[1])], 1); c = mean(p); d = p - c[k]; C = mean((d[:, :, None] * d[:, None, :]).reshape(-1, 9)).reshape(-1, 3, 3); _, E = np.linalg.eigh(C); e1, e2 = E[:, :, 2], E[:, :, 1]; a, b = (d * e1[k]).sum(1), (d * e2[k]).sum(1); lo = lambda q: (np.minimum.reduceat(q[o], st), np.maximum.reduceat(q[o], st)); o = np.argsort(k, kind='stable'); st = np.searchsorted(k[o], np.arange(n)); a0, a1 = lo(a); b0, b1 = lo(b)
    X = np.stack([a, b, np.ones_like(a)], 1); N_ = mean((X[:, :, None] * X[:, None, :]).reshape(-1, 9)).reshape(-1, 3, 3) + np.eye(3) * 1e-10; Y = np.stack([mean(X * w[:, i:i + 1]) for i in (0, 1)], 2); F = np.linalg.solve(N_, Y); size = (a1 - a0) * np.maximum(b1 - b0, .002)
    if by_size:  # crooked twigs: keep the length, but only the width their real area needs
        t = np.searchsorted(ids, lab[tv[:, 0]]); ar = np.bincount(t, np.linalg.norm(np.cross(co[tv[:, 1]] - co[tv[:, 0]], co[tv[:, 2]] - co[tv[:, 0]]), axis=1) / 2, n); hw = np.minimum((b1 - b0) / 2, ar / np.maximum(a1 - a0, 1e-4) * .5); mb = (b0 + b1) / 2; b0, b1 = mb - hw, mb + hw
    m = min(keep, n); pick = np.argsort(-size)[:m] if by_size else np.random.default_rng(seed).permutation(n)[:m]; g = 1.0 if by_size else (n / m) ** .5; P, Q = [], []
    for x, y in ((a0, b0), (a1, b0), (a1, b1), (a0, b1)): P.append(c[pick] + (e1[pick] * x[pick, None] + e2[pick] * y[pick, None]) * g); Q.append(np.einsum('ni,nij->nj', np.stack([x[pick], y[pick], np.ones(m)], 1), F[pick]))
    f = (np.array([[0, 1, 2], [0, 2, 3]])[None] + np.arange(m)[:, None, None] * 4).reshape(-1, 3); return np.stack(P, 1).reshape(-1, 3), f, np.stack(Q, 1).reshape(-1, 2)[f.ravel()], np.repeat(tint[ids[pick]], 4)
def deci(co, uv, tv, tl, budget):
    used, inv = np.unique(tv, return_inverse=True); w = bpy.data.meshes.new('w'); w.from_pydata(co[used], [], inv.reshape(-1, 3).tolist()); w.uv_layers.new(name='uv').uv.foreach_set('vector', uv[tl].astype('f4').ravel()); h = bpy.data.objects.new('w', w); W.objects.link(h)
    if len(tv) > budget: bm = bmesh.new(); bm.from_mesh(w); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(w); bm.free(); d = h.modifiers.new('d', 'DECIMATE'); d.ratio = budget / max(len(w.polygons), 1); bpy.context.view_layer.update(); w = bpy.data.meshes.new_from_object(h.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    A = arrays(w); bpy.data.objects.remove(h); q = np.empty(len(w.vertices) * 3, 'f4'); w.vertices.foreach_get('co', q); return q.reshape(-1, 3), A['vi'].reshape(-1, 3), A['uv'], np.full(len(q) // 3, .5)
def thin(me, name, rule, seed=0):
    """rule: [(material pattern, mode, count)], mode in cards | big (largest cards) | deci | willow | drop."""
    me.calc_loop_triangles(); n = len(me.loop_triangles); g = lambda s, a, k, t: (lambda q: (s.foreach_get(a, q), q.reshape(-1, k) if k > 1 else q)[1])(np.empty(len(s) * k, t)); tv, tl, mi, co = g(me.loop_triangles, 'vertices', 3, 'i4'), g(me.loop_triangles, 'loops', 3, 'i4'), g(me.loop_triangles, 'material_index', 1, 'i4'), g(me.vertices, 'co', 3, 'f4'); uv = g(me.uv_layers.active.uv, 'vector', 2, 'f4') if me.uv_layers.active else np.zeros((len(me.loops), 2), 'f4'); tint = g(me.attributes['tint'].data, 'value', 1, 'f4') if 'tint' in me.attributes else np.full(len(co), .5, 'f4'); parts = []
    for i, m in enumerate(me.materials):
        k = mi == i
        if not k.any(): continue
        mode, num = next((r[1:] for r in rule if re.search(r[0], m.name)))
        if mode == 'drop': continue
        t, l = tv[k], tl[k]
        if mode == 'willow':
            lab = islands(t, len(co)); ids = np.unique(lab[t[:, 0]]); x = min(1, num / len(ids)); b = ids[np.random.default_rng(seed).uniform(size=len(ids)) < x]; gr = x ** -.5; a = co[b]; mid = (co[b + 1] + co[b + 3]) / 2; ax = co[b + 7] - a; w = (co[b + 1] - co[b + 3]) * min(gr * 1.2, 2.6); P = np.stack([a, mid + w / 2, a + ax * min(gr ** .6, 1.45), mid - w / 2], 1).reshape(-1, 3); F = (np.array([[0, 1, 2], [0, 2, 3]])[None] + np.arange(len(b))[:, None, None] * 4).reshape(-1, 3); q = (P, F, np.zeros((len(F) * 3, 2)), np.repeat(tint[b], 4))
        elif mode == 'deci': q = deci(co, uv, t, l, num)
        else: q = cards(co, uv, tint, t, l, num, seed, mode == 'big')
        parts.append((*q, i))
    r = bpy.data.meshes.new(name); V_, F_, M_, U_, X_ = [], [], [], [], []; n = 0
    for p, f, u, x, i in parts: V_.append(p); F_.append(f + n); M_.append(np.full(len(f), i)); U_.append(u); X_.append(x); n += len(p)
    r.from_pydata(np.concatenate(V_), [], np.concatenate(F_).tolist()); r.uv_layers.new(name='uv').uv.foreach_set('vector', np.concatenate(U_).astype('f4').ravel()); [r.materials.append(m) for m in me.materials]; r.polygons.foreach_set('material_index', np.concatenate(M_).astype('i4')); r.polygons.foreach_set('use_smooth', np.ones(len(r.polygons), bool)); r.attributes.new('tint', 'FLOAT', 'POINT').data.foreach_set('value', np.concatenate(X_).astype('f4')); r.update(); return r

BUDGET = (  # name pattern of the material, near rule, far rule, draw distance
    ('island_tree', [('leaves', 'cards', 21000), ('branches', 'big', 7000), ('.', 'deci', 7000)], [('leaves', 'cards', 5200), ('branches', 'big', 1300), ('.', 'deci', 2200)], 1e4), ('jacaranda', None, None, 0),
    ('willow', [('leaf', 'willow', 44000), ('.', 'deci', 26000)], [('leaf', 'willow', 19000), ('.', 'deci', 9000)], 1e4), ('searsia', [('leaves', 'cards', 6000), ('twigs', 'cards', 400), ('.', 'big', 2600)], [('leaves', 'cards', 1100), ('twigs', 'drop', 0), ('.', 'big', 260)], 1e4),
    ('shrub_02', [('.', 'deci', 1e9)], [('.', 'deci', 900)], 70), ('shrub_0', [('.', 'deci', 1600)], None, 26), ('fern|weed', [('.', 'deci', 1e9)], None, 26), ('grass', [('.', 'deci', 1100)], [('.', 'deci', 260)], 36), ('lotus|pod', None, None, 1e4), ('rock|boulder', [('.', 'deci', 3200)], [('.', 'deci', 700)], 1e4))
inst = {}
for o in objs:
    if o.type == 'MESH' and o.name.split('.')[0] not in fixed and not o.name.startswith(('匾', '地', '水')): inst.setdefault(o.data.name, []).append(o)
protos, extra = {}, []
for dn, L in inst.items():
    m0 = ' '.join(m.name for m in L[0].data.materials); row = next((r for r in BUDGET if re.search(r[0], m0)), None); assert row, m0
    if row[0] == 'jacaranda': extra = [(o.location.copy(), o.rotation_euler.z) for o in L]; [bpy.data.objects.remove(o) for o in L]; continue
    src = L[0]; me0 = src.data
    if row[0].startswith('lotus'): near = me0.copy(); tmp = bpy.data.objects.new('t', near); W.objects.link(tmp); k = len(near.polygons); d = tmp.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, (260 if 'petal' not in m0 else 420) / k); bpy.context.view_layer.update(); lod = [bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))]; bpy.data.objects.remove(tmp)
    else: lod = [thin(me0, dn + '_%d' % i, b, i) for i, b in enumerate(row[1:3]) if b]
    protos[dn] = dict(lod=lod, mats=[m.name for m in me0.materials], far=row[3], M=[(o.location.copy(), o.rotation_euler.copy(), o.scale.copy()) for o in L])
    for o in L: o.data = lod[-1] if row[0] in ('island_tree', 'searsia') else lod[0]
gk = [k for k in protos if 'grass' in protos[k]['mats'][0]]; from mathutils import Vector, Euler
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
for i, (loc, rz) in enumerate(extra):  # distant jacarandas become island trees
    k = tk[i % len(tk)]; o = bpy.data.objects.new('t', protos[k]['lod'][-1]); o.location = loc; o.rotation_euler.z = rz; o.scale = (2.2,) * 3; W.objects.link(o); protos[k]['M'].append((o.location.copy(), o.rotation_euler.copy(), o.scale.copy()))
small = [o for o in W.all_objects if o.type == 'MESH' and re.search('grass|weed|fern|shrub_03|shrub_04', ' '.join(m.name for m in o.data.materials if m))]
for o in small: o.hide_render = True
bpy.context.view_layer.update(); log('thinned', len(protos), 'plants')

# ---------- architecture ----------
bits = [o for o in W.all_objects if o.name.split('.')[0] in fixed or o.name.startswith(('匾', '字'))]; J = []
for o in bits: h = mesh_ob('A', real(o)); J.append(h); o.hide_render = True
bpy.ops.object.select_all(action='DESELECT'); [h.select_set(True) for h in J]; bpy.context.view_layer.objects.active = J[0]; bpy.ops.object.join(); arch = J[0]; names = [m.name for m in arch.data.materials]
def face_out(me):
    """Give each island consistent winding, then turn it so its front looks at the more open side: bakes light only the front."""
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); T = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons]); n = len(me.polygons); ls = np.array([p.loop_start for p in me.polygons]); ce = [p.center.copy() for p in me.polygons]; no = [p.normal.copy() for p in me.polygons]; ar = np.array([p.area for p in me.polygons]); lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); f0 = lv[ls]
    e = np.array([k for ed in me.edges for k in ed.vertices]).reshape(-1, 2); l = np.arange(len(me.vertices))
    while True:
        m = np.minimum(l[e[:, 0]], l[e[:, 1]]); q = l.copy(); np.minimum.at(q, e[:, 0], m); np.minimum.at(q, e[:, 1], m); q = q[q]
        if (q == l).all(): break
        l = q
    isl = l[f0]; cnt = np.zeros(len(me.edges), int); le = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('edge_index', le); np.add.at(cnt, le, 1); opened = np.zeros(len(l), bool); opened[l[e[cnt != 2][:, 0]]] = True; flip = np.zeros(n, bool); sm = np.array([p.use_smooth for p in me.polygons]); score = np.zeros(n); todo = np.flatnonzero(opened[isl])  # closed solids already face out
    for i in todo:
        for sg in (1, -1):
            d = no[i] * sg; h = T.ray_cast(ce[i] + d * .004, d, 6.0); score[i] += sg * (h[3] if h[0] else 6.0)
    vote = np.bincount(isl, score * ar, len(l)); flip[todo] = np.where(sm[todo], vote[isl[todo]] < 0, score[todo] < 0)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.reverse_faces(bm, faces=[bm.faces[i] for i in np.flatnonzero(flip)]); bm.to_mesh(me); bm.free(); log('facing: turned', int(flip.sum()), 'of', len(todo), 'open faces')
if not FAST: face_out(arch.data)
co = [v.co.copy() for v in arch.data.vertices]; tree = BVHTree.FromPolygons(co, [tuple(p.vertices) for p in arch.data.polygons])
def split(keep):
    me = arch.data.copy(); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if (names[f.material_index] in ATLAS) != keep], context='FACES')
    if not keep:
        for _ in range(4):
            E = [e for e in bm.edges if e.calc_length() > .55]
            if not E: break
            bmesh.ops.subdivide_edges(bm, edges=E, cuts=1)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    if keep:  # the bridge walls are hollow shells: give them both sides
        F = [f for f in bm.faces if names[f.material_index] in ('ashlar', 'mouth')]; D = bmesh.ops.duplicate(bm, geom=F)['geom']; D = [f for f in D if isinstance(f, bmesh.types.BMFace)]; bm.normal_update(); mv = {}
        for f in D:
            for v in f.verts: mv.setdefault(v, []).append(f.normal.copy())
        for v, N in mv.items(): v.co -= sum(N[1:], N[0]).normalized() * .006
        bmesh.ops.reverse_faces(bm, faces=D)
    bm.to_mesh(me); bm.free(); return mesh_ob('U' if keep else 'V', me)
if not FAST:
  U, Vv = split(True), split(False); arch.hide_render = True; log('architecture', len(U.data.polygons), len(Vv.data.polygons), 'faces')
  bpy.ops.object.select_all(action='DESELECT'); U.select_set(True); bpy.context.view_layer.objects.active = U
  if U.data.uv_layers: U.data.uv_layers[0].active_render = True  # the beam painting reads its own UVs
  U.data.uv_layers.active = U.data.uv_layers.new(name='bake', do_init=False); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0012); bpy.ops.object.mode_set(mode='OBJECT')
  B = ibake(U, 4096, 2048, 96); L_ = B['sky'] + B['bounce']; save(srgb(B['alb']), 'atlas', 90); save(B['nor'], 'atlas_n', 88); save(np.sqrt(np.clip(L_ / R_, 0, 1)), 'atlas_l', 90); A = arrays(U.data); emit('atlas', A, np.ones(len(A['mat']), bool)); MATS['atlas'] = dict(map='atlas.webp', normal='atlas_n.webp', light='atlas_l.webp', rough=.62); log('atlas baked')
  vbake(Vv, 96); A = arrays(Vv.data); L_ = A['sky'] + A['bounce']; vn = [m.name for m in Vv.data.materials]
  def fill(A, L):
      """Vertices buried in a joint bake black; lift them toward the faces around them."""
      key = np.round(A['pos'] * 2000).astype(np.int64); _, v = np.unique(key[:, 0] * 73856093 ^ key[:, 1] * 19349663 ^ key[:, 2] * 83492791, return_inverse=True); n = v.max() + 1; L = L.copy()
      for _ in range(6):
          f = L.reshape(-1, 3, 3).max(1); fc = np.repeat(f, 3, 0); av = np.stack([np.bincount(v, fc[:, i], n) / np.bincount(v, minlength=n) for i in range(3)], 1)[v]; L = np.maximum(L, av * .82)
      return L
  L_ = fill(A, L_)
  DET = {'stone_white': (.55, 0), 'lacquer_red': (.36, 0), 'lacquer_green': (.42, 0), 'lacquer_dark': (.45, 0), 'lacquer_gold': (.30, 1), 'tile_grey': (.68, 0)}
  for i, n in enumerate(vn):
      k = np.isin(A['mat'], [j for j, x in enumerate(vn) if x == n])
      if k.any() and vn.index(n) == i: emit(n, A, k, L_); MATS[n] = dict(vertex=1, detail=n + '_d.webp', detailN=n + '_dn.webp', rough=DET[n][0], metal=DET[n][1])
  log('vertices baked')
  # detail patches: the film material on a 2 m wall, divided by its own low frequencies, made tileable
def tileable(a): n = a.shape[0]; x = np.abs(np.linspace(-1, 1, n)); w = np.clip((1 - np.maximum(x[:, None], x[None])) / .3, 0, 1); w = (w * w * (3 - 2 * w))[..., None]; return a * w + np.roll(a, (n // 2, n // 2), (0, 1)) * (1 - w)
def blur(a, s): n = a.shape[0]; f = np.fft.fftfreq(n); g = np.exp(-2 * (math.pi * s) ** 2 * (f[:, None] ** 2 + f[None] ** 2)); return np.real(np.fft.ifft2(np.fft.fft2(a, axes=(0, 1)) * g[..., None], axes=(0, 1)))
def patch(m, flat=False):
    me = bpy.data.meshes.new('p'); P = [(0, 0, 0), (2, 0, 0), (2, 2, 0), (0, 2, 0)] if flat else [(0, 0, 0), (2, 0, 0), (2, 0, 2), (0, 0, 2)]; me.from_pydata(P, [], [(0, 1, 2, 3)]); me.uv_layers.new(name='u').uv.foreach_set('vector', np.array([0, 0, 1, 0, 1, 1, 0, 1], 'f4')); me.materials.append(m); me.attributes.new('tint', 'FLOAT', 'POINT').data.foreach_set('value', [.5] * 4); o = mesh_ob('p', me); o.location = (200, 200, 5); r = {}
    for key, kind, ps in (('alb', 'DIFFUSE', {'COLOR'}), ('nor', 'NORMAL', None)):
        im = bpy.data.images.new('p_' + key, 1024, 1024, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; t = m.node_tree; n = t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = im; [setattr(x, 'select', False) for x in t.nodes]; n.select = True; t.nodes.active = n; bake(o, kind, 4, 'IMAGE_TEXTURES', ps); r[key] = pix(im)[..., :3].copy()
    bpy.data.objects.remove(o); a = tileable(r['alb']); a = a / np.maximum(blur(a, 90), 1e-4); save(np.clip(a * .5, 0, 1), m.name + '_d'); save(np.clip(tileable(r['nor']), 0, 1), m.name + '_dn')
if not FAST:
  for n in DET: patch(bpy.data.materials[n])

# ---------- ground: planar textures over the walkable part ----------
G = next(o for o in W.all_objects if o.name == '地'); me = G.data; X0, X1, Y0, Y1 = -64, 64, -40, 44; q = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', q); q = q.reshape(-1, 3); lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); uv = np.stack([(q[:, 0] - X0) / (X1 - X0), (q[:, 1] - Y0) / (Y1 - Y0)], 1)
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not (X0 < v.co.x < X1 and Y0 < v.co.y < Y1)], context='VERTS'); gm = bpy.data.meshes.new('gn'); bm.to_mesh(gm); bm.free(); [gm.materials.append(m) for m in me.materials if not len(gm.materials)]
q = np.empty(len(gm.vertices) * 3, 'f4'); gm.vertices.foreach_get('co', q); q = q.reshape(-1, 3); lv = np.empty(len(gm.loops), 'i4'); gm.loops.foreach_get('vertex_index', lv); uv = np.stack([(q[:, 0] - X0) / (X1 - X0), (q[:, 1] - Y0) / (Y1 - Y0)], 1)[lv]; gm.uv_layers.new(name='u').uv.foreach_set('vector', uv.astype('f4').ravel()); gn = mesh_ob('gn', gm); G.hide_render = True
if not FAST:
  B = ibake(gn, 2048, 1024, 160, False); gl = blur(B['sky'] + B['bounce'], .8); save(srgb(np.clip(B['alb'], 0, 1)), 'ground', 90); save(np.sqrt(np.clip(gl / R_, 0, 1)), 'ground_l', 90); A = arrays(gm); emit('ground', A, np.ones(len(A['mat']), bool)); patch(bpy.data.materials['earth'], True); MATS['ground'] = dict(map='ground.webp', light='ground_l.webp', detail='earth_d.webp', detailN='earth_dn.webp', rough=.95); gn.hide_render = True; G.hide_render = False; log('ground baked')
  # land beyond the texture, coarse
  A = arrays(me); cx = A['pos'].reshape(-1, 3, 3).mean(1); k = np.repeat(~((cx[:, 0] > X0 + 1) & (cx[:, 0] < X1 - 1) & (cx[:, 1] > Y0 + 1) & (cx[:, 1] < Y1 - 1)), 3); A['alb'] = np.tile(B['alb'].mean((0, 1)), (len(k), 1)); emit('outer', A, k, np.tile(gl.mean((0, 1)), (len(k), 1))); MATS['outer'] = dict(vertex=1, rough=.95)
  np.savez(CACHE, blob=np.frombuffer(bytes(blob), 'u1'), meta=json.dumps([MESH, MATS]), gl=gl)
else: z = np.load(CACHE); blob = bytearray(z['blob'].tobytes()); MESH, MATS = json.loads(str(z['meta'])); gl = z['gl']; log('cached architecture')

# ---------- plants: isolated sky occlusion per prototype ----------
PS = bpy.data.scenes.new('plant'); PS.world = S.world; PS.render.engine = 'CYCLES'; PS.cycles.device = 'GPU'; PS.cycles.max_bounces = 3; PS.cycles.use_denoising = False
def alone(name, me): o = bpy.data.objects.new(name, me); PS.collection.objects.link(o); return o
def tex(m):
    """Pack colour + alpha and the normal map of a scanned material at 1K."""
    im = {}; 
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image and not re.search('dry|mask', n.image.filepath):
            f = os.path.basename(n.image.filepath).lower(); k = next((k for k in ('diff', 'nor', 'rough', 'alpha', 'opacity') if k in f), None)
            if k: im[k.replace('opacity', 'alpha')] = n.image
    if 'diff' not in im: return None
    def get(i): i = i.copy(); i.scale(1024, 1024); a = pix(i).copy(); bpy.data.images.remove(i); return a
    d = get(im['diff']); al = get(im['alpha'])[..., :1] if 'alpha' in im else np.ones_like(d[..., :1]); on = al[..., 0] > .5; d[~on, :3] = d[on, :3].mean(0) if on.any() else .3; r = dict(map=save(np.concatenate([d[..., :3], al], 2), m.name, 86), rough=.6, gain=3.3 if 'leaves' in m.name else 1.25 if m.name == 'shrub_02' else 1.9 if LEAF.search(m.name) else 1.0)
    if 'alpha' in im: r['cut'] = 1
    if 'nor' in im: r['normal'] = save(get(im['nor'])[..., :3], m.name + '_n', 84)
    return r
sky0 = None; INST = []; made = {}; MS, S, c = S, PS, PS.cycles; bpy.context.window.scene = PS; probe = Builder('probe'); probe.grid(np.array([[[0, 0, 0], [0, 1, 0]], [[1, 0, 0], [1, 1, 0]]], float) + [300, 300, 9], mats.plain('probe', .5, .5, .5, 1.)); po = probe.build(PS.collection); vbake(po, 256, True); sky0 = float(arrays(po.data)['sky'].mean()); bpy.data.objects.remove(po); log('open sky', round(sky0, 3))
def glight(x, y): i, j = int((x - X0) / (X1 - X0) * 1023), int((y - Y0) / (Y1 - Y0) * 1023); return float(np.clip(gl[np.clip(j, 0, 1023), np.clip(i, 0, 1023)].mean() / sky0, .25, 1.25)) if X0 < x < X1 and Y0 < y < Y1 else .8
tot = 0
for n, (dn, P) in enumerate(protos.items()):
    e = dict(lods=[], far=P['far'], m=[])
    for li, me in enumerate(P['lod']):
        me = me.copy(); o = alone('pl', me); need = [m for m in me.materials if not any(x.type == 'TEX_IMAGE' for x in m.node_tree.nodes)]
        if need: me.color_attributes.new('alb', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = me.color_attributes['alb']; bake(o, 'DIFFUSE', 1, 'VERTEX_COLORS', {'COLOR'})
        A = arrays(me); q = A['pos']; z = q[:, 2]; H = max(z.max(), .05); A['flex'] = np.clip(z / H, 0, 1); parts = []; tag = me.materials[0].name; up = A['nor'][:, 2] * .5 + .5
        if re.search('island|willow|bark|searsia|shrub_02', ' '.join(m.name for m in me.materials)): d = q - [0, 0, H * .58]; rr = np.linalg.norm(d / [np.abs(q[:, 0]).max(), np.abs(q[:, 1]).max(), H * .5], axis=1); lv_ = (.36 + .64 * np.clip(rr, 0, 1) ** 2) * (.62 + .38 * np.clip(d[:, 2] / H * 2 + .4, 0, 1))
        elif re.search('rock|boulder', tag): lv_ = .30 + .65 * up
        elif 'lotus' in tag: lv_ = np.full(len(z), .85)
        else: lv_ = .38 + .62 * A['flex']
        A['sky'] = (lv_ * sky0)[:, None] * [1.0, 1.0, .98]
        for i, m in enumerate(me.materials):
            k = A['mat'] == i
            if not k.any(): continue
            if m.name not in made: made[m.name] = tex(m); MATS[m.name] = dict(plant=1, leaf=int(bool(LEAF.search(m.name))), **(made[m.name] or dict(vertex=1, rough=.55)))
            if 'alb' not in A: A['alb'] = np.ones((len(z), 3))
            if made[m.name]: A['alb'][k] = 1
            key = f'p{n}_{li}_{i}'; tot += emit(key, A, k, A['sky']); parts.append([key, m.name])
        e['lods'].append(parts); bpy.data.objects.remove(o)
    v = np.array([tuple(x) for x in np.array([[c for c in b] for b in ob] if False else [tuple(v.co) for v in P['lod'][0].vertices])]); e['r'] = round(float(np.linalg.norm(v, axis=1).max()), 2)
    for loc, rot, sc in P['M']: qn = rot.to_quaternion(); g = 1.0 if 'lotus' in P['mats'][0] else glight(loc.x, loc.y); e['m'].append([round(a, 3) for a in (loc.x, loc.z, -loc.y, qn.x, qn.z, -qn.y, qn.w, *((sc.x,) if True else ()), g)])
    INST.append(e)
log('plants', tot, 'tris in prototypes')

# ---------- where one can walk: 15 cm grid ----------
g = .15; nx, ny = int((X1 - X0) / g), int((Y1 - Y0) / g); xs, ys = X0 + (np.arange(nx) + .5) * g, Y0 + (np.arange(ny) + .5) * g; XX, YY = np.meshgrid(xs, ys); gz = site.ground(XX, YY); fl = np.where(site.shore(XX, YY) > .35, gz, -9.0); D = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0)]
for j in range(ny):
    for i in range(nx):
        x, y = xs[i], ys[j]
        if abs(x) > 17 or abs(y) > 17: continue
        h = tree.ray_cast((x, y, 3.55), (0, 0, -1)); z = max(fl[j, i], h[0].z if h[0] and h[0].z > gz[j, i] - .05 else -9)
        if z < .3 and site.shore(np.array(x), np.array(y)) < .35: z = -9
        if z > -5 and any((r := tree.ray_cast((x, y, z + hh), d, .24))[0] for hh in (.55, 1.1) for d in D): z = -9
        fl[j, i] = z
rocks = [(o[0].x, o[0].y, 0.35 * max(P['lod'][0].vertices[0].co.length * 0 + 1, .1) * o[2].x) for P in protos.values() if re.search('rock|boulder', P['mats'][0]) for o in P['M'] if o[2].x > .5]; trunks = [(o[0].x, o[0].y, .45) for P in protos.values() if re.search('island|willow|bark', ' '.join(P['mats'])) for o in P['M']]
for x, y, r in rocks + trunks: fl[(XX - x) ** 2 + (YY - y) ** 2 < r * r] = -9
f16 = np.round((fl + 10) * 1000).astype('<u2'); walk = dict(off=len(blob), nx=nx, ny=ny, g=g, x0=X0, y0=Y0); blob.extend(f16.tobytes()); blob.extend(b'\0' * (-len(blob) % 4))
dep = np.where(site.shore(XX, YY) < 1, gz, 1.0); save(np.clip(-dep / 2.2, 0, 1)[..., None].repeat(3, 2), 'depth', 90); log('walk grid', int((fl > -5).sum()), 'cells')

# ---------- sky resampled to three.js directions, strength included ----------
im = bpy.data.images.load(os.path.join(ASSETS, 'hdri', 'kloppenheim_03_puresky.hdr')); src = pix(im)[..., :3]; h, w = 1024, 2048; u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); ph, th = (u - .5) * 2 * math.pi, (v - .5) * math.pi; dx, dy, dz = np.cos(th) * np.cos(ph), -np.cos(th) * np.sin(ph), np.sin(th); a = math.radians(ROT); ex, ey = dx * math.cos(a) - dy * math.sin(a), dx * math.sin(a) + dy * math.cos(a); su, sv = np.arctan2(ey, -ex) / (2 * math.pi) + .5, np.arcsin(np.clip(dz, -1, 1)) / math.pi + .5; H_, W_ = src.shape[:2]; sky = src[np.clip((sv * H_).astype(int), 0, H_ - 1), (su * W_).astype(int) % W_] * SKY
hd = bpy.data.images.new('sky', w, h, float_buffer=True); a4 = np.ones((h, w, 4), 'f4'); a4[..., :3] = sky; hd.pixels.foreach_set(a4.ravel()); hd.file_format = 'HDR'; hd.filepath_raw = os.path.join(OUT, 'sky.hdr'); hd.save()
MATS['lacquer_dark']['gain'] = 3.0; az, el = math.radians(SUN[0]), math.radians(SUN[1]); open(os.path.join(OUT, 'scene.bin'), 'wb').write(blob); json.dump(dict(range=R_, sky0=sky0, meshes=MESH, materials=MATS, instances=INST, walk=walk, sun=dict(dir=[math.cos(az) * math.cos(el), math.sin(el), -math.sin(az) * math.cos(el)], color=SUN[3], strength=SUN[2])), open(os.path.join(OUT, 'scene.json'), 'w'), ensure_ascii=False, separators=(',', ':')); log('done', len(blob) // 1000000, 'MB')
