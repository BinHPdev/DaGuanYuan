"""Weathered PBR materials. Textures are box-projected in object space, so meshes need no UVs."""
import bpy, os
from .core import ASSETS
_cache = {}
WEB = False  # set by the web export: vertex colours must not catch single creases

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
    if kind != 'grey':  # 琉璃瓦: glaze over clay, pooled darker in the hollows, dusty on top
        a, z = {'gold': ((.21, .080, .010), (.50, .235, .032)), 'green': ((.012, .062, .030), (.045, .17, .085))}[kind]; base = g.mix(t, a, z); base = g.mix(g.ramp(g.noise(1.3, 8, .7), .44, .70, 0, .70), base, (.15, .105, .05)); base = g.mix(g.ramp(g.ao(.12), .25, .85, .7, 0), base, (.03, .02, .012)); g.bsdf(base, g.ramp(g.noise(6), .3, .7, .22, .46), g.bump(g.noise(30, 5, .6), .003, .5)); return g.m
    base = g.mix(t, (.062, .066, .068), (.165, .168, .162)); base = g.mix(g.ramp(t, .93, .97), base, (.20, .165, .125))
    d = g.tex('grey_roof_tiles_02', 'diff', 1.1, True); base = g.mix(.55, base, g.hsv(d, s=.35, v=1.6), 'OVERLAY')
    base = g.mix(g.ramp(g.noise(.55, 8, .65), .5, .72), base, (.055, .058, .05))
    base = g.mix(g.math('MULTIPLY', g.ramp(g.noise(7, 6, .7), .60, .70), g.ramp(g.noise(.8, 3), .45, .6)), base, (.30, .30, .24))
    base = g.mix(g.math('MULTIPLY', g.ramp(g.noise(1.7, 6, .7), .56, .70), .7), base, (.055, .066, .024))
    base = g.mix(g.ramp(g.ao(.12), .25, .85, .75, 0), base, (.02, .02, .018))
    g.bsdf(base, g.ramp(g.noise(5), .3, .7, .68, .9), g.bump(g.noise(38, 6, .7), .004, .7)); return g.m

@mat
def lacquer(kind='red'):
    col = {'red': ((.175, .011, .007), (.085, .008, .006)), 'green': ((.030, .085, .058), (.014, .043, .033)), 'dark': ((.050, .022, .014), (.022, .011, .008)), 'gold': ((.55, .33, .09), (.28, .15, .04)), 'wood': ((.215, .120, .056), (.110, .060, .030)), 'raw': ((.150, .115, .078), (.075, .058, .042))}[kind]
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
    base = {'white': (.54, .52, .47), 'grey': (.27, .262, .24), 'jade': (.62, .60, .55), 'carved': (.50, .505, .485), 'qingbai': (.66, .655, .62), 'marble': (.74, .735, .70)}[kind]; dirt = {'jade': 1.15, 'marble': .42}.get(kind, 1.0)  # 漢白玉: whiter, less weathered
    d = g.hsv(g.tex('concrete_floor_worn_001', 'diff', .55, True), s=.4, v=1.35); c = g.mix(.6, base, d, 'OVERLAY')
    c = g.mix(1, c, g.mix(tint, *(((.085, .080, .066), (1.22, 1.21, 1.17)) if kind in ('carved', 'qingbai') else ((.80, .79, .76), (1.12, 1.10, 1.05)))), 'MULTIPLY')  # carved: tint is the depth of the cut, hollows hold dirt
    streak = g.ramp(g.noise(1, 7, .65, g.scale(g.co, (5.5, 5.5, .35))), .48, .72)
    c = g.mix(g.math('MULTIPLY', streak, 0. if kind in ('carved', 'qingbai') else .55 * dirt), c, (.10, .098, .082))
    c = g.mix(g.ramp(g.noise(9, 8, .7), .60, .74, 0, .6 * dirt), c, (.16, .155, .115))
    moss = g.math('MULTIPLY', g.ramp(g.up(), .3, .9), g.ramp(g.noise(2.3, 7, .7), .58, .70)); c = g.mix(g.math('MULTIPLY', moss, .65 * dirt), c, (.055, .065, .022))
    c = g.mix(g.ramp(g.ao(.2), .25, .9, .8, 0), c, (.035, .034, .026)); c, r = damp(g, c, (.72, .72, .72))
    h = g.math('ADD', g.math('MULTIPLY', g.noise(24, 8, .7), .6), g.tex('concrete_floor_worn_001', 'disp', .55))
    g.bsdf(c, r, g.bump(h, .012, .6)); return g.m

@mat
def ashlar():
    """Coursed blocks for bridge body and quay walls."""
    g = G('ashlar'); x, y, z = g.xyz(g.co)[:3]; cb = g.n('ShaderNodeCombineXYZ'); wob = g.math('MULTIPLY', g.noise(.8, 3), .03)
    g.set(cb.inputs[0], g.math('ADD', x, y)); g.set(cb.inputs[1], g.math('ADD', z, wob)); b = g.n('ShaderNodeTexBrick', offset=.5)
    g.set(b.inputs['Vector'], cb.outputs[0]); i = b.inputs; i['Scale'].default_value = 1; i['Brick Width'].default_value = .92; i['Row Height'].default_value = .36
    i['Mortar Size'].default_value = .009; i['Mortar Smooth'].default_value = .4; i['Color1'].default_value = (.20, .19, .165, 1); i['Color2'].default_value = (.37, .35, .31, 1); i['Mortar'].default_value = (.08, .076, .06, 1)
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
    return _leaf('lotus_leaf', (.020, .060, .016), (.055, .110, .026), (.10, .14, .07), .38, .55, vein)
@mat
def lotus_petal():
    g = G('lotus_petal'); v = g.xyz(g.n('ShaderNodeUVMap').outputs[0])[1]; c = g.mix(g.ramp(v, .1, 1.0), (.80, .72, .62), (.72, .20, .30))
    p = g.bsdf(c, .5); p.inputs['Subsurface Weight'].default_value = .4; p.inputs['Subsurface Radius'].default_value = (.02, .01, .01); return g.m
@mat
def plain(name, r, gr, b, rough): g = G(name); g.bsdf((r, gr, b), rough); return g.m

@mat
def water():
    g = G('water'); co = g.pos(); a = g.noise(1, 3, .5, g.scale(co, (.55, 1.5, 1)), 1.0); b = g.noise(1, 3, .55, g.scale(co, (3.0, 7.0, 1)), .6); calm = g.ramp(g.noise(1, 2, .5, g.scale(co, (.09, .16, 1))), .38, .62, .25, 1.0)
    h = g.math('MULTIPLY', g.math('ADD', g.math('MULTIPLY', a, .55), g.math('MULTIPLY', b, .035)), calm)
    c = g.mix(g.noise(.12, 3, co=co), (.004, .020, .016), (.010, .034, .024)); p = g.bsdf(c, .035, g.bump(h, .045, 1)); p.inputs['IOR'].default_value = 1.333; return g.m
@mat
def bamboo_leaf(): return _leaf('bamboo_leaf', (.030, .080, .012), (.085, .150, .026), (.09, .14, .05), .42, .40)
@mat
def dry_leaf(): return _leaf('dry_leaf', (.17, .115, .05), (.34, .26, .13), (.30, .24, .14), .1, .8)
@mat
def culm():
    g = G('culm'); oi = g.n('ShaderNodeObjectInfo').outputs['Random']; z = g.xyz(g.co)[2]; c = g.mix(oi, (.035, .085, .016), (.085, .125, .026)); f = g.math('FRACT', g.math('MULTIPLY', z, 34 / 9.0)); c = g.mix(g.ramp(f, .84, .97, 0, .55), c, (.22, .26, .16)); c = g.mix(g.ramp(f, .975, .99), c, (.05, .045, .02)); c = g.mix(g.ramp(g.noise(5, 6), .5, .75, 0, .5), c, (.16, .16, .08)); g.bsdf(c, .34, g.bump(g.noise(20, 4), .002, .4)); return g.m
@mat
def moss():
    g = G('moss'); n = g.noise(14, 8, .7); a = g.hsv(g.tex('forrest_ground_01', 'diff', .5, True), s=.7, v=.55); c = g.mix(n, (.018, .044, .006), (.075, .125, .016)); c = g.mix(g.ramp(g.noise(.7, 7, .65), .62, .74), c, a); h = g.math('ADD', g.noise(55, 6, .75), g.math('MULTIPLY', g.noise(5, 5), 1.2)); g.bsdf(c, .92, g.bump(h, .035, 1)); return g.m
@mat
def plaster(low=0.0):
    """粉墙: lime wash with rain streaks from the coping and rising damp from the ground."""
    g = G('plaster'); c = g.mix(.5, (.66, .645, .60), g.tex('painted_plaster_wall', 'diff', .45, True)); z = g.xyz(g.pos())[2]; streak = g.ramp(g.noise(1, 8, .68, g.scale(g.co, (4.2, 4.2, .28))), .50, .74); c = g.mix(g.math('MULTIPLY', streak, .55), c, (.20, .20, .175))
    d = g.ramp(g.math('ADD', g.math('SUBTRACT', z, low), g.math('MULTIPLY', g.noise(1.1, 8, .68), -1.7)), -.75, .05, 1, 0); c = g.mix(g.math('MULTIPLY', d, .75), c, (.13, .14, .095)); c = g.mix(g.math('MULTIPLY', g.ramp(g.noise(2.6, 8, .72), .62, .70), .55), c, (.33, .29, .22)); g.bsdf(c, .88, g.bump(g.math('ADD', g.tex('painted_plaster_wall', 'disp', .45), g.math('MULTIPLY', g.noise(9, 7), .5)), .02, .8)); return g.m
@mat
def brick():
    g = G('brick'); x, y, z = g.xyz(g.co)[:3]; cb = g.n('ShaderNodeCombineXYZ'); g.set(cb.inputs[0], g.math('ADD', x, y)); g.set(cb.inputs[1], z); b = g.n('ShaderNodeTexBrick', offset=.5); g.set(b.inputs['Vector'], cb.outputs[0]); i = b.inputs; i['Scale'].default_value = 1; i['Brick Width'].default_value = .29; i['Row Height'].default_value = .065; i['Mortar Size'].default_value = .0035; i['Color1'].default_value = (.075, .080, .082, 1); i['Color2'].default_value = (.14, .145, .143, 1); i['Mortar'].default_value = (.20, .195, .175, 1)
    c = g.mix(.5, b.outputs[0], g.hsv(g.tex('brick_wall_08', 'diff', .6, True), s=.3), 'OVERLAY'); c = g.mix(g.ramp(g.noise(1.4, 8, .7), .5, .7, 0, .6), c, (.05, .055, .035)); g.bsdf(c, .85, g.bump(g.math('ADD', g.math('MULTIPLY', b.outputs[1], -1), g.math('MULTIPLY', g.noise(30, 6), .5)), .008, .9)); return g.m
@mat
def gauze(kind='green'):
    """窗纱: thin translucent cloth lit faintly from inside."""
    g = G('gauze_' + kind); c = {'green': (.045, .11, .065), 'warm': (.55, .42, .24), 'lit': (.60, .42, .20)}[kind]; p = g.n('ShaderNodeBsdfPrincipled'); g.set(p.inputs['Base Color'], c); p.inputs['Roughness'].default_value = .8; tr = g.n('ShaderNodeBsdfTranslucent'); g.set(tr.inputs[0], c); m = g.n('ShaderNodeMixShader'); m.inputs[0].default_value = .5; e = g.n('ShaderNodeEmission'); g.set(e.inputs[0], (.62, .50, .28)); e.inputs[1].default_value = .22 if kind == 'lit' else .02; a = g.n('ShaderNodeAddShader'); L = g.t.links; L.new(p.outputs[0], m.inputs[1]); L.new(tr.outputs[0], m.inputs[2]); L.new(m.outputs[0], a.inputs[0]); L.new(e.outputs[0], a.inputs[1]); L.new(a.outputs[0], g.out.inputs[0]); return g.m
@mat
def reed(): g = G('reed'); c = g.mix(g.attr('tint'), (.16, .115, .050), (.30, .225, .11)); g.bsdf(c, .6); return g.m
@mat
def pebble(): g = G('pebble'); t = g.attr('tint'); c = g.mix(g.ramp(t, 0, .5), (.055, .055, .052), (.20, .185, .155)); c = g.mix(g.ramp(t, .5, 1), c, (.30, .27, .225)); c = g.mix(g.ramp(g.noise(22, 5), .4, .7, 0, .4), c, (.10, .10, .08)); c = g.mix(g.ramp(g.noise(1.3, 6), .52, .66, 0, .6), c, (.045, .060, .020)); g.bsdf(c, .45, g.bump(g.noise(90, 4), .002, .5)); return g.m
@mat
def cane():
    g = G('cane'); c = g.mix(g.attr('tint'), (.13, .10, .055), (.27, .215, .12)); c = g.mix(g.ramp(g.noise(3, 7, .7), .42, .66, 0, .8), c, (.115, .11, .092)); z = g.xyz(g.pos())[2]; c = g.mix(g.ramp(z, .0, .35, .85, 0), c, (.035, .045, .022)); g.bsdf(c, .5, g.bump(g.noise(40, 4), .002, .5)); return g.m
@mat
def haitang(): return _leaf('haitang', (.82, .40, .46), (.50, .030, .055), (.80, .46, .52), .35, .55)
@mat
def tree_leaf(): return _leaf('tree_leaf', (.040, .095, .016), (.10, .165, .032), (.12, .17, .07), .42, .42)
@mat
def reed_leaf(): return _leaf('reed_leaf', (.085, .110, .028), (.30, .23, .085), (.22, .20, .09), .35, .55)
@mat
def plume(): return _leaf('plume', (.42, .33, .24), (.62, .54, .43), (.6, .5, .4), .5, .8)
@mat
def banana_leaf():
    def vein(g, c):
        u, v = g.xyz(g.n('ShaderNodeUVMap').outputs[0])[:2]; k = g.math('ABSOLUTE', g.math('SUBTRACT', g.math('FRACT', g.math('MULTIPLY', g.math('SUBTRACT', u, g.math('MULTIPLY', v, .06)), 46)), .5)); c = g.mix(g.math('MULTIPLY', g.ramp(k, 0, .16, 1, 0), .30), c, (.14, .22, .05)); c = g.mix(g.ramp(v, .0, .07, 1, 0), c, (.26, .32, .11)); return g.mix(g.math('MULTIPLY', g.ramp(v, .90, 1.0), g.ramp(g.noise(5, 5), .45, .62)), c, (.20, .12, .04))
    return _leaf('banana_leaf', (.026, .080, .014), (.060, .135, .024), (.12, .19, .08), .48, .52, vein)
@mat
def plume_white(): return plain('crane_white', .72, .71, .67, .75)
@mat
def moss_dark():
    """苍苔 over trodden earth: patchy, never a lawn."""
    g = G('moss_dark'); a = g.hsv(g.tex('forrest_ground_01', 'diff', .45, True), s=.75, v=.75); c = g.mix(g.noise(11, 8, .7), (.014, .026, .008), (.050, .070, .018)); c = g.mix(g.ramp(g.noise(.8, 8, .7), .44, .60), c, a); h = g.math('ADD', g.noise(50, 6, .75), g.math('MULTIPLY', g.noise(5, 5), 1.5)); g.bsdf(c, .93, g.bump(h, .035, 1)); return g.m
@mat
def xinghua(): return _leaf('xinghua', (.86, .54, .52), (.66, .10, .11), (.84, .55, .54), .40, .6)
@mat
def rubble():
    """虎皮石: irregular ochre, brown and grey stones in raised lime joints."""
    g = G('rubble'); w = g.n('ShaderNodeVectorMath', operation='ADD'); nz = g.n('ShaderNodeTexNoise'); g.set(nz.inputs['Vector'], g.scale(g.co, 2.5)); g.set(w.inputs[0], g.scale(g.co, 4.2)); g.set(w.inputs[1], g.scale(nz.outputs[1], .5)); a = g.n('ShaderNodeTexVoronoi'); e = g.n('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
    for v in (a, e): g.set(v.inputs['Vector'], w.outputs[0]); v.inputs['Scale'].default_value = 1
    r = g.xyz(a.outputs['Color']); c = g.mix(g.ramp(r[0], .2, .8), (.22, .155, .088), (.165, .155, .135)); c = g.mix(g.ramp(r[1], .55, .75), c, (.17, .095, .055)); c = g.mix(g.ramp(r[2], .7, .9), c, (.27, .235, .17)); c = g.mix(.7, c, g.hsv(g.tex('rock_face_03', 'diff', .9, True), s=.5, v=1.7), 'OVERLAY'); j = g.ramp(e.outputs[0], .02, .06, 1, 0); c = g.mix(j, c, (.19, .18, .15)); c = g.mix(g.ramp(g.noise(1.6, 8, .7), .56, .72, 0, .6), c, (.055, .062, .028))
    h = g.math('ADD', g.math('MULTIPLY', g.ramp(e.outputs[0], .03, .22), 1.3), g.math('MULTIPLY', g.tex('rock_face_03', 'disp', .9), .5)); g.bsdf(c, .82, g.bump(h, .035, 1)); return g.m
@mat
def mud():
    """黄泥墙: rammed clay with chopped straw, cracks and rain wash."""
    g = G('mud'); c = g.mix(g.noise(1.3, 8, .65), (.30, .200, .098), (.43, .310, .168)); f = g.noise(1, 3, .5, g.scale(g.co, (60, 60, 14))); c = g.mix(g.ramp(f, .64, .70, 0, .55), c, (.55, .43, .24)); c = g.mix(g.math('MULTIPLY', g.ramp(g.noise(1, 7, .65, g.scale(g.co, (4, 4, .3))), .5, .74), .6), c, (.17, .115, .062))
    v = g.n('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); g.set(v.inputs['Vector'], g.co); v.inputs['Scale'].default_value = 3.2; k = g.math('MULTIPLY', g.ramp(v.outputs[0], .0, .016, 1, 0), g.ramp(g.noise(1.1, 4), .5, .62)); c = g.mix(g.math('MULTIPLY', k, .75), c, (.08, .055, .032)); z = g.xyz(g.pos())[2]; h = g.math('SUBTRACT', g.math('ADD', g.math('MULTIPLY', g.noise(5, 9, .7), 1.6), g.math('MULTIPLY', g.noise(45, 5), .4)), k); g.bsdf(c, .95, g.bump(h, .035, 1)); return g.m
@mat
def thatch(): g = G('thatch'); c = g.mix(g.attr('tint'), (.13, .098, .058), (.40, .30, .155)); c = g.mix(g.ramp(g.noise(.9, 7, .7), .46, .70, 0, .75), c, (.115, .105, .082)); c = g.mix(g.ramp(g.noise(2.1, 6, .7), .60, .72, 0, .6), c, (.05, .065, .02)); g.bsdf(c, .85); return g.m
@mat
def soil(): g = G('soil'); a = g.hsv(g.tex('forrest_ground_01', 'diff', .5, True), s=.8, v=.55); c = g.mix(g.noise(3, 8, .7), (.062, .040, .024), (.150, .102, .062)); c = g.mix(.3, c, a); h = g.math('ADD', g.noise(14, 9, .75), g.math('MULTIPLY', g.noise(45, 6), .4)); g.bsdf(c, .95, g.bump(h, .06, 1)); return g.m
@mat
def cabbage(): return _leaf('cabbage', (.055, .125, .030), (.150, .235, .070), (.20, .27, .12), .35, .42)
@mat
def rape_flower(): return _leaf('rape_flower', (.72, .50, .015), (.85, .66, .04), (.7, .55, .05), .4, .55)
@mat
def ivy(): return _leaf('ivy', (.020, .055, .012), (.070, .125, .026), (.10, .14, .06), .30, .40)
@mat
def sedge(): return _leaf('sedge_grass', (.016, .042, .012), (.050, .092, .026), (.06, .09, .035), .22, .42)
@mat
def dujuan(): return _leaf('dujuan_haitang', (.78, .16, .22), (.60, .035, .075), (.75, .22, .26), .40, .5)
@mat
def mudan(): return _leaf('mudan_haitang', (.84, .50, .56), (.74, .20, .32), (.84, .55, .60), .40, .5)
@mat
def paper(): g = G('paper'); c = g.mix(g.noise(3, 6), (.60, .53, .40), (.72, .66, .53)); g.bsdf(c, .9); return g.m
@mat
def cloth(): g = G('cloth'); c = g.mix(g.noise(2, 6), (.030, .060, .105), (.050, .095, .155)); g.bsdf(c, .85, g.bump(g.noise(60, 3), .002, .5)); return g.m

def pale(m, moss=.8, white=.6):
    """白石苔斑 variant of a scanned rock material: bleached, with moss where it faces up."""
    n = m.name; m = m.copy(); m.name = '%s.%03d' % (n, moss * 100); g = object.__new__(G); g.m, g.t = m, m.node_tree; p = next(n for n in g.t.nodes if n.type == 'BSDF_PRINCIPLED'); s = p.inputs['Base Color']; c = s.links[0].from_socket if s.links else tuple(s.default_value)[:3]
    co = g.pos(); d = g.hsv(c, s=.35, v=1.6); d = g.mix(white * .5, d, (.36, .355, .32)); d = g.mix(g.math('MULTIPLY', g.ramp(g.noise(1, 7, .65, g.scale(co, (2.6, 2.6, .28))), .48, .68), .6), d, (.10, .10, .082)); d = g.mix(g.ramp(g.noise(.9, 8, .7, co), .5, .72, 0, .6), d, (.17, .165, .14)); d = g.mix(g.ramp(g.ao(.8), .2, .85, .75, 0), d, (.055, .055, .042)); k = g.math('MULTIPLY', g.ramp(g.up(), .0, .6), g.ramp(g.noise(.8, 8, .7, co), .38, .54)); d = g.mix(g.math('MULTIPLY', k, moss), d, g.mix(g.noise(12, 5, co=co), (.028, .048, .010), (.085, .115, .028))); g.t.links.new(d, s); return m
@mat
def taihu():
    """湖石: weathered grey limestone, tint 1 on ridges and 0 in hollows. Dark hollows and creases that run down the stone, pits, moss only where water stands."""
    g = G('taihu'); t = g.attr('tint'); co = g.pos(); d = g.hsv(g.tex('rock_face_03', 'diff', .30, True), s=.25, v=1.4); c = g.mix(.5, (.262, .264, .252), d, 'OVERLAY'); c = g.mix(g.ramp(g.noise(.55, 7, .65, co), .40, .66), c, g.hsv(c, s=.8, v=1.22)); c = g.mix(g.ramp(g.noise(.9, 3, .5, co), .42, .60, 0, .5), c, (.185, .182, .165)); c = g.mix(g.ramp(t, .28, .52, .95, 0), c, (.050, .050, .044)); c = g.mix(g.ramp(t, .55, .85, 0, .55), c, (.345, .342, .322))
    c = g.mix(g.math('MULTIPLY', g.ramp(g.noise(1, 7, .65, g.scale(co, (2.8, 2.8, .30))), .48, .70), .6), c, (.085, .084, .072)); c = g.mix(g.math('MULTIPLY', g.math('MULTIPLY', g.ramp(g.up(), .35, .85), g.ramp(g.noise(.7, 8, .7, co), .50, .64)), .75), c, g.mix(g.noise(9, 5, co=co), (.035, .055, .014), (.085, .115, .030)))
    c = g.mix(g.ramp(g.ao(.6), .15, .8, .75, 0), c, (.028, .028, .024)); on = g.attr('patch') if WEB else 1.; f = lambda s, w, a: g.ramp(g.math('ABSOLUTE', g.math('SUBTRACT', g.noise(1, 4, .5, g.scale(co, (s, s, s * .42)), .5), .5)), 0, w, a, 0)   # on the web the fine work is in the detail map alone
    v = g.n('ShaderNodeTexVoronoi', feature='SMOOTH_F1'); g.set(v.inputs['Vector'], g.scale(co, (6.5, 6.5, 4.5))); v.inputs['Scale'].default_value = 1; v.inputs['Smoothness'].default_value = .35; pit = g.ramp(v.outputs['Distance'], .10, .34, 1, 0); k = g.math('MAXIMUM', g.math('MAXIMUM', f(1.9, .055, 1.), f(4.6, .05, .5)), g.math('MULTIPLY', pit, .75)); c = g.mix(g.math('MULTIPLY', k, g.math('MULTIPLY', on, .56)), c, (.055, .054, .046))
    h = g.math('ADD', g.math('ADD', g.math('MULTIPLY', g.noise(9, 8, .72, co), .7), g.tex('rock_face_03', 'disp', .30)), g.math('MULTIPLY', k, -1.15)); g.bsdf(c, .88, g.bump(h, .06, 1.)); return g.m
@mat
def snow():
    g = G('snow'); co = g.pos(); p = g.bsdf(g.mix(g.noise(.7, 5, co=co), (.74, .78, .84), (.86, .88, .90)), .6, g.bump(g.math('ADD', g.noise(7, 7, .6, co), g.math('MULTIPLY', g.noise(70, 4, .6, co), .12)), .03, .6)); p.inputs['Subsurface Weight'].default_value = .25; p.inputs['Subsurface Radius'].default_value = (.03, .04, .05); return g.m
@mat
def hongmei(): return _leaf('hongmei', (.62, .035, .060), (.36, .008, .022), (.55, .06, .09), .35, .5)
@mat
def needle(): return _leaf('needle', (.018, .050, .018), (.045, .085, .030), (.05, .08, .04), .15, .5)
@mat
def berry(): g = G('berry'); g.bsdf((.50, .022, .014), .25); return g.m
@mat
def bronze(): g = G('bronze'); c = g.mix(g.ramp(g.noise(4, 7, .7), .42, .65), (.13, .085, .035), (.05, .10, .075)); g.bsdf(c, .42, g.bump(g.noise(25, 5), .004, .5), Metallic=.7); return g.m
@mat
def glow(r=1.0, gr=.50, b=.16, s=6.0): g = G('glow' if (r, gr, b, s) in ((1., .42, .13, 7.), (1., .5, .16, 6.)) else 'glow_%g_%g_%g' % (gr * 100, b * 100, s * 10)); e = g.n('ShaderNodeEmission'); g.set(e.inputs[0], (r, gr, b)); e.inputs[1].default_value = s; g.t.links.new(e.outputs[0], g.out.inputs[0]); return g.m

def snow_all(skip=('snow', 'hongmei', 'water', 'glow', 'gauze', 'gold')):
    """Lay snow on every up-facing surface of every material in the scene."""
    for m in bpy.data.materials:
        if not m.use_nodes or any(k in m.name for k in skip): continue
        g = object.__new__(G); g.m, g.t = m, m.node_tree; o = next((n for n in g.t.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not o or not o.inputs[0].links: continue
        g.out = o; src = o.inputs[0].links[0].from_socket; co = g.pos(); f = g.math('MULTIPLY', g.ramp(g.math('ADD', g.up(), g.math('MULTIPLY', g.noise(6, 5, co=co), .35)), .52, .80), g.ramp(g.noise(1.3, 5, co=co), .25, .45, .55, 1)); s = g.n('ShaderNodeBsdfPrincipled'); g.set(s.inputs['Base Color'], (.80, .83, .88)); s.inputs['Roughness'].default_value = .65; x = g.n('ShaderNodeMixShader'); g.set(x.inputs[0], f); g.t.links.new(src, x.inputs[1]); g.t.links.new(s.outputs[0], x.inputs[2]); g.t.links.new(x.outputs[0], o.inputs[0])
@mat
def park():
    """Garden floor seen from the air: grass, trodden earth and moss in broad patches."""
    g = G('park'); co = g.pos(); a = g.hsv(g.tex('forrest_ground_01', 'diff', .30, True), s=.8, v=.8); c = g.mix(g.noise(.35, 8, .7, co), (.030, .050, .012), (.085, .110, .030)); c = g.mix(g.ramp(g.noise(.055, 8, .65, co), .52, .66), c, a); z = g.xyz(co)[2]; c = g.mix(g.ramp(z, .05, .55, .8, 0), c, (.055, .045, .030)); g.bsdf(c, .95, g.bump(g.math('ADD', g.noise(1.5, 9, .75, co), g.math('MULTIPLY', g.noise(9, 6, .7, co), .4)), .25, 1)); return g.m

# ---------- things indoors: one material for many colours, picked by the vertex tint ----------
DYES = dict(paper=(.66, .60, .47), white=(.70, .69, .64), bone=(.58, .50, .36), ink=(.012, .012, .013), crimson=(.30, .016, .018), rose=(.52, .13, .13), wine=(.12, .010, .016), gold=(.60, .36, .075), amber=(.42, .20, .035), yellow=(.72, .46, .05), moss=(.10, .15, .035), onion=(.22, .30, .15), jade=(.13, .24, .18), celadon=(.33, .48, .41), azure=(.22, .32, .37), blue=(.030, .070, .24), navy=(.014, .028, .080), indigo=(.05, .085, .16), violet=(.13, .06, .17), grey=(.21, .21, .20), ash=(.40, .39, .36), brown=(.12, .060, .028), tan=(.33, .22, .12), leaf=(.045, .13, .030), pine=(.018, .060, .030), pink=(.68, .33, .34), rust=(.28, .075, .025), slate=(.09, .11, .12), black=(.018, .015, .014), straw=(.44, .32, .15), silver=(.50, .52, .53), teal=(.030, .16, .17))
DYES = {k: tuple(.90 * (g + (x - g) * .74) for x in c) for k, c in DYES.items() for g in (.21 * c[0] + .72 * c[1] + .07 * c[2],)}  # vegetable dyes, some years old
def tone(k): return (list(DYES).index(k) + .5) / len(DYES)
def _dyed(g):
    r = g.n('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; E = r.color_ramp.elements; C = list(DYES.values())
    while len(E) < len(C): E.new(1)
    for i, c in enumerate(C): E[i].position = i / len(C); E[i].color = (*c, 1)
    t = g.attr('tint'); g.t.links.new(t, r.inputs[0]); k = g.math('ADD', .55, g.math('MULTIPLY', .9, g.math('FRACT', g.math('MULTIPLY', t, float(len(C)))))); return g.hsv(r.outputs[0], v=k)  # where in its band the number lies: paler or deeper yarn
@mat
def dye(): g = G('dye'); c = _dyed(g); c = g.mix(g.noise(3, 5), g.hsv(c, v=.86), g.hsv(c, v=1.12)); g.bsdf(c, .88, g.bump(g.noise(130, 3), .0015, .5)); return g.m
@mat
def glaze(): g = G('glaze'); g.bsdf(_dyed(g), .16); return g.m
@mat
def gesso():
    """瀝粉貼金: gold leaf over raised lacquer; tint is the height, the ground stays dark red."""
    g = G('gesso'); t = g.attr('tint'); c = g.mix(g.ramp(t, .26, .50), (.085, .010, .007), (.50, .29, .070)); c = g.mix(g.ramp(t, .62, .95), c, (.74, .47, .14)); c = g.mix(g.ramp(g.noise(9, 6, .7), .60, .72, 0, .35), c, (.16, .065, .022)); g.bsdf(c, .34, g.bump(g.noise(60, 4), .0015, .4)); return g.m
@mat
def jinzhuan():
    """金磚: fine dark palace floor tile, oiled and worn smooth."""
    g = G('jinzhuan'); t = g.attr('tint'); c = g.mix(t, (.052, .050, .046), (.092, .088, .080)); c = g.mix(g.ramp(g.noise(2.2, 7, .65), .42, .70, 0, .5), c, (.115, .108, .095)); g.bsdf(c, .30, g.bump(g.noise(40, 5), .001, .3)); return g.m
@mat
def inkwash(): g = G('inkwash'); g.bsdf(g.mix(g.attr('tint'), (.62, .56, .43), (.016, .017, .019)), .92); return g.m
@mat
def huajie():
    """花街鋪地: 海棠芝花, outlined in tiles set on edge and filled with pebbles, white inside the flower and slate outside. One flower to half a metre, so that it joins at every metre."""
    g = G('huajie'); x, y, _ = g.xyz(g.co)[:3]; f = lambda v: g.math('SUBTRACT', g.math('FRACT', g.math('DIVIDE', v, .5)), .5); u, v = (g.math('MULTIPLY', f(c), .5) for c in (x, y)); au, av = g.math('ABSOLUTE', u), g.math('ABSOLUTE', v)
    hyp = lambda a, b: g.math('SQRT', g.math('ADD', g.math('MULTIPLY', a, a), g.math('MULTIPLY', b, b))); d = g.math('MINIMUM', hyp(g.math('SUBTRACT', au, .085), v), hyp(u, g.math('SUBTRACT', av, .085))); rim = g.math('ABSOLUTE', g.math('SUBTRACT', d, .098)); box = g.math('SUBTRACT', .25, g.math('MAXIMUM', au, av)); eye = g.math('ABSOLUTE', g.math('SUBTRACT', hyp(u, v), .040))
    line = g.math('MINIMUM', g.math('MINIMUM', rim, box), eye); edge = g.ramp(line, .006, .010, 1, 0); wrap = g.n('ShaderNodeCombineXYZ'); [g.set(wrap.inputs[i], g.math('MULTIPLY', g.math('FRACT', c), 1.)) for i, c in enumerate((x, y))]
    a = g.n('ShaderNodeTexVoronoi'); e = g.n('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); [(g.set(q.inputs['Vector'], wrap.outputs[0]), setattr(q.inputs['Scale'], 'default_value', 42.)) for q in (a, e)]; r = g.xyz(a.outputs['Color'])[0]
    inn = g.ramp(d, .094, .099, 1, 0); core = g.ramp(hyp(u, v), .036, .041, 1, 0); st = g.mix(inn, g.mix(r, (.10, .105, .105), (.21, .21, .20)), g.mix(r, (.31, .30, .26), (.46, .45, .40))); st = g.mix(core, st, g.mix(r, (.20, .115, .085), (.27, .165, .12))); gap = g.ramp(e.outputs['Distance'], .03, .14)
    c = g.mix(gap, (.10, .095, .075), st); c = g.mix(edge, c, (.085, .09, .092)); c = g.mix(g.math('LESS_THAN', g.attr('tint'), .25), c, (.200, .196, .178)); h = g.math('MAXIMUM', edge, g.math('MULTIPLY', gap, .8)); g.bsdf(c, .72, g.bump(h, .010, .9)); return g.m
