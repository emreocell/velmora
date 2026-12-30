"""Köklerin arasındaki kütüphane: kemerli oyuklar, eğri raflar, kitap sırtları, tomarlar."""
from yapi import *
from kok_atlas import *

PAGE = .25   # köşe türü: yanabilen kâğıt ve kitap


def box(kit, c, x, y, z, w, h, d, faces, tint=1., kind=0.):
    """c ön yüzün alt ortası; z dışarı. faces: (ön, yan, üst) doku dikdörtgeni."""
    c, x, y, z = map(lambda v: np.asarray(v, float), (c, x, y, z)); P, T, U, N = [], [], [], []
    quad = lambda o, a, b, n, r: (T.extend([(len(P), len(P) + 1, len(P) + 2), (len(P), len(P) + 2, len(P) + 3)]), P.extend([o, o + a, o + a + b, o + b]), U.extend([(r[0], r[3]), (r[2], r[3]), (r[2], r[1]), (r[0], r[1])]), N.extend([unit(n * 1.0 + e * .45) for e in (-unit(a) - unit(b), unit(a) - unit(b), unit(a) + unit(b), unit(b) - unit(a))]))
    front, side, top = faces; a = c - x * w / 2; quad(a, x * w, y * h, z, front); quad(a + x * w, -z * d, y * h, x, side); quad(a - z * d, z * d, y * h, -x, side); quad(a + y * h, x * w, -z * d, y, top); quad(a - z * d, x * w, z * d, -y, top)
    P, T = np.array(P), np.array(T); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); T = np.where((f * np.array(N)[T[:, 0]]).sum(1)[:, None] < 0, T[:, ::-1], T); kit.add(P, T, np.array(U), 'govde', tint, (0, 0, kind, 0), np.array(N))


def spine(kit):
    x0, y0, x1, y1 = uv(BOOKS, 0); i, j = kit.rng.integers(SPINES[0]), kit.rng.integers(SPINES[1]); w, h = (x1 - x0) / SPINES[0], (y1 - y0) / SPINES[1]; e = .0012; return (x0 + i * w + e, y0 + j * h + e, x0 + (i + 1) * w - e, y0 + (j + 1) * h - e)


def scroll(kit, limb, p, x, l, r=.11):
    t = Tube([(*(p - x * l / 2), r, r), (*(p + x * l / 2), r, r)], 3, bones=['govde'] * 2); P, T, UV, q = t.mesh(8, uv(PAPER)); kit.add(P, T, UV, 'govde', 1.05, (0, 0, PAGE, 0))


def build(kit, limb, card, sprig, vine, around, core_r, gap):
    R = kit.R; paper, cover, plank = uv(PAPER), uv(COVER), uv(PLANK)
    for j in range(7):
        a = (j + .5) * gap; x = np.array([np.cos(a), 0, np.sin(a)]); levels = [.55, 1.95, 3.30, 4.60, 5.85][: 5 if j % 2 else 4]
        for k, y in enumerate(levels):
            r = core_r(y) + .50 + .10 * (k == 0); z = unit(around(a, 1, .30)); half = max(.40, r * np.sin(gap / 2) - .62); c = around(a, r + .10, y); h = (levels[k + 1] if k + 1 < len(levels) else y + 1.15) - y - .16
            box(kit, c - [0, .10, 0], x, [0, 1, 0], around(a, 1, 0), half * 2 + .5, .11, .7, (plank,) * 3, 1.05)
            if (j + k) % 4 == 2:   # yatık yığın ve tomar
                top = y
                for m in range(3): t = R(.13, .20); turn = unit(x + around(a, 1, 0) * R(-.16, .16)); box(kit, np.array([c[0], top, c[2]]) - x * half * .35, turn, [0, 1, 0], np.cross(turn, [0, 1, 0]) * (1 if np.cross(turn, [0, 1, 0]) @ around(a, 1, 0) > 0 else -1), .72 * R(.85, 1.1), t, .5, (cover, paper, cover), [.8, .7, .75][m] * np.array([1, .9 + .1 * m, .85 + .1 * m]), PAGE); top += t
                for m in range(3): scroll(kit, limb, c + x * half * .55 - around(a, .16, 0) + [0, .11 + .19 * (m == 2), 0] + around(a, .22 * (m % 2), 0), unit(x + around(a, .2, 0) * R(-1, 1)), .62)
                continue
            at = -half
            while at < half - .1:
                w = R(.10, .19); tall = min(h - .08, R(.66, 1.05)) ; lean = R(-.05, .05) + (.22 if R(0, 1) < .10 else 0); up = unit(np.array([0, 1, 0]) + x * lean); right = unit(x - up * (x @ up))
                if R(0, 1) > .07: box(kit, c + x * (at + w / 2) - around(a, R(.02, .16), 0), right, up, around(a, 1, 0), w * .96, tall, .46, (spine(kit), cover, paper), np.array([1, .97, .92]) * R(.62, 1.02), PAGE)
                at += w * (1 + abs(lean))
        # kemer: iki demet arasında kökten çerçeve
        for y0, y1 in ((.1, levels[2] - .1), (levels[2], levels[-1] + 1.35)):
            hw = lambda y: (core_r(y) + .75) * np.sin(gap / 2) - .42; at = lambda s, y: around(a, core_r(y) + .74, y) + x * s * hw(y); m = (y0 + y1) / 2; w = R(.12, .17)
            limb([(*at(-1.05, y0), w * 1.3), (*at(-1, m), w), (*at(-.86, y1 - .45), w), (*(around(a, core_r(y1) + .74, y1)), w * 1.1), (*at(.86, y1 - .45), w), (*at(1, m), w), (*at(1.05, y0), w * 1.3)], 'govde', 20, 6, .10, 2.0, up=around(a, 1, 0))
            for s in SIDES: vine(at(s * .8, y1 - .3) + around(a, .12, 0), R(.8, 1.7), 'govde', around(a, 1, 0), .5); sprig(at(s * .6, y1 - .1) + around(a, .1, 0), around(a, .6, .4), .55, 'govde')
    # eteğin dibindeki yığınlar ve açık kitap
    for a, r in ((-.42, 6.1), (.40, 6.4), (2.2, 6.4), (-1.9, 6.3)):
        y = .02
        for m in range(4): t = R(.2, .3); b = a + R(-.3, .3); xx = np.array([np.cos(b), 0, np.sin(b)]); box(kit, around(a, r, y), xx, [0, 1, 0], around(b, 1, 0), 1.05 * R(.8, 1.1), t * .85, .75, (cover, paper, cover), np.array([[.75, .62, .55], [.55, .66, .72], [.80, .72, .50], [.62, .48, .56]][m]), PAGE); y += t
        for s in SIDES: b = a + .06; xx = np.array([np.cos(b), 0, np.sin(b)]); q = np.array([xx * s, [0, 1, 0], around(b, 1, 0)]); box(kit, around(a, r + .05, y + .02) + xx * s * .33, unit(xx + np.array([0, -.22 * s, 0])), unit(np.array([0, 1, 0]) + xx * .22 * s), around(b, 1, 0), .64, .07, .82, (paper, paper, paper), .92, PAGE)
