"""Can a walker get from the start of each exported place to each of its ways out? Usage: python3 film/web/reach.py [place ...]"""
import json, os, sys, numpy as np
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/public/film'); bad = 0

def garden(closed=False):
    """All tiles as one floor: which sights can be reached on foot from the main gate?"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    I = json.load(open(f'{D}/yuan/index.json')); g = None
    for t in I['tiles']:
        w = json.load(open(f'{D}/yuan/{t}/scene.json'))['walk']
        if g is None: g = w['g']; A = np.full((int(362 / g), int(422 / g)), -10.)
        with open(f'{D}/yuan/{t}/scene.bin', 'rb') as f: f.seek(w['off']); h = np.frombuffer(f.read(w['nx'] * w['ny'] * 2), '<u2').reshape(w['ny'], w['nx']) / 1000 - 10
        x0, x1, y0, y1 = I['tiles'][t]['box']; X = np.arange(A.shape[1]) * g - 210 + g / 2; Y = np.arange(A.shape[0]) * g - 180 + g / 2; i, j = np.nonzero((X >= x0) & (X < x1))[0], np.nonzero((Y >= y0) & (Y < y1))[0]
        u, v = ((X[i] - w['x0']) / g).astype(int), ((Y[j] - w['y0']) / g).astype(int); a, b = (u >= 0) & (u < w['nx']), (v >= 0) & (v < w['ny']); A[np.ix_(j[b], i[a])] = h[np.ix_(v[b], u[a])]
    if closed: Y_, X_ = np.meshgrid(np.arange(A.shape[0]) * g - 180, np.arange(A.shape[1]) * g - 210, indexing='ij'); A[(np.abs(X_) > 179) | (Y_ > 149) | (Y_ < -145.06 - np.maximum(np.abs(X_) - 50.6, 0) * .038 - (np.abs(X_) < 10) * 99)] = -10  # stay within the garden wall
    N = np.arange(A.size).reshape(A.shape); E = []
    for p, q in ((np.s_[1:], np.s_[:-1]), (np.s_[:, 1:], np.s_[:, :-1])): ok = (A[p] > -5) & (A[q] > -5) & (np.abs(A[p] - A[q]) < .42); E.append((N[p][ok], N[q][ok]))
    r, c = map(np.concatenate, zip(*E)); _, lab = connected_components(coo_matrix((np.ones(len(r), bool), (r, c)), (A.size,) * 2), False); lab = lab.reshape(A.shape); floor = A > -5
    def near(s): x, z = s['at'][:2]; j, i = int((-z + 180) / g), int((x + 210) / g); k = int(1.2 / g); w = np.s_[max(j - k, 0):j + k + 1, max(i - k, 0):i + k + 1]; return set(lab[w][floor[w]])
    home = max(near(next(s for s in I['spots'] if s['id'] == 'zhengmen')), key=lambda l: (lab == l).sum()); out = {s['id']: home in near(s) for s in I['spots']}
    print(('within the wall' if closed else 'garden') + ': %d tiles, on foot from the gate %.0f of %.0f m2' % (len(I['tiles']), (lab == home).sum() * g * g, floor.sum() * g * g), out); return lab, home, A, g
def main():
    global bad
    if sys.argv[1:] == ['yuan']: garden(); garden(True); sys.exit()
    for n in sys.argv[1:] or sorted(n for n in os.listdir(D) if n != 'yuan'):
        J = json.load(open(f'{D}/{n}/scene.json')); w = J['walk']; nx, ny, g = w['nx'], w['ny'], w['g']
        with open(f'{D}/{n}/scene.bin', 'rb') as f: f.seek(w['off']); h = np.frombuffer(f.read(nx * ny * 2), '<u2').reshape(ny, nx) / 1000 - 10
        at = lambda x, z: (int((-z - w['y0']) / g), int((x - w['x0']) / g)); s = at(*J['start'][:2]); seen = np.zeros_like(h, bool); seen[s] = h[s] > -5
        while True:  # same step limit as walk.js, one 15 cm cell at a time
            q = seen.copy()
            for a, b in ((slice(1, None), slice(None, -1)), (slice(None, -1), slice(1, None))):
                q[a] |= seen[b] & (h[a] > -5) & (np.abs(h[a] - h[b]) < .42); q[:, a] |= seen[:, b] & (h[:, a] > -5) & (np.abs(h[:, a] - h[:, b]) < .42)
            if (q == seen).all(): break
            seen = q
        j, i = np.nonzero(seen); X, Z = w['x0'] + (i + .5) * g, -(w['y0'] + (j + .5) * g); r = {k: bool((np.hypot(X - x, Z - z) < rad).any()) for k, x, z, rad in J['links']}; bad += not all(r.values())
        print(n, 'reachable %.0f m2' % (seen.sum() * g * g), 'x %.0f..%.0f z %.0f..%.0f' % (X.min(), X.max(), Z.min(), Z.max()), r)
    sys.exit(bad > 0)
if __name__ == '__main__': main()
