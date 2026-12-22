"""Mesh builder and shared helpers. Units are metres, z up. Layout (x, z) maps to Blender (x, -z)."""
import bpy, math, os
import numpy as np
from mathutils import Matrix, Vector
FILM = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(FILM, 'assets')
V = lambda *a: np.array(a, dtype=float)

def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

def collection(name, parent=None):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name); (parent or bpy.context.scene.collection).children.link(c)
    return c

class Builder:
    """Collects polygons per material and emits one mesh object. `tint` is a per-vertex random/grey value."""
    def __init__(self, name): self.name, self.v, self.f, self.m, self.t, self.s, self.mats, self.n = name, [], [], [], [], [], [], 0
    def add(self, verts, faces, mat, tint=0.5, smooth=False):
        verts = np.asarray(verts, float).reshape(-1, 3)
        if mat not in self.mats: self.mats.append(mat)
        k = self.mats.index(mat)
        self.v.append(verts); self.t.append(np.broadcast_to(np.asarray(tint, float), (len(verts),)))
        if isinstance(faces, np.ndarray):
            fl = (faces + self.n).tolist()
            if faces.shape[1] == 4 and (faces[:, 2] == faces[:, 3]).any(): fl = [f[:3] if f[2] == f[3] else f for f in fl]  # triangles written as quads: a repeated corner hangs Blender's mesh tools
        else: fl = [[i + self.n for i in f] for f in faces]
        self.f += fl; self.m += [k] * len(fl); self.s += [smooth] * len(fl); self.n += len(verts)
    def box(self, c, size, mat, rot=None, tint=0.5, bevel=0.0):
        c, h = np.asarray(c, float), np.asarray(size, float) / 2
        b = min(bevel, *(h * .9)) if bevel else 0
        if not b:
            p = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * h
            f = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
        else:  # chamfered box: three insets per corner
            p, f, idx = [], [], {}
            for x in (-1, 1):
                for y in (-1, 1):
                    for z in (-1, 1):
                        s = np.array([x, y, z])
                        for a in range(3):
                            q = s * (h - b); q[a] = s[a] * h[a]; idx[x, y, z, a] = len(p); p.append(q)
            p = np.array(p)
            for a in range(3):
                u, w = (a + 1) % 3, (a + 2) % 3
                def key(sa, su, sw): r = [0, 0, 0]; r[a], r[u], r[w] = sa, su, sw; return tuple(r)
                for sa in (-1, 1):
                    q = [idx[key(sa, *k) + (a,)] for k in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                    f.append(q if sa > 0 else q[::-1])
                for su in (-1, 1):  # edges along axis a
                    for sw in (-1, 1):
                        q = [idx[key(-1, su, sw) + (u,)], idx[key(1, su, sw) + (u,)], idx[key(1, su, sw) + (w,)], idx[key(-1, su, sw) + (w,)]]
                        f.append(q if su * sw > 0 else q[::-1])
            for x in (-1, 1):
                for y in (-1, 1):
                    for z in (-1, 1):
                        q = [idx[x, y, z, a] for a in range(3)]; f.append(q if x * y * z > 0 else q[::-1])
        if rot is not None: p = p @ np.asarray(rot).T
        self.add(p + c, f, mat, tint)
    def beam(self, a, b, w, h, mat, up=(0, 0, 1), tint=0.5, bevel=0.0):
        a, b = np.asarray(a, float), np.asarray(b, float); x = unit(b - a); y = np.cross(np.asarray(up, float), x)
        y = unit(y) if np.linalg.norm(y) > 1e-6 else V(0, 1, 0)
        self.box((a + b) / 2, (np.linalg.norm(b - a), w, h), mat, np.stack([x, y, np.cross(x, y)], 1), tint, bevel)
    def tube(self, path, radius, mat, seg=12, tint=0.5, cap=True, noise=0, rng=None):
        path = np.asarray(path, float); r = np.broadcast_to(np.asarray(radius, float), (len(path),))
        t = unit(np.gradient(path, axis=0)); ref = V(0, 0, 1) if abs(t[0][2]) < .9 else V(1, 0, 0)
        u = unit(np.cross(ref, t[0])); rings = []
        for i in range(len(path)):
            u = unit(u - t[i] * np.dot(u, t[i])); w = np.cross(t[i], u); a = np.linspace(0, 2 * math.pi, seg, endpoint=False)
            rr = r[i] * (1 + (noise * rng.uniform(-1, 1, seg) if noise else 0))
            rings.append(path[i] + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w) * np.reshape(rr, (-1, 1)))
        n = len(path); f = [[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(n - 1) for j in range(seg)]
        if cap: f += [list(range(seg))[::-1], [(n - 1) * seg + j for j in range(seg)]]
        self.add(np.concatenate(rings), f, mat, tint, True)
    def lathe(self, c, prof, mat, seg=24, tint=0.5, square=0.0, smooth=True):
        """prof: [(radius, z)...]"""
        a = np.linspace(0, 2 * math.pi, seg, endpoint=False); P = []
        k = 1 / np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a))); k = 1 + square * (k - 1)
        for r, z in prof: P.append(np.stack([r * k * np.cos(a), r * k * np.sin(a), np.full(seg, z)], 1))
        n = len(prof); f = [[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(n - 1) for j in range(seg)]
        f += [list(range(seg))[::-1], [(n - 1) * seg + j for j in range(seg)]]
        self.add(np.concatenate(P) + np.asarray(c, float), f, mat, tint, smooth)
    def grid(self, P, mat, tint=0.5, smooth=True, flip=False):
        """P: (n, m, 3) surface points."""
        n, m = P.shape[:2]; i = np.arange(n * m).reshape(n, m)
        f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        self.add(P.reshape(-1, 3), f[:, ::-1] if flip else f, mat, tint, smooth)
    def build(self, coll=None, loc=(0, 0, 0), rot=0.0):
        me = bpy.data.meshes.new(self.name); me.from_pydata(np.concatenate(self.v), [], self.f); 
        for m in self.mats: me.materials.append(m)
        me.polygons.foreach_set('material_index', self.m); me.polygons.foreach_set('use_smooth', self.s)
        at = me.attributes.new('tint', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.concatenate(self.t).astype('f4')); me.update()
        ob = bpy.data.objects.new(self.name, me); ob.location = loc; ob.rotation_euler[2] = rot
        (coll or bpy.context.scene.collection).objects.link(ob); return ob
