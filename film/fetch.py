"""Download CC0 models/textures/HDRIs from Poly Haven into film/assets (not tracked by git).
Usage: python3 film/fetch.py [id ...]   (no ids = everything below; existing files are kept)"""
import json, os, shutil, sys, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'assets')
MODELS = {  # id -> texture resolution
  'island_tree_01': '1k', 'island_tree_02': '1k', 'jacaranda_tree': '1k', 'searsia_lucida': '1k',
  'shrub_02': '1k', 'shrub_03': '1k', 'shrub_04': '1k', 'fern_02': '1k', 'weed_plant_02': '1k',
  'grass_medium_01': '1k', 'grass_medium_02': '1k', 'grass_bermuda_01': '1k', 'moss_01': '1k',
  'namaqualand_boulder_02': '2k', 'namaqualand_boulder_03': '2k', 'namaqualand_boulder_04': '2k',
  'namaqualand_boulder_05': '2k', 'boulder_01': '2k', 'rock_moss_set_01': '2k', 'rock_moss_set_02': '2k',
}
TEXTURES = {'rock_face_03': '2k', 'concrete_floor_worn_001': '2k', 'forrest_ground_01': '2k', 'bark_willow': '2k',
  'grey_roof_tiles_02': '2k', 'wood_peeling_paint_weathered': '2k', 'painted_plaster_wall': '2k',
  'large_grey_tiles': '2k', 'marble_rock_02': '2k', 'brick_wall_08': '2k'}
HDRIS = {'kloofendal_48d_partly_cloudy_puresky': '4k', 'kloppenheim_03_puresky': '4k', 'belfast_sunset_puresky': '4k'}
def req(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch'}), timeout=120)
def api(i): return json.load(req('https://api.polyhaven.com/files/' + i))
def save(url, path):
    if os.path.exists(path): return
    if shutil.disk_usage(OUT).free < 10e9: raise SystemExit('disk below 10 GB, stopped')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with req(url) as r, open(path + '.part', 'wb') as f: shutil.copyfileobj(r, f)
    os.replace(path + '.part', path)
def main():
    os.makedirs(OUT, exist_ok=True); want = set(sys.argv[1:]); ok = lambda i: not want or i in want
    for i, res in MODELS.items():
        if not ok(i): continue
        b = api(i)['blend'][res]['blend']; d = f'{OUT}/models/{i}'
        save(b['url'], f'{d}/{i}.blend')
        for rel, f in b.get('include', {}).items(): save(f['url'], f'{d}/{rel}')
        print('model', i, flush=True)
    for i, res in TEXTURES.items():
        if not ok(i): continue
        a = api(i)
        for key, name in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough'), ('Displacement', 'disp')):
            if key in a: save(a[key][res]['jpg']['url'], f'{OUT}/tex/{i}/{name}.jpg')
        print('tex', i, flush=True)
    for i, res in HDRIS.items():
        if ok(i): save(api(i)['hdri'][res]['hdr']['url'], f'{OUT}/hdri/{i}.hdr'); print('hdri', i, flush=True)
if __name__ == '__main__': main()
