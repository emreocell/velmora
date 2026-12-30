"""Geyik başı: kurda yakın uzun burun, kısık ak göz, geyik kulağı ve dallanan buz taç."""
from yapi import *
from geyik_atlas import *

out = placed


def field(p):
    x = np.abs(p[:, 0]); q = np.stack([x, p[:, 1], p[:, 2]], 1); cap = lambda a, b, ra, rb: ag.seg_dist(q, a, b, ra, rb); smin = ag.smin; ell = lambda c, r: (np.linalg.norm((q - c) / r, axis=1) - 1) * min(r)
    f = ell((0, .10, .08), (.54, .54, .74))
    f = smin(f, cap((0, .06, -.45), (0, -.06, -1.62), .37, .20), .20)               # üst çene
    f = smin(f, cap((0, -.22, -.25), (0, -.25, -1.56), .27, .135), .09)             # alt çene
    f = smin(f, cap((0, .30, -.25), (0, .035, -1.74), .20, .10), .12)               # düz burun sırtı
    f = smin(f, cap((.045, -.03, -1.72), (.055, -.07, -1.88), .155, .115), .06)     # burun ucu
    f = smin(f, cap((.13, -.14, -1.50), (.24, -.16, -.70), .10, .15), .10)          # dudak eti
    f = smin(f, cap((.20, .315, -.98), (.45, .37, -.38), .05, .11), .08)            # çatık kaş
    f = smin(f, cap((.30, -.05, -.72), (.46, -.12, -.05), .10, .20), .14)           # elmacık
    f = -smin(-f, ell((.46, .17, -.82), (.13, .075, .22)), .05)
    f += .022 * np.exp(-((p[:, 1] + .205 - .05 * np.sin(p[:, 2] * 3)) / .035) ** 2) * smooth(-.55, -.8, p[:, 2])   # ağız
    return f + .045 * np.exp(-((x - .085) / .035) ** 2 - ((p[:, 1] + .03) / .035) ** 2) * smooth(-1.86, -1.94, p[:, 2])


def antler(kit, side, keys, r0, r1, v0, v1, rows=16, sides=8):
    n = len(keys); u = np.linspace(0, 1, n); rad = (r0 + (r1 - r0) * u) * (1 - u ** 7)
    t = Tube([(*(np.array(k) * side), a, a * .82) for k, a in zip(keys, rad)], rows, (0, 1, 0), power=1.7); x0, y0, x1, y1 = uv(ANTLER)
    k = 1 + .06 * np.sin(np.arange(rows) * 2.1); t.a *= k; t.b *= k
    P, T, UV, q = t.mesh(sides, (x0, y0 + v0 * (y1 - y0), x1, y0 + v1 * (y1 - y0))); w = v0 + (v1 - v0) * q / t.len; aux = np.zeros((len(P), 4)); aux[:, 3] = smooth(.25, 1, w) * .9
    kit.add(P, T, UV, 'bas', 1., aux, mesh='buz'); return t


BEAM = [(.34, 10.22, -3.60), (.85, 10.72, -3.28), (1.51, 10.94, -2.78), (2.9, 10.84, -1.65), (4.36, 11.21, -.1), (5.55, 12.15, .75), (6.25, 13.45, .75), (6.15, 14.8, .1)]
# taç dalları: [ana daldaki yer, önce uzandığı yön, sonra döndüğü yön, boy, kök yarıçapı, yan dal]
TINES = [(.07, (.05, .5, -1), (.1, 1, .1), 1.5, .17, 0), (.22, (.45, .5, -.7), (-.15, 1, .1), 2.5, .22, 1), (.36, (.7, .5, -.5), (-.25, 1, .05), 3.2, .23, 1), (.50, (.75, .5, -.35), (-.35, 1, -.1), 3.5, .22, 1), (.64, (1, .30, -.1), (-.1, 1, -.2), 3.0, .19, 1),
         (.44, (.3, -.15, 1), (.5, .75, .5), 2.6, .17, 0), (.60, (.6, -.1, 1), (.4, .9, .3), 2.7, .16, 0), (.78, (1, .25, .4), (.1, 1, .1), 2.2, .14, 0), (.86, (-.7, .5, -.4), (-.2, 1, -.2), 1.7, .11, 0)]


def build(kit, lock, furry):
    R = kit.R; rect = uv(HEAD, 6); x0, y0, x1, y1 = rect
    carve(kit, field, (-.85, -.8, -2.2), (.85, .85, .95), .036, 4200, out, rect, (-2.15, .9), 'bas', 1., -.02, chisel=.007)
    eyes(kit, out, np.array([.325, .175, -.82]), (.115, .080, .180), uv(EYE), (x0 + .60 * (x1 - x0), y0 + .50 * (y1 - y0)), np.array([.92, .9, .98]), cover=(.485, .385), tilt=(-15, -11), tints=(.80, .72))
    for s in SIDES:
        side = np.array([s, 1, 1]); beam = antler(kit, side, BEAM, .37, .11, 0, .95, 44, 10)
        for k in range(6):   # tabanda taş gibi taç yaprakları
            p, n, t = beam.at(.12 + .1 * k, k * 2.1); spike(kit, p, t + n * .5, n, .26, .55, uv(ANTLER), 'bas', .95, bend=-.1, rows=4)
        for j, (q, d, e, l, r, fork) in enumerate(TINES):
            p = np.array([np.interp(q * beam.len, beam.s, beam.path[:, k]) for k in range(3)]) * side; d, e = unit(np.array(d)), unit(np.array(e)); c = [p, p + d * l * .26, p + d * l * .44 + e * l * .22, p + d * l * .46 + e * l * .56, p + d * l * .30 + e * l * .92]
            tine = antler(kit, side, c, r, .012, .22 + .5 * q, 1., 14, 7)
            if fork: g = unit(d * .8 + np.array([.1, .1, .75 if j % 2 else -.5])); antler(kit, side, [c[2], c[2] + g * .20 * l, c[2] + g * .30 * l + e * .16 * l, c[2] + g * .26 * l + e * .38 * l], r * .62, .01, .5, 1., 8, 6)
        # kulak: geriye açık, içi pembe
        v, u = np.meshgrid(np.linspace(0, 1, 8), np.linspace(-1, 1, 7), indexing='ij'); w = .30 * np.sin(np.pi * np.minimum(v * .92 + .10, 1)) ** .8 + .01; ax = unit(np.array([.90, .22, .52])); up = unit(np.array([-.12, 1, -.30])); up = unit(up - ax * (up @ ax)); fw = np.cross(ax, up)
        P = np.array([.50, .30, .16]) + v[..., None] * 1.12 * ax + (u * w)[..., None] * up + (.55 * w * (1 - u ** 2))[..., None] * fw - (.10 * v ** 2)[..., None] * up; i = np.arange(56).reshape(8, 7); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
        T = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); e = uv(EAR); T = T if s > 0 else T[:, ::-1]; kit.add(out(P.reshape(-1, 3) * side), T, np.stack([e[0] + (u.ravel() * .5 + .5) * (e[2] - e[0]), e[1] + v.ravel() * (e[3] - e[1])], 1), 'bas', 1.)
        for r in range(2):   # yanak yelesi: yüzü çerçeveler, başın boyna oturduğu yeri örter
            for k in range(9): f = (k + .5 * r) / 8.5; g = np.pi * (.16 + .84 * f); n = np.array([s * np.sin(g), np.cos(g), -.25]); p = np.array([s * .50 * np.sin(g), .06 + .52 * np.cos(g), -.12 + .38 * r + .16 * np.sin(g * 2)]); lock(out(p), np.array([s * .30 * np.sin(g), -.55 + .25 * np.cos(g), .95]), n, .44 * R(.85, 1.2), (1.05 + .3 * r) * R(.85, 1.2), 'bas', None, None, .16, .45, 0, 6, .25, .75)
        for k in range(6): f = k / 5; lock(out(np.array([.12 + .22 * f, .60 - .05 * f, -.25 + .5 * f]) * side), np.array([s * .25, .25 - .5 * f, 1]), np.array([s * .4, 1, 0.]), .34, .95 * R(.85, 1.2), 'bas', None, None, .14, .3)
    for k in range(5): lock(out(np.array([(k - 2) * .11, -.50, -.35 + .10 * abs(k - 2)])), np.array([(k - 2) * .1, -1, .45]), np.array([0, -.2, -1.]), .32, .9 * R(.85, 1.2), 'bas', None, None, .1)
