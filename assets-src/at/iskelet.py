"""İskelet: kaynak kemiklerin yeni karşılığı, dinlenme yerleri ve ağırlık paketi.
Dinlenmede bütün kemikler dünya eksenlerine paraleldir; konumlar resim pikselidir (X ileri, Y aşağı, x yana)."""
import numpy as np
from olcu import world

_mid = [  # ad, üst, konum, kaynak kemik
    ('govde', None, (600, 360, 0), None), ('sagri', 'govde', (600, 360, 0), 'pelvis'), ('bel', 'govde', (600, 360, 0), 'spine_01'), ('sirt', 'bel', (744, 384, 0), 'spine_02'), ('gogus', 'sirt', (888, 392, 0), 'spine_03'),
    ('boyun1', 'gogus', (1064, 420, 0), 'neck_01'), ('boyun2', 'boyun1', (1101, 352, 0), 'neck_02'), ('boyun3', 'boyun2', (1126, 288, 0), 'neck_03'), ('boyun4', 'boyun3', (1150, 218, 0), 'neck_04'), ('boyun5', 'boyun4', (1184, 154, 0), 'neck_05'), ('bas', 'boyun5', (1222, 122, 0), 'head'),
    ('cene', 'bas', (1249, 154, 0), 'jaw'), ('percem', 'bas', (1278, 52, 0), None),
    ('kuyruk1', 'sagri', (452, 318, 0), 'tail_01'), ('kuyruk2', 'kuyruk1', (398, 330, 0), 'tail_03'), ('kuyruk3', 'kuyruk2', (362, 396, 0), 'tail_05'), ('kuyruk4', 'kuyruk3', (342, 486, 0), 'tail_07'), ('kuyruk5', 'kuyruk4', (328, 590, 0), None), ('kuyruk6', 'kuyruk5', (314, 704, 0), None),
    ('seat', 'sirt', (765, 304, 0), None),
]
_two = [
    ('kulak', 'bas', (1262, 82, 27), 'ear_01'), ('kapak', 'bas', (1306, 127.5, 34), 'lid_upper'), ('yele1', 'boyun4', (1100, 112, 26), None), ('yele2', 'yele1', (1030, 200, 58), None), ('yele3', 'yele2', (975, 290, 84), None),
    ('kurek', 'gogus', (985, 306, 45), 'scapula'), ('kol', 'kurek', (1104, 440, 66), 'humerus'), ('onkol', 'kol', (1010, 557, 66), 'radius'), ('incik', 'onkol', (999, 722, 61), 'metacarpus'), ('bilek', 'incik', (996, 874, 59), 'fore_pastern'), ('toynak', 'bilek', (1027, 944, 59), 'fore_hoof'),
    ('uyluk', 'sagri', (506, 412, 76), 'femur'), ('baldir', 'uyluk', (482, 572, 82), 'tibia'), ('artincik', 'baldir', (404, 708, 74), 'metatarsus'), ('artbilek', 'artincik', (378, 874, 74), 'hind_pastern'), ('arttoynak', 'artbilek', (391, 944, 76), 'hind_hoof'),
    ('rein', 'gogus', (968, 262, 26), None), ('stirrup', 'sirt', (822, 610, 130), None),
]
BONES, SOURCE = [], {}
_paired = {b[0] for b in _two}
for n, p, x, s in _mid:
    BONES.append((n, p, x))
    SOURCE[n] = s
for side, s in (('.R', 1), ('.L', -1)):
    for n, p, x, src in _two:
        BONES.append((n+side, p+side if p in _paired else p, (x[0], x[1], x[2]*s)))
        SOURCE[n+side] = src and src+side
NAMES = [b[0] for b in BONES]
IX = {n: i for i, n in enumerate(NAMES)}
PARENT = [-1 if p is None else IX[p] for _, p, _ in BONES]
PIX = np.array([x for _, _, x in BONES], float)
REST = world(PIX[:, 0], PIX[:, 1], PIX[:, 2])
FORE_CHAIN = ('kurek', 'kol', 'onkol', 'incik', 'bilek', 'toynak')
HIND_CHAIN = ('uyluk', 'baldir', 'artincik', 'artbilek', 'arttoynak')
NECK = ('gogus', 'boyun1', 'boyun2', 'boyun3', 'boyun4', 'boyun5', 'bas')
# Yardımcı ve ince yüz kemikleri yakın büyük kemiğe eklenir: ad -> [(yeni kemik, pay)].
MERGE = {'pelvis': 'sagri', 'belly': 'sirt', 'girth': 'gogus', 'pectoral': 'gogus', 'larynx': 'boyun5', 'ear_02': 'kulak', 'ear_03': 'kulak', 'chin': 'cene',
         'lip_lower': 'cene', 'lip_corner': 'bas', 'tongue': 'cene', 'eye': 'bas', 'lid_lower': 'bas', 'brow_inner': 'bas', 'cheek': 'bas', 'muzzle': 'bas', 'nostril': 'bas', 'lip_upper': 'bas',
         'shoulder_helper': 'kol', 'elbow_helper': ('kol', 'onkol'), 'tail_02': 'kuyruk1', 'tail_04': 'kuyruk2', 'tail_06': 'kuyruk3', 'tail_hair': 'kuyruk4'}

smooth = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((np.asarray(x, float)-a)/(b-a), 0, 1))


def joint(name):
    return PIX[IX[name if name in IX else name+'.R']]


def merged(name):
    """Kaynak kemik adı (yanlı) -> yeni yansız kemikler."""
    base = name[:-2] if name.endswith(('.L', '.R', '.C')) else name
    for new, src in SOURCE.items():
        if src and base == src.removesuffix('.L').removesuffix('.R'):
            return (new.removesuffix('.L').removesuffix('.R'),)
    hit = next(v for k, v in MERGE.items() if base.startswith(k))
    return hit if isinstance(hit, tuple) else (hit,)


def pack(W, n, side=1):
    """En çok dört etki, toplam 255."""
    d = np.zeros((n, len(NAMES)))
    for k, w in W.items():
        d[:, IX[k] if k in IX else IX[k+('.R' if side > 0 else '.L')]] += w
    j = np.argsort(-d, axis=1, kind='stable')[:, :4]
    w = np.take_along_axis(d, j, 1)
    w /= w.sum(1, keepdims=True)
    q = np.floor(w*255+1e-6).astype(int)
    q[:, 0] += 255-q.sum(1)
    j[q == 0] = 0
    return j, q
