"""
Download the CC0 3D models the bake uses from Poly Haven (https://polyhaven.com, all CC0) into
blender/assets/models/<id>/ as 1k glTF (not committed; this script fetches them again).

    python3 blender/fetch_assets.py

Re-running skips files that are already there. Each model replaces the site's `ph_<id>` stand-in
when the room is baked (polyhaven_models.py); the stand-ins live in site/src/room/props3.tsx.
"""
import json, os, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, 'assets')
UA = {'User-Agent': 'kwarto-bake/1.0'}

# Kept sparse on purpose: a plant in each empty corner, a nightstand by the bed, a real projector.
MODELS = [
    'potted_plant_02',            # leafy plant in a clay pot, the back-left corner
    'pachira_aquatica_01',        # money tree, the game corner (front right)
    'potted_plant_04',            # small succulent, on the record cabinet
    'painted_wooden_nightstand',  # by the bed's head
    'alarm_clock_01',             # on the nightstand
    'filmstrip_projector_8mm',    # on the record cabinet
]


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def main():
    os.makedirs(DIR, exist_ok=True)
    meta = {}
    total = 0
    for mid in MODELS:
        info = json.loads(get(f'https://api.polyhaven.com/info/{mid}'))
        meta[mid] = {'name': info['name'], 'url': f'https://polyhaven.com/a/{mid}', 'license': 'CC0', 'type': 'model'}
        g = json.loads(get(f'https://api.polyhaven.com/files/{mid}'))['gltf']['1k']['gltf']
        mdir = os.path.join(DIR, 'models', mid)
        size = 0
        for rel, url in [(os.path.basename(g['url']), g['url'])] + [(k, v['url']) for k, v in g.get('include', {}).items()]:
            path = os.path.join(mdir, rel)
            if os.path.exists(path):
                size += os.path.getsize(path)
                continue
            os.makedirs(os.path.dirname(path), exist_ok=True)
            data = get(url)
            with open(path, 'wb') as f:
                f.write(data)
            size += len(data)
        total += size
        print(f'{mid}: {size / 1e6:.1f} MB')
    with open(os.path.join(DIR, 'assets.json'), 'w') as f:
        json.dump(meta, f, indent=2)
    print(f'done: {total / 1e6:.1f} MB in {DIR}')


if __name__ == '__main__':
    main()
