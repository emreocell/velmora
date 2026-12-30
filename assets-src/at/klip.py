"""Klipler: kaynak dörtnal ve tırıs yeni iskelete aktarılır, öteki adımlar bunların bacak döngülerinden kurulur.
python -B assets-src/at/klip.py [ad..] -> shots/calis/klip.npz. Eksenler: y yukarı, ileri -z, sağ +x; dönüşler dünya eksenine göredir."""
import os
import sys
import numpy as np
from iskelet import FORE_CHAIN, HIND_CHAIN, IX, NAMES, PARENT, REST, SOURCE, smooth
from kemik import clip, rest_world, source

N, G = len(NAMES), 9.81
LEGS = ('on.L', 'on.R', 'arka.L', 'arka.R')
CHAIN = {leg: [IX[b+leg[-2:]] for b in (FORE_CHAIN if leg.startswith('on') else HIND_CHAIN)] for leg in LEGS}
HOOF = {leg: CHAIN[leg][-1] for leg in LEGS}
UPPER = {leg: CHAIN[leg][:-2] for leg in LEGS}
# Eklemlerin ters kinematikteki payı: kürek ve kalça az, diz ve dirsek çok döner.
SHARE = {'on': (.35, .7, 1, .8), 'arka': (.7, 1, 1)}
# Tabanda toynak ekleminden uç ve ökçeye (y, z), metre.
SOLE = -REST[IX['toynak.R']][1]
TOE = {'on': REST[IX['toynak.R']][2]-(740-1079)/448, 'arka': REST[IX['arttoynak.R']][2]-(740-440)/448}
HEEL = {'on': (740-1002)/448-REST[IX['toynak.R']][2], 'arka': (740-360)/448-REST[IX['arttoynak.R']][2]}
OFFSET = np.array([REST[i]-(REST[PARENT[i]] if PARENT[i] >= 0 else 0) for i in range(N)])
ORDER = range(N)
SMALL = 1e-9

lerp = lambda a, b, k: a+(b-a)*k
wave = lambda p, k=1, at=0.: np.sin(2*np.pi*(k*p-at))


def spin(axis, a):
    """Eksen çevresinde dönüş matrisi; a dizi olabilir."""
    a, axis = np.asarray(a, float), np.asarray(axis, float)
    x, y, z = np.moveaxis(axis/np.linalg.norm(axis, axis=-1, keepdims=True), -1, 0)
    c, s = np.cos(a), np.sin(a)
    t = 1-c
    return np.stack([t*x*x+c, t*x*y-s*z, t*x*z+s*y, t*x*y+s*z, t*y*y+c, t*y*z-s*x, t*x*z-s*y, t*y*z+s*x, t*z*z+c], -1).reshape(np.broadcast(a, x).shape+(3, 3))


X, Y, Z = np.eye(3)
pitch, yaw, roll = (lambda a: spin(X, a)), (lambda a: spin(Y, a)), (lambda a: spin(Z, a))


def to_quat(R):
    """Dönüş matrisinden dördey (x, y, z, w); en büyük bileşenden kurulur."""
    m = R.reshape(-1, 3, 3)
    xx, yy, zz = m[:, 0, 0], m[:, 1, 1], m[:, 2, 2]
    four = np.stack([1+xx-yy-zz, 1-xx+yy-zz, 1-xx-yy+zz, 1+xx+yy+zz], 1)
    k = four.argmax(1)
    a, b, c = m[:, 2, 1]-m[:, 1, 2], m[:, 0, 2]-m[:, 2, 0], m[:, 1, 0]-m[:, 0, 1]
    d, e, f = m[:, 0, 1]+m[:, 1, 0], m[:, 0, 2]+m[:, 2, 0], m[:, 1, 2]+m[:, 2, 1]
    rows = np.stack([np.stack([four[:, 0], d, e, a], 1), np.stack([d, four[:, 1], f, b], 1), np.stack([e, f, four[:, 2], c], 1), np.stack([a, b, c, four[:, 3]], 1)], 1)
    q = rows[np.arange(len(m)), k]
    return (q/np.linalg.norm(q, axis=1, keepdims=True)).reshape(R.shape[:-2]+(4,))


def from_quat(q):
    from kemik import matrix
    return matrix(q)


def blend(A, B, k):
    """İki dönüş arasında; k dizi olabilir."""
    a, b = to_quat(A), to_quat(B)
    b = b*np.where((a*b).sum(-1, keepdims=True) < 0, -1, 1)
    q = lerp(a, b, np.asarray(k, float)[..., None])
    return from_quat(q/np.linalg.norm(q, axis=-1, keepdims=True))


def sample(track, u):
    """Döngülü dönüş dizisinden ara değer; u kare biriminde."""
    n = len(track)
    i = np.floor(u).astype(int)
    return blend(track[i % n], track[(i+1) % n], u-i)


class Pose:
    """Bütün karelerin yerel dönüşü ve kökün yeri."""
    def __init__(self, frames):
        self.L = np.tile(np.eye(3), (frames, N, 1, 1))
        self.root = np.zeros((frames, 3))

    def world(self):
        R, T = np.empty_like(self.L), np.empty((len(self.L), N, 3))
        for i in ORDER:
            k = PARENT[i]
            if k < 0:
                R[:, i], T[:, i] = self.L[:, i], OFFSET[i]+self.root
            else:
                R[:, i] = R[:, k]@self.L[:, i]
                T[:, i] = T[:, k]+(R[:, k]@OFFSET[i][:, None])[..., 0]
        return R, T

    def turn(self, bone, R):
        """Kemiğe üst kemiğin ekseninde ek dönüş."""
        i = IX[bone]
        self.L[:, i] = np.asarray(R)@self.L[:, i]


# --- kaynağın aktarımı ----------------------------------------------------------------------------
FLIP = np.diag([-1., 1, -1])


def retarget(name, start, count):
    """Kaynak klibin dünya dönüşleri -> yeni iskelette yerel dönüşler ve leğenin kayması."""
    names = list(source()['names'])
    bind = rest_world()[:, :3, :3]
    align = np.load('shots/calis/hiza.npz')
    T, R = clip(name)
    T, R = T[start:start+count], R[start:start+count]
    Q = np.array([[0, 0, 1], [0, -1, 0], [-1, 0, 0]], float)
    pose = Pose(count)
    W = np.tile(np.eye(3), (count, N, 1, 1))
    for i, n in enumerate(NAMES):
        k = PARENT[i]
        src = SOURCE[n]
        if not src or n.startswith(('kuyruk', 'kapak')):
            W[:, i] = W[:, k] if k >= 0 else np.eye(3)
        else:
            j = names.index(src)
            base = n.removesuffix('.L').removesuffix('.R')
            side = '.R' if n.endswith('.R') else '.L'
            P = Q if side == '.R' else np.diag([-1, 1, 1])@Q
            A = P@align[base+side]@P.T
            W[:, i] = FLIP@R[:, j]@bind[j].T@FLIP@A.T
        pose.L[:, i] = (W[:, k].transpose(0, 2, 1) if k >= 0 else np.eye(3))@W[:, i]
    p = T[:, names.index('pelvis')]@FLIP
    pose.root = p-p.mean(0)
    hoof = {leg: T[:, names.index(SOURCE[NAMES[HOOF[leg]]])]@FLIP for leg in LEGS}
    return pose, hoof


# --- bacak ------------------------------------------------------------------------------------------
def solve(pose, leg, goal, pastern, hoof, use=1., rounds=14):
    """Bacağı hedefe götürür: goal toynak eklemi (F,3); pastern ve hoof dünya dönüşleri. use 0..1 karelere pay."""
    R, T = pose.world()
    chain, upper = CHAIN[leg], UPPER[leg]
    share = SHARE[leg.split('.')[0]]
    k0 = PARENT[chain[0]]
    use = np.broadcast_to(np.asarray(use, float), (len(R),))
    fet, tip = chain[-2], chain[-1]
    pastern, hoof = blend(R[:, fet], pastern, use), blend(R[:, tip], hoof, use)
    aim = goal-(pastern@OFFSET[tip][:, None])[..., 0]
    now = [R[:, i].copy() for i in upper]
    at = [T[:, i].copy() for i in upper]
    first = at[0]

    def place():
        for j in range(1, len(upper)):
            at[j] = at[j-1]+(now[j-1]@OFFSET[upper[j]][:, None])[..., 0]
        return at[-1]+(now[-1]@OFFSET[fet][:, None])[..., 0]
    start = place()
    aim = start+(aim-start)*use[:, None]
    for _ in range(rounds):
        end = place()
        err = aim-end
        cols = [np.cross(X, end-at[j])*np.sqrt(share[j]) for j in range(len(upper))]+[np.cross(Z, end-first)*.8]
        J = np.stack(cols, 2)
        inv = np.linalg.solve(J@J.transpose(0, 2, 1)+np.eye(3)*2e-4, err[..., None])
        dq = np.clip((J.transpose(0, 2, 1)@inv)[..., 0], -.35, .35)
        side = roll(dq[:, -1]*.8)
        for j in range(len(upper)):
            for m in range(j, len(upper)):
                now[m] = pitch(dq[:, j]*np.sqrt(share[j]))@now[m]
        for m in range(len(upper)):
            now[m] = side@now[m]
    miss = np.linalg.norm(aim-place(), axis=1)
    up = R[:, k0]
    for i, W in zip(upper, now):
        pose.L[:, i] = up.transpose(0, 2, 1)@W
        up = W
    pose.L[:, fet] = up.transpose(0, 2, 1)@pastern
    pose.L[:, tip] = pastern.transpose(0, 2, 1)@hoof
    return miss.max()


def planted(leg, x, y, z, tip):
    """Düz basan toynağın eklem yeri; tip>0 ökçe kalkar ve uç yerde kalır, tip<0 önce ökçe basar."""
    kind = leg.split('.')[0]
    pivot = np.where(tip > 0, -TOE[kind], HEEL[kind])
    p = np.stack(np.broadcast_arrays(x*1., np.full_like(z, SOLE), pivot), -1)
    p[..., 0] = 0
    turned = (pitch(-tip)@p[..., None])[..., 0]
    base = np.stack(np.broadcast_arrays(x, y, z), -1)
    return base+p-turned


def stance_of(y, low):
    """Basış aralığı: döngüde en uzun alçak bölüm (başlangıç, uzunluk), kare."""
    n = len(y)
    on = y < low
    best = (0, 0)
    for s in range(n):
        if on[s] and not on[s-1]:
            k = 0
            while k < n and on[(s+k) % n]:
                k += 1
            best = max(best, (k, s))
    return best[1], best[0]


class Gait:
    """Kaynak adımın bacak döngüleri; evre 0 basış anıdır."""
    def __init__(self, name, start, count, low):
        self.pose, hoof = retarget(name, start, count)
        self.count = count
        R, T = self.pose.world()
        self.leg = {}
        for leg in LEGS:
            begin, size = stance_of(hoof[leg][:, 1], low)
            rel = T[:, HOOF[leg]]-T[:, CHAIN[leg][0]]
            self.leg[leg] = dict(begin=begin, duty=size/count, L=self.pose.L[:, CHAIN[leg]], hoof=T[:, HOOF[leg]], W=R[:, CHAIN[leg]], rel=rel)

    def phase(self, leg, p, duty):
        """Yeni adımın evresi (0 basış) -> kaynağın karesi. Basış ve salınım ayrı ayrı gerilir."""
        d = self.leg[leg]
        own = d['duty']
        u = np.where(p < duty, p/duty*own, own+(p-duty)/(1-duty)*(1-own))
        return d['begin']+u*self.count


FLOOR = -SOLE
# Havadaki toynağın yerden en az açıklığı, metre.
CLEAR = .022
# Basış yolunun ortası, dinlenmedeki toynağa göre (kaynak adımlardan ölçüldü; hedef duruşta arka ayaklar geridedir).
MIDDLE = {'on': -.03, 'arka': -.19}


def gait(src, T, duty, beats, travel, body, lift=1., fps=30, raise_=0., reach=0.):
    """Bir adım döngüsü. beats: bacak -> basış evresi; travel: basışta kat edilen yol (m); body(pose, p): gövde hareketi."""
    n = max(12, round(T*fps))
    p = np.arange(n+1)/n
    pose = Pose(n+1)
    body(pose, p)
    pose.root[:, 1] += raise_
    speed = travel/(duty*T)
    worst = 0
    for leg in LEGS:
        own = (p-beats[leg]) % 1
        u = src.phase(leg, own, duty)
        d = src.leg[leg]
        for j, i in enumerate(CHAIN[leg]):
            pose.L[:, i] = sample(d['L'][:, j], u)
        kind, side = leg.split('.')
        rest = REST[HOOF[leg]]
        x = np.full(n+1, rest[0])
        # Kaynaktaki salınım yolu yeni basış uçlarına oturtulur.
        path = sample_line(d['hoof'], u)
        k = own/duty
        mid = rest[2]+MIDDLE[kind]-reach*(1 if kind == 'on' else .4)
        front, back = mid-travel/2, mid+travel/2
        ends = [sample_line(d['hoof'], np.array([src.phase(leg, e, duty)]))[0] for e in (0., duty-1e-6)]
        z = np.where(k < 1, front+travel*k, back+(front-back)*np.clip((path[:, 2]-ends[1][2])/(ends[0][2]-ends[1][2]), -.07, 1.10))
        s = np.clip((own-duty)/(1-duty), 0, 1)
        high = np.maximum(path[:, 1]-lerp(ends[1][1], ends[0][1], s), 0)
        y = np.where(k < 1, FLOOR, FLOOR+high*lift+.012*np.sin(np.pi*s))
        # Kopuşta ökçe önce kalkar, basışta ökçe önce değer.
        off = smooth(.72, 1, k)*.62
        W = np.stack([sample(d['W'][:, j], u) for j in (-2, -1)], 1)
        tip = np.where(k < 1, off-.10*smooth(.12, 0, k), 0)
        goal = np.where((k < 1)[:, None], planted(leg, x, FLOOR+0*z, z, tip), np.stack([x, y, z], 1))
        fly = np.sin(np.pi*np.clip(s, 0, 1))**.5
        swing = lerp(lerp(.62, -.10, smooth(0, 1, s)), 0, fly)
        hoof = np.where((k < 1)[:, None, None], pitch(-tip), blend(pitch(-swing), W[:, 1], fly*.9))
        # Yük altında bilek çöker, havada kaynağın kıvrımı sürer.
        load = np.sin(np.pi*np.clip(k, 0, 1))*(k < 1)
        past = np.where((k < 1)[:, None, None], pitch(.34*load-tip*.75), blend(pitch(-swing*.75), W[:, 0], fly*.9))
        goal = np.where((k < 1)[:, None], goal, lift_off(leg, goal, s, k))
        goal[:, 1] += np.maximum(CLEAR*np.sin(np.pi*s)**.5*(k >= 1)-goal[:, 1]-lowest(leg, hoof), 0)
        worst = max(worst, solve(pose, leg, goal, past, hoof))
    return dict(pose=pose, t=p*T, hiz=speed, loop=True, miss=worst)


def lowest(leg, hoof):
    """Verilen dönüşte toynağın en alçak noktasının ekleme göre yüksekliği."""
    kind = leg.split('.')[0]
    return np.minimum(*((hoof@np.array([0, SOLE, e])[:, None])[:, 1, 0] for e in (-TOE[kind], HEEL[kind])))


def lift_off(leg, goal, s, k):
    """Kopuş ve basıştaki eğik toynağın yüksekliği salınımın uçlarına eklenir; yer değiştirme sürekli kalır."""
    zero = np.zeros(len(s))
    up = planted(leg, zero, zero+FLOOR, zero, zero+.62)-[0, FLOOR, 0]
    down = planted(leg, zero, zero+FLOOR, zero, zero-.10)-[0, FLOOR, 0]
    return goal+up*(smooth(.34, 0, s))[:, None]+down*(smooth(.8, 1, s))[:, None]


def sample_line(track, u):
    n = len(track)
    i = np.floor(u).astype(int)
    return lerp(track[i % n], track[(i+1) % n], (u-i)[:, None])


SPINE = ('sagri', 'bel', 'sirt', 'gogus', 'boyun1', 'boyun2', 'boyun3', 'boyun4', 'boyun5', 'bas', 'cene', 'kulak.L', 'kulak.R')


def borrow(src, pose, p, shift=0., share=1.):
    """Gövdeyi kaynağın döngüsünden alır; share dalganın gücüdür, ortalama duruş korunur."""
    u = (p+shift)*src.count
    pose.root += sample_line(src.pose.root, u)*share
    for b in SPINE:
        track = src.pose.L[:, IX[b]]
        mean = blend_mean(track)
        pose.L[:, IX[b]] = blend(np.repeat(mean[None], len(p), 0), sample(track, u), share)


def blend_mean(track):
    q = to_quat(track)
    q = q*np.where((q@q[0])[:, None] < 0, -1, 1)
    q = q.mean(0)
    return from_quat(q/np.linalg.norm(q))


def carry(pose, amount, head=0.):
    """Boyun taşıması: artı değer başı öne ve aşağı indirir (radyan, boyuna yayılır)."""
    for b, k in zip(('boyun1', 'boyun2', 'boyun3', 'boyun4', 'boyun5'), (.3, .22, .18, .16, .14)):
        pose.turn(b, pitch(-np.asarray(amount)*k*np.ones(len(pose.L))))
    pose.turn('bas', pitch(-np.asarray(head)*np.ones(len(pose.L))))


# --- kıl ve kuyruk ---------------------------------------------------------------------------------
STRANDS = [(['kuyruk1', 'kuyruk2', 'kuyruk3', 'kuyruk4', 'kuyruk5', 'kuyruk6'], (.92, .55, .3, .2, .14, .1), (.02, .10, 0)),
           (['yele1.L', 'yele2.L', 'yele3.L'], (.75, .5, .35), (-.02, -.12, .06)), (['yele1.R', 'yele2.R', 'yele3.R'], (.75, .5, .35), (.02, -.12, .06)), (['percem'], (.7,), (0, -.13, -.03))]
SUB = 4
# Zincirin bir ekleminde en çok kırılma (radyan), rüzgârın yüzde yüz savurduğu hız (m/sn), sönüm oranı.
BEND, STREAM, DAMP = .55, 11, .62
# Kuyruk ucunun yerden en az yüksekliği, metre; tutamlar kemiği bu kadar aşar. Eksik boy bütün halkalara paylaşılır.
TRAIL = .34
unit = lambda v: v/np.linalg.norm(v)


def strands(c):
    """Yele, kuyruk ve perçem: her halka kendi yönüne gecikerek döner; uca doğru gecikme büyür. Hız geriye savurur, gövdenin sıçraması geriden gelir."""
    pose, t = c['pose'], c['t']
    R, T = pose.world()
    n, dt = len(t), t[1]-t[0]
    blow = min(c.get('hiz', 0)/STREAM, 1.1)
    turns, warm = (4, 0) if c['loop'] else (1, 30)
    h = dt/SUB
    for bones, stiff, tip in STRANDS:
        ids = [IX[b] for b in bones]
        tail, up, m = bones[0] == 'kuyruk1', PARENT[ids[0]], len(ids)
        rest = [OFFSET[i] for i in ids[1:]]+[np.array(tip)]
        long, rest = [np.linalg.norm(v) for v in rest], [unit(v) for v in rest]
        if tail:
            # Hız arttıkça kuyruk kökten kalkar.
            rest = [pitch(-.8*blow*(1-j/m))@v for j, v in enumerate(rest)]
        root = T[:, up]+(R[:, up]@OFFSET[ids[0]][:, None])[..., 0]
        speed = np.gradient(root, dt, axis=0) if not c['loop'] else (np.roll(root[:-1], -1, 0)-np.roll(root[:-1], 1, 0))[np.arange(n) % (n-1)]/(2*dt)
        aim = [R[0, up]@v for v in rest]
        way, spin_ = [a.copy() for a in aim], [np.zeros(3) for _ in aim]
        out = np.empty((n, m, 3, 3))
        first = (turns-1)*(n-1)*SUB
        for f in range(-warm*SUB, turns*(n-1)*SUB+1):
            a = max(f, 0)/SUB
            i = int(a) % (n-1)
            k = a-int(a)
            high = lerp(root[i], root[i+1], k)[1]
            frame, push = blend(R[i, up], R[i+1, up], k), lerp(speed[i], speed[i+1], k)
            now = a*dt
            for j in range(m):
                breeze = .06*np.sin(now*2*np.pi/(n*dt-dt)*(2 if c['loop'] else 1)+j*.7)
                wave_ = np.sin(2*np.pi*(now/t[-1]-.75*j/m))*min(blow, 1) if tail and c['loop'] else 0
                wind = np.array([breeze, (.42 if tail else .16)*blow+.42*wave_, 1.35*blow])-push*np.array([.05, .13, .05])*(.5+.5*j/m)
                want = unit(frame@rest[j]*(.5+1.4*stiff[j])+np.array([0, -.28, 0])+wind)
                rate = 2*np.pi*(3.4-1.6*j/m)
                spin_[j] = spin_[j]+(rate*rate*(want-way[j])-2*DAMP*rate*spin_[j])*h
                way[j] = unit(way[j]+spin_[j]*h)
                if tail:
                    # Kuyruk bacakların arasına girmez.
                    way[j] = unit(np.array([way[j][0], way[j][1], max(way[j][2], .10)]))
                    least = np.clip((TRAIL-high)/sum(long[j:]), -1, .3)
                    if way[j][1] < least:
                        flat = way[j]*[1, 0, 1]
                        way[j] = flat/np.linalg.norm(flat)*np.sqrt(1-least*least)+least*Y
                S = arc(frame@rest[j], way[j], BEND)@frame
                way[j] = S@rest[j]
                frame = S
                high += way[j][1]*long[j]
                if f >= first and f % SUB == 0:
                    out[(f-first)//SUB, j] = S
        for j, i in enumerate(ids):
            above = R[:, up] if j == 0 else out[:, j-1]
            pose.L[:, i] = above.transpose(0, 2, 1)@out[:, j]
        if c['loop']:
            pose.L[-1, ids] = pose.L[0, ids]


def arc(a, b, most=np.pi):
    """a yönünü b yönüne götüren en kısa dönüş; most ile sınırlı."""
    a, b = a/np.linalg.norm(a), b/np.linalg.norm(b)
    v, c = np.cross(a, b), a@b
    s = np.linalg.norm(v)
    return np.eye(3) if s < 1e-7 else spin(v, min(np.arctan2(s, c), most))


# --- anahtar pozlu klipler ---------------------------------------------------------------------------
def track(keys, t):
    """(an, değer) anahtarlarından yumuşak eğri; uçlarda durur."""
    k, v = np.array([a for a, _ in keys], float), np.array([b for _, b in keys], float)
    m = np.zeros_like(v)
    if len(k) > 2:
        d = np.diff(v)/np.diff(k)
        same = d[:-1]*d[1:] > 0
        m[1:-1] = np.where(same, 2*d[:-1]*d[1:]/np.where(same, d[:-1]+d[1:], 1), 0)
    i = np.clip(np.searchsorted(k, t, 'right')-1, 0, len(k)-2)
    h = k[i+1]-k[i]
    s = np.clip((t-k[i])/h, 0, 1)
    return (1+2*s)*(1-s)**2*v[i]+s*(1-s)**2*h*m[i]+s*s*(3-2*s)*v[i+1]+s*s*(s-1)*h*m[i+1]


def body_keys(pose, t, K):
    """Gövde kanalları: x, y, z kayma; one eğim (artı burun aşağı), yat (artı sağa), bel kamburu, boyun, bas, yan (boyun dönüşü)."""
    at = lambda name: track(K[name], t) if name in K else np.zeros(len(t))
    pose.root += np.stack([at('x'), at('y'), at('z')], 1)
    pose.turn('govde', yaw(at('don'))@pitch(-at('one'))@roll(-at('yat')))
    arch = at('bel')
    pose.turn('bel', pitch(-arch*.5))
    pose.turn('sirt', pitch(arch*.35))
    pose.turn('gogus', pitch(arch*.35))
    pose.turn('sagri', pitch(at('sagri')))
    carry(pose, at('boyun'), at('bas'))
    for b, k in zip(('boyun1', 'boyun2', 'boyun3', 'boyun4', 'boyun5', 'bas'), (.14, .18, .2, .2, .14, .14)):
        pose.turn(b, yaw(at('yan')*k))
    pose.turn('bas', roll(at('basyat')))
    pose.turn('cene', pitch(-np.maximum(at('cene'), 0)))
    for s, k in (('.L', 1), ('.R', -1)):
        ear = at('kulak')+at('kulak'+s)
        pose.turn('kulak'+s, yaw(k*ear*.8)@pitch(ear*.55))
        pose.turn('kapak'+s, pitch(-at('goz')*.9))


def legs_keys(src, pose, t, K):
    """Bacak kanalları (bacak.ad): yer 0..1 tutunma payı, z ve x kayma, kay koşarken basan ayağın sabit hızlı geri gidişi, y yükseklik, tip ökçe açısı; kat 0..1 havada kıvrım, sal havada öne açılma (radyan)."""
    worst = 0
    for leg in LEGS:
        at = lambda name, d=0.: track(K[f'{leg}.{name}'], t) if f'{leg}.{name}' in K else np.full(len(t), d)
        kind, side = leg.split('.')
        d = src.leg[leg]
        # Kaynağın salınımındaki en kıvrık an kıvrım pozudur.
        tuck = int(np.linalg.norm(d['rel'], axis=1).argmin())
        fold, swing = at('kat'), at('sal')
        for j, i in enumerate(CHAIN[leg]):
            pose.L[:, i] = blend(np.tile(np.eye(3), (len(t), 1, 1)), np.repeat(d['L'][tuck, j][None], len(t), 0), fold)
        lead = CHAIN[leg][:2] if kind == 'on' else CHAIN[leg][:1]
        for i in lead:
            pose.turn(NAMES[i], pitch(swing/len(lead)))
        rest = REST[HOOF[leg]]
        tip = at('tip')
        slide = 0
        if f'{leg}.kay' in K:
            # Değme ve kopma kareleri de zeminle birlikte yürür.
            (t0, z0), (t1, z1) = K[f'{leg}.kay']
            slide = z0+(z1-z0)*(np.clip(t, t0-.05, t1+.05)-t0)/(t1-t0)
        goal = planted(leg, rest[0]+at('x')*np.sign(rest[0]), FLOOR+at('y'), rest[2]+at('z')+slide, tip)
        load = at('yuk')
        hold = at('yer', 1.)
        worst = max(worst, solve(pose, leg, goal, pitch(.3*load-tip*.75), pitch(-tip), hold))
        R, W = pose.world()
        i, up = HOOF[leg], CLEAR*smooth(0, .3, 1-hold)
        sunk = np.maximum(up-W[:, i, 1]-lowest(leg, R[:, i]), 0)
        if sunk.max() > 1e-4:
            solve(pose, leg, W[:, i]+sunk[:, None]*Y, R[:, CHAIN[leg][-2]], R[:, i])
    return worst


def keyed(src, T, K, loop=False, fps=30, idle=None):
    n = round(T*fps)
    t = np.arange(n+1)/n*T
    pose = Pose(n+1)
    if idle is not None:
        idle(pose, t)
    body_keys(pose, t, K)
    miss = legs_keys(src, pose, t, K)
    return dict(pose=pose, t=t, loop=loop, hiz=K.get('hiz', 0), miss=miss)


def pulse(*at, rise=.09, size=1.):
    """Kısa kıpırtılar: göz kırpma ve kulak seğirmesi."""
    return sorted([(a+d, v) for a in at for d, v in ((-rise, 0), (0, size), (rise*1.3, 0))])


def both(kind, **k):
    return {f'{kind}.{s}.{name}': v for s in 'LR' for name, v in k.items()}


# --- klipler ------------------------------------------------------------------------------------------
def build(want):
    fast, trot = Gait('Run_Gallop', 0, 15, .085), Gait('Trot', 0, 22, .075)
    for g, n in ((fast, 'dörtnal'), (trot, 'tırıs')):
        print(n, {k: (int(v['begin']), round(v['duty'], 2)) for k, v in g.leg.items()})
    of = lambda g, lead='arka.R': {leg: ((g.leg[leg]['begin']-g.leg[lead]['begin'])/g.count) % 1 for leg in LEGS}

    def swing_of(g, lead='arka.R'):
        return g.leg[lead]['begin']/g.count

    def walk(pose, p):
        # Leğen her arka basışta yana devrilir, baş ön ayak yüklenirken iner.
        pose.root += np.stack([.012*wave(p, 1, .12), .010*wave(p, 2, .10), .010*wave(p, 2, .3)], 1)
        pose.turn('govde', pitch(.010*wave(p, 2, .2)))
        pose.turn('sagri', yaw(.045*wave(p, 1, .05))@roll(.030*wave(p, 1, .3)))
        pose.turn('bel', yaw(-.030*wave(p, 1, .05)))
        pose.turn('gogus', yaw(-.030*wave(p, 1, .30))@roll(-.018*wave(p, 1, .55)))
        carry(pose, .20+.070*wave(p, 2, .16), .05-.045*wave(p, 2, .22))
        pose.turn('boyun2', yaw(.03*wave(p, 1, .3)))
        for s, k in (('.L', 1), ('.R', -1)):
            pose.turn('kulak'+s, yaw(k*(.10+.06*wave(p, 1, .4))))
    four = {'arka.L': 0, 'on.L': .25, 'arka.R': .5, 'on.R': .75}
    two = of(trot, 'arka.L')

    def ride(src, p0, share, neck, head, **more):
        def f(pose, p):
            borrow(src, pose, p, p0, share)
            carry(pose, neck, head)
            for bone, R in more.items():
                pose.turn(bone, R(p))
        return f
    three = {'arka.R': 0, 'arka.L': .27, 'on.R': .29, 'on.L': .55}

    def canter(pose, p):
        # Beşik: arka basarken önü yükselir, önder ön ayakta burun iner.
        pose.root += np.stack([.006*wave(p), .045*wave(p, 1, .47), .025*wave(p, 1, .2)], 1)
        pose.turn('govde', pitch(.085*wave(p, 1, -.16)))
        pose.turn('sagri', pitch(.10*wave(p, 1, .05)))
        pose.turn('bel', pitch(-.05*wave(p, 1, .05)))
        carry(pose, .16-.13*wave(p, 1, -.10), .06+.08*wave(p, 1, -.04))
        pose.turn('gogus', yaw(-.03+.012*wave(p))@roll(.02*wave(p, 1, .1)))
    jobs = dict(
        yuruyus=lambda: gait(trot, 1.10, .62, four, 1.02, walk, lift=.62, raise_=-.012),
        tiris=lambda: gait(trot, 22/30, trot.leg['arka.L']['duty'], two, 1.02, ride(trot, swing_of(trot, 'arka.L'), 1, .02, .04), raise_=-.004),
        eskin=lambda: gait(fast, .64, .36, three, 1.18, canter, lift=.74, raise_=-.02),
        dortnal=lambda: gait(fast, .50, .245, of(fast), 1.20, ride(fast, swing_of(fast), .92, .08, .06), raise_=-.045, reach=.03),
        tamhiz=lambda: gait(fast, .43, .205, of(fast), 1.26, ride(fast, swing_of(fast), 1.08, .30, .02), raise_=-.075, reach=.06),
        dinlenme=lambda: rest_clip(trot),
        esinme=lambda: paw(trot),
        kalkis=lambda: keyed(fast, .42, JUMP_UP, fps=60), havada=lambda: keyed(fast, .8, JUMP_AIR, loop=True), inis=lambda: keyed(fast, .56, JUMP_DOWN, fps=60),
        fren=lambda: keyed(trot, 1.25, STOP), sahlanma=lambda: keyed(fast, 2.7, REAR), cagrilma=lambda: keyed(fast, 1.9, CALL), dagilma=lambda: keyed(fast, 1.7, LEAVE))
    return {k: jobs[k]() for k in jobs if not want or k in want}


def rest_clip(src):
    """Dinlenme: kaynağın çiğnemesinden başın ve gövdenin ince kıpırtısı, üstüne ağırlık değiştirme, kulak ve göz."""
    T, fps = 9.4, 12
    n = round(T*fps)
    raw, _ = retarget('Chewing', 0, 282)
    u = np.arange(n+1)/n*282
    means = {b: blend_mean(raw.L[:, IX[b]]) for b in SPINE}

    def idle(pose, t):
        p = t/T
        for b in SPINE:
            fine = sample(raw.L[:, IX[b]], u)
            delta = means[b].T@fine if b != 'cene' else raw.L[0, IX[b]].T@fine
            pose.L[:, IX[b]] = blend(np.tile(np.eye(3), (n+1, 1, 1)), delta, 1 if b == 'cene' else .7)
        breath = wave(p, 3)
        pose.root[:, 1] += .003*breath
        pose.turn('gogus', pitch(.006*breath))
    K = {'x': [(0, 0), (1.2, 0), (2.4, .035), (5.6, .035), (6.8, 0), (9.4, 0)], 'y': [(0, 0), (1.2, 0), (2.4, -.012), (5.6, -.012), (6.8, 0), (9.4, 0)],
         'yat': [(0, 0), (1.2, 0), (2.4, .030), (5.6, .030), (6.8, 0), (9.4, 0)], 'boyun': [(0, .10), (2.2, .16), (4.6, .24), (6.6, .06), (8, .04), (9.4, .10)], 'bas': [(0, .04), (4.6, .02), (6.8, .08), (9.4, .04)],
         'yan': [(0, 0), (3, .06), (5.4, .02), (6.9, -.30), (8.1, -.26), (9.4, 0)], 'kulak': [(0, .1), (9.4, .1)],
         'kulak.L': pulse(1.5, 4.1, 4.4, rise=.16, size=.8), 'kulak.R': pulse(2.9, 6.6, rise=.2, size=.9), 'goz': pulse(.9, 3.6, 5.2, 7.7, rise=.12),
         # Boştaki arka ayak ucuna basar.
         'arka.L.tip': [(0, 0), (1.6, 0), (2.5, .85), (5.4, .85), (6.4, 0), (9.4, 0)], 'arka.L.z': [(0, -.16), (1.6, -.16), (2.5, -.24), (5.4, -.24), (6.4, -.16), (9.4, -.16)], 'arka.L.y': [(0, 0), (1.7, 0), (2.05, .05), (2.5, 0), (5.4, 0), (5.9, .05), (6.4, 0), (9.4, 0)]}
    # Hedef resimdeki duruş: uzak ayaklar gövdenin altına doğru.
    K['on.L.z'] = [(0, .13), (T, .13)]
    return keyed(src, T, K, loop=True, fps=fps, idle=idle)


def paw(src):
    """Eşinme: sağ ön ayak iki kez öne kalkar, toprağı geriye sıyırır; baş iner, bakar."""
    leg = 'on.R'
    K = {'boyun': [(0, .10), (.6, .55), (1.9, .62), (2.6, .2), (3, .10)], 'bas': [(0, .04), (.6, .16), (1.9, .2), (3, .04)], 'x': [(0, 0), (.4, -.045), (2.3, -.045), (2.9, 0), (3, 0)], 'z': [(0, 0), (.4, .03), (2.3, .03), (3, 0)],
         'yat': [(0, 0), (.4, -.03), (2.3, -.03), (3, 0)], 'one': [(0, 0), (.7, .02), (1.1, .035), (1.5, .02), (1.9, .035), (2.5, 0), (3, 0)], 'kulak': [(0, .1), (.5, -.2), (2.2, -.2), (3, .1)], 'goz': pulse(2.45, rise=.1),
         f'{leg}.y': [(0, 0), (.35, .04), (.62, .30), (.84, .05), (.95, .008), (1.18, .012), (1.42, .30), (1.64, .05), (1.75, .008), (1.98, .012), (2.25, .12), (2.6, 0), (3, 0)],
         f'{leg}.z': [(0, 0), (.35, -.04), (.62, -.24), (.84, -.40), (.95, -.36), (1.18, .20), (1.42, -.18), (1.64, -.40), (1.75, -.36), (1.98, .20), (2.25, .04), (2.6, 0), (3, 0)],
         f'{leg}.tip': [(0, 0), (.35, .5), (.62, 1.05), (.84, .25), (.95, .3), (1.18, .75), (1.42, 1.05), (1.64, .25), (1.75, .3), (1.98, .75), (2.25, .6), (2.6, 0), (3, 0)]}
    return keyed(src, 3, K)


JUMP_UP = {'hiz': 7, 'y': [(0, -.04), (.16, -.09), (.28, .05), (.42, .30)], 'one': [(0, 0), (.14, -.16), (.28, -.40), (.42, -.35)], 'bel': [(0, .05), (.14, .20), (.30, -.05), (.42, -.02)], 'sagri': [(0, .05), (.14, .20), (.29, -.12), (.42, -.10)],
           'boyun': [(0, .1), (.13, -.20), (.29, .10), (.42, .28)], 'bas': [(0, .05), (.13, .12), (.42, -.05)], 'kulak': [(0, 0), (.42, -.1)],
           **both('on', yer=[(0, 1), (.06, 1), (.11, 0), (.42, 0)], tip=[(0, .2), (.07, .7)], kat=[(0, 0), (.09, .4), (.22, .95), (.42, 1)], sal=[(0, -.3), (.1, -.2), (.24, .35), (.42, .5)]), 'on.R.kay': [(0, -.06), (.06, .36)], 'on.L.kay': [(0, -.16), (.06, .26)],
           **both('arka', yer=[(0, 0), (.08, .5), (.14, 1), (.26, 1), (.33, 0), (.42, 0)], y=[(0, .10), (.14, 0)], tip=[(.18, 0), (.26, .9)], kat=[(0, .6), (.14, .3), (.28, 0), (.42, .12)], sal=[(0, .1), (.14, .5), (.28, -.2), (.42, -.55)]), 'arka.R.kay': [(.14, -.50), (.26, .34)], 'arka.L.kay': [(.14, -.54), (.26, .30)]}
JUMP_AIR = {'hiz': 8, 'y': [(0, .34), (.4, .36), (.8, .34)], 'one': [(0, -.05), (.4, -.03), (.8, -.05)], 'bel': [(0, .06), (.4, .09), (.8, .06)], 'boyun': [(0, .30), (.4, .33), (.8, .30)], 'bas': [(0, -.02), (.4, -.04), (.8, -.02)],
            **both('on', yer=[(0, 0), (.8, 0)], kat=[(0, 1), (.4, .96), (.8, 1)], sal=[(0, .55), (.4, .59), (.8, .55)]), **both('arka', yer=[(0, 0), (.8, 0)], kat=[(0, .5), (.4, .55), (.8, .5)], sal=[(0, -.42), (.4, -.38), (.8, -.42)])}
JUMP_DOWN = {'hiz': 7, 'y': [(0, .30), (.10, .08), (.20, -.07), (.40, -.06), (.56, -.02)], 'one': [(0, .22), (.10, .24), (.20, .10), (.34, -.08), (.56, 0)], 'bel': [(0, .05), (.2, .10), (.34, .16), (.56, .02)], 'sagri': [(0, 0), (.32, .18), (.44, 0), (.56, 0)], 'boyun': [(0, .12), (.10, -.12), (.24, .30), (.56, .10)], 'bas': [(0, .02), (.24, .10), (.56, .05)],
             'on.R.yer': [(0, 0), (.095, 1), (.19, 1), (.25, 0), (.56, 0)], 'on.R.kay': [(.095, -.38), (.19, .285)], 'on.R.tip': [(.14, 0), (.195, .6)], 'on.R.yuk': [(.1, 0), (.15, 1), (.2, .1)], 'on.R.kat': [(0, .25), (.1, 0), (.2, .1), (.34, .9), (.56, .35)], 'on.R.sal': [(0, .62), (.1, .4), (.2, -.3), (.36, .2), (.56, .6)],
             'on.L.yer': [(0, 0), (.165, 1), (.26, 1), (.32, 0), (.56, 0)], 'on.L.kay': [(.165, -.42), (.26, .245)], 'on.L.tip': [(.21, 0), (.265, .6)], 'on.L.yuk': [(.17, 0), (.22, 1), (.27, .1)], 'on.L.kat': [(0, .45), (.16, 0), (.27, .1), (.42, .9), (.56, .6)], 'on.L.sal': [(0, .70), (.16, .5), (.27, -.3), (.44, .2), (.56, .5)],
             **both('arka', kat=[(0, .6), (.2, .6), (.3, .15), (.42, 0), (.56, .6)], sal=[(0, -.2), (.2, .2), (.3, .45), (.42, -.3), (.56, 0)]), 'arka.R.yer': [(0, 0), (.2, 0), (.275, 1), (.39, 1), (.45, 0), (.56, 0)], 'arka.R.kay': [(.275, -.50), (.39, .305)], 'arka.R.tip': [(.33, 0), (.40, .8)],
             'arka.L.yer': [(0, 0), (.23, 0), (.315, 1), (.43, 1), (.49, 0), (.56, 0)], 'arka.L.kay': [(.315, -.50), (.43, .305)], 'arka.L.tip': [(.37, 0), (.44, .8)]}
STOP = {'hiz': 0, 'y': [(0, -.02), (.28, -.20), (.62, -.22), (1.0, -.04), (1.25, 0)], 'z': [(0, 0), (.3, .10), (.62, .12), (1.0, .02), (1.25, 0)], 'one': [(0, 0), (.28, -.21), (.62, -.23), (.95, .03), (1.25, 0)], 'bel': [(0, 0), (.3, .26), (.62, .24), (1, 0)], 'sagri': [(0, 0), (.3, .34), (.62, .32), (1, 0)],
        'boyun': [(0, .1), (.24, -.34), (.6, -.26), (.95, .30), (1.25, .10)], 'bas': [(0, .04), (.24, .34), (.6, .30), (.95, 0), (1.25, .04)], 'kulak': [(0, 0), (.3, -.5), (.7, -.5), (1.25, .1)], 'cene': [(.1, 0), (.3, .16), (.6, .12), (.9, 0)],
        **both('on', z=[(0, -.10), (.24, -.42), (.62, -.40), (.80, -.2), (.98, 0)], y=[(0, .02), (.12, .10), (.24, 0), (.62, 0), (.80, .10), (.98, 0)], tip=[(0, 0), (.24, -.16), (.62, -.12), (.8, .3), (.98, 0)], yuk=[(.2, 0), (.35, .6), (.62, .5), (.8, 0)]),
        **both('arka', z=[(0, 0), (.22, -.44), (.66, -.46), (1.0, 0)], y=[(0, 0), (.12, .05), (.22, 0), (.72, 0), (.86, .05), (1.0, 0)], yuk=[(.18, 0), (.32, 1), (.66, .9), (.9, 0)])}
STOP['on.L.z'] = [(0, -.02), (.30, -.32), (.62, -.32), (.72, -.2), (.90, 0)]
REAR = {'y': [(0, 0), (.30, -.10), (.80, -.02), (1.35, .01), (1.75, -.03), (2.15, -.07), (2.7, 0)], 'z': [(0, 0), (.30, .06), (.80, .22), (1.35, .24), (1.8, .14), (2.2, 0), (2.7, 0)], 'one': [(0, 0), (.28, .05), (.85, -.86), (1.35, -.94), (1.75, -.60), (2.12, .04), (2.7, 0)],
        'bel': [(0, 0), (.3, .2), (.9, .05), (1.5, .08), (2.1, .15), (2.7, 0)], 'sagri': [(0, 0), (.3, .15), (.85, .32), (1.4, .34), (2.0, .1), (2.7, 0)], 'boyun': [(0, .1), (.28, .25), (.80, .34), (1.35, .20), (1.75, .10), (2.15, .34), (2.7, .1)], 'bas': [(0, .04), (.28, .18), (.85, .40), (1.35, .30), (2.1, .12), (2.7, .04)],
        'kulak': [(0, 0), (.6, -.45), (1.6, -.45), (2.7, .1)], 'cene': [(.5, 0), (.9, .22), (1.3, .20), (1.7, 0)], 'yan': [(0, 0), (.9, .10), (1.4, -.08), (2.2, 0)],
        **both('arka', z=[(0, 0), (.14, 0), (.36, -.24), (2.2, -.24), (2.45, 0)], y=[(0, 0), (.14, 0), (.25, .05), (.36, 0), (2.2, 0), (2.32, .05), (2.45, 0)], yuk=[(.3, 0), (.6, .9), (1.6, .8), (2.2, .2), (2.6, 0)]),
        'on.L.yer': [(0, 1), (.30, 1), (.48, 0), (1.92, 0), (2.08, 1), (2.7, 1)], 'on.R.yer': [(0, 1), (.30, 1), (.48, 0), (1.98, 0), (2.14, 1), (2.7, 1)],
        'on.L.kat': [(.3, 0), (.62, .95), (.95, .55), (1.22, .98), (1.55, .60), (1.9, .25), (2.08, 0)], 'on.R.kat': [(.3, 0), (.62, .85), (.95, .98), (1.22, .55), (1.55, .95), (1.9, .30), (2.14, 0)],
        'on.L.sal': [(.3, 0), (.62, .55), (.95, .95), (1.22, .50), (1.55, .85), (1.9, .30), (2.08, 0)], 'on.R.sal': [(.3, 0), (.62, .50), (.95, .45), (1.22, .95), (1.55, .50), (1.9, .35), (2.14, 0)],
        **both('on', yuk=[(2.05, 0), (2.18, 1), (2.4, .1)], tip=[(.2, 0), (.34, .5), (1.9, 0)])}
CALL = {'y': [(0, -.42), (.30, -.36), (.75, -.02), (1.1, .01), (1.9, 0)], 'z': [(0, .25), (.75, 0), (1.9, 0)], 'one': [(0, -.10), (.4, .12), (.8, 0), (1.9, 0)], 'bel': [(0, .3), (.7, .04), (1.2, 0)], 'boyun': [(0, .95), (.45, .8), (.9, -.28), (1.2, .02), (1.42, -.12), (1.9, .10)], 'bas': [(0, .5), (.5, .4), (.9, -.12), (1.2, .22), (1.45, -.02), (1.9, .04)],
        'yan': [(.8, 0), (1.05, .18), (1.35, -.16), (1.7, 0)], 'kulak': [(0, -.4), (.8, .2), (1.9, .1)], 'goz': [(0, 1), (.6, 1), (.8, 0)],
        **both('on', z=[(0, .05), (.4, .05), (.7, 0)], y=[(0, 0), (.3, 0), (.5, .06), (.7, 0)], yuk=[(0, .8), (.7, .1), (1, 0)]), **both('arka', z=[(0, -.22), (.5, -.22), (.8, 0)], y=[(0, 0), (.5, 0), (.65, .05), (.8, 0)], yuk=[(0, .8), (.7, .2), (1, 0)])}
LEAVE = {'y': [(0, 0), (.30, -.10), (.62, .10), (1.1, .52), (1.7, .95)], 'z': [(0, 0), (.3, .06), (.7, -.12), (1.7, -.9)], 'one': [(0, 0), (.3, -.05), (.62, -.42), (1.2, -.34), (1.7, -.22)], 'bel': [(0, 0), (.3, .2), (.7, -.04), (1.7, 0)], 'sagri': [(0, 0), (.3, .16), (.62, -.08), (1.7, -.05)],
         'boyun': [(0, .1), (.3, -.2), (.7, .12), (1.7, .3)], 'bas': [(0, .04), (.3, .14), (1.7, -.05)],
         **both('on', yer=[(0, 1), (.26, 1), (.42, 0), (1.7, 0)], tip=[(.1, 0), (.3, .6)], kat=[(.26, 0), (.55, .95), (1.7, .8)], sal=[(.26, 0), (.6, .5), (1.7, .7)]),
         **both('arka', yer=[(0, 1), (.62, 1), (.78, 0), (1.7, 0)], z=[(0, 0), (.1, 0), (.28, -.2), (.7, -.1)], y=[(0, 0), (.1, 0), (.19, .05), (.28, 0)], tip=[(.4, 0), (.66, 1)], kat=[(.62, 0), (1.7, .45)], sal=[(.62, 0), (.9, -.55), (1.7, -.25)])}


def report(name, c):
    """Kayma: art arda iki karede yerde olan aynı toynak noktasının zemine göre yer değiştirmesi (cm/kare)."""
    R, T = c['pose'].world()
    belt = np.array([0, 0, c['hiz']*(c['t'][1]-c['t'][0])])
    slip, low = 0, 9
    for leg in LEGS:
        kind, i = leg.split('.')[0], HOOF[leg]
        for end in (-TOE[kind], HEEL[kind]):
            p = T[:, i]+(R[:, i]@np.array([0, SOLE, end])[:, None])[..., 0]
            down = p[:, 1] < .006
            step = np.linalg.norm((p[1:]-p[:-1]-belt)[:, [0, 2]], axis=1)[down[1:] & down[:-1]]
            slip, low = max(slip, step.max(initial=0)), min(low, p[:, 1].min())
    print(f"{name:9s} {c['t'][-1]:.2f} sn  hız {c['hiz']:.2f} m/sn  hedef sapması {c['miss']*100:.1f} cm  kayma {slip*100:.2f} cm/kare  en alçak {low*100:.1f} cm")


if __name__ == '__main__':
    made = build(sys.argv[1:])
    store = 'shots/calis/klip.npz'
    out = dict(np.load(store)) if sys.argv[1:] and os.path.exists(store) else {}
    for name, c in made.items():
        strands(c)
        report(name, c)
        L = c['pose'].L
        if c['loop']:
            L[-1], c['pose'].root[-1] = L[0], c['pose'].root[0]
        out |= {f'{name}_q': to_quat(L).astype(np.float32), f'{name}_kok': c['pose'].root, f'{name}_t': c['t'], f'{name}_hiz': c['hiz'], f'{name}_dongu': int(c['loop'])}
    out['names'] = np.array([k[:-2] for k in out if k.endswith('_q')])
    np.savez(store, **out)
