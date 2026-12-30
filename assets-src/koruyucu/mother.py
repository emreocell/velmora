"""Kök Ana: burularak yayılan kökler, aralarında kitap rafları, oyma yüz, dallı taç ve dört kol.
blender --background --factory-startup --python assets-src/koruyucu/mother.py   Ardından: python assets-src/koruyucu/resim.py kok"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from yapi import *
from kok_atlas import *

ARMS = [(s, j) for j in range(2) for s in SIDES]     # kol0 sol üst, kol1 sağ üst, kol2 sol alt, kol3 sağ alt
UPPER = [(1.1, 9.75, .1, .62), (1.9, 9.55, -.55, .60), (3.0, 8.75, -1.15, .50), (4.2, 8.10, -1.45, .42), (5.42, 8.38, -1.64, .36), (6.4, 8.95, -1.95, .30), (7.05, 9.15, -2.25, .27)]
LOWER = [(1.3, 8.45, -.3, .66), (2.2, 8.0, -1.05, .60), (3.3, 6.9, -1.75, .50), (4.4, 5.95, -2.1, .42), (5.5, 5.55, -2.5, .35), (6.4, 5.25, -3.0, .30), (6.95, 4.85, -3.35, .27)]
arm_path = lambda s, j: [(x * s, y, z, r) for x, y, z, r in (UPPER, LOWER)[j]]
BONES = [('govde', None, (0, 6, 0)), ('bas', 'govde', (0, 10.7, -1))]
for i, (s, j) in enumerate(ARMS): BONES.append((f'kol{i}', 'govde', (1.62 * s, 9.4 - j, 0)))
for i, (s, j) in enumerate(ARMS): k = arm_path(s, j); BONES += [(f'dirsek{i}', f'kol{i}', k[3][:3]), (f'el{i}', f'dirsek{i}', k[6][:3])]
kit = Kit(BONES, 11); R = kit.R
RED, OLD, PLUM = np.array([1.05, 1.0, .92]), np.array([.98, 1.03, .96]), np.array([.90, .87, .98])
around = lambda a, r, y: np.array([r * np.sin(a), y, -r * np.cos(a)])
CORE_R = [(0, 5.3), (1.5, 4.75), (4, 3.55), (6.5, 2.55), (8.4, 2.0), (10, 1.35), (11.4, .75)]
core_r = lambda y: np.interp(y, *zip(*CORE_R))


def limb(keys, bones, rows=16, sides=8, ripple=.10, twist=1.6, v=(0, 1), tint=None, strip=None, up=(0, 1, 0), aux=(0, 0, 0, 0), wave=0., mesh='govde'):
    """Kök ya da dal: lif demetleri gövde boyunca burulur, dokunun damarı boya paralel akar."""
    t = Tube([(*k[:3], k[3], k[3] * (k[4] if len(k) > 4 else 1)) for k in keys], rows, up, bones=bones); q = np.repeat(t.s, sides + 1); g = np.tile(np.linspace(0, 2 * np.pi, sides + 1), rows); P, _, _ = t.at(q, g); c = t._i(q, t.path); ph = R(0, 6)
    P = c + (P - c) * (1 + ripple * (np.sin(2 * g + twist * q + ph) + .6 * np.sin(3 * g - .7 * twist * q + ph * 2)) + wave * np.sin(q * 2.3 + ph))[:, None]; i = np.arange(len(q)).reshape(rows, sides + 1); a, b, d, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    T = np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, e], 1)]); N = normals(P, T)
    if (N * (P - c)).sum() < 0: T = T[:, ::-1]; N = -N
    N[i[:, 0]] = N[i[:, -1]] = unit(N[i[:, 0]] + N[i[:, -1]]); x0, y0, x1, y1 = uv(BARK[kit.rng.integers(4) if strip is None else strip], 4); U = 1 - np.abs(g / np.pi - 1)
    kit.add(P, T, np.stack([x0 + U * (x1 - x0), y0 + (v[0] + (v[1] - v[0]) * q / t.len) * (y1 - y0)], 1), bones if isinstance(bones, str) else t.weight(kit, q), [RED, OLD, PLUM][kit.rng.integers(3)] * R(.86, 1.12) if tint is None else tint, aux, N, mesh=mesh)
    return t


def card(p, along, normal, w, l, cell, bone, sway=.5, bend=.25, tint=1., rows=3, mesh='yaprak'):
    """Yaprak kartı: bükük ince şerit, dipten sallanır."""
    y = unit(along); n = unit(np.asarray(normal, float) - y * np.dot(normal, y)); x = np.cross(y, n); v = np.repeat(np.linspace(0, 1, rows), 2); u = np.tile([0., 1.], rows); x0, y0, x1, y1 = uv(cell, 3)
    P = p + np.outer(v * l, y) + np.outer((u - .5) * w, x) - np.outer(bend * l * v ** 2, n); i = np.arange(rows - 1) * 2; T = np.concatenate([np.stack([i, i + 1, i + 3], 1), np.stack([i, i + 3, i + 2], 1)]); aux = np.zeros((len(P), 4)); aux[:, 1] = sway * v
    kit.add(P, T, np.stack([x0 + u * (x1 - x0), y0 + v * (y1 - y0)], 1), bone, tint, aux, np.tile(unit(n + [0, .9, 0]), (len(P), 1)), mesh=mesh, solid=False)


leafy = lambda: np.array([[1, 1, 1], [1.12, 1.0, .72], [.86, .98, .86]][kit.rng.integers(3)]) * R(.85, 1.15)


def sprig(p, d, size, bone, n=2):
    for k in range(n): card(p, np.asarray(d) + kit.rng.normal(size=3) * .45, kit.rng.normal(size=3) + [0, 1.2, 0], size * R(.8, 1.2), size * R(.8, 1.2), LEAF[kit.rng.integers(4)], bone, .35, tint=leafy())


def vine(p, l, bone, out=(0, 0, -1), w=.55): card(np.asarray(p, float), [R(-.06, .06), -1, R(-.06, .06)], out, w, l, VINE[kit.rng.integers(2)], bone, .55, .05, leafy(), 5)


# gövdenin karanlık içi
C = Tube([(0, y, 0, r, r) for y, r in CORE_R], 10, (0, 0, -1), bones=['govde'] * 7); P, T, UV, q = C.mesh(20, uv(CORE)); kit.add(P, T, UV, 'govde', .8)
# yedi kök demeti; araları raf boşluğudur
BUNDLES, GAP = 7, 2 * np.pi / 7


def flare(a, u, j, out=1.):
    """Kökün u'daki yeri: yukarıda gövdeye yapışık, aşağıda yere yayılıp kıvrılır."""
    y = 10.4 * (1 - min(u / .80, 1)) ** 1.18 + .16; r = core_r(y) + .22 + (4.6 * out * ((u - .62) / .38) ** 1.25 if u > .62 else 0); return around(a + .13 * np.sin(5.2 * u + j * 1.9) + .30 * np.sin(j * 2.7) * max(0, u - .5), r, y + (.55 * abs(np.sin(j + u * 17)) * (u > .80) * (1 - u) * 4))


ROOTS = []
for j in range(BUNDLES * 2):
    a = (j // 2) * GAP + (.12 if j % 2 else -.12) + R(-.02, .02); thick = R(.30, .42); us = np.linspace(.02 + .05 * (j % 2), 1, 12); off = lambda u: .16 * np.sin(u * 9 + j * np.pi)
    part = (.30 if j % 2 else -.30) * (j < 2)   # ön demet göğüste ikiye ayrılır, yarık açıkta kalır
    keys = [(*flare(a + off(u) / (1 + 2 * u) + part * smooth(.42, .22, u), u, j, R(.85, 1.2) if u > .99 else 1), max(.03, thick * (.62 + 1.0 * np.sin(np.pi * min(u * 1.05, 1)) ** .8) * (1 - max(0, u - .7) / .32) ** .7)) for u in us]; ROOTS.append(keys)
    limb(keys, 'govde', 26, 8, .13, 1.1, up=(0, 0, 1))
    for k in range(2):   # yere varan çatallar
        i = 8 + k; p = np.array(keys[i][:3]); d = unit(p * [1, 0, 1]); side = np.cross(d, [0, 1, 0]) * (1 if (j + k) % 2 else -1); l = R(2.2, 4.2); w = keys[i][3] * .66
        limb([(*(p - d * .7 + [0, -.05, 0]), w * .35), (*(p + [0, .02, 0]), w * .9), (*(p + d * l * .3 + side * l * .22 + [0, .28 * w, 0]), w * .85), (*(p * [1, 0, 1] + d * l * .60 + side * l * R(.05, .5) + [0, .16, 0]), w * .55), (*(p * [1, 0, 1] + d * l * .82 + side * l * R(.1, .5) + [0, .05, 0]), w * .3), (*(p * [1, 0, 1] + d * l + side * l * R(.2, .8) + [0, -.02, 0]), .02)], 'govde', 11, 6, .10, v=(.5, 1))
for j in range(24):   # üstlerine dolanan ince kökler
    a = j * 2.39996; front = abs((a + np.pi) % (2 * np.pi) - np.pi) < .35; u0, u1 = .45 if front else R(0, .3), R(.68, .95); dr = R(-.75, .75); w = R(.08, .17); f = np.linspace(0, 1, 8); us = u0 + (u1 - u0) * f
    limb([(*(flare(a + dr * (u - u0) + .14 * np.sin(u * 14 + j), u, j) * [1.09, 1, 1.09] + [0, .12, 0]), w * (1 - .85 * k ** 3)) for u, k in zip(us, f)], 'govde', 15, 5, .08, 2.4, up=(0, 0, 1))
for j in range(BUNDLES):   # rafların üstünü kapatan omuz kökleri: kemerin tepesine iner
    for k in range(3): a = (j + .5) * GAP + (k - 1) * .24; w = R(.17, .26); limb([(*around(a * 1.0 + .10 * np.sin(y * 2 + k), core_r(y) + .30 + .10 * (k == 1), y), w * (1 if y > 7.6 else .75)) for y in (10.5, 9.8, 9.0, 8.2, 7.5, 6.9 - .3 * (k == 1))], 'govde', 11, 6, .10, 2.0, up=(0, 0, 1))


import kok_bas, kok_raf
kok_raf.build(kit, limb, card, sprig, vine, around, core_r, GAP)
# omuzdan eteğe dökülen kabuk örtüsü: demetlerin üstünde, uçları açılan geniş levhalar
for j in range(BUNDLES):
    a = j * GAP
    for k in range(4):
        y = 7.6 - 1.85 * k + R(-.3, .3); da = (.07 if (k + j) % 2 else -.07)
        if j == 0 and k < 1: continue   # göğüs yarığı açıkta kalır
        r = core_r(y) + .58; p = around(a + da, r, y); q2 = around(a + da * 1.5, core_r(max(y - 2, 0)) + .82 + .16 * k, y - 2)
        plate(kit, p, q2 - p, around(a + da, 1, .35), (.80 + .16 * k) * R(.85, 1.2), (2.5 + .25 * k) * R(.85, 1.15), uv(SHEET[kit.rng.integers(3)]), 'govde', [RED, OLD, PLUM][kit.rng.integers(3)] * R(.9, 1.12), 0, .05, .42, .07, -.16)
# göğüs: boyundan iki yana açılan örgü, ortasında ışıyan yarık
for s in SIDES:
    for k in range(4):
        x0, x1 = .10 + .20 * k, .34 + .36 * k; limb([(s * x0, 10.45, -1.35 + .1 * k, .17), (s * (x0 + .24), 9.6, -1.95 + .1 * k, .21), (s * (.38 + .30 * k), 8.4, -2.42 + .22 * k, .22), (s * (.32 + .36 * k), 7.2, -2.78 + .22 * k, .21), (s * (x1 * .8), 5.9, -3.25 + .2 * k, .20), (s * x1 * 1.3, 4.6, -3.8 + .2 * k, .10)], 'govde', 18, 7, .10, 2.0)
SPLIT = np.array([(.06, 9.85, -2.02), (-.16, 9.35, -2.28), (.14, 8.95, -2.46), (-.12, 8.37, -2.66), (.18, 7.95, -2.78), (-.06, 7.30, -2.94), (.14, 6.60, -3.14)])


def seam(path, width):
    n = len(path); d = unit(np.gradient(path, axis=0)); x = unit(np.cross(d, [0, 0, -1.])); w = width * np.sin(np.linspace(.12, np.pi - .05, n)) * (1 + .5 * np.sin(np.arange(n) * 1.9) * np.sin(np.arange(n) * .7)); P = np.concatenate([path - x * w[:, None], path + [0, 0, -.02], path + x * w[:, None]]); i = np.arange(n - 1); T = np.concatenate([np.stack([i + a, i + 1 + a, i + 1 + a + n], 1) for a in (0, n)] + [np.stack([i + a, i + 1 + a + n, i + a + n], 1) for a in (0, n)]); x0, y0, x1, y1 = uv(GLOW); v = np.linspace(0, 1, n)
    kit.add(P, T, np.stack([np.repeat([x0, (x0 + x1) / 2, x1], n), np.tile(y0 + v * (y1 - y0), 3)], 1), 'govde', [.55, .30, .16], np.stack([np.repeat([.42, 1, .42], n)] + [np.zeros(3 * n)] * 3, 1), np.tile([0, .1, -1.], (3 * n, 1)), solid=False)


seam(spline(SPLIT, 26), .13)
for i, s, l in ((1, 1, .6), (2, -1, .8), (3, 1, .9), (4, -1, .7), (5, 1, .6)):
    p = SPLIT[i]; seam(spline(np.array([p, p + [s * l * .35, -.10 * l, -.03], p + [s * l * .6, -.42 * l, .02], p + [s * l * .85, -.55 * l, .12]]) + [0, 0, -.10], 9), .042)
kok_bas.build(kit, limb, card, sprig, vine)


def hand(p, d, palm, size, bone, strip=1):
    """Uzun, boğumlu kök parmaklar; uçları içeri kıvrılan sivri tırnak."""
    d, palm = unit(np.asarray(d, float)), np.asarray(palm, float); palm = unit(palm - d * (palm @ d)); x = np.cross(d, palm); p = np.asarray(p, float)
    limb([(*(p - d * .35 * size), .27 * size), (*(p + d * .25 * size), .33 * size, .72), (*(p + d * .62 * size), .30 * size, .6)], bone, 5, 8, .10, strip=strip, v=(.55, .7), up=palm)
    for k in range(5):
        thumb = k == 4; f = -1.0 if thumb else (k - 1.5) / 1.5; l = size * (1.25 if thumb else 1.75 - .22 * abs(f + .2)); b = p + d * (.10 if thumb else .52) * size + x * f * (.30 if thumb else .24) * size; e = unit(d * (.55 if thumb else 1) + x * f * (.8 if thumb else .30)); r = .105 * size
        at = lambda u, c: b + e * l * u + palm * size * c
        limb([(*at(0, 0), r * 1.15), (*at(.28, -.10), r * .85), (*at(.40, -.10), r * 1.12), (*at(.64, .10), r * .72), (*at(.74, .20), r * .92), (*at(.92, .52), r * .55), (*at(.98, .82), .012)], bone, 11, 6, .05, strip=strip, v=(.68, 1), up=palm)


for i, (s, j) in enumerate(ARMS):
    k = arm_path(s, j); names = [f'kol{i}'] * 3 + [f'dirsek{i}'] * 3 + [f'el{i}']; arm = limb(k, names, 24, 10, .12, 1.5, v=(.05, .6)); d = np.array(k[6][:3]) - np.array(k[5][:3])
    for m in range(3): w = R(.08, .13); limb([(*arm.at(q, m * 2.1 + q * 1.3)[0], w * (1 - .7 * (q / arm.len) ** 3)) for q in np.linspace(.1, arm.len * R(.7, .95), 9)], names[:3] * 3, 14, 5, .06)   # kola sarılan sarmaşık kökü
    hand(k[6][:3], [d[0] * .8, .75, -.25] if j == 0 else [d[0] * .55, -.75, -.45], [-s * .55, .10, -.8] if j == 0 else [-s * .75, -.35, .35], 1.12, f'el{i}')
    for m, q in enumerate((.30, .46, .62)): p, n, t = arm.at(arm.len * q, -np.pi / 2); vine(p, R(1.1, 2.4), names[2 + m * 2] if m < 2 else f'dirsek{i}'); sprig(arm.at(arm.len * q, np.pi / 2)[0], [0, 1, 0], .6, f'dirsek{i}' if m else f'kol{i}')
# yarığın ışığı çevresindeki köklere vurur
fine = spline(SPLIT, 60)
for p in kit.parts:
    if p['mesh'] == 'govde' and p['part'] != 'bas' and p['aux'][:, 0].max() < .9: near = np.sqrt(((p['P'][:, None] - fine[None]) ** 2).sum(2)).min(1); p['aux'][:, 0] = np.maximum(p['aux'][:, 0], .38 * np.exp(-(near / .34) ** 2))


def grown(name, make):
    """Örnek olarak çizilecek parçayı kendi kabında kurar: aynı kabuk, dipte koyu."""
    keep = kit.parts; kit.parts = []; make(); parts, kit.parts = kit.parts, keep; off = np.cumsum([0] + [len(p['P']) for p in parts]); cat = lambda k: np.concatenate([p[k] for p in parts]); P = cat('P'); shade = .55 + .45 * smooth(0, .45, P[:, 1] / P[:, 1].max())
    return name, P, cat('N'), cat('UV'), np.concatenate([p['T'] + o for p, o in zip(parts, off)]), np.hstack([np.clip(cat('tint') * shade[:, None] / 2, 0, 1), np.ones((len(P), 1))])


def wall(seed):
    """Boyu 1 olan kök duvarı parçası: birbirine dolanıp yukarıda çengellenen beş kök."""
    kit.rng = np.random.default_rng(seed)
    for k in range(5):   # yatay salınım duvar boyunca: komşu örnekle iç içe geçer
        a = k * 1.257 + R(-.3, .3); h = R(.62, 1.0); w = R(.20, .33); lean = R(-.9, .9); beat = R(4.5, 7.5)
        limb([(.45 * np.cos(a) + (.42 * np.sin(beat * u + k * 2) + lean * u * u) * (.3 + u), h * (6.7 * u - 1.5 * max(0, u - .72) ** 1.5 * 6) - .5, .40 * np.sin(a) * (1 - .4 * u) + .30 * np.cos(beat * u * .8 + k), w * (1.4 - .8 * u) * (1 - u ** 6) + .012) for u in np.linspace(0, 1, 10)], 'govde', 17, 5, .14, 1.4, up=(0, 0, 1), v=(.1, 1))


def claw(): hand((0, 1.6, 0), (0, 1, .12), (0, 0, -1), 1.9, 'govde', 2); limb([(.1, -.6, .4, .62), (-.12, .5, .15, .5), (0, 1.5, 0, .44)], 'govde', 7, 8, .14, up=(1, 0, 0), v=(.1, .55))


LOOSE = [grown(f'duvar{i}', lambda i=i: wall(40 + i)) for i in range(3)] + [grown('pence', claw)]


def loose(g, root):
    arcs(g, root, uv(SEAL, 4))
    for name, P, N, UV, T, C in LOOSE: g.node(root, name=name, mesh=g.mesh([g.prim(P, N, UV, T, 0, C)], name)); print(name, len(T))


if fast_mode():
    for p in kit.parts: p['ao'] = np.clip(.95 - .25 * (np.abs(np.hypot(p['P'][:, 0], p['P'][:, 2]) - core_r(p['P'][:, 1])) < .35), 0, 1)
else: bake(kit, 1.5)
dump(kit, 'kok', ['bas'])
save(kit, 'root-mother', 60000, ('govde', 'yaprak'), loose)
