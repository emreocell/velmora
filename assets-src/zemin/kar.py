"""Rüzgârın dizdiği kar: iki boy sırt, rüzgâr altı mavi oyuk, sırtta donmuş açık kabuk. Dalgalar tam sayı turla döşenir."""
import numpy as np

from firca import fbm, make_stamps, stroke
from ortak import N, TAU, blur


def snow(rng):
    v, u = np.mgrid[0:N, 0:N].astype(np.float32) / N
    bend = lambda cell, k: (fbm((N, N), cell, rng, 3, True) - 0.5) * k

    def ridge(turns, lean, sway, sharp):
        """Rüzgâr yönünde yatık sırt: yavaş çıkar, keskin iner."""
        q = (v * turns + u * lean + bend(300, sway) + bend(110, sway * 0.4)) % 1.0
        return np.where(q < sharp, q / sharp, (1 - q) / (1 - sharp)) ** 1.4

    broad, thin = ridge(4, 1, 1.5, 0.78), ridge(13, 2, 1.8, 0.7)
    keep = np.clip(fbm((N, N), 240, rng, 3, True) * 3 - 1, 0, 1)
    h = blur((broad * 0.62 + thin * 0.26 * keep + bend(60, 0.16)).astype(np.float32), 1.6)
    lit = np.clip(0.5 + (h - blur(h, 60)) * 1.1 + (np.roll(h, 5, 0) - np.roll(h, -5, 0)) * 3.0, 0, 1)
    soft, canvas, stamps = blur(lit, 2.5), lit[..., None].copy(), make_stamps(rng, 16)
    for long, wide, n in ((110, 15, 2600), (54, 7, 4200)):
        for _ in range(n):
            x, y = rng.integers(N), rng.integers(N)
            stroke(canvas, stamps, rng, x, y, long * rng.uniform(0.7, 1.3), wide * rng.uniform(0.7, 1.2), rng.normal(-0.12, 0.1), soft[y, x] + rng.normal(0, 0.05), 0.55, 0.12, True)
    k = np.clip(canvas * 0.8 + lit[..., None] * 0.2, 0, 1)
    shade, light = np.float32([0.42, 0.56, 0.86]), np.float32([1.0, 0.97, 0.93])
    return shade * (1 - k) + light * k, h
