"""Building kit: halls, covered galleries, window patterns, benches, bamboo bridge, cages. Shared by every scene."""
import math
import numpy as np
from .core import Builder, V, unit
from . import mats, arch, roof

def _lines(W, H, pattern, cell, rng):
    """2-D bars of a window pattern inside a W x H pane."""
    out = []
    if pattern == 'ice':  # 冰裂纹: split polygons until the cells are small
        todo = [np.array([(0, 0), (W, 0), (W, H), (0, H)], float)]
        while todo:
            P = todo.pop(); x, y = P[:, 0], P[:, 1]; A = abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2
            if A < cell ** 2 * rng.uniform(.8, 1.7): continue
            e = np.roll(P, -1, 0) - P; l = np.linalg.norm(e, axis=1); i = int(np.argmax(l)); o = [k for k in range(len(P)) if k != i]; j = max(o, key=lambda k: l[k] * (.4 if len(P) > 3 and k in ((i + 1) % len(P), (i - 1) % len(P)) else 1) * rng.uniform(.7, 1.2)); a, c = P[i] + e[i] * rng.uniform(.36, .64), P[j] + e[j] * rng.uniform(.3, .7); out.append((a, c)); i, j, a, c = (i, j, a, c) if i < j else (j, i, c, a)
            todo += [np.vstack([a, P[i + 1:j + 1], c]), np.vstack([c, P[j + 1:], P[:i + 1], a])]
        return out
    if pattern == 'lantern':  # 灯笼框: nested frame with short struts
        m = min(W, H) * .24
        for a, c in (((m, m), (W - m, m)), ((W - m, m), (W - m, H - m)), ((W - m, H - m), (m, H - m)), ((m, H - m), (m, m))): out.append((V(*a), V(*c)))
        for f in (.3, .7): out += [(V(W * f, 0), V(W * f, m)), (V(W * f, H - m), V(W * f, H))]
        n = max(2, int(H / .32))
        for k in range(n): y = H * (k + .5) / n; out += [(V(0, y), V(m, y)), (V(W - m, y), V(W, y))]
        return out
    for ang in {'rhomb': (45, 135), 'flower': (90, 30, 150)}[pattern]:  # 菱花 / 三交六椀
        d = V(math.cos(math.radians(ang)), math.sin(math.radians(ang))); n = V(-d[1], d[0]); c0 = V(W / 2, H / 2); R = math.hypot(W, H) / 2
        for k in range(-int(R / cell) - 1, int(R / cell) + 2):
            p = c0 + n * k * cell; lo, hi = -9., 9.
            for ax, S in ((0, W), (1, H)):
                if abs(d[ax]) < 1e-6: lo, hi = (lo, hi) if 0 <= p[ax] <= S else (1, 0); continue
                u, v = sorted(((0 - p[ax]) / d[ax], (S - p[ax]) / d[ax])); lo, hi = max(lo, u), min(hi, v)
            if hi - lo > .02: out.append((p + d * lo, p + d * hi))
    return out

def pane(b, p, q, z0, z1, kind='dark', pattern='step', cell=.12, th=.016):
    if pattern == 'step': return arch.lattice(b, p, q, z0, z1, kind, .125, .018, .022)
    p, q = V(*p[:2], 0), V(*q[:2], 0); W = np.linalg.norm(q - p); d = (q - p) / W; n = V(d[1], -d[0], 0); m = mats.lacquer(kind); at = lambda u: p + d * u[0] + V(0, 0, z0 + u[1]); H = z1 - z0; rng = np.random.default_rng(int(abs(p[0] * 91 + p[1] * 37 + z0 * 11) * 10))
    for a, c in _lines(W, H, pattern, cell, rng): b.beam(at(a), at(c), th, .02, m, up=n)
    if pattern == 'flower':  # small bosses on the crossings
        for i in range(int(W / cell / 1.0) + 1):
            for j in range(int(H / (cell * 1.1547)) + 1):
                x, y = W / 2 + (i - int(W / cell / 2)) * cell, H / 2 + (j - int(H / cell / 2.3)) * cell * 1.1547 + (cell * .577 if i % 2 else 0)
                if .02 < x < W - .02 and .02 < y < H - .02: b.box(at((x, y)) + n * .012, (.034, .034, .034), mats.lacquer('gold'), bevel=.012)

def leafed(b, p, q, z0, z1, kind='dark', panes=2, glass='green', apron=.30, pattern='step'):
    """槅扇 / 槛窗 leaves between posts: frame, openwork upper part, panelled lower part, silk behind."""
    p, q = V(*p[:2], 0), V(*q[:2], 0); L = np.linalg.norm(q - p); d = (q - p) / L; n = V(d[1], -d[0], 0); H = z1 - z0; m = mats.lacquer(kind); up = lambda z: V(0, 0, z)
    for i in range(panes):
        a, c = p + d * (L * i / panes + .012), p + d * (L * (i + 1) / panes - .012); za = z0 + H * apron
        for u in (a + d * .035, c - d * .035): b.beam(u + up(z0), u + up(z1), .07, .065, m, up=d, bevel=.008)
        for z in (z0 + .04, za - .03, za + .06, z1 - .04): b.beam(a + up(z), c + up(z), .065, .07, m, bevel=.008)
        if apron > .05:
            zm = (z0 + za) / 2; b.beam(a + up(zm), c + up(zm), .03, za - z0, m); b.beam(a + d * .13 + n * .02 + up(zm), c - d * .13 + n * .02 + up(zm), .025, (za - z0) * .55, m, bevel=.01)
            if kind == 'red':  # gilt 裙板 moulding
                for z in (z0 + (za - z0) * .27, z0 + (za - z0) * .73): b.beam(a + d * .15 + n * .036 + up(z), c - d * .15 + n * .036 + up(z), .012, .014, mats.lacquer('gold'))
        pane(b, (a + d * .07)[:2], (c - d * .07)[:2], za + .09, z1 - .08, kind, pattern); b.grid(np.stack([np.stack([a - n * .002 + up(z), c - n * .002 + up(z)]) for z in (za, z1)]), mats.gauze(glass), .5, False)

def paper(b, p, q, z0, z1, glass='warm'):
    """Paper in the middle of a fixed window: the bars show on both sides."""
    p, q = V(*p[:2], 0), V(*q[:2], 0); d = unit(q - p); n = V(d[1], -d[0], 0) * .002; b.grid(np.stack([np.stack([p - n + V(0, 0, z), q - n + V(0, 0, z)]) for z in (z0, z1)]), mats.gauze(glass), .5, False)

def opened(b, p, q, z0, z1, kind='dark', glass='green', apron=.30, pattern='step', swing=1.38):
    """Four leaves of which the middle two stand open to the inside (+y side of a wall running along x)."""
    p, q = V(*p[:2]), V(*q[:2]); d = (q - p) / 4; w = float(np.linalg.norm(d)); u = d / w; n = V(-u[1], u[0]); leafed(b, p, p + d, z0, z1, kind, 1, glass, apron, pattern); leafed(b, q - d, q, z0, z1, kind, 1, glass, apron, pattern); a, c = p + d * 1.02, q - d * 1.02; f = lambda s: u * math.cos(swing) * s + n * math.sin(swing); leafed(b, a, a + f(1) * w, z0, z1, kind, 1, glass, apron, pattern); leafed(b, c + f(-1) * w, c, z0, z1, kind, 1, glass, apron, pattern)

def bench(b, p, q, out, z, kind='red', lean=True):
    """坐凳 with an optional 美人靠 leaning out over the edge. out: outward unit vector."""
    p, q, out = V(*p[:2], 0), V(*q[:2], 0), V(*out[:2], 0); L = np.linalg.norm(q - p); d = (q - p) / L; m = mats.lacquer(kind); at = lambda t, h, o=0: p + d * t + out * o + V(0, 0, h)
    arch.lattice(b, at(.16, 0)[:2], at(L - .16, 0)[:2], z + .06, z + .42, kind, .18); b.beam(at(.1, z + .465, .02), at(L - .1, z + .465, .02), .40, .07, m, bevel=.012)
    if not lean: return
    n = max(3, int((L - .3) / .125))
    for k in range(n + 1): t = .15 + (L - .3) * k / n; b.tube([at(t, z + .50, .18), at(t, z + .66, .25), at(t, z + .82, .28), at(t, z + .96, .36)], .017, m, 6)
    b.beam(at(.08, z + .97, .37), at(L - .08, z + .97, .37), .075, .06, m, bevel=.015)

def frieze(b, p, q, top, kind='green', drop=.30, paint=True):
    """额枋 with painted face, 倒挂楣子 and corner brackets between two columns."""
    p, q = V(*p[:2], 0), V(*q[:2], 0); L = np.linalg.norm(q - p); d = (q - p) / L; at = lambda t, z: p + d * t + V(0, 0, z); g = mats.lacquer(kind)
    if paint: arch.painted(b, at(0, top - .16), at(L, top - .16), .15, .28)
    else: b.beam(at(0, top - .13), at(L, top - .13), .13, .22, mats.lacquer('dark'), bevel=.012)
    arch.lattice(b, at(.12, 0)[:2], at(L - .12, 0)[:2], top - .33 - drop, top - .33, kind, .15); z = top - .33 - drop
    for e, s in ((.12, 1), (L - .12, -1)):
        for k in range(3): b.beam(at(e, z - .03 - k * .10), at(e + s * (.42 - k * .13), z - .03 - k * .10), .04, .04, g)
        b.beam(at(e, z - .34), at(e + s * .44, z - .02), .04, .045, mats.lacquer('gold' if paint else kind))

def cage(coll, loc, seed=0, s=1.0):
    """鸟笼 hung from a beam at loc (the hook)."""
    b = Builder('鸟笼'); r = .17 * s; m = mats.reed(); H = .42 * s; z = -.22 - H - .12
    prof = [(r, 0), (r, H * .6), (r * .96, H * .75), (r * .78, H * .92), (r * .45, H * 1.05), (.02, H * 1.12)]
    for k in range(22): a = 2 * math.pi * k / 22; b.tube([(x * math.cos(a), x * math.sin(a), z + y) for x, y in prof], .0028, m, 4, .3, False)
    for x, y in ((r, .0), (r, H * .3), (r, H * .6), (r * .78, H * .92)): a = np.linspace(0, 2 * math.pi, 25); b.tube(np.stack([x * np.cos(a), x * np.sin(a), np.full(25, z + y)], 1), .005, m, 5, .1, False)
    b.lathe((0, 0, z - .035), [(r * .9, 0), (r * 1.04, .01), (r * 1.04, .035)], mats.lacquer('dark'), 24); b.lathe((0, 0, z + H * 1.1), [(.022, 0), (.03, .02), (.012, .045)], mats.lacquer('gold'), 12); b.tube([(0, 0, z + H * 1.12), (0, 0, 0)], .004, mats.lacquer('gold'), 5); b.tube([(-r * .8, 0, z + .13), (r * .8, 0, z + .13)], .006, m, 6)
    col = [(.03, .16, .05), (.42, .30, .04), (.05, .10, .22), (.30, .05, .03)][seed % 4]; b.tube([(-.07, 0, z + .12), (-.02, 0, z + .165), (.025, 0, z + .19), (.045, 0, z + .225), (.075, 0, z + .222)], [.006, .030, .032, .021, .004], mats.plain('bird%d' % (seed % 4), *col, .6), 10); b.build(coll, loc, seed * 1.3)

def gallery(coll, p, q, z, rng, w=1.9, H=2.75, kind='green', sides=(1, 1), lean=False, piers=0.0, cages=0, ext=.5, trim=0.0):
    """游廊 from p to q (x, y), floor at z. sides: bench on the (+y, -y) side in local axes. piers: water depth if it stands in water."""
    p, q = V(*p), V(*q); L = np.linalg.norm(q - p); rot = math.atan2(q[1] - p[1], q[0] - p[0]); loc = (*((p + q) / 2), 0); b = Builder('游廊'); n = max(1, round(L / 2.55)); X = np.linspace(-L / 2, L / 2, n + 1); top = z + H; st = mats.stone('grey')
    if piers:
        for x in X:
            for s in (-1, 1): b.box((x, s * w / 2, z / 2 - piers / 2 - .1), (.34, .34, z + piers - .1), st, bevel=.03, tint=rng.uniform())
        for s in (-1, 1): b.beam((-L / 2 - .2, s * (w / 2 + .12), z - .10), (L / 2 + .2, s * (w / 2 + .12), z - .10), .26, .22, st, bevel=.02)
        b.box((0, 0, z - .06), (L + .3, w + .1, .10), mats.paving())
    else: b.box((0, 0, z / 2 - .15), (L + .5, w + .7, z + .3 - .02), mats.brick()); b.box((0, 0, z - .05), (L + .56, w + .8, .12), st, bevel=.015); b.box((0, 0, z + .012), (L + .3, w + .2, .02), mats.paving())
    for x in X:
        for s in (-1, 1): arch.column(b, x, s * w / 2, z, top, .095, kind, 'grey')
        b.beam((x, -w / 2, top - .06), (x, w / 2, top - .06), .12, .2, mats.lacquer('dark'), bevel=.01); b.beam((x, 0, top), (x, 0, top + .55), .1, .1, mats.lacquer('dark'), up=(1, 0, 0))
    for i in range(n):
        for s, on in ((1, sides[0]), (-1, sides[1])):
            a, c = (X[i], s * w / 2), (X[i + 1], s * w / 2); frieze(b, a, c, top, 'green')
            if on: bench(b, a, c, (0, s), z, kind, lean)
    b.build(coll, loc, rot); arch.flush_painted(b, coll, loc, rot); r = Builder('廊顶'); roof.gable(r, L + ext * 2 - trim, w + 1.15, .95, 0, rng, True, bargeboard='dark'); r.build(coll, (loc[0], loc[1], top + .05), rot)
    R = lambda x, y: (loc[0] + x * math.cos(rot) - y * math.sin(rot), loc[1] + x * math.sin(rot) + y * math.cos(rot), top - .66)
    for k in range(cages): i = k % n; cage(coll, R((X[i] + X[i + 1]) / 2, -w / 2 if sides[1] else w / 2), k, 1.15)

def hall(coll, X, y0, y1, y2, F0, H, rng, kind='red', leaf='red', pattern='flower', style='hipgable', rise=2.6, door=(None,), over=1.3, plaq=None, glass='warm', seats=True, front=.62, room=None, steps=True):
    """厅堂 facing -y: columns at X, porch y0..y1, window wall at y1, back wall at y2, floor F0, column height H."""
    from ..world import shinei
    room = room or (plaq if plaq in shinei.ROOMS else None); b = Builder('厅堂'); X = list(X); top = F0 + H; x0, x1 = X[0], X[-1]; W = x1 - x0; w = mats.stone('white' if kind == 'red' else 'grey'); cy = (y0 + y2) / 2
    b.box(((x0 + x1) / 2, cy, F0 / 2 - .3), (W + 1.5, y2 - y0 + 1.2, F0 + .55), mats.brick()); n = max(3, int(W / 1.4)); ew = (W + 1.6) / n
    for i in range(n): b.box((x0 - .8 + ew * (i + .5), y0 - .42, F0 - .07), (ew - .008, front, .15), w, tint=rng.uniform(), bevel=.014)
    b.box(((x0 + x1) / 2, cy + .1, F0 - .01), (W + 1.4, y2 - y0 + .8, .04), mats.paving()); mid = len(X) // 2; dx = (X[mid - 1], X[mid]) if len(X) % 2 == 0 else (X[mid] - 1.2, X[mid] + 1.2)
    k = max(2, round(F0 / .15)); steps and arch.stairs(b, dx[0] + .3, dx[1] - .3, y0 - .73 - .33 * k, .33, 0, F0 - .02, k, w, 1, .28)
    for x in X: arch.column(b, x, y0, F0, top, .135, kind, 'white' if kind == 'red' else 'grey'); arch.column(b, x, y1, F0, top + .4, .135, kind, 'grey')
    for i in range(len(X) - 1):
        a, c = X[i], X[i + 1]; frieze(b, (a, y0), (c, y0), top); b.beam((a, y1, top + .30), (c, y1, top + .30), .16, .36, mats.lacquer('dark')); isd = a >= dx[0] - .01 and c <= dx[1] + .01
        z1 = F0 + min(2.65, H - .5); pn = 4 if c - a > 2.2 else 2
        if isd: (opened if room else leafed)(b, (a + .14, y1), (c - .14, y1), F0 + (.03 if room else .06), z1, leaf, *((glass, .34, pattern) if room else (pn, glass, .34, pattern)))
        else: b.beam((a + .1, y1, F0 + .43), (c - .1, y1, F0 + .43), .24, .86, mats.brick()); b.beam((a + .1, y1 - .03, F0 + .89), (c - .1, y1 - .03, F0 + .89), .34, .07, w, bevel=.01); leafed(b, (a + .14, y1), (c - .14, y1), F0 + .93, z1, leaf, pn, glass, 0.0, pattern)
        pane(b, (a + .14, y1), (c - .14, y1), z1 + .05, top + .12, leaf, pattern if room else 'lantern' if pattern != 'step' else 'step')
        if room: paper(b, (a + .10, y1), (c - .10, y1), z1, top + .14, glass)
        if seats and not isd: bench(b, (a, y0), (c, y0), (0, -1), F0, kind, False)
    for x, s in ((x0, -1), (x1, 1)):
        b.box((x + s * .1, (y1 + y2) / 2, F0 + H / 2 + .2), (.34, y2 - y1 + .2, H + .5), mats.plaster(F0)); b.box((x + s * .1, (y1 + y2) / 2, F0 + .45), (.40, y2 - y1 + .26, .95), mats.brick()); frieze(b, (x, y0), (x, y1), top)
    b.box(((x0 + x1) / 2, y2, F0 + H / 2 + .2), (W, .3, H + .5), mats.brick()); b.box(((x0 + x1) / 2, cy, top + .52), (W - .1, y2 - y0 - .1, .05), mats.lacquer('dark')); b.beam((x0 - .3, y0, top + .05), (x1 + .3, y0, top + .05), .2, .16, mats.lacquer('dark'))
    if room: shinei.furnish(room, coll, x0 + .08, x1 - .08, y1 + .10, y2 - .16, F0 + .012, H + .22)
    b.build(coll); arch.flush_painted(b, coll); r = Builder('厅堂屋面'); L, D = W + over * (2 if style == 'hipgable' else 1.1), y2 - y0 + over * 2
    if style == 'hipgable': roof.hipgable(r, L, D, rise, 0, rng)
    else: roof.gable(r, L, D, rise, 0, rng, style == 'rolled', bargeboard='red' if kind == 'red' else 'dark')
    r.build(coll, ((x0 + x1) / 2, cy, top + .02))
    if plaq:
        from ..world.qinfang import plaque
        plaque(coll, plaq, ((x0 + x1) / 2, y0 - .16, top - .38), 0, 1.9, .5)

def bamboo_bridge(coll, pts, z, rng, w=1.35, depth=1.6):
    """曲折竹桥: lashed poles, creaking deck of split culms, two rails."""
    b = Builder('竹桥'); m = mats.cane(); P = [V(*p) for p in pts]
    def pole(a, c, r):
        a, c = V(*a), V(*c); L = np.linalg.norm(c - a); n = max(2, int(L / .30)); t = np.unique(np.clip(np.concatenate([[0, 1]] + [[(k + j) / n - .5 / n + 0 for j in (-.035, 0, .035)] for k in range(1, n + 1)]), 0, 1)); rr = np.where(np.abs(((t * n + .5) % 1) - 0) < .02, r * 1.10, r); b.tube(a + (c - a) * t[:, None], rr, m, 9, rng.uniform(0, 1))
    D = [(c - a) / np.linalg.norm(c - a) for a, c in zip(P[:-1], P[1:])]; K = [0.] + [math.tan(math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]) / 2) for d, e in zip(D[:-1], D[1:])] + [0.]   # both decks are cut on the mitre at a fold, so that no rail runs across the way
    for i in range(len(P) - 1):
        a, d = P[i], D[i]; L = np.linalg.norm(P[i + 1] - a); s = V(-d[1], d[0]); at = lambda t, o, h: (*(a + d * t + s * o), h); lo, hi = lambda o: K[i] * o, lambda o: L - K[i + 1] * o; e0, e1 = -abs(K[i]) * w / 2, L + abs(K[i + 1]) * w / 2
        for k in range(int((e1 - e0) / .064)):
            t = e0 + (k + .5) * .064; h = z + .02 + .004 * rng.normal() + (.012 if i % 2 else 0); q = np.linspace(-w / 2 - rng.uniform(0, .07), w / 2 + rng.uniform(0, .07), 61); q = q[(t >= lo(q) - .02) & (t <= hi(q) + .02)]
            if len(q) > 6: pole(at(t, q[0], h), at(t + rng.normal(0, .008), q[-1], h), .030)
        for o in (-w / 2 + .14, w / 2 - .14): pole(at(lo(o), o, z - .07), at(hi(o), o, z - .07), .055)
        k = max(1, round(L / 1.7))
        for j in range(k + (i == len(P) - 2)):
            T = [lo(o) + (hi(o) - lo(o)) * j / k for o in (-w / 2, w / 2)]
            for t, o in zip(T, (-w / 2, w / 2)): pole(at(t, o, -depth), at(t + rng.normal(0, .02), o, z + .95 + rng.uniform(0, .08)), .042); q = V(*at(t, o, z - .07)); b.lathe(q - V(0, 0, .05), [(.058, 0), (.062, .05), (.058, .10)], mats.plain('rope', .10, .075, .045, .95), 9)
            pole(at(T[0], -w / 2 - .1, z - .16), at(T[1], w / 2 + .1, z - .16), .042)
        for o in (-w / 2, w / 2):
            for h, r in ((.48, .026), (.88, .034)): pole(at(lo(o) - .03, o, z + h), at(hi(o) + .03, o, z + h), r)
    return b.build(coll)

def text(coll, s, loc, size, mat, rot=(math.pi / 2, 0, 0), font='Libian', vertical=False, gap=1.12, extrude=.006):
    import bpy, glob
    f = glob.glob('/System/Library/AssetsV2/com_apple_MobileAsset_Font8/*/AssetData/%s.ttc' % font); from mathutils import Euler, Vector; R = Euler(rot).to_matrix(); n = len(s)
    for i, ch in enumerate(s):
        c = bpy.data.curves.new('字_' + ch, 'FONT'); c.body = ch; c.size = size; c.extrude = extrude; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.materials.append(mat)
        if f: c.font = bpy.data.fonts.load(f[0], check_existing=True)
        k = ((n - 1) / 2 - i) * size * gap; o = bpy.data.objects.new(c.name, c); o.rotation_euler = rot; o.location = Vector(loc) + R @ Vector((0, k, 0) if vertical else (k, 0, 0)); o.visible_shadow = False; coll.objects.link(o)

def garden_wall(b, p, q, z, rng, h=3.3, dado=1.25):
    """雪白粉牆，下面虎皮石 with a small tiled coping. p, q: (x, y); z: ground level of this stretch."""
    p, q = V(*p, z), V(*q, z); L = np.linalg.norm(q - p); d = (q - p) / L; up = lambda t: V(0, 0, t); b.beam(p + up(dado / 2 - .3), q + up(dado / 2 - .3), .62, dado + .6, mats.rubble(), bevel=.03); b.beam(p + up(dado + .03), q + up(dado + .03), .56, .09, mats.stone('grey'), bevel=.015); b.beam(p + up((h + dado) / 2), q + up((h + dado) / 2), .42, h - dado, mats.plaster(z + dado))
    b.beam(p + up(h - .06), q + up(h - .06), .54, .10, mats.tile(), bevel=.01); b.beam(p + up(h + .02), q + up(h + .02), .64, .07, mats.tile(), bevel=.01)
    for sg in (1, -1): n = V(-d[1], d[0], 0) * sg; roof.tiles(b, roof.Slope(p + d * L / 2 - n * .50 + up(h + .06), d * sg, n, L / 2, .50, .34, None), .20, .058, rng)
    roof.ridge(b, np.stack([p + d * L * t + up(h + .38) for t in np.linspace(0, 1, 12)]), .16, .22, 0, 0, rng)

def scrollwork(b, x0, x1, y, z, h, m):
    """西番草: a running acanthus scroll in relief on a face looking to -y."""
    n = max(2, round((x1 - x0) / (h * 1.5))); w = (x1 - x0) / n
    t = np.linspace(0, 1, n * 12 + 1); b.tube(np.stack([x0 + (x1 - x0) * t, np.full(len(t), y), z + h * .30 * np.sin(t * n * np.pi)], 1), .017, m, 6, .6)
    for i in range(n):
        s = 1 if i % 2 == 0 else -1; c = V(x0 + w * (i + .5), y, z + s * h * .02); a = np.linspace(0, 4.6, 16); r = h * .27 * np.exp(-a * .30); b.tube(np.stack([c[0] + r * np.sin(a), np.full(16, y), c[2] - s * r * np.cos(a) * -1], 1), np.linspace(.017, .026, 16), m, 6, .6)
        for k in range(5): q = -1.0 + k * .5; e = c + V(math.sin(q) * h * .30, 0, s * math.cos(q) * h * .30); b.tube([c + (e - c) * .75, c + (e - c) * 1.1, c + (e - c) * 1.4], [.012, .026, .004], m, 6, .6)

def thatched(b, L, D, rise, z, rng, thick=.24, dens=850, centre=(0, 0)):
    """Straw roof: a thick bed plus individually laid straws, long side along x."""
    m = mats.thatch(); run = D / 2; cx, cy = centre
    def S(x, t, sg): zz = rise * (1 - (1 - t) ** 1.18) + .05 * np.sin(x * 1.3) * (1 - t); return np.stack([cx + x, cy + sg * -run * (1 - t), z + zz], -1)
    for sg in (1, -1):
        X, T = np.meshgrid(np.linspace(-L / 2 + .05, L / 2 - .05, 24), np.linspace(.03, 1, 14), indexing='ij'); P = S(X, T, sg); b.grid(P + V(0, 0, thick * .72), m, .15); b.grid(P, m, .05); e = np.stack([P[:, 0], P[:, 0] + V(0, 0, thick * .72)], 0); b.grid(e, m, .1)
        for k in (0, -1): b.grid(np.stack([P[k], P[k] + V(0, 0, thick * .72)], 0), m, .1)
        n = int(L * math.hypot(run, rise) * dens); x = rng.uniform(-L / 2, L / 2, n); t = np.round(rng.uniform(0, 1, n) * 13) / 13 + rng.normal(0, .012, n); t = np.clip(t, .0, 1.0); p = S(x, t, sg); d = S(x, t - .02, sg) - p; d = unit(d) + rng.normal(0, .07, (n, 3)) + V(0, 0, .03); q = p + V(0, 0, thick) * rng.uniform(.55, 1.0, n)[:, None] - unit(d) * .16; from .plants import _leaves; v, f = _leaves(q, d, np.tile(V(0, 0, 1), (n, 1)), rng.uniform(.30, .52, n), rng.uniform(.007, .013, n), rng, .1, .5); b.add(v, f, m, np.repeat(np.clip(rng.normal(.5, .25, n), 0, 1), 8))
        n = int(L * 420); x = rng.uniform(-L / 2, L / 2, n); p = S(x, np.zeros(n) + .02, sg) + V(0, 0, thick) * rng.uniform(0, .9, n)[:, None]; d = np.stack([rng.normal(0, .08, n), np.full(n, -sg * .75), rng.uniform(-.75, -.35, n)], 1); v, f = _leaves(p, d, np.tile(V(0, 0, 1), (n, 1)), rng.uniform(.10, .26, n), rng.uniform(.006, .012, n), rng, .1, .5); b.add(v, f, m, np.repeat(np.clip(rng.normal(.42, .2, n), 0, 1), 8))
    n = int(L * 500); x = rng.uniform(-L / 2, L / 2, n); sg = rng.choice([-1, 1], n); p = np.stack([cx + x, cy - sg * .30, np.full(n, z + rise + thick * .85) + rng.uniform(-.02, .08, n)], 1); from .plants import _leaves; v, f = _leaves(p, np.stack([rng.normal(0, .15, n), sg * 1.0, rng.uniform(-.1, .25, n)], 1), np.tile(V(0, 0, 1), (n, 1)), rng.uniform(.45, .7, n), rng.uniform(.007, .013, n), rng, .1, .5); b.add(v, f, m, np.repeat(np.clip(rng.normal(.55, .22, n), 0, 1), 8))
    if L > 3:
        for sg in (-1, 1): b.beam((cx - L / 2 + .1, cy + sg * .26, z + rise + thick + .02), (cx + L / 2 - .1, cy + sg * .26, z + rise + thick + .02), .05, .05, mats.cane(), bevel=.02)
        for i in range(int(L / .9)): x = cx - L / 2 + .5 + i * .9; [b.tube([(x + s * .10, cy - s * .38, z + rise + thick - .10), (x, cy, z + rise + thick + .13), (x - s * .10, cy + s * .38, z + rise + thick - .10)], .022, mats.cane(), 7, .3) for s in (-1, 1)]

def tower(coll, loc, levels, rng, F=0.0, nb=5, ny=3, glass='lit', plaq=None, rise=2.9, over=1.3, pattern='flower', beasts=5):
    """樓閣 / 重檐殿. levels: [(W, D, H, 'full' | 'attic')], each narrower than the last by the same amount on both axes."""
    from ..world import shinei
    room = plaq[0] if plaq and plaq[0] in shinei.ROOMS else None; b = Builder('樓閣'); r = Builder('樓閣屋面'); z = F
    for i, (W, D, H, kind) in enumerate(levels):
        hx, hy = W / 2, D / 2; X, Y = np.linspace(-hx, hx, nb + 1), np.linspace(-hy, hy, ny + 1); top = z + H; last = i == len(levels) - 1; ring = [((X[k], -hy), (X[k + 1], -hy), (0, -1)) for k in range(nb)] + [((hx, Y[k]), (hx, Y[k + 1]), (1, 0)) for k in range(ny)] + [((X[k + 1], hy), (X[k], hy), (0, 1)) for k in range(nb)] + [((-hx, Y[k + 1]), (-hx, Y[k]), (-1, 0)) for k in range(ny)]
        for k, (p, q, o) in enumerate(ring):
            arch.column(b, *p, z, top, .17 if i == 0 else .14, 'red', 'white')
            if kind == 'full':
                frieze(b, p, q, top, drop=.34); ins = 1.45 if W > 9 else 1.1; s = lambda c: (c[0] * (hx - ins) / hx, c[1] * (hy - ins) / hy); a, c = s(p), s(q); door = i == 0 and o == (0, -1) and k == nb // 2; arch.column(b, *a, z, top, .12, 'red', 'grey'); d = unit(V(*c) - V(*a)); a2, c2 = V(*a) + d * .13, V(*c) - d * .13; zt = z + min(2.7, H - .75)
                if door: (opened(b, a2, c2, z + .03, zt, 'red', glass, .33, pattern) if room else leafed(b, a2, c2, z + .06, zt, 'red', 4, glass, .33, pattern))
                else: b.beam((*a2, z + .40), (*c2, z + .40), .16, .80, mats.lacquer('red'), bevel=.012); leafed(b, a2, c2, z + .82, zt, 'red', 4 if np.linalg.norm(c2 - a2) > 1.9 else 2, glass, 0, pattern)
                pane(b, a2, c2, zt + .06, top - .05, 'red', pattern if i == 0 and room else 'lantern', .16)
                if i == 0 and room: paper(b, a2, c2, zt, top + .02, glass)
                if i > 0: bench(b, p, q, o, z, 'red', False); b.beam((*(V(*p) + V(*o) * .02), z + .95), (*(V(*q) + V(*o) * .02), z + .95), .09, .08, mats.lacquer('red'), bevel=.015); arch.lattice(b, V(*p) + d * .15, V(*q) - d * .15, z + .5, z + .92, 'red', .2)
            else: arch.painted(b, (*p, top - .20), (*q, top - .20), .18, .38); b.beam((*p, (z + top - .4) / 2), (*q, (z + top - .4) / 2), .12, H - .4, mats.lacquer('red'))
            L = np.linalg.norm(V(*q) - V(*p)); n = max(2, round(L / .82)); b.beam((*p, top + .04), (*q, top + .04), .28, .10, mats.lacquer('red')); [arch.dougong(b, (*(V(*p) + (V(*q) - V(*p)) * m / n), top + .09), o, 2, .95) for m in range(n)]
        if i == 0 and room and kind == 'full': shinei.furnish(room, coll, loc[0] - hx + ins + .12, loc[0] + hx - ins - .12, loc[1] - hy + ins + .12, loc[1] + hy - ins - .12, loc[2] + z + .012, H - .10, False, False)
        b.box((0, 0, z - .04), (W + (.5 if i else .8), D + (.5 if i else .8), .10), mats.paving() if i == 0 else mats.lacquer('dark')); b.box((0, 0, top + .38), (W, D, .05), mats.lacquer('dark'))
        if last: roof.hipgable(r, W + over * 2, D + over * 2, rise, top + .30, rng, .6, .4, beasts)
        else:
            W2 = levels[i + 1][0]; run = (W - W2) / 2 + over + .02; rs = run * .46; roof.skirt(r, hx + over, hy + over, run, rs, top + .30, rng); z = top + .30 + rs + (.30 if levels[i + 1][3] == 'full' else .05)
            if levels[i + 1][3] == 'full': b.box((0, 0, z - .22), (W2 + .55, levels[i + 1][1] + .55, .34), mats.lacquer('dark')); [arch.painted(b, (sx * (W2 / 2 + .3), -levels[i + 1][1] / 2 - .29, z - .16), (-sx * (W2 / 2 + .3), -levels[i + 1][1] / 2 - .29, z - .16), .05, .22) for sx in (-1,)]
        if plaq and i == plaq[1]:
            from ..world.qinfang import plaque
            plaque(coll, plaq[0], (loc[0], loc[1] - hy - .26, loc[2] + top - .30), 0, .52 * len(plaq[0]) + .3, .62)
    b.build(coll, loc); arch.flush_painted(b, coll, loc); r.build(coll, loc)

_lamp = {}
def lantern(coll, loc, s=1.0, kind='palace'):
    """宮燈: six silk panes in a red frame, gilt fittings, tassel. loc is the hook."""
    import bpy
    if kind not in _lamp:
        b = Builder('宮燈'); a = np.linspace(0, 2 * math.pi, 7); fr, gd = mats.lacquer('red'), mats.lacquer('gold'); P = lambda r, z: [(r * math.cos(t), r * math.sin(t), z) for t in a]
        rows = [(.155, -.62), (.20, -.36)] if kind == 'palace' else [(.09, -.34), (.10, -.18)]; b.grid(np.array([P(*q) for q in rows]), mats.glow(1.0, .42, .13, 7.0), .5, False); lo, hi = rows
        for k in range(6): b.beam(P(lo[0] + .008, lo[1])[k], P(hi[0] + .008, hi[1])[k], .022, .022, fr); b.beam(P(*lo)[k], P(*lo)[k + 1], .03, .03, fr); b.beam(P(*hi)[k], P(*hi)[k + 1], .03, .035, fr); e = P(hi[0] + .10, hi[1] + .09)[k]; b.tube([P(*hi)[k], P(hi[0] + .05, hi[1] + .02)[k], e], [.014, .011, .007], gd, 6); b.tube([e, (e[0], e[1], e[2] - .16)], [.004, .011], fr, 5)
        b.lathe((0, 0, hi[1]), [(hi[0] * .9, 0), (hi[0] * .55, .07), (.03, .12), (.012, .16)], gd, 6); b.tube([(0, 0, hi[1] + .1), (0, 0, 0)], .005, gd, 5); b.lathe((0, 0, lo[1] - .32), [(.022, 0), (.026, .20), (.012, .26), (.03, .29), (.05, .32)], fr, 10); _lamp[kind] = b.build(bpy.data.collections.new('_lamp'))
    o = bpy.data.objects.new('宮燈', _lamp[kind].data); o.location = loc; o.scale = (s, s, s); coll.objects.link(o)

def lamp(coll, loc, energy=60, col=(1, .55, .24), r=.25):
    import bpy
    l = bpy.data.lights.new('lamp', 'POINT'); l.energy = energy; l.color = col; l.shadow_soft_size = r; o = bpy.data.objects.new('lamp', l); o.location = loc; coll.objects.link(o)
