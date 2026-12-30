"""cicek.webp 2048x1024: 8 kır çiçeği (256x1024 sütun), renkli. Sıra: gelincik x2, peygamber çiçeği x2, papatya, çan çiçeği, düğün çiçeği, civanperçemi."""
import sys
import cv2
import numpy as np
from basak import ribbon
from firca import bleed, make_stamps, noise, save, stroke

SS, W, H = 2, 256, 1024
rng = np.random.default_rng(31)
stamps = make_stamps(rng, 16)
GREEN = [(0.27, 0.36, 0.13), (0.36, 0.45, 0.16), (0.2, 0.29, 0.13)]


def stem(img, pts, w0, w1, color=GREEN[1]):
    layer = np.zeros_like(img)
    n = len(pts)
    ribbon(layer, pts, np.linspace(w0, w1, n) * SS, 0.45, 0, 0)
    a = layer[..., 3:]
    img[..., :3] = img[..., :3] * (1 - a) + np.array(color) * (0.4 + layer[..., :1] * 1.2) * a
    img[..., 3:] = np.maximum(img[..., 3:], a)


def path(x, y0, y1, sway, n=20):
    t = np.linspace(0, 1, n)
    return np.stack([x + sway * np.sin(t * 2.2) * 30 * SS, y0 + (y1 - y0) * t], 1)


def petal(img, cx, cy, angle, length, width, color, squash=1.0, ragged=0.0, dabs=7):
    """Yaprak biçimli maske içine boyuna fırça darbeleri."""
    n = 26
    t = np.linspace(0, 1, n)
    prof = np.sin(np.pi * t ** 0.62) ** 0.7 * width / 2
    prof[-1] = width * 0.12
    left = np.stack([t * length, prof + rng.normal(0, ragged, n) * width], 1)
    right = np.stack([t[::-1] * length, -prof[::-1] + rng.normal(0, ragged, n) * width], 1)
    p = np.concatenate([left, right])
    c, s = np.cos(angle), np.sin(angle)
    p = p @ np.array([[c, s], [-s, c]]) * (1, squash) + (cx, cy)
    m = np.zeros(img.shape[:2], np.uint8)
    cv2.fillPoly(m, [np.round(p * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    x0, y0 = np.maximum(0, np.floor(p.min(0)).astype(int) - 2)
    x1, y1 = np.ceil(p.max(0)).astype(int) + 3
    box = np.s_[y0:y1, x0:x1]
    color = np.array(color, np.float32)
    layer = np.ones((*img[box].shape[:2], 3), np.float32) * color * rng.uniform(0.72, 0.92)
    aa = np.arctan2(np.sin(angle) * squash, np.cos(angle))
    for i in range(dabs):
        k, v = rng.uniform(0.25, 0.95), rng.uniform(-0.4, 0.4) * width
        px, py = cx + (c * k * length - s * v) - x0, cy + (s * k * length + c * v) * squash - y0
        stroke(layer, stamps, rng, px, py, length * 0.7, width * 0.34, aa + rng.normal(0, 0.12), color * (0.62 + 0.62 * k * rng.uniform(0.75, 1.15)), 0.9, 0.16)
    a = (m[box] / 255.0).astype(np.float32)[..., None]
    img[box][..., :3] = img[box][..., :3] * (1 - a) + layer * a
    img[box][..., 3:] = np.maximum(img[box][..., 3:], a)


def disc(img, x, y, r, color, squash=1.0, dots=26):
    for i in range(dots):
        a, d = rng.random() * 6.283, np.sqrt(rng.random()) * r
        px, py = x + np.cos(a) * d, y + np.sin(a) * d * squash
        c = np.array(color) * rng.uniform(0.65, 1.3) * (1.1 - 0.35 * (py - y) / r)
        cv2.circle(img, (int(px * 16), int(py * 16)), int(r * 0.24 * 16), (*map(float, c), 1.0), -1, cv2.LINE_AA, 4)


def leaf(img, x, y, side, length, color=GREEN[0]):
    t = np.linspace(0, 1, 16)
    p = np.stack([x + side * length * t * 0.8, y - length * (0.9 * t - 0.6 * t ** 2.2)], 1)
    layer = np.zeros_like(img)
    ribbon(layer, p, np.sin(np.pi * np.clip(t * 0.92 + 0.06, 0, 1)) * length * 0.13 + 1, 0.5, 0, 0)
    a = layer[..., 3:]
    img[..., :3] = img[..., :3] * (1 - a) + np.array(color) * (0.4 + layer[..., :1] * 1.3) * a
    img[..., 3:] = np.maximum(img[..., 3:], a)


def poppy(img, x, y, r, red):
    for back, ang, squash in ((1, (-2.5, -1.57, -0.65), 0.72), (0, (2.75, 0.4, 1.57), 0.5)):
        for a in ang:
            petal(img, x, y - (0.08 if back else 0) * r, a + rng.normal(0, 0.1), r * (1.12 if back else 0.98), r * 1.35, np.array(red) * (0.85 if back else 1.08), squash, 0.018, 13)
        if back:
            disc(img, x, y - r * 0.05, r * 0.3, (0.1, 0.06, 0.12), 0.6)
            disc(img, x, y - r * 0.08, r * 0.13, (0.35, 0.42, 0.2), 0.7, 12)


def cornflower(img, x, y, r, blue):
    disc(img, x, y + r * 0.42, r * 0.24, (0.28, 0.33, 0.16), 1.2)
    for ring, n, k in ((0.85, 13, 1.0), (1.0, 11, 0.6)):
        for i in range(n):
            a = i / n * 6.283 + rng.normal(0, 0.1)
            L = r * k * rng.uniform(0.85, 1.1)
            for f in (-0.2, 0, 0.2):
                petal(img, x, y, a + f, L * (1 - abs(f) * 0.5), L * 0.2, np.array(blue) * ring * rng.uniform(0.8, 1.25), 0.68, 0.01, 3)
    disc(img, x, y, r * 0.2, (0.3, 0.14, 0.45), 0.7, 14)


def daisy(img, x, y, r):
    for i in range(17):
        petal(img, x, y, i / 17 * 6.283 + rng.normal(0, 0.05), r * rng.uniform(0.92, 1.05), r * 0.3, (0.97, 0.95, 0.9), 0.62, 0.01, 4)
    disc(img, x, y - r * 0.03, r * 0.27, (0.93, 0.66, 0.14), 0.7)


def bell(img, x, y, r, side):
    for a in (0.9, 1.25, 1.6, 1.95, 2.3):
        petal(img, x, y, a - side * 0.35, r * 1.25, r * 0.55, (0.55, 0.4, 0.82), 1, 0.01, 5)


def cup(img, x, y, r):
    for a in (-2.7, -2.0, -1.57, -1.1, -0.45, 2.6, 0.55, 1.57):
        petal(img, x, y, a, r, r * 0.95, (0.98, 0.78, 0.13), 0.6, 0.01, 6)
    disc(img, x, y, r * 0.24, (0.8, 0.5, 0.08), 0.7, 12)


def column(i):
    img = np.zeros((H * SS, W * SS, 4), np.float32)
    w, h, S = W * SS, H * SS, SS
    if i < 2:
        for x, top, r in ([(0.5, 0.13, 92)] if i == 0 else [(0.6, 0.12, 76), (0.33, 0.36, 60)]):
            p = path(w * 0.5, h, h * top, (x - 0.5) * 5)
            p[:, 0] += (x - 0.5) * w * np.linspace(0, 1, 20)
            stem(img, p, 6, 4)
            poppy(img, *p[-1], r * S, (0.9, 0.2, 0.09) if i == 0 else (0.94, 0.27, 0.1))
        for k in range(4):
            leaf(img, w * 0.5, h * (0.97 - 0.1 * k), (-1) ** k, 105 * S)
    elif i < 4:
        for x, top, r in ([(0.5, 0.12, 74), (0.74, 0.34, 50)] if i == 2 else [(0.4, 0.14, 66), (0.7, 0.27, 56), (0.25, 0.4, 44)]):
            p = path(w * 0.5, h, h * top, (x - 0.5) * 3)
            p[:, 0] += (x - 0.5) * w * np.linspace(0, 1, 20) ** 1.5
            stem(img, p, 5, 3, (0.36, 0.43, 0.27))
            cornflower(img, *p[-1], r * S, (0.24, 0.33, 0.86) if i == 2 else (0.32, 0.36, 0.9))
        for k in range(5):
            leaf(img, w * 0.5, h * (0.95 - 0.12 * k), (-1) ** k, 95 * S, (0.33, 0.41, 0.24))
    elif i == 4:
        for x, top, r in ((0.5, 0.1, 58), (0.24, 0.27, 48), (0.77, 0.3, 50), (0.42, 0.45, 42)):
            p = path(w * 0.5, h, h * top, (x - 0.5) * 2)
            p[:, 0] += (x - 0.5) * w * np.linspace(0, 1, 20) ** 1.3
            stem(img, p, 4, 3)
            daisy(img, *p[-1], r * S)
        for k in range(6):
            leaf(img, w * 0.5, h * (0.98 - 0.06 * k), (-1) ** k, 80 * S)
    elif i == 5:
        p = path(w * 0.5, h, h * 0.07, 0.4, 26)
        stem(img, p, 6, 2.5)
        for k in range(8, 26):
            s = (-1) ** k
            bell(img, p[k, 0] + s * 26 * S * (1.25 - k / 34), p[k, 1], 25 * S * (1.35 - k / 32), s)
        for k in range(4):
            leaf(img, w * 0.5, h * (0.97 - 0.08 * k), (-1) ** k, 110 * S)
    elif i == 6:
        for x, top, r in ((0.45, 0.14, 46), (0.76, 0.26, 40), (0.2, 0.33, 38)):
            p = path(w * 0.5, h, h * top, (x - 0.5) * 2)
            p[:, 0] += (x - 0.5) * w * np.linspace(0, 1, 20) ** 1.4
            stem(img, p, 4, 2.6)
            cup(img, *p[-1], r * S)
        for k in range(6):
            leaf(img, w * 0.5, h * (0.98 - 0.09 * k), (-1) ** k, 90 * S)
    else:
        base = path(w * 0.5, h, h * 0.3, 0.3)
        stem(img, base, 6, 5)
        for x, y in ((0.5, 0.12), (0.3, 0.16), (0.7, 0.155), (0.16, 0.22), (0.84, 0.215)):
            q = np.stack([np.linspace(base[-1, 0], w * x, 8), np.linspace(base[-1, 1], h * y, 8)], 1)
            stem(img, q, 3.5, 2)
            for _ in range(26):
                disc(img, w * x + rng.normal(0, 17) * S, h * y + rng.normal(0, 7) * S, 7 * S, np.array((0.95, 0.93, 0.88)) * rng.uniform(0.8, 1.05), 0.8, 5)
        for k in range(6):
            leaf(img, w * 0.5, h * (0.96 - 0.09 * k), (-1) ** k, 90 * S)
    img[..., :3] *= (1 - 0.5 * np.linspace(0, 1, h)[:, None, None] ** 3) * (0.94 + 0.12 * noise((h, w), (40, 5), rng))[..., None]
    a = np.clip(img[..., 3], 0, 1)
    out = cv2.resize(np.dstack([bleed(img[..., :3], a, 12), a]), (W, H), interpolation=cv2.INTER_AREA)
    out[:2, :, 3] = out[:, :2, 3] = out[:, -2:, 3] = 0
    return out


if __name__ == "__main__":
    save(sys.argv[1], np.hstack([column(i) for i in range(8)]), 90)
