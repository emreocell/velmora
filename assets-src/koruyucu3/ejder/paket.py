"""Geyik paketleyicisinin iki ağlı sürümü. Uzak çizim aynı dizinin ilk bölümünü kullanır."""
import io
import json
import struct
import sys
from pathlib import Path
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'koruyucu2'))
import ag
from ag import V, atlas, MODELS, REF, SIZE

NAME = 'last-guardian.glb'
SOURCE = MODELS/'koruyucu'
atlas.paste(Image.open(REF/'model/m-ejder-parca.png'))
# Ağız içi, göz ve damar renkleri
atlas.paste((255,248,235,255),(0,0,48,48))
WHITE = (24,24)
detail = []
lod = {}


def near(start):
    detail.extend(ag.indices[start:])
    del ag.indices[start:]


groups = {}


def finish(name):
    lod[name] = len(ag.indices)*3
    ag.indices.extend(detail)
    detail.clear()
    fields = [ag.points,ag.normals,ag.coords,ag.colors,ag.binds,ag.masks,ag.indices]
    groups[name] = [f.copy() for f in fields]
    for f in [*fields, ag.folded]:
        f.clear()


def occlusion(points, normals, faces):
    """Bağ pozunda yakın kabuğun örttüğü yarımküre payı."""
    cell = .2
    p = (points-points.min(0))/cell + 8
    grid = np.zeros(np.ceil(p.max(0)+9).astype(int),bool)
    a,b,c = p[V(faces)].transpose(1,0,2)
    for sample in (p,(a+b+c)/3,(a+b)/2,(b+c)/2,(a+c)/2):
        grid[tuple(sample.astype(int).T)] = True
    cover = np.zeros(len(p))
    rays = 40
    for i,z in enumerate(np.linspace(-.98,.98,rays)):
        angle = i*np.pi*(3-np.sqrt(5))
        r = np.sqrt(1-z*z)
        ray = V([r*np.cos(angle),r*np.sin(angle),z])
        weight = np.maximum(0,normals@ray)
        shade = np.zeros(len(p))
        for distance in (2,3,4,5,6):
            hit = grid[tuple((p+distance*ray).astype(int).T)]
            shade = np.maximum(shade,hit*(8-distance)/6)
        cover += shade*weight
    return np.clip(cover*4/rays,0,1)


def save():
    raw = (SOURCE/NAME).read_bytes()
    length, = struct.unpack_from('<I', raw, 12)
    doc = json.loads(raw[20:20+length])
    views, accessors = doc['bufferViews'],doc['accessors']
    doc.update(bufferViews=[],accessors=[])
    data = bytearray()
    skin = doc['skins'][0]
    ids = {doc['nodes'][n]['name']: i for i,n in enumerate(skin['joints'])}

    def append(block, **extra):
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(block),**extra))
        data.extend(block)
        data.extend(bytes(-len(data)%4))
        return len(doc['bufferViews'])-1

    def attr(arr, kind, **extra):
        block = arr.tobytes()
        slot = append(block, **({'byteStride':4} if kind=='VEC3' and arr.dtype==np.int8 else {}))
        key = {'f':5126,'B':5121,'H':5123,'b':5120}[arr.dtype.char]
        doc['accessors'].append(dict(bufferView=slot,count=len(arr),type=kind,componentType=key,**extra))
        return len(doc['accessors'])-1

    def original(index):
        acc = accessors[index]
        view = views[acc['bufferView']]
        start = 28+length+view.get('byteOffset',0)
        block = raw[start:start+view['byteLength']]
        slot = append(block, **{k:view[k] for k in ['byteStride','target'] if k in view})
        doc['accessors'].append(dict(acc,bufferView=slot))
        return len(doc['accessors'])-1

    def unorm(values):
        return attr(np.rint(np.clip(values,0,1)*255).astype('B'),'VEC4',normalized=True)

    skin['inverseBindMatrices'] = original(skin['inverseBindMatrices'])
    # Mühür ve tacı Regalia çiziyor.
    doc['nodes'] = doc['nodes'][:46]
    doc['nodes'][0]['children'] = [1,44,45]
    doc['meshes'] = doc['meshes'][:2]
    total = 0
    for mesh in doc['meshes']:
        prim = mesh['primitives'][0]
        name = mesh['name']
        points,normals,coords,colors,binds,masks,indices = groups[name]
        joint,weight = [],[]
        for bind in binds:
            a,b,w = bind if isinstance(bind,tuple) else (bind,'govde',0)
            joint.append((ids[a],ids[b],0,0))
            weight.append((255-w,w,0,0))
        p = V(points,'f')
        assert np.isfinite(p).all() and len(p)<65535 and V(indices).max()<len(p)
        assert np.allclose(np.linalg.norm(normals,axis=1),1)
        assert np.all((V(coords)>=0)&(V(coords)<SIZE))
        normal = np.column_stack((V(normals)*127,np.zeros(len(p))))
        rgba = np.column_stack((V(colors)*.5,np.ones(len(p))))
        if name=='govde':
            shadow = occlusion(p,V(normals),indices)
            rock = np.any(V(coords)!=WHITE,axis=1)
            rgba[rock,:3] *= V([.51,.585,.62])*(1-shadow[rock,None]*[.79,.74,.64])
        aux = [fx if isinstance(fx,tuple) else (0,0,0,0) for _,fx in masks]
        attrs = dict(POSITION=attr(p,'VEC3',min=p.min(0).tolist(),max=p.max(0).tolist()),
                     NORMAL=attr(np.rint(normal).astype('b'),'VEC3',normalized=True),
                     TEXCOORD_0=attr(np.rint(V(coords)/SIZE*65535).astype('H'),'VEC2',normalized=True),
                     COLOR_0=unorm(rgba),_AUX=unorm(aux),JOINTS_0=attr(V(joint,'B'),'VEC4'),
                     WEIGHTS_0=attr(V(weight,'B'),'VEC4',normalized=True))
        prim.update(attributes=attrs,indices=attr(V(indices,'H').ravel(),'SCALAR'))
        print(name,len(indices),len(p))
        total += doc['accessors'][prim['indices']]['count']//3
    for node in doc['nodes'][-2:]:
        node['extras'] = dict(lodCount=lod[node['name']])
    print('LOD',sum(lod.values())//3)
    assert sum(lod.values()) <= 15000*3
    webp = io.BytesIO()
    ag.padded_map().save(webp,'WEBP',quality=90,method=4)
    doc['images'] = [dict(bufferView=append(webp.getvalue()),mimeType='image/webp')]
    doc['extensionsUsed'] = doc['extensionsRequired'] = ['KHR_mesh_quantization','EXT_texture_webp']
    doc['textures'] = [dict(extensions=dict(EXT_texture_webp=dict(source=0)))]
    for mat in doc['materials']:
        mat.update(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=1))
    doc['materials'][1].update(alphaMode='MASK',alphaCutoff=.5)
    doc['buffers'] = [dict(byteLength=len(data))]
    js = json.dumps(doc,separators=(',',':')).encode()
    js += b' ' * (-len(js)%4)
    size = 28+len(js)+len(data)
    print(total,'tri',len(webp.getvalue()),'webp',size,'bytes')
    assert total <= 80000 and size <= ag.LIMIT
    (MODELS/'koruyucu2').mkdir(exist_ok=True)
    (MODELS/'koruyucu2'/NAME).write_bytes(struct.pack('<4sIII4s',b'glTF',2,size,len(js),b'JSON') + js +
                                         struct.pack('<I4s',len(data),b'BIN\0') + data)
