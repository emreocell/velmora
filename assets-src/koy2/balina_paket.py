"""Camsırt'ı paketler: deri, göz, kapak, ip, şişe ve iskelet -> public/models/camsirt/camsirt.glb
python -B assets-src/koy2/balina_paket.py && node assets-src/sikistir.mjs public/models/camsirt/camsirt.glb"""
import sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from balina_bicim import BURUN, GOZ_S, GOZ_Z, KOL, KARIN, egim, egri, kesit, yuzey
from glb import Glb, birles, ring_mesh
from gurultu import smooth

WORK, DEST = Path('shots/koy2/calis'), Path('public/models/camsirt/camsirt.glb')
NEAR_LIMIT, FAR_LIMIT = 45_000, 9_000
rng = np.random.default_rng(83)

#         ad, üst, s, x, z  (yontu ölçüsünde; `s` burundan uzaklık)
BONES = [('kok', None, 15, 0, 2.6), ('gogus', 'kok', 13, 0, 2.8), ('bas', 'gogus', 9.4, 0, 2.6), ('bel', 'kok', 18.5, 0, 2.6), ('sagri', 'bel', 23.5, 0, 2.2), ('kuyruk1', 'sagri', 28, 0, 1.9), ('kuyruk2', 'kuyruk1', 32, 0, 1.6)]
for d, side in (('l', -1), ('r', 1)):
    BONES += [(f'kol1_{d}', 'gogus', 11.9, 4.1*side, 2.8), (f'kol2_{d}', f'kol1_{d}', 14.3, 7.9*side, 1.1), (f'kol3_{d}', f'kol2_{d}', 18.2, 11.1*side, .25), (f'karin_{d}', 'bel', 21.4, 2.6*side, 1.2), (f'yelpaze_{d}', 'kuyruk2', 33.2, .9*side, 1.5)]
GOZ_X = 0.
EYE_R, LID_R, EYE_IN = .97, 1.02, .08


def eye_centre():
    a = np.linspace(.2, 1.7, 4000)
    x, z = yuzey(np.full(4000, GOZ_S), a)
    return x[np.argmin(np.abs(z-GOZ_Z))]-EYE_R-EYE_IN


GOZ_X = eye_centre()
for d, side in (('l', -1), ('r', 1)):
    BONES += [(f'{k}_{d}', 'bas', GOZ_S, GOZ_X*side, GOZ_Z) for k in ('goz', 'ust', 'alt')]
NAMES = [b[0] for b in BONES]
AT = {n: i for i, n in enumerate(NAMES)}
SPINE = [(5, 'bas'), (11, 'gogus'), (15.5, 'gogus'), (19.5, 'bel'), (25, 'sagri'), (29.5, 'kuyruk1'), (33, 'kuyruk2')]
place = lambda p: np.asarray(p)[:, [0, 2, 1]]*[1, 1, -1]
# Yelpaze ve kuyruk yana düşmüş yatar: kemik de o kıvrımın üstündedir.
REST = place([(x+egim(s), BURUN-s, z) for _, _, s, x, z in BONES])


def weights(p):
    """Köşenin kemikleri: omurga boyunca yumuşak pay; gövdeden taşan yüzgeç kendi koluna geçer."""
    s = BURUN-p[:, 1]
    x = p[:, 0]-egim(s)
    w = np.zeros((len(p), len(NAMES)))
    at = np.array([k for k, _ in SPINE], float)
    for i, (_, bone) in enumerate(SPINE):
        w[:, AT[bone]] += np.interp(s, at, np.eye(len(SPINE))[i])
    _, _, wide = kesit(np.clip(s, 0, 34.5))

    def give(mask, bone):
        w[:] *= (1-mask)[:, None]
        w[:, AT[bone]] += mask
    for d, side in (('l', -1), ('r', 1)):
        out = side*x
        arm = smooth(.1, 1.9, out-wide)*smooth(10, 10.8, s)*smooth(4.4, 3.4, p[:, 2])*(s < 23)
        give(np.where(out > 5.2, arm, arm*(s < 19)), f'kol1_{d}')
        curve = egri(KOL, np.linspace(0, 1, 60))
        u = np.array([np.linalg.norm(curve[:, :2]-q, axis=1).argmin() for q in np.c_[s, out]])/59
        keep = w[:, AT[f'kol1_{d}']].copy()
        far, tip = smooth(.3, .55, u), smooth(.62, .85, u)
        w[:, AT[f'kol1_{d}']] = keep*(1-far)
        w[:, AT[f'kol2_{d}']] += keep*far*(1-tip)
        w[:, AT[f'kol3_{d}']] += keep*far*tip
        hip = smooth(.15, 1.2, out-wide)*(s > 20.6)*(s < 27)*(out < 7.5)*(p[:, 2] < 2)*(1-w[:, [AT[f'kol{k}_{d}'] for k in (1, 2, 3)]].sum(1))
        give(hip, f'karin_{d}')
        give(smooth(.3, 1.6, out)*smooth(32, 33.2, s), f'yelpaze_{d}')
    j = np.argsort(-w, axis=1)[:, :4]
    v = np.take_along_axis(w, j, 1)
    v = v/v.sum(1, keepdims=True)
    return np.where(v > 0, j, 0), v


def deri(name):
    z = np.load(WORK/f'{name}.npz')
    corner = z['tri'].ravel()
    key = np.c_[z['loop'][corner], np.rint(z['uv'][corner]*65535)].astype('i8')
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = key[first, 0]
    j, w = weights(z['p'])
    return dict(p=z['p'][v], n=z['n'][v], uv=z['uv'][corner][first], j=j[v], w=w[v], tri=back.reshape(-1, 3))


def solo(a, bone):
    n = len(a['p'])
    a['j'], a['w'] = np.tile([AT[bone], 0, 0, 0], (n, 1)), np.tile([1., 0, 0, 0], (n, 1))
    return a


def grid(p, n, uv, flip):
    h, w = p.shape[:2]
    i, k = np.meshgrid(np.arange(h-1), np.arange(w-1), indexing='ij')
    q = (i*w+k).ravel()
    tri = np.concatenate([np.c_[q, q+1, q+w], np.c_[q+1, q+w+1, q+w]])
    return dict(p=p.reshape(-1, 3), n=n.reshape(-1, 3), uv=uv.reshape(-1, 2), tri=tri[:, ::-1] if flip else tri)


def goz(d, side):
    """Yarım küre göz ve göz pınarlarında buluşan iki kapak; kapalı kurulur, kemikle açılır."""
    centre = np.array([GOZ_X*side+egim(GOZ_S), BURUN-GOZ_S, GOZ_Z])
    out = []

    def shell(bone, low, high, r, rows, tile, lip=False):
        l = np.radians(np.linspace(-86, 86, 15))
        e = np.radians(np.linspace(low, high, rows))
        E, L = np.meshgrid(e, l, indexing='ij')
        n = np.stack([np.cos(E)*np.cos(L)*side, np.sin(L), np.sin(E)*np.cos(L)], -1)
        R = np.full(E.shape, r)
        if lip:
            # İlk iki sıra kapağın içe dönen etli kenarı.
            E2 = np.r_[E[:1], E]
            L2 = np.r_[L[:1], L]
            n = np.stack([np.cos(E2)*np.cos(L2)*side, np.sin(L2), np.sin(E2)*np.cos(L2)], -1)
            R = np.r_[np.full((1, 15), r-.09), R]
        uv = tile(n, np.linspace(0, 1, len(n))[:, None]*np.ones(15), np.ones(len(n))[:, None]*np.linspace(0, 1, 15))
        a = grid(n*R[..., None]+centre, n, uv, side < 0)
        edge = np.cross(a['p'][a['tri'][:, 1]]-a['p'][a['tri'][:, 0]], a['p'][a['tri'][:, 2]]-a['p'][a['tri'][:, 0]])
        if (edge*n.reshape(-1, 3)[a['tri'][:, 0]]).sum() < 0:
            a['tri'] = a['tri'][:, ::-1]
        out.append(solo(a, f'{bone}_{d}'))
    shell('goz', -75, 75, EYE_R, 9, lambda n, v, u: np.stack([(n[..., 1]*.94*.5+.5)*.125, 1-(.5-n[..., 2]*.94*.5)*.125], -1))
    lid = lambda n, v, u: np.stack([.127+.246*u, 1-.123*(1-v*.9)], -1)
    shell('ust', -6, 100, LID_R, 7, lid, True)
    shell('alt', -7, -88, LID_R-.015, 5, lid, True)
    return out


class Sirt:
    """Yontunun tepe haritası: ip ve şişe yüzeyi buradan bulur."""
    CELL = .12

    def __init__(self):
        z = np.load(WORK/'yuksek.npz')
        self.p, self.m = z['p'], z['m']
        i = np.floor((self.p[:, :2]-[-16, -27])/self.CELL).astype(int)
        self.top = np.full((270, 370), -9.)
        np.maximum.at(self.top, (i[:, 0], i[:, 1]), self.p[:, 2])

    def at(self, x, y):
        i = np.floor((np.stack([x, y], -1)-[-16, -27])/self.CELL).astype(int)
        return np.max([self.top[i[..., 0]+a, i[..., 1]+b] for a in (-1, 0, 1) for b in (-1, 0, 1)], 0)


def tube(line, r, sides=4):
    t = np.gradient(line, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    a = np.cross(t, [0, 0, 1.])
    a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-6)
    b = np.cross(a, t)
    ang = np.linspace(0, 2*np.pi, sides+1)
    n = a[:, None]*np.cos(ang)[None, :, None]+b[:, None]*np.sin(ang)[None, :, None]
    U, V = np.meshgrid(np.linspace(0, 1, len(line)), np.linspace(0, 1, sides+1), indexing='ij')
    g = grid(line[:, None]+n*r, n, np.stack([.378+.244*U, 1-.004-.055*V], -1), False)
    f = np.cross(g['p'][g['tri'][:, 1]]-g['p'][g['tri'][:, 0]], g['p'][g['tri'][:, 2]]-g['p'][g['tri'][:, 0]])
    if (f*g['n'][g['tri'][:, 0]]).sum() < 0:
        g['tri'] = g['tri'][:, ::-1]
    return g


def yosun(at, away, length, width):
    """Sarkan yosun: uca doğru incelen, iki yüzlü şerit."""
    k = np.linspace(0, 1, 5)
    line = at+np.c_[away[0]*.25*np.sqrt(k)*length, away[1]*.25*np.sqrt(k)*length, -k*length]
    line[:, 2] = np.maximum(line[:, 2], .04)
    side = np.array([-away[1], away[0], 0.])
    turn = rng.uniform(-.6, .6)
    side = side*np.cos(turn)+np.array([away[0], away[1], 0])*np.sin(turn)
    half = width*(1-k**2)[:, None]*side
    p = np.stack([line-half, line+half], 1)
    n = np.tile(np.array([away[0], away[1], .35]), (5, 2, 1))
    u = .38+.2*rng.random()
    uv = np.stack(np.broadcast_arrays(u+np.array([0, .02])[None], 1-.066-.055*k[:, None]), -1)
    a = grid(p, n, uv, False)
    b = dict(a, tri=a['tri'][:, ::-1], n=a['n'])
    return [a, b]


def ipler(back):
    """Sırt dişlerine takılı eski halatlar; yüzgeçten ve kuyruktan sarkanlar yosun tutar."""
    out = []
    ropes = [([(9.4, 1.8), (11.2, 3.0), (13.4, 3.4), (15.6, 2.4)], .1), ([(12.0, -2.4), (13.2, -4.6), (14.6, -7.2), (15.6, -8.6)], .25), ([(13.3, 5.2), (14.6, 7.2), (16.6, 8.2), (18.0, 10.2)], .25),
             ([(18.2, -.9), (19.6, -2.6), (21.8, -2.4), (23.4, -.8)], .15), ([(22.6, .4), (24.2, 1.6), (26.0, 1.4), (27.6, .3)], .15)]
    for line, sag in ropes:
        k = np.linspace(0, 1, 17)
        c = egri(line, k)
        x, y = c[:, 1]+egim(c[:, 0]), BURUN-c[:, 0]
        x = x+.12*np.sin(k*19)
        ground = back.at(x, y)
        # İp küçük oyuğa inmez; tepeler arasında sarkar.
        over = np.convolve(np.pad(ground, 1, 'edge'), [.3, .4, .3], 'valid')-sag*4*k*(1-k)
        out.append(tube(np.c_[x, y, np.maximum(ground, over)+.03], .04))
    # Kuyruk sapını saran ve yana sarkan halka.
    for s, low, reach in ((29.6, 1.5, 1.2), (31.2, .5, 2.1)):
        a = np.linspace(-.7, 1, 15)
        top, _, wide = kesit(np.array([s]))
        x = np.where(a < 0, a*wide*.8, wide*np.sin(np.clip(a*2.4, 0, np.pi/2))+reach*np.sin(np.clip(a, 0, 1)*np.pi)*.35)
        y = BURUN-s-a*a*2.2
        z = np.where(a < .15, back.at(x+egim(s), y), np.maximum(top-np.maximum(a-.15, 0)**1.2*(top-low)*1.35, .06))
        line = np.c_[x+egim(s-0*y), y, z+.05]
        out.append(tube(line, .04))
        for i in (6, 8, 9, 11, 12):
            out += yosun(line[i], np.array([1., 0]), rng.uniform(.5, 1.1), .06)
    for side in (1, -1):
        for s, x in ((12.9, 6.4), (13.5, 7.5), (14.3, 8.6), (15.2, 9.5), (13.2, 7.0), (14.8, 9.1), (16.2, 10.3)):
            y = BURUN-s
            x = x*side+egim(s)
            out += yosun(np.array([x, y, back.at(np.array(x), np.array(y))-.05]), np.array([.25*side, .97]), rng.uniform(.5, 1.0), .09)
    for a in out:
        a['j'], a['w'] = weights(a['p'])
    return out


#          s, x, boy: sözlerin durduğu dört parlak şişe
LETTERS = [(10.3, 1.75, 1.8), (14.2, -2.5, 1.95), (18.8, 1.9, 1.85), (24.0, -.75, 1.6)]
PATH = [(14.4, 7.2), (13.2, 5.6), (12.6, 4.0), (12.4, 2.9), (10.6, 2.6), (15.2, 2.7), (18.6, 2.3), (21.5, 1.3), (24, 0)]
GREEN, AMBER, CLEAR = 0, 1, 2


def turn_to(d, spin):
    """y eksenini d'ye çeviren dördey, kendi çevresinde de döner."""
    d = d/np.linalg.norm(d)
    q = np.array([d[2], 0, -d[0], 1+d[1]])
    q /= np.linalg.norm(q)
    c, s = np.cos(spin/2), np.sin(spin/2)
    x, y, z, w = q
    return np.array([x*c-z*s, w*s+y*c, x*s+z*c, w*c-y*s])


def siseler(back):
    near = np.load(WORK/'yakin.npz')
    m = back.m
    pool = np.flatnonzero((m[:, 0] > .95) & (m[:, 4] < .3) & (back.p[:, 2] > .8))
    pool = rng.permutation(pool)[:60_000]
    out, put = [], []
    path = np.array([(x*sd, s) for s, x in PATH for sd in (1, -1)])

    def add(p, n, size, lean, tone, light):
        s = BURUN-p[1]
        d = place([n*(1-lean)+np.array([0, 0, 1.])*lean+rng.normal(0, .13, 3)])[0]
        d /= np.linalg.norm(d)
        at = place([p])[0]-d*size*rng.uniform(.14, .22)
        j, w = weights(p[None])
        out.append([*np.round(at, 3).tolist(), *np.round(turn_to(d, rng.uniform(0, 6.28)), 4).tolist(), round(float(size), 3), tone, round(float(light), 2), int(j[0][w[0].argmax()])])
        put.append((*p, size))

    def normal(p):
        d = np.linalg.norm(near['p']-p, axis=1)
        w = np.exp(-(d/.5)**2)
        n = (near['n']*w[:, None]).sum(0)
        return n/np.linalg.norm(n)
    for s, x, size in LETTERS:
        y = BURUN-s
        x += egim(s)
        p = np.array([x, y, back.at(np.array(x), np.array(y))-.08])
        add(p, normal(p), size, .75, CLEAR, 1.)
    want = 92
    for i in pool:
        if len(out) >= want+4:
            break
        p = back.p[i]
        s, x = BURUN-p[1], p[0]-egim(BURUN-p[1])
        arm = abs(x) > kesit(np.array([s]))[2][0]+1
        size = (rng.uniform(1.2, 1.75) if arm else rng.uniform(.75, 1.25)+1.0*np.exp(-((s-12.5)/5)**2)*rng.random()**.6)*(1-.35*smooth(24, 32, s))
        if s < 2.2 or any(np.linalg.norm(p-np.array(q[:3])) < .4*(size+q[3])+.1 for q in put):
            continue
        # Yürünen iz boş kalır.
        if min(np.hypot(*(path-[x, s]).T)) < .75 and not arm:
            continue
        # Kümelenme: resif oyuğu gibi yer yer sık.
        if np.sin(s*1.9+np.sign(x))*np.cos(x*1.3+s*.4) < -.35 and rng.random() < .8:
            continue
        n = normal(p)
        if n[2] < -.05:
            continue
        if arm:
            along = np.array([.75*np.sign(x), -.65, 0])
            n = n*.22+along
        tone = AMBER if rng.random() < .3 else CLEAR if rng.random() < .22 else GREEN
        light = rng.uniform(.35, .8) if rng.random() < .55 else 0
        add(p, n, size, 0. if arm else .5, tone, light)
    letters, rest = out[:4], sorted(out[4:], key=lambda a: -a[7])
    return letters+rest


BODY = [(.17, 0), (.2, .04), (.2, .52), (.15, .65), (.072, .75), (.064, .89), (.09, .905), (.086, .97)]
FINE = [(.165, 0), (.19, .015), (.2, .05), (.2, .5), (.188, .58), (.15, .66), (.095, .72), (.07, .77), (.064, .89), (.088, .9), (.09, .93), (.082, .97)]
SMALL = [(.19, 0), (.2, .5), (.15, .65), (.07, .76), (.07, .96)]


def ic(n, scrolls):
    """Mantar ve rulo kâğıtlar; ışık çekirdeği kâğıtların arasındadır."""
    cork = ring_mesh([(.055, .9), (.062, .97), (.07, 1.055), (.05, 1.075), (0, 1.078)] if n > 8 else [(.06, .93), (.068, 1.06), (0, 1.075)], n)
    tone = np.array([.36, .2, .09])
    cork['c'] = np.tile(tone, (len(cork['p']), 1))*(.7+.5*((cork['p'][:, 1:2]-.9)/.18))
    parts = [cork]
    for tilt, spin, off, high in scrolls:
        a = ring_mesh([(.052, .05), (.048, .3*high), (.052, .52*high), (.02, .52*high)], max(6, n//2))
        c, s = np.cos(tilt), np.sin(tilt)
        q, r = np.cos(spin), np.sin(spin)
        M = np.array([[q, 0, r], [0, 1, 0], [-r, 0, q]]) @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
        a['p'], a['n'] = a['p'] @ M.T+[off*q, 0, -off*r], a['n'] @ M.T
        a['c'] = np.tile([.8, .62, .38], (len(a['p']), 1))*np.where(np.arange(len(a['p'])) >= len(a['p'])*3//4, .35, 1.)[:, None]
        parts.append(a)
    return birles(parts)


if __name__ == '__main__':
    g = Glb()
    back = Sirt()
    root = g.node(name='camsirt')
    node = {}
    for i, (name, up, *_) in enumerate(BONES):
        shift = REST[i]-(REST[AT[up]] if up else 0)
        node[name] = g.node(node[up] if up else root, name=name, translation=shift.round(5).tolist())
    g.skin([node[n] for n in NAMES], REST)
    count = {}

    def add(name, a, skinned=True):
        if skinned:
            a = dict(a, p=place(a['p']), n=place(a['n']))
        count[name] = len(a['tri'])
        g.node(root, name=name, mesh=g.mesh(name, a), **(dict(skin=0) if skinned else {}))
    add('deri', deri('yakin'))
    add('uzak', deri('uzak'))
    add('goz', birles(goz('l', -1)+goz('r', 1)))
    add('ip', birles(ipler(back)))
    two = [(.32, .4, -.045, .95), (-.22, 2.6, -.05, 1.)]
    for name, body, sides, scrolls in (('mektup', FINE, 20, two), ('buyuk', BODY, 12, two[:1]), ('kucuk', SMALL, 8, two[:1])):
        add(f'{name}_cam', ring_mesh(body, sides), False)
        add(f'{name}_ic', ic(sides, scrolls), False)
    bottles = siseler(back)
    big = 20
    g.doc['nodes'][root]['extras'] = dict(siseler=bottles, buyuk=big)
    each = lambda n: count[f'{n}_cam']+count[f'{n}_ic']
    near = count['deri']+count['goz']+count['ip']+4*each('mektup')+big*each('buyuk')+(len(bottles)-4-big)*each('kucuk')
    print(count, 'şişe', len(bottles), 'yakın', near, 'uzak', count['uzak'], 'bayt', g.save(DEST))
    assert near <= NEAR_LIMIT and count['uzak'] <= FAR_LIMIT
