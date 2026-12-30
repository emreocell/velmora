"""İkinci kademe, Gezgin: arduvaz mavisi yarık ceket, sol omuzda oymalı ahşap-bronz omuzluk, kızıl kuşak, kısa yırtık pelerin. Ölçüler k04 resminden."""
import bas
from cirak import AYAK_X, AYAK_Z, BEL_W, DI, IL, baslik, bilek_ekseni, cizme, cizme_h, cizme_k, cizme_kolu, gogus_bagi, gomlek, govde_h, kolluk, pantolon, pelerin_ag, tek, yaka
from dikis import *
from kemik import FING_DIR, PALM_N as PALM, WIDE, W0

Y = lambda *a: np.array(a, float)
SOL = lambda ms: [ayna(m) for m in ms]


def ceket():
    """Gövde: önü açık, bele oturan; dik yakası dışa açık."""
    ac = .27; th = np.linspace(ac, TAU - ac, 47); P = []
    for v in np.linspace(0, 1, 15): y = 1.338 + (1.030 - 1.338) * v; g = .0055 + .0040 * smooth(1.10, 1.05, y); P.append(np.stack([govde_h(np.array([a]), y, g)[0] for a in th]))
    P = np.stack(P); r = unit((P - [0, 0, -.012]) * [1, 0, 1]); y = P[..., 1]; P += r * (.0030 * np.exp(-((y - 1.065) / .03) ** 2) * np.sin(th * 9 + 30 * y))[..., None]; out = [kenarli(P, .0045, 'ceket', ust_w, disa=(0, 1.15, -.01), kenar='bcd')]
    rows = []
    for v in (0, .3, .65, 1):
        a = .30 + .20 * v; t = np.linspace(a, TAU - a, 35); p = halka(t, 0, .0570 + .0150 * v, -.0450 - .0190 * v, .0700 + .0110 * v, 2.2); f = ((1 + np.cos(t)) / 2) ** 1.6; alt, ust = 1.332 - .034 * f, 1.396 - .026 * f; p[:, 1] = alt + (ust - alt) * v; rows.append(p)
    def W(p): c = smooth(1.40, 1.33, p[:, 1]) * .85 + .15; return {'chest': c, 'neck': 1 - c}
    out.append(kenarli(np.stack(rows), .0045, 'dikyaka', W, disa=(0, 1.36, .012), kenar='acd', ic=.03)); return out


def kollar(basli=True, ince=0.):
    """basli: omuzda ayrı kapak; ince: örtünün altında kalan omuzun daralması, dışarı taşmasın diye."""
    a, f, w = J('arm_r'), J('fore_r'), J('wrist_r'); d = unit(w - f); yol = spline([a + [-.040, .014, -.002], a + [-.004, .002, 0], a + (f - a) * .5 + [.004, 0, 0], f + [.002, .004, .003], f + d * .036], 19); t = np.linspace(0, 1, 19)
    R = lambda xs, ys: np.interp(t, xs, ys); r = np.stack([R([0, .15, .4, .62, .84, .95, 1], [.046, .0535, .0505, .0520, .0580, .0570, .0515]), R([0, .15, .4, .62, .84, .95, 1], [.052, .0560, .0510, .0520, .0580, .0570, .0515])], 1)
    if not basli: r[:, :] *= 1 - .10 * np.exp(-((t - .13) / .14) ** 2)[:, None]; r[0] = .034, .038; yol = yol - Y(0, .0075, 0) * np.exp(-((t - .10) / .16) ** 2)[:, None]      # omuz başı gövdenin içinde kaybolur
    r = r * (1 - ince * smooth(.50, .22, t))[:, None]
    kiv = lambda q, th: .0046 * np.sin(q * 26 + 2.6 * np.sin(th + .4)) * smooth(.45, .80, q) + .0024 * np.sin(q * 12 + 2 * th) + .0018 * np.sin(6 * th + q * 9) * smooth(.3, .7, q); kiv_ = lambda q, th: kiv(q, th) * smooth(1, .90, q); out = [uzuv(yol, r, 25, 'ceketkol', kol_w, kiv_)]
    d2 = unit(w - f); s = unit(np.cross(d2, ONE)); o = np.cross(s, d2); th = np.linspace(0, TAU, 21); P = [f + d2 * h + (np.cos(th) * k)[:, None] * s + (np.sin(th) * k)[:, None] * o for h, k in ((.016, .036), (.030, .0440), (.038, .0478), (.050, .0482), (.062, .0465), (.066, .0425), (.054, .0385))]; out.append(yuz(np.stack(P), 'icyen', kol_w))
    if not basli: return out
    yol = spline([a + [-.030, .022, 0], a + [.010, .002, 0], a + (f - a) * .30, a + (f - a) * .40], 9); r = np.interp(np.linspace(0, 1, 9), [0, .25, .7, 1], [.0530, .0590, .0605, .0630]); m = uzuv(yol, np.stack([r, r * 1.03], 1), 25, 'kolbasi', kol_w); P = m.P.reshape(9, 25, 3); out.append(kenarli(P, .0040, 'kolbasi', kol_w, disa=None, kenar='b')); return out


ETEK = [(1.000, .1030, -.0990, .0670), (.968, .1140, -.1070, .0765), (.94, .1230, -.1130, .0830), (.86, .1450, -.1170, .1020), (.75, .1800, -.1200, .1330), (.64, .2100, -.1230, .1600), (.53, .2350, -.1260, .1860), (.42, .2520, -.1290, .2060)]


def etek_w(p): y, x = p[:, 1], p[:, 0]; k = smooth(.98, .62, y) * .70; r = smooth(-.05, .05, x); return {'hips': 1 - k, 'leg_r': k * r * .55, 'leg_l': k * (1 - r) * .55, 'leg_b_r': k * r * .45, 'leg_b_l': k * (1 - r) * .45}


def etekler():
    out = []; ys = np.linspace(1.0, .425, 11); K = curve([(r[0], r[1:]) for r in ETEK], ys)
    for s in (1, -1):
        t = np.linspace(.30, np.pi - .035, 15) * s; ag = np.stack([halka(t, y, w, o, a, 2.35) for y, (w, o, a) in zip(ys, K)]); hem = lambda u: (1.0 - (.440 + .098 * np.sin(np.pi * np.clip(u, 0, 1)) ** .8)) / .575
        out.append(Kumas('eteksag' if s > 0 else 'eteksol', ag, etek_w, 'etek', 18, 45, etek=hem, kivrim=lambda u, v: (.0075 * np.sin(u * 4.2 * TAU + 1.1) + .0030 * np.sin(u * 7.7 * TAU)) * smooth(.12, .7, v), t=.0045, disa=(0, 1, .02)))
        t = np.linspace(0, .66, 7); ac = lambda y: -.10 + .16 * smooth(.90, .72, y); ys2 = np.linspace(.985, .69, 7); ag = np.stack([halka((ac(y) + t * (1 - .12 * smooth(.985, .69, y))) * s, y, (.1060 if s > 0 else .1035) + .028 * smooth(.985, .69, y), -.1030 - .012 * smooth(.985, .75, y), .07, 2.3) for y in ys2]); out.append(Kumas('icetek_r' if s > 0 else 'icetek_l', ag, etek_w, 'icetek', 9, 15, etek=lambda u: .80 + .20 * np.exp(-((u - .42) / .28) ** 2), kivrim=lambda u, v: .0030 * np.sin(u * 3 * TAU + .5) * v, t=.003, disa=(0, 1, .0)))
    return out


UCLAR = (('uc1', -.092, -.143, .815, .030, .040), ('uc2', -.124, -.137, .750, .032, .046))     # ad, uç x, uç z, uç y, en üstte, en altta


def kusak(uclar=UCLAR):
    """Bele üç kat dolanan kızıl kuşak, düğümü ve iki ucu."""
    th = np.linspace(0, TAU, 53); rows = []
    for v in np.linspace(0, 1, 13):
        y = 1.061 - .092 * v; g = .0125 + .0065 * np.sin(np.pi * v) ** .6; p = govde_h(th, y, g); r = unit((p - [0, 0, -.012]) * [1, 0, 1]); kat_ = np.sin(v * 3.1 * TAU + .8 * np.sin(th + 2.2) + .5 * np.sin(2 * th)); p += r * (.0030 * kat_ + .0012 * np.sin(v * 7.3 * TAU + 3 * np.sin(th)))[:, None]; p[:, 1] += .006 * np.sin(th - 1.2); rows.append(p)
    P = np.stack(rows); ic = lambda k, e: P[k] - unit((P[k] - [0, 0, -.012]) * [1, 0, 1]) * e; m = yuz(np.concatenate([[ic(0, .012)], P, [ic(-1, .012)]]), 'kusak', BEL_W); c = Y(-.084, 1.016, -.112); out = [m]
    out.append(boru(spline([c + [.012, .024, .004], c + [.004, .010, -.012], c + [-.004, -.008, -.014], c + [-.010, -.024, .000]], 9), [.012, .0165, .019, .0195, .0195, .019, .0185, .016, .012], 12, 'kusak', BEL_W, yassi=.72, ust=(1, 0, 0), ada='dugum')); out.append(boru(spline([c + [.024, -.002, .012], c + [.012, .002, -.008], c + [-.010, .002, -.012], c + [-.026, -.004, .008]], 9), [.010, .013, .0145, .015, .015, .015, .0145, .013, .010], 12, 'kusak', BEL_W, yassi=.6, ada='dugum2'))
    out.append(boru(spline([c + [-.010, .004, -.004], c + [-.026, .018, .002], c + [-.036, -.004, .006], c + [-.028, -.034, .006], c + [-.010, -.016, .000]], 11), .0085, 9, 'kusak', BEL_W, yassi=.45, ada='ilmek')); uc = []
    for ad, x1, z1, y1, e0, e1 in uclar:
        n = 9; t = np.linspace(0, 1, n); orta = np.stack([c[0] - .004 + (x1 - c[0]) * t ** .8, c[1] - .014 + (y1 - c[1]) * t, c[2] - .004 + (z1 - c[2]) * t ** .6], 1); en = e0 + (e1 - e0) * t; yan_ = unit(Y(1, 0, -.35)); ag = np.stack([orta + yan_ * (q * en / 2)[:, None] for q in (1, 0, -1)], 1)
        uc.append(Kumas('kusak' + ad, ag, lambda p: {'hips': np.ones(len(p))}, 'kuyruk', 15, 9, etek=lambda u: 1 - .012 * np.abs(np.sin(u * 19)), kivrim=lambda u, v: .0035 * np.sin(u * 1.5 * TAU + .4 + v * 2) * (1 - .5 * v), t=.0032, disa=(0, .9, 0)))
    return out, uc


def kemerler():
    out = []; p, d = kusak_yolu(.938, .1330, -.1270, .0930, egim=-.030, faz=-.05); out.append(serit(p, d, .023, .0046, 'kemer', BEL_W, kabarik=.1)); out += toka(Y(.028, .9470, -.1335), Y(1, .24, .10), Y(.12, 0, -1), .040, .036, .0050, BEL_W)
    p, d = kusak_yolu(.936, .1335, -.1265, .0930, egim=.034, faz=-.05); out.append(serit(p, d, .021, .0042, 'kemer2', BEL_W, kabarik=.1))
    # göğüsten geçen askılar: omuzluğu tutar
    def yuzde(x, y, h=.0125): t = np.arcsin(np.clip(x / .112, -1, 1)); q = govde_h(np.array([t]), y, h)[0]; return q
    def sirt(x, y): return govde_h(np.array([np.pi - np.arcsin(x / .112)]), y, .0120)[0]
    W = lambda p: ust_w(p); b = yuzde(-.050, 1.268, .024); a = [yuzde(.038, 1.214, .001), yuzde(.026, 1.223, .008), yuzde(-.010, 1.246, .015), b, yuzde(-.078, 1.300, .014), Y(-.092, 1.330, -.020)]; p = spline(a, 19); out.append(serit(p, unit((p - [0, 1.2, .03]) * [1, .3, 1]), .021, .0044, 'aski', W, kabarik=.1)); out += toka(b + [0, 0, -.004], a[2] - a[3], unit(b - [0, 1.24, .02]), .034, .030, .0046, W, sade=True)
    p = spline([b + [.002, -.004, .003], yuzde(-.080, 1.225, .013), yuzde(-.106, 1.170, .010), Y(-.118, 1.130, .000), sirt(-.094, 1.150), sirt(-.050, 1.195), sirt(.012, 1.250), sirt(.062, 1.300)], 17); out.append(serit(p, unit((p - [0, 1.16, .0]) * [1, .1, 1]), .019, .0040, 'aski', W, kabarik=.1, ada='aski2')); return out


def omuzluk(sus=None):
    """Sol omuz: oyma plaka, metal çerçeve, altında deri kat. Sağ için kurulur, aynalanır. sus(nokta, diklik, yukarı, ağırlık): plakanın ortasına konan süs."""
    def W(p): return {'chest': np.full(len(p), .22), 'clav_r': np.full(len(p), .38), 'arm_a_r': np.full(len(p), .40)}
    def kabuk(C, R, th0, th1, uc, f0, n, m, sis=0.):
        f = np.linspace(-f0, f0, m); P = []
        for v in np.linspace(0, 1, n):
            son = th1 - uc * (1 - np.abs(f / f0)) ** 1.3 + uc * .35 * np.sin(np.abs(f / f0) * np.pi); th = th0 + (son - th0) * v; k = 1 + sis * np.sin(np.pi * v) * np.cos(f); P.append(np.stack([C[0] + R[0] * np.cos(th) * np.cos(f * .92) * k, C[1] + R[1] * np.sin(th) * np.cos(f * .55) * k, C[2] + R[2] * np.sin(f) * k], 1))
        return np.stack(P)
    r = np.radians; out = []; alt = kabuk((.108, 1.246, .020), (.103, .092, .092), r(45), r(-30), r(12), r(62), 9, 17); ust = kabuk((.104, 1.258, .020), (.112, .100, .101), r(112), r(2), r(18), r(66), 12, 21, .02)
    for P, ad, t in ((alt, 'omuzalt', .006), (ust, 'omuzust', .0085)):
        out.append(kenarli(P, t, ad, W, disa=(.10, 1.2, .02), kenar='abcd')); kenar_ = np.concatenate([P[:, 0], P[-1, 1:], P[::-1, -1][1:], P[0, ::-1][1:]]); m = kenar_.mean(0); nn = np.concatenate([diklik(P)[:, 0], diklik(P)[-1, 1:], diklik(P)[::-1, -1][1:], diklik(P)[0, ::-1][1:]]); nn *= np.sign((nn * (kenar_ - [.10, 1.22, .02])).sum(1, keepdims=True)); ice = unit(P.mean((0, 1)) - kenar_); out.append(serit(kenar_ + ice * .004 + nn * .001, nn, .0125, .0036, 'metal', W, ada=ad + 'cerceve', kabarik=.5))
    for i, j in ((2, 2), (2, -3), (-3, 2), (-3, -3)): c = ust[i, j]; n = unit(c - [.10, 1.24, .02]); out.append(boru([c - n * .002, c + n * .003, c + n * .0045], [.0045, .0042, .0024], 8, 'metal', W, ada='percin'))
    if sus: c = ust[7, 10]; out += sus(c, unit(c - [.10, 1.24, .02]), unit(ust[5, 10] - ust[9, 10]), W)
    return SOL(out)


def eldiven():
    """Parmaksız deri eldiven: elin kendisinden bir kat dışarıda."""
    from ara import seyrelt
    m = bas.el(seyrelt); q = m.P - W0; l, z = q @ FING_DIR, q @ WIDE; m.P = m.P + m.N * .0021; bp = z < -.030 - .10 * np.maximum(0, .05 - l); c = lambda a: a[m.T].max(1); at = (c(l) > np.where(bp[m.T].any(1), .080, .1035)) | (l[m.T].min(1) < -.030); m.T = m.T[~at]
    k = np.sort(m.T[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1); k, n = np.unique(k, axis=0, return_counts=True); k = np.unique(k[n == 1]); sinir = np.where(bp[k], .080, .1035); g = l[k] > sinir - .02; k, sinir = k[g], sinir[g]; m.P[k] += FING_DIR * (sinir - l[k])[:, None]      # kesik ağız düz
    parca(m, 'eldiven', olcu=m.olcu); return m


def kolluklar():
    out = kolluk('kolluk', .0500, .0370, .30, 1.04, False); d = unit(J('wrist_r') - J('fore_r')); s = unit(np.cross(d, ONE)); o = np.cross(s, d); th = np.linspace(0, TAU, 19)
    p = bilek_ekseni(.93) + (np.cos(th) * .0402)[:, None] * s + (np.sin(th) * .0396)[:, None] * o; out.append(serit(p, unit(p - bilek_ekseni(.93)), .017, .0034, 'kayis', kol_w)); a = .15; n = np.cos(a) * s + np.sin(a) * o; out += toka(bilek_ekseni(.93) + n * .0440, np.cross(d, n), n, .022, .021, .0032, kol_w, sade=True)
    P = []      # elin üstüne inen dil
    for v in np.linspace(0, 1, 6): e = .021 * (1 - .75 * v ** 3); P.append(np.stack([W0 + FING_DIR * (-.012 + .062 * v) + WIDE * (g * e - .002) - PALM * (.0240 + .0015 * v - .005 * g * g) for g in np.linspace(-1, 1, 9)]))
    out.append(kenarli(np.stack(P), .0035, 'dil', lambda p: {'wrist_r': np.ones(len(p))}, disa=W0, kenar='bcd', ic=.004)); return out


KONC_YATIK = .022     # konç baldırla birlikte içe yatar


def cizmeler():
    out = cizme(False, False) + [cizme_kolu(.320, .243, .34, .0125)]; th = np.linspace(0, TAU, 19)
    p = cizme_h(th, .292, .0135); d = unit((p - [AYAK_X, .292, AYAK_Z]) * [1, 0, 1]); out.append(serit(p, d, .020, .0036, 'kayis', tek('shin_r'), ada='kayis')); c = Y(AYAK_X, .292, AYAK_Z) + IL * (cizme_k(.292)[0] + .0175); out += toka(c, DI, IL, .028, .027, .0040, tek('shin_r'), sade=True)
    p = cizme_h(th, .104, .0022); f = (p - [AYAK_X, 0, AYAK_Z]) @ IL; p[:, 1] = .104 - .018 * smooth(-.02, .06, f); ek = smooth(.0, .06, f)[:, None] * IL * .017; p = p + ek; d = unit((p - [AYAK_X, .085, AYAK_Z]) * [1, .8, 1]); out.append(serit(p, d, .021, .0036, 'kayis', bacak_w, ada='kayis2')); i = 4; out += toka(p[i] + d[i] * .0042, unit(p[i + 1] - p[i - 1]), d[i], .027, .026, .0038, bacak_w, sade=True)
    for m in out: m.P[:, 0] -= KONC_YATIK * smooth(.10, .30, m.P[:, 1])
    return out


def dizlik():
    from cirak import PACA
    P = []
    for v in np.linspace(0, 1, 9):
        y = .605 - .150 * v; k = curve([(r[0], tuple(r[1:])) for r in PACA], [y])[0]; t = np.linspace(-1.05, 1.05, 13) * (1 - .30 * smooth(.6, 1, v) - .10 * smooth(.35, 0, v)); q = halka(t, y, (k[0] - k[1]) / 2 + .0065, k[2] - .0070, k[3], 2.25, (k[0] + k[1]) / 2); q[:, 1] += .020 * np.abs(t) ** 2 * smooth(.5, 1, v) - .012 * np.abs(t) ** 2 * smooth(.5, 0, v); q[:, 2] -= .004 * np.exp(-(t / .5) ** 2) * np.sin(np.pi * v); P.append(q)
    return kenarli(np.stack(P), .0055, 'dizlik', bacak_w, disa=(.095, .5, .0), kenar='abcd')


def basligi():
    """Dik yakanın dışından dolanan, önde daha alçak inen başlık."""
    m = baslik(29, 45, True); q = m.P; f = smooth(.02, -.06, q[:, 2]); m.P = np.stack([q[:, 0] * 1.10, q[:, 1] - .018 - .016 * f, q[:, 2] * (1 + .10 * f) + .006 * (1 - f)], 1); return m


def pelerin():
    ag = pelerin_ag(1.300, .74, 11, 15, .88, 1.05); y = yirtik(23, 40, .012, ((.06, .010, .10), (.13, .008, .07), (.90, .012, .13), (.83, .007, .06), (.34, .008, .05), (.62, .010, .06), (.71, .006, .09)))
    hem = lambda u: (1.300 - (.835 - .075 * np.exp(-((u - .5) / .16) ** 2) + .02 * np.sin(u * 9))) / .56; W = lambda p: {'chest': smooth(.95, 1.2, p[:, 1]) * .7 + .3, 'spine': (1 - smooth(.95, 1.2, p[:, 1])) * .7}
    return Kumas('pelerin', ag, W, 'pelerin', 22, 53, etek=lambda u: hem(u) - y(u), kivrim=lambda u, v: (.0095 * np.sin(u * 5.2 * TAU + .3) + .0045 * np.sin(u * 8.9 * TAU + 1.0 + v)) * smooth(.10, .7, v), t=.0034, disa=(0, 1, .0))


def yap(sadelestir=None):
    e = []; k = pantolon(.93, (.318, .040, AYAK_X - KONC_YATIK)); e += [k, ayna(k, 'pantolon_l')]
    for m in [*cizmeler(), *kollar(), *kolluklar(), eldiven(), dizlik()]: e += [m, ayna(m)]
    arka = lambda c: (c[:, 2] > .02) & (np.abs(c[:, 0]) < .30); g = kirp(gomlek(), lambda c: np.abs(c[:, 0]) > .088); g = kirp(g, arka); ks, uc = kusak()
    ust = ceket(); ust[0].isik = .78      # pelerin savrulunca sırt kapkara çıkmasın
    e += [g, yaka(), *ust, *gogus_bagi(), *ks, *kemerler(), *omuzluk(), basligi()]; return e, [*etekler(), *uc, pelerin()]


# ---------- boya ----------
MAVI, KREM, KIZIL, SIYAH, DERI, AHSAP, BRONZ, CIZ = [np.array(c, float) for c in ((47, 62, 73), (222, 208, 184), (142, 50, 42), (54, 50, 53), (82, 52, 40), (190, 142, 92), (166, 116, 76), (90, 60, 46))]
RENKLER = {('ceket', 'dikyaka', 'ceketkol', 'kolbasi', 'eteksag', 'eteksol', 'baslik', 'pelerin'): MAVI, ('gomlek', 'yaka', 'icyen', 'icetek_r', 'icetek_l'): KREM, ('kusak', 'kusakuc1', 'kusakuc2'): KIZIL, ('pantolon',): SIYAH, ('kemer', 'kemer2', 'aski', 'kolluk', 'kayis', 'eldiven', 'dil', 'dizlik', 'omuzalt'): DERI, ('omuzust',): AHSAP, ('metal',): BRONZ, ('bag',): np.array([110, 76, 50.]), ('cizme', 'taban', 'cizmekol'): CIZ}
KATLI = .0165     # kalın parçada içe dönen kenarın payı
YOGUN = {'omuzust': 1.5, 'kolluk': 1.25}


def biye(b, k, d, t, en=.0085):
    """Kumaşın kenarını dolanan bronz işlemeli şerit."""
    s = smooth(en, en * .86, d); b.kat(k, BRONZ * (1 + .12 * gurultu(b.uv[k], 300, 3))[:, None], s * .92); b.kab[k] += 2.2 * s; b.cizgi(k, d - en, .0011, (30, 32, 36), .7, -2.); b.dikis(k, d - en * .5, t, (206, 164, 116), .0052, .55, .0007); b.parlak[k] = np.where(s > .5, .36, b.parlak[k])


def oyma(b):
    """Omuzluğun ahşabı: damar, dipten açılan yapraklar, derin oluk ve aydınlık sırt."""
    k = b.sec('omuzust'); b.renk[k] *= (1 + .16 * gurultu(b.uv[k] * [1, .10], 420, 4) + .10 * gurultu(b.uv[k] * [1, .05], 1100, 5))[:, None]; b.parlak[k] = .26; w, h = b.o[k].T; q = np.stack([(b.uv[k, 0] / w - .5) * .22, (1 - b.uv[k, 1] / h) * .20], 1); koyu, acik = (92, 56, 32), (228, 184, 128)
    for s in (1, -1):
        for yol in ([(0, .035), (.012, .075), (.040, .108), (.082, .122)], [(0, .035), (.030, .055), (.062, .066), (.094, .060)], [(0, .060), (.010, .100), (.014, .135), (.002, .168)], [(.012, .080), (.030, .085), (.050, .098), (.082, .122)]): yol = np.array(yol) * [s, 1]; b.dal(k, q + [0, .0022], yol, .0016, acik, .5, .55, 1.2); b.dal(k, q, yol, .0021, koyu, .45, .9, -3.)
        b.dal(k, q, [(.088 * s, .030), (.094 * s, .10), (.086 * s, .17)], .0013, koyu, .9, .7, -2.)
    b.kat(k, (110, 70, 42), smooth(.55, 1, gurultu(b.uv[k] * [1, .3], 60, 9)) * .35)


def islemeler(b):
    """Etek ucunda ve göğüste sürgün işlemesi."""
    dal, yesil = BRONZ * .80, (74, 104, 62)
    for ad in ('eteksag', 'eteksol'):
        k = b.sec(ad); w, h = b.o[k].T; W = w[0]; y = h - b.uv[k, 1]
        for x in (b.uv[k, 0], W - b.uv[k, 0]):
            q = np.stack([x, y], 1); c = lambda *p: [(a * W, e) for a, e in p]
            for yol, r in ((c((.05, .012), (.12, .055), (.23, .100), (.38, .128), (.52, .120)), .0026), (c((.12, .055), (.115, .100), (.075, .145), (.045, .200)), .0019), (c((.20, .012), (.17, .045), (.12, .055)), .0019), (c((.23, .100), (.27, .145), (.26, .185)), .0015), (c((.09, .125), (.13, .160), (.135, .20)), .0012)): b.dal(k, q, yol, r, dal)
            for p, d, n in (((.26, .183), (.1, 1), .026), ((.268, .150), (1, .7), .020), ((.265, .160), (-1, .6), .018), ((.135, .198), (.2, 1), .022), ((.13, .165), (1, .8), .018), ((.045, .198), (-.1, 1), .024), ((.34, .122), (.4, 1), .020), ((.44, .128), (.9, .7), .022), ((.17, .078), (-.5, 1), .018)): b.yaprak(k, q, (p[0] * W, p[1]), d, n, n * .24, yesil)
    k = b.sec('ceket'); w, h = b.o[k].T; W = w[0]
    for x in (b.uv[k, 0], W - b.uv[k, 0]):
        q = np.stack([x, b.uv[k, 1]], 1)
        for yol, r in (([(.016, .175), (.030, .135), (.034, .095), (.060, .050)], .0017), ([(.033, .110), (.020, .080), (.022, .050)], .0013), ([(.036, .092), (.056, .082), (.072, .060)], .0012)): b.dal(k, q, yol, r, dal)
        for p, d in (((.060, .052), (.5, -1)), ((.022, .052), (.1, -1)), ((.072, .062), (1, -.8))): b.yaprak(k, q, p, d, .017, .0042, yesil)


def boya(b, sahne):
    ton = lambda r, d: [r * k for k in d]; p = {a: (ton(r, (.86, 1, 1.18) if r is MAVI else (.6, .8, 1, 1.25)), 9 if r is MAVI else 13) for adlar, r in RENKLER.items() for a in adlar}
    for a in ('icetek_r', 'icetek_l', 'gomlek', 'yaka'): p[a] = (ton(KREM, (.90, 1, 1.08)), 9)
    b.izdusur('k04', sahne, p)
    for adlar, r in RENKLER.items(): b.kapla(b.sec(*adlar), r)
    i = b.sec('ceket', 'dikyaka', 'ceketkol', 'kolbasi', 'eteksag', 'eteksol', 'baslik', 'pelerin'); b.dokuma(i, 460, .055); b.firca(i, .06, 20); i = b.sec('gomlek', 'yaka', 'icyen', 'icetek_r', 'icetek_l'); b.dokuma(i, 560, .035); b.firca(i, .035, 24, (.4, 1)); i = b.sec('kusak', 'kusakuc1', 'kusakuc2'); b.dokuma(i, 420, .06); b.firca(i, .07, 24, (.3, 1)); i = b.sec('pantolon'); b.dokuma(i, 520, .05); b.firca(i, .05, 22, (.35, 1))
    k = b.sec('baslik'); d = b.kenar(k, 'sagsol')[0]; b.renk[k] += (b.renk[k].mean(0) - b.renk[k]) * smooth(.08, .0, d)[:, None]      # öndeki ek yeri
    for ad, ne, pay in (('eteksag', 'altsagsol', 0), ('eteksol', 'altsagsol', 0), ('ceket', 'sagsol', KATLI), ('dikyaka', 'ustsagsol', KATLI + .018), ('kolbasi', 'alt', KATLI)): k = b.sec(ad); d, t = b.kenar(k, ne); biye(b, k, d - pay, t)
    for ad in ('eteksag', 'eteksol'): k = b.sec(ad); b.dikis(k, b.kenar(k, 'altsagsol')[0] - .0165, b.kenar(k, 'altsagsol')[1], (30, 46, 60)); [b.cizgi(k, b.uv[k, 0] / b.o[k, 0] - q, .0030, (28, 44, 58), .6, -1.4) for q in (.33, .66)]
    k = b.sec('pelerin'); d, t = b.kenar(k, 'sagsol'); biye(b, k, d, t, .0060); d, t = b.kenar(k, 'alt'); b.kat(k, (92, 98, 96), smooth(.09, 0, d) * (.10 + .42 * smooth(0, .6, gurultu(b.uv[k], 30, 7)))); b.kat(k, (120, 126, 122), smooth(.004, 0, d) * .5); k = b.sec('baslik'); b.dikis(k, b.uv[k, 0] - b.o[k, 0] * .5, b.uv[k, 1], (28, 44, 58))
    for ad in ('icetek_r', 'icetek_l'): k = b.sec(ad); d, t = b.kenar(k, 'altsagsol'); b.dikis(k, d - .009, t, (182, 156, 116), .006, kalin=.0008); b.cizgi(k, d - .014, .0007, (192, 160, 112), .7)
    k = b.ada('kusak'); u, v = (b.uv[k] / b.o[k]).T
    for a, e, f in ((.26, .10, .3), (.42, .13, 1.7), (.57, .11, 3.1), (.72, .12, 4.4), (.50, -.20, 2.2)): x = (v - a - e * np.sin(u * TAU + f)) * b.o[k, 1]; b.renk[k] *= (1 - .42 * np.exp(-np.maximum(x, 0) / .0055) * (x > 0) * smooth(-1, .2, np.sin(u * 2 * TAU + f * 2)) + .10 * np.exp(-((x + .003) / .003) ** 2))[:, None]; b.kab[k] -= 1.6 * np.exp(-(x / .0012) ** 2)      # dolamların üst üste binişi
    for ad in ('kusakuc1', 'kusakuc2'): k = b.sec(ad); u, v = b.uv[k].T; w, h = b.o[k].T; b.cizgi(k, np.minimum(np.abs(h - v - .012), np.abs(h - v - .055)), .0008, (206, 128, 92), .7, .6); q = np.stack([(u / w - .5) * 2, (h - v - .033) / .020], 1); b.cizgi(k, (np.abs(np.abs(q[:, 0]) + np.abs(q[:, 1]) - .75)) * .012, .0009, (206, 128, 92), .7, .6); b.cizgi(k, (np.hypot(*q.T) - .28) * .012, .0008, (206, 128, 92), .7, .6)
    i = b.sec('kemer', 'kemer2', 'aski', 'kolluk', 'kayis', 'eldiven', 'dil', 'dizlik', 'omuzalt', 'cizme', 'cizmekol'); b.parlak[i] = .30; b.deri(i, 240, .06); b.firca(i, .05, 26)
    for ad, ne, r in (('kolluk', 'ustalt', (150, 104, 72)), ('dil', 'altsagsol', (112, 74, 54)), ('dizlik', 'ustaltsagsol', (134, 94, 66)), ('cizmekol', 'altsagsol', (142, 104, 76)), ('omuzalt', 'altsagsol', (140, 96, 66))):
        k = b.sec(ad); d, t = b.kenar(k, ne); d = d - (.0085 if ad == 'dil' else KATLI); b.kat(k, r, smooth(.0055, .002, d) * .5); b.dikis(k, d - .0105, t, r, .007, kalin=.0009)
    k = b.sec('kolluk'); u, v = b.uv[k].T; w, h = b.o[k].T; x = (u / w * 3) % 1 - .5; yy = v / h; dal = np.abs(np.abs(x) - .26 * np.sin(np.clip((yy - .16) / .66, 0, 1) * np.pi)); ic = smooth(.13, .19, yy) * smooth(.86, .80, yy); b.cizgi(k, np.where(ic > .5, dal * w / 3, 9), .0014, (48, 29, 22), .8, -2.2); b.cizgi(k, np.where(ic > .5, np.abs(np.abs(x) - .13 * np.sin(np.clip((yy - .3) / .4, 0, 1) * np.pi)) * w / 3 + 9 * ((yy < .3) | (yy > .7)), 9), .0011, (126, 84, 58), .7, 1.5)
    oyma(b); islemeler(b)
    k = b.sec('cizme'); f = (b.P[k] - [AYAK_X, 0, AYAK_Z]) @ IL; yy = b.P[k, 1]; b.cizgi(k, np.where(yy < .085, f - .099, 9), .0012, (46, 30, 24), .8, -1.5); b.cizgi(k, np.where(yy > .11, np.abs((b.P[k] - [AYAK_X, 0, AYAK_Z]) @ DI) + 9 * (f < 0), 9), .0011, (50, 33, 26), .7, -1.5); b.kat(k, (122, 96, 74), smooth(.07, .025, yy) * .3 * smooth(0, .7, gurultu(b.P[k], 60, 8))); k = b.sec('taban'); b.renk[k] *= .66; b.firca(k, .08, 60)
    k = b.sec('bag'); t = np.sin((b.uv[k, 0] * 2.2 + b.uv[k, 1]) * 1900); b.renk[k] *= (1 + .16 * t)[:, None]; b.kab[k] += t
    k = b.sec('metal'); b.renk[k] = BRONZ * (1 + .10 * gurultu(b.P[k], 160, 2) + .06 * gurultu(b.P[k], 420, 3))[:, None] * (.6 + .4 * smooth(.2, .9, b.ao[k]))[:, None]; b.kat(k, (78, 58, 46), smooth(.3, .8, gurultu(b.P[k], 90, 4)) * .45); b.metal[k] = True; b.parlak[k] = .34
    b.carp(np.arange(len(b.x)), (.86 + .14 * smooth(.15, .8, b.ao)))
