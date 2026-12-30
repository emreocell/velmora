"""Bölge evlerinin atlas parçaları: hedef resimden kesilen bitki kartları, dikişsiz büyütülen malzeme alanları, elle çizilen ağ ve ip."""
import cv2 as cv
import numpy as np

from bitki import CLEAR, GAINS, bleed

LUMA = np.float32([.072, .715, .213])
SHARPEN = .35
BLOOM = np.float32([.88, 1., 1.1])       # gölgede lacivertleşen mor, pembeye çekilir
BLUE = np.float32([1.2, .97, 1.04])     # sıcak ışıkta yeşile dönen mavi boya ve arduvaz
BITE = 9                                 # kutunun kenarında yaprak boyu ısırık


def counter_light(image):
    """Oyunun ışığı renkleri kaydırır; koy2 atlaslarıyla aynı ters kazanç."""
    before = image = image.astype('float32')
    image = image + SHARPEN * (image - cv.GaussianBlur(image, (0, 0), 1.2))
    lum = cv.GaussianBlur(image @ LUMA, (0, 0), 3)
    hue, sat, _ = cv.split(cv.cvtColor(np.ascontiguousarray(before) / 255, cv.COLOR_BGR2HSV))
    gray = cv.GaussianBlur(np.interp(sat, [.12, .3], [.6, 0]).astype('float32'), (0, 0), 3)         # gri taş yeşile dönmesin
    for i, gains in enumerate(GAINS):
        gain = np.interp(lum, [0, 60, 125, 180, 255], gains)
        image[:, :, i] *= gain if i != 1 else gain + (1 - gain) * gray
    blue = cv.GaussianBlur(np.float32(np.interp(hue, [148, 186, 235, 245], [0, 1, 1, 0]) * np.interp(sat, [.05, .2], [0, 1])), (0, 0), 2)[..., None]
    image *= 1 + blue * (BLUE - 1)
    return image.clip(0, 255)


def classes(image):
    """Piksel sınıfları: düz gri zemin, yaprak, mor ve pembe çiçek."""
    hue, sat, val = cv.split(cv.cvtColor(image.astype('float32') / 255, cv.COLOR_BGR2HSV))
    ground = (sat < .05) & (val > .72) & (val < .88)
    leaf = (hue > 46) & (hue < 170) & (sat > .3)
    bloom = ((hue > 235) & (hue < 300) & (sat > .22)) | ((hue > 325) & (hue < 358) & (sat > .36) & (val > .55))
    return ground, leaf, bloom


def backdrop(image):
    """Yapının dışında kalan gri zemin."""
    ground = classes(image)[0].astype('uint8')
    count, label, stats, _ = cv.connectedComponentsWithStats(cv.morphologyEx(ground, cv.MORPH_OPEN, np.ones((3, 3), 'uint8')))
    keep = np.isin(label, [i for i in range(1, count) if stats[i, 4] > 900])
    return keep


def cut(image, box, shape=None, mode='bitki', scale=1., lift=1.12, petal=False):
    """Kutudan alfa ile kesilmiş kart. `bitki` yaprak ve çiçeği, `zemin` gri zemin dışındaki her şeyi alır."""
    x, y, r, b = box
    part = image[y:b, x:r]
    inside = np.ones(part.shape[:2], 'uint8') if shape is None else cv.fillPoly(np.zeros(part.shape[:2], 'uint8'), [np.int32(np.array(shape) - [x, y])], 1)
    ground, leaf, bloom = classes(cv.bilateralFilter(part, 5, 25, 4))
    if petal: leaf |= (part.min(2) > 205) & (cv.dilate(leaf.astype('uint8'), np.ones((9, 9), 'uint8')) > 0)     # beyaz çiçek
    if mode == 'zemin':
        mask = cv.erode((~ground & (inside > 0)).astype('uint8'), np.ones((5, 5), 'uint8')) > 0
    else:
        wanted = {'bitki': leaf | bloom, 'cicek': bloom}[mode]
        sure = cv.morphologyEx((wanted & (inside > 0)).astype('uint8'), cv.MORPH_OPEN, np.ones((2, 2), 'uint8'))
        near = cv.dilate(sure, np.ones((7, 7), 'uint8')) > 0
        if petal: ground[:] = False
        state = np.where(sure > 0, cv.GC_FGD, np.where(near & (inside > 0) & ~ground, cv.GC_PR_BGD, cv.GC_BGD)).astype('uint8')
        cv.grabCut(part, state, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv.GC_INIT_WITH_MASK)
        mask = np.isin(state, (cv.GC_FGD, cv.GC_PR_FGD))
    mask = cv.morphologyEx(mask.astype('uint8'), cv.MORPH_CLOSE, np.ones((3, 3), 'uint8'))
    for keep, limit in ((1, 90), (0, 50)):
        count, label, stats, _ = cv.connectedComponentsWithStats((mask == keep).astype('uint8'), connectivity=4)
        mask[np.isin(label, [i for i in range(1, count) if stats[i, 4] < limit])] = 1 - keep
    color = counter_light(part) * lift
    color[bloom] *= BLOOM
    if mode == 'bitki': mask *= ragged(mask.shape, seed=x)
    mask[[0, 1, -2, -1]] = 0
    mask[:, [0, 1, -2, -1]] = 0
    alpha = cv.GaussianBlur(mask * 255., (0, 0), .8)
    if scale != 1:
        size = (round(part.shape[1] * scale), round(part.shape[0] * scale))
        color, alpha = (cv.resize(v.astype('float32'), size, interpolation=cv.INTER_AREA if scale < 1 else cv.INTER_CUBIC) for v in (color, alpha))
    return color.clip(0, 255), alpha.clip(0, 255)


def ragged(shape, seed):
    """Kutunun kesikte kalan kenarı düz çizgi değil, yaprak yaprak biter. Üst kenar bitkinin tutunduğu yerdir."""
    rng, (h, w) = np.random.default_rng(seed), shape
    keep = np.ones(shape, 'uint8')
    for along, spot in ((h, lambda t, d: (d, t)), (h, lambda t, d: (w - d, t)), (w, lambda t, d: (t, h - d))):
        for t in np.arange(0, along, BITE * .8):
            size = rng.uniform(.6, 1.4) * BITE
            cv.ellipse(keep, tuple(int(v) for v in spot(t + rng.uniform(-3, 3), 0)), (int(size), int(size * .62)), rng.uniform(0, 180), 0, 360, 0, -1)
    return keep


def net(w, h, tone, cell=17):
    """Balık ağı: iki yöne verev ipler, kalın kenar; aşağı doğru sivrilir."""
    zoom = 3
    color, alpha = np.zeros((h * zoom, w * zoom, 3), 'float32') + np.float32(tone) * .7, np.zeros((h * zoom, w * zoom), 'uint8')
    rng = np.random.default_rng(3)
    edge = lambda t: .5 * w * (1 - .1 * t - .78 * max(0, t - .35) ** 1.35 / .65 ** 1.35 * .98)
    def line(points, thick, gain):
        p = np.int32(np.array(points) * zoom)
        cv.polylines(alpha, [p], False, 255, round(thick * zoom), cv.LINE_AA)
        for width, k in ((thick, .62), (thick * .6, 1.), (thick * .22, 1.22)):
            cv.polylines(color, [p], False, (np.float32(tone) * k * gain).clip(0, 255).tolist(), max(1, round(width * zoom)), cv.LINE_AA)
    for side in (-1, 1):
        for start in np.arange(-h, w + h, cell):
            run = []
            for t in np.linspace(0, 1, 60):
                x, y = start + side * t * h * .62 + 2.2 * np.sin(t * 17 + start), t * h
                if side < 0: x += h * .3
                if abs(x - w / 2) < edge(t): run.append((x, y))
            if len(run) > 1: line(run, 1.7, rng.uniform(.8, 1.1))
    for side in (-1, 1):
        line([(w / 2 + side * (edge(t) - 2.5), t * h * .985) for t in np.linspace(0, 1, 40)], 4.2, 1)
    for k in range(3): line([(x, 3 + 3 * k + 1.5 * np.sin(x * .13 + k * 2)) for x in np.linspace(3, w - 3, 30)], 3.4, .9 + .12 * k)
    small = lambda v: cv.resize(v.astype('float32'), (w, h), interpolation=cv.INTER_AREA)
    return small(color), small(alpha)


def quilt(sources, w, h, block=56, seed=1):
    """Örnek parçalardan dikişsiz yüzey: komşusuyla en iyi uyan blok, en ucuz kesik boyunca eklenir."""
    rng = np.random.default_rng(seed)
    lap = block // 4
    step = block - lap
    sources = [s.astype('float32') for s in sources if min(s.shape[:2]) > block]
    nx, ny = -(-(w - lap) // step), -(-(h - lap) // step)
    out = np.zeros((ny * step + lap, nx * step + lap, 3), 'float32')
    weights = np.array([(s.shape[0] - block) * (s.shape[1] - block) for s in sources], float)
    for j in range(ny):
        for i in range(nx):
            y, x = j * step, i * step
            old = out[y:y + block, x:x + block]
            best, price = None, np.inf
            for _ in range(70):
                s = sources[rng.choice(len(sources), p=weights / weights.sum())]
                a, b = rng.integers(s.shape[0] - block), rng.integers(s.shape[1] - block)
                patch = s[a:a + block, b:b + block]
                cost = (np.square(patch[:, :lap] - old[:, :lap]).mean() if i else 0) + (np.square(patch[:lap] - old[:lap]).mean() if j else 0)
                if cost < price: best, price = patch, cost
            mask = np.ones((block, block), 'float32')
            if i: mask = np.minimum(mask, _seam(np.square(best[:, :lap] - old[:, :lap]).sum(2), block))
            if j: mask = np.minimum(mask, _seam(np.square(best[:lap] - old[:lap]).sum(2).T, block).T)
            mask = cv.GaussianBlur(mask, (0, 0), 1.2)[..., None] if i or j else mask[..., None]
            out[y:y + block, x:x + block] = old * (1 - mask) + best * mask
    return out[:h, :w]


def _seam(cost, block):
    lap = cost.shape[1]
    total = cost.copy()
    for k in range(1, block):
        before = np.pad(total[k - 1], 1, constant_values=1e18)
        total[k] += np.minimum(np.minimum(before[:-2], before[1:-1]), before[2:])
    mask = np.ones((block, block), 'float32')
    at = int(total[-1].argmin())
    for k in range(block - 1, -1, -1):
        if k < block - 1:
            lo = max(0, at - 1)
            at = lo + int(total[k, lo:min(lap, at + 2)].argmin())
        mask[k, :at] = 0
    return mask


def warp(image, quad, w, h):
    """Resimdeki dörtgeni (sol üst, sağ üst, sağ alt, sol alt) düz bir alana açar."""
    m = cv.getPerspectiveTransform(np.float32(quad), np.float32([[0, 0], [w, 0], [w, h], [0, h]]))
    return cv.warpPerspective(image, m, (w, h), flags=cv.INTER_AREA)


def shelves(parts, width, height, gap=16):
    """Kartları yüksekten alçağa, her birini sığdığı en üst yere koyar; (BGRA şerit, ad -> kutu)."""
    sheet, places = np.zeros((height, width, 4), 'float32'), {}
    floor = np.full(width + gap, gap)               # her sütunda dolu olan boy
    for name, (color, alpha) in sorted(parts.items(), key=lambda p: -p[1][1].shape[0]):
        h, w = alpha.shape
        starts = range(0, width - w + 1, 4)
        tops = [floor[x:x + w + gap].max() for x in starts]
        k = int(np.argmin(tops))
        x, y = starts[k], int(tops[k])
        assert y + h <= height, (name, y + h, height)
        floor[x:x + w + gap] = y + h + gap
        sheet[y:y + h, x:x + w] = np.dstack([bleed(color.astype('float32'), alpha), alpha])
        places[name] = (x, y, w, h)
    sheet[..., 3] = np.maximum(sheet[..., 3], CLEAR)
    return sheet, places
