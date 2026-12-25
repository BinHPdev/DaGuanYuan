"""湖石: lake stone piled into hills or set up as single peaks, 「瘦、皺、漏、透」. Shaped as distance fields (film/lib/sculpt.py)."""
import math
import numpy as np
from ..lib.core import V, unit
from ..lib import mats
from ..lib.sculpt import Field

def heap(F, x, y, H, R, rng, head=1.):
    """One peak: a waist, a cloud head hanging over it, and shoulders, piled from lumps."""
    n = max(4, int(H / .6)); lean = rng.normal(0, .10, 2)
    for i in range(n):
        t = i / (n - 1); r = R * float(np.interp(t, (0, .25, .5, .72, .88, 1), (1.05, .92, .66, .60 * head, .60 * head, .30 * head))); a = rng.uniform(0, 6.283); q = R * .34 * (1 - .4 * t); c, s = math.cos(a), math.sin(a)
        F.ball((x + lean[0] * t * H + q * math.cos(a * 3), y + lean[1] * t * H + q * math.sin(a * 3) * .7, H * t * .93), (r * rng.uniform(.75, 1.2), r * rng.uniform(.6, .9), H / n * rng.uniform(.8, 1.3)), .12, R=np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]))

def eyes(F, rng, n, size=1., z=(.5, 99)):
    """漏、透: a few openings worn right through, wider at the mouth, never round."""
    p, g = F.surface(rng, n, .2, z)
    for c, g in zip(p, g): d = unit(-g + rng.normal(0, .4, 3)); d[2] *= .35; L = rng.uniform(.8, 2.0) * size; e = rng.uniform(.12, .30) * size; m = c + d * L * .5 + rng.normal(0, .2 * size, 3); F.path([c + g * .25 * size, m, c + d * L], [e * 1.7, e, e * 1.4], .22 * size, True); F.path([c + g * .1 * size, c + V(*rng.normal(0, .5, 2), rng.uniform(.5, 1.1)) * size * .8], [e, e * .4], .15 * size, True)
def weather(F, rng, size=1., a=1.):
    """皺: folds and flutes that run down, sharp on the ridge and round in the furrow."""
    w = .5 * F.noise(rng, 1.1 * size); r = lambda c, s: np.abs(F.noise(rng, c * size, s) + w * .35)
    F.f += (a * size * (.26 * (.35 - r(1.15, (1, 1, 2.2))) + .26 * (.32 - r(.52, (1, 1, 2.4))) + .13 * (.32 - r(.25, (1, 1, 1.9))) + .035 * F.noise(rng, .15 * size))).astype('f4')

def warped(lo, hi, d, rng, amp=.38, size=1.):
    F = Field(lo, hi, d); w = [amp * F.noise(rng, 1.7 * size) + amp * .5 * F.noise(rng, .6 * size) for _ in range(3)]; w[2] = w[2] * .5; return F.bend(*w)

_peaks = {}
def peak(coll, loc, rot=0., H=2.6, seed=1, s=1., d=.03):
    """石峰: a single stone standing on end."""
    import bpy
    k = (H, seed)
    for core in (0, .30, .45):   # a waist worn through is built again around a core
        if k in _peaks: break
        rng = np.random.default_rng(seed); w = H * .27; z = H / 3.2; F = warped((-w * 2.4, -w * 2., -.3), (w * 2.4, w * 2., H * 1.2), d, rng, .30 * z, z); heap(F, 0, 0, H, w, rng, 1.5); eyes(F, rng, 11, z * .8); weather(F, rng, z * .85); q = np.linspace(-.1, .82, 7)
        if core: F.warp = None; F.path(np.stack([.10 * w * np.sin(q * 9 + seed), .10 * w * np.cos(q * 7), q * H], 1), np.interp(q, (0, .5, .9), (1.3, 1., .7)) * w * core, .16 * z)
        o = F.mesh('石峰', mats.taihu(), bpy.data.collections.new('_峰'), adapt=.1, r=.10)
        if F.parts == 1 or core > .4: _peaks[k] = o
    o = bpy.data.objects.new('石峰', _peaks[k].data); o.location = loc; o.rotation_euler[2] = rot; o.scale = (s, s, s); coll.objects.link(o); return o

def screen(coll, rng, path_x, face, plane, d=.085):
    """翠嶂: a hill of lake stone across the way in, some fifty metres long, with a winding cave under it. face = (x, z, half width, half height), plane: where one tall rock is worn flat for the inscription."""
    F = warped((-29, -6.2, -.5), (29, 9.4, 9.8), d, rng, .45); X, Y, Z = F.ax[0][:, None], F.ax[1][None, :], F.ax[2]
    ridge = np.interp(np.abs(F.ax[0] - 1), (0, 6, 18, 25, 28), (5.2, 4.6, 3.7, 2.0, .2))[:, None] * (1 + .20 * np.sin(X * .62 + .6) + .14 * np.sin(X * 1.31 + 2)); h = ridge * np.clip(1 - np.abs((Y - 2.2 + .004 * X * X) / 5.4) ** 2.6, -1, 1) - .3; F.f = np.minimum(F.f, ((Z[None, None] - h[..., None]) * .55).astype('f4'))   # the body of the hill
    for x, y, H, R in ((4.6, .8, 8.0, 1.8), (-3.4, 1.1, 7.0, 1.7), (7.4, .1, 5.8, 1.4), (-6.4, -.6, 5.2, 1.25), (-12.4, .4, 6.6, 1.75), (-9.6, 1.8, 5.4, 1.2), (13.2, .6, 6.9, 1.8), (10.4, 2, 5.0, 1.2), (-18.6, .4, 5.3, 1.35), (-15.4, 1.8, 4.6, 1.1), (19.6, .2, 5.4, 1.3), (16.6, 1.8, 4.6, 1.1), (1.0, 3.2, 7.4, 1.7), (-24., .4, 3.4, 1.1), (24.6, .2, 3.6, 1.1)): heap(F, x, y, H, R, rng, 1.25)  # the peaks that stand out: 「或如鬼怪，或如猛獸，縱橫拱立」
    for x, y, H in ((-3.1, -3.4, 2.5), (4.3, -3.5, 3.0), (6.4, -3.9, 1.6), (-5.2, -3.6, 1.5), (-9.4, -3.2, 2.0), (-15.5, -2.9, 2.4), (11.6, -3.1, 2.2), (17.6, -2.7, 1.9), (-20.5, -2.5, 1.5)): heap(F, x, y, H, .72, rng, 1.3)   # outliers at its foot
    fx, fz, fw, fh = face
    for u, z, r in ((-1.9, 3.1, 1.1), (-.7, 3.4, 1.2), (.6, 3.3, 1.2), (1.9, 3.2, 1.1), (-1.8, 4.6, 1.1), (-.5, 5.0, 1.1), (.9, 4.9, 1.2), (2.0, 4.6, 1.0), (-2.3, 1.7, 1.0), (2.1, 1.7, 1.0)): F.ball((fx + u, -2.3, z), (r, 1.35, r * .8), .15)   # the brow over the cave's mouth
    F.ball((fx, plane + .62, fz - .35), (fw + .42, 1.15, fh + .85), .25); F.ball((fx + .1, plane + .9, fz + 1.0), (fw + .5, 1.2, .95), .25)   # the tall rock beside the mouth
    F.warp = [w * .5 for w in F.warp]; eyes(F, rng, 60, 1.25); y = np.linspace(-7.5, 11, 38); Q = np.stack([path_x(y), y, 0 * y + 1.15], 1); w = .13 * np.sin(y * 1.9) + .08 * np.sin(y * 4.1 + 1)   # the way through: high enough for tall men, lit by two shafts
    cave = lambda q: [F.path(Q + [0, 0, dz], r * q + w * (q > .95), .20, True) for dz, r in ((-.6, 1.12), (0, 1.16), (.55, 1.08), (.95, .82))]; cave(1.)
    for yy, dx in ((1.2, .5), (4.6, -.4)): a = V(float(path_x(yy)), yy, 2.4); F.path([a, a + V(dx, -.5, 2.4), a + V(dx * 2, -1.0, 7)], [.45, .50, .7], .3, True)
    W = [.22 * F.noise(rng, .8) for _ in range(3)]; F.stones(rng, 1.5, .22, .07, .11, squash=(1, 1, 1.35), warp=W); weather(F, rng, 1., 1.15); F.warp = None
    cave(.86); F.block((fx, plane + .55, fz), (fw - .02, .5, fh - .02), .25, .20)   # room to walk; no hole runs through the face
    q, (X, Y, Z) = F.near((fx, plane, fz), (fw + .8, 1.8, fh + .9)); r = np.maximum(np.abs(X) / (fw + .10), np.abs(Z) / (fh + .10)); rim = np.clip((r - .82) / .5, 0, 1) ** 2 * .75; W = .05 * np.sin(X * 5 + 2 * Z) * np.sin(Z * 3.1 + 1)
    F.f[q] = np.where((r < 1.5) & (Y < .9), np.maximum(F.f[q], W * np.clip(r - .5, 0, 1) - rim - Y), F.f[q]).astype('f4')   # worn flat, and rolling back into the wild rock all round
    F.f[:, :, 0] = np.maximum(F.f[:, :, 0], .02); return F.mesh('湖石山', mats.taihu(), coll, adapt=.05, r=.26), F
