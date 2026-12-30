"""Ayağı yere bağlar: basan taban kaymaz, batmaz; savrulan ayak yere sürtmez; bacağın yetmediği yerde kalça iner."""
import numpy as np
from ag import smooth
from durus import D, eul, rot, solve
from iskelet import BONES, IX, J, PARENT, REST

REACH = .995 * (np.linalg.norm(J('shin_r') - J('leg_r')) + np.linalg.norm(J('foot_r') - J('shin_r')))
ANKLE = J('foot_r')[1]
HEEL, BALL, TIP = np.array([0, -ANKLE, .062]), np.array([.032, -ANKLE, -.112]), np.array([.018, -.034, -.070])   # bileğe göre topuk ve ayak kökü tabanı; parmak eklemine göre uç
CLEAR = .012                              # savrulan tabanın yerden en az yüksekliği


def sole(q, s):
    """(bilek, topuk, kök, uç, ayak dönüşü); hepsi `s` yanının aynalı uzayında."""
    A, F = np.array(q['foot_' + s], float), eul(q['f' + s]); toe = F @ (BALL + [0, .034, 0]) + F @ rot((1, 0, 0), D(float(np.ravel(q.get('toe_' + s, 0))[0]))) @ TIP
    return A, A + F @ HEEL, A + F @ BALL, A + toe, F


def lowest(q, s): return min(p[1] for p in sole(q, s)[1:3])


def clear(q, floor=0.):
    """Tabanı yere batan ayağı kaldırır."""
    q = dict(q)
    for s in 'rl':
        dip = floor - min(p[1] for p in sole(q, s)[1:4])
        if dip > 0: q['foot_' + s] = np.array(q['foot_' + s], float) + [0, dip, 0]
    return q


def stand(frames, still=.03, low=.030):
    """Yerinde yapılan hareket: yere değen ve duran ayak o yerde çakılı kalır, kalkarken bırakılır."""
    frames = [clear(q) for q in frames]; n = len(frames)
    for s in 'rl':
        P = np.array([sole(q, s)[2] for q in frames]); A = np.array([q['foot_' + s] for q in frames], float); down = np.array([lowest(q, s) < low for q in frames]); move = np.zeros((n, 3)); spans = runs(down)
        for a, b in spans:
            if np.linalg.norm(np.ptp(P[a:b + 1], axis=0)[[0, 2]]) > still * 4: continue
            home = np.median(P[a:b + 1], axis=0); move[a:b + 1] = home - P[a:b + 1]; move[a:b + 1, 1] = [-lowest(q, s) for q in frames[a:b + 1]]
        move = spread(move, down)
        for q, a, m in zip(frames, A, move): q['foot_' + s] = a + m
    return settle([clear(q) for q in frames])


def runs(mask):
    out, a = [], None
    for i, m in enumerate(list(mask) + [False]):
        if m and a is None: a = i
        if not m and a is not None: out.append((a, i - 1)); a = None
    return out


def spread(move, fixed):
    """Çakılı anların arasındaki kaymayı yumuşakça taşır."""
    at = np.flatnonzero(fixed); out = move.copy()
    if not len(at): return out
    for i in np.flatnonzero(~fixed):
        a, b = at[at < i], at[at > i]
        if not len(a): out[i] = move[b[0]] * smooth(-6, 0, i - b[0])
        elif not len(b): out[i] = move[a[-1]] * smooth(6, 0, i - a[-1])
        else: out[i] = move[a[-1]] + (move[b[0]] - move[a[-1]]) * smooth(a[-1], b[0], i)
    return out


def hip_joint(q, s):
    m = np.array([1.0 if s == 'r' else -1, 1, 1]); return J('hips') + np.asarray(q['hip'], float) + eul(q['hipr']) @ ((J('leg_r') - J('hips')) * m)


def settle(frames, closed=False):
    """Uzanamayan bacak için kalçayı indirir; iniş komşu karelere yayılır ki gövde sıçramasın."""
    need = np.zeros(len(frames))
    for i, q in enumerate(frames):
        for s in 'rl':
            m = np.array([1.0 if s == 'r' else -1, 1, 1]); d = hip_joint(q, s) - np.asarray(q['foot_' + s], float) * m; flat = d[0] ** 2 + d[2] ** 2
            if d[1] ** 2 + flat > REACH ** 2: need[i] = max(need[i], d[1] - np.sqrt(max(REACH ** 2 - flat, .04)))
    wide = np.pad(need, 3, mode='wrap' if closed else 'edge'); peak = np.max([np.roll(wide, k) for k in range(-3, 4)], 0); drop = np.convolve(np.pad(peak, 3, mode='edge'), np.hanning(9)[1:-1] / np.hanning(9).sum(), 'valid')[3:-3]
    return [{**q, 'hip': np.asarray(q['hip'], float) - [0, max(a, b), 0]} for q, a, b in zip(frames, drop, need)]


def tread(frames, speed, T, spans, lane=None, way=(0, 0, 1), front=None):
    """Yürüyen döngü. Son kare ilkidir. `spans`: {yan: (basış başı, sonu)} döngü payı; basan taban `way` yönünde `speed` ile geriye akar; `front` basışın başladığı yer."""
    n = len(frames) - 1; frames = [dict(q) for q in frames[:-1]]; dt = T / n; way = np.array(way, float)
    for s in 'rl':
        flip = np.array([1.0 if s == 'r' else -1, 1, 1]); a, b = spans[s]; at = [i % n for i in range(int(np.ceil(a * n)), int(np.floor(b * n)) + 1)]; new = []; pin = None
        for j, i in enumerate(at):
            q = frames[i]; F = eul(q['f' + s]); q['toe_' + s] = np.degrees(np.arcsin(np.clip(F[1, 2:3], 0, 1)))     # topuk kalkınca parmaklar yerde kalır
            h, c = F @ HEEL, F @ BALL; low = min(h[1], c[1])
            if pin is None: A = np.array(q['foot_' + s], float); A[1] = -low
            else: A = last + pin - F @ on + way * flip * speed * dt; A[1] = -low
            on = HEEL if h[1] < c[1] else BALL; new.append(A); last, pin = A, F @ on
        new = np.array(new); old = np.array([frames[i]['foot_' + s] for i in at], float); new += (old - new).mean(0) * [1, 0, 1]
        if front is not None: new[:, 2] += front - new[0, 2]
        if lane is not None: new[:, 0] += lane - new[:, 0].mean()
        move = np.zeros((n, 3)); fixed = np.zeros(n, bool)
        for i, v, o in zip(at, new, old): move[i] = v - o; fixed[i] = True
        first, final, gap = at[0], at[-1], (at[0] - at[-1]) % n
        for g in range(1, gap):
            i = (final + g) % n; k = smooth(0, gap, g); move[i] = move[final] * (1 - k) + move[first] * k
        for i in range(n): frames[i]['foot_' + s] = np.asarray(frames[i]['foot_' + s], float) + move[i]
        for i in np.flatnonzero(~fixed):
            dip = CLEAR * min(1, 3 * min((i - final) % n, (first - i) % n) / gap) - min(p[1] for p in sole(frames[i], s)[1:4])
            if dip > 0: frames[i]['foot_' + s] = frames[i]['foot_' + s] + [0, dip, 0]
    frames = settle(frames, True); return frames + [frames[0]]


# Gövdenin yere değen yuvarlakları: kemik, kemiğe göre merkez, yarıçap
ROUND = [('head', (0, .09, .0), .125), ('chest', (0, .06, .02), .115), ('spine', (0, 0, .02), .105), ('hips', (0, -.03, .02), .115)] + [(b + s, (0, 0, 0), r) for s in ('_r', '_l') for b, r in (('arm', .055), ('fore', .042), ('wrist', .035), ('fing', .025), ('shin', .062))]


def bones(q):
    """Kemiklerin model uzayındaki yeri ve dönüşü."""
    X0, L = solve(q); G, X = [], []
    for i, p in enumerate(PARENT): G.append(L[i] if p < 0 else G[p] @ L[i]); X.append(X0 if p < 0 else X[p] + G[p] @ (REST[i] - REST[p]))
    return X, G


def bottom(q):
    X, G = bones(q); return min([X[IX[b]][1] + (G[IX[b]] @ np.array(c, float))[1] - r for b, c, r in ROUND] + [min(p[1] for p in sole(q, s)[1:4]) for s in 'rl'])


def lie(frames, touching=lambda i: True):
    """Yatan ya da yuvarlanan gövdeyi bütünüyle kaldırıp indirir: `touching` karelerde en alt noktası tam yerdedir, ötekilerde yere batmaz."""
    low = np.array([bottom(q) for q in frames]); move = np.array([-a if touching(i) else max(0, -a) for i, a in enumerate(low)]); soft = np.convolve(np.pad(move, 2, mode='edge'), [.1, .22, .36, .22, .1], 'valid'); soft = np.maximum(soft, -low)
    return [{**q, 'hip': np.asarray(q['hip'], float) + [0, m, 0], 'foot_r': np.asarray(q['foot_r'], float) + [0, m, 0], 'foot_l': np.asarray(q['foot_l'], float) + [0, m, 0]} for q, m in zip(frames, soft)]
