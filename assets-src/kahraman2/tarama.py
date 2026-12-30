"""Yazılım çizici: üçgenleri uzaktan yakına piksele döker. Kaplama haritası, resimdeki görünürlük ve hızlı önizleme aynı işlevi kullanır."""
import numpy as np, cv2

INCE = 4      # kenarların piksel altı bitleri


def tara(X, T, w, h, z=None):
    """X [n, 2] piksel, z uzaklık (küçük önde). Döner: üçgen no [h, w] (-1 boş), köşe payları [h, w, 3], uzaklık."""
    X = np.asarray(X, float); K = X[T]; alan = (K[:, 1, 0] - K[:, 0, 0]) * (K[:, 2, 1] - K[:, 0, 1]) - (K[:, 1, 1] - K[:, 0, 1]) * (K[:, 2, 0] - K[:, 0, 0])
    ic = (np.abs(alan) > 1e-6) & (K.max(1) > 0).all(1) & (K[..., 0].min(1) < w) & (K[..., 1].min(1) < h); sira = np.where(ic)[0]
    if z is not None: sira = sira[np.argsort(-z[T[sira]].mean(1), kind='stable')]
    kim = np.full((h, w), -1, np.int32); Q = np.round((K - .5) * (1 << INCE)).astype(np.int32); dok = cv2.fillConvexPoly
    for i in sira.tolist(): dok(kim, Q[i], i, 8, INCE)
    y, x = np.nonzero(kim >= 0); t = kim[y, x]; p = np.stack([x + .5, y + .5], 1); a, b, c = K[t, 0] - p, K[t, 1] - p, K[t, 2] - p; g = 1 / alan[t]
    u = (b[:, 0] * c[:, 1] - b[:, 1] * c[:, 0]) * g; v = (c[:, 0] * a[:, 1] - c[:, 1] * a[:, 0]) * g; s = np.clip(np.stack([u, v, 1 - u - v], 1), 0, 1); s /= s.sum(1, keepdims=True)
    A = np.zeros((h, w, 3), np.float32); A[y, x] = s; D = np.full((h, w), np.inf, np.float32)
    if z is not None: D[y, x] = (z[T[t]] * s).sum(1)
    return kim, A, D


def yay(kim, A, T, V):
    """Köşe değerlerini piksellere taşır."""
    V = np.asarray(V, np.float32); out = np.zeros(kim.shape + V.shape[1:], np.float32); y, x = np.nonzero(kim >= 0); i, s = T[kim[y, x]], A[y, x]
    out[y, x] = sum(V[i[:, k]] * (s[:, k, None] if V.ndim > 1 else s[:, k]) for k in range(3)); return out


def derin(X, T, z, w, h, dilim=6000):
    """Piksel piksel derinlik sınayan yavaş kardeşi: iç içe geçen yüzeyde kesin sonuç. Dönenler `tara` gibidir."""
    X, z = np.asarray(X, float), np.asarray(z, float); K = X[T]; alan = (K[:, 1, 0] - K[:, 0, 0]) * (K[:, 2, 1] - K[:, 0, 1]) - (K[:, 1, 1] - K[:, 0, 1]) * (K[:, 2, 0] - K[:, 0, 0]); lo = np.maximum(np.ceil(K.min(1) - .5), 0).astype(int); hi = np.minimum(np.floor(K.max(1) - .5), [w - 1, h - 1]).astype(int); n = np.maximum(hi - lo + 1, 0); ad = n[:, 0] * n[:, 1] * (np.abs(alan) > 1e-9)
    D = np.full(w * h, np.inf); kim = np.full(w * h, -1, np.int32); A = np.zeros((w * h, 3), np.float32); sira = np.where(ad > 0)[0]
    for s in range(0, len(sira), dilim):
        t = sira[s:s + dilim]; f = np.repeat(t, ad[t]); k = np.arange(len(f)) - np.repeat(np.cumsum(ad[t]) - ad[t], ad[t]); x, y = lo[f, 0] + k % n[f, 0], lo[f, 1] + k // n[f, 0]; p = np.stack([x + .5, y + .5], 1); a, b, c = K[f, 0] - p, K[f, 1] - p, K[f, 2] - p; g = 1 / alan[f]
        u = (b[:, 0] * c[:, 1] - b[:, 1] * c[:, 0]) * g; v = (c[:, 0] * a[:, 1] - c[:, 1] * a[:, 0]) * g; r = 1 - u - v; ic = (u >= -1e-6) & (v >= -1e-6) & (r >= -1e-6); f, u, v, r = f[ic], u[ic], v[ic], r[ic]; i = (y * w + x)[ic]; d = z[T[f, 0]] * u + z[T[f, 1]] * v + z[T[f, 2]] * r
        np.minimum.at(D, i, d); e = d <= D[i]; kim[i[e]] = f[e]; A[i[e]] = np.stack([u, v, r], 1)[e]
    return kim.reshape(h, w), A.reshape(h, w, 3), D.reshape(h, w).astype(np.float32)
