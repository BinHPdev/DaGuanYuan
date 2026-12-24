"""Work out where one can walk on a tile again without baking its light (1-2 min instead of 10-60), for tiles next to a place that was changed.
Run: Blender -b --factory-startup -P film/web/walk_only.py -- y23 [--check] [near=aojing]     then film/web/yuan_index.py and film/web/reach.py.
It runs the parts of export.py that build the scene and trace the grid, so both always agree. --check writes nothing and counts the cells that differ from what is stored; near= writes only within 11 m of that place, where the picture is up to date."""
import sys, os, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); CHECK = '--check' in sys.argv
if CHECK: sys.argv.remove('--check')
NEAR = sys.argv.pop() if sys.argv[-1].startswith('near=') else ''
src = open(os.path.join(HERE, 'export.py')).read(); cut = lambda a, b: src[src.index(a):src.index(b)]
A = src[:src.index('def split(keep):')]; B = cut('# ---------- where one can walk', "f16 = np.round((fl + 10)")
g_ = dict(__name__='walk_only', __file__=os.path.join(HERE, 'export.py')); exec(compile(A + '\nX0, X1, Y0, Y1 = P_.box\nfor P in protos.values(): P["all"] = P["M"]\n' + B, 'export.py', 'exec'), g_)
new = np.round((g_['fl'] + 10) * 1000).astype('<u2'); d = g_['OUT']; J = json.load(open(d + '/scene.json')); w = J['walk']; assert (w['nx'], w['ny'], w['x0'], w['y0']) == (g_['nx'], g_['ny'], g_['X0'], g_['Y0'])
with open(d + '/scene.bin', 'r+b') as f:
    f.seek(w['off']); old = np.frombuffer(f.read(new.nbytes), '<u2').copy()
    for i, v in J.get('taken', []): old[i] = v
    n = new.ravel().copy()
    if NEAR: from film.world import garden as G; k = np.hypot(g_['XX'] - G.PL[NEAR[5:]]['x'], g_['YY'] + G.PL[NEAR[5:]]['z']).ravel() > 11; n[k] = old[k]
    diff = np.flatnonzero(np.abs(n.astype(int) - old) > 20); X, Y = g_['XX'].ravel()[diff], g_['YY'].ravel()[diff]
    print('WALK', g_['NAME'], 'cells', len(n), 'differ', len(diff), 'open before', int((old > 5000).sum()), 'now', int((n > 5000).sum()), 'where', [round(float(q), 1) for q in (X.min(), X.max(), Y.min(), Y.max())] if len(diff) else '')
    from collections import Counter
    for (x, y), k in sorted(Counter(zip((X // 6 * 6).astype(int).tolist(), (Y // 6 * 6).astype(int).tolist())).items(), key=lambda q: -q[1])[:14]: q = (X // 6 * 6 == x) & (Y // 6 * 6 == y); print('   ', (x, y), k, 'cells; height', round(float(np.median(old[diff[q]])) / 1000 - 10, 2), '->', round(float(np.median(n[diff[q]])) / 1000 - 10, 2))
    if not CHECK: f.seek(w['off']); f.write(n.tobytes())
if not CHECK: J['taken'] = []; json.dump(J, open(d + '/scene.json', 'w'), separators=(',', ':'))
