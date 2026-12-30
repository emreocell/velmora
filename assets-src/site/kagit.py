"""Sayfanın kâğıdı, elle kesilmiş kenarları, fırça çizgisi ve sulu boya lekesi: python assets-src/site/kagit.py"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

OUT = Path('public/site/kagit')
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(7)
PAPER = (246, 236, 216)

def cloud(h, w, low, high):
    """Kenarları birbirine oturan süzülmüş gürültü, -1..1."""
    fy, fx = np.fft.fftfreq(h)[:, None] * h, np.fft.fftfreq(w)[None] * w
    r = np.hypot(fx, fy)
    n = np.fft.ifft2(np.fft.fft2(rng.standard_normal((h, w))) * np.exp(-(r / high) ** 2) * (1 - np.exp(-(r / low) ** 2))).real
    return n / np.abs(n).max()

def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

SIDE = 900
grain = cloud(SIDE, SIDE, 60, 260) * 7 + cloud(SIDE, SIDE, 12, 40) * 2.2
warm = cloud(SIDE, SIDE, 6, 20)[..., None] * np.array([0.4, -0.2, -1.8])
Image.fromarray(np.clip(np.array(PAPER) + grain[..., None] + warm, 0, 255).astype(np.uint8)).save(OUT / 'kagit.webp', quality=90, method=6)

H, W = 460, 390
y, x = np.mgrid[0:H, 0:W]
r = np.hypot((x / W - 0.5) / 0.4, (y / H - 0.5) / 0.42) + cloud(H, W, 1, 5) * 0.34 + cloud(H, W, 8, 40) * 0.09
body, rim = 1 - ease(0.8, 0.86, r), ease(0.62, 0.8, r) * (1 - ease(0.82, 0.86, r))
alpha = body * (0.62 + cloud(H, W, 2, 12) * 0.34) + rim * 0.3
grainy = 1 + cloud(H, W, 60, 300) * 0.22
Image.fromarray(np.dstack([np.zeros((H, W, 3)), np.clip(alpha * grainy, 0, 1) * 255]).astype(np.uint8), 'RGBA').save(OUT / 'leke.webp', quality=60, method=6)

def wave(n, size):
    """Başı sonuna oturan el titremesi."""
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return size * sum(np.sin(k * t + rng.uniform(0, 6.3)) / k ** 0.55 for k in range(2, 15)) / 3.4

FINE, SOFT = 2, 4  # ekran pikseli başına nokta; kenar yumuşatma için fazladan çizim

def shape(name, w, h, points, hole=None, color=PAPER):
    """Şekiller resim olur: tarayıcı SVG yolunu ilk çizişinde ekran kartı programı derler, sayfa takılır."""
    k = FINE * SOFT
    a = Image.new('L', (w * k, h * k), 0)
    pen = ImageDraw.Draw(a)
    pen.polygon([(px * k, py * k) for px, py in points], fill=255)
    if hole:
        pen.polygon([(px * k, py * k) for px, py in hole], fill=0)
    im = Image.new('RGBA', (w * FINE, h * FINE), (*color, 0))
    im.putalpha(a.resize(im.size, Image.LANCZOS))
    im.save(OUT / name, lossless=True, exact=True, method=6)

# Çerçeve: border-image olarak filmin üstüne oturur, kenarını kâğıt gibi keser.
BOX, CUT, N = 720, 24, 90
run = np.linspace(CUT, BOX - CUT, N + 1)
a, b, c, d = (np.append(w, w[0]) + 11 for w in (wave(N, 6) for _ in range(4)))  # döşemenin ucu başına oturur
inner = [*zip(run, a), *zip(BOX - b, run), *zip(run[::-1], BOX - c), *zip(d, run[::-1])]
shape('cerceve.webp', BOX, BOX, [(0, 0), (BOX, 0), (BOX, BOX), (0, BOX)], inner)
# Yırtık: tam en resimlerin altına üstüne döşenir.
LONG, TALL, M = 1400, 26, 200
line = np.linspace(0, LONG, M, endpoint=False)
tear = wave(M, 9) + 13
shape('yirtik.webp', LONG, TALL, [(0, TALL + 1), *zip(line, tear), (LONG, tear[0]), (LONG, TALL + 1)])
# Fırça çizgisi: maske olarak kullanılır.
top, low = wave(M, 1.3) + 2.4, wave(M, 1.6) + 9.2
taper = np.minimum(1, np.minimum(line, LONG - line) / 26 + 0.25)
shape('firca.webp', LONG, 12, [*zip(line, 6 + (top - 6) * taper), *zip(line[::-1], (6 + (low - 6) * taper)[::-1])])
for f in sorted(OUT.iterdir()): print(f, f.stat().st_size)
