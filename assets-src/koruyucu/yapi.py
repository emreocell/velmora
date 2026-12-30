"""Koruyucuların ortak ağ takımı: kemikli tüp, üst üste binen plaka, örtük gövde, köşe karartması ve GLB.
Metre; y yukarı, ileri -z. Blender içinde çalışır; boyama ayrı adımdır (resim.py)."""
import os, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'kahraman')]
import numpy as np
import ag
from ag import curve, normals, smooth, spline, unit

OUT = os.path.join(HERE, '..', '..', 'public', 'models', 'koruyucu')
WORK = os.path.join(tempfile.gettempdir(), 'koruyucu-ara')
os.makedirs(WORK, exist_ok=True)
SIDES = (-1, 1)
fast_mode = lambda: '--hizli' in sys.argv   # deneme: köşe karartması yok


class Kit:
    """Parçaları toplar. tint: köşe rengi (doğrusal çarpan); aux: (kor, salınım, tür, yedek)."""
    def __init__(s, bones, seed=7):
        s.names = [b[0] for b in bones]
        s.parent = [-1 if b[1] is None else s.names.index(b[1]) for b in bones]
        s.rest = np.array([b[2] for b in bones], float)
        s.parts = []
        s.rng = np.random.default_rng(seed)

    def R(s, a, b): return s.rng.uniform(a, b)

    def one(s, name, n):
        w = np.zeros((n, len(s.names))); w[:, s.names.index(name)] = 1
        return w

    def chain(s, names, t):
        """t: 0..len-1; komşu iki kemik arasında yumuşak geçiş."""
        t = np.clip(np.atleast_1d(t), 0, len(names) - 1 - 1e-9); i = t.astype(int); f = smooth(0, 1, t - i)
        ix = np.array([s.names.index(n) for n in names]); w = np.zeros((len(t), len(s.names)))
        np.add.at(w, (np.arange(len(t)), ix[i]), 1 - f); np.add.at(w, (np.arange(len(t)), ix[np.minimum(i + 1, len(names) - 1)]), f)
        return w

    def add(s, P, T, UV, w, tint=1., aux=(0, 0, 0, 0), N=None, mesh='govde', part='', solid=True):
        P = np.asarray(P, float); T = np.asarray(T, int); n = len(P)
        if isinstance(w, str): w = s.one(w, n)
        tint = np.broadcast_to(tint, (n, 3)).astype(float)
        N = normals(P, T) if N is None else np.asarray(N, float); flat = np.linalg.norm(N, axis=1) < .5; N = np.where(flat[:, None], unit(P - P.mean(0) + [0, 1e-3, 0]), N)   # sıfır normal ışığı bozar
        s.parts.append(dict(P=P, T=T, UV=np.asarray(UV, float), W=np.broadcast_to(w, (n, len(s.names))).copy(), tint=tint, aux=np.broadcast_to(aux, (n, 4)).astype(float).copy(),
                            N=N, mesh=mesh, part=part, solid=solid))
        return s.parts[-1]

    def count(s): return sum(len(p['T']) for p in s.parts)


class Tube:
    """Omurga boyunca elips kesitli yüzey. Açı 0 yan (sağ), pi/2 üst (çerçevenin n yönü)."""
    def __init__(s, keys, rows=40, up=(0, 1, 0), bones=None, power=2.0):
        k = np.array([q[:5] for q in keys], float)
        fine = spline(k[:, :3], 400); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))]
        at = [d[np.argmin(((fine - p) ** 2).sum(1))] for p in k[:, :3]]; at[0], at[-1] = 0, d[-1]
        s.len = d[-1]; s.s = np.linspace(0, s.len, rows); s.path = np.stack([np.interp(s.s, d, fine[:, i]) for i in range(3)], 1)
        s.t, s.r, s.n = ag.frames(s.path, np.asarray(up, float)); s.n = np.cross(s.r, s.t)
        s.a = curve(list(zip(at, k[:, 3])), s.s); s.b = curve(list(zip(at, k[:, 4])), s.s)
        s.keys_at, s.bones, s.power = np.array(at), bones, power

    def _i(s, q, A):
        q = np.clip(q, 0, s.len); return np.stack([np.interp(q, s.s, A[:, k]) for k in range(3)], -1)

    def at(s, q, ang):
        """Yüzey noktası, dış normal, omurga yönü."""
        q, ang = np.broadcast_arrays(np.asarray(q, float), np.asarray(ang, float))
        c, sn = np.cos(ang), np.sin(ang); e = 2 / s.power
        c, sn = np.sign(c) * np.abs(c) ** e, np.sign(sn) * np.abs(sn) ** e
        a, b = np.interp(np.clip(q, 0, s.len), s.s, s.a), np.interp(np.clip(q, 0, s.len), s.s, s.b)
        r, n, t = s._i(q, s.r), s._i(q, s.n), s._i(q, s.t)
        p = s._i(q, s.path) + (a * c)[..., None] * r + (b * sn)[..., None] * n
        return p, unit((c / np.maximum(a, .01))[..., None] * r + (sn / np.maximum(b, .01))[..., None] * n), unit(t)

    def radius(s, q): return .5 * (np.interp(q, s.s, s.a) + np.interp(q, s.s, s.b))

    def weight(s, kit, q):
        """bones: anahtar noktalara karşılık gelen kemik adları."""
        t = np.interp(np.atleast_1d(q), s.keys_at, np.arange(len(s.keys_at)))
        return kit.chain(s.bones, t)

    def mesh(s, sides=16, uv=(0, 0, 1, 1), tile=None):
        q = np.repeat(s.s, sides + 1); g = np.tile(np.linspace(0, 2 * np.pi, sides + 1), len(s.s))
        P, N, _ = s.at(q, g); i = np.arange(len(q)).reshape(len(s.s), sides + 1)
        a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
        T = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
        f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        if (f * N[T[:, 0]]).sum() < 0: T = T[:, ::-1]
        u, v = g / (2 * np.pi), q / s.len
        return P, T, np.stack([uv[0] + u * (uv[2] - uv[0]), uv[1] + v * (uv[3] - uv[1])], 1), q


# plaka dış çizgileri: her satır (boy, sol yarı en, sağ yarı en); uç asimetrik ve kırık
OUTLINES = [
    [(0, .62, .62), (.30, 1.0, .96), (.64, .80, .86), (1.0, .10, .02)],
    [(0, .70, .60), (.36, .98, 1.0), (.72, .72, .50), (1.0, .02, .16)],
    [(0, .60, .72), (.24, .92, 1.0), (.58, .92, .70), (1.0, .06, .06)],
    [(0, .74, .74), (.42, 1.0, .92), (.78, .46, .66), (1.0, .14, -.04)],
]
COLS = np.array([-1, -.36, .42, 1.])


def plate(kit, root, along, normal, width, length, uv, w, tint=1., glow=0., lift=.18, arch=.22, thick=.09, bend=0., shape=None, kind=0, mesh='govde', sway=0.):
    """Kiremit gibi tek taş: üst yüz, bombe ve dışa dönük kalın kenar. root dipte, along uca doğru."""
    y = unit(along); n = unit(normal - y * np.dot(normal, y)); x = np.cross(y, n)
    o = np.array(OUTLINES[kit.rng.integers(len(OUTLINES)) if shape is None else shape], float); o[1:3, 1:] *= kit.rng.uniform(.88, 1.1, (2, 2)); o[1:3, 0] += kit.rng.uniform(-.05, .05, 2)
    flip = kit.rng.random() < .5; h = width / 2
    if flip: o = o[:, [0, 2, 1]]
    V = np.repeat(o[:, 0], 4); L = np.repeat(o[:, 1], 4); Rr = np.repeat(o[:, 2], 4); U = np.tile(COLS, 4)
    X = np.where(U < 0, U * L, U * Rr) * h; Y = V * length
    Z = arch * h * (1 - U ** 2) * (1 - .55 * V) + lift * length * V ** 1.5 - bend * length * np.maximum(V - .45, 0) ** 2 + .04
    P = root + X[:, None] * x + Y[:, None] * y + Z[:, None] * n
    i = np.arange(16).reshape(4, 4); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    T = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); N = normals(P, T)
    if (N @ n).mean() < 0: T = T[:, ::-1]; N = -N
    ring = np.r_[i[:, 0], i[3, 1:3], i[::-1, 3]]; m = len(ring)   # kenar: üst sınırın aşağı inen kopyası
    side = unit(P[ring] - (root + y * length * .4 + n * .1)); side = unit(side - n * (side @ n)[:, None])
    E = P[ring] - n * thick - side * thick * .25
    P2 = np.vstack([P, P[ring] + side * thick * .12 - n * thick * .18, E]); j = 16 + np.arange(m - 1)
    Q = np.concatenate([np.stack([j, j + 1, j + 1 + m], 1), np.stack([j, j + 1 + m, j + m], 1)])
    f = np.cross(P2[Q[:, 1]] - P2[Q[:, 0]], P2[Q[:, 2]] - P2[Q[:, 0]])
    if (f * side[np.r_[:m - 1, :m - 1]]).sum() < 0: Q = Q[:, ::-1]
    N2 = np.vstack([N, unit(side + n * .75), unit(side - n * .25)])
    x0, y0, x1, y1 = uv; pad = .012 * (x1 - x0)
    uu = x0 + pad + (U * .5 + .5) * (x1 - x0 - 2 * pad); vv = y0 + pad + V * (y1 - y0 - 2 * pad)
    UV = np.stack([np.r_[uu, uu[ring], uu[ring]], np.r_[vv, vv[ring], vv[ring]]], 1)
    shade = np.r_[np.ones(16), np.full(m, 1.12), np.full(m, .62)]
    aux = np.zeros((len(P2), 4)); aux[:, 0] = glow * np.r_[np.maximum(0, 1 - V * 2.4) ** 2 * .30, np.full(m, .22), np.full(m, 1.)]; aux[:, 1] = sway; aux[:, 2] = kind
    kit.add(P2, np.vstack([T, Q]), UV, w, np.outer(shade, np.ones(3)) * tint, aux, N2, mesh)


def spike(kit, root, along, normal, width, length, uv, w, tint=1., glow=0., bend=.25, flat=.55, rows=5):
    """Sırtı keskin, eğilerek incelen taş diken: baklava kesitli."""
    y = unit(along); n = unit(normal - y * np.dot(normal, y)); x = np.cross(y, n); v = np.linspace(0, 1, rows); h = width / 2
    g = np.array([(-1, 0), (-.25, .9), (.25, .9), (1, 0), (.0, -.6)]); r = (.62 + .5 * np.sin(np.pi * np.minimum(v * 1.35, 1)) - .12) * (1 - v ** 2.2) + .012
    C = root + v[:, None] * length * y + (bend * length * v ** 2)[:, None] * n
    P = (C[:, None] + (r[:, None] * h)[..., None] * (g[:, 0][None, :, None] * x + flat * g[:, 1][None, :, None] * n)).reshape(-1, 3)
    m = len(g); i = np.arange(rows * m).reshape(rows, m); nx = np.roll(i, -1, 1)
    T = np.concatenate([np.stack([i[:-1], nx[:-1], nx[1:]], -1).reshape(-1, 3), np.stack([i[:-1], nx[1:], i[1:]], -1).reshape(-1, 3)])
    N = normals(P, T); C2 = np.repeat(C, m, 0)
    if (N * (P - C2)).sum() < 0: T = T[:, ::-1]; N = -N
    x0, y0, x1, y1 = uv; U = np.tile([.02, .38, .62, .98, .5], rows); V = np.repeat(v, m)
    aux = np.zeros((len(P), 4)); aux[:, 0] = glow * (1 - V) ** 2
    kit.add(P, T, np.stack([x0 + U * (x1 - x0), y0 + (.02 + .96 * V) * (y1 - y0)], 1), w, np.outer(np.tile([1, 1, 1, 1, .6], rows), np.ones(3)) * tint, aux, N)


def weld(P, T, target=None, smoothing=2):
    """Örtük yüzeyi yumuşatıp üçgen sayısını indirir."""
    import bpy
    me = bpy.data.meshes.new('x'); me.from_pydata(P.tolist(), [], T.tolist()); o = bpy.data.objects.new('x', me); bpy.context.collection.objects.link(o)
    if smoothing: s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = smoothing
    if target: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, target / len(T))
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
    p = np.array([v.co[:] for v in e.vertices]); t = np.array([f.vertices[:] for f in e.loop_triangles])
    bpy.data.objects.remove(o)
    return p, t


def seam_split(P, T, N, uv):
    """uv(P) -> (n,2), u çevresel 0..1: dikişten geçen üçgenlerin köşelerini çoğaltır."""
    UV = uv(P); P, N, UV, T = list(P), list(N), list(UV), T.copy(); made = {}
    for f in T:
        u = [UV[k][0] for k in f]
        if max(u) - min(u) > .5:
            for q in range(3):
                if u[q] < .5:
                    k = f[q]
                    if k not in made: made[k] = len(P); P.append(P[k]); N.append(N[k]); UV.append(np.array([UV[k][0] + 1, UV[k][1]]))
                    f[q] = made[k]
    return np.array(P), T, np.array(N), np.array(UV)


def carve(kit, field, lo, hi, h, target, out, rect, span, bone, tint, height=0., seed=4, chisel=.05, box=None, upright=False):
    """Örtük başı ağa çevirir. Atlas: u alttan tepeye açı (iki yan ortak), v burundan enseye. span: z aralığı.
    upright: insan yüzü; u önden arkaya açı (height eksenin z'si), v tepeden çeneye."""
    P, T = ag.implicit(lambda p: field(p) + (facets(p, box or (lo, hi), seed, chisel) if chisel else 0), lo, hi, h); P, T = weld(P, T, target, 1)
    N = normals(P, T); u = np.arctan2(np.abs(P[:, 0]), -(P[:, 1] - height)) / np.pi; v = np.clip((P[:, 2] - span[0]) / (span[1] - span[0]), 0, 1); x0, y0, x1, y1 = rect
    if upright: u, v = np.arctan2(np.abs(P[:, 0]), height - P[:, 2]) / np.pi, np.clip((span[1] - P[:, 1]) / (span[1] - span[0]), 0, 1)
    if (np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]) * (P[T[:, 0]] - P.mean(0))).sum() < 0: T = T[:, ::-1]; N = -N
    kit.add(out(P), T, np.stack([x0 + u * (x1 - x0), y0 + v * (y1 - y0)], 1), bone, tint, N=out(N) - out(np.zeros(3)), part='bas')


def facets(p, box, seed, amp, n=150):
    """Yontu izi: her hücre kendi düzlemiyle hafif eğilir."""
    r = np.random.default_rng(seed); q = np.abs(p * [1, 0, 0]) + p * [0, 1, 1]; c = r.uniform(np.array(box[0]) * [0, 1, 1], box[1], (n, 3)); g = r.normal(size=(n, 3)) * amp * 2; i = np.empty(len(q), int)
    for a in range(0, len(q), 20000): i[a:a + 20000] = np.argmin(((q[a:a + 20000, None] - c) ** 2).sum(2), 1)
    return np.clip(((q - c[i]) * g[i]).sum(1), -amp, amp)


def eyes(kit, out, at, radius, eye, skin, lid, cover=(.50, .35), tilt=(-13, -4), tints=(.92, .8), glow=1., bones=('kapak_n', 'kapak_p')):
    """Işıyan göz, tam kabuk üst kapak ve sabit alt kapak. skin: kapağın boyandığı atlas noktası."""
    turn = lambda v: out(v) - out(np.zeros(3)); radius = np.asarray(radius, float)
    A, B = np.meshgrid(np.linspace(-.5, .5, 9) * np.pi, np.linspace(0, np.pi, 9)); i = np.arange(81).reshape(9, 9); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel(); A, B = A.ravel(), B.ravel()
    Q = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); ball = lambda a, b, up=1: np.stack([np.cos(a) * np.sin(b), up * np.cos(b), np.sin(a) * np.sin(b)], 1)
    for s in SIDES:
        side = np.array([s, 1, 1]); f = Q if s > 0 else Q[:, ::-1]; n = ball(A, B)
        kit.add(out((n * radius + at) * side), f, np.stack([eye[0] + (A / np.pi + .5) * (eye[2] - eye[0]), eye[1] + B / np.pi * (eye[3] - eye[1])], 1), 'bas', 1., (glow, 0, .5, 0), turn(n * side))
        for k, up in enumerate((1, -1)):
            t = np.radians(tilt[k]); L = ball(A * (2 if up > 0 else 1), B * cover[k], up); L = np.stack([L[:, 0], L[:, 1] * np.cos(t) - L[:, 2] * np.sin(t), L[:, 1] * np.sin(t) + L[:, 2] * np.cos(t)], 1)
            kit.add(out((L * radius * 1.16 + at) * side), f if up > 0 else f[:, ::-1], np.stack([skin[0] + .02 * A / np.pi, skin[1] + .01 * B], 1), bones[s > 0] if up > 0 else 'bas', np.asarray(lid) * tints[k], N=turn(L * side))


def arcs(g, root, rect):
    """Kırık mühür yayları: kalın, kenarı pahlı şerit; iç ve dış yüzünde oyma çizgiler."""
    x0, y0, x1, y1 = rect
    for name, span, seedling in (('muhur0', 1.75, 1), ('muhur1', .95, 2), ('muhur2', .42, 3)):
        a = np.linspace(-span / 2, span / 2, max(4, int(span * 13))); prof = np.array([(.90, -.11), (.90, .11), (.93, .14), (1.07, .14), (1.10, .11), (1.10, -.11), (1.07, -.14), (.93, -.14), (.90, -.11)])
        cut = .05 * np.sin(np.arange(9) * 2.4 + seedling); A = a[:, None] + np.where(np.abs(a)[:, None] > span / 2 - 1e-6, np.sign(a)[:, None] * cut[None], 0); rr, yy = prof[:, 0][None], prof[:, 1][None]
        P = np.stack([np.sin(A) * rr, np.broadcast_to(yy, A.shape), -np.cos(A) * rr], -1); U = np.array([.0, .46, .5, .5, .54, 1, .5, .5, 0])[None] * np.ones_like(A); V = (A / 1.9 + .5); n, m = A.shape
        i = np.arange(n * m).reshape(n, m); q, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel(); T = [np.stack([q, b, c], 1), np.stack([q, c, d], 1)]
        P = P.reshape(-1, 3); UV = np.stack([x0 + U.ravel() * (x1 - x0), y0 + np.clip(V.ravel(), 0, 1) * (y1 - y0)], 1)
        for e in (0, n - 1):   # kırık uç
            k = len(P); P = np.vstack([P, P[i[e, :-1]]]); UV = np.vstack([UV, np.tile([x0 + .5 * (x1 - x0), y0 + .02], (m - 1, 1))]); f = np.arange(1, m - 2); T.append(np.stack([np.full(len(f), k), k + f, k + f + 1], 1))
        T = np.concatenate(T); N = normals(P, T, 1e-9)
        for f in T:
            if np.dot(np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]), P[f].mean(0) - unit(P[f].mean(0) * [1, 0, 1]) * 1.0) < 0: f[1], f[2] = f[2], f[1]
        g.node(root, name=name, mesh=g.mesh([g.prim(P, normals(P, T, 1e-9), UV, T, 0)], name))


def bake(kit, reach=1.6, rays=18, floor=True):
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    solid = [p for p in kit.parts if p['solid']]; off = np.cumsum([0] + [len(p['P']) for p in solid])
    P, T = np.concatenate([p['P'] for p in solid]), np.concatenate([p['T'] + o for p, o in zip(solid, off)])
    tree = BVHTree.FromPolygons([Vector(p) for p in P], T.tolist()); cast = tree.ray_cast
    k = np.arange(rays) + .5; z = 1 - k / rays; r = np.sqrt(1 - z * z); f = k * 2.39996; D = np.stack([r * np.cos(f), r * np.sin(f), z], 1)
    for p in kit.parts:
        n = p['N']; a = unit(np.cross(n, np.where(np.abs(n[:, 2:]) < .9, [[0, 0, 1.]], [[1., 0, 0]]))); b = np.cross(n, a); o = p['P'] + n * .03
        dirs = a[:, None] * D[None, :, :1] + b[:, None] * D[None, :, 1:2] + n[:, None] * D[None, :, 2:]; ao = np.empty(len(o))
        for i in range(len(o)):
            v = Vector(o[i]); occ = 0.
            for d in dirs[i]:
                h = cast(v, Vector(d), reach)[3]
                if h is not None: occ += 1 - h / reach
            ao[i] = 1 - occ / rays
        p['ao'] = ao * (smooth(-.6, 1.6, p['P'][:, 1]) * .35 + .65 if floor else 1)


def save(kit, name, limit, meshes=('govde',), extra=None):
    """Köşe karartması renge işlenir: çukur laciverte döner, siyahlaşmaz."""
    g = ag.Glb(); root = g.node(name=name); base = len(g.g['nodes']); nb = len(kit.names)
    for b, p, r in zip(kit.names, kit.parent, kit.rest): g.g['nodes'].append(dict(name=b, translation=(r - (kit.rest[p] if p >= 0 else 0)).round(5).tolist()))
    for i, p in enumerate(kit.parent): g.g['nodes'][root if p < 0 else base + p].setdefault('children', []).append(base + i)
    ibm = np.tile(np.eye(4), (nb, 1, 1)); ibm[:, 3, :3] = -kit.rest
    g.g['skins'] = [dict(joints=[base + i for i in range(nb)], skeleton=base, inverseBindMatrices=g.acc(ibm.reshape(-1, 16).astype('<f4'), g.F, 'MAT4'))]
    total = 0; deep = np.array([.40, .35, .52])
    for m in meshes:
        ps = [p for p in kit.parts if p['mesh'] == m]
        if not ps: continue
        off = np.cumsum([0] + [len(p['P']) for p in ps]); cat = lambda k: np.concatenate([p[k] for p in ps])
        T = np.concatenate([p['T'] + o for p, o in zip(ps, off)]); ao = np.clip(cat('ao'), 0, 1)[:, None]
        C = np.ones((off[-1], 4)); shade = smooth(.08, .92, ao); C[:, :3] = np.clip(cat('tint') * (deep + (1 - deep) * shade) * (.55 + .45 * shade), 0, 2) / 2   # 0.5 = nötr
        W = cat('W'); J = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, J, 1); w = np.floor(w / w.sum(1, keepdims=True) * 255 + .5); w[:, 0] += 255 - w.sum(1)
        prim = g.prim(cat('P'), cat('N'), cat('UV'), T, g.material(m), C, np.where(w > 0, J, 0), w)
        prim['attributes']['_AUX'] = g.acc(np.round(np.clip(cat('aux'), 0, 1) * 255).astype(np.uint8), g.U8, 'VEC4', True, 34962)
        g.node(root, name=m, mesh=g.mesh([prim], m), skin=0); total += len(T); print(f'{m}: {len(T)} üçgen, {off[-1]} köşe')
    if extra: extra(g, root)
    path = os.path.join(OUT, name + '.glb'); g.save(path); size = os.path.getsize(path)
    print(f'{name}: {total} üçgen, {size / 1e6:.2f} MB'); assert fast_mode() or total <= limit and size < 6e6


def dump(kit, name, parts):
    """Kendi atlas adası olan parçaların konum ve normali: boyacı yüzeyi üç boyutta okur."""
    ps = [p for p in kit.parts if p['part'] in parts]; off = np.cumsum([0] + [len(p['P']) for p in ps])
    np.savez(os.path.join(WORK, name + '.npz'), P=np.concatenate([p['P'] for p in ps]), N=np.concatenate([p['N'] for p in ps]), UV=np.concatenate([p['UV'] for p in ps]),
             T=np.concatenate([p['T'] + o for p, o in zip(ps, off)]), pid=np.concatenate([np.full(len(p['T']), parts.index(p['part'])) for p in ps]), ao=np.concatenate([p['ao'] for p in ps]))
