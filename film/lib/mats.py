"""Weathered PBR materials. Textures are box-projected in object space, so meshes need no UVs."""
import bpy, os
from .core import ASSETS
_cache = {}

class G:
    """Tiny node-graph helper: sockets and plain values mix freely."""
    def __init__(self, name):
        self.m = bpy.data.materials.new(name); self.m.use_nodes = True; self.t = self.m.node_tree; self.t.nodes.clear()
        self.out = self.n('ShaderNodeOutputMaterial'); self.co = self.n('ShaderNodeTexCoord').outputs['Object']
    def n(self, kind, **kw):
        x = self.t.nodes.new(kind)
        for k, v in kw.items(): setattr(x, k, v)
        return x
    def set(self, sock, v):
        if v is None: return
        if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, sock)
        elif isinstance(v, (tuple, list)) and len(v) == 3 and sock.type == 'RGBA': sock.default_value = (*v, 1)
        else: sock.default_value = v
    def math(self, op, a, b=0.0, c=None, clamp=False):
        x = self.n('ShaderNodeMath', operation=op, use_clamp=clamp); self.set(x.inputs[0], a); self.set(x.inputs[1], b)
        if c is not None: self.set(x.inputs[2], c)
        return x.outputs[0]
    def mix(self, f, a, b, mode='MIX'):
        x = self.n('ShaderNodeMix', data_type='RGBA', blend_type=mode, clamp_factor=True); i = x.inputs
        self.set(i[0], f); self.set(i[6], a); self.set(i[7], b); return x.outputs[2]
    def ramp(self, v, lo, hi, a=0.0, b=1.0):
        x = self.n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); 
        for i, q in enumerate((v, lo, hi, a, b)): self.set(x.inputs[i], q)
        return x.outputs[0]
    def scale(self, v, s):
        x = self.n('ShaderNodeVectorMath', operation='MULTIPLY'); self.set(x.inputs[0], v); x.inputs[1].default_value = s if isinstance(s, tuple) else (s, s, s); return x.outputs[0]
    def noise(self, s=1.0, detail=6, rough=.55, co=None, dist=0.0):
        x = self.n('ShaderNodeTexNoise'); self.set(x.inputs['Vector'], self.scale(co or self.co, s)); x.inputs['Scale'].default_value = 1
        x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough; x.inputs['Distortion'].default_value = dist; return x.outputs[0]
    def attr(self, name): return self.n('ShaderNodeAttribute', attribute_name=name).outputs['Fac']
    def tex(self, tid, kind, s, color=False):
        p = os.path.join(ASSETS, 'tex', tid, kind + '.jpg')
        x = self.n('ShaderNodeTexImage', projection='BOX', projection_blend=.25); x.image = bpy.data.images.load(p, check_existing=True)
        x.image.colorspace_settings.name = 'sRGB' if color else 'Non-Color'; self.set(x.inputs[0], self.scale(self.co, s)); return x.outputs[0]
    def xyz(self, v):
        x = self.n('ShaderNodeSeparateXYZ'); self.set(x.inputs[0], v); return x.outputs
    def hsv(self, c, h=.5, s=1.0, v=1.0):
        x = self.n('ShaderNodeHueSaturation'); self.set(x.inputs['Color'], c); self.set(x.inputs['Hue'], h); self.set(x.inputs['Saturation'], s); self.set(x.inputs['Value'], v); return x.outputs[0]
    def ao(self, d=.5):
        x = self.n('ShaderNodeAmbientOcclusion', samples=4); x.inputs['Distance'].default_value = d; return x.outputs['AO']
    def bump(self, h, dist=.02, strength=1.0, normal=None):
        x = self.n('ShaderNodeBump'); self.set(x.inputs['Height'], h); x.inputs['Distance'].default_value = dist; x.inputs['Strength'].default_value = strength; self.set(x.inputs['Normal'], normal); return x.outputs[0]
    def up(self): return self.xyz(self.n('ShaderNodeNewGeometry').outputs['Normal'])[2]
    def pos(self): return self.n('ShaderNodeNewGeometry').outputs['Position']
    def bsdf(self, color, rough=.6, normal=None, **kw):
        x = self.n('ShaderNodeBsdfPrincipled'); self.set(x.inputs['Base Color'], color); self.set(x.inputs['Roughness'], rough); self.set(x.inputs['Normal'], normal)
        for k, v in kw.items(): self.set(x.inputs[k.replace('_', ' ')], v)
        self.t.links.new(x.outputs[0], self.out.inputs[0]); return x

def mat(fn):
    def get(*a):
        k = (fn.__name__, *a)
        if k not in _cache: _cache[k] = fn(*a)
        return _cache[k]
    return get

def damp(g, col, rough, lo=.15, hi=.9):
    """Dark wet band and algae where world height is just above the water line."""
    z = g.math('ADD', g.xyz(g.pos())[2], g.math('MULTIPLY', g.noise(1.3, 4), -.7)); w = g.ramp(z, lo - .35, hi - .35, 1, 0)
    return g.mix(w, col, g.mix(.75, col, (.035, .042, .025), 'MULTIPLY')), g.mix(w, rough, (.32, .32, .32))

@mat
def tile(kind='grey'):
    g = G('tile_' + kind); t = g.attr('tint')
    base = g.mix(t, (.062, .066, .068), (.165, .168, .162)); base = g.mix(g.ramp(t, .93, .97), base, (.20, .165, .125))
    d = g.tex('grey_roof_tiles_02', 'diff', 1.1, True); base = g.mix(.55, base, g.hsv(d, s=.35, v=1.6), 'OVERLAY')
    base = g.mix(g.ramp(g.noise(.55, 8, .65), .5, .72), base, (.055, .058, .05))
    base = g.mix(g.math('MULTIPLY', g.ramp(g.noise(7, 6, .7), .60, .70), g.ramp(g.noise(.8, 3), .45, .6)), base, (.30, .30, .24))
    base = g.mix(g.math('MULTIPLY', g.ramp(g.noise(1.7, 6, .7), .56, .70), .7), base, (.055, .066, .024))
    base = g.mix(g.ramp(g.ao(.12), .25, .85, .75, 0), base, (.02, .02, .018))
    g.bsdf(base, g.ramp(g.noise(5), .3, .7, .68, .9), g.bump(g.noise(38, 6, .7), .004, .7)); return g.m

@mat
def lacquer(kind='red'):
    col = {'red': ((.175, .011, .007), (.085, .008, .006)), 'green': ((.030, .085, .058), (.014, .043, .033)), 'dark': ((.050, .022, .014), (.022, .011, .008)), 'gold': ((.55, .33, .09), (.28, .15, .04))}[kind]
    g = G('lacquer_' + kind); n = g.noise(2.2, 8, .65)
    base = g.mix(g.ramp(n, .3, .7), *col); worn = g.ramp(g.tex('wood_peeling_paint_weathered', 'rough', .9), .52, .80)
    base = g.mix(g.math('MULTIPLY', worn, .22), base, g.hsv(base, s=.8, v=1.4))
    grain = g.noise(1, 5, .6, g.scale(g.co, (26, 26, 1.2)))
    chip = g.math('MULTIPLY', g.ramp(g.noise(6, 8, .72), .655, .675), g.ramp(g.noise(.9, 3), .5, .62)); base = g.mix(chip, base, (.12, .085, .058))
    base = g.mix(g.ramp(g.ao(.25), .2, .85, .7, 0), base, (.018, .012, .009))
    h = g.math('SUBTRACT', g.math('MULTIPLY', grain, .35), g.math('MULTIPLY', chip, .8))
    g.bsdf(base, g.mix(chip, g.ramp(n, .3, .7, .30, .52), (.8, .8, .8)), g.bump(h, .003, .8), Metallic=.0 if kind != 'gold' else .65); return g.m

@mat
def stone(kind='white'):
    g = G('stone_' + kind); tint = g.attr('tint')
    base = {'white': (.50, .475, .425), 'grey': (.27, .262, .24)}[kind]
    d = g.hsv(g.tex('concrete_floor_worn_001', 'diff', .55, True), s=.4, v=1.35); c = g.mix(.6, base, d, 'OVERLAY')
    c = g.mix(1, c, g.mix(tint, (.80, .79, .76), (1.12, 1.10, 1.05)), 'MULTIPLY')
    streak = g.ramp(g.noise(1, 7, .65, g.scale(g.co, (5.5, 5.5, .35))), .48, .72)
    c = g.mix(g.math('MULTIPLY', streak, .55), c, (.10, .098, .082))
    c = g.mix(g.ramp(g.noise(9, 8, .7), .60, .74, 0, .6), c, (.16, .155, .115))
    moss = g.math('MULTIPLY', g.ramp(g.up(), .3, .9), g.ramp(g.noise(2.3, 7, .7), .58, .70)); c = g.mix(g.math('MULTIPLY', moss, .65), c, (.055, .065, .022))
    c = g.mix(g.ramp(g.ao(.2), .25, .9, .8, 0), c, (.035, .034, .026)); c, r = damp(g, c, (.72, .72, .72))
    h = g.math('ADD', g.math('MULTIPLY', g.noise(24, 8, .7), .6), g.tex('concrete_floor_worn_001', 'disp', .55))
    g.bsdf(c, r, g.bump(h, .012, .6)); return g.m

@mat
def ashlar():
    """Coursed blocks for bridge body and quay walls."""
    g = G('ashlar'); x, y, z = g.xyz(g.co)[:3]; cb = g.n('ShaderNodeCombineXYZ'); wob = g.math('MULTIPLY', g.noise(.8, 3), .03)
    g.set(cb.inputs[0], g.math('ADD', x, y)); g.set(cb.inputs[1], g.math('ADD', z, wob)); b = g.n('ShaderNodeTexBrick', offset=.5)
    g.set(b.inputs['Vector'], cb.outputs[0]); i = b.inputs; i['Scale'].default_value = 1; i['Brick Width'].default_value = .92; i['Row Height'].default_value = .36
    i['Mortar Size'].default_value = .009; i['Mortar Smooth'].default_value = .4; i['Color1'].default_value = (.36, .34, .30, 1); i['Color2'].default_value = (.50, .475, .425, 1); i['Mortar'].default_value = (.08, .076, .06, 1)
    d = g.hsv(g.tex('concrete_floor_worn_001', 'diff', .4, True), s=.4, v=1.35); c = g.mix(.6, b.outputs[0], d, 'OVERLAY')
    streak = g.ramp(g.noise(1, 7, .65, g.scale(g.co, (4.5, 4.5, .3))), .46, .70); c = g.mix(g.math('MULTIPLY', streak, .6), c, (.085, .083, .068))
    c = g.mix(g.math('MULTIPLY', g.ramp(g.noise(1.9, 7, .7), .55, .68), .5), c, (.06, .068, .028)); c, r = damp(g, c, (.75, .75, .75), .1, 1.3)
    h = g.math('ADD', g.math('MULTIPLY', b.outputs[1], -1.4), g.math('MULTIPLY', g.noise(14, 8, .7), .8)); g.bsdf(c, r, g.bump(h, .014, .9)); return g.m

@mat
def caihua():
    """Blue-green beam painting in the Su style: bands, cartouches and gold lines computed from object coordinates."""
    g = G('caihua'); uv = g.n('ShaderNodeUVMap').outputs[0]; p = os.path.join(ASSETS, 'gen', 'caihua.png'); im = g.n('ShaderNodeTexImage'); im.image = bpy.data.images.load(p, check_existing=True); g.set(im.inputs[0], uv)
    c = g.mix(g.ramp(g.noise(3, 8, .7), .5, .75, 0, .55), im.outputs[0], g.hsv(im.outputs[0], s=.45, v=.6)); c = g.mix(g.ramp(g.noise(11, 8, .75), .62, .68, 0, .7), c, (.09, .07, .05))
    c = g.mix(g.ramp(g.ao(.25), .2, .9, .7, 0), c, (.012, .012, .010)); g.bsdf(c, .55, g.bump(g.noise(40, 5), .002, .5)); return g.m

@mat
def paving():
    g = G('paving'); x = g.tex('large_grey_tiles', 'diff', .42, True); c = g.hsv(x, s=.55, v=.9)
    c = g.mix(g.ramp(g.noise(.7, 8, .65), .48, .7, 0, .6), c, (.075, .072, .055)); c = g.mix(g.ramp(g.noise(3, 8, .7), .60, .70, 0, .5), c, (.05, .058, .022))
    g.bsdf(c, g.ramp(g.noise(1.2), .35, .65, .5, .85), g.bump(g.tex('large_grey_tiles', 'disp', .42), .03, .8)); return g.m

@mat
def earth():
    g = G('earth'); a = g.tex('forrest_ground_01', 'diff', .35, True); moss = g.ramp(g.noise(.45, 8, .6), .42, .62)
    c = g.mix(moss, g.hsv(a, s=.8, v=.75), g.mix(g.noise(9, 6), (.030, .040, .010), (.070, .085, .022))); c, r = damp(g, c, (.9, .9, .9), .05, .55)
    g.bsdf(c, r, g.bump(g.math('ADD', g.tex('forrest_ground_01', 'disp', .35), g.math('MULTIPLY', g.noise(30, 5), .3)), .06, .9)); return g.m

@mat
def bark():
    g = G('bark'); uv = g.n('ShaderNodeUVMap').outputs[0]; c = g.hsv(g.tex('bark_willow', 'diff', .8, True), s=.75, v=.8)
    c = g.mix(g.ramp(g.noise(1.6, 6), .5, .7, 0, .6), c, (.05, .055, .025)); g.bsdf(c, .9, g.bump(g.tex('bark_willow', 'disp', .8), .05, 1)); return g.m

def _leaf(name, a, b, back, trans=.45, rough=.42, vein=None):
    g = G(name); t = g.attr('tint'); c = g.mix(t, a, b); oi = g.n('ShaderNodeObjectInfo').outputs['Random']
    c = g.hsv(c, g.ramp(oi, 0, 1, .485, .515), 1, g.ramp(oi, 0, 1, .8, 1.2)); 
    if vein: c = vein(g, c)
    geo = g.n('ShaderNodeNewGeometry').outputs['Backfacing']; c = g.mix(geo, c, g.mix(.6, c, back))
    p = g.bsdf(c, rough, g.bump(g.noise(60, 3), .001, .3)); tr = g.n('ShaderNodeBsdfTranslucent'); g.set(tr.inputs[0], g.hsv(c, .485, 1.15, 1.5))
    mx = g.n('ShaderNodeMixShader'); mx.inputs[0].default_value = trans; g.t.links.new(p.outputs[0], mx.inputs[1]); g.t.links.new(tr.outputs[0], mx.inputs[2]); g.t.links.new(mx.outputs[0], g.out.inputs[0]); return g.m

@mat
def willow_leaf(): return _leaf('willow_leaf', (.045, .075, .012), (.115, .150, .028), (.13, .16, .07))
@mat
def lotus_leaf():
    def vein(g, c):
        u, v = g.xyz(g.n('ShaderNodeUVMap').outputs[0])[:2]; k = g.math('ABSOLUTE', g.math('SUBTRACT', g.math('FRACT', g.math('MULTIPLY', u, 20)), .5))
        c = g.mix(g.math('MULTIPLY', g.ramp(k, 0, .06, 1, 0), .5), c, (.17, .22, .07)); return g.mix(g.math('MULTIPLY', g.ramp(v, .86, 1.0), g.ramp(g.noise(6, 5), .5, .65)), c, (.16, .10, .03))
    return _leaf('lotus_leaf', (.022, .070, .020), (.060, .125, .035), (.12, .16, .085), .35, .38, vein)
@mat
def lotus_petal():
    g = G('lotus_petal'); v = g.xyz(g.n('ShaderNodeUVMap').outputs[0])[1]; c = g.mix(g.ramp(v, .1, 1.0), (.80, .72, .62), (.72, .20, .30))
    p = g.bsdf(c, .5); p.inputs['Subsurface Weight'].default_value = .4; p.inputs['Subsurface Radius'].default_value = (.02, .01, .01); return g.m
@mat
def plain(name, r, gr, b, rough): g = G(name); g.bsdf((r, gr, b), rough); return g.m

@mat
def water():
    g = G('water'); co = g.pos(); a = g.noise(1, 3, .5, g.scale(co, (.55, 1.5, 1)), 1.0); b = g.noise(1, 3, .55, g.scale(co, (3.0, 7.0, 1)), .6); calm = g.ramp(g.noise(1, 2, .5, g.scale(co, (.09, .16, 1))), .38, .62, .25, 1.0)
    h = g.math('MULTIPLY', g.math('ADD', g.math('MULTIPLY', a, .8), g.math('MULTIPLY', b, .10)), calm)
    c = g.mix(g.noise(.12, 3, co=co), (.004, .020, .016), (.010, .034, .024)); p = g.bsdf(c, .035, g.bump(h, .045, 1)); p.inputs['IOR'].default_value = 1.333; return g.m
