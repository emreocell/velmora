"""İskelet: eski 32 kemik yerinde durur; eklemlerin yarım dönüşlü yardımcıları, ayrı parmaklar, kulaklar ve asılı parçalar eklenir."""
import os, sys
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kahraman'))      # sona: aynı adlı eski betik çalışmasın
import numpy as np
import iskelet as eski
from ag import smooth, unit
from iskelet import FING_DIR, PALM_N, WIDE, GRIP

BONES, PARENT, REST = list(eski.BONES), list(eski.PARENT), [r for r in eski.REST]


def ekle(ad, ust, yer): BONES.append(ad); PARENT.append(BONES.index(ust)); REST.append(np.asarray(yer, float))


W0 = eski.J('wrist_r')
def el(l, z, h): return W0 + FING_DIR * l + WIDE * z + PALM_N * h


# Parmaklar: (ad, kök yanı, kök uzaklığı, boğum boyları, yarıçap, açılma)
PARMAK = (('isaret', -.0250, .090, (.0365, .0230, .0185), .0076, -.055), ('orta', -.0082, .0945, (.0400, .0260, .0200), .0079, -.015), ('yuzuk', .0086, .0915, (.0365, .0240, .0190), .0075, .030), ('serce', .0240, .0840, (.0290, .0190, .0165), .0066, .095))
KIVRIM = (.10, .26, .40)          # dinlenen parmağın boğum boğum avuca eğimi


def parmak(z, l0, boy, yay):
    p = [el(l0, z, .0015)]
    for b, k in zip(boy, KIVRIM): p.append(p[-1] + unit(FING_DIR + WIDE * yay + PALM_N * k) * b)
    return p


EKLEM = {n: parmak(z, l, L, s) for n, z, l, L, _, s in PARMAK}
BAS = [el(.022, -.0165, .003), el(.052, -.0385, .0125), el(.0800, -.0485, .0190), el(.1020, -.0520, .0230)]
AYNA = np.array([-1., 1, 1])

for s, m in (('_r', np.ones(3)), ('_l', AYNA)):
    J = lambda b: eski.J(b + s)
    for ust, alt in (('clav', 'arm'), ('arm', 'fore'), ('hips', 'leg'), ('leg', 'shin')):
        for k in 'ab': ekle(f'{alt}_{k}{s}', ust if ust == 'hips' else ust + s, J(alt))
    ekle('wrist_a' + s, 'fore' + s, J('wrist')); ekle('foot_a' + s, 'shin' + s, J('foot'))
    for n in EKLEM:
        for i in range(3): ekle(f'{n}{i + 1}{s}', f'{n}{i}{s}' if i else 'wrist' + s, EKLEM[n][i] * m)
    ekle('bas2' + s, 'thumb' + s, BAS[2] * m)
    ekle('kulak' + s, 'head', np.array([.080, 1.462, .030]) * m)
ekle('baslik', 'chest', (0, 1.335, .085)); ekle('tomar', 'hips', (-.112, .985, -.062)); ekle('kemer', 'hips', (-.082, .985, -.105)); ekle('canta', 'hips', (.112, .985, -.072))
REST = np.array(REST); IX = {b: i for i, b in enumerate(BONES)}
def J(b): return REST[IX[b]]


def oran(p, a, b):
    a, b = J(a), J(b); return ((p - a) @ (b - a)) / ((b - a) @ (b - a))


def gecis(t, ad, ust, alt, s):
    """t 0..1: üst kemikten alt kemiğe üç eşit basamak; her basamak dönüşün üçte biridir."""
    q = np.clip(t, 0, 1) * 3; h = lambda k: np.clip(1 - np.abs(q - k), 0, 1)
    return {ust: h(0), f'{ad}_a{s}': h(1), f'{ad}_b{s}': h(2), alt + s: h(3)}


def carp(W, k): return {b: w * k for b, w in W.items()}
def topla(*Ws):
    out = {}
    for W in Ws:
        for b, w in W.items(): out[b] = out.get(b, 0) + w
    return out


def yan(p, W_r):
    """Sağ taraf için yazılan ağırlığı noktaların bulunduğu yana dağıtır."""
    out = {}; r = p[:, 0] >= 0; q = p * np.where(r, 1, -1)[:, None]
    for b, w in W_r(q).items():
        if b.endswith('_r'): out[b] = out.get(b, 0) + w * r; out[b[:-2] + '_l'] = out.get(b[:-2] + '_l', 0) + w * ~r
        else: out[b] = out.get(b, 0) + w
    return out


OMUZ, DIRSEK, BILEK = .055, .052, .030      # geçişin eklemden iki yana boyu, m
KALCA, DIZ, AYAK = .075, .075, .035


def govde_w(p):
    y = p[:, 1]; a, b, c = smooth(.95, 1.07, y), smooth(1.07, 1.20, y), smooth(1.315, 1.375, y)
    return {'hips': 1 - a, 'spine': a * (1 - b), 'chest': a * b * (1 - c * .7), 'neck': a * b * c * .7}


def kol_w(p, omuz=True):
    """Köprücükten bileğe. Omuzda geçiş kolun doğrultusundadır."""
    a, f, w = J('arm_r'), J('fore_r'), J('wrist_r'); L1, L2 = np.linalg.norm(f - a), np.linalg.norm(w - f)
    d1, d2 = (p - a) @ unit(f - a), (p - f) @ unit((f - a) / L1 + (w - f) / L2)
    d3 = (p - w) @ unit(w - f)
    tw = np.clip((d3 + BILEK) / (2 * BILEK), 0, 1); el_ = {'wrist_r': np.clip(tw * 2 - 1, 0, 1), 'wrist_a_r': 1 - np.abs(tw * 2 - 1), 'fore_r': np.clip(1 - tw * 2, 0, 1)}
    td = np.clip((d2 + DIRSEK) / (2 * DIRSEK), 0, 1); k = gecis(td, 'fore', 'arm_r', 'fore', '_r'); alt = k.pop('fore_r'); k = topla(k, carp(el_, alt))
    if not omuz: return k
    to = np.clip((d1 + OMUZ) / (2 * OMUZ), 0, 1); u = gecis(to, 'arm', 'clav_r', 'arm', '_r'); alt = u.pop('arm_r')
    return topla(u, carp(k, alt))


def bacak_w(p):
    y = p[:, 1]; h, d, f = J('leg_r'), J('shin_r'), J('foot_r')
    ta = np.clip((f[1] + .045 + AYAK - y) / (2 * AYAK), 0, 1); burun = smooth(.070, .125, -(p[:, 2]) + .2 * (p[:, 0] - .15)) * np.clip(ta * 2 - 1, 0, 1)
    ayak = {'shin_r': np.clip(1 - ta * 2, 0, 1), 'foot_a_r': 1 - np.abs(ta * 2 - 1), 'foot_r': np.clip(ta * 2 - 1, 0, 1) - burun, 'toe_r': burun}
    k = gecis((d[1] + DIZ - y) / (2 * DIZ), 'shin', 'leg_r', 'shin', '_r'); alt = k.pop('shin_r'); k = topla(k, carp(ayak, alt))
    egik = y + .35 * np.maximum(0, .072 - p[:, 0])    # kasıkta geçiş içe doğru aşağı iner
    u = gecis((h[1] + KALCA - egik) / (2 * KALCA), 'leg', 'hips', 'leg', '_r'); alt = u.pop('leg_r')
    return topla(u, carp(k, alt))


def ust_w(p):
    """Gömlek ve ceket gövdesi: omuz başına yaklaştıkça köprücük ve kol yardımcıları."""
    def f(q):
        x, y = q[:, 0], q[:, 1]; k = smooth(.050, .125, x) * smooth(1.13, 1.25, y) * .72; a = smooth(.105, .15, x) * smooth(1.17, 1.25, y) * .5; a = a * (q[:, 2] < .045) + a * .4 * (q[:, 2] >= .045)
        return topla(carp(govde_w(q), (1 - k) * (1 - a)), {'clav_r': k * (1 - a), 'arm_a_r': a})
    return yan(p, f)


def pack(W, n):
    d = np.zeros((n, len(BONES)))
    for b, w in W.items(): d[:, IX[b]] += w
    j = np.argsort(-d, axis=1, kind='stable')[:, :4]; w = np.take_along_axis(d, j, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    q = np.floor(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); j[q == 0] = 0
    return j, q
