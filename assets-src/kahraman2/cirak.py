"""Birinci kademe, Çırak: keten gömlek, deri yelek, yamalı pantolon, bağcıklı çizme, yosun grisi pelerin. Ölçüler k03 resminden."""
from dikis import *

Y = lambda *a: np.array(a, float)
AYAK_X, AYAK_Z = .138, .014
UC = np.radians(15); IL, DI = np.array([np.sin(UC), 0, -np.cos(UC)]), np.array([np.cos(UC), 0, np.sin(UC)])


# ---------- bacak ----------
PACA = np.array([  # y, dış x, iç x, ön z, arka z
    (.985, .100, -.045, -.088, .056), (.94, .112, -.036, -.092, .066), (.89, .126, -.022, -.095, .076), (.84, .137, -.008, -.096, .080), (.79, .1415, .000, -.096, .079), (.74, .1410, .0035, -.092, .073), (.69, .1420, .0100, -.087, .070), (.64, .1450, .0220, -.081, .067),
    (.59, .1460, .0320, -.074, .063), (.55, .1470, .0400, -.069, .058), (.52, .1505, .0440, -.066, .057), (.495, .1525, .0470, -.065, .062), (.47, .1500, .0480, -.060, .064), (.44, .1505, .0480, -.057, .066), (.41, .1525, .0465, -.054, .067), (.385, .1600, .0430, -.056, .070),
    (.362, .1690, .0400, -.062, .074), (.343, .1660, .0410, -.058, .070), (.326, .1575, .0460, -.050, .064), (.312, .1555, .0500, -.052, .066), (.298, .1500, .0560, -.044, .058), (.27, .1460, .0620, -.036, .050)])


def pantolon(bol=1., konc=None):
    """konc: (üst, yarıçap, orta x) verilirse paça o yükseklikten aşağıda çizmenin içine girer."""
    y = np.concatenate([np.linspace(.985, .56, 11), np.linspace(.53, .30, 17), [.27]]); k = curve([(r[0], tuple(r[1:])) for r in PACA], y); th = np.linspace(0, TAU, 25); P = []
    for yy, (d, i, o, a) in zip(y, k):
        d, i = (d + i) / 2 + (d - i) / 2 * bol, (d + i) / 2 - (d - i) / 2 * bol; p = halka(th, yy, (d - i) / 2, o, a, 2.25, (d + i) / 2); r = unit((p - p[:-1].mean(0)) * [1, 0, 1]); diz = np.exp(-((yy - .515) / .030) ** 2); bogum = np.exp(-((yy - .350) / .045) ** 2)
        s = np.sin(th); arka = .5 - .5 * np.cos(th); p += r * ((diz * .0045 * arka + .0012) * np.sin(yy * 210 + 2.2 * s) + bogum * .0042 * np.sin(yy * 165 + 3 * s + 1.2 * np.cos(2 * th)) + .0015 * np.sin(3 * th + yy * 30))[:, None]; p[:, 1] += bogum * .007 * np.sin(2 * th + .7)
        if konc: q = p - [konc[2], 0, AYAK_Z]; g = np.hypot(q[:, 0], q[:, 2]); k_ = np.minimum(1, konc[1] / g); k_ = 1 + (k_ - 1) * smooth(konc[0] + .022, konc[0] + .002, yy); p[:, 0] = konc[2] + q[:, 0] * k_; p[:, 2] = AYAK_Z + q[:, 2] * k_
        P.append(p)
    return yuz(np.stack(P), 'pantolon', bacak_w)


CIZME = np.array([  # y, burun yönü, topuk yönü, yarı en, kesit üssü
    (.302, .049, .047, .0470, 2.1), (.27, .049, .047, .0465, 2.1), (.235, .048, .0455, .0450, 2.1), (.20, .0475, .0445, .0435, 2.1), (.17, .0460, .0440, .0418, 2.1), (.145, .0465, .0430, .0405, 2.1), (.125, .0490, .0430, .0400, 2.1), (.108, .0560, .0440, .0400, 2.1), (.094, .0680, .0465, .0405, 2.1),
    (.082, .0850, .0500, .0415, 2.15), (.072, .1040, .0530, .0428, 2.2), (.062, .1230, .0555, .0442, 2.25), (.052, .1390, .0575, .0458, 2.3), (.043, .1480, .0585, .0470, 2.35), (.034, .1525, .0590, .0480, 2.4), (.026, .1540, .0595, .0485, 2.4), (.020, .1540, .0595, .0485, 2.4)])


def cizme_k(y): k = curve([(r[0], tuple(r[1:])) for r in CIZME], [y])[0]; return k


def cizme_h(th, y, buyu=0., y2=None):
    f0, f1, w, n = cizme_k(max(y, .020)); f0, f1, w = f0 + buyu, -(f1 + buyu), w + buyu; s, c = np.sin(th), np.cos(th); s, c = np.sign(s) * np.abs(s) ** (2 / n), np.sign(c) * np.abs(c) ** (2 / n); f = (f0 + f1) / 2 + (f0 - f1) / 2 * c; uz = smooth(.07, .13, f0)
    en = w * (1 + uz * (.10 * smooth(.02, .10, f) - .14 * smooth(.03, -.05, f))); p = np.array([AYAK_X, 0, AYAK_Z]) + f[:, None] * IL + (s * en)[:, None] * DI; p[:, 1] = y if y2 is None else y2; return p


def cizme(bagcik=True, kol=True, renk=''):
    th = np.linspace(0, TAU, 27); ys = [.302, .27, .235, .20, .175, .155, .138, .123, .110, .098, .088, .078, .069, .060, .051, .043, .035, .027, .021]; P = np.stack([cizme_h(th, y) for y in ys])
    q = P - [AYAK_X, 0, AYAK_Z]; f = q @ IL; y = P[..., 1]; r = unit((P - P.mean(1, keepdims=True)) * [1, .0, 1]); k = np.exp(-((y - .135) / .028) ** 2); P = P + r * (.0022 * k * np.sin(y * 260 + 2 * np.sin(th)))[..., None]
    P += (IL * 0 + [0, 1, 0]) * (.0016 * np.exp(-((f - .098) / .004) ** 2) * (y > .05))[..., None]       # burun dikişinin sırtı
    m = yuz(P, 'cizme', bacak_w); out = [m]
    rows = [cizme_h(th, .026, .0005), cizme_h(th, .0255, .0058), cizme_h(th, .0235, .0078), cizme_h(th, .014, .0080), cizme_h(th, .003, .0070), cizme_h(th, .0, .0045, 0.)]
    for i, r in enumerate(rows[-3:]): f = (r - [AYAK_X, 0, AYAK_Z]) @ IL; r[:, 1] += (.013, .0165, .0165)[i] * smooth(-.016, -.010, f) * (1 - smooth(.020, .040, f)) * (0.0 if i == 0 else 1)
    r = rows[-1]; f = (r - [AYAK_X, 0, AYAK_Z]) @ IL; orta = np.array([AYAK_X, 0, AYAK_Z]) + IL * f[:, None]; orta[:, 1] = r[:, 1]; out.append(yuz(np.stack(rows + [orta]), 'taban', bacak_w))
    if kol: out.append(cizme_kolu())
    if bagcik: out += baglar()
    return out


def cizme_kolu(y1=.303, y0=.236, ac=.50, buyu=.0115, ad='cizmekol'):
    """Dışa devrilmiş koncun ucu; önde açıktır."""
    rows = []
    for v, g in ((.0, .0), (.10, .0065), (.30, buyu * .9), (.65, buyu * 1.05), (1, buyu)):
        a = ac * (1 - .35 * (1 - v)); t = np.linspace(a, TAU - a, 27); y = y1 + (.004 if v == .1 else 0) - (y1 - y0) * v; p = cizme_h(t, y, g); p[:, 1] += .010 * v * np.cos(t) - .010 * v * np.exp(-((np.minimum(t, TAU - t) - a) / .25) ** 2); rows.append(p)
    return kenarli(np.stack(rows), .0042, ad, lambda p: {'shin_r': np.ones(len(p))}, disa=(AYAK_X, .27, AYAK_Z), kenar='bcd')


def baglar():
    def on(y, e, h):
        f0, _, w, _ = cizme_k(y); d = 1 - np.sqrt(max(1 - (e / w) ** 2, 0)); egim = np.interp(y, [.07, .10, .13, .2], [1, .75, .2, 0]); p = np.array([AYAK_X, y, AYAK_Z]) + IL * (f0 - d * .040 + h * (1 - .5 * egim)) + DI * e; p[1] += h * egim; return p
    ys = [.232, .208, .184, .160, .138, .118, .101, .088]; out = []; ip = lambda pts, n, r=.0017: out.append(boru(spline(pts, n), r, 5, 'bag', bacak_w, kapak=False, ada='bag', ust=(.3, .2, 1)))
    for a, b in zip(ys[:-1], ys[1:]):
        for s in (1, -1): ip([on(a, .0165 * s, .0016), on((a + b) / 2, 0, .0036 + .0012 * s), on(b, -.0165 * s, .0016)], 5)
    k = on(.247, 0, .0075); out.append(boru([k + DI * .0045, k, k - DI * .0045], [.0030, .0042, .0030], 6, 'bag', bacak_w, ada='bag'))
    for s in (1, -1):
        ip([k, k + DI * .014 * s + [0, .003, 0] + IL * .006, k + DI * .026 * s + [0, -.016, 0] + IL * .008, k + DI * .019 * s + [0, -.040, 0] + IL * .005, k + DI * .006 * s + [0, -.020, 0] + IL * .004, k], 11, .0020)
        ip([k, k + DI * .008 * s + [0, -.024, 0] + IL * .006, k + DI * .016 * s + [0, -.062, 0] + IL * .005], 7, .0019); ip([k, on(.252, .020 * s, .011), on(.254, .040 * s, .010)], 5, .0019)
        for y in ys: c = on(y, .0170 * s, .0009); n = unit(IL * .8 + DI * .5 * s); u = unit(np.cross(n, BOY)); a = np.linspace(0, TAU, 8); out.append(boru(c + (np.cos(a) * .0030)[:, None] * u + (np.sin(a) * .0030)[:, None] * np.cross(u, n), .0009, 4, 'metal', bacak_w, kapak=False, ada='halka'))
    return out


# ---------- gövde ----------
GOVDE = np.array([  # y, yarı en, ön z, arka z
    (1.345, .046, -.034, .060), (1.330, .058, -.048, .066), (1.312, .080, -.060, .072), (1.290, .101, -.071, .078), (1.265, .113, -.081, .083), (1.235, .115, -.089, .086), (1.20, .111, -.0945, .086), (1.16, .107, -.0985, .083), (1.12, .1045, -.1015, .079), (1.085, .1035, -.1055, .075),
    (1.062, .1040, -.1090, .073), (1.045, .1030, -.1075, .071), (1.030, .1000, -.1000, .067), (1.010, .0985, -.0965, .064), (.985, .1010, -.0980, .066), (.95, .1085, -.1010, .073)])


def govde_h(th, y, buyu=0.): w, o, a = curve([(r[0], tuple(r[1:])) for r in GOVDE], [y])[0]; return halka(th, y, w + buyu, o - buyu, a + buyu, 2.3)


def gomlek():
    th = np.linspace(0, TAU, 41); ys = np.concatenate([[1.345, 1.330, 1.312, 1.290, 1.265, 1.235, 1.20, 1.16, 1.125, 1.095], np.linspace(1.078, 1.022, 7), [1.0, .97]]); P = np.stack([govde_h(th, y) for y in ys]); y = P[..., 1]
    r = unit((P - [0, 0, -.012]) * [1, 0, 1]); k = np.exp(-((y - 1.050) / .024) ** 2); g = np.exp(-(P[..., 0] / .05) ** 2) * (P[..., 2] < 0)
    P += r * (k * (.0036 * np.sin(th * 11 + .7 + 40 * (y - 1.05)) + .0022 * np.sin(th * 19 + 1.4)) + .0022 * g * np.sin(P[..., 0] * 170 + (y - 1.1) * 30) * smooth(1.02, 1.08, y) * smooth(1.2, 1.14, y))[..., None]; P[..., 1] -= k * .004 * (1 + np.sin(th * 7)); return yuz(P, 'gomlek', ust_w)


def yaka(ad='yaka'):
    """Dik keten yaka: önü V biçiminde açık, kenarı kalın."""
    rows = []
    for v in (0, .35, .7, 1):
        ac = .10 + .20 * v; th = np.linspace(ac, TAU - ac, 33); p = halka(th, 0, .0475 - .0035 * v + .003 * v * v, -.0345 + .0055 * v, .0625 + .001 * v, 2.1); f = (1 + np.cos(th)) / 2; f = f ** 1.4; alt, ust = 1.342 - .034 * f, 1.392 - .032 * f; p[:, 1] = alt + (ust - alt) * v; rows.append(p)
    def W(p): c = smooth(1.41, 1.33, p[:, 1]); return {'chest': c, 'neck': 1 - c}
    return kenarli(np.stack(rows), .0032, ad, W, disa=(0, 1.36, .012), kenar='acd', ic=.030)


def yen(ada='yen'):
    """Dirseğin üstünde toplanmış yen ve iki kez kıvrılmış kalın kolağzı."""
    a, f, w = J('arm_r'), J('fore_r'), J('wrist_r'); d = unit(w - f); yol = spline([a + [-.034, .012, -.004], a + [.004, -.004, 0], a + (f - a) * .5 + [.003, 0, 0], f + [.001, .004, .003], f + d * .030], 17); t = np.linspace(0, 1, 17)
    r = np.stack([np.interp(t, [0, .12, .35, .6, .8, 1], [.036, .044, .047, .0490, .052, .050]), np.interp(t, [0, .12, .35, .6, .8, 1], [.042, .047, .048, .050, .053, .051])], 1)
    kiv = lambda q, th: .0042 * np.sin(q * 24 + 2.4 * np.sin(th + .6)) * smooth(.35, .75, q) + .0025 * np.sin(q * 11 + 2 * th) + .0020 * np.sin(5 * th + q * 8) * smooth(.2, .6, q); out = [uzuv(yol, r, 23, 'yen', kol_w, kiv, ada=ada)]
    ax = [f - d * .036, f + d * .056]; kes = [(.02, .046), (-.02, .0525), (.04, .0580), (.20, .0600), (.36, .0585), (.45, .0560), (.52, .0590), (.70, .0625), (.88, .0610), (1.0, .0570), (1.03, .0520), (.97, .0455), (.70, .0400)]
    yol = np.array([ax[0] + (ax[1] - ax[0]) * u for u, _ in kes]); a_ = np.linspace(0, TAU, 27); s = unit(np.cross(d, [0, 0, 1.])); o = np.cross(s, d); R = np.array([k for _, k in kes])
    P = np.stack([c + ((np.cos(a_) * (k + .0020 * np.sin(3 * a_ + i * .9) + .0016 * np.sin(7 * a_ + i * 1.7)))[:, None] * s + (np.sin(a_) * (k + .0020 * np.sin(3 * a_ + i * .9)))[:, None] * o) * [1, 1, 1.] + d * (.0050 * np.sin(2 * a_ + .5 + i * .22))[:, None] for i, (c, k) in enumerate(zip(yol, R))])
    out.append(yuz(P, 'yenagzi', kol_w, ada=ada + 'agzi')); return out


def yelek_w(p): k = smooth(.98, .84, p[:, 1]) * .62; s = smooth(-.03, .03, p[:, 0]); return {'hips': 1 - k, 'leg_a_r': k * s, 'leg_a_l': k * (1 - s)}


def yelek():
    """Deri yelek: önü açık üst parça, kemerin altında üç etek."""
    out = []; ac = .50; th = np.linspace(ac, TAU - ac, 47); ust = 1.292 - .125 * (np.exp(-((th - np.pi / 2) / .42) ** 2) + np.exp(-((th - 1.5 * np.pi) / .42) ** 2)) - .02 * np.exp(-((th - np.pi) / .5) ** 2); P = []
    for v in np.linspace(0, 1, 13):
        y = ust + (1.024 - ust) * v; p = np.stack([govde_h(np.array([a]), b, .0050 + .0030 * smooth(1.12, 1.06, b) * smooth(1.030, 1.050, b))[0] for a, b in zip(th, y)]); P.append(p)
    P = np.stack(P); x = P[..., 0]; P[..., 2] -= .0035 * (P[..., 2] < -.03) * smooth(.075, .045, np.abs(x)); out.append(kenarli(P, .0042, 'yelek', ust_w, disa=(0, 1.15, -.01), kenar='abcd'))
    for a0, a1, alt, kay, C in ((.62, 1.75, .862, .02, 13), (TAU - 1.80, TAU - .56, .855, -.05, 13), (1.86, TAU - 1.90, .860, 0, 19)):
        t = np.linspace(a0, a1, C); rows = []
        for v in np.linspace(0, 1, 7): rows.append(halka(t + kay * v, 1.0 + (alt - 1.0) * v + .012 * v * np.sin(t * 1.5), .1150 + .046 * v ** .8, -.1110 - .031 * v ** .8, .0780 + .036 * v ** .8, 2.45))
        out.append(kenarli(np.stack(rows), .0040, 'yeleketek', yelek_w, disa=(0, .93, -.01), kenar='bcd', ada=f'yeleketek{C}{a0:.1f}'))
    for s, xs in ((1, .0660), (-1, -.0655)):       # tokmak düğmeler ve ilmekleri
        for y in (1.166, 1.118, 1.070):
            z = float(np.interp(y, [1.03, 1.08, 1.17], [-.109, -.112, -.106])) + .008; c = Y(xs, y, z - .010); out.append(boru([c + [0, 0, .004], c - [0, 0, .001], c - [0, 0, .004]], [.0046, .0050, .0030], 7, 'metal', ust_w, ada='dugme'))
            if s > 0: out.append(boru(spline([c + [.004, 0, -.002], c + [-.006, .002, -.004], c + [-.013, -.002, -.003]], 5), .0012, 4, 'bag', ust_w, ada='ilmek'))
    return out


def gogus_bagi():
    out = []; z = lambda x, y: float(np.interp(y, [1.16, 1.20, 1.25], [-.1015, -.0985, -.0900])) + x * x * 6
    for y in (1.235, 1.196):
        for s in (1, -1): out.append(boru(spline([Y(-.0155 * s, y + .013, z(.0155, y + .013) + .0006), Y(0, y, z(0, y) - .0022 - .0008 * s), Y(.0155 * s, y - .013, z(.0155, y - .013) + .0006)], 6), .0020, 6, 'bag', ust_w, ada='carpi'))
    return out


BEL_W = lambda p: {'hips': np.full(len(p), .75), 'spine': np.full(len(p), .25)}
def tek(b): return lambda p: {b: np.ones(len(p))}


def kemerler():
    p, d = kusak_yolu(1.012, .1085, -.1080, .0745); out = [serit(p, d, .036, .0052, 'kemer', BEL_W, kabarik=.10)]; out += toka(Y(-.006, 1.012, -.1145), EN, -ONE, .058, .049, .0062, BEL_W)
    ucu = spline([Y(-.030, 1.013, -.1135), Y(-.056, 1.011, -.1130), Y(-.082, 1.003, -.1020), Y(-.098, .994, -.0880)], 8); out.append(serit(ucu, unit((ucu - [0, 1, 0]) * [1.2, 0, 1]), [.034] * 6 + [.030, .016], .0045, 'kemerucu', BEL_W))
    p, d = kusak_yolu(.957, .1230, -.1170, .0850, egim=.012, faz=-.05); out.append(serit(p, d, .026, .0046, 'kemer2', BEL_W, kabarik=.1)); out += toka(Y(.026, .9555, -.1225), Y(1, -.18, .12), Y(.18, 0, -1), .042, .040, .0052, BEL_W)
    p = spline([Y(-.074, .985, -.1165), Y(-.080, .965, -.1240), Y(-.085, .930, -.1290), Y(-.089, .885, -.1300)], 9); out.append(serit(p, Y(-.35, 0, -1), [.0195] * 7 + [.018, .009], .0042, 'kemersarkan', lambda q: {'hips': smooth(.955, .985, q[:, 1]), 'kemer': 1 - smooth(.955, .985, q[:, 1])}, kabarik=.1)); return out


def canta():
    """Kapaklı deri çanta: karnı dolgun, kapağı kalın, askı kayışları kemere bağlı."""
    n = unit(Y(.34, 0, -1)); c = Y(.124, .902, -.108); u = unit(np.cross(BOY, n)); u, v = unit(u + BOY * .10 * -1), unit(BOY + u * .10); a = np.linspace(0, TAU, 29); s, k = np.sin(a), np.cos(a); q = lambda t, e: np.sign(t) * np.abs(t) ** (2 / e); yer = lambda x, y, z: c + np.outer(x, u) + np.outer(y, v) + np.outer(z, n); W = tek('canta'); out = []
    rows = [yer(q(s, 4) * w, np.full(29, y), q(k, 4) * d + ek) for y, w, d, ek in ((.058, .0, .0, 0), (.0585, .034, .010, 0), (.056, .044, .017, 0), (.045, .0485, .0215, 0), (.015, .0535, .0250, .001), (-.022, .0580, .0285, .002), (-.050, .0595, .0290, .002), (-.068, .0560, .0260, .001), (-.0775, .0460, .0190, 0), (-.081, .030, .010, 0), (-.081, .0, .0, 0))]; out.append(yuz(np.stack(rows), 'canta', W))
    prof = spline([(.052, -.022), (.063, -.008), (.0625, .012), (.050, .0275), (.022, .0315), (-.006, .0345), (-.016, .0350)], 13); g = np.linspace(-1, 1, 15); P = np.stack([yer(g * (.0500 + .0065 * i / 12) * (1 - .16 * smooth(.72, 1, i / 12) * np.abs(g) ** 4), np.full(15, y) + (.010 * np.abs(g) ** 3) * smooth(.7, 1, i / 12), np.full(15, z) - .007 * np.abs(g) ** 5) for i, (y, z) in enumerate(prof)]); out.append(kenarli(P, .0046, 'cantakapak', W, disa=c, kenar='bcd'))
    dik = lambda x, y, z: yer(np.array([x]), np.array([y]), np.array([z]))[0]; out.append(serit(np.stack([dik(0, y, z) for y, z in ((.012, .0345), (-.006, .0365), (-.022, .0385), (-.040, .0370))]), n, [.0135, .0135, .0130, .0070], .0034, 'cantadil', W)); out += toka(dik(0, -.014, .0400), u, n, .021, .017, .0032, W)
    for x in (-.030, .030): out.append(serit(spline([dik(x, .040, -.026), dik(x, .070, -.020), Y(*(dik(x, .095, -.012))), Y(*(dik(x, .112, -.020)))], 6), n, .013, .0034, 'aski', W, ada='aski'))
    return out


def tomar():
    a, b = Y(-.121, 1.004, -.077), Y(-.180, .836, -.071); d = unit(b - a); W = tek('tomar'); t = np.linspace(0, 1, 13); r = .0232 + .0016 * np.sin(t * 9) + .0030 * np.exp(-((t - 0) / .06) ** 2) + .0035 * np.exp(-((t - 1) / .07) ** 2) - .0030 * np.exp(-((t - .56) / .10) ** 2)
    th = np.linspace(0, TAU, 21); s = unit(np.cross(d, ONE)); o = np.cross(s, d); L = b - a; ring = lambda c, k: c + (np.cos(th) * k)[:, None] * s + (np.sin(th) * k)[:, None] * o; P = np.stack([ring(a + L * u, k * (1 + .02 * np.sin(3 * th + u * 5))) + d * (.0035 * np.sin(2 * th + 3 * u) * (u in (0., 1.)))[..., None] if False else ring(a + L * u, k * (1 + .02 * np.sin(3 * th + u * 5))) for u, k in zip(t, r)]); out = [yuz(P, 'tomar', W)]
    for c, y in ((a, -1), (b, 1)):          # ucunda görünen sarmal
        q = np.linspace(0, 1, 40); f = q * TAU * 2.6; rr = .0236 * (1 - .74 * q); m = c + (np.cos(f) * rr)[:, None] * s + (np.sin(f) * rr)[:, None] * o; out.append(yuz(np.stack([m + d * y * .0012, m - d * y * .020]), 'tomar', W, disari=np.tile(unit(m - c), (2, 1)), ada='tomarici'))
        dl = [c - d * y * .003 + (np.cos(th) * k)[:, None] * s + (np.sin(th) * k)[:, None] * o for k in (.0215, .0)]; out.append(yuz(np.stack(dl), 'tomar', W, disari=np.tile(d * y, (42, 1)), ada='tomaralin'))
    for u in (.50, .535, .57, .605): out.append(boru(ring(a + L * (u + .006), .0232) + d * (.002 * np.sin(th + u * 40))[:, None], .0030, 5, 'bag', W, kapak=False, ada='tomarbagi'))
    return out


def etek():
    """Tuniğin yırtmaçlı eteği: ön ve arka iki kumaş."""
    def ag(t0, t1, C, alt, z0, z1, x1):
        rows = []
        for v in np.linspace(0, 1, 8): t = np.linspace(t0, t1, C); rows.append(halka(t, .992 + (alt - .992) * v, .1080 + (x1 - .108) * v ** .75, -.1040 - (z0 - .104) * v ** .7, .0710 + (z1 - .071) * v ** .7, 2.45))
        return np.stack(rows)
    def W(p): y, x, z = p[:, 1], p[:, 0], p[:, 2]; k = smooth(.97, .80, y) * .85; r = smooth(-.05, .05, x); ust = y > .87; w = {'hips': 1 - k, 'leg_r': k * r * .55, 'leg_l': k * (1 - r) * .55, 'leg_b_r': k * r * .45, 'leg_b_l': k * (1 - r) * .45}; q = yelek_w(p); return {b: np.where(ust, q.get(b, 0), w.get(b, 0)) for b in {**w, **q}}      # yeleğin altında kalan sıralar yelekle döner
    pile = lambda f, n: lambda u, v: (.0055 * np.sin(u * n * TAU + f) + .0030 * np.sin(u * n * 1.7 * TAU + f * 2)) * smooth(0, .12, v) * (1 - .25 * v); y1 = yirtik(3, 30, .010, ((.90, .012, .07), (.42, .010, .025))); y2 = yirtik(8, 40, .010, ((.27, .008, .05), (.8, .010, .04)))
    a = np.radians(66); k = dict(tur='etek', t=.0030, disa=(0, 1, -.01), sabit=4); return [Kumas('eteon', ag(-a, a, 11, .742, .136, .09, .166), W, R=12, C=37, kivrim=pile(.5, 4), etek=lambda u: 1 - y1(u), **k), Kumas('etearka', ag(a + .02, TAU - a - .02, 17, .722, .12, .112, .172), W, R=12, C=45, kivrim=pile(1.2, 6), etek=lambda u: 1 - y2(u), **k)]


# ---------- kol takısı ----------
def bilek_ekseni(t): f, w = J('fore_r'), J('wrist_r'); return f + (w - f) * t


def sargi():
    """Sağ bilekte üst üste dolanmış bez, deri şerit ve düğümün sarkan ucu."""
    d = unit(J('wrist_r') - J('fore_r')); s = unit(np.cross(d, ONE)); o = np.cross(s, d); th = np.linspace(0, TAU, 21); out = []; rows = []
    for i, (t, r) in enumerate(((.52, .029), (.52, .0350), (.60, .0362), (.605, .0342), (.70, .0350), (.705, .0328), (.79, .0335), (.80, .0315), (.90, .0318), (.905, .0300), (1.02, .0296), (1.10, .0282), (1.10, .0225))): rows.append(bilek_ekseni(t) + d * (.010 * np.sin(th + .8))[:, None] + (np.cos(th) * r)[:, None] * s + (np.sin(th) * r)[:, None] * o)
    out.append(yuz(np.stack(rows), 'sargi', kol_w)); p = bilek_ekseni(.86) + d * (.006 * np.sin(th + .4))[:, None] + (np.cos(th) * .0322)[:, None] * s + (np.sin(th) * .0322)[:, None] * o; out.append(serit(p, unit(p - bilek_ekseni(.86)), .020, .0030, 'kayis', kol_w))
    return out


def kolluk(ad='kolluk', r0=.0455, r1=.0350, t0=.40, t1=1.08, kayis=True):
    """Kalın deri kolluk: ağızları kıvrık, iki tokalı kayışla sıkılmış."""
    d = unit(J('wrist_r') - J('fore_r')); s = unit(np.cross(d, ONE)); o = np.cross(s, d); th = np.linspace(0, TAU, 27); R = lambda t: r0 + (r1 - r0) * smooth(0, 1, (t - t0) / (t1 - t0)); hal = lambda t, r: bilek_ekseni(t) + (np.cos(th) * r)[:, None] * s + (np.sin(th) * r * .97)[:, None] * o
    kes = [(t0 + .06, R(t0) - .008), (t0 + .004, R(t0) - .0045), (t0 - .01, R(t0) + .0005), (t0, R(t0) + .0035), (t0 + .03, R(t0) + .0030), (t0 + .045, R(t0 + .045) + .0003)] + [(t, R(t)) for t in np.linspace(t0 + .12, t1 - .12, 6)] + [(t1 - .045, R(t1) + .0003), (t1 - .03, R(t1) + .0028), (t1, R(t1) + .0030), (t1 + .012, R(t1)), (t1, R(t1) - .0045), (t1 - .06, R(t1) - .008)]
    out = [yuz(np.stack([hal(t, r) for t, r in kes]), ad, kol_w)]
    for t in ((t0 + .13, t1 - .15) if kayis else ()): p = hal(t, R(t) + .0008); out.append(serit(p, unit(p - bilek_ekseni(t)), .0175, .0032, 'kayis', kol_w)); a = 4.45; n = np.cos(a) * s + np.sin(a) * o; out += toka(bilek_ekseni(t) + n * (R(t) + .0045), np.cross(d, n), n, .024, .023, .0034, kol_w)
    return out


# ---------- pelerin ----------
def pelerin_ag(ust=1.285, alt=.44, S=14, C=17, en=1., derin=1.):
    rows = []; s = np.linspace(1, -1, C)
    for y in np.linspace(ust, alt, S):
        xe = np.interp(y, [.44, .6, .7, .8, .9, 1.0, 1.1, 1.2, 1.285], [.292, .276, .259, .243, .229, .214, .198, .172, .112]) * en; zo = np.interp(y, [.44, .55, .7, .85, 1.0, 1.1, 1.2, 1.285], [.200, .186, .166, .148, .134, .122, .110, .094]) * derin; ze = np.interp(y, [.44, .6, .8, 1.0, 1.15, 1.285], [.080, .074, .066, .058, .046, .030])
        f = s * np.radians(82); x = xe * np.sin(f) / np.sin(np.radians(82)); z = ze + (zo - ze) * (np.cos(f) - np.cos(np.radians(82))) / (1 - np.cos(np.radians(82))); k = smooth(1.20, .70, y); x = x + .010 * k * np.sin(s * 9.4 + .6); z = z + .013 * k * np.cos(s * 9.4 + .2); rows.append(np.stack([x, np.full(C, y), z], 1))
    return np.stack(rows)


def pelerin():
    ag = pelerin_ag(); hem = [(0, .60), (.10, .585), (.28, .555), (.42, .505), (.50, .482), (.60, .468), (.68, .448), (.76, .468), (.80, .492), (.90, .535), (1, .580)]; y = yirtik(5, 44, .010, ((.36, .012, .035), (.49, .007, .040), (.86, .008, .05), (.90, .006, .03), (.13, .008, .02)))
    kiv = lambda u, v: (.0100 * np.sin(u * 5.5 * TAU + .9) + .0050 * np.sin(u * 9.3 * TAU + 2.0 + v)) * smooth(.12, .75, v) + .0020 * np.sin(u * 17 * TAU)
    W = lambda p: {'chest': smooth(.95, 1.2, p[:, 1]) * .7 + .3, 'spine': (1 - smooth(.95, 1.2, p[:, 1])) * .7}
    return Kumas('pelerin', ag, W, 'pelerin', 30, 57, etek=lambda u: (1.285 - np.interp(u, *zip(*hem))) / (1.285 - .44) - y(u), kivrim=kiv, t=.0036, disa=(0, 1, .0))


OMUZ_AG = np.array([  # sütunlar sağ ön kenardan sırtı dolaşıp sol ön kenara; her sütun boyundan eteğe
    [(-.046, 1.296, -.104), (-.045, 1.289, -.107), (-.044, 1.280, -.109), (-.042, 1.271, -.110), (-.040, 1.262, -.111)], [(-.010, 1.308, -.090), (.004, 1.290, -.102), (.019, 1.265, -.109), (.033, 1.236, -.112), (.046, 1.207, -.113)],
    [(.030, 1.326, -.060), (.056, 1.308, -.082), (.078, 1.272, -.096), (.095, 1.227, -.101), (.107, 1.181, -.103)], [(.050, 1.338, -.028), (.099, 1.325, -.046), (.141, 1.288, -.058), (.163, 1.232, -.064), (.176, 1.173, -.067)],
    [(.058, 1.344, .012), (.122, 1.329, .011), (.170, 1.293, .013), (.213, 1.236, .016), (.243, 1.168, .018)], [(.050, 1.347, .046), (.108, 1.329, .064), (.154, 1.288, .080), (.190, 1.225, .092), (.217, 1.152, .098)],
    [(.028, 1.348, .066), (.068, 1.322, .098), (.099, 1.265, .118), (.117, 1.188, .128), (.127, 1.106, .134)], [(.0, 1.348, .073), (.0, 1.316, .108), (.0, 1.248, .128), (.0, 1.162, .139), (-.002, 1.068, .145)],
    [(-.028, 1.348, .066), (-.060, 1.319, .100), (-.078, 1.254, .121), (-.080, 1.160, .136), (-.064, 1.045, .145)], [(-.050, 1.346, .046), (-.108, 1.329, .064), (-.154, 1.288, .080), (-.190, 1.220, .092), (-.205, 1.120, .099)],
    [(-.058, 1.343, .012), (-.122, 1.329, .011), (-.170, 1.293, .013), (-.216, 1.230, .016), (-.252, 1.146, .018)], [(-.052, 1.336, -.026), (-.102, 1.324, -.045), (-.143, 1.286, -.060), (-.170, 1.225, -.069), (-.190, 1.155, -.074)],
    [(-.044, 1.322, -.060), (-.070, 1.303, -.086), (-.094, 1.264, -.103), (-.113, 1.202, -.110), (-.128, 1.134, -.112)], [(-.050, 1.298, -.100), (-.057, 1.280, -.108), (-.066, 1.243, -.114), (-.076, 1.183, -.118), (-.088, 1.114, -.119)]]).transpose(1, 0, 2)


def omuz_w(p):
    def f(q): x, y = q[:, 0], q[:, 1]; a = smooth(.095, .195, x) * smooth(1.335, 1.27, y); c = smooth(.045, .12, x) * (1 - a) * .7; return {'chest': 1 - a - c, 'clav_r': c, 'arm_a_r': a * .35, 'arm_b_r': a * .25, 'arm_r': a * .40}
    return yan(p, f)


def omuzluk():
    ag = ag_yuzeyi(OMUZ_AG, 9, 27); y = yirtik(11, 50, .014, ((.235, .006, .07), (.63, .007, .03), (.49, .006, .04), (.90, .005, .10), (.955, .010, .03), (.985, .008, .05)))
    kiv = lambda u, v: (.0035 * np.sin(u * 13 * TAU + .4) + .0025 * np.sin(u * 7.3 * TAU + 1.)) * smooth(.25, 1, v) + .0034 * np.sin(v * 22 + 1) * (np.exp(-(u / .10) ** 2) + np.exp(-((1 - u) / .09) ** 2))
    return Kumas('omuz', ag, omuz_w, 'omuz', 20, 73, etek=lambda u: 1 - y(u), kivrim=kiv, t=.0036, disa=(0, 1, .01), sabit=2)


def baslik(R=35, C=49, kapali=False):
    """Sırta düşmüş başlık: boynu saran kalın rulo, arkada iki katlı kese."""
    arka = [(.060, 1.342), (.062, 1.366), (.072, 1.379), (.088, 1.376), (.101, 1.358), (.117, 1.346), (.142, 1.342), (.163, 1.329), (.171, 1.313), (.160, 1.292), (.152, 1.279), (.158, 1.258), (.155, 1.233), (.142, 1.212), (.127, 1.204), (.114, 1.215), (.106, 1.250), (.092, 1.300)]
    yanlar = [(.050, 1.338), (.052, 1.358), (.060, 1.371), (.073, 1.376), (.087, 1.372), (.099, 1.364), (.111, 1.355), (.122, 1.345), (.129, 1.335), (.131, 1.326), (.128, 1.318), (.121, 1.312), (.113, 1.311), (.105, 1.314), (.098, 1.319), (.090, 1.324), (.078, 1.328), (.062, 1.333)]
    on = [(.034, 1.324, -.050), (.036, 1.336, -.053), (.041, 1.345, -.057), (.048, 1.349, -.062), (.056, 1.347, -.067), (.063, 1.342, -.071), (.069, 1.336, -.075), (.074, 1.329, -.079), (.077, 1.321, -.081), (.077, 1.313, -.083), (.074, 1.306, -.084), (.069, 1.302, -.084), (.063, 1.302, -.082), (.058, 1.304, -.079), (.053, 1.307, -.075), (.048, 1.310, -.070), (.043, 1.313, -.064), (.038, 1.318, -.057)]
    uc = lambda x, y, z, k: [(x + k * np.cos(a) * .55, y + k * np.sin(a), z - k * np.cos(a) * .8) for a in np.linspace(2.6, 2.6 - TAU * .94, 18)]
    A = [(0, y, z) for z, y in arka]; K = lambda q, a, z: [(np.sin(a) * r * q, y, z - np.cos(a) * r * q) for r, y in yanlar]; ortala = lambda P, Q, t: [tuple(np.array(p) * (1 - t) + np.array(q) * t) for p, q in zip(P, Q)]
    sag = [uc(-.030, 1.297, -.105, .013), uc(-.004, 1.306, -.094, .017), on, K(1., np.pi / 2, .012), ortala(K(1.03, 2.25, .010), [(p[0] + .070, p[1], p[2]) for p in A], .40), [(p[0] + .046, p[1] + .010, p[2] - .012) for p in A], A]; sol = [[(-p[0], p[1], p[2]) for p in c] for c in sag[1:-1]][::-1] + [uc(-.052, 1.298, -.104, .011)]; sol[-2] = uc(-.030, 1.306, -.094, .014)
    if kapali: orta = [(0, y - .012, -np.hypot(x, z) * 1.02) for x, y, z in on]; sag, sol = [orta] + sag[2:], sol[:-2] + [orta]
    net = np.array(sag + sol).transpose(1, 0, 2); P = ag_yuzeyi(net, R, C); c = P.mean(0); r = unit(P - c[None]); u = np.linspace(0, 1, C)[None]; v = np.linspace(0, 1, R)[:, None]; P = P + r * (.0028 * np.sin(v * 24 + 3 * np.sin(u * 9)) * np.sin(np.pi * v) + .0020 * np.sin(u * 60 + v * 5) * np.sin(np.pi * v))[..., None]
    def W(p): b = smooth(.06, .13, p[:, 2]) * .85; k = smooth(1.33, 1.38, p[:, 1]) * .25 * (1 - b); s = smooth(.08, .13, np.abs(p[:, 0])) * .5 * (1 - b - k); return {'baslik': b, 'neck': k, 'chest': 1 - b - k - s, 'clav_r': s * (p[:, 0] > 0), 'clav_l': s * (p[:, 0] <= 0)}
    return yuz(P, 'baslik', W, disari=r.reshape(-1, 3))


def igne():
    """Pelerini tutan çatallı dal ve deri ilmek."""
    W = tek('chest'); c = Y(-.058, 1.286, -.121); out = [boru(spline([c + [.008, .030, .002], c + [.003, .008, -.001], c + [-.001, -.012, -.001], c + [-.002, -.024, .002]], 9), [.0072, .0066, .0064, .0066, .0068, .0070, .0066, .0056, .0040], 9, 'dal', W, yassi=.8), boru(spline([c + [-.002, -.004, .0], c + [-.010, .010, -.001], c + [-.022, .029, .003]], 7), [.0050, .0050, .0048, .0046, .0046, .0048, .0044], 8, 'dal', W, yassi=.85)]
    for k in (0, .0055): out.append(boru(spline([c + [.026, .006 - k, .010], c + [.012, .010 - k, -.003], c + [-.004, .006 - k, -.0085], c + [-.010, -.001 - k, .002]], 9), .0021, 5, 'bag', W, ada='ilmek'))
    return out


def yap(sadelestir=None):
    e = []; k = pantolon(); e += [k, ayna(k, 'pantolon_l')]
    for m in cizme(): e += [m, ayna(m)]
    for m in yen(): e += [m, ayna(m)]
    orten = lambda c: ((c[:, 1] > 1.185) & (c[:, 2] > -.035)) | ((c[:, 1] > 1.23) & (np.abs(c[:, 0]) > .075) & (c[:, 2] > -.062)); y = yelek(); kirp(y[0], orten)
    e += [kirp(gomlek(), orten), yaka(), *y, *gogus_bagi(), *kemerler(), *canta(), *tomar(), *sargi(), *[ayna(m) for m in kolluk()], baslik(), *igne()]; return e, [*etek(), pelerin(), omuzluk()]


# ---------- boya ----------
YESIL, KETEN, KOYU, KAHVE, PACAR, SAR, KOLL, KAGIT, PIRINC, IPLIK, CIZ = [np.array(c, float) for c in ((76, 84, 70), (206, 196, 180), (62, 48, 46), (104, 66, 45), (88, 66, 53), (172, 160, 140), (80, 48, 38), (206, 180, 130), (168, 128, 70), (104, 72, 46), (94, 63, 47))]
RENKLER = {('pelerin', 'omuz', 'baslik'): YESIL, ('gomlek', 'yaka', 'yen', 'yenagzi', 'eteon', 'etearka'): KETEN, ('yelek', 'yeleketek'): KOYU, ('kemer', 'kemer2', 'kemerucu', 'kemersarkan', 'canta', 'cantakapak', 'cantadil', 'aski'): KAHVE, ('pantolon',): PACAR, ('sargi',): SAR, ('kolluk', 'kayis'): KOLL, ('tomar',): KAGIT, ('metal',): PIRINC, ('bag',): IPLIK, ('dal',): Y(126, 84, 50), ('cizme', 'taban', 'cizmekol'): CIZ}


ACIK = ('gomlek', 'yaka', 'yen', 'yenagzi', 'eteon', 'etearka', 'tomar', 'sargi')


def palet():
    p = {}
    for adlar, r in RENKLER.items():
        for a in adlar: p[a] = ([r * k for k in (.45, .7, 1, 1.2)], 17) if a not in ACIK else ([r * k for k in (.72, .85, 1, 1.15)], 15)
    for a in ('pelerin', 'omuz', 'baslik'): p[a] = ([YESIL * k for k in (.62, .8, 1, 1.2)], 12)
    for a in ('pantolon',): p[a] = ([*p[a][0], (74, 72, 80), (112, 92, 70), (60, 58, 66)], 15)
    return p


def boya(b, sahne):
    b.izdusur('k03', sahne, palet())
    k = b.sec('cizme'); q = b.P[k] - [AYAK_X, 0, AYAK_Z]; b.guven[k[(np.abs(q @ DI) < .046) & (q @ IL > .0) & (q[:, 1] > .085)]] = 0       # bağcık, toka ve kayış ağın kendisindedir
    for adlar, r in RENKLER.items(): b.kapla(b.sec(*adlar), r)
    # kumaş
    i = b.sec('pelerin', 'omuz', 'baslik'); b.dokuma(i, 430, .055); b.firca(i, .055, 20); y = b.P[i, 1]
    for ad in ('pelerin', 'omuz'):
        k = b.sec(ad); d, t = b.kenar(k, 'altsagsol'); b.kat(k, (112, 104, 78), smooth(.055, 0, d) * (.12 + .30 * smooth(.0, .6, gurultu(b.uv[k], 30, 7)))); b.carp(k, 1 - .22 * smooth(.0055, .001, d) * (gurultu(b.uv[k], 260, 3) > 0)); b.dikis(k, d - .017, t, (54, 60, 48)); b.kat(k, (142, 138, 112), smooth(.0035, 0, d) * .5)
    k = b.sec('baslik'); b.dikis(k, b.uv[k, 0] - b.o[k, 0] * .5, b.uv[k, 1], (52, 58, 47))
    i = b.sec('gomlek', 'yaka', 'yen', 'yenagzi', 'eteon', 'etearka', 'sargi'); b.dokuma(i, 520, .040); b.firca(i, .040, 24, (.4, 1))
    for ad in ('eteon', 'etearka'):
        k = b.sec(ad); d, t = b.kenar(k, 'altsagsol'); b.kat(k, (150, 124, 92), smooth(.075, 0, b.kenar(k, 'alt')[0]) * (.18 + .55 * smooth(.05, .7, gurultu(b.uv[k], 34, 9)))); b.dikis(k, d - .012, t, (168, 150, 124)); b.kat(k, (232, 224, 208), smooth(.003, 0, d) * .5)
    k = b.sec('yaka'); d, t = b.kenar(k, 'ustsagsol'); b.dikis(k, d - .0065, t, (160, 146, 124), .006); k = b.sec('yenagzi'); b.dikis(k, b.kenar(k, 'ust')[0] - .030, b.uv[k, 0], (166, 150, 126), .007)
    k = b.sec('gomlek'); x, yy, z = b.P[k].T; on = z < -.03; b.cizgi(k, np.where(on & (yy > 1.155), x, 9), .0014, (122, 106, 88), .8, -2.); yama = np.where(on, np.maximum(np.abs(np.abs(x) - .0235 * smooth(1.145, 1.175, yy) - .0) + (yy < 1.146) * 9, 0), 9); b.dikis(k, yama, yy, (164, 148, 122), .006)
    # pantolon: yan dikiş, yamalar
    i = b.sec('pantolon'); b.dokuma(i, 480, .06); b.firca(i, .05, 22, (.35, 1)); s = np.sign(b.P[i, 0]); x, yy, z = b.P[i].T; b.dikis(i, np.where(np.abs(x) > .105, z - .004, 9), yy, (66, 48, 38), .007)
    for sx, orta, renk in ((1, (.100, .508), (72, 70, 80)), (-1, (-.098, .508), (116, 95, 72))):
        e = np.maximum(np.abs(x - orta[0]) / .037, np.abs(yy - orta[1] + .05 * (x - orta[0])) / .063) + .02 * gurultu(b.P[i], 60, 5); on = (z < .01) & (s == sx); ic = on & (e < 1); k = i[ic]; b.kat(k, renk, np.full(len(k), .55)); uz = (e - .90) * .040; b.renk[i[on]] *= (1 - .35 * smooth(.0022, 0, np.abs((e[on] - 1) * .040)))[:, None]; b.kab[k] += 1.5
        t = np.where(np.abs(x - orta[0]) / .037 > np.abs(yy - orta[1]) / .063, yy, x); tk = (t / .0115) % 1; ip = smooth(.10, .2, tk) * smooth(.42, .3, tk) * smooth(.0065, .0045, np.abs((e - 1) * .045)) * on; b.kat(i, (150, 134, 108), ip * .9); b.kab[i] += 2.5 * ip
    # deri
    i = b.sec('yelek', 'yeleketek', 'kemer', 'kemer2', 'kemerucu', 'kemersarkan', 'canta', 'cantakapak', 'cantadil', 'aski', 'kolluk', 'kayis', 'cizme', 'cizmekol'); b.parlak[i] = .30; b.deri(i, 240, .06); b.firca(i, .05, 26)
    for ad, r in (('yelek', (112, 92, 80)), ('yeleketek', (112, 92, 80)), ('kemer', (150, 108, 74)), ('kemer2', (150, 108, 74)), ('kemerucu', (150, 108, 74)), ('kemersarkan', (150, 108, 74)), ('cantakapak', (156, 112, 78)), ('cizmekol', (142, 104, 76)), ('kolluk', (124, 80, 60))):
        for a in {b.adalar[q] for q in np.unique(b.aid[b.sec(ad)])}:
            k = b.ada(a); ne = {'kemer': 'ustalt', 'kemer2': 'ustalt', 'kemerucu': 'ustalt', 'kemersarkan': 'ustalt', 'kolluk': 'ustalt', 'yelek': 'ustsagsol', 'yeleketek': 'altsagsol'}.get(ad, 'altsagsol'); d, t = b.kenar(k, ne)
            if ad.startswith('kemer'): u = b.uv[k, 1] / b.o[k, 1]; d = np.minimum(np.abs(u - .13), np.abs(u - .80)) * b.o[k, 1]; b.dikis(k, d, b.uv[k, 0], r, .007, kalin=.0008); b.kat(k, r, smooth(.09, .05, np.abs(u - .06)) * .25)
            else: b.kat(k, r, smooth(.0065, .001, d) * .45 * (.6 + .4 * gurultu(b.uv[k], 90, 3))); b.dikis(k, d - .0135, t, np.array(r) * 1.05, .0075, kalin=.0009)
    k = b.sec('cizme'); f = (b.P[k] - [AYAK_X, 0, AYAK_Z]) @ IL; e = (b.P[k] - [AYAK_X, 0, AYAK_Z]) @ DI; yy = b.P[k, 1]; b.dikis(k, np.where(yy < .085, f - .094, 9), e, (142, 100, 70), .006, kalin=.0008); b.cizgi(k, np.where(yy < .085, f - .099, 9), .0012, (48, 30, 24), .8, -1.5); b.cizgi(k, np.where(f < 0, yy - .092 - .25 * np.maximum(0, f + .03), 9), .0012, (52, 33, 26), .8, -1.5); b.cizgi(k, np.where((np.abs(e) < .017 + .0) & (f > .02) & (yy > .10), np.abs(e) - .0135, 9), .0010, (50, 32, 25), .7, -1.); b.kat(k, (122, 96, 74), smooth(.075, .025, yy) * (.15 + .35 * smooth(0, .7, gurultu(b.P[k], 60, 8))))
    k = b.sec('taban'); b.renk[k] *= .72; b.cizgi(k, np.abs(b.P[k, 1] - .019), .0011, (132, 96, 68), .6); b.kat(k, (110, 94, 74), .3 * smooth(.012, 0, b.P[k, 1])); b.firca(k, .08, 60)
    k = b.sec('canta'); b.kat(k, (62, 38, 28), smooth(.55, .1, b.ao[k]) * .5)
    # kâğıt, ahşap, ip, metal
    k = b.sec('tomar'); b.firca(k, .07, 34); b.kab[k] += gurultu(b.uv[k], 90, 5) * .8; u, v = b.uv[k].T; yazi = (np.sin(v * 1050) > .72) * (gurultu(np.stack([u * 1.0, np.floor(v * 167)], 1), 190, 6) > -.05) * smooth(.012, .02, u) * (np.isin(b.aid[k], [b.adalar.index('tomar')])); b.kat(k, (122, 92, 58), yazi * .38); d, _ = b.kenar(k, 'ustalt'); b.kat(k, (142, 104, 62), smooth(.012, 0, d) * .5)
    k = b.sec('dal'); b.renk[k] *= (1 + .22 * gurultu(b.uv[k] * [1, .12], 700, 4))[:, None]; b.kab[k] += gurultu(b.uv[k] * [1, .12], 700, 4) * 2
    k = b.sec('bag'); t = np.sin((b.uv[k, 0] * 2.2 + b.uv[k, 1]) * 1900); b.renk[k] *= (1 + .16 * t)[:, None]; b.kab[k] += t
    k = b.sec('sargi'); b.carp(k, 1 - .22 * smooth(.3, .9, np.sin(b.uv[k, 1] * 330 + 3 * gurultu(b.uv[k], 12, 3)))); b.dikis(k, np.sin(b.uv[k, 1] * 165) * .02, b.uv[k, 0], (150, 136, 112), .006, kalin=.0006)
    k = b.sec('metal'); b.renk[k] = PIRINC * (1 + .10 * gurultu(b.P[k], 160, 2) + .06 * gurultu(b.P[k], 420, 3))[:, None] * (.55 + .45 * smooth(.2, .9, b.ao[k]))[:, None]; b.kat(k, (74, 62, 48), smooth(.3, .8, gurultu(b.P[k], 90, 4)) * .5); b.metal[k] = True; b.parlak[k] = .34
    b.carp(np.arange(len(b.x)), (.86 + .14 * smooth(.15, .8, b.ao)))
