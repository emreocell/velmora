"""Kaynak GLB'yi okur (yalnız veri): python -I -B assets-src/at/kaynak.py <glb> -> shots/calis/kaynak.npz. Kendi modüllerini içe almaz."""
import json
import struct
import sys
import numpy as np

KIND = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
WIDE = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
FPS = 30


def sparse(doc, raw, base, read, i, n):
    a = doc['accessors'][i]
    out = read(i).copy() if 'bufferView' in a else np.zeros((n, 3))
    if 'sparse' in a:
        s = a['sparse']
        at = lambda k: base+doc['bufferViews'][s[k]['bufferView']].get('byteOffset', 0)+s[k].get('byteOffset', 0)
        ix = np.frombuffer(raw, KIND[s['indices']['componentType']], s['count'], at('indices'))
        out[ix] = np.frombuffer(raw, 'f4', s['count']*3, at('values')).reshape(-1, 3)
    return out


def main(path):
    raw = open(path, 'rb').read()
    n, = struct.unpack_from('<I', raw, 12)
    doc = json.loads(raw[20:20+n])
    base = 28+n

    def read(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        t, w = np.dtype(KIND[a['componentType']]), WIDE[a['type']]
        off = base+v.get('byteOffset', 0)+a.get('byteOffset', 0)
        step = v.get('byteStride', t.itemsize*w)
        if step == t.itemsize*w:
            out = np.frombuffer(raw, t, a['count']*w, off).reshape(-1, w)
        else:
            out = np.lib.stride_tricks.as_strided(np.frombuffer(raw, 'u1', step*(a['count']-1)+t.itemsize*w, off), (a['count'], t.itemsize*w), (step, 1)).copy().view(t)
        out = out.astype(float) if t.kind == 'f' else out
        return out/np.iinfo(t).max if a.get('normalized') else out

    nodes, skin = doc['nodes'], doc['skins'][0]
    joints = skin['joints']
    names = [nodes[j]['name'].removeprefix('DEF-') for j in joints]
    parent = {c: i for i, x in enumerate(nodes) for c in x.get('children', [])}
    out = dict(names=np.array(names), parent=np.array([joints.index(parent[j]) if parent.get(j) in joints else -1 for j in joints]),
               inverse=read(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1))
    for key, node in (('govde', 'Akhal_Teke_Horse'), ('gozL', 'Horse_Eye_L'), ('gozR', 'Horse_Eye_R'), ('dil', 'Horse_Tongue'), ('kuyruk', 'Horse_Tail_Hair')):
        mesh = doc['meshes'][next(x['mesh'] for x in nodes if x.get('name') == node)]['primitives'][0]
        at = mesh['attributes']
        out |= {key+'_p': read(at['POSITION']), key+'_n': read(at['NORMAL']), key+'_uv': read(at.get('TEXCOORD_2', at['TEXCOORD_0'])),
                key+'_j': read(at['JOINTS_0']).astype(int), key+'_w': read(at['WEIGHTS_0']), key+'_t': read(mesh['indices']).reshape(-1, 3).astype(int)}
    # Ağzı kapatan biçim anahtarı; seyrek saklanır.
    seal = doc['meshes'][next(x['mesh'] for x in nodes if x.get('name') == 'Akhal_Teke_Horse')]['primitives'][0]['targets'][0]['POSITION']
    out['kapali'] = sparse(doc, raw, base, read, seal, len(out['govde_p']))
    rest = {k: np.array([nodes[j].get(k, d) for j in joints], float) for k, d in (('translation', (0, 0, 0)), ('rotation', (0, 0, 0, 1)), ('scale', (1, 1, 1)))}
    out |= {'rest_'+k: v for k, v in rest.items()}
    for clip in doc['animations']:
        end = max(doc['accessors'][s['input']]['max'][0] for s in clip['samplers'])
        t = np.arange(0, end+1e-6, 1/FPS)
        for path_, wide in (('translation', 3), ('rotation', 4), ('scale', 3)):
            track = np.repeat(rest[path_][None], len(t), 0)
            for c in clip['channels']:
                if c['target']['path'] != path_ or c['target'].get('node') not in joints:
                    continue
                s = clip['samplers'][c['sampler']]
                x, y = read(s['input'])[:, 0], read(s['output'])
                if wide == 4:
                    y = y*np.cumprod(np.r_[1, np.where((y[1:]*y[:-1]).sum(1) < 0, -1, 1)])[:, None]
                v = np.stack([np.interp(t, x, y[:, k]) for k in range(wide)], 1)
                track[:, joints.index(c['target']['node'])] = v/np.linalg.norm(v, axis=1, keepdims=True) if wide == 4 else v
            out[f'{clip["name"]}_{path_}'] = track
    for i, im in enumerate(doc['images']):
        v = doc['bufferViews'][im['bufferView']]
        out[f'resim{i}'] = np.frombuffer(raw, 'u1', v['byteLength'], base+v['byteOffset'])
    np.savez(sys.argv[2], **out)
    print(len(names), 'kemik;', {k: v.shape for k, v in out.items() if k.endswith(('_t', '_rotation'))})


main(sys.argv[1])
