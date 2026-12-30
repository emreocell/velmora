"""yaprak2.webp: bölge ağaçlarının 4x2 yaprak atlası, yaprak.py ile aynı kanallar. B: çiçek, kar ya da kırağı.
Sıra: çam iğnesi, zeytin, begonvil, geniş orman yaprağı | asılı yosun, karlı ladin dalı, kırağılı çıplak dal, sarmaşık."""
import sys
from multiprocessing import Pool
import cv2
import numpy as np
import yaprak
from firca import bleed, save
from yaprak import S, SS, T, cluster, dot, leaf


def blank(tone):
    img = np.zeros((S, S, 4), np.float32)
    img[..., 0] = tone
    return img


def twig(img, p, w0, w1, tone, snow=0.0):
    """Kalınlığı azalan dal; snow > 0 ise üst kenarına kar oturur."""
    n = len(p)
    for i in range(n - 1):
        w = w0 + (w1 - w0) * i / n
        a, b = [tuple(int(v * 16) for v in q) for q in (p[i], p[i + 1])]
        cv2.line(img, a, b, (tone, 0.3, 0, 1), max(1, round(w)), cv2.LINE_AA, 4)
        if snow and w * snow > 0.7:
            up = (0, -w * 0.42)
            a, b = [tuple(int((v + u) * 16) for v, u in zip(q, up)) for q in (p[i], p[i + 1])]
            cv2.line(img, a, b, (0.85, 0.3, 1, 1), max(1, round(w * 0.62 * snow)), cv2.LINE_AA, 4)


def needles():
    """Çam: uçlarda yelpaze açan iğne demetleri."""
    rng, img = yaprak.rng, blank(0.24)
    for i in range(46):
        k, a = i / 46, rng.random() * 6.283
        r = np.sqrt(rng.random()) * (1.02 - 0.3 * k)
        x, y = S / 2 + np.cos(a) * r * 168 * SS, S / 2 + np.sin(a) * r * 142 * SS
        lean = np.arctan2(y - S * 0.62, x - S / 2)
        for j in range(44):
            b = lean + rng.normal(0, 0.85)
            leaf(img, "igne", x, y, rng.uniform(46, 84) * SS, b, 0.14 + 0.52 * k + 0.012 * j - 0.16 * np.sin(b) * 0.6 + rng.normal(0, 0.06), rng.uniform(-0.1, 0.1))
    return img


def bracts():
    """Begonvil: yeşil dolgu üstünde kâğıt gibi üçlü taç yaprakları."""
    rng, img = yaprak.rng, cluster("cali", 210, 46, 200)
    lobes = [(rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.45), rng.uniform(0.25, 0.42)) for _ in range(7)]
    for i in range(330):
        lx, ly, lr = lobes[rng.integers(7)]
        a, r = rng.random() * 6.283, lr * np.sqrt(rng.random())
        x, y = S / 2 + (lx + np.cos(a) * r) * 200 * SS, S / 2 + (ly + np.sin(a) * r) * 200 * SS
        turn, tone = rng.random() * 6.283, 0.28 + 0.45 * i / 330 + rng.normal(0, 0.1) - 0.1 * np.sin(a)
        for j in range(3):
            leaf(img, "brakte", x, y, rng.uniform(17, 24) * SS, turn + j * 2.094 + rng.normal(0, 0.15), tone + rng.normal(0, 0.06), 0)
        dot(img, x, y, 2.6 * SS, 0.9)
        MARKS.append((x, y))
    return img


MARKS = []


def colour_bracts(img):
    """Taç yapraklarının kapladığı yerde B kanalını açar."""
    m = np.zeros((S, S), np.uint8)
    for x, y in MARKS:
        cv2.circle(m, (int(x), int(y)), 21 * SS, 255, -1, cv2.LINE_AA)
    img[..., 2] = np.maximum(img[..., 2], (m / 255.0) * (img[..., 3] > 0.5))
    return img


def moss():
    """Asılı yosun: üstten sarkan, uca incelen lif perdesi."""
    rng, img = yaprak.rng, blank(0.3)
    locks = [(0.16 + 0.68 * i / 6 + rng.uniform(-0.04, 0.04), rng.uniform(0.35, 0.95)) for i in range(7)]
    for i in range(84):
        at, drop = locks[i % 7]
        x = S * (at + rng.normal(0, 0.022))
        reach = S * drop * rng.uniform(0.55, 1)
        y, sway, tone = S * rng.uniform(0.02, 0.07), rng.uniform(-1, 1), 0.2 + 0.5 * i / 84 + rng.normal(0, 0.07)
        while y < reach:
            size = rng.uniform(26, 50) * SS * (1.1 - 0.75 * y / S)
            for _ in range(3):
                leaf(img, "zeytin", x + rng.normal(0, 5) * SS, y, size, np.pi / 2 + rng.normal(0, 0.42), tone + rng.normal(0, 0.08) - 0.12 * y / S, rng.uniform(-0.3, 0.3))
            y += size * 0.42
            x += sway * 2 * SS + rng.normal(0, 2) * SS
    return img


def spruce():
    """Ladin dalı: ortadan yana sarkan püsküller, sırtında kalın kar darbeleri."""
    rng, img = yaprak.rng, blank(0.2)
    rows = []
    for i in range(30):
        k = i / 30
        side = -1 if i % 2 else 1
        y0, long = S * (0.16 + 0.44 * k + rng.uniform(-0.03, 0.03)), S * (0.24 + 0.2 * np.sin(np.pi * min(1, k * 1.15 + 0.15))) * rng.uniform(0.75, 1.1)
        t = np.linspace(0, 1, 16)
        rows.append(np.stack([S / 2 + side * long * t, y0 + long * (0.12 * t + 0.62 * t ** 2.1)], 1))
    for i, p in enumerate(rows):
        for j in range(1, 16):
            d = p[j] - p[j - 1]
            a = np.arctan2(d[1], d[0])
            for _ in range(7):
                b = a + rng.normal(0, 0.55) + 0.25 * np.sign(np.cos(a))
                leaf(img, "igne", *p[j], rng.uniform(30, 58) * SS, b, 0.12 + 0.4 * i / 30 + rng.normal(0, 0.07) + 0.1 * (j / 16), rng.uniform(-0.15, 0.15))
        cover = rng.uniform(0.35, 1)
        for j in range(1, 15):
            if rng.random() > cover:
                continue
            r = rng.uniform(8, 17) * SS * (1.05 - 0.5 * j / 16)
            x, y = p[j] + (rng.normal(0, 4) * SS, -r * 0.55)
            shade = 0.72 + 0.2 * rng.random()
            cv2.ellipse(img, (int(x * 16), int((y + r * 0.3) * 16)), (int(r * 1.5 * 16), int(r * 0.7 * 16)), np.degrees(np.arctan2(*(p[j] - p[j - 1])[::-1])), 0, 360, (shade - 0.3, 0.4, 0.92, 1), -1, cv2.LINE_AA, 4)
            cv2.ellipse(img, (int(x * 16), int(y * 16)), (int(r * 1.35 * 16), int(r * 0.52 * 16)), np.degrees(np.arctan2(*(p[j] - p[j - 1])[::-1])), 0, 360, (shade + 0.1, 0.4, 1, 1), -1, cv2.LINE_AA, 4)
    return img


def branches():
    """Kırağılı çıplak dal: dipten çatallanır."""
    rng, img = yaprak.rng, blank(0.25)

    def grow(x, y, a, long, w, depth):
        n = 7
        p = [np.array([x, y])]
        for _ in range(n):
            a += rng.normal(0, 0.12)
            p.append(p[-1] + np.array([np.cos(a), np.sin(a)]) * long / n)
        if not all(12 < v < S - 12 for q in p for v in q):
            return
        twig(img, p, w, w * 0.55, 0.3 + 0.25 * rng.random(), 1.0 if w < 14 else 0.7)
        if depth == 0:
            return
        for j in range(3 if depth > 2 else 2):
            q = p[rng.integers(3, n + 1)]
            grow(*q, a + rng.choice([-1, 1]) * rng.uniform(0.25, 0.75), long * rng.uniform(0.6, 0.82), w * 0.6, depth - 1)
    for i in range(9):
        grow(S / 2 + rng.normal(0, 26) * SS, S * 0.96, -np.pi / 2 + (i - 4) * 0.2 + rng.normal(0, 0.06), 150 * SS * rng.uniform(0.8, 1.1), 8 * SS, 4)
    return img


def ivy():
    """Sarmaşık: aşağı sarkan sıralar, üst üste binen loplu yapraklar."""
    rng, img = yaprak.rng, blank(0.22)
    for i in range(420):
        k = i / 420
        row = rng.integers(9)
        x = S * (0.12 + 0.76 * row / 8) + rng.normal(0, 15) * SS
        reach = 0.5 + 0.42 * np.sin(row * 2.7 + 1) ** 2
        y = S * (0.07 + reach * rng.random() ** 0.9 * 0.9)
        leaf(img, "sarmasik", x, y, rng.uniform(30, 52) * SS * (1.15 - 0.5 * y / S), np.pi / 2 + rng.normal(0, 0.55), 0.18 + 0.5 * k + rng.normal(0, 0.09) - 0.1 * y / S, rng.uniform(-0.2, 0.2))
    return img


TILES = [needles, lambda: cluster("zeytin", 560, 52, 214, sparse=0.35), lambda: colour_bracts(bracts()), lambda: cluster("genis", 470, 58, 210),
         moss, spruce, branches, ivy]


def build(i):
    yaprak.rng = np.random.default_rng(90 + i)
    t = TILES[i]()
    small = cv2.resize(np.dstack([bleed(t[..., :3], t[..., 3]), t[..., 3]]), (T, T), interpolation=cv2.INTER_AREA)
    small[:3, :, 3] = small[-3:, :, 3] = small[:, :3, 3] = small[:, -3:, 3] = 0
    return small


if __name__ == "__main__":
    with Pool(4) as pool:
        tiles = pool.map(build, range(8), chunksize=1)
    save(sys.argv[1], np.vstack([np.hstack(tiles[:4]), np.hstack(tiles[4:])]), 78)
