"""Real clay-tile roofs: every barrel tile, pan tile, eave disc, rafter and ridge is geometry."""
import math
import numpy as np
from .core import V, unit
from . import mats

TILE, LAC, SNOW = mats.tile, mats.lacquer, 0.0   # hooks: a stone archway swaps both; SNOW is blanket depth in metres

class Slope:
    """One roof face. s runs along the eave, t runs inward from the eave line.
    half: half eave length; run: horizontal depth; rise: height gain; hip: half-length kept at the ridge (None = straight gable sides)."""
    def __init__(self, o, right, inward, half, run, rise, hip=0.0, lift=.55, out=.35, lc=2.0, a=.60, left=True, rightc=True):
        self.o, self.r, self.i = V(*o), V(*right), V(*inward); self.half, self.run, self.rise, self.hip = half, run, rise, hip
        self.lift, self.out, self.lc, self.a = (lift, out, lc, a) if hip is not None else (0, 0, 1, a)
    def tmax(self, s):
        s = np.abs(s)
        if self.hip is None: return np.where(s <= self.half + 1e-6, self.run, 0)
        return np.where(s <= self.hip, self.run, np.minimum(self.run, np.maximum(self.half - s, 0) * self.run / max(self.half - self.hip, 1e-6)))
    def P(self, s, t):
        s, t = np.broadcast_arrays(np.asarray(s, float), np.asarray(t, float)); x = np.clip(t / self.run, -.3, 1.2)
        c = np.clip((np.abs(s) - (self.half - self.lc)) / self.lc, 0, 1.15); e = self.out * c ** 2; z = self.rise * (self.a * x + (1 - self.a) * x * np.abs(x)) + self.lift * c ** 2.3
        p = self.o + self.r * (s + np.sign(s) * e)[..., None] + self.i * (t - e)[..., None]; p[..., 2] += z; return p
    def frame(self, s, t):
        d = 1e-3; ds = unit(self.P(s + d, t) - self.P(s - d, t)); dt = unit(self.P(s, t + d) - self.P(s, t - d)); n = unit(np.cross(ds, dt))
        return ds, dt, np.where(n[..., 2:] < 0, -n, n)

FAR = False  # distant roofs: one corrugated sheet instead of single tiles, no rafters
def sheet(b, S):
    n = max(8, int(2 * S.half / .06)); s = np.linspace(-S.half, S.half, n); u = np.linspace(0, 1, 7); T = S.tmax(s); s2, t = np.repeat(s[None], 7, 0), u[:, None] * T[None]; _, _, nn = S.frame(s2, t); b.grid(S.P(s2, t) + nn * (.02 + .075 * np.maximum(np.cos(2 * np.pi * s2 / .24), 0))[..., None], TILE(), .48, True, True)

def tiles(b, S, pitch=.24, r=.072, rng=None):
    if FAR: return sheet(b, S)
    if SNOW: blanket(b, S, rng)
    m = TILE(); n = max(1, int(2 * S.half / pitch)); L = .29
    col = (np.arange(n) - (n - 1) / 2) * pitch; s0, t0, t1 = [], [], []
    for s in col:
        T = float(S.tmax(s)) - .02; k = 0
        while k * L < T - .03: s0.append(s); t0.append(k * L); t1.append(min(T, (k + 1) * L + .02)); k += 1
    s0, t0, t1 = map(np.array, (s0, t0, t1)); N = len(s0); s0 = s0 + rng.normal(0, .004, N); lift = rng.normal(0, .003, N)
    tint = np.clip(rng.normal(.48, .20, N), 0, 1); A = np.linspace(0, math.pi, 8)
    def ring(t, rad, h):  # barrel cross-section
        s = s0[:, None] + np.cos(A)[None] * rad; tt = np.repeat(t[:, None], 8, 1); _, _, nn = S.frame(np.repeat(s0[:, None], 8, 1), tt)
        return S.P(s, tt) + nn * (np.sin(A)[None] * rad + h + lift[:, None])[..., None]
    R0, R1, R2 = ring(t0 - .012, r, .034), ring(t1, r * .93, .016), ring(t0 - .012, r * .78, .026); vv = np.concatenate([R0, R1, R2], 1).reshape(-1, 3); q = []
    for j in range(7): q.append([j, j + 1, 9 + j, 8 + j]); q.append([16 + j, 17 + j, j + 1, j])
    q += [[16, 17, 22, 23], [17, 18, 21, 22], [18, 19, 20, 21]]; base = np.array(q); f = (base[None] + (np.arange(N) * 24)[:, None, None]).reshape(-1, 4)
    b.add(vv, f, m, np.repeat(tint, 24), True)
    # pan tiles between barrels: shorter exposure, stepped
    s0p, t0p, t1p = [], [], []
    for s in np.append(col, col[-1] + pitch) - pitch / 2:
        T = max(float(S.tmax(abs(s) - pitch / 2 if abs(s) > pitch / 2 else 0)), 0) - .02; k = 0
        while k * .13 < T: s0p.append(s); t0p.append(k * .13); t1p.append(min(T, (k + 1) * .13 + .03)); k += 1
    s0p, t0p, t1p = map(np.array, (s0p, t0p, t1p)); N = len(s0p); X = np.linspace(-1, 1, 5) * pitch * .42; H = (np.linspace(-1, 1, 5) ** 2) * .032
    def pan(t, h):
        s = s0p[:, None] + X[None]; s = np.clip(s, -S.half, S.half); tt = np.repeat(t[:, None], 5, 1); _, _, nn = S.frame(s, tt); return S.P(s, tt) + nn * (H[None] + h)[..., None]
    a, c, d = pan(t0p - .01, .016), pan(t1p, 0.0), pan(t0p - .01, .000); q = []
    for j in range(4): q += [[j, j + 1, 6 + j, 5 + j], [10 + j, 11 + j, j + 1, j]]
    f = (np.array(q)[None] + (np.arange(N) * 15)[:, None, None]).reshape(-1, 4); b.add(np.concatenate([a, c, d], 1).reshape(-1, 3), f, m, np.repeat(np.clip(rng.normal(.34, .17, N), 0, 1), 15), True)
    # eave ends: round disc with relief and drooping drip tile
    for s in col:
        ds, dt, nn = S.frame(np.array(s), np.array(0.)); p = S.P(np.array(s), np.array(-.02)); out = unit(V(-dt[0], -dt[1], 0)); up = V(0, 0, 1); a = np.linspace(0, 2 * math.pi, 14, endpoint=False)
        P = [p + nn * .03 + out * z + (np.cos(a)[:, None] * ds + np.sin(a)[:, None] * up) * q for q, z in ((.078, -.02), (.078, .016), (.060, .016), (.055, .006), (.032, .006), (.022, .016))]
        k = len(P); f = [[i * 14 + j, i * 14 + (j + 1) % 14, (i + 1) * 14 + (j + 1) % 14, (i + 1) * 14 + j] for i in range(k - 1) for j in range(14)] + [[(k - 1) * 14 + j for j in range(14)]]
        b.add(np.concatenate(P), f, m, rng.uniform(.3, .7))
    for s in col[:-1] + pitch / 2:
        ds, dt, _ = S.frame(np.array(s), np.array(0.)); p = S.P(np.array(s), np.array(-.015)); out = unit(V(-dt[0], -dt[1], 0)); w = pitch * .44
        pr = [(-w, .035), (-w * .55, .005), (0, -.008), (w * .55, .005), (w, .035), (w * .82, -.035), (w * .42, -.075), (0, -.118), (-w * .42, -.075), (-w * .82, -.035)]
        P = np.array([p + ds * x + V(0, 0, z) + out * (.012 - .18 * min(z, 0)) for x, z in pr]); b.add(np.concatenate([P, P - out * .016]), [list(range(10)), list(range(10, 20))[::-1]] + [[j, (j + 1) % 10, 10 + (j + 1) % 10, 10 + j] for j in range(10)], m, rng.uniform(.3, .7))

def blanket(b, S, rng):
    """Settled snow over the tiles: soft ribs, rounded lip at the eave, thin patches near the ridge."""
    n, m = int(2 * S.half / .06), 26; s = np.linspace(-S.half + .02, S.half - .02, n); u = np.linspace(0, 1, m) ** 1.25; T = S.tmax(s); s2, t = np.repeat(s[None], m, 0), np.maximum(u[:, None] * (T[None] + .02), .0) - .05 * (1 - u[:, None]) ** 6; _, _, nn = S.frame(s2, t); q = .5 + .5 * np.cos(2 * np.pi * s2 / .24); h = SNOW * (.75 + .25 * np.sin(s2 * 1.7 + t * 2.1) + .18 * np.sin(s2 * 4.3 - t * 3)) + .085 + .022 * q * (1 - .5 * u[:, None]); P = S.P(s2, t); top = P + nn * h[..., None]; k = 5; lip = [P[0] + nn[0] * .02 + (top[0] - P[0] - nn[0] * .02) * f + np.array([0, 0, 0]) - S.i * (.055 * math.sin(math.pi * (.15 + .75 * f))) for f in np.linspace(0, 1, k)[:-1]]; b.grid(np.concatenate([np.stack(lip), top]), mats.snow(), .5, True, True)

def skirt(b, hx, hy, run, rise, z, rng, lift=.5, out=.36, beasts=3):
    """下檐: a lean-to eave on four sides around an upper storey."""
    for o, r, i, h in (((0, -hy, z), (1, 0, 0), (0, 1, 0), hx), ((hx, 0, z), (0, 1, 0), (-1, 0, 0), hy), ((0, hy, z), (-1, 0, 0), (0, -1, 0), hx), ((-hx, 0, z), (0, -1, 0), (1, 0, 0), hy)):
        S = Slope(o, r, i, h, run, rise, h - run, lift, out, min(2.2, h * .4)); tiles(b, S, rng=rng); under(b, S, rng, overhang=.9); ridge(b, hipline(S, 1, .02) - V(0, 0, .10), .18, .30, beasts, .36, rng); e = S.P(np.linspace(-h + run, h - run, 12), np.full(12, run)); ridge(b, e + V(0, 0, .0), .22, .26, 0, 0, rng)

def under(b, S, rng, board=None, overhang=1.35):
    """Sheathing, eave boards and two layers of rafters."""
    if FAR: n = 24; q = np.linspace(-S.half, S.half, n); T = S.tmax(q); b.grid(np.stack([S.P(q, T * f) - V(0, 0, .16) for f in (0, .5, 1)]), LAC('dark'), .4); return
    red, grn = LAC('red'), LAC('green'); s = np.linspace(-S.half, S.half, 61); u = np.linspace(0, 1, 13)[:, None]
    P = S.P(np.repeat(s[None], 13, 0), u * S.tmax(s)[None]); b.grid(P - V(0, 0, .012), TILE(), .2, flip=True); b.grid(P - V(0, 0, .075), board or red, .5)
    ss = np.linspace(-S.half, S.half, 81); e = S.P(ss, np.full(81, .0)); inn = S.i * .05
    for dz, h, off in ((-.02, .055, .0), (-.085, .035, .03)):
        p = e + V(0, 0, dz) + S.i * off; R = np.stack([p, p + V(0, 0, h), p + V(0, 0, h) + inn, p + inn], 0); b.grid(np.concatenate([R, R[:1]]), red, .5, False)
    n = int(2 * S.half / .20)
    for x in (np.arange(n) - (n - 1) / 2) * .20:
        T = float(S.tmax(x))
        def seg(a, c, dz, w, h, mt, rnd):
            c = min(c, T)
            if c - a < .08: return
            t = np.linspace(a, c, 4); p = S.P(np.full(4, x), t) - V(0, 0, dz)
            if rnd: b.tube(p, w, mt, 8)
            else:
                for i in range(3): b.beam(p[i], p[i + 1], w, h, mt)
        seg(.04, .62, .125, .062, .062, grn, False); seg(.46, max(overhang + .5, 1.6), .20, .040, 0, red, True)

def ridge(b, path, w=.17, h=.26, beasts=0, curl=.35, rng=None, tint=.45):
    """Plastered ridge with layered mouldings, a barrel-tile cap, and an upswept nose at the low end (path[0])."""
    m = TILE(); path = np.asarray(path, float); d = unit(np.gradient(path, axis=0)); side = unit(np.cross(d, V(0, 0, 1))); up = np.cross(side, d)
    sec = [(-.5, 0), (-.62, .10), (-.62, .18), (-.42, .22), (-.42, .62), (-.58, .68), (-.58, .78), (-.36, .84), (-.25, .97), (0, 1.03), (.25, .97), (.36, .84), (.58, .78), (.58, .68), (.42, .62), (.42, .22), (.62, .18), (.62, .10), (.5, 0)]
    R = np.stack([path + side * (x * w) + up * (z * h) for x, z in sec], 1); b.grid(R, m, tint, True, True)
    b.add(R[0], [list(range(len(sec)))], m, tint); b.add(R[-1], [list(range(len(sec)))[::-1]], m, tint)
    if curl:
        k = np.linspace(0, 1, 9); p0 = path[0] + up[0] * h * .45; P = p0 - d[0] * (k * curl)[:, None] + V(0, 0, 1) * (k ** 2.2 * curl * .95)[:, None]; b.tube(P, .062 * (1 - .62 * k), m, 10, tint)
    for i in range(beasts):  # seated figures, reading as silhouettes from the ground
        j = np.searchsorted(np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1)), .30 + i * .27); p = path[min(j, len(path) - 1)] + up[j] * h; q = .9 + .1 * (i % 2); f = -d[min(j, len(d) - 1)]; f = unit(V(f[0], f[1], 0))
        b.lathe(p, [(.045, 0), (.05, .03), (.036, .05), (.046, .09), (.036, .15), (.022, .17)], m, 8, tint); b.tube([p + V(0, 0, .15) + f * .0, p + V(0, 0, .19) + f * .03, p + V(0, 0, .19) + f * .075], [.026, .032, .014], m, 8, tint); b.tube([p + V(0, 0, .05) - f * .03, p + V(0, 0, .13) - f * .075, p + V(0, 0, .19) - f * .055], [.016, .013, .005], m, 6, tint)

def hipline(S, sign, t0=0.0, n=28):
    t = np.linspace(t0, S.run, n); s = sign * (S.half - t * (S.half - S.hip) / S.run); return S.P(s, t)

def pyramid(b, half, rise, z, rng, lift=.62, out=.42, lc=2.3, beasts=4, finial=True):
    """四角攒尖"""
    F = [((0, -half, z), (1, 0, 0), (0, 1, 0)), ((half, 0, z), (0, 1, 0), (-1, 0, 0)), ((0, half, z), (-1, 0, 0), (0, -1, 0)), ((-half, 0, z), (0, -1, 0), (1, 0, 0))]
    for o, r, i in F:
        S = Slope(o, r, i, half, half, rise, 0.0, lift, out, lc); tiles(b, S, rng=rng); under(b, S, rng); p = hipline(S, 1, .02)[:-1]; ridge(b, p - V(0, 0, .13), .21, .34, beasts, .42, rng)
        c = S.P(np.full(2, S.half), np.array([.05, .0])); q = hipline(S, 1, .1); b.beam(q[0] - V(0, 0, .22), q[14] - V(0, 0, .26), .15, .20, LAC('green'))
    if finial:
        t = z + rise; b.lathe((0, 0, t - .12), [(.42, 0), (.46, .10), (.34, .16), (.34, .26), (.42, .32), (.40, .40), (.20, .47)], TILE(), 32); b.lathe((0, 0, t + .35), [(.16, 0), (.25, .07), (.30, .18), (.25, .30), (.13, .37), (.11, .41), (.17, .46), (.18, .53), (.10, .61), (.05, .66), (.02, .78)], LAC('gold'), 32)

def gable(b, L, D, rise, z, rng, rolled=True, over=.35, bargeboard='red'):
    """悬山/硬山卷棚：L along x (total), D total depth along y."""
    run = D / 2; k = .86 if rolled else 1.0
    for sg in (1, -1):
        S = Slope((0, -sg * run, z), (sg, 0, 0), (0, sg, 0), L / 2, run * (.94 if rolled else 1), rise, None); tiles(b, S, rng=rng); under(b, S, rng)
        for e in (-1, 1):
            t = np.linspace(-.02, S.run, 24); p = S.P(np.full(24, e * L / 2), t); bb = p - V(0, 0, .30); b.grid(np.stack([p - V(0, 0, .02), bb], 0), LAC(bargeboard), .5); b.grid(np.stack([p + S.r * e * .05 - V(0, 0, .02), bb + S.r * e * .05], 0), LAC(bargeboard), .5); ridge(b, p - S.r * e * .08 + V(0, 0, .02), .15, .16, 0, 0, rng)
    top = z + rise
    if rolled and FAR: b.beam((-L / 2, 0, top + .02), (L / 2, 0, top + .02), .5, .16, TILE()); return
    if rolled:  # continuous rolled crown instead of a ridge
        n = int(L / .24); w = run * .06
        for i in range(n):
            x = (i - (n - 1) / 2) * .24; a = np.linspace(-1, 1, 9); b.tube(np.stack([np.full(9, x), a * w * 1.4, top + .05 + (1 - a ** 2) * .10 - .03], 1), .072, TILE(), 8, rng.uniform(.2, .8), False)
        a = np.linspace(-1, 1, 9); b.grid(np.stack([np.stack([np.full(9, x), a * w * 1.4, top + .02 + (1 - a ** 2) * .09 - .03], 1) for x in (-L / 2, L / 2)], 0), TILE(), .3)
    else: ridge(b, np.stack([np.linspace(-L / 2, L / 2, 30), np.zeros(30), np.full(30, top)], 1), .24, .45, 0, 0, rng)

def hipgable(b, L, D, rise, z, rng, lift=.55, out=.38, beasts=4, rolled=False):
    """歇山：front/back run to the ridge, ends stop at a vertical gable."""
    hx, hy = L / 2, D / 2; ti = hy * .42  # depth of the end slopes
    zt = lambda t: rise * (.6 * t / hy + .4 * (t / hy) ** 2)
    for sg in (1, -1):
        S = Slope((0, -sg * hy, z), (sg, 0, 0), (0, sg, 0), hx, hy, rise, 0, lift, out, min(2.2, hx * .4)); g = hx - ti
        S.tmax = lambda s, g=g: np.where(np.abs(s) <= g, hy, np.clip(hx - np.abs(s), 0, ti)); tiles(b, S, rng=rng); under(b, S, rng)
        for e in (-1, 1):
            t = np.linspace(ti, hy, 14); p = S.P(np.full(14, e * g), t); ridge(b, p + V(0, 0, .03), .15, .20, 0, .15, rng); t = np.linspace(.02, ti, 14); p = S.P(e * (hx - t), t); ridge(b, p - V(0, 0, .12), .20, .32, beasts, .38, rng)
        E = Slope((sg * hx, 0, z), (0, sg, 0), (-sg, 0, 0), hy, hy, rise, 0, lift, out, min(2.2, hx * .4)); E.tmax = lambda s: np.minimum(np.clip(hy - np.abs(s), 0, None), ti); tiles(b, E, rng=rng); under(b, E, rng)
        t = np.linspace(ti, hy, 12); zz = z + zt(t); y = hy - t; x = sg * (g - .16); poly = [(x, -a, c) for a, c in zip(y, zz)] + [(x, a, c) for a, c in zip(y[::-1][1:], zz[::-1][1:])]; b.add(poly, [list(range(len(poly)))[::sg]], LAC('red')); ridge(b, np.stack([np.full(12, sg * (g - .1)), np.linspace(-hy + ti, hy - ti, 12), np.full(12, z + zt(ti) + .02)], 1), .14, .16, 0, 0, rng)
    r = np.linspace(-hx + ti, hx - ti, 30); ridge(b, np.stack([r, 0 * r, np.full(30, z + rise)], 1), .24, .42, 0, 0, rng)
    for sg in (1, -1):  # ridge-end ornament
        k = np.linspace(0, 1, 10); c = V(sg * (hx - ti - .12), 0, z + rise + .30); P = c + np.stack([-sg * .42 * np.sin(k * 2.6) + sg * .1, 0 * k, k * .62], 1); b.tube(P, .15 * (1 - .75 * k) + .02, TILE(), 10, .45)
