"""Boya: parçaları atlasa dizer, hedef resmi görünen yüzlere izdüşürür, boş kalanı çevresinden doldurup üstünü elle boyar."""
import os
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from araclar import gurultu, smooth, unit, spline
from ag import merge
from ara import KOK, yerlestir
from tarama import derin, tara, yay

REF = os.path.join(KOK, 'docs', 'ref', 'donanim'); PAY = 5
# resim: dosya, piksel/metre, taban, ön eksen, yan eksen (karakterin solu), arka eksen
RESIM = dict(k01=('k01-gokcizer-takim', 487, 828, 233, 850, 1253), k02=('k02-gokcizer-pelerinli', 474, 808, 232, 890, 1283), k03=('k03-cirak', 885.5, 1488, 458, 1684, 2278), k04=('k04-gezgin', 872, 1479, 429, 1645, 2300))
YON = dict(on=np.array([0, 0, -1.]), yan=np.array([-1., 0, 0]), arka=np.array([0, 0, 1.]))


def lab(c): return cv2.cvtColor(np.asarray(c, np.float32).reshape(-1, 1, 3) / 255, cv2.COLOR_RGB2LAB).reshape(-1, 3)
def rgb(c): return cv2.cvtColor(np.asarray(c, np.float32).reshape(-1, 1, 3), cv2.COLOR_LAB2RGB).reshape(-1, 3) * 255



def ornek(im, x, y):
    """Resmi dağınık noktalarda okur (cv2 tek boyutu 32767'de sınırlar)."""
    n = len(x); G = 4096; d = lambda a: np.pad(np.asarray(a, np.float32) - .5, (0, -n % G)).reshape(-1, G); return cv2.remap(im, d(x), d(y), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(-1, 3)[:n]



def zemin_mi(im, pay=5):
    """Resmin düz zemini ve figürün dış çizgisi."""
    k = cv2.GaussianBlur(im.astype(np.uint8).copy(), (0, 0), 1); h, w = k.shape[:2]; m = np.zeros((h + 2, w + 2), np.uint8)
    for p in ((2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3), (w // 2, 2)): cv2.floodFill(k, m, p, 0, (3,) * 3, (3,) * 3, 4 | (1 << 8) | cv2.FLOODFILL_MASK_ONLY)
    return cv2.dilate(m[1:-1, 1:-1], np.ones((pay, pay), np.uint8)) > 0


class Boya:
    def __init__(s, ms, boy=2048, yogunluk={}):
        s.ms, s.S = ms, boy; ilk = {}
        for m in ms: ilk.setdefault(m.ada, m)
        s.adalar = list(ilk); k = [yogunluk.get(ilk[a].part, 1.) for a in s.adalar]; yer, s.ppm = yerlestir([(ilk[a].olcu[0] * q, ilk[a].olcu[1] * q) for a, q in zip(s.adalar, k)], PAY, boy, boy); s.yer = dict(zip(s.adalar, yer))
        for m in ms:
            x, y, w, h, d = s.yer[m.ada]; m.uv0 = m.UV; u, v = (m.UV[:, 1], m.UV[:, 0]) if d else (m.UV[:, 0], m.UV[:, 1]); m.UV = np.stack([(x + u * w) / boy, (y + v * h) / boy], 1)
        # her adayı ilk parçası boyar; kumaşın kenar şeridi aynı adanın üstüne düşer
        s.tek = [ilk[a] for a in s.adalar]; P, N, UV, ao, T = merge(s.tek); kim, A, _ = tara(UV * boy, T, boy, boy); s.dolu = kim >= 0; s.y, s.x = np.nonzero(s.dolu); al = lambda V: yay(kim, A, T, V)[s.dolu]
        s.P, s.N, s.ao = al(P), unit(al(N)), al(ao); s.uv = al(np.concatenate([m.uv0 * m.olcu for m in s.tek])); s.o = al(np.concatenate([np.tile(m.olcu, (len(m.P), 1)) for m in s.tek])); s.golge = al(np.concatenate([np.broadcast_to(getattr(m, 'golge', 1.), len(m.P)) for m in s.tek]))
        s.adlar = sorted({m.part for m in s.tek}); s.pid = np.concatenate([np.full(len(m.T), s.adlar.index(m.part)) for m in s.tek])[kim[s.dolu]]; s.aid = np.concatenate([np.full(len(m.T), i) for i, m in enumerate(s.tek)])[kim[s.dolu]]
        n = len(s.x); s.renk = np.zeros((n, 3), np.float32); s.kab = np.zeros(n, np.float32); s.parlak = np.full(n, .15, np.float32); s.metal = np.zeros(n, bool); s.izd = np.zeros((n, 3), np.float32); s.guven = np.zeros(n, np.float32)

    def sec(s, *adlar): return np.where(np.isin(s.pid, [s.adlar.index(a) for a in adlar if a in s.adlar]))[0]
    def ada(s, ad): return np.where(s.aid == s.adalar.index(ad))[0]

    # ---------- resimden ----------
    def izdusur(s, resim, sahne, palet, gorunus=('on', 'yan', 'arka'), hata=.010):
        """palet: parça → izinli renkler [(r, g, b)], uzaklık. Başka parçanın rengi düşen nokta alınmaz."""
        ad, ppm, taban, *eks = RESIM[resim]; img = cv2.imread(os.path.join(REF, ad + '.jpg'))[..., ::-1]; zemin = zemin_mi(img); img = cv2.bilateralFilter(img.astype(np.uint8), 5, 18, 3).astype(np.float32); H = img.shape[0]; en = int(ppm * .74); P, N, _, _, T = merge(sahne); parca = sorted({m.part for m in sahne} | set(s.adlar)); pid = np.concatenate([np.full(len(m.T), parca.index(m.part)) for m in sahne])
        esle = np.array([parca.index(a) for a in s.adlar])[s.pid]; yan = lambda q, g: {'on': -q[:, 0], 'yan': q[:, 2], 'arka': q[:, 0]}[g]

        def bir(g):
            e = eks[('on', 'yan', 'arka').index(g)]; d = YON[g]; X = np.stack([yan(P, g) * ppm + en / 2, taban - P[:, 1] * ppm], 1); kim, _, D = derin(X, T, -(P @ d), en, H); pm = np.where(kim >= 0, pid[kim], -1).astype(np.int16); k = np.ones((5, 5), np.uint8); ayni = (cv2.erode(pm, k) == pm) & (cv2.dilate(pm, k) == pm)
            q, n = s.P.copy(), s.N.copy()
            if g == 'yan': t = q[:, 0] > 0; q[t] *= [-1, 1, 1]; n[t] *= [-1, 1, 1]
            x, y = yan(q, g) * ppm + en / 2, taban - q[:, 1] * ppm; i, j = np.clip(np.round(y - .5).astype(int), 0, H - 1), np.clip(np.round(x - .5).astype(int), 0, en - 1); gor = ayni[i, j] & (pm[i, j] == esle) & (np.abs(-(q @ d) - D[i, j]) < hata) & (x > 1) & (x < en - 1)
            c = ornek(img, x + e - en / 2, y); dis = zemin[i, np.clip(np.round(x + e - en / 2 - .5).astype(int), 0, img.shape[1] - 1)]; return c, gor * ~dis * np.clip(n @ d - .12, 0, 1) ** 2
        with ThreadPoolExecutor(3) as h: hep = list(h.map(bir, gorunus))
        for c, w in hep:
            L = lab(c); uy = np.zeros(len(w), np.float32)
            for a, (renkler, uz) in palet.items():
                i = s.sec(a)
                if len(i): uy[i] = smooth(uz, uz * .7, np.min([np.sqrt((((L[i] - q) * [.45, 2., 2.]) ** 2).sum(1)) for q in lab(renkler)], 0))
            w = w * uy; s.izd += c * w[:, None]; s.guven += w
        return s

    def kapla(s, i, renk, esik=.15, asin=5):
        """İzdüşen rengi alır, boşlukları adanın içinden çek-it yöntemiyle doldurur; hiç yoksa verilen renge döner."""
        renk = np.asarray(renk, np.float32)
        for a in np.unique(s.aid[i]):
            k = i[s.aid[i] == a]; x0, y0 = s.x[k].min(), s.y[k].min(); w, h = s.x[k].max() - x0 + 1, s.y[k].max() - y0 + 1; g = np.zeros((h, w), np.float32); c = np.zeros((h, w, 3), np.float32); yy, xx = s.y[k] - y0, s.x[k] - x0; gv = s.guven[k]; q = smooth(esik * .3, esik * 2, gv); g[yy, xx] = q; t = min(asin * s.S // 1024, min(w, h) // 6)
            if t > 1: g = np.minimum(g, cv2.erode(g, np.ones((t, t))))        # tek tük ve kenardaki noktalar kir taşır
            c[yy, xx] = s.izd[k] / np.maximum(gv, 1e-6)[:, None] * g[yy, xx, None]; say = g.sum()
            if say < 40: s.renk[k] = renk; continue
            ort = c.sum((0, 1)) / g.sum(); duz, agir = np.zeros_like(c), np.zeros_like(g); 
            for sg in (3, 9, 27, 70):
                gg = cv2.GaussianBlur(g, (0, 0), sg); cc = cv2.GaussianBlur(c, (0, 0), sg) / np.maximum(gg, 1e-5)[..., None]; pay = (1 - agir) * smooth(.02, .22, gg); duz += cc * pay[..., None]; agir += pay
            duz += (.5 * ort + .5 * renk) * (1 - agir)[..., None]; f = c + duz * (1 - g)[..., None]; s.renk[k] = f[yy, xx]
        return s

    # ---------- elle ----------
    def carp(s, i, k): s.renk[i] *= np.asarray(k, np.float32) if np.ndim(k) != 1 or len(np.atleast_1d(k)) == 3 else np.asarray(k, np.float32)[:, None]
    def kat(s, i, renk, a): a = np.clip(np.asarray(a, np.float32), 0, 1); s.renk[i] = s.renk[i] * (1 - a[:, None]) + np.asarray(renk, np.float32) * a[:, None]

    def firca(s, i, guc=.06, sik=26, uzun=(1, .28), tohum=1):
        """Fırça izi: yöne uzamış lekeler, açıklar sıcak, koyular soğuk."""
        q = s.uv[i] * np.asarray(uzun); w = gurultu(s.P[i], 9, tohum + 5)[:, None] * .012; n = .6 * gurultu(q + w, sik, tohum) + .4 * gurultu(q + w, sik * 2.6, tohum + 1); m = gurultu(s.P[i], 7, tohum + 2); s.renk[i] *= 1 + (guc * n)[:, None] + (guc * .8 * m)[:, None] * np.array([1.25, 1., .6]); s.kab[i] += n * .15 * guc / .06

    def dokuma(s, i, sik=520, guc=.035, tohum=3):
        """Kumaş ipliği: çapraz iki yön ve kalınlaşan iplikler."""
        u, v = s.uv[i].T; k = 1 + .5 * gurultu(s.uv[i] * [1, .06], sik * .35, tohum) + .5 * gurultu(s.uv[i] * [.06, 1], sik * .35, tohum + 1); d = np.sin(u * sik * 3.1) * np.sin(v * sik * 3.1) * .5 * k + .5 * gurultu(s.uv[i], sik, tohum + 2); s.renk[i] *= (1 + guc * d)[:, None]; s.kab[i] += d * .22

    def deri(s, i, sik=230, guc=.05, tohum=4):
        """Deri tanesi, yıpranmış açık lekeler ve ince çatlaklar."""
        n = gurultu(s.uv[i], sik, tohum); c = np.abs(gurultu(s.uv[i], 60, tohum + 1)); catlak = smooth(.05, .0, c) * smooth(.1, .5, gurultu(s.P[i], 24, tohum + 2)); asin = smooth(.25, .8, gurultu(s.P[i], 38, tohum + 3)); s.renk[i] *= (1 + guc * n - .16 * catlak)[:, None] * (1 + asin[:, None] * [.16, .13, .10]); s.kab[i] += .25 * n - .8 * catlak; s.parlak[i] = np.clip(s.parlak[i] + .10 * n, .05, .48)

    def cizgi(s, i, uz, yari, renk, a=1., kab=0.):
        """uz: çizgiye uzaklık [m]."""
        k = smooth(yari, yari * .45, np.abs(uz)) * a; s.kat(i, renk, k); s.kab[i] += kab * k

    def dal(s, i, q, yol, yari, renk, uc=.35, a=1., kab=1.8):
        """İşleme ya da oyma dal: q düzleminde [m] yoldan geçen, ucuna doğru incelen çizgi."""
        yol = spline(np.asarray(yol, float), 28); pay = yari * 4; o = np.where(((q > yol.min(0) - pay) & (q < yol.max(0) + pay)).all(1))[0]; uz = np.full(len(o), 9.); yr = np.full(len(o), 1.)
        for j in range(len(yol) - 1):
            p, d = yol[j], yol[j + 1] - yol[j]; t = np.clip(((q[o] - p) @ d) / (d @ d), 0, 1); r = np.hypot(*(q[o] - p - t[:, None] * d).T); k = r < uz; uz[k] = r[k]; yr[k] = yari * (1 - (1 - uc) * (j + t[k]) / len(yol))
        k = smooth(yr * 1.15, yr * .55, uz) * a; s.kat(i[o], renk, k); s.kab[i[o]] += kab * k; return s

    def yaprak(s, i, q, c, yon, boy, en, renk, kab=1.4):
        yon = np.asarray(yon, float) / np.hypot(*yon); r = q - np.asarray(c, float); t = (r @ yon) / boy; w = r @ np.array([-yon[1], yon[0]]); ic = (t > 0) & (t < 1); e = en * np.sin(np.pi * np.clip(t, 0, 1) ** .75); k = np.where(ic, smooth(e, e - .0014, np.abs(w)), 0)
        s.kat(i, np.asarray(renk) * 1., k * .92); s.kat(i, np.asarray(renk) * .6, k * smooth(.0009, .0003, np.abs(w)) * .8); s.kab[i] += kab * k; return s

    def dikis(s, i, uz, boyunca, renk, adim=.0085, dolu=.62, kalin=.0011, ciz=True):
        """Kesik dikiş: iplik kabarık, altındaki kumaş çökük."""
        t = (boyunca / adim) % 1; ip = smooth(0, .12, t) * smooth(dolu, dolu - .12, t); s.renk[i] *= (1 - .20 * smooth(kalin * 3.2, kalin, np.abs(uz)))[:, None]; s.kab[i] -= smooth(kalin * 3.5, kalin, np.abs(uz)) * .9; k = smooth(kalin, kalin * .5, np.abs(uz)) * ip; s.kat(i, renk, k * .85); s.kab[i] += 1.8 * k

    def kenar(s, i, ne='ustaltsagsol'):
        """Adanın kenarlarına uzaklık [m] ve kenar boyunca yol."""
        u, v = s.uv[i].T; w, h = s.o[i].T; ad = {'sol': (u, v), 'sag': (w - u, v), 'ust': (v, u), 'alt': (h - v, u)}; d = np.stack([ad[k][0] for k in ad if k in ne]); b = np.stack([ad[k][1] for k in ad if k in ne]); j = d.argmin(0); q = np.arange(len(i)); return d[j, q], b[j, q]

    def dok(s): im = np.zeros((s.S, s.S, 3), np.float32); im[s.y, s.x] = s.renk; return im

    def bitir(s, yol, kalite=88, kabartma=1.):
        """Renk ve pay dokusu: pay R,G eğim; B parlaklık, yarıdan yukarısı metal."""
        def tasir(im):
            _, et = cv2.distanceTransformWithLabels((~s.dolu).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); d = np.zeros(et.max() + 1, np.int64); d[et[s.y, s.x]] = np.arange(len(s.x)); k = d[et]; return im[s.y, s.x][k]
        r = tasir(np.clip(s.dok(), 0, 255)); s.son = r.astype(np.uint8)[..., ::-1].copy(); h = np.zeros((s.S, s.S), np.float32); h[s.y, s.x] = s.kab; h = tasir(h[..., None])[..., 0]; h = cv2.GaussianBlur(h, (0, 0), .7); L = cv2.cvtColor(r.astype(np.float32) / 255, cv2.COLOR_RGB2GRAY); h += 2.6 * (cv2.GaussianBlur(L, (0, 0), 1.2) - cv2.GaussianBlur(L, (0, 0), 7)); gx, gy = cv2.Sobel(h, cv2.CV_32F, 1, 0, scale=.25), cv2.Sobel(h, cv2.CV_32F, 0, 1, scale=.25)
        p = np.zeros((s.S, s.S, 3), np.float32); p[s.y, s.x, 2] = np.clip(s.parlak, 0, .48) + .5 * s.metal; p = tasir(p); p[..., 0] = .5 + np.clip(-gx * .5 * kabartma, -.5, .5); p[..., 1] = .5 + np.clip(-gy * .5 * kabartma, -.5, .5); p = cv2.resize(p, (s.S // 2, s.S // 2), interpolation=cv2.INTER_AREA)
        from PIL import Image
        Image.fromarray(r.astype(np.uint8)).save(yol + '.webp', quality=kalite, method=6); Image.fromarray((np.clip(p, 0, 1) * 255).astype(np.uint8)).save(yol + '.pay.webp', quality=86, method=6); return s
