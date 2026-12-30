"""Kıl izli fırça darbeleriyle çok kanallı resim boyayan küçük kütüphane. Bütün doğa dokuları bunu kullanır."""
import cv2
import numpy as np

STAMP_W, STAMP_H = 192, 64


def noise(shape, cell, rng, wrap=False):
    """[0,1] değer gürültüsü; cell = (y, x) hücre boyu piksel."""
    gy, gx = max(2, round(shape[0] / cell[0])), max(2, round(shape[1] / cell[1]))
    if not wrap:
        return cv2.resize(rng.random((gy + 1, gx + 1)).astype(np.float32), (shape[1], shape[0]), interpolation=cv2.INTER_CUBIC)
    g = np.pad(rng.random((gy, gx)).astype(np.float32), 2, mode="wrap")
    big = cv2.resize(g, ((gx + 4) * shape[1] // gx, (gy + 4) * shape[0] // gy), interpolation=cv2.INTER_CUBIC)
    oy, ox = 2 * shape[0] // gy, 2 * shape[1] // gx
    return big[oy:oy + shape[0], ox:ox + shape[1]]


def fbm(shape, cell, rng, octaves=4, wrap=False):
    out, amp, total = np.zeros(shape, np.float32), 1.0, 0.0
    for i in range(octaves):
        c = max(2, cell / 2 ** i)
        out += amp * noise(shape, (c, c), rng, wrap)
        total += amp
        amp *= 0.5
    return out / total


def make_stamps(rng, count=28):
    """Her damga: (örtme, kıl yüksekliği). Uç kısımda boya biter, kıllar ayrılır."""
    v, u = np.mgrid[-1:1:STAMP_H * 1j, 0:1:STAMP_W * 1j].astype(np.float32)
    stamps = []
    for _ in range(count):
        bristle = 0.65 * noise(u.shape, (3, 90), rng) + 0.35 * noise(u.shape, (2, 26), rng)
        edge = 1 - np.abs(v + 0.16 * (noise(u.shape, (64, 40), rng) - 0.5)) ** rng.uniform(3, 7)
        dry = np.clip((u + 0.12 * v * v - rng.uniform(0.45, 0.75)) / 0.4, 0, 1)
        round_start = 0.09 * v * v + rng.uniform(-0.05, 0.05) * v
        start = np.clip((u - round_start) / 0.05 + 0.5 * (bristle - 0.5), 0, 1)
        cover = np.clip(edge * 4, 0, 1) * start * np.clip((bristle - dry * 0.95 + 0.12) * 7, 0, 1)
        ridge = np.exp(-((np.abs(v) - 0.84) / 0.1) ** 2) * 0.25
        height = np.clip(0.2 + 0.7 * bristle + ridge, 0, 1)
        cover[:, -2:] = cover[:2] = cover[-2:] = 0
        stamps.append((cover, height))
    return stamps


def stroke(canvas, stamps, rng, x, y, length, width, angle, color, opacity=1.0, relief=0.0, wrap=False, height=None):
    """canvas HxWxC üstüne tek darbe. relief: kıl izinin renge etkisi."""
    h, w = canvas.shape[:2]
    c, s = np.cos(angle), np.sin(angle)
    r = int(0.5 * (abs(length * c) + abs(width * s))) + 2, int(0.5 * (abs(length * s) + abs(width * c))) + 2
    sx, sy = length / STAMP_W, width / STAMP_H
    m = np.float32([[c * sx, -s * sy, r[0] - c * length / 2 + s * width / 2], [s * sx, c * sy, r[1] - s * length / 2 - c * width / 2]])
    cover, bristle = stamps[rng.integers(len(stamps))]
    size = (2 * r[0] + 1, 2 * r[1] + 1)
    a = cv2.warpAffine(cover, m, size, flags=cv2.INTER_AREA)
    b = cv2.warpAffine(bristle, m, size, flags=cv2.INTER_AREA)
    x0, y0 = int(x) - r[0], int(y) - r[1]
    if wrap:
        ys, xs = np.arange(y0, y0 + size[1]) % h, np.arange(x0, x0 + size[0]) % w
        idx = np.ix_(ys, xs)
    else:
        cx0, cy0, cx1, cy1 = max(0, x0), max(0, y0), min(w, x0 + size[0]), min(h, y0 + size[1])
        if cx0 >= cx1 or cy0 >= cy1:
            return
        a, b = (q[cy0 - y0:cy1 - y0, cx0 - x0:cx1 - x0] for q in (a, b))
        idx = np.s_[cy0:cy1, cx0:cx1]
    a = (a * opacity)[..., None]
    canvas[idx] = canvas[idx] * (1 - a) + (color + relief * (b[..., None] - 0.55)) * a
    if height is not None:
        height[idx] = height[idx] * (1 - a[..., 0]) + b * a[..., 0]


def paint(target, angle, layers, rng, stamps, relief=0.05, jitter=0.03, canvas=None, skip=None):
    """target'ı büyükten küçüğe darbelerle yeniden boyar. layers: (uzunluk, genişlik, aralık, opaklık)."""
    h, w, ch = target.shape
    canvas = target.copy() if canvas is None else canvas
    for length, width, gap, opacity in layers:
        soft = cv2.GaussianBlur(target, (0, 0), max(0.6, width * 0.22)).reshape(h, w, ch)
        pts = [(x, y) for y in np.arange(gap / 2, h, gap) for x in np.arange(gap / 2, w, gap)]
        rng.shuffle(pts)
        for x, y in pts:
            x, y = x + rng.uniform(-gap, gap) * 0.6, y + rng.uniform(-gap, gap) * 0.6
            ix, iy = int(np.clip(x, 0, w - 1)), int(np.clip(y, 0, h - 1))
            if skip is not None and skip[iy, ix]:
                continue
            color = soft[iy, ix] + rng.normal(0, jitter)
            stroke(canvas, stamps, rng, x, y, length * rng.uniform(0.7, 1.3), width * rng.uniform(0.7, 1.2),
                   angle[iy, ix] + rng.normal(0, 0.16), color, opacity, relief)
    return canvas


def bleed(rgb, alpha, rounds=24):
    """Saydam yerlere komşu rengi yayar; mip kenarında koyu saçak olmaz."""
    a = np.clip(alpha, 0, 1)[..., None]
    color, weight = rgb * a, a.copy()
    out = rgb.copy()
    hole = a[..., 0] < 0.05
    for i in range(rounds):
        k = 1.5 * 1.25 ** i
        cc = cv2.GaussianBlur(color, (0, 0), k)
        ww = cv2.GaussianBlur(weight, (0, 0), k)
        fill = hole & (ww > 1e-3)
        out[fill] = cc[fill] / ww[fill][:, None]
        hole &= ~fill
        if not hole.any():
            break
    return out


def save(path, img, quality=90, lossless=False):
    from PIL import Image
    data = (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(data).save(path, quality=quality, lossless=lossless, method=6, exact=True, alpha_quality=95)
    import os
    print(path, data.shape, os.path.getsize(path) // 1024, "KB")
