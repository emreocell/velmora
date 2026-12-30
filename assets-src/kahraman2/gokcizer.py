"""Üçüncü kademe, Gökçizer: gece mavisi uzun ceket, çapraz gri göğüs, hilal düğmeler, yıldızlı deri omuzluk, altın takımyıldız işlemesi. Ölçüler k01 resminden."""
from cirak import AYAK_X, AYAK_Z, DI, IL, bilek_ekseni, cizme, cizme_h, cizme_k, cizme_kolu, gomlek, govde_h, kolluk, pantolon, tek, yaka
from dikis import *
from gezgin import KATLI, KONC_YATIK, Y, eldiven, etek_w, kollar, kusak, omuzluk
from yaldiz import *

UCLAR = (('uc1', -.100, -.150, .745, .046, .066), ('uc2', -.158, -.128, .632, .050, .084))


def yuzde(x, y, h=.0125): t = np.arcsin(np.sign(x) * np.clip(abs(x) / np.interp(y, [1.03, 1.12, 1.235, 1.29, 1.33], [.100, .1045, .115, .101, .058]), 0, 1) ** 1.15); return govde_h(np.array([t]), y, h)[0]


def ceket():
    """Önü kapalı gövde; dikişi arkada."""
    th = np.linspace(-np.pi, np.pi, 57); P = np.stack([govde_h(th, 1.340 + (1.026 - 1.340) * v, .0055 + .0045 * smooth(1.10, 1.05, 1.340 - .314 * v)) for v in np.linspace(0, 1, 15)]); r = unit((P - [0, 0, -.012]) * [1, 0, 1]); y = P[..., 1]
    P += r * (.0032 * np.exp(-((y - 1.068) / .028) ** 2) * np.sin(th * 9 + 30 * y) + .0012 * np.sin(th * 4 + y * 40))[..., None]; return yuz(P, 'ceket', ust_w)


def gogus():
    """Çapraz kapanan gri göğüs parçası."""
    P = []; q = np.linspace(0, 1, 19); t = .315 - .915 * q; ust = 1.240 + .090 * smooth(0, .85, q)
    for v in np.linspace(0, 1, 13): P.append(np.stack([govde_h(np.array([a]), y, .0128 + .0030 * smooth(1.10, 1.05, y))[0] for a, y in zip(t, ust + (1.030 - ust) * v)]))
    return kenarli(np.stack(P), .0045, 'gogus', ust_w, disa=(0, 1.15, -.01), kenar='acd')


def dikyaka(genis=1.):
    rows = []
    for v in (0, .3, .65, 1):
        a = .34 + .26 * v; t = np.linspace(a, TAU - a, 37); p = halka(t, 0, .0580 + .0230 * v * genis, -.0460 - .0240 * v * genis, .0710 + .0130 * v * genis, 2.2); f = ((1 + np.cos(t)) / 2) ** 1.6; alt, ust = 1.330 - .034 * f, 1.402 - .012 * f; p[:, 1] = alt + (ust - alt) * v; rows.append(p)
    def W(p): c = smooth(1.41, 1.33, p[:, 1]) * .85 + .15; return {'chest': c, 'neck': 1 - c}
    return kenarli(np.stack(rows), .0045, 'dikyaka', W, disa=(0, 1.36, .012), kenar='acd', ic=.03)


ETEK = [(1.000, .1040, -.1000, .0680), (.968, .1150, -.1080, .0775), (.94, .1240, -.1130, .0830), (.86, .1480, -.1190, .1040), (.75, .1840, -.1240, .1380), (.64, .2160, -.1300, .1680), (.53, .2420, -.1360, .1960), (.42, .2600, -.1420, .2180)]
ETEK_UCU = [(0, .575), (.22, .535), (.42, .470), (.58, .432), (.72, .455), (.88, .520), (1, .560)]


def etekler(uc=ETEK_UCU, on=((.30, .62), (.66, .72)), arka=.16, ust=1.0, alt=.425, bol=1.):
    """Yarım etekler: önde ve arkada yırtmaçlı, yanda sivrilen uç. on: sağ ve sol ön kenarın üstteki ve alttaki açısı."""
    out = []; ys = np.linspace(ust, alt, 11); K = curve([(r[0], r[1:]) for r in ETEK], ys); K = K[0] + (K - K[0]) * bol; hem = lambda u: (ust - np.interp(u, *zip(*uc))) / (ust - alt)
    for s, (t0, t1), ad in ((1, on[0], 'eteksag'), (-1, on[1], 'eteksol')):
        ag = np.stack([halka(np.linspace(t0 + (t1 - t0) * smooth(1, .56, y), np.pi - .012 - arka * smooth(.86, .56, y), 15) * s, y, w, o, a, 2.35) for y, (w, o, a) in zip(ys, K)])
        out.append(Kumas(ad, ag, etek_w, 'etek', 19, 45, etek=hem, kivrim=lambda u, v: (.0085 * np.sin(u * 4.4 * TAU + 1.1) + .0032 * np.sin(u * 7.7 * TAU)) * smooth(.10, .7, v), t=.0045, disa=(0, 1, .02)))
    return out


def icetekler(alt=.690, en=.98, uc=None):
    out = []; ys = np.linspace(.985, alt, 8)
    for s in (1, -1):
        t = np.linspace(0, en, 8); ag = np.stack([halka((-.12 + .18 * smooth(.92, .74, y) + t) * s, y, (.1075 if s > 0 else .1050) + .034 * smooth(.985, .69, y), -.1040 - .013 * smooth(.985, .75, y), .07, 2.3) for y in ys])
        out.append(Kumas('icetek_r' if s > 0 else 'icetek_l', ag, etek_w, 'icetek', 10, 17, etek=uc or (lambda u: .82 + .18 * np.exp(-((u - .30) / .26) ** 2)), kivrim=lambda u, v: .0036 * np.sin(u * 3.4 * TAU + .5) * v, t=.003, disa=(0, 1, .0)))
    return out


def dugmeler():
    out = []
    for y in (1.232, 1.178, 1.124): c = yuzde(.040, y, .0165); n = unit((c - [0, y, .02])); out += hilal(c, n, (-1, .15, 0), .0165, ust_w); out.append(boru([c + n * .001, c + Y(-.016, .001, 0) + n * .001, c + Y(-.024, .001, .001)], [.0022, .0020, .0032], 6, 'metal', ust_w, ada='pim'))
    return out


def aski():
    """Göğüsten omuzluğa giden iki tokalı kayış."""
    p = spline([yuzde(.030, 1.246, .013), yuzde(-.006, 1.266, .016), yuzde(-.044, 1.288, .019), yuzde(-.062, 1.306, .017), Y(-.090, 1.332, -.024)], 17); d = unit((p - [0, 1.2, .03]) * [1, .3, 1]); out = [serit(p, d, .021, .0044, 'aski', ust_w, kabarik=.1)]
    for i in (6, 10): out += toka(p[i] + d[i] * .0050, p[i + 1] - p[i - 1], d[i], .025, .029, .0042, ust_w, sade=True)
    return out


def kolluklar(kayisli=True):
    """Altın ağızlı işlemeli kolluk ve bilek kayışı."""
    out = kolluk('kolluk', .0500, .0370, .30, 1.04, False); d = unit(J('wrist_r') - J('fore_r')); s = unit(np.cross(d, ONE)); o = np.cross(s, d); th = np.linspace(0, TAU, 21); hal = lambda t, r: bilek_ekseni(t) + (np.cos(th) * r)[:, None] * s + (np.sin(th) * r * .97)[:, None] * o
    for t, r, en in ((.315, .0532, .0085), (1.015, .0398, .0075)): p = hal(t, r); out.append(serit(p, unit(p - bilek_ekseni(t)), en, .0030, 'metal', kol_w, ada='agiz', kabarik=.5))
    if kayisli: p = hal(.90, .0400); out.append(serit(p, unit(p - bilek_ekseni(.90)), .015, .0032, 'kayis', kol_w))
    return out


def cizmeler(yildizli=.75):
    """Koncu yıldızla tutturulan çizme; yildizli: yıldızın önden dışa açısı."""
    out = cizme(False, False) + [cizme_kolu(.320, .243, .34, .0125)]; n = unit(IL * np.cos(yildizli) + DI * np.sin(yildizli)); f0, _, w, _ = cizme_k(.275); c = Y(AYAK_X, .272, AYAK_Z) + IL * np.cos(yildizli) * (f0 + .0165) + DI * np.sin(yildizli) * (w + .0165); out += yildiz(c, n, BOY, .034, tek('shin_r'), .62)
    th = np.linspace(0, TAU, 19); p = cizme_h(th, .278, .0135); out.append(serit(p, unit((p - [AYAK_X, .278, AYAK_Z]) * [1, 0, 1]), .010, .0030, 'kayis', tek('shin_r')))
    p = cizme_h(th, .104, .0022); f = (p - [AYAK_X, 0, AYAK_Z]) @ IL; p[:, 1] = .104 - .018 * smooth(-.02, .06, f); p = p + smooth(.0, .06, f)[:, None] * IL * .017; d = unit((p - [AYAK_X, .085, AYAK_Z]) * [1, .8, 1]); out.append(serit(p, d, .023, .0036, 'kayis', bacak_w, ada='kayis2')); i = 4; out += toka(p[i] + d[i] * .0042, unit(p[i + 1] - p[i - 1]), d[i], .024, .025, .0036, bacak_w, sade=True)
    for m in out: m.P[:, 0] -= KONC_YATIK * smooth(.10, .30, m.P[:, 1])
    return out


def sarkac(c=Y(-.086, .992, -.146), boy=.092):
    """Kuşağın düğümünden sarkan zincir ve yıldız."""
    W = tek('kemer'); a = c + [0, -boy, -.012]; return zincir([c, c + [.002, -boy * .5, -.008], a + [0, .030, 0]], .0034, W) + yildiz(a, (-.12, 0, -1), BOY, .040, W, .56) + [boru([a + [0, -.030, -.001], a + [0, -.044, 0], a + [0, -.052, 0]], [.0012, .0022, .0010], 6, 'metal', W, ada='uc')]


def yap(sadelestir=None):
    e = []; k = pantolon(.93, (.318, .040, AYAK_X - KONC_YATIK)); e += [k, ayna(k, 'pantolon_l')]
    for m in [*cizmeler(), *kollar(False), *kolluklar(), eldiven()]: e += [m, ayna(m)]
    g = kirp(gomlek(), lambda c: (c[:, 1] < 1.235) | (np.abs(c[:, 0]) > .085) | (c[:, 2] > .0)); ks, uc = kusak(UCLAR)
    e += [g, yaka(), ceket(), gogus(), dikyaka(), *dugmeler(), *aski(), *ks, *sarkac(), *omuzluk(lambda c, n, y, W: yildiz(c + n * .002, n, y, .046, W, .55))]; return e, [*etekler(), *icetekler(), *uc]


# ---------- boya ----------
LACIVERT, GRI, KIZIL, SIYAH, DERI, CIZ, ELDIVEN = [np.array(c, float) for c in ((38, 39, 68), (90, 85, 88), (112, 50, 52), (62, 51, 49), (76, 54, 44), (47, 44, 57), (50, 45, 49))]
RENKLER = {('ceket', 'dikyaka', 'ceketkol', 'eteksag', 'eteksol'): LACIVERT, ('gomlek', 'yaka', 'icyen', 'icetek_r', 'icetek_l', 'gogus'): GRI, ('kusak', 'kusakuc1', 'kusakuc2'): KIZIL, ('pantolon',): SIYAH, ('aski', 'kolluk', 'kayis', 'omuzalt', 'omuzust'): DERI, ('eldiven',): ELDIVEN, ('cizme', 'taban', 'cizmekol'): CIZ}
YOGUN = {'omuzust': 1.4, 'kolluk': 1.3, 'dikyaka': 1.2}
ETEK_YILDIZLARI = (((.07, .36), (.13, .25), (.09, .165), (.21, .150)), ((.30, .36), (.38, .245), (.50, .165), (.60, .215), (.66, .30), (.58, .39)), ((.78, .36), (.84, .25), (.93, .17)), ((.26, .10), (.36, .125)))     # panel enine pay, uçtan yükseklik [m]


def etek_isle(b, ad, yildizlar=ETEK_YILDIZLARI, yaylar=(((.50, .60), (.47, .44), (.38, .30)), ((.02, .52), (.05, .34), (.025, .20)), ((.97, .52), (.955, .34), (.965, .16))), hilaller=((.76, .060, .015),)):
    k = b.sec(ad); w, h = b.o[k].T; W = w[0]; q = np.stack([b.uv[k, 0], h - b.uv[k, 1]], 1); d, t = b.kenar(k, 'altsagsol'); ol = lambda p: [(a * W, e) for a, e in p]; m = bordur(d, t)
    for p in yildizlar: m = np.maximum(m, takim(q, ol(p)))
    for p in yaylar: m = np.maximum(m, yol_m(q, ol(p), .0011, .4))
    for a, e, r in hilaller: m = np.maximum(m, hilal_m(q, (a * W, e), r, (1, .4)))
    for c in ((.030, .030), (W - .030, .030)): m = np.maximum(m, yildiz_m(q, c, .021))
    r = np.random.default_rng(7)
    for _ in range(46): m = np.maximum(m, yildiz_m(q, (r.uniform(.05, .95) * W, r.uniform(.05, .50)), r.uniform(.0025, .0050), .8, .8))
    m *= smooth(-.004, .012, d); isle(b, k, m); b.cizgi(k, d - .0125, .0007, ALTIN * .8, .8, .6); biye(b, k, d)


def kumas_boya(b, kumaslar, gri, kizil):
    i = b.sec(*kumaslar); b.dokuma(i, 460, .06); b.firca(i, .07, 20); i = b.sec(*gri); b.dokuma(i, 520, .05); b.firca(i, .05, 24, (.4, 1)); i = b.sec(*kizil); b.dokuma(i, 420, .06); b.firca(i, .07, 24, (.3, 1)); i = b.sec('pantolon'); b.dokuma(i, 520, .05); b.firca(i, .06, 22, (.35, 1))


def kusak_boya(b, uclar=('kusakuc1', 'kusakuc2')):
    k = b.ada('kusak'); u, v = (b.uv[k] / b.o[k]).T
    for a, e, f in ((.26, .10, .3), (.42, .13, 1.7), (.57, .11, 3.1), (.72, .12, 4.4), (.50, -.20, 2.2)): x = (v - a - e * np.sin(u * TAU + f)) * b.o[k, 1]; b.renk[k] *= (1 - .42 * np.exp(-np.maximum(x, 0) / .0055) * (x > 0) * smooth(-1, .2, np.sin(u * 2 * TAU + f * 2)) + .10 * np.exp(-((x + .003) / .003) ** 2))[:, None]; b.kab[k] -= 1.6 * np.exp(-(x / .0012) ** 2)
    for ad in uclar:        # uçlarda iki çizgi arasında halkalar
        k = b.sec(ad); u, v = b.uv[k].T; w, h = b.o[k].T; e = h - v; x = ((u / .0190) % 1 - .5) * .0190; renk = np.array([214, 146, 100.]); b.cizgi(k, np.minimum(np.abs(e - .010), np.abs(e - .038)), .0009, renk, .8, .8); r = np.hypot(x, e - .024); b.cizgi(k, np.minimum(np.abs(r - .0068), np.abs(r - .0032)), .0008, renk, .75, .8)


def deri_boya(b, adlar):
    i = b.sec(*adlar); b.parlak[i] = .32; b.deri(i, 240, .06); b.firca(i, .06, 26)


def kolluk_isle(b):
    k = b.sec('kolluk'); u, v = b.uv[k].T; w, h = b.o[k].T; q = np.stack([(((u / w) * 2 + .25) % 1 - .5) * w / 2, h * .5 - v], 1); m = np.maximum(yildiz_m(q, (0, .012), .020), yol_m(q, [(0, .045), (0, -.050)], .0009, .3))
    for s in (1, -1): m = np.maximum(m, np.maximum(yol_m(q, [(0, .046), (.030 * s, .026), (.006 * s, -.008), (.028 * s, -.030), (0, -.050)], .0013, .5), np.maximum(sarmal(q, (.024 * s, .002), .010, 1.1, s, 1.6), sarmal(q, (.012 * s, -.034), .007, 1., -s, .4))))
    isle(b, k, m, ALTIN * .92)


def omuz_isle(b):
    k = b.sec('omuzust'); w, h = b.o[k].T; q = np.stack([(b.uv[k, 0] / w - .5) * .22, (.55 - b.uv[k, 1] / h) * .20], 1); m = np.zeros(len(k))
    for s in (1, -1):
        for p in ([(.018, -.030), (.040, -.052), (.062, -.030), (.080, -.044)], [(.030, .020), (.052, .036), (.070, .014), (.086, .030)], [(.0, -.060), (.024, -.072), (.050, -.066)]): m = np.maximum(m, yol_m(q, np.array(p) * [s, 1], .0013, .5))
        for c, r, f in (((.064, -.012), .012, .5), ((.044, .052), .010, 2.), ((.030, -.044), .008, 4.), ((.084, .006), .008, 1.)): m = np.maximum(m, sarmal(q, (c[0] * s, c[1]), r, 1.15, s, f))
    for c in ((.055, -.060), (-.058, .050), (.075, .048), (-.080, -.030)): m = np.maximum(m, yildiz_m(q, c, .007))
    isle(b, k, m, ALTIN * .92); b.renk[k] *= (1 - .3 * smooth(.055, .030, np.hypot(*q.T)))[:, None]
    k = b.sec('omuzalt'); d, t = b.kenar(k, 'altsagsol'); isle(b, k, bordur(d - KATLI, t, .018, .003, .045) * (d > KATLI), ALTIN * .85)


def baklava(b, merkezler, en, boy, renk=(150, 104, 74)):
    """Dizde baklava biçimli deri yama; kenarı çift dikişli."""
    k = b.sec('pantolon'); p = np.stack([np.abs(b.P[k, 0]), b.P[k, 1]], 1); on = b.N[k, 2] < .15
    for x, y in merkezler:
        d = (np.abs(p[:, 0] - x) / en + np.abs(p[:, 1] - y) / boy - 1) * en * boy / np.hypot(en, boy); d = np.where(on, d, 9); ic = smooth(.001, -.001, d); b.kat(k, DERI * .92, ic * .55); b.kab[k] += 1.6 * ic; b.parlak[k] = np.where(ic > .5, .26, b.parlak[k]); b.cizgi(k, d, .0012, (34, 26, 25), .7, -1.6); b.cizgi(k, d + .0055, .0008, renk, .75, .8); b.cizgi(k, d + .0105, .0006, renk, .5, .5)


def metal_boya(b):
    k = b.sec('metal'); b.renk[k] = ALTIN * (1 + .10 * gurultu(b.P[k], 160, 2) + .06 * gurultu(b.P[k], 420, 3))[:, None] * (.62 + .38 * smooth(.2, .9, b.ao[k]))[:, None]; b.kat(k, (120, 74, 40), smooth(.3, .8, gurultu(b.P[k], 90, 4)) * .35); b.metal[k] = True; b.parlak[k] = .38


def boya(b, sahne):
    ton = lambda r: [r * k for k in (.80, 1, 1.22)]; b.izdusur('k01', sahne, {a: (ton(r), 9) for adlar, r in RENKLER.items() for a in adlar})
    for adlar, r in RENKLER.items(): b.kapla(b.sec(*adlar), r)
    kumas_boya(b, ('ceket', 'dikyaka', 'ceketkol', 'eteksag', 'eteksol'), ('gomlek', 'yaka', 'icyen', 'icetek_r', 'icetek_l', 'gogus'), ('kusak', 'kusakuc1', 'kusakuc2')); deri_boya(b, ('aski', 'kolluk', 'kayis', 'eldiven', 'omuzalt', 'omuzust', 'cizme', 'cizmekol')); kusak_boya(b)
    for ad in ('eteksag', 'eteksol'): etek_isle(b, ad)
    k = b.sec('dikyaka'); d, t = b.kenar(k, 'ustsagsol'); biye(b, k, d - KATLI - .018, .0060); w, h = b.o[k].T; q = np.stack([b.uv[k, 0], h - b.uv[k, 1]], 1); m = np.zeros(len(k))
    for s in (1, -1): W = w[0]; x = lambda e: W / 2 + s * e; m = np.maximum.reduce([m, sarmal(q, (x(W / 2 - .062), .030), .009, 1.2, s, 1.), sarmal(q, (x(.012), .036), .010, 1.1, s, 3.), yol_m(q, [(x(.001), .012), (x(.016), .022), (x(.004), .048)], .0010, .4)])
    isle(b, k, m)
    # ceket: sırtta büyük yıldız ve kesik orta çizgi, yanlarda kavisli dikişler
    k = b.sec('ceket'); x, y, z = b.P[k].T; q = np.stack([np.abs(x), y], 1); arka = z > .0; a = np.maximum.reduce([yildiz_m(q, (0, 1.226), .040, .60), yildiz_m(q, (0, 1.330), .012), ort(x, .0011) * smooth(.1, .2, np.abs(((y - 1.03) / .024) % 1 - .5)) * (np.abs(y - 1.226) > .046), yol_m(q, [(.050, 1.335), (.078, 1.285), (.100, 1.235)], .0014), yol_m(q, [(.098, 1.235), (.084, 1.150), (.062, 1.095), (.056, 1.030)], .0014), yildiz_m(q, (0, 1.120), .007)])
    on = np.maximum(yol_m(q, [(.052, 1.325), (.078, 1.280), (.098, 1.235)], .0010), yol_m(q, [(.088, 1.255), (.076, 1.150), (.070, 1.030)], .0009)); isle(b, k, np.where(arka, a, on * .85))
    k = b.sec('gogus'); d, t = b.kenar(k, 'ustsol'); isle(b, k, smooth(.0024, .0018, np.abs(d - KATLI - .001))); d, t = b.kenar(k, 'sag'); b.dikis(k, d - KATLI - .012, t, (178, 128, 74), .007, .5); b.cizgi(k, d - KATLI - .004, .0008, (150, 106, 66), .8)
    k = b.sec('ceketkol'); w, h = b.o[k].T; W, H = w[0], h[0]; q = np.stack([b.uv[k, 0] - .25 * W, H - b.uv[k, 1]], 1); m = np.maximum(ort(q[:, 1] - .040, .0016), yildiz_m(q, (0, .072), .021))
    for s in (1, -1): m = np.maximum(m, np.maximum(yol_m(q, [(.066 * s, .040), (.030 * s, .078), (.008 * s, .118), (0, .165)], .0016, .5), yildiz_m(q, (.022 * s, .058), .006)))
    isle(b, k, np.maximum(m, yol_m(q, [(0, .165), (.004, .24), (0, .34)], .0008, .3)))
    for ad in ('icetek_r', 'icetek_l'): k = b.sec(ad); d, t = b.kenar(k, 'altsagsol'); isle(b, k, np.maximum(ort(d - .008, .0010), ort(d - .0125, .0006)) * (b.uv[k, 1] > .06)); w, h = b.o[k].T; isle(b, k, yildiz_m(np.stack([b.uv[k, 0], h - b.uv[k, 1]], 1), (.028, .030), .013))
    kolluk_isle(b); omuz_isle(b); baklava(b, ((.098, .525),), .052, .068)
    k = b.sec('aski'); d, _ = b.kenar(k, 'ustalt'); b.cizgi(k, d - .0032, .0008, ALTIN * .8, .8, .8)
    k = b.sec('cizmekol'); d, t = b.kenar(k, 'altsagsol'); isle(b, k, ort(d - KATLI - .004, .0014)); k = b.sec('cizme'); f = (b.P[k] - [AYAK_X, 0, AYAK_Z]) @ IL; yy = b.P[k, 1]; b.cizgi(k, np.where(yy < .085, f - .099, 9), .0012, (26, 24, 36), .8, -1.5); b.cizgi(k, np.where(yy > .11, np.abs((b.P[k] - [AYAK_X, 0, AYAK_Z]) @ DI) + 9 * (f < 0), 9), .0011, (28, 26, 40), .7, -1.5); k = b.sec('taban'); b.renk[k] *= .75; b.firca(k, .08, 60)
    metal_boya(b); b.carp(np.arange(len(b.x)), (.86 + .14 * smooth(.15, .8, b.ao)))
