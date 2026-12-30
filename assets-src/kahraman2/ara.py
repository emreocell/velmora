"""Ara işler: Blender çağrısı ve sonuçların saklanması; atlas yerleşimi."""
import hashlib, os, subprocess, tempfile
import numpy as np

BURA = os.path.dirname(os.path.abspath(__file__)); KOK = os.path.normpath(os.path.join(BURA, '..', '..')); ARA = os.path.join(tempfile.gettempdir(), 'kahraman2-ara'); os.makedirs(ARA, exist_ok=True)
BLENDER = os.environ.get('BLENDER', 'blender')


def blender(is_, **girdi):
    """Aynı girdi ikinci kez hesaplanmaz."""
    h = hashlib.md5(is_.encode())
    for k in sorted(girdi): h.update(np.round(np.asarray(girdi[k], float), 5).tobytes())
    g, c = (os.path.join(ARA, f'{is_}-{h.hexdigest()[:12]}{s}.npz') for s in ('-g', '')); 
    if not os.path.exists(c):
        np.savez(g, **girdi); r = subprocess.run([BLENDER, '-b', '--factory-startup', '--python-exit-code', '1', '--python', os.path.join(BURA, 'blender_is.py'), '--', is_, g, c], capture_output=True, text=True, errors='replace'); os.remove(g)
        if r.returncode: raise RuntimeError(r.stdout[-1500:] + r.stderr[-1500:])
    return np.load(c)


def seyrelt(P, T, n): d = blender('seyrelt', P=P, T=T, hedef=n); return d['P'], d['T']


def karart(ms, engel=()):
    """Köşe karartması. engel: gölge düşüren ama boyanmayan parçalar."""
    from ag import merge
    P, N, _, _, T = merge([*ms, *engel]); n = sum(len(m.P) for m in ms); q = np.round(np.concatenate([P[:n] * 2000, N[:n] * 4], 1)).astype(np.int64); _, ilk, ters = np.unique(q, axis=0, return_index=True, return_inverse=True)
    ao = blender('karart', P=P, N=N, T=T, nokta=P[ilk], dik=N[ilk])['ao'][ters.ravel()]; o = 0
    for m in ms:
        m.ao = ao[o:o + len(m.P)]; o += len(m.P); e = np.concatenate([m.T[:, [0, 1]], m.T[:, [1, 2]], m.T[:, [2, 0]]]); say = np.bincount(e.ravel(), minlength=len(m.P)) + 1e-9
        for tur in range(3):        # başka parçanın içinde kalan köşe kapkara çıkar: komşularının ortalamasına çekilir
            ort = (np.bincount(e[:, 0], m.ao[e[:, 1]], len(m.P)) + np.bincount(e[:, 1], m.ao[e[:, 0]], len(m.P))) / say; m.ao = np.where(m.ao < .3, np.maximum(m.ao, ort), .6 * m.ao + .4 * ort)
        m.ao = np.maximum(m.ao, getattr(m, 'isik', .55 if hasattr(m, 'rc') else 0))


def yerlestir(boylar, pay, W=2048, H=2048):
    """Dikdörtgenleri (en, boy) [m] rafsız gök çizgisi yöntemiyle dizer; hepsine sığan en büyük ölçeği arar. Döner: (x, y, en, boy, dönük) piksel."""
    def dene(k):
        px = [(int(np.ceil(w * k)) + 2 * pay, int(np.ceil(h * k)) + 2 * pay) for w, h in boylar]; gok = [(0, 0, W)]; out = [None] * len(px)
        for i in sorted(range(len(px)), key=lambda i: -max(px[i])):
            iyi = None
            for d in (0, 1):
                w, h = px[i][::-1] if d else px[i]
                for j, (x, y, _) in enumerate(gok):
                    if x + w > W: continue
                    t, kalan = 0, w
                    for _, yy, ww in gok[j:]:
                        t = max(t, yy); kalan -= ww
                        if kalan <= 0: break
                    if t + h <= H and (iyi is None or (t + h, x) < iyi[0]): iyi = ((t + h, x), x, t, w, h, d)
            if iyi is None: return None
            _, x, y, w, h, d = iyi; out[i] = (x + pay, y + pay, w - 2 * pay, h - 2 * pay, d); yeni = []
            for a, b, c in gok:
                if a < x: yeni.append((a, b, min(c, x - a)))
                if a + c > x + w: q = max(a, x + w); yeni.append((q, b, a + c - q))
            yeni.append((x, y + h, w)); yeni.sort(); gok = yeni
        return out
    a, b = 50., 6000.
    for _ in range(18):
        m = (a * b) ** .5; a, b = (m, b) if dene(m) else (a, m)
    return dene(a), a
