"""Evin biçimi. Ön yüz hedef resmin izlerinden ışınla uzaya taşınır; arka ve yanlar aynı ölçü ve üslupla tasarlanır."""
import math

import numpy as np

import atlas
import iz
from kamera import EYE, FORWARD, on, project, ray
from parca import Pile, Z, clip, mover, rounded, unit

X, Y = np.array([1.0, 0, 0]), np.array([0, 1.0, 0])
JETTY, VERGE = -1.5, -1.95
CORNER_L, STEP_IN, CORNER_R = (-5.42, -0.62), (-1.17, 0.0), (2.16, 0.0)
BACK_L, BACK_R = (-5.3, 6.05), (1.62, 4.5)
SIDE_X = -1.09
GROUND = -0.05
MORTAR_IN = 5                            # harç, taşan taşların siluetinden bu kadar piksel içeride
CLEAN_STONE, SAMPLE_STONE = 0.05, 26     # örnek taş: en çok yosun payı, en az piksel eni
FLOOR = 3.2
CHIMNEY_BACK = 1108                      # bacanın yan yüzünün resimdeki arka kenarı
BEDS = ('lavenderLeft', 'daisies', 'poppies', 'lavenderRight')
CROSS = math.pi / 3                      # çiçek kümesinin üçlü çaprazı
BIG_SHARE = 0.3                          # moloz örgüde iri taş payı


def line_x(a, b, y):
    return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])


class Slope:
    """Mahya ve saçak eğrisi arasında gerilen, ortası hafif çökük çatı yüzü."""

    def __init__(self, ridge, eave, sag):
        self.ridge, self.eave, self.sag = np.asarray(ridge, float), np.asarray(eave, float), sag

    @staticmethod
    def _curve(c, s):
        k = min(max(s, 0), 0.9999) * (len(c) - 1)
        i = int(k)
        base = c[i] + (c[i + 1] - c[i]) * (k - i)
        return base + (c[1] - c[0]) * min(s, 0) * (len(c) - 1) + (c[-1] - c[-2]) * max(s - 1, 0) * (len(c) - 1)

    def at(self, s, t):
        return self._curve(self.ridge, s) * (1 - t) + self._curve(self.eave, s) * t - Z * self.sag * math.sin(math.pi * min(max(t, 0), 1))

    def normal(self, s, t):
        n = np.cross(self.at(s + 0.01, t) - self.at(s - 0.01, t), self.at(s, t + 0.01) - self.at(s, t - 0.01))
        return unit(n if n[2] > 0 else -n)

    def pick(self, u, v):
        """Pikselin bu yüzeydeki yeri."""
        q = np.array([0.5, 0.5])
        for _ in range(25):
            e = project(self.at(*q)) - (u, v)
            h = 1e-3
            j = np.stack([(project(self.at(q[0] + h, q[1])) - project(self.at(*q))) / h, (project(self.at(q[0], q[1] + h)) - project(self.at(*q))) / h], 1)
            q = np.clip(q - np.linalg.lstsq(j, e, rcond=None)[0], -0.6, 1.6)
        return q


class House(Pile):
    def __init__(self, traces):
        super().__init__(7)
        self.t = traces
        self.roofs()

    def build(self):
        for step in (self.front_wall, self.windows, self.jetty, self.roof, self.dormer, self.chimney, self.steps, self.shed, self.plants, self.far_walls):
            step()

    # --- yüzeyler -------------------------------------------------------
    def roofs(self):
        wf, wm, wb = on(396, 58, 1, VERGE), on(560, 118, 1, 0.9), on(728, 164, 1, 3.5)
        ef = on(604, 303, 1, VERGE)
        eb = on(700, 328, 0, -0.28)
        run = unit(eb - ef)
        self.wing_r = Slope([wf, wm, wb], [ef, ef + run * 2.7, ef + run * 5.45], 0.06)
        lf = on(152, 326, 1, VERGE) - Z * 0.1
        self.wing_l = Slope([wf, wm, wb], [lf, lf + [0.03, 4.1, -0.08], [-6.05, 6.55, 4.55]], 0.08)
        re, mid = np.array([1.55, 3.4, 6.55]), on(940, 124, 1, 3.45)
        self.main_f = Slope([wb, on(780, 162, 1, 3.5), on(860, 146, 1, 3.5), mid, re], [on(640, 408, 1, -0.45), on(726, 396, 1, -0.45), on(812, 390, 1, -0.45), on(896, 376, 1, -0.45), on(980, 370, 1, -0.45)], 0.05)
        be = np.array([2.18, 4.98, 4.72])
        self.main_b = Slope([wb, on(780, 162, 1, 3.5), on(860, 146, 1, 3.5), mid, re], [[-6.05, 6.55, 4.5], [-4.0, 6.2, 4.46], [-1.95, 5.8, 4.48], [0.1, 5.4, 4.58], be], 0.06)
        self.apex = wf

    def wall_front(self, u, v, rise=0.0):
        """Pikselin ön duvardan `rise` kadar öndeki noktası ve duvarın normali."""
        r = ray(u, v)
        for a, b in ((CORNER_L, STEP_IN), (STEP_IN, CORNER_R)):
            n = unit([b[1] - a[1], -(b[0] - a[0]), 0])
            p = EYE + r * ((np.dot(np.array([*a, 0]) - EYE, n) + rise) / np.dot(r, n))
            if p[0] <= STEP_IN[0] or b is CORNER_R:
                return p, n

    # --- ön duvar -------------------------------------------------------
    DOOR = [(643, 748), (643, 660), (643, 600), (645, 565), (655, 547), (672, 530), (695, 521), (718, 517), (742, 520), (757, 530), (773, 550), (782, 575), (784, 600), (784, 660), (780, 748)]

    def front_wall(self):
        self.group = 'duvar'
        door = [on(u, v, 1, 0.0) for u, v in self.DOOR]
        lo, hi = min(p[0] for p in door), max(p[0] for p in door)
        def keep(q):
            return not any(lo + 0.02 < x < hi - 0.02 and self._arch(door, x) > z for x, _, z in [*q, q.mean(0)])
        for a, b, top0, top1, nu in ((CORNER_L, STEP_IN, 3.25, 3.3, 14), (STEP_IN, CORNER_R, 4.0, 4.25, 14)):
            a, b = np.array([*a, 0.0]), np.array([*b, 0.0])
            self.grid(lambda s, t: self.niche(a + (b - a) * s + Z * (GROUND + (top0 + (top1 - top0) * s - GROUND) * t)), nu, 14, 'mortar', keep, ao=0.6, out=-Y)
        back = [p + Y * 0.34 for p in door]
        reveal = self.loft([door, back], 'stone', caps=False, soft=0.3, group='kapi')
        reveal.f = self._inward(reveal, np.mean(door, 0))
        self.door(door)
        for name, h in (('wallLeft', 0.075), ('wallRight', 0.075), ('quoins', 0.17)):
            for s in self.t[name]:
                n = self.wall_front(*s['c'])[1]
                self.traced_stone(s, [self.wall_front(*q, h)[0] - n * h for q in s['p']], n, h, 0.88 if name == 'quoins' else 0.86)
        self.fill_front()

    @staticmethod
    def niche(p):
        """Eğik duvar alt pencerenin camını delmesin diye camın arkasında içeri kaçar."""
        a, b = on(428, 545, 1, -0.33), on(512, 660, 1, -0.33)
        return p + Y * 0.2 if a[0] < p[0] < b[0] and b[2] < p[2] < a[2] else p

    def traced_stone(self, trace, ring, normal, height, inset=0.86):
        """İzlenen taş; iri ve yosunsuzsa görünmeyen duvarlara da örnek olur."""
        part = self.stone(ring, normal, height, inset, group='tas-on')
        q = np.array(trace['p'])
        part.sample = trace['plant'] < CLEAN_STONE and np.ptp(q, 0).min() > SAMPLE_STONE

    @staticmethod
    def _inward(part, centre):
        """Kapı boşluğunun iç yüzleri boşluğa bakar."""
        t = part.p[part.f]
        away = np.einsum('ij,ij->i', np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), centre - t.mean(1)) < 0
        part.f[away] = part.f[away][:, ::-1]
        return part.f

    @staticmethod
    def _arch(door, x):
        top = -9.0
        for p, q in zip(door, door[1:]):
            if min(p[0], q[0]) <= x <= max(p[0], q[0]) and abs(q[0] - p[0]) > 1e-6:
                top = max(top, p[2] + (q[2] - p[2]) * (x - p[0]) / (q[0] - p[0]))
        return top

    def fill_front(self):
        """Sarmaşığın altında kalan duvar: iz bırakmayan yere örnekten taş."""
        taken = [np.array(s['p']) for k in ('wallLeft', 'wallRight', 'quoins') for s in self.t[k]]
        for z in np.arange(0.05, 3.9, 0.36):
            x = 0.75 + self.r(0, 0.2)
            while x < 2.0:
                w = self.r(0.34, 0.5)
                c = np.array([x + w / 2, 0, z + 0.18])
                u = project(c)
                x += w
                if all(np.hypot(*(u - q.mean(0))) > 0.62 * (np.ptp(q[:, 0]) + 34) / 2 for q in taken):
                    self.pebble(c, X, Z, -Y, w * 0.94, 0.34, 0.07)

    def pebble(self, c, u, v, n, w, h, height, sides=8, **o):
        """Görünmeyen duvarlar için düzensiz taş."""
        ang = np.linspace(0, 2 * np.pi, sides, endpoint=False) + math.pi / sides + self.r(-0.12, 0.12)
        def sup(a):
            ca, sa = math.cos(a), math.sin(a)
            k = (abs(ca) ** 4.5 + abs(sa) ** 4.5) ** (-1 / 4.5)
            return c + (u * ca * w / 2 + v * sa * h / 2) * k * self.r(0.95, 1.12)
        return self.stone([sup(a) for a in ang], n, height * self.r(0.8, 1.25), 0.8, **o)

    def door(self, outline):
        self.group = 'kapi'
        x0, x1 = outline[0][0] + 0.02, outline[-1][0]
        foot, y = outline[0][2], 0.33
        cuts = np.linspace(x0 + 0.1, x1, 7)
        self.add([p + Y * 0.36 for p in outline], [tuple(range(len(outline)))], 'dark', out=-Y)
        for a, b in zip(cuts, cuts[1:]):
            a, b, dy = a + 0.008, b - 0.008, self.r(-0.012, 0.012)
            m = (a + b) / 2
            tops = [self._arch(outline, x) - 0.02 for x in (a, m, b)]
            face = np.array([[a, y + dy, foot], [b, y + dy, foot], [b, y + dy, tops[2]], [m, y + dy, tops[1]], [a, y + dy, tops[0]]])
            self.add(np.concatenate([face, face + Y * 0.05]), [(0, 1, 2, 3, 4), (1, 6, 7, 2), (0, 4, 9, 5)], 'wood', grain=Z, soft=0.1, whole=True, donor=('plank',))
        for v0, v1, v2 in ((578, 591, 584), (681, 692, 687)):
            q = [on(664, v0, 1, y - 0.03), on(742, v0 + 1, 1, y - 0.03), on(752, v2, 1, y - 0.03), on(742, v1 + 1, 1, y - 0.03), on(664, v1, 1, y - 0.03)]
            self.add(q + [p + Y * 0.05 for p in q], [(4, 3, 2, 1, 0), (0, 1, 6, 5), (3, 4, 9, 8), (4, 0, 5, 9)], 'dark', soft=0.2)
        ring = []
        for k in range(10):
            a = 2 * math.pi * k / 10
            ring.append([on(748 + r * 13.5 * math.cos(a), 638 + r * 15 * math.sin(a), 1, y - d) for r, d in ((1.0, 0.07), (0.72, 0.07), (0.86, 0.03))])
        self.loft([[r[i] for r in ring] for i in (0, 1, 2, 0)], 'dark', caps=False, soft=0.8)
        self.slab([on(743, 615, 1, y - 0.06), on(754, 615, 1, y - 0.06), on(754, 630, 1, y - 0.06), on(743, 630, 1, y - 0.06)], Y * 0.07, 'dark')

    # --- pencereler -----------------------------------------------------
    def window(self, name, axis_y, frame, bars, glass_in=0.05, bar=0.03):
        """frame: sol üst, sağ üst, sağ alt, sol alt; bars: ((u0, v0), (u1, v1), piksel eni)."""
        self.group = name
        tl, tr, br, bl = (on(u, v, 1, axis_y - 0.005) for u, v in frame)
        self.grid(lambda s, t: (bl + (br - bl) * s) * (1 - t) + (tl + (tr - tl) * s) * t, 2, 3, 'glass', soft=0, out=-Y)
        for (u0, v0), (u1, v1), w in bars:
            flat = abs(u1 - u0) > abs(v1 - v0)
            q = [(u0, v0 - w / 2), (u1, v1 - w / 2), (u1, v1 + w / 2), (u0, v0 + w / 2)] if flat else [(u0 - w / 2, v0), (u0 + w / 2, v0), (u1 + w / 2, v1), (u1 - w / 2, v1)]
            thick = glass_in if w > 5 else bar
            f = [on(u, v, 1, axis_y - thick) for u, v in q]
            self.add(f + [p + Y * thick for p in f], [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'wood', grain=unit(f[1] - f[0]) if flat else Z, soft=0.1)

    def shutter(self, face, y, swing):
        """Üç tahtalı kepenk; `swing` dış kenarın duvardan uzaklığı."""
        tl, tr, br, bl = face
        n = 3
        for i in range(n):
            a, b = (i + 0.03) / n, (i + 0.97) / n
            d = lambda t: y - (swing[0] + (swing[1] - swing[0]) * t)
            q = [on(tl[0] + (tr[0] - tl[0]) * t, (tl[1] + (tr[1] - tl[1]) * t), 1, d(t)) for t in (a, b)]
            q += [on(bl[0] + (br[0] - bl[0]) * t, (bl[1] + (br[1] - bl[1]) * t), 1, d(t)) for t in (b, a)]
            self.slab(q, Y * 0.05, 'wood', soft=0.2)

    def flower_box(self, face, y, depth):
        f = [on(u, v, 1, y) for u, v in face]
        self.slab(f, Y * depth, 'wood', soft=0.2)

    def windows(self):
        wall = -0.33
        self.window('pencere-ust', JETTY, [(390, 270), (467, 263), (467, 352), (390, 356)], [
            ((388, 272), (469, 264), 8), ((394, 272), (394, 354), 9), ((430, 268), (430, 354), 9), ((466, 264), (466, 352), 6), ((412, 274), (412, 352), 3.5), ((449, 270), (449, 350), 3.5),
            ((394, 306), (467, 301), 4), ((394, 334), (467, 330), 4)])
        self.slab([on(369, 256, 1, JETTY - 0.13), on(481, 245, 1, JETTY - 0.13), on(481, 260, 1, JETTY - 0.13), on(371, 272, 1, JETTY - 0.13)], Y * 0.14, 'wood', cuts=2, wobble=0.02)
        self.shutter([(326, 268), (377, 272), (379, 370), (326, 377)], JETTY - 0.05, (0.10, 0.03))
        self.shutter([(466, 262), (516, 251), (518, 360), (468, 364)], JETTY - 0.05, (0.03, 0.12))
        self.flower_box([(357, 390), (469, 383), (469, 408), (357, 413)], JETTY - 0.36, 0.36)
        for u in (386, 458):
            self.slab([on(u - 8, 408, 1, JETTY - 0.2), on(u + 8, 408, 1, JETTY - 0.2), on(u + 8, 424, 1, JETTY - 0.2), on(u - 8, 424, 1, JETTY - 0.2)], Y * 0.2, 'wood')
        self.leaves('boxTop', lambda u, v: on(u, v, 1, JETTY - 0.42), 0.13, -Y, group='pencere-ust')
        behind = [q for q in self.parts if q.group == 'pencere-ust' and q.kind == 'leaf' and 3.72 < q.p[:, 2].mean() < 3.98]
        for q in behind[::2]:
            self.add(q.p + [self.r(-0.06, 0.06), 0.24, 0.02], q.f, 'leaf', soft=0.9, whole=True, donor=('leaf',), normal=q.normal, ao=0.7, group='pencere-ust', out=-Y)
        self.window('pencere-alt', wall, [(443, 560), (505, 560), (505, 640), (443, 640)], [
            ((440, 562), (506, 560), 7), ((443, 560), (443, 642), 7), ((474, 562), (474, 640), 8), ((503, 562), (503, 640), 4), ((460, 564), (460, 640), 3), ((492, 564), (492, 640), 3),
            ((444, 592), (505, 592), 4), ((444, 621), (505, 622), 4)])
        self.slab([on(428, 560, 1, wall - 0.02), on(441, 560, 1, wall - 0.02), on(441, 640, 1, wall - 0.02), on(428, 640, 1, wall - 0.02)], Y * 0.05, 'dark')
        self.slab([on(416, 542, 1, wall - 0.17), on(520, 538, 1, wall - 0.17), on(521, 553, 1, wall - 0.17), on(416, 556, 1, wall - 0.17)], Y * 0.2, 'wood', cuts=2, wobble=0.02)
        self.shutter([(373, 555), (427, 557), (427, 655), (373, 657)], wall - 0.08, (0.10, 0.03))
        self.shutter([(505, 554), (549, 550), (549, 657), (505, 654)], wall - 0.08, (0.02, 0.14))
        self.flower_box([(402, 663), (514, 662), (514, 692), (402, 690)], wall - 0.4, 0.4)
        self.slab([on(498, 692, 1, wall - 0.25), on(512, 692, 1, wall - 0.25), on(512, 708, 1, wall - 0.25), on(502, 704, 1, wall - 0.25)], Y * 0.25, 'wood')
        self.leaves('boxLow', lambda u, v: on(u, v, 1, wall - 0.46), 0.13, -Y, group='pencere-alt')
        self.window('pencere-kucuk', -0.02, [(733, 405), (762, 405), (762, 449), (733, 449)], [((733, 408), (762, 407), 5), ((736, 406), (736, 449), 5.5), ((760, 406), (760, 449), 4), ((749, 408), (749, 449), 3), ((734, 428), (762, 427), 3)])
        self.slab([on(713, 450, 1, -0.17), on(769, 448, 1, -0.17), on(769, 459, 1, -0.17), on(713, 461, 1, -0.17)], Y * 0.17, 'wood')
        self.group = ''

    # --- cumba ----------------------------------------------------------
    def timber(self, quad, y=JETTY - 0.09, depth=0.12, axis=1, cuts=2, **o):
        face = [on(u, v, axis, y) for u, v in quad]
        self.slab(face, (Y if axis == 1 else -X) * depth, 'wood', cuts=cuts, wobble=0.015, soft=0.25, **o)

    def jetty(self):
        self.group = 'cumba'
        left = on(247, 437, 1, JETTY)[0]
        z0, z1 = FLOOR, 4.72
        self.grid(lambda s, t: np.array([left + (SIDE_X - left) * s, JETTY, z0 + (z1 - z0) * t]), 18, 8, 'plaster', out=-Y, ao=0.35)
        lz, rz = 4.72, 4.72
        self.gable(left, SIDE_X, lz, self.apex + [0, JETTY - VERGE, -0.25], JETTY, 7, 'plaster')
        self.grid(lambda s, t: np.array([SIDE_X, JETTY + (0.35 - JETTY) * s, z0 + (4.75 - z0) * t]), 5, 5, 'plaster', out=X)
        for q in ([(244, 300), (266, 297), (267, 438), (246, 438)], [(262, 296), (328, 290), (328, 311), (262, 318)], [(311, 310), (329, 310), (272, 434), (264, 404)],
                  [(296, 372), (307, 361), (338, 440), (315, 440)], [(318, 230), (500, 205), (500, 227), (304, 254)], [(354, 172), (371, 160), (376, 217), (353, 221)],
                  [(410, 158), (434, 146), (435, 209), (411, 212)], [(355, 250), (374, 246), (374, 270), (355, 272)], [(476, 234), (499, 229), (499, 258), (477, 262)],
                  [(483, 366), (501, 364), (499, 437), (482, 437)], [(555, 336), (555, 367), (509, 437), (499, 410)]):
            self.timber(q)
        self.timber([(389, 136), (402, 118), (426, 172), (412, 172)], JETTY - 0.11)
        self.timber([(553, 262), (575, 285), (573, 431), (550, 431)], JETTY - 0.12, 0.34)
        side = SIDE_X + 0.07
        for q in ([(592, 302), (664, 326), (664, 345), (592, 324)], [(592, 343), (626, 402), (619, 430), (592, 371)], [(650, 336), (668, 338), (632, 442), (615, 442)]):
            self.timber(q, side, 0.1, 0)
        a, b = on(235, 453, 1, JETTY - 0.16), on(578, 448, 1, JETTY - 0.16)
        for dz in (0.085, -0.085):
            self.beam(a + Y * 0.17 + Z * dz, b + Y * 0.17 + Z * dz, 0.34, 0.165, segs=5, wobble=0.012, soft=0.3)
        c, d = on(580, 448, 0, SIDE_X + 0.14), on(665, 463, 0, SIDE_X + 0.14)
        for dz in (0.085, -0.085):
            self.beam(c - X * 0.16 + Z * dz + Y * 0.02, d - X * 0.16 + Z * dz, 0.32, 0.165, segs=2, wobble=0.012, soft=0.3)
        self.add([[left, JETTY, 3.08], [SIDE_X, JETTY, 3.08], [SIDE_X, 0, 3.08], [left, -0.5, 3.08]], [(0, 1, 2, 3)], 'dark', out=-Z)
        self.group = 'konsol'
        self.bracket((273, 483), (318, 564), 0.36, 0.33)
        self.bracket((541, 478), (581, 549), 0.33, 0.33)
        self.bracket((423, 477), (450, 512), 0.27, 0.22)
        self.bracket((347, 480), (372, 492), 0.2, 0.18)
        p, q = self.wall_front(338, 527)[0], self.wall_front(362, 492)[0]
        self.beam(p - Y * 0.1, q - Y * 0.5, 0.18, 0.14, up=-Y)

    def gable(self, x0, x1, z, apex, y, cols, kind):
        """Kalkan üçgeni; hücreleri tabandan tepeye daralır."""
        a, b = np.array([x0, y, z]), np.array([x1, y, z])
        apex = np.array([apex[0], y, apex[2]])
        def at(s, t):
            m = a + (b - a) * s
            left, right = a + (apex - a) * t, b + (apex - b) * t
            return left + (right - left) * s if t < 1 else apex + (m - m)
        return self.grid(at, cols, 6, kind, out=-Y, ao=0.35)

    def bracket(self, head, foot, width, thick):
        """Cumbayı taşıyan kavisli konsol."""
        h = on(*head, 1, JETTY - 0.12)
        f = self.wall_front(*foot)[0]
        rings = []
        for k in range(7):
            a = k / 6 * math.pi / 2
            t, d = math.sin(a), 1 - math.cos(a)
            c = np.array([h[0] + (f[0] - h[0]) * t, h[1] + (f[1] - 0.12 - h[1]) * t, h[2] + (f[2] - h[2]) * d])
            tangent = unit([0, (f[1] - h[1]) * math.cos(a) + 1e-3, (f[2] - h[2]) * math.sin(a) - 1e-3])
            up = np.cross(X, tangent)
            w, q = X * width / 2, up * thick / 2
            rings.append([c - w - q, c + w - q, c + w + q, c - w + q])
        self.loft(rings, 'wood', grain=unit(f - h), soft=0.4)

    # --- çatı -----------------------------------------------------------
    def roof(self):
        self.group = 'cati'
        self.grid(self.wing_r.at, 12, 8, 'under', ao=0.5, out=Z)
        self.grid(self.main_f.at, 14, 8, 'under', ao=0.5, out=Z)
        self.grid(self.wing_l.at, 6, 3, 'under', out=Z)
        self.grid(self.main_b.at, 6, 3, 'under', out=Z)
        for text, slope in ((iz.TILES_WING, self.wing_r), (iz.TILES_MAIN, self.main_f)):
            spots = [self.traced_tile(q, slope) for q in iz.quads(text)]
            self.patch_field(slope, spots, 11 if slope is self.wing_r else 8, 7)
        self.tile_field(self.wing_l, 12, 7, 1, lambda p: p[1] < 3.5 + (-2.8 - p[0]) * 0.95 + 0.15)
        self.tile_field(self.main_b, 12, 7, -1, lambda p: p[0] > -2.8 - (p[1] - 3.5) * 1.06 - 0.15)
        self.caps(iz.CAPS_WING, on(383, 47, 1, VERGE - 0.1), on(728, 160, 1, 3.5), 0.3, 0.24)
        self.caps(iz.CAPS_MAIN, on(722, 160, 1, 3.45), on(943, 117, 1, 3.45), 0.23, 0.23)
        hip = [self.wing_l.at(1.0, t) + Z * 0.06 for t in np.linspace(0.02, 1.0, 9)]
        for a, b in zip(hip, hip[1:]):
            self.cap(b, a + (a - b) * 0.08, 0.18, 0.15)
        ridge = [self.main_f._curve(self.main_f.ridge, s) + Z * 0.03 for s in (0.74, 0.88, 1.0)]
        for a, b in zip(ridge, ridge[1:]):
            self.cap(b, a, 0.17, 0.15)
        self.eaves()

    def traced_tile(self, quad, slope, arch=0.2, **o):
        st = [slope.pick(u, v) for u, v in quad]
        a, b, c, d = (slope.at(*q) for q in st)
        s, t = np.mean(st, 0)
        width = np.linalg.norm(b - a)
        side = (b - a) * 0.04
        self.tile(a - side, b + side, c + side, d - side, slope.normal(s, t), min(0.11, arch * width), 0.05, **o)
        return np.array([a, b, c, d])

    def patch_field(self, slope, spots, cols, rows):
        """Hedef açıdan görünmeyen ama uçarken görülen boşluklara kiremit; izlenenlerin ve öbür çatının altı atlanır."""
        other = self.main_f if slope is self.wing_r else self.wing_r
        n = slope.normal(0.5, 0.5)
        flat = lambda p: p - n * np.dot(p, n)
        polys = [np.array([flat(p) for p in q]) for q in spots]
        def covered(p):
            p = flat(p)
            for q in polys:
                e = np.roll(q, -1, 0) - q
                side = np.einsum('ij,j->i', np.cross(e, p - q), n)
                if (side > -0.01).all() or (side < 0.01).all():
                    return True
            return False
        def keep(p):
            up = self._height(other, p)
            return not covered(p) and (up is None or up < p[2] + 0.02)
        self.tile_field(slope, cols, rows, 1 if slope is self.wing_l else -1 if slope is self.wing_r else 1, keep, 0.035)

    @staticmethod
    def _height(slope, p):
        """p'nin dikinde çatı yüzünün yüksekliği; dışındaysa None."""
        q = np.array([0.5, 0.5])
        for _ in range(20):
            h = 1e-3
            o = slope.at(*q)
            j = np.stack([(slope.at(q[0] + h, q[1]) - o)[:2] / h, (slope.at(q[0], q[1] + h) - o)[:2] / h], 1)
            q = np.clip(q - np.linalg.lstsq(j, o[:2] - p[:2], rcond=None)[0], -0.5, 1.5)
        return float(slope.at(*q)[2]) if (q > -0.02).all() and (q < 1.02).all() else None

    def tile_field(self, slope, cols, rows, sign, keep, lift=0.05):
        """Görünmeyen çatı yüzü: sırası bozuk kiremit örgüsü."""
        for j in range(rows, 0, -1):
            shift = self.r(-0.25, 0.25)
            for i in range(cols + 1):
                s0, s1 = (i + (shift if i else 0)) / cols, (i + 1 + (shift if i < cols else 0)) / cols
                if s0 >= 0.995:
                    continue
                s1 = min(s1, 1.0)
                t1, t0 = (j + self.r(-0.1, 0.12)) / rows, (j - 1 + self.r(-0.05, 0.05)) / rows
                q = [slope.at(s, t) for s, t in ((s0, t1), (s1, t1), (s1, t0), (s0, t0))]
                if not keep(np.mean(q, 0)):
                    continue
                self.tile(*(q if sign > 0 else (q[1], q[0], q[3], q[2])), slope.normal((s0 + s1) / 2, (t0 + t1) / 2), 0.085, lift, across=3, skirt=False)

    def caps(self, text, a, b, ra, rb):
        """Mahya kapakları resimdeki aralıklarla."""
        n = unit(np.cross(b - a, Z))
        along = lambda u, v: EYE + ray(u, v) * (np.dot(a - EYE, n) / np.dot(ray(u, v), n))
        spans = iz.ellipses(text)
        for k, (u0, v0, u1, v1) in enumerate(spans):
            t = k / max(1, len(spans) - 1)
            r = ra + (rb - ra) * t
            p, q = along(u0, v0), along(u1, v1)
            if text is iz.CAPS_MAIN:
                self.cap(q, p, r, r * 0.86)
            else:
                self.cap(p, q, r, r * 0.86)

    def eaves(self):
        """Saçak altı mertekleri ve kalkan kaplamaları."""
        self.group = 'mertek'
        for slope, y0, w, drop in ((self.wing_l, 0.012, 0.2, 0.17), (self.wing_l, 0.05, 0.16, 0.24), (self.wing_r, 0.02, 0.16, 0.2)):
            self.beam(slope.at(y0, 0.03) - Z * drop, slope.at(y0, 0.99) - Z * (drop - 0.05), 0.1 if y0 < 0.03 else 0.14, w, segs=3, up=slope.normal(0, 0.5))
        self.beam(self.wing_r.at(0.01, 0) - Z * 0.3, self.wing_r.at(0.4, 0) - Z * 0.4, 0.16, 0.2)
        self.beam(self.wing_r.at(0.03, 0.97) - Z * 0.17, self.wing_r.at(0.42, 0.97) - Z * 0.17, 0.12, 0.16, segs=3)
        self.beam(self.wing_l.at(0.03, 0.95) - Z * 0.2, self.wing_l.at(0.98, 0.95) - Z * 0.2, 0.14, 0.18, segs=4)
        for s in (0.13, 0.2, 0.28):
            p = self.wing_r.at(s, 0.93) - Z * 0.22
            self.beam(p, p - X * 0.7 + Z * 0.5, 0.15, 0.15, segs=1)
        for s in (0.02, 0.1, 0.45, 0.8):
            p = self.wing_l.at(s, 0.94) - Z * 0.24
            self.beam(p, p + X * 0.6 + Z * 0.42, 0.16, 0.16, segs=1)
        self.slab([on(647, 411, 1, -0.32), on(925, 367, 1, -0.32), on(928, 380, 1, -0.32), on(647, 420, 1, -0.32)], Y * 0.16, 'wood', cuts=4, wobble=0.02, soft=0.2)
        for u, v, w in ((663, 420, 9), (711, 413, 9), (799, 405, 9), (866, 398, 9), (925, 396, 16)):
            q = [on(u + dx, v + dy, 1, -0.24) for dx, dy in ((-w, -w * 0.75), (w, -w * 0.75), (w, w * 0.75), (-w, w * 0.75))]
            self.slab(q, Y * 0.3, 'wood', soft=0.3)
        rake = [self.main_f, self.main_b]
        for slope, a, b in ((rake[0], 0.1, 1.0), (rake[1], 0.05, 1.0)):
            for s, drop, w in ((0.985, 0.1, 0.2), (0.93, 0.17, 0.16)):
                self.beam(slope.at(s, a) - Z * drop, slope.at(s, b) - Z * drop, 0.1, w, segs=3, up=slope.normal(1, 0.5))
        self.beam(self.main_b.at(0.02, 0.96) - Z * 0.2, self.main_b.at(0.99, 0.96) - Z * 0.2, 0.14, 0.18, segs=4)
        for y in (0.45, 3.65, 4.2):
            self.beam([2.12, y, 4.53], [1.4, y, 4.53], 0.2, 0.2, segs=1)

    # --- baca -----------------------------------------------------------
    CHIMNEY_Y = 1.2

    def chimney_rows(self):
        yf, rows = self.CHIMNEY_Y, []
        for v, ul, uc, ur in ((62, 944, 1020, 1069), (100, 943, 1021, 1069), (135, 939, 1024, 1070), (150, 936, 1024, 1077), (178, 922, 1027, 1079), (205, 914, 1030, 1082), (228, 912, 1034, 1089), (262, 912, 1040, 1091), (300, 912, 1042, 1113), (340, 912, 1042, 1115), (415, 912, 1042, 1118), (520, 912, 1042, 1120)):
            c = on(uc, v, 1, yf)
            left = on(ul + MORTAR_IN, v, 1, yf)
            back = on(ur - MORTAR_IN, v, 0, c[0])
            rows.append([left, c, back, np.array([left[0], back[1], back[2]])])
        self.rows = rows

    def chimney(self):
        self.chimney_rows()
        self.group = 'baca'
        yf, rows = self.CHIMNEY_Y, self.rows
        def face(i, j, k, n):
            def at(s, t):
                x = t * (len(rows) - 1)
                m = min(int(x), len(rows) - 2)
                a = np.asarray(rows[m]) + (np.asarray(rows[m + 1]) - np.asarray(rows[m])) * (x - m)
                return a[i] + (a[j] - a[i]) * s
            return self.grid(at, k, len(rows) - 1, 'mortar', out=n)
        for i, j, n in ((0, 1, -Y), (1, 2, X), (2, 3, Y), (3, 0, -X)):
            face(i, j, 3, n)
        front, side = np.array([0, -1.0, 0]), X
        for s in self.t['chimneyFront']:
            self.traced_stone(s, [on(*q, 1, yf - 0.075) - front * 0.075 for q in s['p']], front, 0.075)
        for s in self.t['chimneySide']:
            cx = self._corner_x(s['c'][1])
            self.traced_stone(s, [on(q[0], q[1], 0, cx + 0.075) - side * 0.075 for q in s['p']], side, 0.075)
        # Sarmaşığın örttüğü yan yüz: izlenen taşların arası örnekten dolar.
        taken = [(np.mean(s['p'], 0), np.ptp(s['p'], 0).max()) for s in self.t['chimneySide']]
        for z in np.arange(3.75, 6.1, 0.34):
            r = self._row(z)
            for t in (0.14, 0.38, 0.62, 0.86):
                m = r[1] + (r[2] - r[1]) * t
                if all(np.hypot(*(project(m) - c)) > size * 0.62 for c, size in taken):
                    self.pebble(m, Y, Z, X, 0.42, 0.33, 0.07, 6)
        for z in np.arange(4.9, 6.9, 0.36):
            r = self._row(z)
            for i, j, n in ((2, 3, Y), (3, 0, -X)):
                a, b = r[i], r[j]
                m = (a + b) / 2
                u = unit(b - a)
                half = np.linalg.norm(b - a) / 2
                k = self.r(-0.12, 0.12)
                for lo, hi in ((-half, k), (k, half)):
                    self.pebble(m + u * (lo + hi) / 2, u, Z, n, (hi - lo) * 0.96, 0.35, 0.08)
        self.group = 'baca-bas'
        self.ring((935, 50, 70), (1020, 37, 59), (1077, 54, 72), 1.1, 4, 'stone')
        self.ring((945, 21, 28), (1019, 7, 18), (1069, 26, 33), 1.12, 3, 'stone')
        for u0, u1, v0, v1, y in ((948, 966, 26, 46, 1.18), (999, 1019, 18, 40, 1.18)):
            f = [on(u0, v0, 1, y), on(u1, v0 - 2, 1, y), on(u1, v1 - 2, 1, y), on(u0, v1, 1, y)]
            self.slab(f, Y * 0.26, 'stone', soft=0.4)
            self.slab([p + Y * 0.72 for p in f], Y * 0.26, 'stone', soft=0.4)
        base = on(1012, 42, 1, 1.25)
        self.add([base + [x, y, 0.0] for x, y in ((-0.7, 0), (0.05, 0), (0.05, 0.85), (-0.7, 0.85))], [(0, 1, 2, 3)], 'dark', out=Z)

    def _row(self, z):
        for a, b in zip(self.rows, self.rows[1:]):
            if a[1][2] >= z >= b[1][2]:
                t = (a[1][2] - z) / (a[1][2] - b[1][2])
                r = np.asarray(a) * (1 - t) + np.asarray(b) * t
                r[:, 2] = z
                return r
        return np.asarray(self.rows[0])

    def _corner_x(self, v):
        vs = [project(r[1])[1] for r in self.rows]
        return float(np.interp(v, vs, [r[1][0] for r in self.rows]))

    def ring(self, l, c, r, y, blocks, kind):
        """Bacanın taş bileziği: her yüzde yan yana bloklar."""
        a0, a1 = on(l[0], l[1], 1, y), on(l[0], l[2], 1, y)
        b0, b1 = on(c[0], c[1], 1, y), on(c[0], c[2], 1, y)
        d0, d1 = on(r[0], r[1], 0, b0[0]), on(r[0], r[2], 0, b0[0])
        top, low = (a0[2] + b0[2] + d0[2]) / 3, (a1[2] + b1[2] + d1[2]) / 3
        x0, x1, y0, y1 = a0[0], b0[0], y, d0[1]
        ring = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        for k, ((ax, ay), (bx, by)) in enumerate(zip(ring, ring[1:] + ring[:1])):
            n = blocks - 1 if k in (0, 2) else blocks - 2
            cuts = [0, *sorted((i + self.r(-0.12, 0.12)) / n for i in range(1, n)), 1]
            inward = {0: Y, 1: -X, 2: -Y, 3: X}[k] * 0.3
            for s, e in zip(cuts, cuts[1:]):
                p, q = np.array([ax + (bx - ax) * s, ay + (by - ay) * s, 0]), np.array([ax + (bx - ax) * e, ay + (by - ay) * e, 0])
                self.slab([p + Z * top, q + Z * top, q + Z * low, p + Z * low], inward, kind, soft=0.35)

    # --- çatı penceresi -------------------------------------------------
    def dormer(self):
        self.group = 'cihannuma'
        y = self.main_f.at(*self.main_f.pick(845, 356))[1] - 0.12
        f = lambda u, v, d=0.0: on(u, v, 1, y + d)
        a, b, c, d = f(808, 266), f(892, 262), f(890, 346), f(808, 348)
        self.slab([a, b, c, d], Y * 1.5, 'plaster', soft=0.1)
        apex = f(842, 210)
        self.add([a, b, apex, a + Y * 1.4, b + Y * 1.4, apex + Y * 1.9], [(0, 1, 2)], 'plaster', out=-Y)
        self.window('cihannuma', y, [(836, 280), (872, 278), (872, 325), (836, 327)], [((834, 280), (873, 277), 7), ((837, 279), (837, 327), 6), ((869, 277), (869, 325), 5), ((854, 280), (854, 326), 3.5), ((836, 301), (872, 299), 3.5)])
        for q in ([(808, 268), (831, 268), (830, 303), (809, 303)], [(808, 303), (832, 303), (831, 342), (808, 342)], [(872, 268), (890, 268), (890, 295), (873, 295)], [(873, 295), (892, 295), (891, 340), (873, 340)]):
            self.block([f(u, v, -0.07) for u, v in q], Y * 0.12)
        self.slab([f(816, 258, -0.12), f(880, 256, -0.12), f(880, 266, -0.12), f(816, 272, -0.12)], Y * 0.14, 'wood', cuts=2, wobble=0.015)
        self.slab([f(838, 210, -0.11), f(847, 210, -0.11), f(853, 257, -0.11), f(844, 257, -0.11)], Y * 0.12, 'wood')
        self.slab([f(803, 341, -0.34), f(885, 337, -0.34), f(885, 351, -0.34), f(803, 352, -0.34)], Y * 0.34, 'wood', soft=0.2)
        self.leaves('boxRoof', lambda u, v: f(u, v, -0.36), 0.1, -Y)
        front = y - 0.38
        rf = on(842, 196, 1, front)
        back = lambda s: max((0.0, *[t for t in np.linspace(0, 4, 81) if self._above(rf + Y * t + Z * s * t)]))
        rb = rf + Y * (back(0) + 0.15)
        er, el = on(899, 268, 1, front), on(768, 270, 1, front)
        dr = Slope([rf, rb], [er, er + Y * (rb[1] - rf[1])], 0.02)
        dl = Slope([rf, rb], [el, el + Y * (rb[1] - rf[1])], 0.02)
        self.group = 'cati'
        self.grid(dr.at, 5, 4, 'under', ao=0.5, out=Z)
        self.grid(dl.at, 5, 4, 'under', ao=0.5, out=Z)
        for q in iz.quads(iz.TILES_DORMER):
            self.traced_tile(q, dr)
        self.tile_field(dl, 4, 3, 1, lambda p: self._above(p + Z * 0.05))
        self.caps(iz.CAPS_DORMER, on(842, 196, 1, front - 0.05), on(842, 196, 1, front - 0.05) + Y * 2.4 , 0.17, 0.13)
        self.group = 'mertek'
        for s in (dr, dl):
            self.beam(s.at(0.03, 0.03) - Z * 0.12, s.at(0.03, 0.98) - Z * 0.1, 0.08, 0.13, segs=2, up=s.normal(0, 0.5))
        self.group = ''

    def _above(self, p):
        """Nokta ana çatının üstünde mi (dikine)."""
        s = (p[0] - self.main_f.eave[0][0]) / (self.main_f.eave[-1][0] - self.main_f.eave[0][0])
        ts = np.linspace(0, 1, 21)
        ys = [self.main_f.at(s, t)[1] for t in ts]
        z = np.interp(-p[1], [-q for q in ys], [self.main_f.at(s, t)[2] for t in ts])
        return p[2] > z

    # --- basamaklar -----------------------------------------------------
    def steps(self):
        self.group = 'basamak'
        for y, back, spans in ((-0.6, 1.0, [((596, 743), (643, 743), (643, 764), (596, 763)), ((645, 743), (714, 744), (714, 769), (645, 767)), ((714, 744), (760, 745), (760, 773), (714, 770))]),
                               (-1.1, 1.0, [((562, 779), (619, 781), (619, 800), (562, 796)), ((620, 781), (690, 784), (690, 805), (620, 802)), ((690, 784), (732, 785), (732, 808), (690, 806))]),
                               (-1.6, 1.0, [((530, 813), (581, 815), (581, 840), (530, 836)), ((583, 815), (646, 818), (646, 846), (583, 843)), ((648, 818), (722, 820), (712, 850), (648, 846))])):
            for q in spans:
                if y > -1.6:
                    q = (*q[:2], (q[2][0], q[2][1] + 10), (q[3][0], q[3][1] + 10))
                self.block([on(u, v, 1, y) for u, v in q], Y * back, round_=0.1, bulge=0.03, group='basamak')
        self.block([on(500, 798, 1, -1.25), on(532, 797, 1, -1.25), on(530, 830, 1, -1.25), on(487, 824, 1, -1.25)], Y * 0.55 + X * 0.05, round_=0.12)
        self.block([on(915, 765, 1, -0.42), on(941, 762, 1, -0.42), on(944, 834, 1, -0.42), on(904, 828, 1, -0.42)], Y * 0.95 + X * 0.02, round_=0.14, bulge=0.04)
        self.group = ''

    # --- sundurma -------------------------------------------------------
    EAVE_X, POST_X = 3.72, 3.42

    def thatch(self):
        tf, tb = on(978, 447, 0, 2.22), on(1138, 412, 0, 1.95)
        ef, eb = on(1132, 596, 0, self.EAVE_X), on(1330, 560, 0, self.EAVE_X)
        straw = Slope([tf, (tf + tb) / 2 + Z * 0.02, tb], [ef, (ef + eb) / 2 + Z * 0.06, eb], -0.07)
        self.straw = straw
        return straw, lambda s, t: straw.at(s, t) - Z * 0.16

    def shed(self):
        straw, low = self.thatch()
        ef, eb = straw.eave[0], straw.eave[-1]
        self.group = 'saz'
        self.grid(straw.at, 9, 7, 'straw', soft=0.8, out=Z)
        self.grid(low, 4, 2, 'dark', ao=0.6, out=-Z)
        rim = self.loft([[straw.at(s, t) for s, t in edge] for edge in [[(0, 0), (0, .25), (0, .5), (0, .75), (0, 1), (.25, 1), (.5, 1), (.75, 1), (1, 1), (1, .75), (1, .5), (1, .25), (1, 0)]]]
                  + [[low(s, t) for s, t in [(0, 0), (0, .25), (0, .5), (0, .75), (0, 1), (.25, 1), (.5, 1), (.75, 1), (1, 1), (1, .75), (1, .5), (1, .25), (1, 0)]]], 'straw', caps=False)
        rim.grain = Z
        self.locks(straw)
        self.group = 'sundurma'
        post = lambda a, b, w: self.beam(a, b, w, w, segs=2, wobble=0.02, up=Y)
        p2, p3 = on(1142, 792, 0, self.POST_X), on(1272, 745, 0, self.POST_X)
        under = lambda p: low(np.interp(p[1], [ef[1], eb[1]], [0, 1]), 0.8)[2]
        post(p2 + Y * 0.13, np.array([p2[0], p2[1] + 0.13, under(p2) + 0.05]), 0.29)
        post(p3 + Y * 0.13, np.array([p3[0], p3[1] + 0.13, under(p3) + 0.05]), 0.29)
        p1 = np.array([2.33, 0.35, 0.2])
        post(p1, np.array([p1[0], p1[1], 3.1]), 0.26)
        p4 = np.array([1.85, p3[1] + 0.1, 0.2])
        post(p4, np.array([p4[0], p4[1], 3.2]), 0.24)
        rail = 2.12
        self.beam(np.array([2.2, 0.2, rail]), np.array([p2[0] - 0.1, p2[1] + 0.02, rail - 0.1]), 0.16, 0.2)
        self.beam(np.array([2.42, 0.22, rail - 0.62]), np.array([2.95, 0.3, rail - 0.1]), 0.12, 0.14)
        self.beam(np.array([p2[0] + 0.02, ef[1] + 0.25, under(ef) + 0.0]), np.array([p3[0] + 0.02, eb[1] - 0.2, under(eb)]), 0.15, 0.17, segs=3)
        self.beam(p2 + [0, 0.25, 1.35], p2 + [0, 0.75, 1.78], 0.11, 0.12)
        self.beam(p3 + [0, -0.05, 1.2], p3 + [0, -0.6, 1.75], 0.11, 0.12)
        self.beam(low(0.03, 0.05) - Z * 0.08, low(0.03, 0.97) - Z * 0.08, 0.12, 0.13, segs=2)
        self.beam(low(0.97, 0.05) - Z * 0.08, low(0.97, 0.97) - Z * 0.08, 0.12, 0.13, segs=2)
        for z in (0.75, 1.3, 1.75):
            self.beam(p4 + Z * (z - 0.2), p3 + [0, 0.12, z - p3[2]], 0.06, 0.14, segs=1)
        for k in range(4):
            x = 2.15 + k * 0.33
            self.beam([x, p3[1] + 0.06, 0.3], [x, p3[1] + 0.06, 1.95], 0.16, 0.04, segs=1, up=Y)
        for p in (p2 + Y * 0.13, p3 + Y * 0.13):
            self.lathe([p[0], p[1], 0], [(0.3, GROUND), (0.29, p[2] - 0.08), (0.22, p[2] + 0.01)], 7, 'stone', group='kaide')
        self.logs(p2)
        self.barrel()

    STRANDS = 120                        # saz şeridinde metre başına piksel: tel kalınlığı
    LOCK, ROWS = 0.75, 6
    GOLD = np.array([1.0, 0.9, 0.92])   # açılan sazı yeşilden altına çeker

    def lock(self, quad, out, tone, root=(0.2, 0.12, 0.1)):
        """Bir tutam saz: a, b kök; c, d uç. Dokusu alfalı şeritten gelir, altı tel tel biter."""
        a, b, c, d = quad
        x, y, w, h = *atlas.SWATCH['straw'][:3], atlas.STRAW_TIP
        span = min(w - 8, np.linalg.norm(b - a) * self.STRANDS)
        u = x + 4 + self.r(0, w - 8 - span)
        part = self.add([a, b, c, d], [(0, 1, 2, 3)], 'straw', out=out, normal=unit(out + Z * 0.5), soft=1.0, group='percem', occlude=False,
                        tint=np.array([root, root, (1, 1, 1), (1, 1, 1)]) * tone * self.GOLD)
        part.uv = np.array([[u, y + 3], [u + span, y + 3], [u + span, y + h - 3], [u, y + h - 3]])[part.f] / atlas.SIZE

    def locks(self, straw):
        """Üst üste binen sıralar, sonra kalın saçak ve yan ağızlardan sarkan teller."""
        n = 15
        for j in range(self.ROWS):
            for i in range(n):
                s0 = max(0, (i + self.r(-0.2, 0.2)) / n)
                s1 = min(1, s0 + self.r(1.15, 1.6) / n)
                t = (j + 1.05 + self.r(-0.32, 0.32)) / self.ROWS
                top = max(-0.02, t - self.LOCK / 1.9)
                normal = straw.normal((s0 + s1) / 2, t)
                lift = normal * self.r(0.07, 0.12)
                drift = (straw.at(s1, t) - straw.at(s0, t)) * self.r(-0.25, 0.25)
                patch = math.sin(s0 * 9) * math.cos(t * 7 + s0 * 4) + self.r(-0.5, 0.5)
                tone = np.array([0.82, 0.68, 0.7]) if patch > 0.95 else np.array([0.92, 0.82, 0.76]) if patch < -0.6 else np.ones(3) * self.r(0.9, 1)
                self.lock([straw.at(s0, top) + normal * 0.015, straw.at(s1, top) + normal * 0.015, straw.at(s1, t) + lift + drift, straw.at(s0, t) + lift + drift], normal, tone)
        down = unit(straw.at(0.5, 1) - straw.at(0.5, 0.9))
        for layer in (0, 1):
            for i in range(n):
                s0, s1 = i / n, min(1, (i + 1.35) / n)
                back = down * self.r(0.16, 0.36) + Z * (0.02 - 0.12 * layer)
                a, b = straw.at(s0, 1) - back, straw.at(s1, 1) - back
                fall = unit(down - Z * (0.7 - 0.45 * layer)) * self.r(0.5, 0.66)
                self.lock([a, b, b + fall, a + fall], X + Z * 0.3, np.full(3, 0.8 + 0.2 * layer), (0.86, 0.8, 0.76))
        for s, side in ((0, -Y), (1, Y)):
            for layer in (0, 1):
                for i in range(12):
                    a, b = (straw.at(s, t) + Z * 0.05 + side * (0.05 * layer) for t in (i / 12, min(1, (i + 1.5) / 12)))
                    fall = unit(unit(b - a) * self.r(0.1, 0.7) - Z + side * self.r(0.02, 0.25)) * self.r(0.32, 0.55)
                    self.lock([a, b, b + fall, a + fall], side, np.full(3, 0.72 + 0.26 * layer), (0.62, 0.5, 0.5))

    LOGS = '''1111 640 9 12 1050|1099 659 8 11 1034|1087 680 10 15 1014|1106 676 9 11 1086|1083 716 11 15 1002|1099 702 9 13 1078|1117 697 8 13 1100|1118 723 11 14 1096
1072 747 12 15 1000|1095 744 12 15 1070|1117 750 8 11 1100|1085 777 13 19 1004|1109 771 12 17 1080|1165 663 9 14 1140|1169 689 10 15 1140|1182 706 8 11 1160|1170 719 9 14 1145
1184 731 10 13 1160|1166 755 13 18 1135|1189 755 11 13 1165|1140 672 9 13 1115|1140 704 10 14 1115|1140 740 11 15 1115|1140 768 11 15 1112'''

    STACK_U = 1125                       # resimde ön yığının sağ sınırı

    def logs(self, post):
        for u, v, rx, ry, left in iz.ellipses(self.LOGS):
            end = on(u, v, 0, self.POST_X - 0.16)
            r = np.linalg.norm(on(u, v - ry, 0, end[0]) - end) * 0.98
            length = np.clip((u - left) / 88, 0.45, 1.05)
            self.tube(end - X * length, end, r, 7, 'log', group='istif' if u < self.STACK_U else 'odun')
        a = on(1100, 790, 0, 3.2)
        for y in (0.75, 1.9, 2.9):
            self.beam([2.45, y, 0.12], [3.35, y, 0.16], 0.2, 0.3, segs=1, group='odun')

    def barrel(self):
        c = on(1209, 752, 0, 2.95)
        r = 0.44
        h = np.linalg.norm(on(1209, 660, 1, c[1])[2] - c[2])
        prof = [(0.8, 0.0), (0.98, 0.25), (1.02, 0.5), (0.98, 0.75), (0.84, 1.0), (0.74, 1.0), (0.72, 0.9)]
        cask = self.lathe([c[0], c[1], 0], [(r * k, c[2] + h * t) for k, t in prof], 12, 'wood', group='fici')
        cask.uv = self.folded(cask, c)
        self.lathe([c[0], c[1], 0], [(0.42, GROUND), (0.44, c[2] - 0.05), (0.38, c[2])], 8, 'stone', group='kaide')

    @staticmethod
    def folded(part, axis, left=-0.5, right=1.2):
        """Fıçının görünmeyen yanı, görünen yayın aynalı devamıdır; çemberler kesilmez."""
        rel = part.p - [axis[0], axis[1], 0]
        toward = math.atan2(EYE[1] - axis[1], EYE[0] - axis[0])
        turn = (np.arctan2(rel[:, 1], rel[:, 0]) - toward + math.pi) % (2 * math.pi) - math.pi
        span = right - left
        wave = np.abs((turn - left + span) % (2 * span) - span) + left
        radius = np.hypot(rel[:, 0], rel[:, 1])
        seen = np.stack([axis[0] + radius * np.cos(wave + toward), axis[1] + radius * np.sin(wave + toward), part.p[:, 2]], 1)
        return np.stack(atlas.target_uv(*project(seen).T), -1)[part.f]

    # --- bitki ----------------------------------------------------------
    def leaves(self, name, place, spread, out, tilt=0.35, group=None, dome=0.035, cling=False):
        """Resimdeki yaprak çizgilerini kendi ışınında öne arkaya oynatarak açar; hedef açıdan aynı kalır.
        cling: yatık bakılan duvarda yaprak ışın boyunca gerilmez, duvarla göz arasında bir düzlemde durur."""
        for g in self.t[name]:
            c = np.array(g['c'])
            base = place(*c)
            push = self.r(0, 1) ** 1.3 * spread
            lean = np.array([self.r(-1, 1), self.r(-1, 1)]) * tilt
            view = unit(EYE - base)
            plane = unit(view + out)
            def lift(q, extra=0.0):
                r = ray(*q)
                p = EYE + r * ((base - EYE) @ plane / (r @ plane)) if cling else place(*q)
                d = (np.asarray(q) - c) / 100
                return p + view * (push + extra + float(d @ lean))
            p = [lift(q) for q in g['p']] + [lift(np.mean(g['p'], 0), dome)]
            n = len(g['p'])
            self.add(p, [(i, (i + 1) % n, n) for i in range(n)], 'leaf', soft=0.9, whole=True, group=group or name, out=out - FORWARD, normal=unit(out + Z * 0.35), ao=0.7, donor=('leaf',))

    def corner_wall(self, u, v):
        """Sarmaşığın tutunduğu yüzey: ön duvar, köşeyi dönünce baca ve yan duvar."""
        if v < 372 and u > 975:
            x = self._corner_x(v)
            if u < project([x, self.CHIMNEY_Y, on(u, v, 1, self.CHIMNEY_Y)[2]])[0]:
                return on(u, v, 1, self.CHIMNEY_Y - 0.08)
            return on(u, v, 1, on(min(u, CHIMNEY_BACK), v, 0, x + 0.08)[1])
        p = self.wall_front(u, v)[0]
        if p[0] > CORNER_R[0]:
            return on(u, v, 0, 2.18)
        return p - Y * 0.05 - Y * (0.2 if v < 400 else 0.0)

    def plants(self):
        self.leaves('ivy', self.corner_wall, 0.17, unit([0.4, -1, 0]), cling=True)
        self.leaves('ivyDoor', lambda u, v: self.wall_front(u, v)[0] - Y * 0.18, 0.2, -Y)
        for name in BEDS:
            y = self.bed(name)
            self.leaves(name, lambda u, v, y=y: on(u, v, 1, y), 0.28, -Y, 0.6)
        self.moss()

    def bed(self, name):
        """Kümenin dibi yere değecek derinlik."""
        foot = max((q for g in self.t[name] for q in g['p']), key=lambda q: q[1])
        return float(np.clip(on(foot[0], foot[1] - 4, 2, 0.0)[1], -1.7, {'lavenderLeft': -0.8, 'daisies': -0.95, 'poppies': -0.35, 'lavenderRight': -0.2}[name]))

    def moss(self):
        for g in self.t['moss']:
            u, v = g['c']
            if v > 730:
                place = lambda a, b, y=(-0.62 if b_front(v) else -1.12 if v < 812 else -1.62): on(a, b, 1, y) - Y * 0.03
                if u > 880 or 510 < u < 530:
                    place = lambda a, b: on(a, b, 1, -0.5)
            elif u > 1062 and v > 400:
                self.straw_moss(np.array(g['p']))
                continue
            elif u > 978 and v < 230:
                place = lambda a, b: on(a, b, 1, 1.1) if a < 1026 else on(a, b, 0, self._corner_x(b) + 0.08)
            elif u < 340:
                place = lambda a, b: on(a, b, 1, VERGE - 0.03)
            else:
                slope = self.wing_r if u < 640 or (u < 720 and v < 330) else self.main_f
                place = lambda a, b, s=slope: s.at(*s.pick(a, b)) + s.normal(0.5, 0.5) * 0.13
                if slope.pick(u, v)[1] < 0.1:
                    p, q = slope.at(0.1, 0), slope.at(0.9, 0)
                    n = unit(np.cross(q - p, Z))
                    place = lambda a, b, p=p, n=n: EYE + ray(a, b) * (np.dot(p - EYE, n) / np.dot(ray(a, b), n)) - FORWARD * 0.3
            self.leaves_one(g, place)

    MOSS_AREA = 70                       # resimde bu kadar piksele bir yosun yaprağı

    def straw_moss(self, ring):
        """Sazdaki yosun: izin içine serpilen, saza yatık küçük yapraklar."""
        x, y, w, h, _ = atlas.SWATCH['moss']
        c, reach = ring.mean(0), np.ptp(ring, 0) / 2
        for _ in range(int(np.clip(reach[0] * reach[1] * 3 / self.MOSS_AREA, 6, 34))):
            a, q = self.r(0, 2 * math.pi), math.sqrt(self.r(0, 1))
            s, t = self.straw.pick(*(c + reach * q * np.array([math.cos(a), math.sin(a)])))
            n, turn = self.straw.normal(s, t), self.r(0, math.pi)
            u = unit(np.cross(n, [math.cos(turn), math.sin(turn), 0]))
            v = np.cross(n, u)
            size = self.r(0.09, 0.17)
            m = self.straw.at(s, t) + n * self.r(0.1, 0.14)
            p = [m - u * size, m - v * size * 0.55 + n * 0.02, m + u * size - n * 0.02, m + v * size * 0.55]
            part = self.add(p, [(0, 1, 2, 3)], 'leaf', out=n, normal=n, soft=0.9, group='yosun', occlude=False)
            at = np.array([x + self.r(20, w - 50), y + self.r(20, h - 50)])
            part.uv = (at + np.array([[0, 15], [15, 0], [30, 15], [15, 30]]))[part.f] / atlas.SIZE

    def leaves_one(self, g, place):
        c = np.mean(g['p'], 0)
        p = [place(*q) for q in g['p']]
        n = len(p)
        m = place(*c)
        self.add(p + [m + unit(EYE - m) * 0.09], [(i, (i + 1) % n, n) for i in range(n)], 'leaf', soft=0.9, whole=True, group='yosun', out=-FORWARD, ao=0.6, donor=('leaf',))

    # --- arka ve yanlar -------------------------------------------------
    BACK_DOOR = 3.85

    def far_walls(self):
        self.group = 'arka'
        left0, left1 = np.array([-5.4, -0.64, 0]), np.array([*BACK_L, 0])
        back0, back1 = np.array([*BACK_L, 0]), np.array([*BACK_R, 0])
        right0, right1 = np.array([*BACK_R, 0]), np.array([*CORNER_R, 0])
        back = unit(np.cross(Z, back1 - back0))
        quad = lambda a, b, z0, z1, nu, nv, kind: self.grid(lambda s, t: a + (b - a) * s + Z * (z0 + (z1 - z0) * t), nu, nv, kind, out=np.cross(b - a, Z))
        quad(left1, left0, GROUND, FLOOR, 8, 5, 'mortar')
        quad(left1, np.array([-5.26, JETTY, 0]), FLOOR, 4.95, 8, 4, 'plaster')
        at_back = lambda p: np.dot(p - back0, unit(back1 - back0))
        self.grid(lambda s, t: back1 + (back0 - back1) * s + Z * (GROUND + (2.6 - GROUND) * t), 16, 7, 'mortar', lambda q: not (np.abs(np.array([at_back(p) for p in q]) - self.BACK_DOOR).min() < 0.5 and q[:, 2].min() < 1.75), out=back)
        quad(back1, back0, 2.6, 4.75, 8, 4, 'plaster')
        quad(right1, right0, GROUND, 4.4, 8, 6, 'mortar')
        self.right_gable(right1, right0)
        self.course(left1, left0, GROUND + 0.03, FLOOR - 0.12, -X, [(BACK_L[1] - 3.1, 1.4, 0.92, 0.68)], 10, 6)
        length = np.linalg.norm(back1 - back0)
        self.course(back1, back0, GROUND + 0.03, 2.55, back, [(length - self.BACK_DOOR, 1.1, 0.98, 1.3)], 11, 5)
        self.course(right1, right0, GROUND + 0.03, 4.25, X, [(2.05, 3.55, 0.95, 0.9)], 7, 8)
        self.quoins(back0, unit(back1 - back0), -Y, 2.55)
        self.quoins(back1, -Y, unit(back0 - back1), 2.55)
        self.ladder(back0 + unit(back1 - back0) * 5.2 + back * 0.62, unit(back1 - back0), -back * 0.42, 2.75)
        self.frame(left1, np.array([-5.22, JETTY + 0.12, 0]), -X, FLOOR, 4.72, (0.0, 0.2, 0.52, 0.78, 1.0), (0, 2, 3), 0.62)
        self.frame(back1, back0, back, 2.72, 4.6, (0.0, 0.3, 0.62, 1.0), (0, 1, 2), 0.7)
        self.group = ''

    def right_gable(self, front, back):
        """Bacanın iki yanında görünen kalkan: çatının altına kadar sıva, üstünde ahşap çatkı."""
        low, slab = 4.3, 0.1
        def at(s, t):
            top = (self.main_f.at(0.95, 0.83 * (1 - 2 * s)) if s < 0.5 else self.main_b.at(0.95, 0.68 * (2 * s - 1))) - Z * slab
            foot = np.array([line_x(front, back, top[1]) + 0.05, top[1], low])
            return foot + (top - foot) * t
        self.grid(at, 14, 4, 'plaster', out=X, ao=0.5)
        off = X * 0.05
        self.beam(at(0, 0) + off - Y * 0.1, at(1, 0) + off + Y * 0.1, 0.24, 0.24, segs=4)
        for s0, s1 in ((0, 0.5), (0.5, 1)):
            self.beam(at(s0, 1) + off - Z * 0.1, at(s1, 1) + off - Z * 0.1, 0.12, 0.22, segs=3)
        self.beam(at(0.5, 0) + off, at(0.5, 0.97) + off, 0.1, 0.24, up=Y)
        self.beam(at(0.8, 0) + off, at(0.8, 0.95) + off, 0.1, 0.17, up=Y)

    def course(self, a, b, z0, z1, n, holes, cols, rows):
        """Moloz örgü: ağırlıklı Voronoi hücreleri. holes: (duvardaki yer, z, yarı en, yarı boy); komşu taş açıklığın kenarında kesilir."""
        along = unit(b - a)
        size = np.array([np.linalg.norm(b - a), z1 - z0])
        cell = math.sqrt(size[0] * size[1] / cols / rows)
        seeds = np.array([[(i + 0.5 - 0.5 * (j % 2) + self.r(-0.3, 0.3)) * size[0] / cols, (j + 0.5 + self.r(-0.3, 0.3)) * size[1] / rows] for j in range(rows) for i in range(cols + j % 2)])
        holes = [(np.array([u, z - z0]), np.array([w, h])) for u, z, w, h in holes]
        inside = np.array([((c > 0) & (c < size)).all() and not any((np.abs(c - m) < r).all() for m, r in holes) for c in seeds])
        weight = np.array([self.r(0.25, 0.55) if self.r(0, 1) < BIG_SHARE else self.r(-0.2, 0.1) for _ in seeds]) * cell ** 2
        for i in np.nonzero(inside)[0]:
            c = seeds[i]
            poly = np.array([[0, 0], [size[0], 0], size, [0, size[1]]], float)
            for j in np.nonzero(np.linalg.norm(seeds - c, axis=1) < 3 * cell)[0]:
                if j != i and len(poly) > 2:
                    poly = clip(poly, seeds[j] - c, (seeds[j] @ seeds[j] - c @ c + weight[i] - weight[j]) / 2)
            for m, r in holes:
                k = int(np.argmax(np.abs(c - m) / r))
                d = np.eye(2)[k] * np.sign((m - c)[k])
                if len(poly) > 2:
                    poly = clip(poly, d, d @ m - r[k])
            if len(poly) < 3:
                continue
            ring = rounded(poly, 7)
            m = ring.mean(0)
            radius = np.linalg.norm(ring - m, axis=1).mean()
            if radius > 0.09:
                ring = m + (ring - m) * 1.08
                self.stone([a + along * u + Z * (z0 + v) for u, v in ring], n, 0.06 * (self.r(1, 1.8) + 3.6 * max(0, radius - 0.2)))

    def quoins(self, c, x, y, h, rows=5):
        """Köşede sırayla iki yöne uzanan büyük bloklar; x ve y köşeden duvarların içine bakar."""
        z = 0.0
        for j in range(rows):
            t = h - z if j == rows - 1 else h / rows * self.r(0.86, 1.14)
            sizes = (self.r(0.62, 0.8), self.r(0.36, 0.46))[::1 if j % 2 else -1]
            corner = c - (x + y) * 0.05 + Z * z
            for u, v, w in ((x, y, sizes[0]), (y, x, sizes[1])):
                e = 0.1 * t
                ring = [corner + u * p + Z * q for p, q in ((e, 0.012), (w - e, 0.012), (w, e), (w, t - e), (w - e, t), (e, t), (0, t - e), (0, e))]
                self.stone(ring, -v, self.r(0.05, 0.09), 0.9)
            z += t

    def ladder(self, foot, right, lean, height, width=0.44):
        """Duvara dayalı merdiven; `lean` tepenin duvara yaklaşması."""
        top = foot + Z * height + lean
        side = right * width / 2
        for k in (-1, 1):
            self.beam(foot + side * k, top + side * k * 0.88, 0.07, 0.08, up=right)
        for i in range(1, 8):
            c = foot + (top - foot) * i / 8
            self.beam(c - side, c + side, 0.045, 0.05, segs=1)

    def frame(self, a, b, n, z0, z1, posts, braces, reach):
        """Ahşap karkas: alt ve üst hatıl, dikmeler, çapraz payandalar."""
        at = lambda s, z: a + (b - a) * s + Z * z + n * 0.05
        self.beam(at(-0.01, z0) + n * 0.05, at(1.02, z0) + n * 0.05, 0.26, 0.32, segs=5, wobble=0.02)
        self.beam(at(0, z1), at(1, z1), 0.14, 0.22, segs=4)
        for s in posts:
            self.beam(at(s, z0 + 0.12), at(s, z1), 0.24, 0.12, up=n)
        length = np.linalg.norm(b - a)
        for i in braces:
            s0, s1 = posts[i], posts[i + 1]
            d = min(reach / length, s1 - s0 - 0.03)
            self.beam(at(s0 + 0.015, z1 - 0.35), at(s0 + d, z0 + 0.15), 0.17, 0.09, up=n)
            self.beam(at(s1 - 0.015, z1 - 0.35), at(s1 - d, z0 + 0.15), 0.17, 0.09, up=n)

    def copies(self):
        """Ön yüzün boyanmış parçaları arka ve yana taşınır."""
        half = math.pi / 2
        top, low = on(425, 330, 1, JETTY), on(465, 610, 1, -0.33)
        b0, b1 = np.array([*BACK_L, 0]), np.array([*BACK_R, 0])
        turn = math.pi + math.atan2(b1[1] - b0[1], b1[0] - b0[0])
        out = unit(np.cross(Z, b1 - b0))
        back = lambda d, off, z: b0 + unit(b1 - b0) * d + out * off + Z * z
        self.copy(['pencere-ust'], mover(top, -half, [-5.28, 0.9, 4.02], 0.92), flat=True)
        self.copy(['pencere-ust'], mover(top, -half, [-5.3, 4.45, 4.0], 0.86, True), flat=True)
        self.copy(['pencere-alt'], mover(low, -half, [-5.36, 3.1, 1.6]), flat=True)
        self.copy(['pencere-ust'], mover(top, turn, back(1.15, 0.0, 3.72), 0.86), flat=True)
        self.copy(['pencere-ust'], mover(top, turn, back(5.95, 0.0, 3.72), 0.86, True), flat=True)
        door = on(715, 640, 1, 0.0)
        for q in self.parts:
            if q.group == 'tas-on' and q.whole and _is_quoin(q, door):
                q.group = 'tas-kapi'
        self.copy(['kapi', 'tas-kapi'], mover(door, turn, back(self.BACK_DOOR, 0.0, door[2] - 0.6)))
        self.group = 'basamak-arka'
        for off, z0 in ((0.5, 0.0),):
            for k in range(3):
                d = self.BACK_DOOR - 0.93 + 0.62 * k
                self.block([back(d + 0.6, off, 0.2), back(d, off, 0.2), back(d, off, -0.05), back(d + 0.6, off, -0.05)], -out * 0.75, round_=0.1, bulge=0.03)
        self.group = ''
        self.crossed()
        spots = (('daisies', -half, (-5.75, 0.4)), ('lavenderLeft', -half, (-5.8, 5.2)), ('poppies', math.pi, (-3.1, 6.1)), ('lavenderRight', math.pi, (0.3, 5.35)))
        for name, turn, (x, y) in spots:
            c = self.heart(name)
            to = [x, y, c[2] - (0.12 if name == 'daisies' else 0.0)]
            self.copy([name], mover(c, turn, to), 'arka-bitki')
            for k, side in enumerate((CROSS, -CROSS)):
                self.copy([name], mover(c, turn + side, to, 0.92), 'arka-bitki', flat=True, share=slice(k, None, 2))
        ivy = on(925, 560, 1, 0.0)
        end = np.array([self.POST_X - 0.16, on(1100, 720, 0, self.POST_X - 0.16)[1], 0])
        self.copy(['istif'], mover(end, turn - half, back(0.75, 0.85, 0.0), 0.9), 'arka-istif')
        cask = on(1209, 752, 0, 2.95)
        self.copy(['fici'], mover([cask[0], cask[1], cask[2]], 2.2, [-5.95, 1.35, GROUND], 0.95), 'arka-fici')
        self.copy(['ivy'], mover(ivy, -half, [-5.5, 5.35, 1.9], 0.8), 'arka-sarmasik', flat=True)
        self.copy(['ivy'], mover(ivy, turn, back(6.35, 0.05, 1.9), 0.95), 'arka-sarmasik', flat=True)

    def heart(self, name):
        """Çiçek kümesinin ortası."""
        return np.array(on(*np.mean([g['c'] for g in self.t[name]], 0), 1, self.bed(name)))

    def crossed(self, step=1):
        """Resimden gelen küme tek düzlemdedir; iki dönük eşi onu her yandan dolu gösterir."""
        for name in BEDS:
            c = self.heart(name)
            for k, side in enumerate((CROSS, -CROSS)):
                self.copy([name], mover(c, side, c + [0, 0.12, 0], 0.95), 'capraz-' + name, flat=True, share=slice(k % step, None, step))


def b_front(v):
    return v < 778


def _is_quoin(part, door):
    c = part.p.mean(0)
    return abs(c[1]) < 0.3 and np.ptp(part.p[:, 1]) > 0.14 and abs(c[0] - door[0]) < 1.3 and c[2] < 3.1
