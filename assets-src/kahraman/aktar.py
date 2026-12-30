"""Hazır hareket kütüphanesini (docs/KAYNAKLAR.md) kahramanın duruş diline çevirir.
`python aktar.py <kütüphane klasörü>` klipleri `aktarim.npz`ye yazar; klip betikleri onu `take` ile okur, kaynağa gerek duymaz.
Dönüşler dünya uzayında ve dinlenme duruşuna göre alınır; uzunluklar bacak boyuyla oranlanır, kollar kemik yönüyle geçer."""
import json, os, struct, sys
import numpy as np
from ag import unit
from iskelet import J

HERE = os.path.dirname(os.path.abspath(__file__)); STORE = os.path.join(HERE, 'aktarim.npz'); RATE = 30
LIBRARY = (('1/Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb', ('Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Roll', 'Swim_Fwd_Loop', 'Swim_Idle_Loop')),
           ('2/Universal Animation Library 2 [Standard]/Unreal-Godot/UAL2_Standard.glb', ('Hit_Knockback', 'LayToIdle', 'OverhandThrow', 'Sword_Regular_A', 'Sword_Regular_B')))
WHOLE_TURNS = ('Roll', 'Hit_Knockback', 'LayToIdle', 'Swim_Fwd_Loop')    # gövde yatar: kalça açı yerine dizeyle taşınır
MIRROR = np.diag([-1.0, 1, 1])
# İki kütüphanenin kemik adları: bizimki → (birinci, ikinci); parmaklar kök adıyla
NAMES = dict(hips=('DEF-hips', 'pelvis'), spine=('DEF-spine.002', 'spine_02'), chest=('DEF-spine.003', 'spine_03'), neck=('DEF-neck', 'neck_01'), head=('DEF-head', 'Head'))
SIDED = dict(clav=('DEF-shoulder.{}', 'clavicle_{}'), arm=('DEF-upper_arm.{}', 'upperarm_{}'), fore=('DEF-forearm.{}', 'lowerarm_{}'), hand=('DEF-hand.{}', 'hand_{}'), leg=('DEF-thigh.{}', 'thigh_{}'), shin=('DEF-shin.{}', 'calf_{}'), foot=('DEF-foot.{}', 'foot_{}'), toe=('DEF-toe.{}', 'ball_{}'))
FINGERS = ('index', 'middle', 'ring', 'pinky')
CODES, WIDTH = {5126: '<f4', 5122: '<i2', 5123: '<u2'}, dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)


def matrix(q):
    x, y, z, w = np.moveaxis(unit(q), -1, 0)
    return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)


def angles(R):
    """`durus.eul`un tersi: derece [x, y, z], kareler boyunca sürekli."""
    e = np.stack([np.arcsin(np.clip(-R[:, 1, 2], -1, 1)), np.unwrap(np.arctan2(R[:, 0, 2], R[:, 2, 2])), np.unwrap(np.arctan2(R[:, 1, 0], R[:, 1, 1]))], 1)
    return np.degrees(e)


class Source:
    """Bir kütüphane dosyası. Dünya: y yukarı, manken +z'ye bakar; okurken yarım tur döndürülüp bizim -z'ye alınır."""
    def __init__(s, path, book):
        raw = open(path, 'rb').read(); size = struct.unpack_from('<I', raw, 12)[0]; s.g, s.bin, s.book = json.loads(raw[20:20 + size]), raw[28 + size:], book
        s.nodes = s.g['nodes']; s.at = {n.get('name'): i for i, n in enumerate(s.nodes)}; s.up = {c: i for i, n in enumerate(s.nodes) for c in n.get('children', [])}
        s.clips = {a['name']: a for a in s.g['animations']}; s.X0, s.G0 = s.pose(None, np.zeros(1))

    def read(s, i):
        a = s.g['accessors'][i]; start = s.g['bufferViews'][a['bufferView']].get('byteOffset', 0) + a.get('byteOffset', 0); n = WIDTH[a['type']]
        v = np.frombuffer(s.bin, CODES[a['componentType']], a['count'] * n, start).reshape(-1, n)
        return v / 32767.0 if a.get('normalized') else v.astype(float)

    def pose(s, clip, t):
        """Bütün düğümlerin dünya yeri [kare, düğüm, 3] ve dönüşü."""
        n = len(t); T = np.tile([x.get('translation', [0, 0, 0]) for x in s.nodes], (n, 1, 1)).astype(float); Q = np.tile([x.get('rotation', [0, 0, 0, 1]) for x in s.nodes], (n, 1, 1)).astype(float)
        for c in s.clips[clip]['channels'] if clip else ():
            path = c['target']['path']; sm = s.clips[clip]['samplers'][c['sampler']]
            if path == 'scale': continue
            k, v = s.read(sm['input'])[:, 0], s.read(sm['output']).copy()
            if path == 'rotation':
                for i in range(1, len(v)): v[i] *= -1 if v[i] @ v[i - 1] < 0 else 1
            (T if path == 'translation' else Q)[:, c['target']['node']] = np.stack([np.interp(t, k, a) for a in v.T], 1)
        R = matrix(Q); X, G = np.zeros_like(T), np.zeros_like(R); done = set()

        def place(i):
            if i in done: return
            done.add(i); p = s.up.get(i)
            if p is None: X[:, i], G[:, i] = T[:, i], R[:, i]
            else: place(p); G[:, i] = G[:, p] @ R[:, i]; X[:, i] = X[:, p] + np.einsum('nab,nb->na', G[:, p], T[:, i])
        for i in range(len(s.nodes)): place(i)
        half = np.diag([-1.0, 1, -1])
        return X @ half, half @ G

    def bone(s, name, side=None): return s.at[NAMES[name][s.book] if side is None else SIDED[name][s.book].format(side.upper() if s.book == 0 else side)]
    def finger(s, name, k, side): return s.at[(f'DEF-{"" if name == "thumb" else "f_"}{name}.0{k}.{side.upper()}' if s.book == 0 else f'{name}_0{k}_{side}')]


def angle(a, b): return np.arccos(np.clip((unit(a) * unit(b)).sum(-1), -1, 1))
def turned(R, v): return np.einsum('nab,...b->na' if np.ndim(v) == 1 else 'nab,nb->na', R, v)


def transfer(src, clip):
    """Klip → {kanal: [kare, n]}; kanallar `durus.BASE` ile aynı."""
    T = max(src.g['accessors'][q['input']]['max'][0] for q in src.clips[clip]['samplers']); t = np.linspace(0, T, round(T * RATE) + 1); X, G = src.pose(clip, t)
    turn = lambda b, side=None: G[:, src.bone(b, side)] @ src.G0[0, src.bone(b, side)].T
    rest = lambda b, side=None: src.X0[0, src.bone(b, side)]
    reach = np.linalg.norm(J('shin_r') - J('leg_r')) + np.linalg.norm(J('foot_r') - J('shin_r')); k = reach / (np.linalg.norm(rest('shin', 'r') - rest('leg', 'r')) + np.linalg.norm(rest('foot', 'r') - rest('shin', 'r')))
    R = {b: turn(b) for b in NAMES}; whole = clip in WHOLE_TURNS
    out = dict(hip=(X[:, src.bone('hips')] - rest('hips')) * k, hipr=R['hips'].reshape(-1, 9) if whole else angles(R['hips']))
    for a, b in (('hips', 'spine'), ('spine', 'chest'), ('chest', 'neck'), ('neck', 'head')): out[b] = angles(R[a].transpose(0, 2, 1) @ R[b])
    inward = R['chest'].transpose(0, 2, 1); knees = np.tile(np.eye(3), (len(t), 1, 1))
    if not whole: a = np.radians(out['hipr'][:, 1] * .5); c, s, o = np.cos(a), np.sin(a), a * 0; knees = np.stack([np.stack([c, o, -s], 1), np.stack([o, o + 1, o], 1), np.stack([s, o, c], 1)], 1)
    for side in 'rl':
        flip = np.eye(3) if side == 'r' else MIRROR; own = '_' + side; at = lambda b: X[:, src.bone(b, side)]; fin = lambda f, i: X[:, src.finger(f, i, side)]
        out['clav' + own] = angles(flip @ inward @ turn('clav', side) @ flip)
        up, low = unit(at('fore') - at('arm')), unit(at('hand') - at('fore')); long = [np.linalg.norm(J(b + '_r') - J(a + '_r')) for a, b in (('arm', 'fore'), ('fore', 'wrist'))]
        hand = up * long[0] + low * long[1]; local = lambda v: turned(inward, v) @ flip
        out['hand' + own] = local(hand); out['pole' + own] = local(up * long[0] - hand * .5 + .02 * turned(turn('arm', side), bend(rest('arm', side), rest('fore', side), rest('hand', side))))
        ahead = fin('middle', 1) - at('hand'); out['dir' + own] = unit(local(ahead)); out['up' + own] = unit(local(fin('index', 1) - fin('pinky', 1)))
        first = np.mean([angle(ahead, fin(f, 2) - fin(f, 1)) for f in FINGERS], 0); second = np.mean([angle(fin(f, 2) - fin(f, 1), fin(f, 3) - fin(f, 2)) for f in FINGERS], 0)
        out['curl' + own] = np.stack([first, second * 1.3, angle(fin('thumb', 2) - fin('thumb', 1), fin('thumb', 3) - fin('thumb', 2))], 1)
        ankle = at('foot') * k; ankle[:, 1] += J('foot_r')[1] - rest('foot', side)[1] * k; out['foot' + own] = ankle @ flip
        thigh, calf = at('shin') - at('leg'), at('foot') - at('shin'); knee = thigh - (thigh + calf) * .5 + .03 * turned(turn('leg', side), bend(rest('leg', side), rest('shin', side), rest('foot', side)))
        out['knee' + own] = unit(turned(knees, knee) @ flip)
        F = turn('foot', side); out['f' + side] = (flip @ F @ flip).reshape(-1, 9)
        out['toe' + own] = angles(F.transpose(0, 2, 1) @ turn('toe', side))[:, :1]
    return out


def bend(a, b, c):
    """Dinlenmede eklemin kırıldığı yan: kol ya da bacak düzken dirsek ve diz buradan bilinir."""
    v = b - (a + c) * .5; d = unit(c - a); return unit(v - d * (v @ d))


_store = None


def take(clip, t):
    """Kütüphane klibinin `t` anlarındaki (sn) duruşları, kanal sözlükleri olarak."""
    global _store
    if _store is None: _store = np.load(STORE)
    t = np.asarray(t, float) * RATE; names = [k for k in _store.files if k.startswith(clip + ':')]; out = [{} for _ in t]
    for name in names:
        V = _store[name].astype(float); n = len(V) - 1; u = np.clip(t, 0, n); i = np.minimum(u.astype(int), n - 1); f = (u - i)[:, None]
        a, b, c, d = V[np.maximum(i - 1, 0)], V[i], V[i + 1], V[np.minimum(i + 2, n)]
        for q, v in zip(out, .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)): q[name.split(':')[1]] = v
    return out


def length(clip):
    take(clip, [0]); return (len(_store[clip + ':hip']) - 1) / RATE


if __name__ == '__main__':
    folder, data = sys.argv[1], {}
    for book, (path, clips) in enumerate(LIBRARY):
        src = Source(os.path.join(folder, path), book)
        for clip in clips:
            for channel, v in transfer(src, clip).items(): data[f'{clip}:{channel}'] = v.astype('<f4')
    np.savez_compressed(STORE, **data); print('klip', sum(len(c) for _, c in LIBRARY), 'bayt', os.path.getsize(STORE))
