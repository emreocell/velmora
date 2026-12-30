"""Zemin katmanlarının ortak işleri: dikiş kapatma, ışığı düzleştirme, ortalamayı sabitleme, yüksekliği eşit dağıtma."""
import cv2
import numpy as np
from PIL import Image

N = 1024
# Her katmanın doğrusal ortalaması budur; gölgelendirici rengi buna böler, böylece uzakta geriye yalnız bölge tonu kalır.
MEAN = 0.22
TAU = 2 * np.pi

to_linear = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)
to_srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, None) ** (1 / 2.4) - 0.055).astype(np.float32)
luma = lambda c: c @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def blur(a, s):
    pad = min(int(s * 3) + 2, a.shape[0])
    wide = np.pad(a, [(pad, pad), (pad, pad)] + [(0, 0)] * (a.ndim - 2), mode='wrap')
    return cv2.GaussianBlur(wide, (0, 0), s)[pad:-pad, pad:-pad].reshape(a.shape)


def load(name, box=None):
    im = Image.open(f'docs/ref/zemin/{name}.jpg').convert('RGB')
    im = im.crop(box) if box else im
    return to_linear(np.asarray(im.resize((N, N), Image.LANCZOS)).astype(np.float32) / 255)


def seamless(c, rng_wave, soft=0.05):
    """Resmi yarım boy kaydırılmış kendisiyle örter; sınır düz çizgi değil, parlaklık farkına göre kıvrılır."""
    for axis in (1, 0):
        other = np.roll(c, N // 2, axis)
        t = np.arange(N) / N
        t = t[None, :] if axis == 1 else t[:, None]
        inside = np.minimum(t, 1 - t) * 2 - 0.3 + (rng_wave if axis == 1 else rng_wave.T) * 0.22
        inside = inside + np.clip(luma(c) - luma(other), -0.2, 0.2) * 0.8 * np.clip(1 - np.abs(inside) * 6, 0, 1)
        m = np.clip(inside / soft + 0.5, 0, 1).astype(np.float32)
        edge = np.clip(np.minimum(t, 1 - t) * 40, 0, 1)
        m = (m * edge)[..., None]
        c = c * m + other * (1 - m)
    return c


def flatten(c, size, amount=1.0):
    """Geniş ışık ve leke farkını siler: yandan gelen ışık ile dokunun kendi lekesi tekrar olarak görünmesin."""
    wide = blur(luma(c), size)[..., None]
    return c * (wide.mean() / wide) ** amount


def level(c, contrast=1.0, colour=1.0):
    """Kanal başına ortalama MEAN; contrast parlaklığın, colour renk sapmasının payı."""
    c = c / c.mean((0, 1))
    y = luma(c)[..., None]
    c = np.clip(1 + (y - 1) * contrast, 0.04, 4.2) * (1 + (c / np.maximum(y, 1e-3) - 1) * colour)
    c = np.clip(c, 0.02, 4.4)
    return c / c.mean((0, 1)) * MEAN


def even(h):
    """Yüksekliğin dağılımı eşit olur: `h > 1 - pay` eşiği alanın tam `pay` kadarını seçer."""
    h = h + np.random.default_rng(1).random(h.shape) * 1e-4
    order = np.argsort(h, None)
    out = np.empty(h.size, np.float32)
    out[order] = np.linspace(0, 1, h.size)
    return out.reshape(h.shape)
