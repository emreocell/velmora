"""Kaynak gövdeyi hedefin duruşuna ve silüetine oturtur. python -B assets-src/at/govde.py -> shots/calis/ham.npz
Sıra: kemik kemik benzerlik dönüşümü, bacakta satır satır, gövde ve başta çizgi boyunca yumuşak eğme."""
import numpy as np
import cv2
from iskelet import *
from kemik import clip, rest_world, source
from olcu import *

data = dict(source())
SN = list(data['names'])
BIND = rest_world()
to_px = lambda p: np.stack([CENTER+p[..., 2]/SCALE, GROUND-p[..., 1]/SCALE, p[..., 0]/SCALE], -1)
unit = lambda v: v/np.linalg.norm(v, axis=-1, keepdims=True)
AXIS = np.array([[0, 0, 1], [0, -1, 0], [1, 0, 0]], float)      # kaynak ekseni -> piksel ekseni

# Kemik: (ucundaki eklem, hedefte ucun yeri, dikine kalınlık, yana kalınlık). Uç verilmezse çocuğunun yeri.
END = dict(sagri=('tail_01', None), bel=('spine_02', None), sirt=('spine_03', None), gogus=('neck_01', None), boyun1=('neck_02', None), boyun2=('neck_03', None), boyun3=('neck_04', None), boyun4=('neck_05', None),
           boyun5=('head', None), kuyruk1=('tail_03', None), kuyruk2=('tail_05', (362, 338, 0)), kuyruk3=('tail_07', (326, 346, 0)), kuyruk4=('tail_hair_01', (300, 352, 0)),
           kurek=('humerus', None), kol=('radius', None), onkol=('metacarpus', None), incik=('fore_pastern', None), bilek=('fore_hoof', None),
           uyluk=('tibia', None), baldir=('metatarsus', None), artincik=('hind_pastern', None), artbilek=('hind_hoof', None))
CHILD = dict(sagri='kuyruk1', bel='sirt', sirt='gogus', gogus='boyun1', boyun1='boyun2', boyun2='boyun3', boyun3='boyun4', boyun4='boyun5', boyun5='bas', kuyruk1='kuyruk2',
             kurek='kol', kol='onkol', onkol='incik', incik='bilek', bilek='toynak', uyluk='baldir', baldir='artincik', artincik='artbilek', artbilek='arttoynak')
GIRTH = dict(boyun1=1.04, boyun2=1.08, boyun3=1.1, boyun4=1.08)
# Baş: göz ve burun ucu resimdeki yerine gelir.
HEAD_TURN, HEAD_SCALE = np.radians(19), .965
KEEP = {'gogus': (1, 1.03), 'sirt': (1, 1.02)}


def at(name, side='.L'):
    """Kaynak eklemi, piksel. Sağ yan sola aynalanır."""
    return to_px(BIND[SN.index(name if name in SN else name+side)][:3, 3])*[1, 1, 1 if side == '.L' else -1]


def fits(side='.L'):
    """Yeni kemik -> (3x4) piksel dönüşümü. Kaynağın sol yanı x>0 tarafındadır; ağ sol yandan alınır, sağ yalnız kliplerin hizası içindir."""
    out = {}
    for new, (tip, goal) in END.items():
        src = next(s for k, s in SOURCE.items() if k.removesuffix(side) == new)
        m = np.diag([1, 1, 1 if side == '.L' else -1])@AXIS@BIND[SN.index(src)][:3, :3]
        a, b = at(src, side), at(tip, side)
        A, B = joint(new), np.array(goal, float) if goal else joint(CHILD[new])
        s, t = unit(b-a), unit(B-A)
        lat = m[:, 0]*np.sign(m[2, 0])
        lat = unit(lat-s*(lat@s))
        ref = np.array([0, 0, 1.])
        ref = unit(ref-t*(ref@t))
        Fs, Ft = np.stack([s, np.cross(s, lat), lat]), np.stack([t, np.cross(t, ref), ref])
        long = np.linalg.norm(B-A)/np.linalg.norm(b-a)
        g = GIRTH.get(new, 1)
        M = Ft.T@np.diag([long, g, KEEP.get(new, (1, g))[1]])@Fs
        out[new] = np.c_[M, A-M@a]
    # Baş tek parça döner; yanal ekseni kemikten gelir, boyun dönüklüğü silinir.
    m = AXIS@BIND[SN.index('head')][:3, :3]
    lat = unit(m[:, 0]*np.sign(m[2, 0]))
    fwd = unit(np.cross([0, 1., 0], lat)*1.)
    fwd = fwd*np.sign(fwd[0])
    Fs = np.stack([fwd, np.cross(lat, fwd), lat])
    if Fs[1, 1] < 0:
        Fs[1] *= -1
    c, s = np.cos(HEAD_TURN), np.sin(HEAD_TURN)
    M = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])@Fs*HEAD_SCALE
    # Karşı göz aynalanmış okunur; orta nokta kendi yanlarıyla bulunur.
    eye = (at('eye')+at('eye', '.R')*[1, 1, -1])/2*[1, 1, 1 if side == '.L' else -1]
    out['bas'] = np.c_[M, np.array([EYE[0], EYE[1], 0])-M@eye]
    out['cene'] = out['kulak'] = out['kapak'] = out['bas']
    out['toynak'], out['arttoynak'] = hoof(out, 'bilek', 'fore_hoof', 'toynak', 1), hoof(out, 'artbilek', 'hind_hoof', 'arttoynak', 1)
    return out


def hoof(out, up, src, new, scale):
    M = np.eye(3)*scale
    return np.c_[M, joint(new)-M@at(src)]


def calm(key):
    """Yüz kemikleri tırıstaki dinlenik yerine gelir: ağız kapalı, göz açık. Gövde bağ pozunda kalır."""
    p, j, w = data[key+'_p']+(data['kapali'] if key == 'govde' else 0), data[key+'_j'], data[key+'_w']
    T, R = clip('Trot')
    head = SN.index('head')
    parent = data['parent']
    move = np.repeat(np.eye(4)[None], len(SN), 0)
    for i in range(len(SN)):
        k = i
        while k >= 0 and k != head:
            k = parent[k]
        if k == head and i != head and not SN[i].startswith('ear'):
            world4 = lambda n: np.r_[np.c_[R[0, n], T[0, n]], [[0, 0, 0, 1]]]
            move[i] = BIND[head]@np.linalg.inv(world4(head))@world4(i)@np.linalg.inv(BIND[i])
    q = np.einsum('vk,vkij,vj->vi', w, move[j], np.c_[p, np.ones(len(p))])
    return q[:, :3]


def weights(key='govde'):
    """Yansız yeni kemiklere ağırlık. Karşı yanın payı aynı ada düşer; orta düzlemde bakışım korunur."""
    names = list(dict.fromkeys(n.removesuffix('.L').removesuffix('.R') for n in NAMES))
    j, w = data[key+'_j'], data[key+'_w']
    out = np.zeros((len(j), len(names)))
    for i, n in enumerate(SN):
        hit = merged(n)
        share = (w*(j == i)).sum(1)
        for h in hit:
            out[:, names.index(h)] += share/len(hit)
    return names, out/out.sum(1, keepdims=True)


def pose(p, names, W, F):
    q = np.zeros_like(p)
    for i, n in enumerate(names):
        if W[:, i].any():
            q += W[:, i:i+1]*(p@F[n][:, :3].T+F[n][:, 3])
    return q


def weld(p, t):
    """Doku dikişindeki eş köşeler tek köşe olur."""
    _, first, back = np.unique(np.round(p*2e5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    t = back.reshape(-1)[t]
    return first, t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


def adjacency(n, t):
    e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1), axis=0)
    return np.r_[e, e[:, ::-1]]


def smear(p, e, on, rounds):
    """Seçili köşeleri kenarı sabit zar gibi gerer."""
    use = e[on[e[:, 0]]]
    count = np.bincount(use[:, 0], minlength=len(p))[:, None]
    for _ in range(rounds):
        mean = np.stack([np.bincount(use[:, 0], p[use[:, 1], k], len(p)) for k in range(3)], 1)/np.maximum(count, 1)
        p = np.where(on[:, None], mean, p)
    return p


def normals(p, t):
    n = np.cross(p[t[:, 1]]-p[t[:, 0]], p[t[:, 2]]-p[t[:, 0]])
    out = np.stack([np.bincount(t.ravel(), np.repeat(n[:, k], 3), len(p)) for k in range(3)], 1)
    return out/np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)


def blur(v, sigma):
    """Satırlar boyunca Gauss."""
    r = int(3*sigma+1)
    k = np.exp(-.5*(np.arange(-r, r+1)/sigma)**2)
    pad = np.pad(v, ((r, r), (0, 0)), 'edge')
    return np.stack([np.convolve(pad[:, i], k/k.sum(), 'valid') for i in range(v.shape[1])], 1)


def edge_line(p, t, hide):
    """Yarım gövdenin yandan dış çizgisi: nokta ve dışa bakan yön."""
    m = np.zeros((1100, 1536), np.uint8)
    use = t[(p[t][..., 2].mean(1) > 0) & ~hide[t].any(1)]
    for f in use:
        cv2.fillConvexPoly(m, np.round(p[f][:, :2]*16).astype(np.int32), 1, shift=4)
    c = max(cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0].astype(float)
    return outward(blur(np.r_[c[-20:], c, c[:20]], 2)[20:-20][::3])


def outward(c):
    d = np.roll(c, -2, 0)-np.roll(c, 2, 0)
    n = unit(np.stack([d[:, 1], -d[:, 0]], 1)+1e-9)
    x, y = c.T
    return c, n*np.sign((x*np.roll(y, -1)-np.roll(x, -1)*y).sum())


def bend(p, t, hide):
    """Sırt, boyun, baş ve karın çizgisi hedefin üstüne taşınır; iç noktalar yakındaki çizgiyi izler."""
    goal, gn = outward(spline(TRUNK)[::2])
    x, y = goal.T
    keep = ~(((x < 600) & (y > 505)) | ((x > 925) & (x < 1100) & (y > 535)))
    goal, gn = goal[keep], gn[keep]
    for sigma in (90, 60, 40, 28, 22):
        c, cn = edge_line(p, t, hide)
        cost = ((goal[:, None]-c[None])**2).sum(2)+2600*(1-gn@cn.T)
        near = cost.argmin(1)
        good = ((goal-c[near])**2).sum(1) < 70**2
        root, step = c[near][good], (goal-c[near])[good]
        far = ((p[:, None, :2]-root[None])**2).sum(2)
        w = np.exp(-far/(2*sigma**2))
        soft = w.sum(1, keepdims=True)
        fall = np.exp(-far.min(1)/(2*(2.2*sigma)**2))[:, None]
        p = p.copy()
        p[:, :2] += w@step/np.maximum(soft, 1e-9)*fall*(1-smooth(560, 640, p[:, 1:2]))
    print('çizgi sapması px', np.abs((step*gn[good]).sum(1)).mean().round(2))
    return p


def legs(p, table, on):
    """Satır satır: ön ve arka kenar, orta düzlem ve kalınlık çizimdekine oturur."""
    t = np.array(table, float)
    rows = np.array([y for y in np.arange(560, 975, 3.) if (on & (np.abs(p[:, 1]-y) < 4)).any()])
    lines = []
    for y in rows:
        s = p[on & (np.abs(p[:, 1]-y) < 4)]
        lines.append([s[:, 0].min(), s[:, 0].max(), s[:, 2].min(), s[:, 2].max()])
    lines = blur(np.array(lines), 1.5)
    have = [np.interp(p[:, 1], rows, lines[:, k]) for k in range(4)]
    want = [np.interp(p[:, 1], t[:, 0], t[:, k]) for k in range(1, 5)]
    q = p.copy()
    q[:, 0] = want[0]+(p[:, 0]-have[0])/(have[1]-have[0])*(want[1]-want[0])
    q[:, 2] = want[2]+(p[:, 2]-(have[2]+have[3])/2)/((have[3]-have[2])/2)*want[3]
    k = smooth(570, 665, p[:, 1])*on
    return p+(q-p)*k[:, None]


# Boyun ve göğüs dolgunluğu: kemik -> yana pay.
FULL = dict(boyun1=1.12, boyun2=1.16, boyun3=1.16, boyun4=1.12, boyun5=1.05, gogus=1.04)

if __name__ == '__main__':
    F = fits()
    turn = lambda M: (lambda u, _, v: u@v)(*np.linalg.svd(M[:, :3]))
    np.savez('shots/calis/hiza.npz', **{k+side: turn(M) for side in ('.L', '.R') for k, M in fits(side).items()})
    names, W = weights()
    first, t = weld(data['govde_p'], data['govde_t'])
    W = W[first]
    p = pose(to_px(calm('govde')[first]), names, W, F)
    share = lambda *ks: sum(W[:, names.index(k)] for k in ks)
    e = adjacency(len(p), t)
    # Boyun kökündeki basamak: ağırlık sınırında kısa gevşetme.
    fold = (p[:, 2] < 60) & (np.hypot(p[:, 0]-985, p[:, 1]-235) < 60)
    p = smear(p, e, fold, 60)
    n = normals(p, t)
    belly = (np.abs(p[:, 2]) < 50) & (p[:, 0] > 535) & (p[:, 0] < 700) & (p[:, 1] > 500) & (share('uyluk', 'baldir') < .55)
    p = smear(p, e, belly, 1500)
    p[:, 2] *= 1+sum(W[:, names.index(k)]*(v-1) for k, v in FULL.items())
    hide = share('kuyruk2', 'kuyruk3', 'kuyruk4') > .5
    p = bend(p, t, hide | (share('kulak') > .5))
    right = p[:, 2] > 0
    p = legs(p, FORE, right & (p[:, 0] > 760) & (share('onkol', 'incik', 'bilek', 'toynak') > .3))
    p = legs(p, HIND, right & (p[:, 0] < 760) & (share('uyluk', 'baldir', 'artincik', 'artbilek', 'arttoynak') > .3))
    t = t[~hide[t].any(1)]
    eye = pose(to_px(calm('gozL')), *weights('gozL'), F)
    np.savez('shots/calis/ham.npz', p=p, q=t, n=normals(p, t), W=W, names=np.array(names), uv=data['govde_uv'][first], eye=np.r_[eye.mean(0), np.ptp(eye, axis=0).mean()/2])
    print(len(p), 'köşe; göz', eye.mean(0).round(1), (np.ptp(eye, axis=0)/2).round(1))
