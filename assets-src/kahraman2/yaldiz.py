"""Yaldız: altın yıldız, hilal ve zincir parçaları; kumaşa işlenen takımyıldız, hilal ve bordür."""
from dikis import *

ALTIN = np.array([214, 158, 74.])


# ---------- döküm parçalar ----------
def yildiz(c, n, yukari, R, W, kisa=.50, ic=.17, yuk=.16, ad='metal'):
    """Sekiz kollu yıldız: her kolun iki yüzü ayrı ışık alır."""
    n = unit(np.asarray(n, float)); y = unit(np.asarray(yukari, float) - n * (np.asarray(yukari, float) @ n)); x = np.cross(y, n); a = np.arange(17) * TAU / 16; r = np.array([1, ic, kisa, ic] * 4 + [1]) * R; r[[4, 12]] *= .72
    k = c + (np.sin(a) * r)[:, None] * x + (np.cos(a) * r)[:, None] * y; i = np.stack([np.arange(16), np.arange(1, 17)], 1).ravel(); tepe = np.broadcast_to(c + n * R * yuk, (32, 3)); P = np.stack([tepe, k[i] + n * R * .03, k[i] - n * R * .05]); m = yuz(P, ad, W, disari=np.tile(n, (96, 1)), ada='yildiz')
    f = np.cross(P[1] - P[0], np.roll(P[1], -1, 0) - P[0])[::2]; f = unit(f * np.sign((f @ n))[:, None]); q = np.repeat(f, 2, 0); m.N = np.concatenate([q, q, unit(q + .6 * unit(P[1] - c))]); return [m]


def hilal(c, n, acik, R, W, kalin=.36, ad='metal'):
    """acik: hilalin açık yanının yönü."""
    n = unit(np.asarray(n, float)); x = unit(np.asarray(acik, float) - n * (np.asarray(acik, float) @ n)); y = np.cross(n, x); a = np.linspace(.62, TAU - .62, 15); s = np.sin((a - .62) / (TAU - 1.24) * np.pi); r = R * (1 - kalin * .55 * s)
    return [boru(c + (np.cos(a) * r)[:, None] * x * .95 + (np.sin(a) * r)[:, None] * y, R * kalin * (.10 + .75 * s), 7, ad, W, ada='hilal', ust=n)]


def zincir(yol, r, W, bakla=.011, ad='metal'):
    yol = np.asarray(yol, float); L = np.linalg.norm(np.diff(yol, axis=0), axis=1).sum(); n = max(int(L / bakla) * 2 + 1, 5); p = spline(yol, n); return [boru(p, np.where(np.arange(n) % 2, r, r * .42), 5, ad, W, ada='zincir')]


# ---------- işleme ----------
def ort(uz, yari): return smooth(yari * 1.2, yari * .55, np.abs(uz))
def yol_m(q, yol, yari, uc=1., n=28):
    """Yoldan geçen çizginin örtüsü."""
    yol = np.asarray(yol, float); yol = spline(yol, n) if len(yol) > 2 else yol; m = np.zeros(len(q)); o = np.where(((q > yol.min(0) - yari * 2) & (q < yol.max(0) + yari * 2)).all(1))[0]; g = len(yol) - 1
    for j in range(g):
        p, d = yol[j], yol[j + 1] - yol[j]; t = np.clip(((q[o] - p) @ d) / (d @ d + 1e-12), 0, 1); r = np.hypot(*(q[o] - p - t[:, None] * d).T); m[o] = np.maximum(m[o], ort(r, yari * (1 - (1 - uc) * np.abs(2 * (j + t) / g - 1) ** 2)))
    return m


def yildiz_m(q, c, R, kisa=.55, kol=.42):
    """Işıyan yıldızın örtüsü."""
    x, y = np.abs((q - np.asarray(c, float)).T) / R; f = lambda a, b, k: (a / k) ** kol + (b / k) ** kol; e = np.minimum(f(x, y, 1), f(np.abs(x - y) * .7071, (x + y) * .7071, kisa)); return smooth(1.05, .93, e)


def hilal_m(q, c, R, acik=(1, 0), kay=.42, ic=.86):
    d = q - np.asarray(c, float); a = unit(np.asarray(acik, float)); return smooth(R, R * .94, np.hypot(*d.T)) * smooth(R * ic * .94, R * ic, np.hypot(*(d - a * R * kay).T))


def takim(q, noktalar, yari=.0013, R=.013, bos=.012):
    """Takımyıldız: yıldızlar ve aralarında ışığa değmeyen çizgiler."""
    p = np.asarray(noktalar, float); m = np.zeros(len(q))
    for j, c in enumerate(p):
        m = np.maximum(m, yildiz_m(q, c, R * (1.25 if j % 3 == 1 else .85)))
        if j: d = unit(c - p[j - 1]); m = np.maximum(m, yol_m(q, [p[j - 1] + d * bos * .6, c - d * bos * .6], yari))
    return m


def sarmal(q, c, R, tur=1.1, yon=1, don=0., yari=.0011):
    t = np.linspace(0, 1, 16); a = don + yon * t * tur * TAU; r = R * (1 - .80 * t); return yol_m(q, np.asarray(c, float) + np.stack([np.cos(a) * r, np.sin(a) * r], 1), yari, .6, 30)


def bordur(d, t, ic=.0215, genlik=.0042, adim=.060, yari=.0010):
    """Kenar boyunca kıvrılan ince dal: iki ters dalga ve aralarda nokta."""
    f = t / adim * TAU; nok = np.hypot((((t / adim) % .5) - .25) * adim, d - ic) - .0011; kes = smooth(.02, .10, np.abs(((t / adim / 2) % 1) - .5)); return np.maximum(np.maximum(ort(d - ic - genlik * np.sin(f), yari), ort(d - ic + genlik * np.sin(f) * .8, yari * .8)) * kes, smooth(.0009, 0, nok))


def yola_uz(q, yol):
    """Kırık çizgiye uzaklık ve çizgi boyunca yol [m]."""
    uz = np.full(len(q), 9.); t0 = np.zeros(len(q)); s = 0.
    for p, r in zip(yol[:-1], yol[1:]):
        d = r - p; n = np.hypot(*d); o = np.where(((q > np.minimum(p, r) - .05) & (q < np.maximum(p, r) + .05)).all(1))[0]; t = np.clip(((q[o] - p) @ d) / (n * n + 1e-12), 0, 1); e = np.hypot(*(q[o] - p - t[:, None] * d).T); k = e < uz[o]; uz[o[k]] = e[k]; t0[o[k]] = s + t[k] * n; s += n
    return uz, t0


def isle(b, k, m, renk=ALTIN, kab=2.):
    """Örtüyü altınla doldurur: ipliğin tonu oynar, kabarıktır, metal parlar."""
    m = np.clip(m, 0, 1); b.kat(k, renk * (1 + .16 * gurultu(b.P[k], 70, 6) + .08 * gurultu(b.uv[k], 700, 3))[:, None], m); b.kab[k] += kab * m; o = m > .5; b.metal[k[o]] = True; b.parlak[k[o]] = .33


def biye(b, k, d, en=.0085):
    """Kenarı dolanan altın şerit ve gölge payı."""
    s = smooth(en, en * .88, d) * (d > -.004); b.renk[k] *= (1 - .35 * smooth(en + .0035, en, d) * (d > en * .8))[:, None]; isle(b, k, s, ALTIN * .97, 2.6)
