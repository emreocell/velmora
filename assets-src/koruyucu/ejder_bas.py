"""Ejder başı: örtük yontu (kafatası, kaş kemiği, elmacık, kapalı gaga), göz kapağı, taş yele ve koç boynuzu."""
from yapi import *
from ejder_atlas import *

PIVOT, PITCH = np.array([0, 14.5, -4.5]), np.radians(37)
FWD, UP = np.array([0, -np.sin(PITCH), -np.cos(PITCH)]), np.array([0, np.cos(PITCH), -np.sin(PITCH)])
EYE_AT, EYE_R = np.array([1.02, .62, -2.42]), .40


def out(p):
    """Baş uzayından (x yan, y üst, -z burun) modele."""
    p = np.asarray(p, float); return PIVOT + p[..., :1] * [1, 0, 0] + p[..., 1:2] * UP - p[..., 2:3] * FWD


def turn(v): return out(v) - PIVOT


def field(p):
    x = np.abs(p[:, 0]); q = np.stack([x, p[:, 1], p[:, 2]], 1); cap = lambda a, b, ra, rb: ag.seg_dist(q, a, b, ra, rb); smin = ag.smin
    ell = lambda c, r: (np.linalg.norm((q - c) / r, axis=1) - 1) * min(r)
    f = ell((0, .55, -.5), (1.42, 1.22, 1.9))
    f = smin(f, cap((.16, .42, -1.7), (.08, .02, -4.3), .98, .50), .5)                 # burun
    f = smin(f, cap((0, .02, -4.2), (0, -.34, -5.15), .52, .37), .3)                    # gaga
    f = smin(f, cap((0, -.36, -5.1), (0, -1.12, -5.72), .35, .05), .22)
    f = smin(f, cap((0, 1.30, -1.5), (0, .50, -4.5), .30, .16), .22)                    # burun sırtı
    f = smin(f, cap((.44, .98, -3.35), (1.12, 1.16, -2.2), .17, .25), .20)              # kaş kemiği
    f = smin(f, cap((1.12, 1.16, -2.2), (1.30, .62, -.8), .22, .10), .24)
    f = smin(f, cap((.62, .10, -3.5), (1.36, .02, -1.6), .20, .36), .26)                # elmacık
    f = smin(f, cap((1.36, .02, -1.6), (1.62, -.1, -.3), .36, .30), .3)
    f = smin(f, cap((1.10, -.62, -.2), (.52, -.86, -3.0), .52, .34), .24)               # alt çene
    f = smin(f, cap((.40, -.86, -3.0), (.05, -.84, -4.55), .36, .20), .2)
    f = -ag.smin(-f, ell((1.50, .60, -2.45), (.62, .32, .78)), .12)                     # göz çukuru
    seam = -.52 + .10 * np.sin((p[:, 2] + 1.2) * 1.5) - .30 * smooth(-3.6, -5.0, p[:, 2])   # ağız çizgisi
    f += .17 * np.exp(-((p[:, 1] - seam) / .07) ** 2) * smooth(-1.0, -1.6, p[:, 2]) * smooth(-5.3, -4.8, p[:, 2])
    f += .16 * np.exp(-((x - .33) / .07) ** 2 - ((p[:, 1] - .10 - .5 * (p[:, 2] + 4.45)) / .055) ** 2 - ((p[:, 2] + 4.5) / .24) ** 2)   # burun deliği
    return f


def build(kit, pick, pale):
    R = kit.R; face = pale * [.86, .88, .95]
    x0, y0, x1, y1 = rect = uv(HEAD, 6)
    carve(kit, field, (-2.3, -1.8, -6.1), (2.3, 2.2, 1.7), .085, 5800, out, rect, (-6.0, 1.6), 'bas', 1., .05, box=((-.2, -1.6, -5.8), (2, 2, 1.4)))
    eyes(kit, out, EYE_AT - [.06, .02, 0], np.array([.8, .8, 1.35]) * EYE_R, uv(EYE), (x0 + .60 * (x1 - x0), y0 + .66 * (y1 - y0)), face)   # kısık kehribar yarık, ağır kapak
    shard = lambda p, d, n, w, l, tint=1., bone='bas', lift=.05, sh=None: plate(kit, out(np.array(p, float)), turn(np.array(d, float)), turn(np.array(n, float)), w, l, uv(PLATES[kit.rng.integers(8)]), bone, pick() * tint * 1.08, 0, lift, .30, .08, 0, sh)
    # burun sırtından enseye uzanan kama taşlar
    for k in range(5):
        z = -3.75 + k * .86; y = .62 + (z + 4.5) * .27; y = min(y, 1.62)
        for s, o in ((0, 0), (1, .40), (-1, .40)):
            if s and k < 1: continue
            shard((s * o * (1 + .06 * k), y + (.26 if not s else .10), z + .16 * abs(s)), (s * .10, .14 - .08 * k, 1), (s * .55, 1, -.15), .66 + .17 * k, 2.1 + .36 * k, 1.12, lift=.02)
    for s in SIDES:
        side = np.array([s, 1, 1])
        for k in range(8):   # kaştan geriye kalkan taç
            u = k / 7; p = (s * (.52 + 1.12 * u), 1.26 + .34 * np.sin(u * 2.4), -3.3 + 2.7 * u)
            shard(p, (s * (.24 + .26 * u), .06 - .10 * u, 1), (s * .8, 1, -.1), .66 + .3 * u, 1.6 + 1.6 * u, 1.05, lift=.05)
        for k in range(7):   # elmacık ve çene yelesi
            u = k / 6
            shard((s * (1.18 + .32 * u), .22 - .10 * k, -1.75 + 1.25 * u + .1 * (k % 2)), (s * (.62 + .1 * u), .10 - .30 * u, 1), (s, .25 - .3 * u, -.4), .62, 1.5 + .8 * R(.3, 1), .98, lift=.08)
            shard((s * (1.32 + .22 * u), -.05 - .16 * k, -.75 + .75 * u), (s * (.72), .12 - .42 * u, 1), (s, .1 - .4 * u, -.5), .78, 2.1 + .7 * R(0, 1), .9, lift=.1)
        for k in range(5):   # çene altı sakal dikenleri
            u = k / 4; spike(kit, out(np.array([s * (.30 + .62 * u), -1.02 + .06 * k, -3.55 + 2.7 * u])), turn(np.array([s * .16, -1, .62])), turn(np.array([s * .3, 0, -1.])), .26 + .10 * u, .62 + .55 * u + R(0, .35), uv(SPIKE), 'bas', pick(), 0, .16)
        # koç boynuzu: geriye-dışa kalkar, aşağı kıvrılır, ucu öne ve yukarı döner
        path = np.array([(1.05, 15.35, -4.5), (1.75, 16.75, -3.35), (2.75, 17.75, -2.75), (4.1, 17.85, -2.75), (5.25, 16.9, -3.45), (5.55, 15.5, -4.65), (5.0, 14.35, -5.9), (4.25, 14.05, -7.1), (3.95, 14.5, -8.2), (4.15, 15.3, -8.8)]) * side
        rad = [.98, .96, .90, .82, .72, .60, .47, .34, .18, .02]; horn = Tube([(*p, r, r * .92) for p, r in zip(path, rad)], 73, (0, 0, -1), power=2.5)
        rings = 24; seg = horn.s / horn.len * rings; saw = seg % 1   # her boğum bir sonrakinin üstüne biner
        k = 1 + .17 * (1 - saw) ** 1.3 * smooth(rings, rings - 6, seg) - .05; horn.a *= k; horn.b *= k
        P, T, UV, q = horn.mesh(12, uv(HORN)); kit.add(P, T, UV, 'bas', face * 1.02)
        for j in range(1, 17):   # dış sırtta kırık çıkıntılar
            p, n, t = horn.at((j + .1) / rings * horn.len, -np.pi / 2 if j % 2 else -np.pi / 2 + .5); spike(kit, p - n * .12, t + n * .4, n, .5 * horn.radius(q[0] + j / rings * horn.len) + .1, .75, uv(SPIKE), 'bas', pick(), 0, -.1, rows=4)
