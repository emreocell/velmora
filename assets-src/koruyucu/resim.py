"""Koruyucu atlasları: renk ve kabartma dokusu elle boyanmış taş, zar ve boynuz gibi işlenir.
python assets-src/koruyucu/resim.py ejder   (teslim için --son: yavaş, en iyi sıkıştırma)"""
import os, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import numpy as np
from PIL import Image, ImageFilter

OUT = os.path.join(HERE, '..', '..', 'public', 'models', 'koruyucu'); WORK = os.path.join(tempfile.gettempdir(), 'koruyucu-ara')
METHOD = 6 if '--son' in sys.argv else 1
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
clip = lambda x: np.clip(x, 0, 1)


def smooth(a, b, x):
    t = clip((np.asarray(x, float) - a) / (b - a)); return t * t * (3 - 2 * t)


def mix(a, b, k): return a * (1 - np.asarray(k)[..., None]) + b * np.asarray(k)[..., None]


def noise(h, w, sy, sx, seed):
    """Darbe yönü sy/sx oranıyla verilen yumuşak gürültü, yaklaşık -1..1."""
    g = np.random.default_rng(seed).normal(size=(max(3, int(h / sy) + 2), max(3, int(w / sx) + 2))).astype(np.float32) * .55
    return np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC))


def cells(X, Y, n, seed, box, aspect=1.):
    """Voronoi: hücre no, sınıra uzaklık, hücre içi yer."""
    r = np.random.default_rng(seed); c = np.stack([r.uniform(box[0], box[2], n), r.uniform(box[1], box[3], n)], 1)
    a = np.full(X.shape, 9e9); b = a.copy(); ia = np.zeros(X.shape, int)
    for i, (x, y) in enumerate(c):
        d = np.hypot((X - x) * aspect, Y - y); closer = d < a; b = np.where(closer, a, np.minimum(b, d)); ia[closer] = i; a = np.where(closer, d, a)
    return ia, b - a, X - c[ia, 0], Y - c[ia, 1], r


class Atlas:
    def __init__(s, size):
        s.size = size; s.col = np.full((size, size, 3), .4); s.h = np.zeros((size, size)); s.a = np.ones((size, size))

    def put(s, rect, col, h=None, a=None):
        x, y, w, hh = rect; q = (slice(y, y + hh), slice(x, x + w)); s.col[q] = col
        if h is not None: s.h[q] = h
        if a is not None: s.a[q] = a

    def save(s, name, bump=3.0, quality=88):
        im = Image.fromarray((clip(np.dstack([s.col, s.a])) * 255 + .5).astype(np.uint8), 'RGBA'); p = os.path.join(OUT, name + '.webp'); im.save(p, quality=quality, method=METHOD, exact=True)
        h = np.asarray(Image.fromarray(s.h.astype(np.float32)).resize((s.size // 2,) * 2, Image.BOX)); gy, gx = np.gradient(h); n = np.dstack([-gx * bump, gy * bump, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        q = os.path.join(OUT, name + '-n.webp'); Image.fromarray(((n * .5 + .5) * 255 + .5).astype(np.uint8)).save(q, quality=86, method=METHOD)
        im.convert('RGB').save(os.path.join(WORK, name + '.png')); print(name, os.path.getsize(p) // 1024, 'KB +', os.path.getsize(q) // 1024, 'KB')


def raster(d, rect, size):
    """Adaya ait köşe verisini (konum, normal, karartma) piksele yayar."""
    x0, y0, w, h = rect; V = np.hstack([d['P'], d['N'], d['ao'][:, None]]); UV = d['UV'] * size - [x0, y0]; out = np.zeros((h, w, 7)); has = np.zeros((h, w), bool)
    for t in d['T']:
        a, b, c = UV[t]; lo = np.maximum(np.floor(np.min((a, b, c), 0) - 1), 0).astype(int); hi = np.minimum(np.ceil(np.max((a, b, c), 0) + 1), [w, h]).astype(int); den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9 or (hi <= lo).any(): continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5); u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; v = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den
        m = (u > -.01) & (v > -.01) & (u + v < 1.01)
        if m.any(): yy, xx = Y[m].astype(int), X[m].astype(int); out[yy, xx] = np.stack([u[m], v[m], 1 - u[m] - v[m]], 1) @ V[t]; has[yy, xx] = True
    for _ in range(10):
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
            q = np.roll(has, sh, ax); e = ~has & q; out[e] = np.roll(out, sh, ax)[e]; has |= q
    return out


def stone(w, h, seed, root, body, tip, violet, ochre, edge, facets=7, cracks=1., worn=1.):
    """Tek taş plaka: u -1..1 enine, v 0..1 dipten uca. Kırık yüzler, çatlak, aşınmış açık kenar."""
    v, u = np.mgrid[0:h, 0:w].astype(float); u = (u + .5) / w * 2 - 1; v = (v + .5) / h; r = np.random.default_rng(seed)
    W = noise(h, w, 40, 26, seed + 1); fine = noise(h, w, 22, 4, seed + 2); dab = noise(h, w, 9, 7, seed + 3)
    id_, gap, dx, dy, q = cells(u + .10 * W, v + .05 * fine, facets, seed, (-1, 0, 1, 1), .62)
    slope = q.normal(size=(facets, 2)) * [.55, .5]; ht = (dx * slope[id_, 0] + dy * slope[id_, 1]) * .55 + .5 * (1 - u * u) * .25; tone = q.uniform(-1, 1, facets)[id_]; hue = q.uniform(-1, 1, facets)[id_]
    c = mix(mix(np.tile(root, (h, w, 1)), body, smooth(.02, .42, v + .06 * W)), tip, smooth(.45, 1.02, v + .10 * W) * .8)
    c = c * (1 + .20 * tone + .04 * W)[..., None]; c = mix(c, violet * (.8 + .5 * v)[..., None], smooth(.1, .8, hue + .1 * W) * .6); c = mix(c, ochre, smooth(.3, .9, -hue + .1 * W) * .34 * smooth(.1, .5, v))
    c *= (1 + .04 * fine + .02 * dab)[..., None]; c = mix(c, c * 1.16 + .02, smooth(.5, 1.3, noise(h, w, 34, 10, seed + 5)) * .7)
    line = smooth(.035, .008, gap + .02 * dab) * smooth(-.35, .4, W + .3) * cracks; c = mix(c, root * .8, line * .34); ht -= line * .10; lit = smooth(.09, .03, gap) * (1 - line) * smooth(-.1, .7, noise(h, w, 30, 30, seed + 6)); c = mix(c, edge, lit * .30)
    e = np.minimum(1 - np.abs(u), (1 - v) * 1.5) + .025 * dab + .03 * W; rim = smooth(.115, .03, e) * smooth(-.65, .25, noise(h, w, 26, 26, seed + 7) + .45 * v) * smooth(.05, .25, v)
    c = mix(c, edge, rim * .78 * worn); ht -= smooth(.10, 0, e) * .14; c = mix(c, root * .8, smooth(.17, .11, e) * smooth(.10, .13, e) * .22)
    chip = smooth(1.25, 1.6, noise(h, w, 9, 9, seed + 8)) * smooth(.2, .5, v); c = mix(c, edge * 1.05, chip * .6)
    return clip(c), ht


def together(*jobs):
    """Adalar birbirinden bağımsız: aynı anda boyanır."""
    with ThreadPoolExecutor(6) as pool:
        for f in [pool.submit(j) for j in jobs]: f.result()


def boynuz(A, rect, root, body, tip, ochre, edge, rings):
    """v kökten uca; her boğumun ağzı aşınıp açılır, bir sonrakinin altı koyudur."""
    x, y, w, h = rect; v, u = np.mgrid[0:h, 0:w].astype(float); u, v = u / w, v / h; wob = .10 * np.sin(u * 2 * np.pi * 3 + 1.2 * np.sin(v * 40)) + .05 * noise(h, w, 30, 14, 60); seg = v * rings + wob * .8; k = np.floor(seg); f = seg - k; tone = np.random.default_rng(6).uniform(-1, 1, rings + 9)[k.astype(int)]
    fib = noise(h, w, 60, 5, 61); W = noise(h, w, 24, 30, 62); c = mix(np.tile(body, (h, w, 1)), tip, smooth(.45, 1, v) * .8) * (1 + .11 * tone + .07 * fib)[..., None]; c = mix(c, ochre, smooth(.3, 1.2, W) * .4)
    c = mix(c, root * .85, smooth(.24, .02, f) * .72); c = mix(c, edge, smooth(.74, .94, f) * smooth(1.0, .97, f) * smooth(-.6, .4, W) * .62); _, gap, *_ = cells(u * 6 + .2 * W, seg * .6, 110, 63, (0, 0, 6, 15), .8); c = mix(c, root, smooth(.05, .012, gap) * .5)
    A.put(rect, clip(c), .35 * f - .1 * smooth(.05, .01, gap) + .05 * fib)


def kemik(A, rect, root, body, far, edge):
    x, y, w, h = rect; v = np.mgrid[0:h, 0:w][0] / h; fib = noise(h, w, 90, 5, 70); W = noise(h, w, 50, 30, 71); c = mix(np.tile(body, (h, w, 1)), far, smooth(.2, 1, v) * .55) * (1 + .13 * fib + .06 * W)[..., None]
    c = mix(c, edge, smooth(.7, 1.5, fib + .4 * W) * .45); A.put(rect, clip(mix(c, root, smooth(.6, 1.4, -fib) * .5)), .12 * fib)


def kor(A, rect, root):
    """Plakaların altındaki taş: ağ gibi çatlak; parlaklığı gölgeleyici köşedeki kor payıyla çarpar."""
    x, y, w, h = rect; v, u = np.mgrid[0:h, 0:w].astype(float); u, v = u / w, v / h; W = noise(h, w, 40, 40, 80); _, gap, *_ = cells(u * 8 + .3 * W, v * 8 + .3 * noise(h, w, 40, 40, 81), 90, 82, (0, 0, 8, 8))
    g = smooth(.55, .0, gap); A.put(rect, clip(mix(np.tile(root * .9, (h, w, 1)), rgb('#8a5638'), g * .7) * (1 + .1 * W)[..., None]), -.3 * g)


def goz(A, rect):
    x, y, w, h = rect; v, u = np.mgrid[0:h, 0:w].astype(float); u, v = u / w - .5, v / h - .5; c = mix(np.tile(rgb('#ffd98a'), (h, w, 1)), rgb('#d9781f'), smooth(.12, .36, np.hypot(u * 1.5, v)))
    A.put(rect, mix(c, rgb('#3a1c18'), smooth(.035, .02, np.abs(u)) * smooth(.3, .2, np.abs(v))))


def pence(A, rect):
    w, h = rect[2:]; c, t = stone(w, h, 502, *map(rgb, ('#5a4743', '#a58a78', '#d9bfa2', '#8a7476', '#b08a62', '#f0d6b2')), 6, .5, .6); A.put(rect, mix(c, rgb('#6d544c'), smooth(.86, 1, np.mgrid[0:h, 0:w][0] / h) * .6), t)


def tutam(A, rect, seed, tips, cream='#f3f1f8', body='#d2cde0', root='#a19bc0', warm='#ead9d4'):
    """Fırça darbesi gibi tek tutam: dipte birleşik, uçta ayrı ayrı sivrilen birkaç kalın tel."""
    w, h = rect[2:]; v, u = np.mgrid[0:h, 0:w].astype(float); u = (u + .5) / w * 2 - 1; v = (v + .5) / h; r = np.random.default_rng(seed); W = noise(h, w, h / 5, w / 4, seed + 1); fine = noise(h, w, h / 5, 4, seed + 2); streak = noise(h, w, h / 2.5, 9, seed + 3)
    at = np.linspace(-.60, .60, tips) + r.uniform(-.09, .09, tips); end = r.uniform(.70, .97, tips); end[r.integers(tips)] = .99; best = np.full((h, w), -9.); second = best.copy(); s = np.zeros((h, w)); tone = s.copy(); hue = s.copy()
    for k in range(tips):
        wide = (.30 + .75 / tips) * (1 - np.clip(v / end[k], 0, 1) ** 2.1) - .02 * (v > end[k]); mid = at[k] * (1 - .25 * v) + r.uniform(-.22, .22) * v ** 2 + .035 * np.sin(v * 7 + k * 2); m = wide - np.abs(u - mid) + .01 * fine; near = m > best
        second = np.where(near, best, np.maximum(second, m)); best = np.where(near, m, best); s = np.where(near, (u - mid) / np.maximum(wide, .02), s); tone = np.where(near, r.uniform(-1, 1), tone); hue = np.where(near, r.uniform(0, 1), hue)
    c = mix(mix(np.tile(rgb(root), (h, w, 1)), rgb(body), smooth(.0, .38, v + .08 * W)), rgb(cream), smooth(.35, .95, v + .14 * W + .10 * streak) * .85); c = mix(c, rgb(warm), smooth(.45, .95, hue) * .45 * smooth(.1, .5, v)); c = mix(c, rgb('#aeb2d6'), smooth(.35, .0, hue) * .42)
    c *= (1 + .07 * tone + .055 * streak + .035 * fine - .10 * np.clip(s, -1, 1))[..., None]; c = mix(c, rgb(root) * .92, smooth(.10, .015, best - second) * smooth(.12, .4, v) * .50); c = mix(c, rgb(root), smooth(.80, 1.4, -streak) * .30)
    c = mix(c, rgb('#fffaf4'), smooth(.13, .04, best) * (s < 0) * smooth(.2, .6, v) * .5); A.put(rect, clip(c), .22 * (1 - np.clip(s, -1, 1) ** 2) + .05 * streak, smooth(-.012, .012, best + .4 * smooth(.12, 0, v)))


ICE_TONES = '#7393c6', '#9dc0e0', '#d3ebf5', '#a5a6d8', '#8ed8da', '#fbffff'


def geyik():
    from geyik_atlas import SIZE, FUR, MANE, ICE, HEAD, ANTLER, HOOF, EAR, EYE, SKIN, SEAL, CRACK
    A = Atlas(SIZE); ice = [rgb(c) for c in ICE_TONES]
    short = dict(root='#bbb4d2')   # kısa kürkte dip açık kalır: koyu dip tutamı pula çevirir
    together(lambda: soylu(A, HEAD, SIZE), lambda: tac(A, ANTLER), lambda: post(A, SKIN), lambda: kulak(A, EAR), lambda: tirnak(A, HOOF), lambda: kirik(A, CRACK), lambda: muhur(A, SEAL, '#8fd9cf', '#d9f3ee', '#e6a9cf', '#ffffff'), lambda: A.put(EYE, np.tile(rgb('#f6fbff'), (64, 64, 1))),
             *[lambda r=r, i=i: tutam(A, r, 700 + i * 11, 2 + i % 3, **short) for i, r in enumerate(FUR)], *[lambda r=r, i=i: tutam(A, r, 900 + i * 11, 3 + i % 3) for i, r in enumerate(MANE)], *[lambda r=r, i=i: A.put(r, *stone(r[2], r[3], 1000 + i * 17, *ice, 8 + i, .5, 1.25)) for i, r in enumerate(ICE)])
    A.save('frost-stag')


def post(A, rect):
    """Tutamların altından görünen kısa kürk."""
    w, h = rect[2:]; f, W = noise(h, w, 60, 8, 720), noise(h, w, 50, 40, 721); A.put(rect, clip(mix(np.tile(rgb('#aaa4c4'), (h, w, 1)), rgb('#cbc4d8'), smooth(-.6, .9, f + .5 * W))), .1 * f)


def kulak(A, rect):
    w, h = rect[2:]; v, u = np.mgrid[0:h, 0:w].astype(float); u, v = np.abs(u / w * 2 - 1), v / h; f = noise(h, w, 40, 6, 730); c = mix(np.tile(rgb('#a9636f'), (h, w, 1)), rgb('#d99a9b'), smooth(-.5, .8, f + v)); c = mix(c, rgb('#d8ccd2'), smooth(.45, .80, u + .10 * f)); A.put(rect, clip(mix(c, rgb('#8c82a2'), smooth(.82, 1, v + .05 * f) * .7)), .1 * f)


def tirnak(A, rect):
    w, h = rect[2:]; v = np.mgrid[0:h, 0:w][0] / h; f, W, d = noise(h, w, 70, 6, 740), noise(h, w, 20, 40, 741), noise(h, w, 5, 5, 742); c = mix(np.tile(rgb('#6c6a8c'), (h, w, 1)), rgb('#34344f'), smooth(.05, .8, v + .1 * W)) * (1 + .12 * f)[..., None]
    A.put(rect, clip(mix(mix(c, rgb('#8fa4d0'), smooth(.5, 1.3, f + W * .5) * .4), rgb('#dcecff'), smooth(1.15, 1.5, d) * .6)), .1 * f)


def tac(A, rect):
    """Boynuz: kökte gri kemik, yukarı doğru yüzeylenen buz; kırık sırtlar ak, aralar nane ve gül."""
    x, y, w, h = rect; v, u = np.mgrid[0:h, 0:w].astype(float); u, v = u / w, v / h; W = noise(h, w, 60, 50, 750); f = noise(h, w, 90, 5, 751); f2 = noise(h, w, 30, 4, 752); id_, gap, dx, dy, r = cells(u * 4 + .15 * W, v * 9 + .25 * f2, 60, 753, (0, 0, 4, 9), 2.0); tone, hue = r.uniform(-1, 1, 60)[id_], r.uniform(0, 1, 60)[id_]
    c = mix(mix(np.tile(rgb('#918ba8'), (h, w, 1)), rgb('#a3b5da'), smooth(.06, .36, v + .06 * W)), rgb('#d9f1f6'), smooth(.32, .85, v + .08 * W)); c = mix(c, rgb('#79d3c0'), smooth(.62, .95, hue) * smooth(.15, .5, v) * .55); c = mix(c, rgb('#d99bc6'), smooth(.32, .08, hue) * smooth(.12, .4, v) * .45)
    c *= (1 + .15 * tone + .09 * f * smooth(.7, .2, v) + .04 * f2)[..., None]; k = smooth(.10, .02, gap); c = mix(c, rgb('#514c68'), k * smooth(.5, .1, v) * .55); c = mix(c, rgb('#f6fdff'), smooth(.16, .05, gap) * smooth(.15, .5, v) * smooth(-.6, .5, W + tone * .4) * .75)
    c = mix(c, rgb('#e8c77e'), smooth(.055, .015, v + .012 * f2) * .6); A.put(rect, clip(c), .35 * (dx * np.sin(id_ * 2.3) * .5 + dy * np.cos(id_ * 1.7) * .5) - .1 * k + .08 * f * smooth(.6, .2, v))


def soylu(A, rect, size):
    """Yüz: kısa kürk burundan geriye akar; göz çevresi koyu, burun kömür, alında altın yarık."""
    from geyik_atlas import local
    d = np.load(os.path.join(WORK, 'geyik.npz')); m = raster(d, rect, size); p, n, ao = local(m[..., :3]), m[..., 3:6], m[..., 6]; h, w = ao.shape; X, Y, Z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    f, W, f2 = noise(h, w, 46, 6, 760), noise(h, w, 60, 50, 761), noise(h, w, 18, 4, 762); c = mix(np.tile(rgb('#aaa2bf'), (h, w, 1)), rgb('#e9e2ec'), smooth(-.25, .95, n[..., 1] + .25 * W + .12 * f)); c = mix(c, rgb('#d8bdb6'), smooth(.0, .9, W - .3 * n[..., 1]) * .35); c = mix(c, rgb('#9088ac'), smooth(-.15, -.9, n[..., 1] + .1 * f) * .65)
    c *= (1 + .07 * f + .045 * f2)[..., None]; c = mix(c, rgb('#a79ab4'), smooth(.8, 1.5, -f) * .4); near = lambda a, r: np.sqrt((((np.stack([X, Y, Z], -1) - a) / r) ** 2).sum(-1))
    c = mix(c, rgb('#5e5673'), smooth(1.45, .92, near((.34, .175, -.82), (.15, .095, .225)) + .05 * f2) * .5); c = mix(c, rgb('#f7f0ec'), smooth(.8, .0, np.abs(near((.32, .38, -.66), (.30, .09, .34)) - .4)) * .35)
    c = mix(c, rgb('#8c6f7c'), smooth(-1.55, -1.82, Z + .04 * f2) * .45); nose = smooth(-1.80, -1.87, Z + .02 * f2) * smooth(-.17, -.13, Y); c = mix(c, rgb('#37313f'), nose * .95); c = mix(c, rgb('#8f8fa8'), nose * smooth(.55, .9, n[..., 1]) * .5)
    mouth = smooth(.034, .010, np.abs(Y + .205 - .05 * np.sin(Z * 3))) * smooth(-.55, -.75, Z); c = mix(c, rgb('#4b4056'), mouth * .85)
    zig = .055 * np.sign(np.sin(Z * 17)) * np.abs(np.sin(Z * 17)) ** .6 + .03 * np.sin(Z * 41); vein = np.minimum(np.abs(p[..., 0] - zig), np.abs(np.abs(p[..., 0] - .10) - .10 - .35 * np.abs(Z + .45))); gold = smooth(.050, .018, vein + .008 * f2) * smooth(-1.05, -.85, Z) * smooth(.05, -.15, Z) * smooth(.28, .36, Y); c = mix(c, rgb('#f0b844'), gold * .9); c = mix(c, rgb('#fff3c4'), smooth(.02, .006, vein) * gold * .8)
    c = mix(c, rgb('#5d5573'), smooth(.75, .30, ao) * .6); A.put(rect, clip(c), .06 * f + .03 * f2 - .12 * mouth)


def kirik(A, rect):
    """Kırılan buz: iri düzensiz levhalar, ortadan yayılan ışıklı yarıklar, üstüne elle çekilmiş kırağı halkası."""
    w, h = rect[2:]; Y, X = (np.mgrid[0:h, 0:w] + .5) / h * 2 - 1; W, d, f = noise(h, w, 40, 40, 770), noise(h, w, 12, 12, 771), noise(h, w, 30, 5, 772); r, a = np.hypot(X, Y), np.arctan2(Y, X)
    U, V = np.log(r * 5 + .35) * 2.1 + .06 * W, a * 2.2; n = 120; rr = np.random.default_rng(773); c0 = np.stack([rr.uniform(-2.2, 3.7, n), rr.uniform(-np.pi * 2.2, np.pi * 2.2, n)], 1); b1 = np.full(X.shape, 9e9); b2 = b1.copy(); i1 = np.zeros(X.shape, int)
    for i, (x, y) in enumerate(c0):   # logaritmik kutupta hücre: ortada küçük, kenarda büyük levha
        dv = np.abs(V - y); e = np.hypot(U - x, np.minimum(dv, 2 * np.pi * 2.2 - dv) * 1.15); near = e < b1; b2 = np.where(near, b1, np.minimum(b2, e)); i1[near] = i; b1 = np.where(near, e, b1)
    gap = (b2 - b1) * r; tone, hue = rr.uniform(-1, 1, n)[i1], rr.uniform(0, 1, n)[i1]; lean = np.cos(a - rr.uniform(-np.pi, np.pi, n)[i1]) * b1
    c = mix(np.tile(rgb('#5b7cb4'), (h, w, 1)), rgb('#a9cbe8'), smooth(-.8, 1, tone + .3 * W)); c = mix(c, rgb('#7f86c4'), smooth(.7, 1, hue) * .6); c = mix(c, rgb('#e2f2fa'), smooth(.1, .9, lean + .25 * f) * .55) * (1 + .05 * d + .05 * f)[..., None]
    line = smooth(.030, .006, gap + .006 * d); c = mix(c, rgb('#eafcff'), smooth(.075, .03, gap) * (1 - line) * .5); c = mix(c, mix(np.tile(rgb('#263a6c'), (h, w, 1)), rgb('#b9fbff'), smooth(.75, .15, r)), line * .92)
    for q, k in ((.60, 7), (.665, 0)):   # kırağıyla çekilmiş mühür çizgisi: titrek, yer yer kopuk
        z = np.abs(r - q - .012 * np.sin(a * 5 + q * 9) - .006 * W) if not k else np.abs(r - q + .035 * np.abs(np.sin(a * k)) ** 2 - .01 * W); c = mix(c, rgb('#f3fbff'), smooth(.012, .004, z + .003 * d) * smooth(-.9, .1, W + .7 * np.sin(a * 3 + 1)) * .8)
    outer = np.bincount(i1.ravel(), r.ravel(), n) / np.maximum(np.bincount(i1.ravel(), minlength=n), 1)
    keep = smooth(.93, .90, outer[i1] + .05 * tone) * smooth(.004, .014, gap + .02 * (r < .6)); A.put(rect, clip(c), None, keep * smooth(1.0, .97, r))


BARK = '#44343a', '#7d674f', '#b49a70', '#665059', '#988148', '#e0cb9c'   # dip, gövde, ışık, mor, okra, kenar


def kabuk(A, rect, seed, tones=BARK, moss=.5):
    """Kök kabuğu: v kök boyunca. Uzun lif demetleri birbirine sokulur, aralarında ince koyu yarıklar akar."""
    w, h = rect[2:]; root, body, light, violet, ochre, edge = map(rgb, tones); v, u = np.mgrid[0:h, 0:w].astype(float); r = np.random.default_rng(seed); W = noise(h, w, 190, 70, seed + 1); long = noise(h, w, 260, 9, seed + 2); fine = noise(h, w, 90, 3.5, seed + 3); dab = noise(h, w, 34, 12, seed + 4); blot = noise(h, w, 120, 60, seed + 5)
    U = u / w * 5 + .55 * noise(h, w, 330, 200, seed + 6) + .16 * W; k = np.floor(U).astype(int); f = U - k; tone = noise(h, 24, 150, 1, seed + 7)[v.astype(int), k % 24]; hue = noise(h, 24, 260, 1, seed + 8)[v.astype(int), k % 24]; round_ = np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1))
    c = mix(np.tile(body, (h, w, 1)), light, smooth(-.3, 1.1, tone + .5 * long + .5 * (round_ - .7)) * .85); c = mix(c, violet, smooth(.1, .9, hue + .3 * blot) * .62); c = mix(c, ochre, smooth(.2, 1.0, -hue + .3 * blot) * .42)
    c *= (1 + .09 * long + .05 * fine + .05 * dab)[..., None]; gap = np.minimum(f, 1 - f) + .02 * fine + .03 * dab; open_ = smooth(-.7, .5, blot + .4 * tone); line = smooth(.085, .02, gap) * (.35 + .65 * open_); c = mix(c, root * .85, line * .82); c = mix(c, edge, smooth(.20, .11, gap) * (1 - line) * (f > .5) * smooth(-.4, .8, W + long * .4) * .55)
    crack = smooth(1.05, 1.4, -long + .3 * dab); c = mix(c, root, crack * .6); c = mix(c, edge, smooth(1.0, 1.7, long + .4 * dab) * .35); c = mix(c, mix(np.tile(rgb('#6f7434'), (h, w, 1)), rgb('#a3a24c'), smooth(-.5, .9, dab + fine * .4)), smooth(.75, 1.15, blot + .35 * dab + .2 * long) * moss)
    A.put(rect, clip(c), .32 * round_ + .07 * long + .03 * fine - .22 * line - .12 * crack)


def kok():
    from kok_atlas import SIZE, BARK as STRIPS, FACE, PLANK, VINE, SHEET, CORE, BOOKS, SPINES, PAPER, COVER, GLOW, SEAL, LEAF
    A = Atlas(SIZE); pale = '#54423c', '#8f785a', '#bda67a', '#746068', '#a68c54', '#e8d5a8'
    together(*[lambda r=r, i=i: kabuk(A, r, 1100 + i * 13) for i, r in enumerate(STRIPS)], *[lambda r=r, i=i: kabuk(A, r, 1200 + i * 13, pale, .25) for i, r in enumerate(SHEET)], lambda: kabuk(A, CORE, 1300, ('#1f1620', '#3a2829', '#4a3530', '#2c2030', '#4a3528', '#5a4034'), 0), lambda: ahsap(A, PLANK), lambda: ana_yuz(A, FACE, SIZE), lambda: sirtlar(A, BOOKS, SPINES),
             lambda: kagit(A, PAPER), lambda: kapak(A, COVER), lambda: isik(A, GLOW), lambda: muhur(A, SEAL), *[lambda r=r, i=i: yaprak(A, r, i) for i, r in enumerate(LEAF)], *[lambda r=r, i=i: sarmasik(A, r, i) for i, r in enumerate(VINE)])
    A.save('root-mother')


def ahsap(A, rect):
    w, h = rect[2:]; g = noise(h, w, 5, 90, 1400); W = noise(h, w, 30, 60, 1401); c = mix(np.tile(rgb('#8d6240'), (h, w, 1)), rgb('#c4945c'), smooth(-.6, .9, g + .4 * W)); A.put(rect, clip(mix(c, rgb('#553830'), smooth(.7, 1.4, -g) * .6)), .1 * g)


def kagit(A, rect):
    w, h = rect[2:]; g = noise(h, w, 2.2, 60, 1410); W = noise(h, w, 40, 30, 1411); A.put(rect, clip(mix(np.tile(rgb('#e3c996'), (h, w, 1)), rgb('#f6e6c2'), smooth(-.7, .7, W)) * (1 + .10 * g)[..., None]), .06 * g)


def kapak(A, rect):
    w, h = rect[2:]; g = noise(h, w, 8, 8, 1420); W = noise(h, w, 30, 30, 1421); c = np.tile(rgb('#a58468'), (h, w, 1)) * (1 + .10 * g + .12 * W)[..., None]; v, u = np.mgrid[0:h, 0:w] / h; e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); A.put(rect, clip(mix(c, rgb('#d9a860'), smooth(.02, .0, np.abs(e - .10)) * .7)))


def isik(A, rect):
    """Göğüs yarığı: ortası ak-sarı, kenarı turuncu."""
    w, h = rect[2:]; u = np.abs(np.mgrid[0:h, 0:w][1] / w * 2 - 1) + .10 * noise(h, w, 20, 14, 1430); A.put(rect, clip(mix(np.tile(rgb('#fff0b8'), (h, w, 1)), rgb('#e98a2c'), smooth(.15, .95, u))))


def sirtlar(A, rect, grid):
    """Kitap sırtları: solmuş deri, kabartma bantlar, yaldız etiket."""
    x, y, w, h = rect; cw, ch = w // grid[0], h // grid[1]; r = np.random.default_rng(1440); hues = [rgb(c) for c in ('#7d4638', '#5e363a', '#56604c', '#4a5766', '#86683f', '#5d4a3d', '#9a7a4a', '#6a5b62')]
    for i in range(grid[0]):
        for j in range(grid[1]):
            v, u = np.mgrid[0:ch, 0:cw].astype(float); u, v = u / cw * 2 - 1, v / ch; k = i * 7 + j * 13; g = noise(ch, cw, 14, 5, 1450 + k); W = noise(ch, cw, 40, 30, 1550 + k); base = hues[(i * 3 + j * 5) % 8] * r.uniform(.85, 1.15); c = np.tile(base, (ch, cw, 1)) * (1.12 - .42 * u ** 2 + .08 * g + .08 * W)[..., None]; ht = .3 * np.sqrt(1 - .9 * u * u)
            for b in np.linspace(.12, .88, r.integers(3, 6)): d = np.abs(v - b); c = mix(c, rgb('#d8a756'), smooth(.012, .004, np.abs(d - .022)) * .75 * smooth(-1.2, .2, g)); c = mix(c, base * 1.45, smooth(.016, .006, d) * .5); ht += .12 * smooth(.022, .008, d)
            if r.random() < .55: b = r.uniform(.22, .4); m = smooth(.075, .068, np.abs(v - b)) * (np.abs(u) < .72); c = mix(c, rgb('#dcb878'), m * .8); c = mix(c, rgb('#5c3b2a'), m * smooth(.012, .005, np.abs(np.abs(v - b) - .025)) * (np.abs(u) < .5) * .8)
            c = mix(c, rgb('#d9b58c'), smooth(.965, .995, np.maximum(np.abs(u) * .985, np.abs(v * 2 - 1)) + .02 * g) * .5); A.put((x + i * cw, y + j * ch, cw, ch), clip(c), ht)


def tek_yaprak(X, Y, cx, cy, ang, size, seed):
    """Sarmaşık yaprağı: kalp dipli, sivri uçlu, damarlı. Döner: örtü payı, yerel u, v."""
    dx, dy = X - cx, Y - cy; v = (dx * np.cos(ang) + dy * np.sin(ang)) / size; u = (-dx * np.sin(ang) + dy * np.cos(ang)) / size; t = np.clip(v, 0, 1); half = .50 * np.sin(np.pi * t ** .62) * (1 - .30 * t) + .035 * np.abs(np.sin(t * 13 + seed)); return np.where((v > -.02) & (v < 1), half - np.abs(u), -1.), u, v


LEAVES = '#5f7030', '#8f9c3e', '#c3bd58', '#4a5a34', '#b98a3a'


def dok_yaprak(c, a, H, X, Y, cx, cy, ang, size, seed):
    m, u, v = tek_yaprak(X, Y, cx, cy, ang, size, seed); r = np.random.default_rng(seed); dark, mid, light = rgb(LEAVES[3 if r.random() < .4 else 0]), rgb(LEAVES[1]), rgb(LEAVES[4 if r.random() < .22 else 2]); k = smooth(-.02, .02, m)
    vein = np.minimum(np.abs(u), np.abs(((v - np.abs(u) * .9) * 5) % 1 - .5) / 5 + .05); q = mix(np.tile(mid * r.uniform(.8, 1.15), (*u.shape, 1)), light, smooth(-.15, .30, u + .25 * v - .1) * .75); q = mix(q, dark, smooth(.1, -.3, u + .1) * .6 + .3 * smooth(.35, 0, v)); q = mix(q, light * 1.1, smooth(.022, .006, vein) * .5); q = mix(q, dark * .8, smooth(.05, .01, m) * .45)
    return mix(c, q, k), np.maximum(a, k), np.where(k > .5, .3 * (1 - np.abs(u)), H)


def dal_boya(A, rect, stem, leaves):
    """Saydam zeminde sap ve yapraklar; boş yer yaprak tonunda kalır ki kenarı kararmasın."""
    w, h = rect[2:]; Y, X = np.mgrid[0:h, 0:w].astype(float); X, Y = (X + .5) / w, (Y + .5) / w; c = np.tile(rgb('#7d8a3a'), (h, w, 1)); H = np.zeros((h, w)); d = np.min([np.hypot(X - x, Y - y) - t for x, y, t in stem], 0); a = smooth(.004, -.004, d); c = mix(c, rgb('#7a5638'), a)
    for i, (x, y, g, z) in enumerate(leaves): c, a, H = dok_yaprak(c, a, H, X, Y, x, y, g, z, int(x * 977 + y * 311) + i)
    A.put(rect, clip(c), H, a)


def yaprak(A, rect, i):
    r = np.random.default_rng(1600 + i); t = np.linspace(0, 1, 60); bend = r.uniform(-.18, .18); at = lambda q: (.5 + bend * np.sin(q * 3), .02 + .62 * q); n = 7 + i
    dal_boya(A, rect, [(*at(q), .012 * (1 - .6 * q)) for q in t], [(*at(q), np.pi / 2 + (1 if k % 2 else -1) * r.uniform(.55, 1.25) * (1 - .8 * (k == n - 1)), r.uniform(.24, .36)) for k, q in enumerate(np.linspace(.12, 1, n))])


def sarmasik(A, rect, i):
    r = np.random.default_rng(1700 + i); t = np.linspace(0, 1, 160); L = rect[3] / rect[2]; at = lambda q: (.5 + .10 * np.sin(q * 9 + i), .02 + (L - .32) * q); n = 15
    dal_boya(A, rect, [(*at(q), .022 * (1 - .5 * q)) for q in t], [(*at(q), np.pi / 2 + (1 if k % 2 else -1) * r.uniform(.5, 1.2) * (k < n - 1), r.uniform(.26, .40) * (1 - .25 * q)) for k, q in enumerate(np.linspace(.03, 1, n))])


def ana_yuz(A, rect, size):
    """Oyma yüz: damarı yukarıdan aşağı akan açık ağaç; göz kapağı ve dudak sıcak, birleşim yerleri ince yarık."""
    d = np.load(os.path.join(WORK, 'kok.npz')); m = raster(d, rect, size); from kok_atlas import FACE_AT, FACE_PITCH; p, n, ao = m[..., :3] - FACE_AT, m[..., 3:6], m[..., 6]; c0, s0 = np.cos(FACE_PITCH), np.sin(FACE_PITCH); X = np.abs(p[..., 0]); Y, Z = p[..., 1] * c0 + p[..., 2] * s0, -p[..., 1] * s0 + p[..., 2] * c0; h, w = ao.shape
    f, W, f2, dab = noise(h, w, 120, 6, 1800), noise(h, w, 80, 60, 1801), noise(h, w, 50, 3.5, 1802), noise(h, w, 16, 10, 1803); front = smooth(.05, -.35, Z)
    c = mix(np.tile(rgb('#a98a63'), (h, w, 1)), rgb('#dcc294'), smooth(-.35, .65, n[..., 1] * .7 - n[..., 2] * .45 + .22 * W - .15)); c = mix(c, rgb('#8d7467'), smooth(-.05, -.8, n[..., 1] + .1 * f) * .7); c = mix(c, rgb('#b98f5e'), smooth(.0, 1.1, W) * .3); c *= (1 + .065 * f + .035 * f2 + .02 * dab)[..., None]
    blob = lambda x, y, rx, ry: np.exp(-(((X - x) / rx) ** 2 + ((Y - y) / ry) ** 2)); c = mix(c, rgb('#c98a62'), blob(.34, -.20, .16, .12) * front * .38); c = mix(c, rgb('#8a5f4c'), blob(.245, .085, .20, .085) * front * .50); c = mix(c, rgb('#d3b283'), blob(.245, .035, .12, .045) * front * .55)
    lash = -.015 - .055 * np.cos((X - .245) / .15 * 1.4); eye = smooth(.024, .009, np.abs(Y - lash) - .010 * smooth(.2, .38, X)) * smooth(.19, .155, np.abs(X - .255)) * front; c = mix(c, rgb('#3c2622'), eye * .92); fold = smooth(.016, .006, np.abs(Y - .125 + .9 * (X - .25) ** 2)) * smooth(.17, .12, np.abs(X - .25)) * front; c = mix(c, rgb('#6e4a3d'), fold * .6)
    brow = smooth(.028, .010, np.abs(Y - .275 + 1.1 * (X - .22) ** 2)) * smooth(.24, .17, np.abs(X - .27)) * front; c = mix(c, rgb('#7b563f'), brow * smooth(-.9, .4, f) * .6)
    lip = np.maximum(blob(.05, -.455, .13, .028), blob(.03, -.525, .115, .038)) * front; c = mix(c, rgb('#a8654f'), smooth(.25, .75, lip) * .72); c = mix(c, rgb('#4a2b27'), smooth(.017, .006, np.abs(Y + .482 - .05 * X)) * smooth(.18, .14, X) * front * .9)
    split = np.minimum(np.abs(X - .455 - .05 * np.sin(Y * 6)), np.abs(p[..., 0] - .015 * np.sin(Y * 21) + 9 * (Y < .36))); line = smooth(.013, .004, split + .004 * dab) * front * smooth(-.9, .2, f + W); c = mix(c, rgb('#5a3b30'), line * .75); c = mix(c, rgb('#f0dcae'), smooth(.030, .014, split) * (1 - line) * front * .3)
    side = smooth(-.30, .12, Z); c = mix(c, mix(np.tile(rgb('#6d4c3e'), (h, w, 1)), rgb('#9a7350'), smooth(-.5, .7, f)), side * .85); c = mix(c, rgb('#8f9147'), smooth(.55, 1.0, W + .3 * dab + .6 * (Y - .5)) * .5); c = mix(c, rgb('#5a3f3a'), smooth(.80, .35, ao) * .5)
    A.put(rect, clip(c), .05 * f + .02 * f2 - .12 * line - .05 * eye)


def ejder():
    from ejder_atlas import SIZE, ZAR, PLATES, SCUTES, CLAW, SPIKE, HORN, HEAD, CORE, BONE, SEAL, EYE, WEBS
    A = Atlas(SIZE); tones = root, body, tip, violet, ochre, edge = [rgb(c) for c in ('#3d3038', '#7d6a60', '#99836f', '#66566a', '#94704a', '#d8b184')]; pale = root * 1.1, rgb('#94806f'), rgb('#b39c86'), violet * 1.1, ochre * 1.08, edge * 1.04
    flat = [(r, 100 + i * 17, tones, 6 + i % 4) for i, r in enumerate(PLATES)] + [(r, 400 + i * 17, pale, 8) for i, r in enumerate(SCUTES)] + [(SPIKE, 501, tones, 7)]
    together(lambda: zar(A, ZAR, WEBS), lambda: bas(A, HEAD, SIZE, *tones), lambda: muhur(A, SEAL), lambda: goz(A, EYE), lambda: pence(A, CLAW), lambda: kor(A, CORE, root), lambda: kemik(A, BONE, root, body * 1.02, rgb('#5f4a56'), edge),
             lambda: boynuz(A, HORN, root, rgb('#806a5e'), rgb('#5a4753'), ochre, edge, 24), *[lambda r=r, s=s, c=c, n=n: A.put(r, *stone(r[2], r[3], s, *c, n)) for r, s, c, n in flat])
    A.save('last-guardian')


def zar(A, rect, webs):
    """Kanat zarı: parmaklar boyunca akan mor-kahve darbeler, damarlar, yırtık uçlar ve delikler."""
    x, y, w, h = rect; v, u = np.mgrid[0:h, 0:w].astype(float); v = v / h; web = u / w * webs; k = np.minimum(web.astype(int), webs - 1); t = web - k; bow = np.sin(np.pi * t)
    flow = noise(h, w, 260, 9, 20); broad = noise(h, w, 200, 60, 21); blot = noise(h, w, 70, 60, 22); fine = noise(h, w, 60, 4, 23)
    c = mix(np.tile(rgb('#6d4c62'), (h, w, 1)), rgb('#93655c'), smooth(-.5, .9, broad + .5 * blot)); c = mix(c, rgb('#563d5e'), smooth(.0, 1.1, -broad + .4 * flow) * .75); c = mix(c, rgb('#ad7a66'), smooth(.45, 1.2, flow + .35 * blot) * .5)
    c *= (1 + .08 * flow + .05 * fine)[..., None]; c = mix(c, rgb('#33263a'), smooth(.13, .0, np.minimum(t, 1 - t)) * .62); c = mix(c, rgb('#3a2a3e'), smooth(.35, 0, v) * .55)
    vein = np.zeros((h, w)); r = np.random.default_rng(24)
    for i in range(webs * 5):   # ince damarlar kemikten zara yelpaze gibi açılır
        a, b = i / 5 + r.uniform(0, .2), r.uniform(-.09, .09); q = slice(max(0, int((a - .13) / webs * w)), int((a + .13) / webs * w)); at = a + b * v[:, q] + .012 * np.sin(v[:, q] * 17 + i); vein[:, q] = np.maximum(vein[:, q], smooth(.010, .002, np.abs(web[:, q] - at)) * smooth(.05, .3, v[:, q]))
    c = mix(c, rgb('#a87a62'), vein * .34)
    # yırtık etek: parmaklar arasında içeri çekilir, uzun şeritler hâlinde sarkar
    strip = noise(h, w, 4000, 26, 25)[0]; strip2 = noise(h, w, 4000, 9, 26)[0]; edge = 1 - (.20 + .07 * np.sin(k[0] * 2.3)) * bow[0] ** .7 + .11 * strip * bow[0] ** .5 + .035 * strip2 - .01
    edge = edge[None] + .016 * noise(h, w, 9, 9, 27) + .03 * noise(h, w, 40, 14, 28); a = edge - v
    hole = np.full((h, w), 9.)
    for i in range(webs * 2):
        q = slice(i // 2 * w // webs, (i // 2 + 1) * w // webs); cx, cy = i // 2 + r.uniform(.25, .75), r.uniform(.52, .80); hole[:, q] = np.minimum(hole[:, q], np.hypot((web[:, q] - cx) / r.uniform(.03, .08), (v[:, q] - cy) / r.uniform(.02, .06)) + .5 * noise(h, q.stop - q.start, 16, 10, 40 + i) + .3 * blot[:, q])
    a = np.minimum(a, (hole - 1) * .05); c = mix(c, rgb('#b78a6a'), smooth(.022, .004, a) * .75); c = mix(c, rgb('#2f2233'), smooth(.055, .02, a) * smooth(.012, .022, a) * .5)
    A.put(rect, clip(c), .22 * flow + .5 * bow * .12 + .3 * vein, smooth(-.004, .004, a))


def bas(A, rect, size, root, body, tip, violet, ochre, edge):
    d = np.load(os.path.join(WORK, 'ejder.npz')); m = raster(d, rect, size); p, n, ao = m[..., :3], m[..., 3:6], m[..., 6]; h, w = ao.shape; p = p.copy(); p[..., 0] = np.abs(p[..., 0])
    r = np.random.default_rng(31); lo, hi = p.reshape(-1, 3)[ao.ravel() > 0].min(0), p.reshape(-1, 3)[ao.ravel() > 0].max(0); c = r.uniform(lo, hi, (150, 3)); q = p + .10 * np.dstack([noise(h, w, 30, 30, 32), noise(h, w, 30, 30, 33), noise(h, w, 30, 30, 34)])
    a = np.full((h, w), 9e9); b = a.copy(); ia = np.zeros((h, w), int)
    for i, s in enumerate(c): e = np.linalg.norm(q - s, axis=2); near = e < a; b = np.where(near, a, np.minimum(b, e)); ia[near] = i; a = np.where(near, e, a)
    g = r.normal(size=(150, 3)) * .8; ht = np.einsum('ijk,ijk->ij', q - c[ia], g[ia]) * .5; gap = b - a; tone = r.uniform(-1, 1, 150)[ia]; hue = r.uniform(-1, 1, 150)[ia]; W = noise(h, w, 60, 60, 35); fine = noise(h, w, 40, 6, 36)
    col = mix(np.tile(rgb('#6b5a54'), (h, w, 1)), rgb('#907866'), smooth(-.2, .8, n[..., 1] + .2 * W)) * (1 + .17 * tone + .05 * fine)[..., None]; col = mix(col, violet, smooth(.2, .8, hue) * .55); col = mix(col, ochre, smooth(.4, .9, -hue) * .32); col = mix(col, violet * .72, smooth(.1, -.7, n[..., 1]) * .5)
    line = smooth(.045, .010, gap) * smooth(-.2, .5, W); col = mix(col, root, line * .5); col = mix(col, edge, smooth(.10, .05, gap) * smooth(.04, .06, gap) * smooth(0, .8, -W) * .34)
    sharp = ao - np.asarray(Image.fromarray((clip(ao) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(14))) / 255; col = mix(col, edge * 1.03, smooth(.03, .13, sharp) * .3); col = mix(col, root * .62, smooth(.78, .30, ao) * .72)   # sırtlar aşınır, oyuklar koyulaşır
    A.put(rect, clip(col), ht)


def muhur(A, rect, low='#dba548', high='#f3d084', rim='#d9a24c', ink='#fff6da'):
    """Mühür yayı: üst yarı oyma yüz (altın üstünde krem çizgi), alt yarı kırık taş kenar."""
    x, y, w, h = rect; v, u = np.mgrid[0:h, 0:w].astype(float); u, v = u / w, v / h; W = noise(h, w, 40, 30, 90); fine = noise(h, w, 20, 5, 91); s = (u % .5) * 2; c = mix(np.tile(rgb(low), (h, w, 1)), rgb(high), smooth(-.4, .8, W + .5 * fine)); c = mix(c, rgb(rim), smooth(.13, .02, np.minimum(s, 1 - s)) * .8)
    t = v * 5; z = s - .5; arc = np.minimum(np.abs(np.hypot(z * 1.1, (t % 1) - .5) - .33), np.abs(z - .30 * np.sin(t * 2 * np.pi)) * .8); arc = np.minimum(arc, np.abs(np.abs(z) - .37)); arc = np.minimum(arc, np.abs(z + .30 * np.sin(t * 2 * np.pi)) * .8)
    line = smooth(.040, .016, arc + .008 * fine); A.put(rect, clip(mix(c, rgb(ink), line * .95)), -.3 * line)


if __name__ == '__main__':
    for n in [a for a in sys.argv[1:] if not a.startswith('-')]: globals()[n]()
