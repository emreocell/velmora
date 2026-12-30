"""Yayın dört kademesi: m-yay-12, m-yay-34-tasarim. Yay yz düzleminde, kiriş +z'de; çekilince her nokta aynı ana eğriyle bükülür (morph)."""
import copy

from asa import inflate, leaves, shaft, split, steady, without
from isik import WARM, WHITE, beam, constellation, sheet, spark, write
from kilic import Sword, clean, dome, segment
from motor import *

BRACE, DRAW = .165, .54                   # kirişin kurulu ve tam çekili yeri (weapons.ts ile aynı)
UP = np.array([1.0, 0, 0])
REST = [(0, 0), (.09, -.010), (.22, -.012), (.36, .030), (.48, .095), (.58, .160), (.66, .200)]
PULLED = [(0, 0), (.09, -.006), (.21, .014), (.33, .088), (.42, .182), (.485, .275), (.535, .345)]
GOLD = dict(metal=1.0, rough=.28)


def spine(d):
    return spline([(0, y, z) for y, z in (REST if d == 0 else PULLED)], 160)


def bend(P):
    """Kurulu yaydaki noktaları çekili yaya taşır: ana eğriye göre uzaklığını korur."""
    a, b = spine(0), spine(1)
    s = np.where(P[:, 1] < 0, -1, 1)
    q = P * np.stack([0 * s, s, 1 + 0 * s], 1)
    i = np.argmin(((q[:, None] - a[None]) ** 2).sum(2), 1)
    fa, fb = unit(np.gradient(a, axis=0)), unit(np.gradient(b, axis=0))
    off = q - a[i]
    along, out = (off * fa[i]).sum(1), off[:, 2] * fa[i, 1] - off[:, 1] * fa[i, 2]
    r = b[i] + fb[i] * along[:, None] + np.stack([0 * out, -fb[i, 2], fb[i, 1]], 1) * out[:, None]
    k = smooth(.04, .12, np.abs(P[:, 1]))[:, None]
    r[:, 1] *= s
    r[:, 0] = P[:, 0]
    return P * (1 - k) + r * k


def bend_normals(p, n):
    e = 2e-3
    m = unit(bend(p + n * e) - bend(p))
    return m


class Bow(Sword):
    """Yatay sayfa: a sağa = +y, b aşağı = +z (kirişe doğru), t = x. `deep`: kiriş tam BRACE'e otursun diye z payı; kalınlık değişmez."""

    def __init__(self, pic, grip_row, side_row, middle, scale, deep):
        pic.centre = grip_row
        self.pic, self.cy, self.sy, self.middle, self.s, self.deep = pic, grip_row, side_row, middle, scale, deep
        self.parts, self.sway = [], None

    def y(self, a):
        return (a - self.middle) * self.s

    def lift(self, m, axis=None):
        """Satırdan z'ye: gövdenin ekseni `deep` ile gerilir, eksenden sapma olduğu gibi kalır."""
        c = np.interp(m.p[:, 0], *self.sway) - self.cy if self.sway is not None else 0
        return (c * self.deep + (m.p[:, 1] - c)) * self.s

    def place(self, m):
        p = np.column_stack([m.p[:, 2] * self.s, self.y(m.p[:, 0]), self.lift(m)])
        return m.moved(p, m.n[:, [2, 0, 1]], False)


def rope(points, r, chart, sides=6, turns=60):
    """Burgulu ip: iki kiriş yarısı ya da asma bağı."""
    p = np.asarray(points, float)
    d = unit(np.gradient(p, axis=0))
    u = unit(np.cross(d, UP + [0, .01, .02]))
    v = np.cross(d, u)
    ang = np.linspace(0, TAU, sides + 1)
    P = p[:, None] + r * (np.cos(ang)[None, :, None] * u[:, None] + np.sin(ang)[None, :, None] * v[:, None])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    W, H = chart.size
    uv = np.column_stack([np.repeat(np.clip(s / max(s[-1], 1e-6), 0, 1) * (W - 2) + 1, sides + 1), np.tile(ang / TAU * (H - 2) + 1, len(p))])
    q, F = P.reshape(-1, 3), grid_faces(len(p), sides + 1)
    n = unit(q - np.repeat(p, sides + 1, 0))
    t = q[F]
    if (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * n[F[:, 0]]).sum() < 0:
        F = F[:, ::-1]
    return Mesh(q, F, n, chart, uv)


def cord_chart(pic, x0, x1, row, half, width=512):
    x, y = np.meshgrid(np.linspace(x0, x1, width), np.linspace(row - half * .8, row + half * .8, 10))
    return Chart(sample(pic.rgb, x, y), 0.0, .75, 0.0, 0.0, 'mat')


def strings(nock, chart, r):
    """Kiriş: kurulu ve çekili iki hali, aynı köşelerle."""
    e = np.array([0, *nock])
    e1 = bend(e[None])[0]
    t = np.linspace(0, 1, 6)[:, None]
    half = lambda end, d, s: rope(end * [1, s, 1] + (np.array([0, 0, BRACE + (DRAW - BRACE) * d]) - end * [1, s, 1]) * t, r, chart)
    return [half(e, 0, s) for s in (1, -1)], [half(e1, 1, s) for s in (1, -1)]


def arrow(tier, w, shaft_chart, tip_part, feather):
    """Ok: ucu -z'de, kiriş yuvası kökte. Tüyleri üç ayrı kalın levha."""
    L, out = .66, []
    m = rope(np.linspace((0, 0, -.004), (0, 0, -L), 6), .0036 + .0005 * (tier > 2), shaft_chart, 7)
    out.append(m)
    for turn in (0, np.pi / 2):
        c, s = np.cos(turn), np.sin(turn)
        R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
        out.append(tip_part.moved(tip_part.p @ R.T + [0, 0, -L + .012], tip_part.n @ R.T))
    for q in range(3):
        a = TAU * q / 3 + .5
        d = np.array([np.cos(a), np.sin(a), 0])
        R = np.stack([np.cross(d, (0, 0, 1)), d, np.array([0, 0, 1.0])], 1)
        out.append(feather.moved(feather.p @ R.T + d * .003, feather.n @ R.T))
    return out


def flat_part(m, scale, along, up, origin):
    """Resimdeki bir parçayı (a, b, t) silah uzayında kullanılır süs yapar: along/up/yan eksenlerine yerleştirir, metre."""
    p = (m.p - origin) * scale
    side = np.cross(along, up)
    R = np.stack([along, up, side], 1)
    n = m.n @ R.T
    q = p @ R.T
    t = q[m.f]
    flip = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * n[m.f[:, 0]]).sum() < 0
    return m.moved(q, n, bool(flip))


def quills(pic, box_, tall=2.2, budget=70):
    """Resimden tek tüy ya da ok parçası; kökü ayrı verilir."""
    m = clean(box_ & pic.solid, 1, 1)
    d = distance(m)
    H = tall * np.clip(d / d.max(), 0, 1) ** .6 + engrave(pic.light, m, 1.0)
    return plaque(pic, m, H, edge=.6, error=.5, budget=budget, tolerance=.8, metal=0, rough=.75, zone='mat')


def ammunition(tier):
    """Okun boyaları: sap 1. yayın ağacı (4'te gece), ucu kılıcın demiri ya da altını, tüyü kademenin kendi tüyü."""
    bow, sword = Picture('m-yay-12'), Picture('m-kilic-12' if tier < 4 else 'm-kilic-34')
    wood = cord_chart(bow, 170, 620, 331, 14, 400) if tier < 4 else cord_chart(sword, 600, 1000, 545, 12, 400)
    if tier == 1:
        blade_ = clean(sword.solid & sword.box(1330, 60, 1536, 220))
    else:
        sword = Picture('m-kilic-12') if tier < 4 else sword
        blade_ = clean(sword.solid & (sword.box(1330, 480, 1536, 640) if tier < 4 else sword.box(1330, 500, 1536, 640)))
    d = distance(blade_)
    tip = plaque(sword, blade_, 9 * np.clip(d / d.max(), 0, 1), edge=.4, error=.8, budget=40, tolerance=1.2, centre=0, **(dict(metal=.9, rough=.35)))
    lo, hi = tip.p.min(0), tip.p.max(0)
    tip = flat_part(tip, (.052 + .008 * (tier > 2)) / (hi[0] - lo[0]), np.array([0, 0, -1.0]), np.array([0, 1.0, 0]), np.array([lo[0], (lo[1] + hi[1]) / 2, 0]))
    vane = FEATHERS[1] if tier < 4 else FEATHERS[0]
    f = quills(bow, bow.poly(vane), 1.2, 50)
    a, b = np.array(vane[0], float), np.array(vane[len(vane) // 2], float)
    way = unit(b - a)
    turn = np.column_stack([(f.p[:, :2] + [0, bow.centre] - a) @ np.stack([way, [-way[1], way[0]]], 1), f.p[:, 2]])
    turn[:, 1] = np.maximum(turn[:, 1] + 6, 0)
    f = Mesh(turn, f.f, np.column_stack([f.n[:, :2] @ np.stack([way, [-way[1], way[0]]], 1), f.n[:, 2]]), f.chart, f.uv)
    f = flat_part(f, .115 / np.linalg.norm(b - a), np.array([0, 0, -1.0]), np.array([0, 1.0, 0]), np.array([0, 0, 0]))
    f = f.moved(f.p + [0, 0, -.018], f.n)
    return wood, tip, f


#: Sol püskülün tüyleri (m-yay-12): kökten uca ve geri.
FEATHERS = ([(343, 556), (334, 580), (340, 610), (360, 640), (397, 680), (398, 640), (384, 590), (362, 566)], [(371, 536), (386, 562), (404, 586), (430, 606), (453, 621), (450, 590), (434, 556), (404, 538)])


def selfbow():
    pic = Picture('m-yay-12')
    w = Bow(pic, 61, 330.5, 767, 1.24 / 1472, 1.0)
    seat = 204                                                # sarginin ortası; kiriş onun altından geçer
    w.deep = (BRACE / w.s - (217 - seat)) / (seat - 61)
    line = pic.box(150, 209, 1384, 225)
    body_mask = pic.solid & pic.box(0, 0, 1536, 240) & ~line
    cloth = lambda p: np.float32((p.hue > 28) & (p.hue < 45) & (p.sat < .52) & (p.val > .55) & (p.box(100, 0, 160, 864) | p.box(612, 0, 692, 864) | p.box(846, 0, 922, 864) | p.box(1376, 0, 1430, 864)))
    f = steady(edges(body_mask, 31, 1502, 20, 236, 0), 0, 1.6)
    a = np.linspace(32, 1502, 1460)
    mid, _ = f.at(a)
    slope = np.gradient(cv2.GaussianBlur(np.float32(mid).reshape(1, -1), (0, 0), 8).ravel(), a)
    _, half = f.at(a)
    path = np.column_stack([a, mid, half / np.sqrt(1 + slope ** 2)])
    w.sway = (a, mid)
    clear = without(pic, line)
    side = edges(pic.solid, 27, 1507, 296, 366, 1.4)
    w.add(body(clear, pic, None, side, 0, 0, 96, 13, (61, 330.5), path=path, stamp=1.8, raised=cloth, lift=1.6, metal=0, rough=.5))
    return w, (w.y(1382) - .004, BRACE), cord_chart(pic, 200, 1300, 217, 4), None


def hornbow():
    pic = Picture('m-yay-12')
    w = Bow(pic, 491, 775.5, 767.5, 1.146 / 1479, 1.0)
    seat = 622
    w.deep = (BRACE / w.s - (656 - seat)) / (seat - 491)
    yy, xx = np.mgrid[:pic.h, :pic.w]
    line = pic.box(140, 648, 1400, 664)
    tassels = pic.poly([(330, 512), (372, 508), (384, 520), (420, 536), (462, 600), (462, 628), (440, 640), (405, 690), (384, 676), (330, 600)]) | pic.poly([(1200, 512), (1160, 508), (1148, 520), (1112, 536), (1062, 600), (1062, 628), (1090, 640), (1126, 690), (1150, 676), (1206, 600)])
    body_mask = clean(pic.solid & pic.box(0, 400, 1536, 690) & ~line & ~tassels, 1, 1)
    cord = (pic.hue < 14) | (pic.hue > 345)
    red = lambda p: np.float32(((p.hue < 14) | (p.hue > 345)) & (p.sat > .55) & ~p.box(690, 0, 846, 864))
    gold = lambda p: np.float32(p.gold(.55) & (p.val > .5) & (p.box(100, 0, 170, 864) | p.box(490, 0, 690, 864) | p.box(846, 0, 1046, 864) | p.box(1350, 0, 1436, 864)))
    both = lambda p: np.maximum(red(p), gold(p))
    # Kolun ekseni: elle okunan orta çizgi, eni maskeye dik ölçülür.
    left = [(29, 526), (36, 560), (56, 588), (92, 610), (140, 620), (190, 606), (240, 566), (290, 516), (340, 476), (400, 450), (460, 446), (510, 458), (560, 480), (610, 493), (660, 495), (700, 491), (767.5, 490)]
    p = spline(left, 730)
    d = unit(np.gradient(p, axis=0))
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    k = np.arange(-60, 60, .5)
    hit = sample(np.float32(body_mask), p[:, :1] + n[:, :1] * k, p[:, 1:] + n[:, 1:] * k) > .5
    centre = len(k) // 2
    lo = np.array([k[centre - np.argmin(h[:centre + 1][::-1])] if not h[:centre + 1].all() else k[0] for h in hit])
    hi = np.array([k[centre + np.argmin(h[centre:])] if not h[centre:].all() else k[-1] for h in hit])
    soft = lambda v, s=3: cv2.GaussianBlur(np.float32(v).reshape(1, -1), (0, 0), s, borderType=cv2.BORDER_REPLICATE).ravel()
    lo, hi = soft(np.clip(lo, -34, -.6)), soft(np.clip(hi, .6, 34))
    q = p + n * ((lo + hi) / 2)[:, None]
    half = (hi - lo) / 2 * np.minimum(1, np.linspace(0, 20, len(p)) + .05)
    whole = np.vstack([np.column_stack([q, half]), np.column_stack([1535 - q[::-1, 0], q[::-1, 1], half[::-1]])[1:]])
    side = edges(pic.solid, 27, 1507, 738, 814, 1.4)
    order = np.argsort(whole[:, 0])
    clear = without(pic, line | tassels)
    w.sway = (whole[order, 0], whole[order, 1])
    w.add(body(clear, pic, None, side, 0, 0, 128, 14, (491, 775.5), path=whole, stamp=2.6, raised=both, lift=3.2, metal=gold, rough=.42))
    return w, (w.y(1392), BRACE), cord_chart(pic, 420, 1100, 656, 4), (w, pic)


def tassel(w, pic, small):
    """Boncuklu tüy püskülü: kök düğümde, -y aşağı. Resimdeki iki tüy, boncukları ve bağıyla."""
    k = w.s * (1.0 if not small else .8)
    root = np.array([352.0, 512.0])
    out = []
    for area, bead, depth in ((FEATHERS[0], (343, 545), .003), (FEATHERS[1], (371, 528), -.004)):
        a = np.array(area[0], float)
        f = quills(pic, pic.poly(area), 2.0, 90)
        out.append((f, depth))
        r = distance(pic.disc(*bead, 10.5))
        ball = plaque(pic, pic.disc(*bead, 10.5) & pic.solid, np.sqrt(np.maximum(0, 2 * r * 10.5 - r * r)), edge=.4, error=.5, budget=60, tolerance=.6, **GOLD)
        out.append((ball, depth))
    string = clean(pic.poly([(336, 508), (362, 508), (384, 516), (376, 524), (358, 520), (350, 540), (338, 540), (344, 520)]) & pic.solid, 0, 1)
    out.append((plaque(pic, string, inflate(string), edge=.4, error=.5, budget=60, metal=0, rough=.7, zone='mat'), 0))
    made = []
    for m, depth in out:
        q = m.p + [0, pic.centre, 0]
        p = np.column_stack([m.p[:, 2] * k + depth, -(q[:, 1] - root[1]) * k, (q[:, 0] - root[0]) * k * .62])
        nn = np.column_stack([m.n[:, 2], -m.n[:, 1], m.n[:, 0]])
        t = p[m.f]
        flip = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * nn[m.f[:, 0]]).sum() < 0
        made.append(m.moved(p, unit(nn), bool(flip)))
    return made


# --- 3 ve 4: parşömen üstündeki tasarım; dikey resim iki kat büyütülüp yatırılır, üst yarı kurulur, alt yarı aynasıdır ---
ZOOM = 2


class Upright(Picture):
    """Yatırılmış dikey yay: a yukarı, b kirişe doğru. Zemin, kenardan başlayıp koyu çizgide duran parşömendir."""

    def __init__(self, name, x0, x1, tolerance, holes=False):
        src = cv2.imread(str(REF / f'{name}.png'))[:, x0:x1]
        big = cv2.resize(src, None, fx=ZOOM, fy=ZOOM, interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
        big = np.clip(big + .5 * (big - cv2.GaussianBlur(big, (0, 0), 1.6)), 0, 255) / 255
        self.name, self.centre, self.x0 = name, 0.0, x0
        self.rgb = np.ascontiguousarray(np.transpose(big, (1, 0, 2))[:, ::-1])
        self.h, self.w = self.rgb.shape[:2]
        self.hue, self.sat, self.val = cv2.split(cv2.cvtColor(self.rgb, cv2.COLOR_BGR2HSV))
        lab = cv2.cvtColor(self.rgb, cv2.COLOR_BGR2LAB)
        self.light = lab[..., 0] / 100
        paper = np.median(np.concatenate([lab[:30].reshape(-1, 3), lab[-30:].reshape(-1, 3)]), 0)
        soft = cv2.GaussianBlur(lab, (0, 0), 1.0)
        like = (np.abs(soft - paper) * [.8, 1.3, 1.0]).max(2) < tolerance
        like = cv2.morphologyEx(like.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        n, label, stats, _ = cv2.connectedComponentsWithStats(like, connectivity=4)
        edge = np.unique(np.concatenate([label[0], label[-1], label[:, 0], label[:, -1]]))
        if holes:                                                  # altın kolların arasında kapanıp kalan zemin
            edge = np.union1d(edge, np.nonzero(stats[:, 4] > 700)[0])
        self.solid = ~np.isin(label, edge[edge > 0])

    def at(self, x, y):
        """Asıl resmin (x, y)si -> (a, b)."""
        return self.w - 1 - y * ZOOM, (x - self.x0) * ZOOM

    def area(self, points):
        return self.poly([self.at(*p) for p in points])

    def seed(self, x, y, rx, ry, angle):
        c, s = np.cos(np.radians(angle)), np.sin(np.radians(angle))
        return (*self.at(x, y), rx * ZOOM, ry * ZOOM, np.degrees(np.arctan2(c, -s)))


class HalfBow(Bow):
    """Üst yarı: a = -y yönünde artar. squash: bütün enine ölçü `deep` ile çarpılır (kanatlı yay)."""

    def __init__(self, pic, grip, scale, string, squash):
        a, b = pic.at(*grip)
        pic.centre = b
        super().__init__(pic, b, 0, a, scale / ZOOM, 1.0)
        self.deep = BRACE / ((pic.at(string, 0)[1] - b) * self.s)
        self.squash = squash

    def lift(self, m, axis=None):
        return m.p[:, 1] * self.s * self.deep if self.squash else super().lift(m)

    def point(self, x, y, t=0.0):
        a, b = self.pic.at(x, y)
        m = Mesh(np.array([[a, b - self.cy, t]]), np.zeros((0, 3), int), np.zeros((1, 3)), None, None)
        return np.array([t * self.s, self.y(a), self.lift(m)[0]])

    def pairs(self):
        """Yarıyı alta aynalar; kabza iki yarıya ortaktır."""
        top = [self.place(m) for m in self.parts]
        low = [m.moved(m.p * [1, -1, 1], m.n * [1, -1, 1], True) for m in top]
        return top + low

    def grip(self, x0, x1, y0, y1, half=.0165, **k):
        pic = self.pic
        a0, a1 = pic.at(0, y1)[0], pic.at(0, y0)[0]
        n = np.arange(int(a0), int(a1))
        e = Edge(n + .5, np.full(len(n), (x0 + x1) / 2 * ZOOM - pic.x0 * ZOOM), np.full(len(n), (x1 - x0) / 2 * ZOOM * 1.0))
        whole = copy.copy(pic)
        whole.solid = np.ones_like(pic.solid)
        m = body(whole, whole, e, e, a0, a1 - 1, 18, 12, (self.cy, self.cy), stamp=3.0, inset=.93, **k)
        r = half / self.s / ((x1 - x0) / 2 * ZOOM)
        return m.moved(m.p * [1, r, r], m.n)


GILT = [(978, 60, 62, 17, -80), (1002, 80, 62, 15, -70), (1013, 108, 56, 13, -57), (1013, 140, 44, 12, -42), (1002, 172, 42, 11, -30), (990, 195, 38, 10, -20), (975, 216, 36, 9, -12), (957, 236, 28, 8, -4), (940, 252, 26, 7, 5), (922, 262, 26, 7, 15)]
WHITES = [(940, 132, 34, 9, -65), (961, 120, 28, 8, -70), (955, 148, 36, 10, -55), (960, 165, 36, 10, -50), (955, 186, 36, 9, -40), (948, 205, 30, 9, -30), (940, 218, 28, 8, -20), (930, 232, 28, 8, -5), (913, 243, 26, 8, 10), (903, 257, 26, 8, 25), (893, 266, 24, 7, 30), (884, 273, 18, 7, 35),
          (921, 180, 26, 8, -65), (932, 185, 26, 7, -60), (918, 205, 26, 8, -45), (905, 222, 24, 8, -40), (890, 232, 24, 8, -35), (880, 250, 20, 9, -30), (876, 268, 16, 9, -20), (872, 290, 18, 10, -70)]


def cranebow():
    pic = Upright('m-yay-34-tasarim', 780, 1060, 9)
    w = HalfBow(pic, (868.5, 402), .00155, 995, True)
    ink = lambda p, m, k: engrave(p.light, m, k * ZOOM, 1.2, 9)
    string = pic.area([(989, 224), (1002, 224), (1002, 640), (989, 640)])
    solid = pic.solid & ~string & ~pic.area([(884, 294), (905, 285), (924, 277), (944, 270), (964, 257), (986, 239), (1006, 212), (1014, 240), (960, 296), (890, 322)])
    crest = clean(pic.area([(856, 199), (862, 183), (880, 164), (900, 148), (921, 132), (914, 150), (923, 139), (919, 158), (909, 176), (907, 191), (909, 192), (896, 216), (880, 236), (862, 256), (858, 261), (866, 243), (876, 222), (884, 205), (885, 190), (879, 177), (866, 184)]) & solid, 1, 2)
    neck = clean(pic.area([(822, 262), (826, 232), (834, 224), (850, 218), (868, 206), (881, 184), (886, 190), (884, 206), (870, 236), (856, 258), (849, 272), (850, 296), (862, 316), (872, 328), (846, 326), (830, 306), (826, 284), (833, 262)]) & solid & ~crest, 1, 2)
    beak = clean(pic.area([(793, 293), (828, 243), (838, 250), (836, 256), (822, 268)]) & solid, 0, 2)
    cuff = clean(pic.area([(827, 290), (834, 308), (850, 326), (852, 345), (848, 361), (849, 372), (886, 372), (884, 360), (894, 347), (880, 335), (879, 316), (888, 299), (907, 284), (888, 287), (874, 303), (869, 320), (858, 308), (849, 286), (849, 300), (860, 318), (872, 330), (850, 322), (838, 308)]) & solid, 1, 2)
    wing = clean(solid & pic.area([(846, 300), (850, 262), (876, 236), (905, 192), (918, 160), (930, 130), (950, 100), (965, 60), (948, 4), (1046, 20), (1050, 160), (1010, 215), (960, 262), (920, 292), (880, 300), (868, 322)]) & ~crest, 1, 2)
    # Gövde: kanadın altındaki ince et, tüylerin arasından boşluk görünmesin.
    d = distance(wing)
    w.add(plaque(pic, wing, 6 * np.clip(d / 16, 0, 1) ** .6, edge=.8, error=2.0, budget=70, tolerance=3.6, longest=160, metal=np.float32(pic.gold(.5)) * .8, rough=.6, zone='mat'))
    seeds = [pic.seed(*q) for q in GILT + WHITES]
    owner = segment(pic, seeds, wing, 1.5)
    for i in range(len(seeds)):
        m = clean(owner == i, 2, 2)
        if m.sum() < 160:
            continue
        gilt = i < len(GILT)
        d = distance(m)
        H = 5.5 * np.clip(d / d.max(), 0, 1) ** .55 + ink(pic, m, .9)
        a, b = seeds[i][:2]
        layer = (3 + 1.6 * (i % 3)) if gilt else (10 + 7 * (i >= len(GILT) + 12) + 1.8 * (i % 3))
        f = plaque(pic, m, H, edge=1.6, base=layer, both=False, sink=7, error=1.6, budget=16, tolerance=3.8 if gilt else 6.0, longest=110, metal=.85 if gilt else 0.0, rough=.35 if gilt else .75, zone='mat')
        w.add(join([f, f.mirror()]))
    w.add(plaque(pic, neck, np.minimum(inflate(neck), 30) + ink(pic, neck, 1.0), edge=1, error=1.8, budget=130, tolerance=2.0, metal=0, rough=.7, zone='mat'))
    w.add(plaque(pic, beak, inflate(beak, .9, True), edge=.8, error=1.0, budget=90, tolerance=1.2, **GOLD))
    w.add(plaque(pic, crest, 22 + 9 * dome(crest, 12, .8) + ink(pic, crest, 2.2), edge=16, error=2.0, budget=120, tolerance=2.0, **GOLD))
    w.add(plaque(pic, cuff, np.minimum(inflate(cuff, .9) * 1.1 + 6, 27) + ink(pic, cuff, 2.6), edge=5, error=2.0, budget=150, tolerance=2.8, **GOLD))
    grip = w.grip(856, 882, 369, 435, metal=lambda p: np.float32(p.gold(.5) & (p.val > .5)), rough=.6)
    parts = w.pairs() + [w.place(grip)]
    return w, parts, (w.point(995, 218)[1], BRACE), cord_chart_upright(pic, 995)


def cord_chart_upright(pic, x):
    a = np.linspace(pic.at(0, 560)[0], pic.at(0, 240)[0], 512)
    b = pic.at(x, 0)[1]
    u, v = np.meshgrid(a, np.linspace(b - 2.4, b + 2.4, 10))
    return Chart(sample(pic.rgb, u, v), 0.0, .75, 0.0, 0.0, 'mat')


STARS = [(1238, 273), (1262, 244), (1265, 206), (1298, 185), (1330, 168), (1337, 139), (1361, 132), (1373, 112)]


def starbow():
    pic = Upright('m-yay-34-tasarim', 1120, 1430, 9, True)
    w = HalfBow(pic, (1242.5, 403), .001537, 1383, False)
    ink = lambda p, m, k: engrave(p.light, m, k * ZOOM, 1.2, 9)
    axis = np.array([pic.at(*q) for q in ((1242, 420), (1242, 360), (1242, 320), (1245, 280), (1254, 235), (1278, 195), (1318, 155), (1352, 120), (1372, 88), (1378, 60), (1374, 30), (1340, 14), (1290, 6))])
    order = np.argsort(axis[:, 0])
    w.sway = (axis[order, 0], axis[order, 1])
    warm = np.float32(np.clip((pic.val - .80) * 5, 0, 1) * (pic.hue < 58) * (pic.sat > .12))
    dark = np.float32((pic.val < .55) & ((pic.hue > 200) | (pic.sat < .45)))
    limb = pic.area([(1367, 72), (1386, 74), (1388, 108), (1371, 136), (1336, 180), (1292, 226), (1270, 266), (1262, 300), (1264, 326), (1238, 330), (1229, 300), (1227, 262), (1238, 224), (1258, 184), (1292, 156), (1330, 128), (1354, 106), (1364, 86)])
    H = 26 * np.clip(distance(limb) / 20, 0, 1) ** .7 + ink(pic, limb, .8)
    w.add(plaque(pic, limb, H, edge=5, error=1.8, budget=200, tolerance=1.6, metal=np.float32(pic.gold(.45)) * .8, rough=.18, glow=warm, night=dark, zone='mat'))
    cuff = clean(pic.solid & pic.area([(1174, 330), (1186, 312), (1200, 304), (1206, 300), (1206, 258), (1216, 280), (1222, 296), (1232, 270), (1240, 280), (1238, 300), (1244, 312), (1243, 272), (1252, 296), (1264, 318), (1276, 338), (1300, 350), (1272, 358), (1264, 372), (1218, 372), (1206, 354), (1220, 344), (1214, 328), (1196, 318)]), 1, 3)
    w.add(plaque(pic, cuff, np.minimum(inflate(cuff) * 1.1, 32) + ink(pic, cuff, 2.4), edge=2, error=1.9, budget=330, tolerance=1.5, metal=np.float32(~(warm > .5)) * 1.0, rough=.28, glow=warm * pic.disc(*pic.at(1241, 348), 34)))
    horn = clean(pic.solid & pic.area([(1286, 11), (1300, 6), (1345, 10), (1378, 26), (1398, 46), (1412, 78), (1407, 100), (1400, 84), (1392, 104), (1386, 118), (1390, 138), (1383, 153), (1373, 141), (1379, 120), (1382, 100), (1376, 80), (1360, 72), (1350, 60), (1352, 44), (1340, 26), (1318, 15)]), 1, 3)
    pearl = pic.disc(*pic.at(1367.5, 53), 25)
    w.add(plaque(pic, horn, np.where(pearl, 14, np.minimum(inflate(horn) * 1.1, 26)) + ink(pic, horn, 2.0), edge=2, error=1.8, budget=280, tolerance=1.5, **GOLD))
    d = distance(pearl)
    w.add(plaque(pic, pearl, 14 + np.sqrt(np.maximum(0, 2 * 25 * d - d * d)) * .8, edge=12, error=1.0, budget=120, tolerance=1.0, metal=.1, rough=.05, glow=.2, zone='mat'))
    grip = w.grip(1227, 1259, 370, 437, metal=lambda p: np.float32(p.gold(.45) & (p.val > .45)), rough=.6)
    parts = w.pairs() + [w.place(grip)]
    return w, parts, (w.point(1383, 150)[1], BRACE)


def sight(w):
    """Kabzanın önündeki altın yay ve nişan yıldızı."""
    pic = w.pic
    gold = Chart(sample(pic.rgb, *np.meshgrid(np.linspace(pic.at(0, 372)[0], pic.at(0, 359)[0], 40), np.linspace(pic.at(1222, 0)[1], pic.at(1262, 0)[1], 24))), 1.0, .3, 0.0, 0.0, 'metal')
    a = np.linspace(np.pi * .5, np.pi * 1.5, 26)
    arc = rope(np.stack([0 * a, np.sin(a) * .106, np.cos(a) * .092 - .010], 1), .0030, gold, 6)
    c = pic.at(1169, 402.5)
    tips = [(1134, 402.5), (1207, 402.5), (1169, 380), (1169, 425), (1158, 391), (1181, 391), (1158, 414), (1181, 414)]
    s = star(pic, c, [pic.at(*q) for q in tips], 9, 10, 2, w.cy, glow=.7, metal=.9, rough=.2)
    k = .034 / (36 * ZOOM)
    p = (s.p - [c[0], c[1] - w.cy, 0]) * k
    flat = s.moved(np.column_stack([p[:, 2], p[:, 0], p[:, 1]]) + [0, 0, -.102], s.n[:, [2, 0, 1]])
    front = s.moved(np.column_stack([-p[:, 1], p[:, 0], p[:, 2]]) + [0, 0, -.102], np.column_stack([-s.n[:, 1], s.n[:, 0], s.n[:, 2]]))
    return [arc, flat, front]


def star_lights(g, w, nock):
    """Yelken, takımyıldız ve ışıktan kiriş; hepsi yayla birlikte bükülür."""
    mirror = lambda q: np.asarray(q) * [1, -1, 1]
    out, size = [], (.012, .018, .016, .020, .018, .022, .016, .018)
    path = [w.point(*q) for q in STARS]
    lift = .0225
    edge = spline([w.point(*q) for q in ((1212, 250), (1180, 276), (1163, 292), (1170, 234), (1202, 186), (1256, 150), (1320, 124))], 30)
    root = spline([w.point(*q) for q in ((1224, 270), (1226, 256), (1230, 238), (1242, 212), (1262, 178), (1298, 150), (1338, 122))], 30)
    for flip in (False, True):
        f = mirror if flip else np.asarray
        out += constellation([f(q) for q in path], size, UP, lift, WARM, .0011)
        rows = np.stack([f(edge * (1 - k) + root * k + np.array([.010 * np.sin(np.pi * k), 0, 0])) for k in np.linspace(0, 1, 5)], 1)
        out.append(sheet(rows, 'sail', UP, (.92, .84, 1), np.repeat(np.linspace(0, 1, 30), 5)))
        out += [beam(f(edge), .0038, x, (1, .80, .42)) for x in (UP, -UP)]
    body_count = sum(len(q.p) for q in out)
    e = np.array([0, *nock])
    e1, t = bend(e[None])[0], np.linspace(0, 1, 9)[:, None]
    ray = lambda end, d, x: [beam(end * [1, s, 1] + (np.array([0, 0, BRACE + (DRAW - BRACE) * d]) - end * [1, s, 1]) * t, .0062, x, (1, .84, .5), (0, 1.5)) for s in (1, -1)]
    faces = (UP, -UP, np.array([0, 0, 1.0]))
    on, off = ([q for x in faces for q in ray(end, d, x)] for end, d in ((e, 0), (e1, 1)))
    p = np.concatenate([q.p for q in out])
    write(g, out + on, 'isik', target=np.vstack([bend(p[:body_count]), np.concatenate([q.p for q in off])]))
    write(g, [spark((0, 0, 0), .075, x, (1, .86, .55), .2) for x in (UP, -UP, np.array([0, 0, 1.0]), np.array([0, 0, -1.0]))], 'parilti', translation=(0, 0, -.102))


def models():
    out = []
    for tier, make in enumerate((selfbow, hornbow), 1):
        w, nock, cord, hang = make()
        out.append(assemble(tier, [w.place(m) for m in w.parts], nock, cord, hang))
    _, parts, nock, cord = cranebow()
    out.append(assemble(3, parts, nock, cord))
    w, parts, nock = starbow()
    out.append(assemble(4, parts, nock, None, lights=lambda g: star_lights(g, w, nock), extra=[('nisan', sight(w), None)]))
    return out


def assemble(tier, parts, nock, cord, hang=None, lights=None, extra=()):
    a, b = strings(nock, cord, .0016) if cord else ([], [])
    count = sum(len(m.p) for m in parts)
    end = np.concatenate([m.p for m in b]) if b else np.zeros((0, 3))
    end_n = np.concatenate([m.n for m in b]) if b else np.zeros((0, 3))

    def target(p, n):
        if len(p) != count + len(end):
            return bend(p), bend_normals(p, n)
        return np.vstack([bend(p[:count]), end]), np.vstack([bend_normals(p[:count], n[:count]), end_n])
    nodes = [('yay', parts + a, None)]
    if hang:
        w, pic = hang
        for i, s in enumerate((1, -1)):
            p = np.array([.004, s * abs(w.y(352)), w.lift(Mesh(np.array([[352, 512 - w.cy, 0.0]]), np.zeros((0, 3), int), np.zeros((1, 3)), None, None))[0]])
            nodes.append((f'tuy{i}', tassel(w, pic, s < 0), p, dict(to=bend(p[None])[0].round(5).tolist())))
    nodes += list(extra)
    nodes.append(('ok', arrow(tier, None, *ammunition(tier)), [0, 0, BRACE]))
    return dict(file=f"yay{tier if tier > 1 else ''}", nodes=nodes, bend=target, lights=lights, tip=(0, 0, -.52))
