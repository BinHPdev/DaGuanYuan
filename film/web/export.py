"""Turn a film scene into a real-time package for web/walk.html. Places are described in film/web/places.py.
Run: Blender -b --factory-startup -P film/web/export.py -- <place> [plants]   (plants: reuse the baked architecture and ground)
Architecture keeps its geometry. Cycles bakes albedo and sky/bounce light into vertices (dense parts) or atlases (large flat parts);
the sun stays real-time. Foliage is thinned: a share of the leaves is kept and enlarged. Output: web/public/film/<place>/"""
import sys, os, json, math, time, re; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, ROOT)
import bpy, bmesh, numpy as np
from mathutils.bvhtree import BVHTree
from film import stage
from film.lib.core import collection, ASSETS, Builder
from film.lib import mats, plants
from film.web.places import PLACES
ARG = sys.argv[sys.argv.index('--') + 1:]; NAME = ARG[0]; P_ = PLACES[NAME]
OUT = os.path.join(ROOT, 'web/public/film', NAME); os.makedirs(OUT, exist_ok=True); T0 = time.time(); MEM = lambda: re.search(r'Footprint: (\S+ \S+)', os.popen(f'footprint -p {os.getpid()} 2>/dev/null').read()); log = lambda *a: print(f'EXP {time.time() - T0:5.0f}s', *a, '|', (MEM() or ['', '?'])[1], flush=True)
DET = {'stone_white': (.55, 0), 'lacquer_red': (.36, 0), 'lacquer_green': (.42, 0), 'lacquer_dark': (.45, 0), 'lacquer_gold': (.42, .3), 'tile_grey': (.68, 0), 'pebble': (.45, 0), 'gauze_warm': (.85, 0), 'gauze_green': (.85, 0), 'crane_white': (.75, 0)}  # roughness, metal
ATLAS = {'ashlar', 'paving', 'caihua', 'plaque', 'mouth', 'plaster', 'brick', 'rubble'}      # large faces with a pattern: textures
base = lambda n: re.sub(r'\.\d+$', '', n)
SKY, ROT, SUN, *TINT = P_.sky; TINT = TINT[0] if TINT else None     # same light as the film shot
rng = np.random.default_rng(7); CACHE = os.path.join(ROOT, 'film/out/web_%s.npz' % NAME); FAST = ARG[-1] == 'plants' and os.path.exists(CACHE)

# ---------- scene ----------
S = stage.reset(); bpy.context.preferences.edit.use_global_undo = False; W = collection('world'); site = P_.build(W, log); stage.sky('kloppenheim_03_puresky', SKY, ROT, SUN, TINT); c = S.cycles; c.device = P_.device; S.render.use_simplify = True; S.render.simplify_subdivision_render = 0; c.texture_limit_render = '2048'; c.max_bounces = 5; c.use_denoising = False; c.sample_clamp_indirect = 4; log('film scene')

objs = [o for o in W.all_objects]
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
    """Copy in world space; only text needs evaluating."""
    me = o.data.copy() if o.type == 'MESH' and not o.modifiers else bpy.data.meshes.new_from_object(o.evaluated_get(DG)); me.transform(o.matrix_world); return me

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
        sun.hide_render = key == 'sky'; bake(o, kind, sp, 'IMAGE_TEXTURES', ps); res[key] = pix(im)[..., :3].copy(); bpy.data.images.remove(im)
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
LEAF = re.compile('lea(f|ves)|grass|fern|weed|shrub|twig|petal|haitang|ivy|needle', re.I)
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
        elif mode == 'tris':  # needles: fewer and wider
            m_ = min(num, len(t)); a = co[t[np.random.default_rng(seed).permutation(len(t))[:m_]]].astype(float); mid = (a[:, 0] + a[:, 1]) / 2; g_ = min(len(t) / m_, 6.); a[:, 0], a[:, 1] = mid + (a[:, 0] - mid) * g_, mid + (a[:, 1] - mid) * g_; q = (a.reshape(-1, 3), np.arange(m_ * 3).reshape(-1, 3), np.zeros((m_ * 3, 2)), np.full(m_ * 3, .5))
        elif mode == 'stem':  # the main culm keeps its nodes; side twigs are thinned, or left out far away
            lab = islands(t, len(co)); w = lab[t[:, 0]]; ids, cnt = np.unique(w, return_counts=True); k0 = w == ids[np.argmax(cnt)]
            if num: q = deci(co, uv, t[k0], l[k0], 1e9); a = deci(co, uv, t[~k0], l[~k0], num); q = (np.concatenate([q[0], a[0]]), np.concatenate([q[1], a[1] + len(q[0])]), np.concatenate([q[2], a[2]]), np.concatenate([q[3], a[3]]))
            else: q = deci(co, uv, t[k0], l[k0], 330)
        elif mode == 'deci': q = deci(co, uv, t, l, num)
        else: q = cards(co, uv, tint, t, l, num, seed, mode == 'big')
        parts.append((*q, i))
    r = bpy.data.meshes.new(name); V_, F_, M_, U_, X_ = [], [], [], [], []; n = 0
    for p, f, u, x, i in parts: V_.append(p); F_.append(f + n); M_.append(np.full(len(f), i)); U_.append(u); X_.append(x); n += len(p)
    r.from_pydata(np.concatenate(V_), [], np.concatenate(F_).tolist()); r.uv_layers.new(name='uv').uv.foreach_set('vector', np.concatenate(U_).astype('f4').ravel()); [r.materials.append(m) for m in me.materials]; r.polygons.foreach_set('material_index', np.concatenate(M_).astype('i4')); r.polygons.foreach_set('use_smooth', np.ones(len(r.polygons), bool)); r.attributes.new('tint', 'FLOAT', 'POINT').data.foreach_set('value', np.concatenate(X_).astype('f4')); r.update(); return r

BUDGET = (  # name pattern of the material, near rule, far rule, draw distance
    ('island_tree', [('leaves', 'cards', 21000), ('branches', 'big', 7000), ('.', 'deci', 7000)], [('leaves', 'cards', 5200), ('branches', 'big', 1300), ('.', 'deci', 2200)], 1e4), ('jacaranda', None, None, 0),
    ('willow', [('leaf', 'willow', 44000), ('.', 'deci', 26000)], [('leaf', 'willow', 19000), ('.', 'deci', 9000)], 1e4), ('searsia', [('leaves', 'cards', 6000), ('twigs', 'cards', 400), ('.', 'big', 2600)], [('leaves', 'cards', 1100), ('twigs', 'drop', 0), ('.', 'big', 260)], 1e4),
    ('shrub_02', [('.', 'deci', 1e9)], [('.', 'deci', 900)], 70), ('shrub_0', [('.', 'deci', 1600)], None, 26), ('fern|weed', [('.', 'deci', 1e9)], None, 26), ('bamboo_leaf|culm', [('leaf', 'willow', 3400), ('.', 'stem', 1600)], [('leaf', 'willow', 1300), ('.', 'stem', 0)], 1e4), ('dry_leaf', [('.', 'willow', 1e9)], None, 24),
    ('haitang|tree_leaf', [('haitang', 'cards', 52000), ('leaf', 'willow', 1e9), ('.', 'deci', 30000)], [('haitang', 'cards', 21000), ('leaf', 'willow', 4000), ('.', 'deci', 9000)], 1e4), ('needle', [('needle', 'tris', 46000), ('.', 'deci', 16000)], [('needle', 'tris', 15000), ('.', 'deci', 5000)], 1e4), ('ivy', [('ivy', 'willow', 1e9), ('.', 'deci', 9000)], [('ivy', 'willow', 26000), ('.', 'drop', 0)], 1e4), ('banana', [('.', 'deci', 1e9)], [('.', 'deci', 9000)], 1e4), ('grass', [('.', 'deci', 1100)], [('.', 'deci', 260)], 36), ('lotus|pod', None, None, 1e4), ('rock|boulder', [('.', 'deci', 3200)], [('.', 'deci', 700)], 1e4))
PLANT = re.compile('|'.join(r[0] for r in BUDGET) + '|bark')
def is_plant(o): return o.type == 'MESH' and (any(m and m.name == 'ivy' for m in o.data.materials) or all(m and PLANT.search(m.name) for m in o.data.materials))
def is_land(o): return o.name.split('.')[0] == P_.ground or o.name.startswith('水')
G = next(o for o in objs if o.name == P_.ground)
if len(G.data.materials) > 1:  # paving and kerbs built into the ground object belong to the architecture
    for part, keep in (('铺地', False), (None, True)):
        me = G.data.copy() if part else G.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.material_index == 0) != keep], context='FACES'); bm.to_mesh(me); bm.free()
        if part: q = bpy.data.objects.new(part, me); W.objects.link(q); objs.append(q)
arch_ = [o for o in objs if o.type in ('MESH', 'FONT') and not is_plant(o) and not is_land(o)]; inst = {}
for o in objs:
    if is_plant(o) and not is_land(o): inst.setdefault(o.data.name, []).append(o)
protos, extra = {}, []
for dn, L in inst.items():
    m0 = ' '.join(m.name for m in L[0].data.materials); row = next((r for r in BUDGET if re.search(r[0], m0)), None); assert row, m0
    if row[0] == 'jacaranda': extra = [(o.location.copy(), o.rotation_euler.z) for o in L]; [bpy.data.objects.remove(o) for o in L]; continue
    src = L[0]; me0 = src.data
    if row[0].startswith('lotus'): near = me0.copy(); tmp = bpy.data.objects.new('t', near); W.objects.link(tmp); k = len(near.polygons); d = tmp.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, (260 if 'petal' not in m0 else 420) / k); bpy.context.view_layer.update(); lod = [bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))]; bpy.data.objects.remove(tmp)
    else: lod = [thin(me0, dn + '_%d' % i, b, i) for i, b in enumerate(row[1:3]) if b]
    protos[dn] = dict(lod=lod, src=me0, mats=[m.name for m in me0.materials], far=row[3], M=[(o.location.copy(), o.rotation_euler.copy(), o.scale.copy()) for o in L])
    for o in L: o.data = lod[-1] if row[0] in ('island_tree', 'searsia') else lod[0]
tk = [k for k in protos if 'island_tree' in protos[k]['mats'][0]]
if P_.after: P_.after(site, protos, rng, W)
for i, (loc, rz) in enumerate(extra):  # distant jacarandas become island trees
    k = tk[i % len(tk)]; o = bpy.data.objects.new('t', protos[k]['lod'][-1]); o.location = loc; o.rotation_euler.z = rz; o.scale = (P_.tall,) * 3; W.objects.link(o); protos[k]['M'].append((o.location.copy(), o.rotation_euler.copy(), o.scale.copy()))
small = [o for o in W.all_objects if o.type == 'MESH' and re.search('grass|weed|fern|shrub_03|shrub_04|dry_leaf', ' '.join(m.name for m in o.data.materials if m))]
for o in small: o.hide_render = True
bpy.context.view_layer.update(); log('thinned', len(protos), 'plants')

# ---------- architecture ----------
J = []
DG = bpy.context.evaluated_depsgraph_get(); parts = [real(o) for o in arch_]; log('architecture parts', len(parts))  # read all first: every new object makes the whole scene evaluate again
for o, me in zip(arch_, parts): J.append(mesh_ob('A', me)); o.hide_render = True; o.modifiers.clear() if o.type == 'MESH' else None
bpy.ops.object.select_all(action='DESELECT'); [h.select_set(True) for h in J]; bpy.context.view_layer.objects.active = J[0]; bpy.ops.object.join(); arch = J[0]; names = [m.name for m in arch.data.materials]; [bpy.data.meshes.remove(m) for m in parts if m.users == 0]; del parts, J, me  # the joined copies are no longer needed
def bvh(me):
    """Read everything in bulk: per-element access recomputes the whole mesh each time."""
    v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); st = np.empty(len(me.polygons), 'i4'); me.polygons.foreach_get('loop_start', st); lv, e = lv.tolist(), st.tolist() + [len(lv)]
    return BVHTree.FromPolygons(v.reshape(-1, 3).tolist(), [lv[a:b] for a, b in zip(e[:-1], e[1:])])
def face_out(me):
    """Give each island consistent winding, then turn it so its front looks at the more open side: bakes light only the front."""
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update(); ce, no, ar = [f.calc_center_median() for f in bm.faces], [f.normal.copy() for f in bm.faces], np.array([f.calc_area() for f in bm.faces]); bm.to_mesh(me); bm.free(); T = bvh(me); n = len(me.polygons); get = lambda a, k, t: (lambda q: (me.polygons.foreach_get(a, q), q)[1])(np.empty(n * k, t)); ls, sm = get('loop_start', 1, 'i4'), get('use_smooth', 1, bool); lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); f0 = lv[ls]
    e = np.empty(len(me.edges) * 2, 'i4'); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); l = np.arange(len(me.vertices))
    while True:
        m = np.minimum(l[e[:, 0]], l[e[:, 1]]); q = l.copy(); np.minimum.at(q, e[:, 0], m); np.minimum.at(q, e[:, 1], m); q = q[q]
        if (q == l).all(): break
        l = q
    isl = l[f0]; cnt = np.zeros(len(me.edges), int); le = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('edge_index', le); np.add.at(cnt, le, 1); opened = np.zeros(len(l), bool); opened[l[e[cnt != 2][:, 0]]] = True; flip = np.zeros(n, bool); score = np.zeros(n); todo = np.flatnonzero(opened[isl])  # closed solids already face out
    up = {i for i, m in enumerate(me.materials) if m.name == 'pebble'}; mi = np.empty(n, 'i4'); me.polygons.foreach_get('material_index', mi)
    for i in todo:
        if mi[i] in up: score[i] = no[i].z; continue  # cobbles crowd each other: rays mislead
        for sg in (1, -1):
            d = no[i] * sg; h = T.ray_cast(ce[i] + d * .004, d, 6.0); score[i] += sg * (h[3] if h[0] else 6.0) + .15 * d.z * sg
    vote = np.bincount(isl, score * ar, len(l)); flip[todo] = np.where(sm[todo], vote[isl[todo]] < 0, score[todo] < 0)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.reverse_faces(bm, faces=[bm.faces[i] for i in np.flatnonzero(flip)]); bm.to_mesh(me); bm.free(); log('facing: turned', int(flip.sum()), 'of', len(todo), 'open faces')
if not FAST: face_out(arch.data)
tree = bvh(arch.data)
def split(keep):
    me = arch.data.copy(); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if (base(names[f.material_index]) in ATLAS) != keep], context='FACES')
    if not keep:
        F = [f for f in bm.faces if names[f.material_index].startswith('gauze')]; bm.normal_update()  # window gauze is seen from both sides
        if F:
            D = [f for f in bmesh.ops.duplicate(bm, geom=F)['geom'] if isinstance(f, bmesh.types.BMFace)]
            for v in {v for f in D for v in f.verts}: v.co -= v.link_faces[0].normal * .004
            bmesh.ops.reverse_faces(bm, faces=D)
        jade = names.index('stone_jade') if 'stone_jade' in names else -1
        for _ in range(5):
            E = [e for e in bm.edges if e.calc_length() > (.30 if any(f.material_index == jade for f in e.link_faces) else .55)]
            if not E: break
            bmesh.ops.subdivide_edges(bm, edges=E, cuts=1, use_grid_fill=True)  # points inside large faces too: their rims are often buried in joints and bake black
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    if keep:  # the bridge walls are hollow shells: give them both sides
        F = [f for f in bm.faces if names[f.material_index] in ('ashlar', 'mouth')]; D = bmesh.ops.duplicate(bm, geom=F)['geom']; D = [f for f in D if isinstance(f, bmesh.types.BMFace)]; bm.normal_update(); mv = {}
        for f in D:
            for v in f.verts: mv.setdefault(v, []).append(f.normal.copy())
        for v, N in mv.items(): v.co -= sum(N[1:], N[0]).normalized() * .006
        bmesh.ops.reverse_faces(bm, faces=D)
    bm.to_mesh(me); bm.free(); return mesh_ob('U' if keep else 'V', me)
if not FAST:
  U, Vv = split(True), split(False); dead = {o.data for o in arch_ if o.type == 'MESH'} | {arch.data}; [bpy.data.objects.remove(o) for o in [*arch_, arch]]; [bpy.data.meshes.remove(m) for m in dead if m.users == 0]; log('architecture', len(U.data.polygons), len(Vv.data.polygons), 'faces')
  bpy.ops.object.select_all(action='DESELECT'); U.select_set(True); bpy.context.view_layer.objects.active = U
  if U.data.uv_layers: U.data.uv_layers[0].active_render = True  # the beam painting reads its own UVs
  U.data.uv_layers.active = U.data.uv_layers.new(name='bake', do_init=False); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0012); bpy.ops.object.mode_set(mode='OBJECT')
  B = ibake(U, P_.atlas, P_.atlas // 2, 96 if P_.device == 'GPU' else 64); L_ = B['sky'] + B['bounce']; save(srgb(B['alb']), 'atlas', 90); save(B['nor'], 'atlas_n', 88); save(np.sqrt(np.clip(L_ / R_, 0, 1)), 'atlas_l', 90); del B, L_; A = arrays(U.data); emit('atlas', A, np.ones(len(A['mat']), bool)); MATS['atlas'] = dict(map='atlas.webp', normal='atlas_n.webp', light='atlas_l.webp', rough=.62, **(dict(detail='stone_white_d.webp', detailN='stone_white_dn.webp') if P_.grain else {})); log('atlas baked')
  vbake(Vv, 96 if P_.device == 'GPU' else 48); A = arrays(Vv.data); L_ = A['sky'] + A['bounce']; vn = [m.name for m in Vv.data.materials]
  def fill(A, L):
      """Vertices buried in a joint bake black; lift them toward the faces around them."""
      key = np.round(A['pos'] * 2000).astype(np.int64); _, v = np.unique(key[:, 0] * 73856093 ^ key[:, 1] * 19349663 ^ key[:, 2] * 83492791, return_inverse=True); n = v.max() + 1; L = L.copy()
      for _ in range(6):
          f = L.reshape(-1, 3, 3).max(1); fc = np.repeat(f, 3, 0); av = np.stack([np.bincount(v, fc[:, i], n) / np.bincount(v, minlength=n) for i in range(3)], 1)[v]; L = np.maximum(L, av * .82)
      return L
  L_ = fill(A, L_)
  def shine(n):
      """Light a material gives off by itself: lanterns, coals, lit window gauze."""
      for x in bpy.data.materials[n].node_tree.nodes:
          if x.type == 'EMISSION': return [round(v * x.inputs[1].default_value, 4) for v in tuple(x.inputs[0].default_value)[:3]]
          if x.type == 'BSDF_PRINCIPLED' and x.inputs['Emission Strength'].default_value > 0: return [round(v * x.inputs['Emission Strength'].default_value, 4) for v in tuple(x.inputs['Emission Color'].default_value)[:3]]
  for i, n in enumerate(vn):
      k = np.isin(A['mat'], [j for j, x in enumerate(vn) if x == n])
      if k.any() and vn.index(n) == i: emit(n, A, k, L_); MATS[n] = dict(vertex=1, detail=n + '_d.webp', detailN=n + '_dn.webp', rough=DET.get(n, (.6, 0))[0], metal=DET.get(n, (.6, 0))[1], **({'emit': shine(n)} if shine(n) else {}))
  del A, L_; [Vv.data.color_attributes.remove(Vv.data.color_attributes[a]) for a in ('alb', 'sky', 'bounce')]; log('vertices baked')
  # detail patches: the film material on a 2 m wall, divided by its own low frequencies, made tileable
def tileable(a): n = a.shape[0]; x = np.abs(np.linspace(-1, 1, n)); w = np.clip((1 - np.maximum(x[:, None], x[None])) / .3, 0, 1); w = (w * w * (3 - 2 * w))[..., None]; return a * w + np.roll(a, (n // 2, n // 2), (0, 1)) * (1 - w)
def blur(a, s): n = a.shape[0]; f = np.fft.fftfreq(n); g = np.exp(-2 * (math.pi * s) ** 2 * (f[:, None] ** 2 + f[None] ** 2)); return np.real(np.fft.ifft2(np.fft.fft2(a, axes=(0, 1)) * g[..., None], axes=(0, 1)))
def patch(m, flat=False):
    me = bpy.data.meshes.new('p'); P = [(0, 0, 0), (2, 0, 0), (2, 2, 0), (0, 2, 0)] if flat else [(0, 0, 0), (2, 0, 0), (2, 0, 2), (0, 0, 2)]; me.from_pydata(P, [], [(0, 1, 2, 3)]); me.uv_layers.new(name='u').uv.foreach_set('vector', np.array([0, 0, 1, 0, 1, 1, 0, 1], 'f4')); me.materials.append(m); me.attributes.new('tint', 'FLOAT', 'POINT').data.foreach_set('value', [.5] * 4); o = mesh_ob('p', me); o.location = (200, 200, 5); r = {}
    for key, kind, ps in (('alb', 'DIFFUSE', {'COLOR'}), ('nor', 'NORMAL', None)):
        im = bpy.data.images.new('p_' + key, 1024, 1024, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; t = m.node_tree; n = t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = im; [setattr(x, 'select', False) for x in t.nodes]; n.select = True; t.nodes.active = n; bake(o, kind, 4, 'IMAGE_TEXTURES', ps); r[key] = pix(im)[..., :3].copy(); bpy.data.images.remove(im)
    bpy.data.objects.remove(o); a = tileable(r['alb']); a = a / np.maximum(blur(a, 90), 1e-4); save(np.clip(a * .5, 0, 1), m.name + '_d'); save(np.clip(tileable(r['nor']), 0, 1), m.name + '_dn')
if not FAST:
  for n in dict.fromkeys(vn): patch(bpy.data.materials[n])

# ---------- ground: planar textures over the walkable part ----------
me = G.data; X0, X1, Y0, Y1 = P_.box; q = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', q); q = q.reshape(-1, 3); lv = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', lv); uv = np.stack([(q[:, 0] - X0) / (X1 - X0), (q[:, 1] - Y0) / (Y1 - Y0)], 1)
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not (X0 < v.co.x < X1 and Y0 < v.co.y < Y1)], context='VERTS'); gm = bpy.data.meshes.new('gn'); bm.to_mesh(gm); bm.free(); [gm.materials.append(m) for m in me.materials if not len(gm.materials)]
q = np.empty(len(gm.vertices) * 3, 'f4'); gm.vertices.foreach_get('co', q); q = q.reshape(-1, 3); lv = np.empty(len(gm.loops), 'i4'); gm.loops.foreach_get('vertex_index', lv); uv = np.stack([(q[:, 0] - X0) / (X1 - X0), (q[:, 1] - Y0) / (Y1 - Y0)], 1)[lv]; gm.uv_layers.new(name='u').uv.foreach_set('vector', uv.astype('f4').ravel()); gn = mesh_ob('gn', gm); G.hide_render = True
if not FAST:
  B = ibake(gn, 2048, 1024, 160, False); gl = blur(B['sky'] + B['bounce'], .8); save(srgb(np.clip(B['alb'], 0, 1)), 'ground', 90); save(np.sqrt(np.clip(gl / R_, 0, 1)), 'ground_l', 90); A = arrays(gm); emit('ground', A, np.ones(len(A['mat']), bool)); soil = gm.materials[0]; patch(soil, True); MATS['ground'] = dict(map='ground.webp', light='ground_l.webp', detail=soil.name + '_d.webp', detailN=soil.name + '_dn.webp', rough=.95); gn.hide_render = True; G.hide_render = False; log('ground baked')
  # land beyond the texture, coarse
  A = arrays(me); cx = A['pos'].reshape(-1, 3, 3).mean(1); k = np.repeat(~((cx[:, 0] > X0 + 1) & (cx[:, 0] < X1 - 1) & (cx[:, 1] > Y0 + 1) & (cx[:, 1] < Y1 - 1)), 3); A['alb'] = np.tile(B['alb'].mean((0, 1)), (len(k), 1)); emit('outer', A, k, np.tile(gl.mean((0, 1)), (len(k), 1))); MATS['outer'] = dict(vertex=1, rough=.95)
  np.savez(CACHE, blob=np.frombuffer(bytes(blob), 'u1'), meta=json.dumps([MESH, MATS]), gl=gl)
else: z = np.load(CACHE); blob = bytearray(z['blob'].tobytes()); MESH, MATS = json.loads(str(z['meta'])); gl = z['gl']; log('cached architecture')

# ---------- plants: isolated sky occlusion per prototype ----------
PS = bpy.data.scenes.new('plant'); PS.world = S.world; PS.render.engine = 'CYCLES'; PS.cycles.device = P_.device; PS.cycles.max_bounces = 3; PS.cycles.use_denoising = False
def alone(name, me): o = bpy.data.objects.new(name, me); PS.collection.objects.link(o); return o
def tex(m):
    """Pack colour + alpha and the normal map of a scanned material at 1K."""
    im = {}
    if re.search(r'^rock.*\.\d+$', m.name):  # whitened, mossy variant of a scan: bake it through the scan's own UVs
        rs = [P['src'] for P in protos.values() if m.name in P['mats']]; os_ = [alone('pale', x) for x in rs]; me = rs[0]; u = bpy.data.images.new('pale', 1024, 1024, float_buffer=True); u.colorspace_settings.name = 'Non-Color'
        for x in me.materials: t = x.node_tree; n = t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'; n.image = u; [setattr(y, 'select', False) for y in t.nodes]; n.select = True; t.nodes.active = n
        
        for j, o in enumerate(os_): o.location.x = 60 * j; bpy.context.view_layer.update(); bake(o, 'DIFFUSE', 2, 'IMAGE_TEXTURES', {'COLOR'}, 3); a = pix(u).copy(); acc = a if j == 0 else np.where(a[..., :3].max(2, keepdims=True) > 1e-5, a, acc)  # rocks share one sheet
        u.pixels.foreach_set(acc.ravel()); f = m.name.replace('.', '_'); q = dict(map=save(srgb(np.clip(pix(u)[..., :3], 0, 1)), f, 88), rough=.85); [x.node_tree.nodes.remove(x.node_tree.nodes['BAKE']) for x in me.materials]; [bpy.data.objects.remove(o) for o in os_]
        nm = next((x.image for x in m.node_tree.nodes if x.type == 'TEX_IMAGE' and x.image and '_nor' in x.image.filepath.lower()), None)
        if nm: nm = nm.copy(); nm.scale(1024, 1024); q['normal'] = save(pix(nm)[..., :3], f + '_n', 84)
        return q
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
        elif 'bamboo' in ' '.join(m.name for m in me.materials): lv_ = .24 + .56 * A['flex'] ** 1.3
        elif 'banana' in tag: lv_ = .45 + .55 * A['flex']
        elif len(me.materials) == 1 and tag in ('haitang', 'dry_leaf'): lv_ = np.full(len(z), .95)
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
    for loc, rot, sc in P['M']: qn = rot.to_quaternion(); g = 1.0 if 'lotus' in P['mats'][0] else glight(loc.x, loc.y); g = .35 + .65 * g if 'culm' in P['mats'] else g; e['m'].append([round(a, 3) for a in (loc.x, loc.z, -loc.y, qn.x, qn.z, -qn.y, qn.w, *((sc.x,) if True else ()), g)])
    INST.append(e)
log('plants', tot, 'tris in prototypes')

# ---------- where one can walk: 15 cm grid ----------
if P_.cliffs:  # stacked rocks carry and stop a walker like walls do
    V_, F_, n0 = [], [], 0
    for P in protos.values():
        if not re.search('rock', P['mats'][0]): continue
        me = P['lod'][0]; v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); me.calc_loop_triangles(); f = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', f); f = f.reshape(-1, 3)
        for loc, rot, sc in P['M']:
            if loc.y < 2 or abs(loc.x) > 32: continue
            V_.append(v * sc.x @ np.array(rot.to_matrix()).T + np.array(loc)); F_.append(f + n0); n0 += len(v)
    rocky = BVHTree.FromPolygons(np.concatenate(V_).tolist(), np.concatenate(F_).tolist())
    class Both:
        def ray_cast(self, *a): x, y = arch_tree.ray_cast(*a), rocky.ray_cast(*a); return x if y[0] is None or (x[0] is not None and x[3] < y[3]) else y
    arch_tree, tree = tree, Both()
g = .15; nx, ny = int((X1 - X0) / g), int((Y1 - Y0) / g); xs, ys = X0 + (np.arange(nx) + .5) * g, Y0 + (np.arange(ny) + .5) * g; XX, YY = np.meshgrid(xs, ys); gz = site.ground(XX, YY); wet = site.shore or (lambda x, y: np.full(np.shape(x), 99.)); fl = np.where((wet(XX, YY) > .35) & P_.walk(XX, YY), gz, -9.0); D = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0)]
for j in range(ny):
    for i in range(nx):
        x, y = xs[i], ys[j]
        if abs(x) > P_.reach[0] or abs(y) > P_.reach[1] or fl[j, i] < -5 and P_.reach[2] is None: continue
        h = tree.ray_cast((x, y, P_.reach[2] or gz[j, i] + 2.35), (0, 0, -1)); z = max(fl[j, i], h[0].z if h[0] and h[0].z > gz[j, i] - .05 else -9)
        if z < .3 and wet(np.array(x), np.array(y)) < .35: z = -9
        if z > -5 and any((r := tree.ray_cast((x, y, z + hh), d, .24))[0] for hh in (.55, 1.1) for d in D): z = -9
        fl[j, i] = z
rocks = [] if P_.cliffs else [(o[0].x, o[0].y, 0.35 * max(P['lod'][0].vertices[0].co.length * 0 + 1, .1) * o[2].x) for P in protos.values() if re.search('rock|boulder', P['mats'][0]) for o in P['M'] if o[2].x > .5]; trunks = [(o[0].x, o[0].y, .12 if 'culm' in P['mats'] else .45) for P in protos.values() if re.search('island|willow|bark|culm', ' '.join(P['mats'])) for o in P['M']]
for x, y, r in rocks + trunks: fl[(XX - x) ** 2 + (YY - y) ** 2 < r * r] = -9
f16 = np.round((fl + 10) * 1000).astype('<u2'); walk = dict(off=len(blob), nx=nx, ny=ny, g=g, x0=X0, y0=Y0); blob.extend(f16.tobytes()); blob.extend(b'\0' * (-len(blob) % 4))

if site.shore: dep = np.where(wet(XX, YY) < 1, gz, 1.0); save(np.clip(-dep / 2.2, 0, 1)[..., None].repeat(3, 2), 'depth', 90)
log('walk grid', int((fl > -5).sum()), 'cells')

# ---------- sky resampled to three.js directions, strength included ----------
im = bpy.data.images.load(os.path.join(ASSETS, 'hdri', 'kloppenheim_03_puresky.hdr')); src = pix(im)[..., :3]; h, w = 1024, 2048; u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); ph, th = (u - .5) * 2 * math.pi, (v - .5) * math.pi; dx, dy, dz = np.cos(th) * np.cos(ph), -np.cos(th) * np.sin(ph), np.sin(th); a = math.radians(ROT); ex, ey = dx * math.cos(a) - dy * math.sin(a), dx * math.sin(a) + dy * math.cos(a); su, sv = np.arctan2(ey, -ex) / (2 * math.pi) + .5, np.arcsin(np.clip(dz, -1, 1)) / math.pi + .5; H_, W_ = src.shape[:2]; sky = src[np.clip((sv * H_).astype(int), 0, H_ - 1), (su * W_).astype(int) % W_] * SKY * (TINT or (1, 1, 1))
hd = bpy.data.images.new('sky', w, h, float_buffer=True, is_data=True);  # data: otherwise the file is written sRGB-encoded
a4 = np.ones((h, w, 4), 'f4'); a4[..., :3] = sky; hd.pixels.foreach_set(a4.ravel()); hd.file_format = 'HDR'; hd.filepath_raw = os.path.join(OUT, 'sky.hdr'); hd.save()
MATS.get('lacquer_dark', {})['gain'] = 1.5; MATS.get('lacquer_gold', {})['gain'] = 1.8;  # leaf is rough: as pure metal it would miss the baked lamp light
az, el = math.radians(SUN[0]), math.radians(SUN[1]); open(os.path.join(OUT, 'scene.bin'), 'wb').write(blob); json.dump(dict(range=R_, sky0=sky0, meshes=MESH, materials=MATS, instances=INST, walk=walk, sun=dict(dir=[math.cos(az) * math.cos(el), math.sin(el), -math.sin(az) * math.cos(el)], color=SUN[3], strength=SUN[2], half=P_.shadow), water=bool(site.shore), **P_.page), open(os.path.join(OUT, 'scene.json'), 'w'), ensure_ascii=False, separators=(',', ':')); log('done', len(blob) // 1000000, 'MB')
