"""Suskun'un yontusu, metre: işaretli uzaklık alanları. y yukarı, yüz -z'ye bakar, ayaklar y=0'dadır. Boy 1.85."""
import numpy as np

BOY, VOXEL = 1.85, .0045
KALP = np.array([.012, 1.372, -.052])
GOZ = np.array([.03, 1.728, -.083])
#          y     yarı en  ön    arka   ortanın z'si
GOVDE = np.array([(.90, .098, .062, .074, .012), (.97, .112, .066, .082, .010), (1.04, .106, .064, .070, .006), (1.13, .084, .056, .056, .004), (1.21, .074, .054, .050, .006), (1.29, .090, .066, .062, .006), (1.37, .113, .077, .072, .008), (1.44, .122, .068, .072, .014), (1.49, .108, .05, .06, .02), (1.53, .072, .044, .052, .024)])


def yumusak(a, b, k):
    h = np.maximum(k-np.abs(a-b), 0)/k
    return np.minimum(a, b)-h*h*k*.25


def oy(a, b, k):
    """a'dan b'yi yumuşak keser."""
    return -yumusak(-a, b, k)


def koni(p, a, b, ra, rb, basik=(1, 1, 1)):
    """Uçları yuvarlak, incelen çubuk."""
    s = np.array(basik, float)
    a, b, q = np.asarray(a, float)/s, np.asarray(b, float)/s, p/s
    d = b-a
    t = np.clip((q-a)@d/(d@d), 0, 1)
    return (np.linalg.norm(q-a-t[:, None]*d, axis=1)-(ra+(rb-ra)*t))*s.min()


def yumru(p, c, r):
    r = np.asarray(r, float)
    q = (p-c)/r
    k = np.linalg.norm(q, axis=1)
    return k*(k-1)/np.maximum(np.linalg.norm(q/r, axis=1), 1e-6)


def govde(p):
    """Göğüs, bel, kalça: yükseklik boyunca değişen yumurta kesit."""
    y = p[:, 1]
    en, on, arka, z = (np.interp(y, GOVDE[:, 0], GOVDE[:, i]) for i in range(1, 5))
    dz = p[:, 2]-z
    r = np.where(dz < 0, on, arka)
    k = np.sqrt((p[:, 0]/en)**2+(dz/r)**2)
    d = (k-1)*np.minimum(en, r)
    return np.maximum(d, np.maximum(.88-y, y-1.545)*.8)


KOL = {s: [(.158*s, 1.462, .016), (.198*s, 1.205, .034), (.262*s, .985, -.02)] for s in (-1, 1)}
BACAK = {-1: [(-.066, .93, .008), (-.071, .52, -.012), (-.086, .085, .03)], 1: [(.066, .93, .008), (.06, .53, -.04), (.05, .085, -.022)]}


def kol(p, s):
    o, d, b = KOL[s]
    a = yumusak(koni(p, o, d, .037, .0255), koni(p, d, b, .0265, .0175), .02)
    a = yumusak(a, yumru(p, (.163*s, 1.462, .014), (.045, .046, .047)), .03)
    m = np.array(o)*.55+np.array(d)*.45
    a = yumusak(a, yumru(p, m+[0, 0, -.012], (.029, .075, .031)), .03)
    a = yumusak(a, yumru(p, np.array(d)*.72+np.array(b)*.28+[.006*s, 0, -.004], (.028, .07, .028)), .03)
    return a


def el(p, s):
    b = np.array(KOL[s][2])
    ileri, yan, ic = np.array([.12*s, -.98, -.16]), np.array([.35*s, .18, -.92]), np.array([-.93*s, -.08, -.36])
    q = lambda u, v, w: b+ileri*u+yan*v+ic*w
    a = koni(p, b, q(.045, 0, 0), .0195, .021)
    a = yumusak(a, koni(p, q(.04, .017, .002), q(.085, .021, .004), .0165, .0125), .02)
    a = yumusak(a, koni(p, q(.04, -.017, .002), q(.08, -.022, .004), .0155, .0115), .02)
    # Parmaklar gevşek, uçları içe kıvrık.
    for v, uz, kiv in ((.027, .074, .3), (.0095, .083, .38), (-.0085, .076, .5), (-.026, .06, .62)):
        k0, k1 = q(.082, v, .003), q(.082+uz*.5, v*1.35, .003+uz*.5*kiv*.35)
        k2, k3 = q(.082+uz*.82, v*1.5, .003+uz*kiv*.62), q(.082+uz*1.08, v*1.5, .003+uz*kiv*1.1)
        f = np.minimum(np.minimum(koni(p, k0, k1, .0098, .0085), koni(p, k1, k2, .0085, .0073)), koni(p, k2, k3, .0073, .0045))
        a = yumusak(a, f, .008)
    b0, b1, b2 = q(.022, .022, .006), q(.058, .046, .02), q(.092, .05, .034)
    return yumusak(a, np.minimum(koni(p, b0, b1, .0125, .0095), koni(p, b1, b2, .0095, .0055)), .014)


def bacak(p, s):
    o, d, b = (np.array(k) for k in BACAK[s])
    a = yumusak(koni(p, o, d, .058, .0355), koni(p, d, b, .034, .0195), .03)
    a = yumusak(a, yumru(p, d+[0, -.115, .022], (.036, .11, .037)), .04)
    a = yumusak(a, yumru(p, d+[0, .008, -.02], (.03, .036, .024)), .02)
    a = yumusak(a, yumru(p, o*.62+d*.38+[.012*s, 0, -.016], (.046, .16, .049)), .05)
    t = b+[0, -.052, .012]
    u = t+np.array([.022*s, -.012, -.155])
    f = yumusak(yumru(p, t+[0, .002, .012], (.027, .03, .034)), koni(p, b+[0, -.02, -.004], u, .025, .0175, (1.35, .8, 1)), .03)
    for i in range(5):
        x = (i-1.7)*.0155*-s
        c = u+[x+.004*s, -.001, .006*abs(i-1)-.004]
        f = yumusak(f, koni(p, c+[0, .003, .02], c+[0, -.004, -.022+.003*i], .0112-.0009*i, .0095-.0008*i), .006)
    return yumusak(a, f, .025)


def beden(p):
    a = govde(p)
    a = yumusak(a, koni(p, (0, 1.5, .026), (0, 1.64, .0), .04, .036), .05)
    for s in (-1, 1):
        a = yumusak(a, yumru(p, (.05*s, 1.41, -.044), (.056, .05, .03)), .035)
        a = yumusak(a, yumru(p, (.055*s, .965, .058), (.056, .062, .044)), .05)
        a = yumusak(a, koni(p, (.02*s, 1.506, -.03), (.13*s, 1.498, -.004), .0105, .0105), .022)
        a = yumusak(a, kol(p, s), .035)
        a = yumusak(a, el(p, s), .012)
        a = yumusak(a, bacak(p, s), .028)
    return a


def omuz(p):
    """Kâğıdın üstünde gerildiği sade gövde: kol altı ve bacak arası dolu."""
    a = govde(p)
    for s in (-1, 1):
        o, d, _ = KOL[s]
        a = yumusak(a, koni(p, o, np.array(o)*.35+np.array(d)*.65, .047, .038), .07)
        a = yumusak(a, koni(p, BACAK[s][0], BACAK[s][1], .08, .06), .12)
    return a


def bas(p):
    """Ağızsız, çenesi sivri, pürüzsüz yüz."""
    a = yumru(p, (0, 1.742, -.006), (.071, .088, .086))
    a = yumusak(a, koni(p, (0, 1.72, -.03), (0, 1.652, -.058), .05, .0165), .05)
    return yumusak(a, yumru(p, (0, 1.705, -.07), (.014, .04, .02)), .03)


def _kapus(p, pay):
    a = yumru(p, (0, 1.735, .006), (.104-pay, .113-pay, .118-pay))
    a = yumusak(a, yumru(p, (0, 1.782, -.052), (.066-pay, .058-pay, .07-pay)), .05)
    a = yumusak(a, koni(p, (0, 1.72, .022), (0, 1.55, .03), .1-pay, .118-pay), .06)
    aci = np.arctan2(p[:, 0], -p[:, 2])
    alt = np.clip((1.68-p[:, 1])/.16, 0, 1)
    a = yumusak(a, yumru(p, (0, 1.515, .01), (.186-pay, .05-pay*.8, .118-pay)), .045)
    # Kıvrımlar omza indikçe derinleşir.
    return a-alt*(.0075*np.sin(aci*7+p[:, 1]*18)+.004*np.sin(aci*13-p[:, 1]*31+1))


def kapuson(p):
    a = oy(_kapus(p, 0), _kapus(p, .0125), .006)
    yuz = yumru(p, (0, 1.705, -.125), (.0655, .118, .12))
    yuz = yumusak(yuz, koni(p, (0, 1.77, -.12), (0, 1.812, -.115), .036, .014), .03)
    yuz = yumusak(yuz, koni(p, (0, 1.63, -.14), (0, 1.555, -.15), .05, .012), .05)
    a = oy(a, yuz, .008)
    kesik = p[:, 1]-(1.478+.02*np.abs(p[:, 0])/.1+.016*np.sin(np.arctan2(p[:, 0], -p[:, 2])*5+.6)+.03*np.clip(p[:, 2]/.1, 0, 1)-.02*np.clip(-p[:, 2]/.1, 0, 1))
    return np.maximum(a, -kesik*.9)
