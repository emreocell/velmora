"""Footer'daki imza: python assets-src/site/imza.py <imza.png> [deneme.png]
Mürekkebin kenarını eğriye çevirir. `public/site/imza.svg` imzanın bütünüdür; `src/site/imza.json` kalem hareketlerine ayrılmış hâli: her hareketin mürekkebi ve onu açan kalem yolu."""
import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, gaussian_filter, gaussian_filter1d
from scipy.spatial import cKDTree

SMOOTH, BEND, FIT, OVERLAP, SCALE = 1.2, 0.55, 0.55, 3, 0.5  # kenar yumuşatma px (az: kalemin pürüzü kalsın), köşe sayılan dönüş (rad), eğrinin sapma payı px, parçaların bindiği pay px, SVG birimi/px
# Kalemin sırası, resim pikseliyle; son iki hareket Ö'nün noktalarıdır.
PEN = [
    [(128, 348), (109, 356), (92, 335), (112, 292), (170, 240), (250, 195), (340, 155), (430, 120), (520, 88), (620, 78), (720, 78), (768, 86), (735, 115), (705, 150), (645, 198)],
    [(425, 130), (395, 180), (370, 240), (345, 300), (325, 360), (305, 420), (280, 470), (250, 505)],
    [(215, 393), (260, 355), (310, 345), (370, 335), (430, 325), (490, 315), (540, 298), (583, 280), (535, 318), (492, 362)],
    [(100, 668), (75, 662), (57, 630), (75, 590), (130, 555), (210, 545), (300, 550), (400, 558), (480, 550), (560, 520), (640, 478), (695, 452)],
    [(588, 446), (650, 408), (720, 372), (760, 345), (748, 385), (722, 440), (700, 480), (673, 517)],
    [(755, 435), (795, 392), (848, 350), (842, 380), (820, 430), (795, 470), (773, 508)],
    [(850, 420), (890, 375), (935, 345), (930, 380), (900, 440), (880, 500), (920, 465), (965, 420), (1003, 385)],
    [(1000, 388), (1042, 345), (1038, 380), (1015, 440), (1000, 478), (972, 516)],
    [(1048, 398), (1080, 362), (1113, 337), (1106, 390), (1140, 372)],
    [(1155, 425), (1190, 405), (1225, 372), (1233, 342), (1212, 340), (1165, 375), (1122, 430), (1115, 470), (1142, 500), (1190, 488), (1240, 450), (1278, 404)],
    [(1520, 160), (1455, 203), (1400, 262), (1360, 335), (1348, 400), (1350, 470), (1370, 520), (1400, 540), (1450, 520), (1500, 462), (1535, 405), (1557, 335), (1560, 270), (1545, 210), (1522, 165)],
    [(1530, 448), (1575, 425), (1630, 380), (1680, 345), (1710, 335), (1712, 355), (1688, 388)],
    [(1650, 365), (1605, 410), (1588, 460), (1610, 505), (1650, 490), (1690, 465), (1725, 440)],
    [(1772, 420), (1810, 402), (1850, 362), (1858, 335), (1835, 332), (1785, 372), (1748, 425), (1744, 470), (1772, 500), (1820, 480), (1865, 442), (1900, 405)],
    [(1970, 332), (2020, 278), (2065, 222), (2105, 160), (2118, 105), (2088, 115), (2045, 165), (2000, 235), (1965, 310), (1940, 380), (1918, 440), (1908, 500), (1920, 555), (1960, 530), (2005, 495), (2060, 455), (2122, 410)],
    [(1935, 565), (1890, 612), (1850, 652), (1820, 692)],
    [(1440, 125), (1483, 98)], [(1526, 124), (1569, 97)],
]


def curve(points, step=2.0):
    """Verilen noktalardan geçen yumuşak yol (Catmull-Rom)."""
    p = np.array([points[0], *points, points[-1]], float); out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        t = np.linspace(0, 1, max(2, int(np.hypot(*(c - b)) / step)), endpoint=False)[:, None]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    return np.vstack([*out, p[-1:]])


def owners(ways, ink):
    """Her mürekkep noktası en yakın kalem hareketinindir: hareketi, yolundaki yeri, uzaklığı."""
    far, at = cKDTree(np.vstack(ways)).query(ink); starts = np.cumsum([0, *map(len, ways)]); own = np.searchsorted(starts, at, 'right') - 1
    return own, at - starts[own], far


def center(ways, ink, rounds=3):
    """Elle verilen yolları mürekkebin ortasına çeker; uçlar yerinde kalır."""
    for _ in range(rounds):
        own, at, _far = owners(ways, ink); moved = []
        for i, w in enumerate(ways):
            mine = own == i; count = np.bincount(at[mine], minlength=len(w)) + 1.0; mean = np.stack([(np.bincount(at[mine], ink[mine, k], len(w)) + w[:, k]) / count for k in (0, 1)], 1)
            pull = gaussian_filter1d(mean - w, 16, axis=0) * np.minimum(1, np.minimum(np.arange(len(w)), np.arange(len(w))[::-1]) / 12)[:, None]; moved.append(w + pull * 0.7)
        ways = moved
    return ways


def contours(field, level=0.5):
    """Kareleri gezerek kapalı kenar çizgileri (marching squares); içi solda kalır."""
    h, w = field.shape; ink = field > level; nexts = {}
    def cut(a, b): va, vb = field[a], field[b]; t = (level - va) / (vb - va); return (a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t)
    mixed = ink[:-1, :-1].astype(int) + ink[1:, :-1] + ink[:-1, 1:] + ink[1:, 1:]
    for y, x in zip(*np.nonzero((mixed > 0) & (mixed < 4))):
        ring = [(y, x), (y, x + 1), (y + 1, x + 1), (y + 1, x)]; enter, leave = [], []
        for a, b in zip(ring, ring[1:] + ring[:1]):
            if ink[a] != ink[b]: (leave if ink[a] else enter).append((min(a, b), max(a, b)))
        for e, l in zip(enter, leave if len(leave) == 1 or ink[ring[0]] else leave[::-1]): nexts[e] = l
    loops = []
    while nexts:
        start = here = next(iter(nexts)); loop = []
        while here in nexts: loop.append(cut(*here)); here = nexts.pop(here)
        if len(loop) > 12: loops.append(np.array(loop))
    return loops


def fit(p, u, v, out):
    """Noktalara tek kübik eğri; sığmazsa ikiye böler (Schneider)."""
    if len(p) < 3: d = (p[-1] - p[0]) / 3; out.append((p[0], p[0] + d, p[-1] - d, p[-1])); return
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; t = s / s[-1]
    for _ in range(4):
        b0, b1, b2, b3 = (1 - t)**3, 3 * t * (1 - t)**2, 3 * t**2 * (1 - t), t**3; a, b = u * b1[:, None], v * b2[:, None]; r = p - p[0] * (b0 + b1)[:, None] - p[-1] * (b2 + b3)[:, None]
        m = np.array([[np.sum(a * a), np.sum(a * b)], [np.sum(a * b), np.sum(b * b)]]); n = np.array([np.sum(a * r), np.sum(b * r)]); det = np.linalg.det(m); l = np.linalg.solve(m, n) if abs(det) > 1e-9 else np.full(2, s[-1] / 3)
        if min(l) < s[-1] * 0.01 or max(l) > s[-1] * 2: l = np.full(2, s[-1] / 3)
        c = [p[0], p[0] + u * l[0], p[-1] + v * l[1], p[-1]]; q = sum(k[:, None] * z for k, z in zip((b0, b1, b2, b3), c)); far = np.hypot(*(q - p).T)
        if far.max() < FIT: out.append(tuple(c)); return
        d1 = 3 * sum(k[:, None] * z for k, z in zip(((1 - t)**2, 2 * t * (1 - t), t**2), np.diff(c, axis=0))); t = np.clip(t - np.sum((q - p) * d1, 1) / np.maximum(np.sum(d1 * d1, 1), 1e-9), 0, 1); t = np.maximum.accumulate(t)
    k = int(np.clip(far.argmax(), 2, len(p) - 3)) if len(p) > 5 else len(p) // 2; w = p[max(k - 3, 0)] - p[min(k + 3, len(p) - 1)]; w = w / (np.hypot(*w) or 1); fit(p[:k + 1], u, w, out); fit(p[k:], -w, v, out)


def outline(mask):
    """Maskenin kenarını köşelerinden bölüp eğrilere çevirir; SVG yolu döner."""
    text = []; pair = lambda q: f'{q[0] * SCALE:.1f} {q[1] * SCALE:.1f}'
    for loop in contours(np.pad(gaussian_filter(mask.astype(float), SMOOTH), 4)):
        loop = loop - 4; n = len(loop); reach = 6; back, ahead = loop - np.roll(loop, reach, 0), np.roll(loop, -reach, 0) - loop
        turn = np.abs(np.angle(np.exp(1j * (np.arctan2(*ahead.T[::-1]) - np.arctan2(*back.T[::-1]))))); corners = [i for i in range(n) if turn[i] > BEND and turn[i] == max(turn[(i + np.arange(-8, 9)) % n])] or [0]
        parts = []
        for a, b in zip(corners, corners[1:] + [corners[0] + n]):
            p = loop[np.arange(a, b + 1) % n]; e = min(4, len(p) - 1); u, v = p[e] - p[0], p[-1 - e] - p[-1]; fit(p, u / (np.hypot(*u) or 1), v / (np.hypot(*v) or 1), parts)
        text.append(f'M{pair(parts[0][0])}' + ''.join(f'C{pair(b)} {pair(c)} {pair(d)}' for _, b, c, d in parts) + 'Z')
    return ''.join(text)


def main():
    ink = np.array(Image.open(sys.argv[1]).convert('L')) < 128; ys, xs = np.nonzero(ink); dots = np.stack([xs, ys], 1).astype(float); ways = center([curve(p) for p in PEN], dots); owner, _, near = owners(ways, dots); strokes = []
    for i, w in enumerate(ways):
        mine = np.zeros_like(ink); mine[ys[owner == i], xs[owner == i]] = True; piece = binary_dilation(mine, iterations=OVERLAP) & ink
        strokes.append({'d': outline(piece), 'kalem': 'M' + 'L'.join(f'{x * SCALE:.0f} {y * SCALE:.0f}' for x, y in w[::4]) + f'L{w[-1][0] * SCALE:.0f} {w[-1][1] * SCALE:.0f}', 'en': int(np.ceil(near[owner == i].max() * 2 * SCALE + 8)), 'boy': round(float(np.hypot(*np.diff(w, axis=0).T).sum() * SCALE))})
    box = [int(xs.min() * SCALE) - 3, int(ys.min() * SCALE) - 3, int(np.ptp(xs) * SCALE) + 7, int(np.ptp(ys) * SCALE) + 7]; view = ' '.join(map(str, box))
    open('public/site/imza.svg', 'w', encoding='utf8', newline='\n').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}" width="{box[2]}" height="{box[3]}"><path fill="#1D2442" fill-rule="evenodd" d="{outline(ink)}"/></svg>\n')
    json.dump({'kutu': view, 'hareketler': strokes}, open('src/site/imza.json', 'w', encoding='utf8', newline='\n'), separators=(',', ':'))
    if len(sys.argv) > 2:
        look = np.full((*ink.shape, 3), 255, np.uint8); tint = np.array([[(i * 97) % 200 + 40, (i * 53) % 200 + 40, (i * 151) % 200 + 40] for i in range(len(ways))]); look[ys, xs] = tint[owner]; image = Image.fromarray(look); draw = ImageDraw.Draw(image)
        for w in ways: draw.line([tuple(q) for q in w], fill=(0, 0, 0), width=3)
        image.save(sys.argv[2])


main()
