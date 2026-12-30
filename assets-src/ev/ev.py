"""Blender içinde: biçim, boya, kapanma gölgesi, ayıklama; ham ağı paketleyiciye verir.
blender --background --python ev.py -- yakin|uzak [--bak]"""
import json
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import boya  # noqa: E402
import goz  # noqa: E402
from kamera import EYE, H, W, project  # noqa: E402
from sekil import House  # noqa: E402
from uzak import FarHouse  # noqa: E402

ROOT = HERE.parents[1]
OUT = ROOT / 'shots/ev'
ARGS = sys.argv[sys.argv.index('--') + 1:]
target = bpy.data.images.load(str(ROOT / 'docs/ref/model/ev-hedef.png'))
picture = boya.Picture(np.array(target.pixels[:], np.float32).reshape(H, W, 4)[::-1, :, :3])
RAYS, SKY = 40, 40.0
UP = -0.35                    # evin altından bakan yok
eye = Vector(EYE)
mask = bpy.data.images.load(str(OUT / 'siluet.png'))
inside = np.array(mask.pixels[:], np.float32).reshape(H, W, 4)[::-1, :, 0] > 0.5


def tree(parts):
    p, f, base = [], [], 0
    for q in [q for q in parts if q.occlude]:
        p.append(q.p)
        f.append(q.f + base)
        base += len(q.p)
    return BVHTree.FromPolygons(np.concatenate(p).tolist(), np.concatenate(f).tolist())


def seen_by_target(world):
    """Nokta hedef kameraya açık mı ve resimde evin üstüne mi düşüyor."""
    def test(p):
        u, v = project(p)
        if not (0 <= u < W - 1 and 0 <= v < H - 1 and inside[int(v), int(u)]):
            return False
        p = Vector(p)
        d = eye - p
        length = d.length
        d.normalize()
        return world.ray_cast(p + d * 0.02, d, length)[0] is None
    return test


def cull(parts, world):
    """Dışarıdan hiçbir yönden görünmeyen üçgenleri atar."""
    z = 1 - 2 * (np.arange(RAYS) + 0.5) / RAYS
    a = np.arange(RAYS) * 2.399963
    sphere = np.stack([np.sqrt(1 - z * z) * np.cos(a), np.sqrt(1 - z * z) * np.sin(a), z], 1)
    sphere = sphere[sphere[:, 2] > UP]
    samples = np.array([[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [5, 5, 1], [1, 5, 5], [5, 1, 5], [18, 1, 1], [1, 18, 1], [1, 1, 18], [9, 9, 1], [1, 9, 9], [9, 1, 9]], float)
    samples /= samples.sum(1, keepdims=True)
    for q in parts:
        t = boya.corners(q)
        n = boya.face_normals(t)
        area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
        two_sided = q.kind in ('leaf', 'straw')
        keep = np.zeros(len(q.f), bool)
        for i in range(len(q.f)):
            face = sphere @ n[i]
            order = np.argsort(-face)
            order = order[np.abs(face[order]) > 0.05] if two_sided else order[face[order] > 0.05]
            rays = [(Vector(sphere[k]), Vector(n[i] * (0.004 if face[k] > 0 else -0.004))) for k in order]
            keep[i] = any(world.ray_cast(Vector(point) + shift, d, SKY)[0] is None
                          for point in (samples if area[i] > 0.08 else samples[:4]) @ t[i] for d, shift in rays)
        q.f, q.uv, q.normals = q.f[keep], q.uv[keep], q.normals[keep]
        if hasattr(q, 'live'):
            q.live = q.live[keep]
    return [q for q in parts if len(q.f)]


def build(name):
    start = time.time()
    house = (FarHouse if name == 'uzak' else House)(json.loads((OUT / 'iz.json').read_text()))
    house.build()
    rng = np.random.default_rng(3)
    jutting = [q for q in house.parts if q.kind == 'leaf' and q.group != 'yosun' or q.group.startswith('pencere')]
    boya.paint(house.parts, seen_by_target(tree(house.parts)), rng, seen_by_target(tree(jutting)), picture)
    house.copies()
    boya.paint([q for q in house.parts if q.uv is None], lambda p: False, rng)
    boya.normals(house.parts)
    world = tree(house.parts)
    parts = cull(house.parts, world)
    boya.occlusion(parts, lambda o, d, r: world.ray_cast(Vector(o), Vector(d), r)[0] is not None, rng)
    boya.tint(parts)
    total = {}
    for q in parts:
        total[q.group] = total.get(q.group, 0) + len(q.f)
    print(name, 'üçgen', sum(total.values()), dict(sorted(total.items(), key=lambda x: -x[1])), 'süre', round(time.time() - start, 1))
    p = np.concatenate([boya.corners(q).reshape(-1, 3) for q in parts])
    n = np.concatenate([q.normals.reshape(-1, 3) for q in parts])
    uv = np.concatenate([q.uv.reshape(-1, 2) for q in parts])
    color = np.concatenate([q.color.reshape(-1, 3) for q in parts])
    np.concatenate([p, n, uv, color], 1).astype('<f4').tofile(OUT / f'{name}.bin')
    if '--bak' in ARGS:
        goz.show(p, uv, color, n, OUT, '' if name == 'yakin' else 'uzak-')


for name in ('yakin', 'uzak'):
    if name in ARGS:
        build(name)
