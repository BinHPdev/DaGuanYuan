"""Can a walker get from the start of each exported place to each of its ways out? Usage: python3 film/web/reach.py [place ...]"""
import json, os, sys, numpy as np
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/public/film'); bad = 0
for n in sys.argv[1:] or sorted(os.listdir(D)):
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
