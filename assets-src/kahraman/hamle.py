"""Hamleler: sıçrama, düşüş, iniş, fren, dönüş, takla, yüzme, düşüp kalkma, atılma, sarsılma ve asada oturuş. Gövdesi kütüphaneden gelenlerde silah tutan kol ayrıca uyarlanır."""
import numpy as np
from adim import gait, idle
from ag import curve, smooth
from aktar import length, take
from durus import BASE, FIST, FPS, HOLD, LOOSE, MODEL, REST_STAFF, add, carry, eul, keyed, mirror, mix, stick_fix, trunk, whole, wield
from zemin import clear, lie, settle, sole, stand

ARM = ('hand', 'pole', 'dir', 'up', 'curl')


def closing(weapon='staff'):
    """Bekleyişin ilk karesi: hamleler buraya kapanır."""
    q = stick_fix(idle(weapon)[0][0]); return {k: v for k, v in q.items() if k != 'stick'}


def fitted(q, weapon):
    """Asaya göre yazılmış duruşu boş ele (sol kolun eşi, biraz geride) ya da kılıca (bıçak dışa ve geriye) uyarlar."""
    q = dict(q)
    if 'closed' in q: return {**closing(weapon), **{k: v for k, v in q.items() if k != 'closed'}}
    if weapon == 'free':
        for a in ARM:
            if a + '_l' in q: q[a + '_r'] = q[a + '_l']
            else: q.pop(a + '_r', None)
        if 'hand_l' in q: q['hand_r'] = np.array(q['hand_l'], float) + ([.01, -.13, .10] if q['hand_l'][1] > -.1 else [.01, .03, .05])
    elif 'hand_r' in q or 'up_r' in q:
        q |= dict(up_r=(.75, .10, .70), dir_r=(.10, -1, -.45))
    return q


def moves(name, T, keys):
    out = {}
    for w in ('staff', 'sword', 'free'):
        out[name if w == 'staff' else f'{name}_{w}'] = keyed(T, closing(w) | HOLD[w] if w != 'staff' else REST_STAFF, [(t, fitted(k, w)) for t, k in keys])
    return out


CLOSED = dict(closed=1)
AIR = dict(hip=(0, .0, 0), hipr=(-9, 9, 2), spine=(-6, -5, -1), chest=(5, -10, -2), neck=(0, 2, 0), head=(7, 4, 1), clav_r=(0, 0, 8), clav_l=(0, 0, 10), foot_r=(.09, .40, -.16), foot_l=(.10, .17, .30), fr=(-20, 0, 0), fl=(-62, 0, 0), toe_r=(4,), toe_l=(22,),
           hand_l=(.24, -.06, -.12), pole_l=(.5, -.9, .6), dir_l=(.65, -.1, -.8), up_l=(.2, 1, -.4), curl_l=(.25, .3, .1), hand_r=(.19, -.13, -.17), up_r=(.35, 1, -.45), dir_r=(-.2, -.1, -1))


WEAPONS = dict(staff='', sword='_sword', bow='_bow', free='_free')


def warped(clip, T, keys, fps=FPS):
    """Kütüphane klibi, zamanı eğrilerek: keys [(bizim an, kaynaktaki an)]."""
    n = round(T * fps); t = np.arange(n + 1) / n * T; return take(clip, curve(keys, t)), t


def nimble(q, x=.85, z=.70, chest=9):
    """Mankeni kahramana uydurur: ayak aralığı daralır, göğüs açılır, bakış kalkar."""
    q = add(q, chest=(chest, 0, 0), neck=(-chest * .55, 0, 0), head=(-chest * .15, 0, 0)); return q | {f: np.asarray(q[f], float) * [x, 1, z] for f in ('foot_r', 'foot_l')} | dict(hip=np.asarray(q['hip'], float) * [x, 1, z])


def homeward(frames, t, start, weapon):
    """Klibin sonu bekleyişin ilk karesine kapanır."""
    end = closing(weapon); T = t[-1]; return [mix(q, end, float(smooth(start, T, a))) for q, a in zip(frames, t)]


def variants(name, build, weapons=WEAPONS):
    return {name + WEAPONS[w]: build(w) for w in weapons}


def grasp(q, weapon, axis, k=1.):
    """Silahı tutan el sapı kavrar ve silahı model uzayındaki `axis`e çevirir; boş elde bir şey değişmez."""
    if weapon == 'free' or k <= 0: return q
    s = 'l' if weapon == 'bow' else 'r'; held = wield(q, s, np.array(axis, float) * ([-1, 1, 1] if s == 'l' else 1), (0, -.35, -1)); return mix(q, {c: held[c] for c in ('up_' + s, 'dir_' + s)} | {'curl_' + s: FIST}, k)


def airborne(w):
    """Havadaki duruş: bir diz yukarıda, kollar çapraz dengede; düşüş döngüsünün de başı."""
    q = nimble(take('Jump_Loop', [0])[0], .9, .9, 12); q = add(q, hipr=(-2, 8, 2), chest=(0, -8, -2), head=(6, 2, 0), hip=(0, .10, 0))
    q |= dict(hand_l=(.255, -.045, -.165), pole_l=(.7, -.9, .5), dir_l=(.62, .30, -.75), up_l=(-.55, .8, .1), hand_r=(.265, -.150, .130), pole_r=(.7, -.2, 1), dir_r=(.75, -.55, .15), up_r=(-.3, .3, -.9))     # önde dengeleyen sol kol, geride açılan sağ
    lift = .10; q |= dict(foot_r=np.asarray(q['foot_r'], float) + [0, lift, 0], foot_l=np.asarray(q['foot_l'], float) + [0, lift, 0], curl_r=(.25, .3, .1), curl_l=(.2, .28, .1), hip=np.asarray(q['hip'], float) * [1, 0, 1])
    return grasp(q, w, (.45, .75, .55) if w == 'sword' else (.25, 1, -.35))


def jump():
    def build(w):
        frames, t = warped('Jump_Start', .50, [(0, 0), (.055, .03), (.12, .135), (.20, .21), (.32, .36), (.50, .60)]); air, start = airborne(w), closing(w); out = []
        for q, a in zip(frames, t):
            q = nimble(q, .85, .7, 6); push = float(smooth(.04, .10, a) * smooth(.26, .15, a)); q = add(q, hip=(0, .015 * push, 0), hipr=(-3 * push, 0, 0), chest=(10 * push, 0, 0), head=(-6 * push, 0, 0))
            for s, k in (('r', 34), ('l', 42)): q = carry(q, s, -k * push, -10 * push)          # kollar bedeni yukarı çeker
            rise = float(smooth(.10, .30, a)); q = q | dict(hip=np.asarray(q['hip'], float) * [1, 1 - rise, 1])
            q = grasp(q, w, (.5, -.2, .8) if w == 'sword' else (.1, 1, -.3)); q = mix(q, air, float(smooth(.16, .44, a))); out.append(mix(q, start, float(smooth(.05, 0, a))))
        return out, .50
    return variants('jump', build, ('staff', 'sword', 'free'))


def fall():
    def build(w):
        n = 24; base = airborne(w); out = []
        for i in range(n + 1):
            a = 2 * np.pi * i / n; k, m = np.sin(a), np.cos(a); q = add(base, hipr=(1.5 * k, 2 * m, 2 * m), spine=(-k, 0, -m), chest=(2 * k, 0, -2 * m), head=(-4 - 1.5 * k, 0, m), foot_r=(0, .022 * k, .03 * m), foot_l=(0, -.03 * k, -.04 * m))
            q = carry(carry(q, 'l', 5 * m, -7 * k), 'r', -4 * m, 6 * k * (1 if w == 'free' else .4)); out.append(q)
        return [mix(q, out[0], float(i == n)) for i, q in enumerate(out)], .8
    return variants('fall', build, ('staff', 'sword', 'free'))


def land():
    def build(w):
        frames, t = warped('Jump_Land', .50, [(0, .06), (.075, .20), (.15, .34), (.30, .66), (.50, 1.05)]); air = airborne(w)
        out = [grasp(carry(carry(nimble(q, .9, .7, 5), 'l', 0, -22 * float(smooth(.25, .08, a))), 'r', 0, -12 * float(smooth(.25, .08, a))), w, (.55, .15, .85) if w == 'sword' else (.15, 1, -.2)) for q, a in zip(frames, t)]
        out = [mix(q, {c: v for c, v in air.items() if c[:4] not in ('foot', 'knee', 'toe_') and c not in ('fr', 'fl', 'hip')}, float(smooth(.06, 0, a))) for q, a in zip(out, t)]
        return stand(homeward(out, t, .20, w)), .50
    return variants('land', build, ('staff', 'sword', 'free'))


def stop(first):
    """Fren: `first` ayağı önde topuğuyla kazar, gövde geriye oturur, kollar savrulup toplanır; ayak, yavaşlayan gövdenin aldığı yol kadar geriye gelir."""
    end = closing('free'); same = lambda q: mirror(q) if first == 'r' else q
    dig = dict(hip=(.012, -.135, .075), hipr=(13, -14, -3), spine=(-2, 8, 1), chest=(3, 14, 2), neck=(-2, -5, 0), head=(-7, -4, 0), clav_r=(0, 6, 4), clav_l=(0, -4, 5), foot_l=(.10, .10, -.42), fl=(15, 5, 0), foot_r=(.115, .20, .24), fr=(-46, -8, 0), toe_r=(32,), knee_r=(.3, 0, -1), knee_l=(.2, 0, -1),
               hand_r=(.17, -.20, -.22), pole_r=(.7, -.6, .8), dir_r=(.1, -.2, -1), up_r=(-.4, 1, 0), curl_r=(.5, .7, .3), hand_l=(.22, -.27, .11), pole_l=(.6, -.1, 1), dir_l=(.45, -.9, .2), up_l=(-.2, .1, -1), curl_l=(.35, .5, .2))
    sit = {**dig, 'hip': (.016, -.215, .085), 'hipr': (9, -13, -3), 'spine': (-8, 7, 1), 'chest': (-5, 11, 1), 'head': (2, -5, 0), 'foot_l': (.10, .10, -.29), 'fl': (0, 5, 0), 'foot_r': (.12, .145, .20), 'fr': (-34, -8, 0), 'toe_r': (32,), 'hand_r': (.18, -.24, -.17), 'hand_l': (.20, -.24, -.09), 'dir_l': (.25, -.8, -.6)}
    over = dict(hip=(.004, -.045, -.012), hipr=(-5, -8, -1), spine=(-1, 2, 1), chest=(4, 2, 0), neck=(-1, 0, 0), head=(-1, 1, 0), foot_l=(.115, .10, -.12), fl=(0, 3, 0), foot_r=(.118, .12, .14), fr=(-14, -14, 0), toe_r=(12,), hand_r=(.12, -.33, -.09), hand_l=(.13, -.33, -.07), dir_r=(.1, -.8, -.6), dir_l=(.1, -.8, -.6), curl_r=LOOSE, curl_l=LOOSE)
    over_r = dict(over, foot_r=(.115, .10, -.02), fr=(0, -14, 0), toe_r=(0,), foot_l=(.115, .13, .02), fl=(-16, 0, 0), toe_l=(14,))
    entry = {**dig, 'hip': (0, -.075, .02), 'hipr': (0, -10, -1), 'chest': (-3, 12, 1)}
    return keyed(.52, end, [(0, same(entry)), (.05, same({**dig, 'foot_l': (.10, .10, -.38), 'fl': (5, 5, 0)})), (.14, same(sit)), (.20, same({**sit, 'hip': (.014, -.175, .055), 'hipr': (4, -11, -2), 'foot_l': (.105, .10, -.23)})), (.33, over if first == 'l' else {**over, **over_r}), (.52, end)])


def turn(way):
    """Yüz seksen derece dönüş: kök hızla döner, kalça geriden gelir; dış bacak eski gidişe karşı kazılır, gövde yeni yöne çömelip fırlar. `way` 'l' soldan."""
    end = gait('run', 'free')[0][round(60 * .42)]; same = lambda q: q if way == 'l' else mirror(q)
    brake = dict(hip=(.02, -.16, .06), hipr=(4, -34, -10), spine=(-6, -14, -4), chest=(-6, -18, -3), neck=(2, 14, 2), head=(6, 34, 4), foot_r=(.17, .10, .20), fr=(4, -48, 0), foot_l=(.13, .10, -.13), fl=(0, 14, 0), knee_r=(.6, 0, -1), knee_l=(.2, 0, -1), toe_r=(0,), toe_l=(0,),
                 hand_r=(.26, -.17, -.08), pole_r=(.5, -.5, 1), dir_r=(.5, -.4, -.7), up_r=(-.4, .8, -.2), hand_l=(.10, -.25, -.16), pole_l=(.8, -.3, 1), dir_l=(-.3, -.4, -1), up_l=(-.4, .8, 0), curl_r=(.6, .8, .3), curl_l=(.8, 1, .4))
    dug = {**brake, 'hip': (.03, -.225, -.02), 'hipr': (-20, -16, -8), 'spine': (-10, -6, -2), 'chest': (-8, -6, -2), 'head': (18, 12, 2), 'foot_r': (.14, .12, .40), 'fr': (-22, -28, 0), 'toe_r': (22,), 'foot_l': (.10, .10, -.10), 'hand_r': (.18, -.12, -.24), 'hand_l': (.16, -.20, .18), 'dir_l': (.2, -.7, .6), 'pole_l': (.6, .1, 1)}
    away = {**dug, 'hip': (.01, -.12, -.05), 'hipr': (-27, 8, -2), 'spine': (-8, -6, 0), 'chest': (-8, -12, 0), 'head': (22, 6, 0), 'foot_r': (.09, .185, .47), 'fr': (-56, -8, 0), 'toe_r': (50,), 'foot_l': (.08, .27, -.20), 'fl': (-10, 0, 0)}
    frames, T = keyed(.44, BASE, [(0, same(brake)), (.10, same(dug)), (.22, same(away)), (.44, same(away))]); last = end if way == 'l' else mirror(end); push = 'r' if way == 'l' else 'l'; out = []
    for i, q in enumerate(frames):
        t = i / (len(frames) - 1) * T
        if t <= .27: q['foot_' + push] = q['foot_' + push] - [0, min(p[1] for p in sole(q, push)[1:4]), 0]         # iten uç yerden kalkmaz
        out.append(mix(q, last, float(smooth(.26, .44, t))))
    return settle(out), T


DIVE = .24


def roll(T, keys, crouch=0.):
    """Omuz üstünden takla; `crouch` saniyesine dek ayakla basıp çöker (sert iniş). Silah dönüş ekseni boyunca yana uzanır ki yere saplanmasın."""
    def build(w):
        frames, t = warped('Roll', T, keys, 60); down = lambda i: .44 < float(curve(keys, t[i])[0]) < .80; pack = lambda a: float(smooth(.30, .44, a) * smooth(.90, .74, a)); out = []
        for q, a in zip(frames, curve(keys, t)):
            k = pack(a); q = {c: np.array(v, float) for c, v in q.items()}; q['hip'][2] *= .4; q = add(q, neck=(-14 * k, 0, 0), head=(-20 * k, 0, 0), chest=(-8 * k, 0, 0))     # çene göğse
            sag = DIVE * float(smooth(.12, .27, a) * smooth(.50, .36, a))                                       # dalış yere yakın geçer
            for c in ('hip', 'foot_r', 'foot_l'): q[c][1] -= sag
            q = grasp(q, w, (1, .10, .12)); out.append(q)
        if crouch:
            squat = grasp(add(nimble(take('Jump_Land', [.20])[0], .9, .7, 0), hipr=(-34, 0, 0), chest=(-16, 0, 0), head=(-14, 0, 0), hip=(0, -.03, -.10)), w, (1, .10, .12)); out = [mix(squat, q, float(smooth(crouch * .4, crouch * 2.2, a))) for q, a in zip(out, t)]
        out = lie(out, down); return [clear(q) if not down(i) else q for i, q in enumerate(out)], T
    return build


def collapse(w):
    """Sırtüstü düşüş: darbe geriye savurur, sırt yere çarpıp seker, kollar açılır."""
    frames, t = warped('Hit_Knockback', 1.0, [(0, .0), (.10, .10), (.42, .36), (.75, .66), (1.0, .833)]); start = closing(w); T = t[-1]
    frames = [grasp({**q, 'hip': np.asarray(q['hip'], float) * [1, 1, .5]}, w, (1, .04, .1)) for q in frames]
    return [mix(q, start, float(smooth(.08, 0, a))) for q, a in zip(lie(frames, lambda i: t[i] > .40), t)], 1.0


def rise(w):
    """Kalkış: dirseğine dayanır, tek dizini toplar, silkinip doğrulur."""
    frames, t = warped('LayToIdle', 1.30, [(0, 0), (.45, .55), (.85, 1.02), (1.30, 1.50)]); lying = lambda i: t[i] < .55
    out = lie([grasp(q, w, (1, .10, .1) if t[i] < .7 else (.5, -.3, .8), float(smooth(1.2, .9, t[i]))) for i, q in enumerate(frames)], lying)
    out = [mix(q, nimble(q, .85, .7, 9), float(smooth(.7, 1.1, a))) for q, a in zip(out, t)]; return settle([clear(q) for q in homeward(out, t, .92, w)]), 1.30


# Su yüzü ayak tabanından .95 m yukarıdadır (src/player/tuning.ts GROUND.waterDepth)
def swim():
    n = 40; out = []
    for i, q in enumerate(take('Swim_Fwd_Loop', np.arange(n + 1) / n * length('Swim_Fwd_Loop'))):
        w = 2 * np.pi * i / n; q = {c: np.array(v, float) for c, v in q.items()}; drop = -.045 + .018 * np.sin(w - .8) - q['hip'][1]
        for c in ('hip', 'foot_r', 'foot_l'): q[c][1] += drop; q[c][2] -= .02
        out.append(add(q, hipr=(9, 0, 3 * np.sin(w)), head=(-4, 5 * np.sin(w), 0), chest=(3, 0, 0)))
    return out, 1.3333


def tread_water():
    n = 80; out = []
    for i, q in enumerate(take('Swim_Idle_Loop', np.arange(n + 1) / n * length('Swim_Idle_Loop'))):
        w = 2 * np.pi * i / n; q = {c: np.array(v, float) for c, v in q.items()}; drop = -.27 + .02 * np.sin(2 * w)
        for c in ('hip', 'foot_r', 'foot_l'): q[c][1] += drop
        q = add(q, hipr=(-8, 0, 1.5 * np.sin(w)), chest=(6, 0, 0), head=(6, 6 * np.sin(w), 0), foot_r=(0, .06, .10), foot_l=(0, .10, .06))
        for s, a in (('r', w), ('l', w + .7)):                          # avuçlar göğsün önünde suyu iki yana süpürür
            k = np.sin(2 * a); q |= {'hand_' + s: np.array([.17 + .10 * k, -.20 + .03 * np.cos(2 * a), -.27 + .05 * k]), 'pole_' + s: np.array([.9, -.5, .5]), 'dir_' + s: np.array([.30 + .55 * k, -.10, -1]), 'up_' + s: np.array([-.75, .55 - .45 * np.cos(2 * a), -.1]), 'curl_' + s: np.array([.18, .22, .10])}
        out.append(q)
    return out, 2.6667


def dash():
    load = dict(hip=(0, -.13, .03), hipr=(-20, 6, 0), spine=(-9, 0, 0), foot_r=(.09, .13, .24), foot_l=(.09, .10, -.10), fr=(-40, 0, 0), toe_r=(30,))
    fly = dict(hip=(0, -.165, -.07), hipr=(-43, 14, 3), spine=(-12, -4, 0), chest=(-5, -15, -2), neck=(15, 2, 0), head=(31, 4, 0), clav_r=(0, -12, 0), clav_l=(0, -12, 0), foot_r=(.08, .33, .60), fr=(-88, 0, 0), toe_r=(14,), foot_l=(.075, .25, -.30), fl=(6, 0, 0), toe_l=(0,), hand_l=(.17, -.20, .28), dir_l=(.25, -.55, 1), up_l=(0, -.8, -.6), pole_l=(.6, .3, .4), curl_l=(.15, .15, 0), hand_r=(.14, -.24, .19), up_r=(.16, .34, -1), dir_r=(0, -1, -.1), pole_r=(.6, -.3, 1))
    return moves('dash', .42, [(0, load), (.07, fly), (.26, dict(hip=(0, -.155, -.06), hipr=(-38, 9, 2), foot_r=(.08, .33, .55), foot_l=(.08, .20, -.29), hand_l=(.18, -.22, .25))),
                               (.42, dict(hip=(0, -.08, -.01), hipr=(-14, 0, 0), spine=(-7, 0, 0), chest=(-4, 0, 0), neck=(6, 0, 0), head=(12, 0, 0), clav_r=(0, 0, 0), clav_l=(0, 0, 0), foot_r=(.09, .20, .26), fr=(-46, 0, 0), foot_l=(.09, .10, -.17), fl=(0, 0, 0), hand_l=(.09, -.29, .06), dir_l=(.05, -1, -.1), up_l=(-.1, 0, -1)))])


def hit():
    recoil = dict(hip=(.02, -.07, .10), hipr=(17, 13, 5), spine=(15, 9, 2), chest=(15, 13, 5), neck=(-12, 0, 0), head=(-26, -10, 8), clav_r=(0, 0, 10), clav_l=(0, 0, 12), hand_l=(.23, -.09, -.17), dir_l=(.5, .4, -.9), curl_l=(.1, .1, 0), hand_r=(.22, -.20, -.08), up_r=(.4, 1, .15), foot_l=(.11, .11, -.04), fl=(10, 0, 0), foot_r=(.13, .10, .21), fr=(0, -10, 0), knee_r=(.35, 0, -1))
    curl = dict(hip=(.015, -.125, .085), hipr=(-10, 7, 3), spine=(-14, 4, 1), chest=(-11, 6, 1), neck=(-2, 0, 0), head=(-6, 0, 5), clav_r=(0, 0, 4), clav_l=(0, 0, 4), hand_l=(.06, -.19, -.20), dir_l=(-.6, .2, -.6), curl_l=(.8, .9, .4), foot_l=(.11, .10, -.05), fl=(0, 0, 0))
    return moves('hit', .45, [(0, CLOSED), (.06, recoil), (.17, curl), (.45, CLOSED)])


def ride():
    """Yan oturuş: kalça sağa dönük, sol el önde sapta, sağ el arkada; ayak bilekleri çapraz ve boşta salınır."""
    out = []; n = 60
    for i in range(n + 1):
        w = 2 * np.pi * i / n; k, m, late = np.sin(w), np.cos(w), np.sin(w - .9)
        out.append(dict(space_r=(MODEL,), space_l=(MODEL,), hip=(.045, -.012 + .009 * k, .03), hipr=(4 + 1.2 * k, -64, 2.4 * m), spine=(-5 - 1.8 * k, 17, -.8 * m), chest=(-2 - 2.0 * late, 20, 1.4 * m), neck=(1, 13, 0), head=(4 + 1.8 * late, 20 + 2.5 * m, 1.5), clav_r=(0, 0, 3 + 1.5 * late), clav_l=(0, 0, 3 + 1.5 * late),
                        hand_l=(.012, .905, -.330), up_l=(.0, .0, -1), dir_l=(-.75, -.72, .0), pole_l=(1, -.3, -.1), curl_l=FIST, hand_r=(.055, .905, .255), up_r=(-.0, .0, -1), dir_r=(-.80, -.70, .05), pole_r=(.5, .1, 1), curl_r=FIST,
                        foot_r=(.405 + .010 * m, .395 + .018 * k, -.02 + .020 * m), foot_l=(-.420, .355 + .016 * m, -.075 - .024 * m), fr=(-28 + 5 * late, -62, 0), fl=(-34 + 6 * m, 72, 0), toe_r=(6,), toe_l=(6,), knee_r=(1, .9, -.35), knee_l=(-1, .9, -.6)))
    return dict(ride=(out, 2.4))


def rolls():
    dive = [(0, .10), (.10, .29), (.21, .47), (.34, .66), (.46, .84), (.60, 1.04)]; drop = [(0, .40), (.12, .46), (.22, .56), (.34, .68), (.47, .85), (.62, 1.06)]
    return variants('roll', roll(.60, dive)) | variants('tumble', roll(.62, drop, .09))


def falls(): return variants('collapse', collapse) | variants('rise', rise)
def turns(): return dict(stop=stop('l'), stop_r=stop('r'), turn_l=turn('l'), turn_r=turn('r'))
def swims(): return dict(swim=swim(), tread=tread_water())


FAMILIES = (jump, fall, land, dash, hit, ride, rolls, falls, turns, swims)
