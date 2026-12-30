"""Kılıç: üç vuruşluk zincir, kından çekerek vuruş, kına koyma ve çekme.
Vuruş anları (.17, .155, .455 sn) savaşın hasar anlarıdır; değişmez. Her vuruş bir öncekinin bittiği yerden başlar."""
import numpy as np
from ag import curve, smooth, unit
from durus import BASE, D, FIST, FPS, HIPS, LOOSE, REST_FREE, REST_SWORD, add, eul, grip_frame, keyed, mix, rot, solve, trunk, wield
from hamle import closing, nimble, warped
from iskelet import FING_DIR, IX, PALM_N, PARENT, REST, WIDE
from zemin import stand

# Kının ağzı ve ekseni, kalça uzayında (dinlenme duruşu); src/player/hero/sheath.ts ile aynı.
MOUTH = np.array([-.188, .915, -.065])
SEATED = .080                             # sap ortasından siperin kına değdiği yere
BLADE = .785
SHEATH_DIR = unit(np.array([-.20, -.70, .68]))
RAISED = unit(np.array([-.20, -.86, .46]))    # kınlarken ağız elle yukarı çevrilir


def wrists(q):
    """Duruştaki bileklerin yeri ve yönü, kalça uzayında: {el kanalları}."""
    X0, L = solve(q); G, X = [], []
    for i, p in enumerate(PARENT):
        G.append(L[i] if p < 0 else G[p] @ L[i]); X.append(X0 if p < 0 else X[p] + G[p] @ (REST[i] - REST[p]))
    out = {}
    for s, m in (('_r', np.ones(3)), ('_l', np.array([-1.0, 1, 1]))):
        w = IX['wrist' + s]; R = G[0].T; H = R @ G[w]
        out |= {'space' + s: (HIPS,), 'hand' + s: (R @ (X[w] - X0) + REST[0]) * m, 'up' + s: H @ (-WIDE * m) * m, 'dir' + s: H @ (FING_DIR * m) * m}
    return out


def hilt(axis, away, fingers=(-1, -.05, -.25)):
    """Sağ el kabzada: namlu `axis` boyunca, kabza ağızdan `away` kadar uzakta."""
    H = grip_frame(axis, np.array(fingers, float)) @ grip_frame(-WIDE, FING_DIR).T
    return dict(hand_r=MOUTH - axis * away - H @ (FING_DIR * .092 + PALM_N * .030), up_r=axis, dir_r=H @ FING_DIR, pole_r=(.9, -.5, .3), curl_r=FIST)


# Sol el kının ağzını kavrar; baş parmak sipere bakar.
SCABBARD = dict(hand_l=(.215, .945, .010), up_l=(-.15, .35, -1), dir_l=(-.35, -1, -.25), pole_l=(.8, .1, 1), curl_l=(1.1, 1.3, .6))
REACH = dict(spine=(-3, 9, 1), chest=(-5, 17, 3), neck=(-3, -5, 1), head=(-9, 6, 3), clav_r=(0, 12, 0))


def stowing():
    armed, bare = {**BASE, **REST_SWORD}, {**BASE, **REST_FREE}
    a, b = {**armed, **wrists(armed)}, {**bare, **wrists(bare)}
    lifted = dict(REACH, clav_r=(0, 16, 14), chest=(0, 22, 1), head=(-10, 22, 5), neck=(-4, 7, 1))
    sheathe = keyed(1.05, a, [(0, {}), (.16, dict(hand_r=(.20, 1.10, -.33), up_r=(.10, .55, -.8), dir_r=(-.75, -.1, -.4), hand_l=(.24, 1.0, -.04), chest=(1, 6, 0), pole_r=(.9, -.6, .4))),
                              (.33, {**lifted, **SCABBARD, **hilt(RAISED, .70)}), (.40, hilt(RAISED, .62)), (.60, {**REACH, **hilt(unit(RAISED + SHEATH_DIR), .22)}), (.67, hilt(SHEATH_DIR, SEATED)),
                              (.76, hilt(SHEATH_DIR, SEATED)), (.86, dict(hand_r=(-.02, .96, -.24), up_r=(-.3, -.2, .5), curl_r=LOOSE, chest=(-1, 7, 1), head=(-3, 4, 1), neck=(-1, 0, 0), hand_l=(.24, .93, -.01), curl_l=LOOSE)), (1.05, b)])
    draw = keyed(.50, b, [(0, {}), (.12, {**REACH, **SCABBARD, **hilt(SHEATH_DIR, SEATED)}), (.16, hilt(SHEATH_DIR, SEATED)), (.30, {**lifted, **hilt(unit(RAISED + SHEATH_DIR), .62)}),
                          (.38, dict(hand_r=(.23, 1.16, -.34), up_r=(.35, .75, -.5), dir_r=(-.6, 0, -.7), chest=(1, -6, 0), spine=(0, -3, 0), head=(0, 4, 0), hand_l=(.25, .95, -.05), curl_l=LOOSE)), (.50, a)])
    # sırttaki silaha uzanış: el karşı omuza gider, silahı öne savurup iner
    def reach(a, c, turn):
        at = {'hand' + a: (-.10, 1.33, -.17), 'up' + a: (-.6, .79, -.1), 'dir' + a: (-.8, .25, .45), 'pole' + a: (.8, -.7, -.3), 'curl' + a: FIST, 'chest': (1, 13 * turn, -3 * turn), 'spine': (0, 6 * turn, 0), 'head': (-2, -6 * turn, 0), 'clav' + a: (0, 12, 10)}
        away = {'hand' + a: (.27, 1.22, -.30), 'up' + a: (.1, 1, -.35), 'dir' + a: (-.5, -.1, -.85), 'chest': (1, -7 * turn, 0), 'spine': (0, -3 * turn, 0), 'head': (0, 5 * turn, 0), 'clav' + a: (0, 0, 4)}
        return keyed(.48, b, [(0, {}), (.13, at), (.17, at), (.30, away), (.48, b)])
    return dict(sheathe=sheathe, draw=draw, reach=reach('_r', '_l', 1), reach_l=reach('_l', '_r', -1))


# ---------- kından çekerek vuruşun duruşları ----------
PASS_2 = dict(hip=(.01, -.10, -.075), hipr=(-6, 2, 1), spine=(-2, 4, -2), chest=(2, 4, -2), neck=(0, 4, 0), head=(2, -2, 0), clav_r=(0, 6, 6), hand_r=(.06, -.06, -.38), up_r=(-.12, -.05, -1), dir_r=(.55, -.3, -.7), hand_l=(.08, -.22, -.12))
DONE_2 = dict(hip=(.045, -.035, -.055), hipr=(5, -36, 4), spine=(8, -17, -4), chest=(12, -31, -5), neck=(-3, 24, 1), head=(-4, 38, 4), clav_r=(0, -8, 16), hand_r=(.31, .20, -.02), up_r=(.85, 1, .20), dir_r=(.4, .7, -.5), pole_r=(.4, -1, .4),
              hand_l=(-.02, -.24, -.18), dir_l=(-.3, -.4, -1), up_l=(-.3, .6, -.5), foot_r=(.14, .10, .22), fr=(0, -34, 0), toe_r=(0,), foot_l=(.12, .13, -.27), fl=(-20, 8, 0), toe_l=(18,))


# ---------- zincir ----------
FULL = 60                                 # vuruş saniyenin altıda birinde geçer: kareler sık alınır
YAW = .55                                 # kaynağın kalça dönüşünden kalçada kalan pay; gerisi bele ve göğse dağılır ki koşarken vurunca bel burulmasın


def coiled(q, stride=.74, sink=.60):
    """Kütüphanenin savuruşunu kahramana uydurur: aynı omuz dönüşü daha az kalçayla, daha kısa hamleyle."""
    q = nimble(q, 1.12, stride, 7); H = eul(q['hipr']); a = np.degrees(np.arctan2(H[0, 2], H[2, 2])); off = (1 - YAW) * a; h = np.asarray(q['hip'], float)
    return add({**q, 'hipr': (rot((0, 1, 0), D(-off)) @ H).ravel(), 'hip': [h[0], h[1] * sink, np.clip(h[2], -.16, .12)]}, spine=(0, off * .42, 0), chest=(0, off * .58, 0))


def facing(q, share=.78):
    """Baş, gövde savrulurken hedefte kalır: göğsün dönüşünü, eğilişini ve yatışını geri alır."""
    back = trunk(q).T; w = np.array([back[2, 1] - back[1, 2], back[0, 2] - back[2, 0], back[1, 0] - back[0, 1]]); n = np.linalg.norm(w); angle = np.arctan2(n, np.trace(back) - 1) * share; ax = w if n > 1e-6 else [1, 0, 0]
    return {**q, 'neck': rot(ax, angle * .4).ravel(), 'head': rot(ax, angle * .6).ravel()}


def slash(clip, T, keys, blade, start, weight=((0, 0), (1, 0))):
    """Savuruş: gövde kütüphaneden, namlunun yolu elden. `blade`: [(an, namlu yönü, parmak yönü)], model uzayında; `weight`: kalçanın fazladan inişi."""
    frames, t = warped(clip, T, keys, FULL); axis = curve([(a, u) for a, u, _ in blade], t); fing = curve([(a, f) for a, _, f in blade], t); low = curve(weight, t); out = []
    for q, a, u, f, w in zip(frames, t, axis, fing, low):
        q = wield(facing(add(coiled(q), hip=(0, w, 0))), 'r', unit(u), unit(f)); q['curl_r'] = FIST; out.append(mix(q, start, float(smooth(.05, 0, a))))
    return stand(out), T


def chain(guard):
    """guard: kılıçlı duruş (kapanış)."""
    c = {}
    c['sword_1'] = slash('Sword_Regular_A', .52, [(0, .03), (.10, .165), (.17, .245), (.225, .30), (.34, .37), (.52, .433)],
                         [(0, (.42, -.80, -.62), (0, -1, 0)), (.10, (.75, .62, .75), (.2, .6, -.6)), (.145, (1, .22, -.30), (-.3, 0, -1)), (.17, (.35, .05, -1), (-1, 0, -.35)), (.20, (-.55, -.10, -.85), (-.8, -.1, .5)), (.235, (-1, -.26, -.05), (-.3, -.2, 1)), (.34, (-.92, -.34, .42), (-.2, -.5, 1)), (.52, (-.88, -.42, .52), (-.2, -.6, 1))], guard)
    end1 = c['sword_1'][0][-1]
    c['sword_2'] = slash('Sword_Regular_B', .52, [(0, 0), (.085, .18), (.155, .253), (.21, .30), (.34, .42), (.52, .533)],
                         [(0, (-.88, -.42, .52), (-.2, -.6, 1)), (.085, (-.86, -.40, .62), (-.2, -.6, 1)), (.13, (-.95, -.16, -.40), (.3, -.2, -1)), (.155, (-.20, .02, -1), (1, 0, -.3)), (.185, (.75, .22, -.65), (.6, .2, .8)), (.215, (1, .42, .15), (-.1, .4, 1)), (.34, (.82, .62, .62), (-.2, .5, .8)), (.52, (.78, .66, .66), (-.2, .5, .8))], end1)
    end2 = c['sword_2'][0][-1]
    c['sword_3'] = slash('OverhandThrow', .90, [(0, .06), (.13, .10), (.31, .28), (.455, .365), (.50, .42), (.70, .60), (.90, .90)],
                         [(0, (.78, .66, .66), (-.2, .5, .8)), (.13, (.45, 1, .45), (-.2, .4, -.8)), (.31, (.10, .35, 1), (-.2, 1, -.3)), (.385, (.10, .95, .35), (-.2, .4, -1)), (.425, (.06, .85, -.75), (-.2, -.7, -.8)), (.455, (0, .12, -1), (-.2, -1, -.2)), (.50, (-.24, -.34, -.92), (-.2, -.8, .5)), (.66, (-.30, -.36, -.90), (-.2, -.8, .5)), (.90, (.42, -.80, -.62), (0, -1, .3))], end2,
                         [(0, 0), (.13, -.06), (.33, .025), (.40, .02), (.50, -.10), (.58, -.085), (.68, -.09), (.90, 0)])
    c['sword_3'] = [mix(q, guard, .8 * float(smooth(.66, .90, i / FULL))) for i, q in enumerate(c['sword_3'][0])], .90
    # kından çekiş vuruşun kendisidir: soldan sağa açılan yatay kesiş, sonra bıçak başın üstünden sola döner
    start = {**BASE, **PASS_2, 'curl_l': (1.1, 1.3, .6)}; at_hilt = {**REACH, **SCABBARD, **hilt(SHEATH_DIR, SEATED)}
    crouch = dict(hip=(-.02, -.150, .01), hipr=(-14, 26, -3), spine=(-9, 16, 3), chest=(-8, 26, 4), neck=(3, -16, 0), head=(8, -30, -2), foot_l=(.11, .11, -.18), foot_r=(.14, .10, .20), fr=(0, -30, 0), toe_r=(0,), knee_l=(.35, 0, -1))
    leaving = {**crouch, **hilt(SHEATH_DIR, .42), 'hip': (-.01, -.145, -.02), 'hipr': (-12, 18, -2), 'chest': (-5, 12, 2), 'head': (5, -16, -1), 'neck': (2, -8, 0)}
    across = {**PASS_2, 'hip': (.01, -.125, -.075), 'hipr': (-9, -8, 1), 'chest': (-1, -6, -2), 'foot_l': (.11, .10, -.31)}; opened = {**DONE_2, 'hand_r': (.36, .04, -.06), 'up_r': (1, .30, -.05), 'hip': (.03, -.105, -.075), 'hipr': (-6, -32, 3), 'spine': (-2, -15, -3), 'chest': (3, -27, -4), 'head': (0, 34, 3)}
    over = {**DONE_2, 'hand_r': (.12, .27, -.10), 'up_r': (.2, 1, .75), 'chest': (6, -6, 0), 'hipr': (-6, 0, 0), 'spine': (0, 0, 0), 'head': (0, 8, 0), 'neck': (0, 4, 0), 'hip': (0, -.09, -.07)}
    hips = lambda q: {**q, **({} if 'space_r' in q else {k: v for k, v in wrists({**BASE, **q}).items() if k in ('hand_r', 'up_r', 'dir_r', 'hand_l', 'up_l', 'dir_l')})}
    c['sword_1_draw'] = keyed(.52, {**start, 'space_r': (HIPS,), 'space_l': (HIPS,)}, [(0, {**crouch, **at_hilt, **crouch}), (.045, hilt(SHEATH_DIR, SEATED)), (.105, leaving), (.17, hips(across)), (.225, hips(opened)), (.32, hips({**opened, 'hand_r': (.33, .10, .04), 'up_r': (.9, .55, .4)})), (.42, hips(over)), (.52, hips(over))]); frames, T = c['sword_1_draw']; last = {**end1, **wrists(end1)}
    c['sword_1_draw'] = [mix(q, last, float(smooth(.34, .50, i / FPS))) for i, q in enumerate(frames)], T
    return c


def clips(): return chain(closing('sword')) | stowing()
