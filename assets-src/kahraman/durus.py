"""Duruş kanalları (gövde açıları, el ve ayak hedefleri) → ters kinematik → kemik dönüşleri.
Açı derece: x+ geriye yatış, y+ sola dönüş, z+ sola eğilme. El hedefi omuza göre [dışa, yukarı, geriye] (m); solda x aynalanır."""
import numpy as np
from ag import curve, unit
from iskelet import BONES, PARENT, REST, IX, J, FING_DIR, PALM_N, WIDE

FPS = 30
D = np.radians
FIST = (1.30, 1.55, .75)
LOOSE = (.55, .75, .30)
M = np.array([-1.0, 1, 1])
UPPER_ARM = np.linalg.norm(J('fore_r') - J('arm_r'))
FOREARM = np.linalg.norm(J('wrist_r') - J('fore_r'))
SHOULDER, MODEL, HIPS = 0, 1, 2           # `space` değerleri: el hedefi hangi uzayda

BASE = dict(
    hip=(0, -.012, 0), hipr=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0), clav_r=(0, 0, 0), clav_l=(0, 0, 0),
    hand_r=(.055, -.352, -.03), hand_l=(.060, -.352, -.03), pole_r=(.5, -.2, 1), pole_l=(.5, -.2, 1),
    # el yönü: up = baş parmak yönü (sap ekseni), dir = parmak yönü. Gövde uzayında; solda x aynalanır.
    up_r=(-.10, .0, -1), dir_r=(.05, -1, -.12), up_l=(-.10, 0, -1), dir_l=(.05, -1, -.12), curl_r=(.35, .45, .2), curl_l=(.35, .45, .2),
    foot_r=(.112, .10, .012), foot_l=(.112, .10, .012), fr=(0, 0, 0), fl=(0, 0, 0), toe_r=(0,), toe_l=(0,), knee_r=(.22, 0, -1), knee_l=(.22, 0, -1),
    space_r=(0,), space_l=(0,), feet=(0,))    # feet 1: ayaklar kalçaya bağlı


def rot(ax, a):
    ax = unit(ax); c, s = np.cos(a), np.sin(a); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) + s * K + (1 - c) * K @ K


def eul(e):
    """Üç açı ya da (gövde yatarken) dokuz sayılık dizey."""
    if np.size(e) == 9: u, _, v = np.linalg.svd(np.reshape(e, (3, 3))); return u @ v
    x, y, z = D(np.asarray(e, float)); return rot((0, 1, 0), y) @ rot((1, 0, 0), x) @ rot((0, 0, 1), z)


def whole(e):
    """Açıları dizeye açar; yatan gövdeyle ayaktaki böyle karışır."""
    return np.asarray(e, float) if np.size(e) == 9 else eul(e).ravel()


def mix(a, b, k):
    """İki duruş arası: k 0'da a, 1'de b. Yalnız b'de geçen kanallar karışır."""
    out = dict(a)
    for c, v in b.items():
        u, v = np.asarray(a.get(c, BASE.get(c, v)), float), np.asarray(v, float)
        if u.size != v.size: u, v = whole(u), whole(v)
        out[c] = u * (1 - k) + v * k
    return out


def mirror(q):
    """Sağı sola çevirir. El ve ayak kanalları zaten aynalı uzayda yazılıdır, yalnız yer değiştirir."""
    out = {}
    for c, v in q.items():
        v = np.asarray(v, float)
        if c in ('hipr', 'spine', 'chest', 'neck', 'head'): out[c] = (np.diag(M) @ v.reshape(3, 3) @ np.diag(M)).ravel() if v.size == 9 else v * [1, -1, -1]
        elif c == 'hip': out[c] = v * M
        elif c in ('fr', 'fl'): out['fl' if c == 'fr' else 'fr'] = v
        else: out[c[:-1] + ('l' if c[-1] == 'r' else 'r')] = v
    return out


def add(q, **more):
    """Kanallara fark ekler (kalça dizeyse açı soldan çarpılır)."""
    out = dict(q)
    for c, v in more.items():
        u = np.asarray(q.get(c, BASE[c]), float); out[c] = (eul(v) @ eul(u)).ravel() if u.size == 9 else u + np.asarray(v, float)
    return out


def carry(q, side, back=0., inward=0., straight=0.):
    """Kolu omuzdan bütünüyle çevirir (derece): geriye, gövdeye doğru; `straight` dirseği açar (0..1)."""
    R = rot((1, 0, 0), -D(back)) @ rot((0, 0, 1), D(-inward)); out = dict(q)
    for c in ('hand_', 'pole_', 'dir_', 'up_'): out[c + side] = R @ np.asarray(q.get(c + side, BASE[c + side]), float)
    if straight: h = out['hand_' + side]; n = np.linalg.norm(h); out['hand_' + side] = h / n * (n + (UPPER_ARM + FOREARM - .01 - n) * straight)
    return out


def trunk(q):
    """Göğsün model uzayındaki dönüşü."""
    p = {**BASE, **q}; return eul(p['hipr']) @ eul(p['spine']) @ eul(p['chest'])


def wield(q, side, axis, fingers):
    """Eldeki silahı model uzayındaki `axis`e doğrultur; parmaklar `fingers` yönüne."""
    R = trunk(q).T; m = np.ones(3) if side == 'r' else M
    return {**q, 'up_' + side: (R @ np.asarray(axis, float)) * m, 'dir_' + side: (R @ np.asarray(fingers, float)) * m}


def level(q, s, k):
    """Topuk üstüne basan ayağın burnunu indirir: 0 düz taban, 1 olduğu gibi."""
    F = eul(q['f' + s]); up = np.arcsin(np.clip(-F[1, 2], -1, 1))
    return q if up <= 0 else {**q, 'f' + s: (rot(F[:, 0], -up * (1 - k)) @ F).ravel()}


def frame(d, h):
    d = unit(d); h = unit(h - d * (h @ d)); return np.stack([d, h, np.cross(d, h)], 1)


def grip_frame(u, f):
    u = unit(u); f = unit(f - u * (f @ u)); return np.stack([u, f, np.cross(u, f)], 1)


def twist(R, ax):
    """Dönüşün eksen çevresindeki payı (radyan)."""
    w = np.trace(R); v = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]])
    return 2 * np.arctan2((v @ ax) / 2, (1 + w) / 2) if w > -.99 else np.pi


def two_bone(S, T, pole, l1, l2):
    d = T - S; L = np.clip(np.linalg.norm(d), abs(l1 - l2) + .02, (l1 + l2) * .998); d = unit(d)
    a = np.arccos(np.clip((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1)); p = unit(pole - d * (pole @ d))
    e = d * np.cos(a) + p * np.sin(a)
    return e, unit(d * L - e * l1)


def solve(p):
    """Duruş → (kalça konumu, kemik başına yerel dönüş)."""
    p = {k: np.asarray(v, float) for k, v in {**BASE, **p}.items()}
    G, X = [np.eye(3)] * len(BONES), REST.copy(); L = [np.eye(3)] * len(BONES)

    def put(b, local=None, glob=None):
        i = IX[b]; q = PARENT[i]; Rp = np.eye(3) if q < 0 else G[q]
        G[i] = Rp @ local if glob is None else glob; L[i] = Rp.T @ G[i]
        X[i] = (REST[i] + p['hip']) if q < 0 else X[q] + Rp @ (REST[i] - REST[q])
        return X[i]
    put('hips', eul(p['hipr']))
    for b in ('spine', 'chest', 'neck', 'head'): put(b, eul(p[b]))
    body = G[IX['chest']]
    for s, sg in (('_r', np.ones(3)), ('_l', M)):
        flip = np.diag(sg)
        put('clav' + s, flip @ eul(p['clav' + s]) @ flip)
        S = put('arm' + s, np.eye(3)); d0, f0 = J('fore' + s) - J('arm' + s), J('wrist' + s) - J('fore' + s)
        space = int(round(p['space' + s][0])); B = (body, np.eye(3), G[0])[space]
        hand = p['hand' + s] * sg; tgt = (S + body @ hand, hand, X[0] + G[0] @ (hand - REST[0]))[space]
        d1, f1 = two_bone(S, tgt, body @ (p['pole' + s] * sg), UPPER_ARM, FOREARM); hx = np.array([1.0, 0, 0]); h = np.cross(d1, f1)
        h = unit(h) if np.linalg.norm(h) > 1e-4 else body @ hx
        put('arm' + s, glob=frame(d1, h) @ frame(d0, hx).T)
        fore = frame(f1, h) @ frame(f0, hx).T
        turn = grip_frame(B @ (p['up' + s] * sg), B @ (p['dir' + s] * sg)) @ grip_frame(-WIDE * sg, FING_DIR * sg).T
        tw = twist(fore.T @ turn, unit(f0)); put('fore' + s, glob=fore @ rot(unit(f0), tw * .55)); put('wrist' + s, glob=turn)
        ax = np.cross(FING_DIR * sg, PALM_N * sg); c = p['curl' + s]
        put('fing' + s, rot(ax, c[0])); put('fing2' + s, rot(ax, c[1])); put('thumb' + s, rot(unit(FING_DIR * sg + PALM_N * sg * .5), -c[2] * sg[0]))
        leg(p, s, sg, G, X, put)
    for b in ('hair_t', 'hair_b', 'hair_r', 'hair_l', 'bag'): put(b, np.eye(3))
    return X[0], L


def leg(p, s, sg, G, X, put):
    H = put('leg' + s, np.eye(3)); d0, f0 = J('shin' + s) - J('leg' + s), J('foot' + s) - J('shin' + s); l1, l2 = np.linalg.norm(d0), np.linalg.norm(f0)
    fk = p['feet'][0]; hipG = G[0]; flip = np.diag(sg)
    tgt = p['foot' + s] * sg; tgt = tgt * (1 - fk) + (X[0] + hipG @ (tgt - REST[0])) * fk
    pole = (hipG if fk else np.eye(3) if p['hipr'].size == 9 else eul((0, p['hipr'][1] * .5, 0))) @ (p['knee' + s] * sg)
    d1, f1 = two_bone(H, tgt, pole, l1, l2); hx = np.array([-1.0, 0, 0]); h = np.cross(d1, f1); h = unit(h) if np.linalg.norm(h) > 1e-4 else hx
    put('leg' + s, glob=frame(d1, h) @ frame(d0, hx).T); put('shin' + s, glob=frame(f1, h) @ frame(f0, hx).T)
    F = flip @ eul(p['fr' if s == '_r' else 'fl']) @ flip; put('foot' + s, glob=(hipG @ F if fk else F)); put('toe' + s, rot((1, 0, 0), D(p['toe' + s][0])))


def swing(side, fore, elbow, out=12, cross=.25):
    """Serbest kol: üst kol `fore` derece öne, `out` derece dışa; dirsek `elbow` derece kırık. `cross` önkolun içe dönüşü."""
    a, o = D(fore), D(out); up = np.array([np.sin(o), -np.cos(a) * np.cos(o), -np.sin(a) * np.cos(o)])
    b = a + D(elbow); lo = unit(np.array([np.sin(o) - cross * np.sin(D(elbow)), -np.cos(b), -np.sin(b)]))
    elbow_at = up * UPPER_ARM; hand = elbow_at + lo * FOREARM
    thumb = np.array([-.25, np.sin(b), -np.cos(b)])
    return {'hand_' + side: hand, 'pole_' + side: elbow_at - hand * .5 + np.array([.05, 0, .02]), 'dir_' + side: lo + [-.06, 0, 0], 'up_' + side: thumb}


def keyed(T, base, keys):
    """keys: [(t, {kanal: değer})]; söylenmeyen kanal son değerini korur."""
    ch = {}; cur = {k: np.asarray(v, float) for k, v in {**BASE, **base}.items()}
    for t, k in keys:
        cur = {**cur, **{a: np.asarray(b, float) for a, b in k.items()}}
        for a, v in cur.items(): ch.setdefault(a, []).append((t, v))
    n = round(T * FPS); ts = np.arange(n + 1) / n * T
    vals = {a: np.atleast_2d(curve(k, ts)).reshape(n + 1, -1) for a, k in ch.items()}
    return [{a: v[i] for a, v in vals.items()} for i in range(n + 1)], T


def stick_fix(q):
    """`stick`: asa elinin model uzayındaki sabit yeri; omuza göre hedefe çevrilir."""
    if 'stick' not in q: return q
    p = {**BASE, **q}; R = eul(p['hipr']); X = REST[0] + p['hip']
    for a, b in (('hips', 'spine'), ('spine', 'chest')): X = X + R @ (J(b) - J(a)); R = R @ eul(p[b])
    C = X + R @ (J('clav_r') - J('chest')); S = C + R @ eul(p['clav_r']) @ (J('arm_r') - J('clav_r'))
    up = unit(R.T @ np.array([.0, 1, -.03])); grip = np.array(q['stick'])
    d = unit(R.T @ np.array([-.45, -.05, -1.0])); H = grip_frame(up, d) @ grip_frame(-WIDE, FING_DIR).T
    wrist = grip - R @ H @ (FING_DIR * .092 + PALM_N * .030)
    return {**q, 'hand_r': R.T @ (wrist - S), 'up_r': up, 'dir_r': d}


# ---------- silahların beklerken tutulduğu duruşlar ----------
FEET = dict(foot_r=(.118, .10, .150), foot_l=(.128, .10, -.075), fr=(0, -30, 0), fl=(0, 4, 0), knee_r=(.5, 0, -1), knee_l=(.12, 0, -1))   # bekleyişin tabanı: sağ ayak geride, dışa dönük
REST_STAFF = dict(FEET, hand_r=(.135, -.262, -.135), pole_r=(.6, -.45, 1), up_r=(0, 1, -.05), dir_r=(-.42, -.10, -1), curl_r=FIST)
REST_SWORD = dict(REST_STAFF, hand_r=(.150, -.325, .00), up_r=(.42, -.80, -.62), dir_r=(.05, -1, .35))
REST_BOW = dict(REST_STAFF, hand_l=(.120, -.320, -.05), up_l=(.02, .62, -1), dir_l=(.05, -1, -.6), curl_l=FIST, hand_r=(.060, -.350, -.035), up_r=(-.10, 0, -1), dir_r=(.05, -1, -.15), curl_r=(.4, .5, .25))
REST_FREE = dict(FEET, hand_r=(.075, -.345, -.035), hand_l=(.078, -.345, -.030), curl_r=LOOSE, curl_l=LOOSE)
HOLD = dict(staff=REST_STAFF, sword=REST_SWORD, bow=REST_BOW, free=REST_FREE)
