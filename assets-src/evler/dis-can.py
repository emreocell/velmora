"""Rüzgâr Dişleri çan kulesi: kemerli taş kaide, dört direk, iki katlı kıvrık arduvaz çatı, büyük bronz çan, turnalı rüzgârgülü."""
from bolge import *

MID = np.array([-2.3, 2.37, 0])             # kulenin ekseni; öndeki köşe orijine yakın
SIDES = ((-Y, X), (X, Y), (Y, -X), (-X, -Y))    # her yüzün dışı ve soldan sağa yönü
SLAB, TOP = 2.45, 3.62                       # taş tablanın yarı eni ve üstü
LOWER = [(2.95, 7.42), (2.6, 7.58), (2.3, 7.8), (2.03, 8.06), (1.76, 8.38), (1.5, 8.74), (1.3, 9.02), (1.08, 9.3)]
UPPER = [(1.55, 10.35), (1.32, 10.5), (1.08, 10.72), (.9, 10.98), (.75, 11.3), (.62, 11.7), (.5, 12.1), (.4, 12.5), (.33, 12.85)]
CENTER, WIDE, SPRING, RISE = .16, .64, 1.62, .68    # kemer: yüzün ortasından kayması, yarı eni, üzengisi, kemer boyu
BEAM = 6.92                                  # çanı taşıyan kirişin ekseni
STRIPS = [[(1075, 994), (1275, 986), (1275, 1000), (1075, 1008)], [(1130, 706), (1270, 678), (1270, 690), (1130, 718)], [(1302, 790), (1302, 830), (1322, 830), (1322, 790)], [(1300, 890), (1300, 975), (1322, 975), (1322, 890)], [(1050, 850), (1035, 985), (1052, 985), (1066, 850)]]


class BellTower(Yapi):
    name = 'dis-can'
    camera = Camera.corner((2560, 1446), 2050, 33.7, 1060, 1326, 1372, 20.9)
    crop, scale = (860, 8, 1680, 1428), 1.35
    stain, share, slack = 1.15, .12, .35
    donors = [(1029, 1101, 44, 40), (1014, 1152, 48, 44), (1240, 1130, 54, 46), (1222, 1225, 28, 34), (1105, 1046, 66, 36), (1200, 1046, 76, 36), (1290, 1046, 60, 36), (1300, 1106, 44, 34), (1300, 1170, 50, 44)]
    swatches = {
        'plaster': (1112, 0, 936, 330, 130, calm(grain([(1084, 1080, 1130, 1100), (1244, 1112, 1268, 1150), (1400, 1112, 1470, 1180), (1290, 1150, 1330, 1200), (1025, 1195, 1055, 1235)], block=22), .8, (176, 196, 206))),
        'under': (1112, 334, 936, 330, 80, roofing([[(1140, 548), (1285, 520), (1325, 610), (1000, 660)], [(1205, 330), (1262, 320), (1285, 385), (1120, 430)], [(1140, 548), (1285, 520), (1325, 610), (1000, 660)]])),
        'wood': (1112, 668, 936, 200, 150, strips(STRIPS)),
        'stone': (1112, 872, 936, 260, 150, calm(grain([(1296, 1090, 1360, 1120), (1290, 1150, 1330, 1200), (1400, 1112, 1470, 1180)], block=26), 1., (158, 176, 188))),
        'ic': (1112, 1136, 200, 140, 120, flat((58, 76, 88), .16)),
        'bronz': (1316, 1136, 200, 140, 200, flat((58, 92, 106), .22)),
        'bakir': (1520, 1136, 130, 140, 200, flat((62, 92, 158), .2)),
        'dark': (1654, 1136, 90, 140, 200, flat((52, 50, 50))),
        'rope': (1748, 1136, 90, 140, 200, flat((104, 146, 178), .2)),
        'moss': (1842, 1136, 100, 140, 200, flat((28, 112, 122), .3)),
        'cloth': (1946, 1136, 102, 140, 160, flat((48, 48, 176), .12)),
    }
    shelf = (1112, 1284, 936, 764)
    plants = {
        'kizil1': ((962, 830, 1000, 928), dict(mode='zemin', scale=1.6)), 'kizil2': ((1548, 830, 1588, 932), dict(mode='zemin', scale=1.6)),
        'bordo': ((1366, 764, 1410, 868), dict(mode='zemin', scale=1.6, shape=[(1368, 766), (1376, 772), (1408, 788), (1408, 866), (1366, 862)])),
        'hardal': ((1406, 786, 1448, 886), dict(mode='zemin', scale=1.6, shape=[(1408, 790), (1447, 794), (1447, 886), (1408, 878)])),
        'cicek1': ((880, 1228, 962, 1334), dict(petal=True)), 'cicek2': ((988, 1272, 1066, 1356), dict(petal=True)), 'cicek3': ((1204, 1278, 1324, 1392), dict(petal=True)),
        'cicek4': ((1358, 1246, 1478, 1394), dict(petal=True)), 'cicek5': ((1564, 1198, 1636, 1326), dict(petal=True)),
        'yosun1': ((1030, 1002, 1164, 1046), dict()), 'yosun2': ((1242, 1000, 1326, 1050), dict()), 'yosun3': ((1364, 1000, 1424, 1064), dict()), 'yosun4': ((1286, 1206, 1394, 1246), dict()), 'yosun5': ((1478, 1170, 1536, 1218), dict()),
        'yosun6': ((1222, 552, 1322, 608), dict()), 'yosun7': ((1056, 1062, 1098, 1100), dict()), 'yosun8': ((1024, 1234, 1072, 1264), dict()),
        'cim1': ((1160, 1366, 1300, 1412), dict(lift=1.2)), 'cim2': ((1360, 1370, 1476, 1412), dict(lift=1.2)), 'cim3': ((870, 1330, 960, 1362), dict(lift=1.2)), 'cim4': ((1590, 1310, 1660, 1346), dict(lift=1.2)),
    }
    texture = (1400, 1112, 1470, 1180)

    @classmethod
    def dirty(cls, filled):
        return filled[..., 0] < filled[..., 2] * cls.stain

    @classmethod
    def timber(cls, raw):
        hue, sat, val = cv.split(cv.cvtColor(cv.GaussianBlur(raw, (0, 0), 2).astype('float32') / 255, cv.COLOR_BGR2HSV))
        return ((hue < 38) | (hue > 350)) & (sat > .26) & (val < .85)

    def build(self):
        self.center = MID
        self.moving = {'can': MID + Z * BEAM}
        self.base()
        self.table()
        self.frame()
        self.loft_()
        self.roofs()
        self.finial()
        self.crane()
        self.bigbell()
        self.trim()
        self.rocks()

    def spot(self, k, s, d, z):
        """k. yüzde ortadan sağa s, eksenden dışa d, yerden z metre."""
        out, right = SIDES[k]
        return MID + right * s + out * d + Z * z

    # --- taş kaide -------------------------------------------------------------
    def half(self, z):
        return 2.05 + .36 * max(0, 1 - z / 3.05) ** 1.3

    def skin(self, u, v, axis=1):
        """Resim noktasının yatık duvardaki yeri."""
        d = 2.1
        for _ in range(6):
            p = self.at(u, v, MID[1] - d if axis == 1 else MID[0] + d, axis)
            d = self.half(p[2])
        return p

    def base(self):
        self.group = 'kaide'
        high, far = 3.1, self.far
        for k in (1, 2, 3):
            self.grid(lambda u, v: self.spot(k, (2 * u - 1) * self.half(high * v), self.half(high * v), high * v), 2 if far else 7, 2 if far else 6, 'plaster', out=SIDES[k][0], soft=.5)
        # Ön yüz: kemerin iki yanı ve üstü.
        steps = 4 if far else 12
        put = lambda s, z, back=0: self.spot(0, s, self.half(z) - back, z)
        for side in (-1, 1):
            edge = CENTER + side * WIDE
            self.grid(lambda u, v: put(mix(*((-self.half(high * v), edge) if side < 0 else (edge, self.half(high * v))), u), high * v), 1 if far else 4, 2 if far else 6, 'plaster', out=-Y, soft=.5)
        arc = [(CENTER - WIDE * cos(pi * i / steps), SPRING + RISE * sin(pi * i / steps)) for i in range(steps + 1)]
        self.add([put(*p) for p in arc] + [put(s, high) for s, _ in arc], [(i, i + 1, steps + i + 2, steps + i + 1) for i in range(steps)], 'plaster', out=-Y, soft=.5)
        self.group = 'gecit'
        path = [(CENTER - WIDE, 0), *arc, (CENTER + WIDE, 0)]
        rows = (0, 3.3) if far else (0, .7, 1.9, 3.3)
        for a, b in zip(rows, rows[1:]):
            for p, q in zip(path, path[1:]):
                f = [put(*p, a), put(*q, a), put(*q, b), put(*p, b)]
                self.add(f, [(0, 1, 2, 3)], 'stone' if a < .5 else 'ic', out=self.spot(0, CENTER, 1, SPRING) * [1, 0, 1] + Y * np.mean(f, 0)[1] - np.mean(f, 0), soft=.3)
        self.add([put(*p, 3.3) for p in path], [tuple(range(len(path)))], 'ic', out=-Y)
        self.add([put(CENTER - WIDE, .02, -.3), put(CENTER + WIDE, .02, -.3), put(CENTER + WIDE, .02, 3.3), put(CENTER - WIDE, .02, 3.3)], [(0, 1, 2, 3)], 'stone', out=Z)
        if far: return
        self.group = 'kemer'
        wide, count = .42, 7
        at = lambda t, k: put(CENTER - (WIDE + wide * k) * cos(pi * t), SPRING + (RISE + wide * k) * sin(pi * t), -.09)
        for i in range(count):
            t0, t1 = (i + .02) / count, (i + .98) / count
            self.block([at(t0, 1), at(t1, 1), at(t1, -.05), at(t0, -.05)], Y * .4, round_=.12, bulge=.03, key='kemertas')
        for x0, x1, rows in ((1066, 1104, (1192, 1240, 1291, 1345)), (1207, 1244, (1201, 1248, 1305, 1352))):
            for j, (t, b) in enumerate(zip(rows, rows[1:])):
                grow = 8 * (j == 2)
                face = [self.skin(*p) for p in ((x0 - grow, t + 1), (x1 + grow * (x0 > 1200), t + 1), (x1 + grow * (x0 > 1200), b - 1), (x0 - grow, b - 1))]
                self.block([p - Y * .1 for p in face], Y * .5, round_=.12, bulge=.03, key='soge')
        self.group = 'tas'
        def field(boxes, axis=1, depth=.09):
            for x0, y0, x1, y1 in boxes:
                ring = outline([(x0 + x1) / 2, (y0 + y1) / 2], x1 - x0, y1 - y0, 9, .42, .2)
                self.stone([self.skin(*p, axis) for p in ring], -Y if axis == 1 else X, depth, .86).key = 'moloz' if axis == 1 and y1 < 1250 else None
        field([(1034, 1070, 1064, 1088), (1042, 1122, 1086, 1150), (1020, 1180, 1060, 1240), (1235, 1075, 1280, 1105), (1212, 1106, 1270, 1155), (1240, 1157, 1268, 1200), (1246, 1202, 1290, 1238), (1242, 1238, 1276, 1280), (1019, 1258, 1066, 1290), (1034, 1290, 1060, 1310), (1090, 1080, 1140, 1100)])
        field([(1480, 1070, 1500, 1088), (1370, 1078, 1388, 1106), (1388, 1078, 1414, 1106), (1470, 1086, 1492, 1108), (1382, 1190, 1415, 1240), (1396, 1242, 1480, 1272), (1480, 1130, 1506, 1180), (1400, 1275, 1470, 1312), (1418, 1078, 1466, 1106)], 0)
        def turn(c, x, y, w, d, z0, z1): self.corner(np.array([c[0], c[1], 0]), x, y, w, d, z0, z1, depth=.08, flare=0)
        for l, r, t, b in ((1282, 1370, 1079, 1133), (1266, 1381, 1137, 1218)):
            a, e = self.skin(1326, t), self.skin(1326, b)
            h = self.half((a[2] + e[2]) / 2)
            turn(self.spot(0, h, h, 0), -X, Y, np.linalg.norm(self.skin(l, t) - a), np.linalg.norm(self.skin(r, t, 0) - self.skin(1326, t, 0)), e[2], a[2])
        for k in (1, 2, 3):
            z, j = 0, k
            while z < 3.:
                t, long, short = min(self.r(.4, .58), 3.06 - z), self.r(.62, .85), self.r(.36, .5)
                h = self.half(z + t / 2)
                out, right = SIDES[k]
                turn(self.spot(k, h, h, 0), -right, -out, *((long, short) if j % 2 else (short, long)), z, z + t)
                z, j = z + t, j + 1
        for k, row, col in ((k, row, col) for k in (2, 3) for row in range(7) for col in range(6)):
            out, right = SIDES[k]
            if self.r(0, 1) < .74 - .05 * row:
                s, z = (col - 2.5 + .5 * (row % 2) - .25) * .6 + self.r(-.05, .05), .22 + .42 * row
                if abs(s) > 1.7: continue
                w, h = self.r(.5, .6), self.r(.36, .42)
                c, up = self.spot(k, s, self.half(z), z), unit(self.spot(k, s, self.half(z + .2), z + .2) - self.spot(k, s, self.half(z - .1), z - .1))
                self.rubble(np.array([c + right * p + up * q for p, q in outline([0, 0], w, h, 9, .45, self.r(0, 1))]), right, up, out, .09)
        self.group = 'esik'
        ground = lambda u, v, z: self.at(u, v, z, 2)
        for quad, z in (([(1050, 1348), (1106, 1352), (1086, 1362), (1040, 1356)], .1), ([(1110, 1352), (1180, 1358), (1172, 1372), (1100, 1363)], .1), ([(1130, 1338), (1200, 1343), (1190, 1357), (1112, 1350)], .13), ([(1010, 1360), (1056, 1364), (1036, 1374), (1000, 1366)], .05), ([(1060, 1365), (1116, 1370), (1096, 1384), (1046, 1376)], .05), ([(1120, 1372), (1170, 1378), (1150, 1392), (1100, 1386)], .05)):
            self.block([ground(*p, z) for p in quad], -Z * .3, round_=.12, bulge=.01, key='doseme')

    def table(self):
        """Kaidenin üstündeki iri taş tabla."""
        self.group = 'tabla'
        low = 3.06
        s = lambda u: self.at(u, 1045, MID[1] - SLAB, 1)[0] - MID[0]
        front = [-SLAB, s(1060), s(1150), s(1258), SLAB]
        y = lambda u: self.at(u, 1045, MID[0] + SLAB, 0)[1] - MID[1]
        side = [-SLAB + .92, y(1458), y(1505), SLAB - .92]
        for k in range(4):
            cut = front if k % 2 == 0 else side
            if self.far: cut = [cut[0], cut[-1]]
            for a, b in zip(cut, cut[1:]):
                h = 0 if self.far else self.r(-.03, .03)
                face = [self.spot(k, p, SLAB + h, z) for p, z in ((a + .01, TOP + h), (b - .01, TOP + h), (b - .01, low), (a + .01, low))]
                if self.far: self.slab(face, -SIDES[k][0] * .5, 'stone')
                else: self.block(face, -SIDES[k][0] * .92, round_=.16, bulge=.05, key='tabla')
        c = SLAB - .7
        self.add([MID + np.array([i * c, j * c, TOP - .02]) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], 'plaster', out=Z)

    # --- ahşap iskelet -----------------------------------------------------------
    def bar(self, a, b, w=.24, h=None, key=None):
        return self.plank(np.array(a, float), np.array(b, float), w, h or w, pieces=2, key=key)

    def frame(self):
        self.group = 'direk'
        ring = lambda c, w, z: [c + np.array([i * w / 2, j * w / 2, z]) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        low, high = 1.82, 1.7
        for i, j in ((1, -1), (-1, -1), (1, 1), (-1, 1)):
            at = lambda k: MID + np.array([i * k, j * k, 0])
            rings = [ring(at(low), .52, 4.02), ring(at(mix(low, high, .35)), .5, 5.1), ring(at(mix(low, high, .7)), .46, 6.2), ring(at(high), .46, 7.45)]
            self.loft(rings[::3] if self.far else rings, 'wood', grain=Z, soft=.3, key='direk')
            self.loft([ring(at(low), .62, TOP - .03), ring(at(low), .62, 3.98), ring(at(low), .54, 4.05)], 'wood', grain=Z, soft=.3, key='pabuc')
        self.group = 'kiris'
        for k in range(4):
            p = lambda s, d, z: self.spot(k, s, d, z)
            self.bar(p(-1.6, 1.84, 3.82), p(1.6, 1.84, 3.82), .3, .32, 'esikkiris')
            self.bar(p(-1.95, 1.7, 7.16), p(1.95, 1.7, 7.16), .26, .34, 'kusakkiris')
            self.bar(p(-2.72, 2.72, 7.38), p(2.72, 2.72, 7.38), .1, .18, 'alinlik')
            if self.far: continue
            for s in (-1, 1):
                self.bar(p(s * 1.7, 1.6, 7.4), p(s * 1.7, 2.42, 7.4), .27, .27, 'kol')
                self.bar(p(s * 1.7, 1.85, 6.72), p(s * 1.7, 2.24, 7.3), .2, .2, 'payanda')
                self.bar(p(s * 1.56, 1.7, 6.42), p(s * .9, 1.7, 7.06), .2, .18, 'capraz')
            for s in (-.85, 0, .85): self.bar(p(s, 1.7, 7.42), p(s, 2.64, 7.36), .16, .16, 'mertek')
            for s in (-.9, .5): self.slabs(p(s, 1.84, 3.96), .3, .26, .1, 'wood', 'takoz')
        self.group = 'askikiris'
        self.bar(MID + [-1.8, 0, BEAM], MID + [1.8, 0, BEAM], .34, .42)
        if not self.far:
            for s in (-.62, .62): self.slabs(MID + [s, 0, BEAM - .24], .12, .4, .48, 'dark')

    def loft_(self):
        """İki çatının arasındaki açık kat."""
        self.group = 'kat2'
        for k in range(4):
            p = lambda s, d, z: self.spot(k, s, d, z)
            self.bar(p(-1.1, 1.1, 9.4), p(1.1, 1.1, 9.4), .2, .24, 'kat')
            self.bar(p(-1.15, .98, 10.2), p(1.15, .98, 10.2), .18, .2, 'kat3')
            self.bar(p(-1.42, 1.42, 10.31), p(1.42, 1.42, 10.31), .08, .14, 'alinlik2')
            self.slabs(p(1.1, 1.1, 9.24), .36, .36, .38, 'wood', 'kose2', along=SIDES[k][1])
            self.slabs(p(.98, .98, 9.4), .3, .3, .9, 'wood', 'direk2', along=SIDES[k][1])
            if self.far: continue
            for s in (-1, 1):
                self.bar(p(s * .86, .98, 9.62), p(s * .4, .98, 10.12), .12, .12, 'capraz2')
                self.bar(p(s * .98, .95, 10.2), p(s * .98, 1.36, 10.22), .2, .2, 'kol2')
        for z, w in ((9.3, 1.05), (10.32, 1.3)): self.add([MID + np.array([i * w, j * w, z]) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], 'ic', out=Z if z < 10 else -Z)

    # --- çatılar ---------------------------------------------------------------------
    def hipped(self, profile, rows, cols, key):
        """Dört yüzlü, eteği dışa kıvrılan arduvaz çatı; `cols` saçaktaki taş sayısı."""
        pts = np.array(profile, float)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
        at = lambda t: (np.interp(t * s[-1], s, pts[:, 0]), np.interp(t * s[-1], s, pts[:, 1]))
        lift = lambda u, t: .1 * abs(u) ** 4 * max(0, 1 - t * 3)
        nv = 4 if self.far else 7
        for k, (out, right) in enumerate(SIDES):
            put = lambda u, t: self.spot(k, u * at(t)[0], at(t)[0], at(t)[1] + lift(u, t))
            def normal(t):
                a, b = at(max(0, t - .04)), at(min(1, t + .04))
                return unit(out * (b[1] - a[1]) + Z * (a[0] - b[0]))
            nu = 2 if self.far else 4
            base = [(put(2 * i / nu - 1, j / nv), normal(j / nv)) for j in range(nv + 1) for i in range(nu + 1)]
            pix = [(i / nu, 1 - j / nv) for j in range(nv + 1) for i in range(nu + 1)]
            cells = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
            self.add([p - n * (0 if self.far else .015) for p, n in base], cells, 'under', out=normal(.5), patch=('under', pix), soft=.8)
            self.add([p - n * .1 for p, n in base], cells, 'wood', out=-normal(.5), auto=False)
            if self.far: continue
            for j in range(rows):
                t0, t1 = j / rows, min(1, (j + 1.35) / rows)
                h0, h1 = at(t0)[0], at(t1)[0]
                n = max(2, round(cols * h0 / at(0)[0]))
                cut = np.linspace(-1, 1, n + 1)
                if j % 2: cut = np.r_[-1, cut[:-1] + 1 / n, 1]
                cut[1:-1] += self.rng.uniform(-.2, .2, len(cut) - 2) / n
                up, m = unit(put(0, t1) - put(0, t0)), normal((t0 + t1) / 2)
                for a, b in zip(cut, cut[1:]):
                    raise_, slip, skew = self.r(.02, .045), self.r(-.05, .02) - .06 * (j == 0), self.r(-.02, .02)
                    x = lambda c, h: np.clip(c * h0, -h, h)
                    p = [self.spot(k, x(a, h0) + .008, *at(t0)) + Z * lift(a, t0) + up * slip + m * raise_, self.spot(k, x(b, h0) - .008, *at(t0)) + Z * lift(b, t0) + up * (slip + skew) + m * raise_, self.spot(k, x(b, h1), *at(t1)) + m * .008, self.spot(k, x(a, h1), *at(t1)) + m * .008]
                    p += [p[0] - m * .06, p[1] - m * .06]
                    q = self.add(np.array(p) + m * .055, [(0, 1, 2, 3), (4, 5, 1, 0), (4, 0, 3), (1, 5, 2)], 'tile', whole=True, soft=.15, key=key, grain=up)
                    q.tint = np.full((6, 3), self.r(.9, 1.06))
        return at

    def roofs(self):
        for profile, rows, cols, r, count, key in ((LOWER, 8, 9, .15, 8, 'arduvaz'), (UPPER, 11, 5, .12, 10, 'arduvaz2')):
            self.group = key
            self.hipped(profile, rows, cols, key)
            self.group = 'sirt'
            for i, j in ((1, -1), (-1, -1), (1, 1), (-1, 1)):
                d = np.array([i, j, 0.])
                self.caps([MID + d * h + Z * (z + .06) for h, z in profile[:: 2 if self.far else 1]], r, count, unit(d * .5 + Z), key='sirt' + key[-1], bed=False)
                self.horn(d, profile[0], .74 if key[-1] == '2' else 1)
                self.group = 'sirt'

    def horn(self, d, eave, k):
        """Köşelerde yukarı kıvrılan ahşap uç."""
        self.group = 'boynuz'
        h, z = eave
        side = unit(np.cross(d, Z))
        path = [(-.3, .06, .22, .22), (0, .02, .34, .25), (.2, .07, .3, .25), (.36, .2, .22, .23), (.46, .4, .1, .2)]
        rings = []
        for a, b, tall, wide in path[1:] if not self.far else path[1::3]:
            c = MID + d * (h + a * k) + Z * (z + b * k)
            e = unit(d * .4 - Z * .5) if a > .3 else -Z
            rings.append([c + side * p * wide * k / 2 + e * q * tall * k for p, q in ((-1, -.5), (1, -.5), (1, .5), (-1, .5))])
        self.loft(rings, 'wood', grain=unit(d), soft=.35, key='boynuz')
        if not self.far: self.slabs(MID + d * (h - .16 * k) + Z * (z - .27 * k), .2 * k, .2 * k, .26 * k, 'wood', 'boynuzalt', along=unit(d))

    # --- tepe ve rüzgârgülü -----------------------------------------------------------
    def finial(self):
        self.group = 'tepe'
        ring = lambda w, z: [MID + np.array([i * w, j * w, z]) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        self.loft([ring(.46, 12.72), ring(.46, 12.78), ring(.3, 13.1), ring(.34, 13.12), ring(.34, 13.2), ring(.2, 13.26)] if not self.far else [ring(.46, 12.74), ring(.28, 13.2)], 'bronz', soft=.2, key='kulah')
        n = 6 if self.far else 12
        self.lathe(MID, [(.25, 13.2), (.19, 13.45), (.13, 13.62), (.15, 13.66)], n, 'bronz')
        self.ball(MID + Z * 13.79, .165, 'bakir', None, 12, 6)
        self.lathe(MID, [(.06, 13.92), (.05, 14.05), (.035, 14.3)], 4 if self.far else 6, 'bakir')

    def crane(self):
        """Bakır turna: gövde ve boyun dolgun, kanat ve kuyruk levha."""
        self.group = 'turna'
        r, d = self.camera.r, unit(self.camera.d * [1, 1, 0])
        depth = self.camera.depth(MID)
        at = lambda u, v: (lambda ray: self.camera.eye + ray * depth)(self.camera.ray(u, v))
        o = dict(soft=.8)
        def spine(points, thick=.8):
            """Resimdeki orta çizgi ve yarıçaplardan boru: u, v, r (piksel)."""
            px = depth / self.camera.f
            p = [at(u, v) for u, v, _ in points]
            n, rings = 5 if self.far else 8, []
            for i, c in enumerate(p):
                along = unit(p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)])
                side = unit(np.cross(d, along))
                rings.append([c + (side * cos(a) + d * sin(a) * thick) * points[i][2] * px for a in np.linspace(0, TAU, n, endpoint=False)])
            self.loft(rings, 'bakir', **o)
        spine([(1286, 112, 6), (1276, 104, 13), (1264, 96, 15), (1254, 84, 11), (1252, 72, 7.5), (1258, 60, 6), (1260, 50, 6), (1252, 45, 7.5), (1243, 46, 5), (1228, 51, 2.2), (1213, 56, .8)][::2 if self.far else 1])
        def plate(shape, thick=.05):
            p = [at(*q) for q in shape]
            self.loft([[v - d * thick / 2 for v in p], [v + d * thick / 2 for v in p]], 'bakir', soft=.2)
        if self.far: plate([(1282, 88), (1290, 54), (1362, 22), (1335, 72), (1300, 96)])
        else:
            for shape in ([(1280, 90), (1286, 64), (1296, 51), (1318, 44), (1318, 78), (1302, 92)], [(1314, 45), (1340, 36), (1361, 22), (1360, 32), (1346, 44), (1316, 56)], [(1314, 56), (1344, 47), (1357, 43), (1350, 53), (1330, 62), (1314, 66)], [(1312, 66), (1334, 61), (1348, 60), (1340, 68), (1316, 74)], [(1310, 73), (1336, 72), (1326, 79), (1308, 82)], [(1300, 84), (1319, 84), (1310, 93), (1294, 96)]): plate(shape, .045)
        for shape in ([(1282, 100), (1296, 97), (1318, 112), (1347, 124), (1328, 126), (1300, 118)], [(1284, 114), (1306, 116), (1338, 131), (1326, 136), (1300, 122)]): plate(shape)
        if self.far: return
        for a, b in (((1274, 116), (1276, 150)), ((1282, 116), (1288, 126)), ((1288, 126), (1278, 142))): self.tube(at(*a), at(*b), .022, 5, 'bakir')
        self.tube(at(1240, 138), at(1306, 138), .022, 5, 'bakir')
        plate([(1233, 138), (1242, 131), (1247, 138), (1242, 146)], .04)
        plate([(1300, 138), (1305, 134), (1309, 138), (1305, 142)], .04)

    # --- büyük çan ----------------------------------------------------------------------
    def bigbell(self):
        """Ayrı düğüm. Resimde yalnız sol yarısı görünür; öteki dilimler onun aynalı kopyasını giyer."""
        self.group = 'can'
        low = 4.58
        profile = [(1.12, .06), (1.36, 0), (1.4, .05), (1.33, .2), (1.18, .42), (1.05, .68), (.97, .98), (.91, 1.3), (.84, 1.62), (.74, 1.84), (.55, 1.99), (.25, 2.06), (.02, 2.08)]
        if self.far: profile = profile[1::3] + profile[-1:]
        n = 12 if self.far else 36
        face = atan2(-self.camera.d[1], -self.camera.d[0])
        ang = np.linspace(0, TAU, n, endpoint=False) + face
        ring = lambda r, z, angles: np.array([MID + np.array([r * cos(a), r * sin(a), low + z]) for a in angles])
        first, wide = radians(-72), radians(60)
        def seen(a):
            t = ((a - face - first) / wide) % 2
            return face + first + wide * (t if t < 1 else 2 - t)
        step = TAU / n
        for i in range(n):
            a, b = ang[i], ang[i] + step
            p = np.concatenate([ring(r, z, (a, b)) for r, z in profile])
            m = len(profile)
            f = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(m - 1)]
            q = self.add(p, f, 'bronz', out=X * cos(a + step / 2) + Y * sin(a + step / 2), auto=False, soft=.9)
            src = np.concatenate([ring(max(r, .08), z, (seen(a), seen(b))) for r, z in profile])
            pick = yapi.uv(self.camera.project(src))[q.f]
            outside = (np.array(f)[:, 0] >= 2)
            keep = outside[q.face]
            q.uv[keep] = pick[keep]
        inner = [(1.12, .06), (.98, .4), (.84, 1.), (.7, 1.6), (.05, 1.8)]
        q = self.lathe(MID + Z * low, inner if not self.far else inner[::2], n, 'dark', auto=False, caps=False)
        q.f = q.f[:, ::-1]
        if self.far: return
        c = MID + Z * 6.72
        for off in (-.17, .17):
            loop = [c + X * off + Y * .13 * cos(t) + Z * .17 * sin(t) for t in np.linspace(0, TAU, 9)]
            for a, b in zip(loop, loop[1:]): self.tube(a, b, .06, 5, 'bronz', caps=False)
        loop = [MID + Z * (BEAM - .02) + Y * .26 * cos(t) + Z * .3 * sin(t) for t in np.linspace(0, TAU, 11)]
        for a, b in zip(loop, loop[1:]): self.tube(a, b, .045, 5, 'rope', caps=False)
        self.group = 'can'
        self.tube(MID + Z * 6.3, MID + Z * 4.45, .05, 6, 'dark', auto=False)
        self.ball(MID + Z * 4.36, .17, 'dark', None, 10, 6).auto = False
        self.lathe(MID, [(.05, 3.98), (.09, 4.06), (.05, 4.2)], 6, 'dark', auto=False)

    # --- ipler, küçük çanlar, flamalar ------------------------------------------------------
    def trim(self):
        self.group = 'ip'
        tie, half = 6.36, 1.74
        if not self.far:
            for i, j in ((1, -1), (-1, -1), (1, 1), (-1, 1)):
                for k in range(3):
                    w = .33
                    c = MID + np.array([i * half, j * half, tie + k * .07 + self.r(-.02, .02)])
                    p = [c + np.array([a * w, b * w, .03 * a]) for a, b in ((-.75, -1), (.75, -1), (1, -.75), (1, .75), (.75, 1), (-.75, 1), (-1, .75), (-1, -.75), (-.75, -1))]
                    self.rope(p, .036, sides=4)
        def sag(a, b, drop, n=6): return [mix(a, b, t) - Z * drop * 4 * t * (1 - t) for t in np.linspace(0, 1, (3 if self.far else n) + 1)]
        for k in (1, 2, 3):
            out, right = SIDES[k]
            a, b = self.spot(k, -1.72, 1.92, tie + .05), self.spot(k, 1.72, 1.92, tie + .05)
            path = sag(a, b, .52, 8)
            self.rope(path, .026, sides=4, hang=tie + .4)
            self.group = 'flama'
            for t, name in ((.3, 'bordo'), (.52, 'hardal'), (.74, 'bordo')) if k == 2 else ((.36, 'bordo'), (.68, 'hardal')):
                c = mix(a, b, t) - Z * .52 * 4 * t * (1 - t)
                self.banner(name, lambda s, v: c + right * (s - .5) * .5 - Z * (1.12 * v - .03), out, c[2] + .3, 3, flip=k == 3)
            self.group = 'ip'
        for (i, j), name in (((-1, -1), 'kizil1'), ((1, 1), 'kizil2'), ((-1, 1), 'kizil1')):
            hook = MID + np.array([i * 2.45, j * 2.45, 7.2])
            self.group = 'canlar'
            self.bell(hook, 1.22, .215, .38, sides=10)
            self.group = 'flama'
            right = self.camera.r
            self.banner(name, lambda s, v: hook - Z * (1.33 + 1.05 * v) + right * (s - .5) * .44, -self.camera.d * [1, 1, 0], hook[2], 4)
            self.group = 'ip'
            if not self.far: self.rope(sag(hook, MID + np.array([i * 1.95, j * 1.95, tie + .08]), .22), .028, sides=4)
        if not self.far: self.rope(sag(MID + [-1.5, .3, 6.7], MID + [-1.62, -1.45, 4.3], .25), .024, sides=4)

    # --- kaya ve bitki --------------------------------------------------------------------------
    def rocks(self):
        self.group = 'kaya'
        ground = lambda u, v: self.at(u, v, 0, 2) * [1, 1, 0]
        h = self.half(.5)
        def rock(u0, u1, top, foot, deep=.8, lean=(0, 0)):
            c = ground((u0 + u1) / 2, foot)
            k = self.camera.depth(c) / self.camera.f
            w = (u1 - u0) * k
            c = c + self.camera.d * w * deep * .45
            self.boulder(c * [1, 1, 0], w, w * deep, (foot - top) * self.camera.depth(c) / self.camera.f * 1.02, 'stone', None, lean)
        rock(1262, 1410, 1222, 1358, .8, (-.05, .1))
        rock(955, 1032, 1204, 1322, 1.1, (.3, 0))
        rock(1478, 1570, 1184, 1322, 1.1, (-.35, -.1))
        rock(912, 1016, 1300, 1356, .7)
        rock(1276, 1388, 1350, 1406, .7)
        rock(1520, 1596, 1286, 1340, .7)
        if self.far:
            self.boulder(self.spot(2, h, h, 0), 1.3, 1.1, 1.5)
            return
        for box in ((958, 1006, 1336, 1362), (1244, 1278, 1384, 1410), (1456, 1514, 1298, 1354), (1516, 1566, 1330, 1358)): rock(*box, .7)
        for k, s, d, w, z in ((2, 2.2, 2.2, 1.7, 1.25), (3, 2.2, 2.2, 1.3, .9), (2, -.9, 2.75, .8, .45), (2, .7, 2.7, 1., .6), (3, -.6, 2.7, .9, .55), (3, .6, 2.65, .6, .35), (2, 2.9, 2.9, .7, .4), (1, 2.5, 2.7, 1.3, .7), (3, -2.5, 2.6, 1.2, .65), (1, 3., 3.1, .6, .35), (1, -.4, 2.7, .9, .5)): self.boulder(self.spot(k, s, d, 0), w, w * .8, z, 'stone', None)
        self.group = 'bitki'
        right = self.camera.r
        front, side = MID[1] - SLAB, MID[0] + SLAB
        for name, plane, axis in (('yosun1', front - .1, 1), ('yosun2', front - .1, 1), ('yosun3', side + .1, 0), ('yosun7', front - .05, 1), ('yosun4', front - .75, 1), ('yosun5', side + .55, 0), ('yosun8', front - .1, 1)): self.painted(name, self.boxed(name), plane, axis)
        for k, s, name in ((1, .6, 'yosun1'), (2, -.8, 'yosun2'), (2, 1.2, 'yosun1'), (3, -.3, 'yosun3'), (3, 1.4, 'yosun1')): self.card(name, self.spot(k, s, SLAB + .1, TOP - .32), SIDES[k][1], Z, 1., .42, SIDES[k][0])
        # Çatıda yosun: yüzün eğimine yatar.
        for k, s, t, w, profile in ((0, .75, .42, 1.1, LOWER), (1, -.2, .7, .9, LOWER), (2, -.6, .35, 1.2, LOWER), (3, .7, .5, 1., LOWER), (0, .3, .36, .5, UPPER), (2, .1, .3, .5, UPPER)):
            i = int(t * (len(profile) - 1))
            (d0, z0), (d1, z1) = profile[i], profile[i + 1]
            up = unit(self.spot(k, 0, d1, z1) - self.spot(k, 0, d0, z0))
            n = np.cross(SIDES[k][1], up)
            self.card('yosun6', self.spot(k, s, d0, z0) + n * .15, SIDES[k][1], up, w, w * .5, n, both=False)
        def grow(name, c, w, tall, turns=2): self.curtain(name, np.array(c, float) - Z * .03, right, w, tall, -Y, turns)
        for u, v, name, w, tall in ((930, 1326, 'cicek1', .9, 1.15), (1028, 1352, 'cicek2', .82, .9), (1262, 1390, 'cicek3', 1.2, 1.15), (1420, 1390, 'cicek4', 1.2, 1.5), (1600, 1326, 'cicek5', .82, 1.4), (1230, 1410, 'cim1', 1.4, .48), (1420, 1408, 'cim2', 1.2, .44), (915, 1358, 'cim3', 1., .36), (1624, 1342, 'cim4', .8, .42)): grow(name, ground(u, v), w, tall)
        for k, s, d, name, w in ((2, -2.2, 2.7, 'cicek2', .8), (2, -.2, 2.8, 'cicek4', .9), (2, 1.5, 2.9, 'cim1', 1.2), (2, 2.9, 2.5, 'cicek5', .8), (3, -1.4, 2.7, 'cim2', 1.1), (3, -.1, 2.8, 'cicek3', .9), (3, 1.3, 2.7, 'cicek1', .7), (1, .2, 2.75, 'cim2', 1.), (1, -.7, 2.7, 'cicek2', .6)):
            x0, y0, x1, y1 = self.boxed(name)
            grow(name, self.spot(k, s, d, 0), w, w * (y1 - y0) / (x1 - x0))


if __name__ == '__main__': make(BellTower)
