"""Üç doku ve maske. shots/calis/ag.npz yüzeyine plaka.py resimleri boyanır, tutam ve koşum parçaları atlasa konur."""
import cv2
import numpy as np
from olcu import *
from plaka import NAMES, REF, fur_tile, outline, plate, spread
from yer import *

rng = np.random.default_rng(7)
smooth = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
BIG, MID, SMALL = 27, 16, 9
# Takım yıldızı: başlangıç ve bitiş sırası, sonra (X, Y, yıldız boyu). Sıra omuzdaki büyük yıldızdan yayılır.
CHAINS = [(0, .42, [(1044,405,BIG),(1046,362,SMALL),(1076,341,SMALL),(1109,299,SMALL),(1111,264,MID),(1156,231,SMALL),(1146,186,SMALL),(1172,167,SMALL),(1199,139,MID),(1224,121,SMALL)]),
          (.02, .2, [(1044,405,0),(1092,451,MID),(1080,503,SMALL)]),
          (.02, .4, [(1044,405,0),(958,450,MID),(939,482,SMALL),(925,489,SMALL),(889,505,SMALL),(860,538,MID),(832,548,SMALL)]),
          (.45, 1, [(620,333,SMALL),(589,328,SMALL),(561,348,SMALL),(500,368,BIG),(452,410,MID),(405,435,SMALL),(435,466,MID),(484,493,MID),(512,541,BIG),(452,579,SMALL),(430,614,SMALL),
                   (431,665,MID),(422,701,SMALL),(392,733,SMALL),(390,769,MID),(390,818,SMALL)]),
          (.22, .62, [(1035,562,0),(1007,576,SMALL),(987,624,MID),(1010,653,SMALL),(1011,680,MID),(1015,709,SMALL),(996,739,SMALL),(999,784,MID)])]
# Göğsün önü: (yana, Y, boy).
CHEST = [(0, .3, [(63,411,0),(0,444,BIG),(0,491,MID)]), (.02, .3, [(63,411,MID),(49,371,SMALL),(37,345,SMALL)])]


def raster(uv, tri, values):
    """Üçgenleri dokuya açar; köşe değerleri doğrusal yayılır."""
    out, mask = np.zeros((SIZE, SIZE, values.shape[1]), np.float32), np.zeros((SIZE, SIZE), bool)
    for t in tri:
        a, b, c = uv[t]
        x0, y0 = np.maximum(np.floor(np.min([a, b, c], 0)).astype(int)-1, 0)
        x1, y1 = np.minimum(np.ceil(np.max([a, b, c], 0)).astype(int)+2, SIZE)
        area = (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(area) < 1e-9:
            continue
        x, y = np.meshgrid(np.arange(x0, x1)+.5, np.arange(y0, y1)+.5)
        v = ((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/area
        w = ((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/area
        on = (v >= -.02) & (w >= -.02) & (v+w <= 1.02)
        if on.any():
            k = np.stack([1-v-w, v, w], -1)[on]
            out[y0:y1, x0:x1][on] = k@values[t]
            mask[y0:y1, x0:x1][on] = True
    return out, mask


look = lambda img, x, y: cv2.remap(img, x.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
wrap = lambda img, x, y: cv2.remap(img, x.astype(np.float32), y.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def noise(shape, cell):
    g = rng.random((shape[0]//cell+3, shape[1]//cell+3)).astype(np.float32)
    return cv2.resize(g, (g.shape[1]*cell, g.shape[0]*cell), interpolation=cv2.INTER_CUBIC)[:shape[0], :shape[1]]


def whiten(c):
    """Son hâl beyazdır: morluk gölgede kalır, açık yüzey inciye çıkar."""
    light = c.max(2, keepdims=True)
    grey = c.mean(2, keepdims=True)
    k = smooth(.45, .95, light)
    c = c+(grey-c)*(.16+.34*k)
    c = 1-(1-c)*(1-.5*k)
    return c*np.array([.985, .985, 1], np.float32)


def skin(i, maps, body):
    x, y, z, nx, ny, nz = np.moveaxis(maps, 2, 0)
    full, low, _ = plate(i, body)
    side = smooth(.22, .6, np.abs(nz))[..., None]
    fur = fur_tile(i)
    ax, ay = np.abs(nx), np.abs(ny)
    front = (ax > ay)[..., None]
    detail = np.where(front, wrap(fur, z*1.2+9, y), wrap(fur, x, z*1.2+31))
    c = look(full, x, y)*side+(look(low, x, y)+detail*.9)*(1-side)
    # Bacağın içi ve karın altı ışık görmez.
    under = np.maximum(.24*smooth(.1, -.6, nz)*(y > 480), .22*smooth(.35, 1, ny)*(y > 470)*(y < 640)*(1-.8*smooth(.1, .5, nx)))[..., None]
    deep = np.array([[.36, .3, .42], [.36, .3, .42], [.86, .62, .72]][i], np.float32)
    c = c*(1-under)+c*deep*under
    if i == 2:
        c = whiten(c)
        # Dirsek içindeki koyu mor üç boyutta leke gibi durur; leylağa açılır.
        elbow = .6*np.exp(-(((x-948)/34)**2+((y-545)/34)**2)**2)[..., None]
        c = c+(np.array([.93, .84, .88], np.float32)-c)*elbow
        # Alın ve boyun kökünde soğuk gölge, bacak ucunda leylak.
        cool = (.2*smooth(690, 800, y)+.1*smooth(560, 470, x))[..., None]
        c = c*(1-cool)+np.array([.93, .72, .78], np.float32)*c*cool
    c = np.clip(c, 0, 1)
    c = relief(np.clip(c, 0, 1), i, maps)
    if i < 2:
        # Alnın akıtması: yan resimde yalnız kenarı görünür, önden ortada iner.
        wide = np.interp(y, [58, 84, 118, 170, 205], [3, 17, 15, 9, 2])
        ragged = 3*wrap(fur, x, y*1.4+7).mean(2)*12
        side_white = (x > 1296)*(y > 52)*(y < 150)*smooth(.27, .5, c.min(2))
        brown = np.array([.17, .33, .62], np.float32)*(1+1.6*detail)
        c = c+(brown-c)*side_white[..., None]
        blaze = smooth(3, -3, np.abs(z)-wide+ragged)*(x > 1286)*(y < 210)*smooth(-.1, .3, nx)
        c = c+(np.array([.84, .9, .94], np.float32)*(1+.9*detail)-c)*(.92*blaze)[..., None]
    ear = (nose_up(x, y) > 0)[..., None]*1.
    inner = np.array([[.3, .27, .34], [.3, .27, .34], [.8, .58, .68]][i], np.float32)*(.75+.8*detail.mean(-1, keepdims=True)*4)
    hollow = smooth(.05, .45, nx*.8+nz*.6)[..., None]*ear*smooth(82, 60, y)[..., None]
    return np.clip(c*(1-.8*hollow)+inner*.8*hollow, 0, 1)


def nose_up(x, y):
    """Kulak adası atlasta ayrı durur."""
    gy, gx = np.mgrid[:SIZE, :SIZE]
    return ((gx >= 1036) & (gx < 1292) & (gy >= 764) & (gy < 900)).astype(np.float32)


def relief(c, i, maps):
    """Kaynağın kasları ve kıvrımları boyaya işlenir: girinti ısınarak koyulur, ışığa dönen sırt açılır."""
    baked = np.load('shots/calis/pisen.npz')
    big = lambda a: cv2.resize(a.astype(np.float32), (SIZE, SIZE), interpolation=cv2.INTER_CUBIC)
    ao, n = np.clip(big(baked['ao']), 0, 1), big(baked['yon'])*2-1
    light = np.array([.25, -.72, .64], np.float32)
    lit = n@light
    bump = np.clip(lit-cv2.GaussianBlur(lit, (0, 0), 26), -.5, .5)
    hole = 1-smooth(.15, .95, ao)
    # Göğsün önünde kaynağın derin kıvrımları boyada sarkık durur; yarıdan çoğu alınır.
    front = smooth(.35, .75, maps[..., 3])*(maps[..., 1] > 250)
    k = np.where(nose_up(None, None) > 0, 0, 1-.85*front).astype(np.float32)
    dark = np.array([[.34, .26, .36], [.34, .26, .36], [.84, .6, .7]], np.float32)[i]
    c = c*(1+(bump*k*[.62, .62, .3][i])[..., None])
    # Kuyruk altı ve dirsek içi gibi derin kovuklar tek leke olup kalmaz.
    hole = np.minimum(cv2.GaussianBlur(hole*k, (0, 0), 3), .6)*(1-.75*(maps[..., 0] < 440)*(maps[..., 1] < 560))
    hole = (hole*[.8, .8, .55][i])[..., None]
    return c*(1-hole)+c*dark*hole


def chain_light(chains, w, h, x0, y0, k=2):
    """Yıldız çizgileri ve ucundaki yıldızlar; her biri yalnız kendi çevresinde çizilir."""
    light, order = np.zeros((h*k, w*k), np.float32), np.zeros((h*k, w*k), np.float32)
    REACH = 30

    def window(lo, hi):
        i0, j0 = (max(int((v-o)*k), 0) for v, o in ((lo[1], y0), (lo[0], x0)))
        i1, j1 = (max(int((v-o)*k)+1, 1) for v, o in ((hi[1], y0), (hi[0], x0)))
        box = (slice(i0, i1), slice(j0, j1))
        gy, gx = np.mgrid[i0:min(i1, h*k), j0:min(j1, w*k)].astype(np.float32)/k
        return box, gx+x0, gy+y0

    def put(box, value, rank):
        near = value > light[box]
        order[box] = np.where(near, rank, order[box])
        light[box] = np.maximum(light[box], value)
    for begin, end, dots in chains:
        p = np.array(dots, float)
        run = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
        rank = begin+(end-begin)*run/run[-1]
        for a, b, ra, rb in zip(p, p[1:], rank, rank[1:]):
            box, gx, gy = window(np.minimum(a, b)[:2]-REACH, np.maximum(a, b)[:2]+REACH)
            d = b[:2]-a[:2]
            t = np.clip(((gx-a[0])*d[0]+(gy-a[1])*d[1])/(d@d), 0, 1)
            far = np.hypot(gx-a[0]-t*d[0], gy-a[1]-t*d[1])
            put(box, .72*np.exp(-(far/1.35)**2)+.1*np.exp(-far/4), ra+(rb-ra)*t)
        for (x, y, r), n in zip(p, rank):
            if not r:
                continue
            box, gx, gy = window((x-r-REACH, y-r-REACH), (x+r+REACH, y+r+REACH))
            u, v = np.abs(gx-x), np.abs(gy-y)
            d = np.hypot(u, v)
            spike = lambda s, q, m: np.clip(1-s/m, 0, 1)**1.6*np.exp(-(q/(.6+.09*m*np.clip(1-s/m, 0, 1)))**2)
            cross = np.maximum(spike(v, u, r), spike(u, v, r*.8))
            if r >= MID:
                s, q = (u+v)/2**.5, np.abs(u-v)/2**.5
                cross = np.maximum(cross, spike(s, q, r*.55))
            put(box, np.minimum(1, cross+np.exp(-(d/(.13*r+.8))**2)+.22*np.exp(-d/(.3*r))), n)
    return light, order


def masks(maps, on):
    """R: büyünün yayılma sırası, G: takım yıldızı ışığı, B: çizgi sırası."""
    x, y, z, nx, ny, nz = np.moveaxis(maps, 2, 0)
    d = np.minimum.reduce([(975-y)/560, np.hypot(x-1385, y-255)/300, np.hypot((x-1045)/1.2, y-425)/390, np.full_like(y, 1)])
    # Doku komşuluğu adadan adaya kopmasın diye gürültü yüzeyin kendi yerinden okunur.
    soft = [cv2.GaussianBlur(noise((1024, 1536), c), (0, 0), 2) for c in (96, 40, 14)]
    n = sum(k*(look(s, x+z*.8, y+z*.35)-.5) for k, s in zip((.42, .26, .1), soft))
    stroke = wrap(fur_tile(0).mean(2), x, y)
    order = np.clip((d+n+stroke*.5+.12)/1.15, .02, .98)
    light, rank = chain_light(CHAINS, 1100, 860, 350, 60)
    chest, chest_rank = chain_light(CHEST, 200, 300, -30, 260)
    at = lambda m, u, v: cv2.remap(m, u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR)
    g = at(light, (x-350)*2, (y-60)*2)*smooth(.12, .4, nz)
    b = at(rank, (x-350)*2, (y-60)*2)
    front = at(chest, (z+30)*2, (y-260)*2)*smooth(.45, .75, nx)*(y < 560)*(x > 1040)*(x < 1200)
    b = np.where(front > g, at(chest_rank, (z+30)*2, (y-260)*2), b)
    g = np.maximum(g, front)
    m = np.stack([order, g, b], 2)
    m[~on] = (.6, 0, 0)
    return m


def tufts():
    img = cv2.imread(REF % 'tuy', cv2.IMREAD_UNCHANGED).astype(np.float32)/255
    a = smooth(.06, .75, img[..., 3])
    return img[..., :3], a


def ramp(t, stops):
    """0..1 değeri renk duraklarına çevirir (BGR)."""
    at, col = zip(*stops)
    col = np.array(col, np.float32)[:, ::-1]/255
    return np.stack([np.interp(t, at, col[:, k]) for k in range(3)], -1).astype(np.float32)


def dye(i, rgb, tip):
    """Aynı tutam üç boyada. tip: 0 kök, 1 uç."""
    lum = rgb@np.array([.114, .587, .299], np.float32)
    flat = cv2.GaussianBlur(lum, (0, 0), 14)
    t = np.clip((lum-flat)*(1.9, 1.5, 1)[i]+.42+.25*(flat-.55), 0, 1)
    brown = ramp(t, [(0, (30, 18, 18)), (.35, (66, 40, 34)), (.65, (104, 66, 50)), (1, (164, 112, 82))])
    if i == 0:
        return brown
    if i == 1:
        honey = ramp(t, [(0, (84, 50, 32)), (.4, (152, 102, 62)), (.7, (204, 158, 104)), (1, (240, 212, 162))])
        k = smooth(-.05, .75, tip+(lum-flat)*.8)[..., None]
        return brown*(1-k)+honey*k
    k = smooth(.42, .78, lum)[..., None]
    c = 1-(1-rgb)*(1-.4*k)
    grey = c.mean(-1, keepdims=True)
    c = c+(grey-c)*(.02+.16*k)
    return c*(1-.12*(1-k))+np.array([.95, .8, .84], np.float32)*.12*(1-k)


def comb(k, w, h, strands=96):
    """Düz tutam: kökten ucuna taranmış, boyları ayrı kıllar. Parlaklık ve örtme döner; uç üsttedir."""
    dice = np.random.default_rng(300+k)
    v = np.linspace(1, 0, h)[:, None]
    x = (np.arange(w)[None]+.5)/w*2-1
    lum, a = np.full((h, w), .3, np.float32), np.zeros((h, w), np.float32)
    lean, wave = dice.uniform(-.22, .22), dice.uniform(0, 6)
    for off in dice.permutation(np.linspace(-1, 1, strands)):
        long = 1-.42*abs(off)**1.4*dice.uniform(.4, 1.2)-dice.uniform(0, .1)
        envelope = np.interp(v, [0, .3, .7, 1], [.5, .74, .6, .16])
        mid = off*envelope+lean*v**2+.05*np.sin(v*4+wave)+.05*np.sin(v*7+off*5)*v
        half = .066*np.clip(1-v/long, 0, 1)**.55+1e-4
        d = (x-mid)/half
        cover = np.clip((1-np.abs(d))*half*w*.6, 0, 1)*(v > dice.uniform(0, .09))
        tone = dice.uniform(.12, .95)*(1-.35*d*d)*np.interp(v, [0, .2, .6, 1], [.62, .85, 1.08, 1])
        lum = lum*(1-cover)+tone*cover
        a = np.maximum(a, cover)
    return lum.astype(np.float32), a.astype(np.float32)


def boxes(a):
    """Tutam resmindeki dört sıranın kutuları, sıra sıra."""
    out = []
    for y0, y1, n in ((4, 374, 6), (382, 652, 8), (662, 858, 10), (876, 1002, 12)):
        col = cv2.GaussianBlur((a[y0:y1] > .15).sum(0).astype(np.float32)[None], (1, 1), 0)[0]
        edges = [0]
        for k in range(1, n):
            c = int(k*1024/n)
            r = int(36*6/n)+8
            edges.append(c-r+int(np.argmin(cv2.blur(col[None, c-r:c+r], (5, 1))[0])))
        edges.append(1024)
        row = []
        for l, r in zip(edges, edges[1:]):
            ys, xs = np.nonzero(a[y0:y1, l:r] > .15)
            row.append((l+int(xs.min()), y0+int(ys.min()), l+int(xs.max())+1, y0+int(ys.max())+1))
        out.append(row)
    return out


STRAIGHT_GRID = (6, 2)


def straight_box(k):
    x, y, w, h = STRAIGHT
    cols, rows = STRAIGHT_GRID
    cw, ch = w//cols, h//rows
    return x+(k % cols)*cw+3, y+(k//cols)*ch+4, cw-6, ch-8


def eye(i):
    n = EYE_AT[2]
    y, x = np.mgrid[:n, :n].astype(np.float32)/(n/2)-1
    r = np.hypot(x, y)
    iris = [((26, 13, 9), (92, 50, 26)), ((38, 20, 8), (150, 92, 36)), ((120, 70, 14), (255, 214, 92))][i]
    ang = np.arctan2(y, x)
    fibre = .5+.5*np.sin(ang*23+3*np.sin(ang*7))*np.cos(ang*41)
    c = ramp(np.clip(.25+.55*smooth(-.5, .6, y)+.25*(fibre-.5), 0, 1), [(0, iris[0]), (1, iris[1])])
    pupil = smooth(1.15, .9, (x/.42)**2+(y/.24)**2)[..., None]
    c = c*(1-pupil)+np.array([.03, .02, .02])*pupil
    edge = smooth(.62, .82, r)[..., None]
    white = np.array([[.1, .08, .09], [.1, .08, .09], [.42, .24, .3]][i])
    c = c*(1-edge)+white*edge
    c = c*(1-.55*smooth(.05, -.75, y)[..., None])
    for hx, hy, hr, s in ((-.24, -.3, .13, 1), (.26, .28, .1, .3)):
        g = np.exp(-(((x-hx)**2+(y-hy)**2)/hr**2)**2)[..., None]*s
        c = c*(1-g)+np.array([1, .99, .96])*g
    return c.astype(np.float32)


def strip(img, line, wide, w, h):
    """Resimdeki kayışı düz şeride açar."""
    p = np.array(line, float)
    run = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    s = np.linspace(0, run[-1], w)
    c = np.stack([np.interp(s, run, p[:, k]) for k in (0, 1)], 1)
    d = np.gradient(c, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    v = np.linspace(-wide/2, wide/2, h)[:, None]
    return look(img, c[None, :, 0]-d[None, :, 1]*v, c[None, :, 1]+d[None, :, 0]*v)


BLANKET = [[(640,300),(628,458),(700,482),(780,493),(842,484),(908,467),(896,290)], [(640,300),(627,458),(700,482),(780,493),(842,484),(908,467),(896,290)], [(652,300),(619,449),(690,476),(730,492),(775,494),(842,466),(905,446),(888,290)]]


def paste(tex, alpha, name, img, a=None):
    x0, y0, x1, y1, left, top, k = CROPS[name]
    w, h = round((x1-x0)*k), round((y1-y0)*k)
    tex[top:top+h, left:left+w] = np.clip(cv2.resize(img[y0:y1, x0:x1], (w, h), interpolation=cv2.INTER_CUBIC), 0, 1)
    alpha[top:top+h, left:left+w] = 1 if a is None else cv2.resize(a[y0:y1, x0:x1], (w, h), interpolation=cv2.INTER_CUBIC).clip(0, 1)


def put(tex, alpha, at, c, a=1):
    x, y = at[:2]
    h, w = c.shape[:2]
    tex[y:y+h, x:x+w] = c
    alpha[y:y+h, x:x+w] = a


def paper_free(img, box, polygon):
    """Kesilen parçanın dışına kendi rengi yayılır; örneklemede fon görünmez."""
    m = np.zeros(img.shape[:2], np.uint8)
    cv2.fillPoly(m, [np.array(polygon, np.int32)], 1)
    x0, y0, x1, y1 = box
    p = 40
    part, k = img[max(y0-p, 0):y1+p, x0-p:x1+p], m[max(y0-p, 0):y1+p, x0-p:x1+p]
    out = img.copy()
    out[max(y0-p, 0):y1+p, x0-p:x1+p] = np.where(k[..., None] > 0, part, spread(part, k > 0, (2, 5, 12)))
    return out


HOOF = dict(on=[(1004,946),(1055,942),(1062,948),(1074,980),(1006,982),(1001,968)], arka=[(364,952),(412,946),(422,952),(435,982),(363,983),(361,968)])


def extras(i, tex, alpha):
    img = cv2.imread(REF % NAMES[i]).astype(np.float32)/255
    if i == 2:
        # Eyer kaşının önünü yele örtüyor; aynı eyerin önceki hâli altını tamamlar.
        early = cv2.imread(REF % NAMES[1]).astype(np.float32)/255
        k = np.zeros(img.shape[:2], np.float32)
        cv2.fillPoly(k, [np.array([(858, 250), (930, 250), (930, 320), (884, 318), (866, 292)], np.int32)], 1)
        k = cv2.GaussianBlur(k, (0, 0), 3)[..., None]
        img = img*(1-k)+early*k
    cover = np.zeros(img.shape[:2], np.uint8)
    cv2.fillPoly(cover, [np.array(BLANKET[i], np.int32)], 255)
    cv2.fillPoly(cover, [np.array([(618,262),(900,262),(905,330),(870,440),(836,480),(836,596),(768,596),(768,440),(630,330)], np.int32)], 255)
    c = cover.astype(np.float32)/255
    if i < 2:
        # Kaba kumaşın kenarı tel tel açılır.
        fray = noise(c.shape, 3)
        c = smooth(.3, .62, cv2.GaussianBlur(c, (0, 0), 2.2)+.28*(fray-.5))
    paste(tex, alpha, 'kosum', paper_free(img, (606, 252, 916, 600), np.array([(636,300),(642,286),(655,273),(668,282),(690,300),(725,312),(765,315),(805,308),(835,291),(855,275),(868,279),(884,300),(900,306),(905,462),(836,480),(834,583),(772,583),(778,488),(632,454)])), c)
    for k, ring in HOOF.items():
        paste(tex, alpha, 'toynak_'+k, paper_free(img, (351, 930, 451, 992) if k == 'arka' else (988, 930, 1090, 992), ring))
    ring = np.zeros(img.shape[:2], np.float32)
    cv2.rectangle(ring, (1229, 106), (1247, 123), 1, -1)
    paste(tex, alpha, 'toka', img, cv2.GaussianBlur(ring, (0, 0), 1))
    put(tex, alpha, EYE_AT, eye(i))
    n = METAL[2]
    y, x = np.mgrid[:n, :n].astype(np.float32)/n
    metal = [[(0, (44, 40, 42)), (.5, (118, 112, 110)), (1, (214, 206, 196))], [(0, (66, 40, 20)), (.5, (150, 106, 56)), (1, (236, 200, 138))], [(0, (122, 66, 14)), (.5, (224, 160, 50)), (1, (255, 238, 172))]][i]
    put(tex, alpha, METAL, ramp(np.clip(.5+.45*np.sin(y*9.4+.6)+.12*(noise((n, n), 6)-.5), 0, 1), metal))
    # Yaprak: orta damar, yan damarlar, uçta ışık.
    u, v = x*2-1, y
    width = .78*np.sin(np.pi*np.clip(v, 0, 1)**.8)**.9
    vein = np.exp(-(np.abs(u)/.05)**2)+.45*np.exp(-(np.abs(((v*7+np.abs(u)*2.2) % 1)-.5)/.1)**2)*(np.abs(u) > .06)
    leaf = ramp(np.clip(.2+.5*v+.25*vein+.12*(u > 0), 0, 1), [(0, (36, 38, 18)), (.6, (72, 74, 34)), (1, (134, 124, 72))])
    put(tex, alpha, LEAF, leaf, smooth(1.05, .9, np.abs(u)/np.maximum(width, .01)))
    put(tex, alpha, SOLE, ramp(noise((64, 64), 8)*.6+.2, [(0, (34, 26, 28)), (1, (92, 74, 70))]))
    put(tex, alpha, STRAP, strip(img, [(1244, 122), (1270, 155), (1289, 180)], 12, STRAP[2], STRAP[3]))
    rein = [(1000, 292), (1070, 324), (1150, 338)] if i < 2 else [(1246, 122), (1270, 155), (1287, 178)]
    put(tex, alpha, REIN, strip(img, rein, 10, REIN[2], REIN[3]))
    w, h = VINE[2:]
    v = np.linspace(-1, 1, h)[:, None]
    bark = noise((h, w), 5)
    put(tex, alpha, VINE, ramp(np.clip(.62-.4*v+.4*(bark-.5), 0, 1), [(0, (48, 38, 20)), (.5, (92, 76, 38)), (1, (146, 124, 72))]))
    # Işık fırçası: uçlara doğru tel tel ayrılan darbe.
    w, h = STREAK[2:]
    s, v = np.meshgrid(np.linspace(0, 1, w), np.linspace(-1, 1, h))
    hair = cv2.resize(rng.random((h//3+1, 5)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    body = np.exp(-(v/(.62*np.sin(np.pi*s**.7)**.6+.03))**4)
    a = np.clip(body*smooth(.1+.75*s**1.6, .5+.6*s**1.4, hair+.35), 0, 1)*smooth(0, .06, s)
    put(tex, alpha, STREAK, ramp(np.clip(1-.8*s+.5*(hair-.5), 0, 1), [(0, (196, 168, 240)), (.4, (255, 226, 160)), (1, (255, 252, 236))]), a)


def hair(i, tex, alpha):
    rgb, a = tufts()
    tip = np.zeros_like(a)
    for row in boxes(a):
        for x0, y0, x1, y1 in row:
            tip[y0:y1, x0:x1] = np.linspace(1, 0, y1-y0)[:, None]
    known = a > .5
    clean = np.where(a[..., None] > .85, rgb, spread(rgb, known, (2, 5, 12, 30)))
    put(tex, alpha, HAIR, np.clip(dye(i, clean, tip), 0, 1), a)
    tones = [[(0, (34, 21, 20)), (.5, (78, 49, 40)), (1, (140, 94, 70))], [(0, (84, 54, 34)), (.5, (150, 102, 62)), (1, (216, 176, 122))], [(0, (134, 112, 206)), (.45, (206, 196, 240)), (1, (252, 250, 255))]][i]
    for k in range(STRAIGHT_GRID[0]*STRAIGHT_GRID[1]):
        x, y, w, h = straight_box(k)
        lum, m = comb(k, w, h)
        put(tex, alpha, (x, y), ramp(np.clip(lum+(i == 2)*np.linspace(.42, -.12, h)[:, None], 0, 1), tones), m)


def bleed(tex, alpha, solid):
    """Boş yerlere komşu renk taşar; uzak mip'lerde kenar açılmaz."""
    known = (alpha > .5) & solid
    fill = spread(tex, known, (2, 6, 18))
    return np.where(known[..., None], tex, fill)


def bake(i, maps, on, body):
    tex, alpha = np.zeros((SIZE, SIZE, 3), np.float32), np.zeros((SIZE, SIZE), np.float32)
    tex[on] = skin(i, maps, body)[on]
    alpha[on] = 1
    extras(i, tex, alpha)
    hair(i, tex, alpha)
    tex = bleed(tex, alpha, on | (alpha > 0))
    alpha[:764] = 1
    alpha[:1354, 1036:] = 1
    cv2.imwrite(f'shots/calis/doku{i}.png', np.dstack([tex*255, alpha*255]).clip(0, 255).astype(np.uint8))


def surface():
    data = np.load('shots/calis/ag.npz')
    maps, on = raster(data['uv'], data['q'], np.c_[data['p'], data['n']])
    maps[..., 3:] /= np.maximum(np.linalg.norm(maps[..., 3:], axis=2, keepdims=True), 1e-6)
    return maps, on


def job(i):
    maps, on = surface()
    bake(i, maps, on, outline()) if i < 3 else write_mask(maps, on)


def write_mask(maps, on):
    m = masks(maps, on)
    gap = ~on
    m[..., 0] = np.where(gap, spread(np.repeat(m[..., :1], 3, 2), on, (3, 8, 20))[..., 0], m[..., 0])
    # Koşum en son, toynak ilk başkalaşır; kılın sırası köşededir.
    left, top = CROPS['kosum'][4:6]
    m[top:, left:1546, 0] = m[764:1000, :1034, 0] = .97
    x0, y0, n = EYE_AT
    m[y0:y0+n, x0:x0+n, 0] = .3
    for name in ('toynak_on', 'toynak_arka'):
        x0, y0, x1, y1, left, top, k = CROPS[name]
        m[top:top+round((y1-y0)*k), left:left+round((x1-x0)*k), 0] = .05
    m = cv2.resize(m.clip(0, 1), (1024, 1024), interpolation=cv2.INTER_AREA)
    cv2.imwrite('shots/calis/maske.png', (m[..., ::-1]*255).astype(np.uint8))


if __name__ == '__main__':
    # Dört bağımsız iş; bellek için süreç başına tek iş parçacığı yeter.
    import sys
    from multiprocessing import Pool
    cv2.setNumThreads(2)
    want = [int(a) for a in sys.argv[1:]] or [0, 1, 2, 3]
    with Pool(len(want)) as pool:
        pool.map(job, want)
