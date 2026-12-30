"""Ejderha atlasının adaları (2048 karelik doku, piksel): x, y, en, boy."""
SIZE = 2048
ZAR = (0, 0, 2048, 960)
PLATES = [(256 * i, 960 + 256 * j, 256, 256) for j in (0, 1) for i in range(4)]
SCUTES = [(1024, 960, 256, 256), (1280, 960, 256, 256)]
CLAW, SPIKE = (1536, 960, 128, 256), (1664, 960, 128, 256)
HORN = (1792, 960, 256, 1024)
HEAD = (1024, 1216, 768, 768)
CORE = (0, 1472, 512, 512)
BONE = (512, 1472, 256, 512)
SEAL = (768, 1472, 256, 512)
EYE = (0, 1984, 64, 64)
WEBS = 5


def uv(r, pad=2): return (r[0] + pad) / SIZE, (r[1] + pad) / SIZE, (r[0] + r[2] - pad) / SIZE, (r[1] + r[3] - pad) / SIZE
