"""Kodun canlandırdığı ışık ve duman levhaları (`isik`, `duman`): köşe rengi ton, alfası evre. Dokuları atlasın alt şeridindedir."""
import numpy as np

from motor import R, SIZE, TAU, spline, unit

WARM, WHITE, LILAC, MINT, ICE = (1, .74, .34), (1, .95, .84), (.80, .72, 1), (.50, 1, .62), (.62, .86, 1)


class Glow:
    """Metre uzayında ağ: konum, üçgen, uv (0..1), ton, evre."""

    def __init__(self, p, f, uv, tint, phase):
        self.p, self.f, self.uv = np.asarray(p, float), np.asarray(f), np.asarray(uv, float)
        self.colour = np.column_stack([np.broadcast_to(np.asarray(tint, float), (len(self.p), 3)), np.mod(np.broadcast_to(np.asarray(phase, float), (len(self.p),)), 1.0001)])


def rect(name, u, v):
    x, y, w, h = R[name]
    return np.column_stack([(x + 1.5 + np.ravel(u) * (w - 3)) / SIZE, (y + 1.5 + np.ravel(v) * (h - 3)) / SIZE])


def _grid(p, uv, tint, phase, face):
    r, c = p.shape[:2]
    i = np.arange(r - 1)[:, None] * c + np.arange(c - 1)
    f = np.concatenate([np.stack([i, i + 1, i + c + 1], -1).reshape(-1, 3), np.stack([i, i + c + 1, i + c], -1).reshape(-1, 3)])
    q = p.reshape(-1, 3)
    n = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]])
    way = np.asarray(face, float)
    if (n @ way if way.ndim == 1 else (n * way[f[:, 0]]).sum(1)).sum() < 0:
        f = f[:, ::-1]
    return Glow(q, f, uv, tint, phase)


def spark(c, size, axis, tint=WHITE, phase=0.0):
    """Tek yüzlü ışık pulu."""
    x = unit(axis)
    y = unit(np.cross(x, (0, 0, 1) if abs(x[2]) < .9 else (0, 1, 0)))
    z, c = np.cross(x, y), np.asarray(c, float)
    p = np.array([[c - y * size - z * size, c - y * size + z * size], [c + y * size - z * size, c + y * size + z * size]])
    return _grid(p, rect('spark', [0, 1, 0, 1], [0, 0, 1, 1]), tint, phase, x)


def beam(path, half, axis, tint=WARM, phase=(0, 1)):
    """Işıktan şerit; yolu izler, yüzü `axis` yönüne bakar."""
    path = np.asarray(path, float)
    t = unit(np.gradient(path, axis=0))
    way = np.broadcast_to(np.asarray(axis, float), t.shape)
    s = unit(np.cross(t, way))
    half = np.broadcast_to(half, (len(path),))[:, None]
    k = np.linspace(0, 1, len(path))
    return _grid(np.stack([path - s * half, path + s * half], 1), rect('beam', np.tile([0, 1], len(path)), np.repeat(k, 2)), tint, np.repeat(np.linspace(*phase, len(path)), 2), np.repeat(way, 2, 0))


def constellation(points, sizes, axis, lift, tint=WARM, thin=.0011):
    """Köşelerinde yıldız olan kırık çizgi, iki yüze de."""
    out, p, x = [], np.asarray(points, float), unit(axis)
    s = np.linspace(0, 1, len(p))
    for side in (1, -1):
        off = x * side * lift
        out += [beam(np.linspace(p[k], p[k + 1], 2) + off, thin, x * side, tint, (s[k], s[k + 1])) for k in range(len(p) - 1)]
        out += [spark(q + off * 1.06, r, x * side, (1, .86, .58), f) for q, r, f in zip(p, sizes, s)]
    return out


def sheet(rows, name, face, tint, phase):
    r, c = rows.shape[:2]
    u, v = np.meshgrid(np.linspace(0, 1, c), np.linspace(0, 1, r))
    return _grid(rows, rect(name, u, v), tint, phase, face)


def ink(around=((.02, .62, 1.25, .040, .105, .058), (-.15, .26, .8, .085, .050, .046), (.36, .82, .9, .060, .070, .038))):
    """Namluyu saran mürekkep dumanının taşıyıcısı; dalgası ve biçimi gölgelendiricidedir."""
    out, n = [], 40
    for q, (y0, y1, turns, r0, r1, w) in enumerate(around):
        t = np.linspace(0, 1, n)
        a, r = TAU * turns * t + 2.4 * q, r0 + (r1 - r0) * np.sin(np.pi * t) ** .8
        c = np.stack([np.sin(a) * r * .55, y0 + (y1 - y0) * t, np.cos(a) * r], 1)
        s = unit(np.stack([-np.sin(a) * .2, .85 + 0 * t, -np.cos(a) * .55], 1))
        ww = (w * np.sin(np.pi * np.clip(t, .001, 1)) ** .7)[:, None]
        out.append(_grid(np.stack([c - s * ww, c, c + s * ww], 1), rect('smoke', np.repeat(t, 3), np.tile([0, .5, 1], n)), (q / 3, 0, 0), np.repeat(t, 3), (1, 0, 0)))
    return out


def write(glb, glows, name, material='isik', translation=None, target=None):
    base = np.cumsum([0] + [len(g.p) for g in glows])
    p = np.concatenate([g.p for g in glows])
    f = np.concatenate([g.f + b for g, b in zip(glows, base)])
    n = np.zeros_like(p)
    t = p[f]
    face = unit(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]))
    for k in range(3):
        n[f[:, k]] = face
    glb.mesh(name, p, n, np.concatenate([g.uv for g in glows]), np.concatenate([g.colour for g in glows]), f, material, None if target is None else (target, n), translation)
