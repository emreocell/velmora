"""Resim işleri: taş ve yaprakları kenarlarına oturtur, atlası dizer. Çıktı: shots/ev/iz.json, atlas.png, atlas.webp"""
import heapq
import json
import sys
from pathlib import Path

import cv2
import numpy as np

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path[:0] = [str(HERE), str(ROOT / 'assets-src/evler')]
import bitki  # noqa: E402
import iz  # noqa: E402
from atlas import *  # noqa: E402,F403

OUT = ROOT / 'shots/ev'
OUT.mkdir(parents=True, exist_ok=True)
REF = ROOT / 'docs/ref/model'
target = cv2.imread(str(REF / 'ev-hedef.png'))
H, W = target.shape[:2]
hsv = cv2.cvtColor(target.astype(np.float32) / 255, cv2.COLOR_BGR2HSV)
hue, sat, val = cv2.split(hsv)
smooth = cv2.bilateralFilter(target, 7, 40, 5).astype(np.float32)
lab = cv2.cvtColor(smooth / 255, cv2.COLOR_BGR2LAB)
edge = sum(np.hypot(cv2.Sobel(c, cv2.CV_32F, 1, 0), cv2.Sobel(c, cv2.CV_32F, 0, 1)) for c in cv2.split(lab)) / 60
dark = np.clip(0.5 - val, 0, 0.5) * 6

background = (sat < 0.05) & (val > 0.7)
count, label, stats, _ = cv2.connectedComponentsWithStats(background.astype(np.uint8))
big = np.isin(label, [i for i in range(1, count) if stats[i, 4] > 400])
house = ~cv2.morphologyEx(big.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)).astype(bool)
cv2.imwrite(str(OUT / 'siluet.png'), house.astype(np.uint8) * 255)

green = (hue > 43) & (hue < 175) & (sat > 0.32)
purple = (hue > 225) & (hue < 320) & (sat > 0.27)
white = (sat < 0.34) & (val > 0.86)
red = ((hue < 20) | (hue > 350)) & (sat > 0.78) & (val > 0.7)
plant = {'leaf': green, 'flower': green | purple | white | red}


def segment(seeds, allowed, reach):
    """Çekirdeklerden kenar ve koyuluk bedelli yayılma; her çekirdek kendi elipsinin `reach` katını aşamaz."""
    owner = np.full((H, W), -1, np.int32)
    best = np.full((H, W), 1e9, np.float32)
    heap = []
    for i, (x, y, rx, ry) in enumerate(seeds):
        x, y = min(W - 1, int(x)), min(H - 1, int(y))
        best[y, x] = 0
        heap.append((0.0, y, x, i))
    heapq.heapify(heap)
    price = 1 + 4 * np.minimum(edge, 1.5) + 3 * dark
    while heap:
        d, y, x, i = heapq.heappop(heap)
        if owner[y, x] >= 0:
            continue
        owner[y, x] = i
        cx, cy, rx, ry = seeds[i]
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < H and 0 <= nx < W and owner[ny, nx] < 0:
                r = ((nx - cx) / rx) ** 2 + ((ny - cy) / ry) ** 2
                if r > reach ** 2 or not (allowed[ny, nx] or r < 0.08):
                    continue
                nd = d + price[ny, nx] / min(rx, ry) * (1 + 0.7 * r)
                if nd < best[ny, nx]:
                    best[ny, nx] = nd
                    heapq.heappush(heap, (nd, ny, nx, i))
    return owner


def star(mask, n, phase=0.0):
    """Bölgenin merkezden görünen dış çizgisi, eşit açılı n nokta."""
    ys, xs = np.nonzero(mask)
    cx, cy = xs.mean(), ys.mean()
    angle, radius = np.arctan2(ys - cy, xs - cx), np.hypot(xs - cx, ys - cy)
    out = []
    for k in range(n):
        a = phase + 2 * np.pi * k / n
        near = np.abs((angle - a + np.pi) % (2 * np.pi) - np.pi) < np.pi / n * 0.8
        r = np.percentile(radius[near], 93) if near.sum() > 3 else 2.0
        out.append([float(cx + r * np.cos(a)), float(cy + r * np.sin(a))])
    return {'c': [float(cx), float(cy)], 'p': out}


def outline(mask, tolerance):
    """Yaprak çizgisi: en büyük parçanın sadeleştirilmiş sınırı."""
    contours, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return None
    c = max(contours, key=cv2.contourArea)
    if cv2.contourArea(c) < 25:
        return None
    c = cv2.approxPolyDP(c, tolerance, True)[:, 0].astype(float)
    return c.tolist() if len(c) >= 4 else None


def stones(text, n=8):
    seeds = iz.ellipses(text)
    owner = segment(seeds, house, 1.22)
    out = []
    for i, _ in enumerate(seeds):
        mask = owner == i
        s = star(mask, n)
        s['plant'] = float(green[mask].mean())
        out.append(s)
    return out


def leaves(text, kind, tolerance=1.6):
    seeds = iz.ellipses(text)
    allowed = cv2.morphologyEx((plant[kind] & house).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)).astype(bool)
    owner = segment(seeds, allowed, 1.35)
    out = []
    for i, (x, y, rx, ry) in enumerate(seeds):
        poly = outline(cv2.morphologyEx((owner == i).astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)), tolerance)
        if poly:
            out.append({'c': [x, y], 'p': poly})
    return out


data = {
    'wallLeft': stones(iz.WALL_LEFT), 'wallRight': stones(iz.WALL_RIGHT), 'quoins': stones(iz.QUOINS),
    'chimneyFront': stones(iz.CHIMNEY_FRONT), 'chimneySide': stones(iz.CHIMNEY_SIDE),
    'ivy': leaves(iz.IVY, 'leaf'), 'ivyDoor': leaves(iz.IVY_DOOR, 'leaf'), 'moss': leaves(iz.MOSS, 'leaf', 2.2),
    'boxTop': leaves(iz.BOX_TOP, 'flower'), 'boxLow': leaves(iz.BOX_LOW, 'flower'), 'boxRoof': leaves(iz.BOX_ROOF, 'flower'),
    'lavenderLeft': leaves(iz.LAVENDER_LEFT, 'flower', 2.0), 'daisies': leaves(iz.DAISIES, 'flower', 2.0),
    'poppies': leaves(iz.POPPIES, 'flower', 2.0), 'lavenderRight': leaves(iz.LAVENDER_RIGHT, 'flower', 2.0),
}
(OUT / 'iz.json').write_text(json.dumps(data))

if '--bak' in sys.argv:
    view = cv2.resize(target, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    for name, group in data.items():
        for g in group:
            cv2.polylines(view, [np.int32(np.array(g['p']) * 2)], True, (255, 0, 0) if 'plant' in g else (255, 0, 255), 1, cv2.LINE_AA)
    for text, color in ((iz.TILES_WING, (255, 255, 0)), (iz.TILES_MAIN, (0, 255, 0)), (iz.TILES_DORMER, (255, 0, 255))):
        for q in iz.quads(text):
            cv2.polylines(view, [np.int32(np.array(q) * 2)], True, color, 1, cv2.LINE_AA)
    cv2.imwrite(str(OUT / 'iz.png'), view)
print({k: len(v) for k, v in data.items()})

# --- atlas ------------------------------------------------------------------
def nearest_fill(image, known):
    """Bilinmeyen pikseli en yakın bilinen pikselle doldurur; kenarda gri zemin sızmaz."""
    _, lab_ = cv2.distanceTransformWithLabels((~known).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(known)
    table = np.zeros(lab_.max() + 1, np.int64)
    table[lab_[ys, xs]] = np.arange(len(ys))
    k = table[lab_]
    return image[ys[k], xs[k]]


def grade(patch, region, strength=1.0, contrast=1.0):
    """Malzemenin renk ortalamasını ve yayılımını hedef resmin aynı malzemesine çeker."""
    a = cv2.cvtColor(patch.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    b = cv2.cvtColor(region.reshape(-1, 1, 3).astype(np.float32) / 255, cv2.COLOR_BGR2LAB).reshape(-1, 3)
    m, s = a.reshape(-1, 3).mean(0), a.reshape(-1, 3).std(0)
    out = (a - m) * np.clip(b.std(0) / s, 0.6, 1.5) * contrast + b.mean(0)
    out = a + (out - a) * strength
    return np.clip(cv2.cvtColor(out.astype(np.float32), cv2.COLOR_LAB2BGR) * 255, 0, 255).astype(np.uint8)


def box(x0, y0, x1, y1):
    return target[y0:y1, x0:x1]


def tiled(patch, w, h, zoom):
    """Aynalı yineleme: birleşme yerinde çizgi kalmaz."""
    p = cv2.resize(patch, None, fx=zoom, fy=zoom, interpolation=cv2.INTER_CUBIC)
    row = np.concatenate([p, p[:, ::-1]], 1)
    row = np.concatenate([row] * (w // row.shape[1] + 1), 1)[:, :w]
    full = np.concatenate([row, row[::-1]], 0)
    return np.concatenate([full] * (h // full.shape[0] + 1), 0)[:h]


paint_ = cv2.imread(str(REF / 'doku.png'))
cell = lambda i, j: paint_[j * 512 + 3:j * 512 + 509, i * 256 + 3:i * 256 + 253]
sheet = np.zeros((SIZE, SIZE, 3), np.uint8)
inner = cv2.erode(house.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
clean = nearest_fill(target, inner)
x0, y0 = CROP
w0, h0 = int(SIZE / SCALE), int(1372 / SCALE)
crop = clean[y0:y0 + h0, x0:x0 + w0]
big_ = cv2.resize(crop, (int(w0 * SCALE), int(h0 * SCALE)), interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
big_ = np.clip(big_ + 0.55 * (big_ - cv2.GaussianBlur(big_, (0, 0), 1.3)), 0, 255).astype(np.uint8)
sheet[:big_.shape[0], :big_.shape[1]] = big_
sources = {
    'wood': (np.rot90(cell(2, 0)[:262, 98:]), box(290, 442, 520, 465), 1.7, 1.0), 'plaster': (cell(0, 0), np.concatenate([box(276, 335, 296, 372).reshape(-1, 3), box(290, 400, 312, 435).reshape(-1, 3), box(385, 182, 406, 208).reshape(-1, 3)]), 1.3, 0.8),
    'mortar': (cell(1, 0), None, 1.4, 1.0), 'moss': (cell(1, 1), box(535, 160, 600, 205), 1.3, 1.0),
    'stone': (cell(1, 0), box(600, 740, 760, 845), 1.6, 0.85), 'under': (cell(0, 1), None, 1.2, 1.0), 'dark': (np.rot90(cell(2, 0)), None, 0.9, 1.0),
    'glass': (box(399, 280, 411, 302), box(399, 280, 411, 302), 5, 1.0),
}
tone = {'mortar': (88, 108, 140), 'under': (38, 52, 96), 'dark': (30, 38, 54)}
for name, (patch, region, zoom, contrast) in sources.items():
    x, y, w, h, _ = SWATCH[name]
    if region is None:
        flat = patch.astype(np.float32)
        patch = np.clip(flat / flat.mean((0, 1)) * tone[name], 0, 255).astype(np.uint8)
    else:
        patch = grade(patch, region, 1.0, contrast)
    sheet[y:y + h, x:x + w] = tiled(patch, w, h, zoom)


# Oyunun güneşi, gölge tonu ve son işlemesi resmi koyultup turuncuya çeker. Kazançlar lab karesi ile hedefin parlaklık
# bantlarındaki oranından ölçüldü; dokuya tersi uygulanınca ışık altında yine hedefin rengi çıkar.
BANDS = (0.0, 0.08, 0.22, 0.37, 0.52, 0.67, 0.85, 1.0)
GAIN = {'r': (0.8, 0.8, 0.84, 0.82, 0.84, 0.92, 1.03, 1.04), 'g': (0.85, 0.85, 1.22, 1.32, 1.18, 1.1, 1.13, 1.13), 'b': (0.5, 0.5, 0.5, 0.76, 1.08, 1.28, 1.4, 1.38)}


STRAW_CONTRAST, STRAW_GAIN = 1.35, 1.1


def counter_light(image):
    a = image.astype(np.float32) / 255
    light = cv2.GaussianBlur(a @ np.array([0.0722, 0.7152, 0.2126], np.float32), (0, 0), 2)
    for channel, key in enumerate('bgr'):
        a[..., channel] = (a[..., channel] ** 2.2 * np.interp(light, BANDS, GAIN[key])) ** (1 / 2.2)
    return np.clip(a * 255, 0, 255).astype(np.uint8)


sheet = np.dstack([counter_light(sheet), np.full((SIZE, SIZE), 255, np.uint8)])
strip, places = bitki.load()
x, y, w, h = *SWATCH['straw'][:3], STRAW_TIP
sx, sy, _, sh = places['saz']
straw = strip[sy - bitki.TOP + sh - h:sy - bitki.TOP + sh, sx:sx + w].astype(np.float32)
mean = straw[..., :3].mean((0, 1))
straw[..., :3] = (mean + (straw[..., :3] - mean) * STRAW_CONTRAST) * STRAW_GAIN
sheet[y:y + h, x:x + w] = np.clip(straw, 0, 255).astype(np.uint8)
cv2.imwrite(str(OUT / 'atlas.png'), sheet)
cv2.imwrite(str(OUT / 'atlas.webp'), sheet, [cv2.IMWRITE_WEBP_QUALITY, 78])
