"""Dört kıyafetin ortak bedeni ve boyası: ten, kulak, el, saç. Göz, kaş ve ağız dokuda yoktur; onları yüz gölgelendiricisi çizer."""
import bas, sac
from araclar import *
from ara import seyrelt
from kemik import EKLEM, PALM_N, PARMAK, BAS

TEN, GOLGE, PEMBE = np.array([238, 200, 174.]), np.array([196, 142, 122.]), np.array([226, 140, 118.])
SAC = dict(koyu=np.array([106, 82, 64.]), orta=np.array([164, 139, 113.]), acik=np.array([194, 171, 142.]), parilti=np.array([226, 210, 186.])); SERIT = 8


def yap():
    k, h, o = bas.kulak(), bas.el(seyrelt), bas.on_kol(); ten = [bas.bas(), bas.boyun(), k, ayna(k), h, ayna(h), o, ayna(o)]; tutamlar = sac.sac()
    ten[3].golge = k.golge
    for i, m in enumerate(tutamlar[1:]): m.ada = f'sac{i % SERIT}'; m.olcu = (.058, .150)
    return ten, tutamlar


def tirnak(p):
    """Tırnak yüzüne uzaklık payı: 0 ortası, 1 kenarı."""
    d = np.full(len(p), 9.)
    for a, b, r in [(EKLEM[n][2], EKLEM[n][3], q[4]) for n, q in zip(EKLEM, PARMAK)] + [(BAS[2], BAS[3], .0085)]:
        e = unit(b - a); u = -PALM_N if r != .0085 else unit(-PALM_N * .55 + np.array([0, .3, -1.]) * .8); u = unit(u - e * (u @ e)); y = np.cross(e, u); c = a + (b - a) * .74 + u * r * .72; q = p - c; ic = q @ u; d = np.minimum(d, np.sqrt((q @ e / .0062) ** 2 + (q @ y / (r * .62)) ** 2) + 9 * (ic < -.0035))
    return d


def boya(b):
    i = b.sec('bas', 'boyun', 'kulak', 'el', 'onkol'); x, y, z = b.P[i].T; ax = np.abs(x); b.renk[i] = TEN; b.parlak[i] = .20; g = lambda cx, cy, sx, sy: np.exp(-((ax - cx) / sx) ** 2 - ((y - cy) / sy) ** 2) * (z < -.01)
    b.kat(i, GOLGE, .55 * smooth(.95, .35, b.ao[i])); on = b.pid[i] == b.adlar.index('bas'); b.firca(i, .018, 30)
    k = i[on]; m = lambda q: q[on]
    b.kat(k, PEMBE, m(.42 * g(.040, 1.4490, .017, .010) + .34 * g(0, 1.4475, .0085, .010) + .10 * g(0, 1.392, .014, .007)))                                      # yanak, burun, çene
    b.kat(k, GOLGE, m(.30 * g(.034, 1.4925, .021, .0055) + .20 * g(.0135, 1.482, .006, .011)))                                                                  # göz kapağının üstü, burun kökü
    b.kat(k, (178, 112, 96), m(.62 * g(.0052, 1.4405, .0024, .0013) + .22 * g(0, 1.4395, .0060, .0018))); b.kat(k, (255, 232, 214), m(.60 * g(.0006, 1.4488, .0024, .0030) + .20 * g(0, 1.462, .0030, .011) + .16 * g(0, 1.412, .008, .003) + .18 * g(.030, 1.4605, .012, .004)))
    b.kat(k, (206, 134, 116), m(.34 * g(0, 1.4185, .0105, .0026))); r = np.random.default_rng(4)                                                                    # alt dudak, çiller
    for _ in range(26):
        cx, cy = r.uniform(-.052, .052), r.normal(1.4515, .0055); d = np.hypot(b.P[k, 0] - cx, b.P[k, 1] - cy); b.kat(k, (196, 128, 98), smooth(r.uniform(.0008, .0013), .0004, d) * (b.P[k, 2] < 0) * .34 * smooth(.007, .014, abs(cx)))
    b.kat(k, SAC['koyu'], smooth(1.508, 1.545, b.P[k, 1] + .05 * smooth(-.02, .05, b.P[k, 2])) * .8 + smooth(.0, .05, b.P[k, 2]) * smooth(1.42, 1.45, b.P[k, 1]) * .8)
    k = b.sec('boyun'); b.kat(k, GOLGE, .55 * smooth(1.352, 1.392, b.P[k, 1]) + .12); b.kat(k, (150, 100, 88), .35 * smooth(1.385, 1.42, b.P[k, 1]))
    k = b.sec('kulak'); u = b.uv[k, 0] / b.o[k, 0]; ic = np.exp(-((b.uv[k, 0] / b.o[k, 0] - .24) / .13) ** 2); b.kat(k, PEMBE, .30 + .22 * smooth(.09, .12, np.abs(b.P[k, 0]))); b.kat(k, (176, 98, 84), .62 * smooth(.95, .45, b.ao[k]) * ic + .30 * ic * smooth(.105, .070, np.abs(b.P[k, 0])))
    k = b.sec('el'); p = b.P[k]; avuc = smooth(-.1, .5, b.N[k] @ PALM_N); b.kat(k, PEMBE, .10 + .20 * avuc); q = np.min([np.linalg.norm(p - EKLEM[n][j] + PALM_N * .006, axis=1) for n in EKLEM for j in range(3)], 0); b.kat(k, PEMBE, .32 * smooth(.012, .004, q) * (1 - avuc)); uc = np.min([np.linalg.norm(p - EKLEM[n][3], axis=1) for n in EKLEM] + [np.linalg.norm(p - BAS[3], axis=1)], 0); b.kat(k, PEMBE, .30 * smooth(.018, .006, uc))
    t = tirnak(p); b.kat(k, (244, 196, 178), .85 * smooth(1., .86, t)); b.kat(k, (170, 104, 90), .55 * smooth(.18, .05, np.abs(t - 1.02))); b.parlak[k] += .15 * smooth(1, .8, t)
    # saç: tel demetleri, kökte koyu, ortada kırık parlama kuşağı
    k = b.sec('deri'); b.renk[k] = SAC['koyu'] * .55 + SAC['orta'] * .45
    for j in range(SERIT):
        k = b.ada(f'sac{j}'); u, v = (b.uv[k] / b.o[k]).T; ic = u > .80; e = (u / .80 - .5) * 2 * (1 - .55 * v ** 2) + .10 * np.sin(v * 4 + j); q = np.stack([e * 2.2, v * .30], 1); tel = gurultu(q, 3.2, 20 + j); ince = gurultu(q * [1, .5], 11, 40 + j); s = .52 + .20 * tel + .08 * ince + .20 * smooth(.25, .95, v) - .30 * smooth(.30, .0, v); s = np.where(ic, .30, s)[:, None]
        b.renk[k] = np.where(s < .5, SAC['koyu'] + (SAC['orta'] - SAC['koyu']) * np.clip(s * 2, 0, 1), SAC['orta'] + (SAC['acik'] - SAC['orta']) * np.clip(s * 2 - 1, 0, 1)); cz = np.min([np.abs(e - c - .10 * np.sin(v * 3 + c * 5 + j)) + .012 * (v < f) * 9 for c, f in ((-.52, .15), (-.12 + .05 * j % .2, .35), (.38, .22))], 0); b.kat(k, SAC['koyu'], .46 * smooth(.050, .012, cz) * smooth(1, .75, v)); b.kat(k, SAC['koyu'], .55 * smooth(.055, .015, np.minimum(u, np.abs(u - .80))))
        ku = smooth(.16, .03, np.abs(v - .40 - .05 * tel - .03 * np.cos(e * 3))) * smooth(-.25, .55, ince + .5 * tel); b.kat(k, SAC['parilti'], .55 * ku * ~ic); b.kab[k] += (tel * 1.2 + ince) * ~ic; b.parlak[k] = .34
