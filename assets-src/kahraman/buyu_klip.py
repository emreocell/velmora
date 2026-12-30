"""Büyü, yay ve konuşma: güç yerden kalçaya, omza ve ele sırayla geçer."""
import numpy as np
from adim import idle
from ag import smooth, unit
from durus import BASE, FIST, FPS, MODEL, REST_BOW, REST_FREE, REST_STAFF, keyed, trunk
from hamle import closing
from iskelet import FING_DIR, IX, PALM_N, WIDE
from zemin import bones


def light(free):
    """Hafif büyü: geri çekiş, adım ve savuruş; asanın halkası ya da açık avuç hedefe bakar. Atış anı .23 sn."""
    draw = dict(hip=(.02, -.080, .055), hipr=(3, -28, 2), spine=(3, -14, -2), chest=(6, -22, -2), neck=(0, 18, 0), head=(-2, 32, 2), clav_r=(0, -12, 8), hand_r=(.21, -.02, .10), up_r=(.25, 1, .40), dir_r=(-.3, .1, -1), pole_r=(.9, -.4, .5),
                hand_l=(-.03, -.06, -.30), dir_l=(-.1, .5, -1), up_l=(-.6, .6, 0), curl_l=(.1, .15, .0), foot_l=(.10, .13, -.12), fl=(8, 0, 0), foot_r=(.13, .10, .17), fr=(0, -30, 0), knee_r=(.35, 0, -1))
    cast = dict(hip=(-.015, -.120, -.095), hipr=(-14, 26, -2), spine=(-9, 12, 2), chest=(-6, 21, 3), neck=(5, -18, 0), head=(8, -30, -1), clav_r=(0, 18, 4), hand_r=(-.02, .00, -.380), up_r=(-.05, .62, -1), dir_r=(-.75, -.5, -.6), pole_r=(.7, -.8, .3),
                hand_l=(.23, -.20, .19), pole_l=(.6, -.3, .7), dir_l=(.55, -.6, .45), up_l=(0, .4, -1), foot_l=(.10, .10, -.29), fl=(0, 0, 0), foot_r=(.13, .15, .21), fr=(-26, -22, 0), toe_r=(24,))
    if free:
        draw |= dict(up_r=(-.5, .85, .1), dir_r=(.2, .8, -.6), curl_r=(.7, .8, .4), hand_r=(.20, .06, .06)); cast |= dict(up_r=(-.95, .25, 0), dir_r=(.05, 1, -.35), curl_r=(.02, .04, .0))
    # bilek koldan geç gelir, atışta kırbaç gibi öne kırılır; parmaklar yumruktan yelpazeye açılır
    half = {c: np.array(draw[c], float) * .35 + np.array(cast[c], float) * .65 for c in ('hip', 'hipr', 'spine', 'chest', 'neck', 'head', 'clav_r', 'hand_r', 'pole_r', 'hand_l', 'dir_l', 'up_l', 'foot_l', 'foot_r', 'fr')}
    if free: lag = {**half, 'up_r': (-.8, .3, -.5), 'dir_r': (-.1, -.2, -1), 'curl_r': (.9, 1.1, .5)}; snap = dict(dir_r=(.12, 1, .10), curl_r=(-.10, -.06, -.12), clav_r=(0, 23, 5), hand_l=(.25, -.19, .21), curl_l=(.7, .9, .4)); rest = dict(dir_r=(0, .8, -.7), curl_r=(.22, .30, .10))
    else: lag = {**half, 'up_r': (.18, 1, .05)}; snap = dict(up_r=(-.09, .36, -1), clav_r=(0, 22, 4), hand_l=(.25, -.19, .21), curl_l=(-.05, 0, -.1)); rest = dict(up_r=(-.05, .66, -1), curl_l=(.25, .35, .1))
    end = closing('free' if free else 'staff')
    return keyed(.62, REST_FREE if free else REST_STAFF, [(0, end), (.12, draw), (.185, lag), (.225, cast), (.262, snap), (.36, dict(hip=(-.012, -.108, -.082), hipr=(-11, 22, -2), hand_r=(-.01, -.02, -.365), hand_l=(.215, -.23, .15), **rest)), (.62, end)])


def propped(frames, a, b):
    """`a`..`b` kareleri arasında asanın ucu tam yerdedir, dışında yere batmaz: eller sapla birlikte yükselir."""
    out = []; butt = np.array(idle('staff')[0][0]['stick'], float)[1]
    for i, q in enumerate(frames):
        X, G = bones(q); H = G[IX['wrist_r']]; low = (X[IX['wrist_r']] + H @ (FING_DIR * .092 + PALM_N * .030))[1] - (H @ -WIDE)[1] * butt; near = smooth(a - 2, a, i) * smooth(b + 6, b, i)
        up = trunk(q).T @ np.array([0, max(-low, 0) if near < 1 and low < 0 else -low * near, 0]); out.append({**q, 'hand_r': q['hand_r'] + up, 'hand_l': q['hand_l'] + up * [-1, 1, 1]})
    return out


def heavy(free):
    """Ağır büyü: iki elle göğe kaldırış, asılı an, yere vuruş, titreşim. Vuruş anı .78 sn."""
    gather = dict(hip=(0, -.150, .030), hipr=(-17, 0, 0), spine=(-12, 0, 0), chest=(-9, 0, 0), neck=(3, 0, 0), head=(6, 0, 0), hand_r=(-.02, -.19, -.23), up_r=(-.05, 1, -.2), dir_r=(-.7, 0, -.7), hand_l=(-.06, -.26, -.21), up_l=(0, 1, -.2), dir_l=(-.7, 0, -.7), curl_l=FIST, foot_r=(.15, .10, .07), foot_l=(.15, .10, -.07), fr=(0, -12, 0), fl=(0, 12, 0), knee_r=(.4, 0, -1), knee_l=(.4, 0, -1))
    rise = dict(hip=(0, .030, -.015), hipr=(7, 0, 0), spine=(11, 0, 0), chest=(13, 0, 0), neck=(6, 0, 0), head=(16, 0, 0), clav_r=(0, 0, 18), clav_l=(0, 0, 18), foot_r=(.14, .155, .06), foot_l=(.14, .155, -.06), fr=(-28, -10, 0), fl=(-28, 10, 0), toe_r=(27,), toe_l=(27,), hand_r=(-.05, .295, -.16), up_r=(-.10, 1, .16), dir_r=(-.75, .1, -.65), pole_r=(1, -.35, -.1), hand_l=(-.075, .18, -.23), up_l=(-.02, 1, .16), dir_l=(-.75, .1, -.65), pole_l=(1, -.5, -.1))
    slam = dict(hip=(0, -.195, -.04), hipr=(-22, 0, 0), spine=(-13, 0, 0), chest=(-8, 0, 0), neck=(6, 0, 0), head=(20, 0, 0), clav_r=(0, 0, -3), clav_l=(0, 0, -3), foot_r=(.165, .10, .07), foot_l=(.165, .10, -.07), fr=(0, -14, 0), fl=(0, 14, 0), toe_r=(0,), toe_l=(0,), hand_r=(-.05, -.055, -.335), up_r=(-.02, 1, .72), dir_r=(-.75, .35, -.6), hand_l=(-.075, -.15, -.29), up_l=(.02, 1, .72), dir_l=(-.75, .35, -.6), knee_r=(.5, 0, -1), knee_l=(.5, 0, -1))
    if free:
        gather |= dict(hand_r=(.02, -.17, -.24), hand_l=(.02, -.17, -.24), dir_r=(-.4, -.2, -1), dir_l=(-.4, -.2, -1), curl_l=(.4, .5, .2), curl_r=(.4, .5, .2), up_r=(-.2, 1, 0), up_l=(-.2, 1, 0)); rise |= dict(hand_r=(.13, .30, -.12), hand_l=(.13, .30, -.12), dir_r=(.1, 1, -.1), dir_l=(.1, 1, -.1), up_r=(-1, 0, .1), up_l=(-1, 0, .1), curl_l=(.1, .1, 0), curl_r=(.1, .1, 0)); slam |= dict(hand_r=(.06, -.22, -.31), hand_l=(.06, -.22, -.31), dir_r=(0, -.4, -1), dir_l=(0, -.4, -1), up_r=(-1, 0, 0), up_l=(-1, 0, 0))
    end = closing('free' if free else 'staff')
    frames, T = keyed(1.70, REST_FREE if free else REST_STAFF, [(0, end), (.20, gather), (.48, rise), (.66, dict(hip=(0, .042, -.008), hipr=(10, 0, 0), chest=(16, 0, 0))), (.78, slam), (.87, dict(hip=(0, -.165, -.034), hipr=(-19, 0, 0))), (.96, dict(hip=(0, -.175, -.036), hipr=(-20, 0, 0))),
                                                                  (1.28, dict(hip=(0, -.135, -.028), hipr=(-15, 0, 0), spine=(-9, 0, 0), head=(15, 0, 0))), (1.70, end)])
    return frames if free else propped(frames, round(.78 * FPS), round(1.28 * FPS)), T


def bow():
    """Yay: yan duruş, kiriş yanağa, bırakış geri tepmesi; sağ dirsek omuz hizasında geriye açılır."""
    aim = dict(hip=(.01, -.085, .01), hipr=(0, -48, -2), spine=(1, -15, 1), chest=(1, -20, 1), neck=(0, 31, 0), head=(0, 46, -5), space_r=(MODEL,), space_l=(MODEL,), hand_l=(.075, 1.280, -.520), up_l=(.06, 1, .0), dir_l=(.02, -.02, -1), pole_l=(.8, -.8, .2), curl_l=(1.05, 1.35, .7), foot_l=(.05, .10, -.20), fl=(0, 14, 0), foot_r=(.14, .10, .21), fr=(0, -62, 0), clav_r=(0, 0, 3), clav_l=(0, 0, 3), knee_r=(.4, 0, -1))
    full = dict(hip=(-.005, -.090, -.075), hand_r=(.035, 1.295, .045), pole_r=(1, -.05, .1), dir_r=(-.30, -.02, -1), chest=(4, -27, 0), clav_r=(0, 10, 6))
    draw = keyed(.70, REST_BOW, [(0, {**aim, 'hipr': (-4, -30, 0), 'chest': (-5, -12, 0), 'hand_l': (.10, 1.08, -.40), 'dir_l': (-.2, -.5, -1), 'hand_r': (.02, 1.10, -.30), 'up_r': (0, 1, -.2), 'dir_r': (-.3, -.1, -1), 'curl_r': (.6, .9, .3), 'pole_r': (1, -.3, .3)}), (.16, {**aim, 'hand_r': (-.03, 1.270, -.330), 'up_r': (.15, 1, 0), 'dir_r': (-.35, .0, -1), 'curl_r': (.9, 1.5, .4)}),
                                 (.52, full), (.70, dict(hand_r=(.037, 1.296, .052), chest=(5, -28, 0)))])
    held = {**aim, **full, 'hand_r': (.037, 1.296, .052), 'up_r': (.15, 1, 0), 'curl_r': (.9, 1.5, .4), 'chest': (5, -28, 0)}
    release = keyed(.50, REST_BOW, [(0, held), (.05, dict(hand_r=(.26, 1.325, .290), dir_r=(.55, .45, -.75), curl_r=(.05, .10, .0), clav_r=(0, -16, 8), chest=(8, -38, 0), spine=(3, -18, 1), hand_l=(.070, 1.315, -.535), up_l=(.08, 1, -.34), hipr=(2, -52, -2), hip=(-.005, -.080, -.055))),
                                    (.18, dict(hand_r=(.30, 1.265, .300), dir_r=(.65, .1, -.6), curl_r=(.25, .3, .1), up_l=(.08, 1, -.18), hand_l=(.075, 1.282, -.525))), (.34, dict(hand_r=(.30, 1.10, .12), clav_r=(0, -6, 3), curl_r=(.35, .4, .2), dir_r=(.3, -.6, -.7), hand_l=(-.17, 1.10, -.42), hipr=(0, -28, 0), chest=(0, -10, 0), spine=(0, -6, 0), head=(0, 22, 0), neck=(0, 14, 0))),
                                    (.50, dict(hand_r=(.24, .93, -.02), up_r=(-.1, 0, -1), dir_r=(.05, -1, -.15), hand_l=(-.235, .955, -.06), up_l=(.02, .62, -1), dir_l=(.05, -1, -.6), hipr=(0, -6, -2.6), spine=(-1, 2, 2), chest=(1.2, 3, 1.2), neck=(-1, .5, 0), head=(-1.2, 3, 1.8), clav_r=(0, 0, 0), clav_l=(0, 0, 0), hip=(.02, -.022, 0), foot_r=(.115, .10, .035), foot_l=(.105, .10, -.03), fr=(0, -4, 0), fl=(0, 4, 0)))])
    return dict(bow_draw=draw, bow_release=release)


def talk(weapon):
    """Boştaki sol el anlatır, baş onaylar; ağırlık konuşmanın ritmiyle yer değiştirir."""
    base, T = idle(weapon, 3.2); out = []
    for i, q in enumerate(base):
        t = i / (len(base) - 1); w = 2 * np.pi * t; g = (np.exp(-((t - .27) / .13) ** 2) + .85 * np.exp(-((t - .68) / .12) ** 2)) * smooth(0, .12, t) * smooth(1, .88, t); beat = np.sin(w * 5) * g
        k = min(g, 1); mix = lambda a, b: np.array(a, float) * (1 - k) + np.array(b, float) * k; rest = {**BASE, **q}; q = dict(q)
        q |= dict(hand_l=mix(rest['hand_l'], (.10, -.165 + .018 * beat, -.225)), dir_l=unit(mix((.05, -1, -.12), (.42, .28 + .16 * beat, -1)) + [0, 0, -.02]), up_l=unit(mix((-.10, 0, -1), (.9, .55, .3))), curl_l=(.28, .32, .05), pole_l=(.55, -.6, 1))
        q['head'] = np.array(q['head']) + [-3.2 * np.sin(w * 3) * (.4 + g), 5 * np.sin(w + .6), 3.5 * np.sin(w * 2)]; q['chest'] = np.array(q['chest']) + [0, 4.5 * g, 1.4 * np.sin(w * 2)]
        out.append(q)
    return out, T


def clips():
    c = dict(cast_light=light(False), cast_light_free=light(True), cast_heavy=heavy(False), cast_heavy_free=heavy(True), talk=talk('staff'), talk_free=talk('free'))
    return c | bow()
