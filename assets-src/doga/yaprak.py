"""yaprak.webp: 4x2 yaprak kümesi atlası, her biri 512. R ton, G yaprak başına rastgele, B meyve ya da çiçek, A örtme.
Sıra: meşe, meşe seyrek, meyve ağacı, meyveli | servi, servi sivri, çalı, çiçekli çalı."""
import sys
from multiprocessing import Pool
import cv2
import numpy as np
from firca import bleed, make_stamps, noise, save

T, SS = 512, 2
S = T * SS
rng = np.random.default_rng(5)
stamps = make_stamps(rng, 20)
GRAIN = [noise((S, S), (5, 70), rng) for _ in range(3)]


def outline(kind, n=40):
    """Birim boyda yaprak konturu; sap (0,0), uç (1,0)."""
    t = np.linspace(0, 1, n)
    if kind == "mese":
        w = 0.30 * np.sin(np.pi * t ** 0.75) * (0.72 + 0.34 * np.cos(t * 2 * np.pi * 3.4 + 2.6)) + 0.015
    elif kind == "servi":
        w = 0.13 * np.sin(np.pi * t ** 0.6)
    elif kind == "cali":
        w = 0.33 * np.sin(np.pi * t ** 0.8)
    elif kind == "zeytin":
        w = 0.11 * np.sin(np.pi * t ** 0.85)
    elif kind == "igne":
        w = 0.028 * np.sin(np.pi * t ** 0.5) + 0.006
    elif kind == "genis":
        w = 0.3 * np.sin(np.pi * t ** 0.7)
    elif kind == "brakte":
        w = 0.42 * np.sin(np.pi * t ** 0.9)
    elif kind == "sarmasik":
        w = 0.42 * np.sin(np.pi * t ** 0.45) * (0.7 + 0.42 * np.cos(t * 2 * np.pi * 1.45 + 0.4))
    else:
        w = 0.23 * np.sin(np.pi * t ** 0.72)
    return np.concatenate([np.stack([t, w], 1), np.stack([t[::-1], -w[::-1]], 1)])


def leaf(img, kind, x, y, size, angle, tone, bend):
    p = outline(kind)
    p = np.stack([p[:, 0], p[:, 1] + bend * p[:, 0] ** 2], 1)
    c, s = np.cos(angle), np.sin(angle)
    q = p @ np.array([[c, s], [-s, c]]) * size + (x, y)
    x0, y0 = np.floor(q.min(0)).astype(int) - 2
    x1, y1 = np.ceil(q.max(0)).astype(int) + 3
    if x0 < 0 or y0 < 0 or x1 > S or y1 > S:
        return
    m = np.zeros((y1 - y0, x1 - x0), np.uint8)
    cv2.fillPoly(m, [np.round((q - (x0, y0)) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    a = (m / 255.0).astype(np.float32)[..., None]
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    u = ((xx - x) * c + (yy - y) * s) / size
    v = (-(xx - x) * s + (yy - y) * c) / size - bend * u * u
    lit = 0.13 if (np.cos(angle) * 1 + 0.2) > 0 else -0.13
    shade = tone + np.where(v < 0, lit, -lit) + 0.12 * (u - 0.5) + 0.16 * (GRAIN[rng.integers(3)][y0:y1, x0:x1] - 0.5)
    shade -= 0.17 * np.exp(-(v / 0.022) ** 2) * (size > 60)
    px = np.dstack([shade, np.full_like(shade, rng.random()), np.zeros_like(shade), np.ones_like(shade)])
    img[y0:y1, x0:x1] = img[y0:y1, x0:x1] * (1 - a) + px * a


def dot(img, x, y, r, tone, petals=0):
    """Meyve (petals=0) ya da küçük çiçek."""
    pad = int(r * 2) + 3
    x0, y0 = max(0, int(x) - pad), max(0, int(y) - pad)
    ring = [(0, 0)] if not petals else [(np.cos(a) * r * 0.75, np.sin(a) * r * 0.75) for a in np.arange(petals) * 2 * np.pi / petals + rng.random()]
    for dx, dy in ring:
        for k, t in ((1.0, tone - 0.18), (0.8, tone), (0.4, tone + 0.2)):
            box = np.s_[y0:y0 + 2 * pad, x0:x0 + 2 * pad]
            c = (int((x + dx - (1 - k) * r * 0.35 - x0) * 16), int((y + dy - (1 - k) * r * 0.35 - y0) * 16))
            m = np.zeros(img[box].shape[:2], np.uint8)
            cv2.circle(m, c, int(r * k * (0.62 if petals else 1) * 16), 255, -1, cv2.LINE_AA, 4)
            a = (m / 255.0).astype(np.float32)[..., None]
            img[box] = img[box] * (1 - a) + np.array([t, 0.5, 1, 1], np.float32) * a


def cluster(kind, count, size, spread, extra=None, sparse=0.0):
    img = np.zeros((S, S, 4), np.float32)
    img[..., 0] = 0.3
    lobes = [(rng.uniform(-0.42, 0.42), rng.uniform(-0.36, 0.36), rng.uniform(0.5, 0.95)) for _ in range(6)]
    for i in range(count):
        k = i / count
        lx, ly, lr = lobes[rng.integers(6)]
        a, r = rng.random() * 2 * np.pi, lr * np.sqrt(rng.random()) * (1.08 - 0.38 * k)
        x, y = lx * 0.6 + np.cos(a) * r, ly * 0.6 + np.sin(a) * r
        if np.hypot(x, y) > 1 or rng.random() < sparse * np.hypot(x, y):
            continue
        out = np.arctan2(y, x) + rng.normal(0, 0.75)
        tone = 0.2 + 0.52 * k + rng.normal(0, 0.075) - 0.1 * y
        sz = size * SS * rng.uniform(0.7, 1.25)
        leaf(img, kind, S / 2 + x * spread * SS - np.cos(out) * sz * 0.5, S / 2 + y * spread * SS - np.sin(out) * sz * 0.5, sz, out, tone, rng.uniform(-0.2, 0.2))
        if extra and k > 0.45 and rng.random() < extra[0]:
            dot(img, S / 2 + x * spread * SS, S / 2 + y * spread * SS, extra[1] * SS * rng.uniform(0.8, 1.15), 0.6, extra[2])
    return img


def spray(count, size, narrow):
    """Servi: yukarı akan ince pullu alev."""
    img = np.zeros((S, S, 4), np.float32)
    img[..., 0] = 0.25
    for i in range(count):
        k = i / count
        h = rng.random() ** 0.85
        w = narrow * np.sin(np.pi * min(1, h * 0.78 + 0.2)) ** 0.8 * (1 - 0.25 * k)
        x = np.clip(rng.normal(0, 0.45), -0.9, 0.9) * w
        a = -np.pi / 2 + x * 0.9 + rng.normal(0, 0.2)
        sz = size * SS * rng.uniform(0.6, 1.4)
        leaf(img, "servi", S / 2 + x * T * 0.46 * SS, S * (0.95 - 0.76 * h), sz, a, 0.18 + 0.5 * k + 0.12 * h + rng.normal(0, 0.09), rng.uniform(-0.25, 0.25))
    return img


TILES = [
    lambda: cluster("mese", 330, 76, 208), lambda: cluster("mese", 170, 84, 212, sparse=0.5),
    lambda: cluster("meyve", 420, 58, 210), lambda: cluster("meyve", 380, 58, 210, (0.11, 16, 0)),
    lambda: spray(760, 66, 0.72), lambda: spray(560, 62, 0.5),
    lambda: cluster("cali", 420, 52, 205), lambda: cluster("cali", 330, 52, 205, (0.3, 11, 5)),
]


def build(i):
    global rng
    rng = np.random.default_rng(50 + i)
    t = TILES[i]()
    small = cv2.resize(np.dstack([bleed(t[..., :3], t[..., 3]), t[..., 3]]), (T, T), interpolation=cv2.INTER_AREA)
    small[:3, :, 3] = small[-3:, :, 3] = small[:, :3, 3] = small[:, -3:, 3] = 0
    return small


if __name__ == "__main__":
    with Pool(4) as pool:
        tiles = pool.map(build, range(8))
    save(sys.argv[1], np.vstack([np.hstack(tiles[:4]), np.hstack(tiles[4:])]), 86)
