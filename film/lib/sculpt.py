"""Sculpture as distance fields: solids are blended and carved on a grid, then turned into one closed mesh. For lake stone, lions, anything a chisel or water has shaped.
f < 0 is inside. Everything is in metres; each solid only touches the cells near it."""
import math, bpy
import numpy as np
from .core import Builder

class Field:
    def __init__(self, lo, hi, d):
        self.lo, self.d = np.array(lo, float), d; self.n = np.ceil((np.array(hi, float) - lo) / d).astype(int) + 1; self.f = np.full(self.n, 9., 'f4'); self.ax = [self.lo[i] + np.arange(self.n[i]) * d for i in range(3)]; self.warp = None
    def bend(self, *w): self.warp = w; return self       # offsets added to the coordinates before solids are measured
    def near(self, c, r):
        """Grid slice around c within r (scalar or per axis) and the offsets from c there."""
        a = np.clip(np.floor((np.asarray(c) - r - self.lo) / self.d).astype(int), 0, self.n - 1); b = np.clip(np.ceil((np.asarray(c) + r - self.lo) / self.d).astype(int) + 1, a + 1, self.n); s = tuple(slice(i, j) for i, j in zip(a, b))
        P = [self.ax[0][s[0]][:, None, None] - c[0], self.ax[1][s[1]][None, :, None] - c[1], self.ax[2][s[2]][None, None, :] - c[2]]
        return s, ([p + w[s] for p, w in zip(P, self.warp)] if self.warp else P)
    def put(self, s, g, k=.08, cut=False):
        """Smooth union with the solid g, or smooth subtraction of it."""
        f = self.f[s]; g = -g if cut else g; a, b = (-f, -g) if cut else (f, g); h = np.maximum(k - np.abs(a - b), 0) / k; m = np.minimum(a, b) - h * h * k * .25; self.f[s] = -m if cut else m
    def ball(self, c, r, k=.08, cut=False, R=None):
        """Ellipsoid with radii r, turned by the matrix R (columns are its axes)."""
        r = np.broadcast_to(np.asarray(r, float), (3,)); m = float(r.max()) + k + (.8 if self.warp else 0); s, P = self.near(c, m)
        if R is not None: P = [sum(R[j][i] * P[j] for j in range(3)) for i in range(3)]
        q = np.sqrt(sum((p / e) ** 2 for p, e in zip(P, r))); self.put(s, ((q - 1) * (r.min() if r.min() * 2.2 > r.max() else (r.min() * r.max()) ** .5)).astype('f4'), k, cut)
    def rod(self, a, b, ra, rb=None, k=.08, cut=False):
        a, b = np.asarray(a, float), np.asarray(b, float); rb = ra if rb is None else rb; c, e = (a + b) / 2, (b - a) / 2; s, P = self.near(c, np.abs(e) + max(ra, rb) + k + (.8 if self.warp else 0)); t = np.clip(sum(p * v for p, v in zip(P, e)) / max(float(e @ e), 1e-9), -1, 1); self.put(s, (np.sqrt(sum((p - v * t) ** 2 for p, v in zip(P, e))) - (ra + rb) / 2 - (rb - ra) / 2 * t).astype('f4'), k, cut)
    def path(self, Q, r, k=.08, cut=False): r = np.broadcast_to(r, (len(Q),)); [self.rod(Q[i], Q[i + 1], r[i], r[i + 1], k, cut) for i in range(len(Q) - 1)]
    def block(self, c, h, soft=.03, k=.04, cut=False, R=None):
        h = np.asarray(h, float); s, P = self.near(c, float(np.linalg.norm(h)) + k)
        if R is not None: P = [sum(R[j][i] * P[j] for j in range(3)) for i in range(3)]
        q = [np.abs(p) - e + soft for p, e in zip(P, h)]; self.put(s, (np.sqrt(sum(np.maximum(x, 0) ** 2 for x in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - soft).astype('f4'), k, cut)
    def noise(self, rng, cell, stretch=(1, 1, 1)):
        """Smooth noise in about -1..1 with features of the given size."""
        out = None; e = [np.maximum((self.n[i] * self.d) / (cell * stretch[i]), 1) for i in range(3)]; L = rng.uniform(-1, 1, [int(x) + 4 for x in e]).astype('f4')
        for i in range(3):
            u = (np.arange(self.n[i]) * self.d) / (cell * stretch[i]) + .5; j = u.astype(int); t = (u - j).astype('f4'); w = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6]; sh = [1, 1, 1]; sh[i] = -1; L = sum(np.take(L, np.minimum(j + q, L.shape[i] - 1), i) * w[q].reshape(sh) for q in range(4))
        return L * 2.6
    def stones(self, rng, cell, joint=.12, wide=.10, out=.20, reach=.9, squash=(1, 1, 1), warp=None):
        """Break the surface into separate stones about `cell` across: open joints between them, each set forward or back a little and tilted by itself."""
        m = np.nonzero(np.abs(self.f) < reach); e = cell * np.array(squash); q = np.stack([self.ax[i][m[i]] for i in range(3)], 1).astype('f4')
        if warp is not None: q = q + np.stack([w[m] for w in warp], 1)
        q = q / e; b = np.floor(q).astype(int); o = b.min(0) - 2; n = tuple(b.max(0) - o + 3); J = rng.uniform(0, 1, (*n, 3)).astype('f4'); T = rng.normal(0, 1, (*n, 4)).astype('f4'); f1, f2 = np.full(len(q), 9., 'f4'), np.full(len(q), 9., 'f4'); lift = np.zeros(len(q), 'f4')
        for d in np.ndindex(3, 3, 3):
            k = b - o + np.array(d) - 1; k_ = tuple(k.T); v = q - (k + o + J[k_]); r = np.sqrt((v * v).sum(1)); t = T[k_]; first = r < f1; f2 = np.where(first, f1, np.minimum(f2, r)); f1 = np.where(first, r, f1); lift = np.where(first, t[:, 0] * out + (v * t[:, 1:]).sum(1) * out * 1.3, lift)
        self.f[m] += np.clip(lift, -2.2 * out, 2.2 * out) + joint * np.exp(-((f2 - f1) / wide) ** 2)
    def surface(self, rng, n, within=.12, z=None):
        """Random points on the present surface with outward normals."""
        i = np.argwhere(np.abs(self.f) < within * .5); i = i[(i > 1).all(1) & (i < self.n - 2).all(1)]; i = i[rng.integers(len(i), size=n * 2)]; p = self.lo + i * self.d; g = np.stack([self.f[tuple((i + e).T)] - self.f[tuple((i - e).T)] for e in np.eye(3, dtype=int)], 1); g = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
        if z: k = (p[:, 2] > z[0]) & (p[:, 2] < z[1]); p, g = p[k], g[k]
        return p[:n], g[:n]
    def hollow(self, r):
        """How deep in a hollow each cell lies: the mean of f around it against f itself, 0 on ridges, 1 in cuts."""
        n = max(1, round(r / self.d)); g = np.clip(self.f, -3 * r, 3 * r)
        for i in range(3): c = np.cumsum(np.pad(g, [(n + 1, n) if j == i else (0, 0) for j in range(3)], 'edge'), i, dtype='f8'); m = c.shape[i]; g = ((np.take(c, range(2 * n + 1, m), i) - np.take(c, range(0, m - 2 * n - 1), i)) / (2 * n + 1)).astype('f4')
        return np.clip(.5 - (g - np.clip(self.f, -3 * r, 3 * r)) / r * .9, 0, 1)
    def at(self, A, p):
        """A looked up between the cells, p in cells."""
        i = np.clip(np.floor(p).astype(int), 0, self.n - 2); t = np.clip(p - i, 0, 1); return sum(A[tuple((i + e).T)] * np.prod(np.where(e, t, 1 - t), 1) for e in (np.array(q) for q in np.ndindex(2, 2, 2)))
    def mesh(self, name, mat, coll, loc=(0, 0, 0), rot=0., adapt=.0, r=.1, flat=None):
        """Mesh of f = 0 with the vertex attribute `tint`: 1 on ridges, 0 in hollows."""
        import openvdb as vdb
        g = vdb.FloatGrid(9.); g.copyFromArray(self.f.astype('f4')); p, t, q = g.convertToPolygons(0., adapt); h = self.at(self.hollow(r), p); p = self.lo + p * self.d; F = np.concatenate([np.column_stack([t, t[:, 2]]) if len(t) else np.zeros((0, 4), int), q]).astype(int)
        a, b, c = (p[F[:, j]] for j in (0, 1, 2)); m = (a + b + c) / 3; j = np.clip(np.round((m - self.lo) / self.d).astype(int), 1, self.n - 2); gr = np.stack([self.f[tuple((j + e).T)] - self.f[tuple((j - e).T)] for e in np.eye(3, dtype=int)], 1)
        if (np.cross(b - a, c - a) * gr).sum() < 0: F = np.where((F[:, 2] == F[:, 3])[:, None], F[:, [0, 2, 1, 1]], F[:, ::-1])
        l = np.arange(len(p))   # loose crumbs that touch neither the ground nor the main body are dropped
        while True:
            m = l[F].min(1); n = l.copy(); [np.minimum.at(n, F[:, j], m) for j in range(4)]; n = n[n]
            if (n == l).all(): break
            l = n
        u, inv, cnt = np.unique(l, return_inverse=True, return_counts=True); low = np.full(len(u), 9e9); np.minimum.at(low, inv, p[:, 2]); good = (cnt > .2 * cnt.max()) | (low < self.lo[2] + .5) & (cnt > 60); self.parts = int((good & (cnt > 200)).sum()); k = good[inv]; F = F[k[F[:, 0]]]; j = np.cumsum(k) - 1; F, p, h = j[F], p[k], h[k]
        o = Builder(name); o.add(p, F, mat, 1 - h, True); return o.build(coll, loc, rot)
