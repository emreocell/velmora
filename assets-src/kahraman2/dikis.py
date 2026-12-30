"""Terzi: kalınlığı olan kumaş ve deri parçalar, kol ve bacak boruları, kemer, toka, benzetilen kumaş."""
from araclar import *
from kemik import J, bacak_w, carp, kol_w, topla, ust_w, yan


def diklik(P):
    """Izgaranın köşe diklikleri (dışa yönü çağıran seçer)."""
    a = np.gradient(P, axis=1); b = np.gradient(P, axis=0); return unit(np.cross(a, b) + 1e-12)


def kenarli(P, t, ad, W=None, disa=None, kenar='abcd', ada=None, ic=.012):
    """Açık yüzeye kalınlık: kenarlar yuvarlanıp içe döner. kenar: a üst, b alt, c sol, d sağ. disa: dışarının kaba yönü (merkez noktası)."""
    n = diklik(P); m = np.asarray(disa if disa is not None else [0, 1.0, 0], float); s = np.sign(((P - m) * [1, .0 if disa is None else 1, 1] * n).sum()); n = n * s; n0 = n
    for k, ek in (('a', 0), ('b', -1)):
        if k in kenar:
            i = unit(P[1] - P[0]) if ek == 0 else unit(P[-2] - P[-1]); r = [P[ek] - n[ek] * t * .55 - i * t * .15, P[ek] - n[ek] * t, P[ek] - n[ek] * t + i * ic]; r = np.stack(r)
            P = np.concatenate([r[::-1], P]) if ek == 0 else np.concatenate([P, r]); n = np.concatenate([np.repeat(n[:1], 3, 0), n]) if ek == 0 else np.concatenate([n, np.repeat(n[-1:], 3, 0)])
    for k, ek in (('c', 0), ('d', -1)):
        if k in kenar:
            i = unit(P[:, 1] - P[:, 0]) if ek == 0 else unit(P[:, -2] - P[:, -1]); r = np.stack([P[:, ek] - n[:, ek] * t * .55 - i * t * .15, P[:, ek] - n[:, ek] * t, P[:, ek] - n[:, ek] * t + i * ic], 1)
            P = np.concatenate([r[:, ::-1], P], 1) if ek == 0 else np.concatenate([P, r], 1); n = np.concatenate([np.repeat(n[:, :1], 3, 1), n], 1) if ek == 0 else np.concatenate([n, np.repeat(n[:, -1:], 3, 1)], 1)
    return yuz(P, ad, W, disari=n.reshape(-1, 3), ada=ada)


def uzuv(yol, r, C, ad, W, kivrim=None, on=(0, 0, -1), kapali=True, ada=None, yassi=1.):
    """Kol ve paça: eksen boyunca halkalar. r satır başına (yan, ön-arka) yarıçap; kivrim(satır payı, açı) → m. Açı 0 `on` yönündedir."""
    yol = np.asarray(yol, float); R = len(yol); t = unit(np.gradient(yol, axis=0)); f = np.broadcast_to(np.asarray(on, float), yol.shape); f = unit(f - t * (f * t).sum(1, keepdims=True)); s = np.cross(f, t); s *= np.sign(s[:, :1] + 1e-9)
    a = np.linspace(0, TAU, C); r = np.asarray(r, float); r = np.stack([r, r], 1) if r.ndim == 1 else r; k = kivrim(np.linspace(0, 1, R)[:, None], a[None]) if kivrim else 0
    P = yol[:, None] + (np.sin(a)[None] * (r[:, :1] + k))[..., None] * s[:, None] + (np.cos(a)[None] * (r[:, 1:] + k) * yassi)[..., None] * f[:, None]
    return yuz(P, ad, W, ada=ada)


def kusak_yolu(y, w, on, arka, n=2.3, m=49, egim=0., faz=0.):
    """Beli saran kapalı yol ve dışa diklikleri; egim: sağdan sola yükselme."""
    th = np.linspace(0, TAU, m); p = halka(th, 0., w, on, arka, n); p[:, 1] = y - egim * p[:, 0] / w + faz * p[:, 2]; d = unit((p - [0, 0, (on + arka) / 2]) * [1 / w ** 2, 0, 4 / (arka - on) ** 2]); return p, d


def toka(c, ex, dik, en, boy, tel, W, ad='metal', sade=False):
    """Köşeleri yuvarlak döküm toka ve dili."""
    n = unit(np.asarray(dik, float)); ex = unit(np.asarray(ex, float) - n * (np.asarray(ex, float) @ n)); ey = np.cross(n, ex); a = np.linspace(0, TAU, 17 if sade else 25); s, k = np.sin(a), np.cos(a); s, k = np.sign(s) * np.abs(s) ** .36, np.sign(k) * np.abs(k) ** .36
    P = []
    kesit = ((1, 0), (.96, .85), (.80, 1.), (.66, .75), (.64, 0)) if sade else ((1, 0), (1.0, .5), (.93, .95), (.80, 1.), (.68, .85), (.64, .4), (.64, 0))
    for q, h in kesit:
        d = (1 - q) * tel / .36; P.append(c + (s * (en / 2 - d))[:, None] * ex + (k * (boy / 2 - d))[:, None] * ey + n * h * tel * .8)
    m = yuz(np.stack(P), ad, W, disari=np.tile(n, (len(P) * len(a), 1)), ada='toka'); dil = boru([c - ex * en * .36 + n * tel * .9, c + n * tel * 1.35, c + ex * en * .44 + n * tel * .8], tel * .26, 6, ad, W, ada='dil'); return [m, dil]


def kirp(m, at):
    """Hiç görünmeyen üçgenleri atar: at(orta noktalar) → atılacaklar. Hareket edince üstteki kumaştan dışarı taşamazlar."""
    m.T = m.T[~at(m.P[m.T].mean(1))]; return m


class Kumas:
    """Benzetilen kumaş. `ag` [satır, sütun, 3] benzetim düğümleri; görünen yüz bu ağdan Catmull-Rom ile çıkar, kıvrım ve kalınlık diklik boyunca eklenir."""
    def __init__(s, ad, ag, W, tur, R, C, etek=None, kivrim=None, t=.003, disa=None, kapali=False, sabit=1, golge=1., duz=0.):
        """duz: üstten bu paya kadar satırlar yataydır, etek kesimi yalnız altını çeker."""
        s.ad, s.ag, s.tur, s.sabit = ad, np.asarray(ag, float), tur, sabit; s.W = W(s.ag.reshape(-1, 3)) if callable(W) else W; r, c, _ = s.ag.shape
        u = np.linspace(0, c - 1, C); son = np.full(C, r - 1.) if etek is None else np.clip(etek(np.linspace(0, 1, C)), 0, 1) * (r - 1); t_ = np.linspace(0, 1, R)[:, None]; v = np.where(t_ < duz, t_ * (r - 1), duz * (r - 1) + (t_ - duz) / (1 - duz) * (son[None] - duz * (r - 1))); U = np.broadcast_to(u, v.shape); N = s.dik_ag(disa); s.N = N
        k = kivrim(U / (c - 1), v / (r - 1)) if kivrim else np.zeros(v.shape); kenar = np.zeros((R, C), bool); kenar[:, 0] = kenar[:, -1] = kenar[-1] = True; h = k + np.where(kenar, .3, .5) * t
        nok = lambda v, U, h: s.oku(v, U, s.ag) + unit(s.oku(v, U, N)) * h[..., None]
        gr = lambda F: np.gradient(F, axis=(0, 1)); (kr, kc), (vr, vc), Uc = gr(k), gr(v), np.gradient(U, axis=1); hv = kr / np.maximum(vr, 1e-6); hu = (kc - hv * vc) / Uc       # kıvrımın eğimi: gölgelendirici dikliği bundan kurar
        m = yuz(nok(v, U, h), ad, {}, disari=s.oku(v, U, N).reshape(-1, 3), ada=ad); m.u, m.v = (U / (c - 1)).ravel(), np.repeat(np.linspace(0, 1, R), C); m.UV = np.stack([m.u, m.v], 1); boy_ = lambda A, x: np.linalg.norm(np.diff(A, axis=x), axis=2).sum(x).max(); m.olcu = (boy_(s.ag, 1), boy_(s.ag, 0) * son.max() / (r - 1)); m.egim = np.stack([hu, hv, np.ones_like(hu)], -1).reshape(-1, 3); m.rc = np.stack([U, v, h], -1).reshape(-1, 3)
        dis = [(i, 0) for i in range(R)] + [(R - 1, j) for j in range(1, C - 1)] + [(i, C - 1) for i in range(R - 1, -1, -1)]; i, j = np.array(dis).T; ii, jj = np.minimum(i, R - 2), np.clip(j, 1, C - 2)      # kenarın öteki yüze dönen kıvrımı: kumaşın kalınlığı
        ic = k[i, j] - .3 * t; dn = unit(s.oku(v[i, j], U[i, j], N)); disa_ = unit(nok(v[i, j], U[i, j], 0 * ic) - nok(v[ii, jj], U[ii, jj], 0 * ic)); sira = ((i, j, h[i, j]), (i, j, ic), (i, j, ic), (ii, jj, k[ii, jj] - .5 * t)); n = len(i)
        b = yuz(np.stack([nok(v[a, c_], U[a, c_], q) for a, c_, q in sira]), ad, {}, disari=np.concatenate([disa_, disa_, -dn, -dn]), ada=ad); b.olcu = m.olcu; b.rc = np.concatenate([np.stack([U[a, c_], v[a, c_], q], -1) for a, c_, q in sira]); b.UV = np.concatenate([m.UV[a * C + c_] for a, c_, _ in sira]); b.N = np.concatenate([dn, dn, -dn, -dn])
        b.egim = np.stack([np.zeros(4 * n), np.zeros(4 * n), np.repeat([1., 1., -1., -1.], n)], 1)
        s.yon = float(np.sign((np.cross(np.gradient(s.ag, axis=1), np.gradient(s.ag, axis=0)) * N).sum()))
        for q in (m, b): q.golge = golge
        s.ms = [m, b]

    def dik_ag(s, disa):
        n = diklik(s.ag); m = np.asarray(disa if disa is not None else [0, 1, 0], float); return n * np.sign(((s.ag - m) * [1, 0, 1] * n).sum())

    @staticmethod
    def oku(v, u, A):
        """A ağını (satır, sütun) kesirli yerlerinde okur; çalışma anındaki okuma da budur."""
        def w(q, n):
            i = np.clip(np.floor(q).astype(int), 0, n - 2); t = q - i; k = np.stack([-t + 2 * t ** 2 - t ** 3, 2 - 5 * t ** 2 + 3 * t ** 3, t + 4 * t ** 2 - 3 * t ** 3, -t ** 2 + t ** 3], 0) / 2; return i, k
        r, c = A.shape[:2]; E = np.pad(A, ((1, 1), (1, 1), (0, 0)), mode='edge'); E[0] = 2 * E[1] - E[2]; E[-1] = 2 * E[-2] - E[-3]; E[:, 0] = 2 * E[:, 1] - E[:, 2]; E[:, -1] = 2 * E[:, -2] - E[:, -3]
        i, a = w(v, r); j, b = w(u, c); return sum(E[i + p, j + q] * (a[p] * b[q])[..., None] for p in range(4) for q in range(4))


def yirtik(seed, sik=26, az=.006, yarik=(), boy=.03):
    """Etek ucunun yıpranmışlığı, 0..1 payında yukarı çekilme: ince dişler ve birkaç derin yırtık (yer, en, derinlik)."""
    def f(u):
        x = np.asarray(u)[:, None]; k = az * (.5 + .5 * gurultu(x, sik, seed)) + az * .6 * (.5 + .5 * gurultu(x, sik * 2.7, seed + 1))
        for y, en, d in yarik: k = np.maximum(k, d * np.clip(1 - np.abs(np.asarray(u) - y) / en, 0, 1) ** .7)
        return k
    return f
