"""Baş, kulak, boyun ve eller: dört kıyafetin ortak bedeni. Ölçüler k03 resminden metre olarak okunur."""
from araclar import *
from kemik import kol_w, BAS, EKLEM, J, PARMAK, FING_DIR, PALM_N, WIDE, W0

GOZ = (.031, 1.4755)            # göz ortası (x, y); yüz gölgelendiricisi de bunu bilir
# y: yarı en, ön z, arka z, kesit üssü
KESIT = np.array([
    (1.3845, .003, -.064, -.052, 2), (1.3865, .009, -.069, -.043, 2),
    (1.391, .016, -.071, -.031, 2), (1.398, .026, -.072, -.016, 2.1),
    (1.408, .038, -.073, .001, 2.2), (1.420, .047, -.074, .017, 2.25),
    (1.434, .053, -.074, .034, 2.3), (1.450, .058, -.074, .056, 2.3),
    (1.466, .061, -.075, .075, 2.2), (1.482, .062, -.076, .087, 2.2),
    (1.500, .064, -.080, .096, 2.3), (1.520, .069, -.081, .100, 2.35),
    (1.540, .0705, -.0745, .100, 2.25), (1.560, .067, -.064, .092, 2.2),
    (1.576, .056, -.048, .076, 2.1), (1.588, .037, -.027, .052, 2.05),
    (1.594, .014, -.002, .026, 2), (1.5945, .001, .010, .014, 2)])
# Yan görünüşte çene ucu, dudak oluğu, burun ve alın.
PROFIL = [
    (1.3845, -.064), (1.3875, -.0715), (1.396, -.073), (1.404, -.074),
    (1.410, -.075), (1.416, -.079), (1.420, -.078), (1.424, -.0815),
    (1.428, -.083), (1.432, -.0825), (1.436, -.085), (1.442, -.0935),
    (1.446, -.096), (1.450, -.090), (1.460, -.082), (1.470, -.077),
    (1.480, -.076), (1.495, -.079), (1.505, -.080), (1.520, -.081)]


def ana(y): k = curve([(r[0], tuple(r[1:])) for r in KESIT], y); return k[:, 0], k[:, 1], k[:, 2], k[:, 3]


def yuz_z(x, y):
    """Yüzün önü: verilen (x, y) için z."""
    x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); s = x.shape; x, y = x.ravel(), y.ravel(); w, on, ar, n = ana(y); m = (on + ar) / 2
    z = m + (on - m) * np.maximum(1 - (np.abs(x) / w) ** n, 0) ** (1 / n); return (z - kabarti(x, y)).reshape(s)


def kabarti(x, y):
    """Düz kesitin üstüne binen yüz biçimi: burun, dudak, yanak, göz çukuru, kaş kemiği."""
    ax = np.abs(x); g = lambda cx, cy, sx, sy: np.exp(-((ax - cx) / sx) ** 2 - ((y - cy) / sy) ** 2)
    orta = -(curve(PROFIL, y) - curve([(r[0], r[2]) for r in KESIT], y)); en = np.interp(y, [1.384, 1.40, 1.415, 1.432, 1.440, 1.446, 1.455, 1.47, 1.49], [.014, .013, .015, .012, .0082, .0074, .0066, .0070, .012])
    out = orta * np.exp(-(ax / en) ** 2) * smooth(1.52, 1.50, y)
    out += .0026 * g(.0058, 1.442, .0038, .0035)
    out += .0042 * g(.036, 1.452, .018, .014) + .0022 * g(.031, 1.499, .021, .009)
    # Göz küresinin ön yayı, yuva ve üst kapağın kabarık kenarı.
    dx, dy = ax - GOZ[0], y - GOZ[1]
    out -= .0048 * g(*GOZ, .021, .016)
    out += .0055 * g(*GOZ, .014, .011)
    kapak = dy - .012 + .006 * (dx / .016) ** 2
    out += .0016 * np.exp(-(kapak / .0035) ** 2 - (dx / .019) ** 4)
    return out + .0014 * g(.004, 1.416, .010, .003)


def bas():
    y = np.concatenate([np.array([1.3845, 1.3852, 1.3872, 1.3905, 1.395, 1.4005, 1.4065]), np.linspace(1.4120, 1.4520, 13), np.linspace(1.4570, 1.5020, 13), [1.512], np.array([1.522, 1.533, 1.545, 1.557, 1.568, 1.578, 1.586, 1.592, 1.5943, 1.5945])])[::-1]
    a = np.concatenate([np.linspace(-1.30, 1.30, 37) * (1 - .12 * np.cos(np.linspace(-np.pi, np.pi, 37)) - .12), np.linspace(1.30, TAU - 1.30, 13)[1:]]); a[36] = 1.30; a[0] = -1.30; a[-1] = TAU - 1.30
    w, on, ar, n = ana(y); P = np.stack([halka(a, yy, *k) for yy, *k in zip(y, w, on, ar, n)])
    onde = smooth(.0, -.035, P[..., 2]); P[..., 2] -= kabarti(P[..., 0].ravel(), P[..., 1].ravel()).reshape(onde.shape) * onde
    m = yuz(P, 'bas', {}, esit=False)
    yum = unit((m.P - [0, 1.470, .010]) / [.066 ** 2, .100 ** 2, .092 ** 2]); k = .42 * smooth(.03, -.03, m.P[:, 2]) * (1 - .55 * np.exp(-(m.P[:, 0] / .011) ** 2 - ((m.P[:, 1] - 1.446) / .012) ** 2))
    m.N = unit(m.N * (1 - k)[:, None] + yum * k[:, None]); m.W = {'head': np.ones(len(m.P))}
    return m


def kulak():
    """Sağ kulak: kökte başa oturan geniş kepçe, ucu geriye ve dışa uzanan sivri biçim."""
    n = 15; t = np.linspace(0, 1, n); yol = spline([(.041, 1.450, -.021), (.062, 1.455, -.012), (.082, 1.462, .012), (.101, 1.468, .040), (.118, 1.477, .056)], n)
    ust = np.interp(t, [0, .15, .4, .7, .9, 1], [.0170, .0215, .0175, .0100, .0040, .0003]); alt = np.interp(t, [0, .15, .4, .7, .9, 1], [.0165, .0215, .0150, .0080, .0030, .0003]); der = np.interp(t, [0, .2, .7, 1], [.014, .014, .0075, .0004])
    d = unit(np.gradient(yol, axis=0)); U = unit(np.array([-.05, 1, -.10]) - d * (d @ np.array([-.05, 1, -.10]))[:, None]); F = np.cross(d, U); F *= np.sign(-F[:, 2:3])
    kes = np.array([(1, .05), (.95, .55), (.80, .72), (.62, .38), (.38, -.08), (.05, -.30), (-.30, -.18), (-.60, .22), (-.80, .62), (-.96, .45), (-1, -.05), (-.80, -.62), (-.3, -.85), (.3, -.85), (.80, -.60), (1, .05)])
    h = np.where(kes[:, 0] > 0, kes[:, 0] * ust[:, None], kes[:, 0] * alt[:, None])
    # Lob öne gelir, iç sırt kepçenin içinde ikinci bir yay çizer.
    lobe = np.exp(-((t - .25) / .14) ** 2)[:, None] * smooth(-.28, -.86, kes[:, 0])
    ridge = np.exp(-((t[:, None] - .34 - .06 * kes[:, 0]) / .08) ** 2 - (kes[:, 0] / .54) ** 2)
    depth = kes[:, 1] * der[:, None] + .005 * ridge + .004 * lobe
    surface = yol[:, None] + (h - .003 * lobe)[..., None] * U[:, None] + depth[..., None] * F[:, None]
    m = yuz(surface, 'kulak', {})
    k = np.repeat(smooth(.30, .95, t), len(kes)) * .9
    # İç kıvrım kepçenin dibinde koyulaşır, memede tekrar açılır.
    u, v = m.u, m.v
    derin = np.exp(-((u - .31) / .108) ** 2 - ((v - .41) / .32) ** 2)
    m.golge = 1 - .32 * derin
    m.golge -= .20 * np.exp(-((u - .19) / .054) ** 2) * smooth(.08, .28, v)
    m.golge -= .30 * np.exp(-((v - .34 - .07 * np.sin(16*u)) / .048) ** 2) * derin
    m.W = {'head': 1 - k, 'kulak_r': k}; m.olcu = (m.olcu[0], m.olcu[1] * 1.1); return m


def boyun():
    th = np.linspace(0, TAU, 25); y = [1.436, 1.420, 1.404, 1.388, 1.372, 1.356, 1.338, 1.318, 1.298, 1.276, 1.25]
    w = curve([(1.436, .037), (1.39, .0335), (1.36, .0340), (1.335, .0410), (1.31, .060), (1.25, .092)], y); on = curve([(1.436, -.022), (1.39, -.0235), (1.36, -.0170), (1.33, -.0230), (1.30, -.0450), (1.25, -.072)], y); ar = curve([(1.436, .058), (1.39, .0520), (1.36, .0560), (1.32, .068), (1.25, .078)], y)
    m = yuz(np.stack([halka(th, a, b, c, d, 2.1) for a, b, c, d in zip(y, w, on, ar)]), 'boyun', {}); q = m.P[:, 1]; ust, alt = smooth(1.350, 1.418, q), smooth(1.352, 1.300, q)
    # Çene altındaki koyu yay yalnız boyunda kalır.
    x, y, z = m.P.T
    m.golge = 1 - .43 * smooth(1.348, 1.392, y - .47 * np.abs(x)) * smooth(.065, .004, z)
    m.W = {'head': ust, 'chest': alt, 'neck': 1 - ust - alt}; c = m.P[m.T].mean(1); m.T = m.T[(c[:, 1] > 1.312) | (c[:, 2] < -.02) & (np.abs(c[:, 0]) < .060)]; return m      # yakanın altında yalnız önü görünür


def on_kol():
    """Çıplak ön kol; dirseğin üstünde yen, bilekte sargı ya da kolluk ucunu örter."""
    a, f, w = J('arm_r'), J('fore_r'), J('wrist_r'); yol = spline([a + (f - a) * .70, f, f + (w - f) * .45, w + (w - f) * .06], 13); t = np.linspace(0, 1, 13)
    r = np.interp(t, [0, .25, .45, .62, .82, 1], [.0330, .0320, .0345, .0310, .0245, .0215]); return boru(yol, r, 14, 'onkol', kol_w, kapak=False, yassi=.92)


def el(sadelestir):
    q0 = [[EKLEM[n][i] for i in range(4)] for n, *_ in PARMAK]; r0 = [p[4] for p in PARMAK]

    def uzak(p):
        out = []
        for (a, b, c, e), r in zip(q0, r0):
            d = smin(smin(seg_dist(p, a, b, r * 1.10, r * .97), seg_dist(p, b, c, r * 1.02, r * .90), .002), seg_dist(p, c, e, r * .93, r * .74), .002); out.append(d)
        return np.array(out)

    def basp(p): return smin(smin(seg_dist(p, BAS[0], BAS[1], .0150, .0112), seg_dist(p, BAS[1], BAS[2], .0104, .0094), .004), seg_dist(p, BAS[2], BAS[3], .0096, .0070), .002)

    def sdf(p):
        l, z, h = (p - W0) @ FING_DIR, (p - W0) @ WIDE, (p - W0) @ PALM_N
        hw = np.interp(l, [-.01, .02, .06, .095], [.0190, .0245, .0320, .0325]); hh = np.interp(l, [-.01, .02, .06, .095], [.0155, .0150, .0128, .0098]); cukur = .0028 * np.exp(-((l - .058) / .022) ** 2 - ((z - .002) / .014) ** 2)
        dl = np.maximum(np.abs(l - .048) - .036, 0); e = np.sqrt(np.maximum(np.abs(z) - (hw - .012), 0) ** 2 + np.maximum(np.abs(h - .001) - (hh - .0105), 0) ** 2 + dl ** 2) - .0112 + cukur * (h > 0)
        F = uzak(p); d = F[0]
        for k in F[1:]: d = smin(d, k, .0028)
        d = smin(e, d, .009); d = smin(d, seg_dist(p, W0 + FING_DIR * .030 + WIDE * .019 + PALM_N * .006, W0 + FING_DIR * .062 + WIDE * .022 + PALM_N * .005, .0100, .0095), .010)
        return smin(smin(d, basp(p), .011), seg_dist(p, W0 - FING_DIR * .050, W0 + FING_DIR * .016, .0215, .0180), .014)
    P, T = implicit(sdf, W0 - [.05, .22, .08], W0 + [.13, .06, .08], .0027); P, T = sadelestir(P, T, 2300)
    e = 2e-4; N = unit(np.stack([sdf(P + np.eye(3)[k] * e) - sdf(P - np.eye(3)[k] * e) for k in range(3)], 1))
    l, z, h = (P - W0) @ FING_DIR, (P - W0) @ WIDE, (P - W0) @ PALM_N; avuc = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]) @ PALM_N > 0
    Ps, Ns, UV, Ts, ix, o = [], [], [], [], [], 0
    for k, s in enumerate((avuc, ~avuc)):
        u, inv = np.unique(T[s], return_inverse=True); Ps.append(P[u]); Ns.append(N[u]); Ts.append(inv.reshape(-1, 3) + o); o += len(u); ix.append(u)
        UV.append(np.stack([(k + .02 + .96 * np.clip((z[u] + .066) / .112, 0, 1)) / 2, np.clip((l[u] + .056) / .250, 0, 1)], 1))
    ix = np.concatenate(ix); m = Mesh(np.concatenate(Ps), np.concatenate(Ts), np.concatenate(UV), 'el', N=np.concatenate(Ns)); parca(m, 'el', olcu=(.224, .250)); p, l, z = P[ix], l[ix], z[ix]
    F = uzak(p); d = basp(p); W = {}
    pay = np.exp(-np.maximum(F - F.min(0), 0) / .0022); pay /= pay.sum(0); bp = smooth(.004, -.004, d - F.min(0)) * smooth(.018, .052, l) * smooth(-.012, -.026, z)
    for (n, *_), a, q in zip(PARMAK, q0, pay):
        g = lambda i, b: np.clip(((p - a[i]) @ unit(a[i + 1] - a[max(i - 1, 0)]) + b) / (2 * b), 0, 1)
        k1, k2, k3 = g(0, .011), g(1, .0055), g(2, .0050); q = q * (1 - bp); W[n + '1_r'] = q * (k1 - k1 * k2); W[n + '2_r'] = q * k1 * (k2 - k2 * k3); W[n + '3_r'] = q * k1 * k2 * k3
    t1, t2 = smooth(-.012, .014, (p - BAS[0]) @ unit(BAS[1] - BAS[0])), np.clip(((p - BAS[2]) @ unit(BAS[3] - BAS[1]) + .006) / .012, 0, 1)
    W['bas2_r'] = bp * t1 * t2; W['thumb_r'] = bp * t1 * (1 - t2); s = sum(W.values()); q = np.clip((l + .030) / .060, 0, 1)
    W['wrist_r'] = (1 - s) * np.clip(q * 2 - 1, 0, 1); W['wrist_a_r'] = (1 - s) * (1 - np.abs(q * 2 - 1)); W['fore_r'] = (1 - s) * np.clip(1 - q * 2, 0, 1); m.W = W; return m
