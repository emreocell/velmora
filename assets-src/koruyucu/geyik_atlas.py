"""Geyik atlasının adaları (2048 karelik doku, piksel): x, y, en, boy. Başın duruşu da burada: oymacı da boyacı da okur."""
import numpy as np
SIZE = 2048
FUR = [(128 * i, 0, 128, 512) for i in range(8)]
MANE = [(1024 + 192 * i, 0, 192, 768) for i in range(4)]
ICE = [(256 * i, 512, 256, 256) for i in range(4)]
HEAD = (0, 768, 768, 768)
ANTLER = (1792, 0, 256, 1024)
HOOF, EAR, EYE = (768, 768, 256, 256), (1024, 768, 256, 256), (1280, 768, 64, 64)
SKIN = (768, 1024, 512, 512)
SEAL = (1280, 1024, 256, 512)
CRACK = (0, 1536, 512, 512)


def uv(r, pad=2): return (r[0] + pad) / SIZE, (r[1] + pad) / SIZE, (r[0] + r[2] - pad) / SIZE, (r[1] + r[3] - pad) / SIZE


HEAD_AT, HEAD_PITCH = np.array([0, 9.85, -3.75]), np.radians(7)
_c, _s = np.cos(HEAD_PITCH), np.sin(HEAD_PITCH)


def placed(p):
    p = np.asarray(p, float); return HEAD_AT + np.stack([p[..., 0], p[..., 1] * _c + p[..., 2] * _s, -p[..., 1] * _s + p[..., 2] * _c], -1)


def local(p):
    p = np.asarray(p, float) - HEAD_AT; return np.stack([p[..., 0], p[..., 1] * _c - p[..., 2] * _s, p[..., 1] * _s + p[..., 2] * _c], -1)
