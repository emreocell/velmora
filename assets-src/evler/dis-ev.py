"""Rüzgâr Dişleri evi: dibi genişleyen taş kule, çıkmalı ahşap kat, içbükey arduvaz çatı, çanlar ve flamalar."""
from bolge import *

RIDGE_X = -1.92
RIGHT = [(1.66, 6.5), (1.27, 6.73), (.87, 7.04), (.51, 7.34), (.08, 7.78), (-.24, 8.2), (-.63, 8.85), (-.93, 9.35), (-1.23, 9.96), (-1.44, 10.4), (RIDGE_X + .12, 11.12)]
LEFT = [(-6.42, 6.98), (-5.81, 7.22), (-5.35, 7.46), (-4.82, 7.88), (-4.38, 8.28), (-3.96, 8.7), (-3.55, 9.1), (-3.15, 9.52), (-2.84, 9.92), (-2.46, 10.38), (RIDGE_X - .12, 11.12)]
WING = 3.72                                 # çıkmanın mahyası
WING_LEFT = [(1.86, 6.16), (2.2, 6.32), (2.53, 6.56), (2.85, 6.85), (3.1, 7.12), (3.42, 7.56), (WING - .06, 8.02)]
WING_RIGHT = [(6.1, 6.16), (5.5, 6.32), (4.95, 6.6), (4.6, 6.92), (4.3, 7.26), (4.02, 7.62), (WING + .06, 8.02)]
STRIPS = [[(1205, 776), (1385, 806), (1385, 822), (1205, 792)], [(800, 799), (925, 783), (925, 797), (800, 811)], [(1395, 816), (1530, 806), (1530, 822), (1395, 832)], [(1380, 845), (1545, 836), (1545, 856), (1380, 862)], [(1064, 346), (1128, 452), (1113, 462), (1048, 356)]]


def height(profile, x):
    p = np.array(sorted(profile))
    return np.interp(x, p[:, 0], p[:, 1])


class RidgeHouse(Yapi):
    name = 'dis-ev'
    camera = Camera.corner((2560, 1446), 2075, 42.4, 1003, 1197, 1335, 18.6)
    crop, scale, side, grow = (668, 8, 1838, 1412), 1.2, True, 1.06
    stain, share, slack = 1.3, .1, 2.6      # arduvazın üstündeki ip ve çakıl örnek olmaz; duvar önündeki kirişlerin yeri silinir
    donors = [(1065, 1272, 60, 52), (1010, 1270, 46, 58), (1185, 1100, 84, 36), (1175, 1145, 130, 34), (1115, 1207, 66, 70), (920, 1172, 60, 56), (912, 1112, 36, 44), (995, 1318, 64, 44), (1065, 1332, 54, 44), (1195, 975, 66, 46), (1200, 918, 60, 44), (1320, 1290, 90, 34), (955, 1230, 66, 40)]
    swatches = {
        'plaster': (1416, 0, 632, 420, 110, calm(grain([(965, 1095, 1075, 1185), (1010, 1060, 1090, 1140), (1125, 1015, 1200, 1075)], block=56))),
        'under': (1416, 424, 632, 300, 80, roofing([[(1060, 300), (1190, 310), (1300, 470), (1160, 480)], [(1240, 340), (1400, 368), (1470, 470), (1310, 470)], [(1060, 300), (1190, 310), (1300, 470), (1160, 480)]])),
        'tahta': (1416, 728, 632, 260, 130, grain([(1206, 650, 1246, 742), (1325, 712, 1392, 764), (1402, 700, 1452, 790), (915, 455, 960, 530), (870, 500, 912, 545), (1075, 440, 1104, 505)], True, 26, 1.2)),
        'wood': (1416, 992, 632, 200, 150, strips(STRIPS)),
        'stone': (1416, 1196, 632, 240, 150, grain([(1042, 1246, 1094, 1298), (1130, 1012, 1192, 1072), (1088, 1175, 1146, 1238), (915, 1210, 990, 1250), (1370, 1210, 1430, 1244)], block=30)),
        'bronz': (1416, 1440, 200, 120, 200, flat((62, 104, 134), .3)),
        'dark': (1620, 1440, 140, 120, 200, flat((52, 50, 50))),
        'rope': (1764, 1440, 140, 120, 200, flat((104, 146, 178), .2)),
        'glow': (1908, 1440, 140, 120, 160, flat((22, 122, 224), .2)),
        'moss': (1416, 1564, 300, 120, 200, flat((28, 112, 122), .3)),
        'glass': (1720, 1564, 140, 120, 160, flat((74, 78, 72), .2)),
        'cloth': (1864, 1564, 184, 120, 160, flat((48, 48, 176), .12)),
    }
    shelf = (0, 1690, 1560, 358)
    plate = ((880, 560, 1560, 1010), 1566, 1692, .7)
    plants = {
        'kizil': ((732, 852, 842, 1112), dict(mode='zemin')), 'sari': ((1672, 838, 1834, 1126), dict(mode='zemin', shape=[(1676, 850), (1690, 852), (1712, 862), (1722, 846), (1832, 1080), (1800, 1124), (1700, 1010)])),
        'koyu': ((1576, 918, 1682, 1104), dict(mode='zemin', shape=[(1580, 922), (1614, 926), (1630, 1010), (1682, 1086), (1646, 1104), (1600, 1040)])),
        'perde1': ((868, 552, 982, 604), dict(mode='zemin', shape=[(870, 566), (900, 576), (940, 574), (981, 552), (981, 562), (950, 594), (915, 603), (885, 592)])),
        'perde2': ((980, 534, 1080, 588), dict(mode='zemin', shape=[(982, 550), (1010, 558), (1040, 556), (1079, 534), (1078, 548), (1050, 578), (1025, 587), (1000, 576)])),
        'perde3': ((1306, 618, 1464, 702), dict(mode='zemin', shape=[(1307, 620), (1340, 648), (1385, 668), (1430, 672), (1463, 668), (1440, 690), (1410, 700), (1375, 692), (1335, 665)])),
        'cicek1': ((1222, 1194, 1284, 1266), dict(petal=True)), 'cicek2': ((1112, 1308, 1212, 1382), dict(petal=True)), 'cicek3': ((1396, 1322, 1492, 1398), dict(petal=True)), 'cicek4': ((764, 1240, 812, 1304), dict(mode='zemin')), 'cicek5': ((1666, 1234, 1712, 1290), dict(mode='zemin')),
        'yosun1': ((832, 1174, 914, 1238), dict()), 'yosun2': ((862, 1264, 972, 1308), dict()), 'yosun3': ((1086, 1284, 1196, 1330), dict()), 'yosun4': ((1166, 1236, 1246, 1282), dict()),
        'cim1': ((1216, 1380, 1292, 1406), dict(lift=1.2)), 'cim2': ((1330, 1336, 1400, 1396), dict(lift=1.2)), 'cim3': ((708, 1290, 800, 1332), dict(lift=1.2)), 'cim4': ((1724, 1286, 1796, 1328), dict(lift=1.2)),
        'cim5': ((880, 1310, 912, 1346), dict(lift=1.2)),
    }
    erase_shapes = ([(1290, 900), (1455, 900), (1455, 1010), (1290, 1010)], [(1012, 940), (1060, 940), (1060, 1010), (1012, 1010)])
    texture = (985, 1110, 1072, 1172)
    WEST, BACK = -4.72, 5.5                 # kule tabanı; öndeki köşe orijin
    FLOOR, X0, X1, Y0, Y1 = 5.05, -4.36, .25, -.45, 5.75
    FRONT, TAIL = -1.25, 6.4                # ana çatının iki ucu

    @classmethod
    def dirty(cls, filled):
        return filled[..., 0] < filled[..., 2] * cls.stain

    @classmethod
    def timber(cls, raw):
        hue, sat, val = cv.split(cv.cvtColor(cv.GaussianBlur(raw, (0, 0), 2).astype('float32') / 255, cv.COLOR_BGR2HSV))
        return (hue > 6) & (hue < 38) & (sat > .3) & (val < .82)

    def build(self):
        self.center = np.array([-2.2, 2.6, 0])
        self.moving = {}
        self.tower()
        self.door()
        self.platform()
        self.deck()
        self.upper()
        self.wing()
        self.roof()
        self.ridge()
        self.bells()
        self.flags()
        self.rocks()

    # --- kule --------------------------------------------------------------
    def inset(self, z):
        return .4 * (1 - (1 - min(max(z, 0) / 4.6, 1)) ** 1.7)

    def skin(self, u, v, axis=1):
        """Resim noktasının yatık duvardaki yeri."""
        d = .2
        for _ in range(6):
            p = self.at(u, v, d if axis == 1 else -d, axis)
            d = self.inset(p[2])
        return p

    def wall_point(self, side, s, z):
        """Dört yüzden birinde (ön, sağ, arka, sol) boyuna oran ve yükseklik."""
        i = self.inset(z)
        a, b, c, d = np.array([self.WEST + i, i, z]), np.array([-i, i, z]), np.array([-i, self.BACK - i, z]), np.array([self.WEST + i, self.BACK - i, z])
        ring = [a, b, c, d]
        return mix(ring[side], ring[(side + 1) % 4], s)

    def tower(self):
        self.group = 'kule'
        outs = (-Y, X, Y, -X)
        for k, out in enumerate(outs):
            nx, ny = (3, 4) if self.far else (10, 14)
            self.grid(lambda s, v: self.wall_point(k, s, 4.8 * v) + out * .025 * sin(s * 9 + v * 13 + k) * (0 < s < 1), nx, ny, 'plaster', out=out, soft=.55)
        self.group = 'tas'
        def quoin(l, c, r, t, b, key='kose'):
            a, e = self.skin(c, t), self.skin(c, b)
            w, d = np.linalg.norm(self.skin(l, t) - a), np.linalg.norm(self.skin(r, t, 0) - self.skin(c, t, 0))
            i = self.inset((a[2] + e[2]) / 2)
            self.corner(np.array([-i, i, 0]), -X, Y, w, d, max(0, e[2]), a[2], depth=.1, key=key, flare=0)
        if not self.far:
            for row in ((1158, 1197, 1236, 826, 846), (1158, 1197, 1237, 847, 888), (1160, 1197, 1232, 890, 946), (1155, 1197, 1250, 948, 1001), (1112, 1197, 1250, 1003, 1080), (1134, 1197, 1234, 1082, 1122), (1102, 1197, 1250, 1124, 1163), (1150, 1197, 1240, 1166, 1250), (1150, 1197, 1240, 1252, 1330)): quoin(*row)
        def field(boxes, axis=1, depth=.1):
            if self.far: return
            for x0, y0, x1, y1 in boxes:
                ring = outline([(x0 + x1) / 2, (y0 + y1) / 2], x1 - x0, y1 - y0, 10, .5, .2)
                self.stone([self.skin(*p, axis) for p in ring], -Y if axis == 1 else X, depth, .84).key = 'moloz'
        field([(893, 1086, 933, 1140), (936, 1118, 970, 1142), (884, 1140, 962, 1206), (915, 1204, 1000, 1260), (985, 1236, 1036, 1303), (1034, 1240, 1101, 1309), (1014, 1200, 1081, 1238), (1076, 1168, 1152, 1250), (957, 1290, 1038, 1346), (1034, 1304, 1097, 1360), (904, 1030, 931, 1084), (1100, 1246, 1152, 1284), (1096, 1282, 1152, 1312), (940, 850, 985, 882), (906, 958, 940, 1024)])
        field([(1236, 1097, 1288, 1147), (1252, 1118, 1322, 1166), (1228, 1150, 1290, 1234), (1255, 1033, 1310, 1062), (1284, 1062, 1316, 1118), (1424, 1008, 1450, 1036), (1428, 1084, 1458, 1112), (1470, 1058, 1492, 1092), (1488, 1050, 1542, 1112), (1498, 1108, 1546, 1160), (1450, 1096, 1500, 1160), (1236, 985, 1285, 1040), (1504, 985, 1534, 1050)], 0)
        # Arka köşeler, dip taşları ve gövdeye dağılan bloklar.
        for c, x, y, k in ((self.WEST, 1, 1, 0), (self.WEST, 1, -1, 1), (0, -1, -1, 2)):
            z, j = 0, 0
            while z < 4.6 and not self.far:
                t, long, short = self.r(.32, .5), self.r(.6, .9), self.r(.34, .5)
                t = min(t, 4.7 - z)
                i = self.inset(z + t / 2)
                self.corner(np.array([c + x * i, (i if y > 0 else self.BACK - i), 0]), X * x, Y * y, *((long, short) if j % 2 else (short, long)), z, z + t, depth=.1, flare=0)
                z, j = z + t, j + 1
        if self.far: return
        for side, spots in ((2, 26), (3, 22)):
            right, out = (-X, Y) if side == 2 else (-Y, -X)
            for i in range(spots):
                row = i // 8 if i < 18 else 3 + i % 5
                s, z = ((i % 8 + .6) / 8.2, .24 + .42 * row) if i < 18 else (self.r(.14, .86), self.r(1.6, 4.3))
                if i < 18 and row and self.r(0, 1) < .3 * row: continue
                w, h = self.r(.5, .68), self.r(.36, .46)
                c = self.wall_point(side, s, z) + out * (.03 if i > 17 else 0)
                up = unit(self.wall_point(side, s, z + .2) - self.wall_point(side, s, z - .2))
                self.rubble(np.array([c + right * p + up * q for p, q in outline([0, 0], w, h, 9, .5, self.r(0, 1))]), right, up, out, .1)

    def oval(self, c, out, r, squash=1., group='goz', frame='wood', bars=2, seat=0):
        """Yuvarlak, ışıklı pencere: halka, cam, çapraz çıta."""
        self.group = group
        right = np.cross(Z, out)
        n = 8 if self.far else 16
        ring = lambda k, d: [c + right * k * r * cos(a) + Z * k * r * sin(a) * squash + out * d for a in np.linspace(0, TAU, n, endpoint=False)]
        self.add([*ring(.74, .03), ], [tuple(range(n))], 'glow', out=out, glow=.85)
        levels = [ring(1, seat), ring(1, .1), ring(.93, .13), ring(.78, .12), ring(.72, .02)] if not self.far else [ring(1, seat), ring(.98, .1), ring(.74, .06)]
        m = len(levels)
        q = self.add(np.concatenate(levels), [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m - 1) for i in range(n)], frame, soft=.4, grain=right)
        self.outward(q, c + out * .02, r * .85, out)
        if self.far: return
        for i in range(bars):
            d = right if i else Z * squash
            self.beam(c - d * r * .72 + out * .05, c + d * r * .72 + out * .05, .05, .05, out, 1, 0)

    def outward(self, q, c, r, out):
        """Halka kesitinin yüzleri halkanın çekirdek çemberinden dışa bakar."""
        t = q.p[q.f]
        m = t.mean(1) - c
        flat = m - np.outer(m @ out, out)
        core = flat / np.linalg.norm(flat, axis=1, keepdims=True) * r
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        back = np.einsum('ij,ij->i', n, m - core) < 0
        q.f[back] = q.f[back][:, ::-1]

    def arched(self, box, top, plane, axis, kind, depth, **o):
        """Üstü kemerli kapı ya da göz: x0, x1 dip; `top` kemer noktaları (resimde)."""
        x0, x1, base0, base1 = box
        shape = [(x0, base0), *top, (x1, base1)]
        out = -Y if axis == 1 else X
        face = [self.at(*p, plane, axis) for p in shape]
        self.loft([[p + out * depth for p in face], [p - out * .06 for p in face]], kind, **o)

    def door(self):
        self.group = 'kapi'
        x = -.16
        self.arched((1340, 1396, 1156, 1152), [(1340, 1010), (1346, 978), (1360, 962), (1376, 958), (1390, 975), (1396, 1005)], x, 0, 'tahta', .02)
        self.group = 'kasa'
        def post(points, depth=.2, grain=Z): self.loft([[self.at(*p, x + d, 0) for p in points] for d in (depth, -.2)], 'wood', soft=.25, grain=grain)
        post([(1318, 992), (1338, 985), (1345, 1160), (1322, 1158)])
        post([(1392, 980), (1412, 985), (1428, 1146), (1396, 1154)])
        post([(1298, 964), (1374, 911), (1388, 940), (1350, 965), (1312, 999)], .34, unit(Y * .75 + Z * .6))
        post([(1384, 911), (1446, 970), (1432, 999), (1394, 962), (1376, 940)], .34, unit(Y * .75 - Z * .65))
        post([(1366, 912), (1390, 915), (1392, 950), (1376, 950)], .4)
        if self.far: return
        self.group = 'demir'
        for v in (1010, 1118): self.panel([(1341, v), (1394, v + 1), (1394, v + 12), (1341, v + 12)], x + .06, .05, 0, 'dark', paint=False)
        c = self.at(1386, 1062, x + .08, 0)
        ring = [c + Y * .1 * cos(a) + Z * .12 * sin(a) for a in np.linspace(0, TAU, 11)]
        for a, b in zip(ring, ring[1:]): self.tube(a, b, .018, 5, kind='dark')
        # Öndeki mazgal.
        self.group = 'mazgal'
        y = self.inset(3.2) - .02
        self.arched((1031, 1048, 996, 998), [(1031, 972), (1036, 962), (1042, 960), (1048, 970)], y, 1, 'glow', .02, glow=.5)
        self.stones([[(1018, 960), (1034, 946), (1040, 960), (1031, 974)], [(1034, 946), (1050, 952), (1054, 972), (1046, 966)], [(1018, 962), (1031, 974), (1031, 996), (1018, 998)], [(1048, 968), (1055, 974), (1055, 998), (1048, 998)], [(1014, 998), (1056, 998), (1056, 1014), (1014, 1014)]], y - .09, .2)
        spot = np.array([-2.56, y, 3.2])
        self.copy(['mazgal'], mover(spot, pi, [-2.9, self.BACK - y, 3.1]))
        self.copy(['mazgal'], mover(spot, -pi / 2, [self.WEST + y, 3.1, 2.7]))

    # --- taş sahanlık ve basamaklar -----------------------------------------
    def platform(self):
        self.group = 'sahanlik'
        top, x1, y0, y1 = 1.34, 2.72, .72, 4.1
        rows = np.array([y0 - .06, 1.45, 2.2, 3.05, y1 + .06]) if not self.far else np.array([y0, y1])
        for j, (a, b) in enumerate(zip(rows, rows[1:])):
            cut = [-.3, x1 + .06] if self.far else [-.3, *(mix(-.3, x1, t) for t in ((.3, .66), (.42, .74), (.26, .6), (.36, .7))[j]), x1 + .06]
            for c, d in zip(cut, cut[1:]):
                z = lambda x: top + .09 * (1 - x / x1) + (0 if self.far else .015 * sin(c * 9 + j))
                face_ = [np.array([x, y, z(x)]) for x, y in ((c + .01, b - .01), (d - .01, b - .01), (d - .01, a + .01), (c + .01, a + .01))]
                if self.far: self.slab(face_, -Z * .1, 'stone', key='blok')
                else: self.block(face_, -Z * .16, 'stone', round_=.1, bulge=.02, key='blok')
        def face(a, b, rows, out, last=False):
            """Sırayla dizili bloklar; a-b dip, üstte biraz içeri çekilir."""
            d, size = unit(b - a), np.linalg.norm(b - a)
            z = 0
            for j, h in enumerate(rows):
                n = 1 if self.far else max(1, round(size / (.95 if j % 2 else .75)))
                cut = np.linspace(0, size, n + 1)
                if n > 1: cut[1:-1] += self.rng.uniform(-.14, .14, n - 1)
                lean = lambda v: out * (.16 * (1 - v / top) ** 1.3)
                for s, e in zip(cut, cut[1:]):
                    p = [a + d * (s + .008) + Z * (z + h) + lean(z + h), a + d * (e - .008) + Z * (z + h) + lean(z + h), a + d * (e - .008) + Z * z + lean(z), a + d * (s + .008) + Z * z + lean(z)]
                    if self.far: self.slab(p, -out * .5, 'stone', key='blok')
                    else: self.block(p, -out * .55, 'stone', round_=.12, bulge=self.r(.03, .06), key='blok')
                z += h
        rows = (.5, .46, .38) if not self.far else (1.34,)
        face(np.array([x1, y0, 0]), np.array([x1, y1, 0]), rows, X)
        face(np.array([x1, y1, 0]), np.array([-.1, y1, 0]), rows, Y)
        face(np.array([.4, y0, 0]), np.array([x1, y0, 0]), rows, -Y)
        self.group = 'basamak'
        for i, (z, y, a, b) in enumerate(((.26, -1.75, 1.0, 2.74), (.53, -1.16, .95, 2.76), (.8, -.56, .85, 2.78), (1.07, .06, .7, 2.76))):
            cut = [a, b] if self.far else [a, *(mix(a, b, t) for t in ((.3, .62), (.42, .74), (.34, .68), (.28, .62))[i]), b]
            self.steps([np.array([(s + .008, y, z), (e - .008, y, z), (e - .008, y, z - .28), (s + .008, y, z - .28)]) + Z * self.r(-.015, .015) for s, e in zip(cut, cut[1:])], Y * .8, bulge=.035)
        self.slab([[2.72, -1.7, .2], [2.72, .8, 1.0], [2.72, .8, 0], [2.72, -1.7, 0]], -X * .4, 'stone')
        self.group = 'dikme'
        for (u, v0, v1), z in (((1583, 1112, 1172), 1.36), ):
            p = np.array([2.35, 3.8, z])
            self.beam(p, p + Z * .82, .2, .2, Y, 1, .01)
            self.beam(p + Z * .6, np.array([-.3, 3.98, z + .62]), .09, .12, Z, 1, 0)
        self.beam((.42, 3.62, 1.36), (.12, 3.66, 2.05), .1, .2, Y, 1, .01)

    # --- çıkma katı ----------------------------------------------------------
    def deck(self):
        """Balkon tablası, taban kirişleri, eli böğründeler."""
        self.group = 'taban'
        f, y = self.FLOOR, -1.95
        plank = lambda a, b, w=.24, h=.24, **o: self.plank(np.array(a, float), np.array(b, float), w, h, pieces=2, **o)
        lines = np.linspace(y, self.Y0, 2 if self.far else 7)
        for a, b in zip(lines, lines[1:]): self.slab([[-4.2, a + .01, f - self.r(0, .025)], [.12, a + .01, f - .01], [.12, b - .01, f - .01], [-4.2, b - .01, f - self.r(0, .025)]], -Z * .08, 'wood', key='doseme')
        self.slab([[self.X0 - .1, self.Y0 - .05, f - .1], [.35, self.Y0 - .05, f - .1], [.35, self.Y1, f - .1], [self.X0 - .1, self.Y1, f - .1]], -Z * .1, 'tahta')
        plank((-4.24, y, f - .12), (.18, y, f - .12), .2, .26)
        plank((.12, y - .05, f - .12), (.12, self.Y0 + .1, f - .12), .22, .26)
        plank((-4.18, y, f - .12), (-4.18, self.Y0 + .1, f - .12), .22, .24)
        plank((.36, self.Y0 - .3, f - .08), (.36, 2.7, f - .08), .24, .3)
        plank((-4.42, self.Y0 - .1, f - .1), (-4.42, self.Y1 + .15, f - .1), .24, .3)
        plank((-4.55, self.Y1 + .02, f - .1), (.5, self.Y1 + .02, f - .1), .24, .3)
        for u, v in ((816, 828), (882, 812), (984, 810), (1062, 800)):
            x = self.at(u, v, y - .1)[0]
            plank((x, y - .12, f - .36), (x, .5, f - .36), .25, .25)
        for z, a, b in ((.5, .1, 1.05), (1.95, .1, 1.05)): plank((-.4, z, f - .4), (b, z, f - .4), .24, .26)
        for z in () if self.far else (.8, 2.6, 4.4): plank((-4.95, z, f - .38), (-4.2, z, f - .38), .22, .24)
        for x in (-3.6, -2.2, -.8): plank((x, self.Y1 + .45, f - .38), (x, self.Y1 - .5, f - .38), .22, .24)
        self.group = 'payanda'
        def brace(foot, tip, w=.21):
            foot, tip = np.array(foot, float), np.array(tip, float)
            out = unit((tip - foot) * [1, 1, 0])
            plank(foot, tip, w, .24)
            plank(foot * [1, 1, 0] - out * .02 + Z * (foot[2] - .3), foot * [1, 1, 0] - out * .02 + Z * (f - .2), w * 1.1, .2)
            if not self.far: self.slabs(foot - Z * .34 + out * .04, .27, .25, .36, 'wood', 'pabuc')
        for x, tip in ((-4.36, -.72), (-2.31, -.55), (-1.13, -.66)): brace((x, .3, 3.76), (x, tip, f - .24))
        for z, tip in ((1.1, .52), (4.14, .78), (5.0, .7)): brace((-.3, z, 3.7), (tip, z, f - .28))
        for z in (.8, 2.6, 4.4): brace((-4.42, z, 3.9), (-4.86, z, f - .5), .17)
        for x in (-3.6, -2.2, -.8): brace((x, self.BACK - .3, 3.9), (x, self.Y1 + .32, f - .5), .17)
        self.group = 'korkuluk'
        def post(x, y, h=.95): plank((x, y, f - .02), (x, y, f + h), .15)
        py = y + .1
        post(-3.98, py, .82)
        post(.02, py, 1.02)
        rail = lambda a, b: plank(a, b, .11, .11)
        rail((-4.05, py, f + .7), (.05, py, f + .7))
        rail((-3.98, py, f + .7), (-3.98, self.Y0, f + .7))
        rail((.02, py, f + .72), (.02, self.Y0, f + .72))
        for x in (self.at(u, 740, py)[0] for u in ((887,) if self.far else (846, 887, 952, 1000))): self.beam((x, py, f), (x, py, f + .68), .09, .08, Y, 1, .01, key='cita')
        for z in np.linspace(py + .5, self.Y0 - .3, 1 if self.far else 2):
            for x in (-3.98, .02): self.beam((x, z, f), (x, z, f + .68), .09, .08, X, 1, .01, key='cita')

    def upper(self):
        """Ana kat: önde sıvalı balkon duvarı, üstünde tahta kalkan; öteki yüzler tahta."""
        f, x0, x1, y0, y1 = self.FLOOR, self.X0, self.X1, self.Y0, self.Y1
        roof = lambda x: min(height(LEFT, x), height(RIGHT, x)) - .12
        self.group = 'duvar'
        self.grid(lambda u, v: np.array([mix(x0, x1, u), y0, mix(f - .1, 7.4, v)]), 3 if self.far else 8, 2 if self.far else 5, 'plaster', out=-Y)
        p = lambda x, y: np.array([x, y, 0.])
        gable = [p(x, y0 - .18) + Z * (roof(x) if t else 7.3) for t in (0, 1) for x in ((x0 + .2, x1 - .3) if t == 0 else ())]
        self.boards(p(-4.2, y0 - .16), p(.1, y0 - .16), 7.28, lambda u: min(roof(-4.2 + u), 10.4))
        self.boards(p(x1, y0), p(x1, 2.55), f, 6.95)
        self.boards(p(x1, 4.7), p(x1, y1), f, 6.95)
        self.boards(p(x1, y1), p(x0, y1), f, lambda u: min(roof(x1 - u), 10.6))
        self.boards(p(x0, y1), p(x0, y0), f, 7.75)
        self.group = 'dikme2'
        plank = lambda a, b, w=.24, h=.24, **o: self.plank(np.array(a, float), np.array(b, float), w, h, pieces=2, **o)
        for x, y, z in ((x1 - .04, y0 - .02, 7.), (x0 + .06, y0 - .02, 7.5), (x1 - .02, y1, 7.), (x0, y1, 7.5)): plank((x, y, f - .05), (x, y, z), .27)
        plank((x0 - .2, y0 - .2, 7.3), (x1 + .1, y0 - .2, 7.3), .22, .26)
        plank((x0 - .2, y1 + .06, 7.3), (x1 + .1, y1 + .06, 7.3), .2, .24)
        plank((x1 + .05, y0 + .1, f + .32), (x1 + .05, 2.4, f + .32), .1, .22)
        self.oval(np.array([-1.92, y0 - .22, 8.36]), -Y, .56, 1.03)
        self.oval(np.array([x1 + .03, .8, 6.1]), X, .5, 1.06, 'goz2')
        spot = np.array([x1 + .03, .8, 6.1])
        self.copy(['goz2'], mover(spot, pi / 2, [-2, y1 + .05, 8.5]))
        for x in (-3.2, -.9): self.copy(['goz2'], mover(spot, pi / 2, [x, y1 + .03, 6.1]))
        for y in (1.1, 4.1): self.copy(['goz2'], mover(spot, pi, [x0 - .03, y, 6.2]))
        # Balkon kapısı ve iki küçük göz.
        self.group = 'balkon'
        y = y0 - .02
        self.arched((988, 1056, 770, 762), [(988, 660), (996, 632), (1012, 615), (1028, 611), (1046, 622), (1056, 645)], y, 1, 'glass', .02)
        frame = [[(966, 772), (966, 655), (988, 655), (988, 770)], [(966, 655), (974, 622), (1000, 634), (988, 660)], [(974, 622), (1000, 598), (1014, 614), (1000, 634)], [(1000, 598), (1034, 595), (1032, 612), (1014, 614)], [(1034, 595), (1062, 614), (1048, 626), (1032, 612)], [(1062, 614), (1072, 650), (1056, 654), (1048, 626)], [(1056, 652), (1072, 650), (1072, 760), (1056, 762)]]
        for shape in frame[::1 if not self.far else 1]: self.loft([[self.at(*q, y - d) for q in shape] for d in (.13, -.05)], 'wood', soft=.25, grain=Z)
        if self.far: return
        self.panel([(988, 706), (1056, 696), (1056, 762), (988, 770)], y - .05, .05, 1, 'tahta', paint=False)
        for u, v in ((1110, 635), (920, 658)):
            c = self.at(u, v, y)
            self.stone([c + X * .2 * cos(a) - Z * .22 * sin(a) for a in np.linspace(0, TAU, 9, endpoint=False)], -Y, .07, .7).key = 'gozcuk'

    def wing(self):
        """Sağdaki küçük çıkma: kendi beşik çatısı altında tahta oda."""
        f, x0, x, a, b = self.FLOOR - .12, self.X1, 1.9, 2.52, 4.76
        self.group = 'cikma'
        p = lambda x, y: np.array([x, y, 0.])
        top = lambda y: min(height(WING_LEFT, y), height(WING_RIGHT, y)) - .1
        self.boards(p(x, a), p(x, b), f, lambda u: top(a + u))
        self.boards(p(x0 - .1, a), p(x, a), f, 6.42)
        self.boards(p(x, b), p(x0 - .1, b), f, 6.6)
        self.slab([[x0, a, f - .02], [x, a, f - .02], [x, b, f - .02], [x0, b, f - .02]], -Z * .1, 'tahta')
        plank = lambda a, b, w=.24, h=.24, **o: self.plank(np.array(a, float), np.array(b, float), w, h, pieces=2, **o)
        for y in (a, b): plank((x, y, f - .1), (x, y, 6.35), .24)
        plank((x0 - .2, a - .03, f - .02), (x + .2, a - .03, f - .02), .24, .3)
        plank((x + .04, a - .2, f - .06), (x + .04, b + .2, f - .06), .24, .3)
        plank((x0 - .2, b + .03, f - .02), (x + .2, b + .03, f - .02), .24, .3)
        plank((x0 + .1, a - .1, f - .36), (x + .35, a - .1, f - .36), .26, .28)
        plank((x + .02, a - .15, f - .36), (x + .02, b + .2, f - .36), .24, .28)
        for y0, y1, z in ((a - .1, WING, 0), (b + .1, WING, 0)): plank((x + .1, y0, 6.42), (x + .1, (y0 + WING) / 2, top((y0 + WING) / 2) - .1), .14, .16)
        plank((x + .12, a - .05, 6.5), (x + .12, b + .05, 6.5), .16, .18)
        plank((x + .1, 3.2, 5.5), (x + .1, 4.25, 5.5), .2, .1)
        self.oval(np.array([x + .06, 3.68, 6.0]), X, .46, 1.12, 'goz3')

    # --- çatı ------------------------------------------------------------------
    def roof(self):
        self.group = 'cati'
        a, b, wx = self.FRONT, self.TAIL, 2.55
        main = lambda q, slack: not (WING_LEFT[0][0] < q[1] < WING_RIGHT[0][0] and q[2] < min(height(WING_LEFT, q[1]), height(WING_RIGHT, q[1])) - .12 - slack)
        over = lambda q, slack: q[0] > .7 or q[2] > height(RIGHT, q[0]) - .14 - slack
        self.slates([(x, 0, z) for x, z in RIGHT], a, b, 12, 13, Y, 1, main)
        self.slates([(x, 0, z) for x, z in LEFT], a, b, 13, 13, Y, -1)
        self.slates([(0, y, z) for y, z in WING_LEFT], -.6, wx, 5, 8, X, 1, over)
        self.slates([(0, y, z) for y, z in WING_RIGHT], -.6, wx, 6, 8, X, -1, over)
        self.group = 'alinlik'
        def barge(profile, place, w=.13, h=.24, down=.2, step=2):
            pts = [place(q, z - down) for q, z in profile[:-1][::step if not self.far else 6]] + [place(profile[-1][0], profile[-1][1] - down)]
            for p, q in zip(pts, pts[1:]): self.beam(p, q + (q - p) * .04, w, h, unit(np.cross(q - p, np.cross(Z, q - p))), 1, 0, key='alin')
        for profile in (RIGHT, LEFT):
            for y in (a + .02, b - .02): barge(profile, lambda q, z: np.array([q, y, z]))
            if not self.far:
                for y in (a + .62, 1.2, 3.2, b - .6): barge(profile[1:], lambda q, z: np.array([q, y, z]), .12, .16, .22, 3)
        for profile in (WING_LEFT, WING_RIGHT): barge(profile, lambda q, z: np.array([wx - .02, q, z]), down=.18)
        plank = lambda p, q, w=.24, h=.24, **o: self.plank(np.array(p, float), np.array(q, float), w, h, pieces=2, **o)
        for x, z in ((-3.98, 7.55), (.1, 7.4), (-2.62, 8.95), (-1.75, 10.02)):
            plank((x, a - .28, z), (x, self.Y0 - .1, z), .26, .26)
            if not self.far: plank((x, self.Y1, z), (x, b + .2, z), .24, .24)
        for (x, z) in ((1.45, 6.38), (-6.1, 6.86)): plank((x, a - .05, z), (x, b + .05, z), .16, .18)
        for y, z in ((2.1, 6.1), (5.7, 6.08)): plank((.9 if y < 3 else .3, y, z), (wx + .05, y, z), .14, .16)
        plank((x := wx + .3, WING, 7.98), (.2, WING, 7.98), .24, .26)
        if self.far: return
        plank((wx + .1, WING - .32, 7.3), (1.9, WING - .32, 7.3), .2, .2)
        for y in (2.3, 5.1): plank((wx + .12, y, 6.3), (1.8, y, 6.3), .22, .22)
        for p, q in (((self.X1 - .02, self.Y0 - .05, 6.35), (.35, a + .1, 7.05)), ((self.X0 + .05, self.Y0 - .05, 6.4), (-4.6, a + .1, 7.35)), ((self.X0 - .02, 1, 6.6), (-5.6, 1, 7.1)), ((self.X0 - .02, 4.6, 6.6), (-5.6, 4.6, 7.1))): plank(p, q, .14, .18)
        for y in (.3, 1.15, 2.0): plank((.2, y, 6.6), (1.4, y, 6.5), .13, .14)

    def on_roof(self, u, v, lift=.05):
        """Resimdeki noktanın sağ çatıdaki yeri."""
        ray = self.camera.ray(u, v)
        lo, hi = 10., 26.
        over = lambda t: (lambda p: p[2] - height(RIGHT, p[0]) if p[0] < 1.7 else 1)(self.camera.eye + ray * t)
        for t in np.arange(12, 30, .05):
            if over(t) < 0: hi = t; break
        p = self.camera.eye + ray * hi
        return p + unit([.6, 0, .8]) * lift

    def ridge(self):
        self.group = 'boynuz'
        x = RIDGE_X
        path = [(-1.95, 11.2, .74, .62), (-1.2, 11.22, .66, .56), (-.2, 11.1, .54, .5), (1.2, 11.02, .46, .44), (3.2, 10.92, .42, .42), (4.8, 10.98, .44, .42), (5.8, 11.12, .52, .44), (6.75, 11.4, .82, .5)]
        if self.far: path = path[::2] + path[-1:]
        def ring(y, z, h, w):
            e = 0 if self.far else .06
            shape = [(-w / 2, -h / 2 + e), (-w / 2 + e, -h / 2), (w / 2 - e, -h / 2), (w / 2, -h / 2 + e), (w / 2, h / 2 - e), (w / 2 - e, h / 2), (-w / 2 + e, h / 2), (-w / 2, h / 2 - e)] if e else [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
            return [np.array([x + p, y + q * .12, z + q]) for p, q in shape]
        self.loft([ring(*p) for p in path], 'wood', grain=Y, soft=.35)
        self.beam((x, self.FRONT - .3, 10.72), (x, self.Y0, 10.72), .3, .3, Z, 1, 0)
        if self.far: return
        self.group = 'ip'
        def wrap(y, h=.56, w=.5, z=None, r=.04, turns=2):
            z = z or np.interp(y, [p[0] for p in path], [p[1] for p in path])
            for k in range(turns):
                ring = [np.array([x + cos(t) * w / 2 * 1.25, y + k * .09 + .03 * sin(t), z + sin(t) * h / 2 * 1.25]) for t in np.linspace(0, TAU, 9)]
                self.rope(ring, r)
        for y, turns in ((-.62, 2), (.35, 3), (3.55, 2), (4.75, 3)): wrap(y, turns=turns)
        self.slabs(np.array([x + .05, -.7, 11.2]), .16, .16, .36, 'wood')
        def lay(points, r=.035):
            pts = [self.on_roof(u, v) for u, v in points]
            self.rope(pts, r)
            return pts
        lay([(1102, 190), (1140, 235), (1195, 285), (1240, 315), (1290, 338), (1345, 351), (1395, 350), (1424, 342)])
        lay([(1405, 310), (1424, 342), (1455, 400), (1485, 440), (1512, 470)])
        for u, v in ((1195, 285), (1424, 342), (1512, 470), (1104, 185), (1408, 316)): self.ball(self.on_roof(u, v, .04), .085, 'rope', None, 7, 3)
        self.group = 'cakil'
        for u, v, s in ((1090, 235, .34), (1226, 493, .36), (1332, 528, .33)): self.boulder(self.on_roof(u, v, 0), s, s * .8, s * .8, 'kaya', key='cakil', sides=6)
        for x_, y, s in ((-6.0, -.9, .32), (-4.6, 2.2, .36), (-5.4, 4.6, .34), (-3.4, 5.3, .3), (.8, 5.6, .32)):
            z = height(LEFT if x_ < x else RIGHT, x_)
            self.boulder(np.array([x_, y, z]), s, s * .8, s * .8, 'kaya', key='cakil')
        for y, px, s in ((2.35, 1.55, .36), (5.55, 1.9, .32)): self.boulder(np.array([px, y, height(WING_LEFT if y < WING else WING_RIGHT, y)]), s, s * .8, s * .75, 'kaya', key='cakil')
        self.boulder(np.array([x, 5.3, 11.3]), .4, .3, .26, 'kaya', key='cakil')
        wing = lambda px, y: np.array([px, y, height(WING_LEFT, y) + .09])
        self.group = 'ip'
        self.rope([self.on_roof(1340, 560), self.on_roof(1385, 568), wing(1.0, 2.25), wing(1.35, 2.5), wing(1.75, 2.85), wing(2.05, 3.3), wing(2.15, 3.66)], .035)
        self.rope([wing(2.15, 3.66), np.array([2.2, WING + .1, 8.16]), np.array([2.2, WING + .3, height(WING_RIGHT, WING + .3) + .09])], .05)
        self.rope([np.array([-5.9, self.FRONT, 6.95]), np.array([-5.3, -.9, 6.45]), np.array([-4.7, -.6, 6.35]), np.array([-4.36, -.45, 6.5])], .03)

    # --- asılı şeyler -------------------------------------------------------------
    def bells(self):
        self.group = 'canlar'
        a, b = self.FRONT, self.TAIL
        spots = [((728, 645), (728, 718), a, .185), ((862, 575), (862, 640), a - .25, .15), ((902, 600), (902, 640), self.Y0 - .6, .1), ((1085, 545), (1085, 610), a - .25, .15), ((966, 250), (966, 340), a - .1, .2), ((1195, 575), (1195, 652), a + .05, .19), ((880, 860), (880, 958), -.9, .15)]
        for hook, mouth, y, r in spots[:5] if self.far else spots:
            h, m = self.at(*hook, y), self.at(*mouth, y)
            self.bell(h, h[2] - m[2], r)
        for hook, mouth, x, r in (((1742, 700), (1742, 778), 2.5, .2), ((1618, 870), (1618, 946), 1.95, .165), ((1467, 668), (1467, 732), .9, .13)):
            h, m = self.at(*hook, x, 0), self.at(*mouth, x, 0)
            self.bell(h, h[2] - m[2], r)
        for p, r in () if self.far else (((-6.1, b, 6.75), .19), ((-2, b + .1, 10.1), .19), ((-3.98, b + .12, 7.4), .15), ((.1, b + .12, 7.3), .15), ((-4.95, 2.6, 4.6), .15), ((-6.1, 2.6, 6.75), .15)): self.bell(np.array(p), .75, r)

    def flags(self):
        self.group = 'flama'
        box = lambda name: self.boxed(name)
        y = -1.0
        a, b = self.at(784, 856, y), self.at(846, 857, y)
        self.beam(a - X * .05, b + X * .5, .07, .07, Z, 1, .01)
        self.cloth('kizil', box('kizil'), y, 1, a[2])
        a, b = self.at(1660, 858, 2.0, 0), self.at(1728, 838, 2.0, 0)
        self.beam(a - (b - a) * .4, b, .08, .08, Z, 1, .01)
        self.cloth('sari', box('sari'), 2.0, 0, b[2])
        a = self.at(1590, 922, 1.0, 0)
        self.cloth('koyu', box('koyu'), 1.0, 0, a[2])
        self.rope([self.at(1520, 895, 1.0, 0), self.at(1550, 912, 1.0, 0), self.at(1590, 922, 1.0, 0), self.at(1612, 908, 1.2, 0), self.at(1622, 880, 1.8, 0)], .025)
        for name in ('perde1', 'perde2'): self.cloth(name, box(name), self.FRONT - .05, 1, 7.4, 2)
        x0, x1 = 1.35, 1.35
        self.cloth('perde3', box('perde3'), 1.3, 0, 6.5, 2)
        self.rope([self.at(1268, 582, 1.3, 0), self.at(1290, 602, 1.3, 0), self.at(1310, 622, 1.3, 0)], .025)
        self.rope([self.at(1460, 670, 1.3, 0), self.at(1482, 662, 1.35, 0), self.at(1502, 646, 1.4, 0)], .025)
        # Arka yüzdeki flama.
        c = np.array([-4.75, self.Y1 + .1, 4.75])
        self.beam(c, c + Y * 1.1, .07, .07, Z, 1, .01)
        self.banner('sari', lambda s, t: c + Y * (.35 + 1.45 * s) - Z * 2.6 * t, -X, c[2])
        c = np.array([-2.9, self.Y1 + .75, 4.72])
        self.beam(c - Y * .9, c + Y * .1, .07, .07, Z, 1, .01)
        self.banner('kizil', lambda s, t: c + X * (.6 - 1.2 * s) - Z * 2.5 * t, Y, c[2])

    # --- kaya ve bitki ---------------------------------------------------------------
    def rocks(self):
        self.group = 'kaya'
        ground = lambda u, v: self.at(u, v, 0, 2)
        def rock(u0, u1, top, foot, deep=.8, lean=(0, 0)):
            """Resimdeki genişliği ve boyuyla yere oturan kaya."""
            c = ground((u0 + u1) / 2, foot)
            k = self.camera.depth(c) / self.camera.f
            w = (u1 - u0) * k
            c = c + self.camera.d * w * deep * .45
            k = self.camera.depth(c) / self.camera.f
            self.boulder(c * [1, 1, 0], w, w * deep, (foot - top) * k * 1.02, lean=lean)
            return c, w
        rock(802, 912, 1182, 1322, .8, (.12, .25))
        rock(866, 972, 1272, 1334, .8)
        rock(1072, 1192, 1294, 1372, .8)
        rock(1142, 1244, 1248, 1318, .7)
        if not self.far: rock(806, 880, 1300, 1338, .7)
        rock(1280, 1368, 1350, 1408, .8)
        rock(1494, 1570, 1298, 1366, .5)
        rock(1660, 1730, 1308, 1344, .7)
        if self.far: return
        rock(1668, 1740, 1262, 1326, .8)
        for box in ((912, 958, 1322, 1350), (1036, 1070, 1340, 1366), (1600, 1646, 1328, 1350), (1486, 1534, 1348, 1374)): rock(*box, .7)
        for x, y, w, h in ((-5.0, 5.3, 1.1, .9), (-5.1, 2.9, .8, .5), (-3.2, 5.9, 1., .6), (-1.2, 5.9, .8, .45), (.6, 4.7, .9, .7), (-5.3, 1.6, .7, .4)): self.boulder(np.array([x, y, 0]), w, w * .8, h)
        self.group = 'bitki'
        right = self.camera.r
        def moss(name, plane, axis=1): self.painted(name, self.boxed(name), plane, axis)
        def grow(name, c, w, h, turns=2): self.curtain(name, np.array(c, float) - Z * .03, right, w, h, -Y, turns)
        for u, v, name, w, h in ((1254, 1262, 'cicek1', .62, .7), (1162, 1380, 'cicek2', .85, .62), (1446, 1394, 'cicek3', .8, .64), (790, 1306, 'cicek4', .5, .66), (1690, 1296, 'cicek5', .5, .6), (1254, 1404, 'cim1', .75, .26), (1366, 1394, 'cim2', .6, .5), (755, 1330, 'cim3', .9, .4), (1762, 1326, 'cim4', .75, .42), (896, 1344, 'cim5', .3, .34), (950, 1300, 'cicek4', .4, .5)):
            c = ground(u, v)
            grow(name, c, w, h)
        for x, y, name, s in ((-5.2, .3, 'cicek2', .9), (-5.4, 4.4, 'cim2', .6), (-4.2, 6.0, 'cicek3', .8), (-2.2, 6.0, 'cim4', .8), (.2, 5.8, 'cicek1', .7), (2.2, 4.5, 'cim3', .9), (1.2, 4.6, 'cicek5', .6), (3.0, 1.6, 'cim1', .8), (3., 3.2, 'cim2', .5), (-5.4, 2.4, 'cim5', .4)): grow(name, (x, y, 0), s, s * .72)


if __name__ == '__main__': make(RidgeHouse)
