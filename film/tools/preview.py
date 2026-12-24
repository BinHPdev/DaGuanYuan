"""Quick Cycles look at a part of the garden, without baking.
Blender -b --factory-startup -P film/tools/preview.py -- <out dir> <samples> <scene> [arguments]
scenes: court <place ...> | place <place ...> | gates | rock"""
import sys, os, math; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, ROOT); sys.dont_write_bytecode = True
import bpy, numpy as np
from mathutils import Vector
from film.lib.core import Builder, collection
from film.lib import mats
out, samples, what, *arg = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; c = collection('t'); rng = np.random.default_rng(3); views = []

def court():
    from film.world import yuan as Y, tingyuan as ty
    for k in arg:
        if k == 'alley': M = Y.frame('liaofeng'); views.append((k, M @ Vector((18.5, -13.6, 1.6)), M @ Vector((8, -14.1, 2.0)), 62)); views.append((k, M @ Vector((1, -14.6, 1.6)), M @ Vector((10, -13.9, 2.1)), 66)); continue
        w, f, b, mt = Y.YARD[k]; q = Y.place(k, c); M = Y.frame(k)
        for o in q.all_objects:
            if o.name.startswith('花街'): o.data.attributes['tint'].data.foreach_set('value', [.5] * len(o.data.vertices))   # the pattern itself, not its mean
        g = Builder('g'); g.box((0, (b - f) / 2, -.12), (2 * w, b + f, .2), getattr(mats, mt)()); g.box((0, (b - f) / 2, -.2), (2 * w + 40, b + f + 40, .2), mats.park()); g.build(c).matrix_basis = M
        for e, t, a in (((1.2, -f - 8.5, 1.7), (0, -f, 2.2), 62), ((.6, -f + 1.6, 1.7), (0, 0, 1.9), 78), ((-1.8, -1.6, 2.7), (w * .45, -f * .7, .4), 82)): views.append((k, M @ Vector(e), M @ Vector(t), a))
def place():
    from film.world import yuan as Y
    for k in arg:
        q = Y.place(k, c); M = Y.frame(k); g = Builder('g'); g.box((0, 0, -.12), (40, 40, .2), mats.park()); g.build(c).matrix_basis = M
        for e, t, a in (((3.5, -13, 2.6), (0, -4, 1.6), 62), ((-5.6, -8.4, 2.6), (1.5, -4.8, 1.0), 66), ((5.0, -4.2, 2.3), (-1, -5.6, 1.1), 72)): views.append((k, M @ Vector(e), M @ Vector(t), a))
def gates():
    from film.world import menlou as m, xiaoxiang
    g = Builder('g'); g.box((0, 0, -.06), (200, 60, .1), mats.paving()); g.build(c)
    for i, f in enumerate((m.chuihua, m.moon, m.brick, m.bamboo, m.shanmen, lambda *a: m.brick(*a, '穿雲', '度月', 'red', 2.4))):
        q = collection('m%d' % i, c); f(q, 0, np.random.default_rng(3), xiaoxiang.wall, 9, 3.0); bpy.context.view_layer.update()
        for o in q.all_objects:
            if not o.parent: o.location.x += i * 18 - 45
        views.append(('gate', Vector((i * 18 - 43.4, -8.2, 1.7)), Vector((i * 18 - 45, 0, 2.1)), 58))
def rock():
    from film.world import cuizhang
    cuizhang.build(c, np.random.default_rng(21)); views.extend(('rock', Vector(e), Vector(t), a) for e, t, a in (((.9, -21, 1.7), (.9, 0, 3.4), 62), ((-1, -11, 1.7), (1.4, 0, 2.8), 66), ((.6, -5.6, 1.7), (2, 4, 1.6), 75)))
dict(court=court, place=place, gates=gates, rock=rock)[what]()

p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', d.type == 'METAL') for d in p.devices]
r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'GPU'; sc.cycles.samples = int(samples); sc.cycles.use_denoising = True; r.resolution_x, r.resolution_y = 800, 450; r.use_persistent_data = True; sc.view_settings.view_transform = 'AgX'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); bg.inputs[0].default_value = (.50, .62, .80, 1); bg.inputs[1].default_value = .9
s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); s.rotation_euler = (math.radians(48), 0, math.radians(-38)); s.data.energy = 3.6; s.data.angle = .01; s.data.color = (1, .93, .82); sc.collection.objects.link(s)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; os.makedirs(out, exist_ok=True)
for i, (n, e, t, a) in enumerate(views): cam.location = e; cam.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(a); r.filepath = os.path.join(os.path.abspath(out), f'{n}{i}.png'); bpy.ops.render.render(write_still=True); print('VIEW', r.filepath, flush=True)
