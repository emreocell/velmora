"""kaya.webp: döşenebilir uçurum kabartması, 1024. R, G yüzeyin sağa ve yukarı eğimi (0.5 düz), B boyanmış ton (çatlak koyu, sırt açık).
Dik prizmalar üst üste iki boyda yontulur; yatay tabakalar raf bırakır."""
import cv2
import numpy as np
from firca import fbm, make_stamps, noise, save, stroke

N = 1024
rng = np.random.default_rng(23)
v, u = np.mgrid[0:N, 0:N].astype(np.float32) / N
wrap = lambda d: d - np.round(d)
blur = lambda a, s: cv2.GaussianBlur(np.pad(a, [(64, 64), (64, 64)], mode="wrap"), (0, 0), s)[64:-64, 64:-64]
bend = lambda c, k: (fbm((N, N), c, rng, 3, True) - 0.5) * k


def prisms(count, tall, tilt, wu, wv):
    """Dikey uzun hücreler: her biri kendi derinliğinde eğik bir düzlem. Dönen: yükseklik, kenara uzaklık, yüzün tonu."""
    p = rng.random((count, 2)).astype(np.float32)
    uu, vv = (u + wu)[::2, ::2], (v + wv)[::2, ::2]
    a, b, who = np.full(uu.shape, 9.0, np.float32), np.full(uu.shape, 9.0, np.float32), np.zeros(uu.shape, int)
    for i, (x, y) in enumerate(p):
        d = np.sqrt(np.sqrt((wrap(uu - x) * tall) ** 4 + wrap(vv - y) ** 4))
        near = d < a
        b = np.where(near, a, np.minimum(b, d))
        a = np.where(near, d, a)
        who[near] = i
    deep, gx, gy, shade = rng.random(count), rng.normal(0, tilt, count), rng.normal(0, tilt * 0.22, count), rng.random(count)
    full = lambda m: cv2.resize(np.pad(m.astype(np.float32), 2, mode="wrap"), (N + 8, N + 8), interpolation=cv2.INTER_LINEAR)[4:-4, 4:-4]
    return full(deep[who] + gx[who] * wrap(uu - p[who, 0]) + gy[who] * wrap(vv - p[who, 1])), full(b - a), full(shade[who])


# Tabaka: yatay raflar, her biri başka kalınlıkta; büyük bloklar kaydığı için çizgi yer yer kırılır. Üst kenarı ot tutan bir basamaktır.
big, eb, tb = prisms(20, 4.5, 4.2, bend(160, 0.03), bend(90, 0.1))
line = v + bend(300, 0.06) + 0.012 * np.sin(u * 6.283 * 2) + (tb - 0.5) * 0.12
cuts = np.array([0.0, 0.3, 0.42, 0.78, 1.0])
q = line % 1.0
k = np.clip(np.searchsorted(cuts, q, side="right") - 1, 0, len(cuts) - 2)
t = (q - cuts[k]) / (cuts[k + 1] - cuts[k])
out = rng.random(len(cuts) - 1)[k].astype(np.float32)
step = np.clip((q - cuts[k]) / (0.006 + 0.05 * np.clip(noise((N, N), (128, 100), rng, True) * 1.7 - 0.5, 0, 1)), 0, 1)
shelf = out * 0.45 + 0.6 * (1 - t) ** 1.4 * step
mid, em, tm = prisms(110, 6.0, 9.0, bend(90, 0.016), bend(60, 0.07) + out * 0.61)
fine, ef, tf = prisms(420, 4.0, 10.0, bend(40, 0.01), bend(40, 0.03))
some = lambda c, k: np.clip(noise((N, N), (c, c), rng, True) * 4 - k, 0, 1)
crack = np.clip(1 - eb / 0.022, 0, 1) * some(150, 1.3) + np.clip(1 - em / 0.014, 0, 1) * 0.5 * some(110, 2.0)
crack = blur(crack.astype(np.float32), 1.3)
height = shelf * 0.62 + big * 0.62 + mid * 0.24 + fine * 0.07 - crack * 0.28 + bend(24, 0.05)
height = blur(height.astype(np.float32), 2.0)
S = 26
gx = (np.roll(height, 3, 1) - np.roll(height, -3, 1)) * S / 6
gy = (np.roll(height, -3, 0) - np.roll(height, 3, 0)) * S / 6   # yukarı bakan yüz artı
gx, gy = (np.tanh(blur(g, 1.2) * 1.3) for g in (gx, gy))
# Uçurumun oyuğu: geniş komşuluğa göre çukurda kalan yer kararır.
hollow = np.clip((height - blur(height, 14)) * 2.4 + 0.5, 0, 1)
tone = 0.5 + (-gx) * 0.17 + gy * 0.24 + (hollow - 0.5) * 0.36 - crack * 0.36 + (fbm((N, N), 220, rng, 3, True) - 0.5) * 0.3 + (out - 0.5) * 0.16 + (tb - 0.5) * 0.34 + (tm - 0.5) * 0.3 + (tf - 0.5) * 0.12
tone = np.clip(tone, 0, 1).astype(np.float32)
stamps = make_stamps(rng, 20)
canvas, soft = tone[..., None].copy(), blur(tone, 3)
for long, wide, n in ((74, 22, 2600), (40, 11, 5200)):
    for _ in range(n):
        x, y = rng.integers(N), rng.integers(N)
        flat = gy[y, x] > 0.35
        stroke(canvas, stamps, rng, x, y, long * rng.uniform(0.7, 1.3), wide * rng.uniform(0.7, 1.2), rng.normal(0, 0.2) + (0 if flat else np.pi / 2 - 0.12), soft[y, x] + rng.normal(0, 0.028), 0.62, 0.1, True)
paint = np.clip(canvas[..., 0] * 0.72 + tone * 0.28 - crack * 0.12, 0, 1)
paint = np.clip((paint - paint.mean()) * 1.25 + 0.5, 0, 1)
save("public/world/doga/kaya.webp", np.stack([gx * 0.5 + 0.5, gy * 0.5 + 0.5, paint], -1), 88)
from PIL import Image
lit = np.clip(paint * (0.75 + 0.5 * np.clip(-gx * 0.6 + gy * 0.4 + 0.3, 0, 1)), 0, 1)[..., None]
show = np.float32([0.36, 0.3, 0.46]) * (1 - lit) * 1.1 + np.float32([1.0, 0.82, 0.66]) * lit
Image.fromarray((np.clip(np.tile(show, (1, 2, 1)), 0, 1) * 255).astype(np.uint8)).resize((1600, 800)).save("shots/once/kaya.png")
