"""Bütün klipler ve glb'ye yazılışları. Duruş dili `durus.py`dedir; kare arası doğrusal okunduğu için ağır klipler seyreltilir."""
from math import sqrt
import numpy as np
import adim, buyu_klip, hamle, kilic_klip
from ag import unit
from durus import HOLD, solve, stick_fix
from iskelet import BONES

STILL = ('hair_t', 'hair_b', 'hair_r', 'hair_l', 'bag')     # bunları çalışma anındaki yaylar sürer
GROUNDED = ('hip', 'leg', 'shi', 'foo')
STRIDES = (6, 5, 4, 3, 2)                                    # seyreltme adımları
LOOSE_ENOUGH = dict(hip=.0007, leg=.0007, shi=.0007, foo=.0014, fin=.012, thu=.02)   # kemik başına izin verilen dördey sapması


def on_foot(weapon):
    x = '' if weapon == 'staff' else '_' + weapon
    return {'idle' + x: adim.idle(weapon), 'step_r' + x: adim.sideways(weapon, 1), 'step_l' + x: adim.sideways(weapon, -1), 'step_b' + x: adim.backward(weapon)} | {kind + x: adim.gait(kind, weapon) for kind in adim.GAITS}


# Birbirinden bağımsız klip aileleri
FAMILIES = {**{'adım ' + w: (on_foot, w) for w in HOLD}, **{f.__name__: (f,) for f in hamle.FAMILIES}, 'oyalanma': (adim.fidgets,), 'büyü': (buyu_klip.clips,), 'kılıç': (kilic_klip.clips,)}


def baked(family):
    """Ailenin klipleri: [(ad, kalça yolu, dördeyler, süre)]."""
    f, *a = FAMILIES[family]; out = []
    for name, (poses, T) in f(*a).items(): r = [solve(stick_fix(q)) for q in poses]; out.append((name, np.array([x for x, _ in r]), quats(np.array([L for _, L in r])), T))
    return out


def quats(Ls):
    """[kare, kemik, 3, 3] → işaret sürekliliği korunan [kare, kemik, 4]."""
    out = np.zeros(Ls.shape[:2] + (4,))
    for i in range(Ls.shape[0]):
        for b in range(Ls.shape[1]):
            R = Ls[i, b]; t = np.trace(R)
            if t > 0: s = sqrt(t + 1) * 2; q = [(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, s / 4]
            else:
                a = int(np.argmax(np.diag(R))); j, k = (a + 1) % 3, (a + 2) % 3; s = sqrt(max(1e-12, 1 + R[a, a] - R[j, j] - R[k, k])) * 2; q = [0, 0, 0, (R[k, j] - R[j, k]) / s]; q[a] = s / 4; q[j] = (R[j, a] + R[a, j]) / s; q[k] = (R[k, a] + R[a, k]) / s
            q = unit(np.array(q))
            out[i, b] = -q if i and q @ out[i - 1, b] < 0 else q
    return out


def thinning(V, loose):
    """Kareler atıldığında doğrusal okumanın sapması `loose` altında kalan en geniş adım."""
    n = len(V) - 1; at = np.arange(n + 1)
    if np.ptp(V, axis=0).max() < loose * .5: return n
    for k in STRIDES:
        if n % k == 0 and max(np.abs(np.interp(at, at[::k], a[::k]) - a).max() for a in V.T) < loose: return k
    return 1


class Pool:
    """Kliplerin bütün verisi tek görünümde durur; aynı diziler (ör. silahtan bağımsız bacaklar) bir kez yazılır."""
    def __init__(s, g):
        s.g, s.seen = g, {}; g.bin += b'\0' * (-len(g.bin) % 4); s.start = len(g.bin); s.view = len(g.g['bufferViews']); g.g['bufferViews'].append(dict(buffer=0, byteOffset=s.start, byteLength=0))

    def put(s, a, kind, **extra):
        key = a.tobytes(), kind
        if key not in s.seen:
            s.g.g['accessors'].append(dict(bufferView=s.view, byteOffset=len(s.g.bin) - s.start, componentType=s.g.F if a.dtype.kind == 'f' else s.g.I16, count=len(a), type=kind) | extra)
            s.g.bin += a.tobytes(); s.g.g['bufferViews'][s.view]['byteLength'] = len(s.g.bin) - s.start; s.seen[key] = len(s.g.g['accessors']) - 1
        return s.seen[key]


def write(g, base, each=map):
    """`each`: aileleri dolaşan map; süreç havuzununki verilirse aynı anda pişerler."""
    g.g['animations'] = []; pool = Pool(g)
    for name, X, Q, T in (c for family in each(baked, FAMILIES) for c in family):
        strict = .25 if name[:3] in ('run', 'wal', 'jog', 'ste') else 1            # basan ayak bir milimetre bile oynamasın
        sm, ch = [], []

        def track(node, path, V, loose, pack, kind, **extra):
            V = V[::thinning(V, loose)]; t = (np.arange(len(V)) / (len(V) - 1) * T).astype('<f4')
            sm.append(dict(input=pool.put(t, 'SCALAR', min=[0], max=[float(t[-1])]), output=pool.put(pack(V), kind, **extra))); ch.append(dict(sampler=len(sm) - 1, target=dict(node=node, path=path)))
        track(base, 'translation', X, .0007 * strict, lambda v: v.astype('<f4'), 'VEC3')
        for b, bone in enumerate(BONES):
            if bone not in STILL: track(base + b, 'rotation', Q[:, b], LOOSE_ENOUGH.get(bone[:3], .003) * (strict if bone[:3] in GROUNDED else 1), lambda v: np.round(v * 32767).astype('<i2'), 'VEC4', normalized=True)
        g.g['animations'].append(dict(name=name, samplers=sm, channels=ch))
