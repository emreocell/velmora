"""Parça yığını ve ilkel biçimler. Her parça: nokta, üçgen, malzeme adı, damar ekseni. Doku kararı sonra `boya.py`de verilir."""
import copy
import math
from dataclasses import dataclass, field

import numpy as np

Z = np.array([0.0, 0.0, 1.0])


def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-9)


@dataclass
class Part:
    p: np.ndarray
    f: np.ndarray
    kind: str
    grain: np.ndarray = field(default_factory=lambda: np.array([1.0, 0, 0]))
    soft: float = 0.35
    group: str = ''
    whole: bool = False          # görünürlük bütün parça için tek karar
    uv: np.ndarray = None        # verilmişse köşe başına doku; boya dokunmaz
    donor: tuple = None          # ('tile'|'stone', yerel biçim): görünmezse hangi örnekten kopyalanır
    ao: float = 1.0              # kapanma gölgesinin gücü
    occlude: bool = True
    normal: np.ndarray = None    # verilmişse bütün köşelerin normali buna yaklaşır
    tint: np.ndarray = None      # verilmişse köşe başına renk çarpanı


class Pile:
    def __init__(self, seed):
        self.parts, self.rng, self.group = [], np.random.default_rng(seed), ''

    def r(self, a, b):
        return float(self.rng.uniform(a, b))

    def add(self, p, f, kind, **o):
        tri, face = [], []
        for k, q in enumerate(f):
            tri += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
            face += [k] * (len(q) - 2)
        o.setdefault('group', self.group)
        out = o.pop('out', None)
        part = Part(np.asarray(p, float), _face_out(np.asarray(p, float), np.asarray(tri, int), out), kind, **o)
        part.face = np.array(face)
        self.parts.append(part)
        return part

    # --- kutu ve kiriş -------------------------------------------------
    def loft(self, rings, kind, caps=True, **o):
        """Eşit sayıda köşeli halkaları birleştirir; kapaklar düz."""
        n = len(rings[0])
        p = np.concatenate([np.asarray(r, float) for r in rings])
        f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(rings) - 1) for i in range(n)]
        if caps:
            f += [tuple(range(n))[::-1], tuple(range(len(p) - n, len(p)))]
        return self.add(p, f, kind, **o)

    def beam(self, a, b, w, h, up=Z, segs=2, wobble=0.02, kind='wood', **o):
        """a'dan b'ye giden, ortası hafif eğri kiriş; w yana, h `up` yönünde."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        along = unit(b - a)
        side = unit(np.cross(along, up))
        top = np.cross(side, along)
        rings = []
        for k in range(segs + 1):
            t = k / segs
            c = a + (b - a) * t + (side * self.r(-1, 1) + top * self.r(-1, 1)) * wobble * (1 if 0 < k < segs else 0.3)
            sw, sh = w / 2 * self.r(0.93, 1.07), h / 2 * self.r(0.93, 1.07)
            rings.append([c - side * sw - top * sh, c + side * sw - top * sh, c + side * sw + top * sh, c - side * sw + top * sh])
        return self.loft(rings, kind, grain=along, **o)

    def slab(self, face, depth, kind, cuts=1, wobble=0.0, taper=0.0, **o):
        """Ön yüzü dört köşeyle verilen (sol üst, sağ üst, sağ alt, sol alt) parça; `depth` vektörü kadar arkaya iner."""
        tl, tr, br, bl = (np.asarray(q, float) for q in face)
        long = np.linalg.norm(tr - tl) >= np.linalg.norm(bl - tl)
        rings = []
        for k in range(cuts + 1):
            t = k / cuts
            p, q = (tl + (tr - tl) * t, bl + (br - bl) * t) if long else (tl + (bl - tl) * t, tr + (br - tr) * t)
            shift = unit(depth) * self.r(-1, 1) * wobble if 0 < k < cuts else 0
            m = (p + q) / 2
            rings.append([p + shift, q + shift, m + (q - m) * (1 - taper) + depth, m + (p - m) * (1 - taper) + depth])
        return self.loft(rings, kind, grain=unit(tr - tl) if long else unit(bl - tl), **o)

    def block(self, face, depth, kind='stone', round_=0.16, bulge=0.05, **o):
        """Kenarları yuvarlak taş blok: önde içeri çekilmiş yüz, arkasında tam kesit."""
        q = np.asarray(face, float)
        c = q.mean(0)
        out = -unit(depth)
        w = min(np.linalg.norm(q[1] - q[0]), np.linalg.norm(q[3] - q[0]))
        size = np.array([np.linalg.norm(x - c) for x in q])
        inner = c + (q - c) * (1 - round_ * w / size)[:, None] + out * bulge
        ring = [[*_corner(q, i, 0.22)] for i in range(4)]
        ring = np.array([x for pair in ring for x in pair])
        n = len(ring)
        p = np.concatenate([inner, ring, ring + depth])
        f = [(0, 1, 2, 3)]
        for i in range(4):
            j = (i + 1) % 4
            a, b, c2 = 4 + 2 * i, 4 + 2 * i + 1, 4 + 2 * j
            f += [(i, a, b), (i, b, c2, j)]
        f += [(4 + i, 4 + n + i, 4 + n + (i + 1) % n, 4 + (i + 1) % n) for i in range(n)]
        f.append(tuple(4 + n + i for i in range(n))[::-1])
        return self.add(p, f, kind, soft=0.6, **o)

    def grid(self, corner, nu, nv, kind, keep=None, **o):
        """corner(s, t) yüzeyinden ızgara; keep(merkez) yanlışsa hücre açılmaz."""
        p = np.array([corner(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)])
        f = []
        for j in range(nv):
            for i in range(nu):
                q = (j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i)
                if keep is None or keep(p[list(q)]):
                    f.append(q)
        return self.add(p, f, kind, **o)

    # --- taş, kiremit, yaprak -----------------------------------------
    def stone(self, ring, normal, height, inset=0.8, **o):
        """Duvar düzlemindeki çizgiden taşan taş: etek, omuz, kubbe."""
        ring = np.asarray(ring, float)
        n = len(ring)
        c = ring.mean(0)
        normal = unit(normal)
        shoulder = c + (ring - c) * inset + normal * height * self.r(0.88, 1.0)
        p = np.concatenate([ring - normal * 0.02, shoulder, [c + normal * height * self.r(1.0, 1.1)]])
        f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(n + i, n + (i + 1) % n, 2 * n) for i in range(n)]
        o.setdefault('kind', 'stone')
        kind = o.pop('kind')
        return self.add(p, f, kind, soft=0.7, whole=True, donor=('stone', n), out=normal, **o)

    def tile(self, a, b, c, d, normal, arch, lift=0.05, across=4, skirt=True, **o):
        """Yarım yuvarlak kiremit. a, b alt dudak; c, d üst (b ve a tarafı)."""
        a, b, c, d = (np.asarray(x, float) for x in (a, b, c, d))
        up_a, up_b = d + (d - a) * 0.22, c + (c - b) * 0.22
        normal = unit(normal)
        down = unit((a + b) - (c + d))
        t = np.linspace(0, 1, across + 1)[:, None]
        bow = np.sin(np.pi * t) ** 0.8
        chip = np.array([[self.r(-0.02, 0.03)] for _ in t])
        low = a + (b - a) * t + normal * (lift + arch * bow) + down * chip
        top = up_a + (up_b - up_a) * t + normal * (0.012 + arch * 0.75 * bow)
        lip = low - normal * 0.05 - down * 0.012
        p = [top, low, lip]
        n = across + 1
        f = [(k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i) for k in range(2) for i in range(across)]
        flat = len(f)
        if skirt:
            foot = np.array([a, b, up_b, up_a]) - normal * 0.03
            s = 3 * n
            p.append(foot)
            f += [(0, n, s, s + 3), (n - 1, s + 2, s + 1, 2 * n - 1)]
        part = self.add(np.concatenate(p), f, 'tile', grain=down, soft=0.7, whole=True, donor=('tile', across, skirt), out=normal, **o)
        part.f = _face_out(part.p, part.f, normal + down * 0.6)
        if skirt:
            for k, side in ((2 * flat, a - b), (2 * flat + 2, b - a)):
                part.f[k:k + 2] = _face_out(part.p, part.f[k:k + 2], side)
        return part

    def cap(self, a, b, ra, rb, up=Z, across=5, sweep=1.15, **o):
        """Mahya kiremidi: a (açık ağız) ile b arasında yarım boru."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        along = unit(b - a)
        side = unit(np.cross(along, up))
        top = np.cross(side, along)
        ang = np.linspace(-sweep, sweep, across + 1)
        def arc(c, r):
            return np.array([c + side * r * math.sin(x) * 1.05 + top * r * (math.cos(x) - 0.35) for x in ang])
        p = np.concatenate([arc(a, ra), arc(b, rb), arc(a + along * 0.02, ra * 0.78)])
        n = across + 1
        f = [(i, i + 1, n + i + 1, n + i) for i in range(across)] + [(2 * n + i, 2 * n + i + 1, i + 1, i) for i in range(across)]
        part = self.add(p, f, 'tile', grain=along, soft=0.8, whole=True, donor=('cap', across), out=top, **o)
        t = part.p[part.f]
        flip = np.einsum('ij,ij->i', np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), t.mean(1) - (a + b) / 2 - along * 0.5 * np.linalg.norm(b - a)) < 0
        part.f[flip] = part.f[flip][:, ::-1]
        return part

    def tube(self, a, b, r, sides, kind='wood', end=None, squash=1.0, **o):
        a, b = np.asarray(a, float), np.asarray(b, float)
        along = unit(b - a)
        side = unit(np.cross(along, Z if abs(along[2]) < 0.9 else [1, 0, 0]))
        top = np.cross(side, along)
        ang = np.linspace(0, 2 * np.pi, sides, endpoint=False) + self.r(0, 1)
        wob = np.array([self.r(0.9, 1.08) for _ in ang])
        rings = [[c + (side * math.cos(x) + top * math.sin(x) * squash) * r * w for x, w in zip(ang, wob)] for c in (a, b)]
        return self.loft(rings, kind, grain=along, soft=0.7, **o)

    def lathe(self, centre, profile, sides, kind, axis=Z, squash=1.0, **o):
        """profile: (yarıçap, yükseklik) listesi."""
        ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        rings = [[np.asarray(centre) + [r * math.cos(x), r * math.sin(x) * squash, h] for x in ang] for r, h in profile]
        return self.loft(rings, kind, grain=Z, soft=0.8, **o)

    # --- kopya ----------------------------------------------------------
    def copy(self, groups, move, group='kopya', skip=(), flat=False, share=slice(None)):
        """Boyası belli olmuş parçaları başka yere taşır; dokusu aynen gider. flat: yaprak kubbesiz, daha az üçgenle."""
        out = []
        for q in [q for q in self.parts if q.group in groups and q.kind not in skip][share]:
            if flat and q.kind == 'leaf':
                q = flattened(q)
            p = move(q.p)
            g = move(np.array([q.grain, np.zeros(3)]))
            f = q.f[:, ::-1] if getattr(move, 'mirror', False) else q.f
            uv = q.uv[:, ::-1] if getattr(move, 'mirror', False) else q.uv
            out.append(Part(p, f, q.kind, g[0] - g[1], q.soft, group, q.whole, uv, q.donor, q.ao, q.occlude,
                            None if q.normal is None else unit(np.subtract(*move(np.array([q.normal, np.zeros(3)]))))))
        self.parts += out
        return out


def flattened(leaf):
    """Tepe noktası atılmış yaprak: n yerine n-2 üçgen."""
    n = len(leaf.p) - 1
    if len(leaf.f) != n:
        return leaf
    rim = {}
    for f, uv in zip(leaf.f, leaf.uv):
        rim.update(zip(f.tolist(), uv))
    q = copy.copy(leaf)
    q.p = leaf.p[:n]
    q.f = np.array([(0, i, i + 1) for i in range(1, n - 1)])
    q.uv = np.array([[rim[k] for k in f] for f in q.f])
    return q


def clip(poly, d, limit):
    """Çokgenin d yönünde limit çizgisinin berisinde kalan parçası."""
    out = []
    for p, q in zip(poly, np.roll(poly, -1, 0)):
        a, b = p @ d - limit, q @ d - limit
        if a <= 0:
            out.append(p)
        if a * b < 0:
            out.append(p + (q - p) * a / (a - b))
    return np.array(out)


def rounded(poly, n):
    """Köşesi yuvarlatılmış, çevresi n eşit parçaya bölünmüş hücre."""
    q = np.roll(poly, -1, 0)
    ring = np.stack([poly * 0.71 + q * 0.29, poly * 0.29 + q * 0.71], 1).reshape(-1, 2)
    ring = np.vstack([ring, ring[:1]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))]
    t = np.arange(n) * s[-1] / n
    return np.stack([np.interp(t, s, ring[:, i]) for i in (0, 1)], 1)


def _face_out(p, f, out):
    """Kapalı parçada hacmin işaretine, açık yüzeyde verilen yöne göre üçgenleri dışa çevirir."""
    t = p[f] - p.mean(0)
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    if out is None:
        return f[:, ::-1] if np.einsum('ij,ij->', t[:, 0], n) < 0 else f
    f = f.copy()
    back = n @ np.asarray(out, float) < 0
    f[back] = f[back][:, ::-1]
    return f


def _corner(q, i, k):
    """Dörtgenin i. köşesini pahlı iki noktaya böler."""
    a, b, c = q[i - 1], q[i], q[(i + 1) % 4]
    s = k * min(np.linalg.norm(a - b), np.linalg.norm(c - b))
    return b + unit(a - b) * s, b + unit(c - b) * s


def mover(pivot, angle, to, scale=1.0, mirror=False):
    """pivot çevresinde z ekseninde döndürüp `to` noktasına koyar."""
    c, s = math.cos(angle), math.sin(angle)
    m = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]]) @ np.diag([-1.0 if mirror else 1.0, 1, 1]) * scale
    pivot, to = np.asarray(pivot, float), np.asarray(to, float)

    def move(p):
        return (np.asarray(p) - pivot) @ m.T + to
    move.mirror = mirror
    return move
