"""Shot list. Run: blender -b --factory-startup -P film/shots.py -- <shot> [--w 1280] [--h 720] [--s 48] [--name x] [--border x0,x1,y0,y1]"""
import sys, os, time, argparse; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bpy, numpy as np
from film import stage
from film.lib.core import collection

def qinfang(a):
    """沁芳亭晨光：贴水低机位"""
    from film.world import qinfang as b, qinfang_site as site
    eye = (25.5, -11.2, 1.45); w = collection('world'); b.build(w, np.random.default_rng(3)); site.build(w, np.random.default_rng(11), eye)
    stage.sky('kloppenheim_03_puresky', .55, 200, (-62, 24, 3.4, (1, .86, .68), 1.2)); stage.camera(eye, (.6, .8, 3.6), 36, 24, 5.6); stage.grade((25, 160), (.46, .52, .56), .42)
    return dict(exposure=.35)
SHOTS = {'qinfang': qinfang}

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('shot'); p.add_argument('--w', type=int, default=960); p.add_argument('--h', type=int, default=540); p.add_argument('--s', type=int, default=32); p.add_argument('--name'); p.add_argument('--border'); a = p.parse_args(sys.argv[sys.argv.index('--') + 1:])
    stage.reset(); t = time.time(); kw = SHOTS[a.shot](a); dg = bpy.context.evaluated_depsgraph_get(); n = sum(len(i.object.data.polygons) for i in dg.object_instances if i.object.type == 'MESH'); print(f'BUILD {time.time() - t:.0f}s objects {len(bpy.data.objects)} instanced polys {n / 1e6:.1f}M')
    stage.render(a.name or a.shot, a.w, a.h, a.s, border=[float(x) for x in a.border.split(',')] if a.border else None, **kw)
