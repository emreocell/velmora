"""firca.webp: döşenebilir fırça izi. R kıl yüksekliği, G darbe başına rastgele ton, B enine eğim (boya kabartısı)."""
import sys
import cv2
import numpy as np
from firca import make_stamps, noise, stroke, save

SIZE = 1024
rng = np.random.default_rng(7)
stamps = make_stamps(rng, 40)
tone = np.full((SIZE, SIZE, 1), 0.5, np.float32)
height = np.full((SIZE, SIZE), 0.5, np.float32)
flow = (noise((SIZE, SIZE), (256, 256), rng, wrap=True) - 0.5) * 1.5
for length, width, gap in ((230, 58, 34), (150, 34, 24), (96, 20, 20)):
    pts = [(x, y) for y in np.arange(0, SIZE, gap) for x in np.arange(0, SIZE, gap)]
    rng.shuffle(pts)
    keep = 1.0 if length > 200 else 0.62
    for x, y in pts:
        if rng.random() > keep:
            continue
        x, y = x + rng.uniform(-gap, gap), y + rng.uniform(-gap, gap)
        a = flow[int(y) % SIZE, int(x) % SIZE] + rng.normal(0, 0.14) + (np.pi if rng.random() < 0.5 else 0)
        stroke(tone, stamps, rng, x, y, length * rng.uniform(0.7, 1.25), width * rng.uniform(0.7, 1.2), a, rng.random(), 0.95, 0, True, height)
ext = np.pad(height, 8, mode="wrap")
slope = (cv2.GaussianBlur(ext, (0, 0), 1.1)[10:-6, 8:-8] - cv2.GaussianBlur(ext, (0, 0), 1.1)[6:-10, 8:-8]) * 1.6
height = (height - height.mean()) / height.std() * 0.17 + 0.5
t = tone[..., 0]
t = (t - t.mean()) / t.std() * 0.2 + 0.5
save(sys.argv[1], np.dstack([height, t, slope + 0.5]), 90)
