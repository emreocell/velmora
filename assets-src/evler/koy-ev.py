"""Ayna Koyu evi: kırma kiremit çatı, dış merdivenle çıkılan taş teras, üstünde mor salkımlı çardak."""
from bolge import *

DOOR_TALL = 2.15
SEA, IRON, PANE = (142, 118, 52), (44, 41, 38), (52, 56, 50)


def railing(raw, filled, w, h):
    """Küpeştenin güneş gören açık taşı."""
    lit = [kart.warp(filled, q, 90, 260) for q in ([(1848, 770), (1888, 770), (1688, 1080), (1642, 1080)], [(1537, 1190), (1592, 1192), (1592, 1290), (1535, 1290)])]
    return kart.quilt(lit, w, h, 40)


ROOF_SIDE = [(1040, 178), (1250, 205), (1640, 500), (1420, 500)]
SHUTTER_L = [(437, 722), (455, 724), (475, 745), (482, 780), (482, 900), (437, 900)]
SHUTTER_R = [(555, 760), (560, 738), (572, 726), (586, 724), (587, 905), (558, 902)]


class CoveHouse(Yapi):
    name = 'koy-ev'
    camera = Camera((2560, 1446), 4300, 36.6, 619, 1377, (765, 680, 1172), DOOR_TALL)
    crop = (290, 84, 2300, 1404)
    donors = [(425, 1034, 80, 52), (400, 1094, 48, 60), (460, 1098, 58, 62), (406, 1160, 72, 62), (372, 1240, 70, 90), (450, 1246, 80, 88), (1140, 1075, 90, 56), (1130, 1210, 100, 72), (1128, 1138, 80, 60),
              (1036, 1197, 62, 66), (1060, 1133, 66, 60), (1060, 1262, 56, 40), (1284, 1117, 78, 64), (1262, 1192, 54, 68), (1290, 1290, 90, 60)]
    swatches = {
        'plaster': (0, 1326, 560, 370, 130, grain([(610, 580, 690, 660), (890, 960, 1060, 1090), (470, 935, 600, 1035), (880, 575, 1010, 680), (1900, 960, 2180, 1120), (1230, 750, 1310, 960)][1:4] + [(1945, 960, 2180, 1090)], block=60)),
        'under': (565, 1326, 330, 370, 110, roofing([ROOF_SIDE, [(1010, 165), (1200, 190), (1560, 490), (1330, 490)], ROOF_SIDE])),
        'rail': (900, 1326, 200, 370, 200, railing),
        'stone': (1105, 1326, 300, 180, 160, grain([(1250, 1290, 1385, 1340), (1340, 1225, 1450, 1272), (1620, 948, 1700, 998), (1120, 1210, 1220, 1280)], block=40)),
        'mortar': (1105, 1510, 300, 186, 130, grain([(890, 960, 1060, 1090), (470, 935, 600, 1035)], block=48, gain=np.float32([.62, .7, .8]))),
        'wood': (1410, 1326, 430, 120, 200, grain([(1910, 330, 1946, 610)], True, 26)),
        'blue': (1410, 1450, 430, 120, 200, grain([(1353, 748, 1414, 830), (916, 795, 951, 872), (441, 792, 476, 850)], True, 26)),
        'dark': (1410, 1574, 200, 120, 200, flat(IRON)),
        'terra': (1615, 1574, 225, 120, 200, grain([(880, 1222, 952, 1280), (506, 1192, 578, 1232)], block=30)),
        'glass': (1845, 1326, 200, 120, 160, flat(PANE, .2)),
        'glow': (1845, 1450, 200, 60, 160, flat((70, 170, 245), .1)),
        'rope': (1845, 1514, 200, 56, 200, flat((110, 145, 176), .16)),
        'moss': (1845, 1574, 200, 120, 200, flat((38, 128, 112), .3)),
        'moloz': (900, 1326, 200, 370, 60, None),
    }
    swatches.pop('moloz')
    shelf = (0, 1700, 2048, 348)
    plants = {
        'asma1': ((1570, 92, 1830, 215), dict(shape=[(1570, 110), (1690, 92), (1800, 140), (1830, 185), (1700, 186), (1650, 215), (1570, 215)])),
        'asma2': ((1840, 100, 2040, 200), dict()), 'asma3': ((2040, 165, 2245, 300), dict()), 'asma4': ((1470, 128, 1610, 268), dict()),
        'salkim1': ((1530, 238, 1583, 370), dict()), 'salkim2': ((1636, 232, 1693, 350), dict()), 'salkim3': ((2077, 208, 2130, 332), dict()),
        'salkim4': ((2165, 300, 2215, 428), dict()), 'salkim6': ((1985, 275, 2065, 440), dict()),
        'yaprak1': ((2138, 488, 2192, 548), dict()), 'yaprak2': ((2052, 385, 2104, 500), dict()), 'yaprak3': ((1700, 380, 1760, 535), dict()), 'yaprak4': ((1705, 595, 1765, 680), dict()),
        'sardunya1': ((468, 1034, 604, 1160), dict()), 'sardunya2': ((843, 1084, 987, 1214), dict()),
        'cim1': ((1655, 1300, 1728, 1386), dict(lift=1.6)), 'cim2': ((2246, 1178, 2288, 1224), dict(lift=1.6)),
        'ag': lambda raw: kart.net(196, 262, (112, 138, 158), 14),
    }
    erase = ((460, 1030, 610, 1170), (838, 1080, 992, 1220), (1690, 360, 1770, 700), (1790, 640, 1840, 800))
    erase_shapes = ([(1965, 868), (2148, 855), (2140, 900), (2095, 938), (2070, 938), (1985, 900)],)
    texture = (890, 960, 1060, 1090)
    LEFT, RIGHT, WING, BACK = -5.06, -.57, -1., 5.4
    TOP, EAVE, RIDGE, MID = 3.4, 3.47, 5.28, -2.85
    TERRACE, SIDE = 2.06, 1.12

    def build(self):
        self.center = np.array([-1.9, 2.6, 0])
        self.samples = {}
        self.walls()
        self.roof()
        self.door()
        self.windows()
        self.corners()
        self.terrace()
        self.stairs()
        self.pergola()
        self.pots()

    def walls(self):
        self.group = 'duvar'
        l, r, w, back = X * self.LEFT, X * self.RIGHT, X * self.WING, Y * self.BACK
        self.plaster(l, r, 0, self.TOP, 14, 12)
        self.plaster(r, r + Y * 3.05, 0, self.TOP, 10, 12)
        self.plaster(r + Y * 3.05, w + Y * 3.05, self.TERRACE, self.TOP, 2, 3, 0)
        self.plaster(w + Y * 3.0, w + back, self.TERRACE - .1, 4.92, 8, 9, 0)
        self.plaster(w + back, l + back, 0, self.TOP, 12, 10)
        self.plaster(l + back, l, 0, self.TOP, 14, 10)
        gable = [l + back + Z * self.TOP, w + back + Z * self.TOP, w + back + Z * 4.92, X * self.MID + back + Z * (self.RIDGE - .05)]
        self.add(gable, [(0, 1, 2, 3)], 'plaster', out=Y)
        y = 3.2
        self.add([X * self.MID + Y * y + Z * self.RIDGE, w + Y * y + Z * 4.95, w + Y * y + Z * 3.9], [(0, 1, 2)], 'plaster', out=-Y)
        if self.far: return
        # Arka kalkanda ahşap bağ ve yuvarlak göz.
        self.plank(l + back + Y * .06 + Z * 3.36, w + back + Y * .06 + Z * 3.36, .2)
        for u in (.3, .5, .7): self.plank(mix(l, w, u) + back + Y * .05 + Z * 3.4, mix(l, w, u) + back + Y * .05 + Z * (3.4 + 1.75 * (1 - abs(u - .52) * 1.7)), .16)

    def roof(self):
        self.group = 'cati'
        e, front, left, right, tail = self.EAVE, -.45, -5.45, -.15, 5.75
        apex, end = np.array([self.MID, 1.2, self.RIDGE]), np.array([self.MID, tail, self.RIDGE + .06])
        up = lambda a, b, top: unit(np.cross(b - a, top - a))
        def face(a, b, shape_points, cols, rows, **o):
            a, b = np.array(a, float), np.array(b, float)
            along, width = unit(b - a), np.linalg.norm(b - a)
            self.up_normal = up(a, b, shape_points[-1])
            rise = np.cross(self.up_normal, along)
            return self.tiles(a, b, [(0, 0), (1, 0)] + [(((p - a) @ along) / width, (p - a) @ rise) for p in shape_points], cols, rows, **o)
        face((left, front, e), (right, front, e), [apex], 16, 8)
        face((right, front, e), (right, 3.35, e), [np.array([self.MID, 3.35, self.RIDGE]), apex], 12, 9)
        face((left, tail, e), (left, front, e), [apex, end - Z * .06], 19, 9, donor=False)
        face((-.72, 3.2, 4.94), (-.72, tail, 4.94), [np.array([self.MID, tail, self.RIDGE + .04]), np.array([self.MID, 3.2, self.RIDGE + .04])], 8, 5, sag=.01, donor=False)
        self.group = 'mahya'
        def hip(x, seen):
            low, high = np.array([x, front - .06, e + .03]), apex + Z * .06
            self.caps([mix(low, high, t) + Z * (.05 - .09 * sin(pi * t)) * (0 < t < 1) for t in (0, .25, .5, .75, 1)], .175, 9, unit(Z - Y * .35 + X * (.35 if seen else -.35)), seen=seen)
        hip(left - .05, False)
        hip(right + .05, True)
        self.caps([apex - Y * .16 + Z * .1, (self.MID, 3.5, self.RIDGE + .06), end + Z * .1], .16, 11)
        self.add([apex + [-.13, -.17, -.12], apex + [.13, -.17, -.12], apex + [.1, -.17, .13], apex + [-.1, -.17, .13]], [(0, 1, 2, 3)], 'mortar', out=-Y)
        self.group = 'sacak'
        beam = lambda a, b, w=.17, h=.15: self.plank(np.array(a, float), np.array(b, float), w, h, pieces=2)
        z = e - .08
        beam((left + .15, front + .12, z), (right - .1, front + .12, z))
        beam((right - .14, front + .1, z), (right - .14, 3.3, z))
        beam((left + .16, tail - .1, z), (left + .16, front + .1, z))
        beam((-.84, 3.25, 4.9), (-.84, tail - .1, 4.9), .13, .12)
        for a, b in (((left + .1, tail - .06, e + .02), (self.MID, tail - .06, self.RIDGE - .04)), ((-.74, tail - .06, 4.93), (self.MID, tail - .06, self.RIDGE - .04))): beam(a, b, .13, .2)
        if self.far: return
        bracket = lambda c, out: self.loft([[c + s * .13 + out * d + Z * k for d, k in ((0, .02), (.3, .02), (.33, -.05), (.24, -.13), (0, -.15))] for s in (np.cross(Z, out) * -1, np.cross(Z, out))], 'wood', grain=out, key='konsol')
        for u in (400, 505, 622, 835, 970, 1093): bracket(self.at(u, 575, -.3) * [1, 0, 0] + Z * (z - .075), -Y)
        for y in (.02, .72, 1.62, 2.52): bracket(np.array([self.RIGHT, y, z - .075]), X)
        for y in np.linspace(.3, 5.2, 7): bracket(np.array([self.LEFT, y, z - .075]), -X)

    def door(self):
        self.group = 'kapi'
        leaf = [(690, 1168), (690, 790), (697, 745), (720, 705), (755, 682), (790, 685), (820, 705), (838, 740), (845, 790), (845, 1180)]
        self.loft([[self.at(*p, y) for p in leaf] for y in (-.05, .06)], 'blue')
        self.group = 'kemer'
        self.stones([[(722, 608), (790, 612), (778, 672), (726, 670)], [(672, 650), (722, 618), (728, 668), (706, 688)], [(640, 705), (670, 650), (706, 690), (668, 722)], [(616, 780), (636, 708), (668, 722), (655, 782)],
                     [(790, 615), (836, 648), (800, 690), (776, 672)], [(838, 650), (880, 702), (836, 728), (800, 692)], [(880, 705), (894, 784), (848, 784), (836, 730)],
                     [(613, 824), (684, 822), (684, 955), (612, 957)], [(612, 958), (684, 957), (684, 1100), (609, 1100)], [(604, 1102), (685, 1100), (685, 1170), (603, 1172)],
                     [(845, 830), (890, 832), (890, 976), (845, 972)], [(845, 978), (890, 980), (890, 1026), (845, 1024)], [(845, 1028), (889, 1028), (888, 1126), (843, 1124)], [(841, 1128), (888, 1130), (888, 1190), (840, 1184)]], -.13, .15)
        self.stones([[(601, 782), (688, 779), (688, 820), (601, 823)], [(837, 784), (899, 787), (899, 830), (837, 826)]], -.18, .2)
        if self.far: return
        self.group = 'demir'
        for v in (798, 1078): self.panel([(700, v - 14), (843, v - 11), (843, v + 14), (700, v + 12)], -.08, .05, kind='blue')
        for v in (800, 1075): self.panel([(684, v - 24), (697, v - 24), (697, v + 24), (684, v + 24)], -.1, .04, kind='dark')
        c = self.at(818, 927, -.11)
        ring = [c + Y * .035 + X * .11 * cos(a) + Z * .13 * sin(a) for a in np.linspace(0, TAU, 13)]
        for a, b in zip(ring, ring[1:]): self.tube(a, b, .018, 5, kind='dark')
        self.tube(self.at(818, 900, -.04), self.at(818, 897, -.13), .035, 6, kind='dark')

    def windows(self):
        x = self.RIGHT
        self.window([(474, 905), (472, 770), (475, 722), (494, 694), (521, 678), (550, 686), (572, 712), (580, 740), (580, 905)], [(503, 900), (503, 760), (508, 728), (522, 710), (535, 707), (548, 716), (557, 740), (557, 898)],
                    [SHUTTER_L, SHUTTER_R], [(463, 903), (577, 906), (577, 938), (463, 932)], 0, bars=[[(537, 708), (537, 896)], [(504, 768), (557, 768)], [(504, 838), (557, 838)], [(506, 895), (557, 897)]])
        self.window([(944, 930), (944, 780), (950, 738), (970, 706), (1002, 687), (1036, 692), (1062, 718), (1074, 752), (1074, 935)], [(978, 925), (978, 780), (985, 745), (1000, 728), (1018, 722), (1036, 732), (1048, 757), (1050, 926)],
                    [[(912, 735), (930, 738), (950, 760), (957, 790), (957, 927), (912, 925)], [(1048, 778), (1060, 748), (1080, 738), (1091, 742), (1091, 939), (1048, 932)]], [(938, 930), (1072, 935), (1072, 968), (938, 957)], 0, group='pencere2',
                    bars=[[(1016, 724), (1016, 922)], [(980, 783), (1048, 783)], [(980, 855), (1048, 857)], [(980, 920), (1050, 924)]])
        self.window([(1320, 905), (1319, 735), (1326, 690), (1350, 650), (1386, 630), (1422, 645), (1448, 680), (1458, 730), (1456, 895)], [(1347, 895), (1347, 720), (1355, 695), (1372, 677), (1390, 673), (1408, 690), (1418, 720), (1418, 888)],
                    [], [(1317, 905), (1462, 892), (1462, 920), (1317, 941)], x, 0, 'kepenk')
        # Terasın içindeki pencere ve görünmeyen yüzler aynı eşlerden.
        spot = self.at(1385, 790, x, 0)
        front = self.at(520, 810, 0)
        self.copy(['kepenk'], mover(spot, 0, [self.WING, 3.55, 3.05], .92))
        self.copy(['pencere'], mover(front, -pi / 2, [self.LEFT, 1.35, 2.1]))
        self.copy(['pencere'], mover(front, -pi / 2, [self.LEFT, 3.95, 2.1]))
        self.copy(['pencere'], mover(front, pi, [-3.95, self.BACK, 2.1]))
        self.copy(['kepenk'], mover(spot, pi / 2, [-2.1, self.BACK, 2.05]))
        if not self.far: self.copy(['kepenk'], mover(spot, pi / 2, [-2.95, self.BACK + .02, 4.15], .5))

    def corners(self):
        self.group = 'tas'
        def field(boxes, y, axis=1, depth=.1):
            if self.far: return
            for x0, y0, x1, y1 in boxes:
                ring = outline([(x0 + x1) / 2, (y0 + y1) / 2], x1 - x0, y1 - y0, 10, .5, .2)
                q = self.stone([self.at(*p, y, axis) for p in ring], -Y if axis == 1 else X, depth, .84)
                q.key = 'moloz'
        field([(386, 950, 440, 1004), (381, 1005, 470, 1064), (375, 1060, 428, 1128), (428, 1065, 495, 1135), (368, 1125, 446, 1195), (445, 1140, 500, 1200), (411, 613, 468, 650), (407, 652, 440, 703), (1023, 1100, 1097, 1168), (1000, 1160, 1072, 1235), (1030, 1240, 1092, 1283)], -.1)
        field([(333, 1190, 418, 1290), (402, 1200, 498, 1297), (1005, 1282, 1085, 1348)], -.3, depth=.16)
        field([(1243, 1083, 1327, 1152), (1235, 1155, 1293, 1230)], self.RIGHT + .1, 0)
        self.quoin([(1090, 1165, 1223, 610, 665), (1105, 1165, 1210, 667, 730), (1108, 1165, 1232, 992, 1040), (1077, 1165, 1213, 1042, 1105), (1097, 1165, 1243, 1105, 1172), (1073, 1163, 1230, 1170, 1250), (1080, 1163, 1240, 1250, 1362)], 0, self.RIGHT)
        if self.far: return
        # Görünmeyen köşeler ve duvar dibi.
        l, w, back = self.LEFT, self.WING, self.BACK
        for c, x, y in ((np.array([l, back, 0]), X, -Y), (np.array([l, 0, 0]), Y * 1., X * 1.)):
            z = 0
            for j in range(6):
                t = self.r(.24, .38)
                long, short = self.r(.42, .6), self.r(.25, .34)
                if j != 4 or c[1]: self.corner(c, x, y, *((long, short) if j % 2 else (short, long)), z, z + t)
                z += t
        for a, b, holes in ((X * w + Y * back, X * l + Y * back, .9), (X * l + Y * back, X * l, .7)):
            self.footing(a, b, holes)

    def terrace(self):
        self.group = 'teras'
        t, s, front, back, west = self.TERRACE, self.SIDE - .05, 3.1, 6.68, -1.9
        self.plaster(X * s + Y * front, X * s + Y * back, 0, t - .2, 12, 9, .06)
        self.plaster(X * s + Y * back, X * west + Y * back, 0, t - .2, 9, 7, .06)
        self.plaster(X * west + Y * back, X * west + Y * self.BACK, 0, t - .2, 3, 6, .06)
        self.plaster(X * self.RIGHT + Y * front, X * s + Y * front, 0, t - .2, 3, 4, 0)
        self.grid(lambda u, v: np.array([mix(self.WING, s, u), mix(front, back, v), t]), 2 if self.far else 7, 2 if self.far else 9, 'stone', out=Z)
        self.add([X * west + Y * self.BACK + Z * t, X * self.WING + Y * self.BACK + Z * t, X * self.WING + Y * back + Z * t, X * west + Y * back + Z * t], [(0, 1, 2, 3)], 'stone', out=Z)
        self.group = 'korkuluk'
        ledge = lambda a, b, n: [self.slabs(mix(a, b, (i + .5) / n) + Z * (t - .19), .26, np.linalg.norm(b - a) / n - .008, .22, 'rail', 'silme', Y if abs((b - a)[1]) < .1 else X, .025) for i in range(n)]
        n = 1 if self.far else 6
        ledge(X * (s + .02) + Y * front, X * (s + .02) + Y * back, n)
        ledge(X * s + Y * (back + .02), X * west + Y * (back + .02), n)
        ledge(X * (west - .02) + Y * back, X * (west - .02) + Y * self.BACK, 1 if self.far else 2)
        def pillar(x, y):
            foot = np.array([x, y, t])
            self.slabs(foot, .36, .36, .46, 'rail', 'baba')
            self.slabs(foot + Z * .46, .46, .46, .2, 'rail', 'baslik', bevel=.03)
            if not self.far: self.lathe(foot + Z * .66, [(.13, 0), (.1, .05)], 8, 'rail').key = 'boyun'
            self.ball(foot + Z * .82, .145)
        def rail(a, b, count):
            for i in range(count): self.baluster(mix(a, b, (i + .5) / count) + Z * t, .5)
            self.plank(a + Z * (t + .56), b + Z * (t + .56), .22, .15, kind='rail', pieces=3)
        x, y0, y1, xw = s - .13, front + .16, back - .16, west + .16
        for p in ((x, y0), (x, y1), (xw, y1)): pillar(*p)
        rail(np.array([x, y0 + .2, 0]), np.array([x, y1 - .2, 0]), 4 if self.far else 11)
        rail(np.array([x - .2, y1, 0]), np.array([xw + .2, y1, 0]), 3 if self.far else 9)
        rail(np.array([xw, y1 - .2, 0]), np.array([xw, self.BACK, 0]), 1 if self.far else 3)
        self.group = 'ag'
        self.painted('ag', (1962, 670, 2150, 930), self.SIDE + .13, 0, bulge=.04)
        self.group = 'tas'
        if self.far: return
        for x0, y0, x1, y1 in [(1912, 1075, 1986, 1142), (1910, 1140, 2045, 1213), (1912, 1212, 1995, 1300), (1990, 1203, 2048, 1290), (2045, 1190, 2096, 1268), (2143, 1130, 2180, 1185), (2180, 1125, 2214, 1170), (2200, 1015, 2238, 1070), (2195, 1066, 2240, 1118), (2214, 1115, 2245, 1160), (2140, 1180, 2205, 1240), (2204, 1155, 2250, 1234), (2203, 898, 2233, 940), (1720, 1265, 1805, 1350), (1872, 1228, 1910, 1312)]:
            q = self.stone([self.at(*p, s + .03, 0) for p in outline([(x0 + x1) / 2, (y0 + y1) / 2], x1 - x0, y1 - y0, 9, .5, .2)], X, .09, .84)
            q.key = 'moloz'
        for c, x, y in ((np.array([s, back, 0]), -X, -Y), (np.array([west, back, 0]), X, -Y)):
            z = 0
            for j in range(3):
                t, long, short = self.r(.26, .36), self.r(.42, .6), self.r(.24, .32)
                self.corner(c, x, y, *((long, short) if j % 2 else (short, long)), z, z + t, flare=.06)
                z += t
        for u in np.arange(.6, 2.6, .4):
            for j in range(1 + int(self.r(0, 2.6))):
                c = np.array([s - u, back + .04, .16 + .27 * j])
                self.rubble(np.array([c - X * p + Z * q for p, q in outline([0, 0], self.r(.36, .5), self.r(.24, .3), 9, .55, .3)]), -X, Z, Y, .1)

    def stairs(self):
        self.group = 'merdiven'
        left, right, first, run, rise = self.RIGHT + .02, .92, .56, .362, .2575
        self.stair_run = (first, run, rise)
        for i in range(8):
            y, z = first + run * i, rise * (i + 1)
            cut = [left, right] if self.far else [left, *(left + (right - left) * np.array([(.36, .68), (.48,), (.33, .7), (.55,)][i % 4])), right]
            faces = [[(a + .006, y, z), (b - .006, y, z), (b - .006, y, 0 if self.far else z - rise - .02), (a + .006, y, 0 if self.far else z - rise - .02)] for a, b in zip(cut, cut[1:])]
            self.steps([np.array(f) for f in faces], Y * (run + .12))
        self.group = 'limon'
        s = self.SIDE - .05
        side = lambda u, v: np.array([s, mix(.9, 3.2, u), v * mix(.32, 1.92, u)])
        self.grid(side, 3 if self.far else 9, 2 if self.far else 7, 'plaster', out=X)
        self.slab([[s + .02, .88, .42], [s + .02, 3.12, 1.98], [s + .02, 3.12, 1.86], [s + .02, .88, .3]], -X * .3, 'rail')
        for i in range(3 if self.far else 7):
            u = (i + .6) / (3.4 if self.far else 7.3)
            y = mix(.9, 3.05, u)
            self.baluster(np.array([s - .13, y, mix(.42, 1.96, u)]), .47)
        self.group = 'korkuluk'
        n = 1 if self.far else 5
        a, b = np.array([s - .13, .84, .98]), np.array([s - .13, 3.1, 2.6])
        for i in range(n): self.beam(mix(a, b, i / n), mix(a, b, (i + .985) / n), .27, .17, Z, 1, 0, kind='rail', key='kupeste')
        foot = np.array([.98, .67, 0])
        self.slabs(foot, .5, .5, .26, 'rail', 'kaide', bevel=.03)
        self.slabs(foot + Z * .26, .4, .4, .6, 'rail')
        self.slabs(foot + Z * .84, .52, .52, .16, 'rail', 'baslik', bevel=.03)
        if not self.far: self.lathe(foot + Z, [(.15, 0), (.12, .06)], 8, 'rail').key = 'boyun'
        self.ball(foot + Z * 1.17, .145)
        # Kapı önü basamakları.
        self.group = 'merdiven'
        near = lambda *rows: self.steps([np.array([(a, y, z), (b, y, z), (b, y, z - .2), (a, y, z - .2)]) for a, b, y, z in rows], Y * .5)
        if self.far: near((-3.79, -1.95, -.94, .2), (-3.42, -1.95, -.68, .4), (-3.24, -2.0, -.5, .6))
        else: near((-3.79, -3.2, -.96, .2), (-3.19, -2.5, -.96, .2), (-2.49, -1.95, -.96, .2), (-1.94, -1.2, -.74, .3), (-3.42, -2.95, -.7, .4), (-2.94, -2.45, -.7, .4), (-2.44, -1.92, -.66, .4), (-3.24, -2.85, -.52, .6), (-2.84, -2.35, -.52, .6), (-2.34, -1.97, -.5, .6))

    def pergola(self):
        self.group = 'cardak'
        t, top = self.TERRACE, 4.82
        beam = lambda a, b, w=.2, h=.24: self.plank(np.array(a, float), np.array(b, float), w, h, pieces=2)
        beam((.95, 3.6, t), (.95, 3.6, 4.7), .25)
        beam((.78, 6.1, t), (.78, 6.1, 4.7), .24)
        beam((-1.58, 3.6, 3.9), (-1.58, 3.6, 4.7), .22)
        beam((-1.02, 5.28, 3.8), (-1.02, 5.28, 4.7), .2)
        for y, a, b in ((3.5, -2.1, 1.5), (4.55, -1.2, 1.28), (5.4, -1.2, 1.25), (6.25, -1.3, 1.3)): beam((a, y, top), (b, y, top), .2, .28 if y == 3.5 else .2)
        for x, a in ((-1.55, 3.2), (.02, 3.2), (.92, 3.18)): beam((x, a, top + .19), (x, 6.6, top + .19), .19, .19)
        if not self.far:
            for a, b in (((.95, 3.52, 4.15), (.38, 3.5, 4.75)), ((.95, 3.52, 4.15), (1.36, 3.5, 4.75)), ((.95, 3.6, 4.15), (.93, 4.15, 4.78)), ((-1.55, 3.52, 4.3), (-1.1, 3.5, 4.75)), ((.78, 6.1, 4.1), (.9, 5.5, 4.75)), ((.78, 6.12, 4.15), (.3, 6.22, 4.75)), ((-1., 5.2, 3.9), (-.95, 4.6, 4.74)), ((-1., 5.3, 3.9), (-.4, 5.4, 4.74))): beam(a, b, .13, .13)
        self.group = 'fener'
        hook = np.array([.02, 4.55, 4.74])
        self.rope([hook, hook - Z * .42], .012, 'dark', hang=hook[2])
        c = hook - Z * 1.
        self.lathe(c, [(.17, 0), (.17, .035)], 6, 'dark', hang=hook[2])
        self.lathe(c, [(.12, .035), (.155, .38)], 6, 'glow', glow=.85, hang=hook[2], caps=False)
        self.lathe(c, [(.24, .37), (.2, .42), (.09, .53), (.05, .58)], 6, 'dark', hang=hook[2])
        if not self.far:
            for k in range(6):
                a = k * TAU / 6
                self.beam(c + X * .122 * cos(a) + Y * .122 * sin(a) + Z * .03, c + X * .158 * cos(a) + Y * .158 * sin(a) + Z * .38, .022, .022, Y, 1, 0, kind='dark', hang=hook[2])
        self.group = 'asma'
        place = {'asma1': 3.42, 'asma2': 3.44, 'asma4': 3.36}
        for name, y in place.items(): self.painted(name, self.boxed(name), y)
        self.painted('asma3', self.boxed('asma3'), 1.2, 0)
        for name, plane, axis in (('salkim1', 3.36, 1), ('salkim2', 3.36, 1), ('salkim3', 1.24, 0), ('salkim4', 1.26, 0), ('salkim6', 1.22, 0)):
            self.painted(name, self.boxed(name), plane, axis, hang=4.8)
        vines, bunches = ('asma1', 'asma2', 'asma3', 'asma4'), ('salkim1', 'salkim2', 'salkim3', 'salkim4', 'salkim6')
        n = 5 if self.far else 17
        for i in range(n):
            x, y = mix(-1.7, 1.15, (i * .618 + .2) % 1), mix(3.4, 6.45, (i + .5) / n)
            turn = self.r(0, TAU)
            right = X * cos(turn) + Y * sin(turn)
            side = np.cross(Z, right)
            size = self.r(1.15, 1.6) * (1.3 if self.far else 1)
            flat = i % 3 != 0
            foot = np.array([x, y, top + (.32 if flat else .2)])
            self.card(vines[i % 4], foot - side * size * .3 * flat, right, unit(side + Z * self.r(.1, .35)) if flat else Z, size, size * .62, unit(Z + side * .2), fold=.08)
        spots = [(-1.05, 6.42), (-.45, 6.45), (.2, 6.44), (.85, 6.45), (1.24, 5.7), (1.2, 4.75), (-.2, 4.6), (.45, 5.45), (-.75, 5.0), (-1.25, 6.0), (.3, 3.42), (1.25, 3.9), (-.6, 5.6)]
        for i, (x, y) in enumerate(spots[::3] if self.far else spots):
            h = self.r(.5, .74)
            self.curtain(bunches[i % 5], np.array([x, y, top - .06 - h]), X * cos(i) + Y * sin(i), h * .42, h, X if x > .7 else Y, hang=top)
        # Direğe sarılan gövde ve yaprakları.
        self.group = 'govde'
        coil = [np.array([.78 + (.17 + .03 * sin(k)) * cos(k * .75 + 2), 6.1 + .19 * sin(k * .75 + 2), mix(t, 4.75, k / 9)]) for k in range(10)]
        self.rope(coil, .03, 'wood')
        wall = [np.array([-.93 + .05 * sin(k * 1.3), 5.42 + .12 * sin(k * .9), mix(t, 4.7, k / 6)]) for k in range(7)]
        self.rope(wall, .028, 'wood')
        self.group = 'asma'
        for i, (points, out) in enumerate(((coil, X), (wall, X))):
            for k, p in enumerate(points[1:-1:3 if self.far else 1]):
                a = k * 1.9 + i
                d = X * cos(a) + Y * sin(a)
                self.card(f'yaprak{1 + (k + i) % 4}', p + d * .12 - Z * .14, np.cross(Z, d), unit(Z + d * .4), .3, .36, d, flip=bool(k % 2))

    def pots(self):
        ground = lambda u, v, z: self.at(u, v, z, 2)
        self.pot(ground(545, 1222, .34), .235, .36, 'sardunya1', .58)
        self.pot(ground(915, 1277, .3), .24, .36, 'sardunya2', .6)
        t = self.TERRACE
        self.pot(np.array([-.74, 3.42, t]), .16, .27, 'sardunya2', .42)
        self.pot(np.array([-.72, 4.75, t]), .23, .4, 'sardunya1', .6)
        self.group = 'taban'
        self.steps([np.array([(-4.3, -.74, .34), (-3.45, -.74, .34), (-3.45, -.74, 0), (-4.3, -.74, 0)])], Y * .6)
        if self.far: return
        self.pot(np.array([-4.6, 5.78, 0]), .23, .36, 'sardunya1', .6)
        self.pot(np.array([-5.5, 2.6, 0]), .24, .38, 'sardunya2', .62)
        self.group = 'cicek'
        for name, c, s in (('cim1', (1.28, 1.25, 0), .42), ('cim2', (1.3, 6.5, 0), .3), ('cim1', (-1.05, -.42, 0), .32), ('cim2', (-5.35, -.3, 0), .34), ('cim1', (-3.2, 5.75, 0), .4), ('cim1', (.2, 6.9, 0), .42), ('cim2', (-5.4, 4.6, 0), .34), ('cim1', (-5.42, 1.1, 0), .4), ('cim2', (1.28, 4.6, 0), .3)):
            self.curtain(name, np.array(c) - Z * .03, self.camera.r, s, s * 1.1, -Y, 2)


if __name__ == '__main__': make(CoveHouse)
