"""Yüzey araçları. Parça: 0..1 kaplamalı `Mesh`; `olcu` metre cinsinden eni ve boyu, `ada` aynı dokuyu paylaşanların adı."""
import kemik                      # eski araçların yolunu da açar
import numpy as np
from ag import Mesh, curve, frames, grid, implicit, normals, seg_dist, smin, smooth, spline, swap, unit

TAU = 2 * np.pi; EN, BOY, ONE = np.eye(3)


def parca(m, ad, W=None, ada=None, olcu=None):
    m.part = ad; m.ada = ada or ad; m.UV = np.stack([m.u, m.v], 1) if hasattr(m, 'u') else m.UV
    if olcu is None:
        R, C = m.grid; P = m.P.reshape(R, C, 3); olcu = (np.linalg.norm(np.diff(P, axis=1), axis=2).sum(1).max(), np.linalg.norm(np.diff(P, axis=0), axis=2).sum(0).max())
    m.olcu = olcu
    if W is not None: m.W = W(m.P) if callable(W) else W
    return m


def yuz(P, ad, W=None, disari=None, ada=None, esit=False):
    """Noktalar ızgarası [satır, sütun, 3] → parça. Kapalıysa ilk ve son sütun aynı yerdedir."""
    return parca(grid(np.asarray(P, float), (0, 0, 1, 1), ad, outward=disari, even=esit), ad, W, ada)


def ayna(m, ada=None):
    k = m.mirrored(); k.olcu, k.ada = m.olcu, ada or m.ada; k.grid = m.grid
    if hasattr(m, 'u'): k.u, k.v = m.u, m.v
    return k


def ag_yuzeyi(net, R, C, kapali=False):
    """Denetim noktaları ağından [r][c][3] yumuşak yüzey. Kapalıysa sütunlar halka olur."""
    K = np.asarray(net, float); r, c, _ = K.shape
    if kapali: K = np.concatenate([K[:, -2:], K, K[:, :3]], 1); u = np.linspace(0, c, C) + 2; x = np.arange(c + 5)
    else: x = np.arange(c); u = np.linspace(0, c - 1, C)
    A = np.stack([cm(x, row, u) for row in K]); v = np.linspace(0, r - 1, R)
    return np.stack([cm(np.arange(r), A[:, j], v) for j in range(C)], 1)


def cm(x, y, q):
    """Düğümleri eşit aralıklı Catmull-Rom."""
    n = len(x); y = np.asarray(y, float)
    if n == 2: t = (q - x[0])[:, None]; return y[0] * (1 - t) + y[1] * t
    e = np.concatenate([[2 * y[0] - y[1]], y, [2 * y[-1] - y[-2]]]); i = np.clip(np.floor(q - x[0]).astype(int), 0, n - 2); t = (q - x[0] - i)[:, None]
    a, b, c, d = e[i], e[i + 1], e[i + 2], e[i + 3]
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)


def halka(th, y, w, on, arka, n=2.2, x0=0.):
    """Yatay kesit: 0 önde (-z), pi/2 sağda (+x). on/arka z değerleri."""
    s, c = np.sin(th), np.cos(th); s, c = np.sign(s) * np.abs(s) ** (2 / n), np.sign(c) * np.abs(c) ** (2 / n); m = (on + arka) / 2
    return np.round(np.stack([x0 + w * s, np.broadcast_to(y, th.shape), np.where(c > 0, m + (on - m) * c, m - (arka - m) * c)], -1), 9) + 0.      # kapanan dikişin iki ucu aynı ağırlığı alsın


def boru(yol, r, n, ad, W=None, yassi=1., ust=(0, 1, 0), kapak=True, ada=None):
    yol = np.asarray(yol, float); r = np.broadcast_to(np.asarray(r, float), (len(yol),)).copy()
    if kapak:
        t = unit(np.gradient(yol, axis=0)); yol = np.vstack([yol[0] - t[0] * r[0] * .35, yol[0] - t[0] * r[0] * .2, yol, yol[-1] + t[-1] * r[-1] * .2, yol[-1] + t[-1] * r[-1] * .35]); r = np.r_[0, r[0] * .7, r, r[-1] * .7, 0]
    _, a, b = frames(yol, np.asarray(ust, float)); q = np.linspace(0, TAU, n + 1)
    return yuz(yol[:, None] + r[:, None, None] * (np.cos(q)[None, :, None] * a[:, None] + yassi * np.sin(q)[None, :, None] * b[:, None]), ad, W, ada=ada)


def serit(yol, dik, en, kalin, ad, W=None, ada=None, kabarik=.0):
    """Kalınlığı ve pahlı kenarı olan şerit: kayış, kuşak, biye. dik: yüzeyden dışa yön."""
    yol = np.asarray(yol, float); t = unit(np.gradient(yol, axis=0)); n = np.broadcast_to(np.asarray(dik, float), yol.shape); n = unit(n - t * (n * t).sum(1, keepdims=True)); b = np.cross(t, n)
    en = np.broadcast_to(np.asarray(en, float), (len(yol),)); kes = [(-1, 0), (-1, .55), (-.9, 1), (-.45, 1 + kabarik), (.0, 1 + 1.3 * kabarik), (.45, 1 + kabarik), (.9, 1), (1, .55), (1, 0), (-1, 0)]
    P = np.stack([yol + b * (q * en / 2)[:, None] + n * h * kalin for q, h in kes], 1); m = yuz(P, ad, W, ada=ada, disari=None)
    on = np.cumsum([0, .04, .04, .2, .22, .22, .2, .04, .04, 0]); m.UV = np.stack([m.v, np.tile(np.r_[on[:-1] / on[-2], 1], len(yol))], 1); m.olcu = (m.olcu[1], en.max() * 1.15)
    return m


def kes_uv(m, bol): m.olcu = (m.olcu[0] * bol, m.olcu[1] * bol); return m


KAFES = np.random.default_rng(5).uniform(-1, 1, 1 << 15).astype(np.float32)     # tohumu sabit değer kafesi


def gurultu(p, f, tohum=0):
    """Yumuşak değer gürültüsü, -1..1. p [..., 2 | 3]"""
    q = np.asarray(p, np.float32) * np.float32(f) + np.float32(tohum * 3.71 + 512); i = np.floor(q); t = q - i; t = t * t * (3 - 2 * t); i = i.astype(np.int32); d = q.shape[-1]
    k = [(i[..., a] * (73, 1979, 5741)[a] + tohum * 911, (i[..., a] + 1) * (73, 1979, 5741)[a] + tohum * 911, t[..., a]) for a in range(d)]
    def kat(a, s): return KAFES[s & 32767] if a == d else (lambda x, y: x + (y - x) * k[a][2])(kat(a + 1, s + k[a][0]), kat(a + 1, s + k[a][1]))
    return kat(0, np.zeros(q.shape[:-1], np.int32))
