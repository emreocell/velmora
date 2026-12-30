"""Atın bütün parçaları piksel uzayında: gövde, toynak, göz, kulak, koşum ve üç takım kıl."""
import cv2
import numpy as np
from iskelet import NECK, pack, smooth
from olcu import *
from yer import *

rng = np.random.default_rng(23)
rand = rng.uniform
V = lambda *a: np.array(a, float)
SKIN, EYEBALL, HAIR_KIND, GLOW = 0, .33, .66, 1
unit = lambda v: v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Part:
    """Köşe yığını. bone: pack() çıktısı; aux: doğa sırası, savrulma, tür, koyuluk."""
    def __init__(self):
        self.p, self.n, self.uv, self.j, self.w, self.aux, self.grow, self.tri, self.count = [], [], [], [], [], [], [], [], 0

    def add(self, p, n, uv, bone, aux, tri, grow=None):
        p = np.asarray(p, float)
        self.p.append(p)
        self.n.append(unit(np.asarray(n, float)))
        self.uv.append(np.asarray(uv, float))
        self.j.append(bone[0])
        self.w.append(bone[1])
        self.aux.append(np.broadcast_to(np.asarray(aux, float), (len(p), 4)))
        self.grow.append(np.zeros_like(p) if grow is None else grow)
        self.tri.append(np.asarray(tri, int).reshape(-1, 3)+self.count)
        self.count += len(p)

    def arrays(self):
        out = {k: np.concatenate(getattr(self, k)) for k in ('p', 'n', 'uv', 'j', 'w', 'aux', 'grow', 'tri')}
        a, b, c = (out['p'][out['tri'][:, i]] for i in range(3))
        # Piksel uzayı aynalıdır; sarma yönü normale göre metre uzayında kurulur.
        face = np.einsum('ij,ij->i', np.cross(b-a, c-a), sum(out['n'][out['tri'][:, i]] for i in range(3)))
        flip = face > 0
        out['tri'][flip] = out['tri'][flip][:, ::-1]
        return out


def solid(n, *names):
    """Tek kemiğe ya da (ad, pay) listesine bağlı köşeler."""
    W = {}
    for k in names:
        name, w = k if isinstance(k, tuple) else (k, 1)
        W[name] = W.get(name, 0)+np.broadcast_to(np.asarray(w, float), (n,))
    return pack(W, n)


def grid(rows, cols, loop=False):
    i, j = np.meshgrid(np.arange(rows-1), np.arange(cols if loop else cols-1), indexing='ij')
    a, b = i*cols+j, i*cols+(j+1) % cols
    return np.stack([a, b, a+cols, b, b+cols, a+cols], -1).reshape(-1, 3)


# --- gövde yüzeyi -------------------------------------------------------------------------------
_ag = dict(np.load('shots/calis/ag.npz'))


def _depth():
    """Yan yüzeyin derinlik haritası, iki pikselde bir. Kulak dışarıda kalır."""
    out = np.zeros((520, 720), np.float32)
    p = _ag['p']/[2, 2, 1]
    ear = _ag['W'][:, list(_ag['names']).index('kulak')] > .5
    for t in _ag['q']:
        if ear[t].any() or _ag['n'][t, 2].mean() < -.1:
            continue
        a, b, c = p[t]
        area = (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(area) < 1e-6:
            continue
        x0, y0 = np.floor(p[t, :2].min(0)).astype(int)
        x1, y1 = np.ceil(p[t, :2].max(0)).astype(int)+1
        x, y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        v = ((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/area
        w = ((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/area
        on = (v >= -.05) & (w >= -.05) & (v+w <= 1.05)
        z = np.where(on, a[2]+v*(b[2]-a[2])+w*(c[2]-a[2]), 0)
        np.maximum(out[y0:y1, x0:x1], z, out=out[y0:y1, x0:x1])
    return out


_soft = cv2.GaussianBlur(_depth(), (0, 0), 1.6)


def body_weights(p):
    """Gövdedeki en yakın dört köşenin ağırlığı. p: (n, 3) piksel, x >= 0."""
    out = np.zeros((len(p), _ag['W'].shape[1]))
    for i in range(0, len(p), 256):
        d = ((p[i:i+256, None]-_ag['p'][None])**2).sum(2)
        j = np.argpartition(d, 4, axis=1)[:, :4]
        k = 1/(np.sqrt(np.take_along_axis(d, j, 1))+1)
        out[i:i+256] = (_ag['W'][j]*(k/k.sum(1, keepdims=True))[..., None]).sum(1)
    return {str(n): out[:, i] for i, n in enumerate(_ag['names'])}


def half(X, Y):
    """Yan yüzeyin orta düzlemden uzaklığı; siluetin dışında sıfır."""
    X, Y = np.broadcast_arrays(np.asarray(X, np.float32), np.asarray(Y, np.float32))
    s = X.shape
    return cv2.remap(_soft, (X/2).reshape(-1, 1), (Y/2).reshape(-1, 1), cv2.INTER_LINEAR).reshape(s).astype(float)


def out_normal(X, Y):
    f = lambda a, b: half(a, b)**2
    return unit(np.stack([f(X-3, Y)-f(X+3, Y), f(X, Y-3)-f(X, Y+3), 12*np.maximum(half(X, Y), 2)], -1))


_line = np.array(TRUNK, float)
_topx, _topy = _line[2:28].T          # sağrıdan alına sırt çizgisi
ridge = lambda X: np.interp(X, _topx, _topy)


def nature_order(p):
    """Doğa evresi önce omuz oymasında, sonra sağrıda, en son topuk ve yosunda belirir."""
    X, Y = p[:, 0], p[:, 1]
    a = np.hypot((X-1040)/95, (Y-450)/130)
    b = np.hypot((X-480)/120, (Y-430)/130)
    return .84*np.clip(np.where(X > 760, .12+.16*np.clip(a, 0, 1.4), .5+.12*np.clip(b, 0, 1.4))+.45*smooth(560, 700, Y), 0, 1)


def body(name):
    d = np.load(f'shots/calis/{name}.npz')
    part = Part()
    p, n = d['p'], d['n']
    aux = np.c_[nature_order(p), np.zeros(len(p)), np.full(len(p), SKIN), np.ones(len(p))]
    W = {str(k): d['W'][:, i] for i, k in enumerate(d['names'])}
    for s in (1, -1):
        part.add(p*[1, 1, s], n*[1, 1, s], d['uv'], pack(W, len(p), s), aux, d['q'])
    return part


def hooves(part, sides=20):
    for leg, bone in (('on', 'toynak'), ('arka', 'arttoynak')):
        a0, a1, b0, b1, mid, wt, wb = HOOVES[leg]
        rings = [(941, a0+4, a1-4, wt-3), (945, a0-1, a1+1.5, wt+1.5), (951, a0-.5, a1+3.5, wt+1.8), (975, b0+.5, b1-3, wb-1), (979.5, b0-1, b1+.5, wb+.8), (984, b0-1, b1+1, wb+.8)]
        for s, tag in ((1, '.R'), (-1, '.L')):
            P, N, U = [], [], []
            for y, x0, x1, w in rings:
                t = np.arange(sides)/sides*2*np.pi
                c, q = np.cos(t), np.sin(t)
                # Topuk düz, tırnak ucu yuvarlak.
                X = (x0+x1)/2+(x1-x0)/2*np.where(c < 0, np.sign(c)*np.abs(c)**.62, c)
                z = mid+w*np.sign(q)*np.abs(q)**.92*(1-.12*np.clip(-c, 0, 1))
                P.append(np.stack([X, np.full(sides, y), z*s], 1))
                N.append(np.stack([c/(x1-x0), np.full(sides, -.004), q*s/(2*w)], 1))
                U.append(np.stack(crop('toynak_'+leg, np.clip(X, x0+3, x1-3), np.full(sides, np.clip(y, 947, 981))), 1))
            tri = [grid(len(rings), sides, True)]
            part.add(np.concatenate(P), np.concatenate(N), np.concatenate(U), solid(len(rings)*sides, bone+tag), (.8, 0, SKIN, 1), np.concatenate(tri))
            sole = P[-1]
            c = sole.mean(0)
            a = unit(sole-c)
            uv = np.array(SOLE[:2])+32+28*a[:, [0, 2]]
            part.add(np.r_[sole, [c-[0, 3, 0]]], np.tile([0, 1, 0], (sides+1, 1)), np.r_[uv, [np.array(SOLE[:2])+32.]], solid(sides+1, bone+tag), (.8, 0, SKIN, 1),
                     [(i, (i+1) % sides, sides) for i in range(sides)])


def eyes(part, rows=6, sides=14):
    """Göz küresinin dışarı bakan yarısı, kaynaktaki yerinde."""
    x, y, z, r = np.load('shots/calis/ham.npz')['eye']
    face = unit(V(.26, .1, 1))
    u = unit(np.cross(V(0, 1, 0), face))
    v = np.cross(face, u)
    for s in (1, -1):
        P, N, U = [], [], []
        for i in range(rows):
            a = i/(rows-1)*1.35
            for k in range(sides):
                t = k/sides*2*np.pi
                d = np.cos(a)*face+np.sin(a)*(np.cos(t)*u+np.sin(t)*v)
                P.append(V(x, y, z)+d*r)
                N.append(d)
                U.append(np.array(EYE_AT[:2])+EYE_AT[2]/2*(1+.98*np.sin(a)/np.sin(1.35)*V(np.cos(t)*np.sign(u[0]), np.sin(t)*np.sign(v[1]))))
        P, N = np.array(P)*[1, 1, s], np.array(N)*[1, 1, s]
        part.add(P, N, U, solid(len(P), 'bas'), (.5, 0, EYEBALL, 1), grid(rows, sides, True))


# --- koşum --------------------------------------------------------------------------------------
TACK = (.45, 0, SKIN, 1)


def on_body(X, Y, lift):
    z = half(X, Y)
    n = out_normal(X, Y)
    return np.stack([X, Y, z], -1)+n*lift, n


def mirrored(part, p, n, uv, W, aux, tri):
    """Yansız kemik adlarıyla verilen parça iki yana basılır."""
    for s in (1, -1):
        part.add(p*[1, 1, s], n*[1, 1, s], uv, pack(W, len(p), s), aux, tri)


def cloth(part, fine=1):
    cols, rows = int(15*fine), int(12*fine)
    X = np.repeat(np.linspace(614, 914, cols)[None], rows, 0)
    t = np.linspace(0, 1, rows)[:, None]
    low = np.interp(X[0], [614, 700, 775, 842, 914], [466, 488, 499, 492, 474])
    Y = ridge(X)-3+(low-ridge(X)+3)*t**1.9
    p, n = on_body(X.ravel(), Y.ravel(), 4.5)
    p[:cols] = np.stack([X[0], ridge(X[0])-5, np.zeros(cols)], 1)
    n[:cols] = (0, -1, 0)
    wave = 2.6*np.sin(X.ravel()*.085+1)*np.repeat(t**2, cols)
    p += n*wave[:, None]
    # Resimde örtünün üstü eyerin altındadır; oraya kumaşın görünen yerinden doku gelir.
    v = np.maximum(Y.ravel(), 338)
    left, right = np.interp(v, [338, 455], [644, 626]), np.interp(v, [338, 455], [892, 905])
    mirrored(part, p, n, np.stack(crop('kosum', left+(X.ravel()-614)/300*(right-left), v), 1), body_weights(np.c_[p[:, :2], np.abs(p[:, 2])]), TACK, grid(rows, cols))
    # Karın kayışı.
    cols, rows = 4, 11
    X = np.repeat(np.linspace(770, 836, cols)[None], rows, 0)
    Y = 430+(581-430)*np.linspace(0, 1, rows)[:, None]**.8+X*0
    p, n = on_body(X.ravel(), Y.ravel(), 8)
    p[-cols:] = np.stack([X[0], np.full(cols, 588.), np.zeros(cols)], 1)
    n[-cols:] = (0, 1, 0)
    mirrored(part, p, n, np.stack(crop('kosum', X.ravel(), np.minimum(Y.ravel(), 578)), 1), body_weights(p), TACK, grid(rows, cols))


def saddle(part, cols=19, rows=9):
    X = np.linspace(626, 884, cols)
    top = np.interp(X, [626, 640, 655, 668, 690, 725, 765, 805, 835, 855, 868, 884], [301, 286, 270, 279, 296, 308, 311, 304, 287, 271, 275, 296])
    low = np.interp(X, [626, 645, 680, 720, 760, 800, 840, 858, 870, 884], [306, 330, 356, 371, 374, 368, 364, 356, 330, 302])
    t = np.linspace(0, 1, rows)
    P, U = [], []
    # Kaş ve arka yükseltide sırt sivrilir, oturakta yayılır.
    hump = np.interp(X, [626, 655, 700, 765, 820, 855, 884], [.62, .5, 1, 1.12, .95, .5, .6])
    for r in t:
        a = r*np.pi/2
        z0 = half(X, np.maximum(low, ridge(X)+16))+11
        z = z0*np.sin(a)**hump
        Y = top+(low-top)*(1-np.cos(a))
        P.append(np.stack([X, Y, z], 1))
        # Kaşların arka yüzü yan resimde görünmez; deri dokusu eyerin gövdesinden alınır.
        v = top+8+(low-top-9)*(.5*r+.5*(1-np.cos(a)))
        back, front = np.clip((661-X)/22, 0, 1), np.clip((X-862)/14, 0, 1)
        u = X+(692-X)*back+(846-X)*front
        v = v+(326+22*r-v)*back+(306+30*r-v)*front
        U.append(np.stack(crop('kosum', u, v), 1))
    # Alt kenar içeri kıvrılır.
    P.append(P[-1]+np.stack([X*0, X*0+3, X*0-9], 1))
    U.append(U[-1])
    p, uv = np.concatenate(P), np.concatenate(U)
    g = p.reshape(rows+1, cols, 3)
    n = np.cross(np.gradient(g, axis=1), np.gradient(g, axis=0)).reshape(-1, 3)
    n *= np.sign((n*(p-[765, 420, 0])).sum(1, keepdims=True)+1e-9)
    n[:cols] = np.c_[n[:cols, :2], np.zeros(cols)]
    W = {'sirt': np.ones(len(p))}
    mirrored(part, p, n, uv, W, TACK, grid(rows+1, cols))
    # Baldır kanadı.
    c, r = 5, 6
    X = np.repeat(np.linspace(758, 856, c)[None], r, 0)
    Y = np.repeat(np.linspace(346, 448, r)[:, None], c, 1)
    p, n = on_body(X.ravel(), Y.ravel(), 12)
    edge = (np.abs(X-807)/49).ravel()**3*7+((Y-346)/102).ravel()**4*4
    p -= n*edge[:, None]
    mirrored(part, p, n, np.stack(crop('kosum', X.ravel(), Y.ravel()), 1), {'sirt': np.ones(len(p))}, TACK, grid(r, c))


def ribbon(part, path, normal, wide, uv, weights, thick=1.6, aux=TACK, both=True):
    """Hafif bombeli kayış; uv: (sol, üst, en, boy) şeridi, boyuna yinelenmeden gerilir."""
    path, normal = np.asarray(path, float), unit(np.asarray(normal, float))
    d = unit(np.gradient(path, axis=0))
    side = unit(np.cross(d, normal))
    m = len(path)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    P, N, U = [], [], []
    for k, (off, lift, tilt) in enumerate(((-1, 0, .7), (0, 1, 0), (1, 0, .7))):
        P.append(path+side*off*wide/2+normal*lift*thick)
        N.append(normal+side*off*tilt)
        s = uv[0]+4+(uv[2]-8)*np.abs(((run/ (uv[2]*.62)) % 2)-1)
        U.append(np.stack([s, np.full(m, uv[1]+2+(uv[3]-4)*k/2)], 1))
    p, n, u = (np.stack(a, 1).reshape(-1, a[0].shape[1]) for a in (P, N, U))
    W = {k: np.repeat(np.broadcast_to(v, (m,)), 3) for k, v in weights.items()}
    if both:
        mirrored(part, p, n, u, W, aux, grid(m, 3))
    else:
        part.add(p, n, u, pack(W, len(p)), aux, grid(m, 3))


def resample(p, step):
    p = np.asarray(p, float)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    s = np.linspace(0, run[-1], max(3, int(run[-1]/step)+1))
    return np.stack([np.interp(s, run, p[:, k]) for k in range(p.shape[1])], 1)


def curve(points, n):
    p = np.asarray(points, float)
    t = np.linspace(0, len(p)-1, n)
    i = np.minimum(t.astype(int), len(p)-2)
    u = (t-i)[:, None]
    a, b, c, d = p[np.maximum(i-1, 0)], p[i], p[i+1], p[np.minimum(i+2, len(p)-1)]
    return b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)))


def torus(part, at, normal, r, tube, bone, a=14, b=6, squash=1):
    n = unit(V(*normal))
    u = unit(np.cross(V(0, 1, 0), n))
    v = np.cross(n, u)
    P, N, U = [], [], []
    for i in range(a):
        t = i/a*2*np.pi
        d = np.cos(t)*u+np.sin(t)*v*squash
        for k in range(b):
            q = k/b*2*np.pi
            e = np.cos(q)*unit(d)+np.sin(q)*n
            P.append(V(*at)+d*r+e*tube)
            N.append(e)
            U.append(V(METAL[0]+8+48*k/b, METAL[1]+6+52*abs(2*i/a-1)))
    tri = []
    for i in range(a):
        for k in range(b):
            q = [i*b+k, i*b+(k+1) % b, ((i+1) % a)*b+k, ((i+1) % a)*b+(k+1) % b]
            tri += [(q[0], q[1], q[2]), (q[1], q[3], q[2])]
    mirrored(part, np.array(P), np.array(N), np.array(U), {bone: np.ones(a*b)}, TACK, tri)


def face_edge(y):
    """Yüzün o yükseklikteki ön kenarı."""
    x = np.arange(1280, 1420)
    return float(x[half(x, y) > 3].max())


def bridle(part, step=9, rings=True):
    def strap(points, wide, lift=2.2, cap=None):
        p = curve(points, 60)
        q, n = on_body(p[:, 0], p[:, 1], lift)
        if cap is not None:
            q[-1, 2] = 0
            n[-1] = cap
        both = resample(np.c_[q, n], step)
        ribbon(part, both[:, :3], both[:, 3:], wide, STRAP, {'bas': np.ones(len(both))})
    strap([(1240,114),(1237,84),(1243,62),(1250,48),(1251,42)], 12, cap=(0, -1, 0))
    strap([(1240,114),(1270,155),(1294,188),(1315,216)], 12)
    strap([(1239,116),(1228,158),(1223,196),(1225,206)], 11, cap=(0, 1, 0))
    strap([(1242,112),(1268,97),(1294,86),(1312,81),(face_edge(80), 80)], 10, cap=(1, -.4, 0))
    strap([(1317,214),(1350,196),(1372,187),(face_edge(182), 182)], 12, cap=(1, -.4, 0))
    strap([(1315,220),(1308,238),(1300,247),(1297,252)], 10, cap=(-.3, 1, 0))
    at, n = on_body(np.array([1316., 1238., 1293.]), np.array([217., 115., 186.]), 4.5)
    if rings:
        torus(part, at[0], n[0], 11.5, 2.1, 'bas')
        for q, m, r in ((at[1], n[1], 11), (at[2], n[2], 9.5)):
            u = unit(np.cross(V(0, 1, 0), m))
            v = np.cross(m, u)
            p = np.array([q+r*(a*u+b*v)+m*1.2 for b in (-1, 1) for a in (-1, 1)])
            cx, cy, k = CROPS['toka'][4], CROPS['toka'][5], CROPS['toka'][6]
            uv = np.array([(cx+k*(16+a*np.sign(u[0])*11), cy+k*(16+b*np.sign(v[1])*11)) for b in (-1, 1) for a in (-1, 1)])
            mirrored(part, p, np.tile(m, (4, 1)), uv, {'bas': np.ones(4)}, TACK, [(0, 1, 2), (1, 3, 2)])
    # Dizgin: halkadan sarkar, boynun yanından geçip yelenin önünde birleşir.
    z = at[0][2]
    pts = [(1314,226,z+1),(1300,256,z+3),(1268,292,58),(1215,325,64),(1150,337,0),(1070,326,0),(1012,298,0),(968,262,0)]
    pts = [(x, y, max(w, float(half(x, y))+7)) for x, y, w in pts]
    p = curve(pts, 26 if rings else 12)
    p[:, 2] = np.maximum(p[:, 2], half(p[:, 0], p[:, 1])+6)
    n = np.stack([np.zeros(len(p)), np.full(len(p), -.25), np.ones(len(p))], 1)
    k = p[:, 0]
    a, b = smooth(1170, 1310, k), smooth(1100, 975, k)
    ribbon(part, p, n, 9, REIN, {'bas': a, 'rein': b*(1-a), 'boyun1': (1-a)*(1-b)*smooth(1130, 1040, k), 'boyun2': (1-a)*(1-b)*(1-smooth(1130, 1040, k))}, thick=1.4)
    top = curve([(968,262,float(half(968,262))+6),(958,248,26),(954,240,0)], 6)
    ribbon(part, top, [(0, -.6, 1), (0, -.7, 1), (0, -1, .8), (0, -1, .5), (0, -1, .2), (0, -1, 0)], 9, REIN, {'rein': np.ones(6)}, thick=1.4)


def stirrups(part):
    p = curve([(816,372,0),(818,430,0),(821,500,0),(822,560,0)], 9)
    p[:, 2] = np.maximum.accumulate(half(p[:, 0], np.minimum(p[:, 1], 470))+13)
    t = smooth(400, 560, p[:, 1])
    ribbon(part, p, np.tile([0, 0, 1.], (9, 1)), 10, STRAP, {'sirt': 1-t, 'stirrup': t})
    # Demir: üstü kavis, altı düz basamak.
    z, P = p[-1, 2], []
    for a in np.linspace(0, 2*np.pi, 18, endpoint=False):
        s, c = np.sin(a), np.cos(a)
        P.append((822+23*np.sign(s)*abs(s)**.7*(1 if c > -.75 else .96), 600-34*c if c > -.3 else 600+22*min(1, (-c-.3)/.3)+10, z))
    ring = np.array(P)
    m = len(ring)
    d = unit(np.roll(ring, -1, 0)-np.roll(ring, 1, 0))
    q, k = np.repeat(ring, 4, 0), np.tile([(-1, -1), (1, -1), (1, 1), (-1, 1)], (m, 1))
    side = np.repeat(unit(np.cross(d, [0, 0, 1.])), 4, 0)
    deep = np.repeat(np.where(ring[:, 1] > 620, 10, 3.2), 4)[:, None]
    p = q+side*k[:, :1]*2+np.array([0, 0, 1.])*k[:, 1:]*deep
    n = side*k[:, :1]+np.array([0, 0, 1.])*k[:, 1:]
    uv = np.stack([METAL[0]+10+44*(k[:, 0] > 0), METAL[1]+8+np.repeat(np.abs(np.arange(m)*2/m-1), 4)*46], 1)
    tri = []
    for i in range(m):
        for j in range(4):
            a, b, c, e = i*4+j, i*4+(j+1) % 4, ((i+1) % m)*4+j, ((i+1) % m)*4+(j+1) % 4
            tri += [(a, b, c), (b, e, c)]
    mirrored(part, p, n, uv, {'stirrup': np.ones(len(p))}, TACK, tri)


# --- kıl ----------------------------------------------------------------------------------------
def tuft_boxes():
    from boya import STRAIGHT_GRID, boxes, straight_box, tufts
    wavy = boxes(tufts()[1])
    return [[(x0+HAIR[0], y0+HAIR[1], x1-x0, y1-y0) for x0, y0, x1, y1 in row] for row in wavy], [straight_box(k) for k in range(STRAIGHT_GRID[0]*STRAIGHT_GRID[1])]


WAVY, SMOOTH = tuft_boxes()


def card(part, path, normal, wide, box, weights, shade=1, order=lambda p: np.full(len(p), .5), sway=1, flip=False, bow=.2, rows=7, grow=None, taper=0, cols=3):
    """Bir tutam: kökten uca giden yol, dışa bakan normal, oluklu kesit. weights(p) -> kemik ağırlıkları."""
    normal = np.asarray(normal, float)
    normal = curve(normal, rows) if normal.ndim == 2 else np.broadcast_to(normal, (rows, 3))
    path = curve(path, rows)
    d = unit(np.gradient(path, axis=0))
    n = unit(normal-d*(normal*d).sum(1, keepdims=True))
    side = np.cross(d, n)
    t = np.linspace(0, 1, rows)
    x, y, w, h = box
    late = rand(-.14, .14)
    P, N, U, A, G = [], [], [], [], []
    for c in np.linspace(-1, 1, cols):
        half_w = wide/2*(1-taper*t)[:, None]
        P.append(path+side*c*half_w+n*(bow*wide*(1-c*c))*np.sin(np.pi*np.clip(t*.9+.1, 0, 1))[:, None])
        N.append(n+side*c*.75)
        u = (1-c)/2 if flip else (1+c)/2
        U.append(np.stack([np.full(rows, x+1+(w-2)*u), y+h-1-(h-2)*t], 1))
        A.append(np.stack([np.clip(order(path)+late, 0, 1), sway*t**1.5, np.full(rows, HAIR_KIND), shade*(.8+.2*smooth(0, .35, t))], 1))
        if grow is not None:
            G.append((path-path[0])*(grow-1))
    p, nn, uv, aux = (np.stack(a, 1).reshape(rows*cols, -1) for a in (P, N, U, A))
    W = {k: np.repeat(np.broadcast_to(v, (rows,)), cols) for k, v in weights(path, t).items()}
    part.add(p, nn, uv, pack(W, len(p)), aux, grid(rows, cols), np.stack(G, 1).reshape(-1, 3) if G else None)


def neck_weights(X, Y):
    """Boyun boyunca nereye düştüğü: omuzdan enseye."""
    p = np.stack([np.atleast_1d(X), np.atleast_1d(Y), np.zeros(np.size(X))], 1).astype(float)
    W = body_weights(np.c_[p[:, :2], np.full(len(p), 30.)])
    total = sum(W[k] for k in NECK)+1e-6
    return {k: W[k]/total for k in NECK}


def mane_order(p):
    """Kılda renk uçtan köke yürür: 0 yelenin eteği, 1 sırt çizgisi."""
    return smooth(178, 48, p[:, 1]-ridge(p[:, 0])+.35*np.maximum(1010-p[:, 0], 0))


tail_order = lambda p: smooth(810, 430, p[:, 1])
feather_order = lambda p, low: low+.35*smooth(940, 850, p[:, 1])


def mane_bones(side):
    tag = '.R' if side > 0 else '.L'

    def f(path, t):
        root = neck_weights(path[0, 0]-6, path[0, 1]+14)
        loose = smooth(.25, 1, t)*.85
        W = {k: v[0]*(1-loose) for k, v in root.items()}
        at = smooth(120, 300, path[:, 1])
        a, b, c = np.clip(1-at*2, 0, 1), 1-np.abs(at*2-1), np.clip(at*2-1, 0, 1)
        W['yele1'+tag], W['yele2'+tag], W['yele3'+tag] = loose*a, loose*b, loose*c
        return W
    return f


def lay(points, lift, floor=0):
    """Tutam boynun üstüne yatar; boynun dışına taşan ucu kendi derinliğinde kalır."""
    p = curve(points, 14)
    z = np.maximum.accumulate(half(p[:, 0], p[:, 1]))
    fade = np.maximum(half(p[:, 0], p[:, 1]), z*np.linspace(1, .78, 14))
    p[:, 2] = np.maximum(fade, floor)+lift
    return p


CREST = curve([(1262,46,0),(1230,45,0),(1180,56,0),(1130,78,0),(1080,112,0),(1040,151,0),(1000,201,0),(968,243,0),(935,276,0)], 60)
crest = lambda s: np.array([np.interp(s*59, np.arange(60), CREST[:, k]) for k in range(3)])


def mane(part, spec, few=1):
    """spec: katlar (adet, boy, yön, en, kat yüksekliği, koyuluk, tutam sırası)."""
    for layer, (count, length, lean, wide, lift, shade, kind, droop) in enumerate(spec['mane']):
        n = max(3, round(count*few))
        for side in (1, -1):
            for i in range(n):
                s = (i+.5*(layer % 2)+rand(-.25, .25)+.3)/n
                root = crest(np.clip(s, 0, 1))
                L = length*rand(.82, 1.16)*(.78+.42*np.sin(np.pi*np.clip(s*.8+.12, 0, 1)))
                a = lean+rand(-.13, .13)+(.2*(s-.5))
                d = V(-np.sin(a), np.cos(a), 0)
                e = V(-np.sin(a+droop), np.cos(a+droop), 0)
                pts = [root+V(4, -2, 3*side), root+d*L*.3, root+d*L*.55+e*L*.12, root+d*L*.6+e*L*.44]
                p = lay(np.array(pts)*[1, 1, 0], lift+rand(-1.5, 2.5))
                p[:2, 2] = np.minimum(p[:2, 2], [2, 9+lift*.4])
                nrm = np.stack([np.zeros(14), np.linspace(-.9, -.1, 14), np.ones(14)], 1)
                p[:, 2] *= side
                nrm[:, 2] *= side
                box = pick(kind, i+layer*3)
                card(part, p, nrm, wide*rand(.9, 1.15)*L/length, box, mane_bones(side), shade*rand(.93, 1.05), order=mane_order, flip=bool(rng.integers(2)), rows=spec['rows'], grow=spec.get('grow'))
    # Sırt çizgisi boyunca kabaran tutamlar siluete kıl kıl kenar verir.
    count, length, wide, kind = spec['top']
    for i in range(max(3, round(count*few))):
        s = (i+.5)/max(3, round(count*few))
        root = crest(s)
        L = length*rand(.8, 1.2)
        side = rand(-1, 1)
        a = spec['top_lean']+rand(-.15, .15)
        d, e = V(-np.sin(a), np.cos(a), 0), V(-np.sin(a-.7), np.cos(a-.7), 0)
        pts = [root+V(6, 3, 0), root+d*L*.35+V(0, -7, 5*side), root+d*L*.7+e*L*.05+V(0, -5, 12*side), root+d*L*.75+e*L*.33+V(0, 0, 20*side)]
        card(part, pts, V(-.35*np.cos(a), -1, .55*side), wide*rand(.85, 1.15), pick(kind, i), mane_bones(side), rand(.97, 1.06), order=mane_order, flip=bool(i % 2), rows=spec['rows'], grow=spec.get('grow'))
    # Perçem.
    for i, (dx, dy, z, w) in enumerate(spec['fringe']):
        side = np.sign(z) if z else 1
        root = V(1264+3*(i % 3), 46, 4*side)
        end = V(1264+dx, 46+dy, z)
        mid = (root+end)/2+V(dx*.25, -dy*.16, z*.18)
        low = root*.2+end*.8+V(dx*.1, 0, z*.12)
        for q in (mid, low, end):
            q[2] = side*max(abs(q[2]), float(half(q[0], q[1]))+4)
        card(part, [root, mid, low, end], V(.7, -.55, .9*side), w, pick(spec['fringe_kind'], i), lambda path, t: {'bas': 1-.7*t, 'percem': .7*t}, rand(.96, 1.05), order=lambda p: .55+.4*smooth(110, 50, p[:, 1]), flip=bool(i % 2), rows=max(4, spec['rows']-1), grow=spec.get('grow'))


def pick(kind, i):
    if kind < 0:
        return SMOOTH[i*5 % len(SMOOTH)]
    row = WAVY[kind]
    return row[i*3 % len(row)] if len(row) % 3 else row[(i*5+i//len(row)) % len(row)]




def tail_bones(path, t):
    """Kuyruk kemiklerine yüksekliğe göre bağlanır."""
    y = path[:, 1]
    at = np.interp(y, [306, 332, 396, 486, 590, 704, 860], [0, .8, 1.8, 2.8, 3.8, 4.8, 5])
    at = np.maximum.accumulate(np.maximum(at, t*1.2))
    at = np.minimum(at, 5)
    W = {f'kuyruk{k+1}': np.clip(1-np.abs(at-k), 0, 1) for k in range(6)}
    base = np.clip(1-at*1.4, 0, 1)*.5
    for k in W:
        W[k] = W[k]*(1-base)
    W['sagri'] = base
    return W


def tail(part, spec, few=1):
    line = spec['tail_line']
    bone = curve(line, 40)
    for layer, (count, start, end, wide, spread, shade, kind) in enumerate(spec['tail']):
        n = max(3, round(count*few))
        for i in range(n):
            a = (i+.5*(layer % 2))/n*2*np.pi+rand(-.2, .2)
            out = V(np.cos(a)*.75, .1, np.sin(a))
            s0, s1 = np.clip(start+rand(-.04, .06), 0, 1), min(1, end*rand(.86, 1.06))
            q = [bone[int(39*np.clip(s0+(s1-s0)*k, 0, 1))].copy() for k in (0, .3, .65, 1)]
            fan = [.25, 1, 1.15, .75]
            for k in range(4):
                q[k] += out*spread*fan[k]*(.55+.6*smooth(0, .4, s0+(s1-s0)*k/3))
            q[3][0] += rand(-16, 10)*spec['tail_curl']
            card(part, q, out, wide*rand(.88, 1.14), pick(kind, i+layer*2), tail_bones, shade*rand(.94, 1.05), order=tail_order, flip=bool(rng.integers(2)), rows=spec['rows'], grow=spec.get('grow'))


def feathers(part, spec, few=1):
    """Topuk tüyü: topuğun ardında uzun, önünde kısa; toynağın üstüne dökülür."""
    for leg, chain_ in (('on', ('onkol', 'incik', 'bilek', 'toynak')), ('arka', ('baldir', 'artincik', 'artbilek', 'arttoynak'))):
        table = np.array(FORE if leg == 'on' else HIND, float)
        for layer, (count, y0, length, wide, back, shade, kind) in enumerate(spec['feather']):
            n = max(3, round(count*few))
            for s, tag in ((1, '.R'), (-1, '.L')):
                for i in range(n):
                    a = (i+.5*(layer % 2)+rand(-.2, .2))/n*2*np.pi
                    c, q = np.cos(a), np.sin(a)
                    if c > .5 and back:
                        continue
                    y = y0+rand(-26, 26)-14*max(c, 0)
                    at = lambda Y, k: np.interp(Y, table[:, 0], table[:, k])

                    def skin(Y, lift):
                        x0, x1, mid, w = (at(Y, k) for k in (1, 2, 3, 4))
                        return V((x0+x1)/2+c*((x1-x0)/2+lift), Y, mid+q*(w+lift))
                    L = length*rand(.82, 1.15)*(1-.34*max(c, 0))
                    flare = min(length*.2, 22)*(1.1-.5*c)
                    pts = [skin(y, -5), skin(min(y+L*.38, 935), 2+flare*.2), skin(min(y+L*.7, 955), 5+flare*.85), skin(min(y+L*.95, 974), 5+flare*1.25)]
                    pts = np.array(pts)*[1, 1, s]
                    names = [b+tag for b in chain_]

                    def bones(path, t):
                        lower = smooth(850, 905, path[:, 1])
                        return {names[1]: 1-lower, names[2]: lower}
                    card(part, pts, V(c, -.15, q*s), wide*rand(.9, 1.15), pick(kind, i+layer), bones, shade*rand(.94, 1.05), order=lambda p: feather_order(p, spec['feather_low']), sway=.35, flip=bool(rng.integers(2)), rows=max(4, spec['rows']-2), bow=.12)


def vines(part):
    """Yeleye ve kuyruğa dolanan iki ince canlı asma; birkaç yaprak."""
    routes = [([(1190,62),(1168,96),(1128,122),(1072,130),(1034,158),(1016,196),(988,226),(955,250),(938,282)], mane_bones, 36, [.1, .13, .52, .56, .93]),
              ]
    for pts, bones, lift, leaves in routes:
        for side in (1, -1):
            p = curve([(x, y, 0) for x, y in pts], 24)
            z = np.maximum(half(p[:, 0], p[:, 1]), 20)
            p[:, 2] = (cv2.GaussianBlur(z.astype(np.float32)[:, None], (1, 9), 2)[:, 0]+lift+3*np.sin(np.arange(24)*1.1))*side
            W = bones(side)(p, np.linspace(.4, .8, 24))
            vine_strip(part, p, V(0, -.3, side), W)
            for k in leaves:
                leaf(part, p, k, V(0, -.35, side), W)
    p = curve([(430,330,-20),(398,372,34),(372,420,48),(352,470,44),(334,520,48),(322,570,40),(330,620,20)], 22)
    W = tail_bones(p, np.linspace(.4, .9, 22))
    vine_strip(part, p, V(0, 0, 1), W)
    for k in (.35, .4, .74, .97):
        leaf(part, p, k, V(-.2, -.1, 1), W)


def vine_strip(part, p, n, W):
    m = len(p)
    d = unit(np.gradient(p, axis=0))
    side = unit(np.cross(d, n))
    P, N, U = [], [], []
    for k in range(4):
        a = k/3*np.pi
        e = np.cos(a)*side+np.sin(a)*unit(np.cross(side, d))*np.sign((np.cross(side, d)@n).mean())
        P.append(p+e*2.7)
        N.append(e)
        U.append(np.stack([VINE[0]+4+(VINE[2]-8)*np.linspace(0, 1, m), np.full(m, VINE[1]+2+(VINE[3]-4)*k/3)], 1))
    q, nn, uv = (np.stack(a, 1).reshape(m*4, -1) for a in (P, N, U))
    part.add(q, nn, uv, pack({k: np.repeat(np.broadcast_to(v, (m,)), 4) for k, v in W.items()}, m*4), (.5, .3, SKIN, 1), grid(m, 4))


def leaf(part, p, k, n, W, size=27):
    i = int(k*(len(p)-1))
    a = rand(0, 2*np.pi)
    n = unit(n+V(rand(-.3, .3), rand(-.3, .3), 0))
    u = unit(np.cross(n, V(np.cos(a), np.sin(a), 0)))
    v = np.cross(n, u)
    x, y, s = LEAF
    P, U, N = [], [], []
    for r in (0, .5, 1):
        for c in (-1, 0, 1):
            P.append(p[i]+n*(3+5*np.sin(r*2.4)-2.5*abs(c))+v*size*r+u*c*size*.36)
            U.append((x+s/2+c*s*.42, y+2+(s-4)*r))
            N.append(n+u*c*.5)
    part.add(P, N, U, pack({q: np.full(9, np.broadcast_to(w, (len(p),))[i]) for q, w in W.items()}, 9), (.5, .3, SKIN, 1), grid(3, 3))


def streaks():
    """Son basamakta omuzdan ve topuktan geriye savrulan ışık darbeleri."""
    part = Part()
    x, y, w, h = STREAK
    for s, tag in ((1, '.R'), (-1, '.L')):
        jobs = [('gogus', V(1035+rand(-50, 40), 330+38*k, 0), rand(150, 260), 26, k) for k in range(5)]
        jobs += [(b+tag, V(X+rand(-8, 8), Y, 0), rand(90, 150), 17, k) for b, X in (('incik', 985), ('artincik', 366)) for k, Y in enumerate((800, 850, 900))]
        for bone, root, L, wide, k in jobs:
            z = float(half(root[0], root[1]))+16 if bone == 'gogus' else (88 if 'art' not in bone else 112)
            root[2] = z*s
            end = root+V(-L, rand(-34, -6), s*rand(16, 44))
            mid = (root+end)/2+V(0, rand(10, 24), s*12)
            p = curve([root, mid, end], 7)
            d = unit(np.gradient(p, axis=0))
            side = unit(np.cross(d, V(0, -.25, s)))
            t = np.linspace(0, 1, 7)
            P = np.stack([p-side*wide/2, p+side*wide/2], 1).reshape(-1, 3)
            U = np.stack([np.stack([x+2+(w-4)*t, np.full(7, y+2.)], 1), np.stack([x+2+(w-4)*t, np.full(7, y+h-2.)], 1)], 1).reshape(-1, 2)
            phase = (k*.37+(s > 0)*.21+('art' in bone)*.5) % 1
            part.add(P, np.tile(V(0, -.3, s), (14, 1)), U, solid(14, bone), np.stack([np.full(14, phase), np.repeat(t, 2), np.full(14, GLOW), np.ones(14)], 1), grid(7, 2))
    return part


# Üç takım. Ölçüler piksel; kat sırası içten dışa.
SETS = [
    dict(rows=6, feather_low=.62, grow=1.62, top_lean=.72, tail_curl=.5, fringe_kind=-1,
         mane=[(18, 138, .6, 50, 2, .82, -1, -.15), (21, 122, .68, 46, 6, 1, -1, -.25)], top=(20, 84, 38, -1),
         fringe=[(46, 62, 6, 34), (66, 74, 22, 32), (62, 78, -20, 32), (30, 66, 34, 28), (28, 64, -34, 28)],
         tail_line=[(456,312,0),(410,318,0),(372,350,0),(350,430,0),(342,540,0),(340,640,0),(330,720,0)],
         tail=[(7, .02, .62, 66, 13, .82, -1), (9, .0, .8, 62, 22, .95, -1), (9, .3, 1, 64, 20, 1, -1)],
         feather=[(8, 868, 54, 30, True, 1, -1)]),
    dict(rows=7, feather_low=.62, top_lean=.86, tail_curl=1, fringe_kind=1,
         mane=[(10, 188, .7, 84, 3, .8, 0, -.3), (12, 176, .82, 76, 9, 1, 0, -.5)], top=(12, 104, 60, 1),
         fringe=[(50, 66, 6, 38), (72, 80, 24, 36), (68, 84, -22, 36), (30, 74, 38, 32), (28, 70, -38, 32)],
         tail_line=[(456,312,0),(402,304,0),(352,340,0),(318,430,0),(300,560,0),(296,690,0),(290,850,0)],
         tail=[(7, .02, .6, 96, 20, .8, 0), (9, 0, .74, 92, 36, .95, 0), (9, .34, .94, 92, 40, 1, 0), (7, .5, 1, 84, 26, 1, 0)],
         feather=[(10, 832, 100, 44, True, .92, -1), (8, 862, 76, 38, True, 1, -1)]),
    dict(rows=8, feather_low=.1, top_lean=.98, tail_curl=1.6, fringe_kind=1,
         mane=[(9, 262, .66, 112, 3, .8, 0, -.25), (11, 246, .8, 100, 11, .97, 0, -.45), (9, 196, .96, 82, 19, 1.04, 0, -.75)], top=(12, 148, 84, 0),
         fringe=[(58, 82, 8, 44), (92, 104, 30, 42), (84, 108, -28, 42), (34, 92, 46, 38), (30, 88, -46, 38), (66, 60, -6, 36)],
         tail_line=[(456,312,0),(396,298,0),(334,336,0),(286,440,0),(258,580,0),(242,730,0),(208,940,0)],
         tail=[(7, .02, .56, 132, 28, .8, 0), (9, 0, .66, 118, 52, .95, 0), (9, .3, .86, 116, 62, 1, 0), (8, .5, 1, 104, 44, 1.04, 0), (5, .62, 1, 84, 66, 1.06, 1)],
         feather=[(10, 766, 176, 58, False, .86, -1), (9, 780, 176, 66, False, .97, 1), (8, 822, 134, 54, False, 1.04, 1)]),
]


def hair(k, few=1, rows=None):
    global rng, rand
    rng = np.random.default_rng(40+k)
    rand = rng.uniform
    spec = dict(SETS[k])
    if rows:
        spec['rows'] = rows
    part = Part()
    mane(part, spec, few)
    tail(part, spec, few)
    feathers(part, spec, few)
    if k == 1 and few == 1:
        vines(part)
    return part


def tack(far=False):
    part = Part()
    cloth(part, .55 if far else 1)
    saddle(part, *((9, 4) if far else (19, 9)))
    bridle(part, 26 if far else 9, not far)
    if not far:
        stirrups(part)
    return part


def flesh(far=False):
    part = body('uzak' if far else 'ag')
    hooves(part, 8 if far else 18)
    eyes(part, *((2, 6) if far else (6, 14)))
    return part
