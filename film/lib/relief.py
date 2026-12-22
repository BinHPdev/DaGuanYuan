"""Carved stone panels as height fields. The dragon is a real carving: a CC0 photograph of a 御路 relief turned into heights by film/gen_relief.py.
The 卷草 border is cut here. Panel axes: x right, y up, metres."""
import math, os
import numpy as np
from .core import FILM

_Z = None
def dragon():
    """正面坐龍 over 海水江崖, (rows from the top, columns), 0..1; real proportions 0.735 wide to 1 high."""
    global _Z
    if _Z is None: import bpy; im = bpy.data.images.load(os.path.join(FILM, 'data', 'long_yulu.png')); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.empty(w * h * 4, 'f4'); im.pixels.foreach_get(a); _Z = a.reshape(h, w, 4)[::-1, :, 0].copy(); bpy.data.images.remove(im)
    return _Z
CLOUD, WAVES, HEAD, WHOLE = (.495, .637, .0, .285), (.862, .985, .02, .98), (.015, .40, .04, .96), (0, 1, 0, 1)   # crops: top, bottom, left, right

def cut(crop, nx, ny, flip=False):
    z = dragon(); H, W = z.shape; t, b, l, r = crop; y = np.linspace(b, t, ny) * (H - 1); x = np.linspace(l, r, nx) * (W - 1); x = x[::-1] if flip else x; i, j = np.minimum(y.astype(int), H - 2), np.minimum(x.astype(int), W - 2); u, v = (y - i)[:, None], (x - j)[None]
    q = z[i][:, j] * (1 - u) * (1 - v) + z[i + 1][:, j] * u * (1 - v) + z[i][:, j + 1] * (1 - u) * v + z[i + 1][:, j + 1] * u * v; return np.clip(q - np.percentile(q, 3), 0, 1)

def lay(b, Z, dx, o, u, w, m, tint=.62):
    """Mesh heights Z (rows upwards) on the plane through o (middle of the foot) with unit axes u, w, rising along u × w. Hollows keep their dirt."""
    o, u, w = (np.asarray(a, float) for a in (o, u, w)); n = np.cross(u, w); ny, nx = Z.shape; k = Z.copy()
    for _ in range(10): k = np.pad(k, 1, 'edge'); k = (k[1:-1, 1:-1] + k[:-2, 1:-1] + k[2:, 1:-1] + k[1:-1, :-2] + k[1:-1, 2:]) / 5
    X, Y = np.meshgrid((np.arange(nx) - (nx - 1) / 2) * dx, np.arange(ny) * dx); r = max(float(np.ptp(Z)), 1e-6); G = o + X[..., None] * u + Y[..., None] * w + Z[..., None] * n; b.grid(G, m, np.clip(tint - .34 + .52 * Z / r + (Z - k) / r * 4.2, .02, 1).ravel(), True, True)

def panel(b, crop, W, H, depth, dx, o, u, w, m, repeat=1, tint=.62):
    """One crop of the carving, W × H metres, or `repeat` of them mirrored end to end."""
    nx, ny = int(W / repeat / dx) + 1, int(H / dx) + 1; P = [cut(crop, nx, ny, i % 2 == 1) for i in range(repeat)]; Z = np.concatenate([P[0]] + [p[:, 1:] for p in P[1:]], 1) * depth; e = np.minimum(np.arange(Z.shape[0]), np.arange(Z.shape[0])[::-1])[:, None]; f = np.minimum(np.arange(Z.shape[1]), np.arange(Z.shape[1])[::-1])[None]; Z = Z * np.clip(np.minimum(e, f) / 3, 0, 1); lay(b, Z, dx, o, u, w, m, tint)

def bordered(w, h, dx, border, depth, rng):
    """Flat frame with a shallow 卷草 vine cut into it, and the sunk field inside; returns heights and the field's slice."""
    nx, ny = int(w / dx) + 1, int(h / dx) + 1; X, Y = np.meshgrid((np.arange(nx) - (nx - 1) / 2) * dx, np.arange(ny) * dx); e = np.minimum(np.minimum(X + w / 2, w / 2 - X), np.minimum(Y, h - Y)); Z = np.where(e < border, depth * .62, 0.); f = border * .10
    for a in (.10, .90): Z -= depth * .16 * np.exp(-((e - border * a) / (f * .45)) ** 2) * (e < border)
    c = border / 2
    def groove(P, r):
        for x, y in P:
            i0, i1, j0, j1 = int((x + w / 2 - 3 * r) / dx), int((x + w / 2 + 3 * r) / dx) + 2, int((y - 3 * r) / dx), int((y + 3 * r) / dx) + 2; i0, j0 = max(i0, 0), max(j0, 0); s = slice(j0, j1), slice(i0, i1); D = np.hypot(X[s] - x, Y[s] - y); V[s] = np.maximum(V[s], np.exp(-(D / r) ** 2))
    V = np.zeros(Z.shape); a, t = w / 2 - c, h - c
    for A, B in (((-a, c), (a, c)), ((a, c), (a, t)), ((a, t), (-a, t)), ((-a, t), (-a, c))):
        A, B = np.array(A), np.array(B); L = np.hypot(*(B - A)); d = (B - A) / L; n = np.array([-d[1], d[0]]); k = max(2, round(L / (border * .92))); l = L / k
        for j in range(k):
            g = 1 if j % 2 else -1; q = np.linspace(0, 1, 26); groove([A + d * l * (j + s) + n * g * border * .24 * math.sin(s * math.pi) for s in q], border * .036); s = np.linspace(0, 6.2, 40); o = A + d * l * (j + .5) - n * g * border * .03; groove([o + (d * -math.cos(p) + n * g * math.sin(p)) * border * .19 * math.exp(-p * .16) for p in s], border * .032)
            for v in (.15, .86): p0 = A + d * l * (j + v) - n * g * border * .20; groove([p0 + d * border * .10 * p + n * g * border * .05 * p * p for p in np.linspace(-1, 1, 9)], border * .05)
    Z += V * depth * .22 * (e < border * .88) * (e > border * .12); i, j = int(round(border / dx)), int(round(border / dx)); return Z, (slice(j, ny - j), slice(i, nx - i))

def yulu(b, w, h, o, u, up, m, dx=.0068, depth=.20, border=.24):
    """御路石: the whole dragon in its carved frame."""
    Z, s = bordered(w, h, dx, border, depth, None); q = Z[s]; z = cut(WHOLE, q.shape[1], q.shape[0]) * depth; e = np.minimum(np.arange(q.shape[0]), np.arange(q.shape[0])[::-1])[:, None]; f = np.minimum(np.arange(q.shape[1]), np.arange(q.shape[1])[::-1])[None]; Z[s] = z * np.clip(np.minimum(e, f) / 4, 0, 1); lay(b, Z, dx, o, u, up, m)
