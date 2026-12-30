"""Hızlı önizleme (tarayıcısız): parçaları verilen açılardan boyar."""
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from ag import merge, unit
from tarama import derin, yay

RENK = dict(bas=(150, 185, 232), kulak=(140, 170, 230), boyun=(150, 185, 232), el=(150, 185, 232), onkol=(150, 185, 232), sac=(118, 150, 178), deri=(70, 90, 112), gomlek=(185, 200, 212), yen=(185, 200, 212), pantolon=(52, 72, 98), cizme=(45, 62, 92), pelerin=(70, 84, 78), omuz=(72, 88, 82), baslik=(72, 88, 82), yelek=(52, 50, 62), kemer=(48, 66, 104), metal=(80, 140, 180))


def ciz(ms, aci, y0, y1, boy, x0=0., doku=None, isik=(.45, .75, .55), en=None):
    P, N, UV, ao, T = merge(ms); a = np.radians(aci); R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]); Q = P @ R.T; n = N @ R.T; k = boy / (y1 - y0); en = en or int(boy * .8)
    X = np.stack([en / 2 - (Q[:, 0] - x0) * k, (y1 - Q[:, 1]) * k], 1); kim, A, D = derin(X, T, Q[:, 2], en, boy); nn = unit(yay(kim, A, T, n) + 1e-9); nn *= np.where(nn[..., 2:3] > .15, -1, 1); L = unit(np.array([isik[0], isik[1], -isik[2]])); g = np.clip(nn @ L, 0, 1); g = .52 + .55 * g
    C = np.concatenate([np.tile(RENK.get(m.part, (120, 120, 120)), (len(m.P), 1)) * getattr(m, 'golge', 1.) for m in ms]).astype(float); r = yay(kim, A, T, C)
    if doku is not None:
        uv = yay(kim, A, T, UV); r = cv2.remap(doku, (uv[..., 0] * doku.shape[1] - .5).astype(np.float32), (uv[..., 1] * doku.shape[0] - .5).astype(np.float32), cv2.INTER_LINEAR).astype(float)
    kenar = np.where(np.isfinite(D), D, 9); e = cv2.dilate(kenar, np.ones((3, 3))) - kenar > .012; o = r * g[..., None] * yay(kim, A, T, ao)[..., None]; o[e] *= .45; o[kim < 0] = (206, 204, 204); return np.clip(o, 0, 255).astype(np.uint8)


def pano(ms, yol, y0, y1, boy=800, acilar=(0, -40, -90, 180), x0=0., en=None, **k): 
    with ThreadPoolExecutor(4) as h: cv2.imwrite(yol, np.hstack(list(h.map(lambda a: ciz(ms, a, y0, y1, boy, x0, en=en, **k), acilar))))
