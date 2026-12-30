"""Çizimleri sayfanın resimlerine çevirir: python assets-src/site/cizim.py <anime/cikti klasörü> <bölge görüntüleri klasörü> [ad ...].
Hiçbiri büyütülmez. Silahlar kendi sınırına kırpılır, ölçüleri src/site/silah.json'a yazılır."""
import json, sys
from pathlib import Path
from PIL import Image, ImageOps

ART, LAND, ONLY = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:]
SITE = Path('public/site')
WIDE, SMALL, QUALITY = 1672, 960, 62
ARM_HIGH, SOLID, AIR = 1150, 40, 10  # silahın boyu; görünür sayılan saydamlık; kenar payı
FACES = {'nobetci': (0.42, 0.0, 0.92), 'turna': (0.36, 0.14, 0.86), 'kok': (0.44, 0.04, 0.88), 'geyik': (0.26, 0.04, 0.76), 'ejder': (0.38, 0.0, 0.86)}  # sol, üst, sağ
FACE = (360, 225)
SHIFT = {'boss-turna': 0.1}  # sahne sağa kayar, soldaki gök aynasıyla uzar (klip.mjs filmi de böyle kaydırır)

def save(im, name, quality=QUALITY):
    if ONLY and not any(o in name for o in ONLY):
        return
    out = SITE / f'{name}.avif'
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, quality=quality, speed=2)
    print(out, im.size, out.stat().st_size // 1024, 'KB')

def fit(im, wide):
    return im if im.width <= wide else im.resize((wide, round(im.height * wide / im.width)), Image.LANCZOS)

for name in ['at-1', 'at-2', 'at-3', 'kapanis', 'duello-hava', *(f'oyun-{n}' for n in ('savas', 'ucus', 'at', 'buyu')), *(f'boss-{n}' for n in FACES)]:
    im = Image.open(ART / f'{name}.png').convert('RGB')
    if name in SHIFT:
        side = round(im.width * SHIFT[name])
        moved = Image.new('RGB', im.size)
        moved.paste(ImageOps.mirror(im.crop((0, 0, side, im.height))), (0, 0))
        moved.paste(im, (side, 0))
        im = moved
    save(fit(im, WIDE), f'anime/{name}')
    save(fit(im, SMALL), f'anime/{name}-kucuk')
for name, (left, top, right) in FACES.items():
    im = Image.open(ART / f'boss-{name}.png').convert('RGB')
    wide = (right - left) * im.width
    save(im.crop((round(left * im.width), round(top * im.height), round(right * im.width), round(top * im.height + wide * FACE[1] / FACE[0]))).resize(FACE, Image.LANCZOS), f'anime/boss-{name}-yuz')
for name in ('altinova', 'ruzgar', 'kok', 'ayaz', 'ayna', 'kul'):
    im = Image.open(LAND / f'{name}.png').convert('RGB')
    save(fit(im, 1920), f'dunya/{name}', 56)
    save(fit(im, SMALL), f'dunya/{name}-kucuk', 56)
sizes = {}
for file in sorted((ART / 'silah').glob('*.png')):
    im = Image.open(file).convert('RGBA')
    left, top, right, low = im.getchannel('A').point(lambda v: 255 * (v > SOLID)).getbbox()
    im = im.crop((max(0, left - AIR), max(0, top - AIR), min(im.width, right + AIR), min(im.height, low + AIR)))
    im = im.resize((round(im.width * ARM_HIGH / im.height), ARM_HIGH), Image.LANCZOS)
    save(im, f'silah/{file.stem}')
    sizes[file.stem] = round(im.width / im.height, 4)
Path('src/site/silah.json').write_text(json.dumps(sizes, indent=1) + '\n', encoding='utf-8')
