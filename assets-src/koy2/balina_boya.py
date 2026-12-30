"""Camsırt'ın boyası: pişen haritaların üstüne fırça. python -B assets-src/koy2/balina_boya.py
Renk rgb, alfa = cam payı. Normal haritasında rg eğim, b yıldız payı (kendi ışığı ve gök yansıması buradan)."""
import sys
from pathlib import Path
import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from gurultu import cells, fbm, ridge, smooth, value
from balina_bicim import BURUN, GOZ_S, GOZ_Z

WORK, DEST = Path('shots/koy2/calis'), Path('public/models/camsirt')
SIZE = 2048
SERIT = SIZE//8
srgb = lambda h: np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], 'f4')/255


def ramp(t, *stops):
    """(yer, renk) çizelgesi; sRGB'de karışır, elle boyar gibi."""
    at = np.array([s[0] for s in stops])
    tone = np.stack([srgb(s[1]) for s in stops])
    return np.stack([np.interp(t, at, tone[:, c]) for c in range(3)], -1).astype('f4')


def lay(base, tone, k):
    return base+(tone-base)*k[..., None]


def govde(d):
    p, n = d['yer'].reshape(-1, 3), d['dunya'].reshape(-1, 3)*2-1
    hit = (np.abs(p).sum(1) > 1e-6)
    a, b = d['ayaz'].reshape(-1, 3), d['iz'].reshape(-1, 3)
    ao = d['kapanma'].reshape(-1, 3)[:, 0]
    chalk, star, glass = np.clip(a, 0, 1).T
    fold, pit, line = np.clip(b, 0, 1).T
    s, x, z = BURUN-p[:, 1], p[:, 0], p[:, 2]
    # Darbe yüzeyde akar: aşağı bakan yüzde dikey, sırtta boyuna.
    drag = np.where(np.abs(n[:, 2:]) > .6, [[1.6, .45, 1.6]], [[1.5, 1.5, .4]])
    stroke = fbm(p*drag*2.1, 3, 3)
    fine = fbm(p*drag*7, 3, 5)
    broad = fbm(p*.33, 3, 7)
    edge = fbm(p*1.1+fine[:, None]*.4, 3, 9)
    up = n[:, 2]*.5+.5
    # Tebeşir: sıcak beyaz tepeler, mavi-gri gölgeler, seyrek yosun.
    t = np.clip(.18+.42*up+.62*(ao-.45)+(stroke-.5)*.75+(broad-.5)*.35, 0, 1)
    white = ramp(t, (0, '#5d6b7c'), (.22, '#8593a1'), (.45, '#b7bfc2'), (.66, '#dcdcd4'), (.85, '#f2eee2'), (1, '#fffaf0'))
    blue = smooth(.56, .7, edge)*smooth(.8, .35, t)
    white = lay(white, ramp(t, (0, '#4d6a86'), (1, '#b9d3df')), blue*.6)
    moss = smooth(.6, .74, fbm(p*.9, 3, 13)+(fine-.5)*.25)*smooth(.95, .5, ao)
    white = lay(white, ramp(t, (0, '#59603f'), (1, '#c2c39a')), moss*.55)
    # Çatlak çizgisi: elle çekilmiş ince koyu damar.
    crack = 1-smooth(0, .035, np.abs(fbm(p*[1.3, 1., .7]+(edge[:, None]-.5)*.8, 3, 17)-.5))
    white *= 1-(crack*smooth(.45, .6, broad+.05)*.28)[:, None]
    white = lay(white, ramp(ao, (0, '#28323c'), (.6, '#5f717c'), (1, '#8ea3a8')), pit*(.62+.3*(fine-.5)))
    # Deri: morumsu arduvaz, kırışıklarda açık sırtlar.
    t = np.clip(.3+.3*up+.5*(ao-.5)+(stroke-.5)*.8, 0, 1)
    skin = ramp(t, (0, '#1d2230'), (.3, '#4a5160'), (.55, '#6f7680'), (.8, '#979d9f'), (1, '#bcbfba'))
    skin = lay(skin, skin*[[1.1, .98, .97]], smooth(.45, .7, edge))
    speck, own, _ = cells(p*2.6, 23, .35)
    skin = lay(skin, ramp(own, (0, '#8d959a'), (1, '#c9cbc4')), smooth(.2, .1, speck)*.7*(1-fold))
    hair = smooth(.62, .8, ridge(p*[2.2, 6, 2.2], 2, 29))*fold
    skin = lay(skin, srgb('#98a0a8'), hair*.35)
    # Karın: gece mavisi, bulutsu kuşağı, el ile atılmış yıldızlar.
    neb = fbm(p*[.34, .22, .34]+(fbm(p*.5, 2, 31)[:, None]-.5)*1.4, 5, 33)
    band = smooth(.46, .7, neb)
    night = ramp(np.clip(.25+.5*broad+(stroke-.5)*.35+.25*smooth(2.2, -1, z), 0, 1), (0, '#04060f'), (.4, '#0a1024'), (.7, '#12213f'), (1, '#1f3f5e'))
    night = lay(night, ramp(fbm(p*.8, 3, 35), (.3, '#2c56a0'), (.5, '#5d78b8'), (.62, '#9a8bb0'), (.75, '#cdb0a4')), band*.85*smooth(.3, .7, fine+.1))
    pale = smooth(.66, .82, ridge(p*[.6, .22, .6], 3, 37))
    night = lay(night, srgb('#4f6a86'), pale*.22)
    night *= (1-.45*line)[:, None]
    stars = np.zeros(len(p), 'f4')
    for scale, size, keep, seed, power in ((.5, .075, .5, 41, 1.), (1., .075, .6, 43, .95), (2.4, .075, .55, 47, .7)):
        near, own, _ = cells(p*scale, seed, keep)
        r = size*(.5+own)
        stars = np.maximum(stars, power*(smooth(r, r*.25, near)+.28*np.exp(-(near/(r*2.6))**2)*own))
    tint = ramp(value(p*1.9, 51), (.2, '#9cc4ff'), (.5, '#ffffff'), (.8, '#ffd9a0'))
    night = lay(night, tint, np.clip(stars, 0, 1))
    # Cam: turkuaz, dibi koyu, damarı ve ucu süt rengi.
    t = np.clip(.38+(stroke-.5)*.9+(broad-.5)*.7+.25*(ao-.5), 0, 1)
    teal = ramp(t, (0, '#1b4541'), (.3, '#2c6a63'), (.55, '#55998b'), (.8, '#93c8b6'), (1, '#dcefe2'))
    teal = lay(teal, srgb('#d8f3e8'), smooth(.7, .86, ridge(p*[.8, .8, 2], 3, 55))*.5)
    teal = lay(teal, srgb('#0f3b3d'), line*.55)
    c = skin
    c = lay(c, night, smooth(.25, .6, star+(fine-.5)*.35))
    c = lay(c, teal, smooth(.25, .65, glass+(fine-.5)*.4))
    c = lay(c, white, smooth(.35, .62, chalk+(fine-.5)*.3))
    on_skin = (1-smooth(.35, .62, chalk))*(1-star)
    c *= (1-.75*line*np.maximum(on_skin, .25)*(1-glass))[:, None]
    # Dudak çizgisi, yanık gümüş.
    shade = np.clip(ao, 0, 1)**.8
    c = c*(.45+.55*shade)[:, None]+(1-shade[:, None])*c*[[.02, .05, .13]]
    glow = np.clip(star*(1-chalk)*(1-glass), 0, 1)
    return [m.reshape(SIZE, SIZE, -1) for m in (np.clip(c, 0, 1), np.clip(glass*(1-chalk), 0, 1), glow*(.36+.64*np.clip(stars*1.5, 0, 1)), hit)]


def goz(n):
    """Zeytin yeşili iris; ışık payı boyalı. Kare, merkez bakış yönü."""
    y, x = (np.mgrid[0:n, 0:n]+.5)/n*2-1
    r, a = np.hypot(x, y), np.arctan2(y, x)
    q = np.stack([np.cos(a)*3.2, np.sin(a)*3.2, r*1.6], -1).reshape(-1, 3)
    ray = fbm(q*[3, 3, 1], 3, 61).reshape(n, n)
    white = ramp(np.clip(1.15-r*.62+(ray-.5)*.3, 0, 1), (0, '#4a3436'), (.35, '#85706a'), (.7, '#b9ae9c'), (1, '#d2c8b4'))
    r = r/1.12
    iris = ramp(np.clip(r/.5+(ray-.5)*.9, 0, 1), (0, '#c9b84e'), (.4, '#96963a'), (.75, '#5a6a2a'), (1, '#27331a'))
    iris = lay(iris, srgb('#f3eb9c'), (smooth(.55, .8, ray)*smooth(.5, .2, r)*.7).astype('f4'))
    c = lay(white, iris, smooth(.5, .46, r).astype('f4'))
    c = lay(c, srgb('#1c2413'), (np.exp(-((r-.49)/.035)**2)*.85).astype('f4'))
    return lay(c, srgb('#070906'), smooth(.2, .175, r).astype('f4'))


def kapak(h, w):
    y, x = np.mgrid[0:h, 0:w]
    v = y/h
    p = np.stack([x/w*9, v*3.5, 0*v], -1).reshape(-1, 3)
    k = fbm(p*[1.2, 3, 1], 4, 71).reshape(h, w)
    ring = .5+.5*np.sin(v*34+k*7)
    c = ramp(np.clip(.25+.42*k+.3*ring*(1-v*.4), 0, 1), (0, '#343a48'), (.4, '#626a76'), (.7, '#8c9398'), (1, '#b9bcb8'))
    # Kenarda pembe ıslak et ve ak kirpik.
    c = lay(c, srgb('#7d4a4f'), smooth(.93, .97, v).astype('f4'))
    lash = smooth(.5, .72, value(np.stack([x/w*150, v*4+x/w*9, 0*v], -1).reshape(-1, 3), 73).reshape(h, w))*smooth(.84, .92, v)*smooth(.95, .93, v)
    return lay(c, srgb('#dadbd6'), lash.astype('f4')*.5)


def ip(h, w):
    y, x = np.mgrid[0:h, 0:w]
    k = fbm(np.stack([x/w*24, y/h*6, 0*x], -1).reshape(-1, 3), 3, 81).reshape(h, w)
    twist = .5+.5*np.sin((x/w*60+y/h*3)*2*np.pi)
    rope = ramp(np.clip(.2+.5*k+.35*twist, 0, 1), (0, '#231f18'), (.5, '#5a5038'), (1, '#93855c'))
    weed = ramp(np.clip(.1+.9*k, 0, 1), (0, '#1f2a14'), (.5, '#56632c'), (1, '#9aa257'))
    return np.where((y < h/2)[..., None], rope, weed)


def tasir(img, hit, steps=24):
    """Ada kenarını dışarı taşırır; süzgeçte zemin sızmaz."""
    img, on = img.copy(), hit.astype('f4')
    for _ in range(steps):
        k = cv2.blur(on, (3, 3))
        fill = cv2.blur(img*(on[..., None] if img.ndim == 3 else on), (3, 3))
        new = (on == 0) & (k > 0)
        img[new] = fill[new]/(k[new][:, None] if img.ndim == 3 else k[new])
        on[new] = 1
    return img


if __name__ == '__main__':
    d = dict(np.load(WORK/'pisen.npz'))
    color, glass, star, hit = govde(d)
    hit = hit[..., 0]
    color = tasir(color, hit)
    masks = tasir(np.concatenate([glass, star], -1), hit)
    normal = d['teget'].copy()
    normal[~hit] = [.5, .5, 1]
    normal[:SERIT] = [.5, .5, 1]
    color[:SERIT], masks[:SERIT] = .3, 0
    color[:SERIT, :SERIT] = goz(SERIT)
    color[:SERIT, SERIT:3*SERIT] = kapak(SERIT, 2*SERIT)
    color[:SERIT, 3*SERIT:5*SERIT] = ip(SERIT, 2*SERIT)
    DEST.mkdir(parents=True, exist_ok=True)
    byte = lambda a: np.rint(np.clip(a, 0, 1)*255).astype('u1')
    def save(name, rgb, alpha=None, quality=84):
        img = byte(rgb)[..., ::-1]
        if alpha is not None:
            img = np.dstack([img, alpha])
        ok, block = cv2.imencode('.webp', img, [cv2.IMWRITE_WEBP_QUALITY, quality])
        (DEST/name).write_bytes(block.tobytes())
        print(name, len(block))
    # Alfa hiç sıfıra inmez: tarayıcı saydam pikselin rengini siler.
    save('boya.webp', color)
    save('pay.webp', np.dstack([normal[..., 0], normal[..., 1], np.where(masks[..., 0] > masks[..., 1], .5+.5*masks[..., 0], .5-.5*masks[..., 1])]), quality=86)
    cv2.imwrite(str(WORK/'boya-kucuk.jpg'), cv2.resize(byte(color)[..., ::-1], (1024, 1024), interpolation=cv2.INTER_AREA))
