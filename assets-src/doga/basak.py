"""basak.webp ve cicek.webp: tek sap (1/16 en), küme (1/8 en, yarım boy) ve çiçek (1/8 en) karoları.
basak: R boya tonu, G altın payı, B tohum, A örtme. Yulaf ve ot karoları eldeki atlastan gelir. cicek: tam renk."""
import cv2
import numpy as np
from PIL import Image
from firca import bleed, save

rng = np.random.default_rng(41)
W, H, SS = 2048, 1024, 2
OLD = np.asarray(Image.open("assets-src/doga/kaynak/basak.webp").convert("RGBA")).astype(np.float32) / 255
FLOWERS = np.asarray(Image.open("assets-src/doga/kaynak/cicek.webp").convert("RGBA")).astype(np.float32) / 255
mix = lambda a, b, t: np.asarray(a) * (1 - t) + np.asarray(b) * t


def fill(c, pts, color):
    """Kenarı yumuşak çokgen; c: ön çarpılmamış dört kanal."""
    p = np.round(np.asarray(pts) * 16).astype(np.int32)
    x0, y0 = np.maximum(p.min(0) // 16 - 2, 0)
    x1, y1 = p.max(0) // 16 + 3
    part = c[y0:y1, x0:x1]
    if not part.size:
        return
    m = np.zeros(part.shape[:2], np.uint8)
    cv2.fillPoly(m, [p - np.int32([x0 * 16, y0 * 16])], 255, cv2.LINE_AA, 4)
    a = (m / 255).astype(np.float32)[..., None]
    part[..., :3] = part[..., :3] * (1 - a) + np.float32(color[:3]) * a
    part[..., 3:] = np.maximum(part[..., 3:], a)


def ribbon(c, pts, wide, color):
    """Uca doğru incelen şerit. wide ve color: 0..1 yol boyunca işlev."""
    pts = np.asarray(pts, np.float32)
    d = np.gradient(pts, axis=0)
    n = np.stack([-d[:, 1], d[:, 0]], -1) / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-6)
    k = len(pts) - 1
    for i in range(k):
        w0, w1 = wide(i / k), wide((i + 1) / k)
        fill(c, [pts[i] - n[i] * w0, pts[i] + n[i] * w0, pts[i + 1] + n[i + 1] * w1, pts[i + 1] - n[i + 1] * w1], color(i / k))


def curve(at, length, lean, droop, start=0.55, n=28):
    """Kökten yukarı yol; ucu `droop` kadar (radyan) öne düşer."""
    t = np.linspace(0, 1, n)
    s = np.clip((t - start) / (1 - start), 0, 1)
    a = lean * t + droop * s * s * (3 - 2 * s)
    step = length / (n - 1)
    return np.stack([at[0] + np.cumsum(np.sin(a)) * step, at[1] - np.cumsum(np.cos(a)) * step], -1), a


def grain(at, angle, long, wide):
    t = np.linspace(0, 1, 9)
    w = wide * np.sin(np.pi * t ** 0.78) ** 0.85
    ax, side = np.array([np.sin(angle), -np.cos(angle)]), np.array([np.cos(angle), np.sin(angle)])
    p = np.asarray(at) + ax * (t * long)[:, None]
    return np.concatenate([p - side * w[:, None], (p + side * w[:, None])[::-1]])


def wheat(c, at, length, scale, lean, droop, tone=1.0, gold=1.0, leaves=2):
    """Tek başak sapı: ince sap, sarkan kuru yaprak, iki yana dizili dolgun tane, uzun kılçık."""
    path, ang = curve(at, length, lean, droop)
    seed, ear = rng.random(), 0.3
    ribbon(c, path[:21], lambda t: scale * (4.6 - 1.6 * t), lambda t: (tone * (0.3 + 0.36 * t), gold * (0.6 + 0.35 * t), seed))
    ribbon(c, path[:21] - [scale * 1.4, 0], lambda t: scale * 1.2, lambda t: (tone * (0.45 + 0.42 * t), gold * 0.95, seed))
    for _ in range(leaves):
        i, s = rng.integers(7, 17), rng.choice([-1, 1])
        q, _ = curve(path[i], length * rng.uniform(0.07, 0.105), s * 0.3, s * rng.uniform(1.9, 2.7), 0.1, 20)
        k = rng.uniform(0.75, 1.0)
        ribbon(c, q, lambda t: scale * 4.6 * np.sin(np.pi * min(1, t * 0.86 + 0.14)) + 0.4, lambda t: (tone * k * (0.42 + 0.4 * np.sin(np.pi * t)), gold * rng.uniform(0.6, 0.95), seed))
    rows, long = 11, length * ear / 11 * 2.05
    u = np.linspace(1 - ear, 0.965, rows)
    at_u = lambda v: (np.array([np.interp(v, np.linspace(0, 1, len(path)), path[:, k]) for k in (0, 1)]), np.interp(v, np.linspace(0, 1, len(path)), ang))
    for v in u:  # Kılçıklar tanelerin arkasından çıkar.
        p, a = at_u(v)
        for s in (-1, -0.35, 0.35, 1):
            b = a + s * rng.uniform(0.1, 0.24)
            q, _ = curve(p, length * rng.uniform(0.12, 0.2), 0, s * 0.06 + droop * 0.12, 0.2, 7)
            r = np.array([[np.cos(b), -np.sin(b)], [np.sin(b), np.cos(b)]])
            q = p + (q - p) @ r.T
            k = rng.uniform(0.6, 0.95)
            ribbon(c, q, lambda t: scale * (1.9 - 1.4 * t), lambda t: (tone * k, gold * 0.95, seed))
    for i, v in enumerate(u):
        p, a = at_u(v)
        fat = scale * 12.5 * np.sin(np.pi * (0.24 + 0.62 * i / rows)) ** 0.7
        side = np.array([np.cos(a), np.sin(a)])
        for s, light in ((1, 0.62), (-1, 0.86), (0, 0.78)):
            q = p + side * s * fat * 0.62
            b, k = a + s * 0.42, light * rng.uniform(0.9, 1.1)
            l, w = long * (1 if s else 0.92), fat * (0.62 if s else 0.5)
            fill(c, grain(q, b, l, w + scale * 1.6), (tone * 0.34, gold * 0.9, seed))
            fill(c, grain(q, b, l * 0.97, w), (tone * k * 0.8, gold, seed))
            fill(c, grain(q - side * w * 0.22 + [0, -l * 0.12], b, l * 0.72, w * 0.52), (min(1, tone * k * 1.14), gold, seed))


def canvas(w, h):
    return np.zeros((h * SS, w * SS, 4), np.float32)


def shrink(c):
    """Boş yerin rengini komşudan doldurup yarı boya indirir."""
    c[..., :3] = bleed(c[..., :3], c[..., 3])
    return cv2.resize(c, (c.shape[1] // SS, c.shape[0] // SS), interpolation=cv2.INTER_AREA)


out = OLD.copy()
for i in range(5):
    c = canvas(128, H)
    wheat(c, (128, H * SS + 80), H * SS * rng.uniform(0.86, 0.9), 2.9, rng.uniform(-0.03, 0.03), rng.uniform(-0.12, 0.12), rng.uniform(0.9, 1.06), rng.uniform(0.9, 1.0), 2)
    out[:, i * 128:(i + 1) * 128] = shrink(c)
for i in range(4):
    c = canvas(256, 512)
    n = 9
    for j in rng.permutation(n):
        x = (j + 0.5) / n * 2 - 1
        back = rng.random()
        wheat(c, (246 + x * 122, 512 * SS + 40), 512 * SS * (0.7 + 0.2 * back - 0.08 * abs(x)), 1.5, x * 0.07, rng.uniform(0.35, 0.8) * (1 if rng.random() < 0.6 - 0.45 * x else -1), 0.72 + 0.34 * (1 - back), rng.uniform(0.85, 1.0), 1)
    x0 = W // 2 + i * 256
    out[:512, x0:x0 + 256] = shrink(c)
save("public/world/doga/basak.webp", out, 88)

GREEN = np.float32([0.24, 0.31, 0.12]), np.float32([0.5, 0.56, 0.22])


def stem(c, at, length, lean, leaves=3, droop=0.0):
    path, ang = curve(at, length, lean, droop, 0.7)
    for _ in range(leaves):
        i, s = rng.integers(3, 18), rng.choice([-1, 1])
        q, _ = curve(path[i], length * rng.uniform(0.09, 0.17), s * 0.7, s * rng.uniform(0.5, 1.2), 0.1, 10)
        ribbon(c, q, lambda t: 9 * np.sin(np.pi * min(1, t * 0.9 + 0.1)) + 0.5, lambda t: mix(*GREEN, 0.25 + 0.6 * t))
    ribbon(c, path, lambda t: 5.2 - 2 * t, lambda t: mix(*GREEN, 0.15 + 0.4 * t))
    ribbon(c, path - [2, 0], lambda t: 1.6, lambda t: mix(*GREEN, 0.5 + 0.4 * t))
    return path[-1], ang[-1]


def petal(c, at, angle, long, wide, flat, inner, outer, notch=0.0, veins=9):
    """Çiçeğin düzleminde yatan yaprak: dipten uca renk, üstünde ışıklı damar darbeleri."""
    ring = lambda t, s: np.array([np.cos(angle) * t - np.sin(angle) * s, (np.sin(angle) * t + np.cos(angle) * s) * flat])
    shape = [ring(long * (0.06 + 0.94 * np.sin(np.pi / 2 * (1 - abs(v)) ** 0.55)) * (1 - notch * np.exp(-(v * 5) ** 2) - rng.uniform(0, 0.05)), wide * np.sin(v * np.pi / 2)) for v in np.linspace(-1, 1, 23)]
    lift = 0.86 + 0.26 * (np.cos(angle + 2.3) * 0.5 + 0.5)
    fill(c, at + np.array([ring(0, 0), *shape]), mix(inner, outer, 0.72) * lift * 0.88)
    for v in np.linspace(-0.8, 0.8, veins):
        a, b = ring(long * 0.16, wide * v * 0.25), ring(long * (0.93 - 0.32 * abs(v)) * rng.uniform(0.85, 1), wide * v * 0.86)
        k = rng.uniform(0.82, 1.16) * lift
        q = np.array([a + (b - a) * t for t in np.linspace(0, 1, 7)]) + at
        ribbon(c, q, lambda t: wide / veins * (0.5 + 0.95 * t), lambda t: np.clip(mix(inner, outer, min(1, t * 1.15)) * k, 0, 1))


def poppy(c, at, r):
    dark, red, light = (0.5, 0.05, 0.05), (1.0, 0.24, 0.1), (1.0, 0.5, 0.26)
    for a, outer in ((-1.7, red), (-0.35, red), (3.5, red), (1.45, light)):
        petal(c, at + [0, -r * 0.05], a, r, r * 0.86, 0.62, dark, outer, 0.06, 11)
    fill(c, at + np.array([[np.cos(t) * r * 0.2, np.sin(t) * r * 0.15] for t in np.linspace(0, 6.28, 14)]), (0.1, 0.07, 0.08))
    for t in np.linspace(0, 6.28, 15):
        p = at + np.array([np.cos(t) * r * 0.3, np.sin(t) * r * 0.2])
        fill(c, p + np.array([[-3, 0], [0, -3], [3, 0], [0, 3]]), (0.16, 0.08, 0.12))
    fill(c, at + np.array([[np.cos(t) * r * 0.1 - 2, np.sin(t) * r * 0.075 - 3] for t in np.linspace(0, 6.28, 10)]), (0.5, 0.56, 0.3))


def cornflower(c, at, r):
    for n, long, tone in ((13, 1.0, (0.2, 0.26, 0.82)), (11, 0.74, (0.36, 0.42, 0.98))):
        for a in np.linspace(0, 6.283, n, endpoint=False) + rng.random():
            petal(c, at, a + rng.uniform(-0.1, 0.1), r * long * rng.uniform(0.86, 1.08), r * 0.17, 0.72, (0.22, 0.1, 0.5), tone, 0.22, 3)
    for a in rng.uniform(0, 6.28, 14):
        petal(c, at, a, r * 0.32, r * 0.05, 0.72, (0.3, 0.08, 0.4), (0.62, 0.3, 0.82), 0, 1)


def daisy(c, at, r):
    for n, long, tone in ((13, 1.0, (0.86, 0.87, 0.94)), (12, 0.9, (1.0, 0.98, 0.94))):
        for a in np.linspace(0, 6.283, n, endpoint=False) + rng.random():
            petal(c, at, a, r * long * rng.uniform(0.9, 1.05), r * 0.15, 0.68, (0.66, 0.68, 0.74), tone, 0, 3)
    for k, col in ((1, (0.74, 0.42, 0.05)), (0.72, (0.98, 0.74, 0.14))):
        fill(c, at + np.array([[np.cos(t) * r * 0.27 * k - (1 - k) * 8, np.sin(t) * r * 0.2 * k - (1 - k) * 8] for t in np.linspace(0, 6.28, 16)]), col)


def tile(heads, draw):
    """heads: kök kayması, boy, yatıklık, çiçek yarıçapı."""
    c = canvas(256, H)
    for x, tall, lean, r in heads:
        tip, _ = stem(c, (256 + x, H * SS + 70), H * SS * tall, lean)
        draw(c, tip, r)
    return shrink(c)


sheet = FLOWERS.copy()
TILES = {
    0: ([(0, 0.86, 0.04, 170)], poppy), 1: ([(-20, 0.62, -0.13, 136), (12, 0.87, 0.08, 158)], poppy),
    2: ([(10, 0.68, 0.14, 108), (-8, 0.88, -0.05, 128)], cornflower), 3: ([(-14, 0.6, -0.14, 100), (16, 0.72, 0.15, 104), (0, 0.88, 0.0, 122)], cornflower),
    4: ([(-20, 0.6, -0.16, 104), (6, 0.5, 0.03, 92), (18, 0.74, 0.15, 112), (0, 0.89, -0.02, 118)], daisy),
}
for i, (heads, draw) in TILES.items():
    sheet[:, i * 256:(i + 1) * 256] = tile(heads, draw)
save("public/world/doga/cicek.webp", sheet, 88)
for n, s in (("basak", np.concatenate([np.stack([out[..., 0] * 1.05, out[..., 0] * (0.62 + 0.1 * out[..., 1]), out[..., 0] * 0.28], -1), out[..., 3:]], -1)), ("cicek", sheet)):
    Image.fromarray((np.clip(s[..., :3] * s[..., 3:] + np.float32([0.35, 0.38, 0.5]) * (1 - s[..., 3:]), 0, 1) * 255).astype(np.uint8)).save(f"shots/once/{n}2.png")
