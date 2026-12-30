"""Geyiğin buz zırhı, kuzey ışığı şeritleri ve kırılan zeminden çıkan buz parçaları."""
from yapi import *
from geyik_atlas import *


def crystal(kit, p, d, n, w, l, cell, bone, clear=.8, lift=.10):
    """Kalın, ucu kırık buz levha."""
    before = len(kit.parts); plate(kit, np.asarray(p, float), np.asarray(d, float), np.asarray(n, float), w, l, cell, bone, np.array([1., 1.02, 1.06]) * kit.R(.9, 1.08), 0, lift, .42, w * .22, 0)
    for q in kit.parts[before:]: q['aux'][:, 3] = clear


def build(kit, body, legs, ice):
    R = kit.R
    for s, n in ((-1, 'n'), (1, 'p')):
        m = np.array([s, 1, 1])
        for k in range(4):   # omuzda ve butta yukarı-geri açılan levha kümesi
            for j in range(4):
                f, g = k / 3, j / 3; p = np.array([.95 + .42 * np.sin(g * 1.9), 7.55 - 1.55 * g, -1.35 + .55 * f]); crystal(kit, p * m, np.array([.42, .62 - .85 * g, .75 + .25 * f]) * m, np.array([1, .55 - .5 * g, -.15]) * m, 1.12 * R(.75, 1.25), (2.5 - .25 * j) * R(.8, 1.25), ice(), 'gogus')
        for k in range(3):
            for j in range(4):
                f, g = k / 2, j / 3; p = np.array([.80 + .50 * np.sin(g * 1.8), 7.45 - 1.4 * g, 2.75 + .6 * f]); crystal(kit, p * m, np.array([.38, .40 - .85 * g, .85]) * m, np.array([1, .6 - .5 * g, -.1]) * m, .9 * R(.8, 1.2), (1.75 - .15 * j) * R(.8, 1.25), ice(), 'govde')
        for k in range(5): spike(kit, np.array([.35 + .12 * k, 7.75 - .16 * k, -1.2 + .32 * k]) * m, np.array([.35, 1, .35 + .1 * k]) * m, np.array([1, 0, -.2]) * m, .42, 1.25 * R(.8, 1.2), ice(), 'gogus', 1.03, bend=.06)
    for s, t, foot, z in legs:   # dizden bileğe buz tozluk: önde iri kaval levhaları, yanda dışa çıkan kırıklar
        for r in range(5):
            q = t.len * (.90 - .088 * r)
            for j in range(5):
                g = -np.pi / 2 + 2 * np.pi * (j + .5 * (r % 2)) / 5; p, n, tt = t.at(q + R(-.22, .22), g + R(-.2, .2)); front = max(0, -n[2]); out = max(0, n[0] * s) * (r in (1, 3, 4)); crystal(kit, p - n * .02, -tt + n * (-.10 + .42 * out) + np.cross(n, tt) * R(-.22, .22), n, (.40 + .20 * front) * R(.8, 1.3), (.80 + .50 * front * (r < 4) + .55 * out) * R(.75, 1.25), ice(), foot, clear=.7, lift=0.)
    aurora(kit)


# [taçtaki kök, akış noktaları, en, faz]
RIBBONS = [([(1.5, 11.0, -2.7), (2.8, 11.9, -1.0), (4.0, 10.6, 1.4), (5.6, 11.3, 4.2), (6.0, 9.4, 7.0), (7.8, 9.9, 9.6), (7.6, 8.4, 12.0)], 1.9, 0.), ([(3.4, 11.2, -1.2), (5.2, 12.6, .3), (7.2, 11.6, 2.4), (7.2, 13.1, 5.0), (9.6, 12.0, 7.4), (10.0, 13.0, 10.4)], 2.3, 1.7), ([(5.4, 12.0, .7), (7.4, 14.0, 1.4), (9.2, 12.8, 3.2), (9.6, 14.6, 5.8), (12.0, 13.6, 7.6)], 2.0, 3.1)]
LANES = 8   # uv.x sıkışmasın diye şerit no ile yer 0..1'e katlanır; gölgeleyicideki LANES ile aynı


def aurora(kit):
    """Perde: alt kenarı parlak, yukarı doğru eriyen, boyuna kıvrılan geniş şerit. uv.x tam kısmı şerit no, uv.y alt kenardan üste."""
    for s in SIDES:
        for i, (keys, wide, phase) in enumerate(RIBBONS):
            C = spline(np.array(keys) * [s, 1 + .02 * s * i, 1 - .08 * s], 44); u = np.linspace(0, 1, 44); v = np.linspace(0, 1, 6); t = unit(np.gradient(C, axis=0)); up = np.array([.30 * s, 1, 0]) + np.outer(np.sin(u * 7 + phase + s), [.55, 0, .35]); up = unit(up - t * (up * t).sum(1, keepdims=True)); w = wide * (.25 + np.sin(np.pi * np.minimum(u * 1.15 + .05, 1)) ** .7)
            P = (C[:, None] + (w[:, None] * (v - .3)[None])[..., None] * up[:, None]).reshape(-1, 3); j = np.arange(44 * 6).reshape(44, 6); a, b, c, d = j[:-1, :-1].ravel(), j[:-1, 1:].ravel(), j[1:, 1:].ravel(), j[1:, :-1].ravel();
            kit.add(P, np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]), np.stack([(np.repeat(u * .98 + .01, 6) + i + 3 * (s > 0)) / LANES, np.tile(v, 44)], 1), 'bas', mesh='isik', solid=False)


def shards(g, root):
    """Zeminden fırlayan buz parçaları: kırık, eğik kesilmiş altıgen bloklar."""
    rng = np.random.default_rng(3); x0, y0, x1, y1 = uv(ICE[1])
    for k in range(3):
        n = 6; a = np.sort(rng.uniform(0, 2 * np.pi, n) * .25 + np.linspace(0, 2 * np.pi, n, endpoint=False) * .9); base, mid = np.stack([np.cos(a), np.zeros(n), np.sin(a) * .62], 1) * rng.uniform(.75, 1.1, (n, 1)), 0
        top = base * rng.uniform(.18, .55, (n, 1)) + [rng.uniform(-.25, .25), 0, rng.uniform(-.2, .2)]; top[:, 1] = 1 + top[:, 0] * rng.uniform(-.6, .6) - .35 * (np.arange(n) % 2) * rng.uniform(.3, 1); mid = base * .82 + top * .18; mid[:, 1] = .45 + rng.uniform(-.12, .12, n)
        P, T, U = [], [], []
        for q in range(n):   # her yüz kendi köşeleriyle: kırık kenar keskin, boyası yüz yüz değişir
            r = (q + 1) % n
            for A, B in ((base, mid), (mid, top)):
                i = len(P); P += [A[q], A[r], B[r], B[q]]; T += [(i, i + 2, i + 1), (i, i + 3, i + 2)]; f = (q % 3) / 3; vv = 0 if A is base else .5; U += [(f, vv), (f + .3, vv), (f + .3, vv + .48), (f, vv + .48)]
        i = len(P); P += [top.mean(0), *top]; U += [(.5, .8)] + [(.5 + .3 * np.cos(t), .8 + .18 * np.sin(t)) for t in a]; T += [(i, i + 1 + (q + 1) % n, i + 1 + q) for q in range(n)]
        P, T, U = np.array(P, float), np.array(T), np.array(U); N = normals(P, T, 1e-9)
        soft = normals(P, T); g.node(root, name=f'kirik{k}', mesh=g.mesh([g.prim(P, unit(N * .6 + soft * .4), np.stack([x0 + U[:, 0] * (x1 - x0), y0 + (1 - U[:, 1]) * (y1 - y0)], 1), T, 0)], f'kirik{k}'))


def crack(g, root):
    """Sıçrayışın yerdeki izi: yarıçapı 1 olan yatay kare, boyası atlastan."""
    x0, y0, x1, y1 = uv(CRACK); P = np.array([(-1, 0, -1), (-1, 0, 1), (1, 0, 1), (1, 0, -1.)])
    g.node(root, name='catlak', mesh=g.mesh([g.prim(P, np.tile([0, 1., 0], (4, 1)), np.array([(x0, y0), (x0, y1), (x1, y1), (x1, y0)]), np.array([(0, 1, 2), (0, 2, 3)]), 0)], 'catlak'))
