"""Son Koruyucu: arduvaz plakalı, oturan ejder. blender --background --factory-startup --python assets-src/koruyucu/dragon.py
Ardından: python assets-src/koruyucu/resim.py ejder"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from yapi import *
from ejder_atlas import *

FINGERS = 4
EYELID = np.array([.96, 13.53, -6.79])
BONES = [('govde', None, (0, 3.5, 5)), ('bas', 'boyun3', (0, 14.5, -4.5)), ('kanat_n', 'gogus', (-2.2, 8.2, -.2)), ('kanat_p', 'gogus', (2.2, 8.2, -.2)), ('kuyruk1', 'govde', (0, 2.9, 9.5)),
         ('gogus', 'govde', (0, 4.0, 2.5)), ('boyun1', 'gogus', (0, 8.2, -3.2)), ('boyun2', 'boyun1', (0, 10.5, -4.2)), ('boyun3', 'boyun2', (0, 12.6, -4.5)), 
         ('kuyruk2', 'kuyruk1', (-4.6, 1.9, 15.6)), ('kuyruk3', 'kuyruk2', (-13.4, 1.3, 14.6)), ('kuyruk4', 'kuyruk3', (-16.2, .9, 6.2))]
WRIST, ELBOW, SHOULDER = np.array([7.6, 17.3, -.4]), np.array([5.6, 11.2, 3.4]), np.array([2.2, 8.2, -.2])
TIPS = np.array([[17., 3.0, 11.5], [14.8, 1.5, 13.8], [11.8, 1.6, 13.0], [8.4, 3.0, 10.6]])
MIDS = np.array([[15.0, 12.6, 5.6], [12.6, 10.8, 7.4], [10.2, 10.0, 7.4], [7.9, 10.6, 6.0]])
for s, n in ((-1, 'n'), (1, 'p')):
    m = np.array([s, 1, 1])
    BONES += [('kapak_' + n, 'bas', EYELID * m)]
    BONES += [('dirsek_' + n, 'kanat_' + n, ELBOW * m), ('bilek_' + n, 'dirsek_' + n, WRIST * m)] + [(f'parmak{i}_{n}', 'bilek_' + n, WRIST * m) for i in range(FINGERS)]
kit = Kit(BONES, 21); R = kit.R
names = {b[0] for b in BONES}
BRONZE, SLATE, ASH, PALE = np.array([1.10, .98, .89]), np.array([.90, .88, .94]), np.array([1.0, .94, .90]), np.array([1.12, 1.06, 1.0])
pick = lambda: [BRONZE, SLATE, ASH, SLATE][kit.rng.integers(4)] * R(.80, 1.14)
any_plate = lambda: uv(PLATES[kit.rng.integers(8)])


def core(t, sides=18, heat=.5, part='', rows_uv=1):
    P, T, UV, q = t.mesh(sides, uv(CORE)); aux = np.zeros((len(P), 4))
    aux[:, 0] = heat(P, q) if callable(heat) else heat; aux[:, 2] = 1   # tür 1: kor
    kit.add(P, T, UV, t.weight(kit, q), .62, aux, part=part)


HOT = [((0, 6.6, -5.6), 3.2, 1.), ((2.3, 5.6, -4.4), 2.0, .9), ((-2.3, 5.6, -4.4), 2.0, .9), ((0, 10.8, -6.0), 2.6, .95), ((4.6, 3.2, 4.4), 2.4, .85), ((-4.6, 3.2, 4.4), 2.4, .85), ((3.9, 3.2, -2.6), 1.7, .8), ((-3.9, 3.2, -2.6), 1.7, .8),
       ((0, 6.8, 6), 2.4, .35), ((-9, 1.4, 16.6), 2.6, .7), ((-16.2, 1., 6), 2.2, .7), ((-13, .7, -2), 2.0, .6), ((3.6, 1.0, -6.0), 1.4, .7), ((-3.6, 1.0, -6.0), 1.4, .7)]
def heat(P):
    P = np.atleast_2d(P); h = np.full(len(P), .08)
    for c, r, k in HOT: h = np.maximum(h, k * np.exp(-((P - c) ** 2).sum(1) / (r * r)))
    return h


VOLUMES = []
def buried(p, skip):
    """Nokta başka bir gövdenin içinde mi (kabaca, eksene uzaklık)."""
    for t in VOLUMES:
        if t is skip: continue
        d = np.linalg.norm(t.path - p, axis=1); i = int(np.argmin(d))
        if d[i] < .80 * min(t.a[i], t.b[i]): return True
    return False


def shingles(t, s0, s1, step, width, length=1.55, out=0., sign=1, skip=None, lift=.16, tint=None, w=None, jitter=.12, thick=.1, arch=.22, bend=0.):
    """Gövdeyi sıra sıra plakayla örter. sign: uçların omurgadaki yönü."""
    rows = max(1, int(round((s1 - s0) / step)))
    for k in range(rows):
        q = s0 + (k + .5) * (s1 - s0) / rows; rad = t.radius(q); wd = width * (.55 + .45 * min(1, rad / 2)) if rad < 2 else width
        m = max(5, int(round(2 * np.pi * rad / wd / .80)))
        for j in range(m):
            ang = 2 * np.pi * (j + .5 * (k % 2) + R(-jitter, jitter)) / m; qq = q + R(-.12, .12) * step
            if skip and skip(ang % (2 * np.pi), qq / t.len): continue
            p, n, tt = t.at(qq, ang)
            if p[1] < .12 or buried(p + n * .15, t): continue
            ln = step * length * R(.88, 1.2); g = float(heat(p)[0]); gap = g > .34   # sıcak yerde plakalar seyrelir, kor görünür
            if gap and R(0, 1) < .16: continue
            plate(kit, p + n * out - tt * sign * ln * .32, tt * sign, n + tt * sign * -.06, 2 * np.pi * rad / m * (.96 if gap else 1.34) * R(.92, 1.1), ln, any_plate(), t.weight(kit, qq) if w is None else w,
                  (pick() if tint is None else tint * R(.86, 1.1)) * (1 + .1 * n[1]), g, lift * R(.7, 1.4), arch, thick, bend)


# gövde: oturan aslan gibi; göğüs dik, sırt kalçaya iner
body = Tube([(0, 2.7, 11.0, 1.7, 1.5), (0, 3.6, 7.6, 2.75, 2.5), (0, 4.4, 3.8, 2.6, 2.5), (0, 5.4, .3, 2.95, 2.9), (0, 7.2, -2.3, 2.85, 2.7), (0, 9.0, -3.7, 2.1, 2.1)], 44, bones=['kuyruk1', 'govde', 'govde', 'gogus', 'gogus', 'boyun1'])
neck = Tube([(0, 7.4, -2.6, 2.5, 2.5), (0, 9.2, -3.9, 2.0, 2.05), (0, 11.2, -4.75, 1.58, 1.7), (0, 13.0, -4.75, 1.32, 1.48), (0, 14.4, -4.3, 1.2, 1.35), (0, 15.3, -4.7, .9, 1.0)], 40, bones=['gogus', 'boyun1', 'boyun2', 'boyun3', 'bas', 'bas'])
tail = Tube([(0, 2.8, 9.2, 2.2, 1.9), (-1.0, 2.4, 13.0, 1.8, 1.6), (-4.6, 1.8, 16.0, 1.5, 1.35), (-9.4, 1.45, 17.0, 1.3, 1.15), (-13.8, 1.15, 14.4, 1.1, .98), (-16.4, .92, 9.2, .92, .82), (-16.6, .72, 3.4, .74, .66), (-14.8, .5, -1.4, .5, .46), (-11.6, .25, -4.6, .12, .1)],
            70, bones=['govde', 'kuyruk1', 'kuyruk2', 'kuyruk2', 'kuyruk3', 'kuyruk3', 'kuyruk4', 'kuyruk4', 'kuyruk4'])
VOLUMES += [body, neck, tail]
legs = []
for s in SIDES:
    arm = Tube([(2.2 * s, 7.4, -1.6, 1.5, 1.7), (3.3 * s, 6.2, -1.9, 1.75, 1.9), (3.95 * s, 4.2, -1.9, 1.45, 1.5), (3.95 * s, 2.5, -2.4, 1.18, 1.25), (3.75 * s, 1.3, -3.6, 1.2, 1.1), (3.65 * s, .95, -5.0, 1.35, .9), (3.6 * s, .75, -6.0, 1.3, .62)], 34, (0, 0, -1), bones=['gogus', 'gogus', 'govde', 'govde', 'govde', 'govde', 'govde'])
    thigh = Tube([(2.6 * s, 4.6, 8.4, 1.5, 1.5), (4.0 * s, 4.4, 6.6, 1.75, 2.2), (4.7 * s, 3.3, 4.2, 1.6, 2.1), (4.75 * s, 2.1, 2.6, 1.2, 1.4), (4.7 * s, 1.5, 2.0, .8, .9)], 26, (0, 1, 0), bones=['govde'] * 5)
    foot = Tube([(4.5 * s, 1.2, 6.2, .9, .9), (4.8 * s, 1.0, 3.6, 1.15, .92), (4.9 * s, .8, 1.4, 1.25, .78), (4.9 * s, .6, .3, 1.15, .55)], 18, bones=['govde'] * 4)
    legs.append((s, arm, thigh, foot)); VOLUMES += [arm, thigh, foot]
hot = lambda P, q: heat(P)
core(body, 22, hot); core(neck, 20, hot); core(tail, 14, hot)
FRONT = -np.pi / 2   # gövde ve boyunda ön yüz: çerçevenin alt yönü
near = lambda a, b, w: abs((a - b + np.pi) % (2 * np.pi) - np.pi) < w
front = lambda a, v: near(a, FRONT, .52)
shingles(body, .6, body.len * .70, 1.3, 1.75, 1.75, sign=-1, skip=lambda a, v: near(a, FRONT, .5) and v < .5, lift=.17)
shingles(body, body.len * .66, body.len - .3, .98, 1.5, 1.9, sign=-1, skip=lambda a, v: near(a, FRONT, .62), lift=.2)
shingles(neck, 1.3, neck.len - 1.0, .78, 1.18, 2.05, sign=-1, skip=lambda a, v: near(a, FRONT, .56), lift=.24, arch=.26)
shingles(tail, 1.4, tail.len - .7, 1.0, 1.35, 1.75, sign=1, lift=.13)
# göğüs ve gırtlak: açık renkli geniş V plakalar, boyna çıktıkça daralır
for t, a, b, st in ((body, .50, .97, .98), (neck, .06, .90, .70)):
    n = int((b - a) * t.len / st)
    for k in range(n):
        q = (a + (b - a) * k / n) * t.len; p, nn, tt = t.at(q, FRONT); rad = t.radius(q)
        for off, wd, up in ((-.46, .66, 0), (.46, .66, .0), (0, .74, .09)):
            pp, nq, tq = t.at(q + (.28 * st if off else 0), FRONT + off); g = float(heat(pp)[0])
            plate(kit, pp + nq * (.02 + up) + tq * .35 * st, -tq, nq, rad * wd * R(.92, 1.08), st * R(2.4, 2.9), uv(SCUTES[kit.rng.integers(2)]), t.weight(kit, q), PALE * R(.88, 1.04) * (1 if not off else .84), g, .09, .30, .1, shape=1 if off else 0)
# sırt dikenleri
for t, a, b, st, h, sg in ((neck, .16, .92, .80, 1.35, -1), (body, .06, .93, 1.15, 1.5, -1), (tail, .05, .95, 1.05, 1.15, 1)):
    n = int((b - a) * t.len / st)
    for k in range(n):
        q = (a + (b - a) * k / n) * t.len; p, nn, tt = t.at(q, np.pi / 2); r = min(1, t.radius(q) / 1.4)
        for off in ((0,) if t is tail else (0, .34, -.34)):
            pp, nq, tq = t.at(q, np.pi / 2 + off)
            spike(kit, pp - nq * .1, tq * sg + nq * (.55 if not off else .36), nq, .72 * r * R(.9, 1.2), h * r * R(.9, 1.25) * (1 if not off else .8), uv(SPIKE), t.weight(kit, q), pick() * 1.05, 0, -.22)


def claw(p, d, up, length, r, w):
    t = Tube([(*p, r, r * 1.1), (*(p + d * length * .4 + up * length * .20), r * .84, r), (*(p + d * length * .78 + up * length * .02), r * .46, r * .6), (*(p + d * length - up * length * .30), .02, .03)], 9, up, power=1.6)
    P, T, UV, q = t.mesh(7, uv(CLAW)); kit.add(P, T, UV, w, 1.05)


def paw(s, x, y, z, spread, size, n=4):
    for i in range(n):
        f = (i - (n - 1) / 2) / ((n - 1) / 2); a = f * spread + s * .05; d = np.array([np.sin(a), 0, -np.cos(a)]); b = np.array([x + f * size * .95, y, z + .32 * abs(f) * size]); r = size * .40
        k = Tube([(*(b - d * size * .5 + [0, .12, 0]), r * 1.0, r), (*(b + d * size * .30 + [0, .20, 0]), r * 1.05, r * 1.12), (*(b + d * size * .85 + [0, -.04, 0]), r * .95, r * .98), (*(b + d * size * 1.18 + [0, -.2, 0]), r * .62, r * .7)], 9, bones=['govde'] * 4)
        P, T, UV, q = k.mesh(8, uv(CORE)); kit.add(P, T, UV, 'govde', .8, (.05, 0, 1, 0))
        for j, v in enumerate((.12, .42, .70)):
            for o in (-.75, 0, .75):
                pp, nn, tt = k.at(v * k.len, np.pi / 2 + o); plate(kit, pp - tt * .2, tt, nn, r * 1.15, size * .62, any_plate(), 'govde', pick() * 1.12, 0, .1, .3, .07)
        claw(b + d * size * 1.02 + [0, -.10, 0], d, np.array([0, 1., 0]), size * .98, r * .56, 'govde')


for s, arm, thigh, foot in legs:
    core(arm, 16, hot); core(thigh, 16, hot); core(foot, 12, hot)
    shingles(arm, .5, arm.len * .40, .80, 1.25, 2.1, lift=.22, thick=.12)
    shingles(arm, arm.len * .36, arm.len * .97, 1.0, 1.5, 1.8, lift=.15)
    shingles(thigh, .6, thigh.len - .3, 1.05, 1.5, 1.9, lift=.18, thick=.12)
    shingles(foot, .5, foot.len - .2, .8, .95, 1.7, lift=.12)
    # omuz: üst üste binen büyük kalkanlar
    for k in range(4):
        for j in range(5):
            a = -1.25 + .62 * j + .2 * (k % 2); q = .15 + .82 * k; p, n, t = arm.at(q, a if s > 0 else np.pi - a)
            if p[0] * s < 1.6: continue
            plate(kit, p + n * .16 - t * .5, t * .9 + n * .16, n, 1.9 * R(.9, 1.1), 2.35 * R(.9, 1.15), any_plate(), kit.chain(['gogus', 'govde'], [min(1, q / 4.5)])[0], pick() * 1.06, float(heat(p)[0]), .16, .26, .15)
    paw(s, 3.6 * s, .72, -6.05, .34, 1.32); paw(s, 4.9 * s, .58, .3, .30, 1.08)

import ejder_bas, ejder_kanat
ejder_bas.build(kit, pick, PALE); ejder_kanat.build(kit, pick, WRIST, ELBOW, SHOULDER, TIPS, MIDS)
if fast_mode():
    for p in kit.parts: p['ao'] = np.ones(len(p['P'])) * .9
else: bake(kit)
dump(kit, 'ejder', ['bas'])
save(kit, 'last-guardian', 90000, ('govde', 'zar'), lambda g, root: arcs(g, root, uv(SEAL, 4)))
