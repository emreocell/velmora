"""Suskun'u paketler: su bedeni, pelerin, mektup şeritleri, cam kıymıkları ve iskelet -> public/models/suskun/suskun.glb
python -B assets-src/koy2/suskun_paket.py && node assets-src/sikistir.mjs public/models/suskun/suskun.glb"""
import sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import suskun_bicim as bicim
from glb import Glb, birles
from gurultu import smooth

WORK, DEST = Path('shots/koy2/calis'), Path('public/models/suskun/suskun.glb')
LIMIT = 17_500
rng = np.random.default_rng(29)
K, B = bicim.KOL, bicim.BACAK
BONES = [('kok', None, (0, .95, .01)), ('bel', 'kok', (0, 1.13, .004)), ('gogus', 'bel', (0, 1.3, .006)), ('bas', 'gogus', (0, 1.56, .02))]
for d, s in (('l', -1), ('r', 1)):
    BONES += [(f'kol_{d}', 'gogus', K[s][0]), (f'onkol_{d}', f'kol_{d}', K[s][1]), (f'el_{d}', f'onkol_{d}', K[s][2]), (f'uyluk_{d}', 'kok', B[s][0]), (f'baldir_{d}', f'uyluk_{d}', B[s][1]), (f'ayak_{d}', f'baldir_{d}', B[s][2])]
AT = {b[0]: i for i, b in enumerate(BONES)}
REST = np.array([b[2] for b in BONES], float)


def weights(p):
    """Omurga yüksekliğe göre; kol ve bacak kendi çubuğuna yakınlığa göre."""
    w = np.zeros((len(p), len(BONES)))
    spine = np.stack([np.interp(p[:, 1], (.98, 1.1, 1.24, 1.38, 1.52, 1.6), v) for v in np.array([(1, .5, 0, 0, 0, 0), (0, .5, .7, 0, 0, 0), (0, 0, .3, 1, 1, 0), (0, 0, 0, 0, 0, 1)])], 1)
    w[:, :4] = spine
    for d, s in (('l', -1), ('r', 1)):
        o, e, b = (np.array(k) for k in K[s])
        axis = (e-o)/np.linalg.norm(e-o)
        side = np.array([s*.95, .1, 0])
        out = smooth(-.028, .03, (p-o)@side)*smooth(.92, .975, np.where(p[:, 0]*s > .125, 1.2, p[:, 1]))*(p[:, 1] > .7)*(p[:, 0]*s > .1)
        out = np.maximum(out, (np.linalg.norm(p-(e*.3+o*.7), axis=1) < .06)*1.)*(p[:, 0]*s > .09)
        u = (p-e)@axis
        fore, hand = smooth(-.03, .03, u), smooth(-.02, .02, (p-b)@((b-e)/np.linalg.norm(b-e)))
        w *= (1-out)[:, None]
        w[:, AT[f'kol_{d}']] += out*(1-fore)
        w[:, AT[f'onkol_{d}']] += out*fore*(1-hand)
        w[:, AT[f'el_{d}']] += out*fore*hand
        o, e, b = (np.array(k) for k in B[s])
        leg = smooth(.98, .86, p[:, 1])*smooth(-.02, .02, p[:, 0]*s)*(1-w[:, [AT[f'{k}_{q}'] for k in ('kol', 'onkol', 'el') for q in 'lr']].sum(1))
        shin, foot = smooth(e[1]+.05, e[1]-.05, p[:, 1]), smooth(b[1]+.02, b[1]-.02, p[:, 1])
        w *= (1-leg)[:, None]
        w[:, AT[f'uyluk_{d}']] += leg*(1-shin)
        w[:, AT[f'baldir_{d}']] += leg*shin*(1-foot)
        w[:, AT[f'ayak_{d}']] += leg*shin*foot
    return w


def top4(w):
    j = np.argsort(-w, axis=1)[:, :4]
    v = np.take_along_axis(w, j, 1)
    v = v/v.sum(1, keepdims=True)
    return np.where(v > 0, j, 0), v


def yon(p):
    """Kâğıdın yattığı sade gövdenin dışa bakan normali."""
    e = .004
    d = np.stack([bicim.omuz(p+np.eye(3)[i]*e)-bicim.omuz(p-np.eye(3)[i]*e) for i in range(3)], 1)
    return d/np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)


def sar(aci, y, pay, alan=bicim.omuz, eksen=(0, .006)):
    """Açı (0 ön, + sağ yan) ve yükseklikten yüzey noktası; dışarıdan eksene yürür."""
    d = np.stack([np.sin(aci), np.zeros_like(aci), -np.cos(aci)], 1)
    c = np.stack([np.full_like(aci, eksen[0]), y, np.full_like(aci, eksen[1])], 1)
    t = np.full(len(aci), .42)
    for _ in range(60):
        t -= (alan(c+d*t[:, None])-pay)*.8
    return c+d*np.maximum(t, .01)[:, None]


def tarak(c, yan, en, sira, sal, tur, ek=None, ters=False):
    """Orta çizgi ve yan yönden dört köşeli şerit. uv: boy (m) ve en 0..1; `_pay`: sıra, serbestlik, boyun payı, tür."""
    n = len(c)
    step = np.linalg.norm(np.diff(c, axis=0), axis=1)
    boy = np.r_[0, np.cumsum(step)]
    k = np.linspace(0, 1, 4)
    p = c[:, None]+yan[:, None]*(k[None, :, None]-.5)*en[:, None, None]
    if ek is not None:
        p = ek(p.reshape(-1, 3), np.repeat(sal, 4)).reshape(p.shape)
    dn = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0))
    i, j = np.meshgrid(np.arange(n-1), np.arange(3), indexing='ij')
    q = (i*4+j).ravel()
    tri = np.concatenate([np.c_[q, q+4, q+1], np.c_[q+1, q+4, q+5]])
    pay = np.stack([np.full((n, 4), sira), np.repeat(sal[:, None], 4, 1), np.repeat((boy/boy[-1])[:, None], 4, 1), np.full((n, 4), tur)], -1)
    uv = np.stack([np.repeat((boy/2)[:, None], 4, 1), np.repeat(k[None], n, 0)], -1)
    # Sola akan şeritte yazı baş aşağı durmasın.
    if ters:
        uv = [boy[-1]/2, 1]-uv
    return dict(p=p.reshape(-1, 3), n=dn.reshape(-1, 3), uv=uv.reshape(-1, 2), _pay=pay.reshape(-1, 4), tri=tri)


KAT = iter(np.linspace(0, 1, 64))


def serit(yol, en, uc=0., pay=.006, kuyruk=None, alan=bicim.omuz, eksen=(0, .006), adim=.028):
    """Gövdeye sarılı şerit. yol: (açı°, y) noktaları; uc: sonda gövdeden ayrılan pay; kuyruk: ayrıldıktan sonra sarkacağı noktalar."""
    yol = np.array(yol, float)
    u = np.linspace(0, 1, len(yol))
    ince = np.linspace(0, 1, 240)
    a, y = np.radians(np.interp(ince, u, yol[:, 0])), np.interp(ince, u, yol[:, 1])
    ker = np.hanning(31)/np.hanning(31).sum()
    kat = lambda v: np.convolve(np.pad(v, 15, mode='reflect', reflect_type='odd'), ker, 'valid')
    a, y = kat(a), kat(y)
    c = sar(a, y, pay, alan, eksen)
    for _ in range(6):
        c[1:-1] = np.maximum(0, .5)*c[1:-1]+.25*(c[:-2]+c[2:])
    sal = smooth(1-uc, 1, ince)*.5 if uc else np.zeros(240)
    if kuyruk is not None:
        ek = np.array(kuyruk, float)
        t = np.linspace(0, 1, 120)
        pts = np.vstack([c[-1], ek])
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
        son = np.stack([np.interp(t, s/s[-1], pts[:, i]) for i in range(3)], 1)[1:]
        sal = np.r_[sal, .25+.75*t[1:]]
        c = np.vstack([c, son])
        for _ in range(50):
            c[200:-1] = .5*c[200:-1]+.25*(c[199:-2]+c[201:])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    n = max(4, int(s[-1]/adim))
    t = np.linspace(0, s[-1], n)
    c, sal = np.stack([np.interp(t, s, c[:, i]) for i in range(3)], 1), np.interp(t, s, sal)
    ileri = np.gradient(c, axis=0)
    ileri /= np.linalg.norm(ileri, axis=1, keepdims=True)
    dis = yon(c) if alan is bicim.omuz else c-np.c_[np.full(n, eksen[0]), c[:, 1], np.full(n, eksen[1])]
    if kuyruk is not None:
        # Sarkan uçta gövdenin yönü kaybolur; son yön yumuşakça taşınır.
        for i in range(1, n):
            if sal[i] > .25:
                dis[i] = dis[i-1]*.93+dis[i]*.07
    yan = np.cross(ileri, dis)
    yan /= np.linalg.norm(yan, axis=1, keepdims=True)
    genis = en*(1-.04*np.sin(np.linspace(0, 9, n)+rng.uniform(0, 6))*rng.uniform(.4, 1))

    def otur(p, w):
        """Kenar gövdeye gömülmesin."""
        d = alan(p)
        it = np.clip(pay-.0015-d, 0, .05)*(1-np.clip(w*2.2, 0, 1))
        return p+yon(p)*it[:, None] if alan is bicim.omuz else p
    sag = np.cross([0, 1., 0], dis)
    return tarak(c, yan, genis, next(KAT), sal, 0., otur, (ileri*sag).sum() < 0)


def kagitlar():
    out = []
    # Göğsü açıkta bırakan omuz sargıları, önde çaprazlanır.
    out += [serit([(-150, 1.44), (-105, 1.43), (-68, 1.475), (-28, 1.468), (10, 1.44), (50, 1.4), (84, 1.35)], .06, .2, .009, [(.262, 1.31, .02), (.272, 1.2, .045)]),
            serit([(150, 1.45), (105, 1.44), (68, 1.475), (28, 1.462), (-10, 1.432), (-50, 1.392), (-84, 1.335)], .062, .2, .013, [(-.262, 1.29, .0), (-.28, 1.17, .03)]),
            serit([(172, 1.42), (120, 1.4), (92, 1.415), (60, 1.462), (35, 1.49)], .054, 0, .015), serit([(-172, 1.42), (-120, 1.39), (-92, 1.405), (-60, 1.46), (-35, 1.49)], .054, 0, .018)]
    for s in (-1, 1):
        out += [serit([(s*35, 1.487), (s*70, 1.455), (s*96, 1.42), (s*112, 1.372)], .07, .3, .012, [(s*.262, 1.27, .06), (s*.252, 1.13, .085)]), serit([(s*20, 1.49), (s*62, 1.435), (s*82, 1.38)], .058, .3, .02, [(s*.258, 1.27, -.03), (s*.262, 1.19, -.03)])]
    # Sırtta çarpı.
    out += [serit([(118, 1.47), (150, 1.4), (182, 1.32), (214, 1.24), (250, 1.18)], .05, 0, .012), serit([(-118, 1.47), (-150, 1.4), (-182, 1.32), (-214, 1.24), (-250, 1.18)], .05, 0, .016)]
    # Omuzdan bele inen çapraz ve göğsün altındaki yamalar.
    out += [serit([(-100, 1.36), (-62, 1.345), (-34, 1.305), (0, 1.262), (45, 1.225), (95, 1.2)], .05, 0, .011), serit([(95, 1.32), (62, 1.31), (30, 1.3), (12, 1.302)], .034, .3, .009), serit([(100, 1.285), (60, 1.27), (22, 1.262)], .036, .3, .008), serit([(-105, 1.3), (-70, 1.28), (-42, 1.272)], .04, .3, .008)]
    # Bel sargıları.
    out += [serit([(-190, 1.22), (-100, 1.215), (-40, 1.19), (20, 1.2), (90, 1.235), (170, 1.21)], .055, 0, .009), serit([(-175, 1.15), (-90, 1.14), (-30, 1.16), (40, 1.2), (95, 1.225), (185, 1.19)], .052, 0, .013),
            serit([(185, 1.13), (95, 1.165), (40, 1.14), (-20, 1.105), (-70, 1.075), (-120, 1.06)], .056, 0, .017), serit([(-185, 1.1), (-95, 1.12), (-40, 1.1), (20, 1.07), (75, 1.05), (130, 1.05)], .06, 0, .013)]
    # Kalçadan sarkan etek: kısa, geniş, uçları yırtık yapraklar; altta kalanlar uzundur.
    for i, (a, y0, y1, w, p) in enumerate([(-162, 1.07, .84, .1, .012), (-122, 1.08, .8, .105, .014), (-84, 1.09, .83, .1, .012), (-50, 1.1, .79, .1, .016), (-20, 1.09, .86, .085, .013), (14, 1.09, .845, .08, .017), (44, 1.1, .77, .1, .014), (80, 1.09, .82, .1, .012), (118, 1.08, .79, .105, .015), (158, 1.07, .83, .1, .012), (180, 1.08, .8, .09, .018)]):
        r = np.radians(a+rng.uniform(-6, 6))
        e = np.array([np.sin(r)*.165, 0, -np.cos(r)*.135+.01])
        out.append(serit([(a-8, y0), (a, y0-.07), (a+5, y0-.13)], w, .3, p, [e+[0, (y0-.13+y1)/2, 0], e*1.08+[0, y1, 0]], adim=.03))
    # Etek üstünden dolanan, uzun kuyruklu şeritler.
    out += [serit([(150, 1.12), (95, 1.13), (45, 1.1), (5, 1.05), (-25, .985)], .068, .15, .024, [(-.1, .86, -.1), (-.16, .68, -.12), (-.235, .5, -.11), (-.255, .36, -.07), (-.2, .24, -.075)]),
            serit([(-150, 1.13), (-95, 1.12), (-45, 1.08), (-5, 1.04), (30, .99)], .06, .15, .021, [(.1, .85, -.1), (.13, .74, -.1)]),
            serit([(-60, 1.09), (-30, 1.06), (4, 1.0)], .05, .1, .012, [(.02, .8, -.105), (.045, .62, -.125), (.01, .45, -.15), (-.035, .3, -.17)]),
            serit([(60, 1.13), (110, 1.1), (150, 1.04), (178, .985)], .065, .15, .022, [(-.05, .87, .13), (-.1, .8, .15)]), serit([(-60, 1.13), (-110, 1.1), (-150, 1.04), (-178, .985)], .065, .15, .026, [(.07, .86, .14), (.15, .66, .18), (.2, .47, .2), (.235, .34, .17), (.2, .26, .18)]),
            serit([(70, 1.06), (92, 1.03), (104, .98)], .05, .1, .018, [(.17, .82, .03), (.215, .64, .03), (.225, .5, .06), (.262, .4, .075)])]
    # Ön kol sargıları.
    for s in (-1, 1):
        o, d, b = (np.array(k) for k in K[s])
        for k0, k1, tur, w, uz in ((.2, .52, 1.25, .036, None), (.55, .92, 1.4, .034, (.03*s, -.17, .05)), (-.32, -.12, 1.1, .03, None)):
            t = np.linspace(0, 1, 26)
            u = k0+(k1-k0)*t
            c = np.where(u[:, None] > 0, d+(b-d)*u[:, None], d+(d-o)*u[:, None])
            ax = (b-d)/np.linalg.norm(b-d)
            e1 = np.cross(ax, [0, 0, 1])
            e1 /= np.linalg.norm(e1)
            e2 = np.cross(ax, e1)
            a = s*(t*tur*2*np.pi+1.2)
            dis = e1*np.cos(a)[:, None]+e2*np.sin(a)[:, None]
            c = c+dis*(np.interp(u, (-.4, 0, .25, .6, 1), (.036, .031, .036, .03, .025)))[:, None]
            sal = np.zeros(26)
            if uz:
                m = 9
                c = np.vstack([c, c[-1]+np.array(uz)*np.linspace(0, 1, m+1)[1:, None]+dis[-1]*np.linspace(0, .02, m+1)[1:, None]])
                sal = np.r_[sal, np.linspace(.2, 1, m)]
                dis = np.vstack([dis, np.repeat(dis[-1:], m, 0)])
            ileri = np.gradient(c, axis=0)
            yan = np.cross(ileri, dis)
            yan = yan/np.linalg.norm(yan, axis=1, keepdims=True)*.75+ax*.35*np.sign((yan@ax).mean())
            out.append(tarak(c, yan/np.linalg.norm(yan, axis=1, keepdims=True), np.full(len(c), w), next(KAT), sal, 0.))
    a = birles(out)
    a['j'], a['w'] = top4(weights(a['p']))
    # Dağılınca yere düşen söz: tek yaprak, çekirdeğin önünde bekler.
    g = np.linspace(-.5, .5, 7)
    x, y = np.meshgrid(g, g, indexing='ij')
    p = np.stack([x*.2, y*.29, .012*np.sin(x*5+y*4)], -1).reshape(-1, 3)
    i, k = np.meshgrid(np.arange(6), np.arange(6), indexing='ij')
    q = (i*7+k).ravel()
    n = len(p)
    soz = dict(p=p+bicim.KALP, n=np.tile([0, 0, -1.], (n, 1)), uv=np.stack([(.5-x.ravel())*.2/2, .5-y.ravel()], 1), _pay=np.tile([1, 1, 0, 1.], (n, 1)), tri=np.concatenate([np.c_[q, q+7, q+1], np.c_[q+1, q+7, q+8]]), j=np.tile([AT['gogus'], 0, 0, 0], (n, 1)), w=np.tile([1., 0, 0, 0], (n, 1)))
    soz['_pay'][:, 2] = x.ravel()+.5
    return birles([a, soz])


def perde(ust, alt, sutun, satir, kabar, sira, kemik):
    """Omuzdan inen su perdesi. ust/alt: soldan sağa noktalar; kabar: aşağı doğru açılma. uv.x en, uv.y boy."""
    u, v = np.linspace(0, 1, sutun), np.linspace(0, 1, satir)
    al = lambda q: np.stack([np.interp(u, np.linspace(0, 1, len(q)), np.array(q, float)[:, i]) for i in range(3)], 1)
    a, b = al(ust), al(alt)
    p = a[:, None]*(1-v[None, :, None])+b[:, None]*v[None, :, None]
    p += np.array(kabar)*(np.sin(v*np.pi)*v**.4)[None, :, None]
    kiv = np.sin(u*np.pi*2*max(1.5, sutun/7)+sira*9)[:, None]*(.006+.034*v[None])+np.sin(u*17+sira*5)[:, None]*.012*v[None]
    n = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0))
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    p = p+n*kiv[..., None]
    p[..., 1] = np.maximum(p[..., 1], .012+.01*np.abs(kiv)*20)
    n = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0))
    i, j = np.meshgrid(np.arange(sutun-1), np.arange(satir-1), indexing='ij')
    q = (i*satir+j).ravel()
    m = sutun*satir
    vv, uu = np.repeat(v[None], sutun, 0).ravel(), np.repeat(u[:, None], satir, 1).ravel()
    w = weights(p.reshape(-1, 3))*0
    w[:, AT[kemik[0]]] = 1-smooth(.25, .75, vv)*(kemik[0] != kemik[1])
    w[:, AT[kemik[1]]] += smooth(.25, .75, vv)*(kemik[0] != kemik[1])
    jj, ww = top4(w)
    return dict(p=p.reshape(-1, 3), n=n.reshape(-1, 3), uv=np.stack([uu, vv], 1), _pay=np.stack([np.full(m, sira), vv**1.5, vv, np.zeros(m)], 1), tri=np.concatenate([np.c_[q, q+1, q+satir], np.c_[q+1, q+satir+1, q+satir]]), j=jj, w=ww)


def pelerin():
    out = [perde([(-.165, 1.47, .055), (-.08, 1.5, .09), (.08, 1.5, .09), (.165, 1.47, .055)], [(-.23, .33, .22), (-.1, .24, .32), (.1, .16, .33), (.25, .3, .21)], 24, 18, (0, 0, .05), .1, ('gogus', 'kok'))]
    for s, sira in ((-1, .35), (1, .55)):
        out += [perde([(s*.2, 1.44, -.035), (s*.215, 1.43, .02), (s*.175, 1.45, .06)], [(s*.27, .5, -.05), (s*.315, .42, .06), (s*.245, .3, .17)], 13, 16, (s*.045, 0, .0), sira, ('gogus', 'kok')),
                perde([(s*.215, 1.25, .0), (s*.235, 1.22, .055), (s*.19, 1.25, .06)], [(s*.3, .82, .03), (s*.325, .74, .08), (s*.26, .8, .12)], 9, 9, (s*.02, 0, .02), sira+.08, (f'onkol_{"l" if s < 0 else "r"}', f'onkol_{"l" if s < 0 else "r"}'))]
    # Bacakların ardından açılıp kuma yayılan etek.
    r = np.radians(np.linspace(-122, 122, 11))
    out.append(perde(np.stack([np.sin(r)*.1, np.full(11, .93), .03+np.cos(r)*.075], 1), np.stack([np.sin(r)*(.42+.06*np.sin(r*5+1)), np.full(11, -.03), .05+np.cos(r)*(.46+.07*np.cos(r*4))], 1), 40, 18, (0, -.3, 0), .8, ('kok', 'kok')))
    out[-1]['_pay'][:, 1] *= .35
    out[-1]['_pay'][:, 3] = .5
    return birles([*out, birikinti()])


def birikinti(dilim=36, halka=6):
    """Eteğin karıştığı sığ su: ayakların çevresinde yere serili. uv.x çevre, uv.y merkezden uzaklık."""
    a, v = np.linspace(0, 2*np.pi, dilim+1), np.linspace(0, 1, halka+1)
    A, V = np.meshgrid(a, v, indexing='ij')
    r = V*(.5+.05*np.sin(A*3+1)+.035*np.sin(A*5))
    p = np.stack([np.sin(A)*r, .012+.014*(1-V), .05+np.cos(A)*r*1.08], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(dilim), np.arange(halka), indexing='ij')
    q, m = (i*(halka+1)+j).ravel(), len(p)
    tri = np.concatenate([np.c_[q, q+1, q+halka+1], np.c_[q+1, q+halka+2, q+halka+1]])
    return dict(p=p, n=np.tile([0, 1., 0], (m, 1)), uv=np.stack([A.ravel()/(2*np.pi), V.ravel()], 1), _pay=np.stack([np.full(m, .95), .25*V.ravel(), V.ravel(), np.ones(m)], 1), tri=tri, j=np.tile([AT['kok'], 0, 0, 0], (m, 1)), w=np.tile([1., 0, 0, 0], (m, 1)))


def camlar():
    """Omuzların çevresinde asılı duran kıymıklar; dönüşü gölgelendirici verir (`_pay`: sıra, 0, ışık, 1)."""
    out = []
    for i in range(12):
        s = -1 if i % 2 else 1
        r, y, z = rng.uniform(.25, .36), rng.uniform(1.42, 1.78), rng.uniform(-.08, .16)
        h, w = rng.uniform(.022, .05), rng.uniform(.01, .019)
        p = np.array([(0, h, 0), (w, h*.25, 0), (w*.6, -h*.8, 0), (-w*.8, -h*.5, 0), (-w, h*.35, 0), (0, 0, .005), (0, 0, -.005)])
        a = rng.uniform(-.6, .6)
        p[:, :2] = p[:, :2]@np.array([(np.cos(a), np.sin(a)), (-np.sin(a), np.cos(a))])
        tri = [t for k in range(5) for t in ((k, (k+1) % 5, 6), ((k+1) % 5, k, 5))]
        n = p/np.linalg.norm(p, axis=1, keepdims=True)*.4
        n[:, 2] += np.r_[np.zeros(5), 1, -1]
        out.append(dict(p=p+[s*r, y, z], n=n, _pay=np.tile([i/12, 0, 0, 1.], (7, 1)), tri=np.array(tri), j=np.tile([AT['gogus'], 0, 0, 0], (7, 1)), w=np.tile([1., 0, 0, 0], (7, 1))))
        out[-1]['_pay'][:5, 2] = 1
    return birles(out)


def su():
    out = []
    for name, tur in (('beden', 0.), ('bas', 1/3), ('kapuson', 2/3)):
        z = np.load(WORK/f'suskun_{name}.npz')
        a = dict(p=z['p'], n=z['n'], tri=z['tri'])
        if name == 'beden':
            j, w = top4(weights(z['p']))
        else:
            w = np.zeros((len(z['p']), len(BONES)))
            w[:, AT['bas']] = 1 if name == 'bas' else smooth(1.52, 1.64, z['p'][:, 1])
            w[:, AT['gogus']] = 1-w[:, AT['bas']]
            j, w = top4(w)
        a.update(j=j, w=w, _pay=np.tile([0, 0, 0, tur], (len(z['p']), 1)))
        if name == 'kapuson':
            a['_pay'][:, 1] = smooth(1.6, 1.47, z['p'][:, 1])
            ic = bicim._kapus(z['p'], .006) < 0
            a['_pay'][:, 2] = ic
            # Dış yüz önce çizilir; içi onun ardında üçgen üçgen belirmez.
            a['tri'] = a['tri'][np.argsort(ic[a['tri']].sum(1) > 1, kind='stable')]
        out.append(a)
    c = camlar()
    return birles([*out, c])


g = Glb()
parts = dict(su=su(), pelerin=pelerin(), kagit=kagitlar())
root = g.node(name='suskun')
index = {}
for i, (name, parent, _) in enumerate(BONES):
    k = AT[parent] if parent else None
    index[name] = g.node(index[parent] if parent else root, name=name, translation=(REST[i]-(REST[k] if parent else 0)).tolist())
g.skin([index[b[0]] for b in BONES], REST)
total = 0
for name, a in parts.items():
    g.node(root, name=name, mesh=g.mesh(name, a), skin=0)
    total += len(a['tri'])
    print(name, len(a['p']), len(a['tri']))
assert total < LIMIT, total
print('üçgen', total, 'bayt', g.save(DEST))
