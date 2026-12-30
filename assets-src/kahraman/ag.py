"""Ağ (mesh) araçları: loft, tüp, örtük yüzey ve GLB yazıcı. Birim metre, y yukarı, ileri -z."""
import json, struct, sys
import numpy as np

ATLAS = 2048
METHOD = 6 if '--son' in sys.argv else 1   # WebP sıkıştırma çabası
PPM, SOLE = 500.0, 825.0          # referans ölçeği: piksel/metre ve taban çizgisi
CF, CS, CB = 297.0, 757.0, 1240.0  # 04b: ön, yan, arka görünüşlerin eksenleri


def fx(px): return (CF - px) / PPM
def yy(py): return (SOLE - py) / PPM


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def curve(keys, x):
    """Anahtar noktalardan geçen yumuşak (tekdüze kübik) eğri. keys: [(x, değer | dizi)]"""
    k = sorted(keys, key=lambda e: e[0])
    xs = np.array([e[0] for e in k], float)
    ys = np.array([np.atleast_1d(e[1]) for e in k], float)
    x = np.atleast_1d(np.asarray(x, float))
    h = np.diff(xs)[:, None]
    d = np.diff(ys, axis=0) / h
    m = np.zeros_like(ys)
    m[0], m[-1] = d[0], d[-1]
    same = d[:-1] * d[1:] > 0
    m[1:-1] = np.where(same, 2 * d[:-1] * d[1:] / np.where(same, d[:-1] + d[1:], 1), 0)
    i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)
    t = np.clip((x - xs[i]) / h[i, 0], 0, 1)[:, None]
    hh = h[i]
    r = ((1 + 2 * t) * (1 - t) ** 2 * ys[i] + t * (1 - t) ** 2 * hh * m[i]
         + t * t * (3 - 2 * t) * ys[i + 1] + t * t * (t - 1) * hh * m[i + 1])
    return r[:, 0] if ys.shape[1] == 1 else r


def spline(pts, n):
    """Noktalardan geçen Catmull-Rom eğrisi, yay uzunluğuna göre eşit n örnek."""
    p = np.asarray(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        a, b, c, d = p[i - 1:i + 3]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    q = np.vstack(out + [p[-2:-1]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    return np.stack([np.interp(np.linspace(0, s[-1], n), s, q[:, k]) for k in range(p.shape[1])], 1)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


class Mesh:
    def __init__(s, P, T, UV, part, W=None, N=None):
        s.P, s.T, s.UV, s.part = np.asarray(P, float), np.asarray(T, int).reshape(-1, 3), np.asarray(UV, float), part
        s.W = W or {}
        s.N = normals(s.P, s.T) if N is None else N
        s.ao = np.ones(len(s.P))
        s.grid = None

    def flip(s):
        s.T = s.T[:, ::-1]; s.N = -s.N
        return s

    def mirrored(s):
        m = Mesh(s.P * [-1, 1, 1], s.T[:, ::-1], s.UV.copy(), s.part, {swap(b): w.copy() for b, w in s.W.items()}, s.N * [-1, 1, 1])
        m.ao = s.ao.copy()
        return m


def swap(b):
    return b[:-2] + ('_l' if b.endswith('_r') else '_r') if b[-2:] in ('_r', '_l') else b


def normals(P, T, weld=1e-5):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    _, inv = np.unique(np.round(P / weld).astype(np.int64), axis=0, return_inverse=True)
    inv = inv.ravel()
    acc = np.zeros((inv.max() + 1, 3))
    for k in range(3):
        np.add.at(acc, inv[T[:, k]], n)
    return unit(acc[inv])


def rect_uv(r, u, v):
    """r = (x, y, en, boy) atlas pikseli; v aşağı doğru artar."""
    pad = 5
    return np.stack([(r[0] + pad + u * (r[2] - 2 * pad)) / ATLAS, (r[1] + pad + v * (r[3] - 2 * pad)) / ATLAS], -1)


def grid(P, rect, part, outward=None, even=False):
    """P[satır, sütun, 3]; kapalı yüzeylerde ilk ve son sütun aynı yerdedir."""
    R, C, _ = P.shape
    if even:
        u, v = np.linspace(0, 1, C), np.linspace(0, 1, R)
    else:
        du = np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0) + 1e-6
        dv = np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1) + 1e-6
        u, v = np.r_[0, np.cumsum(du)] / du.sum(), np.r_[0, np.cumsum(dv)] / dv.sum()
    U, V = np.meshgrid(u, v)
    i = np.arange(R * C).reshape(R, C)
    a, b, c, d = i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]
    T = np.concatenate([np.stack([a, d, c], -1).reshape(-1, 3), np.stack([a, c, b], -1).reshape(-1, 3)])
    pts = P.reshape(-1, 3)
    area = np.linalg.norm(np.cross(pts[T[:, 1]] - pts[T[:, 0]], pts[T[:, 2]] - pts[T[:, 0]]), axis=1)
    m = Mesh(pts, T[area > 1e-10], rect_uv(rect, U, V).reshape(-1, 2), part)
    m.grid = (R, C); m.u, m.v = U.ravel(), V.ravel()
    ref = (P - P.mean(1, keepdims=True)).reshape(-1, 3) if outward is None else np.broadcast_to(outward, pts.shape)
    if (m.N * ref).sum() < 0:
        m.flip()
    return m


def frames(path, up):
    """Eğri boyunca burulmayan çerçeve (sağ, üst)."""
    t = unit(np.gradient(path, axis=0))
    r = unit(np.cross(t[0], up)); R = [r]
    for k in range(1, len(path)):
        r = unit(R[-1] - t[k] * (R[-1] @ t[k])); R.append(r)
    R = np.array(R)
    return t, R, np.cross(R, t)


def implicit(f, lo, hi, h):
    """Örtük yüzeyi (f<0 içerisi) yüzey ağları yöntemiyle üçgenler."""
    lo, hi = np.array(lo, float), np.array(hi, float)
    n = np.ceil((hi - lo) / h).astype(int) + 1
    G = np.stack(np.meshgrid(*[lo[k] + h * np.arange(n[k]) for k in range(3)], indexing='ij'), -1)
    F = f(G.reshape(-1, 3)).reshape(n)
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cell = tuple(n - 1)
    acc, cnt = np.zeros(cell + (3,)), np.zeros(cell)
    for a in corners:
        for ax in range(3):
            if a[ax]: continue
            b = list(a); b[ax] = 1
            sa = F[tuple(slice(a[q], n[q] - 1 + a[q]) for q in range(3))]
            sb = F[tuple(slice(b[q], n[q] - 1 + b[q]) for q in range(3))]
            c = (sa < 0) != (sb < 0)
            t = np.where(c, sa / np.where(c, sa - sb, 1), 0)
            p = np.array(a, float) + np.eye(3)[ax] * t[..., None]
            acc += p * c[..., None]; cnt += c
    act = cnt > 0
    idx = -np.ones(cell, int); idx[act] = np.arange(act.sum())
    P = lo + h * (np.argwhere(act) + acc[act] / cnt[act][:, None])
    T = []
    for ax in range(3):
        b, c = (ax + 1) % 3, (ax + 2) % 3
        s0 = [slice(1, n[q] - 1) for q in range(3)]; s0[ax] = slice(0, n[ax] - 1)
        s1 = list(s0); s1[ax] = slice(1, n[ax])
        f0, f1 = F[tuple(s0)], F[tuple(s1)]
        for sgn in (True, False):
            e = np.argwhere(((f0 < 0) & (f1 >= 0)) if sgn else ((f0 >= 0) & (f1 < 0)))
            if not len(e): continue
            e = e + 1; e[:, ax] -= 1
            def at(db, dc):
                q = e.copy(); q[:, b] -= db; q[:, c] -= dc
                return idx[tuple(q.T)]
            q = [at(1, 1), at(0, 1), at(0, 0), at(1, 0)]
            if not sgn: q = q[::-1]
            T += [np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)]
    return P, np.concatenate(T)


def seg_dist(p, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * (b - a), axis=1) - (ra + (rb - ra) * t)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def merge(ms):
    off = np.cumsum([0] + [len(m.P) for m in ms])
    T = np.concatenate([m.T + o for m, o in zip(ms, off)])
    return (np.concatenate([m.P for m in ms]), np.concatenate([m.N for m in ms]), np.concatenate([m.UV for m in ms]),
            np.concatenate([m.ao for m in ms]), T)


class Glb:
    """Az yer tutan GLB: konum float, normal/renk bayt, uv ushort, dönüş short."""
    F, U8, I8, I16, U16, U32 = 5126, 5121, 5120, 5122, 5123, 5125

    def __init__(s):
        s.bin = bytearray()
        s.g = dict(asset={'version': '2.0'}, scene=0, scenes=[{'nodes': []}], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[],
                   materials=[], extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'])

    def acc(s, a, ct, kind, norm=False, target=None, mm=False):
        s.bin += b'\0' * (-len(s.bin) % 4)
        v = dict(buffer=0, byteOffset=len(s.bin), byteLength=a.nbytes)
        if target: v['target'] = target
        if a.ndim == 2 and target == 34962: v['byteStride'] = a.shape[1] * a.itemsize
        s.bin += a.tobytes()
        s.g['bufferViews'].append(v)
        e = dict(bufferView=len(s.g['bufferViews']) - 1, componentType=ct, count=len(a), type=kind)
        if norm: e['normalized'] = True
        if mm: e['min'], e['max'] = np.atleast_1d(a.min(0)).tolist(), np.atleast_1d(a.max(0)).tolist()
        s.g['accessors'].append(e)
        return len(s.g['accessors']) - 1

    def prim(s, P, N, UV, T, mat, C=None, J=None, W=None, UV1=None):
        V = 34962
        n = np.zeros((len(N), 4), np.int8); n[:, :3] = np.round(unit(N) * 127)
        at = dict(POSITION=s.acc(P.astype('<f4'), s.F, 'VEC3', target=V, mm=True), NORMAL=s.acc(n, s.I8, 'VEC3', True, V),
                  TEXCOORD_0=s.acc(np.round(np.clip(UV, 0, 1) * 65535).astype('<u2'), s.U16, 'VEC2', True, V))
        if C is not None: at['COLOR_0'] = s.acc(np.round(np.clip(C, 0, 1) * 255).astype(np.uint8), s.U8, 'VEC4', True, V)
        if UV1 is not None: at['TEXCOORD_1'] = s.acc(UV1.astype('<f4'), s.F, 'VEC2', target=V)
        if J is not None:
            at['JOINTS_0'] = s.acc(J.astype(np.uint8), s.U8, 'VEC4', target=V); at['WEIGHTS_0'] = s.acc(W.astype(np.uint8), s.U8, 'VEC4', True, V)
        big = len(P) > 65535
        return dict(attributes=at, material=mat, indices=s.acc(T.astype('<u4' if big else '<u2').ravel(), s.U32 if big else s.U16, 'SCALAR', target=34963))

    def node(s, parent=None, **k):
        s.g['nodes'].append(k); i = len(s.g['nodes']) - 1
        if parent is None: s.g['scenes'][0]['nodes'].append(i)
        else: s.g['nodes'][parent].setdefault('children', []).append(i)
        return i

    def mesh(s, prims, name):
        s.g['meshes'].append(dict(primitives=prims, name=name)); return len(s.g['meshes']) - 1

    def material(s, name):
        s.g['materials'].append(dict(name=name, doubleSided=True)); return len(s.g['materials']) - 1

    def save(s, path):
        s.g['buffers'] = [dict(byteLength=len(s.bin))]
        g = {k: v for k, v in s.g.items() if v != []}
        j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        s.bin += b'\0' * (-len(s.bin) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(s.bin)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(s.bin), 0x004E4942) + bytes(s.bin))
