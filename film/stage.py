"""Scene, light, camera and render setup."""
import bpy, math, os, time
import numpy as np
from mathutils import Vector
from .lib.core import ASSETS, FILM
OUT = os.path.join(FILM, 'out')

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    s.render.engine = 'CYCLES'; s.cycles.device = 'GPU'; return s

def sky(hdri, strength=1.0, rot=0.0, sun=None, tint=None):
    """sun = (azimuth deg, elevation deg, strength, colour, angle deg)"""
    s = bpy.context.scene; w = bpy.data.worlds.new('sky'); s.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputWorld'); b = t.nodes.new('ShaderNodeBackground'); e = t.nodes.new('ShaderNodeTexEnvironment'); m = t.nodes.new('ShaderNodeMapping'); c = t.nodes.new('ShaderNodeTexCoord')
    e.image = bpy.data.images.load(os.path.join(ASSETS, 'hdri', hdri + '.hdr')); m.inputs['Rotation'].default_value[2] = math.radians(rot); b.inputs[1].default_value = strength
    for a, z in ((c.outputs['Generated'], m.inputs[0]), (m.outputs[0], e.inputs[0]), (e.outputs[0], b.inputs[0]), (b.outputs[0], o.inputs[0])): t.links.new(a, z)
    if tint:
        x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*tint, 1); t.links.new(e.outputs[0], x.inputs[6]); t.links.new(x.outputs[2], b.inputs[0])
    if sun:
        az, el, st, col, ang = sun; l = bpy.data.lights.new('sun', 'SUN'); l.energy = st; l.color = col; l.angle = math.radians(ang); ob = bpy.data.objects.new('sun', l); a, h = math.radians(az), math.radians(el); d = Vector((math.cos(a) * math.cos(h), math.sin(a) * math.cos(h), math.sin(h))); ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); s.collection.objects.link(ob)

def camera(pos, target, lens=40, focus=None, fstop=4.0, shift=0.0):
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); o.location = pos; o.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens; c.shift_y = shift; c.clip_end = 3000; bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o
    if focus: c.dof.use_dof = True; c.dof.focus_distance = focus; c.dof.aperture_fstop = fstop
    return o

def grade(haze=(60, 500), haze_color=(.50, .56, .62), amount=.55, glare=.12, falloff='LINEAR', sky_amount=None):
    """Aerial perspective from the mist pass plus a faint bloom."""
    s = bpy.context.scene; s.view_layers[0].use_pass_mist = True; m = s.world.mist_settings; m.start, m.depth, m.falloff = haze[0], haze[1] - haze[0], falloff
    g = bpy.data.node_groups.new('grade', 'CompositorNodeTree'); s.compositing_node_group = g; g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); n = g.nodes; r = n.new('CompositorNodeRLayers'); k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = amount
    x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs[7].default_value = (*haze_color, 1); o = n.new('NodeGroupOutput'); L = g.links; L.new(r.outputs['Mist'], k.inputs[0]); 
    if sky_amount is None: L.new(k.outputs[0], x.inputs[0]); L.new(r.outputs['Image'], x.inputs[6]); L.new(x.outputs[2], o.inputs[0]); return
    # Wide shots: render objects over nothing, recover their own depth from coverage (sky has mist 1), haze them, then lay them over the sky. No fringes.
    s.render.film_transparent = True; s.view_layers[0].use_pass_environment = True; s.render.image_settings.color_mode = 'RGB'
    def f(op, a, b_=0.0):
        q = n.new('ShaderNodeMath'); q.operation = op
        for i, v in enumerate((a, b_)):
            if isinstance(v, (int, float)): q.inputs[i].default_value = v
            else: L.new(v, q.inputs[i])
        return q.outputs[0]
    def col(c, k_):  # colour or socket times scalar
        q = n.new('ShaderNodeVectorMath'); q.operation = 'SCALE'
        if isinstance(c, tuple): q.inputs[0].default_value = c
        else: L.new(c, q.inputs[0])
        L.new(k_, q.inputs['Scale']) if not isinstance(k_, float) else setattr(q.inputs['Scale'], 'default_value', k_); return q.outputs[0]
    def plus(a, b_): q = n.new('ShaderNodeVectorMath'); q.operation = 'ADD'; L.new(a, q.inputs[0]); L.new(b_, q.inputs[1]); return q.outputs[0]
    al = r.outputs['Alpha']; inv = f('SUBTRACT', 1.0, al); d = f('DIVIDE', f('SUBTRACT', r.outputs['Mist'], inv), f('MAXIMUM', al, .001)); d = f('MINIMUM', f('MAXIMUM', d, 0.0), 1.0); h = f('MULTIPLY', f('SUBTRACT', 1.0, f('POWER', f('SUBTRACT', 1.0, d), 2.5)), amount)
    out = plus(plus(col(r.outputs['Image'], f('SUBTRACT', 1.0, h)), col(tuple(haze_color), f('MULTIPLY', h, al))), plus(col(r.outputs['Environment'], 2.1 * (1.0 - sky_amount)), col(tuple(haze_color), f('MULTIPLY', inv, sky_amount)))); L.new(out, o.inputs[0])

def render(name, w=960, h=540, samples=32, exposure=0.0, look='AgX - Medium High Contrast', border=None, persistent=False):
    s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100; c = s.cycles; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.adaptive_min_samples = min(16, samples); c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 6; c.transparent_max_bounces = 96; c.sample_clamp_indirect = 6; c.caustics_reflective = c.caustics_refractive = False; c.use_auto_tile = False; s.render.use_persistent_data = persistent
    s.view_settings.view_transform = 'AgX'
    try: s.view_settings.look = look
    except TypeError as e: print(e)
    s.view_settings.exposure = exposure; s.render.image_settings.file_format = 'PNG'
    if border: s.render.use_border = True; s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = border; s.render.use_crop_to_border = True
    os.makedirs(os.path.dirname(os.path.join(OUT, name)), exist_ok=True); s.render.filepath = os.path.join(OUT, name + '.png'); t = time.time(); bpy.ops.render.render(write_still=True); print(f'RENDERED {name} {time.time() - t:.0f}s')
