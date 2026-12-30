"""Ayaz Geyiği: yeleli göğüs, dize kadar buz zırh, yanlara açılan buz taç, perde gibi kuzey ışığı.
blender --background --factory-startup --python assets-src/koruyucu/stag.py   Ardından: python assets-src/koruyucu/resim.py geyik"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from yapi import *
from geyik_atlas import *

LEGS = [('on', (1.15, 5.7, -1.8), (1.25, 4.2, -1.55), (1.22, 2.45, -1.95), (1.22, .9, -1.85)), ('arka', (1.05, 5.7, 3.4), (1.3, 4.3, 2.7), (1.22, 2.6, 4.25), (1.22, .9, 3.75))]
EYELID = np.array([.36, 10.02, -4.62])
BONES = [('govde', None, (0, 5.8, 1)), ('bas', 'boyun2', (0, 9.55, -3.45)), ('kuyruk1', 'govde', (0, 6.3, 4.6)), ('gogus', 'govde', (0, 5.8, -1)), ('boyun1', 'gogus', (0, 6.7, -2.3)), ('boyun2', 'boyun1', (0, 8.2, -3.1)),
         ('kuyruk2', 'kuyruk1', (0, 5.9, 6.4)), ('kuyruk3', 'kuyruk2', (0, 4.6, 8.0))]
for s, n in ((-1, 'n'), (1, 'p')):
    m = np.array([s, 1, 1]); BONES.append(('kapak_' + n, 'bas', EYELID * m))
    for name, hip, elbow, knee, foot in LEGS: BONES += [(f'{name}_ust_{n}', 'govde', hip * m), (f'{name}_alt_{n}', f'{name}_ust_{n}', elbow * m), (f'{name}_el_{n}', f'{name}_alt_{n}', knee * m)]
kit = Kit(BONES, 5); R = kit.R; F = np.array([0, 0, -1.])
COOL, WARM, SNOW = np.array([.90, .92, 1.06]), np.array([1.05, .99, .98]), np.array([1.10, 1.08, 1.09])
furry = lambda: [COOL, WARM, SNOW, WARM][kit.rng.integers(4)] * R(.80, 1.10)
ice_uv = lambda: uv(ICE[kit.rng.integers(4)])


def lock(root, along, normal, width, length, w, cell=None, tint=None, lift=.12, curl=.25, droop=0., rows=6, sway=.25, soft=.88, side=0., deep=.86):
    """Bir tutam kürk: ucu bölünen, gövdeyi yalayıp kıvrılan şerit. Normali gövdeninkine yatar, kütle tek ışıkta okunur."""
    y = unit(along); n = unit(normal - y * np.dot(normal, y)); x = np.cross(y, n); v = np.linspace(0, 1, rows); u = np.array([-1, -.33, .36, 1.]); h = width / 2 * (.72 + .5 * np.sin(np.pi * np.minimum(v * 1.2, 1)))
    drift = np.sin(root @ [1.1, .8, .9]) + .6 * np.sin(root @ [-.7, 1.7, 1.3] + 2)   # komşu tutamlar birlikte kıvrılır
    wave = curl * length * (.38 * np.sin(v * 4.6 + drift * 1.3) * v + .46 * drift * v ** 1.6) + side * length * v ** 2
    C = root + np.outer(v * length, y) + np.outer(lift * length * np.sin(v * 2.4), n) + np.outer(wave, x) + np.outer(-droop * length * v ** 2, [0, 1., 0])
    P = (C[:, None] + (h[:, None] * u[None])[..., None] * x + (.20 * h[:, None] * (1 - u ** 2)[None])[..., None] * n).reshape(-1, 3); i = np.arange(rows * 4).reshape(rows, 4); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    T = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); N = normals(P, T); flip = (N @ n).mean() < 0
    if flip: T = T[:, ::-1]; N = -N
    x0, y0, x1, y1 = uv(cell or FUR[kit.rng.integers(8)], 3); U, V = np.tile(u * .5 + .5, rows), np.repeat(v, 4)
    if R(0, 1) < .5: U = 1 - U
    aux = np.zeros((len(P), 4)); aux[:, 1] = sway * V ** 1.6
    kit.add(P, T, np.stack([x0 + U * (x1 - x0), y0 + V * (y1 - y0)], 1), w, np.outer(deep + (1.05 - deep) * V ** .8, np.ones(3)) * [.98, 1.05, 1.17] * np.stack([1 - .10 * (1 - V), 1 - .10 * (1 - V), np.ones_like(V)], 1) * (furry() if tint is None else tint), aux, unit(N * (1 - soft) + n * soft), mesh='tuy', solid=False)


def pelt(t, s0, s1, step, width, length, flow, skip=None, **k):
    """Tüpü tutamlarla kaplar. flow(p, n, t) akış yönü."""
    rows = max(1, int(round((s1 - s0) / step)))
    for r in range(rows):
        q = s0 + (r + .5) * (s1 - s0) / rows; m = max(5, int(round(2 * np.pi * t.radius(q) / width / .78)))
        for j in range(m):
            g = 2 * np.pi * (j + .5 * (r % 2) + R(-.2, .2)) / m; p, n, tt = t.at(q + R(-.2, .2) * step, g)
            if skip and skip(p, n): continue
            lock(p - n * .05, flow(p, n, tt), n, width * R(.95, 1.45), length * R(.8, 1.25), t.weight(kit, q), **k)


def shell(t, sides, w=None, tint=.80):
    """Kürkün altındaki gövde: tutamların biraz içinde kalır ki gölgesi onlara düşmesin."""
    a, b = t.a, t.b; t.a, t.b = a * .86, b * .88
    P, T, UV, q = t.mesh(sides, uv(SKIN)); kit.add(P, T, UV, t.weight(kit, q) if w is None else w, tint); t.a, t.b = a, b


body = Tube([(0, 5.9, 4.9, .7, .75), (0, 6.2, 4.0, 1.2, 1.3), (0, 6.2, 2.8, 1.35, 1.5), (0, 6.1, 1.0, 1.2, 1.28), (0, 6.05, -.9, 1.45, 1.65), (0, 6.35, -2.2, 1.45, 1.7), (0, 6.6, -3.0, 1.0, 1.1)], 30, bones=['govde'] * 4 + ['gogus'] * 3)
neck = Tube([(0, 6.3, -2.2, 1.45, 1.55), (0, 7.4, -2.75, 1.20, 1.25), (0, 8.6, -3.05, .84, .90), (0, 9.45, -3.35, .60, .66), (0, 9.85, -3.6, .46, .46)], 22, bones=['gogus', 'boyun1', 'boyun2', 'bas', 'bas'])
shell(body, 18); shell(neck, 16)
TAIL = [(0, 6.5, 4.5), (0, 7.0, 5.7), (0, 6.6, 7.2), (0, 5.2, 8.5), (0, 3.7, 9.4), (0, 2.7, 10.6)]
shell(Tube([(*p, r, r * .7) for p, r in zip(TAIL, (.35, .42, .40, .34, .24, .05))], 14, bones=['kuyruk1', 'kuyruk1', 'kuyruk2', 'kuyruk2', 'kuyruk3', 'kuyruk3']), 7)
# bacaklar: güçlü omuz ve but, belirgin diz, ince bilek
legs = []
for s, n in ((-1, 'n'), (1, 'p')):
    m = np.array([s, 1, 1]); front = Tube([(*((1.0, 6.3, -1.7) * m), .8, 1.15), (*((1.22, 5.2, -1.65) * m), .74, .98), (*((1.25, 4.1, -1.55) * m), .56, .68), (*((1.22, 3.1, -1.8) * m), .40, .46), (*((1.22, 2.45, -1.95) * m), .42, .46), (*((1.22, 1.6, -1.9) * m), .32, .35), (*((1.22, .85, -1.88) * m), .34, .37), (*((1.22, .5, -1.98) * m), .37, .41)],
                                          30, (0, 0, -1), bones=[f'on_ust_{n}'] * 2 + [f'on_alt_{n}'] * 2 + [f'on_el_{n}'] * 4)
    hind = Tube([(*((.85, 6.6, 3.5) * m), .85, 1.2), (*((1.2, 5.6, 3.2) * m), .86, 1.35), (*((1.3, 4.4, 2.85) * m), .66, .98), (*((1.26, 3.4, 3.5) * m), .44, .58), (*((1.22, 2.6, 4.2) * m), .38, .46), (*((1.22, 1.6, 3.95) * m), .31, .35), (*((1.22, .85, 3.75) * m), .33, .36), (*((1.22, .5, 3.62) * m), .36, .40)],
                30, (0, 0, -1), bones=[f'arka_ust_{n}'] * 2 + [f'arka_alt_{n}'] * 3 + [f'arka_el_{n}'] * 3)
    legs += [(s, front, f'on_el_{n}', -1.98), (s, hind, f'arka_el_{n}', 3.62)]; shell(front, 12); shell(hind, 12)
    for t, z in ((front, -1.98), (hind, 3.62)):   # çatal tırnak
        foot = f'on_el_{n}' if z < 0 else f'arka_el_{n}'
        for o in SIDES:
            c = np.array([1.22 * s + o * .19, 0, z]); hf = Tube([(*(c + [-.02 * o, .62, .06]), .20, .32), (*(c + [0, .34, -.03]), .225, .40), (*(c + [0, .10, -.10]), .24, .48), (*(c + [0, .02, -.12]), .23, .47)], 6, (0, 0, -1), power=2.4); P, T, UV, q = hf.mesh(10, uv(HOOF)); kit.add(P, T, UV, foot, 1.)

import geyik_bas, geyik_buz
geyik_bas.build(kit, lock, furry)
ghost = sum(len(p['T']) for p in kit.parts if p['mesh'] == 'govde')
geyik_buz.build(kit, body, legs, ice_uv)

# kürk: sırt ve karın geriye, but aşağı, yele göğüsten dökülür
back = lambda p, n, t: np.array([.25 * n[0], -.50 - .35 * (1 - n[1]), .95])
down = lambda p, n, t: np.array([.10 * n[0], -1, .55])
pelt(body, .3, body.len - .9, .46, .52, 1.75, back, lambda p, n: p[2] < (-1.6 if n[1] > -.35 else -3), lift=.03, curl=.34, rows=6, soft=.93)
for p0, dx in ((-1.0, .4), (.1, .35), (1.2, .4), (2.2, .5)):   # karın saçağı
    for j in range(5): lock(np.array([(j - 2) * dx, 4.95 + .10 * abs(j - 2), p0 + R(-.2, .2)]), np.array([(j - 2) * .1, -1, .8]), np.array([(j - 2) * .5, -.3, -.6]), .60, 1.15 * R(.8, 1.3), 'govde', lift=.05)
for s, t, foot, z in legs: pelt(t, .35, t.len * .53, .40, .42, 1.35, down, lambda p, n, s=s: p[0] * s < .35, lift=.01, curl=.26, rows=5, soft=.93)
for s, t, foot, z in legs:   # bilek püskülü tırnağın üstüne düşer
    for j in range(7): g = 2 * np.pi * j / 7; p, n, tt = t.at(t.len * .94, g); lock(p, np.array([n[0] * .45, -1, n[2] * .45]), n, .30, .50, foot, lift=.05, sway=0, rows=4)
for r in range(12):   # yele: ensede rüzgârla geriye, yanda aşağı-geri, önde dalga dalga göğse
    q = neck.len * (.0 + .92 * r / 11); m = 15 - r // 3
    for j in range(m):
        g = 2 * np.pi * (j + .5 * (r % 2) + R(-.2, .2)) / m; p, n, tt = neck.at(q, g); rear = np.clip(.5 + n[2] * .8, 0, 1); side = abs(n[0]); ln = min((2.2 - .04 * r) * R(.75, 1.25) * (1 + .55 * rear), max(.8, p[1] - 4.75 - 1.15 * side) * R(.9, 1.1))
        lock(p - n * .02, np.array([n[0] * (.36 - .2 * rear), -1.0 + .50 * rear, .02 + 1.15 * rear + .35 * side]), n, R(.46, .84), ln, neck.weight(kit, q), MANE[kit.rng.integers(4)], None, R(.12, .27) + .12 * rear, .52, .04, 8, .5, .80, deep=.70)
for r in range(4):   # göğüs önü: ortada en uzun, yanlara kısalan öbek; uçları öne kabarır
    for j in range(9):
        a = (j - 4 + .5 * (r % 2)) / 4.5; p = np.array([1.30 * np.sin(a * 1.3), 7.6 - .52 * r - .25 * abs(a), -2.45 - (1.12 + .10 * r) * np.cos(a * 1.3)]); lock(p, np.array([a * .10, -1, -.16 + .40 * abs(a)]), np.array([a, .15, -1.]), R(.50, .86), min(2.2 * R(.8, 1.2), (p[1] - 4.35 - 1.5 * abs(a)) * R(.85, 1.1)), 'gogus', MANE[(j + r) % 4], None, R(.14, .28), .58, 0, 8, .5, .78, deep=.70)
# kuyruk: rüzgârda savrulan uzun demet
spine = spline(TAIL, 60)
for j in range(64):
    u = .01 + .74 * (j / 63); i = int(u * 59); p = spine[i] + [R(-.55, .55) * (1 - .4 * u), R(-.45, .45), 0]; d = spine[min(59, i + 8)] - spine[i]; w = kit.chain(['kuyruk1', 'kuyruk2', 'kuyruk3'], [u * 2.9])[0]
    lock(p, unit(d) + [R(-.20, .20), R(-.10, .16), 0], np.array([R(-.9, .9), 1, .4]), R(.6, 1.05), 3.5 * R(.7, 1.25), w, MANE[j % 4], None, .06, .62, .10, 8, .9, deep=.72)
if fast_mode():
    for p in kit.parts: p['ao'] = np.full(len(p['P']), .9)
else: bake(kit, 1.1)
dump(kit, 'geyik', ['bas'])
save(kit, 'frost-stag', 60000, ('govde', 'tuy', 'buz', 'isik'), lambda g, root: (arcs(g, root, uv(SEAL, 4)), geyik_buz.shards(g, root), geyik_buz.crack(g, root), g.node(root, name='golge', extras=dict(count=ghost))))
