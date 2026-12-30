"""Atlasın yerleşimi. Bütün dokular 2048 karedir; sayılar piksel."""
SIZE = 2048
# Resim parçaları: ad: (resimde x0, y0, x1, y1, atlasta sol, üst, ölçek).
CROPS = dict(kosum=(606, 252, 916, 600, 1040, 1364, 1.6), toynak_on=(988, 930, 1090, 992, 280, 768, 2.4), toynak_arka=(351, 930, 451, 992, 530, 768, 2.4), toka=(1222, 99, 1254, 131, 208, 836, 2))
EYE_AT, METAL, LEAF, SOLE = (8, 768, 128), (140, 768, 64), (208, 768, 64), (140, 836, 64)
# Uzun şeritler: sol, üst, en, boy.
STRAP, REIN, VINE, STREAK = (780, 768, 250, 30), (780, 806, 250, 26), (780, 840, 250, 22), (780, 870, 250, 100)
HAIR = (0, 1024)
STRAIGHT = (1548, 1360, 500, 688)


def crop(name, X, Y):
    x0, y0, x1, y1, left, top, k = CROPS[name]
    return left+(X-x0)*k, top+(Y-y0)*k
