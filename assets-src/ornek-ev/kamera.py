"""Hedef resmin kamerası: köşe çizgilerinden kaçış noktaları, sonra piksel <-> dünya. Dünya: x sağa, y geriye, z yukarı (m)."""
import math
import numpy as np

W, H = 1536, 864
DISTANCE = 20.0
GROUND_ROW = 810

# Hedefte elle okunan kenarlar: ön yüze koşut (x) ve derine giden (y) çizgiler.
FRONT = [((235, 437), (572, 429)), ((235, 470), (575, 462)), ((417, 543), (523, 538)), ((320, 228), (490, 208)), ((935, 50), (1020, 38)),
         ((945, 21), (1020, 7)), ((562, 779), (732, 782)), ((530, 836), (710, 850)), ((300, 785), (975, 832)), ((803, 340), (885, 338))]
SIDE = [((395, 30), (690, 142)), ((1020, 7), (1070, 27)), ((1020, 38), (1077, 55)), ((1020, 60), (1075, 72)), ((1140, 792), (1272, 745)),
        ((580, 430), (663, 451)), ((760, 745), (793, 737)), ((732, 782), (758, 770)), ((1140, 602), (1290, 570)), ((600, 303), (700, 330))]


def solve():
    """Her çizginin kaçış noktasına açısal uzaklığını kökte kısarak (aykırıya dayanıklı) en aza indirir."""
    lines = [(np.array(a, float), np.array(b, float), k) for k, group in enumerate((FRONT, SIDE)) for a, b in group]

    def cost(p):
        f, yaw, horizon = p[0] * 1000, p[1], p[2] * 100
        points = (np.array([W / 2 - f / math.tan(yaw), horizon]), np.array([W / 2 + f * math.tan(yaw), horizon]))
        total = 0
        for a, b, k in lines:
            d, to = b - a, points[k] - (a + b) / 2
            angle = abs(d[0] * to[1] - d[1] * to[0]) / (np.hypot(*d) * np.hypot(*to))
            total += math.sqrt(angle ** 2 + 0.02 ** 2)
        return total + 0.3 * (p[0] - 2) ** 2

    best = np.array([2.0, 0.56, 5.5])
    step = np.array([0.3, 0.1, 0.5])
    value = cost(best)
    while step.max() > 1e-4:
        moved = False
        for i in range(3):
            for s in (-1, 1):
                trial = best.copy()
                trial[i] += s * step[i]
                c = cost(trial)
                if c < value:
                    best, value, moved = trial, c, True
        if not moved:
            step /= 2
    return best[0] * 1000, best[1], best[2] * 100


F, YAW, HORIZON = solve()
RIGHT = np.array([math.cos(YAW), math.sin(YAW), 0.0])
FORWARD = np.array([-math.sin(YAW), math.cos(YAW), 0.0])
EYE = -DISTANCE * FORWARD + np.array([0, 0, (GROUND_ROW - HORIZON) / F * DISTANCE])


def project(p):
    d = np.asarray(p, float) - EYE
    depth = d @ FORWARD
    return np.stack([W / 2 + F * (d @ RIGHT) / depth, HORIZON - F * d[..., 2] / depth], -1)


def ray(u, v):
    return FORWARD + RIGHT * ((u - W / 2) / F) + np.array([0, 0, (HORIZON - v) / F])


def on(u, v, axis, value):
    """Pikselden geçen ışının `axis = value` düzlemindeki noktası."""
    r = ray(u, v)
    return EYE + r * ((value - EYE[axis]) / r[axis])


if __name__ == '__main__':
    print(f'odak {F:.0f} px, dönüş {math.degrees(YAW):.1f}°, ufuk {HORIZON:.0f}, göz {EYE.round(2)}')
    for name, args in dict(sol_duvar=(300, 700, 1, 0), kose=(975, 700, 1, 0), tepe=(395, 30, 1, -2), cumba_sol=(245, 437, 1, -1.5), cumba_sag=(580, 437, 1, -1.5), sag_dip=(665, 451, 1, 0)).items():
        print(name, on(*args).round(2))
