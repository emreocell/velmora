"""Hedef resimlerden kesilen bitki kartları ve tel tel boyanan saz saçağı; hepsi alfa ile. Çıktı: shots/bitki.png ve yerleri."""
import sys
from pathlib import Path

import cv2 as cv
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
REF = ROOT / 'docs/ref/model'
SCALE = 1.6
TOP, HEIGHT, WIDTH = 1700, 344, 2048        # atlastaki şerit
FRINGE = (1100, 0, 948, 344)                # saz: şeritteki x, y, en, boy
STRAW_LIFT = (1.14, 1.13, 1.01)                # ışık altında hedefin altın sarısına oturtur (b, g, r)
CLEAR = 3                                   # saydam pikselin alfası; 0 olursa webp altındaki rengi siler
# ad: resim, kutu, öbeğin dışında kalan alanı ayıran çokgen
CUTS = {
    'karma': ('m-ev-kucuk', (762, 622, 938, 829), [(806, 706), (822, 672), (836, 622), (884, 624), (912, 690), (932, 712), (934, 744), (882, 740), (886, 800), (868, 822), (812, 829), (792, 794), (800, 778), (762, 756), (762, 726)]),
    'gelincik': ('ev-hedef', (786, 680, 904, 834), [(793, 730), (800, 714), (816, 709), (817, 693), (826, 684), (856, 685), (878, 692), (878, 709), (891, 709), (900, 728), (896, 738), (880, 739), (877, 752), (888, 778), (868, 790), (870, 808), (846, 834), (822, 834), (806, 806), (806, 786), (793, 772), (800, 745)]),
    'papatya': ('m-ev-kucuk', (308, 686, 414, 798), [(318, 732), (322, 717), (334, 712), (346, 706), (356, 688), (376, 688), (402, 706), (410, 740), (404, 764), (398, 796), (336, 798), (334, 772), (322, 742)]),
    'lavanta': ('ev-hedef', (962, 684, 1070, 820), [(962, 716), (980, 700), (992, 686), (1030, 682), (1050, 700), (1056, 740), (1066, 780), (1064, 802), (1000, 818), (972, 790), (974, 760)]),
    'sarmasik': ('m-ev-han', (954, 204, 1040, 404), [(976, 204), (1002, 206), (1036, 230), (1038, 306), (1016, 340), (998, 372), (990, 404), (960, 404), (956, 300), (978, 260)]),
}
# Kesilmeden alınan boyalar: resim, merkez ve yarıçap ya da kutu, şeritteki yer ve boy.
ROUND = [('ev-hedef', 1068, 746, 15), ('ev-hedef', 1072, 777, 15), ('ev-hedef', 1097, 678, 13)]
EXTRA_X, END_SIZE = 984, 36
PLANT_LIFT = 1.22                           # kartlar birbirini gölgeler; boya bunu karşılar
BARREL = ('m-ev-han', (800, 744, 876, 802), (EXTRA_X, 60, 110, 160))
GAINS = ([.84, .84, 1, 1.13, 1.15], [.94, 1.09, 1.12, 1.06, 1.07], [.92, .93, .94, .98, 1.02])


def counter_light(image):
    """Oyunun ışığı renkleri kaydırır; atlasın geri kalanıyla aynı ters kazanç."""
    lum = cv.GaussianBlur(image @ np.float32([.072, .715, .213]), (0, 0), 2)
    for i, gains in enumerate(GAINS):
        image[:, :, i] *= np.interp(lum, [0, 60, 125, 180, 255], gains)
    return image.clip(0, 255)


def plant_mask(image):
    hue, sat, val = cv.split(cv.cvtColor(image.astype('float32') / 255, cv.COLOR_BGR2HSV))
    green = (hue > 42) & (hue < 175) & (sat > .3)
    purple = (hue > 235) & (hue < 312) & (sat > .3)
    red = ((hue < 21) | (hue > 350)) & (sat > .77) & (val > .62)
    white = (sat < .3) & (val > .9) & (hue < 75)
    return green, purple | red | white


def cut(name):
    picture, (x, y, r, b), shape = CUTS[name]
    image = cv.resize(cv.imread(str(REF / f'{picture}.png'))[y:b, x:r], None, fx=SCALE, fy=SCALE, interpolation=cv.INTER_LANCZOS4)
    inside = cv.fillPoly(np.zeros(image.shape[:2], 'uint8'), [np.int32((np.array(shape) - [x, y]) * SCALE)], 1) > 0
    green, bloom = plant_mask(cv.bilateralFilter(image, 5, 30, 4))
    sure = (green | bloom) & inside
    sure = cv.morphologyEx(sure.astype('uint8'), cv.MORPH_OPEN, np.ones((2, 2), 'uint8'))
    near = cv.dilate(sure, np.ones((5, 5), 'uint8')) > 0
    state = np.where(sure > 0, cv.GC_FGD, np.where(near & inside, cv.GC_PR_BGD, cv.GC_BGD)).astype('uint8')
    cv.grabCut(image, state, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv.GC_INIT_WITH_MASK)
    mask = np.isin(state, (cv.GC_FGD, cv.GC_PR_FGD)).astype('uint8')
    mask = cv.morphologyEx(mask, cv.MORPH_CLOSE, np.ones((3, 3), 'uint8'))
    mask[(np.ptp(image, axis=2) < 14) & (image.max(2) < 226) & (image.min(2) > 180)] = 0      # resmin gri zemini
    for keep, limit in ((1, 120), (0, 160)):     # kopuk kırıntı gider, papatya göbeği dolar
        count, label, stats, _ = cv.connectedComponentsWithStats((mask == keep).astype('uint8'), connectivity=4)
        mask[np.isin(label, [i for i in range(1, count) if stats[i, 4] < limit])] = 1 - keep
    sharp = image.astype('float32')
    sharp += .45 * (sharp - cv.GaussianBlur(sharp, (0, 0), 1.2))
    return counter_light(255 * (sharp.clip(0, 255) / 255) ** .86 * (1 if name == 'sarmasik' else PLANT_LIFT)), cv.GaussianBlur(mask * 255., (0, 0), .7)


def fringe(rng):
    """Üst üste binen ince saplar: renkleri hedefteki sazdan, uçları ayrı ayrı biter. İki kat büyük çizilip küçültülür."""
    w, h = FRINGE[2] * 2, FRINGE[3] * 2
    straw = cv.imread(str(REF / 'm-ev-kucuk.png'))[180:400, 560:860].reshape(-1, 1, 3)
    hue, sat, _ = cv.cvtColor(straw.astype('float32') / 255, cv.COLOR_BGR2HSV).reshape(-1, 3).T
    straw = straw.reshape(-1, 3)[(hue > 22) & (hue < 44) & (sat > .4)].astype('float32')
    ranked = straw[np.argsort(straw @ np.float32([.072, .715, .213]))]
    tone = lambda t: ranked[int((len(ranked) - 1) * np.clip(t, .03, .97))]
    color = np.full((h, w, 3), tone(.12) * .8, 'uint8')
    alpha = np.zeros((h, w), 'uint8')
    alpha[:int(h * .6)] = 255
    t = np.linspace(0, 1, 9)
    count = 1500
    for k in range(count):
        depth = k / count                        # önce arkadaki koyu, sonra öndeki parlak sap
        top = rng.uniform(-.1, .5) * h * min(1, depth * 3)
        tip = h * rng.uniform(.7, .995 - .1 * depth)
        lean, bow, half = rng.uniform(-.09, .09) * h, rng.uniform(-22, 22), rng.uniform(2.2, 5)
        x = rng.uniform(-20, w + 20) + lean * t + bow * t * t
        y = top + (tip - top) * t
        body = half * np.minimum(1, (1 - t) * 4 + .22)
        base = tone(rng.normal(.16 + .62 * depth, .15))
        edge = np.int32(np.concatenate([np.stack([x - body, y], 1), np.stack([x + body, y], 1)[::-1]]))
        cv.fillPoly(color, [edge], (base * .62).tolist(), cv.LINE_AA)
        cv.fillPoly(alpha, [edge], 255, cv.LINE_AA)
        for shift, width, gain in ((-.2, .72, 1), (-.4, .3, 1.16)):
            inner = np.concatenate([np.stack([x + (shift - width) * body, y], 1), np.stack([x + (shift + width) * body, y - 3], 1)[::-1]])
            cv.fillPoly(color, [np.int32(inner)], (base * gain).clip(0, 255).tolist(), cv.LINE_AA)
    size = FRINGE[2:]
    image = color * np.linspace(.8, 1.06, h)[:, None, None]
    image *= straw.mean(0) * STRAW_LIFT / image[alpha > 200].mean(0)
    return cv.resize(image.astype('float32'), size, interpolation=cv.INTER_AREA).clip(0, 255), cv.resize(alpha.astype('float32'), size, interpolation=cv.INTER_AREA)


def bleed(color, alpha):
    """Kesik kenarın rengini saydam alana yayar."""
    known = (alpha > 140).astype('uint8')
    _, label = cv.distanceTransformWithLabels(1 - known, cv.DIST_L2, 5, labelType=cv.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(known)
    table = np.zeros((label.max() + 1, 3), 'float32')
    table[label[ys, xs]] = color[ys, xs]
    return np.where(known[..., None] > 0, color, table[label])


def extra(sheet, places):
    """Kütük uçları ve fıçı yüzü."""
    def put(picture, box, at):
        (x, y, r, b), (px, py, w, h) = box, at
        source = cv.imread(str(REF / f'{picture}.png'))[y:b, x:r]
        patch = cv.resize(source, (w, h), interpolation=cv.INTER_LANCZOS4).astype('float32')
        sheet[py:py + h, px:px + w] = np.dstack([counter_light(patch), np.full((h, w), 255.)])
        return px, TOP + py, w, h
    for i, (picture, x, y, r) in enumerate(ROUND):
        places[f'kutuk{i}'] = put(picture, (x - r, y - r, x + r, y + r), (EXTRA_X + i * (END_SIZE + 1), 2, END_SIZE, END_SIZE))
    places['fici'] = put(*BARREL)


def strip():
    """Atlas şeridi (BGRA) ve her kartın şeritteki kutusu."""
    sheet, places, x = np.zeros((HEIGHT, WIDTH, 4), 'float32'), {}, 2
    parts = {name: cut(name) for name in CUTS}
    for name, (color, alpha) in parts.items():
        h, w = alpha.shape
        sheet[:h, x:x + w] = np.dstack([bleed(color, alpha), alpha])
        places[name] = (x, TOP, w, h)
        x += w + 6
    assert x < FRINGE[0], x
    extra(sheet, places)
    fx, fy, w, h = FRINGE
    color, alpha = fringe(np.random.default_rng(7))
    sheet[fy:fy + h, fx:fx + w] = np.dstack([bleed(color, alpha), alpha])
    places['saz'] = (fx, TOP + fy, w, h)
    sheet[..., 3] = np.maximum(sheet[..., 3], CLEAR)
    return sheet.clip(0, 255).astype('uint8'), places


def load():
    """Şerit bir kez üretilir; betik değişince yenilenir."""
    import json
    image, table = ROOT / 'shots/bitki.png', ROOT / 'shots/bitki.json'
    if not image.exists() or image.stat().st_mtime < Path(__file__).stat().st_mtime:
        sheet, places = strip()
        cv.imwrite(str(image), sheet)
        table.write_text(json.dumps(places))
    return cv.imread(str(image), cv.IMREAD_UNCHANGED), json.loads(table.read_text())


if __name__ == '__main__':
    sheet, places = load()
    a = sheet[..., 3:] / 255.
    for back in ((70, 120, 90), (255, 0, 255)):
        cv.imwrite(str(ROOT / f'shots/tmp/serit{back[0]}.jpg'), sheet[..., :3] * a + np.float32(back) * (1 - a))
    print(places)
