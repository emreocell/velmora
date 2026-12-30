"""Ayna Koyu dükkânı: üç kemerli revak, çizgili tente, kemerli üst sofa, köşesinde kırmızı kubbeli kule."""
from bolge import *

RED, CREAM = (74, 88, 216), (152, 200, 236)
SCALLOPS = (552, 580, 613, 651, 688, 722, 756, 790, 827, 864, 905, 950, 991, 1030, 1067, 1105, 1147, 1187, 1225, 1268, 1308, 1345)
RED_ONES = {0, 2, 4, 6, 8, 10, 12, 13, 15, 18, 20}
BOARD = [(822, 742), (828, 714), (846, 704), (905, 701), (960, 697), (1000, 697), (1042, 710), (1080, 721), (1110, 713), (1134, 702), (1150, 712), (1154, 738), (1145, 760), (1152, 788), (1147, 814), (1100, 814), (1050, 817), (1000, 825), (950, 832), (880, 825), (823, 825), (827, 800), (821, 772)]
HANGING = [(543, 665), (556, 645), (556, 628), (600, 627), (640, 624), (690, 636), (728, 640), (732, 655), (741, 680), (732, 705), (728, 730), (690, 730), (645, 733), (600, 722), (556, 723), (552, 700)]
BEAMS = [[(1160, 752), (1500, 738), (1500, 776), (1160, 790)], [(1180, 795), (1500, 780), (1500, 803), (1180, 815)], [(1530, 725), (1700, 762), (1700, 785), (1530, 760)], [(1530, 775), (1725, 815), (1725, 838), (1530, 800)], [(740, 385), (1490, 290), (1490, 305), (740, 398)]]


def striped(raw, filled, w, h):
    """Tentenin çizgileri: araları dilimlerin resimdeki yeri, bezi resmin temiz bezi."""
    bez = kart.quilt([filled[890:918, x0 + 4:x1 - 4] for x0, x1 in ((905, 950), (1105, 1147), (864, 905), (1147, 1187))], w, h, 20)
    bez = bez / cv.GaussianBlur(bez, (0, 0), 5)
    edge = np.array([(u - SCALLOPS[0]) / (SCALLOPS[-1] - SCALLOPS[0]) for u in SCALLOPS]) * w
    out = np.zeros((h, w, 3), 'float32')
    for i, (a, b) in enumerate(zip(edge, edge[1:])): out[:, round(a):round(b)] = RED if i in RED_ONES else CREAM
    out = cv.GaussianBlur(out, (0, 0), .8)
    for a in edge[1:-1]: out[:, max(0, round(a) - 1):round(a) + 1] *= .93
    return out * bez * np.linspace(.94, 1.06, h)[:, None, None]


class ShopHouse(Yapi):
    name = 'koy-dukkan'
    camera = Camera.corner((2560, 1446), 3028, 29.9, 1042, 1525, 1358, 20)
    crop, grow, slack = (470, 34, 2062, 1400), .92, .3
    stain, share = .62, .1
    donors = [(715, 1284, 54, 58), (556, 1212, 58, 64), (870, 1222, 58, 60), (862, 1300, 66, 50), (1112, 1326, 64, 58), (1290, 1330, 66, 50), (1290, 1226, 70, 28), (1240, 1224, 60, 28), (730, 1214, 60, 28), (1495, 1218, 70, 44), (1490, 1282, 76, 46), (1800, 1138, 60, 34), (1838, 1176, 56, 44), (1828, 1106, 56, 34),
              (1490, 1108, 60, 34), (768, 1284, 34, 34), (1260, 1282, 58, 34), (1184, 1282, 50, 44), (1478, 1145, 66, 60)]
    swatches = {
        'plaster': (0, 1676, 1000, 368, 130, calm(grain([(1786, 800, 1862, 876), (1790, 772, 1852, 832)], block=36), .8, (226, 220, 227))),
        'pano': (1598, 0, 450, 200, 160, lambda raw, filled, w, h: kart.warp(filled, [(556, 642), (726, 652), (726, 718), (558, 710)], w, h)),
        'under': (1598, 344, 450, 250, 80, roofing([[(1010, 270), (1200, 238), (1130, 330), (930, 360)], [(1200, 232), (1450, 190), (1400, 285), (1140, 328)], [(1010, 270), (1200, 238), (1130, 330), (930, 360)]])),
        'wood': (1598, 598, 450, 160, 150, strips(BEAMS, 40)),
        'stone': (1004, 1676, 1040, 368, 170, calm(grain([(846, 1120, 892, 1184), (1132, 1110, 1190, 1186), (1456, 1198, 1520, 1240), (846, 1212, 900, 1262), (1466, 1120, 1510, 1186)], block=30), .6, (176, 193, 210))),
        'ic': (1598, 966, 150, 140, 80, flat((98, 122, 156), .16)),
        'kasa': (1752, 966, 66, 140, 100, lambda raw, filled, w, h: kart.warp(filled, [(1348, 1326), (1430, 1338), (1430, 1390), (1348, 1378)], w, h)),
        'dark': (1822, 966, 224, 66, 200, flat((58, 54, 52), .16)),
        'glow': (1822, 1036, 110, 70, 160, flat((58, 168, 246), .14)),
        'glass': (1936, 1036, 110, 70, 160, lambda raw, filled, w, h: kart.warp(filled, [(1752, 622), (1789, 622), (1789, 678), (1752, 678)], w, h)),
        'cloth': (1598, 1110, 450, 120, 100, striped),
        'kubbe': (1598, 1234, 220, 126, 100, calm(grain([(1730, 475, 1770, 520), (1800, 460, 1880, 520), (1770, 455, 1830, 500)], block=26))),
        'hasir': (1822, 1234, 224, 60, 160, grain([(668, 1150, 760, 1190), (1210, 1198, 1300, 1216)], block=16)),
        'limon': (1822, 1298, 72, 62, 160, flat((40, 196, 238), .1)),
        'rope': (1898, 1298, 72, 62, 200, flat((96, 142, 180), .2)),
        'moss': (1974, 1298, 72, 62, 200, flat((44, 118, 104), .3)),
        'blue': (1336, 1370, 256, 56, 160, flat((52, 82, 122), .16)),
        'mortar': (1598, 1364, 450, 64, 130, flat((128, 146, 160), .1)),
    }
    shelf = (0, 1370, 1330, 302)
    plants = {
        'salkim1': ((733, 398, 836, 548), dict()), 'salkim2': ((768, 652, 1002, 852), dict()), 'salkim3': ((1152, 672, 1312, 836), dict()), 'salkim4': ((1284, 626, 1546, 906), dict()),
        'asma1': ((590, 736, 738, 868), dict()), 'asma2': ((1396, 312, 1452, 366), dict()), 'asma3': ((1058, 680, 1108, 722), dict()),
        'salkim5': ((1198, 722, 1258, 834), dict()), 'salkim6': ((1434, 686, 1488, 792), dict()), 'salkim7': ((1364, 650, 1424, 786), dict()),
        'balik1': ((648, 1080, 802, 1152), dict(mode='zemin', shape=[(655, 1098), (690, 1090), (720, 1080), (748, 1084), (782, 1084), (802, 1094), (770, 1130), (700, 1150), (668, 1140)])),
        'balik2': ((752, 1116, 838, 1172), dict(mode='zemin', shape=[(754, 1156), (790, 1126), (826, 1118), (838, 1126), (838, 1148), (800, 1170), (768, 1168)])),
        'yesil': ((500, 1224, 608, 1262), dict(lift=1.2)), 'cim1': ((1810, 1256, 1874, 1302), dict(lift=1.2)), 'cim2': ((1960, 1212, 2010, 1262), dict(lift=1.2)),
        'dal': ((1278, 1134, 1312, 1168), dict(lift=1.1)),
    }
    erase = ((735, 395, 840, 760), (735, 640, 1000, 700), (1290, 620, 1545, 910), (590, 736, 738, 868), (1390, 310, 1456, 370))
    erase_shapes = ([(770, 572), (800, 572), (800, 684), (770, 684)], [(1455, 890), (1470, 890), (1470, 985), (1455, 985)])
    texture = (1716, 800, 1772, 930)
    LEFT, WEST, DEEP, REAR = -8.55, -6.42, 5.2, 7.15      # alt kat, üst kat, gövde derinliği, arka kanat
    DECK, EAVE, RIDGE, TOP = 4.56, 7.12, 9.15, 2.6
    TOWER = np.array([.5, 4.1, 0])

    @classmethod
    def timber(cls, raw):
        hue, sat, val = cv.split(cv.cvtColor(cv.GaussianBlur(raw, (0, 0), 2).astype('float32') / 255, cv.COLOR_BGR2HSV))
        return (hue > 4) & (hue < 38) & (sat > .3) & (val < .82)

    def build(self):
        self.center = np.array([-3.6, 2.6, 0])
        self.moving = {}
        self.arcade()
        self.porch()
        self.base()
        self.beams()
        self.loggia()
        self.upper()
        self.roof()
        self.lean()
        self.tower()
        self.quoins()
        self.awning()
        self.signs()
        self.goods()
        self.yard()
        self.green()

    # --- kemerler ------------------------------------------------------------
    def pierced(self, a, b, low, high, holes, thick, kind='plaster', feet=None):
        """a'dan b'ye duvar; `holes`: (sol, sağ, üzengi, kemer boyu, eşik) metre. `feet` aradaki ayakların dibi."""
        d, n = unit(b - a), unit(np.cross(b - a, Z))
        holes = [(s0 - .05, s1 + .05, spring, rise + .05, sill) for s0, s1, spring, rise, sill in holes]
        size, steps = np.linalg.norm(b - a), 3 if self.far else 9
        spots = [0, *(v for h in holes for v in h[:2]), size]
        feet = feet or [low] * (len(holes) + 1)
        at = lambda s, z, k=0: a + d * s + Z * z - n * thick * k
        for back in (0, 1):
            put = lambda corner, nx, nz: self.grid(corner, 1 if self.far else nx, 1 if self.far else nz, kind if not back else self.inner, out=n * (1 - 2 * back), soft=.4)
            for i, foot in enumerate(feet):
                s0, s1 = spots[2 * i], spots[2 * i + 1]
                if s1 - s0 > .02: put(lambda u, v: at(mix(s0, s1, u), mix(foot, high, v), back), max(1, round((s1 - s0) / .8)), max(2, round((high - foot) / .6)))
            for s0, s1, spring, rise, sill in holes:
                arc = lambda t: (mix(s0, s1, (1 - cos(pi * t)) / 2), spring + rise * sin(pi * t))
                p = [at(*arc(k / steps), back) for k in range(steps + 1)] + [at(arc(k / steps)[0], high, back) for k in range(steps + 1)]
                self.add(p, [(k, k + 1, steps + k + 2, steps + k + 1) for k in range(steps)], kind if not back else self.inner, out=n * (1 - 2 * back), soft=.4)
                if sill > low: put(lambda u, v: at(mix(s0, s1, u), mix(low, sill, v), back), 2, 1)
        for (s0, s1, spring, rise, sill) in holes:
            path = [(s0, sill), *((mix(s0, s1, (1 - cos(pi * k / steps)) / 2), spring + rise * sin(pi * k / steps)) for k in range(steps + 1)), (s1, sill)]
            middle = at((s0 + s1) / 2, spring, .5)
            for p, q in zip(path, path[1:]):
                f = [at(*p, 0), at(*q, 0), at(*q, 1), at(*p, 1)]
                self.add(f, [(0, 1, 2, 3)], 'stone', out=middle - np.mean(f, 0), soft=.3)

    inner = 'ic'

    def ring(self, a, b, hole, wide, count, thick=.16, lift=.05, trim=(9, 9), key='kemertas'):
        """Kemerin üzengiden üzengiye taşları; `trim` komşu kemere değen yerde dış kenarı keser."""
        d, n = unit(b - a), unit(np.cross(b - a, Z))
        s0, s1, spring, rise, _ = hole
        mid, half = (s0 + s1) / 2, (s1 - s0) / 2
        def at(t, k):
            s = -(half + wide * k) * cos(pi * t)
            return a + d * (mid + max(-half - trim[0], min(half + trim[1], s))) + Z * (spring + (rise + wide * k) * sin(pi * t)) + n * lift
        if self.far: count = 3
        for i in range(count):
            t0, t1 = (i + .015) / count, (i + .985) / count
            face = [at(t0, 1), at(t1, 1), at(t1, -.03), at(t0, -.03)]
            if self.far: self.slab(face, -n * thick, 'stone', key=key)
            else: self.block(face, -n * thick, 'stone', round_=.1, bulge=.018, key=key)

    def pier(self, x0, x1, y0, y1, courses, kind='stone', key='ayak', bevel=.03):
        """Üst üste taş bloklardan ayak; `courses`: (alt, üst, taşma)."""
        for z0, z1, over in ([(courses[0][0], courses[-1][1], 0)] if self.far else courses):
            self.slabs(np.array([(x0 + x1) / 2, (y0 + y1) / 2, z0]), x1 - x0 + 2 * over, y1 - y0 + 2 * over, z1 - z0, kind, key + str(round(z0 * 10)), bevel=bevel)

    FRONT = ((-7.5, -5.71, 2.05, .86, .74), (-5.18, -3.12, 2.05, .92, .28), (-2.54, -.94, 2.05, .82, .74))
    SIDE = (.55, 2.3, 2.05, .88, .9)

    def arcade(self):
        """Zemin kat: önde üç, yanlarda birer kemer; arkası dükkân."""
        self.group = 'duvar'
        l, d = X * self.LEFT, Y * self.DEEP
        o = np.zeros(3)
        shift = lambda holes: [(s0 - self.LEFT, s1 - self.LEFT, *r) for s0, s1, *r in holes]
        self.pierced(l, o, 0, 3.72, shift(self.FRONT), .42)
        self.pierced(o, d, 0, 3.72, [self.SIDE], .42)
        west = [(self.DEEP - self.SIDE[1], self.DEEP - self.SIDE[0], *self.SIDE[2:])]
        self.pierced(l + d, l, 0, 3.6, west, .42)
        self.group = 'kemer'
        for i, hole in enumerate(shift(self.FRONT)): self.ring(l, o, hole, .33, 8 if i == 1 else 7, trim=((.26, .265), (.265, .28), (.28, .3))[i])
        if not self.far:
            self.ring(o, d, self.SIDE, .32, 7)
            self.ring(l + d, l, west[0], .32, 5)
        self.group = 'ayak'
        rows = lambda *z: [(a, b, c) for a, b, c in z]
        shaft = ((.98, 1.55, 0), (1.55, 2.02, .005))
        for x0, x1 in ((-5.71, -5.18), (-3.12, -2.54)): self.pier(x0, x1, -.07, .37, rows((.0, .5, .1), (.5, .98, .06), *shaft, (2.02, 2.24, .09)))
        for x0, x1 in ((-8.0, -7.5), (-.94, -.52)): self.pier(x0, x1, -.06, .37, rows((.72, .98, .05), *shaft, (2.02, 2.24, .08)))
        for x0, x1 in ((-.46, .06), (self.LEFT - .06, self.LEFT + .46)):
            for y0, y1 in ((.12, .55), (2.3, 2.74)): self.pier(x0, x1, y0, y1, rows((.88, 1.1, .03), (1.1, 1.6, 0), (1.6, 2.02, .005), (2.02, 2.24, .07)), key='yanayak', bevel=.03 if x0 > -1 and y0 > 1 else 0)

    def porch(self):
        """Revakın içi: döşeme, tavan, dükkânın karanlık duvarı, tezgâhlar."""
        self.group = 'ic'
        l, y = self.LEFT, 2.62
        self.grid(lambda u, v: np.array([mix(l + .4, -.4, u), mix(-.1, y, v), .28]), 1 if self.far else 5, 1 if self.far else 2, 'stone', out=Z)
        self.grid(lambda u, v: np.array([mix(l + .4, -.4, u), mix(.4, y, v), 3.55]), 1 if self.far else 4, 1 if self.far else 2, 'ic', out=-Z)
        self.grid(lambda u, v: np.array([mix(l + .4, -.4, u), y, mix(.28, 3.55, v)]), 1 if self.far else 4, 1 if self.far else 2, 'ic', out=-Y)
        if self.far: return
        for x in (-7.2, -5.6, -4., -2.4, -.95): self.beam((x, .42, 3.45), (x, y, 3.45), .18, .2, Z, 1, 0, auto=False)
        # Dükkân kapısı ve iki raf.
        arch = [(-.5, 0), (-.5, 1.65), (-.36, 1.98), (0, 2.12), (.36, 1.98), (.5, 1.65), (.5, 0)]
        for k, dy, kind in ((1.24, .03, 'stone'), (1., .08, 'wood')): self.loft([[np.array([-4.35 + p * k, y - t, .28 + q * (1 + .1 * (k > 1))]) for p, q in arch] for t in (dy, -.05)], kind, auto=False)
        for x0, x1 in ((-7.6, -5.9), (-2.8, -.9)):
            for z in (1.45, 1.95, 2.45): self.beam((x0, y - .16, z), (x1, y - .16, z), .3, .06, Z, 1, 0, auto=False)
            for x in (x0, x1): self.beam((x, y - .16, .28), (x, y - .16, 2.75), .1, .28, X, 1, 0, auto=False)
            for i in range(4):
                r, h = self.r(.07, .12), self.r(.16, .3)
                self.lathe(np.array([mix(x0, x1, (i % 2 + .6 + self.r(-.15, .15)) / 2.2), y - .17, (1.48, 1.98)[i // 2]]), [(r * .8, 0), (r, h * .5), (r * .5, h * .9)], 5, ('hasir', 'blue', 'glass')[i % 3], auto=False)
        for x, w, z, d in ((-4.72, .8, 1.02, 1.25), (-1.7, 1.2, 1.25, 2.25), (-7.1, 1.1, 1.15, 2.2)):
            self.crate(np.array([x, d, .28]), w, .6, z - .28, auto=False)
            if x != -4.72: self.heap(np.array([x, d, z - .06]), w * .8, .42, 4)
        self.curtain('yesil', np.array([-4.72, 1.25, 1.0]), X, .8, .3, -Y, 2)
        pole = np.array([-1.55, .9, 2.75])
        self.tube(pole - X * .75, pole + X * .75, .03, 5, kind='wood', auto=False)
        self.lathe(pole - Z * .62, [(.17, 0), (.13, .2), (.04, .44), (.05, .6)], 6, 'moss', auto=False)
        self.lathe(np.array([.0, 1.15, .92]) + X * -.2, [(.2, 0), (.24, .12), (.2, .2)], 7, 'plaster', auto=False)

    def base(self):
        """Tezgâh altı duvarları, köşe tabanları, basamaklar."""
        self.group = 'tezgah'
        out = -.3
        for a, b, n in ((-8.06, -5.62, 4), (-3.2, -.72, 4)):
            cut = np.linspace(a, b, (1 if self.far else n) + 1)
            for s, e in zip(cut, cut[1:]): self.steps([np.array([(s + .01, out - .06, .9), (e - .01, out - .06, .9), (e - .01, out - .06, .68), (s + .01, out - .06, .68)])], Y * .78, key='tezgah')
            self.grid(lambda u, v: np.array([mix(a + .05, b - .05, u), out + .05, .72 * v]), 1 if self.far else 6, 1 if self.far else 3, 'stone', out=-Y)
            for x in (a + .05, b - .05): self.add([(x, out + .05, 0), (x, 0, 0), (x, 0, .72), (x, out + .05, .72)], [(0, 1, 2, 3)], 'stone', out=X * (1 if x == b - .05 else -1))
        for x in (0, self.LEFT):
            s = 1 if x == 0 else -1
            self.steps([np.array([(x + s * .1, y0, .92), (x + s * .1, y1, .92), (x + s * .1, y1, .7), (x + s * .1, y0, .7)][::1 if s > 0 else -1])[[0, 1, 2, 3] if s > 0 else [2, 3, 0, 1]] for y0, y1 in ((.5, 1.4), (1.42, 2.35))], -X * s * .55, key='tezgah')
        if not self.far:
            self.group = 'moloz'
            for x0, y0, x1, y1 in ((620, 1226, 686, 1262), (683, 1252, 746, 1318), (742, 1246, 798, 1264), (748, 1264, 794, 1302), (760, 1290, 802, 1322), (668, 1226, 730, 1254), (796, 1232, 842, 1268), (620, 1266, 682, 1312),
                                   (1152, 1254, 1216, 1290), (1258, 1260, 1326, 1306), (1172, 1258, 1258, 1300), (1245, 1300, 1290, 1326), (1180, 1322, 1208, 1356), (1206, 1320, 1270, 1360), (1270, 1302, 1345, 1366), (1326, 1262, 1396, 1302), (1180, 1292, 1246, 1322), (1390, 1262, 1436, 1306)):
                self.stone([self.at(*p, out + .03) for p in outline([(x0 + x1) / 2, (y0 + y1) / 2], x1 - x0, y1 - y0, 8, .5, .2)], -Y, .08, .84).key = 'moloz'
        self.group = 'basamak'
        for y, z, a, b, cuts in ((-1.52, .14, -4.95, -2.62, (.3, .66)), (-1.02, .28, -5.05, -3.05, (.2, .5, .74))):
            cut = [a, *((mix(a, b, t) for t in cuts) if not self.far else ()), b]
            self.steps([np.array([(s + .006, y, z), (e - .006, y, z), (e - .006, y, 0), (s + .006, y, 0)]) for s, e in zip(cut, cut[1:])], Y * 1.05)
        for x0, x1 in ((-5.98, -5.02), (-3.3, -2.55)): self.slabs(np.array([(x0 + x1) / 2, -.18, 0]), x1 - x0, .8, .42, 'stone', 'taban', bevel=.05)

    # --- kat arası -------------------------------------------------------------
    def beams(self):
        self.group = 'hatil'
        plank = lambda a, b, w=.3, h=.3, n=3, **o: self.plank(np.array(a, float), np.array(b, float), w, h, pieces=n, **o)
        w = self.WEST
        self.slab([[self.LEFT + .1, -.05, 3.7], [.1, -.05, 3.7], [.1, self.DEEP, 3.7], [self.LEFT + .1, self.DEEP, 3.7]], Z * .1, 'wood', auto=False)
        plank((w - .55, -.24, 3.83), (.34, -.24, 3.83), .36, .27)
        plank((w - .2, -.2, 4.13), (.2, -.2, 4.13), .42, .31)
        plank((.17, -.42, 3.8), (.17, 3.35, 3.8), .34, .27)
        plank((.12, -.42, 4.11), (.12, 2.9, 4.11), .32, .33)
        plank((w - .1, self.DEEP + .02, 4.05), (.1, self.DEEP + .02, 4.05), .24, .3)
        if not self.far:
            for y in (.35, .95, 1.55, 2.1, 2.7): self.slab([(.04, y - .1, 3.68), (.36, y - .1, 3.68), (.3, y - .1, 3.52), (.04, y - .1, 3.44)], Y * .2, 'wood', key='konsol')
        self.group = 'silme'
        n = 1 if self.far else 8
        for i in range(n):
            a, b = (mix(w - .12, .1, (i + k) / n) for k in (0, 1))
            self.steps([np.array([(a + .006, -.16, 4.6), (b - .006, -.16, 4.6), (b - .006, -.16, 4.29), (a + .006, -.16, 4.29)])], Y * .5, key='silme')
        n = 1 if self.far else 4
        for i in range(n):
            a, b = (mix(.12, 3.0, (i + k) / n) for k in (0, 1))
            self.steps([np.array([(.12, a + .006, 4.6), (.12, b - .006, 4.6), (.12, b - .006, 4.29), (.12, a + .006, 4.29)])], -X * .4, key='silme')

    LOGGIA = ((-5.32, -4.2, 5.95, .54, 4.6), (-3.78, -2.42, 5.95, .54, 4.6), (-1.95, -.76, 5.95, .54, 4.6))

    def loggia(self):
        """Üst sofa: üç kemer, taş sütunlar, korkuluk, arkada odanın duvarı."""
        self.group = 'sofa'
        w, y, f = self.WEST, 1.95, self.DECK
        self.inner = 'plaster'
        a, o = X * w, np.zeros(3)
        holes = [(s0 - w, s1 - w, *r) for s0, s1, *r in self.LOGGIA]
        self.pierced(a, o, f - .1, 7.1, holes, .4, feet=[f - .1, 5.95, 5.95, f - .1])
        side = [(self.DEEP - 1.72, self.DEEP - .62, 5.95, .5, f)]
        self.pierced(a + Y * self.DEEP, a, f - .5, 7.1, side, .4)
        self.inner = 'ic'
        self.grid(lambda u, v: np.array([mix(w + .4, -.4, u), y, mix(f, 7.05, v)]), 1 if self.far else 6, 1 if self.far else 3, 'plaster', out=-Y, auto=False)
        self.grid(lambda u, v: np.array([-.4, mix(.38, y, u), mix(f, 7.05, v)]), 1 if self.far else 2, 1 if self.far else 3, 'plaster', out=-X)
        self.slab([[w + .3, .3, f + .03], [-.3, .3, f + .03], [-.3, y, f + .03], [w + .3, y, f + .03]], -Z * .2, 'stone')
        self.slab([[w + .3, .3, 7.02], [-.3, .3, 7.02], [-.3, y, 7.02], [w + .3, y, 7.02]], Z * .08, 'wood', auto=False)
        self.group = 'kemer2'
        trims = ((.12, .19), (.19, .21), (.21, .14))
        for hole, trim in zip(holes, trims): self.ring(a, o, hole, .27, 7, .14, trim=trim, key='kemertas2')
        if not self.far: self.ring(a + Y * self.DEEP, a, side[0], .26, 5, .14, key='kemertas2')
        self.group = 'sutun'
        for x in (-3.99, -2.185):
            c = np.array([x, .17, f])
            self.slabs(c, .56, .56, .17, 'stone', 'kaide2', bevel=.03)
            n = 6 if self.far else 10
            self.lathe(c + Z * .17, [(.24, 0), (.235, .3), (.215, .7), (.2, .98)] if not self.far else [(.24, 0), (.2, .98)], n, 'stone', key='sutun', caps=False)
            if not self.far: self.lathe(c + Z * 1.13, [(.2, 0), (.27, .03), (.28, .08), (.24, .12)], n, 'stone', key='bilezik', caps=False)
            self.slabs(c + Z * 1.22, .62, .6, .18, 'stone', 'baslik2', bevel=.03)
        for x0, x1 in ((-5.72, -5.32), (-.76, -.42)): self.pier(x0, x1, -.05, .42, [(f, f + .2, .05), (f + .2, f + .72, 0), (f + .72, 5.76, .005), (5.76, 5.96, .08)], key='yarim')
        self.group = 'korkuluk'
        for x0, x1 in ((-5.32, -4.2), (-3.78, -2.4), (-1.98, -.76)):
            for z, t in ((5.21, .1), (4.68, .09)): self.beam((x0 - .04, .14, z), (x1 + .04, .14, z), .13, t, Z, 1, 0, key='kusak')
            n = 1 if self.far else 4
            for i in range(n): self.beam((mix(x0, x1, (i + .6) / (n + .2)), .14, 4.7), (mix(x0, x1, (i + .6) / (n + .2)), .14, 5.2), .08, .08, Y, 1, .004, key='dikme')
        self.beam((w + .1, .6, 5.21), (w + .1, 1.72, 5.21), .13, .1, Z, 1, 0, key='kusak')
        if self.far: return
        for i in range(3): self.beam((w + .1, mix(.6, 1.72, (i + .6) / 3.2), 4.6), (w + .1, mix(.6, 1.72, (i + .6) / 3.2), 5.2), .08, .08, X, 1, .004, key='dikme')
        for x in (-5.5, -4.4, -3.2, -2.05, -.95): self.beam((x, .38, 6.92), (x, y, 6.92), .17, .2, Z, 1, 0)
        # Odanın kapısı ve iki penceresi.
        self.group = 'oda'
        arch = [(-.42, 0), (-.42, 1.45), (-.3, 1.72), (0, 1.86), (.3, 1.72), (.42, 1.45), (.42, 0)]
        for k, dy, kind in ((1.32, .03, 'stone'), (1., .06, 'wood')): self.loft([[np.array([-3.55 + p * k, y - t, f + q * (1 + .1 * (k > 1))]) for p, q in arch] for t in (dy, -.05)], kind)
        for x, z, a, b in ((-4.9, 5.72, .56, .82), (-1.75, 5.76, .62, .92)): self.casement(np.array([x, y, z]), -Y, a, b)

    def casement(self, c, out, w, h):
        """Ahşap kasalı, kafesli dik pencere."""
        right = np.cross(Z, out)
        self.slab([c + right * i * w / 2 + Z * j * h / 2 + out * .02 for i, j in ((-1, 1), (1, 1), (1, -1), (-1, -1))], -out * .06, 'glass')
        self.add([c + right * i * w / 2 + Z * j * h / 2 + out * .025 for i, j in ((-1, 1), (1, 1), (1, -1), (-1, -1))], [(0, 1, 2, 3)], 'glass', out=out, patch=('glass', [(0, 0), (1, 0), (1, 1), (0, 1)]))
        for i in (-1, 1):
            self.beam(c + right * i * w / 2 - Z * h * .56 + out * .03, c + right * i * w / 2 + Z * h * .56 + out * .03, .11, .1, out, 1, 0)
            self.beam(c + Z * i * h / 2 - right * w * .6 + out * .035, c + Z * i * h / 2 + right * w * .6 + out * .035, .12, .1, Z, 1, 0)

    def port(self, c, out, w, h, sill=True):
        """Kuledeki küçük kemerli göz: taş kuşak, kafesli cam."""
        right = np.cross(Z, out)
        n = 3 if self.far else 6
        path = [(-1, -h / w)] + [(-cos(pi * k / n), sin(pi * k / n)) for k in range(n + 1)] + [(1, -h / w)]
        pick = lambda k, d: [c + right * x * k * w / 2 + Z * (z * (k if z > 0 else 1) * w / 2) + out * d for x, z in path]
        pane = pick(1, .02)
        self.add(pane, [tuple(range(len(pane)))], 'glass', out=out, patch=('glass', [((x + 1) / 2, (1 - z) / (1 + h / w)) for x, z in path]))
        a, b = pick(1, .05), pick(1.62, .05)
        for i in range(len(path) - 1):
            self.add([b[i], b[i + 1], a[i + 1], a[i]], [(0, 1, 2, 3)], 'stone', out=out, soft=.3, key='gozcuk')
            self.add([b[i], b[i + 1], b[i + 1] - out * .16, b[i] - out * .16], [(0, 1, 2, 3)], 'stone', out=(b[i] + b[i + 1]) / 2 - c, soft=.3)
        if sill: self.slabs(c - Z * (h / 2 + .13) + out * .02, w * 1.5, .18, .12, 'stone', 'denizlik', along=right)

    # --- üst kat duvarları ve çatı ------------------------------------------------
    def upper(self):
        self.group = 'duvar2'
        w, d, f, e = X * self.WEST, Y * self.DEEP, self.DECK - .3, 7.1
        o = np.zeros(3)
        n = lambda k: 1 if self.far else k
        self.grid(lambda u, v: Y * self.DEEP * u + Z * mix(f, e, v), n(8), n(5), 'plaster', out=X)
        self.grid(lambda u, v: d + w * u + Z * mix(3.6, e, v), n(8), n(5), 'plaster', out=Y)
        for x in (0, self.WEST):
            p = lambda y, z: np.array([x, y, z])
            edge = [(y, self.slope(y) - .1) for y in np.linspace(.0, self.DEEP, n(8) + 1)]
            pts = [p(y, e) for y, _ in edge] + [p(y, max(z, e)) for y, z in edge]
            m = len(edge)
            self.add(pts, [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)], 'plaster', out=X if x == 0 else -X)
        self.group = 'kalkan'
        for x, s in ((.08, 1), (self.WEST - .08, -1)):
            q = lambda y, z: np.array([x, y, z])
            plank = lambda a, b, w=.2, h=.2: self.plank(q(*a), q(*b), w, h, pieces=2)
            plank((-.1, 7.16), (self.DEEP + .15, 7.16), .24, .27)
            plank((self.TOP, 7.2), (self.TOP, 8.95), .24, .2)
            if self.far: continue
            for a, m, b in (((1.45, 7.25), (1.3, 7.7), (.95, 7.95)), ((3.1, 7.25), (3.45, 7.8), (4.05, 8.1)), ((2.45, 7.25), (2.2, 7.9), (1.75, 8.45))):
                plank(a, m, .16, .16)
                plank(m, b, .16, .16)
        outer = [(1592, 562), (1592, 455), (1600, 420), (1615, 398), (1632, 390), (1650, 400), (1664, 430), (1667, 470), (1664, 588)]
        pane = [(1608, 560), (1609, 470), (1613, 445), (1622, 430), (1632, 428), (1642, 440), (1648, 465), (1647, 572)]
        sill = [(1590, 559), (1674, 588), (1674, 612), (1590, 585)]
        if not self.far: self.window(outer, pane, [], sill, 0, 0, kind='glass')
        else:
            self.group = 'pencere'
            for shape, d, kind in ((outer, .06, 'stone'), (pane, .08, 'glass')): self.add([self.at(*q, d, 0) for q in shape], [tuple(range(len(shape)))], kind, out=X)
            self.stones([sill], .13, .16, 0)
        c = self.at(1629, 505, 0, 0)
        self.group = 'pencere'
        if not self.far:
            for u in (1615, 1660): self.slabs(self.at(u, 605, .1, 0) * [1, 1, 0] + Z * (c[2] - .98), .2, .16, .14, 'stone', 'denizlik')
        self.copy(['pencere'], mover(c, 0, [0, 4.55, c[2]]))
        for x in (-4.7, -1.7): self.copy(['pencere'], mover(c, pi / 2, [x, self.DEEP, 6.05]))
        self.copy(['pencere'], mover(c, pi, [self.WEST, 3.4, 6.0]))

    def slope(self, y):
        """Çatının yan kesiti: saçağa doğru yatan hafif iç bükey."""
        t = 1 - abs(y - self.TOP) / 3.2
        return mix(self.EAVE, self.RIDGE, t) - .12 * sin(pi * min(1, max(0, t)))

    def roof(self):
        self.group = 'cati'
        x0, x1, e, top, y0 = self.WEST - .22, .45, self.EAVE, self.RIDGE, self.TOP - 3.2
        y1, m = self.TOP + 3.2, self.TOP
        def face(a, b, cols, rows, high, sag=.12, **o):
            a, b, high = (np.array(v, float) for v in (a, b, high))
            self.up_normal = unit(np.cross(b - a, high - a))
            tall = np.linalg.norm(np.cross(unit(b - a), high - a))
            return self.tiles(a, b, [(0, 0), (1, 0), (1, tall), (0, tall)], cols, rows, sag=sag, **o)
        self.face = face
        face((x0, y0, e), (x1, y0, e), 19, 8, (0, m, top), inner=3)
        face((x1, y1, e), (x0, y1, e), 14, 6, (0, m, top), donor=False, across=3)
        self.group = 'mahya'
        self.caps([(x1 + .02, m, top + .1), (mix(x0, x1, .5), m, top + .05), (x0 - .02, m, top + .1)][::-1], .17, 15)
        self.group = 'sacak'
        for x in (x0 + .07, x1 - .07):
            for ys in (np.linspace(y0 + .04, m, 2 if self.far else 5), np.linspace(y1 - .04, m, 2 if self.far else 5)):
                p = [np.array([x, y, self.slope(y) - .13]) for y in ys]
                for a, b in zip(p, p[1:]): self.beam(a, b + (b - a) * .03, .15, .24, unit(np.cross(b - a, X)) * (1 if b[1] > a[1] else -1), 1, 0, key='alin')
        plank = lambda a, b, w=.2, h=.2, n=3: self.plank(np.array(a, float), np.array(b, float), w, h, pieces=n)
        for y in (y0 + .12, y1 - .12): plank((x0 + .05, y, e - .12), (x1 - .05, y, e - .12), .14, .2)
        plank((x0 - .05, m, top - .22), (.05, m, top - .22), .24, .26) if not self.far else None
        plank((-.1, m, top - .2), (x1 + .04, m, top - .2), .26, .3)
        if not self.far:
            for u in (775, 858, 1004, 1213, 1355, 1470): self.slabs(np.array([self.at(u, 345, -.3)[0], -.28, e - .42]), .24, .5, .23, 'wood', 'uc')
            for x in np.linspace(self.WEST + .3, -.3, 6): self.slabs(np.array([x, self.DEEP + .28, e - .42]), .24, .5, .23, 'wood', 'uc')
        self.group = 'baca'
        c = np.array([-5.52, 1.95, -.2])
        self.slabs(c + Z * 8.62, .8, .8, .76, 'plaster', 'baca')
        self.slabs(c + Z * 9.33, 1.0, 1.0, .2, 'stone', 'bacatac', bevel=.03)
        for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)): self.slabs(c + X * i * .3 + Y * j * .3 + Z * 9.53, .2, .2, .28, 'stone', 'bacaayak')
        self.slabs(c + Z * 9.53, .4, .4, .02, 'dark')
        self.slabs(c + Z * 9.8, .98, .98, .15, 'stone', 'bacatas', bevel=.03)

    def lean(self):
        """Soldaki sundurma ve arkadaki alçak kanat."""
        self.group = 'cati2'
        l, w, d, r = self.LEFT - .42, self.WEST, self.DEEP, self.REAR
        low, high, back = 3.52, 4.44, r + .42
        def wing(a, b, cols, high, cut):
            a, b, high = (np.array(v, float) for v in (a, b, high))
            self.up_normal = unit(np.cross(b - a, high - a))
            tall = np.linalg.norm(np.cross(unit(b - a), high - a))
            self.tiles(a, b, [(0, 0), (1, 0), (cut[1], tall), (cut[0], tall)], cols, 4, sag=.03, donor=False, across=3)
        wing((l, back, low), (l, -.32, low), 11, (w, 0, high), ((back - d) / (back + .32), 1))
        wing((1.12, back, low), (l, back, low), 13, (0, d, high), (0, (1.12 - w) / (1.12 - l)))
        self.group = 'mahya'
        self.caps([(w - .03, -.3, high + .08), (w - .03, d, high + .08)], .11, 6, unit(Z - X * .5))
        self.caps([(1.1, d + .04, high + .06), (w, d + .04, high + .06)], .11, 7, unit(Z + Y * .5))
        self.caps([(l, back, low + .05), (w, d, high + .08)], .13, 6, unit(Z * 1.4 - X * .4 + Y * .4))
        self.group = 'kanat'
        L = self.LEFT
        n = lambda k: 1 if self.far else k
        # Sundurmanın üçgen alnı, arka kanadın duvarları.
        self.add([(L, 0, 3.5), (w, 0, 3.5), (w, 0, high - .06), (L, 0, 3.68)], [(0, 1, 2, 3)], 'plaster', out=-Y)
        self.plaster(np.array([.95, r, 0]), np.array([L, r, 0]), 0, 3.5, 12, 8)
        self.plaster(np.array([.95, d, 0]), np.array([.95, r, 0]), 0, 3.5, 4, 8).auto = False
        self.plaster(np.array([L, r, 0]), np.array([L, d, 0]), 0, 3.6, 4, 8)
        self.add([(.95, d, 3.45), (.95, r, 3.45), (.95, r, 3.5), (.95, d, high - .08)], [(0, 1, 2, 3)], 'plaster', out=X)
        self.add([(0, d, 0), (.95, d, 0), (.95, d, high - .08), (0, d, high - .08)], [(0, 1, 2, 3)], 'plaster', out=-Y)
        plank = lambda a, b, w=.16, h=.2, n=2: self.plank(np.array(a, float), np.array(b, float), w, h, pieces=n)
        plank((l + .02, -.22, low - .14), (w, -.22, high - .16), .15, .2)
        plank((l + .1, -.2, low - .18), (l + .1, back - .1, low - .18))
        plank((1.02, d, high - .13), (1.02, back - .02, low - .13))
        plank((1.05, back - .1, low - .18), (l + .1, back - .1, low - .18))
        plank((1., d, 3.18), (1., r + .22, 3.18), .16, .24)
        if self.far: return
        for y in (-.26, 1.2, 2.7, 4.2, 5.7): self.slabs(np.array([L - .16, y, 3.24]), .44, .22, .22, 'wood', 'uc')
        for x in np.linspace(L + .4, .5, 8): self.slabs(np.array([x, r + .2, 3.04]), .22, .44, .22, 'wood', 'uc')
        # Arka kapı ve gözler.
        self.group = 'arka'
        arch = [(-.55, 0), (-.55, 1.6), (-.4, 1.94), (0, 2.1), (.4, 1.94), (.55, 1.6), (.55, 0)]
        for k, dy, kind in ((1.36, .16, 'stone'), (1., .2, 'wood')): self.loft([[np.array([-3.6 - p * k, r + t, q * (1 + .1 * (k > 1))]) for p, q in arch] for t in (dy, -.05)], kind, auto=False)
        self.steps([np.array([(-2.8, r + .75, .16), (-4.4, r + .75, .16), (-4.4, r + .75, 0), (-2.8, r + .75, 0)])], -Y * .7)
        for x in (-7.1, -5.4, -1.7): self.port(np.array([x, r + .02, 2.1]), Y, .5, .7)
        self.port(np.array([.97, 6.35, 2.2]), X, .3, .46)
        self.port(np.array([L - .02, 4.1, 2.1]), -X, .5, .7)
        self.port(np.array([L - .02, 6.2, 2.1]), -X, .5, .7)

    # --- kule ---------------------------------------------------------------------
    def tower(self):
        self.group = 'kule'
        c, n = self.TOWER, 8 if self.far else 16
        body = [(1.13, 0), (1.06, .5), (1.0, 1.1), (.97, 1.8), (.95, 2.6), (.92, 3.5), (.9, 4.3)]
        self.lathe(c, body[::3] if self.far else body, n, 'govde', caps=False)
        self.lathe(c, [(.88, 4.4), (.88, 5.7)] if self.far else [(.88, 4.4), (.88, 5.05), (.88, 5.7)], n, 'govde', caps=False)
        self.lathe(c, [(.99, 4.27), (.99, 4.5), (.88, 4.54)] if self.far else [(.9, 4.27), (.99, 4.3), (1.0, 4.5), (.9, 4.54)], n, 'stone', key='kusak2', caps=False)
        self.lathe(c, [(.88, 5.66), (1.14, 5.84), (.98, 5.92)] if self.far else [(.9, 5.62), (1.03, 5.7), (1.07, 5.84), (.9, 5.9)], n, 'stone', key='sacak2', caps=False)
        dome = [(.98 * cos(t), 5.9 + .82 * sin(t)) for t in np.linspace(0, pi / 2 * .93, 3 if self.far else 6)]
        self.lathe(c, dome, n, 'kubbe').sides = 0
        self.lathe(c, [(.26, 6.68), (.24, 6.74), (.12, 6.8), (.06, 6.84)], 6 if self.far else 10, 'dark', key='alem0')
        for z, r in ((6.92, .09), (7.08, .11)): self.ball(c + Z * z, r, 'kubbe', 'alem', 8, 4)
        self.lathe(c, [(.035, 7.16), (.01, 7.48)], 5, 'dark', key='alem2')
        self.group = 'etek'
        count = 20
        for i in range(0 if self.far else count):
            a = (i + .5) * TAU / count
            d = X * cos(a) + Y * sin(a)
            if (c + d)[0] < -.2: continue
            q = self.cap(c + d * 1.17 + Z * 5.86, c + d * .9 + Z * 6.0, .2, .15, unit(Z + d * .5), 4, 1.3)
            q.key, q.columns = 'etek', 5
        if self.far: return
        self.group = 'diz'
        for i in range(12):
            a = (i + .5) * TAU / 12
            d = X * cos(a) + Y * sin(a)
            if (c + d)[0] < 0: continue
            for z, r in ((4.12, .93), (5.5, .93)): self.slabs(c + d * r + Z * z, .15, .16, .17, 'stone', 'diz', along=np.cross(Z, d))
        self.group = 'goz'
        for u, v in ((1770, 648), (1893, 660)):
            x = (u - 1812) / 118
            a = radians(29.9) - pi / 2 + np.arcsin(np.clip(x, -1, 1))
            d = X * cos(a) + Y * sin(a)
            self.port(c + d * .87 + Z * 5.12, d, .32, .42)
        d = unit(np.array([.25, 1, 0]))
        self.port(c + d * .87 + Z * 5.12, d, .32, .42)
        self.port(c + d * .97 + Z * 2.6, d, .36, .5)
        self.group = 'moloz'
        for row in range(4):
            z, r = .16 + .3 * row, 1.1 - .035 * row
            for k in range(13):
                a = -2.0 + (k + .5 * (row % 2)) * .37
                d = X * cos(a) + Y * sin(a)
                if (c + d * r)[0] < .1 or a > 2.2 or self.r(0, 1) < .22 * row: continue
                q = self.stone(np.array([c + d * r + np.cross(Z, d) * p + Z * (z + s) for p, s in outline([0, 0], self.r(.34, .42), self.r(.25, .3), 7, .5, .2)]), d, .07, .82)
                q.key = 'kulemoloz'

    # --- köşeler ------------------------------------------------------------------
    def quoins(self):
        self.group = 'tas'
        self.quoin([(1467, 1525, 1555, 360, 406), (1490, 1525, 1549, 408, 440), (1452, 1525, 1555, 530, 574), (1455, 1525, 1553, 576, 620), (1440, 1525, 1553, 622, 662), (1502, 1525, 1533, 862, 904), (1466, 1525, 1537, 908, 958), (1452, 1525, 1545, 962, 1030), (1452, 1525, 1538, 1034, 1076), (1440, 1525, 1555, 1080, 1116), (1455, 1525, 1556, 1118, 1188), (1450, 1525, 1568, 1190, 1246), (1440, 1525, 1560, 1250, 1306), (1470, 1525, 1590, 1310, 1362)], 0, 0)
        if self.far: return
        L, w, d, r = self.LEFT, self.WEST, self.DEEP, self.REAR
        def pile(c, x, y, z, top, flare=.22):
            j = 0
            while z < top:
                t = self.r(.44, .62)
                if not (j % 5 == 4): self.corner(np.array([*c, 0.]), x, y, *((self.r(.42, .6), self.r(.25, .34))[::1 if j % 2 else -1]), z, min(z + t, top + .05), flare=flare)
                z, j = z + t, j + 1
        for wide, deep, z0, z1 in ((.62, .5, 0, .94), (.5, .3, .97, 1.32), (.34, .5, 1.34, 1.7)): self.corner(np.array([L, 0, 0.]), X * 1., Y * 1., wide, deep, z0, z1, flare=.08)
        pile((L, r), X * 1., -Y, 0, 3.1)
        pile((.95, r), -X, -Y, 0, 2.6)
        pile((w, d), X * 1., -Y, 4.6, 6.8, 0)
        pile((0, d), -X, -Y, 4.6, 6.8, 0)
        self.footing(np.array([-4.6, r, 0]), np.array([L + .3, r, 0]), .9)
        self.footing(np.array([L, r - .3, 0]), np.array([L, 4.9, 0]), .7)
        self.group = 'moloz'
        for x0, y0, x1, y1 in ((1553, 596, 1572, 620), (1553, 622, 1590, 672), (1650, 674, 1690, 700)):
            self.stone([self.at(*p, .01, 0) for p in outline([(x0 + x1) / 2, (y0 + y1) / 2], x1 - x0, y1 - y0, 9, .5, .2)], X, .05, .84).key = 'moloz'

    # --- tente, tabelalar, fener ------------------------------------------------------
    def awning(self):
        self.group = 'tente'
        y0, y1 = -.42, -1.5
        a, b = self.at(690, 826, y0), self.at(1430, 806, y0)
        c, e = self.at(SCALLOPS[0], 889, y1), self.at(SCALLOPS[-1], 877, y1)
        top, low = (a[2] + b[2]) / 2, (c[2] + e[2]) / 2
        place = lambda u, v: np.array([mix(mix(a[0], b[0], u), mix(c[0], e[0], u), v), mix(y0, y1, v), mix(top, low, v) - .1 * sin(pi * v)])
        nx, ny = (3, 2) if self.far else (14, 5)
        p = [place(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
        pix = [[i / nx, j / ny] for j in range(ny + 1) for i in range(nx + 1)]
        f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
        up = unit(np.array([0, -.4, 1]))
        self.add(p, f, 'cloth', out=up, patch=('cloth', pix), soft=.8, auto=False)
        self.add(np.array(p) - up * .03, f, 'cloth', out=-up, patch=('cloth', pix), soft=.8, auto=False)
        tip = 3 if self.far else 7
        span = SCALLOPS[-1] - SCALLOPS[0]
        for u0, u1 in zip(SCALLOPS, SCALLOPS[1:]) if not self.far else zip(SCALLOPS[::3], SCALLOPS[3::3]):
            s0, s1 = (u0 - SCALLOPS[0]) / span, (u1 - SCALLOPS[0]) / span
            q = [place(s0, 1), place(s1, 1)] + [place(mix(s1, s0, t), 1) - Z * (.19 + .13 * max(0, sin(pi * t)) ** .6) - Y * .02 for t in np.linspace(0, 1, tip)]
            uv = [[s0 + .004, .02], [s1 - .004, .02]] + [[mix(s1 - .004, s0 + .004, t), .7 + .25 * sin(pi * t)] for t in np.linspace(0, 1, tip)]
            for side in (1, -1): self.add(np.array(q) - Y * side * .006, [tuple(range(len(q)))], 'cloth', out=-Y * side, patch=('cloth', uv), auto=side > 0, hang=low, soft=0)
        self.group = 'cubuk'
        rod = lambda p, q, r=.035: self.tube(np.array(p, float), np.array(q, float), r, 4 if self.far else 6, kind='wood')
        rod((a[0] - .06, y0, top - .04), (b[0] + .08, y0, top - .04), .05)
        rod((c[0] - .1, y1 + .03, low - .02), (e[0] + .1, y1 + .03, low - .02), .04)
        for x0, x1 in ((a[0], c[0]), (b[0], e[0])): rod((x1, y1 + .05, low - .04), (x0, 0, low - .1))
        if not self.far:
            for x in (-7.95, -5.44, -2.83): self.beam((x, .0, 2.55), (x, -.85, 3.22), .13, .14, X, 1, 0)

    def signs(self):
        self.group = 'pano'
        y = -.62
        face = [self.at(*p, y) for p in BOARD[::2 if self.far else 1]]
        middle = np.mean(face, 0)
        self.plaque(face, middle, (0, .16))
        for u, v in ((851, 836), (1118, 828)):
            c = self.at(u, v, y)
            self.slabs(c * [1, 0, 1] + Y * -.42 - Z * .09, .27, .5, .17, 'wood', 'uc')
        # Kol ve asılı tabela.
        self.group = 'kol'
        root = np.array([self.WEST - .06, .22, 5.52])
        tip = np.array([-9.0, .12, 5.72])
        self.slabs(root - Z * .72 + X * .04, .1, .16, .95, 'dark', 'plaka')
        self.beam(root, tip, .07, .08, Z, 1, 0, kind='dark')
        self.beam(root - Z * .55, mix(root, tip, .22) - Z * .03, .06, .06, Y, 1, 0, kind='dark')
        self.ball(tip, .1, 'dark', None, 8, 4)
        self.group = 'tabela'
        ys = .16
        face = [self.at(*p, ys) for p in HANGING[::2 if self.far else 1]]
        middle = np.mean(face, 0)
        self.plaque(face, middle, (-.07, .07), 'asili')
        for u in (589, 707):
            x = self.at(u, 600, ys)[0]
            t = (root[0] - x) / (root[0] - tip[0])
            hook = mix(root, tip, t)
            foot = self.at(u, 645, ys)[2]
            self.rope([hook + Z * .06 - Y * .06, hook - Z * .08, np.array([x, ys - .1, foot])], .028, 'dark', 4)
            self.rope([hook + Z * .05 + Y * .06, hook - Z * .08, np.array([x, ys + .1, foot])], .028, 'dark', 4)
        self.moving['tabela'] = np.array([middle[0], ys, mix(root, tip, .55)[2]])
        self.group = 'fener'
        self.lantern(np.array([-.72, -.22, 3.02]), X * .5)
        self.lantern(np.array([-9.12, .12, 3.05]), X * .55)
        self.lantern(np.array([-4.95, self.REAR + .5, 2.95]), -Y * .5)

    def plaque(self, face, middle, depth, key=None):
        """Dalgalı kenarlı tahta levha: yüzü ortasından yelpazelenir, kenarı pahlı."""
        n = len(face)
        ring = lambda k, d: [middle + (p - middle) * k + Y * d for p in face]
        a, b = depth
        rings = [ring(1, a), ring(1, b)] if self.far else [ring(.96, a), ring(1, a + .035), ring(1, b - .035), ring(.96, b)]
        self.loft(rings, 'pano', caps=False, soft=.35, grain=X)
        size = np.ptp(face, axis=0)
        for k, d, out in ((0, a, -Y), (-1, b, Y)):
            p = np.array([*rings[k], middle + Y * d])
            self.add(p, [(i, (i + 1) % n, n) for i in range(n)], 'pano', out=out, soft=0, patch=('pano', [(.5 + v[0] / size[0], .5 - v[2] / size[2]) for v in p - middle]))

    def lantern(self, hook, arm):
        """Duvar koluna asılı altıgen fener."""
        wall, d = hook + arm, unit(arm)
        self.slabs(wall - Z * .62, .16, .07, .74, 'dark', 'plaka', along=np.cross(Z, d))
        self.beam(wall, hook - d * .02, .055, .06, Z, 1, 0, kind='dark')
        if not self.far: self.beam(wall - Z * .5, mix(wall, hook, .6), .045, .045, Z, 1, 0, kind='dark')
        o = dict(hang=hook[2])
        if not self.far: self.rope([hook, hook - Z * .16], .02, 'dark', 4, **o)
        c = hook - Z * .72
        n = 4 if self.far else 6
        if not self.far: self.lathe(c, [(.05, -.06), (.14, 0), (.15, .04)], n, 'dark', key='fenerdip', **o)
        self.lathe(c, [(.115, .04), (.15, .36)], n, 'glow', glow=.85, caps=False, **o)
        self.lathe(c, [(.21, .35), (.19, .39), (.08, .52), (.05, .58)], n, 'dark', key='fenerust', **o)
        if self.far: return
        for k in range(6):
            a = k * TAU / 6
            q = X * cos(a) + Y * sin(a)
            self.tube(c + q * .118 + Z * .03, c + q * .152 + Z * .36, .014, 3, kind='dark', caps=False, auto=False, **o)

    # --- mallar ---------------------------------------------------------------------
    def crate(self, foot, w, d, h, along=X, **o):
        """Çıtadan kasa: yüzü resmin kasası, köşelerde dikme."""
        side = np.cross(Z, along)
        for out, right, size, depth in ((-side, along, w, d), (side, -along, w, d), (along, side, d, w), (-along, -side, d, w)):
            p = [foot + out * depth / 2 + right * s * size / 2 + Z * z for s, z in ((-1, h), (1, h), (1, 0), (-1, 0))]
            self.add(p, [(0, 1, 2, 3)], 'tahta', out=out, patch=('kasa', [(0, 0), (1, 0), (1, 1), (0, 1)]), key='kasa', **o)
        self.add([foot + along * i * w / 2 + side * j * d / 2 + Z * h * .9 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], 'wood', out=Z, auto=False)
        if self.far: return
        for i, j in ((-1, -1), (1, -1)): self.slabs(foot + along * i * (w / 2 - .02) + side * j * (d / 2 - .02), .08, .08, h * 1.02, 'tahta', 'kasadikme', along=along, **o)

    def heap(self, c, w, d, n, r=.085, along=X):
        """Kasada üst üste limonlar; yalnız görünen üst yarıları."""
        if self.far:
            self.slabs(c, w * .9, d * .8, .1, 'limon', along=along, auto=False)
            return
        side = np.cross(Z, along)
        low = round(n * .7)
        for i in range(n):
            m, k = (low, i) if i < low else (n - low, i - low)
            half = (m + 1) // 2 if i < low else m
            s, t = (k % half + .5 + self.r(-.1, .1)) / half - .5, (k // half - .5) * .52 if i < low else 0
            q = self.lathe(c + along * s * w * (.9 if i < low else .6) + side * t * d + Z * r * (.5 if i < low else 1.5), [(r * cos(a) * 1.05, r * sin(a)) for a in (-.4, .35, 1.05)], 6 if n < 7 else 7, 'limon', auto=False)
            q.soft, q.tint = 1, np.full((len(q.p), 3), self.r(.86, 1.06))

    def basket(self, c, r, h, squash=1.):
        q = self.lathe(c, [(r * .68, 0), (r * .9, h * .5), (r, h), (r * 1.06, h * 1.04), (r * 1.02, h * 1.12), (r * .86, h * 1.02)] if not self.far else [(r * .7, 0), (r * 1.04, h)], 6 if self.far else 12, 'hasir', squash=squash)
        q.key = 'sepet'

    def goods(self):
        self.group = 'mal'
        z = .93
        a, b = np.array([-6.86, .06, z]), np.array([-6.12, -.02, z])
        self.basket(a, .46, .34)
        self.basket(b, .34, .25)
        for name, c, w, h in (('balik1', a + Z * .28, 1.02, .5), ('balik2', b + Z * .2, .66, .42)): 
            for k in (1, -1):
                out = -k * unit(self.camera.d * [1, 1, 0])
                self.card(name, c + out * h * (.02 if k > 0 else .3), -np.cross(out, Z), unit(Z - out * (.12 if k > 0 else .3)), w, h, unit(out + Z * .3))
        for u, x in ((1262, -1.98), (1350, -1.26)):
            c = np.array([x, -.02, z])
            box = lambda k, h, tilt=0: [c + X * i * .34 * k + Y * j * .27 * k + Z * (h + tilt * j) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            self.loft([box(.82, 0), box(1, .18, .05), box(1.06, .21, .05), box(.94, .2, .05)] if not self.far else [box(.82, 0), box(1, .2)], 'hasir', soft=.35, key='kutu')
            self.heap(c + Z * .2, .56, .4, 9, .105)
            if not self.far: self.curtain('dal', c + np.array([-.1, .16, .2]), X, .3, .26, -Y, 2)
        self.crate(np.array([.12, 1.5, .93]), .46, .7, .46)
        if not self.far: self.heap(np.array([.12, 1.5, 1.4]), .3, .5, 6)

    def yard(self):
        self.group = 'avlu'
        ground = lambda u, v: self.at(u, v, 0, 2) * [1, 1, 0]
        back = self.camera.d * [1, 1, 0]
        def barrel(p, r, h):
            c = p + unit(back) * r
            body = [(.84, 0), (.95, .2), (1, .5), (.95, .8), (.84, 1), (.76, 1), (.76, .93)]
            n = 6 if self.far else 11
            self.lathe(c, [(r * k, h * t) for k, t in (body[::2] if self.far else body)], n, 'fici', key='fici')
            if self.far: return
            for t in (.05, .27, .76) if c[1] < 3 else (.27, .76):
                k = np.interp(t, [q[1] for q in body[:5]], [q[0] for q in body[:5]])
                self.lathe(c, [(r * k, h * t - .045), (r * k * 1.045, h * t), (r * k, h * t + .045)], n, 'dark', key='cember', caps=False)
        barrel(ground(1652, 1378), .425, .94)
        barrel(ground(1742, 1346), .39, .9)
        def coil(p, r, turns, wide=.05):
            c = p + unit(back) * r
            n = 6 if self.far else 8
            for k in range(1 if self.far else turns):
                q = r * (1 - .08 * k)
                ring = [c + np.array([q * cos(t), q * sin(t), wide * (1 + 1.8 * k)]) for t in np.linspace(0, TAU, n + 1)]
                self.rope(ring, wide if not self.far else wide * 1.6, 'rope', 4)
            if not self.far: self.rope([c + np.array([r * .8, -r * .5, wide]), c + np.array([r * 1.25, -r * .5, wide]), c + np.array([r * 1.5, -r * .25, wide])], wide, 'rope', 4)
        if not self.far:
            coil(ground(1552, 1388), .3, 2)
            coil(ground(1795, 1360), .3, 3)
        turn = X * cos(-.12) + Y * sin(-.12)
        for u, v, w, d, h, what in ((550, 1322, .72, .5, .46, 'yesil'), (640, 1328, .56, .42, .33, 'limon'), (1412, 1388, .72, .5, .44, 'limon')):
            c = ground(u, v) + unit(back) * d * .5
            self.crate(c, w, d, h, turn)
            if what == 'limon': self.heap(c + Z * h * .9, w * .8, d * .8, 8, .08, turn)
            else: self.curtain('yesil', c + Z * h * .86, turn, w * 1.05, .3, -Y, 3)
        # Yan kaldırım ve arka avlunun malları.
        cut = np.linspace(2.75, 7.6, 2 if self.far else 8)
        self.group = 'kaldirim'
        self.steps([np.array([(1.92, a + .006, .09), (1.92, b - .006, .09), (1.92, b - .006, 0), (1.92, a + .006, 0)]) for a, b in zip(cut, cut[1:])], -X * .9)
        if self.far: return
        self.group = 'avlu'
        self.crate(np.array([-1.0, self.REAR + .62, 0]), .8, .55, .5)
        self.crate(np.array([-1.05, self.REAR + .6, .5]), .6, .45, .34)
        self.crate(np.array([self.LEFT - .5, 3.6, 0]), .5, .75, .5)
        barrel(np.array([self.LEFT - .55, 4.85, 0]), .38, .88)

    def green(self):
        self.group = 'asma'
        for name, y in (('salkim1', -.12), ('salkim2', -.74), ('salkim3', -.66), ('salkim4', -.6), ('asma2', -.5), ('asma3', -.3), ('asma1', -.36)):
            self.painted(name, self.boxed(name), y, hang=4.7 if name[0] == 's' and name != 'salkim1' else None)
        # Kartların arkasına kalınlık, görünmeyen yüzlere sarkan dallar.
        bunches = ('salkim5', 'salkim6', 'salkim7')
        spots = [(-6.3, -.62, 4.55), (-5.7, -.66, 4.5), (-1.9, -.6, 4.5), (-1.1, -.55, 4.75), (-.4, -.5, 4.7), (.34, .1, 4.6), (.34, .75, 4.5), (w := self.WEST, -.3, 7.0)]
        spots += [(self.LEFT - .35, y, 3.5) for y in (.6, 1.5, 4.8, 6.4)] + [(x, self.DEEP + .5, 6.95) for x in (-6.2, -4.1, -.6)] + [(x, self.REAR + .5, 3.3) for x in (-6.4, -2.9, -.2)]
        for i, (x, y, z) in enumerate(spots[::4] if self.far else spots):
            h = self.r(.62, .9)
            self.curtain(bunches[i % 3], np.array([x, y, z - h]), X * cos(i) + Y * sin(i), h * .5, h, -Y if y < 2 else Y, hang=z)
        if not self.far:
            for i, (p, right, out) in enumerate((((self.LEFT - .4, 1.1, 3.35), Y, -X), ((self.LEFT - .4, 5.6, 3.35), Y, -X), ((-6.3, self.DEEP + .55, 6.8), X, Y), ((-4.6, self.REAR + .55, 3.1), X, Y), ((-.4, self.REAR + .55, 3.1), X, Y), ((.42, .4, 4.35), Y, X))):
                self.card(('asma1', 'salkim3', 'salkim2')[i % 3], np.array(p) - Z * .3, right, Z, 1.3, .9, out, bend=.06, flip=bool(i % 2))
        self.group = 'cicek'
        spots = ((1.75, 2.85, 'cim1', .5), (1.8, 6.2, 'cim2', .5), (1.35, 7.6, 'cim1', .5), (-8.9, 1.2, 'cim1', .5), (-8.85, 5.4, 'cim2', .5), (-5.2, 7.75, 'cim1', .5), (-2.2, 7.7, 'cim2', .45), (-7.6, 7.65, 'cim2', .5), (.55, .7, 'cim2', .3), (-6.0, -.55, 'cim2', .3), (-1.5, -.5, 'cim1', .3))
        for x, y, name, s in spots[::3] if self.far else spots: self.curtain(name, np.array([x, y, -.02]), self.camera.r, s, s * .9, -Y, 2)


if __name__ == '__main__': make(ShopHouse)
