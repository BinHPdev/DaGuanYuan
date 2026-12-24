"""Plainer versions for shared plants that were baked with a single level of detail (lotus) or without a distant one (grass): fewer triangles over the same vertices, so nothing is baked again.
Run: Blender -b --factory-startup -P film/web/lod.py     Prototypes that already have the level are left alone."""
import bpy, json, glob, os, re, numpy as np
from mathutils import Vector; from mathutils.kdtree import KDTree
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/public/film/yuan/common/'); KINDS = (('lotus', 1, (.24, .075)), ('grass', 2, (.3,)))   # name, levels it was baked with, what to add: shares of the last of them
DT = np.dtype([('p', '<u2', 4), ('u', '<f4', 2), ('n', 'i1', 4), ('c', 'u1', 4), ('l', 'u1', 4)])

def thin(p, n, f, ratio):
    """Collapse edges, then name each corner that is left by the nearest vertex there was, facing the same way."""
    u, inv = np.unique(np.round(p, 5), axis=0, return_inverse=True); g = inv.ravel()[f]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
    me = bpy.data.meshes.new('t'); me.from_pydata(u.tolist(), [], g.tolist()); o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    q = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); kd = KDTree(len(p)); [kd.insert(v, i) for i, v in enumerate(p.tolist())]; kd.balance(); out = []
    for t in q.polygons:
        N = np.array(t.normal); c = [max(kd.find_n(q.vertices[i].co, 4), key=lambda r: -r[2] * 40 + abs(float(n[r[1]] @ N)))[1] for i in t.vertices]
        if len(set(c)) == 3: out.append(c)
    bpy.data.objects.remove(o); return np.array(out, '<u4').reshape(-1, 3)

for f in sorted(glob.glob(D + '*.json')):
    J = json.load(open(f))
    kind = next((q for q in KINDS if re.search(q[0], ' '.join(J['materials'])) and len(J.get('lods', [])) == q[1]), None)
    if not kind: continue
    raw = bytearray(open(f[:-4] + 'bin', 'rb').read()); say = []; raw.extend(b'\0' * (-len(raw) % 4))
    base = J['lods'][-1]
    for l, r in enumerate(kind[2], 1):
        L = []
        for k, mat in base:
            m = J['meshes'][k]; v = np.frombuffer(bytes(raw[m['v'][0]:m['v'][0] + 28 * m['v'][1]]), DT); p = v['p'][:, :3] / 65535 * m['size'] + m['lo']; i = np.frombuffer(bytes(raw[m['i'][0]:m['i'][0] + 4 * m['i'][1]]), '<u4').reshape(-1, 3); t = thin(p, v['n'][:, :3] / 127., i, r)
            if len(t): e = f'{k}_l{l}'; J['meshes'][e] = {**m, 'i': [len(raw), t.size]}; raw.extend(t.tobytes()); L.append([e, mat]); say.append(f'{mat} {len(i)}->{len(t)}')
        J['lods'].append(L)
    open(f[:-4] + 'bin', 'wb').write(raw); json.dump(J, open(f, 'w'), separators=(',', ':')); print('LOD', os.path.basename(f)[:-5], 'far', J['far'], say)
