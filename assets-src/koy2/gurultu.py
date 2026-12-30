"""Tohumlu üç boyutlu gürültü; hem Blender'ın hem sistemin Python'unda çalışır (yalnız NumPy)."""
from concurrent.futures import ThreadPoolExecutor
import numpy as np

HAVUZ = ThreadPoolExecutor(10)
PAY = 40_000


def bol(f):
    """Uzun nokta dizisini parçalara bölüp koşut hesaplar; sonuç sırası değişmez."""
    def run(p, *a, **k):
        if len(p) <= PAY:
            return f(p, *a, **k)
        parts = list(HAVUZ.map(lambda q: f(q, *a, **k), [p[i:i+PAY] for i in range(0, len(p), PAY)]))
        return tuple(np.concatenate(c) for c in zip(*parts)) if isinstance(parts[0], tuple) else np.concatenate(parts)
    return run


def _hash(i, j, k, seed):
    h = (i*374761393 + j*668265263 + k*2147483647 + seed*1274126177) & 0xffffffff
    h = ((h ^ (h >> 13))*1274126177) & 0xffffffff
    h = ((h ^ (h >> 16))*2246822519) & 0xffffffff
    return (h ^ (h >> 15)) & 0xffffffff


@bol
def value(p, seed=0):
    """Yumuşak değer gürültüsü, 0..1."""
    q = np.floor(p)
    f = (p-q).astype('f4')
    f = f*f*(3-2*f)
    i, j, k = q.astype('i8').T
    out = np.zeros(len(p), 'f4')
    for c in range(8):
        a, b, d = c & 1, c >> 1 & 1, c >> 2
        w = (f[:, 0] if a else 1-f[:, 0])*(f[:, 1] if b else 1-f[:, 1])*(f[:, 2] if d else 1-f[:, 2])
        out += w*(_hash(i+a, j+b, k+d, seed)/4294967295).astype('f4')
    return out


def fbm(p, octaves=4, seed=0, gain=.5):
    total, amp, norm = 0, 1., 0.
    for o in range(octaves):
        total = total+amp*value(p*2.03**o+o*17.3, seed+o)
        norm += amp
        amp *= gain
    return total/norm


def ridge(p, octaves=4, seed=0):
    """Sırtlı gürültü, 0..1; 1 sırt."""
    total, amp, norm = 0, 1., 0.
    for o in range(octaves):
        total = total+amp*(1-np.abs(2*value(p*2.03**o+o*17.3, seed+o)-1))
        norm += amp
        amp *= .5
    return total/norm


@bol
def cells(p, seed=0, keep=1.):
    """En yakın hücre merkezine uzaklık, hücrenin kendi sayısı (0..1) ve ikinci merkeze uzaklık. `keep`ten büyük sayılı hücre boştur."""
    q = np.floor(p).astype('i8')
    near = np.full(len(p), 9., 'f4')
    second = near.copy()
    own = np.zeros(len(p), 'f4')
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                i, j, k = (q+[a, b, c]).T
                h = [_hash(i, j, k, seed+n)/4294967295 for n in range(4)]
                d = np.sqrt(sum((q[:, n]+v+.15+.7*h[n]-p[:, n])**2 for n, v in enumerate((a, b, c)))).astype('f4')
                d[h[3] > keep] = 9
                first = d < near
                second = np.where(first, near, np.minimum(second, d))
                own[first] = h[3][first]
                near = np.where(first, d, near)
    return near, own/keep, second


def smooth(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)
