"""Boyalı altı bulutu güneşe göre yeniden ışıklanabilir haritalara çevirir: public/world/gok/kume-a.webp ve kume-b.webp.
kume-a: rg yüzey yönü, b boyacının tonu, a örtme. kume-b: r kabarıklık, g kalınlık, b kütlenin kendi içine düşürdüğü gölge."""
import os
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "doga"))
from firca import bleed, save  # noqa: E402

ROOT = os.path.join(HERE, "..", "..")
OUT = os.path.join(ROOT, "public", "world", "gok")
# Resmin boyandığı güneş: sol üst, biraz önde.
PAINTED_SUN = np.array([-0.58, 0.62, 0.53])
SCALE = 1.3333


def blur(x, k):
    return cv2.GaussianBlur(x, (0, 0), k)


def shape_from_tone(tone, alpha):
    """Tonun güneş yönündeki değişimini yüksekliğe çevirir; tepeleri ayrıca şişirir."""
    h, w = tone.shape
    flat = (tone - blur(tone * alpha, 60) / (blur(alpha, 60) + 0.02)) * alpha
    fy, fx = np.meshgrid(np.fft.fftfreq(h), np.fft.fftfreq(w), indexing="ij")
    along = 2j * np.pi * (fx * PAINTED_SUN[0] - fy * PAINTED_SUN[1])
    size = (2 * np.pi) ** 2 * (fx ** 2 + fy ** 2)
    slope = np.fft.ifft2(np.fft.fft2(flat) * -np.conj(along) / (np.abs(along) ** 2 + 0.7 * size + 4e-4)).real.astype(np.float32)
    puffs = sum(k * 1.5 * (blur(flat, k) - blur(flat, k * 3)) for k in (4, 8, 16, 30))
    return slope * 1.3 + puffs


def swell(alpha):
    """Kenardan içe kabaran kubbe."""
    d = cv2.distanceTransform((alpha > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
    return blur(np.sqrt(np.clip(d, 0, 150) * 150), 7)


def normal(height, strength):
    gy, gx = np.gradient(height)
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(gx)])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    img = cv2.imread(os.path.join(ROOT, "docs", "ref", "cevre", "c-bulut-a.png"), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    img = img[..., [2, 1, 0, 3]]
    img = cv2.resize(img, None, fx=SCALE, fy=SCALE, interpolation=cv2.INTER_CUBIC).clip(0, 1)
    rgb, raw = img[..., :3], img[..., 3]
    # Kesim artığı kırmızı ve yeşil saçak buluta sayılmaz.
    junk = np.clip((rgb.max(2) - rgb.min(2) - 0.42) * 6, 0, 1) * (rgb.min(2) < 0.35)
    alpha = np.clip((raw - 0.35) / 0.55, 0, 1) * (1 - blur(junk, 1.2).clip(0, 1))
    alpha *= blur((alpha > 0.4).astype(np.float32), 5) > 0.06
    alpha = (alpha * alpha * (3 - 2 * alpha)).astype(np.float32)
    rgb = bleed(rgb, np.where(alpha > 0.9, 1, 0).astype(np.float32))
    light = rgb @ np.float32([0.2126, 0.7152, 0.0722]) * 0.62 + (rgb[..., 0] - rgb[..., 2]) * 0.38
    lo, hi = np.percentile(light[alpha > 0.9], [2, 98])
    tone = ((light - lo) / (hi - lo)).clip(-0.1, 1.1).astype(np.float32)
    height = shape_from_tone(tone, alpha)
    n = normal(blur(height * 1.0, 1.0) * 1.5 + swell(alpha) * 0.75, 1.0)
    n = np.dstack([blur(n[..., i].astype(np.float32), 1.2) for i in range(3)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    thick = blur(alpha, 22) ** 1.5 * alpha
    relief = blur(height, 2.5)
    relief = np.clip(0.5 + relief / (4 * relief[alpha > 0.5].std()), 0, 1)
    dent = np.clip(0.5 + (blur(height, 5) - blur(height, 26)) / (4 * (blur(height, 5) - blur(height, 26))[alpha > 0.5].std()), 0, 1)
    a = np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, tone, alpha])
    b = np.dstack([relief, thick, dent])
    save(os.path.join(OUT, "kume-a.webp"), a, quality=86)
    save(os.path.join(OUT, "kume-b.webp"), cv2.resize(b, (1024, 683), interpolation=cv2.INTER_AREA), quality=84)
    preview(n, tone, alpha, thick, dent)


def ramp(t):
    keys = np.float32([[0.36, 0.33, 0.66], [0.62, 0.5, 0.76], [0.98, 0.7, 0.66], [1.0, 0.92, 0.72]])
    x = np.clip(t, 0, 1) * 3
    i = np.minimum(x.astype(int), 2)
    f = (x - i)[..., None]
    return keys[i] * (1 - f) + keys[i + 1] * f


def preview(n, tone, alpha, thick, dent):
    """Altı güneş yönünde deneme; yalnız bakmak için."""
    base = n @ PAINTED_SUN
    tiles = []
    for sun in ((-0.58, 0.62, 0.53), (0.7, 0.5, 0.5), (0, 1, 0.1), (-0.9, 0.2, -0.4), (0.3, 0.2, -0.93), (0.9, 0.1, 0.4)):
        s = np.array(sun) / np.linalg.norm(sun)
        same = 0.5 + 0.5 * float(s @ PAINTED_SUN)
        lit = 0.42 + (n @ s) * 0.55 + (tone - 0.42 - base * 0.55) * (0.45 + 0.55 * same) + (dent - 0.5) * 0.25 * (1 - same)
        rim = max(0.0, -s[2]) * np.exp(-thick * 5) * 0.9
        c = ramp(lit) + rim[..., None] * np.float32([1, 0.75, 0.4])
        sky = np.float32([0.38, 0.36, 0.72])
        c = c * alpha[..., None] + sky * (1 - alpha[..., None])
        tiles.append(cv2.resize(c.astype(np.float32), (768, 512), interpolation=cv2.INTER_AREA))
    sheet = np.vstack([np.hstack(tiles[:3]), np.hstack(tiles[3:])]).clip(0, 1)
    cv2.imwrite(os.path.join(ROOT, "shots", "gok-deneme.jpg"), sheet[..., ::-1] * 255)


main()
