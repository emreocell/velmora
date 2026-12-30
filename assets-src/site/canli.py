"""Bir tanıtım resmini canlı altlığın katmanlarına ayırır: python assets-src/site/canli.py <tarif.json> [denetim klasörü]
Tarif, resmin üstünde piksel olarak çizilmiş çokgenlerdir (canli-altlik.json). Oynayan her parçanın arkası çevresinden alınan boyayla dolar.
Çıktı: public/site/canli/<ad>-arka.avif (parçasız resim), <ad>-ust.avif (parçalar) ve src/site/canli.json (yerleri)."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
spec = json.loads(Path(sys.argv[1]).read_text('utf8')); look = Path(sys.argv[2]) if len(sys.argv) > 2 else None
SS = 4  # maske çiziminde kenar yumuşatma
paint = np.asarray(Image.open(spec['kaynak']).convert('RGB'), np.float32); H, W = paint.shape[:2]; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def poly(points, grow=0.0, soft=0.0):
    """Çokgenin 0-1 maskesi; `grow` piksel genişler, `soft` kenarı eritir."""
    m = Image.new('L', (W * SS, H * SS)); d = ImageDraw.Draw(m); p = [((x + .5) * SS, (y + .5) * SS) for x, y in points]; d.polygon(p, fill=255)
    if grow > 0: d.line([*p, p[0]], fill=255, width=round(grow * 2 * SS), joint='curve')
    m = m.resize((W, H), Image.BOX); return np.asarray(m.filter(ImageFilter.GaussianBlur(soft)) if soft else m, np.float32) / 255
def img8(a): return Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8))
def rect(b): m = np.zeros((H, W), np.float32); m[b[1]:b[3], b[0]:b[2]] = 1; return m
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def spread(img, known):
    """Bilinmeyen yerleri çevreden yumuşakça doldurur: küçülterek toplar, büyüterek yayar."""
    k = known.astype(np.float32)[..., None]; pyramid = [(img * k, k)]
    half = lambda v: (v[::2, ::2] + v[1::2, ::2] + v[::2, 1::2] + v[1::2, 1::2]) / 4
    while min(pyramid[-1][0].shape[:2]) > 2: pyramid.append(tuple(half(np.pad(v, ((0, v.shape[0] % 2), (0, v.shape[1] % 2), (0, 0)), mode='edge')) for v in pyramid[-1]))
    full = pyramid[-1][0] / np.maximum(pyramid[-1][1], 1e-6)
    for a, w in reversed(pyramid[:-1]):
        h, n = a.shape[:2]; up = np.stack([np.asarray(Image.fromarray(full[..., c]).resize((full.shape[1] * 2, full.shape[0] * 2), Image.BILINEAR))[:h, :n] for c in range(3)], -1); part = np.minimum(w, 1); full = a + up * (1 - part)
    return full
def fill(img, hole, moves, ban, soft=14):
    """Deliği aynı resmin kaydırılmış parçalarıyla kapatır: öndeki kaynak bittiği yerde sıradakine erir, ton deliğin kenarına uyar. Kaynak: dx, dy[, en küçük x]."""
    bad = hole > .004; ban = bad | (ban > .004); src, left = np.zeros_like(img), np.ones((H, W), np.float32)
    for dx, dy, *edge in moves:
        sx, sy = xx.astype(int) + dx, yy.astype(int) + dy; inside = (sx >= 0) & (sx < W) & (sy >= 0) & (sy < H); sx, sy = np.clip(sx, 0, W - 1), np.clip(sy, 0, H - 1); ok = inside & ~ban[sy, sx] & (xx >= (edge or [0])[0])
        core = np.asarray(img8(ok * 255).filter(ImageFilter.MinFilter(soft // 2 * 2 + 1)).filter(ImageFilter.BoxBlur(soft / 2)), np.float32) / 255 * ok; src += (img[sy, sx] * (core * left)[..., None]); left = left * (1 - core)
    src = src + spread(img, ~ban) * left[..., None]; return np.where(bad[..., None], np.clip(src + spread(img - src, ~bad), 0, 255), img)
def lift(front, back, alpha):
    """Yarı saydam kenardan arkanın rengini ayıklar."""
    a = np.maximum(alpha, .04)[..., None]; c = np.clip((front - back * (1 - a)) / a, 0, 255); return np.where(alpha[..., None] > .04, c, front)

# Çokgenler. Buğdayın önünde duran sap parçaları kişinin ve atın eteğinden ayıklanır.
gold, lum = paint[..., 0] - paint[..., 2], paint.mean(2); blade = step(85, 120, gold) * step(150, 185, lum); wheat = blade * step(655, 672, yy)
solid = poly(spec['sabit'], .6, .8) * (1 - wheat); waves = {k: poly(d['alan'], .5, 1) for k, d in spec['dalgalar'].items()}; stems = {k: poly(d['alan'], 2, 3.5 if k.startswith('basak') else 1.6) for k, d in spec['sapli'].items()}
sails = np.max([poly(p, .4, .5) for p in spec['degirmen']['kanatlar']], 0); boxes = {k: rect(b) for k, b in spec['ucanlar'].items()}; loose = np.max([*boxes.values(), *(rect(b) for b in spec['sil'])], 0)
ring = spec['halka']; rx, ry = ring['yaricap']; far = np.abs(np.hypot((xx - ring['merkez'][0]) / rx, (yy - ring['merkez'][1]) / ry) - 1) * min(rx, ry); halo = step(ring['kalinlik'], ring['kalinlik'] * .6, far)

# Arka: parçalar tek tek kalkar; göktekiler çevreden, ötekiler kaydırılmış boyadan dolar
hole = lambda items, g: np.max([poly(d['alan'], g, 1) for d in items.values()], 0)
crowd = np.maximum(poly(spec['sabit'], 5, 1), hole(spec['dalgalar'], 6)); plants = hole(spec['sapli'], 9); mill = rect([455, 545, 580, 622])
base = np.where((np.maximum(halo, loose) > 0)[..., None], spread(paint, (halo <= 0) & (loose <= 0)), paint); rng = np.random.default_rng(7); grain = lambda m: (rng.normal(0, 1.6, (H, W))[..., None] * m[..., None]).astype(np.float32)
base = base + grain(np.maximum(halo, loose)); wings = [poly(p, 2, 0) for p in spec['degirmen']['kanatlar']]; tower = rect(spec['degirmen']['kule']); free = np.max(wings, 0)
base = fill(base, free, [[-70, 0], [55, 0], [-95, 0]], tower); cut = np.max(wings, 0)
for wall in (poly(p) for p in spec['degirmen']['govde']): own = (wall * (cut > .01))[..., None]; base = base * (1 - own) + np.median(paint[(wall > .9) & (cut < .01)], 0) * own
base = fill(base, crowd, spec['kaydir']['arka'], np.maximum(plants, mill)); base = fill(base, plants * (yy > spec['ufuk']), spec['kaydir']['bugday'], np.max([rect(b) for b in spec['alinmaz']], 0))

tone = np.array(ring['boya'], np.float32) - base; glow = np.clip((np.sum((paint - base) * tone, -1)) / np.maximum(np.sum(tone * tone, -1), 1), 0, 1) * halo; glow = np.where(glow < .02, 0, glow); parts = {'halka': (lift(paint, base, glow), glow)}
# Yele ve kuyruk: altın buğday tutamların arasında kalır; ovanın ve göğün önündeki ince tutamlar arkadan farkıyla ayrılır
apart = np.sqrt(np.sum((paint - base) ** 2, -1)); thin = step(7, 26, np.asarray(Image.fromarray(np.clip(apart, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)), np.float32))
mane = waves['yele'] * np.maximum(thin * (1 - step(80, 118, gold)), step(985, 1015, xx) * step(500, 512, yy)); tail = waves['kuyruk'] * (1 - step(78, 118, gold)) * step(702, 682, yy); cloak = waves['pelerin'] * (1 - wheat)
mane = mane * (1 - step(585, 592, yy) * np.maximum(step(-34, -48, gold), step(48, 66, gold)))  # dağın mavisi ve buğdayın sarısı tüy değildir
parts['yele'] = (lift(paint, base, mane), mane)
under = np.maximum(poly(spec['dalgalar']['kuyruk']['alan'], 2.5), poly(spec['dalgalar']['pelerin']['alan'], 2.5)); parts['sabit'] = (np.where((under > .01)[..., None], spread(paint, (solid > .95) & (under < .01)), paint), solid)
parts['kuyruk'] = (lift(paint, base, tail), tail); parts['pelerin'] = (paint, cloak); parts['kanat'] = (paint, sails)
petal = np.maximum(step(.74, .62, paint[..., 1] / np.maximum(paint[..., 0], 1)), step(100, 72, gold)); petal = np.asarray(img8(petal * 255).filter(ImageFilter.GaussianBlur(1.1)), np.float32) / 255
def stalk(line, wide=2.6):
    m = Image.new('L', (W * SS, H * SS)); ImageDraw.Draw(m).line([((x + .5) * SS, (y + .5) * SS) for x, y in line], fill=255, width=round(wide * SS), joint='curve'); a = np.asarray(m.resize((W, H), Image.BOX).filter(ImageFilter.GaussianBlur(.7)), np.float32) / 255; return a * step(line[-1][1], line[-2][1], yy)
for k, a in stems.items(): parts[k] = (paint, a if k.startswith('basak') else np.maximum(a * step(.18, .6, petal), stalk(spec['sapli'][k]['sap'])))
for k, m in boxes.items(): a = m * (step(26, 70, gold - (base[..., 0] - base[..., 2])) if k.startswith('kabuk') else step(10, 46, base.mean(2) - lum)); parts[k] = (lift(paint, base, a), a)

def crop(a, pad=3): ys, xs = np.where(a > .01); return [max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad), min(W, int(xs.max()) + pad + 1), min(H, int(ys.max()) + pad + 1)]
place = {k: crop(a) for k, (_, a) in parts.items()}; at, x, y, row, GAP = {}, 0, 0, 0, 4  # parçalar arasında boşluk
for k in sorted(place, key=lambda k: place[k][1] - place[k][3]):
    w, h = place[k][2] - place[k][0], place[k][3] - place[k][1]
    if x + w > W: x, y, row = 0, y + row + GAP, 0
    at[k] = [x, y]; x += w + GAP; row = max(row, h)
sheet = np.zeros((y + row, W, 4), np.float32)
for k, (c, a) in parts.items(): x0, y0, x1, y1 = place[k]; px, py = at[k]; sheet[py:py + y1 - y0, px:px + x1 - x0] = np.dstack([c, a * 255])[y0:y1, x0:x1]
known = sheet[..., 3] > 6; tint = np.zeros_like(sheet[..., :3]); tint[:] = spread(sheet[..., :3], known); sheet[..., :3] = np.where(known[..., None], sheet[..., :3], tint)

out = ROOT / 'public/site/canli'; out.mkdir(parents=True, exist_ok=True); name = spec['ad']
for end, a in (('arka', base), ('ust', sheet)): file = out / f'{name}-{end}.avif'; img8(a).save(file, quality=90, speed=3); print(end, a.shape, file.stat().st_size // 1024, 'KB')
waving = {k: {n: v for n, v in d.items() if n != 'alan'} for k, d in spec['dalgalar'].items()}; rooted = {k: {n: v for n, v in d.items() if n not in ('alan', 'sap')} for k, d in spec['sapli'].items()}
data = {'boy': [W, H], 'yaprak': [W, sheet.shape[0]], 'ufuk': spec['ufuk'], 'parca': {k: [*place[k], *at[k]] for k in parts}, 'dalgalar': waving, 'sapli': rooted, 'tutamlar': spec['tutamlar'], 'gobek': spec['degirmen']['gobek']}
(ROOT / 'src/site/canli.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', 'utf8')
if look: look.mkdir(parents=True, exist_ok=True); img8(base).save(look / 'arka.png'); a = sheet[..., 3:] / 255; img8(sheet[..., :3] * a + np.array([255, 0, 255]) * (1 - a)).save(look / 'ust.png')
