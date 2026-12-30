"""Kemikler. Dinlenme duruşunda bütün kemiklerin yönü dünya eksenleriyle aynıdır; yalnız konum taşırlar."""
import numpy as np
from ag import fx, yy

_r = {  # ad: (üst, konum)
    'hips': (None, (0, .90, 0)), 'spine': ('hips', (0, 1.01, 0)), 'chest': ('spine', (0, 1.13, .006)),
    'neck': ('chest', (0, 1.335, .020)), 'head': ('neck', (0, 1.408, .012)),
    'hair_t': ('head', (-.010, 1.585, -.035)), 'hair_b': ('head', (0, 1.51, .075)),
    'hair_r': ('head', (.07, 1.53, 0)), 'hair_l': ('head', (-.07, 1.53, 0)),
    'bag': ('hips', (.118, 1.0, .075)),
    'clav_r': ('chest', (.03, 1.295, .012)), 'arm_r': ('clav_r', (fx(236), yy(188), .022)), 'fore_r': ('arm_r', (fx(190), yy(283), .030)),
    'wrist_r': ('fore_r', (fx(150), yy(362), .016)), 'fing_r': ('wrist_r', (fx(120), yy(409), .020)), 'fing2_r': ('fing_r', (fx(110), yy(427), .021)),
    'thumb_r': ('wrist_r', (fx(142), yy(378), -.008)),
    'leg_r': ('hips', (.072, .835, -.004)), 'shin_r': ('leg_r', (.118, .475, -.006)), 'foot_r': ('shin_r', (.138, .100, .014)),
    'toe_r': ('foot_r', (.170, .034, -.098)),
}
BONES, PARENT, REST = [], [], []
for _n, (_p, _x) in _r.items():
    for _s in ((1, -1) if _n.endswith('_r') and _n != 'hair_r' else (1,)):
        _name = _n if _s == 1 else _n[:-2] + '_l'
        _par = None if _p is None else (_p if _s == 1 or not _p.endswith('_r') else _p[:-2] + '_l')
        BONES.append(_name); PARENT.append(-1 if _par is None else BONES.index(_par)); REST.append([_x[0] * _s, _x[1], _x[2]])
REST = np.array(REST, float)
IX = {b: i for i, b in enumerate(BONES)}
def J(b): return REST[IX[b]]

# Avuç içi tutma noktaları: konum, sap ekseni (parmaklara dik), avuç normali. Sağ el için.
FING_DIR = np.array([fx(110) - fx(150), yy(427) - yy(362), .004]); FING_DIR /= np.linalg.norm(FING_DIR)
PALM_N = np.array([-1.0, 0, 0]); PALM_N -= FING_DIR * (PALM_N @ FING_DIR); PALM_N /= np.linalg.norm(PALM_N)
WIDE = np.cross(PALM_N, FING_DIR)  # başparmaktan serçe parmağa: +z
GRIP = J('wrist_r') + FING_DIR * .092 + PALM_N * .030
