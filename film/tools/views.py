"""Camera strings for web/shoot-yuan.mjs. python3 film/tools/views.py <place ...>: before the gate, inside the gate, from the hall's steps."""
import json, math, os, sys
D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/src/layout.json')))['places']; D = D if isinstance(D, dict) else {p['id']: p for p in D}
FRONT = dict(xiaoxiang=15, yihong=17, hengwu=18, longcui=5, qiushuang=13, liaofeng=11); FLOOR = dict(longcui=2.6)
for k in sys.argv[1:]:
    p, f = D[k], FRONT[k]; a = p.get('rot') or 0; h = 1.0 + FLOOR.get(k, .25)   # rough height of the court above the water
    at = lambda u, v, z: '%.2f,%.2f,%.2f' % (p['x'] + u * math.cos(a) - v * math.sin(a), h + z, p['z'] - u * math.sin(a) - v * math.cos(a))
    for n, e, t, fov in (('1', (1.2, -f - 8.5, 1.7), (0, -f, 2.2), 62), ('2', (.6, -f + 1.6, 1.7), (0, 0, 1.9), 78), ('3', (-1.8, -1.6, 2.7), (4, -f * .7, .4), 82)): print(f'{k}{n}:{at(*e)},{at(*t)},{fov}')
