"""Parçaları, dokuları ve klipleri tek GLB'ye paketler: python -B assets-src/at/uret.py"""
import json
import struct
from pathlib import Path
import cv2
import numpy as np
from iskelet import BONES, NAMES, PARENT, REST
from olcu import world
from parca import flesh, hair, streaks, tack
from yer import SIZE

DEST = Path('public/models/at/at.glb')
TRIANGLES, FAR_TRIANGLES, LIMIT = 40_000, 8_000, 3_500_000
QUALITY = (80, 80, 82)
GROW_RANGE = 1


class Glb:
    def __init__(self):
        self.doc = dict(asset=dict(version='2.0', copyright='Akhal-Teke Stallion, Animal Animator, CC-BY 4.0; değiştirildi'), accessors=[], bufferViews=[], meshes=[], nodes=[], scenes=[dict(nodes=[0])], scene=0, animations=[],
                        extensionsUsed=['EXT_texture_webp', 'KHR_mesh_quantization'], extensionsRequired=['EXT_texture_webp', 'KHR_mesh_quantization'])
        self.data = bytearray()

    def view(self, block, **extra):
        self.doc['bufferViews'].append(dict(buffer=0, byteOffset=len(self.data), byteLength=len(block), **extra))
        self.data.extend(block)
        self.data.extend(bytes(-len(self.data) % 4))
        return len(self.doc['bufferViews'])-1

    def attr(self, values, fmt, target=None, **extra):
        a = np.asarray(values).astype(fmt)
        a = a.reshape(len(a), -1)
        kind = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}[a.shape[1]]
        size = a.dtype.itemsize*a.shape[1]
        if target == 34962 and size % 4:
            # Köşe verisi dört bayta hizalanır.
            pad = np.zeros((len(a), (4-size % 4)//a.dtype.itemsize), a.dtype)
            view = self.view(np.c_[a, pad].tobytes(), target=target, byteStride=size+4-size % 4)
        else:
            view = self.view(a.tobytes(), **(dict(target=target) if target else {}))
        code = {'f4': 5126, 'i1': 5120, 'u1': 5121, 'i2': 5122, 'u2': 5123}[a.dtype.str[1:]]
        self.doc['accessors'].append(dict(bufferView=view, count=len(a), type=kind, componentType=code, **extra))
        return len(self.doc['accessors'])-1

    def mesh(self, name, part):
        a = part.arrays()
        p = world(*a['p'].T)
        n = a['n'][:, [2, 1, 0]]*[1, -1, -1]
        put = lambda v, f, **k: self.attr(v, f, 34962, **k)
        attrs = dict(POSITION=put(p, 'f4', min=p.min(0).round(5).tolist(), max=p.max(0).round(5).tolist()), NORMAL=put(np.rint(n*127), 'i1', normalized=True),
                     TEXCOORD_0=put(np.rint(np.clip(a['uv']/SIZE, 0, 1)*65535), 'u2', normalized=True), JOINTS_0=put(a['j'], 'u1'), WEIGHTS_0=put(a['w'], 'u1', normalized=True),
                     _AUX=put(np.rint(np.clip(a['aux'], 0, 1)*255), 'u1', normalized=True))
        if np.abs(a['grow']).max() > 0:
            g = world(*(a['p']+a['grow']).T)-p
            attrs['_GROW'] = put(np.rint(g/GROW_RANGE*32767), 'i2', normalized=True)
        assert len(p) < 65536 and np.abs(np.linalg.norm(n, axis=1)-1).max() < 1e-3
        self.doc['meshes'].append(dict(name=name, primitives=[dict(attributes=attrs, indices=self.attr(a['tri'].ravel(), 'u2', 34963), material=0)]))
        return len(a['tri']), len(p)

    def save(self, path):
        self.doc['buffers'] = [dict(byteLength=len(self.data))]
        js = json.dumps({k: v for k, v in self.doc.items() if v != []}, separators=(',', ':'), ensure_ascii=False).encode()
        js += b' '*(-len(js) % 4)
        size = 28+len(js)+len(self.data)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(struct.pack('<4sIII4s', b'glTF', 2, size, len(js), b'JSON')+js+struct.pack('<I4s', len(self.data), b'BIN\0')+self.data)
        return size


def clips(g, node):
    store = Path('shots/calis/klip.npz')
    if not store.exists():
        return
    d = dict(np.load(store))
    for name in d['names']:
        q, root, t = d[f'{name}_q'], d[f'{name}_kok'], d[f'{name}_t']
        q = q*np.cumprod(np.r_[np.ones((1, q.shape[1])), np.where((q[1:]*q[:-1]).sum(2) < 0, -1., 1.)], 0)[..., None]
        channels, samplers = [], []

        def track(bone, path, keys, values, fmt, **extra):
            samplers.append(dict(input=keys, output=g.attr(values, fmt, **extra), interpolation='LINEAR'))
            channels.append(dict(sampler=len(samplers)-1, target=dict(node=node[bone], path=path)))
        every = g.attr(t, 'f4', min=[float(t[0])], max=[float(t[-1])])
        ends = g.attr(t[[0, -1]], 'f4', min=[float(t[0])], max=[float(t[-1])])
        track('govde', 'translation', every, root+REST[NAMES.index('govde')], 'f4')
        for i, bone in enumerate(NAMES):
            v = q[:, i]
            still = np.abs(v-v[0]).max() < 6e-4
            if still and np.abs(v[0, :3]).max() < 6e-4:
                v = np.tile([0, 0, 0, 1.], (2, 1))
            track(bone, 'rotation', ends if still else every, np.rint((v[[0, -1]] if still else v)*32767), 'i2', normalized=True)
        extras = {k.split('_')[-1]: round(float(d[k]), 4) for k in d if k.startswith(f'{name}_') and k.split('_')[-1] in ('hiz', 'dongu')}
        g.doc['animations'].append(dict(name=str(name), channels=channels, samplers=samplers, extras=extras))


if __name__ == '__main__':
    g = Glb()
    first = 1
    g.doc['nodes'] = [dict(name='at', children=[])]
    node = {n: first+i for i, n in enumerate(NAMES)}
    for i, (n, p, _) in enumerate(BONES):
        up = PARENT[i]
        g.doc['nodes'].append(dict(name=n, translation=(REST[i]-(REST[up] if up >= 0 else 0)).round(6).tolist()))
        (g.doc['nodes'][node[p]] if p else g.doc['nodes'][0]).setdefault('children', []).append(node[n])
    inverse = np.tile(np.eye(4), (len(NAMES), 1, 1))
    inverse[:, :3, 3] = -REST
    g.doc['skins'] = [dict(joints=list(node.values()), skeleton=node['govde'], inverseBindMatrices=g.attr(inverse.transpose(0, 2, 1).reshape(-1, 16), 'f4'))]
    parts = [('beden', flesh()), ('kosum', tack()), ('kil1', hair(0)), ('kil2', hair(1)), ('kil3', hair(2)), ('isik', streaks()),
             ('uzak_beden', flesh(True)), ('uzak_kosum', tack(True)), ('uzak_kil1', hair(0, .45, 4)), ('uzak_kil2', hair(1, .45, 4)), ('uzak_kil3', hair(2, .45, 4))]
    count = {}
    for name, part in parts:
        count[name] = g.mesh(name, part)
        g.doc['nodes'].append(dict(name=name, mesh=len(g.doc['meshes'])-1, skin=0))
        g.doc['nodes'][0]['children'].append(len(g.doc['nodes'])-1)
    near = sum(t for n, (t, _) in count.items() if not n.startswith('uzak'))
    far = sum(count[n][0] for n in ('uzak_beden', 'uzak_kosum'))+max(count[f'uzak_kil{k}'][0] for k in (1, 2, 3))
    print({k: v for k, v in count.items()}, 'yakın toplam', near, 'uzak en çok', far)
    images, sizes = [], []
    for k, name in enumerate(('doku0', 'doku1', 'doku2', 'maske')):
        img = cv2.imread(f'shots/calis/{name}.png', cv2.IMREAD_UNCHANGED)
        block = cv2.imencode('.webp', img, [cv2.IMWRITE_WEBP_QUALITY, QUALITY[k] if k < 3 else 86])[1].tobytes()
        sizes.append(len(block))
        images.append(dict(name=name, mimeType='image/webp', bufferView=g.view(block)))
    g.doc['images'] = images
    g.doc['textures'] = [dict(extensions=dict(EXT_texture_webp=dict(source=i))) for i in range(4)]
    # Malzeme yalnız taşıyıcıdır; oyun kendi boyasını kurar ve dördünü adla alır.
    g.doc['materials'] = [dict(name='at', doubleSided=True, alphaMode='MASK', pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0), emissiveTexture=dict(index=1), occlusionTexture=dict(index=2), normalTexture=dict(index=3))]
    clips(g, node)
    size = g.save(DEST)
    print('doku', sizes, 'toplam', size, 'bayt; klip', len(g.doc['animations']))
    assert near <= TRIANGLES and far <= FAR_TRIANGLES and size <= LIMIT, 'sınır aşıldı'
