"""yaban.webp 2048x1024: bölge yer bitkileri, 4x2 karo, renkli; kök alt ortada.
Sıra: eğrelti, genç eğrelti, ışıyan mantar, yosun yastığı | kıyı otu, kül otu, kırağılı ot, papatya öbeği."""
import sys
from multiprocessing import Pool
import cv2
import numpy as np
import cicek
from cicek import daisy, disc, petal, stem
from firca import bleed, noise, save, stroke

T, SS = 512, 2
S = T * SS
rng = np.random.default_rng(3)


def blade(img, x, y, a, long, width, color, droop, tip=None):
    """Tek ot yaprağı: dipten uca renk değiştiren kavisli şerit."""
    n = 14
    p = [np.array([x, y])]
    for i in range(n):
        a += droop * np.cos(a) * (i / n) * 0.19
        p.append(p[-1] + np.array([np.cos(a), np.sin(a)]) * long / n)
    p = np.array(p)
    d = np.gradient(p, axis=0)
    d /= np.linalg.norm(d, axis=1)[:, None] + 1e-6
    side = np.stack([-d[:, 1], d[:, 0]], 1)
    t = np.linspace(0, 1, n + 1)
    w = (width * np.sin(np.pi * np.clip(t * 0.86 + 0.12, 0, 1)) ** 0.8)[:, None]
    base, end = np.array(color), np.array(color) * 1.35 if tip is None else np.array(tip)
    for i in range(n):
        c = base * (1 - t[i]) + end * t[i]
        for lo, hi, k in ((-0.5, 0.05, 0.78), (0.0, 0.5, 1.12)):
            q = np.stack([p[i] + side[i] * w[i] * lo, p[i] + side[i] * w[i] * hi, p[i + 1] + side[i + 1] * w[i + 1] * hi, p[i + 1] + side[i + 1] * w[i + 1] * lo])
            cv2.fillPoly(img, [np.round(q * 16).astype(np.int32)], (*map(float, c * k), 1.0), cv2.LINE_AA, 4)
    return p


def frond(img, x, y, a, long, color, curl=0.0):
    """Eğrelti dalı: ana damar boyunca küçülen yaprakçıklar."""
    n, p = 26, [np.array([x, y])]
    for i in range(n):
        a += np.cos(a) * 0.052 + curl * (i / n) ** 3
        p.append(p[-1] + np.array([np.cos(a), np.sin(a)]) * long / n)
    p = np.array(p)
    stem(img, p, 3.2, 1.2, tuple(np.array(color) * 0.7))
    for i in range(3, n + 1):
        t = i / n
        d = p[i] - p[i - 1]
        b, size = np.arctan2(d[1], d[0]), long * 0.27 * np.sin(np.pi * min(1, t * 0.9 + 0.12)) ** 0.8 * (1.05 - 0.55 * t) + 5
        for s in (-1, 1):
            c = np.array(color) * (0.72 + 0.62 * t) * rng.uniform(0.85, 1.15) * (1.14 if s * np.cos(b) < 0 else 0.86)
            petal(img, *p[i], b + s * (1.12 - 0.35 * t), size, size * 0.27, c, 1, 0.012, 2)


def fern(young):
    img = np.zeros((S, S, 4), np.float32)
    count = 7 if young else 11
    order = sorted(range(count), key=lambda i: -abs(i - (count - 1) / 2))
    for i in order:
        k = i / (count - 1) - 0.5
        a = -np.pi / 2 + k * (1.5 if young else 2.3) + rng.normal(0, 0.06)
        c = np.array((0.3, 0.5, 0.17) if young else (0.2, 0.4, 0.16)) * (0.72 + 0.5 * (1 - abs(k) * 1.5))
        frond(img, S / 2 + k * 40 * SS, S * 0.985, a, S * (0.72 if young else 0.66) * rng.uniform(0.85, 1.05), c, 0.12 * np.sign(k + 0.01) if young else 0)
    return img


def cap(img, x, y, r, tall):
    """Mantar: ışık alttan ve kenardan sızar. Mavi-yeşil parlaklık ışıma maskesidir."""
    p = np.stack([np.linspace(x + rng.normal(0, 10), x, 12), np.linspace(y + tall, y, 12)], 1)
    stem(img, p, r / SS * 0.26, r / SS * 0.16, (0.5, 0.78, 0.66))
    cv2.ellipse(img, (int(x * 16), int((y + r * 0.1) * 16)), (int(r * 0.95 * 16), int(r * 0.3 * 16)), 0, 0, 360, (0.62, 1.0, 0.72, 1), -1, cv2.LINE_AA, 4)
    for k in range(9):
        a = np.pi * (k + 0.5) / 9
        cv2.line(img, (int(x), int(y + r * 0.05)), (int(x + np.cos(a) * r * 0.9), int(y + r * 0.1 + np.sin(a) * r * 0.26)), (0.35, 0.78, 0.55, 1), 2, cv2.LINE_AA)
    n = 30
    t = np.linspace(np.pi, 2 * np.pi, n)
    top = np.stack([x + np.cos(t) * r, y + r * 0.08 + np.sin(t) * r * 0.72 * (0.9 + 0.1 * np.sin(t * 3))], 1)
    low = np.stack([x + np.cos(t[::-1]) * r, y + r * 0.08 - np.sin(t[::-1]) * r * 0.12], 1)
    m = np.zeros((S, S), np.uint8)
    cv2.fillPoly(m, [np.round(np.concatenate([top, low]) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    x0, y0, x1, y1 = [int(np.clip(v, 0, S)) for v in (x - r - 3, y - r, x + r + 3, y + r * 0.4)]
    layer = np.ones((y1 - y0, x1 - x0, 3), np.float32) * np.array((0.17, 0.4, 0.38))
    for k in range(34):
        u, v = rng.uniform(-0.9, 0.9), rng.uniform(-0.7, 0.05)
        lit = 0.55 + 0.75 * max(0, -v) + 0.3 * -u
        stroke(layer, cicek.stamps, rng, x + u * r - x0, y + v * r - y0, r * 0.7, r * 0.2, u * 1.1, np.array((0.24, 0.62, 0.52)) * lit, 0.85, 0.14)
    a = (m[y0:y1, x0:x1] / 255.0).astype(np.float32)[..., None]
    img[y0:y1, x0:x1, :3] = img[y0:y1, x0:x1, :3] * (1 - a) + layer * a
    img[y0:y1, x0:x1, 3:] = np.maximum(img[y0:y1, x0:x1, 3:], a)
    for _ in range(7):
        u, v = rng.uniform(-0.75, 0.75), rng.uniform(-0.5, -0.05)
        cv2.ellipse(img, (int(x + u * r), int(y + v * r * (1 - 0.4 * u * u))), (max(2, int(r * 0.07)), max(2, int(r * 0.045))), 0, 0, 360, (0.72, 1.0, 0.8, 1), -1, cv2.LINE_AA)


def mushrooms():
    img = np.zeros((S, S, 4), np.float32)
    for x, y, r in ((0.3, 0.52, 62), (0.73, 0.6, 50), (0.52, 0.3, 82), (0.16, 0.76, 34), (0.6, 0.78, 40), (0.86, 0.82, 26), (0.4, 0.85, 26)):
        cap(img, x * S, y * S, r * SS, S * (0.985 - y))
    return img


def cushion():
    """Yosun yastığı: binlerce küçük yıldız, arada pembe dağ çiçeği."""
    img = np.zeros((S, S, 4), np.float32)
    for i in range(1500):
        k = i / 1500
        a, r = rng.random() * np.pi, np.sqrt(rng.random())
        x, y = S / 2 + np.cos(a) * r * S * 0.46, S * 0.98 - np.sin(a) * r * S * 0.4 * (0.9 + 0.1 * np.sin(a * 5))
        lit = 0.45 + 0.75 * (1 - y / S) * 1.4 + 0.25 * k - 0.15 * np.cos(a)
        disc(img, x, y, rng.uniform(5, 11) * SS, np.array((0.36, 0.46, 0.14)) * lit, 0.8, 5)
    for i in range(46):
        a, r = rng.uniform(0.25, 2.9), rng.uniform(0.45, 0.98)
        x, y = S / 2 + np.cos(a) * r * S * 0.44, S * 0.97 - np.sin(a) * r * S * 0.4
        for j in range(5):
            petal(img, x, y, j * 1.257 + a, 9 * SS, 8 * SS, np.array((0.93, 0.55, 0.72)) * rng.uniform(0.85, 1.1), 0.8, 0.01, 2)
        disc(img, x, y, 2.6 * SS, (0.95, 0.85, 0.4), 1, 5)
    return img


def shore():
    """Kıyı otu: uzun, gümüşi, tohum başaklı."""
    img = np.zeros((S, S, 4), np.float32)
    for i in range(90):
        k = i / 90
        a = -np.pi / 2 + rng.normal(0, 0.36)
        c = np.array((0.42, 0.5, 0.33)) * (0.55 + 0.6 * k)
        blade(img, S / 2 + rng.normal(0, 34) * SS, S * 0.99, a, S * rng.uniform(0.5, 0.9), rng.uniform(5, 9) * SS, c, rng.uniform(0.6, 1.6), np.array((0.82, 0.78, 0.55)) * (0.75 + 0.35 * k))
    for i in range(7):
        a = -np.pi / 2 + rng.normal(0, 0.2)
        p = blade(img, S / 2 + rng.normal(0, 20) * SS, S * 0.99, a, S * rng.uniform(0.78, 0.92), 3.4 * SS, (0.6, 0.58, 0.36), 0.5)
        for j in range(9, 15):
            for s in (-1, 1):
                petal(img, *p[j], np.arctan2(*(p[j] - p[j - 1])[::-1]) + s * 0.3, 26 * SS, 7 * SS, np.array((0.88, 0.76, 0.5)) * rng.uniform(0.8, 1.1), 1, 0.01, 2)
    return img


def cinder():
    """Kül otu: kömürleşmiş dip, soluk altın uç, birkaçının ucunda kor."""
    img = np.zeros((S, S, 4), np.float32)
    for i in range(64):
        k = i / 64
        a = -np.pi / 2 + rng.normal(0, 0.5)
        tip = np.array((0.68, 0.52, 0.34)) * (0.65 + 0.5 * k)
        p = blade(img, S / 2 + rng.normal(0, 46) * SS, S * 0.99, a, S * rng.uniform(0.3, 0.8), rng.uniform(4, 8) * SS, np.array((0.16, 0.12, 0.14)) * (0.8 + 0.5 * k), rng.uniform(0.2, 1.7), tip)
        if rng.random() < 0.2:
            disc(img, *p[-2], 4 * SS, (1.0, 0.42, 0.1), 1, 7)
    return img


def frosted():
    """Kırağılı ot: soluk saplar, üst kenarda buz taneleri."""
    img = np.zeros((S, S, 4), np.float32)
    for i in range(58):
        k = i / 58
        a = -np.pi / 2 + rng.normal(0, 0.42)
        p = blade(img, S / 2 + rng.normal(0, 44) * SS, S * 0.99, a, S * rng.uniform(0.35, 0.88), rng.uniform(4, 8) * SS, np.array((0.42, 0.44, 0.52)) * (0.6 + 0.6 * k), rng.uniform(0.3, 1.5), np.array((0.8, 0.88, 1.0)) * (0.8 + 0.25 * k))
        for j in range(5, 15):
            if rng.random() < 0.65:
                disc(img, p[j, 0], p[j, 1] - 2 * SS, rng.uniform(3, 6.5) * SS, np.array((0.9, 0.95, 1.05)), 0.8, 4)
    return img


def daisies():
    """Papatya öbeği: yonca yaprakları arasında 9 çiçek."""
    img = np.zeros((S, S, 4), np.float32)
    for i in range(80):
        a = -np.pi / 2 + rng.normal(0, 0.75)
        blade(img, S / 2 + rng.normal(0, 80) * SS, S * 0.99, a, S * rng.uniform(0.2, 0.5), rng.uniform(5, 11) * SS, np.array((0.2, 0.32, 0.09)) * rng.uniform(0.7, 1.2), rng.uniform(0.3, 1.4), np.array((0.46, 0.58, 0.18)) * rng.uniform(0.8, 1.15))
    for x, y, r in ((0.2, 0.4, 40), (0.8, 0.36, 42), (0.36, 0.24, 46), (0.62, 0.17, 50), (0.5, 0.42, 44), (0.1, 0.62, 32), (0.9, 0.6, 34), (0.32, 0.56, 36), (0.7, 0.55, 38)):
        q = np.stack([S * (0.5 + (x - 0.5) * np.linspace(0.3, 1, 16) ** 1.2), S * np.linspace(0.99, y, 16)], 1)
        stem(img, q, 3.6, 2.4, (0.34, 0.45, 0.16))
        daisy(img, x * S, y * S, r * SS)
    return img


TILES = [lambda: fern(False), lambda: fern(True), mushrooms, cushion, shore, cinder, frosted, daisies]


def build(i):
    global rng
    rng = cicek.rng = np.random.default_rng(210 + i)
    img = TILES[i]()
    dim = 1 - 0.45 * np.linspace(0, 1, S)[:, None, None] ** 4
    img[..., :3] *= dim * (0.93 + 0.14 * noise((S, S), (34, 6), rng))[..., None]
    a = np.clip(img[..., 3], 0, 1)
    out = cv2.resize(np.dstack([bleed(img[..., :3], a, 14), a]), (T, T), interpolation=cv2.INTER_AREA)
    out[:3, :, 3] = out[:, :3, 3] = out[:, -3:, 3] = 0
    return out


if __name__ == "__main__":
    with Pool(4) as pool:
        tiles = pool.map(build, range(8), chunksize=1)
    save(sys.argv[1], np.vstack([np.hstack(tiles[:4]), np.hstack(tiles[4:])]), 82)
