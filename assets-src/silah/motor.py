"""Hedef resimden silah: çizgi ve kalınlık resmin iki görünüşünden, boya aynı pikselden. Parçalar piksel uzayında kurulur:
a silah boyunca, b enine (resimde aşağı), t kalınlık (ön görünüşte izleyene doğru)."""
import json
import math
import struct
from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
REF, WORK, OUT = ROOT / 'docs/ref/model', ROOT / 'shots/silah', ROOT / 'public/models/kahraman2'
TAU = 2 * math.pi


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def cross2(a, b):
    return a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]


def smooth(lo, hi, x):
    t = np.clip((np.asarray(x, float) - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def spline(points, n):
    """Noktalardan geçen Catmull-Rom, eşit adımlı."""
    p = np.asarray(points, float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(len(p) - 1):
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        a, b, c, d = q[i:i + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    p = np.vstack([*out, p[-1:]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return np.stack([np.interp(np.linspace(0, s[-1], n), s, p[:, k]) for k in range(p.shape[1])], 1)


# --- resim ------------------------------------------------------------------
class Picture:
    """Hedef resim ve ondan çıkan maskeler; renkler sRGB 0..1, BGR."""

    def __init__(self, name, threshold=13):
        self.name, self.centre = name, 0.0        # centre: silahın ekseninin satırı
        self.rgb = cv2.imread(str(REF / f'{name}.png')).astype(np.float32) / 255
        self.h, self.w = self.rgb.shape[:2]
        hsv = cv2.cvtColor(self.rgb, cv2.COLOR_BGR2HSV)
        self.hue, self.sat, self.val = cv2.split(hsv)
        lab = cv2.cvtColor(self.rgb, cv2.COLOR_BGR2LAB)
        ground = np.median(np.concatenate([lab[:8].reshape(-1, 3), lab[-8:].reshape(-1, 3)]), 0)
        self.solid = np.abs(lab - ground).max(2) > threshold / 2.55
        self.light = lab[..., 0] / 100

    def gold(self, sat=0.42):
        return (self.hue > 18) & (self.hue < 52) & (self.sat > sat)

    def blue(self):
        return (self.hue > 195) & (self.hue < 250) & (self.sat > 0.3)

    def box(self, x0, y0, x1, y1):
        m = np.zeros((self.h, self.w), bool)
        m[int(y0):int(y1), int(x0):int(x1)] = True
        return m

    def poly(self, points):
        m = np.zeros((self.h, self.w), np.uint8)
        cv2.fillPoly(m, [np.int32(np.round(np.asarray(points, float) * 8))], 1, shift=3)
        return m.astype(bool)

    def disc(self, x, y, r):
        yy, xx = np.mgrid[:self.h, :self.w]
        return np.hypot(xx - x, yy - y) < r


def clean(mask, open_=1, close=1, keep=1):
    """Pürüzü alır, en büyük `keep` parçayı bırakır, içini doldurur."""
    m = mask.astype(np.uint8)
    if close:
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * close + 1,) * 2))
    if open_:
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * open_ + 1,) * 2))
    n, label, stats, _ = cv2.connectedComponentsWithStats(m, connectivity=4)
    if keep and n > 1:
        best = 1 + np.argsort(-stats[1:, 4])[:keep]
        m = np.isin(label, best).astype(np.uint8)
    return m.astype(bool)


def fill_holes(mask, smallest=60):
    n, label, stats, _ = cv2.connectedComponentsWithStats((~mask).astype(np.uint8), connectivity=4)
    small = [i for i in range(1, n) if stats[i, 4] < smallest]
    return mask | np.isin(label, small)


def grow(image, known):
    """Bilinmeyeni en yakın bilinenle doldurur: kenarda gri zemin sızmaz."""
    if known.all():
        return image
    _, label = cv2.distanceTransformWithLabels((~known).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(known)
    table = np.zeros(label.max() + 1, np.int64)
    table[label[ys, xs]] = np.arange(len(ys))
    k = table[label]
    return image[ys[k], xs[k]]


def sample(image, x, y):
    """Çift doğrusal okuma; dizi biçimi x, y'ninkidir."""
    x, y = np.asarray(x, np.float32), np.asarray(y, np.float32)
    shape = x.shape
    x, y = (v.reshape(-1, 1) if v.ndim != 2 else v for v in (np.ascontiguousarray(x), np.ascontiguousarray(y)))
    out = cv2.remap(np.asarray(image, np.float32), x, y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return out.reshape(*shape, *np.asarray(image).shape[2:])


# --- doku parçası -----------------------------------------------------------
@dataclass
class Chart:
    """Atlasa konacak boya. metal, rough, glow, night: tek sayı ya da aynı boyda dizi, 0..1."""
    rgb: np.ndarray
    metal: object = 0.0
    rough: object = 0.7
    glow: object = 0.0
    night: object = 0.0
    zone: str = 'mat'
    at: tuple = None
    turned: bool = False

    @property
    def size(self):
        return self.rgb.shape[1], self.rgb.shape[0]

    def layer(self, name):
        v = getattr(self, name)
        return np.broadcast_to(np.asarray(v, np.float32), self.rgb.shape[:2])


@dataclass
class Mesh:
    p: np.ndarray                 # a, b, t (piksel) ya da taşındıktan sonra metre
    f: np.ndarray
    n: np.ndarray
    chart: Chart
    uv: np.ndarray                # doku parçasının pikseli
    ao: np.ndarray = None
    tint: np.ndarray = None

    def __post_init__(self):
        if self.ao is None:
            self.ao = np.ones(len(self.p))

    def moved(self, p, n, flip=False):
        return Mesh(p, self.f[:, ::-1] if flip else self.f, n, self.chart, self.uv, self.ao, self.tint)

    def mirror(self, axis=2, about=0.0):
        s = np.ones(3)
        s[axis] = -1
        p = self.p * s
        p[:, axis] += 2 * about
        return self.moved(p, self.n * s, True)


def join(meshes):
    """Aynı doku parçasını paylaşanları birleştirir."""
    base = np.cumsum([0] + [len(m.p) for m in meshes])
    return Mesh(np.concatenate([m.p for m in meshes]), np.concatenate([m.f + b for m, b in zip(meshes, base)]), np.concatenate([m.n for m in meshes]),
                meshes[0].chart, np.concatenate([m.uv for m in meshes]), np.concatenate([m.ao for m in meshes]))


def vertex_normals(p, f):
    t = p[f]
    w = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    n = np.zeros_like(p)
    for k in range(3):
        np.add.at(n, f[:, k], w)
    return unit(n)


def crisp(m, soft):
    """Yüz ile yumuşak normalin karışımı; kesme taş ve dövme metal için. Köşeler ayrılır."""
    t = m.p[m.f]
    face = unit(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]))
    n = unit(face[:, None] * (1 - soft) + m.n[m.f] * soft).reshape(-1, 3)
    return Mesh(t.reshape(-1, 3), np.arange(len(m.f) * 3).reshape(-1, 3), n, m.chart, m.uv[m.f].reshape(-1, 2), m.ao[m.f].ravel())


def grid_faces(rows, cols, flip=False):
    i = np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)
    a, b, c, d = i, i + 1, i + cols + 1, i + cols
    f = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    return f[:, ::-1] if flip else f


# --- kabartma levha -----------------------------------------------------------
def contours(mask, tolerance):
    """Yumuşatılmış dış çizgi ve delikler, piksel merkezli koordinatta."""
    k = 4
    big = cv2.resize(mask.astype(np.float32), None, fx=k, fy=k, interpolation=cv2.INTER_LINEAR)
    big = cv2.GaussianBlur(big, (0, 0), 1.1 * k / 2)
    found, _ = cv2.findContours((big > 0.5).astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in found:
        if cv2.contourArea(c) < 6 * k * k:
            continue
        c = cv2.approxPolyDP(c, tolerance * k, True)[:, 0].astype(float)
        if len(c) >= 3:
            out.append((c + 0.5) / k - 0.5)
    return out, big > 0.5


def split_long(loop, most):
    out = []
    for p, q in zip(loop, np.roll(loop, -1, 0)):
        n = max(1, int(math.ceil(np.linalg.norm(q - p) / most)))
        out += [p + (q - p) * i / n for i in range(n)]
    return np.array(out)


def relief(mask, height, error=0.35, tolerance=0.45, budget=900, longest=26, smallest=2.0):
    """Maskeyi üçgenler; yüksekliğin hatası `error` pikselin altına inene ya da bütçe bitene dek nokta ekler.
    Döner: noktalar (x, y), üçgenler, çizgi döngüleri (nokta dizinleri)."""
    loops, big = contours(mask, tolerance)
    loops = [split_long(l, longest) for l in loops]
    h, w = mask.shape
    points, index = [], {}
    sub = cv2.Subdiv2D((-8, -8, w + 16, h + 16))

    def put(p):
        key = (round(float(p[0]), 2), round(float(p[1]), 2))
        if key not in index:
            index[key] = len(points)
            points.append(key)
            sub.insert(key)
        return index[key]
    rings = [[put(p) for p in l] for l in loops]
    inside = lambda q: big[np.clip(((q[:, 1] + 0.5) * 4).astype(int), 0, big.shape[0] - 1), np.clip(((q[:, 0] + 0.5) * 4).astype(int), 0, big.shape[1] - 1)]

    def triangles():
        t = sub.getTriangleList().reshape(-1, 3, 2)
        ok = ((t[..., 0] > -4) & (t[..., 0] < w + 4) & (t[..., 1] > -4) & (t[..., 1] < h + 4)).all(1)
        t = t[ok]
        ids = np.array([[index.get((round(float(x), 2), round(float(y), 2)), -1) for x, y in tri] for tri in t]).reshape(-1, 3)
        t, ids = t[(ids >= 0).all(1)], ids[(ids >= 0).all(1)]
        mid = t.mean(1)
        # Dışbükey köşede incecik dış üçgen kalmasın diye kenar ortaları da içeride aranır.
        keep = inside(mid) & (sum(inside((t[:, k] * 0.46 + t[:, (k + 1) % 3] * 0.46 + mid * 0.08)) for k in range(3)) >= 2)
        return ids[keep]
    for _ in range(4):
        have = {tuple(sorted(e)) for t in triangles() for e in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))}
        changed = False
        for r in rings:
            out = []
            for a, b in zip(r, r[1:] + r[:1]):
                out.append(a)
                if tuple(sorted((a, b))) not in have and np.hypot(*np.subtract(points[a], points[b])) > 1.2:
                    out.append(put(np.add(points[a], points[b]) / 2))
                    changed = True
            r[:] = out
        if not changed:
            break
    bary = np.array([[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [1, 1, 0.1], [1, 0.1, 1], [0.1, 1, 1]], float)
    bary /= bary.sum(1, keepdims=True)
    for _ in range(14):
        ids = triangles()
        if len(ids) >= budget:
            break
        q = np.array(points)[ids]
        area = np.abs(cross2(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])) / 2
        s = np.einsum('kj,njd->nkd', bary, q)
        z = sample(height, q[..., 0], q[..., 1])
        off = np.abs(sample(height, s[..., 0], s[..., 1]) - np.einsum('kj,nj->nk', bary, z))
        worst = off.argmax(1)
        score = off.max(1) * (area > smallest)
        order = np.argsort(-score)[:max(20, min(260, (budget - len(ids)) // 3))]
        order = order[score[order] > error]
        if not len(order):
            break
        for i in order:
            put(s[i, worst[i]])
    return np.array(points), triangles(), rings


def distance(mask):
    pad = cv2.copyMakeBorder(mask.astype(np.uint8), 2, 2, 2, 2, cv2.BORDER_CONSTANT)
    return cv2.distanceTransform(pad, cv2.DIST_L2, 5)[2:-2, 2:-2]


def engrave(light, mask, amount, fine=0.8, coarse=5.0):
    """Boyadaki çizgi ve parlak sırt: ince yükselti, -amount..amount."""
    g = grow(light, mask)
    d = cv2.GaussianBlur(g, (0, 0), fine) - cv2.GaussianBlur(g, (0, 0), coarse)
    return np.clip(d * 6, -1, 1) * amount


def plaque(pic, mask, height, edge=0.8, base=0.0, both=True, chart=None, centre=None, pad=5, metal=1.0, rough=0.4, glow=0.0, night=0.0, zone='metal', sink=None, colour=None, flank=None, steep=None, **k):
    """Resimdeki bölgeden kalın parça. height: aynı boyda dizi, çizgiden tepeye piksel. edge: çizgideki yarı kalınlık.
    flank: yan görünüşün satırı; enine bakan kenarların boyası oradan gelir. steep: verilirse o satırdan, yüzün dik yamaçları da. base: (sayı ya da dizi) altındaki yüzey; both=False yalnız ön yüzü ve `sink` kadar inen kenarı yapar."""
    centre = pic.centre if centre is None else centre
    ys, xs = np.nonzero(mask)
    x0, x1, y0, y1 = max(0, xs.min() - pad), min(pic.w, xs.max() + pad + 1), max(0, ys.min() - pad), min(pic.h, ys.max() + pad + 1)
    cut = lambda a: a[y0:y1, x0:x1]
    m = cut(mask)
    H = cut(np.broadcast_to(np.asarray(height, np.float32), mask.shape)).copy()
    B = cut(np.broadcast_to(np.asarray(base, np.float32), mask.shape)).copy()
    H = grow(H, m)
    pts, tri, rings = relief(m, H + B, **k)
    surf = cv2.GaussianBlur(H + B, (0, 0), 0.7)
    gx, gy = cv2.Sobel(surf, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(surf, cv2.CV_32F, 0, 1, ksize=3) / 8
    z = sample(H, *pts.T) + sample(B, *pts.T)
    n = unit(np.stack([-sample(gx, *pts.T), -sample(gy, *pts.T), np.ones(len(pts))], 1))
    rim_ids = np.concatenate([np.array(r) for r in rings])
    z[rim_ids] = sample(B, *pts[rim_ids].T) + edge
    # Yüz yönü +t olmalı.
    q = pts[tri]
    turn = cross2(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]) < 0
    tri = np.where(turn[:, None], tri[:, ::-1], tri)
    if chart is None:
        paint = grow(cut(pic.rgb if colour is None else colour), cv2.erode(m.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool) if m.sum() > 120 else m)
        crop = lambda v: cut(v) if isinstance(v, np.ndarray) else v
        chart = Chart(paint, crop(metal), crop(rough), crop(glow), crop(night), zone)
    front_rows = y1 - y0
    row = flank if flank is not None else steep
    if row is not None:
        reach = int(math.ceil(edge if steep is None else z.max())) + 2
        r0 = int(row) - reach
        strip = grow(pic.rgb, pic.solid)[r0:r0 + 2 * reach + 1, x0:x1]
        full = lambda v: np.vstack([np.broadcast_to(np.asarray(v, np.float32), m.shape), np.full(strip.shape[:2], float(np.mean(np.asarray(v, np.float32)[m] if isinstance(v, np.ndarray) else v)), np.float32)])
        chart = Chart(np.vstack([chart.rgb, strip]), full(chart.metal), full(chart.rough), 0.0 if not isinstance(chart.glow, np.ndarray) else full(chart.glow), 0.0, zone)
    P = np.column_stack([pts[:, 0] + x0, pts[:, 1] + y0 - centre, z])
    front = Mesh(P, tri, n, chart, pts + 0.5)
    if steep is not None:
        t = P[tri]
        face = unit(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]))
        wall = np.abs(face[:, 1]) > .80
        ids, back = np.unique(tri[wall], return_inverse=True)
        side_uv = np.column_stack([pts[ids, 0] + .5, front_rows + reach + .5 - np.clip(z[ids], -reach + 1, reach - 1)])
        front = Mesh(np.vstack([P, P[ids]]), np.vstack([tri[~wall], back.reshape(-1, 3) + len(P)]), np.vstack([n, n[ids]]), chart, np.vstack([pts + .5, side_uv]))
    parts = [front]
    low = sink if sink is not None else 2 * edge
    for r in rings:
        r = np.array(r)
        p = pts[r]
        d = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0))
        out = np.stack([d[:, 1], -d[:, 0]], 1)
        probe = p + out * 0.8
        hit = m[np.clip(np.round(probe[:, 1]).astype(int), 0, m.shape[0] - 1), np.clip(np.round(probe[:, 0]).astype(int), 0, m.shape[1] - 1)]
        if hit.mean() > 0.5:
            out = -out
        top, c = P[r], len(r)
        depth = 2 * edge if both else low
        mid, bottom = top.copy(), top.copy()
        mid[:, 2] -= depth / 2
        bottom[:, 2] -= depth
        inward = min(depth / 2, 4.0)
        # İnce kenarda orta sıra görünmez; yalnız kalın levha taşır.
        keep = [0, 1, 2] if both and edge > 1.5 else [0, 2]
        closed = lambda sets: np.concatenate([np.vstack([sets[i], sets[i][:1]]) for i in keep])
        rows, uv = closed((top, mid, bottom)), closed((p + 0.5, p - out * inward + 0.5, p + 0.5 if both else p - out * inward + 0.5))
        if flank is not None:
            # Enine bakan parçalar yan görünüşü, uçlar kendi yüzünün aynalı devamını taşır; her kenar kendi köşelerini bulundurur.
            j = np.arange(c)
            q = np.stack([j, (j + 1) % c], 1)
            d2 = p[q[:, 1]] - p[q[:, 0]]
            o2 = unit(np.stack([d2[:, 1], -d2[:, 0]], 1))
            o2 = np.where(((o2 * out[q[:, 0]]).sum(1) < 0)[:, None], -o2, o2)
            across = np.abs(o2[:, 1]) > .75
            zs = np.array([edge, 0.0, -edge])
            for lo in (0, 1):
                v = np.stack([np.column_stack([top[q[:, e], :2], np.full(c, zs[lo + g])]) for e, g in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
                ns = np.stack([unit(np.column_stack([out[q[:, e]], np.full(c, .55 * (1 if lo + g == 0 else 0 if lo + g == 1 else -1))])) for e, g in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
                su = np.stack([np.column_stack([p[q[:, e], 0] + .5, np.full(c, front_rows + reach + .5 - zs[lo + g])]) for e, g in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
                fold = min(edge, 4.0)
                fu = np.stack([p[q[:, e]] - out[q[:, e]] * (fold * (1 - abs(zs[lo + g]) / edge)) + .5 for e, g in ((0, 0), (1, 0), (1, 1), (0, 1))], 1)
                U = np.where(across[:, None, None], su, fu)
                k4 = np.arange(c)[:, None] * 4
                F = np.concatenate([k4 + [0, 1, 2], k4 + [0, 2, 3]])
                vv = v.reshape(-1, 3)
                away = (np.cross(vv[F[:, 1]] - vv[F[:, 0]], vv[F[:, 2]] - vv[F[:, 0]]) * ns.reshape(-1, 3)[F[:, 0]]).sum(1) < 0
                F[away] = F[away][:, ::-1]
                parts.append(Mesh(vv, F, ns.reshape(-1, 3), chart, U.reshape(-1, 2)))
            continue
        side = np.column_stack([out, np.zeros(c)])
        tilt = unit(side + n[r] * 0.55)
        back = unit(side - np.array([0, 0, 0.55]) if both else side)
        N = closed((tilt, side, back))
        f = grid_faces(len(keep), c + 1)
        t = rows[f[0]]
        if np.cross(t[1] - t[0], t[2] - t[0]) @ N[f[0][0]] < 0:
            f = f[:, ::-1]
        parts.append(Mesh(rows, f, N, chart, uv))
    out = join(parts[:1] + parts[1:])
    if both:
        out = join([out, front.mirror()])
    return out


# --- gövde: iki görünüşten sarılan boru ----------------------------------------
@dataclass
class Edge:
    """Bir görünüşte gövdenin ortası ve yarı eni, a'nın işlevi."""
    a: np.ndarray
    mid: np.ndarray
    half: np.ndarray

    def at(self, a):
        return np.interp(a, self.a, self.mid), np.interp(a, self.a, self.half)


def edges(mask, a0, a1, y0, y1, blur=1.2, knee=None):
    """Sütun sütun üst ve alt sınır. `knee`den sonra düz kenardır: piksel basamağı daha çok yumuşatılır."""
    a = np.arange(int(a0), int(a1) + 1)
    top, low = [], []
    for x in a:
        ys = np.nonzero(mask[int(y0):int(y1), min(x, mask.shape[1] - 1)])[0]
        top.append(ys.min() + y0 if len(ys) else np.nan)
        low.append(ys.max() + 1 + y0 if len(ys) else np.nan)
    top, low = np.array(top, float), np.array(low, float)
    ok = ~np.isnan(top)
    top, low = np.interp(a, a[ok], top[ok]), np.interp(a, a[ok], low[ok])
    if blur:
        soft = lambda v: cv2.GaussianBlur(np.float32(v).reshape(1, -1), (0, 0), blur, borderType=cv2.BORDER_REPLICATE).ravel()
        if knee is not None:
            pad = lambda v: np.r_[v, v[-1] + (v[-1] - v[-13]) / 12 * np.arange(1, 13)]
            k = smooth(knee, knee + 12, a)
            far = [cv2.GaussianBlur(np.float32(pad(v)).reshape(1, -1), (0, 0), 5).ravel()[:len(a)] for v in (top, low)]
            top, low = [soft(v) * (1 - k) + f * k for v, f in zip((top, low), far)]
        else:
            top, low = soft(top), soft(low)
    return Edge(a + 0.5, (top + low) / 2, (low - top) / 2)


def body(front_pic, side_pic, front, side, a0, a1, stations, sides, centre=(0, 0), stamp=1.0, raised=None, lift=2.0, square=2.0, soft=1.0, path=None, inset=0.94,
         metal=0.0, rough=0.7, glow=None, night=0.0, zone='mat', caps=(True, True), stretch=1.0, dense=1.0, flat_ends=False):
    """Uzun gövde. front/side: Edge; path verilirse (a, b, eğri boyu) ekseni odur ve enine kesit eksene diktir.
    stamp: boyadaki çizgilerin kabartması, raised: (resim) -> maske yükselen sargı, lift onun yüksekliği (piksel)."""
    if path is None:
        s = np.linspace(a0, a1, int((a1 - a0) * dense))
        px, (py, half) = s, front.at(s)
        nx, ny = np.zeros_like(s), np.ones_like(s)
        length = s - a0
    else:
        px, py, half = path[:, 0], path[:, 1], path[:, 2]
        d = unit(np.gradient(path[:, :2], axis=0))
        nx, ny = -d[:, 1], d[:, 0]
        length = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(py)))]
    smid, shalf = side.at(px)
    girth = int(np.clip(np.median(half + shalf) * math.pi * dense, 24, 220))
    th = np.linspace(0, TAU, girth, endpoint=False)[:, None]
    sn, cs = np.sin(th), np.cos(th)
    fx, fy = px + nx * half * sn * inset, py + ny * half * sn * inset
    gx, gy = np.broadcast_to(px, fx.shape), smid - shalf * cs * inset
    w = np.abs(cs) ** 2.5 / (np.abs(cs) ** 2.5 + np.abs(sn) ** 2.5)
    front_rgb, side_rgb = grow(front_pic.rgb, front_pic.solid), grow(side_pic.rgb, side_pic.solid)
    two = lambda A, B: sample(A, fx, fy) * (w[..., None] if A.ndim == 3 else w) + sample(B, gx, gy) * ((1 - w)[..., None] if A.ndim == 3 else 1 - w)
    rgb = two(front_rgb, side_rgb)
    crop = lambda v: two(np.float32(v(front_pic)), np.float32(v(side_pic))) if callable(v) else v
    chart = Chart(rgb, crop(metal), crop(rough), crop(glow) if glow is not None else 0.0, crop(night), zone)
    light = cv2.cvtColor(np.float32(rgb), cv2.COLOR_BGR2LAB)[..., 0] / 100
    wrap = lambda v, k: cv2.GaussianBlur(np.vstack([v[-30:], v, v[:30]]), (0, 0), k, borderType=cv2.BORDER_REPLICATE)[30:30 + girth]
    bump = np.clip((wrap(light, 1.0) - wrap(light, 6.0)) * 6, -1, 1) * stamp
    if raised is not None:
        bump = bump * 0.6 + wrap(two(np.float32(raised(front_pic)), np.float32(raised(side_pic))), 0.8) * lift
    rows = stations if isinstance(stations, np.ndarray) else np.linspace(0, length[-1], stations)
    at = lambda v: np.interp(rows, length, v)
    ang = np.linspace(0, TAU, sides + 1)
    col = np.interp(rows, length, np.arange(len(length)))
    row = ang / TAU * girth
    u, v = np.meshgrid(col, row, indexing='ij')
    wide = np.vstack([bump, bump[:1]])
    d = sample(wide, u, np.minimum(v, girth - 0.01))
    if flat_ends:
        d *= np.minimum(1, np.minimum(np.arange(len(rows)), np.arange(len(rows))[::-1]) / 1.5)[:, None]
    k = (np.abs(np.sin(ang)) ** square + np.abs(np.cos(ang)) ** square) ** (-1 / square)
    f, g = at(half)[:, None] * k * np.sin(ang), at(shalf)[:, None] * k * np.cos(ang)
    r = np.hypot(f, g) + 1e-6
    f, g = f * (1 + d / r), g * (1 + d / r)
    P = np.stack([at(px)[:, None] + at(nx)[:, None] * f, (at(py)[:, None] + at(ny)[:, None] * f - centre[0]) * stretch, centre[1] - at(smid)[:, None] + g], -1)
    if stretch != 1.0:
        P[..., 1] = ((at(py)[:, None] - centre[0]) * stretch + at(ny)[:, None] * f)
    R, C = P.shape[:2]
    P = P.reshape(-1, 3)
    F = grid_faces(R, C)
    n = vertex_normals(P, F).reshape(R, C, 3)
    n[:, 0] = n[:, -1] = unit(n[:, 0] + n[:, -1])
    n = n.reshape(-1, 3)
    axis = np.stack([at(px), (at(py) - centre[0]) * stretch, centre[1] - at(smid)], 1)
    if ((P - np.repeat(axis, C, 0)) * n).sum() < 0:
        F, n = F[:, ::-1], -n
    uv = np.column_stack([u.ravel() + 0.5, v.ravel() + 0.5])
    meshes = [Mesh(P, F, n, chart, uv)]
    for end, on in ((0, caps[0]), (R - 1, caps[1])):
        if not on:
            continue
        ring = P[end * C:(end + 1) * C - 1]
        out = unit(axis[end] - axis[1 if end == 0 else R - 2])
        c = len(ring)
        q = np.vstack([ring, ring.mean(0)])
        tri = np.array([(i, (i + 1) % c, c) for i in range(c)])
        if np.cross(q[1] - q[0], q[c] - q[0]) @ out < 0:
            tri = tri[:, ::-1]
        far = 3 if end == 0 else -3
        cuv = np.vstack([uv[end * C:(end + 1) * C - 1], [uv[end * C, 0] + far * 2, girth * 0.25]])
        meshes.append(Mesh(q, tri, np.tile(out, (c + 1, 1)), chart, cuv))
    m = join(meshes)
    m = crisp(m, soft) if soft < 1 else m
    # Dikişte doku başa sarar: son sütun ilk satırın eşidir.
    chart.rgb = np.vstack([chart.rgb, chart.rgb[:1]])
    for name in ('metal', 'rough', 'glow', 'night'):
        a = getattr(chart, name)
        if isinstance(a, np.ndarray):
            setattr(chart, name, np.vstack([a, a[:1]]))
    return m


def blade(pic, edge, side, a0, a1, stations, section, centre, metal=0.9, rough=0.35, glow=0.0, night=0.0, colour=None, thick=1.0, least=0.35):
    """Namlu: iki kenarı resimden, kesiti `section` [(v -1..1, yükseklik 0..1)]; sırt ve ağız ayrı köşeler."""
    a = np.unique(np.r_[np.linspace(a0, a1, stations), a1 - np.array([14, 6, 2])])
    mid, half = edge.at(a)
    _, t = side.at(a)
    t = np.maximum(t * thick, least)
    v, h = np.array([s[0] for s in section], float), np.array([s[1] for s in section], float)
    P = np.stack([np.repeat(a[:, None], len(v), 1), mid[:, None] + half[:, None] * v * 0.985 - centre, t[:, None] * h], -1)
    R, C = P.shape[:2]
    # Kırıklar keskin kalsın: her şerit kendi köşelerini taşır.
    strips = []
    x0, x1 = int(a0) - 4, min(pic.w, int(a1) + 5)
    y0, y1 = int((mid - half).min()) - 4, int((mid + half).max()) + 5
    cut = lambda z: z[y0:y1, x0:x1] if isinstance(z, np.ndarray) else z
    src = pic.rgb if colour is None else colour
    inside = np.zeros((pic.h, pic.w), bool)
    for x in range(int(a0), min(pic.w, int(a1) + 1)):
        m, w = edge.at(x + 0.5)
        inside[max(0, int(m - w + 1)):int(m + w - 1) + 1, x] = True
    chart = Chart(grow(cut(src), cut(inside & pic.solid)), cut(metal), cut(rough), cut(glow), cut(night), 'metal')
    for c in range(C - 1):
        q = P[:, c:c + 2].reshape(-1, 3)
        f = grid_faces(R, 2)
        n = vertex_normals(q, f)
        if n[:, 2].sum() < 0:
            f, n = f[:, ::-1], -n
        strips.append(Mesh(q, f, n, chart, np.column_stack([q[:, 0] - x0, q[:, 1] + centre - y0])))
    front = join(strips)
    return join([front, front.mirror()])


def star(pic, centre, tips, valley, apex, base, mid, metal=1.0, rough=0.25, glow=0.0, soft=0.12, both=True, back=0.0):
    """Sırtlı yıldız: tips [(x, y)] sırayla, aralarında `valley` yarıçaplı çukur; tepesi `apex` piksel yüksek."""
    c = np.array(centre, float)
    tips = np.asarray(tips, float)
    order = np.argsort(np.arctan2(tips[:, 1] - c[1], tips[:, 0] - c[0]))
    tips = tips[order]
    ang = np.unwrap(np.arctan2(tips[:, 1] - c[1], tips[:, 0] - c[0]))
    gap = (ang + np.r_[ang[1:], ang[0] + TAU]) / 2
    low = c + np.stack([np.cos(gap), np.sin(gap)], 1) * valley
    ring = np.stack([tips, low], 1).reshape(-1, 2)
    x0, y0 = np.floor(ring.min(0)).astype(int) - 4
    x1, y1 = np.ceil(ring.max(0)).astype(int) + 5
    x0, y0 = max(0, x0), max(0, y0)
    m = pic.poly(ring)[y0:y1, x0:x1]
    cut = lambda z: z[y0:y1, x0:x1] if isinstance(z, np.ndarray) else z
    chart = Chart(grow(pic.rgb[y0:y1, x0:x1], cv2.erode(m.astype(np.uint8), np.ones((2, 2), np.uint8)).astype(bool)), cut(metal), cut(rough), cut(glow), 0.0, 'metal')
    n = len(ring)
    P = np.vstack([np.column_stack([ring[:, 0], ring[:, 1] - mid, np.full(n, base)]), [c[0], c[1] - mid, base + apex]])
    uv = np.vstack([ring, c]) - [x0, y0] + 0.5
    f = np.array([(i, (i + 1) % n, n) for i in range(n)])
    if np.cross(P[f[0, 1]] - P[f[0, 0]], P[n] - P[f[0, 0]])[2] < 0:
        f = f[:, ::-1]
    m = Mesh(P, f, vertex_normals(P, f), chart, uv)
    if back:                          # alttan kapanan kenar
        Q = P.copy()
        Q[:n, 2] -= 0
        Q[n, 2] = base - back
        m = join([m, Mesh(Q, f[:, ::-1], -vertex_normals(Q, f), chart, uv)])
    m = crisp(m, soft)
    return join([m, m.mirror()]) if both else m


# --- atlas ------------------------------------------------------------------
SIZE = 2048
#: Alt şerit ve kurdele yeri gölgelendiricide özeldir (material.ts, gear.ts); metal yerleri bugünkü kodun metal saydığı alanlardır.
ZONES = {
    'metal': [(0, 0, 576, 1024), (0, 1024, 1024, 512), (1280, 1536, 512, 256)],
    'mat': [(576, 0, 1472, 1024), (1024, 1024, 1024, 512), (512, 1536, 768, 256), (1792, 1536, 256, 256)],
    'ribbon': [(0, 1536, 512, 256)],
}
STRIP = 1792
#: Oyunun sıcak güneşi ve son işlemesi rengi sarartıp açar; resmin rengi ışık altında çıksın diye boya bu payla (doğrusal b, g, r) kısılır.
COUNTER = (0.95, 0.82, 0.77)
GAP = 3
R = dict(night=(0, 1792, 512, 256), crystal=(512, 1792, 256, 256), spark=(768, 1792, 256, 256), beam=(1024, 1792, 256, 128), sail=(1280, 1792, 256, 256), smoke=(1536, 1792, 512, 256))


class Atlas:
    """Raf raf dizer. Boya: rgb + a (1 mat, 0,5 kendi ışığıyla parlayan). Pay: r metal, g pürüz, b gece."""

    def __init__(self, strip):
        self.paint = np.full((SIZE, SIZE, 4), 0.35, np.float32)
        self.paint[..., 3] = 1
        self.share = np.zeros((SIZE, SIZE, 3), np.float32)
        self.share[..., 1] = 0.7
        self.paint[STRIP:, :, :3] = strip[STRIP:, :, :3]
        self.charts = []

    def add(self, chart):
        if not any(chart is c for c in self.charts):
            self.charts.append(chart)

    def pack(self):
        free = {z: [list(r) for r in rects] for z, rects in ZONES.items()}
        shape = lambda c: (c.size[0] + 2 * GAP, c.size[1] + 2 * GAP)
        for c in sorted(self.charts, key=lambda c: -max(shape(c)) * 4 - min(shape(c))):
            w, h = shape(c)
            best = None
            for zone in ([c.zone] if c.zone == 'ribbon' else [c.zone, 'mat', 'metal']):
                for i, (x, y, W, H) in enumerate(free[zone]):
                    for turned, (a, b) in ((False, (w, h)), (True, (h, w))):
                        if a <= W and b <= H:
                            score = (min(W - a, H - b), turned)
                            if best is None or score < best[0]:
                                best = (score, zone, i, turned, a, b)
                if best:
                    break
            if not best:
                raise SystemExit(f'atlasa sığmadı: {c.size} {c.zone}')
            _, zone, i, turned, a, b = best
            x, y, W, H = free[zone].pop(i)
            c.at, c.turned = (x + GAP, y + GAP), turned
            right, below = (x + a, y, W - a, H), (x, y + b, W, H - b)
            if W - a < H - b:
                right = (x + a, y, W - a, b)
            else:
                below = (x, y + b, a, H - b)
            free[zone] += [list(r) for r in (right, below) if r[2] > 8 and r[3] > 8]
            self._draw(c, a, b)
        used = sum((c.size[0] + 6) * (c.size[1] + 6) for c in self.charts)
        print(f'atlas: {len(self.charts)} parça, doluluk %{100 * used / (SIZE * STRIP):.0f}')

    def _draw(self, c, a, b):
        layers = np.dstack([c.rgb, 1 - 0.5 * np.clip(c.layer('glow'), 0, 1), c.layer('metal'), c.layer('rough'), c.layer('night')]).astype(np.float32)
        if c.turned:
            layers = np.transpose(layers, (1, 0, 2))
        layers = cv2.copyMakeBorder(layers[..., :4], GAP, GAP, GAP, GAP, cv2.BORDER_REPLICATE), cv2.copyMakeBorder(layers[..., 4:], GAP, GAP, GAP, GAP, cv2.BORDER_REPLICATE)
        x, y = c.at[0] - GAP, c.at[1] - GAP
        self.paint[y:y + b, x:x + a] = np.clip(layers[0], 0, 1)
        self.share[y:y + b, x:x + a] = np.clip(layers[1], 0, 1)

    @staticmethod
    def uv(m):
        c = m.chart
        q = m.uv[:, ::-1] if c.turned else m.uv
        return (q + c.at) / SIZE

    def save(self, name, quality=57, share_quality=50, size=1536, share_size=576):
        """Dizilim 2048'dir, dosya daha küçük yazılır: 1536'da bile metreye 1200 piksel düşer, iki metreden bakışın gereğinin iki katı."""
        a = self.paint.copy()
        a[:STRIP, :, :3] = (a[:STRIP, :, :3] ** 2.2 * COUNTER) ** (1 / 2.2)
        a = cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA)
        a[..., :3] = np.clip(a[..., :3] + .35 * (a[..., :3] - cv2.GaussianBlur(a[..., :3], (0, 0), .9)), 0, 1)
        a = np.uint8(np.round(a * 255))
        cv2.imwrite(str(OUT / f'{name}.webp'), a, [cv2.IMWRITE_WEBP_QUALITY, quality])
        s = cv2.resize(self.share, (share_size, share_size), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(OUT / f'{name}-pay.webp'), np.uint8(np.round(s[..., ::-1] * 255)), [cv2.IMWRITE_WEBP_QUALITY, share_quality])
        print(name, *(f'{(OUT / f).stat().st_size // 1024} KB' for f in (f'{name}.webp', f'{name}-pay.webp')))


# --- glb --------------------------------------------------------------------
class Glb:
    """Nicemlenmiş, sıkıştırılmamış GLB: bugünkü yükleyici meshopt çözücüsü taşımaz."""
    BYTE, UBYTE, SHORT, USHORT = 5120, 5121, 5122, 5123

    def __init__(self):
        self.bin = b''
        self.g = dict(asset=dict(version='2.0', generator='assets-src/silah'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[],
                      extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'])
        self.triangles = 0

    def _view(self, data, target, stride=None):
        self.bin += b'\0' * (-len(self.bin) % 4)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(data), target=target)
        if stride:
            v['byteStride'] = stride
        self.bin += data
        self.g['bufferViews'].append(v)
        return len(self.g['bufferViews']) - 1

    def _accessor(self, a, kind, shape, normalized=True, bounds=False, target=34962, count=None):
        v = self._view(a.tobytes(), target, a.shape[1] * a.itemsize if a.ndim == 2 else None)
        acc = dict(bufferView=v, componentType=kind, count=len(a), type=shape)
        if normalized:
            acc['normalized'] = True
        if bounds:
            acc.update(min=a[:, :3].min(0).tolist(), max=a[:, :3].max(0).tolist())
        self.g['accessors'].append(acc)
        return len(self.g['accessors']) - 1

    def material(self, name):
        names = [m['name'] for m in self.g['materials']]
        if name not in names:
            self.g['materials'].append(dict(name=name, doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1)))
            return len(names)
        return names.index(name)

    def mesh(self, name, p, n, uv, colour, f, material='silah', target=None, translation=None, extras=None):
        """target: (konum, normal) çekili yay. Bütün konumlar ±1 m içinde: metre, düğüm ölçeği olmadan 16 bite sığar; kod `position.y`yi metre okur."""
        pack = lambda v, top, kind: np.pad(np.round(np.clip(v, -1, 1) * top), ((0, 0), (0, 1))).astype(kind)
        cols = [pack(p, 32767, '<i2'), pack(n, 127, np.int8), np.round(np.clip(uv, 0, 1) * 65535).astype('<u2'), np.round(np.clip(colour, 0, 1) * 255).astype(np.uint8)]
        if target is not None:
            cols += [pack(target[0] - p, 32767, '<i2'), pack(target[1] - n, 127, np.int8)]
        key = np.concatenate([c.view(np.uint8).reshape(len(p), -1) for c in cols], 1)
        _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
        f = back.ravel()[f]
        f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        # Köşeler üçgen sırasında dizilir: önbellek ve sıkışma dostu.
        _, seen = np.unique(f.ravel(), return_index=True)
        order = f.ravel()[np.sort(seen)]
        rank = np.zeros(len(first), int)
        rank[order] = np.arange(len(order))
        cols = [c[first][order] for c in cols]
        f = rank[f].astype('<u2')
        attributes = dict(POSITION=self._accessor(cols[0], self.SHORT, 'VEC3', bounds=True), NORMAL=self._accessor(cols[1], self.BYTE, 'VEC3'),
                          TEXCOORD_0=self._accessor(cols[2], self.USHORT, 'VEC2'), COLOR_0=self._accessor(cols[3], self.UBYTE, 'VEC4'))
        prim = dict(attributes=attributes, material=self.material(material), indices=self._accessor(f.reshape(-1), self.USHORT, 'SCALAR', False, target=34963))
        if target is not None:
            prim['targets'] = [dict(POSITION=self._accessor(cols[4], self.SHORT, 'VEC3', bounds=True), NORMAL=self._accessor(cols[5], self.BYTE, 'VEC3'))]
        self.g['meshes'].append(dict(name=name, primitives=[prim]))
        self.triangles += len(f)
        node = dict(name=name, mesh=len(self.g['meshes']) - 1)
        self.node(node, translation, extras)
        return len(f)

    def node(self, node, translation=None, extras=None):
        if translation is not None:
            node['translation'] = [round(float(x), 5) for x in translation]
        if extras:
            node['extras'] = extras
        self.g['nodes'].append(node)
        self.g['scenes'][0]['nodes'].append(len(self.g['nodes']) - 1)

    def save(self, path):
        self.g['buffers'] = [dict(byteLength=len(self.bin))]
        head = json.dumps(self.g, separators=(',', ':')).encode()
        head += b' ' * (-len(head) % 4)
        data = self.bin + b'\0' * (-len(self.bin) % 4)
        blob = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(head) + 8 + len(data)) + struct.pack('<II', len(head), 0x4E4F534A) + head + struct.pack('<II', len(data), 0x004E4942) + data
        Path(path).write_bytes(blob)
        return len(blob)
