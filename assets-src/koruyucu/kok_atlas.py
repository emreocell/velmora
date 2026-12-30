"""Kök Ana atlasının adaları (2048 karelik doku, piksel): x, y, en, boy."""
SIZE = 2048
BARK = [(256 * i, 0, 256, 2048) for i in range(4)]   # yarım çevre: ağ iki yana aynalar, dikiş görünmez
FACE = (1024, 0, 640, 640)
PLANK = (1664, 0, 384, 256)
VINE = [(1664 + 192 * i, 256, 192, 384) for i in range(2)]
SHEET = [(1024 + 256 * i, 640, 256, 512) for i in range(3)]
CORE = (1792, 640, 256, 512)
BOOKS, SPINES = (1024, 1152, 512, 512), (8, 4)       # sırtlar: sütun, satır
PAPER, COVER, GLOW = (1536, 1152, 128, 256), (1536, 1408, 128, 128), (1664, 1152, 128, 384)
SEAL = (1792, 1152, 256, 512)
LEAF = [(1024 + 256 * i, 1664, 256, 256) for i in range(4)]
FACE_AT, FACE_PITCH, FACE_SPAN, FACE_AXIS = (0, 11.55, -1.42), -.16, (-1.05, 1.05), .30


def uv(r, pad=2): return (r[0] + pad) / SIZE, (r[1] + pad) / SIZE, (r[0] + r[2] - pad) / SIZE, (r[1] + r[3] - pad) / SIZE
