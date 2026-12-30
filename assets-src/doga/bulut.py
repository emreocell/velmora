"""Kabarık bulut atlası (2x2, her biri 1024x512). Hacim önce ışıklandırılır, sonra fırçayla yeniden boyanır.
bulut-a: R sağdan, G soldan, B üstten ışık, A örtme. bulut-b: R önden, G arkadan ışık, B alttan."""
import sys
from multiprocessing import Pool
import cv2
import numpy as np
from firca import bleed, fbm, make_stamps, noise, paint, save

W, H = 1024, 512
VX, VY, VZ = 512, 256, 160
rng = np.random.default_rng(21)
stamps = make_stamps(rng, 36)


def puffs(kind):
    """Kabarcık listesi (x, y, z, yarıçap); y yukarı, taban y = 40."""
    out = []
    towers = {"kule": [(200, 150, 72), (310, 95, 62), (120, 62, 44), (400, 52, 40)], "sira": [(120, 72, 50), (230, 104, 58), (335, 78, 50), (420, 48, 36)],
              "yigin": [(170, 92, 56), (265, 128, 66), (360, 84, 52), (90, 48, 36), (440, 42, 30)], "yassi": [(110, 36, 34), (200, 50, 40), (300, 56, 40), (390, 38, 34)]}[kind]
    for cx, top, spread in towers:
        for _ in range(int(15 + top * 0.3)):
            k = rng.random() ** 0.8
            r = np.interp(k, [0, 1], [30, 14]) * rng.uniform(0.75, 1.25) * (0.7 + top / 260)
            a = rng.random() * 2 * np.pi
            d = spread * (1 - 0.72 * k) * np.sqrt(rng.random())
            out.append((cx + np.cos(a) * d * 1.25, 42 + k * top, VZ / 2 + np.sin(a) * d * 0.8, r))
    return out


def volume(kind):
    y, x, z = np.meshgrid(np.arange(VY, dtype=np.float32), np.arange(VX, dtype=np.float32), np.arange(VZ, dtype=np.float32), indexing="ij")
    d = np.full((VY, VX, VZ), -1e3, np.float32)
    for px, py, pz, r in puffs(kind):
        b = [slice(max(0, int(c - r * 1.5)), int(c + r * 1.5) + 1) for c in (py, px, pz)]
        q = tuple(b)
        d[q] = np.maximum(d[q], r - np.sqrt((x[q] - px) ** 2 + (y[q] - py) ** 2 * 1.15 + (z[q] - pz) ** 2))
    rough = np.zeros_like(d)
    for cell, amp in ((30, 15), (14, 8), (7, 4)):
        g = rng.random((VY // cell + 3, VX // cell + 3, VZ // cell + 3)).astype(np.float32)
        planes = np.stack([cv2.resize(g[:, :, k], (VX, VY), interpolation=cv2.INTER_CUBIC) for k in range(g.shape[2])], 2)
        t = np.linspace(0, planes.shape[2] - 1.001, VZ)
        i = t.astype(int)
        f = (t - i).astype(np.float32)
        layer = planes[:, :, i] * (1 - f) + planes[:, :, i + 1] * f
        rough += amp * (np.abs(layer * 2 - 1) * -1.6 + 0.6)
    flat_base = np.clip((y - 34) / 12, 0, 1)
    return np.clip((d + rough) / 5, 0, 1) * flat_base


def lit(den, axis, reverse, k):
    a = np.flip(den, axis) if reverse else den
    t = np.exp(-k * (np.cumsum(a, axis) - a))
    return np.flip(t, axis) if reverse else t


def render(kind):
    den = volume(kind)
    view = lit(den, 2, False, 0.16)
    weight = view * (1 - np.exp(-0.16 * den))
    alpha = weight.sum(2)
    chans = [lit(den, 1, True, 0.055), lit(den, 1, False, 0.055), lit(den, 0, True, 0.045), lit(den, 2, False, 0.05), lit(den, 2, True, 0.04), lit(den, 0, False, 0.05)]
    img = np.stack([(c * weight).sum(2) / np.maximum(alpha, 1e-3) for c in chans], 2)
    full = np.dstack([bleed(img.astype(np.float32), alpha), alpha]).astype(np.float32)[::-1]
    full = cv2.resize(full, (W, H), interpolation=cv2.INTER_CUBIC)
    a = full[..., 6]
    a *= np.clip(np.minimum(np.arange(W), np.arange(W)[::-1]) / 40, 0, 1)
    # Darbeler kabarcıkların çevresini dolanır: en parlak yönün eğimine dik.
    lum = cv2.GaussianBlur(full[..., 2] + full[..., 0] * 0.6 + a, (0, 0), 7)
    gx, gy = cv2.Sobel(lum, cv2.CV_32F, 1, 0, ksize=5), cv2.Sobel(lum, cv2.CV_32F, 0, 1, ksize=5)
    angle = np.arctan2(gy, gx) + np.pi / 2 + (fbm((H, W), 120, rng) - 0.5) * 1.6
    empty = cv2.GaussianBlur(a, (0, 0), 4) < 0.02
    out = paint(full, angle, [(80, 26, 18, 0.95), (48, 15, 12, 0.92), (28, 9, 9, 0.85)], rng, stamps, relief=0.07, jitter=0.022, skip=empty)
    wisps = np.clip((out[..., 6] - 0.16) / 0.6, 0, 1)
    return out[..., :6], wisps * np.clip(np.arange(H)[::-1] / 24, 0, 1)[:, None]


KINDS = ("kule", "sira", "yigin", "yassi")


def build(i):
    global rng
    rng = np.random.default_rng(210 + i)
    rgb, a = render(KINDS[i])
    return np.dstack([rgb, a]).astype(np.float32)


if __name__ == "__main__":
    # Hacim başına ~0,8 GB; ikiden fazlası belleği zorlar.
    with Pool(2) as pool:
        t = pool.map(build, range(4), 1)
    atlas = np.vstack([np.hstack(t[:2]), np.hstack(t[2:])])
    rgb = bleed(atlas[..., :6], atlas[..., 6])
    save(f"{sys.argv[1]}/bulut-a.webp", np.dstack([rgb[..., :3], atlas[..., 6]]), 86)
    save(f"{sys.argv[1]}/bulut-b.webp", rgb[..., 3:6], 82)
