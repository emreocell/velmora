"""Yüksek bulutun tüy süpürüşleri: public/world/gok/tuy.webp. Boya, kıvrılan bir akışın üstünde sürüklenir; dört yandan döşenir.
r iri tüyler, g ince teller, b ikisinin nerede toplandığı."""
import os
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "doga"))
from firca import fbm, noise, save  # noqa: E402

N = 1024
OUT = os.path.join(HERE, "..", "..", "public", "world", "gok")


def flow(rng, bend, swirl):
    """Genel yönü x boyunca, yer yer girdaba dönen birim akış."""
    psi = fbm((N, N), 512, rng, 2, True) - 0.5
    gy = (np.roll(psi, -1, 0) - np.roll(psi, 1, 0)) * N
    gx = (np.roll(psi, -1, 1) - np.roll(psi, 1, 1)) * N
    u, v = 1 + gy * swirl, bend - gx * swirl
    size = np.sqrt(u * u + v * v) + 1e-3
    return (u / size).astype(np.float32), (v / size).astype(np.float32)


def smear(ink, u, v, steps, step, fade):
    """Mürekkebi akış boyunca tek yöne sürer: darbenin başı dolgun, kuyruğu tel tel."""
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    x, y, out, total, w = xx.copy(), yy.copy(), np.zeros_like(ink), 0.0, 1.0
    for _ in range(steps):
        out += w * cv2.remap(ink, x % N, y % N, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        total += w
        w *= fade
        fx = cv2.remap(u, x % N, y % N, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        fy = cv2.remap(v, x % N, y % N, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
        x -= fx * step
        y -= fy * step
    return out / total


def level(x, lo, hi):
    a, b = np.percentile(x, [lo, hi])
    return np.clip((x - a) / (b - a), 0, 1)


def main():
    rng = np.random.default_rng(8115)
    u, v = flow(rng, 0.08, 0.2)
    heads = level(noise((N, N), (52, 90), rng, True) * 0.6 + noise((N, N), (24, 46), rng, True) * 0.4, 55, 97)
    bristle = noise((N, N), (14, 14), rng, True) * 0.6 + noise((N, N), (6, 6), rng, True) * 0.4
    big = smear(heads * np.clip(bristle * 1.5 - 0.1, 0, 1), u, v, 150, 2.2, 0.988)
    thin = smear(level(noise((N, N), (40, 40), rng, True), 60, 98) * np.clip(bristle * 2.2 - 0.6, 0, 1), u, v, 190, 2.0, 0.991)
    where = smear(fbm((N, N), 300, rng, 3, True), u, v, 40, 4.0, 0.98)
    img = np.dstack([level(big, 25, 99.4) ** 0.9, level(thin, 30, 99.4), level(where, 3, 97)])
    save(os.path.join(OUT, "tuy.webp"), img, quality=80)
    cv2.imwrite(os.path.join(HERE, "..", "..", "shots", "gok-tuy.jpg"), np.hstack([img[..., 0], img[..., 1], img[..., 2]]) * 255)


main()
