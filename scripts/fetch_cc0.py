"""Download CC0 PBR textures and HDRIs from Poly Haven (polyhaven.com, CC0) into web/public.

Usage:
  python3 scripts/fetch_cc0.py                 # fetch everything listed below (idempotent)
  python3 scripts/fetch_cc0.py arch/ nature/bark_willow kloofendal_overcast_puresky
                                               # fetch only these keys / key prefixes
assets/CC0_SOURCES.md is always regenerated from the full TEX / HDRI tables.

TEX keys are either 'id' (-> web/public/tex/id/) or 'group/id' (-> web/public/tex/group/id/; the
Poly Haven API id is the part after the '/'). Values are 'role' or ('role', res) where res is the
diffuse/normal resolution ('1k' | '2k', default '2k'); orm.jpg (R=AO, G=roughness) is packed at
<= 1024 px. HDRI values are 'role' or ('role', res) with res '1k' | '2k' (default '2k').
"""
import json, os, sys, urllib.request
opener = urllib.request.build_opener(); opener.addheaders = [('User-Agent', 'Mozilla/5.0 (asset-fetch)')]; urllib.request.install_opener(opener)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = {  # key -> role | (role, res)
  'painted_plaster_wall': '粉墙 white plaster wall',
  'brick_wall_08': '青砖 grey brick',
  'large_grey_tiles': '方砖 courtyard paving',
  'multicolored_pebble_floor': '石子甬路 pebble path',
  'forest_ground_06': '园地 soil',
  'forest_leaves_02': '苔藓落叶 moss/leaf litter',
  'marble_rock_02': '太湖石/山石 rock',
  'concrete_floor_worn_001': '汉白玉/石作 worn stone',
  # B · 建筑材质（arch-materials）
  'arch/grey_roof_tiles_02': ('屋面微观反照率/粗糙度叠加 roof tile micro detail (world-space overlay on procedural 筒瓦)', '1k'),
  'arch/wood_peeling_paint_weathered': ('油饰剥落木：柱/枋木纹法线与粗糙度 peeling paint over timber', '1k'),
  'arch/stone_wall': ('虎皮石墙裙 乱石砌 rubble masonry dado', '2k'),
  'arch/worn_mossy_plasterwall': ('旧粉墙水渍/返潮 worn plaster stains', '1k'),
  # C · 植物（flora-ground）
  'nature/bark_willow': ('柳树皮 willow bark', '1k'),
  'nature/bark_brown_02': ('其余乔木树皮 tree bark', '1k'),
  'nature/brown_mud_leaves_01': ('树下落叶泥土 leaf litter under canopies', '2k'),
  'nature/leafy_grass': ('园内草地地被 turf', '1k'),
  # D · 场地（rocks-water-site）
  'site/rock_face_03': ('太湖石/山石 扫描岩面 rock face', '2k'),
  'site/lichen_rock': ('石面地衣斑 lichen rock', '1k'),
  'site/mossy_rock': ('石顶/北面苔藓 mossy rock', '1k'),
  # R10 · 水体/驳岸/地表（water-shore-ground）
  'site/rock_boulder_dry': ('驳岸平卧块石/叠石 dry boulder', '1k'),
  'nature/forrest_ground_01': ('树冠下裸土落叶 forest floor', '1k'),
}
MAPS = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough', 'AO': 'ao'}  # rough+ao are packed into orm.jpg by pack_orm() below
HDRI = {  # id -> (role, res)   (A · 天空 light-sky-post)。输出 <id>_<res>.hdr（PMREM 光照）+ <id>_sky.jpg（tonemapped 上半幅缩到 4096x1024 q84，可见天空）
  'kloofendal_48d_partly_cloudy_puresky': ('昼 partly cloudy sky', '1k'),
  'belfast_sunset_puresky': ('暮 sunset sky', '1k'),
  'kloofendal_overcast_puresky': ('雨/雪 overcast sky', '1k'),
  'qwantani_night_puresky': ('月夜/元宵 night sky', '1k'),
  'kloofendal_misty_morning_puresky': ('昼 薄云遮日 misty overcast morning sky', '1k'),
}
def split(v, dflt='2k'): return (v, dflt) if isinstance(v, str) else (v[0], v[1])
def api_id(key): return key.split('/')[-1]
want = sys.argv[1:]
def wanted(key): return not want or any(key == w or (w.endswith('/') and key.startswith(w)) for w in want)
def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0: return
    print('GET', url); urllib.request.urlretrieve(url, path)
def files(i): return json.load(urllib.request.urlopen(f'https://api.polyhaven.com/files/{i}'))
src = ['# CC0 素材来源', '', '全部来自 Poly Haven（https://polyhaven.com），CC0 公有领域许可，可自由使用。', '']
for key, v in TEX.items():
    role, res = split(v)
    src.append(f'- `web/public/tex/{key}/` — {role} — https://polyhaven.com/a/{api_id(key)}')
    if not wanted(key): continue
    d = f'{ROOT}/web/public/tex/{key}'
    if os.path.exists(f'{d}/orm.jpg'): continue
    f = files(api_id(key)); os.makedirs(d, exist_ok=True)
    for k, short in MAPS.items():
        if k not in f: continue
        get(f[k][res if short in ('diff', 'nor') else '1k' if '1k' in f[k] else res]['jpg']['url'], f'{d}/{short}.jpg')
for i, v in HDRI.items():
    role, res = split(v)
    src.append(f'- `web/public/hdri/{i}_{res}.hdr` + `{i}_sky.jpg` — {role} — https://polyhaven.com/a/{i}')
    if not wanted(i): continue
    os.makedirs(f'{ROOT}/web/public/hdri', exist_ok=True)
    f = files(i); get(f['hdri'][res]['hdr']['url'], f'{ROOT}/web/public/hdri/{i}_{res}.hdr')
    sky = f'{ROOT}/web/public/hdri/{i}_sky.jpg'
    if not os.path.exists(sky) and 'tonemapped' in f:
        from PIL import Image
        tmp = sky + '.full.jpg'; get(f['tonemapped']['url'], tmp)
        im = Image.open(tmp).convert('RGB'); im = im.crop((0, 0, im.size[0], im.size[1] // 2)).resize((4096, 1024), Image.LANCZOS)
        im.save(sky, quality=84); os.remove(tmp)
def pack_orm():
    from PIL import Image
    for key in TEX:
        d = f'{ROOT}/web/public/tex/{key}'
        if not os.path.exists(f'{d}/ao.jpg'): continue
        ao = Image.open(f'{d}/ao.jpg').convert('L'); n = min(1024, ao.size[0]); ao = ao.resize((n, n))
        r = Image.open(f'{d}/rough.jpg').convert('L').resize((n, n))
        Image.merge('RGB', (ao, r, Image.new('L', (n, n), 0))).save(f'{d}/orm.jpg', quality=85)
        for k in ['diff', 'nor']: Image.open(f'{d}/{k}.jpg').save(f'{d}/{k}.jpg', quality=82)  # first fetch only
        os.remove(f'{d}/ao.jpg'); os.remove(f'{d}/rough.jpg')
pack_orm()
src.append('')
src.append('每套贴图打包为 diff.jpg（sRGB 反照率）、nor.jpg（OpenGL 法线）、orm.jpg（R=AO，G=粗糙度）。`group/id` 形式的目录（arch/、nature/、site/）对应 Poly Haven 上的 id。HDRI 为 1k .hdr 等距柱状全景（光照）+ tonemapped jpg 上半幅（可见天空）。')
open(f'{ROOT}/assets/CC0_SOURCES.md', 'w').write('\n'.join(src) + '\n')
