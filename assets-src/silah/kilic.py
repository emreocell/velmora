"""Kılıcın dört kademesi: m-kilic-12 ve m-kilic-34. Namlu y boyunca, eni z, kalınlığı x; tutma noktası kabzanın ortası."""
import numpy as np

from isik import WHITE, beam, constellation, ink, spark, write
from motor import *

TIP_Y, POMMEL_Y = .785, -.120
IRON = dict(metal=.85, rough=.42)
GOLD = dict(metal=1.0, rough=.28)


class Sword:
    """Resimdeki bir kılıç: ön sırası ve yan sırası; piksel -> metre."""

    def __init__(self, pic, front_row, side_row, first, last):
        self.pic, self.cy, self.sy = pic, front_row, side_row
        pic.centre = front_row
        self.s = (TIP_Y - POMMEL_Y) / (last - first)
        self.first, self.last = first, last
        self.parts = []

    def y(self, a):
        return POMMEL_Y + (a - self.first) * self.s

    def place(self, m, flip=False):
        """(a, b, t) -> (x, y, z) = (t, a, b)."""
        p = np.column_stack([m.p[:, 2] * self.s, self.y(m.p[:, 0]), m.p[:, 1] * self.s])
        return m.moved(p, m.n[:, [2, 0, 1]], False)

    def add(self, m):
        self.parts.append(m)
        return m

    def tube(self, a0, a1, stations, sides, front=26, side=26, mask=None, side_mask=None, **k):
        pic = self.pic
        fm, sm = pic.solid if mask is None else mask, pic.solid if side_mask is None else side_mask
        f = edges(fm, a0, a1, self.cy - front, self.cy + front)
        g = edges(sm, a0, a1, self.sy - side, self.sy + side)
        return self.add(body(pic, pic, f, g, a0 + .5, a1 + .5, stations, sides, (self.cy, self.sy), **k))

    def thick(self, a0, a1, reach=60, mask=None, blur=2.0):
        """Yan görünüşten sütun başına yarı kalınlık; resim eninde dizi."""
        e = edges(self.pic.solid if mask is None else mask, a0, a1, self.sy - reach, self.sy + reach, blur)
        return np.interp(np.arange(self.pic.w) + .5, e.a, e.half)

    def rows(self):
        return np.mgrid[:self.pic.h, :self.pic.w][0] + .5 - self.cy


def dome(mask, reach, power=.5):
    """Kenardan içeri yuvarlanan yüzey, 0..1."""
    return np.clip(distance(mask) / reach, 0, 1) ** power


def first():
    pic = Picture('m-kilic-12')
    w = Sword(pic, 143.5, 349, 24, 1511)
    w.tube(24, 111, 11, 8, 56, 56, square=2.0, soft=.35, stamp=1.4, **IRON)
    w.tube(111, 133, 6, 14, 34, 34, square=2.4, soft=.6, stamp=.6, flat_ends=True, **IRON)
    w.tube(132, 317, 42, 14, 30, 30, stamp=2.6, metal=0, rough=.62)
    w.tube(316, 336, 6, 14, 34, 32, square=2.4, soft=.6, stamp=.6, flat_ends=True, **IRON)
    side = edges(pic.solid, 384, 1511, w.sy - 22, w.sy + 22, 3)
    front = edges(pic.solid, 384, 1511, w.cy - 46, w.cy + 46, .7)
    w.add(blade(pic, front, side, 366, 1511, 58, [(-1, 0), (-.80, .42), (0, 1), (.80, .42), (1, 0)], w.cy, **IRON))
    guard = clean(pic.solid & pic.box(328, 16, 392, 270) & ~pic.poly([(386, 104), (400, 104), (400, 184), (386, 184)]), 1, 1)
    arm = np.abs(w.rows())
    T = 24 + 25 * np.exp(-(arm / 24) ** 2)
    H = T * (.62 + .38 * dome(guard, 9, .8)) + 3 + engrave(pic.light, guard, 2.2)
    w.add(crisp(plaque(pic, guard, H, edge=24, error=1.0, budget=330, tolerance=.8, flank=w.sy, **IRON), .75))
    return w


def leafy(pic, mask, tall, reach=6, fine=1.6):
    return tall * dome(mask, reach, .6) + engrave(pic.light, mask, fine)


def gem(w, mask, base, tall, colour=None, **k):
    """Yontma taş: sırtlar boyadaki parlak çizgilerden değil, bölgenin iskeletinden."""
    d = distance(mask)
    return crisp(plaque(w.pic, mask, tall * np.minimum(d / (.55 * d.max()), 1), edge=.5, base=base, both=False, sink=4, error=.45, budget=90, tolerance=1.0, metal=.15, rough=.12, zone='mat', glow=.18, colour=colour, **k), .12)


def second():
    pic = Picture('m-kilic-12')
    w = Sword(pic, 560, 772.5, 24, 1511)
    spiral = lambda p: (p.light > .62)
    w.tube(24, 113, 22, 20, 58, 56, stamp=2.4, **GOLD)
    w.tube(112, 133, 7, 16, 36, 34, stamp=.8, square=2.4, soft=.7, flat_ends=True, **GOLD)
    w.tube(132, 300, 38, 14, 32, 30, stamp=2.6, metal=0, rough=.62)
    gold = pic.gold(.40) | (pic.gold(.25) & (pic.val > .75))
    side = edges(pic.solid & ~gold, 430, 1511, w.sy - 16, w.sy + 16, 6)
    front = edges(pic.solid, 400, 1511, w.cy - 48, w.cy + 44, .8, 520)
    section = [(-1, 0), (-.72, .66), (-.42, .92), (-.16, .92), (-.10, .62), (.10, .62), (.16, .92), (.42, .92), (.72, .66), (1, 0)]
    w.add(blade(pic, front, side, 352, 1511, 60, section, w.cy, metal=np.where(gold, 1, .8).astype(np.float32), rough=.40))
    blue = clean(pic.blue() & pic.box(312, 540, 384, 582), 0, 2)
    guard = fill_holes(clean((gold | blue) & pic.box(296, 428, 408, 694), 1, 2), 400)
    b = np.abs(w.rows())
    T = w.thick(300, 400, mask=pic.solid)
    H = np.minimum(T, 48) * (.42 + .58 * np.exp(-(b / 30) ** 2)) * (.55 + .45 * dome(guard, 10, .7)) + engrave(pic.light, guard, 4.0, .9, 7)
    H = np.where(blue, 29, H)
    w.add(plaque(pic, guard, H, edge=11, error=1.3, budget=620, tolerance=.9, flank=w.sy, **GOLD))
    w.add(join([g := gem(w, blue, 28, 12), g.mirror()]))
    # Namluya kakılan sarmaşık ve bulutlar: altın renginden ayrılır, kendi kalınlığıyla yükselir.
    vine = clean(gold & pic.box(398, 512, 1240, 606), 1, 1, keep=3)
    _, t = side.at(np.arange(pic.w) + .5)
    _, half = front.at(np.arange(pic.w) + .5)
    surface = np.float32(t * (1 - .35 * np.clip(b / np.maximum(half, 1), 0, 1)))
    lift = 5.5 * np.interp(np.arange(pic.w), [400, 520, 1200], [2.2, 1, .8])
    v = plaque(pic, vine, lift * dome(vine, 6, .55) + engrave(pic.light, vine, .8), edge=1.2, base=surface, both=False, sink=2.5, error=1.0, budget=420, tolerance=1.1, longest=60, **GOLD)
    w.add(join([v, v.mirror()]))
    return w


def feathers(w, seeds, allowed, base, tall, order=1.6, budget=46, metal=0.0, rough=.75, both=True):
    """Tüyler: her çekirdek kendi bölgesini koyu çizgiye dek alır, kendi kalınlığı ve eğimiyle ayrı parçadır."""
    pic = w.pic
    owner = segment(pic, seeds, allowed)
    out = []
    for i, (x, y, *_) in enumerate(seeds):
        m = clean(owner == i, 1, 1)
        if m.sum() < 40:
            continue
        d = distance(m)
        H = tall * np.clip(d / max(3.0, d.max()), 0, 1) ** .6 + engrave(pic.light, m, .9)
        lift = base(x, y) if callable(base) else base
        p = plaque(pic, m, H, edge=.9, base=lift + order * (i % 3), both=False, sink=4, error=.8, budget=budget, tolerance=1.2, longest=40, metal=metal, rough=rough, zone='mat')
        out += [p, p.mirror()] if both else [p]
    return out


def segment(pic, seeds, allowed, reach=1.35):
    """Çekirdeklerden koyu çizgiye çarpana dek yayılma."""
    import heapq
    owner = np.full((pic.h, pic.w), -1, np.int32)
    best = np.full((pic.h, pic.w), 1e9, np.float32)
    g = cv2.GaussianBlur(pic.light, (0, 0), .7)
    local = cv2.GaussianBlur(pic.light, (0, 0), 5)
    price = 1 + 22 * np.clip(local - g, 0, .3)
    heap = []
    for i, (x, y, rx, ry, *turn) in enumerate(seeds):
        best[int(y), int(x)] = 0
        heap.append((0.0, int(y), int(x), i))
    heapq.heapify(heap)
    while heap:
        d, y, x, i = heapq.heappop(heap)
        if owner[y, x] >= 0:
            continue
        owner[y, x] = i
        cx, cy, rx, ry, *turn = seeds[i]
        c, s = np.cos(np.radians(turn[0] if turn else 0)), np.sin(np.radians(turn[0] if turn else 0))
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if owner[ny, nx] < 0 and allowed[ny, nx]:
                u, v = (nx - cx) * c + (ny - cy) * s, -(nx - cx) * s + (ny - cy) * c
                r = (u / rx) ** 2 + (v / ry) ** 2
                if r < reach ** 2:
                    e = d + price[ny, nx] / min(rx, ry) * (1 + r)
                    if e < best[ny, nx]:
                        best[ny, nx] = e
                        heapq.heappush(heap, (e, ny, nx, i))
    return owner


# Kanat tüyleri: merkez, uzun ve kısa yarıçap, uzun eksenin resimdeki açısı.
WING3 = [(352, 40, 40, 11, 66), (340, 45, 24, 6, 55), (334, 52, 22, 7, 35), (378, 55, 42, 11, 80), (390, 62, 32, 8, 100), (404, 42, 18, 6, 98), (397, 78, 30, 8, 135), (395, 95, 26, 7, 155), (366, 78, 22, 6, 85), (380, 102, 18, 6, 150),
         (345, 262, 34, 9, 140), (346, 287, 34, 9, 130), (366, 272, 40, 10, 105), (390, 258, 38, 10, 80), (404, 235, 34, 8, 60), (364, 235, 22, 6, 100), (384, 225, 26, 7, 60)]


def third():
    pic = Picture('m-kilic-34')
    w = Sword(pic, 160, 376.5, 17, 1519)
    gold = pic.gold(.40)
    shine = np.clip((pic.sat - .62) * 4, 0, 1) * np.clip((pic.val - .72) * 4, 0, 1) * ((pic.hue < 45) | (pic.hue > 350)) * pic.box(700, 120, 1500, 200)
    frost = np.clip((pic.val - .80) * 5, 0, 1) * pic.box(500, 118, 760, 202) * .45
    # Topuz: önden ve yandan aynı yıldız, birbirine dik iki kabartma.
    for row, mask in ((w.cy, pic.solid & pic.box(17, 108, 113, 212)), (w.sy, pic.solid & pic.box(17, 335, 108, 418))):
        m = clean(mask, 0, 1)
        H = 17 * np.clip(distance(m) / 17, 0, 1) ** .8 + engrave(pic.light, m, 3.2, .8, 6)
        p = plaque(pic, m, H, edge=1.6, centre=row, error=.8, budget=300, tolerance=.8, **GOLD)
        if row != w.cy:
            p = p.moved(p.p[:, [0, 2, 1]] * [1, 1, -1], p.n[:, [0, 2, 1]] * [1, 1, -1])
        w.add(p)
    w.tube(88, 113, 8, 14, 30, 30, stamp=1.2, flat_ends=True, **GOLD)
    wire = lambda p: p.gold(.40)
    w.tube(112, 240, 34, 14, 30, 24, stamp=2.0, raised=wire, lift=3.0, metal=wire, rough=.55)
    cloth = pic.solid & ~pic.box(232, 0, 320, 133)
    w.tube(234, 302, 20, 18, 36, 34, mask=cloth, stamp=2.2, raised=wire, lift=1.0, metal=wire, rough=.7)
    side = edges(pic.solid, 506, 1519, w.sy - 14, w.sy + 14, 4)
    front = edges(pic.solid & ~pic.box(390, 100, 402, 220) & ~pic.box(460, 0, 900, 112), 398, 1519, w.cy - 60, w.cy + 60, 1.0, 520)
    w.add(blade(pic, front, side, 392, 1519, 52, [(-1, 0), (-.78, .55), (-.10, 1), (.10, 1), (.78, .55), (1, 0)], w.cy, metal=.75, rough=.22, glow=np.float32(np.maximum(shine, frost)), thick=.95))
    # Siper: altın çerçeve; tüyler onun iki yüzüne ayrı ayrı biner.
    gem_area = clean(pic.blue() & pic.box(296, 134, 412, 186), 1, 2)
    region = pic.poly([(272, 160), (300, 138), (318, 112), (318, 100), (336, 100), (340, 70), (322, 45), (312, 40), (330, 36), (352, 62), (362, 110), (376, 104), (394, 98), (408, 106), (396, 122), (400, 140), (470, 152), (516, 160),
                       (470, 169), (400, 184), (398, 200), (408, 218), (394, 224), (370, 216), (360, 222), (348, 260), (310, 294), (308, 282), (330, 270), (340, 240), (338, 214), (318, 216), (318, 202), (334, 196), (322, 186), (300, 182)])
    frame = fill_holes(clean((gold | gem_area | (pic.light < .42) & ~pic.blue()) & region & pic.solid, 1, 2), 500)
    b = np.abs(w.rows())
    T = w.thick(280, 512, 34, blur=3)
    H = np.minimum(T, 29) * (.30 + .70 * np.exp(-(b / 34) ** 2)) * (.45 + .55 * dome(frame, 9, .7)) + engrave(pic.light, frame, 3.0, .9, 6)
    H = np.where(gem_area, 15, H)
    w.add(plaque(pic, frame, H, edge=6, error=1.1, budget=640, tolerance=.9, flank=w.sy, metal=np.where(gold, 1, .5).astype(np.float32), rough=.28))
    w.add(join([g := gem(w, gem_area, 14, 14), g.mirror()]))
    plume = pic.solid & ~gold & ~pic.blue() & (pic.box(312, 0, 420, 118) | pic.box(300, 206, 420, 330)) & (pic.light > .33)
    for p in feathers(w, WING3, plume, lambda x, y: 4 + .10 * (110 - abs(y - w.cy)), 3.6):
        w.add(p)
    return w


STARS4 = [(419, 546), (456, 536), (501, 552), (551, 576), (663, 551), (771, 566), (837, 580), (907, 554), (970, 564), (1031, 570), (1122, 574), (1194, 567), (1298, 567)]


def fourth():
    pic = Picture('m-kilic-34')
    w = Sword(pic, 564.5, 771, 17, 1519)
    gold = pic.gold(.40)
    warm = np.clip((pic.val - .66) * 4, 0, 1) * ((pic.hue < 52) & (pic.sat > .25) | (pic.val > .92))
    cool = np.clip((pic.val - .62) * 4, 0, 1)
    night = np.float32((pic.val < .5) & ~gold)
    # Topuz: gece camından küre, önden altın halka, yandan altın kuşak.
    f, g = edges(pic.disc(66, 560.5, 41), 26, 106, 516, 606, 0), edges(pic.disc(68, 771, 39), 30, 106, 730, 812, 0)
    orb = lambda p: np.float32(np.maximum(warm, cool)) * .9
    w.add(body(pic, pic, f, Edge(f.a, np.full_like(f.a, 771.0), f.half), 26.5, 105.5, np.r_[0, 3, 8, 15, 24, 34, 45, 56, 64, 71, 76, 79], 20, (w.cy, w.sy), stamp=0, glow=orb, night=1.0, rough=.1, metal=.2, inset=.86))
    ring = clean(pic.solid & pic.disc(66, 561, 53) & ~pic.disc(65.5, 560.5, 36) & ~pic.box(108, 500, 130, 620), 1, 1)
    w.add(plaque(pic, ring, 12 * dome(ring, 6, .6) + engrave(pic.light, ring, 2.4), edge=9, error=.7, budget=420, flank=w.sy, **GOLD))
    w.tube(104, 134, 9, 14, 30, 27, stamp=1.2, flat_ends=True, **GOLD)
    braid = lambda p: p.gold(.42) & (p.val > .3)
    w.tube(132, 312, 54, 15, 36, 28, stamp=2.0, raised=braid, lift=2.2, metal=braid, rough=.6)
    w.tube(308, 336, 7, 14, 32, 28, stamp=.8, flat_ends=True, **GOLD)
    knot = star(pic, (118, 561), [(84, 561), (118, 531), (138, 561), (118, 590)], 9, 9, 21, w.cy, **GOLD)
    w.add(knot)
    side = edges(pic.solid, 500, 1519, w.sy - 14, w.sy + 14, 4)
    front = edges(pic.solid & ~(gold & pic.box(380, 430, 470, 700)), 404, 1519, w.cy - 70, w.cy + 70, 1.0, 520)
    colour = grow(pic.rgb, ~(pic.gold(.42) & pic.box(380, 430, 480, 700) & (np.abs(w.rows()) > 4)))
    w.add(blade(pic, front, side, 392, 1519, 80, [(-1, 0), (-.70, .92), (-.62, .80), (0, 1), (.62, .80), (.70, .92), (1, 0)], w.cy, metal=np.where(night > 0, .1, .7).astype(np.float32), rough=.14,
                glow=np.float32(warm * pic.box(396, 520, 1400, 612)), night=night * pic.box(396, 505, 1440, 625), colour=colour))
    # Hilaller: kaburgalı altın, içi kakma; boynuzlar uca doğru incelir.
    for k, area in enumerate((pic.box(270, 425, 470, 548), pic.box(270, 580, 470, 705))):
        m = clean((pic.solid & area & ~pic.poly([(410, 462), (470, 462), (520, 500), (520, 625), (470, 668), (410, 668)]) | gold & area) & ~pic.box(280, 536, 336, 592), 1, 1)
        reach = np.clip(1 - np.abs(np.mgrid[:pic.h, :pic.w][1] - 374) / 100, .22, 1)
        H = 13 * reach * dome(m, 13, .75) + engrave(pic.light, m, 3.0, .9, 6)
        w.add(plaque(pic, m, H, edge=3.5, error=.9, budget=380, tolerance=.8, flank=w.sy, metal=np.where(gold, 1, .5).astype(np.float32), rough=.26))
    core = clean(pic.solid & pic.box(330, 500, 402, 625), 1, 1)
    w.add(plaque(pic, core, 17 * dome(core, 14, .7), edge=5, error=.9, budget=120, metal=.9, rough=.35))
    w.add(star(pic, (374, 562), [(273, 561), (474, 562), (374, 488), (374, 640), (332, 523), (414, 525), (332, 604), (415, 599)], 27, 23, 15, w.cy, soft=.08, **GOLD))
    return w


TIERS = (first, second, third, fourth)


def ribbon_chart(pic):
    """Resimdeki uçuşan kurdele, kenarları düzleştirilmiş şerit."""
    m = clean((pic.solid & pic.box(436, 10, 812, 110)), 1, 1)
    e = edges(m, 440, 808, 10, 110, 1.5)
    a = np.linspace(446, 806, 420)
    mid, half = e.at(a)
    v = np.linspace(-.94, .94, 64)[:, None]
    x, y = np.broadcast_to(a, (64, 420)), mid + half * v
    rgb = sample(grow(pic.rgb, m), x, y)
    gold = sample(np.float32(pic.gold(.35)), x, y)
    return Chart(rgb, gold, .7, 0.0, 0.0, 'ribbon')


def ribbon(chart, sign, long):
    """Asılı kurdele: köken düğümde, -y aşağı; iki yüzü arasında gerçek kalınlık, kenarı altın biye."""
    n = 26
    t = np.linspace(0, 1, n)
    w = .0150 * (1 - .22 * t) * np.interp(t, [0, .04, .93, 1], [.75, 1, .9, .12])
    twist = 1.1 * np.sin(t * 7 + sign)
    c = np.stack([.016 * np.sin(t * 8 + sign) * t, -long * t, sign * (.050 * np.sin(t * 3.4) + .020 * np.sin(t * 9) * t)], 1)
    s = np.stack([np.sin(twist), 0 * t, np.cos(twist)], 1)
    side = unit(np.cross(np.gradient(c, axis=0), s))
    v = np.array([-1, -.86, 0, .86, 1])
    h = np.array([.0, .0011, .0006, .0011, .0]) + .0002
    W, H = chart.size
    out = []
    for f in (1, -1):
        p = c[:, None] + s[:, None] * (w[:, None] * v)[..., None] + side[:, None] * (f * h)[None, :, None]
        q, F = p.reshape(-1, 3), grid_faces(n, 5)
        N = vertex_normals(q, F)
        if (N * np.repeat(side * f, 5, 0)).sum() < 0:
            F, N = F[:, ::-1], -N
        uv = np.column_stack([np.repeat(t, 5) * (W - 1) + .5, np.tile((v + 1) / 2, n) * (H - 1) + .5])
        out.append(Mesh(q, F, N, chart, uv))
    return join(out)


def write_sword(glb, tier, w, ribbon_paint):
    parts = [w.place(m) for m in w.parts]
    yield 'kilic', parts, None
    if tier == 3:
        for i, (s, l) in enumerate(((1, .34), (-1, .25))):
            yield f'kurdele{i}', [ribbon(ribbon_paint, s, l)], [0, .050, -.018]


def lights(glb, tier, w):
    at = lambda a, b, x: (x, w.y(a), (b - w.cy) * w.s)
    if tier == 3:
        fire = [(720, 146), (770, 140), (830, 146), (890, 130), (940, 136), (985, 166), (1040, 184), (1100, 180), (1150, 164), (1220, 156), (1290, 158)]
        p = spline(fire, 30)
        out = []
        for s in (1, -1):
            out.append(beam([at(a, b, s * .0062) for a, b in p], .0042, (s, 0, 0), (1, .42, .12), (0, 1.4)))
            out += [spark(at(a, b, s * .0066), r, (s, 0, 0), (1, .55, .2), f) for a, b, r, f in ((890, 130, .014, .2), (985, 166, .018, .5), (1085, 184, .018, .8), (1160, 162, .014, 1))]
        write(glb, out, 'isik')
    if tier == 4:
        size = np.array([.015, .018, .020, .034, .032, .019, .026, .030, .018, .022, .018, .026, .014])
        out = constellation([at(a, b, 0) for a, b in STARS4], size, (1, 0, 0), .0072)
        out += [spark((s * .0255, w.y(374), 0), .040, (s, 0, 0), WHITE, .1) for s in (1, -1)]
        write(glb, out, 'isik')
        write(glb, ink(), 'duman', 'duman')


# --- kın ---------------------------------------------------------------------
SEATED, LENGTH = .080, .738        # kabzanın ağza uzaklığı (sheath.ts) ve boy
CLEAR = .0022
#: Metal ağzın başladığı yer: siperin altı. Ağız düğümün kökünden bu kadar aşağıdadır, siper ona değmez.
MOUTH = {1: .026, 2: .046, 3: .044, 4: .040}


def night_lights(glb, w):
    y, _, thick = envelope(w)
    path = [(.004, .300), (-.012, .335), (.010, .380), (-.006, .423), (.012, .460), (-.004, .505), (.006, .540)]
    write(glb, constellation([(0, y_, z) for z, y_ in path], [.012, .018, .024, .014, .020, .016, .012], (1, 0, 0), float(np.interp(.3, y, thick)) + .0048), 'isik')


def envelope(w):
    """Kılıcın kındaki yarı eni ve yarı kalınlığı, ağızdan uzaklığın işlevi; kın bunun dışından geçer."""
    p = np.concatenate([w.place(m).p for m in w.parts])
    y = np.linspace(0, .70, 71)
    wide, thick = [], []
    for q in y:
        near = p[np.abs(p[:, 1] - SEATED - q) < .012]
        near = near[np.abs(near[:, 2]) < .046]
        wide.append(np.abs(near[:, 2]).max() if len(near) else .002)
        thick.append(np.abs(near[:, 0]).max() if len(near) else .002)
    # Uçtan ağza doğru daralmaz: kılıç takılmadan çıkar.
    return y, np.maximum.accumulate(np.array(wide)[::-1])[::-1] + CLEAR, np.maximum.accumulate(np.array(thick)[::-1])[::-1] + CLEAR


def leather(tier):
    """Kının gövde boyası: 1 kabza derisi, 2 namlunun sarmaşığı koyu deri üstünde, 3 kurdele kumaşı, 4 asanın gece gövdesi ve altın sarmalı."""
    W, H = 900, 96
    if tier == 2:
        pic = Picture('m-kilic-12')
        x, y = np.meshgrid(np.linspace(405, 1235, W), np.linspace(518, 602, H))
        gold = cv2.GaussianBlur(np.float32(clean(pic.gold(.40) & pic.box(398, 512, 1240, 606), 1, 1, keep=3)), (0, 0), .7)
        g, rgb = sample(gold, x, y), sample(pic.rgb, x, y)
        hide = sample(pic.rgb, 140 + (np.abs((x * .9) % 300 - 150)), 536 + np.abs((y - 518) % 90 - 45) * .95)
        hide = hide * np.array([1.05, .92, .38], np.float32) * .9        # koyu çam yeşiline boyanmış deri
        return hide * (1 - g[..., None]) + rgb * g[..., None], g
    if tier == 4:
        pic = Picture('m-asa-34')
        x, y = np.meshgrid(np.linspace(190, 940, W), np.linspace(-1, 1, H))
        e = edges(pic.solid & ~(pic.gold(.42)), 185, 945, 556, 622, 6)
        mid, half = e.at(x[0])
        yy = mid + half * .96 * y
        return sample(grow(pic.rgb, pic.solid), x, yy), sample(np.float32(pic.gold(.42)), x, yy)
    if tier == 3:
        c = ribbon_chart(Picture('m-kilic-34'))
        x, y = np.meshgrid(np.abs(np.linspace(0, 2.0, W) % 2 - 1) * (c.size[0] - 1), np.linspace(1, c.size[1] - 2, H))
        return sample(c.rgb, x, y), sample(np.float32(c.metal), x, y)
    pic = Picture('m-kilic-12')
    x = 138 + np.abs(np.linspace(0, 3.4, W) % 2 - 1) * 170
    x, y = np.meshgrid(x, np.linspace(120, 167, H))
    return sample(pic.rgb, x, y) * .86, np.zeros((H, W), np.float32)


PLATE = 1640                       # kın madeninin dokusu, piksel/m


def plate(chart):
    """Topuzun dövme boyasından kın madeni: aynalı üç döşem."""
    row = lambda a: np.hstack([a, a[:, ::-1], a, a[:, ::-1]])
    return Chart(row(chart.rgb), 1.0 if chart.layer('metal').mean() > .9 else .85, float(chart.layer('rough').mean()), 0.0, 0.0, 'metal')


def shell(rows, chart, sides=16, along=None, lift=None):
    """Mercek kesitli kabuk: rows (y, yarı en, yarı kalınlık). Boya önde ve arkada aynalı durur."""
    rows = np.asarray(rows, float)
    W, H = chart.size
    b = np.linspace(0, TAU, 2 * sides + 1)
    sup = (np.abs(np.sin(b)) ** 2.3 + np.abs(np.cos(b)) ** 2.3) ** (-1 / 2.3)
    v = (1 - np.cos(b)) / 2                                   # z = -w .. w
    if along:
        u = np.clip((rows[:, 0] - along[0]) / (along[1] - along[0]), 0, 1) * (W - 1)
    else:
        u = np.minimum(np.r_[0, np.cumsum(np.hypot(np.diff(rows[:, 0]), np.diff(rows[:, 1])))] * PLATE + rows[0, 0] * 3000 % (W * .3), W - 1)
    U, V = np.meshgrid(u, H * .06 + v * H * .88, indexing='ij')
    up = sample(lift, U, V) * .0014 if lift is not None else 0
    x = (rows[:, 2:3] * np.sin(b) * sup)
    x = x + np.sign(np.sin(b)) * np.abs(np.sin(b)) ** .5 * up
    P = np.stack([x, np.repeat(rows[:, :1], len(b), 1), -rows[:, 1:2] * np.cos(b) * sup], -1)
    q, F = P.reshape(-1, 3), grid_faces(len(rows), len(b))
    N = vertex_normals(q, F).reshape(len(rows), len(b), 3)
    N[:, 0] = N[:, -1] = unit(N[:, 0] + N[:, -1])
    N = N.reshape(-1, 3)
    if (N * q * [1, 0, 1]).sum() < 0:
        F, N = F[:, ::-1], -N
    return Mesh(q, F, N, chart, np.column_stack([U.ravel() + .5, V.ravel() + .5]))


def scabbard(tier, w, metal):
    y, wide, thick = envelope(w)
    wd, th = lambda q: np.interp(q, y, wide), lambda q: np.interp(q, y, thick)
    WALL, top = .0020, MOUTH[tier]
    rgb, gold = leather(tier)
    hide = Chart(np.float32(rgb), gold, .55 if tier < 4 else .3, 0.0, 0.0 if tier < 4 else np.float32(1 - gold), 'mat')
    rows = [(q, wd(q) + WALL, th(q) + WALL) for q in np.linspace(top + .01, .690, 40)]
    out = [shell(rows, hide, 11, (top + .01, .690), gold)]
    m = metal
    band = lambda a, b, fat, n=1: shell([(a, wd(a) + WALL, th(a) + WALL), (a, wd(a) + WALL + fat * .8, th(a) + WALL + fat * .8), (a + (b - a) * .22, wd(a) + WALL + fat, th(a) + WALL + fat), (a + (b - a) * .30, wd(a) + WALL + fat * .55, th(a) + WALL + fat * .55),
                                         (a + (b - a) * .70, wd(b) + WALL + fat * .55, th(b) + WALL + fat * .55), (a + (b - a) * .78, wd(b) + WALL + fat, th(b) + WALL + fat), (b, wd(b) + WALL + fat * .8, th(b) + WALL + fat * .8), (b, wd(b) + WALL, th(b) + WALL)], m, 10)
    fat = .0034
    lip = [(top + .052, .0, 0), (top + .052, wd(top) - .004, th(top) - .001), (top + .004, wd(top), th(top)), (top, wd(top) + WALL * .4, th(top) + WALL * .4), (top - .001, wd(top) + WALL + fat * 1.1, th(top) + WALL + fat * 1.1), (top + .008, wd(top) + WALL + fat * 1.3, th(top) + WALL + fat * 1.3),
           (top + .012, wd(top) + WALL + fat * .7, th(top) + WALL + fat * .7), (top + .046, wd(top + .04) + WALL + fat * .7, th(top + .04) + WALL + fat * .7), (top + .050, wd(top + .04) + WALL + fat * 1.1, th(top + .04) + WALL + fat * 1.1), (top + .056, wd(top + .05) + WALL + fat, th(top + .05) + WALL + fat), (top + .057, wd(top + .05) + WALL, th(top + .05) + WALL)]
    mouth = shell(lip, m, 10)
    mouth.ao = np.repeat([.04, .05, .3, .8, 1, 1, 1, 1, 1, 1, 1], 21).astype(float)
    outward = mouth.n * mouth.p * [1, 0, 1]
    inner = np.repeat(np.arange(11) < 3, 21)
    mouth.n[inner & (outward.sum(1) > 0)] *= -1
    out.append(mouth)
    out += [band(.150, .172, fat * .9), band(.262, .284, fat * .9)]
    tip = [(.560, wd(.56) + WALL, th(.56) + WALL), (.560, wd(.56) + WALL + fat, th(.56) + WALL + fat), (.568, wd(.565) + WALL + fat * 1.15, th(.565) + WALL + fat * 1.15), (.574, wd(.57) + WALL + fat * .6, th(.57) + WALL + fat * .6)]
    tip += [(q, wd(q) + WALL + fat * .6, th(q) + WALL + fat * .6) for q in (.61, .65, .68)]
    e = wd(.68) + WALL + fat * .6
    tip += [(.702, e * .82, .0092), (.712, e * .62, .0085), (.716, .0118, .0112), (.726, .0128, .0120), (.734, .0085, .0080), (LENGTH, .0002, .0002)]
    out.append(shell(tip, m, 10))
    return out


def seated(w, parts):
    """Kılıcın kından taşan en büyük payı, mm; sıfırın altı içeride."""
    y, wide, thick = envelope(w)
    p = np.concatenate([w.place(m).p for m in w.parts])
    q = p[:, 1] - SEATED
    inside = (q > .10) & (q < .70)
    r = (np.abs(p[inside, 2] / (np.interp(q[inside], y, wide) + .002)) ** 2.3 + np.abs(p[inside, 0] / (np.interp(q[inside], y, thick) + .002)) ** 2.3) ** (1 / 2.3)
    return float(r.max())


def models():
    paint = ribbon_chart(Picture('m-kilic-34'))
    out = []
    for tier, make in enumerate(TIERS, 1):
        w = make()
        name = f"kilic{tier if tier > 1 else ''}"
        out.append(dict(file=name, nodes=list(write_sword(None, tier, w, paint)), lights=lambda g, tier=tier, w=w: lights(g, tier, w), tip=(0, TIP_Y, 0)))
        metal = plate(w.parts[0].chart) if tier < 3 else out[3]['plate']
        case = scabbard(tier, w, metal)
        print(name, 'kın içinde en dolu yer', round(seated(w, case), 2), '(1 = kına değer)')
        out.append(dict(file=name.replace('kilic', 'kin'), nodes=[('kin', case, None)], lights=(lambda g, w=w: night_lights(g, w)) if tier == 4 else None, plate=metal))
    return out
