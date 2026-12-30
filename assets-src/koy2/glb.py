"""Küçük GLB yazıcısı: tam sayıya indirilmiş köşeler, iskelet, düğüm notları (extras)."""
import json
import struct
from pathlib import Path
import numpy as np

CODE = {'f4': 5126, 'i1': 5120, 'u1': 5121, 'i2': 5122, 'u2': 5123}
KIND = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}
VERTEX, INDEX = 34962, 34963


def birles(parts):
    """Aynı alanlı parçaları tek örgüye katar."""
    out, at = {}, 0
    tris = []
    for p in parts:
        tris.append(p['tri']+at)
        at += len(p['p'])
    for k in parts[0]:
        if k != 'tri':
            out[k] = np.concatenate([p[k] for p in parts])
    out['tri'] = np.concatenate(tris)
    return out


class Glb:
    def __init__(self):
        self.doc = dict(asset=dict(version='2.0'), accessors=[], bufferViews=[], meshes=[], nodes=[], scenes=[dict(nodes=[0])], scene=0, materials=[dict(name='boya', doubleSided=False)],
                        extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'])
        self.data = bytearray()

    def attr(self, values, fmt, target=None, **extra):
        a = np.asarray(values).astype(fmt)
        a = a.reshape(len(a), -1)
        kind, size = KIND[a.shape[1]], a.dtype.itemsize*a.shape[1]
        view = dict(buffer=0, byteOffset=len(self.data))
        block = a.tobytes()
        if target == VERTEX and size % 4:
            block = np.c_[a, np.zeros((len(a), (4-size % 4)//a.dtype.itemsize), a.dtype)].tobytes()
            view['byteStride'] = size+4-size % 4
        view['byteLength'] = len(block)
        if target:
            view['target'] = target
        self.data.extend(block)
        self.data.extend(bytes(-len(self.data) % 4))
        self.doc['bufferViews'].append(view)
        self.doc['accessors'].append(dict(bufferView=len(self.doc['bufferViews'])-1, count=len(a), type=kind, componentType=CODE[a.dtype.str[1:]], **extra))
        return len(self.doc['accessors'])-1

    def mesh(self, name, a):
        """a: p, n, tri; isteğe bağlı uv, c (renk), j, w ve `_` ile başlayan 0..1 öznitelikler."""
        put = lambda v, f, **k: self.attr(v, f, VERTEX, **k)
        p = a['p'].astype('f4')
        n = a['n']/np.maximum(np.linalg.norm(a['n'], axis=1, keepdims=True), 1e-9)
        assert len(p) < 65536
        attrs = dict(POSITION=put(p, 'f4', min=p.min(0).tolist(), max=p.max(0).tolist()), NORMAL=put(np.rint(n*127), 'i1', normalized=True))
        if 'uv' in a:
            attrs['TEXCOORD_0'] = put(np.rint(np.clip(a['uv'], 0, 1)*65535), 'u2', normalized=True)
        if 'c' in a:
            attrs['COLOR_0'] = put(np.rint(np.clip(np.c_[a['c'], np.ones(len(p))], 0, 1)*255), 'u1', normalized=True)
        if 'j' in a:
            w = np.rint(a['w']*255)
            w[np.arange(len(w)), w.argmax(1)] += 255-w.sum(1)
            attrs['JOINTS_0'], attrs['WEIGHTS_0'] = put(a['j'], 'u1'), put(w, 'u1', normalized=True)
        for k in a:
            if k.startswith('_'):
                attrs[k.upper()] = put(np.rint(np.clip(a[k], 0, 1)*255), 'u1', normalized=True)
        self.doc['meshes'].append(dict(name=name, primitives=[dict(attributes=attrs, indices=self.attr(a['tri'].ravel(), 'u2', INDEX), material=0)]))
        return len(self.doc['meshes'])-1

    def node(self, parent=None, **k):
        self.doc['nodes'].append(k)
        i = len(self.doc['nodes'])-1
        if parent is not None:
            self.doc['nodes'][parent].setdefault('children', []).append(i)
        return i

    def skin(self, joints, rest):
        inverse = np.tile(np.eye(4), (len(joints), 1, 1))
        inverse[:, :3, 3] = -rest
        self.doc['skins'] = [dict(joints=joints, inverseBindMatrices=self.attr(inverse.transpose(0, 2, 1).reshape(-1, 16), 'f4'))]

    def save(self, path):
        self.doc['buffers'] = [dict(byteLength=len(self.data))]
        js = json.dumps(self.doc, separators=(',', ':'), ensure_ascii=False).encode()
        js += b' '*(-len(js) % 4)
        size = 28+len(js)+len(self.data)
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        Path(path).write_bytes(struct.pack('<4sIII4s', b'glTF', 2, size, len(js), b'JSON')+js+struct.pack('<I4s', len(self.data), b'BIN\0')+self.data)
        return size


def ring_mesh(rings, n):
    """rings: (yarıçap, y) çizelgesinden döner yüzey; normal profilden gelir."""
    r = np.array(rings, float)
    d = np.gradient(r, axis=0)
    a = np.arange(n+1)/n*2*np.pi
    c, s = np.cos(a), np.sin(a)
    p = np.stack([r[:, :1]*c, np.repeat(r[:, 1:], n+1, 1), r[:, :1]*s], -1).reshape(-1, 3)
    nn = np.stack([d[:, 1:]*c, np.repeat(-d[:, :1], n+1, 1), d[:, 1:]*s], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(len(r)-1), np.arange(n), indexing='ij')
    q = (i*(n+1)+j).ravel()
    tri = np.concatenate([np.c_[q, q+n+1, q+1], np.c_[q+1, q+n+1, q+n+2]])
    area = np.linalg.norm(np.cross(p[tri[:, 1]]-p[tri[:, 0]], p[tri[:, 2]]-p[tri[:, 0]]), axis=1)
    return dict(p=p, n=nn/np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9), tri=tri[area > 1e-9])
