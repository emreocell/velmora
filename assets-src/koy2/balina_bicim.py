"""Camsırt'ın yontusu, metre. Baş +y'ye bakar, z yukarı, kum z=0'dadır; burun y=BURUN'da başlar, `s` oradan kuyruğa uzaklıktır.
Her parça (köşe, yüz, maske) döner. Maskeler: tebeşir, yıldız, cam, deri kırışığı, oyuk, kaşın gölgesi."""
import numpy as np
from gurultu import cells, fbm, ridge, smooth, value

BURUN, BOY = 15., 38.
GOZ_S, GOZ_Z = 7.3, 3.95
GOZ_R = .74
#            s    üst   alt   yarı en
KESIT = np.array([
    (0.0, 3.85, 1.10, 2.10), (1.0, 4.30, 0.50, 2.55), (2.5, 4.72, -.25, 3.15), (4.5, 5.25, -.90, 3.72), (7.0, 6.10, -1.45, 4.30), (9.5, 6.90, -1.70, 4.78), (12., 7.45, -1.75, 4.95), (15., 7.45, -1.70, 4.72),
    (18., 6.95, -1.60, 4.15), (21., 6.05, -1.30, 3.38), (24., 5.00, -.95, 2.55), (27., 4.00, -.60, 1.82), (30., 3.15, -.30, 1.22), (32., 2.65, -.10, .92), (33.6, 2.20, .15, .62), (34.6, 1.7, .5, .3)])
#            s    sınır açısı (tepeden, derece): tebeşir buraya kadar iner
KENAR = np.array([(0, 100), (2, 86), (4.5, 76), (6, 66), (7.4, 52), (9.2, 60), (11, 62), (12.6, 80), (14.5, 96), (17, 98), (19, 86), (21.5, 90), (24, 74), (26.5, 78), (29, 58), (31.5, 52), (33, 20), (35, 0)], float)
# Burunda yüksek, köşeye doğru hep iner: önden bakınca yorgun bir yay.
AGIZ = np.array([(0, 3.15), (1, 2.98), (2.5, 2.62), (4, 2.25), (5.2, 1.95), (6.4, 1.62), (7.6, 1.25), (8.7, .85), (9.4, .6)])
AGIZ_SONU = 8.9
#   s, x, boy, taban yarıçapı, arkaya yatma
SIVRI = [(2.5, .1, .5, .8, .1), (4.3, -.1, 1.0, 1.1, .2), (6.1, .25, .75, .9, .2), (7.9, .05, 1.35, 1.35, .25), (9.7, -.2, 1.55, 1.5, .3), (11.7, .0, 2.9, 2.6, .75), (13.6, .15, 2.35, 2.2, .75), (15.6, -.1, 1.85, 2.0, .5),
         (17.9, .05, 2.05, 2.5, .75), (20.3, .1, 1.15, 1.6, .5), (22.6, -.05, .95, 1.3, .5), (25.1, .05, .6, 1.1, .4), (27.8, 0, .45, .9, .4),
         (5.2, 1.5, .55, .8, .1), (5.8, -1.7, .6, .8, .1), (8.7, 1.9, .7, .9, .2), (9.0, -2.0, .55, .8, .2), (10.6, 1.5, .95, 1.1, .3), (12.4, -1.75, 1.05, 1.2, .3), (14.3, 1.9, .8, 1.1, .3), (16.6, -1.8, .75, 1.0, .3), (19.2, 1.5, .6, .9, .3), (21.2, -1.2, .5, .8, .3)]


def kesit(s):
    # Yumuşak ara değer: köşeli geçiş sırtta boğum yapar.
    k = KESIT
    out = []
    m = np.gradient(k[:, 1:], k[:, 0], axis=0)
    i = np.clip(np.searchsorted(k[:, 0], s, 'right')-1, 0, len(k)-2)
    h = k[i+1, 0]-k[i, 0]
    t = np.clip((s-k[i, 0])/h, 0, 1)
    for c in range(3):
        a, b, ma, mb = k[i, c+1], k[i+1, c+1], m[i, c]*h, m[i+1, c]*h
        out.append((2*t**3-3*t**2+1)*a+(t**3-2*t**2+t)*ma+(-2*t**3+3*t**2)*b+(t**3-t**2)*mb)
    return out


def egim(s):
    """Omurganın yana kıvrımı: kuyruk kumda hafifçe yana düşmüş."""
    return 2.1*smooth(16, 40, s)**1.3


def yuzey(s, a):
    """Süssüz gövde. `a` tepeden açı (radyan), sağ taraf artı."""
    top, low, wide = kesit(s)
    mid = low+.46*(top-low)
    c, d = np.cos(a), np.sin(a)
    n = np.where(c > 0, 2.15, 2.5)
    x = wide*np.sign(d)*np.abs(d)**(2/n)
    z = np.where(c > 0, mid+(top-mid)*np.abs(c)**(2/n), mid-(mid-low)*np.abs(c)**(2/n))
    return x, z


def normaller(p):
    """Izgara (i, j, 3) normali; j çevreye kapanır."""
    u = np.gradient(p, axis=0)
    v = np.roll(p, -1, 1)-np.roll(p, 1, 1)
    n = np.cross(u, v)
    return n/np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)


def yuzler(ni, nj):
    i, j = np.meshgrid(np.arange(ni-1), np.arange(nj), indexing='ij')
    a, b = i*nj+j, i*nj+(j+1) % nj
    return np.stack([a, b, b+nj, a+nj], -1).reshape(-1, 4)


def sivriler(x, s, p):
    """Sırt dişlerinin yükselişi ve arkaya kayması."""
    rise, back = np.zeros(len(x)), np.zeros(len(x))
    for n, (cs, cx, h, r, lean) in enumerate(SIVRI):
        dx, ds = x-cx, s-cs
        near = np.hypot(dx, ds) < r*1.7
        if not near.any():
            continue
        u, v = dx[near], ds[near]/1.28
        d = np.hypot(u, v)
        phi = np.arctan2(v, u)
        rib = .1*np.sin(phi*5+n*1.7+d*1.3)+.07*np.sin(phi*9+n*3.1)
        k = np.clip(1-(np.sqrt(d*d+.004)*(1+rib))/r, 0, 1)
        f = h*1.22*k**1.9/(1+.22*k**5)*smooth(0, .12, k)
        better = f > rise[near]
        idx = np.flatnonzero(near)[better]
        rise[idx] = f[better]
        back[idx] = lean*np.minimum(f[better]/h, 1)**2.2*h*.62
    return rise, back


def govde(ni=1250, nj=760):
    s = np.r_[np.linspace(0, 1, 90, endpoint=False)**1.6*1.4, np.linspace(1.4, 34.6, ni-90)]
    ni = len(s)
    a = (np.arange(nj)+.5)/nj*2*np.pi
    # Yukarıda sık, karında seyrek.
    a = a-.32*np.sin(a)
    S, A = np.meshgrid(s, a, indexing='ij')
    x, z = yuzey(S.ravel(), A.ravel())
    x, z = x.reshape(S.shape), z.reshape(S.shape)
    # Burun ve kuyruk ucu yuvarlak kapanır.
    top, low, _ = kesit(s)
    mid = (low+.5*(top-low))[:, None]
    close = np.sqrt(np.clip(1-(1-np.clip(s/1.5, 0, 1))**2.4, 0, 1))[:, None]
    end = np.sqrt(np.clip(1-smooth(33.4, 34.6, s)**2, 0, 1))[:, None]
    x = x*close*np.maximum(end, .02)
    z = mid+(z-mid)*close*np.maximum(end, .02)
    P = np.stack([x, BURUN-S, z], -1)
    N = normaller(P)
    p, nrm, S, A = P.reshape(-1, 3), N.reshape(-1, 3), S.ravel(), A.ravel()
    X, Z = p[:, 0].copy(), p[:, 2].copy()
    side = np.sign(X)
    deg = np.degrees(np.minimum(A, 2*np.pi-A))

    # Omuz kabarığı: göğüs yüzgecinin kökü gövdeden doğar.
    root = np.stack([np.abs(X)-4.6, S-11.9, Z-2.7], -1)
    shoulder = np.exp(-(root[:, 0]**2/3+root[:, 1]**2/3.2+root[:, 2]**2/1.7))
    skin = np.zeros(len(p))
    out = .55*shoulder

    # Ağız: alt çenenin kalın dudağı, derin çizgi, düşen köşe.
    mouth = np.interp(S, *AGIZ.T)
    along = smooth(AGIZ_SONU, AGIZ_SONU-1.2, S)
    dz = Z-mouth
    line = np.exp(-(dz/.085)**2)*along
    out += along*(.17*np.exp(-((dz-.34)/.3)**2)+.24*np.exp(-((dz+.42)/.36)**2))-.42*line
    # Köşede toplanan deri.
    corner = np.hypot(S-AGIZ_SONU, Z-np.interp(AGIZ_SONU, *AGIZ.T))
    out += .06*np.sin(corner*8.5)*np.exp(-(corner/1.3)**2)*smooth(.1, .4, corner)

    # Göz çukuru ve kaş.
    eye = np.hypot((S-GOZ_S)*.92, Z-GOZ_Z)
    E = np.arctan2(Z-GOZ_Z, (S-GOZ_S))
    lid = smooth(.98, .7, np.hypot((S-GOZ_S)*1.12, (Z-GOZ_Z)*1.85))
    brow = np.exp(-(((S-GOZ_S)*.75)**2+(Z-GOZ_Z-1.12)**2*2.6))
    out += .36*brow-.42*lid
    folds = np.exp(-((eye-1.12)/.72)**2)
    out += folds*.075*np.sin(eye*13+1.2*np.sin(E*2)+value(p*1.3, 5)*2)*(.4+.6*smooth(.5, -.5, np.sin(E)))
    skin = np.maximum(skin, folds)

    # Omuzun çevresindeki kat kat deri.
    q = np.sqrt((root[:, 0]*.7)**2+root[:, 1]**2+(root[:, 2]*1.1)**2)
    rings = np.exp(-((q-1.95)/.9)**2)
    out += rings*.085*np.sin(q*9.5+value(p*.8, 9)*4)
    skin = np.maximum(skin, rings)

    # Gırtlak kıvrımları: çeneden göbeğe akan uzun oluklar.
    low_side = smooth(0, -.55, dz)*smooth(23, 15, S)*smooth(.4, 1.6, S)
    flow = deg*.15+1.2*np.sin(S*.23+.6)+value(np.c_[S*.2, deg*.04, side], 3)*1.4
    groove = np.exp(-((flow-np.floor(flow)-.5)/.1)**2)
    pleat = low_side*smooth(78, 100, deg)
    out -= .1*groove*pleat
    out += .035*pleat*(1-groove)

    # Tebeşir örtüsü: dişli, sarkan kenar.
    lobes = (fbm(np.c_[S*.62, side*3, Z*.16], 3, 21)-.5)*62+(fbm(p*1.9, 3, 22)-.5)*26
    edge = np.interp(S, *KENAR.T)+lobes*smooth(.2, 3, S)
    radius = np.hypot(X, Z-2.5)
    d = np.radians(edge-deg)*radius
    d = np.minimum(d, (eye-1.42-.35*(value(p*1.7, 31)-.5))*1.0)
    d = np.minimum(d, (q-2.0-.6*(value(p*1.4, 33)-.5))*1.1)
    d = np.where(S < AGIZ_SONU, np.minimum(d, dz-.2+.25*(value(p*2.3, 35)-.5)), d)
    chalk = smooth(-.03, .1, d)
    lump = fbm(p*[.75, .75, .75], 4, 41)
    crag = ridge(p*[1.15, .8, 1.15], 4, 47)
    # Kenarda kalın dudak, içeride inişli çıkışlı.
    thick = .17+.42*(lump-.35)+.2*(crag-.5)+.16*np.exp(-((d-.22)/.2)**2)
    thick = thick*np.minimum(1, .45+S/7)*smooth(33.5, 30, S)
    out += chalk*np.maximum(thick, .07)

    # Oyuklar: irili ufaklı, kenarı kabarık.
    pit = np.zeros(len(p))
    for scale, size, depth, seed, keep in ((.95, .34, .26, 61, .55), (1.9, .3, .13, 63, .6), (3.6, .28, .06, 65, .55)):
        near, own, _ = cells(p*scale, seed, keep)
        r = size*(.45+.75*own)
        hole = smooth(r, r*.62, near)
        rim = np.exp(-((near-r*1.12)/(r*.22))**2)
        on = chalk*smooth(.1, .5, d)*(1-.85*smooth(50, 15, deg))
        out += on*(rim*.045/scale**.5-hole*depth)
        pit = np.maximum(pit, hole*on)
    # Deride seyrek kabuk izleri.
    near, own, _ = cells(p*1.3, 71, .28)
    out += (1-chalk)*smooth(118, 95, deg)*smooth(.2, .12, near)*.035
    out += (fbm(p*3.3, 3, 75)-.5)*.045*(1-pleat*.7)+(fbm(p*[6, 1.2, 6], 2, 77)-.5)*.02*(1-chalk)

    p = p+nrm*out[:, None]
    rise, back = sivriler(X, S, p)
    ribs = 1+.12*(ridge(np.c_[X*2.4, S*2.4, Z*.3], 3, 81)-.5)
    up = chalk*rise*ribs
    p[:, 2] += up
    p[:, 1] -= chalk*back
    p[:, 0] += egim(S)
    star = (1-chalk)*np.maximum(smooth(-.12, -.42, dz)*smooth(AGIZ_SONU+.8, AGIZ_SONU-.5, S), smooth(88, 104, deg)*smooth(6.5, 9.8, S))*(1-np.clip(shoulder*1.5+rings*.8, 0, 1))
    star *= smooth(33, 28, S)
    masks = np.stack([chalk, np.clip(star, 0, 1), np.zeros(len(p)), np.clip(skin, 0, 1)*(1-chalk), pit, np.clip(line+.6*lid+.7*groove*pleat, 0, 1)], -1)
    faces = yuzler(ni, nj)
    caps = [np.append(p, [p[:nj].mean(0), p[-nj:].mean(0)], 0)]
    v = len(p)
    ring = np.arange(nj)
    fans = np.concatenate([np.stack([np.full(nj, v), np.roll(ring, -1), ring], -1), np.stack([np.full(nj, v+1), (ni-1)*nj+ring, (ni-1)*nj+np.roll(ring, -1)], -1)])
    return caps[0], faces, fans, np.append(masks, [masks[0], masks[-1]], 0)


def egri(points, t):
    """Catmull-Rom; t 0..1."""
    p = np.asarray(points, float)
    p = np.r_[[2*p[0]-p[1]], p, [2*p[-1]-p[-2]]]
    k = t*(len(p)-3)
    i = np.minimum(k.astype(int), len(p)-4)
    f = (k-i)[:, None]
    a, b, c, d = p[i], p[i+1], p[i+2], p[i+3]
    return .5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f**2+(3*b-a-3*c+d)*f**3)


#                           s      x     z
KOL = [(11.3, 3.2, 2.9), (12.2, 5.0, 2.6), (13.3, 6.8, 1.75), (14.8, 8.5, .85), (16.7, 10.1, .4), (19.0, 11.5, .2), (21.4, 12.4, .12)]
KARIN = [(21.2, 2.2, 1.3), (21.9, 3.4, 1.0), (22.9, 4.5, .55), (24.2, 5.3, .22), (25.3, 5.7, .12)]
KUYRUK = [(32.4, .1, 1.55), (33.5, 1.5, 1.45), (34.5, 3.0, 1.15), (35.7, 4.5, .75), (36.9, 5.7, .35), (38.2, 6.5, .12)]


def yuzgec(line, front, back, thick, side, jags, crust, seed, ni=520, nj=220, vein=1., cam=1.):
    """Kanat kesitli yüzgeç. `front`/`back`: eksenden ön ve arka kenara uzaklık, `thick`: kalınlık (u'ya göre çizelgeler), `cam`: camlaşan pay."""
    u = np.linspace(0, 1, ni)
    c = egri(line, u)
    centre = np.c_[c[:, 1], BURUN-c[:, 0], c[:, 2]]
    tangent = np.gradient(centre, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    # Kiriş yönü: yere yatık, eksene dik; öne bakan kenar artı.
    up = np.array([0, 0, 1.])-tangent*tangent[:, 2:]
    up /= np.linalg.norm(up, axis=1)[:, None]
    chord = np.cross(up, tangent)
    chord *= np.sign(chord[:, 1:2]+1e-9)
    F, B, T = (np.interp(u, *np.asarray(t, float).T) for t in (front, back, thick))
    F = F+.1*np.maximum(0, np.sin(u*44))*smooth(.15, .4, u)*smooth(1, .8, u)
    glass = np.zeros((ni, nj))
    for at, width, deep in jags:
        # Yırtık: uca doğru uzayan diş, ardından ani girinti.
        k = (u-at)/width
        B = B*(1+np.where((k > -1) & (k < 0), deep*.55*np.maximum(1+k, 0)**2.2, 0)-np.where((k >= 0) & (k < 1.4), deep*np.exp(-k*2.6), 0))
    a = np.arange(nj)/nj*2*np.pi
    U, A = np.meshgrid(u, a, indexing='ij')
    w = np.cos(A)
    reach = np.where(w > 0, F[:, None]*w, B[:, None]*w)
    # Önde yuvarlak, arkada bıçak gibi kesit.
    v = (w+1)/2
    fat = (np.clip(v, 1e-6, 1)**.62*np.clip(1-v, 0, 1)**.42)*1.55
    high = np.sign(np.sin(A))*(fat*T[:, None]*.5+.022*smooth(1, .97, U))
    P = centre[:, None]+chord[:, None]*reach[..., None]+up[:, None]*high[..., None]
    N = normaller(P)
    flat = P.reshape(-1, 3)
    n = N.reshape(-1, 3)
    if ((flat-np.repeat(centre, nj, 0))*n).sum(1).mean() < 0:
        n = -n
    U, w, over = U.ravel(), w.ravel(), smooth(-.05, .35, np.sin(A.ravel()))
    noise = fbm(flat*1.6, 3, seed)
    line_ = -.02-.75*smooth(crust+.2, .1, U)+(noise-.5)*.9
    chalk = over*smooth(line_-.04, line_+.14, w)*smooth(crust+.08, crust-.12, U+(value(flat*1.1, seed+3)-.5)*.3)*smooth(.03, .16, U)
    shift = (1-cam)*.75
    glass = np.maximum(smooth(.02-shift, -.38-shift, w+(fbm(flat*1.1, 2, seed+7)-.5)*.35)*smooth(.08, .42, U), smooth(crust-.12+shift, crust+.2+shift, U+(noise-.5)*.25))*(1-chalk)
    ray = np.abs(np.sin(U*21+w*2.6+value(flat*.5, seed+9)*1.5))
    out = chalk*(.1+.24*(fbm(flat*1.3, 3, seed+11)-.3)+.1*(ridge(flat*1.6, 3, seed+12)-.5))+glass*.03*vein*smooth(.25, 0, ray)
    pit = np.zeros(len(flat))
    for scale, size, depth, s2, keep in ((1.5, .3, .13, 5, .55), (3., .3, .07, 6, .55)):
        near, own, _ = cells(flat*scale, seed+s2, keep)
        r = size*(.5+.7*own)
        hole = smooth(r, r*.6, near)*chalk
        out -= hole*depth
        pit = np.maximum(pit, hole)
    folds = smooth(.3, .04, U)*(1-chalk)
    out += folds*.06*np.sin(U*110+value(flat*.9, seed+15)*4)+(1-glass)*(fbm(flat*[3, 3, 3], 2, seed+16)-.5)*.05
    out *= np.minimum(1, np.interp(U, *np.asarray(thick, float).T)/.12)
    flat = flat+n*out[:, None]
    flat[:, 0] = flat[:, 0]*side
    masks = np.stack([chalk, np.zeros(len(flat)), glass, folds, pit, smooth(.25, 0, ray)*glass*.5], -1)
    faces = yuzler(ni, nj)
    if side < 0:
        faces = faces[:, ::-1]
    flat[:, 0] += egim(BURUN-flat[:, 1])
    v = len(flat)
    ring = np.arange(nj)
    fans = np.concatenate([np.stack([np.full(nj, v), np.roll(ring, -1), ring], -1), np.stack([np.full(nj, v+1), (ni-1)*nj+ring, (ni-1)*nj+np.roll(ring, -1)], -1)])
    if side < 0:
        fans = fans[:, ::-1]
    flat = np.append(flat, [flat[:nj].mean(0), flat[-nj:].mean(0)], 0)
    return flat, faces, fans, np.append(masks, [masks[0], masks[-1]], 0)


def parcalar(kaba=False):
    """`kaba`: önizleme için seyrek gövde."""
    out = [('govde', govde(700, 420) if kaba else govde())]
    for side in (1, -1):
        n = 100 if side > 0 else 140
        out.append(('kol', yuzgec(KOL, [(0, 1.5), (.2, 1.4), (.45, 1.35), (.7, 1.1), (.9, .55), (1, .03)], [(0, 1.5), (.18, 1.45), (.35, 2.3), (.55, 2.75), (.75, 2.1), (.92, .85), (1, .03)],
                                  [(0, 2.7), (.18, 2.2), (.4, 1.05), (.7, .42), (1, .06)], side, ((.44, .2, .34), (.6, .1, .2), (.735, .15, .36)), .62, n)))
        out.append(('karin', yuzgec(KARIN, [(0, .5), (.5, .45), (1, .02)], [(0, .6), (.4, .85), (.8, .5), (1, .02)], [(0, .55), (.4, .2), (1, .04)], side, ((.62, .22, .36),), .05, n+20, 260, 120)))
        out.append(('kuyruk', yuzgec(KUYRUK, [(0, .7), (.2, .85), (.5, .95), (.8, .65), (1, .03)], [(0, 1.5), (.2, 1.65), (.5, 1.5), (.8, .85), (1, .03)], [(0, 1.15), (.25, .62), (.6, .28), (1, .05)], side, ((.52, .2, .1), (.78, .14, .13)), .42 if side > 0 else .3, n+30, 420, 200, .5, .3)))
    return out
