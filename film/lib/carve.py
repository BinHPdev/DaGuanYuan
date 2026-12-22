"""Stone carving: scaled dragons (龍), hornless 螭, cloud scrolls, seated guardian beasts and flaming pearls."""
import math
import numpy as np
from .core import V, unit
Z = V(0, 0, 1)

def dragon(b, path, out, r, m, tint=.75, horns=True, claws=4, scale=True):
    """path: tail to neck, (n, 3). out: direction away from the stone at each point. r: thickest radius."""
    path = np.asarray(path, float); out = np.broadcast_to(np.asarray(out, float), path.shape); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); n = max(40, int(L[-1] / (r * .22))); u = np.linspace(0, L[-1], n)
    P = np.stack([np.interp(u, L, path[:, i]) for i in range(3)], 1); N = unit(np.stack([np.interp(u, L, out[:, i]) for i in range(3)], 1)); T = unit(np.gradient(P, axis=0)); N = unit(N - T * (N * T).sum(1)[:, None]); S = np.cross(T, N); t = u / u[-1]
    R = r * np.interp(t, [0, .10, .30, .60, .88, 1], [.10, .38, .85, 1.0, .80, .72]); seg = 18; a = np.linspace(0, 2 * math.pi, seg, endpoint=False); s = u / (r * .62)
    h = .13 * np.abs(np.sin(s * math.pi)[:, None] * np.cos(a * 4.5)[None]) + .13 * np.abs(np.cos(s * math.pi)[:, None] * np.sin(a * 4.5)[None]) if scale else 0  # overlapping scales
    ring = P[:, None] + (np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * S[:, None]) * (R[:, None] * (1 + h - .08))[..., None]; b.grid(np.concatenate([ring, ring[:, :1]], 1), m, tint, True, True)
    for i in range(int(n * .06), n - 2, 3): b.add([P[i] + N[i] * R[i] * .8 - T[i] * r * .30, P[i] + N[i] * R[i] * .8 + T[i] * r * .34, P[i] + N[i] * R[i] * 1.75 - T[i] * r * .45, P[i] + N[i] * R[i] * .9 + S[i] * r * .14, P[i] + N[i] * R[i] * .9 - S[i] * r * .14], [[0, 3, 2], [3, 1, 2], [1, 4, 2], [4, 0, 2]], m, tint)  # dorsal fins
    for q in range(5): e = -T[0] * math.cos(q * .5 - 1) + S[0] * math.sin(q * .5 - 1); b.tube([P[0], P[0] + e * r * 1.3 + N[0] * r * .2, P[0] + e * r * 2.5 + S[0] * r * .5], [r * .16, r * .20, r * .03], m, 6, tint)  # tail tuft
    for f in (.36, .74):  # legs
        i = int(f * n)
        for sg in (-1, 1):
            o, d, q = P[i], S[i] * sg, T[i]; k = o + d * r * 2.1 - q * r * .7 + N[i] * r * .35; w = o + d * r * 3.0 + q * r * .7 + N[i] * r * .15; b.tube([o, k, w], [r * .66, r * .50, r * .32], m, 9, tint)
            for c in range(claws): g = (c - (claws - 1) / 2) * .55; e = unit(d * math.cos(g) + q * (math.sin(g) + .35)); b.tube([w, w + e * r * .75 + N[i] * r * .35, w + e * r * 1.25 - N[i] * r * .05], [r * .22, r * .18, r * .03], m, 6, tint)
            for c in range(3): b.tube([k, k - q * r * (.8 + .4 * c) + d * r * (.3 + .3 * c), k - q * r * (1.5 + .5 * c) + d * r * (.9 + .3 * c)], [r * .12, r * .10, r * .01], m, 5, tint)
    head(b, P[-1], T[-1], N[-1], r * 1.05, m, tint, horns)

def head(b, o, t, n, r, m, tint=.75, horns=True):
    s = np.cross(t, n); at = lambda x, y, z: o + (t * x + s * y + n * z) * r
    b.tube([at(-.6, 0, 0), at(.2, 0, .12), at(1.0, 0, .30), at(1.7, 0, .22), at(2.4, 0, .16), at(2.9, 0, .26), at(3.15, 0, .16)], np.array([.80, 1.02, 1.05, .78, .60, .62, .30]) * r, m, 14, tint)
    b.tube([at(.5, 0, -.45), at(1.3, 0, -.75), at(2.1, 0, -.88), at(2.6, 0, -.72)], np.array([.42, .42, .34, .12]) * r, m, 10, tint)
    for y in (-1, 1):
        b.lathe(at(1.15, y * .62, .78) - Z * r * .2, [(.03 * r, 0), (.22 * r, .07 * r), (.27 * r, .2 * r), (.20 * r, .34 * r), (.02 * r, .42 * r)], m, 10, tint); b.tube([at(.8, y * .35, .95), at(1.3, y * .75, 1.18), at(1.8, y * .85, .85)], np.array([.10, .20, .05]) * r, m, 7, tint)  # eye, brow
        b.lathe(at(2.95, y * .32, .55) - Z * r * .1, [(.02 * r, 0), (.17 * r, .08 * r), (.14 * r, .22 * r), (.02 * r, .28 * r)], m, 8, tint)  # nostrils
        w = np.linspace(0, 1, 12); b.tube(np.stack([at(2.8 + .9 * math.sin(q * 2.6), y * (.45 + 1.9 * q), .1 - .5 * q + .6 * math.sin(q * 6)) for q in w]), r * .10 * (1 - .8 * w), m, 6, tint)  # whiskers
        for k in range(4): b.tube([at(1.0 - .25 * k, y * .75, -.35 + .32 * k), at(.0 - .4 * k, y * (1.5 + .1 * k), -.55 + .5 * k), at(-1.1 - .35 * k, y * (1.55 - .1 * k), -.2 + .62 * k), at(-1.7 - .2 * k, y * (1.9 - .2 * k), .25 + .6 * k)], np.array([.18, .24, .17, .02]) * r, m, 7, tint)  # mane
        if horns: b.tube([at(.55, y * .42, .95), at(-.3, y * .62, 1.75), at(-1.4, y * .85, 2.15), at(-2.2, y * .75, 2.75)], np.array([.19, .16, .12, .02]) * r, m, 8, tint); b.tube([at(-.7, y * .70, 1.90), at(-.9, y * 1.15, 2.55)], np.array([.11, .02]) * r, m, 6, tint)

def cloud(b, c, u, w, s, m, tint=.7, n=None):
    """祥雲: three curls and a trailing wisp in the plane (u, w)."""
    c, u, w = map(np.asarray, (c, u, w))
    for x, z, k, g in ((-.42, 0, .30, 1), (.40, .02, .28, -1), (0, .30, .34, 1)):
        q = np.linspace(0, 5.6, 20); rr = k * np.exp(-q * .27); b.tube(np.stack([c + (u * (x + g * p * math.cos(t - .6)) + w * (z + p * math.sin(t - .6))) * s for p, t in zip(rr, q)]), np.linspace(.040, .062, 20) * s, m, 6, tint)
    q = np.linspace(0, 1, 9); b.tube(np.stack([c + (u * (.5 + .75 * p) + w * (-.12 + .10 * math.sin(p * 5))) * s for p in q]), .055 * s * (1 - .85 * q), m, 6, tint)

def pearl(b, c, r, m, tint=.95):
    b.lathe(V(*c) - Z * r, [(.05 * r, 0), (.6 * r, .2 * r), (.95 * r, .7 * r), (r, r), (.95 * r, 1.3 * r), (.6 * r, 1.8 * r), (.05 * r, 2 * r)], m, 16, tint)
    for i in range(5): a = -.9 + i * .45; d = V(math.sin(a), 0, math.cos(a)); b.tube([V(*c) + d * r * .8, V(*c) + d * r * 1.5 + V(.22 * r, 0, 0), V(*c) + d * r * (2.4 - abs(a) * .5)], [.24 * r, .18 * r, .02 * r], m, 6, tint)

def guardian(b, p, f, s, m, tint=.7):
    """臥獸: a crouching 麒麟 at p, facing the horizontal direction f. About s metres tall."""
    p = V(*p); f = unit(V(*f, 0)); w = np.cross(Z, f); at = lambda x, y, z: p + (f * x + w * y + Z * z) * s
    b.tube([at(-.62, 0, .26), at(-.38, 0, .36), at(0, 0, .42), at(.24, 0, .50), at(.36, 0, .66)], np.array([.16, .27, .25, .26, .19]) * s, m, 16, tint)
    for y in (-1, 1):
        b.tube([at(-.42, y * .20, .30), at(-.24, y * .28, .24), at(-.46, y * .27, .06), at(-.18, y * .28, .05)], np.array([.16, .15, .08, .07]) * s, m, 10, tint); b.tube([at(.20, y * .18, .40), at(.24, y * .22, .16), at(.30, y * .22, .05), at(.46, y * .22, .05)], np.array([.13, .085, .07, .07]) * s, m, 10, tint)
        for k in range(4): b.tube([at(.24 - .13 * k, y * .22, .62 - .05 * k), at(.12 - .14 * k, y * .31, .56 - .05 * k), at(.00 - .14 * k, y * .27, .66 - .06 * k)], np.array([.05, .055, .01]) * s, m, 6, tint)
    head(b, at(.34, 0, .74), unit(f * .97 - Z * .1), unit(Z + f * .1), .155 * s, m, tint, True)
    for k in range(3): b.tube([at(-.60, 0, .30), at(-.80, (k - 1) * .10, .48), at(-.70, (k - 1) * .16, .74)], np.array([.07, .085, .01]) * s, m, 7, tint)
