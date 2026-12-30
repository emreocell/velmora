"""Eklem ölçümü: python olcum.py [görüntü yolu]. Eklemi 0-150° büker, çevresindeki kesik borunun hacmini dinlenmeye oranlar ve her duruşu çizer."""
import sys
sys.dont_write_bytecode = True
from dikis import *
import bas, onizle
from ag import Mesh
from ara import seyrelt
from cirak import AYAK_X, pantolon
from gezgin import KONC_YATIK, kollar

ONE_ = -ONE; KOPRUCUK = (-.55, .95, .42)      # joints.ts ile aynı: kolun yönü (başta, sonda), kalkış


def don(eksen, a):
    x, y, z = unit(np.asarray(eksen, float)); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def buk(m, eklem, eksen, a):
    """Tek eklemi a kadar döndürüp parçayı kemiklere göre taşır; yardımcı kemikler payları kadar döner."""
    kok = J(eklem + '_r'); G = np.eye(3); yer = kok
    if eklem == 'arm': yon = don(eksen, a) @ unit(J('fore_r') - kok); c = smooth(KOPRUCUK[0], KOPRUCUK[1], yon[1]) * KOPRUCUK[2]; G = don(ONE, c); yer = J('clav_r') + G @ (kok - J('clav_r')); a = a - c
    sira = ['clav_r', 'arm_a_r', 'arm_b_r', 'arm_r', 'fore_a_r', 'fore_b_r', 'fore_r', 'wrist_a_r', 'wrist_r'] if eklem in ('arm', 'fore', 'wrist') else ['leg_a_r', 'leg_b_r', 'leg_r', 'shin_a_r', 'shin_b_r', 'shin_r', 'foot_a_r', 'foot_r']
    pay = {f'{eklem}_a_r': 1 / 2 if eklem == 'wrist' else 1 / 3, f'{eklem}_b_r': 2 / 3}; P = np.zeros_like(m.P); top = np.zeros(len(P))
    for b, w in m.W.items():
        if b in sira and sira.index(b) >= sira.index(f'{eklem}_a_r'): Q = (m.P - kok) @ (G @ don(eksen, a * pay.get(b, 1))).T + yer
        elif b == 'clav_r': Q = (m.P - J('clav_r')) @ G.T + J('clav_r')
        elif b.startswith(('isaret', 'orta', 'yuzuk', 'serce', 'bas2', 'thumb')): Q = (m.P - kok) @ don(eksen, a).T + yer
        else: Q = m.P
        P += w[:, None] * Q; top += w
    k = Mesh(P / top[:, None], m.T, m.UV, m.part); k.ada, k.olcu = m.ada, m.olcu; return k


def hacim(P, T):
    """Açık ağızları kendi ortalarına kapatılan borunun hacmi."""
    k = np.sort(T[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1); y = T[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2); _, ters, n = np.unique(k, axis=0, return_inverse=True, return_counts=True); sinir = y[n[ters.ravel()] == 1]; et = np.arange(len(P))
    for _ in range(60): et[sinir[:, 0]] = et[sinir[:, 1]] = np.minimum(et[sinir[:, 0]], et[sinir[:, 1]])
    det = lambda a, b, c: (np.cross(a, b) * c).sum() / 6; v = det(P[T[:, 0]], P[T[:, 1]], P[T[:, 2]])
    for e in np.unique(et[sinir[:, 0]]): s = sinir[et[sinir[:, 0]] == e]; o = P[np.unique(s)].mean(0); v += det(P[s[:, 1]], P[s[:, 0]], np.broadcast_to(o, (len(s), 3)))
    return abs(v)


def bolge(m, eklem, L):
    """Eklemin iki yanında L kadar kalan üçgenler, dikişleri kaynatılmış."""
    d = np.linalg.norm(m.P - J(eklem + '_r'), axis=1) < L; _, ilk, ters = np.unique(np.round(m.P, 6), axis=0, return_index=True, return_inverse=True); T = ters.ravel()[m.T]; T = T[d[ilk][T].all(1)]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]; return ilk, T


if __name__ == '__main__':
    kol = kollar(False)[0]; paca = pantolon(.93, (.318, .040, AYAK_X - KONC_YATIK)); el = bas.el(seyrelt); onkol = bas.on_kol(); a, f, w = J('arm_r'), J('fore_r'), J('wrist_r')
    isler = (('dirsek', 'fore', [kol], np.cross(f - a, ONE_), .115), ('diz', 'shin', [paca], np.cross(-BOY, ONE), .125), ('omuz', 'arm', [kol], ONE, .100), ('kalça', 'leg', [paca], np.cross(-BOY, ONE_), .125), ('bilek', 'wrist', [onkol, el], np.cross(w - f, bas.PALM_N if hasattr(bas, 'PALM_N') else ONE_), .070))
    aci = (0, 30, 60, 90, 120, 150); satirlar = []; print('eklem   ' + ''.join(f'{x:>7}°' for x in aci))
    for ad, b, ms, eksen, L in isler:
        ilk, T = bolge(ms[0], b, L); r = []; kare = []
        for x in aci:
            if ad == 'bilek' and x > 90: kare.append(np.full_like(kare[0], 204)); continue
            q = [buk(m, b, eksen, np.radians(x)) for m in ms]; r.append(hacim(q[0].P[ilk], T)); y = J(b + '_r')[1]; yon = {'fore': 60, 'arm': 0, 'wrist': 60}.get(b, -90); kare.append(onizle.ciz(q, yon, y - .34, y + .34, 330, x0=float(J(b + '_r') @ [np.cos(np.radians(yon)), 0, np.sin(np.radians(yon))]), en=330))
        print(f'{ad:8}' + ''.join(f'{v / r[0] * 100:>7.0f}%' for v in r)); satirlar.append(np.hstack(kare))
    if len(sys.argv) > 1: onizle.cv2.imwrite(sys.argv[1], np.vstack(satirlar))
