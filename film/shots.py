"""Shot list. Run: blender -b --factory-startup -P film/shots.py -- <shot> [--w 1280] [--h 720] [--s 48] [--name x] [--border x0,x1,y0,y1]"""
import sys, os, time, argparse; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bpy, numpy as np
from mathutils import Vector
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
def cuizhang(a):
    """翠嶂：白石山屏，羊肠小径入石洞"""
    from film.world import cuizhang as m
    eye = (-1.3, -15.5, 1.6); w = collection('world'); m.build(w, np.random.default_rng(12), eye)
    stage.sky('kloppenheim_03_puresky', .6, 80, (-52, 38, 5.0, (1, .89, .72), .8)); stage.camera(eye, (1.1, 0, 3.15), 26, 13, 5.0); stage.grade((15, 60), (.50, .56, .50), .20)
    return dict(exposure=.8)
def zhengmen(a):
    """大观园正门：五间本色木构，中门洞开见翠嶂"""
    from film.world import zhengmen as m
    eye = (-6.0, -15.2, 1.35); w = collection('world'); m.build(w, np.random.default_rng(14), eye)
    stage.sky('kloppenheim_03_puresky', .5, 150, (-112, 24, 5.2, (1, .85, .66), .8)); stage.camera(eye, (.9, 0, 3.55), 25, 16, 5.6); stage.grade((26, 110), (.54, .57, .57), .30)
    return dict(exposure=.75)
def daoxiang(a):
    """稻香村：菜畦漫然无际，杏花如喷火蒸霞"""
    from film.world import daoxiang as m
    eye = (-.9, -26.5, 3.1); w = collection('world'); m.build(w, np.random.default_rng(16), eye)
    stage.sky('kloppenheim_03_puresky', .5, 210, (208, 24, 5.4, (1, .84, .62), .9)); stage.camera(eye, (.5, 4, 3.0), 29, 24, 5.6); stage.grade((34, 130), (.62, .58, .55), .32)
    return dict(exposure=.75)
def xingqin(a):
    """省亲别墅：元宵夜，玉石牌坊与大观楼灯火"""
    from film.world import xingqin as m
    eye = (-10.6, -43, 1.9); w = collection('world'); m.build(w, np.random.default_rng(18), eye)
    stage.sky('kloppenheim_03_puresky', .20, 40, (-120, 38, .10, (.55, .70, 1), 1.0), (.22, .38, .95)); stage.camera(eye, (-1.6, 0, 8.6), 27, 26, 5.6); stage.grade((40, 140), (.030, .050, .110), .45)
    return dict(exposure=1.7)
def hengwu(a):
    """蘅芜苑：清晨冷翠，玲珑山石与仙藤"""
    from film.world import hengwu as m
    eye = (5.4, -16.2, 1.6); w = collection('world'); m.build(w, np.random.default_rng(20), eye)
    stage.sky('kloppenheim_03_puresky', .60, 100, (-150, 40, 4.0, (1, .91, .78), .8), (.86, .97, 1.0)); stage.camera(eye, (.2, -2, 2.7), 25, 10, 5.0); stage.grade((10, 50), (.46, .56, .52), .18)
    return dict(exposure=1.2)
def longcui(a):
    """栊翠庵：雪中红梅"""
    from film.world import longcui as m
    eye = (1.7, -19.5, 2.0); w = collection('world'); m.build(w, np.random.default_rng(22), eye)
    stage.sky('kloppenheim_03_puresky', .62, 0, (-145, 26, 1.3, (1, .86, .72), 3.0), (.84, .93, 1.08)); stage.camera(eye, (-.5, 0, 3.9), 30, 14, 4.0); stage.grade((16, 75), (.60, .66, .74), .42)
    return dict(exposure=.35)
def aerial(a):
    """全园鸟瞰：自南墙外望省亲别墅，远山借景"""
    from film.world import garden as m
    eye = (*m.EYES[0], 56); m.build(collection('world'), np.random.default_rng(24))
    stage.sky('kloppenheim_03_puresky', .50, 90, (194, 27, 11, (1, .82, .60), .6)); stage.camera(eye, (6, 0, 9), 32); stage.grade((150, 3600), (.44, .50, .57), .80, falloff='LINEAR', sky_amount=.10)
    return dict(exposure=.35)
def pond(a):
    """低空：越过滴翠亭，望藕香榭与大观楼"""
    from film.world import garden as m
    eye = (*m.EYES[1], 21); m.build(collection('world'), np.random.default_rng(24))
    stage.sky('kloppenheim_03_puresky', .50, 90, (202, 24, 11, (1, .80, .57), .6)); stage.camera(eye, (-2, 62, 3.5), 30); stage.grade((60, 3600), (.44, .50, .57), .80, falloff='LINEAR', sky_amount=.10)
    return dict(exposure=.45)
def take(a):
    """一镜到底：正门、翠嶂、沁芳亭、沁芳溪、大池、省亲别墅（--frames 起:止:步长，--total 总帧数）"""
    from film.world import garden as m
    m.build(collection('world'), np.random.default_rng(24)); T = m.track(a.total)
    stage.sky('kloppenheim_03_puresky', .50, 90, (200, 25, 11, (1, .81, .58), .6)); stage.camera(T[0][:3], T[0][3:], 26); stage.grade((60, 3600), (.44, .50, .57), .80, falloff='LINEAR', sky_amount=.10)
    return dict(exposure=.42, track=T)
SHOTS = {f.__name__: f for f in (qinfang, xiaoxiang, yihong, ouxiang, cuizhang, zhengmen, daoxiang, xingqin, hengwu, longcui, aerial, pond, take)}

if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('shot'); p.add_argument('--w', type=int, default=960); p.add_argument('--h', type=int, default=540); p.add_argument('--s', type=int, default=32); p.add_argument('--name'); p.add_argument('--border'); p.add_argument('--frames'); p.add_argument('--total', type=int, default=960); a = p.parse_args(sys.argv[sys.argv.index('--') + 1:])
    stage.reset(); names = a.shot.split(',')  # shots of the same world share one build: aerial,pond
    for q in names:
        for o in [o for o in bpy.context.scene.collection.objects if o.type in ('LIGHT', 'CAMERA')]: bpy.data.objects.remove(o)
        t = time.time(); kw = SHOTS[q](a); print(f'BUILD {q} {time.time() - t:.0f}s objects {len(bpy.data.objects)} unique tris {sum(len(x.loops) - 2 * len(x.polygons) for x in bpy.data.meshes) / 1e6:.1f}M')
        T = kw.pop('track', None)
        if T is not None:
            lo, hi, st = (int(v) for v in (a.frames or f'0:{a.total}:1').split(':')); cam = bpy.context.scene.camera
            for f in range(lo, min(hi, a.total), st):
                n = f'take/{a.name or a.w}/{f:04d}'
                if os.path.exists(os.path.join(stage.OUT, n + '.png')): continue  # resumable
                cam.location = T[f][:3]; cam.rotation_euler = (Vector(T[f][3:]) - Vector(T[f][:3])).to_track_quat('-Z', 'Y').to_euler(); stage.render(n, a.w, a.h, a.s, persistent=True, **kw)
            continue
        stage.render((a.name or '{}').format(q) if len(names) > 1 else a.name or q, a.w, a.h, a.s, border=[float(x) for x in a.border.split(',')] if a.border else None, **kw)
