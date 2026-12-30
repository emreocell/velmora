"""Yerde kalan döngüler: yürüyüş, koşu, bekleyiş ve bekleyişin küçük anları."""
import numpy as np
from ag import curve
from aktar import length, take
from durus import BASE, FIST, FPS, HOLD, LOOSE, add, carry, eul, keyed, level, mirror, mix, swing, whole, wield
from zemin import tread

TAU = 2 * np.pi
# Kütüphane adımı: klip, sağ ayağın bastığı pay ve basışın süresi (kaynakta); bizde hız (m/s; src/player/hero/index.ts STRIDE_SPEED ile aynı), döngü (sn), basış payı,
# ayağın adım boyu, savruluş ve kalça inip kalkma oranları, ayak aralığı, basışın başı (m), topukla basma payı; `twin` ikinci yarının ilkinden aldığı pay
GAITS = dict(walk=dict(clip='Walk_Loop', land=.460, down=.585, speed=1.3, T=.88, duty=.585, reach=.90, lift=.80, bob=.85, lane=.072, front=-.275, heel=1, twin=.5),
             jog=dict(clip='Jog_Fwd_Loop', land=.530, down=.160, speed=3.4, T=.70, duty=.300, reach=.62, lift=.62, bob=.42, lane=.062, front=-.300, heel=.35, twin=.5),
             run=dict(clip='Sprint_Loop', land=.475, down=.225, speed=6.8, T=.60, duty=.215, reach=.80, lift=.88, bob=.62, lane=.052, front=-.330, heel=.15, twin=.12))
STEPS = 60                                # döngü başına kare; sonra seyreltilir


def gait(kind, weapon):
    """Kütüphane adımı, elden kişilik: kalça adımla döner, göğüs ona karşı, baş ikisinden geç; silah tutan kol az sallanır."""
    g = GAITS[kind]; c = np.arange(STEPS + 1) / STEPS; part = np.floor(c * 2) / 2
    phase = part + curve([(0, 0), (g['duty'], g['down']), (.5, .5)], (c - part).clip(0, .5)) if g['duty'] != g['down'] else c    # basış süresi uzar, savruluş hızlanır
    raw = take(g['clip'], ((phase + g['land']) % 1) * length(g['clip'])); 
    half = STEPS // 2; raw = [mix(q, mirror(raw[(i + half) % STEPS]), g['twin'] if i % STEPS >= half else 1 - g['twin']) for i, q in enumerate(raw)]    # iki yarı birbirinin aynası: topallamaz
    mean = np.mean([q['hip'] for q in raw], 0); out = []
    for i, q in enumerate(raw):
        q = {k: np.array(v) for k, v in q.items()}; q['hip'] = mean + (q['hip'] - mean) * [1, g['bob'], 1]
        for s in 'rl':
            q = level(q, s, g['heel']); f = q['foot_' + s]; f[2] = f[2] * g['reach']; f[1] = .10 + (f[1] - .10) * g['lift']
        out.append(PERSONA[kind](q, TAU * i / STEPS))
    out = tread(out, g['speed'], g['T'], dict(r=(0, g['duty']), l=(.5, .5 + g['duty'])), g['lane'], front=g['front'])
    return [armed(q, kind, weapon) for q in out], g['T']


def sway(w, *late): return [np.cos(w - TAU * k) for k in late]


def striding(q, w):
    """Yürüyüş: dik göğüs, gevşek omuz, kalça bastığı bacağın üstüne kayar; adımda hafif bir yaylanma."""
    hips, ribs, skull = sway(w, .03, .11, .17); side = np.sin(w + TAU * .02)
    q = add(q, hip=(.008 * side, .004, 0), hipr=(-2, 8.5 * hips, 1.6 * side), spine=(1, -5 * hips, -1.2 * side), chest=(8.5, -7.5 * ribs, -1.8 * side), neck=(-5.5, 3 * ribs, .6 * side), head=(4, 2.6 * skull, 1.4 * side),
            clav_r=(0, 5 + 3 * ribs, 1.5 * np.cos(2 * w - 2.2)), clav_l=(0, 3 - 3 * ribs, 1.5 * np.cos(2 * w - 2.2)))
    for s in 'rl': q = carry(q, s, 15, 1, .5)
    return q | dict(curl_r=np.array([.72, .95, .35]), curl_l=np.array([.66, .90, .35]))


def jogging(q, w):
    hips, ribs, skull = sway(w, .04, .11, .18); side = np.sin(w + TAU * .06); fall = np.cos(2 * w - 2 * TAU * .16)
    q = add(q, hip=(0, .030, 0), hipr=(-3.5 - 1.5 * fall, 10 * hips, .6 * side), spine=(1, -5 * hips, 0), chest=(13 - 1.5 * fall, -3 * ribs, 1.5 * side), neck=(-7, 1.5 * ribs, 0), head=(1 + 2.5 * fall, 1.5 * skull, .8 * side), clav_r=(0, 3 + 3 * ribs, 2 * fall), clav_l=(0, 2 - 3 * ribs, 2 * fall))
    for s in 'rl': q = carry(q, s, 3, 14)
    return calm(q, .72) | dict(curl_r=np.array([1.0, 1.25, .5]), curl_l=np.array([1.0, 1.25, .5]))


def sprinting(q, w):
    hips, ribs, skull = sway(w, .04, .11, .19); side = np.sin(w + TAU * .06); fall = np.cos(2 * w - 2 * TAU * .13)
    q = add(q, hipr=(3 - 2 * fall, 14 * hips, .4 * side), spine=(0, -7 * hips, 0), chest=(8 - 2 * fall, -6 * ribs, 1.5 * side), neck=(-4, 2.5 * ribs, 0), head=(-3 + 3 * fall, 2.5 * skull, 1. * side), clav_r=(0, 3 + 6 * ribs, 3 * fall), clav_l=(0, 2 - 6 * ribs, 3 * fall))
    for s in 'rl': q = carry(q, s, 3, 15)
    return calm(q, .85) | dict(curl_r=np.array([1.25, 1.5, .7]), curl_l=np.array([1.25, 1.5, .7]))


PERSONA = dict(walk=striding, jog=jogging, run=sprinting)


def calm(q, k):
    """Göğüs, boyun ve başın yana dönüşünü yatıştırır: bakış yolda kalır."""
    return q | {b: np.asarray(q[b]) * [1, k * w, .6] for b, w in (('chest', 1), ('neck', .8), ('head', .55))}


def armed(q, kind, weapon):
    """Silah tutan kol: serbest kolun ritmini küçük tutar; bıçak dışta ve geride, asa dik, yay yanda."""
    if weapon == 'free': return q
    s = 'l' if weapon == 'bow' else 'r'; k = float(np.clip((q['hand_' + s][1] + (.32 if kind == 'walk' else .13)) / .06, -1, 1))
    if kind == 'walk':
        if weapon == 'staff': return q | dict(hand_r=np.array([.150, -.250 + .014 * k, -.125 - .035 * k]), pole_r=np.array([.55, -.35, 1]), up_r=np.array([.16, 1, -.20 + .09 * k]), dir_r=np.array([-.32, -.10, -1]), curl_r=np.array(FIST))
        if weapon == 'sword': return q | swing('r', -3 + 11 * k, 20 + 5 * k, 24, .0) | dict(up_r=np.array([.62, -.80, -.42]), dir_r=np.array([.0, -1, .2]), curl_r=np.array(FIST))
        return q | swing('l', 11 * k, 26, 20, .05) | dict(up_l=np.array([-.05, .45, -1]), dir_l=np.array([.05, -1, -.45]), curl_l=np.array(FIST))
    big = 1.0 if kind == 'run' else .7
    # asa gövdenin yanında ileri bakar: omuz dönse de yönü değişmez, kuyruğu sırta girmez
    if weapon == 'staff': return wield(q | swing('r', -16 + 15 * big * k, 42 + 8 * k, 34, -.10) | dict(curl_r=np.array(FIST)), 'r', (-.10 + .05 * k, .20 + .07 * k, -1), (-.08, -1, -.20))
    if weapon == 'sword': return q | swing('r', -20 + 24 * big * k, 40 + 12 * k, 30, -.05) | dict(up_r=np.array([.46, -.62 + .14 * k, .95]), dir_r=np.array([.10, -1, -.45]), curl_r=np.array(FIST))
    return q | swing('l', -14 + 20 * big * k, 58 + 10 * k, 22, .05) | dict(up_l=np.array([-.05, .55 + .15 * k, -1]), dir_l=np.array([0, -1, -.5]), curl_l=np.array(FIST))


def sideways(weapon, turn):
    """Yana yürüyüş: bacaklar gidiş yönüne açılır, kalça yarı yolda kalır, göğüs karşıya bakar. `turn` 1 sağa, -1 sola; solda da önce sağ ayak basar ki öteki adımlarla harmanlansın."""
    raw, T = _side(); raw = raw if turn > 0 else [raw[(i + STEPS // 2) % STEPS] for i in range(STEPS + 1)]; hold = HOLD[weapon]; out = []
    for i, q in enumerate(raw):
        q = q if turn > 0 else mirror(q); out.append(guarded(q, hold, weapon, TAU * i / STEPS))
    return out, T


SIDE = dict(speed=2.4, T=.62, duty=.52)


def _side():
    """Sağa giden döngü: sağ ayak açılır, sol ayak önünden geçer."""
    n, out = STEPS, []; g = SIDE; span = g['speed'] * g['T'] * g['duty']
    raw = take('Walk_Loop', ((np.arange(n + 1) / n + .46) % 1) * length('Walk_Loop'))
    for i, q in enumerate(raw):
        w = TAU * i / n; q = {k: np.array(v) for k, v in q.items() if not k.startswith(('hand', 'pole', 'dir', 'up', 'curl'))}
        for s, m, lane in (('r', 1, .075), ('l', -1, -.055)):
            f = q['foot_' + s]; along = f[2]; f[:] = [m * (.055 - along * .92), .10 + (f[1] - .10) * .55, lane]; F = eul(q['f' + s]); up = -np.degrees(np.arcsin(np.clip(F[1, 2], -1, 1)))
            q['f' + s] = whole((min(up * .55, 8), -38 if s == 'r' else 30, 0)); q['knee_' + s] = np.array([.45 if s == 'r' else -.15, 0, -1])
        bounce = np.cos(2 * w - 1.6); q |= dict(hip=np.array([.05 + .012 * np.sin(w), -.075 + .016 * bounce, 0]), hipr=np.array([-7, -24 + 9 * np.cos(w - .4), -3.5]), spine=np.array([-3, 11 - 4 * np.cos(w - .7), 1.5]), chest=np.array([-1, 12 - 4 * np.cos(w - 1.0), 2]), neck=np.array([2, 1, 0]), head=np.array([5 + bounce, 1, 0]))
        out.append(q)
    return tread(out, g['speed'], g['T'], dict(r=(0, g['duty']), l=(.5, .5 + g['duty'])), way=(-1, 0, 0)), g['T']


def backward(weapon):
    """Geri yürüyüş: adımın tersi; ayak ucuyla basar, gövde öne toplanır ki dengesi arkaya kaçmasın."""
    g = dict(speed=2.4, T=.64, duty=.54); n, out = STEPS, []; raw = take('Walk_Loop', ((1.045 - np.arange(n + 1) / n) % 1) * length('Walk_Loop'))
    for i, q in enumerate(raw):
        w = TAU * i / n; q = {k: np.array(v) for k, v in q.items() if not k.startswith(('hand', 'pole', 'dir', 'up', 'curl'))}
        for s in 'rl': q = level(q, s, .3); f = q['foot_' + s]; f[2] = f[2] * 1.05 + .06; f[1] = .10 + (f[1] - .10) * .7; f[0] = .095
        bounce = np.cos(2 * w - 1.2); hips, ribs = sway(w, .5, .6)
        q |= dict(hip=np.array([.012 * np.sin(w), -.070 + .014 * bounce, .02]), hipr=np.array([-9, 8 * hips, 0]), spine=np.array([-4, -5 * hips, 0]), chest=np.array([-1, -7 * ribs, 0]), neck=np.array([4, 2 * ribs, 0]), head=np.array([7 + bounce, 2 * ribs, 0]))
        out.append(guarded(q, HOLD[weapon], weapon, w))
    return tread(out, g['speed'], g['T'], dict(r=(0, g['duty']), l=(.5, .5 + g['duty'])), way=(0, 0, -1)), g['T']


def guarded(q, hold, weapon, w):
    """Tetikte kollar: silah tutuşundaki yerinde, adımla hafif oynar; boş el göğse yakın."""
    arms = {k: np.array(v, float) for k, v in {**BASE, **hold}.items() if k.startswith(('hand', 'pole', 'dir', 'up', 'curl'))}
    ready = dict(hand_=(.115, -.255, -.150), pole_=(.8, -.5, .7), dir_=(-.15, -.45, -1), up_=(-.35, .8, -.4), curl_=LOOSE)
    for s in ('r', 'l'):
        if (weapon == 'free') or (weapon == 'bow') == (s == 'r'): arms |= {c + s: np.array(v, float) for c, v in ready.items()}
        arms['hand_' + s] = arms['hand_' + s] + np.array([.006 * np.cos(2 * w), .010 * np.cos(2 * w - 1), .022 * np.cos(w + (0 if s == 'r' else np.pi))])
    return q | arms


def idle(weapon='staff', T=5.6):
    """Ayakları kütüphanenin duruşunda, soluğu elden: ağırlık bir bacaktan ötekine geçer; nefes göğüsten omuza, başa geç yayılır; bakış arada bir kayar."""
    out = []; n = round(T * FPS)
    for i in range(n + 1):
        w = TAU * i / n; b, s = np.sin(2 * w), np.sin(2 * w - .8); shift = np.sin(w + .6); slow = np.sin(w - .3); glance = np.sin(w + 2) + .35 * np.sin(2 * w + .5); q = dict(HOLD[weapon])
        q |= dict(hip=(.004 + .018 * shift, -.030 - .0045 * b - .004 * abs(shift), .028 + .004 * slow), hipr=(2.0 + .6 * b, -13 - 2 * slow, -.6 - 2.2 * shift), spine=(-3.5 - .8 * b, 4, .3 + 1.6 * shift), chest=(-1.5 + 2.1 * b, 5 + 1.5 * slow, .4 + 1.1 * shift),
                  neck=(1.0 - .8 * s, 2, -.3 * shift), head=(-1.0 - 1.2 * s, 2 + 4.5 * glance, 1.2 - .8 * shift), clav_r=(1, 0, .8 + 2.4 * b), clav_l=(1, 0, .8 + 2.4 * b))
        for k in ('hand_r', 'hand_l'):
            h = np.array(q.get(k, BASE[k]), float); h += np.array([.004 * b, -.004 * b, .006 * slow]) * (0 if (k == 'hand_r' and weapon == 'staff') else 1); q[k] = h
        for k in ('curl_r', 'curl_l'):
            if tuple(np.ravel(q.get(k, LOOSE))) != FIST: q[k] = np.array(q.get(k, LOOSE), float) + np.array([.05, .08, .03]) * np.sin(w * 2 - 1.4)     # boş parmaklar solukla gevşer
        if weapon == 'staff': q['stick'] = (.262, 1.0, -.125)      # yere dayalı asa: gövde sallanırken el yerinde kalır
        out.append(q)
    return out, T


def fidgets():
    """Uzun bekleyişte, eli boşken: omuz oynatma, çevreye bakma, kabzayı düzeltme."""
    base = idle('free')[0][0]; back = {k: base[k] for k in base}
    up = dict(clav_r=(0, -6, 17), clav_l=(0, -6, 15), chest=(-4, 4, 3), neck=(3, 0, 4), head=(3, 4, 7), hand_r=(.095, -.318, .005), hand_l=(.095, -.322, .005))
    roll = dict(clav_r=(0, 13, 4), clav_l=(0, 13, 3), chest=(9, 0, -3), spine=(3, 2, 1), neck=(-4, 0, -4), head=(-5, -3, -8), hand_r=(.120, -.325, .055), hand_l=(.120, -.325, .055))
    c = dict(fidget_shoulders=keyed(1.9, base, [(0, {}), (.42, up), (.92, roll), (1.30, dict(clav_r=(0, 2, -3), clav_l=(0, 2, -3), chest=(-1, 3, 0), head=(2, 2, 3), hand_r=(.080, -.350, -.02), hand_l=(.080, -.350, -.02))), (1.9, back)]))
    left = dict(head=(2, 34, 3), neck=(0, 16, 0), chest=(1, 12, 1), spine=(-1, 7, 2), hipr=(0, -2, -3))
    c['fidget_look'] = keyed(3.1, base, [(0, {}), (.45, left), (1.15, {**left, 'head': (5, 38, 2)}), (1.65, dict(head=(-1, -34, -3), neck=(-1, -15, 0), chest=(1, -9, 0), spine=(-1, -5, 1), hipr=(0, -9, -2))), (2.35, dict(head=(6, -37, -2))), (3.1, back)])
    # sol el kabzayı kavrar, kını geriye bastırır, sağ omuz gevşer
    hilt = dict(hand_l=(.075, -.235, -.075), pole_l=(1, -.1, .8), dir_l=(.10, -.55, -1), up_l=(-.9, .55, -.2), curl_l=(1.0, 1.2, .5), head=(-13, 22, 5), neck=(-5, 9, 0), chest=(-1, 6, 3), spine=(-1, 4, 3))
    c['fidget_hilt'] = keyed(2.3, base, [(0, {}), (.50, hilt), (.80, dict(hand_l=(.080, -.260, -.050), head=(-15, 24, 5))), (1.10, dict(hand_l=(.070, -.225, -.085))), (1.45, dict(hand_l=(.080, -.250, -.055), head=(0, 10, 2), neck=(0, 4, 0))), (2.3, back)])
    return c
