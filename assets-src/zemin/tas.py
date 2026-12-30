"""Yassı köy döşemesi: gevşetilmiş Voronoi hücreleri, yuvarlanmış köşe, dar toprak derz, fırçayla boyanmış yüz."""
import cv2
import numpy as np

from firca import fbm, make_stamps, noise, stroke
from ortak import N, blur

ROWS, RELAX = 8, 5
wrap = lambda d: d - np.round(d)


def cells(rng):
    """Dönen: hücre numarası, en yakın iki sınır arasındaki uzaklık farkı (piksel)."""
    v, u = np.mgrid[0:N, 0:N].astype(np.float32) / N
    count = ROWS * ROWS
    p = np.stack(np.meshgrid(np.arange(ROWS), np.arange(ROWS)), -1).reshape(-1, 2) / ROWS + rng.uniform(-0.055, 0.055, (count, 2))
    small = np.stack([v[::8, ::8], u[::8, ::8]], -1).reshape(-1, 2)[:, ::-1]
    for _ in range(RELAX):
        d = wrap(small[:, None] - p[None])
        who = (d ** 2).sum(-1).argmin(1)
        for i in range(count):
            p[i] += np.clip(d[who == i, i], -0.2, 0.2).mean(0) * 0.35 if (who == i).any() else 0
    # Taşlar değişik boyda: ağırlıklı uzaklık. Sınır küçük gürültüyle oynar, köşeli mozaik gibi durmaz.
    weight = rng.uniform(-0.0016, 0.0016, count)
    wu = u + (fbm((N, N), 90, rng, 3, True) - 0.5) * 0.035
    wv = v + (fbm((N, N), 90, rng, 3, True) - 0.5) * 0.035
    a, b, who = np.full((N, N), 9.0, np.float32), np.full((N, N), 9.0, np.float32), np.zeros((N, N), int)
    for i in range(count):
        dx, dy = wrap(wu - p[i, 0]), wrap(wv - p[i, 1])
        d = dx * dx + dy * dy - weight[i]
        near = d < a
        b = np.where(near, a, np.minimum(b, d))
        a = np.where(near, d, a)
        who[near] = i
    return who, (b - a) * N * ROWS / 2, p


def stones(rng):
    """Dönen: renk (doğrusal, göreli), yükseklik."""
    who, gap, _ = cells(rng)
    count = who.max() + 1
    joint = 3 + 5 * noise((N, N), (70, 70), rng, True)
    raw = np.clip((gap - joint) / 3, 0, 1).astype(np.float32)
    body = np.clip((blur(raw, 9) - 0.56) * 9, 0, 1) * raw  # bulanıklaştırıp eşiklemek köşeyi yuvarlar
    body = blur(body.astype(np.float32), 0.9)
    pad = np.pad((body > 0.5).astype(np.uint8), 80, mode='wrap')
    inner = cv2.distanceTransform(pad, cv2.DIST_L2, 5)[80:-80, 80:-80]

    grey, warm, cool = np.float32([0.40, 0.37, 0.33]), np.float32([0.47, 0.37, 0.27]), np.float32([0.36, 0.34, 0.37])
    pick, tone = rng.random(count), rng.uniform(0.74, 1.24, count)
    base = np.stack([(grey if k < 0.55 else warm if k < 0.82 else cool) * t for k, t in zip(pick, tone)]).astype(np.float32)
    face = base[who]
    tilt = rng.normal(0, 1, (count, 2)).astype(np.float32)
    patch = fbm((N, N), 60, rng, 3, True)
    worn = np.clip(noise((N, N), (24, 24), rng, True) * 2.4 - 1.2, 0, 1)
    v, u = np.mgrid[0:N, 0:N].astype(np.float32) / N
    slope = np.clip((patch - 0.5) * 0.7 + 0.14 * np.sin((u * 7 + tilt[who, 0]) * 6.283) * 0.5, -0.4, 0.4)
    face = face * (1 + slope)[..., None]
    # Kenar: aşınmış açık sırt, dışında koyulan etek.
    rim = np.exp(-((inner - 7) / 4.5) ** 2) * (0.35 + 0.65 * worn)
    foot = np.exp(-inner / 3.2)
    canvas, stamps, soft = face.copy(), make_stamps(rng, 20), blur(face, 2.5)
    turn = rng.uniform(0, np.pi, count)
    for long, wide, n, opacity in ((52, 17, 2600, 0.62), (27, 8, 5200, 0.55)):
        for _ in range(n):
            x, y = rng.integers(N), rng.integers(N)
            if inner[y, x] < wide * 0.45:
                continue
            stroke(canvas, stamps, rng, x, y, long * rng.uniform(0.6, 1.2), wide * rng.uniform(0.7, 1.2), turn[who[y, x]] + rng.normal(0, 0.35), soft[y, x] * rng.uniform(0.84, 1.18), opacity, 0.05, True)
    canvas = np.where(body[..., None] > 0.02, canvas, face)
    canvas = canvas * (1 + rim * 0.42 - foot * 0.42)[..., None]
    crack = np.clip(1 - np.abs(fbm((N, N), 130, rng, 4, True) - 0.5) / 0.006, 0, 1) * np.clip(noise((N, N), (150, 150), rng, True) * 4 - 2.4, 0, 1)
    canvas = canvas * (1 - blur(crack.astype(np.float32), 0.8) * 0.5)[..., None]

    # Derz: koyu toprak, içinde ince çakıl.
    grit = fbm((N, N), 14, rng, 3, True)
    earth = np.float32([0.235, 0.165, 0.105]) * (0.55 + 0.9 * grit)[..., None]
    pebble = np.clip((noise((N, N), (9, 9), rng, True) - 0.74) * 14, 0, 1) * (1 - body)
    earth = earth * (1 - pebble[..., None]) + np.float32([0.4, 0.34, 0.28]) * pebble[..., None]
    colour = earth * (1 - body[..., None]) + canvas * body[..., None]
    # Yükseklik: her taş ayrı düzeyde oturur; pay azalınca önce alçaktakiler toprağın altında kalır.
    sit = rng.permutation(count).astype(np.float32) / count
    dome = 1 - np.exp(-inner / 9)
    height = body * (0.42 + 0.5 * sit[who] + 0.1 * dome + 0.05 * (patch - 0.5)) + (1 - body) * (0.12 + 0.16 * grit + 0.1 * pebble)
    return colour, height, body
