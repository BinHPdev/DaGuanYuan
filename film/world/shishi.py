"""石獅: the pair before the gate, after those that stand at 北京大觀園 (research/refs.md): seated, curled mane, collar with a bell; he with a ball under the right paw, she with a cub under the left.
Shaped as a distance field at 13 mm. Faces -y; about 1.9 m high, on a 須彌座 one metre high."""
import math, bpy
import numpy as np
from ..lib.core import Builder, V, unit
from ..lib import mats, kit
from ..lib.sculpt import Field

def lion(female=False, d=.013):
    F = Field((-.62, -1.0, -.02), (.62, .98, 2.10), d); B, R = F.ball, F.rod
    B((0, .30, .50), (.37, .46, .48), .1); B((0, -.06, .84), (.37, .34, .46), .16); R((0, .42, .60), (0, .02, 1.18), .34, .28, .16); B((0, -.20, .80), (.29, .27, .34), .12)   # trunk and chest
    for s in (-1, 1):
        B((s * .34, .22, .36), (.17, .37, .33), .06); B((s * .36, .50, .16), (.15, .20, .17), .08); B((s * .40, -.12, .09), (.13, .27, .10), .05)                          # haunch, hock, hind foot
        for i in range(4): B((s * .40 + (i - 1.5) * .062, -.37, .065), (.036, .075, .062), .018)
        up = s == (1 if female else -1); foot = V(s * .27, -.60, .40) if up else V(s * .26, -.50, .10); B((s * .27, -.16, .84), (.17, .20, .24), .10); R((s * .27, -.24, .80), foot + V(0, .06, .10), .145, .115, .08); B(foot, (.145, .19, .105), .05)
        for i in range(4): c = foot + V((i - 1.5) * .070, -.165, -.015); B(c, (.040, .085, .075), .016); B(c + V(0, -.075, -.030), (.018, .035, .030), .008)               # toes, claws
        if up and not female: B((s * .27, -.62, .165), .175, .012)
        if up and female: B((s * .27, -.50, .15), (.14, .24, .13), .03); B((s * .27, -.74, .20), (.10, .10, .095), .03); B((s * .27, -.82, .165), (.055, .05, .04), .02); [B((s * .27 + e * .075, -.72, .28), (.03, .03, .035), .015) for e in (-1, 1)]; [B((s * .27 + e * .11, -.70, .06), (.04, .09, .045), .02) for e in (-1, 1)]
        for i in range(3): R((s * (.33 + .02 * i), -.02 + .06 * i, 1.02 - .22 * i), (s * (.40 + .01 * i), .10 + .10 * i, .92 - .22 * i), .030, .010, .03)                              # tufts at the elbow
    c, k = V(0, -.16, 1.10), 1.15; H = lambda p: c + (np.asarray(p) - c) * k   # the head is a size larger than nature's
    def B(p, r, q=.08, cut=False, R=None): F.ball(H(p), np.asarray(r) * k, q, cut, R)
    def R(a, b, ra, rb=None, q=.08): F.rod(H(a), H(b), ra * k, None if rb is None else rb * k, q)
    T = lambda Q, r, q: F.path([H(p) for p in Q], np.asarray(r) * k, q)
    B((0, -.24, 1.40), (.36, .36, .33), .10); B((0, -.48, 1.38), (.29, .22, .20), .08); B((0, -.655, 1.315), (.225, .165, .100), .05); B((0, -.58, 1.050), (.190, .175, .070), .05); B((0, -.38, 1.10), (.25, .22, .16), .08)   # skull, face, muzzle, jaw
    F.block(H((0, -.74, 1.170)), V(.185, .25, .058) * k, .045, .03, True); B((0, -.62, 1.118), (.105, .17, .026), .02); B((0, -.77, 1.135), (.06, .05, .022), .02)                              # open mouth, tongue
    B((0, -.775, 1.392), (.090, .070, .050), .03); [B((s * .088, -.765, 1.375), (.058, .055, .042), .02) for s in (-1, 1)]; [B((s * .085, -.822, 1.362), (.024, .022, .015), .01, True) for s in (-1, 1)]; [T([(-.10 + .02 * i, -.70 + .03 * i, 1.435 + .030 * i), (0, -.725 + .035 * i, 1.452 + .030 * i), (.10 - .02 * i, -.70 + .03 * i, 1.435 + .030 * i)], [.010, .016, .010], .012) for i in range(3)]   # nose and the folds over it
    for s in (-1, 1):
        B((s * .150, -.745, 1.292), (.105, .080, .070), .03); T([(s * .245, -.70, 1.275), (s * .275, -.58, 1.20), (s * .255, -.50, 1.08), (s * .19, -.62, 1.035)], [.030, .036, .036, .028], .05)                       # lips drawn back
        for i in range(4): B((s * (.215 + .012 * i), -.735 + .055 * i, 1.300 + .012 * i), (.012, .012, .012), .006)
        B((s * .150, -.615, 1.488), (.082, .082, .078), .03); B((s * .152, -.685, 1.482), .055, .012); B((s * .155, -.742, 1.478), .018, .004, True); T([(s * .035, -.69, 1.525), (s * .10, -.70, 1.592), (s * .20, -.655, 1.605), (s * .275, -.55, 1.55), (s * .33, -.48, 1.585)], [.034, .050, .050, .036, .014], .025)   # eye, brow
        T([(s * .24, -.62, 1.43), (s * .31, -.50, 1.42), (s * .335, -.42, 1.47)], [.030, .036, .014], .02); T([(s * .26, -.60, 1.36), (s * .33, -.47, 1.33), (s * .345, -.38, 1.38)], [.026, .036, .014], .02)               # flames on the cheek
        R((s * .150, -.775, 1.240), (s * .150, -.785, 1.135), .027, .007, .008); R((s * .135, -.735, 1.085), (s * .135, -.742, 1.180), .023, .006, .008)                            # fangs
        for i in range(4): B((s * (.017 + .034 * i) if i < 3 else s * .112, -.800 + .005 * i * i, 1.226), (.016, .014, .020), .003)
        for i in range(3): B((s * (.018 + .036 * i), -.735 + .006 * i * i, 1.098), (.017, .013, .018), .003)
        E = np.stack([V(s * .55, .62, .20), V(-s * .45, .3, .1), V(0, 0, 1)], 1); E, _ = np.linalg.qr(E); B((s * .365, -.330, 1.545), (.115, .040, .062), .03, R=E); B((s * .385, -.352, 1.545), (.080, .026, .034), .015, True, R=E)   # ear, laid back
    B((0, -.56, 1.655), (.095, .11, .075), .05); B, R = F.ball, F.rod
    c0, r0 = V(0, -.14, 1.40), V(.445, .43, .46); n = 420; i = np.arange(n) + .5; ph = np.arccos(1 - 2 * i / n); th = i * 2.39996; N = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1); rng = np.random.default_rng(4); K = []
    for v in N:   # the mane: snail curls in rows, more of them on whoever ranks higher
        p = c0 + v * r0
        if p[2] < 1.02 or v[1] < -.36 - .42 * (v[2] > .70) or (v[1] < -.10 and v[2] < .45 and abs(v[0]) < .84): continue
        if all(np.linalg.norm(p - q) > .138 for q, _ in K): K.append((p, unit(v / r0)))
    for z, r, m in ((1.02, (.42, .43), 11), (.90, (.415, .46), 11), (.775, (.40, .47), 9)):   # and on down the neck
        for q in np.linspace(-1.75, 1.75, m) if m % 2 and z != .90 else np.linspace(-1.6, 1.6, m - 1): v = V(math.sin(q), math.cos(q), .15); K.append((V(r[0] * math.sin(q), .07 + (r[1] + .05 * (1.02 - z)) * math.cos(q), z), unit(v)))
    for q in np.linspace(-1.05, 1.05, 7): K.append((V(math.sin(q) * .30, -.44 - .15 * math.cos(q), .955), unit(V(math.sin(q), -math.cos(q), -.25))))        # beard
    for p, v in K:
        s, P = F.near(p, .15); h = sum(a * b for a, b in zip(P, v)); rr = np.sqrt(np.maximum(sum(a * a for a in P) - h * h, 0)); a = unit(np.cross(v, V(.3, .2, 1))); b = np.cross(v, a); t = np.arctan2(sum(x * y for x, y in zip(P, b)), sum(x * y for x, y in zip(P, a)))
        g = np.sqrt((h * 1.15) ** 2 + rr ** 2) - .090 + .012 * np.cos(rr / .034 * 2 * math.pi - t) * np.clip(rr / .02, 0, 1) * (h > 0); F.put(s, g.astype('f4'), .008)
    a = np.linspace(0, 2 * math.pi, 49); F.path(np.stack([.335 * np.sin(a), -.09 - .355 * np.cos(a), .985 - .15 * np.cos(a) - .02], 1)[14:36] * [1, 1, 1], .030, .012); a = np.linspace(-1.7, 1.7, 26); F.path(np.stack([.325 * np.sin(a), -.13 - .345 * np.cos(a), .90 - .09 * np.cos(a)], 1), .034, .010)   # collar
    B((0, -.525, .715), .088, .01); F.block((0, -.61, .690), (.055, .06, .007), .004, .004, True); B((0, -.505, .80), .040, .01)                               # bell
    for s in (-1, 1): F.path([(s * .13, -.475, .80), (s * .17, -.475, .66), (s * .145, -.45, .53)], [.022, .030, .014], .01); B((s * .15, -.45, .50), (.032, .025, .055), .01)
    for i, (x, z, r) in enumerate(((0, .62, .10), (-.09, .74, .085), (.09, .74, .085), (0, .88, .095), (-.06, 1.0, .06), (.06, 1.0, .06), (0, 1.10, .05))): B((x, .68 + .05 * math.sin(i), z), (r, .085, r * 1.25), .02)   # tail, laid up the back
    for s in (-1, 1):   # muscle, and the flames cut on shoulder and haunch
        for Q, r in (([(.40, -.16, .92), (.425, -.02, .86), (.42, .10, .92), (.40, .16, 1.0)], (.016, .026, .022, .008)), ([(.40, -.22, .82), (.43, -.06, .76), (.435, .08, .80), (.42, .16, .88)], (.016, .026, .022, .008)), ([(.40, -.26, .72), (.425, -.12, .65), (.43, .02, .68), (.425, .10, .75)], (.014, .024, .020, .008)), ([(.475, .06, .50), (.50, .20, .56), (.485, .36, .52), (.45, .46, .60)], (.014, .024, .022, .008)), ([(.49, .02, .38), (.515, .18, .43), (.50, .36, .38), (.47, .50, .46)], (.014, .026, .022, .008)), ([(.38, -.30, .30), (.385, -.22, .36), (.37, -.12, .33)], (.012, .020, .008))): m = len(Q); t = np.linspace(0, m - 1, 16); u = np.stack([np.interp(t, range(m), [q[i] for q in Q]) for i in range(3)], 1); u[1:-1] = (np.stack([np.convolve(np.pad(u[:, i], 2, 'edge'), np.ones(5) / 5, 'valid') for i in range(3)], 1))[1:-1]; F.path(u * [s, 1, 1], np.interp(t, range(m), r), .012)
    x, z = F.ax[0][:, None, None], F.ax[2][None, None]; F.f += .0035 * np.sin(F.ax[1][None, :, None] * 95 + 2.2 * np.sin(z * 14)) * ((np.abs(x) < .30) & (z > .35) & (z < .8) & (F.ax[1][None, :, None] > .35)); F.f[:, :, 0] = np.maximum(F.f[:, :, 0], .003)
    return F

def pair(coll, x, y, rng):
    """One on either side of the way in; he on the east. x, y: distance from the axis, line on which they stand."""
    m = mats.stone('qingbai'); P = {}
    for s in (1, -1):
        b = Builder('獅座'); z = 0.
        for w, e, h, t, bev in ((1.50, 2.06, .14, .6, .02), (1.36, 1.92, .10, .75, .03), (1.24, 1.80, .07, .5, .02), (1.10, 1.66, .34, .62, .012), (1.24, 1.80, .07, .5, .02), (1.38, 1.94, .11, .75, .03), (1.46, 2.02, .07, .7, .015)): b.box((0, 0, z + h / 2), (w, e, h), m, tint=t, bevel=bev); z += h
        for q in (-1, 1): kit.scrollwork(b, -.46, .46, -.845, .50, .20, m) if q < 0 else None
        b.box((0, 0, z + .025), (1.22, 1.80, .05), m, tint=.8, bevel=.015); z += .05; b.build(coll, (s * x, y, 0)); o = lion(s < 0).mesh('石獅', m, coll, (s * x, y + .02, z), adapt=.12, r=.030)
