"""Her üçgenin dokusu: hedef kamera görüyorsa resmin kendisi, görmüyorsa aynı cinsten boyanmış bir örnek ya da malzeme alanı."""
import numpy as np

import atlas
from kamera import EYE, project

EDGE_DOT, FLANK_DOT = 0.1, 0.2
SHADE = np.array([0.50, 0.36, 0.42])     # kapanma gölgesinin rengi: mor-kahve
FLAT = ('plaster', 'mortar', 'glass')                        # öne taşan pencere ve bitkinin boyası bu düzleme basılmaz
FALLBACK = {'tile': 'under', 'leaf': 'moss', 'log': 'wood'}


BRIGHT_SHARE = 0.75                        # örneklerin en aydınlık bu kadarı kopyalanır
GREEN_LIMIT, BLOOM_LIMIT = 0.05, 0.03      # örnekte yosun, taşta çiçek payı
IVY_LIMIT = 0.12                           # üstüne bu kadar yaprak basılan taş boyasını örnekten alır


class Picture:
    """Hedef resmin parçaya düşen pikselleri: yosunlu, çiçekli ya da karanlık örnek kopyalanmaz."""
    SPOTS = np.array([[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [3, 3, 1], [1, 3, 3], [3, 1, 3]], float)

    def __init__(self, rgb):
        self.rgb = rgb

    def look(self, q):
        t = q.uv * atlas.SIZE / atlas.SCALE + atlas.CROP
        at = np.einsum('kc,fcd->kfd', self.SPOTS / self.SPOTS.sum(1, keepdims=True), t).reshape(-1, 2).astype(int)
        h, w = self.rgb.shape[:2]
        r, g, b = self.rgb[at[:, 1].clip(0, h - 1), at[:, 0].clip(0, w - 1)].T
        q.dim = float(np.percentile(0.21 * r + 0.72 * g + 0.07 * b, 20))
        q.green = float(((g > r * 1.02) & (g > b * 1.4)).mean())
        q.bloom = float((((r > 0.7) & (g < r * 0.55) & (b < r * 0.4)) | ((b > g * 1.2) & (b > r * 1.03)) | ((r > 0.88) & (np.minimum(g, b) > 0.8))).mean())

    def choose(self, pool):
        clean = [d for d in pool if d.green < GREEN_LIMIT and (d.kind == 'tile' or d.bloom < BLOOM_LIMIT)] or pool
        return sorted(clean, key=lambda d: -d.dim)[:max(3, round(len(clean) * BRIGHT_SHARE))]


def corners(part):
    return part.p[part.f]


def face_normals(t):
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def visibility(part, cast, reach=0.72):
    """Üçgen başına 0..1: ortası, köşeleri ve kenar ortalarından göze açık olanların payı."""
    t = corners(part)
    c = t.mean(1)
    points = np.stack([c, *(c + (t[:, i] - c) * reach for i in range(3)), *(c + ((t[:, i] + t[:, i - 1]) / 2 - c) * reach for i in range(3))], 1)
    free = np.array([[cast(p) for p in row] for row in points], float)
    return free.mean(1)


def paint(parts, cast, rng, clear=None, picture=None):
    donors = {}
    for q in parts:
        if q.uv is not None:
            continue
        t = corners(q)
        n = face_normals(t)
        view = EYE - t.mean(1)
        dot = np.einsum('ij,ij->i', n, view / np.linalg.norm(view, axis=1, keepdims=True))
        seen = visibility(q, cast)
        area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
        q.uv = np.zeros((len(q.f), 3, 2))
        q.live = np.zeros(len(q.f), bool)
        if q.whole:
            front = np.abs(dot) > 0.15 if q.kind == 'leaf' else dot > 0.15
            weight = (area * front).sum()
            share = (seen * area * front).sum() / weight if weight > 0.25 * area.sum() else 0.0
            q.share = share
            q.live[:] = share > {'leaf': 0.3, 'stone': 0.55}.get(q.kind, 0.62)
            if clear and q.kind == 'stone' and q.live.any():
                q.live[:] = (visibility(q, clear) * area * front).sum() / weight > 0.7
        else:
            facing = np.abs(dot) > 0.02 if q.kind in ('straw', 'leaf') else dot > EDGE_DOT
            q.live = (_by_face(q, facing) >= 0.99) & (not getattr(q, 'unseen', False))
            q.live &= _by_face(q, seen) >= 0.5
            if clear and q.kind in FLAT:
                q.live &= _by_face(q, visibility(q, clear, 0.97)) > 0.99
        uv = np.stack(atlas.target_uv(*np.moveaxis(project(t), -1, 0)), -1)
        q.uv[q.live] = uv[q.live]
        if q.donor and q.donor[0] == 'stone' and q.live.all():
            _fold_flank(q, dot)
        if picture and q.whole and q.live.all():
            picture.look(q)
            if q.kind == 'stone' and (q.bloom > BLOOM_LIMIT or q.green > IVY_LIMIT):
                q.live[:] = False
        if q.whole and q.live.all() and q.donor and q.share > (0.72 if q.kind == 'tile' else 0.9) and getattr(q, 'sample', True):
            donors.setdefault(q.donor[:1] if q.donor[0] == 'stone' else q.donor, []).append(q)
    if picture:
        donors = {key: picture.choose(pool) for key, pool in donors.items()}
        print('örnek', {key: len(pool) for key, pool in donors.items()}, flush=True)
    for q in parts:
        if not hasattr(q, 'live') or q.live.all():
            continue
        if q.donor and _borrow(q, donors, rng):
            continue
        _swatch(q, FALLBACK.get(q.kind, q.kind), rng)
    return donors


def _by_face(q, value):
    """Dörtgenin iki üçgeni aynı kararı alır; yoksa yüzeyde testere dişi kalır."""
    if not hasattr(q, 'face') or len(q.face) != len(q.f):
        return value.astype(float)
    return (np.bincount(q.face, value) / np.bincount(q.face))[q.face]


def _fold_flank(q, dot):
    """Taşın göze ters yanağı komşunun pikseline düşer; oraya taşın kendi yüzü aynalanır."""
    n = q.donor[1]
    uv = _vertex_uv(q)
    folded = uv.copy()
    folded[:n] = uv[n:2 * n] + (uv[2 * n] - uv[n:2 * n]) * 0.35
    away = dot < FLANK_DOT
    q.uv[away] = folded[q.f[away]]


def _borrow(q, donors, rng):
    key = q.donor[:1] if q.donor[0] == 'stone' else q.donor
    pool = donors.get(('tile', 4, True) if q.donor[0] == 'tile' else key)
    if q.donor[0] == 'cap':
        return _cap_from(q, donors, rng)
    if not pool:
        return False
    if q.donor[0] == 'stone':
        _stone_from(q, pool, rng)
    elif q.donor[0] == 'tile':
        _tile_from(q, pool, rng)
    else:
        d = pool[rng.integers(len(pool))]
        if d.uv.shape != q.uv.shape:
            return False
        q.uv = d.uv.copy()
    return True


def _vertex_uv(d):
    out = np.zeros((len(d.p), 2))
    out[d.f.ravel()] = d.uv.reshape(-1, 2)
    return out


def _cap_from(q, donors, rng):
    """Görünmeyen mahya kapağı boyasını bir kiremitten alır: ağız dudağa, arka üst kenara gelir."""
    pool = donors.get(('tile', 4, True))
    if not pool:
        return False
    d = pool[rng.integers(len(pool))]
    uv, n = _vertex_uv(d), q.donor[1] + 1
    rows = [uv[5:10], uv[0:5], uv[10:15]]
    t = np.linspace(0, 4, n)
    out = np.concatenate([np.stack([np.interp(t, range(5), r[:, 0]), np.interp(t, range(5), r[:, 1])], 1) for r in rows])
    q.uv = out[q.f]
    return True


def _stone_from(q, pool, rng):
    """Çizgileri açıya göre eşler: örnek taşın boyası yeni taşın sınırına oturur."""
    size = lambda s: np.linalg.norm(np.ptp(s.p, 0))
    ranked = sorted(pool, key=lambda d: abs(size(d) - size(q)) + rng.uniform(0, 0.35))
    d = ranked[0]
    n, m = q.donor[1], d.donor[1]
    uv = _vertex_uv(d)
    centre, turn = uv[2 * m], rng.integers(0, 2) * np.pi
    def outline(base, a):
        rel = uv[base:base + m] - centre
        ang = np.unwrap(np.arctan2(rel[:, 1], rel[:, 0]))
        order = np.argsort(ang % (2 * np.pi))
        ang, rel = ang[order] % (2 * np.pi), rel[order]
        ang = np.concatenate([[ang[-1] - 2 * np.pi], ang, [ang[0] + 2 * np.pi]])
        rel = np.concatenate([rel[-1:], rel, rel[:1]])
        a %= 2 * np.pi
        return centre + np.array([np.interp(a, ang, rel[:, 0]), np.interp(a, ang, rel[:, 1])]) * 0.97
    c = q.p[2 * n]
    normal = np.cross(q.p[1] - q.p[0], q.p[2] - q.p[0])
    normal /= np.linalg.norm(normal)
    right = np.cross([0, 0, 1.0], normal)
    if np.linalg.norm(right) < 0.1:
        right = np.array([1.0, 0, 0])
    right /= np.linalg.norm(right)
    up = np.cross(normal, right)
    vertex = np.zeros((2 * n + 1, 2))
    vertex[2 * n] = centre
    for i in range(n):
        r = q.p[i] - c
        a = np.arctan2(-(r @ up), r @ right) + turn
        vertex[i], vertex[n + i] = outline(0, a), outline(m, a)
    q.uv = vertex[q.f]


def _tile_from(q, pool, rng):
    """Üst ve dudak halkalarını örnek kiremitten aralayarak alır."""
    d = pool[rng.integers(len(pool))]
    uv = _vertex_uv(d)
    n, m = q.donor[1] + 1, d.donor[1] + 1
    flip = rng.random() < 0.5
    out = np.zeros((len(q.p), 2))
    for ring in range(3):
        src = uv[ring * m:(ring + 1) * m]
        t = np.linspace(0, m - 1, n)
        i = np.minimum(t.astype(int), m - 2)
        row = src[i] + (src[i + 1] - src[i]) * (t - i)[:, None]
        out[ring * n:(ring + 1) * n] = row[::-1] if flip else row
    if len(q.p) > 3 * n:
        out[3 * n:] = np.array([out[n], out[2 * n - 1], out[n - 1], out[0]])
    q.uv = out[q.f]


def _swatch(q, name, rng):
    """Yerel eksenlerde kutu izdüşümü; damar yatay eksende."""
    x, y, w, h, ppm = atlas.SWATCH[name]
    g = q.grain / np.linalg.norm(q.grain)
    helper = np.array([0, 0, 1.0]) if abs(g[2]) < 0.8 else np.array([1.0, 0, 0])
    b = np.cross(helper, g)
    b /= np.linalg.norm(b)
    c = np.cross(g, b)
    t = corners(q)
    n = np.abs(face_normals(t) @ np.stack([g, b, c], 1))
    for axis in range(3):
        pick = ~q.live & (n.argmax(1) == axis)
        if not pick.any():
            continue
        u_axis, v_axis = ((g, c), (g, b))[axis - 1] if axis else (b, c)
        if name == 'straw':
            u_axis, v_axis = v_axis, u_axis
        co = np.stack([t[pick] @ u_axis, t[pick] @ v_axis], -1) * ppm
        lo, size = co.reshape(-1, 2).min(0), np.ptp(co.reshape(-1, 2), 0)
        room = np.array([w - 6, h - 6])
        scale = np.minimum(1, room / np.maximum(size, 1e-6))
        shift = rng.uniform(0, 1, 2) * (room - size * scale)
        q.uv[pick] = ((co - lo) * scale + shift + [x + 3, y + 3]) / atlas.SIZE


def occlusion(parts, ray_cast, rng, rays=20, reach=1.3):
    """Köşe başına renkli kapanma gölgesi; resimden gelen yüzler gölgesini zaten taşır."""
    z = (np.arange(rays) + 0.5) / rays
    a = np.arange(rays) * 2.399963
    local = np.stack([np.sqrt(1 - z) * np.cos(a), np.sqrt(1 - z) * np.sin(a), np.sqrt(z)], 1)
    for q in parts:
        q.color = np.ones((len(q.f), 3, 3))
        live = getattr(q, 'live', None)
        copied = live is None
        todo = np.ones(len(q.f), bool) if copied else ~live
        if not todo.any():
            continue
        n = q.normals
        cache = {}
        for f in np.nonzero(todo)[0]:
            for k in range(3):
                i = q.f[f, k]
                key = (i, *np.round(n[f, k], 1))
                if key not in cache:
                    m = n[f, k]
                    side = np.cross(m, [0.31, 0.77, 0.55])
                    side /= np.linalg.norm(side)
                    basis = np.stack([side, np.cross(m, side), m])
                    d = local @ basis
                    o = q.p[i] + m * 0.03
                    hit = sum(ray_cast(o, v, reach) for v in d) / rays
                    cache[key] = hit
                strength = q.ao * (0.4 if copied else 0.8)
                q.color[f, k] = 1 - (1 - SHADE) * min(1.0, cache[key] * strength * 1.15)


def tint(parts):
    for q in parts:
        if q.tint is not None:
            q.color *= q.tint[q.f]


def normals(parts):
    """Yüz ve yumuşak normalin karışımı; `soft` büyüdükçe yüzey yuvarlanır."""
    for q in parts:
        t = corners(q)
        w = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        length = np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 1e-9)
        face = w / length
        if q.kind in ('leaf', 'straw') and q.normal is not None:
            face = np.where((face @ q.normal)[:, None] < 0, -face, face)
        key = np.round(q.p, 4)
        _, same = np.unique(key, axis=0, return_inverse=True)
        same = same.ravel()
        acc = np.zeros((same.max() + 1, 3))
        for k in range(3):
            np.add.at(acc, same[q.f[:, k]], face * length)
        acc /= np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-9)
        smooth = acc[same][q.f]
        if q.normal is not None:
            smooth = smooth * 0.35 + q.normal * 0.65
        n = face[:, None] * (1 - q.soft) + smooth * q.soft
        q.normals = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
