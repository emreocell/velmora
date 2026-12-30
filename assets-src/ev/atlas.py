"""Atlas düzeni: üstte hedef resmin kendisi, altta görünmeyen yüzlerin malzemeleri. Ölçüler atlas pikseli."""
SIZE = 2048
CROP = (150, 4)
SCALE = 1.6
# ad: x, y, en, boy, metre başına piksel
SWATCH = {
    'wood': (0, 1376, 1024, 332, 200), 'plaster': (1032, 1376, 500, 332, 130), 'straw': (1540, 1376, 508, 190, 190),
    'mortar': (0, 1716, 500, 332, 130), 'moss': (508, 1716, 332, 332, 200), 'stone': (848, 1716, 680, 332, 140),
    'under': (1536, 1716, 300, 332, 130), 'dark': (1844, 1716, 204, 164, 200), 'glass': (1844, 1884, 204, 164, 160),
}

STRAW_TIP = 332                            # saz alanının uçlarla birlikte boyu; `straw` yalnız dolu üst yarıyı verir


def target_uv(u, v):
    return ((u - CROP[0]) * SCALE / SIZE, (v - CROP[1]) * SCALE / SIZE)
