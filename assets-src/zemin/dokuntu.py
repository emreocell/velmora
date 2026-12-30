"""Yere düşenler: saman çöpü, sarı yaprak, papatya. Alfa örtü payıdır; saydam yer komşu rengi taşır."""
import cv2
import numpy as np

from firca import bleed
from ortak import N, to_linear

SS = 2
STRAW = [(0.86, 0.68, 0.33), (0.94, 0.8, 0.48), (0.72, 0.53, 0.26)]
LEAF = [(0.78, 0.42, 0.16), (0.7, 0.55, 0.2), (0.62, 0.28, 0.14), (0.52, 0.5, 0.2)]


def litter(rng):
    S = N * SS
    rgb, mask = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)

    def around(x, y, reach):
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -reach < x + ox < S + reach and -reach < y + oy < S + reach:
                    yield x + ox, y + oy

    def put(draw, x, y, reach, colour):
        for px, py in around(x, y, reach):
            x0, y0 = max(0, int(px - reach)), max(0, int(py - reach))
            at = np.s_[y0:min(S, int(py + reach)), x0:min(S, int(px + reach))]
            m = np.zeros(mask[at].shape, np.uint8)
            if not m.size:
                continue
            draw(m, px - x0, py - y0)
            a = m.astype(np.float32) / 255
            rgb[at] = rgb[at] * (1 - a[..., None]) + np.float32(colour) * a[..., None]
            mask[at] = np.maximum(mask[at], a)

    def line(m, pts, width):
        cv2.polylines(m, [np.round(np.float32(pts) * 8).astype(np.int32)], False, 255, width, cv2.LINE_AA, 3)

    # Saman öbek öbek düşer.
    heaps = rng.random((9, 2)) * S
    for i in range(170):
        x, y = heaps[i % len(heaps)] + rng.normal(0, 105 * SS, 2) if i % 5 else rng.random(2) * S
        a, long, bow = rng.uniform(0, np.pi), rng.uniform(26, 74) * SS, rng.normal(0, 0.09)
        d, n = np.float32([np.cos(a), np.sin(a)]), np.float32([-np.sin(a), np.cos(a)])
        t = np.linspace(-0.5, 0.5, 7)
        curve = lambda px, py: [np.float32([px, py]) + d * k * long + n * (k * k - 0.1) * long * bow * 4 for k in t]
        tone = np.float32(STRAW[rng.integers(3)]) * rng.uniform(0.85, 1.1)
        put(lambda m, px, py: line(m, curve(px, py), 3 * SS), x % S, y % S, 100 * SS, tone * 0.72)
        put(lambda m, px, py: line(m, curve(px - 1.2 * SS, py - 1.2 * SS), 1 * SS + 1), x % S, y % S, 100 * SS, np.minimum(tone * 1.12, 1))
    # Yaprak: iki yarısı ayrı tonda, damarı açık.
    for _ in range(17):
        x, y, a, long = *(rng.random(2) * S), rng.uniform(0, 6.283), rng.uniform(24, 38) * SS
        d, n = np.float32([np.cos(a), np.sin(a)]), np.float32([-np.sin(a), np.cos(a)])
        k = np.linspace(0, 1, 16)
        wide = np.sin(np.pi * k ** 0.8) * long * rng.uniform(0.2, 0.3)
        tone = np.float32(LEAF[rng.integers(4)]) * rng.uniform(0.85, 1.12)
        for side, shade in ((1, 0.72), (-1, 1.08)):
            def half(m, px, py, side=side):
                spine = [np.float32([px, py]) + d * (q - 0.5) * long for q in k]
                edge = [s + n * w * side for s, w in zip(spine, wide)]
                cv2.fillPoly(m, [np.round(np.float32(spine + edge[::-1]) * 8).astype(np.int32)], 255, cv2.LINE_AA, 3)
            put(half, x, y, 60 * SS, np.minimum(tone * shade, 1))
        put(lambda m, px, py: line(m, [np.float32([px, py]) - d * long * 0.66, np.float32([px, py]) + d * long * 0.4], SS), x, y, 60 * SS, np.minimum(tone * 1.35, 1))
    shrink = lambda a: cv2.resize(a, (N, N), interpolation=cv2.INTER_AREA)
    rgb, mask = shrink(rgb), shrink(mask)
    return to_linear(np.clip(bleed(rgb, mask), 0, 1)), mask
