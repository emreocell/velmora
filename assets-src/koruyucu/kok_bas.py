"""Kök Ana'nın başı: gözleri kapalı, huzurlu oyma kadın yüzü; saç yerine kökler, taç yerine dallar."""
from yapi import *
from kok_atlas import *

CROWN_SEED = 14
_c, _s = np.cos(FACE_PITCH), np.sin(FACE_PITCH)
out = lambda p: np.asarray(FACE_AT) + np.stack([p[..., 0], p[..., 1] * _c + p[..., 2] * -_s, p[..., 1] * _s + p[..., 2] * _c], -1)


def field(p):
    x = np.abs(p[:, 0]); y, z = p[:, 1], p[:, 2]; q = np.stack([x, y, z], 1); smin = ag.smin; cap = lambda a, b, ra, rb: ag.seg_dist(q, a, b, ra, rb); ell = lambda c, r: (np.linalg.norm((q - c) / r, axis=1) - 1) * min(r)
    f = smin(ell((0, .28, .10), (.62, .74, .70)), ell((0, -.12, -.14), (.50, .82, .56)), .12)
    f = smin(f, cap((.38, -.34, -.08), (.09, -.80, -.44), .15, .115), .14)      # çene hattı
    f = smin(f, cap((0, -.80, -.47), (.05, -.80, -.47), .115, .10), .10)        # çene ucu
    f = smin(f, cap((.30, -.16, -.50), (.42, -.10, -.32), .125, .12), .13)      # elmacık
    f = smin(f, cap((.07, .23, -.665), (.44, .20, -.43), .045, .055), .10)      # kaş kemeri
    f = -smin(-f, ell((.245, .075, -.745), (.165, .085, .115)), .07)            # göz çukuru
    f = smin(f, ell((.245, .040, -.575), (.150, .092, .085)), .025)             # kapalı kapak
    f = smin(f, cap((0, .20, -.66), (0, -.17, -.80), .045, .062), .06)          # burun sırtı
    f = smin(f, ell((0, -.215, -.805), (.070, .055, .075)), .04); f = smin(f, ell((.065, -.235, -.745), (.045, .038, .055)), .03)
    f = smin(f, cap((.02, -.445, -.700), (.150, -.475, -.610), .036, .014), .035)   # üst dudak
    f = smin(f, cap((0, -.525, -.685), (.110, -.505, -.620), .046, .018), .035)     # alt dudak
    f += .030 * np.exp(-((y + .482 - .05 * x) / .013) ** 2) * smooth(.19, .13, x) * (z < -.4)          # dudak arası
    lash = -.015 - .055 * np.cos((x - .245) / .15 * 1.4); f += .020 * np.exp(-((y - lash) / .013) ** 2) * smooth(.165, .13, np.abs(x - .245)) * (z < -.4)
    return f + .012 * np.sin(q @ [9., 1.5, 4.] + 2 * np.sin(y * 3)) * smooth(-.35, .1, z)


def branch(kit, limb, sprig, p, d, l, r, depth, bone='bas'):
    """Budaklı dal: her boğumda yön değiştirir, ucunda yaprak taşır."""
    R = kit.R; n = 6 if depth > 1 else 4; P = [np.asarray(p, float)]; d = unit(np.asarray(d, float)); D = [d]
    for i in range(n - 1): d = unit(d + kit.rng.normal(size=3) * [.34, .30, .34] + [0, .02, 0]); D.append(d); P.append(P[-1] + d * l / (n - 1))
    limb([(*q, r * (1 - .80 * i / (n - 1)) * (1.12 if i % 2 else .94)) for i, q in enumerate(P)], bone, {3: 14, 2: 8}.get(depth, 5), {3: 7, 2: 5}.get(depth, 4), .10, 2.2, v=(.1, .9), up=(0, .3, 1))
    if depth == 1:
        for q, e in zip(P[2:], D[2:]): sprig(q, e, R(.48, .80), bone, 1)
        return
    for i in range(1, n):
        e = unit(D[i] + np.cross(D[i], kit.rng.normal(size=3)) * .55 + [0, .18 * (1 if i % 2 else -.7), 0]); branch(kit, limb, sprig, P[i], e, l * (.46 if depth == 3 else .52) * R(.8, 1.2), r * (.52 - .04 * i), depth - 1, bone)


def build(kit, limb, card, sprig, vine):
    kit.rng = np.random.default_rng(CROWN_SEED); R = kit.R; rect = uv(FACE, 6)
    carve(kit, field, (-.82, -1.08, -1.02), (.82, 1.12, .92), 0.034, 4600, out, rect, FACE_SPAN, 'bas', 1., FACE_AXIS, chisel=.006, upright=True)
    for s in SIDES:
        for k in range(8):   # saç kökleri: alından ayrılır, yüzü çerçeveleyip omuza iner
            f = k / 7; top = np.array([s * (.08 + .40 * f), 12.40 - .10 * f, -1.72 + .75 * f]); w = R(.115, .17)
            limb([(*top, w * .7), (s * (.42 + .30 * f), 12.42 - .16 * f, -1.72 + .85 * f, w * 1.15), (s * (.72 + .28 * f), 11.75, -1.68 + 1.0 * f, w * 1.2), (s * (.66 + .42 * f + .10 * np.sin(k * 2)), 10.95, -1.66 + 1.05 * f, w * 1.15), (s * (.72 + .62 * f), 10.1, -1.80 + 1.05 * f, w * 1.1), (s * (.66 + .95 * f + .15 * np.sin(k * 3)), 9.1, -2.12 + .95 * f, w), (s * (.80 + 1.1 * f), 8.0 - .8 * (k % 2), -2.48 + .9 * f, .03)], ['bas'] * 4 + ['govde'] * 3, 17, 6, .10, 2.4)
        for k in range(5):   # alında taç gibi yükselen kırık kabuk yaprakları
            f = k / 4; spike(kit, np.array([s * (.05 + .52 * f), 12.28 - .20 * f, -1.98 + .62 * f]), [s * (.10 + .55 * f), 1, -.12 + .5 * f], [s * f, .1, -1], .26, (1.05 - .30 * f) * R(.85, 1.2), uv(SHEET[k % 3]), 'bas', 1.1, bend=-.12)
        for j, (d, l) in enumerate((((1, .30, .30), 5.8), ((.9, .10, .85), 6.0), ((.75, .55, .60), 4.2), ((1, .06, -.02), 5.0), ((.35, .30, 1), 5.2))): branch(kit, limb, sprig, (s * (.30 + .06 * j), 12.25 + .08 * (j % 3), -1.0 + .22 * j), np.array(d) * [s, 1, 1], l * R(.92, 1.08), .36 - .03 * j, 3)
    for k in range(9):   # ense: başın arkasından sırta dökülen kökler
        a = np.pi + (k - 4) * .42; w = R(.15, .22); limb([(.38 * np.sin(a), 12.2, -1.1 - .42 * np.cos(a), w), (.72 * np.sin(a), 11.3, -.75 - .85 * np.cos(a), w * 1.2), (1.05 * np.sin(a), 10.3, -.30 - 1.2 * np.cos(a), w * 1.2), (1.75 * np.sin(a), 9.0, -1.95 * np.cos(a), w), (2.45 * np.sin(a), 7.4, -2.6 * np.cos(a), .04)], ['bas'] * 2 + ['govde'] * 3, 14, 6, .10, 2.2, up=(0, 0, 1))
    for k in range(12): a = k * 2.4; vine((np.sin(a) * R(1.6, 4.6), R(12.0, 12.9), -1.0 + R(-.2, 2.6)), R(.9, 2.2), 'bas')
