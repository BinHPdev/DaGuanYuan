"""Sort each large mesh of the garden's tiles into blocks of 12 m, so that the page draws only those in view.
In thatch the straws of a block are also shuffled: the first part of them is a thinner roof for the distance.
Works on the finished packages, in place; tiles already sorted are left alone. Usage: python3 film/web/chunk.py [tile ...]"""
import json, os, sys, numpy as np
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/public/film/yuan'); CELL, MIN, THIN = 12.0, 12000, .35

def tile(t):
    f = f'{D}/{t}/scene.json'; J = json.load(open(f)); todo = [k for k, m in J['meshes'].items() if m['i'][1] > MIN * 3 and 'parts' not in m]
    if not todo: return 0
    raw = bytearray(open(f'{D}/{t}/scene.bin', 'rb').read())
    for k in todo:
        m = J['meshes'][k]; (o, n), (io, ni) = m['v'], m['i']; P = np.frombuffer(raw, 'u1', n * 28, o).reshape(n, 28)[:, :6].copy().view('<u2') / 65535 * m['size'] + m['lo']; F = np.frombuffer(raw, '<u4', ni, io).reshape(-1, 3).copy(); c = P[F].mean(1); q = np.floor(c[:, [0, 2]] / CELL).astype(int); q -= q.min(0); key = q[:, 0] * 100000 + q[:, 1]; within = np.zeros(len(F))
        if 'thatch' in k:
            e = np.concatenate([F[:, :2], F[:, 1:]]); lab = connected_components(coo_matrix((np.ones(len(e), bool), (e[:, 0], e[:, 1])), (n, n)), False)[1][F[:, 0]]; within = np.random.default_rng(1).uniform(size=lab.max() + 1)[lab]; size = np.bincount(lab); within[size[lab] > 400] = -1  # the body of the roof always stays
        r = np.lexsort((within, key)); F, key, within = F[r], key[r], within[r]; raw[io:io + ni * 4] = F.astype('<u4').tobytes(); s = np.concatenate([[0], np.flatnonzero(np.diff(key)) + 1, [len(F)]]); parts = []
        for a, b in zip(s[:-1], s[1:]):
            p = P[np.unique(F[a:b])]; lo, hi = p.min(0), p.max(0); mid = (lo + hi) / 2; parts.append([int(a * 3), int((b - a) * 3), *np.round(mid, 2).tolist(), round(float(np.linalg.norm(p - mid, axis=1).max()) + .02, 2)] + ([int(np.searchsorted(within[a:b], THIN)) * 3] if 'thatch' in k else []))
        m['parts'] = parts
    for name, data in (('scene.bin', bytes(raw)), ('scene.json', json.dumps(J, ensure_ascii=False, separators=(',', ':')).encode())): open(f'{D}/{t}/{name}.new', 'wb').write(data)
    for name in ('scene.bin', 'scene.json'): os.replace(f'{D}/{t}/{name}.new', f'{D}/{t}/{name}')
    return sum(len(J['meshes'][k]['parts']) for k in todo)

for t in sys.argv[1:] or sorted(d for d in os.listdir(D) if d[0] == 'y' and os.path.exists(f'{D}/{d}/scene.json')): print(t, tile(t), 'blocks')
