"""Üretim: python uret.py [bas] [cirak] [gezgin] [gokcizer] [pelerinli] [--hizli]   (Blender'ı kendisi çağırır; sonuç public/models/kahraman2)."""
import importlib, os, subprocess, sys, time
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kemik
import numpy as np
from ag import Glb, merge
import ara, ortak, tuval

CIKTI = os.path.join(ara.KOK, 'public', 'models', 'kahraman2'); HIZLI = '--hizli' in sys.argv; IZGARA = 2. ** 14      # konumlar bu ızgaraya yuvarlanır: sıkışır, 0,06 mm oynar
V = 34962


def quat(R):
    w = np.sqrt(max(1e-9, 1 + np.trace(R))) / 2; return np.array([(R[2, 1] - R[1, 2]) / (4 * w), (R[0, 2] - R[2, 0]) / (4 * w), (R[1, 0] - R[0, 1]) / (4 * w), w])


def parca(g, ms, ad, W=True):
    P, N, UV, ao, T = merge(ms); C = np.concatenate([np.c_[np.tile(np.broadcast_to(getattr(m, 'golge', 1.), len(m.P))[:, None], (1, 3)), m.ao] for m in ms]); j = [kemik.pack(m.W, len(m.P)) for m in ms] if W else None
    return g.prim(np.round(P * IZGARA) / IZGARA, N, UV, T, MAT[id(g)], C, *([np.concatenate([a for a, _ in j]), np.concatenate([b for _, b in j])] if W else []))


MAT = {}
def yeni(): g = Glb(); MAT[id(g)] = g.material('boya'); return g


def yaz(g, ad):
    yol = os.path.join(CIKTI, ad + '.glb'); g.save(yol); ham = os.path.getsize(yol); r = subprocess.run(['node', os.path.join(ara.BURA, 'sikistir.mjs'), yol], capture_output=True, text=True, encoding='utf8')
    if r.returncode: raise RuntimeError(r.stderr)
    print(ad, 'ham', ham, 'sıkışık', os.path.getsize(yol))


def iskelet(g, kok):
    ilk = len(g.g['nodes'])
    for b, p, r in zip(kemik.BONES, kemik.PARENT, kemik.REST): g.node(kok if p < 0 else ilk + p, name=b, translation=(r - (kemik.REST[p] if p >= 0 else 0)).round(6).tolist())
    ters = np.tile(np.eye(4), (len(kemik.BONES), 1, 1)); ters[:, 3, :3] = -kemik.REST; g.g['skins'] = [dict(joints=[ilk + i for i in range(len(ters))], skeleton=ilk, inverseBindMatrices=g.acc(ters.reshape(-1, 16).astype('<f4'), g.F, 'MAT4'))]
    for s, n in ((1, 'r'), (-1, 'l')):      # tutma noktası: y sap boyunca (baş parmak yönü), -z parmak uçlarına
        m = np.array([s, 1, 1.]); y, z = -kemik.WIDE * m, -kemik.FING_DIR * m; g.node(ilk + kemik.IX['wrist_' + n], name='hand_' + n, translation=((kemik.GRIP - kemik.J('wrist_r')) * m).round(5).tolist(), rotation=quat(np.stack([np.cross(y, z), y, z], 1)).round(6).tolist())


def bas():
    ten, sac = ortak.yap(); ara.karart(ten); ara.karart(sac, ten)
    for m in sac: m.ao = .58 + .42 * m.ao
    # Mevcut atlasın adaları sabit kalır. --ag yalnız geometriyi yeniler.
    atlas = {'bas': (.51313344, .33740439), 'kulak': (.10730022, .11381336), 'deri': (.61838668, .23471264)}
    for m in ten + sac:
        if m.part in atlas: m.olcu = atlas[m.part]
    b = tuval.Boya(ten + sac, 1024, {'bas': 1.5, 'deri': .3})
    if '--ag' not in sys.argv:
        ortak.boya(b)
        b.bitir(os.path.join(CIKTI, 'bas'))
    g = yeni(); k = g.node(name='kahraman'); iskelet(g, k)
    for ad, ms in (('ten', ten), ('sac', sac)): g.node(k, name=ad, mesh=g.mesh([parca(g, ms, ad)], ad), skin=0)
    print('üçgen', {ad: sum(len(m.T) for m in ms) for ad, ms in (('ten', ten), ('sac', sac))}); yaz(g, 'bas')


def kiyafet(ad):
    K = importlib.import_module(ad); t = time.time(); ten, sac = ortak.yap(); sert, kumas = K.yap(); hep = sert + [m for k in kumas for m in k.ms]; ara.karart(hep, ten + sac); print(f'{ad}: ağ {time.time() - t:.0f} sn')
    b = tuval.Boya(hep, 1024 if HIZLI else 2048, getattr(K, 'YOGUN', {})); K.boya(b, hep + ten + sac); b.bitir(os.path.join(CIKTI, ad)); print(f'boya {time.time() - t:.0f} sn, {b.ppm:.0f} piksel/m')
    g = yeni(); k = g.node(name=ad); g.node(k, name='govde', mesh=g.mesh([parca(g, sert, 'govde')], 'govde'))
    for q in kumas:
        p = parca(g, q.ms, q.ad, False); p['attributes']['_RC'] = g.acc(np.round(np.concatenate([m.rc for m in q.ms]) * 4096 * [1, 1, 16]).astype('<f4') / np.array([4096, 4096, 65536], '<f4'), g.F, 'VEC3', target=V); p['attributes']['_EGIM'] = g.acc((np.round(np.concatenate([m.egim for m in q.ms]) * 65536) / 65536).astype('<f4'), g.F, 'VEC3', target=V)
        d = g.node(k, name='kumas_' + q.ad, mesh=g.mesh([p], q.ad), extras=dict(tur=q.tur, rows=q.ag.shape[0], cols=q.ag.shape[1], sabit=q.sabit, yon=q.yon)); P = q.ag.reshape(-1, 3); j, w = kemik.pack(q.W, len(P))
        at = dict(POSITION=g.acc(P.astype('<f4'), g.F, 'VEC3', target=V, mm=True), JOINTS_0=g.acc(j.astype(np.uint8), g.U8, 'VEC4', target=V), WEIGHTS_0=g.acc(w.astype(np.uint8), g.U8, 'VEC4', True, V)); g.node(d, name='ag_' + q.ad, mesh=g.mesh([dict(attributes=at, mode=0, material=MAT[id(g)])], 'ag_' + q.ad))
    print('üçgen', sum(len(m.T) for m in hep)); yaz(g, ad)


os.makedirs(CIKTI, exist_ok=True)
for is_ in [a for a in sys.argv[1:] if not a.startswith('--')]: bas() if is_ == 'bas' else kiyafet(is_)
