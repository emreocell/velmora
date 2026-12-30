"""Dördüncü kademe, pelerinli Gökçizer: gece astarlı uzun pelerin, hilal iğneli omuz örtüsü, yıldızlı omuzluk, çanta, püsküllü kuşak. Ölçüler k02 resminden."""
from cirak import AYAK_X, AYAK_Z, BEL_W, DI, IL, canta, gomlek, omuz_w, pantolon, pelerin_ag, yaka
from dikis import *
from gezgin import KATLI, KONC_YATIK, Y, eldiven, kollar, kusak, omuzluk
from gokcizer import ALTIN, DERI, GRI, KIZIL, baklava, ceket, cizmeler, deri_boya, dikyaka, etek_isle, etekler, icetekler, kolluk_isle, kolluklar, kumas_boya, kusak_boya, metal_boya, omuz_isle, sarkac, yuzde
from yaldiz import *

UCLAR = (('uc1', -.104, -.150, .700, .046, .060), ('uc2', -.158, -.132, .600, .048, .076))
ETEK_UCU = [(0, .610), (.20, .570), (.42, .470), (.56, .425), (.72, .455), (.88, .520), (1, .545)]
ETEK_YILDIZLARI = (((.10, .185), (.22, .215), (.33, .25)), ((.06, .11), (.18, .155), (.30, .145), (.36, .10)), ((.48, .30), (.56, .20), (.66, .15), (.74, .22)), ((.80, .32), (.88, .22), (.95, .15)))
# pelerinin eteği: önde kısa, yanda sarkan sivri uç, arkada ters V yırtmaç (enine pay, yükseklik)
PEL_UST, PEL_ALT, PEL_DUZ = 1.285, .150, .41
PEL_UCU = [(0, .400), (.07, .360), (.14, .265), (.20, .170), (.235, .150), (.28, .215), (.34, .310), (.40, .365), (.445, .390), (.499, .770), (.501, .770), (.555, .390), (.60, .365), (.66, .310), (.72, .215), (.765, .150), (.80, .170), (.86, .265), (.93, .360), (1, .400)]


def dugmeler():
    """Hilal ve çubuk ilikler."""
    out = []
    for y in (1.219, 1.161, 1.103): c = yuzde(.006, y, .0125); n = unit((c - [0, y, .02])); out += hilal(c, n, (-1, .1, 0), .0155, ust_w); p = [yuzde(x, y - .001 + .002 * i, .0135) for i, x in enumerate((-.010, -.022, -.034, -.044))]; out.append(boru(spline(p, 7), [.0020, .0032, .0024, .0030, .0024, .0036, .0022], 7, 'metal', ust_w, ada='cubuk', ust=n))
    return out


def igne():
    """Örtüyü tutan büyük hilal, omuzluğa giden kısa zincir ve göğse sarkan iki zincir."""
    W = tek_gogus; c = Y(-.012, 1.292, -.126); n = unit(Y(-.06, .22, -1)); out = hilal(c, n, (-1, .35, 0), .030, W, .40) + [boru(spline([c + [-.010, 0, .002], c + [-.026, -.001, .003], c + [-.040, .001, .010], c + [-.054, .004, .020]], 7), [.0022, .0036, .0022, .0040, .0022, .0032, .0024], 7, 'metal', W, ada='cubuk')]
    for sark, z in ((.046, 0), (.060, .003)): a, b = c + [-.014, -.020, .004], Y(-.108, 1.236, -.094); t = np.linspace(0, 1, 7); p = a + (b - a) * t[:, None]; p[:, 1] -= sark * 4 * t * (1 - t) * .8; p[:, 2] = np.minimum(p[:, 2], [yuzde(np.clip(x, -.10, .1), y, .019)[2] for x, y in p[:, :2]]) - z; out += zincir(p, .0029, W, .0130)
    return out


def tek_gogus(p): return {'chest': np.ones(len(p))}


def kemer():
    p, d = kusak_yolu(.956, .1300, -.1235, .0900, egim=-.022, faz=-.05); out = [serit(p, d, .026, .0048, 'kemer', BEL_W, kabarik=.1)]; return out + toka(Y(.014, .9600, -.1300), Y(1, .16, .05), Y(.05, 0, -1), .044, .040, .0056, BEL_W)


def canta_askisi():
    """Göğsü çapraz inen ince işlemeli kayış."""
    p = spline([yuzde(.010, 1.180, .012), yuzde(.026, 1.140, .0125), yuzde(.046, 1.092, .014), yuzde(.062, 1.050, .024), Y(.090, .985, -.128)], 17); return [serit(p, unit((p - [0, 1.1, .03]) * [1, .1, 1]), .0145, .0038, 'askiince', ust_w, kabarik=.1)]


ORTU = np.array([     # sağ yarı: iğneden omuzu dolanıp sırtın ortasına; her sütun boyundan uca
    [(-.012, 1.300, -.104), (-.010, 1.290, -.108), (-.006, 1.280, -.110), (-.002, 1.270, -.111), (.002, 1.262, -.112)], [(.004, 1.312, -.090), (.018, 1.296, -.101), (.034, 1.274, -.109), (.052, 1.250, -.112), (.070, 1.226, -.114)],
    [(.030, 1.326, -.060), (.058, 1.308, -.082), (.088, 1.274, -.097), (.116, 1.232, -.103), (.142, 1.190, -.106)], [(.050, 1.338, -.028), (.099, 1.325, -.046), (.148, 1.286, -.060), (.188, 1.226, -.070), (.222, 1.156, -.078)],
    [(.058, 1.344, .012), (.122, 1.331, .011), (.182, 1.292, .012), (.246, 1.214, .014), (.302, 1.122, .016)], [(.050, 1.347, .046), (.108, 1.331, .066), (.160, 1.288, .086), (.212, 1.210, .100), (.256, 1.108, .108)],
    [(.028, 1.348, .066), (.068, 1.324, .100), (.104, 1.268, .124), (.134, 1.180, .140), (.158, 1.075, .150)], [(.0, 1.348, .073), (.0, 1.318, .110), (.0, 1.248, .134), (.0, 1.150, .150), (.0, 1.040, .160)]])


def ortu():
    """Omuz örtüsü: iğneden iki omuza dolanır, dirseğe iner."""
    sol = ORTU[:-1][::-1].copy(); sol[..., 0] *= -1; sol[-2:, :, 0] -= .024; ag = ag_yuzeyi(np.concatenate([ORTU, sol]).transpose(1, 0, 2), 9, 29)
    kiv = lambda u, v: .0060 * np.sin(v * 15 + 1.2 + 2.5 * u) * (np.exp(-(u / .16) ** 2) + .8 * np.exp(-((1 - u) / .14) ** 2)) + (.0045 * np.sin(u * 11 * TAU + .4) + .0025 * np.sin(u * 6.3 * TAU + 1.)) * smooth(.2, 1, v)
    return Kumas('omuz', ag, omuz_w, 'omuz', 17, 49, kivrim=kiv, t=.0040, disa=(0, 1, .01), sabit=2)


def pelerin_dugum():
    ag = pelerin_ag(PEL_UST, PEL_ALT, 17, 21, 1.03, 1.0); y = ag[..., 1]; yay = smooth(.62, .16, y); ag[..., 0] *= 1 + .20 * yay; ag[..., 2] += (.050 * smooth(1.0, .70, y) + .035 * yay) * np.cos(np.linspace(-1, 1, 21) * 1.2) + .02 * yay * np.abs(np.linspace(-1, 1, 21)); return ag


def pelerin():
    W = lambda p: {'chest': smooth(.95, 1.2, p[:, 1]) * .7 + .3, 'spine': (1 - smooth(.95, 1.2, p[:, 1])) * .7}
    kiv = lambda u, v: (.0110 * np.sin(u * 6.5 * TAU + .3) + .0050 * np.sin(u * 10.9 * TAU + 1.0 + v)) * smooth(.10, .5, v) * (1 - .4 * smooth(.6, 1, v)); return Kumas('pelerin', pelerin_dugum(), W, 'pelerin', 28, 65, etek=lambda u: (PEL_UST - np.interp(u, *zip(*PEL_UCU))) / (PEL_UST - PEL_ALT), kivrim=kiv, t=.0042, disa=(0, 1, .0), duz=PEL_DUZ)


def buyut(ms, c, k):
    """Omuzluğu örtünün üstüne çıkarır."""
    for m in ms: m.P = c + (m.P - c) * k
    return ms


def yap(sadelestir=None):
    e = []; k = pantolon(.93, (.318, .040, AYAK_X - KONC_YATIK)); e += [k, ayna(k, 'pantolon_l')]
    for m in [*cizmeler(.25), *kollar(False, .26), *kolluklar(False), eldiven()]: e += [m, ayna(m)]
    g = kirp(gomlek(), lambda c: (c[:, 1] < 1.235) | (np.abs(c[:, 0]) > .085) | (c[:, 2] > .0)); ks, uc = kusak(UCLAR); gor = lambda c: (c[:, 2] > .02) & (c[:, 1] > 1.06) & (np.abs(c[:, 0]) < .062)      # pelerinin altında kalan sırt
    e += [g, yaka(), kirp(ceket(), gor), dikyaka(1.25), *dugmeler(), *igne(), *ks, *kemer(), *canta(), *canta_askisi(), *sarkac(), *buyut(omuzluk(lambda c, n, y, W: yildiz(c + n * .002, n, y, .046, W, .55)), Y(-.095, 1.225, .020), 1.14)]
    return e, [*etekler(ETEK_UCU, ((.24, .46), (.60, .60)), .10, bol=.80), *icetekler(.705, .90, lambda u: 1 - .012 * np.sin(u * 9)), *uc, ortu(), pelerin()]


# ---------- boya ----------
GECE, KOYU, SIYAH, CIZ, ELDIVEN = [np.array(c, float) for c in ((33, 35, 88), (40, 38, 55), (66, 50, 43), (54, 49, 64), (50, 45, 52))]
RENKLER = {('pelerin', 'omuz', 'dikyaka'): GECE, ('ceket', 'ceketkol', 'eteksag', 'eteksol'): KOYU, ('gomlek', 'yaka', 'icyen', 'icetek_r', 'icetek_l'): GRI, ('kusak', 'kusakuc1', 'kusakuc2'): KIZIL, ('pantolon',): SIYAH, ('kemer', 'askiince', 'aski', 'kolluk', 'omuzalt', 'omuzust', 'canta', 'cantakapak', 'cantadil', 'kayis'): DERI, ('eldiven',): ELDIVEN, ('cizme', 'taban', 'cizmekol'): CIZ}
YOGUN = {'omuzust': 1.3, 'kolluk': 1.25, 'pelerin': .82, 'pantolon': .8, 'dikyaka': 1.2}


def pelerin_isle(b):
    """Sırtta hilal ve yıldız, ondan eteğe inen ışıklı yaylar, kenarda çift bordür."""
    k = b.sec('pelerin'); u, v = (b.uv[k] / b.o[k]).T; uc = np.interp(u, *zip(*PEL_UCU)); orta = PEL_UST - PEL_DUZ * (PEL_UST - PEL_ALT); y = np.where(v < PEL_DUZ, PEL_UST - v * (PEL_UST - PEL_ALT), orta - (v - PEL_DUZ) / (1 - PEL_DUZ) * (orta - uc)); ag = pelerin_dugum(); L = lambda y: np.interp(-y, -ag[:, 0, 1], np.linalg.norm(np.diff(ag, axis=1), axis=2).sum(1)); duz = lambda u, y: np.stack([(.5 - u) * L(y), y], -1)
    q = duz(u, y); a = np.abs(q * [1, 1]); g = np.linspace(0, 1, 161); on = np.linspace(PEL_UST, .40, 8); g = np.unique(np.concatenate([g, [p for p, _ in PEL_UCU]])); d, t = yola_uz(q, np.concatenate([duz(np.zeros(8), on), duz(g, np.interp(g, *zip(*PEL_UCU))), duz(np.ones(8), on[::-1])]))
    m = np.maximum.reduce([hilal_m(q, (0, .885), .098, (.75, -.65), .30, .90), yildiz_m(q, (.012, .865), .062, .58), hilal_m(q, (.0, .885), .112, (-.9, .3), .10, .985)])
    yaylar = (((.0, 1.045), (.085, 1.010), (.135, .900), (.215, .780), (.26, .640)), ((.055, .770), (.100, .690), (.165, .620), (.235, .560), (.285, .450)), ((.045, .760), (.085, .640), (.125, .520), (.150, .420)), ((.130, .905), (.150, .760), (.165, .640), (.200, .500), (.225, .360)), ((.27, .62), (.30, .50), (.305, .38), (.29, .27)))
    for p in yaylar: m = np.maximum(m, yol_m(a, p, .0017, .55, 40))
    for c, r in (((.135, .900), .017), ((.215, .780), .022), ((.165, .620), .025), ((.235, .560), .020), ((.125, .520), .022), ((.285, .450), .018), ((.200, .500), .018), ((.150, .420), .018), ((.300, .380), .016), ((.225, .360), .020), ((.060, 1.030), .010), ((.26, .64), .014), ((.33, .60), .016), ((.35, .45), .018), ((.32, .30), .016)): m = np.maximum(m, yildiz_m(a, c, r))
    r = np.random.default_rng(11)
    for _ in range(90): m = np.maximum(m, yildiz_m(q, (r.uniform(-.40, .40), r.uniform(.25, 1.15)), r.uniform(.0028, .0060), .8, .8))
    isle(b, k, np.maximum(m * smooth(.012, .022, d), bordur(d, t, .024, .0055, .080, .0013))); b.cizgi(k, d - .0155, .0009, ALTIN * .85, .85, .6); biye(b, k, d, .0105)


def ortu_isle(b):
    k = b.sec('omuz'); w, h = b.o[k].T; q = np.stack([b.uv[k, 0], h - b.uv[k, 1]], 1); W, H = w[0], h[0]; d, t = b.kenar(k, 'altsagsol'); m = np.zeros(len(k)); x = lambda p: [(a * W, e * H) for a, e in p]
    for s in (0, 1):
        for p in (((.03, .62), (.10, .50), (.17, .52), (.24, .36), (.31, .40)), ((.05, .30), (.13, .24), (.20, .20), (.30, .19), (.40, .22)), ((.12, .78), (.20, .76), (.27, .66))): m = np.maximum(m, takim(q, x([(1 - a if s else a, e) for a, e in p]), .0013, .013))
    r = np.random.default_rng(5)
    for _ in range(50): m = np.maximum(m, yildiz_m(q, (r.uniform(0, 1) * W, r.uniform(.12, 1) * H), r.uniform(.0026, .0055), .8, .8))
    isle(b, k, m * smooth(.010, .016, d)); b.cizgi(k, d - .0125, .0008, ALTIN * .85, .8, .6); biye(b, k, d, .0085)


def boya(b, sahne):
    ton = lambda r: [r * k for k in (.78, 1, 1.25)]; b.izdusur('k02', sahne, {a: (ton(r), 10) for adlar, r in RENKLER.items() for a in adlar})
    for adlar, r in RENKLER.items(): b.kapla(b.sec(*adlar), r)
    kumas_boya(b, ('ceket', 'dikyaka', 'ceketkol', 'eteksag', 'eteksol', 'pelerin', 'omuz'), ('gomlek', 'yaka', 'icyen', 'icetek_r', 'icetek_l'), ('kusak', 'kusakuc1', 'kusakuc2')); deri_boya(b, ('kemer', 'askiince', 'aski', 'kolluk', 'eldiven', 'omuzalt', 'omuzust', 'cizme', 'cizmekol', 'canta', 'cantakapak', 'cantadil', 'kayis')); kusak_boya(b, ())
    i = b.sec('pelerin', 'omuz'); b.renk[i] *= (1 + .20 * gurultu(b.uv[i] * [1, .16], 34, 5))[:, None] * np.array([1.06, 1., .97]) ** gurultu(b.uv[i] * [1, .3], 12, 8)[:, None]      # boyuna dalgalanan boya
    for ad in ('eteksag', 'eteksol'): etek_isle(b, ad, ETEK_YILDIZLARI, (((.97, .50), (.955, .34), (.965, .16)),), ())
    pelerin_isle(b); ortu_isle(b); kolluk_isle(b); omuz_isle(b); baklava(b, [(.098 + dx, .60 - .075 * i) for i in range(3) for dx in (0,)] + [(.056, .5625), (.140, .5625), (.056, .4875), (.140, .4875)], .042, .0375, (120, 84, 62))
    k = b.sec('dikyaka'); d, t = b.kenar(k, 'ustsagsol'); biye(b, k, d - KATLI - .018, .0068); w, h = b.o[k].T; q = np.stack([b.uv[k, 0], h - b.uv[k, 1]], 1); isle(b, k, np.maximum.reduce([yildiz_m(q, (w[0] / 2 + s * (w[0] / 2 - .060), .032), .013) for s in (1, -1)]))
    k = b.sec('ceket'); x, y, z = b.P[k].T; q = np.stack([np.abs(x), y], 1); isle(b, k, np.where(z < 0, np.maximum(ort(x - .010, .0016), yol_m(q, [(.080, 1.255), (.070, 1.150), (.062, 1.030)], .0009) * .8), 0)); b.kat(k, GRI, (z < 0) * smooth(.012, .016, x) * smooth(.046, .043, x + .10 * np.maximum(y - 1.2, 0) - .12 * np.maximum(1.2 - y, 0)) * .75); isle(b, k, np.where(z < 0, ort(x + .10 * np.maximum(y - 1.2, 0) - .12 * np.maximum(1.2 - y, 0) - .046, .0012), 0))
    k = b.sec('icyen'); w, h = b.o[k].T; q = b.uv[k, 0] / .028; orta = h * .55; e = b.uv[k, 1] - orta; f = (q % 1 - .5) * .028; isle(b, k, np.maximum(ort(np.abs(e) - .0080, .0009), np.maximum(ort(np.hypot(f, e) - .0052, .0010), ort(e - .006 * np.sin(q * TAU), .0008))))
    for ad in ('icetek_r', 'icetek_l'):
        k = b.sec(ad); d, t = b.kenar(k, 'alt'); f = (t / .030 % 1 - .5) * .030; isle(b, k, np.maximum.reduce([ort(d - .006, .0010), ort(d - .013 - .010 * np.cos(f / .030 * np.pi) ** 2, .0009), smooth(.0030, .0022, np.hypot(f, d - .031))]) * .9)
    for ad in ('kusakuc1', 'kusakuc2'):       # yıldız ve püskül
        k = b.sec(ad); u, v = b.uv[k].T; w, h = b.o[k].T; e = h - v; puskul = smooth(.030, .028, e); b.kat(k, ALTIN * .92, puskul); b.renk[k] *= (1 - .45 * puskul * smooth(.2, .9, np.abs(np.sin(u * np.pi / .0042))))[:, None]; b.kab[k] += 2 * puskul * np.abs(np.sin(u * np.pi / .0042)); isle(b, k, np.maximum.reduce([ort(e - .033, .0016), ort(e - .044, .0008), yildiz_m(np.stack([u - w / 2, e], 1), (0, .078), .020)]))
    k = b.sec('kemer', 'askiince'); d, t = b.kenar(k, 'ustalt'); isle(b, k, np.maximum(ort(d - .0024, .0009), smooth(.0022, .0014, np.hypot((t / .018 % 1 - .5) * .018, d - b.o[k, 1] * .5)) * .9), ALTIN * .85, 1.2)
    k = b.sec('cantakapak'); d, t = b.kenar(k, 'altsagsol'); b.dikis(k, d - KATLI - .006, t, (160, 112, 72), .006, .55); b.kat(k, (120, 86, 64), smooth(.006, .001, d - KATLI) * .5)
    k = b.sec('cizmekol'); d, t = b.kenar(k, 'altsagsol'); isle(b, k, ort(d - KATLI - .004, .0014)); k = b.sec('cizme'); p = b.P[k] - [AYAK_X - KONC_YATIK, 0, AYAK_Z]; f, g, yy = p @ IL, p @ DI, b.P[k, 1]; q = np.stack([np.abs(g), yy], 1); isle(b, k, np.maximum.reduce([yol_m(q, [(0, .120), (.012, .140), (.0, .160), (.013, .182), (0, .205), (.010, .232)], .0013, .8), yildiz_m(q, (0, .182), .012), yildiz_m(q, (0, .134), .009), ort(np.abs(g), .0008) * ((yy > .115) & (yy < .24))]) * (yy > .108)); b.cizgi(k, np.where(yy < .085, f - .080, 9), .0012, (26, 24, 36), .8, -1.5); k = b.sec('taban'); b.renk[k] *= .75; b.firca(k, .08, 60)
    metal_boya(b); b.carp(np.arange(len(b.x)), (.86 + .14 * smooth(.15, .8, b.ao)))
