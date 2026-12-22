"""Shot list. Run: blender -b --factory-startup -P film/shots.py -- <shot> [--w 1280] [--h 720] [--s 48] [--name x] [--border x0,x1,y0,y1]"""
import sys, os, time, argparse; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bpy, numpy as np
from film import stage
from film.lib.core import collection

def qinfang(a):
    """沁芳亭晨光：贴水低机位"""
    from film.world import qinfang as b, qinfang_site as site
    eye = (29.5, -9.4, 1.5); w = collection('world'); b.build(w, np.random.default_rng(3)); site.build(w, np.random.default_rng(11), eye)
    stage.sky('kloppenheim_03_puresky', .42, 200, (50, 23, 5.5, (1, .82, .60), 1.0)); stage.camera(eye, (1.2, 1.2, 3.5), 38, 28, 5.6); stage.grade((32, 200), (.50, .54, .56), .42)
    return dict(exposure=.8)
def xiaoxiang(a):
    """潇湘馆：竹夹石子路，望正房"""
    from film.world import xiaoxiang as x
    eye = (float(x.path_x(-11.2)) + .10, -11.2, 1.42); w = collection('world'); x.build(w, np.random.default_rng(5), eye)
    stage.sky('kloppenheim_03_puresky', .55, 60, (-152, 42, 5.0, (1, .88, .68), .7)); stage.camera(eye, (.0, 1.0, 2.2), 32, 11, 4.0); stage.grade((9, 60), (.40, .50, .40), .16)
    return dict(exposure=1.25)
def yihong(a):
    """怡红院：入门望五间抱厦，海棠与芭蕉分列"""
    from film.world import yihong as m
    eye = (-1.0, -14.6, 1.55); w = collection('world'); m.build(w, np.random.default_rng(7), eye)
    stage.sky('kloppenheim_03_puresky', .55, 120, (-68, 34, 5.0, (1, .88, .70), .8)); stage.camera(eye, (.75, 0, 2.95), 25, 11, 5.0); stage.grade((14, 70), (.52, .55, .54), .25)
    return dict(exposure=.75)
def ouxiang(a):
    """藕香榭：秋日傍晚，竹桥引向水榭"""
    from film.world import ouxiang as m
    eye = (7.4, -20.6, 2.15); w = collection('world'); m.build(w, np.random.default_rng(9), eye)
    stage.sky('kloppenheim_03_puresky', .42, 250, (222, 18, 6.0, (1, .76, .50), 1.0)); stage.camera(eye, (-.6, 0, 2.7), 30, 18, 5.6); stage.grade((24, 160), (.58, .55, .50), .30)
    return dict(exposure=1.15)
SHOTS = {'qinfang': qinfang, 'xiaoxiang': xiaoxiang, 'yihong': yihong, 'ouxiang': ouxiang}

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('shot'); p.add_argument('--w', type=int, default=960); p.add_argument('--h', type=int, default=540); p.add_argument('--s', type=int, default=32); p.add_argument('--name'); p.add_argument('--border'); a = p.parse_args(sys.argv[sys.argv.index('--') + 1:])
    stage.reset(); t = time.time(); kw = SHOTS[a.shot](a); dg = bpy.context.evaluated_depsgraph_get(); n = sum(len(i.object.data.polygons) for i in dg.object_instances if i.object.type == 'MESH'); print(f'BUILD {time.time() - t:.0f}s objects {len(bpy.data.objects)} instanced polys {n / 1e6:.1f}M')
    stage.render(a.name or a.shot, a.w, a.h, a.s, border=[float(x) for x in a.border.split(',')] if a.border else None, **kw)
