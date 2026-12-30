"""Bağ uzayında ağ ve resimden örneklenmiş GLB. python -B assets-src/koruyucu2/uret.py"""
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
REF = ROOT / 'docs/ref'
MODELS = ROOT / 'public/models'
NAME = 'cliff-crane.glb'
LIMIT = 3_000_000
SIZE = 2048
TRIANGLE_LIMIT = 70_000
FOLD_RANGE = 32
V = np.array
rng = np.random.default_rng(36)
rand = rng.uniform
atlas = Image.new('RGBA', (SIZE, SIZE))
plumes = Image.open(REF / 'model/m-turna-tuyler.png')
parts = Image.open(REF / 'model/m-turna-parca.png')
atlas.paste(parts, (1024, 0))
atlas.paste(plumes.crop((733,0,1024,1024)), (733,0))


def part(x, y):
    return V([1024+x, y])


def padded_map():
    # Saydam piksellerdeki fonu mip seviyelerine karıştırma.
    data = V(atlas)
    alpha = data[:, :, 3]
    alpha[alpha < 32] = 0
    alpha[alpha > 215] = 255
    for _ in range(6):
        empty = alpha == 0
        for axis, delta in [(0,1),(1,1),(0,-1),(1,-1)]:
            source = np.roll(data, delta, axis=axis)
            fill = empty & (source[:, :, 3] > 0)
            data[fill,:3] = source[fill,:3]
            alpha[fill] = 1
    return Image.fromarray(data)


def unit(p):
    return p / max(1e-9, np.linalg.norm(p))


def chain(names, cuts, value):
    for i, (a, b) in enumerate(cuts):
        if value <= b:
            t = max(0, (value-a)/(b-a))
            w = round(255 * t*t*(3-2*t))
            return (names[i], names[i+1], w)
    return names[-1]


points, normals, colors, masks, coords, indices, binds = [], [], [], [], [], [], []


folded = []


def vertex(p, n, uv, bone, tint=1., fx=0, closed=None):
    points.append(p)
    normals.append(unit(n))
    coords.append(uv)
    colors.append(np.ones(3)*tint)
    masks.append([0, fx])
    binds.append(bone)
    folded.append([0]*4 if closed is None else [*(closed/FOLD_RANGE+.5), 1])
    return len(points)-1


def stitch(a, b, loop=True):
    count = max(len(a), len(b))
    for i in range(count if loop else count-1):
        j = (i+1) % count
        if len(a) > 1:
            indices.append((a[i], a[j], b[i % len(b)]))
        if len(b) > 1:
            indices.append((a[j % len(a)], b[j], b[i]))


def curve(knots, t):
    p = t*(len(knots)-1)
    i = min(int(p), len(knots)-2)
    u = p-i
    a, b, c, d = knots[max(i-1, 0)], knots[i], knots[i+1], knots[min(i+2, len(knots)-1)]
    return b + .5*u*(c-a + u*(2*a-5*b+4*c-d + u*(3*(b-c)+d-a)))


X, Y, Z = np.eye(3)


def tube(path, bone, uv, sides=9, axis=X, tint=1., fx=0, steps=None, fold=None):
    """Merkez, en ve derinlik. Kesitin ikinci ekseni teğetle birlikte döner."""
    knots = V(path, float)
    rows = knots if steps is None else V([curve(knots, t) for t in np.linspace(0, 1, steps)])
    last = []
    for j, row in enumerate(rows):
        t = j/(len(rows)-1)
        p, w, h = row[:3], row[3], row[-1]
        delta = rows[min(len(rows)-1, j+1)]-rows[max(0, j-1)]
        f = unit(delta[:3])
        v = unit(np.cross(f, axis))
        u = np.cross(v, f)
        ring = []
        for i in range(sides):
            a = i * 2*np.pi / sides
            c, s = np.cos(a), np.sin(a)
            pos = p + u*(w*c) + v*(h*s)
            slope = (delta[3]*c*c + delta[-1]*s*s) / np.linalg.norm(delta[:3])
            normal = unit(u*h*c + v*w*s) - f*slope
            tex = uv(pos, t, c, s) if callable(uv) else uv
            closed = fold(pos, t, c, s) if fold else None
            mul = tint(t, c, s) if callable(tint) else tint
            joint = bone(p) if callable(bone) else bone
            ring.append(vertex(pos, normal, tex, joint, mul, fx, closed))
        if last:
            stitch(last, ring)
        last = ring


def save():
    raw = (MODELS/'koruyucu'/NAME).read_bytes()
    length, = struct.unpack_from('<I', raw, 12)
    old = json.loads(raw[20:20+length])
    # Düğümler, hiyerarşi, yerel dönüşümler ve ters bağ matrisleri doğrudan asıl dosyadan.
    skin = old['skins'][0]
    accessor = old['accessors'][skin['inverseBindMatrices']]
    view = old['bufferViews'][accessor['bufferView']]
    offset = 28+length+view.get('byteOffset', 0)+accessor.get('byteOffset', 0)
    inverse = np.frombuffer(raw, '<f4', 16*24, offset).reshape(-1, 16)
    doc = {k: old[k] for k in ['asset', 'nodes', 'scenes', 'scene', 'skins']}
    doc.update(accessors=[], bufferViews=[])
    ids = {old['nodes'][n]['name']: i for i, n in enumerate(skin['joints'])}
    assert len(ids) == 24
    joints, weights = [], []
    for binding in binds:
        a, b, w = binding if isinstance(binding, tuple) else (binding, 'govde', 0)
        joints.append((ids[a], ids[b], 0, 0))
        weights.append((255-w, w, 0, 0))

    data = bytearray()

    def append(block):
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(block)))
        data.extend(block)
        data.extend(bytes(-len(data) % 4))
        return len(doc['bufferViews'])-1

    def attr(values, fmt='f', **extra):
        arr = V(values, dtype=fmt)
        kind = {1:'SCALAR', 2:'VEC2', 3:'VEC3', 4:'VEC4', 16:'MAT4'}[arr.shape[1]]
        doc['accessors'].append(dict(bufferView=append(arr.tobytes()), count=len(arr), type=kind,
                                     componentType={'f':5126, 'B':5121, 'H':5123}[fmt], **extra))
        return len(doc['accessors'])-1

    skin['inverseBindMatrices'] = attr(inverse)
    pos = V(points, 'f')
    assert np.all((V(folded) >= 0) & (V(folded) <= 1))
    assert np.all((V(coords) >= 0) & (V(coords) < SIZE))
    linear = np.clip(V(colors), 0, 1)
    rgba = np.column_stack((np.round(linear*255), np.full(len(pos), 255)))
    attrs = dict(POSITION=attr(pos, min=pos.min(0).tolist(), max=pos.max(0).tolist()), NORMAL=attr(normals),
                 COLOR_0=attr(rgba, 'B', normalized=True), TEXCOORD_0=attr(masks),
                 _FOLD=attr(np.rint(V(folded)*65535), 'H', normalized=True),
                 TEXCOORD_1=attr(np.rint(V(coords)/SIZE*65535), 'H', normalized=True),
                 JOINTS_0=attr(joints, 'B'), WEIGHTS_0=attr(weights, 'B', normalized=True))
    assert np.isfinite(pos).all() and np.allclose(np.linalg.norm(normals, axis=1), 1)
    assert len(pos) < 65535 and V(indices).max() < len(pos)
    primitive = dict(attributes=attrs, indices=attr(V(indices).reshape(-1, 1), 'H'), material=0)
    doc['meshes'] = [dict(name='turna', primitives=[primitive])]
    webp = io.BytesIO()
    padded_map().save(webp, 'WEBP', quality=90, method=5)
    doc['images'] = [dict(bufferView=append(webp.getvalue()), mimeType='image/webp')]
    doc['extensionsUsed'] = doc['extensionsRequired'] = ['EXT_texture_webp']
    doc['textures'] = [dict(extensions=dict(EXT_texture_webp=dict(source=0)))]
    pbr = dict(baseColorTexture=dict(index=0, texCoord=1), metallicFactor=0, roughnessFactor=1)
    doc['materials'] = [dict(doubleSided=True, alphaMode="MASK", alphaCutoff=.44, pbrMetallicRoughness=pbr)]
    doc['buffers'] = [dict(byteLength=len(data))]
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    size = 28+len(js)+len(data)
    print(len(indices), 'tri', len(pos), 'vertices', len(webp.getvalue()), 'webp', size, 'bytes')
    assert len(indices) <= TRIANGLE_LIMIT and size <= LIMIT
    dest = MODELS/'koruyucu2'/NAME
    dest.parent.mkdir(exist_ok=True)
    dest.write_bytes(struct.pack('<4sIII4s', b'glTF', 2, size, len(js), b'JSON') + js +
                     struct.pack('<I4s', len(data), b'BIN\0') + data)
