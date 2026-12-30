"""Saç: tutamların omurgaları resmin üç yüzünden izlenir (ön x,y; yan z,y; arka x,y), kafa kabuğuna oturtulur, ucu kıvrılan kalın yapraklara dönüşür."""
from araclar import *

C, RX, RUST, RALT, RON, RARKA = np.array([0, 1.505, .010]), .0935, .0960, .118, .1040, .1060


def kabuk(d):
    d = unit(d); ry = np.where(d[..., 1] > 0, RUST, RALT); rz = np.where(d[..., 2] < 0, RON, RARKA)
    return 1 / np.sqrt((d[..., 0] / RX) ** 2 + (d[..., 1] / ry) ** 2 + (d[..., 2] / rz) ** 2)


def oturt(a, y, eksen, yon, pay=0.):
    """Görünüşteki nokta → kabuk üstündeki yer. Siluetin dışına taşan nokta bulunduğu düzlemde kalır."""
    ry = RUST if y > C[1] else RALT; k = 1 + pay
    if eksen == 'x':   # ön ya da arka görünüş: a = x
        rz = RON if yon < 0 else RARKA; q = 1 - (a / (RX * k)) ** 2 - ((y - C[1]) / (ry * k)) ** 2; return np.array([a, y, C[2] + yon * rz * k * np.sqrt(max(q, .0))])
    rz = RON if a < C[2] else RARKA; q = 1 - ((a - C[2]) / (rz * k)) ** 2 - ((y - C[1]) / (ry * k)) ** 2; return np.array([yon * RX * k * np.sqrt(max(q, .0)), y, a])


def tutam(P, en, kalin=.30, kok=.45, golge=1., kemik=None, n=13, yat=0., kavis=1.):
    """Omurga boyunca yaprak kesitli tutam: ortası kabarık, kenarı ince, ucu sivri. `yat` bir kenarı kaldırır, ötekini alta sokar: tutamlar kiremit gibi biner."""
    p = spline(P, n); t = np.linspace(0, 1, n); d = unit(np.gradient(p, axis=0)); dis = unit((p - C) / [RX ** 2, .105 ** 2, .105 ** 2]); dis = unit(dis - d * (dis * d).sum(1, keepdims=True)); yan = np.cross(d, dis)
    w = en * curve([(0, kok), (.18, .80), (.42, 1), (.65, .72), (.83, .34), (.94, .105), (1, .005)], t) / 2; h = w * 2 * kalin
    kes = [(-1, -.10), (-.62, .50), (-.22, .95), (.22, .95), (.62, .50), (1, -.10), (0, -.28), (-1, -.10)]
    yk = smooth(0, .25, t); r = np.maximum(np.linalg.norm(p - C, axis=1), .05); bukum = lambda q: -(q * w) ** 2 / (2 * r) * 1.1 * kavis
    G = np.stack([p + yan * (q * w)[:, None] + dis * (k * h + bukum(q) + yat * q * w * yk)[:, None] for q, k in kes], 1)
    if kemik == 'hair_t' and G[..., 1].max() > 1.628:
        # Tepedeki kıvrımın yüksekliği eski modelin konum ızgarasında sabit.
        y = G[..., 1]
        y += (TEPE_Y - y.max()) * smooth(1.600, 1.628, y)
    m = yuz(G, 'sac', {})
    u = np.array([0, .16, .32, .48, .64, .80, .92, 1]); m.UV = np.stack([np.tile(u, n), np.repeat(t, len(kes))], 1); m.olcu = (en * 1.25, np.linalg.norm(np.diff(p, axis=0), axis=1).sum())
    # Gölge, üçgenlerin eğimine göre kırılmadan omurgayı izler.
    kabuk_n = unit((G - C) / [RX ** 2, .108 ** 2, .108 ** 2])
    egim = np.asarray([q for q, _ in kes]) * kalin
    yanal = yan[:, None] * egim[None, :, None] * smooth(1, .70, t)[:, None, None]
    m.N = unit(kabuk_n + yanal * .54).reshape(-1, 3)
    kenar = np.array([.77, .97, 1, 1, .97, .77, .72, .77])
    m.golge = golge * np.tile(kenar, n)
    # Yüze yakın uçların salınımını sınırla. Tepedeki kıvrım serbesttir.
    x, y, z = p[-1] - C
    kemik = kemik or ('hair_b' if z > .045 else 'hair_r' if x > 0 else 'hair_l')
    pay = .27 if y < -.015 else .42
    if kemik == 'hair_t': pay = .75
    esnek = np.repeat(smooth(.33, 1, t), len(kes)) * pay
    m.W = {'head': 1 - esnek, kemik: esnek}
    return m


TEPE_Y = 1.63958740234375
TEPE = np.array([-.018, 1.590, -.045])
ON, YAN, ARKA = ('x', -1), ('z', -1), ('x', 1)


def iz(gorunus, noktalar, pay=.0, tepe=True, uc=0., sapma=None):
    """İzlenen noktalar; `uc` ucun kabuktan ayrılması (m), `sapma` son noktalara eklenen (dx, dy, dz)."""
    k = 2 if gorunus[0] == 'x' else 0; P = []
    for a, y in noktalar:      # siluetten taşan uç, geldiği derinlikte süzülür
        p = oturt(a, y, *gorunus, pay)
        if P and abs(p[k] - C[k]) < .72 * abs(P[-1][k] - C[k]): p[k] = C[k] + (P[-1][k] - C[k]) * .72
        P.append(p)
    n = len(P)
    if uc: P = [p + unit((p - C) * [1, .15, 1]) * uc * smooth(.45, 1, i / (n - 1)) for i, p in enumerate(P)]
    if sapma is not None: P = [p + np.asarray(sapma) * smooth(.35, 1, i / (n - 1)) for i, p in enumerate(P)]
    return ([TEPE + [0, -.004, 0]] if tepe else []) + P


def dokum(aci, sapma, e0, e1, pay, uc):
    """Tepeden dökülen tutam: aci arka ortadan yana (derece, + sağ), e0..e1 yükseklik açısı, sapma ucun yana kayması."""
    P = [np.array([-.010, 1.592, .012])]
    for t in (.18, .40, .64, .81, .93, 1):
        f = np.radians(aci + sapma * (t ** 3 - .36 * np.sin(np.pi * t)))
        q = np.radians(e0 + (e1 - e0) * t)
        d = np.array([np.sin(f) * np.cos(q), np.sin(q), np.cos(f) * np.cos(q)])
        lift = smooth(.78, 1, t)
        r = kabuk(d) * (1 + pay * smooth(.12, .65, t))
        P.append(C + d * r + unit(d * [1, .15, 1]) * uc * lift + [0, .005 * lift ** 2, 0])
    return P


def sac():
    out = [deri()]; e = lambda P, *a, **k: out.append(tutam(P, *a, **k))
    # ense: koyu, kısa, uçları dışa kıvrık
    for i, (x, y, k) in enumerate(((-.070, 1.421, -.008), (-.057, 1.408, -.007), (-.043, 1.399, -.006), (-.028, 1.396, -.004), (-.012, 1.393, .003), (.006, 1.397, .004), (.021, 1.396, .007), (.036, 1.403, .008), (.052, 1.418, .009))):
        a = np.array([x * .86, 1.500, .092 - abs(x) * .42]); b = np.array([x * .95, 1.452, .087 - abs(x) * .55]); c = np.array([x, 1.418 + (y - 1.396) * .54, .071 - abs(x) * .62])
        e([a, b, c, np.array([x + 1.25 * k, y + .004 + .003 * np.sin(i), .082 - abs(x) * .62])], .029, .22, .8, .74, 'hair_b', 8)
    for i, (x, y, z, k) in enumerate(((.066, 1.440, .052, .006), (.062, 1.414, .034, .008), (.060, 1.428, .070, .010))):
        for s in (1, -1): e([np.array([s * x * .98, 1.495, z + .008]), np.array([s * x * 1.03, 1.460, z + .006]), np.array([s * x, y + .012, z]), np.array([s * (x + k), y - .004, z + .012])], .032, .30, .8, .76, 'hair_b', 8)
    # yan ve arka orta kat
    e([TEPE, [-.047, 1.561, -.049], [-.072, 1.531, -.051], [-.083, 1.499, -.032],
       [-.085, 1.483, -.012], [-.089, 1.479, .009]], .046, .20, .6, .88, n=9)
    # Şakaktan kulağın üstüne, sonra geriye kıvrılan üç kat.
    for sign in (-1, 1):
        for i, (z, y, en) in enumerate(((.023, 1.493, .044), (.045, 1.514, .046), (.068, 1.540, .045))):
            yay = [(-.068 + i*.012, 1.566 + .009*i), (-.049 + i*.012, y + .044),
                   (z-.038, y+.009), (z-.014, y), (z, y+.006)]
            P = iz(YAN, yay, .07 + i*.035, False)
            P[0] = C + .86 * (P[0] - C)
            e(np.asarray(P) * [-sign, 1, 1], en, .19, .4, .96)
    # Her katın uçları alttaki ayrımların üstüne gelir.
    katlar = [
        (60, -48, .015, .009, .053, .83, (-66, -45, -26, -8, 9, 27, 48, 67)),
        (71, -25, .063, .012, .062, .91, (-76, -54, -33, -11, 12, 33, 55, 76)),
        (82,  -2, .112, .013, .066, .97, (-67, -43, -20, 3, 26, 51, 72)),
    ]
    for e0, e1, pay, uc, en, golge, acilar in katlar:
        for i, a in enumerate(acilar):
            sapma = np.sign(a) * (11 + 7 * np.sin(i * 1.73 + e0))
            yol = dokum(a, sapma, e0, e1 + 8 * np.sin(i * 2.78 + e0), pay, uc)
            e(yol, en * (1 + .10 * np.sin(i * 3.7)), .14, .46, golge, 'hair_b', n=12, yat=.08 * np.sign(a))
    # önden izlenen, silueti kuran kıvrımlar
    e(iz(ON, [(.010, 1.600), (.040, 1.597), (.066, 1.588), (.084, 1.584), (.0955, 1.592), (.0925, 1.607)], .05, True, .0, (0, 0, .035)), .034, .28, .5); e(iz(ON, [(.020, 1.590), (.055, 1.572), (.084, 1.548), (.104, 1.530), (.119, 1.530), (.128, 1.540)], .06, True, .0, (0, 0, .022)), .042, .26, .4)
    e([TEPE, [.048, 1.570, -.048], [.080, 1.551, -.044], [.100, 1.533, -.035],
       [.108, 1.514, -.022], [.109, 1.502, -.011], [.103, 1.491, .001]], .032, .21, .4, .96, n=15)
    e(iz(ON, [(-.045, 1.590), (-.072, 1.572), (-.094, 1.549), (-.110, 1.545), (-.121, 1.556)], .06, True, .0, (0, 0, .028)), .042, .26, .4)
    e([TEPE, [-.047, 1.581, -.058], [-.073, 1.562, -.056], [-.092, 1.540, -.047],
       [-.099, 1.518, -.030], [-.100, 1.504, -.012], [-.096, 1.494, .004]], .040, .21, .4, .96, n=15)
    # yan perçemler ve favoriler
    e([TEPE, [.025, 1.576, -.070], [.050, 1.548, -.081], [.066, 1.517, -.080],
       [.082, 1.497, -.066], [.099, 1.490, -.042], [.110, 1.494, -.019]], .045, .22, .4, n=15)
    e([TEPE, [.025, 1.585, -.066], [.055, 1.559, -.075], [.077, 1.533, -.067],
       [.095, 1.517, -.052], [.111, 1.514, -.031], [.118, 1.521, -.016]], .039, .21, .4, .97, n=15)
    for sign in (-1, 1):
        for i in range(2):
            side = np.array([[.054, 1.558, -.054], [.069, 1.514, -.041], [.071, 1.485, -.035],
                             [.066, 1.465, -.039], [.050, 1.454, -.056]])
            side[:, 0] = sign * (side[:, 0] + i * .005)
            side[:, 1] -= i * .010
            side[:, 2] += i * .011
            e(side, .030, .23, .57, .96, n=12)
    # perçem: alnı açan ayrım, iki kaşın arasına inen büyük tutam
    e(iz(ON, [(.020, 1.578), (.040, 1.552), (.047, 1.524), (.041, 1.507), (.030, 1.492)], .055), .036, .24, .4, .97); e(iz(ON, [(.008, 1.580), (.024, 1.560), (.030, 1.532), (.026, 1.508), (.017, 1.493)], .075, True, .003), .034, .24, .4, 1.)
    e(iz(ON, [(-.004, 1.580), (.010, 1.562), (.0125, 1.535), (.008, 1.508), (-.001, 1.489), (-.009, 1.483)], .095, True, .004), .037, .24, .4, 1.02); e(iz(ON, [(-.028, 1.580), (-.036, 1.560), (-.040, 1.532), (-.037, 1.512), (-.032, 1.493)], .07, True, .002), .030, .24, .4, 1.)
    e(iz(ON, [(-.036, 1.580), (-.054, 1.553), (-.059, 1.522), (-.068, 1.508), (-.077, 1.498)], .055), .034, .24, .4, .97)
    # alnın önüne kavislenen ince tutamlar
    e([TEPE, np.array([.004, 1.588, -.075]), np.array([.014, 1.572, -.103]), np.array([.021, 1.545, -.108]), np.array([.013, 1.518, -.1115]), np.array([.004, 1.493, -.107])], .013, .24, .5, 1.02); e([TEPE, np.array([-.022, 1.594, -.070]), np.array([-.026, 1.588, -.092]), np.array([-.028, 1.576, -.104]), np.array([-.027, 1.564, -.107])], .015, .32, .7, 1.02, 'hair_t', 10)
    for sign in (-1, 1):
        e([TEPE, [sign*.035, 1.581, -.070], [sign*.060, 1.548, -.077],
           [sign*.073, 1.514, -.056], [sign*.081, 1.489, -.036]],
          .011, .22, .48, .96, n=12)
    # Ayrımdaki kısa dip saçlar.
    for sign in (-1, 1):
        e([[-.015, 1.548, -.078], [-.015 + sign * .008, 1.554, -.082],
           [-.015 + sign * .017, 1.558, -.081], [-.015 + sign * .028, 1.549, -.077]],
          .008, .20, .16, .67, n=6)
    # tepedeki kıvrım ve filizler
    e([TEPE + [0, -.004, 0], np.array([-.022, 1.606, -.054]), np.array([-.017, 1.622, -.047]), np.array([-.003, 1.632, -.032]), np.array([.013, 1.6335, -.016]), np.array([.027, 1.628, -.004]), np.array([.036, 1.617, .004])], .0115, .38, .72, 1.02, 'hair_t', 18)
    e([TEPE + [0, .0, .010], np.array([-.032, 1.602, -.020]), np.array([-.046, 1.606, .010]), np.array([-.060, 1.602, .040]), np.array([-.073, 1.589, .066])], .012, .30, .6, 1., 'hair_t', 11)
    e(iz(ARKA, [(-.004, 1.603), (.010, 1.606), (.022, 1.602), (.030, 1.590)], .03, True), .018, .30, .6, 1., 'hair_t', 10)
    return out


def deri():
    """Tutamların altındaki koyu kafa derisi: aralıktan ten görünmez."""
    th = np.linspace(0, TAU, 25); rows = []
    for q in np.linspace(0, 1, 11):
        b = .5 - .5 * np.cos(th); alt = np.radians(28 - 2 * np.cos(9 * th + 1.6) - 29 * smooth(.02, .20, b) - 44 * smooth(.40, .72, b)); e = np.pi / 2 - (np.pi / 2 - alt) * q
        d = np.stack([np.sin(th) * np.cos(e), np.sin(e), -np.cos(th) * np.cos(e)], 1); rows.append(C + d * (kabuk(d) * (.972 - .13 * smooth(.75, 1, q)))[:, None])
    m = yuz(np.stack(rows), 'deri', {})
    m.W = {'head': np.ones(len(m.P))}; m.golge = .63; return m
