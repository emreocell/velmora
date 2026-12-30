"""dal.webp: 4x4 dal ucu atlası, karosu 512, tam renk ve örtme. Dalın kökü karonun alt ortasında, ucu yukarıda.
Kaynak: docs/ref/cevre/c-yaprak-a.png (dokuz dal ucu) ve eldeki maskeli yaprak karoları (yaprak.webp, yaprak2.webp)."""
import sys
import cv2
import numpy as np
from PIL import Image
from firca import bleed, save

T = 512
rng = np.random.default_rng(11)
REF = np.asarray(Image.open("docs/ref/cevre/c-yaprak-a.png").convert("RGBA")).astype(np.float32) / 255
OLD = [np.asarray(Image.open(p).convert("RGBA")).astype(np.float32) / 255 for p in ("assets-src/doga/kaynak/yaprak.webp", "public/img/doga/yaprak2.webp")]


def sprig(i):
    """Resimdeki i. dal: kökü (alt orta) bilinen kırpım."""
    c = 1024 / 3
    y, x = int(i // 3 * c), int(i % 3 * c)
    a = REF[y:y + int(c), x:x + int(c)].copy()
    ys, xs = np.nonzero(a[..., 3] > 0.3)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    foot = int(np.median(xs[ys > y1 - 6]))
    return a[y0:y1 + 1, x0:x1 + 1], foot - x0


def shift(rgb, hue, sat, val, where=None):
    """Rengi HSV'de kaydırır; hue sayı ya da tondan tona işlev, where (hsv) -> 0..1 yalnız o yerleri."""
    q = cv2.cvtColor(np.clip(rgb, 0, 1).astype(np.float32), cv2.COLOR_RGB2HSV)
    k = 1.0 if where is None else where(q)[..., None]
    q2 = np.stack([(hue(q[..., 0]) if callable(hue) else q[..., 0] + hue) % 360, np.clip(q[..., 1] * sat, 0, 1), np.clip(q[..., 2] * val, 0, 1)], -1).astype(np.float32)
    return rgb * (1 - k) + cv2.cvtColor(q2, cv2.COLOR_HSV2RGB) * k


def redye(tile, *change):
    """Hazır karoyu (ön çarpılmış) başka renge boyar."""
    a = np.maximum(tile[..., 3:], 1e-3)
    return np.concatenate([shift(tile[..., :3] / a, *change) * tile[..., 3:], tile[..., 3:]], -1).astype(np.float32)


def snowed(tile, depth=9):
    """Yukarı bakan kenarlara kar oturtur, altını maviye çalar."""
    a = tile[..., 3]
    y = cv2.GaussianBlur(tile[..., :3].mean(-1), (0, 0), 2.5)
    edge = np.clip((np.roll(y, -depth, 0) - np.roll(y, depth, 0)) * -5 + (cv2.GaussianBlur(rng.random((T, T)).astype(np.float32), (0, 0), 9) - 0.5) * 9 + 0.1, 0, 1)
    edge = cv2.GaussianBlur((edge > 0.42).astype(np.float32), (0, 0), 1.6) * (a > 0.5)
    snow = np.float32([0.8, 0.87, 0.98]) + (np.float32([1, 0.99, 0.97]) - np.float32([0.8, 0.87, 0.98])) * np.clip(y * 2.2, 0, 1)[..., None]
    out = tile.copy()
    out[..., :3] = out[..., :3] * (1 - edge[..., None]) + snow * a[..., None] * edge[..., None]
    return out


def fruits(tile, count, radius, color):
    """Yaprağın önüne ışığı sol üstten alan meyveler."""
    ys, xs = np.nonzero(tile[60:-150, 60:-60, 3] > 0.9)
    yy, xx = np.mgrid[0:T, 0:T].astype(np.float32)
    for _ in range(count):
        j, r = rng.integers(len(ys)), radius * rng.uniform(0.8, 1.15)
        u, v = (xx - xs[j] - 60) / r, (yy - ys[j] - 60) / r
        d = np.sqrt(u * u + v * v)
        a = np.clip((1 - d) * r * 0.8, 0, 1)[..., None]
        light = np.clip(0.72 - 0.42 * (u * 0.6 + v * 0.75), 0.25, 1.15)[..., None]
        c = np.asarray(color) * light + 0.35 * np.exp(-((u + 0.35) ** 2 + (v + 0.4) ** 2) * 9)[..., None]
        tile[..., :3] = tile[..., :3] * (1 - a) + c * a
    return np.clip(tile, 0, 1).astype(np.float32)


def put(canvas, piece, foot, at, size, angle, tone=(1, 1, 1), flip=False):
    """Dalı kökünden `at`e koyar; size dal boyu (piksel), angle yukarıdan sapma (radyan, sağa artı)."""
    h, w = piece.shape[:2]
    if flip:
        piece, foot = piece[:, ::-1], w - 1 - foot
    k, c, s = size / h, np.cos(angle), np.sin(angle)
    m = np.float32([[c * k, -s * k, at[0] - k * (c * foot - s * h)], [s * k, c * k, at[1] - k * (s * foot + c * h)]])
    pre = piece.copy()
    pre[..., :3] *= pre[..., 3:]
    if k < 0.8:
        pre = cv2.GaussianBlur(pre, (0, 0), 0.35 / k)
    q = cv2.warpAffine(pre, m, (canvas.shape[1], canvas.shape[0]), flags=cv2.INTER_CUBIC, borderValue=0)
    a = np.clip(q[..., 3:], 0, 1)
    canvas[..., :3] = canvas[..., :3] * (1 - a) + np.clip(q[..., :3], 0, 1) * np.asarray(tone, np.float32)
    canvas[..., 3:] = canvas[..., 3:] * (1 - a) + a


COOL, MID, WARM = (0.74, 0.86, 0.84), (0.9, 0.95, 0.88), (1.02, 1.0, 0.92)
# Dalın kökü serin gölgede, ucu güneştedir.
DEEP, LIT = np.float32([0.42, 0.56, 0.66]), np.float32([1.2, 1.13, 0.98])


def spray(kinds, back=7, mid=6, front=5, long=(0.44, 0.6), spread=1.15, base=0.3, tones=(COOL, MID, WARM)):
    """Dalları yelpaze gibi üst üste koyar: arkada serin koyu, önde sıcak açık."""
    c = np.zeros((T, T, 4), np.float32)
    for n, tone, reach in ((back, tones[0], 1.0), (mid, tones[1], 0.94), (front, tones[2], 0.86)):
        order = rng.permutation(n)
        for j in order:
            u = (j + 0.5) / n * 2 - 1 + rng.uniform(-0.1, 0.1)
            a = u * spread
            d = T * base * rng.uniform(0.0, 1.0) ** 0.7 * reach
            piece, foot = sprig(kinds[rng.integers(len(kinds))])
            size = T * rng.uniform(*long) * reach * (1 - 0.18 * abs(u))
            at = (T / 2 + np.sin(a * 0.8) * d, T * 0.97 - np.cos(a * 0.8) * d)
            put(c, piece, foot, at, size, a * 0.85, np.array(tone) * rng.uniform(0.92, 1.08), rng.random() < 0.5)
    yy, xx = np.mgrid[0:T, 0:T].astype(np.float32) / T
    far = np.clip((np.hypot((xx - 0.5) * 0.92, yy - 0.98) - 0.16) / 0.56, 0, 1)[..., None]
    c[..., :3] = np.minimum(c[..., :3] * (DEEP + (LIT - DEEP) * far ** 0.8), c[..., 3:])
    return fit(c)


def fit(c, margin=0.02):
    """Karoya sığdırır, kökü alt ortaya getirir."""
    ys, xs = np.nonzero(c[..., 3] > 0.2)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    side = max(x1 - x0, y1 - y0)
    k = T * (1 - 2 * margin) / side
    m = np.float32([[k, 0, T / 2 - k * (x0 + x1) / 2], [0, k, T * (1 - margin) - k * y1]])
    return np.clip(cv2.warpAffine(c, m, (T, T), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC), 0, 1)


def old(sheet, tile, ramp, spot=None, rust=None, flip=False):
    """Maskeli eski karoyu renge çevirir. ramp: koyudan açığa renkler."""
    y, x = tile // 4 * T, tile % 4 * T
    a = OLD[sheet][y:y + T, x:x + T]
    if flip:
        a = a[::-1]
    tone, seed, mark = a[..., 0], a[..., 1], a[..., 2]
    stops = np.asarray(ramp, np.float32)
    t = np.clip(tone * 0.8 + (seed - 0.5) * 0.35 + 0.12, 0, 1) * (len(stops) - 1)
    i = np.clip(t.astype(int), 0, len(stops) - 2)
    f = (t - i)[..., None]
    c = stops[i] * (1 - f) + stops[i + 1] * f
    if rust is not None:
        c = c + (np.asarray(rust, np.float32) - c) * np.clip((seed - 0.72) * 3, 0, 0.7)[..., None]
    if spot is not None:
        k = np.clip((mark - 0.45) * 4, 0, 1)[..., None]
        c = c * (1 - k) + np.asarray(spot, np.float32) * (0.62 + 0.45 * tone[..., None]) * k
    out = np.concatenate([c * a[..., 3:], a[..., 3:]], -1).astype(np.float32)
    return out


h = lambda s: tuple(int(s[i:i + 2], 16) / 255 for i in (1, 3, 5))
LEAF = [h("#22402f"), h("#3f6a38"), h("#7f9a3c"), h("#c0c253")]
FLOWER = ((0.8, 0.72, 0.96), (0.96, 0.88, 1.02), (1.02, 0.93, 1.08))
LEAFY = ((0.42, 0.56, 0.56), (0.72, 0.84, 0.7), (1.0, 1.04, 0.86))
petals = lambda q: np.clip((q[..., 0] - 245) / 15, 0, 1) * np.clip((q[..., 1] - 0.16) * 8, 0, 1)
lilac = lambda: spray([8], 4, 5, 6, (0.4, 0.54), 1.1, 0.3, FLOWER)
TILES = [
    spray([0, 0, 2]), spray([0, 1, 2], 6, 6, 5), spray([3], 8, 7, 6, (0.34, 0.5), 0.42, 0.62), spray([4], 6, 6, 6, (0.52, 0.72), 0.55, 0.3),
    spray([5], 7, 6, 5, (0.4, 0.54), 1.25, 0.26), spray([6], 4, 5, 5, (0.46, 0.62), 1.05, 0.3, FLOWER), spray([7], 7, 6, 5, (0.46, 0.62), 1.1, 0.28), spray([8], 3, 4, 5, (0.44, 0.58), 1.0, 0.3, FLOWER),
    snowed(redye(spray([4], 8, 7, 7, (0.46, 0.62), 1.05, 0.3), 92, 0.3, 1.05)), redye(lilac(), lambda t: 318 + (t - 285) * 0.3, 1.5, 1.0, petals), fruits(spray([3], 9, 8, 7, (0.36, 0.5), 1.25, 0.34, LEAFY), 9, 19, (0.92, 0.36, 0.12)), old(1, 4, [h("#1d3323"), h("#3f5a33"), h("#76884c")]),
    fit(old(1, 6, [h("#2a2027"), h("#4a3b42"), h("#776a6c")])), old(1, 7, [h("#1f4327"), h("#43702f"), h("#8fae48")], None, h("#b5703a")), spray([3, 7, 0], 10, 9, 8, (0.32, 0.46), 1.3, 0.34, LEAFY), redye(lilac(), 30, 0.62, 0.86),
]
sheet = np.zeros((T * 4, T * 4, 4), np.float32)
for i, t in enumerate(TILES):
    y, x = i // 4 * T, i % 4 * T
    a = t[..., 3]
    rgb = np.where(a[..., None] > 0.02, t[..., :3] / np.maximum(a[..., None], 0.02), 0)
    pad = 3
    a = a.copy()
    a[:pad] = a[-pad:] = 0
    a[:, :pad] = a[:, -pad:] = 0
    sheet[y:y + T, x:x + T] = np.concatenate([bleed(rgb, a), a[..., None]], -1)
save("public/world/doga/dal.webp", sheet, quality=86)
g = np.full((T * 4, T * 4, 3), 0.87, np.float32)
Image.fromarray((np.clip(g * (1 - sheet[..., 3:]) + sheet[..., :3] * sheet[..., 3:], 0, 1) * 255).astype(np.uint8)).resize((1280, 1280)).save("shots/once/dal.png")
print("örtme", [round(float((sheet[i // 4 * T:(i // 4 + 1) * T, i % 4 * T:(i % 4 + 1) * T, 3] > 0.45).mean()), 2) for i in range(16)])
