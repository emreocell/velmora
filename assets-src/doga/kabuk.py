"""kabuk.webp: döşenebilir ağaç kabuğu, 512. Dikey levhalar, arada koyu yarık, üst kenarda sıcak ışık. Renk doğrudan boyadır; tür rengi çarpan olarak gelir."""
import cv2
import numpy as np
from firca import fbm, make_stamps, noise, save, stroke

N = 512
rng = np.random.default_rng(4)
y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
warp = (fbm((N, N), 128, rng, 3, True) - 0.5) * 0.16
# Kıvrılan dikey yarıklar: gürültünün orta çizgisi, boyuna çekilmiş.
u = noise((N, N), (128, 26), rng, True) * 0.62 + noise((N, N), (64, 13), rng, True) * 0.38
crack = np.exp(-np.abs(u + warp * 0.6 - 0.5) / 0.045)
cross = np.exp(-np.abs(noise((N, N), (22, 64), rng, True) - 0.5) / 0.03) * noise((N, N), (64, 64), rng, True)
height = 1 - np.clip(crack * 1.0 + cross * 0.42, 0, 1)
height = cv2.GaussianBlur(np.tile(height, (3, 3)), (0, 0), 2.2)[N:2 * N, N:2 * N] * 0.8 + 0.2 * noise((N, N), (40, 5), rng, True)
gx = (np.roll(height, -2, 1) - np.roll(height, 2, 1)) * 5
gy = (np.roll(height, -2, 0) - np.roll(height, 2, 0)) * 5
light = np.clip(0.5 + gx * 0.42 + gy * 0.3, 0, 1)
stops = np.array([[0.2, 0.16, 0.19], [0.42, 0.33, 0.31], [0.68, 0.56, 0.46], [0.95, 0.83, 0.66]], np.float32)
t = np.clip(height * 0.62 + (light - 0.5) * 0.55 + (fbm((N, N), 160, rng, 2, True) - 0.5) * 0.35 + 0.06, 0, 1) * 3
i = np.clip(t.astype(int), 0, 2)
paint = stops[i] + (stops[i + 1] - stops[i]) * (t - i)[..., None]
stamps = make_stamps(rng, 16)
soft = cv2.GaussianBlur(np.tile(paint, (3, 3, 1)), (0, 0), 3)[N:2 * N, N:2 * N]
canvas = paint.copy()
for _ in range(2600):
    px, py = rng.integers(N), rng.integers(N)
    stroke(canvas, stamps, rng, px, py, rng.uniform(26, 60), rng.uniform(5, 11), np.pi / 2 + rng.normal(0, 0.18) + warp[py, px] * 2, soft[py, px] * rng.uniform(0.9, 1.12), 0.55, 0.14, True)
canvas = np.where(height[..., None] < 0.42, canvas * 0.6 + paint * 0.4, canvas)
canvas *= 0.62 / canvas.mean()
save("public/world/doga/kabuk.webp", canvas, 84)
from PIL import Image
Image.fromarray((np.clip(np.tile(canvas, (2, 2, 1)), 0, 1) * 255).astype(np.uint8)).save("shots/once/kabuk.png")
