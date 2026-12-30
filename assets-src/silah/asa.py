"""Asanın dört kademesi: m-asa-12 ve m-asa-34. Alt uç y=-1, tutma noktası y=0; halkanın düzlemi xy, önü +z."""
import copy

from isik import ICE, MINT, WARM, WHITE, beam, spark, write
from kilic import Sword, dome, segment
from motor import *

BRASS = dict(metal=1.0, rough=.32)


class Staff(Sword):
    def __init__(self, pic, front_row, side_row, first, centre, height):
        """first: alt ucun sütunu; centre: halkanın ortası (sütun, satır), height: onun yüksekliği (m)."""
        pic.centre = front_row
        self.pic, self.cy, self.sy, self.first = pic, front_row, side_row, first
        self.s = (height + 1) / (centre[0] - first)
        self.parts = []

    def y(self, a):
        return -1 + (a - self.first) * self.s

    def place(self, m, origin=(0, 0, 0)):
        """(a, b, t) -> (x, y, z) = (b, a, t); el değiştirdiği için üçgenler döner."""
        p = np.column_stack([m.p[:, 1] * self.s, self.y(m.p[:, 0]), m.p[:, 2] * self.s]) - origin
        return m.moved(p, m.n[:, [1, 0, 2]], True)

    def at(self, a, row, t=0.0):
        return np.array([(row - self.cy) * self.s, self.y(a), t * self.s])


def without(pic, skip):
    """Üstündeki yaprak, çiçek, çan silinmiş resim: gövde boyasında izleri kalmaz."""
    q = copy.copy(pic)
    m = cv2.dilate((skip & pic.solid).astype(np.uint8), np.ones((3, 3), np.uint8))
    q.solid = pic.solid & ~skip
    q.rgb = np.float32(cv2.inpaint(np.uint8(pic.rgb * 255), m, 5, cv2.INPAINT_TELEA)) / 255
    lab = cv2.cvtColor(q.rgb, cv2.COLOR_BGR2LAB)
    q.light = lab[..., 0] / 100
    return q


def inflate(mask, flat=1.0, sharp=False):
    """Dal gibi yuvarlak ya da (sharp) kristal gibi sırtlı şişirme: her yer kendi enince kalın."""
    d = distance(mask)
    size = int(np.ceil(d.max())) * 2 + 1
    around = cv2.dilate(d, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size)))
    around = cv2.GaussianBlur(np.where(mask, np.minimum(around, d.max()), 0).astype(np.float32), (0, 0), 2)
    # Komşu kalın dal ince dalı şişirmesin: yarıçap, bölgenin iskeletinde ölçülüp yayılır.
    ridge = d >= cv2.dilate(d, np.ones((3, 3), np.uint8)) - 1e-3
    radius = grow(d, ridge & mask) if (ridge & mask).any() else around
    radius = cv2.GaussianBlur(np.float32(radius), (0, 0), 1.5)
    radius = np.maximum(radius, d + .01)
    return (d if sharp else np.sqrt(np.maximum(0, 2 * d * radius - d * d))) * flat


def ring_path(mask, centre, r0, r1, start=180, n=300, blur=5):
    """Halkanın kutupsal iç ve dış sınırı -> (a, b, yarı en) yolu."""
    ang = np.radians(start) + np.linspace(0, TAU, n, endpoint=False)
    r = np.arange(r0, r1, .5)
    rows = sample(np.float32(mask), centre[0] + np.cos(ang)[:, None] * r, centre[1] + np.sin(ang)[:, None] * r) > .5
    inner = np.array([r[np.argmax(q)] if q.any() else np.nan for q in rows])
    outer = np.array([r[len(q) - 1 - np.argmax(q[::-1])] if q.any() else np.nan for q in rows])
    for v in (inner, outer):
        ok = ~np.isnan(v)
        v[~ok] = np.interp(np.nonzero(~ok)[0], np.nonzero(ok)[0], v[ok])
    wrap = lambda v: cv2.GaussianBlur(np.r_[v[-40:], v, v[:40]].astype(np.float32).reshape(1, -1), (0, 0), blur).ravel()[40:-40]
    return ang, wrap(inner), wrap(outer)


def ring_body(w, pic, path, side_row, stations, sides, reach=40, **k):
    """Halka gövdesi: ön yüzü ön görünüşten, dış ve iç yanı yan görünüşten."""
    ang, inner, outer = path['ring']
    c = path['centre']
    mid, half = (inner + outer) / 2, (outer - inner) / 2
    p = np.column_stack([c[0] + np.cos(ang) * mid, c[1] + np.sin(ang) * mid, half])
    p = np.vstack([p, p[:1]])
    e = edges(pic.solid, max(0, p[:, 0].min() - 20), min(pic.w - 1, p[:, 0].max() + 20), side_row - reach, side_row + reach, 2)
    return w.add(body(pic, pic, None, e, 0, 0, stations, sides, (w.cy, w.sy), path=p, caps=(False, False), **k))


def steady(e, window, blur):
    """Yaprağın kabarttığı ya da oyduğu yerde sınırı komşularının ortancasına çeker."""
    top, low = e.mid - e.half, e.mid + e.half
    if window:
        for v in (top, low):
            pad = np.pad(v, window, mode='edge')
            middle = np.median(np.lib.stride_tricks.sliding_window_view(pad, 2 * window + 1), axis=1)
            v[:] = np.clip(v, middle - 3, middle + 3)
    top, low = (cv2.GaussianBlur(np.float32(v).reshape(1, -1), (0, 0), blur, borderType=cv2.BORDER_REPLICATE).ravel() for v in (top, low))
    return Edge(e.a, (top + low) / 2, (low - top) / 2)


def shaft(w, pic, a0, a1, stations, sides, reach, blur=3, front_mask=None, side_mask=None, open_=6, calm=0, side_calm=None, **k):
    """Eğri sap: ekseni resimdeki ortası, enine kesiti eksene dik."""
    trim = lambda m: cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * open_ + 1,) * 2)).astype(bool)
    f = steady(edges(trim(pic.solid if front_mask is None else front_mask), a0, a1, w.cy - reach, w.cy + reach, 0), calm, blur)
    g = steady(edges(trim(pic.solid if side_mask is None else side_mask), a0, a1, w.sy - reach, w.sy + reach, 0), calm if side_calm is None else side_calm, blur)
    a = np.linspace(a0 + .5, a1 + .5, int(a1 - a0))
    mid, half = f.at(a)
    lean = cv2.GaussianBlur(np.float32(mid).reshape(1, -1), (0, 0), 6, borderType=cv2.BORDER_REPLICATE).ravel()
    return w.add(body(pic, pic, f, g, a0, a1, stations, sides, (w.cy, w.sy), path=np.column_stack([a, mid * .5 + lean * .5, half]), **k))


def leaves(w, pic, mask, base, tall=2.4, smallest=60, bend=.012, budget=60, **k):
    """Her yaprak kendi parçası: ortası damarlı, ucu izleyene kıvrık."""
    n, label, stats, middle = cv2.connectedComponentsWithStats(clean(mask, 1, 0, keep=0).astype(np.uint8), connectivity=4)
    out = []
    for i in range(1, n):
        if stats[i, 4] < smallest:
            continue
        m = label == i
        d = distance(m)
        H = tall * np.clip(d / max(3, d.max()), 0, 1) ** .7 + engrave(pic.light, m, .8)
        x, y = middle[i]
        p = plaque(pic, m, H, edge=.7, error=.5, budget=budget, tolerance=.8, longest=40, metal=0, rough=.55, zone='mat', **k)
        r = np.hypot(p.p[:, 0] - x, p.p[:, 1] + w.cy - y)
        p.p[:, 2] += (base(x, y) if callable(base) else base) + bend * r ** 2 / 6 * (1 if i % 2 else -1)
        out.append(w.add(p))
    return out


GREEN = lambda p: (p.hue > 46) & (p.hue < 115) & (p.sat > .30)


def first():
    pic = Picture('m-asa-12')
    ring = (1367, 163)
    w = Staff(pic, 143, 362, 20, ring, .444)
    cloth = lambda p: np.float32((p.sat < .42) & (p.val > .5) & p.solid & p.box(118, 100, 292, 400))
    bare = without(pic, GREEN(pic) | pic.poly([(700, 150), (722, 130), (735, 80), (770, 95), (748, 138), (716, 152)]) & ~pic.box(0, 152, 1536, 864) | pic.box(1105, 176, 1175, 240) | pic.box(1108, 330, 1175, 386) & GREEN(pic))
    shaft(w, bare, 21, 1262, 62, 11, 48, stamp=2.6, calm=34, side_mask=pic.solid, raised=cloth, lift=2.2, metal=0, rough=.7, caps=(True, True))
    halo = pic.solid & pic.box(1200, 0, 1536, 300)
    path = dict(ring=ring_path(halo, ring, 76, 142), centre=ring)
    ang, inner, outer = path['ring']
    # Dal uçları halkanın kendi kalınlığını şişirmesin.
    outer[:] = np.minimum(outer, cv2.GaussianBlur(np.float32(np.minimum(outer, 123)).reshape(1, -1), (0, 0), 12).ravel() + 3)
    ring_body(w, pic, path, w.sy, 44, 10, stamp=2.4, metal=0, rough=.7)
    yy, xx = np.mgrid[:pic.h, :pic.w]
    r = np.hypot(xx - ring[0], yy - ring[1])
    way = np.arctan2(yy - ring[1], xx - ring[0]) % TAU
    limit = np.interp(way, np.sort(ang % TAU), outer[np.argsort(ang % TAU)])
    spur = clean(halo & (r > limit - 7) & (xx > 1262), 0, 0, keep=0)
    n, label, stats, _ = cv2.connectedComponentsWithStats(spur.astype(np.uint8))
    m = spur & (r > limit - 7)
    H = inflate(m, .95) + engrave(pic.light, m, 1.2)
    w.add(plaque(pic, m, H, edge=.6, error=.8, budget=380, tolerance=.8, metal=0, rough=.7, zone='mat', steep=w.sy))
    neck = clean(halo & (xx > 1215) & (xx < 1300) & (r > inner.mean() - 2), 0, 1)
    w.add(plaque(pic, neck, np.minimum(inflate(neck, .8), 24) + engrave(pic.light, neck, 1.8), edge=.6, error=.9, budget=300, metal=0, rough=.7, zone='mat', steep=w.sy))
    for twig in (pic.poly([(700, 156), (724, 124), (738, 118), (746, 136), (722, 156)]), pic.poly([(1096, 172), (1112, 166), (1140, 196), (1132, 208), (1112, 190)])):
        m = clean(twig & pic.solid & ~GREEN(pic), 0, 1)
        w.add(plaque(pic, m, inflate(m), edge=.4, error=.5, budget=60, metal=0, rough=.7, zone='mat'))
    leaves(w, pic, split(pic, GREEN(pic) & (pic.box(712, 80, 770, 136) | pic.box(1112, 170, 1172, 238))), 0, bend=.02)
    return w


def split(pic, mask, dark=.13):
    """Yaprakları aralarındaki koyu çizgiden ayırır."""
    own = grow(pic.light, mask & pic.solid)                    # zemin yaprağın ortalamasını bozmasın
    line = (cv2.GaussianBlur(own, (0, 0), 4) - cv2.GaussianBlur(own, (0, 0), .6)) > dark
    return mask & ~line & pic.solid


def second():
    pic = Picture('m-asa-12')
    ring = (1381, 565.5)
    w = Staff(pic, 566, 778, 19, ring, .442)
    collar = pic.box(0, 0, 108, 864) | pic.box(168, 0, 209, 864) | pic.box(786, 0, 826, 864) | pic.box(1119, 0, 1166, 864)
    hot = (pic.sat > .55) & (pic.val > .42)
    copper = np.float32(collar & (pic.hue < 32) & hot | collar & (pic.val > .8))
    vine = (pic.hue > 24) & (pic.hue < 46) & (pic.val > .58) & (pic.sat > .45) & ~collar
    metal = lambda p: np.maximum(copper, np.float32(vine) * .75)
    shaft(w, pic, 20, 1172, 78, 13, 42, blur=1.4, open_=2, stamp=1.8, raised=lambda p: np.float32(vine), lift=2.6, metal=metal, rough=.36)
    halo = pic.solid & pic.box(1170, 415, 1536, 715) & ~pic.disc(*ring, 78)
    path = dict(ring=ring_path(halo, ring, 80, 146, blur=2.2), centre=ring)
    ang, inner, outer = path['ring']
    near = np.cos(ang) < -.62                                  # sapın bağlandığı yerde sınır açılır
    outer[near], inner[near] = 128, 98
    outer[:], inner[:] = (cv2.GaussianBlur(np.r_[v[-20:], v, v[:20]].astype(np.float32).reshape(1, -1), (0, 0), 1.6).ravel()[20:-20] for v in (outer, inner))
    clasp = (pic.box(1350, 415, 1408, 480) | pic.box(1455, 535, 1530, 592) | pic.box(1350, 640, 1408, 715) | pic.box(1350, 735, 1412, 820)) & (pic.hue < 30) & hot
    ring_body(w, pic, path, w.sy, 104, 11, stamp=1.1, raised=lambda p: np.float32(vine), lift=2.2, metal=lambda p: np.maximum(np.float32(clasp), np.float32(vine) * .75), rough=.36)
    m = clean(pic.solid & pic.box(1160, 470, 1306, 662) & ~pic.disc(*ring, 95), 1, 1)
    w.add(plaque(pic, m, np.minimum(inflate(m, .95), 27) + engrave(pic.light, m, 3.0), edge=1, error=.9, budget=620, tolerance=.7, metal=np.float32(vine) * .75, rough=.4, zone='mat', steep=w.sy))
    return w


def crystal_node(w, pic, mask, tall, origin, soft=.12, **k):
    d = distance(mask)
    m = plaque(pic, mask, tall * np.minimum(d / (.62 * d.max()), 1) ** .9 + engrave(pic.light, mask, 1.0), edge=.5, error=.5, budget=150, tolerance=1.0, metal=.1, rough=.08, glow=.14, zone='mat', **k)
    return w.place(crisp(m, soft), origin)


def third():
    pic = Picture('m-asa-34')
    w = Staff(pic, 181, 402, 47, (1345, 181), .555)
    yy, xx = np.mgrid[:pic.h, :pic.w]
    front = yy < 335
    bells = pic.poly([(1078, 38), (1150, 38), (1158, 58), (1158, 78), (1150, 94), (1078, 94)]) | pic.poly([(1022, 202), (1090, 202), (1098, 220), (1098, 242), (1090, 260), (1022, 260)]) | pic.poly([(1094, 262), (1160, 262), (1168, 280), (1168, 300), (1160, 316), (1094, 316)])
    flower = pic.solid & ((pic.sat < .34) & (pic.val > .74) | (pic.gold(.4) & (pic.val > .8))) & (pic.disc(622, 187, 24) | pic.disc(873, 152, 20) | pic.disc(903, 197, 24) | pic.disc(1071, 134, 26) | pic.box(596, 356, 650, 392) | pic.box(880, 356, 922, 396) | pic.box(1050, 344, 1100, 372))
    green = (pic.hue > 45) & (pic.hue < 100) & (pic.sat > .50) & (pic.val > .25)
    leafy = clean(green, 3, 2, keep=0) & ~pic.poly([(500, 160), (560, 168), (780, 178), (800, 152), (720, 150), (640, 160), (560, 152)])
    glass = (xx > 1186) & front & pic.solid & ((pic.sat < .36) & (pic.val > .5) | (pic.hue > 95) & (pic.hue < 330) & (pic.val > .45))
    glass = clean(glass & ~pic.poly([(1186, 0), (1262, 0), (1262, 70), (1236, 160), (1206, 170), (1186, 160)]), 1, 2, keep=3)
    rope = front & pic.solid & (xx > 1080) & (pic.hue > 18) & (pic.hue < 42) & (pic.sat > .5) & ~bells
    foot = pic.box(40, 0, 175, 864)
    bare = without(pic, ((leafy | flower) & ~foot & (xx < 1160)) | bells | (yy > 335) & (xx > 1020) & pic.solid & ((yy < 366) | (xx > 1090)))
    shaft(w, bare, 48, 1175, 82, 11, 34, blur=2, open_=6, calm=26, side_calm=62, stamp=5.0, metal=lambda p: np.float32(foot & pic.gold(.35)), rough=.6)
    # Çatal: dallar yuvarlak, kristaller sırtlı şişer.
    wood = clean(pic.solid & front & (xx > 1128) & (xx < 1300) & ~glass & ~bells & ~flower & ~leafy & ~((yy < 78) & (xx < 1222)) & ~pic.poly([(1128, 70), (1196, 70), (1204, 96), (1186, 116), (1160, 128), (1128, 128)])
                 & ~pic.poly([(1128, 222), (1160, 222), (1222, 262), (1226, 292), (1128, 300)]), 3, 1, keep=2)
    w.add(plaque(pic, wood, np.minimum(inflate(wood, .95), 26) + engrave(pic.light, wood, 3.4), edge=.8, error=1.0, budget=330, tolerance=1.3, longest=40, metal=0, rough=.65, zone='mat', steep=w.sy))
    H = np.minimum(inflate(glass, 1.15, True), 24) + engrave(pic.light, glass, 1.4)
    p = plaque(pic, glass, H, edge=.5, error=1.0, budget=330, tolerance=1.6, steep=w.sy, longest=46, metal=.12, rough=.06, glow=np.float32(np.clip((pic.val - .82) * 3, 0, .5)), zone='mat')
    p.p[:, 2] += np.interp(p.p[:, 0], [1200, 1320, 1500], [0, -4, 9])
    w.add(crisp(p, .35))
    cord = clean(rope & cv2.dilate(rope.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool) & ~wood & ~leafy, 0, 1, keep=10)
    p = plaque(pic, cord, inflate(cord) + engrave(pic.light, cord, 1.0), edge=.5, error=.8, budget=260, tolerance=1.0, **BRASS)
    p.p[:, 2] += 6
    w.add(p)
    leaves(w, pic, split(pic, leafy & front & ~foot), lambda x, y: 0 if x > 1180 or abs(y - w.cy) > 26 else 20, bend=.02, budget=26)
    for x, y, r in ((622, 187, 25), (873, 152, 21), (903, 197, 25), (1071, 134, 27)):
        m = fill_holes(clean(flower & pic.disc(x, y, r), 1, 1), 200)
        rr = np.hypot(xx - x, yy - y)
        p = plaque(pic, m, 1.6 + 3.4 * np.exp(-(rr / 5) ** 2) + engrave(pic.light, m, 1.0), edge=.6, error=.5, budget=70, tolerance=1.0, metal=0, rough=.6, zone='mat')
        p.p[:, 2] += 21 + .010 * np.hypot(p.p[:, 0] - x, p.p[:, 1] + w.cy - y) ** 2
        w.add(p)
        w.add(p.moved(p.p * [1, 1, -1], p.n * [1, 1, -1], True))
    return w


#: Çanlar: gövdenin iki ucu, zincirin tutunduğu yer (sütun, satır).
BELLS = (((1080, 1206), 66.5, 27), ((1024, 1158), 230.5, 28), ((1096, 1240), 288.5, 27))


def bell(w, pic, i):
    (a0, a1), row, reach = BELLS[i]
    band = pic.solid & (pic.hue > 14) & (pic.hue < 44) & (pic.sat > .4)
    m = band & pic.box(a0, row - reach, a1, row + reach) & ~(pic.box(a0 + 78, 0, a1, pic.h) & ~pic.box(a0, row - 7, a1, row + 7))
    m = fill_holes(clean(m, 0, 2, keep=2), 300)
    pic = copy.copy(pic)
    pic.solid = m
    e = edges(m, a0 + 1, a1 - 2, row - reach, row + reach, .8)
    e.mid[:] = np.interp(e.a, [a0, a0 + 60, a1], [row, row, row])
    flat = Edge(e.a, np.full_like(e.a, row), e.half)
    long = a1 - a0
    rows = np.r_[0, 3, 7, 11, 13, 16, 24, 36, 48, 58, 66, 70, np.linspace(75, long - 4, 11)]
    m = body(pic, pic, flat, flat, a0 + 1, a1 - 2, rows, 9, (row, row), stamp=1.6, metal=1.0, rough=.3, zone='metal')
    k = w.s * 1.12                                            # kökü düğümde, ağzı aşağıda
    p = np.column_stack([m.p[:, 1] * k, (m.p[:, 0] - a1) * k, m.p[:, 2] * k])
    origin = w.at(a1, row) + [0, 0, .012]
    return m.moved(p, m.n[:, [1, 0, 2]], True), origin


def fourth():
    pic = Picture('m-asa-34')
    w = Staff(pic, 585, 787, 47, (1338, 585), .453)
    yy, xx = np.mgrid[:pic.h, :pic.w]
    row = (yy > 436) & (yy < 720)
    gold = pic.gold(.42)
    stars = lambda p: np.float32(np.clip((p.val - .62) * 4, 0, 1) * (p.hue > 150) * (p.hue < 230)) * .8
    dark = lambda p: np.float32(~p.gold(.42) & (p.val < .62))
    shaft(w, pic, 48, 1112, 88, 12, 32, blur=2, open_=1, calm=26, front_mask=pic.solid & ~(gold & pic.box(180, 500, 1112, 864)) | pic.box(40, 552, 196, 620) & pic.solid, side_mask=pic.solid & ~(gold & pic.box(180, 700, 1112, 864)) | pic.box(40, 750, 196, 820) & pic.solid,
           stamp=1.4, raised=lambda p: cv2.GaussianBlur(np.float32(gold & pic.box(170, 0, 1536, 864)), (0, 0), 1.6), lift=5.0, metal=lambda p: np.float32(gold), rough=.3, glow=stars, night=dark)
    # Sarmalın gövdeden ayrılıp havaya kıvrılan uçları.
    f = steady(edges(pic.solid & ~(gold & pic.box(180, 500, 1112, 864)), 180, 1130, w.cy - 30, w.cy + 30, 0), 26, 2)
    mid, half = f.at(np.arange(pic.w) + .5)
    free = clean(gold & row & (xx > 180) & (xx < 1118) & (np.abs(yy + .5 - mid) > half - np.where(xx > 930, 26, 8)), 1, 1, keep=0)
    n, label, stats, _ = cv2.connectedComponentsWithStats(free.astype(np.uint8))
    for i in range(1, n):
        if stats[i, 4] > 110:
            m = label == i
            w.add(plaque(pic, m, np.minimum(inflate(m), 9) + engrave(pic.light, m, 1.2), edge=1.2, error=.9, budget=50, tolerance=1.5, **BRASS))
    ball = pic.disc(1338, 585, 91)
    fixed = pic.poly([(1200, 612), (1270, 628), (1300, 654), (1360, 684), (1362, 716), (1260, 716), (1204, 668)])
    head = clean(pic.solid & row & (xx > 1088) & (xx < 1332) & ~(ball & ~gold & (xx > 1252)) & ~pic.disc(1338, 585, 82) & ~pic.poly([(1308, 440), (1500, 440), (1500, 610), (1420, 560), (1340, 500), (1310, 478)]) & ~fixed, 1, 1)
    w.add(plaque(pic, head, np.minimum(inflate(head, .9), 25) + engrave(pic.light, head, 3.2), edge=1, error=1.1, budget=400, tolerance=1.5, metal=np.float32(gold), rough=.3, glow=np.float32(stars(pic) * head), night=dark(pic), zone='metal', steep=w.sy))
    emblem = clean(pic.poly([(1074, 587), (1110, 582), (1136, 570), (1152, 548), (1160, 548), (1182, 574), (1222, 587), (1180, 604), (1162, 640), (1156, 640), (1140, 606), (1110, 596)]) & pic.solid, 0, 1)
    jewel = clean(pic.poly([(1124, 588), (1155, 567), (1190, 588), (1155, 606)]) & ~pic.gold(.35), 0, 2)
    H = 20 + 7 * dome(emblem, 9, .8) + engrave(pic.light, emblem, 2.0)
    w.add(plaque(pic, emblem, np.where(jewel, 22, H), edge=15, error=.8, budget=260, tolerance=.8, **BRASS))
    d = distance(jewel)
    g = crisp(plaque(pic, jewel, 11 * np.minimum(d / (.6 * d.max()), 1), edge=.5, base=21, both=False, sink=3, error=.5, budget=60, tolerance=1, metal=.15, rough=.08, glow=.25, zone='mat'), .1)
    w.add(join([g, g.mirror()]))
    m = clean(fixed & pic.solid & gold, 1, 2)
    w.add(crown(w, pic, m))
    return w


def crown(w, pic, m):
    """Kırık taç parçası: kalın dövme altın, işlemesi kabarık."""
    return plaque(pic, m, 15 * (.55 + .45 * dome(m, 7, .8)) + engrave(pic.light, m, 4.0, .9, 6), edge=9, error=1.2, budget=150, tolerance=1.5, flank=w.sy, **BRASS)


#: Süzülen taç parçaları: büyük yay ortasındaki çatlaktan ikiye ayrılır, ucundaki kopuk kendi başına süzülür.
SHARDS = ([(1304, 440), (1420, 440), (1432, 480), (1380, 520), (1300, 500)], [(1424, 440), (1500, 520), (1500, 566), (1462, 560), (1424, 566), (1384, 524), (1436, 482)],
          [(1366, 596), (1470, 590), (1470, 660), (1390, 704), (1366, 690)], [(1424, 570), (1462, 564), (1500, 570), (1500, 610), (1470, 604)])


def models():
    out = []
    for tier, make in enumerate((first, second, third, fourth), 1):
        w = make()
        pic = w.pic
        nodes = [('asa', [w.place(m) for m in w.parts], None)]
        tip = {1: (.032, .444, 0), 2: (0, .442, 0), 3: (0, .555, 0), 4: (0, .453, 0)}[tier]
        if tier == 2:
            m = clean(pic.poly([(1340, 585), (1348, 548), (1376, 524), (1402, 524), (1418, 540), (1412, 572), (1388, 596), (1356, 598)]) & pic.solid & (pic.light < .80), 1, 4)
            nodes.append(('tas', [crystal_node(w, pic, m, 17, w.at(1381, 561))], tip))
        if tier == 3:
            for i in range(3):
                m, at = bell(w, pic, i)
                nodes.append((f'can{i}', [m], at))
        if tier == 4:
            c = w.at(1338, 585)
            shine = lambda p: np.float32(np.clip((p.val - .60) * 3.2, 0, 1) * ((p.hue < 55) & (p.sat > .2) | (p.val > .85)))
            e = edges(pic.disc(1338, 585, 88), 1251, 1425, 490, 680, 0)
            rows = 87 * (1 - np.cos(np.linspace(0.05, np.pi - .05, 16)))
            orb = body(pic, pic, e, e, 1250.5, 1424.5, rows, 22, (585, 585), stamp=0, inset=.95, metal=.1, rough=.08, glow=shine, night=1.0)
            nodes.append(('kure', [w.place(orb, c)], tip))
            for i, area in enumerate(SHARDS):
                m = clean(pic.poly(area) & pic.solid & (pic.gold(.35) | (pic.light < .5)) & ~pic.disc(1338, 585, 92), 1, 2)
                nodes.append((f'parca{i}', [w.place(crown(w, pic, m), c)], tip))
            nodes.append(('ucan', flying(w, pic), tip))
        out.append(dict(file=f"asa{tier if tier > 1 else ''}", nodes=nodes, lights=lambda g, tier=tier, w=w, tip=tip: lights(g, tier, w, tip), tip=tip))
    return out


def flying(w, pic):
    """Kürenin çevresinde süzülen kristaller: sapın taşından, beş boyda."""
    jewel = clean(pic.poly([(1124, 588), (1155, 567), (1190, 588), (1155, 606)]) & ~pic.gold(.35), 0, 2)
    m = w.place(crystal_node_raw(pic, jewel), w.at(1156, 587))
    out = []
    for a, q, h, l in ((.2, .275, .060, .024), (1.5, .260, -.070, .020), (2.6, .285, .105, .032), (3.9, .265, -.015, .024), (5.2, .280, .040, .019)):
        y = unit([np.cos(a * 2) * .7, .8, np.sin(a * 3) * .5])
        x = unit(np.cross(y, (.1, .2, 1)))
        R = np.stack([x, y, np.cross(x, y)], 1) * (l / .040)
        n = unit(m.n @ np.stack([x, y, np.cross(x, y)], 1).T)
        out.append(m.moved(m.p @ R.T + [np.cos(a) * q, h, np.sin(a) * q], n))
    return out


def crystal_node_raw(pic, mask):
    d = distance(mask)
    return crisp(plaque(pic, mask, 13 * np.minimum(d / (.7 * d.max()), 1), edge=.4, error=.6, budget=40, tolerance=1.2, metal=.1, rough=.06, glow=.3, zone='mat'), .08)


def lights(g, tier, w, tip):
    Z = ((0, 0, 1), (0, 0, -1))
    if tier == 2:
        for i, (tilt, r) in enumerate(((.25, .078), (-.45, .092))):
            a, k = np.linspace(.3, 5.2, 40), np.sin(np.linspace(0, np.pi, 40))
            p = np.stack([np.cos(a) * r, np.sin(a) * r * np.sin(tilt) + .010 * np.sin(a * 3), np.sin(a) * r * .75], 1)
            write(g, [beam(p, .0060 * k + .0004, x, MINT) for x in ((0, 0, 1), (0, 1, 0))] + [spark(p[j], .016, (0, 0, 1), (.8, 1, .7), .3 * j) for j in (8, 30)], f'yel{i}', translation=tip)
        write(g, [spark((0, 0, z[2] * .001), .105, z, (.30, .62, .32), .2) for z in Z], 'hale', translation=tip)
    if tier == 3:
        ends = ((1384, 24, .024), (1442, 65, .022), (1498, 141, .030), (1392, 142, .020), (1394, 210, .022), (1488, 226, .030), (1420, 300, .022))
        write(g, [spark(w.at(a, b) + np.array(z) * .012, r, z, ICE, i * .13) for i, (a, b, r) in enumerate(ends) for z in Z] + [spark(w.at(100, 180) + np.array(z) * .026, .032, z, (.35, .72, .4), .4) for z in Z], 'isik')
    if tier == 4:
        s, r, net = .1005, np.random.default_rng(8), []
        for k in range(5):
            q = unit(r.normal(size=3))
            u = unit(np.cross(q, r.normal(size=3)))
            v, a = np.cross(q, u), np.linspace(0, 2.4, 14)
            p = (u * np.cos(a)[:, None] + v * np.sin(a)[:, None]) * s
            net.append(beam(p, .0013, p, WARM, (k * .2, k * .2 + 1)))
            net += [spark(p[i] * 1.02, z, p[i], (1, .88, .62), i * .07 + k * .2) for i, z in ((0, .018), (4, .026), (9, .020), (13, .015))]
        write(g, net, 'harita', translation=tip)
        write(g, [spark(np.array(z) * .110, .100, z, WARM, 0) for z in Z] + [spark(np.array(z) * .109, .185, z, (.42, .26, .52), .5) for z in Z], 'hale', translation=tip)
        for i, r0 in enumerate((.262, .235)):
            a = np.linspace(0, TAU, 80)
            p = np.stack([np.cos(a) * r0, 0 * a, np.sin(a) * r0], 1)
            write(g, [beam(p, .0024, x, WARM, (0, 2)) for x in ((0, 1, 0), p)] + [spark(p[j], z, x, (1, .85, .55), j / 80) for j, z in ((4, .018), (30, .026), (52, .016), (66, .022)) for x in ((0, 0, 1), (1, 0, 0))], f'yorunge{i}', translation=tip)
