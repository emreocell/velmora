"""Uzak model: aynı ölçüler, düz yüzler. Taş, kiremit ve pencere artık yalnız boyadır; hedefin gördüğü yüz resmin kendisini,
görmediği yüz ön cephenin aynı cinsten bir parçasını taşır."""
import numpy as np

import atlas
from kamera import on, project
from parca import Z, unit
from sekil import BACK_L, BACK_R, BEDS, CORNER_L, CORNER_R, FLOOR, GROUND, JETTY, SIDE_X, STEP_IN, House, Slope, X, Y

LIFT = 0.1
LEAF_SHARE = 2


class FarHouse(House):
    def build(self):
        for step in (self.roofs_far, self.walls_far, self.jetty_far, self.dormer_far, self.chimney_far, self.steps_far, self.shed_far, self.plants_far):
            step()

    def copies(self):
        """Boyadan sonra: hedefin görmediği hücre yedek boyasını alır."""
        for q in self.parts:
            if hasattr(q, 'spare'):
                q.uv[~q.live] = q.spare[~q.live]
        self.crossed(step=2)

    @staticmethod
    def shown(points):
        return np.stack(atlas.target_uv(*project(np.asarray(points)).T), -1)

    def sheet(self, at, nu, nv, out, kind='tile', source=None, spare=None):
        """Izgara; boyası `source` noktalarından, yalnız görünmeyen hücrede `spare` noktalarından gelir."""
        part = self.grid(at, nu, nv, kind, out=out, soft=0.8)
        spread = lambda f: self.shown([f(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)])[part.f]
        if source:
            part.uv = spread(source)
        if spare:
            part.spare = spread(spare)
        return part

    def roofs_far(self):
        self.group = 'cati'
        lifted = lambda slope: lambda s, t: slope.at(s, t) + Z * LIFT
        fold = lambda s: 1 - abs(1 - (2 * s) % 2)
        cover = lambda s, t: self.wing_r.at(0.04 + 0.42 * fold(s), 0.04 + 0.92 * t)
        self.sheet(lifted(self.wing_r), 8, 5, Z, spare=lambda s, t: cover(s * 0.5, t))
        self.sheet(lifted(self.main_f), 8, 5, Z, spare=lambda s, t: cover(s * 0.4 + 0.1, t))
        self.sheet(lifted(self.wing_l), 8, 5, Z, source=cover)
        self.sheet(lifted(self.main_b), 8, 5, Z, source=lambda s, t: cover(1 - s, t))
        for slope, end in ((self.wing_l, 0.0), (self.wing_r, 0.0), (self.main_f, 1.0), (self.main_b, 1.0)):
            self.beam(slope.at(end, 0.6 if slope is self.main_f else 0.02) - Z * 0.06, slope.at(end, 0.99) - Z * 0.02, 0.12, 0.26, segs=3, wobble=0)
        for slope in (self.wing_l, self.wing_r, self.main_b, self.main_f):
            self.beam(slope.at(0.02, 0.97) - Z * 0.03, slope.at(0.98, 0.97) - Z * 0.03, 0.12, 0.2, segs=3, wobble=0)
        for slope in (self.wing_r, self.main_f):
            points = [slope.at(k / 4, 0) + Z * 0.08 for k in range(5)]
            for p, q in zip(points, points[1:]):
                cap = self.cap(p, q, 0.24, 0.24, across=3)
                cap.uv = self.shown(cap.p - Z * 0.04)[cap.f]

    # Ön cepheden alınan şeritler: x aralığı. Taş, pencere, kapı; üst katta pencere ve payanda.
    STONES, WINDOW, DOOR_SPAN = (-2.28, -1.45), (-5.35, -2.3), (-1.85, 0.8)
    STONES_TOP = 2.35            # üstünde konsol başlar
    UPPER_WINDOW, UPPER_WALL, UPPER_BRACE = (-4.2, -1.95), (-5.3, -1.15), (-5.3, -4.3)

    def strips(self, p, q, z, source_z, plan, upper=False):
        """Duvarı şeritlere böler; plan: (duvardaki bitiş, kaynak şerit). Yakın modelin pencere ve kapı yerleri tutulur."""
        along, out = unit(q - p), unit(np.cross(q - p, Z))
        start = 0.0
        for end, (x0, x1) in plan:
            def source(s, t):
                top = self.STONES_TOP if {x0, x1} == set(self.STONES) else source_z[1]
                x, h = x0 + (x1 - x0) * s, source_z[0] + (top - source_z[0]) * t
                y = JETTY if upper else np.interp(x, [CORNER_L[0], STEP_IN[0], CORNER_R[0]], [CORNER_L[1], 0, 0])
                return np.array([x, y, h])
            self.sheet(lambda s, t: p + along * (start + (end - start) * s) + Z * (z[0] + (z[1] - z[0]) * t), 1, 1, out, 'stone', source)
            start = end

    def walls_far(self):
        self.group = 'duvar'
        a, b, c = (np.array([*p, 0.0]) for p in (CORNER_L, STEP_IN, CORNER_R))
        rise = lambda z0, z1, t: Z * (z0 + (z1 - z0) * t)
        left_face = lambda s, t: a + (b - a) * s + rise(GROUND, 3.2, t) + unit(np.cross(b - a, Z)) * 0.08
        right_face = lambda s, t: b + (c - b) * s + rise(GROUND, 4.1, t) - Y * 0.08
        self.sheet(left_face, 5, 3, -Y, 'stone', left_face)
        self.sheet(right_face, 5, 4, -Y, 'stone', right_face)
        left0, left1, back1 = np.array([-5.45, -0.64, 0]), np.array([BACK_L[0] - 0.08, BACK_L[1], 0]), np.array([*BACK_R, 0])
        back = np.linalg.norm(back1 - left1)
        stones, mirror = self.STONES, self.STONES[::-1]
        self.strips(left1, left0, (GROUND, FLOOR), (0.0, 3.1), [(1.05, stones), (4.1, self.WINDOW), (4.95, mirror), (5.8, stones), (6.69, mirror)])
        self.strips(left1, left0 - Y * 0.9, (FLOOR, 4.8), (3.45, 4.95), [(3.0, self.UPPER_WINDOW), (3.9, self.UPPER_BRACE), (6.4, self.UPPER_WINDOW), (7.59, self.UPPER_BRACE[::-1])], True)
        door = back - self.BACK_DOOR
        self.strips(back1, left1, (GROUND, 2.6), (0.62, 3.1), [(0.95, mirror), (door - 1.35, stones), (door + 1.3, self.DOOR_SPAN), (door + 2.1, stones), (door + 2.95, mirror), (back, stones)])
        self.strips(back1, left1, (2.6, 4.75), (3.45, 4.95), [(2.4, self.UPPER_WINDOW), (4.7, self.UPPER_WALL[:1] + (-4.3,)), (back, self.UPPER_WINDOW)], True)
        self.strips(c, back1, (GROUND, 4.4), (0.1, 3.0), [(0.9, stones), (1.8, mirror), (2.7, stones), (3.6, mirror), (4.55, stones)])
        for p, q, z in ((left1, left0 - Y * 0.9, FLOOR), (back1, left1, 2.6)):
            n = unit(np.cross(q - p, Z)) * 0.06
            self.beam(p + Z * z + n, q + Z * z + n, 0.2, 0.3, segs=1, wobble=0)
        top = self.main_f.at(0.93, 0) - Z * 0.3
        self.add([c + Z * 4.0, back1 + Z * 4.6, top], [(0, 1, 2)], 'plaster', out=X)
        self.beam(c + Z * 4.35 + X * 0.05, back1 + Z * 4.35 + X * 0.05, 0.2, 0.24, segs=1, wobble=0)

    def jetty_far(self):
        self.group = 'cumba'
        x0, z0 = -5.35, FLOOR - 0.1
        front = lambda s, t: np.array([x0 + (SIDE_X - x0) * s, JETTY - 0.06, z0 + (4.72 - z0) * t])
        side = lambda s, t: np.array([SIDE_X + 0.05, JETTY + 1.9 * s, z0 + (4.75 - z0) * t])
        self.sheet(front, 4, 2, -Y, 'plaster', front)
        gable = self.gable(x0, SIDE_X, 4.72, self.apex + [0, 0, -0.2], JETTY - 0.06, 3, 'plaster')
        gable.uv = self.shown(gable.p)[gable.f]
        self.sheet(side, 2, 2, X, 'plaster', side)
        self.add([[x0, JETTY, z0], [SIDE_X, JETTY, z0], [SIDE_X, 0, z0], [x0, -0.5, z0]], [(0, 1, 2, 3)], 'dark', out=-Z)
        self.beam(on(235, 453, 1, JETTY - 0.16) + Y * 0.17, on(578, 448, 1, JETTY - 0.16) + Y * 0.17, 0.34, 0.34, segs=2)
        self.beam(on(580, 448, 0, SIDE_X + 0.14) - X * 0.16, on(665, 463, 0, SIDE_X + 0.14) - X * 0.16, 0.32, 0.34, segs=1)
        for head, foot, w in (((273, 483), (318, 564), 0.36), ((541, 478), (581, 549), 0.33)):
            h, f = on(*head, 1, JETTY - 0.1), self.wall_front(*foot)[0]
            self.beam(h + Y * 0.15, f - Y * 0.1, w, 0.32, segs=1, up=-Y)
        for q, y in (([(357, 390), (469, 383), (469, 408), (357, 413)], JETTY - 0.36), ([(402, 663), (514, 662), (514, 692), (402, 690)], -0.73)):
            self.slab([on(u, v, 1, y) for u, v in q], Y * 0.36, 'wood')
        for q, y in (([(326, 268), (377, 272), (379, 370), (326, 377)], JETTY - 0.14), ([(466, 262), (516, 251), (518, 360), (468, 364)], JETTY - 0.14), ([(373, 555), (427, 557), (427, 655), (373, 657)], -0.45), ([(505, 554), (549, 550), (549, 657), (505, 654)], -0.45)):
            self.slab([on(u, v, 1, y) for u, v in q], Y * 0.1, 'wood')

    def dormer_far(self):
        self.group = 'cihannuma'
        y = self.main_f.at(*self.main_f.pick(845, 356))[1] - 0.15
        f = lambda u, v, d=0.0: on(u, v, 1, y + d)
        a, b, c, d, apex = f(808, 266), f(892, 262), f(890, 352), f(805, 352), f(842, 205)
        self.slab([a, b, c, d], Y * 1.4, 'stone')
        self.add([a, b, apex], [(0, 1, 2)], 'stone', out=-Y)
        ridge, deep = on(842, 187, 1, y - 0.38), Y * 2.6
        right, left = on(899, 268, 1, y - 0.38), on(768, 270, 1, y - 0.38)
        self.sheet(Slope([ridge, ridge + deep], [right, right + deep], 0.02).at, 3, 2, Z)
        self.sheet(Slope([ridge, ridge + deep], [left, left + deep], 0.02).at, 3, 2, Z, source=lambda s, t: self.wing_r.at(0.1 + 0.2 * s, 0.3 + 0.3 * t))

    def chimney_far(self):
        self.chimney_rows()
        self.group = 'baca'
        rows = [np.asarray(self.rows[k]) for k in (0, 4, 6, 8, 11)]
        for i, j, n in ((0, 1, -Y), (1, 2, X), (2, 3, Y), (3, 0, -X)):
            at = lambda s, t: (lambda r: r[i] + (r[j] - r[i]) * s)(rows[round(t * 4)])
            self.sheet(at, 1, 4, n, 'stone', None if i < 2 else (lambda s, t: (lambda r: r[0] + (r[1] - r[0]) * s)(rows[min(round(t * 4), 2)])))
        self.ring((935, 50, 70), (1020, 37, 59), (1077, 54, 72), 1.1, 2, 'stone')
        self.ring((945, 21, 40), (1019, 7, 34), (1069, 26, 46), 1.12, 2, 'stone')

    def steps_far(self):
        self.group = 'basamak'
        for y, u0, u1, v0, v1 in ((-0.6, 596, 760, 744, 780), (-1.1, 562, 732, 782, 815), (-1.6, 530, 722, 816, 848)):
            self.slab([on(u0, v0 - 1, 1, y), on(u1, v0 + 1, 1, y), on(u1 - 4, v1 + 1, 1, y), on(u0, v1 - 6, 1, y)], Y * 1.0, 'stone', soft=0.3)
        self.slab([on(915, 757, 1, -0.42), on(941, 754, 1, -0.42), on(944, 834, 1, -0.42), on(904, 828, 1, -0.42)], Y * 0.95, 'stone', soft=0.3)

    def shed_far(self):
        straw, low = self.thatch()
        self.group = 'saz'
        self.sheet(lambda s, t: straw.at(s, t * 1.04) + Z * 0.05, 7, 4, Z, 'straw')
        self.sheet(low, 1, 1, -Z, 'dark')
        rim = [(0, 0), (0, .5), (0, 1.04), (.33, 1.04), (.66, 1.04), (1, 1.04), (1, .5), (1, 0)]
        self.loft([[straw.at(s, t) + Z * 0.05 for s, t in rim], [low(s, t) for s, t in rim]], 'straw', caps=False)
        self.group = 'sundurma'
        for u, v, x in ((1142, 792, self.POST_X), (1272, 745, self.POST_X)):
            p = on(u, v, 0, x) + Y * 0.13
            self.beam([p[0], p[1], 0], [p[0], p[1], 2.2], 0.29, 0.29, segs=1, up=Y)
        self.beam([2.33, 0.35, 0.1], [2.33, 0.35, 3.1], 0.26, 0.26, segs=1, up=Y)
        self.beam([2.2, 0.2, 2.12], [3.4, 0.9, 2.05], 0.16, 0.2, segs=1)
        face = [on(u, v, 0, self.POST_X - 0.16) for u, v in ((1085, 628), (1190, 650), (1200, 765), (1085, 795))]
        self.slab(face, -X * 0.95, 'log')
        c = on(1209, 752, 0, 2.95)
        cask = self.lathe([c[0], c[1], 0], [(0.36, c[2]), (0.45, c[2] + 0.45), (0.37, c[2] + 0.92)], 7, 'wood')
        cask.uv = self.folded(cask, c)

    def plants_far(self):
        place = {name: self.bed(name) for name in BEDS}
        for name, y in place.items():
            self.leaves(name, lambda u, v, y=y: on(u, v, 1, y), 0.28, -Y, 0.6)
        self.leaves('boxTop', lambda u, v: on(u, v, 1, JETTY - 0.42), 0.1, -Y)
        self.leaves('boxLow', lambda u, v: on(u, v, 1, -0.79), 0.1, -Y)
        ivy = {'ivy': self.t['ivy'][::LEAF_SHARE]}
        self.t = {**self.t, **ivy}
        self.leaves('ivy', self.corner_wall, 0.17, unit([0.4, -1, 0]), cling=True)
