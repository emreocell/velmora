"""Kaynak kemiklerin ileri kinematiği."""
import numpy as np


def source(path='shots/calis/kaynak.npz'):
    return np.load(path)


def matrix(q):
    x, y, z, w = np.moveaxis(np.asarray(q, float), -1, 0)
    return np.stack([1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w), 2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w), 2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)], -1).reshape(x.shape+(3, 3))


def forward(local_t, local_q, parent):
    """Yerel konum ve dönüşten dünya konumu ve dönüşü. Eksenler: (kare, kemik)."""
    R, T = matrix(local_q), np.array(local_t, float)
    done = [False]*len(parent)

    def visit(i):
        if done[i]:
            return
        k = parent[i]
        if k >= 0:
            visit(k)
            T[..., i, :] = (R[..., k, :, :]@T[..., i, :, None])[..., 0]+T[..., k, :]
            R[..., i, :, :] = R[..., k, :, :]@R[..., i, :, :]
        done[i] = True
    for i in range(len(parent)):
        visit(i)
    return T, R


def rest_world():
    return np.linalg.inv(source()['inverse'])


def clip(name):
    d = source()
    return forward(d[name+'_translation'], d[name+'_rotation'], d['parent'])
