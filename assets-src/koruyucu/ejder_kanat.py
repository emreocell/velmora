"""Kanat: güçlü kol, pençeli bilek, uzun parmak kemikleri ve ağırlığıyla sarkan zar."""
from yapi import *
from ejder_atlas import *

ROWS, COLS_ = 22, 12
ANCHOR = np.array([[5.6, 11.2, 3.4], [4.0, 7.6, 5.4], [2.3, 5.6, 6.6]])   # iç zarın gövdeye bağlandığı çizgi


def build(kit, pick, wrist, elbow, shoulder, tips, mids):
    R = kit.R; lines = [spline([wrist, (wrist * .55 + m * .45) + [.6, 1.1, 0], m, m * .45 + t * .55 + [.35, .3, .4], t], ROWS) for m, t in zip(mids, tips)]
    inner = spline([elbow * .3 + wrist * .7, *ANCHOR], ROWS)
    for s, n in ((-1, 'n'), (1, 'p')):
        side = np.array([s, 1, 1]); fingers = [f'parmak{i}_{n}' for i in range(len(tips))]
        arm = Tube([(*((shoulder + [-.9, -.9, .2]) * side), 1.25, 1.45), (*((shoulder + [.9, .3, 1.3]) * side), 1.12, 1.25), (*(elbow * side), .92, .98), (*((elbow * .5 + wrist * .5 + [.55, .1, .5]) * side), .70, .78), (*(wrist * side), .62, .70), (*((wrist + [.3, .7, -.5]) * side), .02, .02)], 40, (0, 0, -1),
                   bones=['gogus', 'kanat_' + n, 'dirsek_' + n, 'dirsek_' + n, 'bilek_' + n, 'bilek_' + n])
        P, T, UV, q = arm.mesh(12, uv(BONE)); kit.add(P, T, UV, arm.weight(kit, q), .92)
        rows = 15
        for k in range(rows):   # kolu bileğe doğru saran uzun kalkanlar
            q = arm.len * (.03 + .84 * k / rows); rad = arm.radius(q)
            for j in range(6):
                p, nn, t = arm.at(q, 2 * np.pi * (j + .5 * (k % 2)) / 6)
                plate(kit, p - t * .5, t, nn, rad * 1.5 * R(.9, 1.15), 2.1 * R(.9, 1.2), uv(PLATES[kit.rng.integers(8)]), arm.weight(kit, q), pick() * 1.05, 0, .13, .26, .1)
        for k in range(3):   # bilek: parmakların çıktığı düğümü örten taşlar
            for j in range(7):
                f = 2 * np.pi * (j + .5 * (k % 2)) / 7; o = unit(np.array([np.cos(f) * s, .55 - .5 * k, np.sin(f)])); d = unit(np.array([.35 * s, -1, .55]) - o * np.dot([.35 * s, -1, .55], o))
                plate(kit, wrist * side + o * (.62 + .05 * k) + [0, .35 - .55 * k, .25 * k], d, o, .95, 1.5 * R(.9, 1.2), uv(PLATES[kit.rng.integers(8)]), 'bilek_' + n, pick() * 1.05, 0, .10, .3, .1)
        for a, l, up in ((.5, 2.3, .9), (-.1, 1.7, .5), (1.1, 1.5, .2)):   # bilek pençesi
            spike(kit, (wrist + [0, .3, -.2]) * side, np.array([np.sin(a) * .5, up, -np.cos(a)]) * side, np.array([0, .6, 1.]), .72, l, uv(CLAW), 'bilek_' + n, 1.0, 0, -.28, .8, 6)
        for i, (line, fb) in enumerate(zip(lines, fingers)):
            r = (.42 - .045 * i) * (1 - np.linspace(0, 1, 7) ** 1.5) + .035; keys = line[np.linspace(0, ROWS - 1, 7).astype(int)]
            bone = Tube([(*(p * side), a, a * 1.15) for p, a in zip(keys, r)], 26, (0, 0, -1)); P, T, UV, q = bone.mesh(7, uv(BONE)); W = kit.one(fb, len(P)); kit.add(P, T, UV, W, .95)
            for k in range(9 - i):   # parmak sırtındaki kama plakalar
                q = bone.len * (.0 + .085 * k); p, nn, t = bone.at(q, .4 if s > 0 else np.pi - .4); o = unit(np.array([.75 * s, .55, -.65]))
                plate(kit, p + o * .06 - t * .2, t, o, (1.25 - .085 * k) * R(.9, 1.1), 2.5 * R(.85, 1.2), uv(PLATES[kit.rng.integers(8)]), fb, pick() * 1.12, 0, .05, .34, .08)
        edges = lines + [inner]; order = fingers + ['dirsek_' + n]; x0, y0, x1, y1 = uv(ZAR)
        for i in range(len(edges) - 1):
            v = np.linspace(0, 1, ROWS); u = np.linspace(0, 1, COLS_); A, B = edges[i], edges[i + 1]; U, V = np.meshgrid(u, v)
            P = A[:, None] * (1 - u)[None, :, None] + B[:, None] * u[None, :, None]; bow = np.sin(np.pi * U)
            P[..., 1] -= bow * V * (.75 + .5 * np.sin(i * 2.1)); P[..., 2] += bow * (.9 * V ** .8) * (1.25 if i < 3 else .4)   # kendi ağırlığıyla geriye ve aşağı sarkar
            pull = bow ** .8 * smooth(.45, 1, V) * (.13 + .05 * np.cos(i * 3)); C = A[0] * .5 + B[0] * .5; P += (C - P) * pull[..., None]
            P += (.10 * np.sin(U * 19 + V * 5 + i) * V * bow)[..., None] * [0, .3, 1]
            j = np.arange(ROWS * COLS_).reshape(ROWS, COLS_); a, b, c, d = j[:-1, :-1].ravel(), j[:-1, 1:].ravel(), j[1:, 1:].ravel(), j[1:, :-1].ravel()
            T = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); T = T if s > 0 else T[:, ::-1]; P = P.reshape(-1, 3) * side
            t = U.ravel(); W = kit.one(order[i], len(P)) * (1 - t)[:, None]; last = kit.one(order[i + 1], len(P))
            if i == len(edges) - 2: last = kit.chain(['dirsek_' + n, 'dirsek_' + n, 'kanat_' + n, 'govde'], np.interp(V.ravel(), [0, .45, .7, 1], [0, 1, 2, 3]))
            W = W + last * t[:, None]; uvs = np.stack([x0 + (i + .004 + .992 * t) / WEBS * (x1 - x0), y0 + V.ravel() * (y1 - y0)], 1); aux = np.zeros((len(P), 4)); aux[:, 1] = (bow * V).ravel() * .9 + .1 * V.ravel()
            kit.add(P, T, uvs, W, 1.3, aux, mesh='zar', solid=False)
