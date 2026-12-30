"""Aynı düğüm düzeninde yeni gövde, tutamlar ve taç. Şeritler ve mühürler asıl GLB'den."""
import io
import json
import struct

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import ag
from ag import V, atlas, MODELS, REF, SIZE

NAME = 'frost-stag.glb'
SOURCE = MODELS/'koruyucu'
PART = Image.open(REF/'model/m-geyik-parca.png')
FUR = Image.open(REF/'model/m-geyik-kurk.png')
atlas.paste((0,0,0,0), (0,0,SIZE,SIZE))
atlas.paste(PART, (1024,0))
# Eski mühür ve zemin izi UV'leri sabit.
old_map = Image.open(SOURCE/'frost-stag.webp')
for box in [(1280,1024,1536,1536),(0,1536,512,2048)]:
    atlas.paste(old_map.crop(box), box[:2])

# Saydamlık artığı olan toynak boyasını komşu koyu pigmentle onar.
hoof = V(PART.crop((886,894,937,950)))
valid = (hoof[:,:,3] > 245) & (hoof[:,:,0] > 45)
hoof[~valid] = np.median(hoof[valid], axis=0)
hoof[:,:,3] = 255
atlas.paste(Image.fromarray(hoof), (1910,894))
atlas.paste((255,251,247,255),(1000,1000,1032,1032))
WHITE = (1016,1016)


def strip(edges, top, bottom, row, x=12, gap=20):
    tiles = []
    for left,right in zip(edges, edges[1:]):
        tile = FUR.crop((left,top,right,bottom))
        # Yan adadan kesime giren ince ucun uzakta tel gibi parlamasını önle.
        mask = tile.getchannel('A').point(lambda a: 128 if a>90 else 0)
        middle = np.flatnonzero(V(mask)[tile.height//2])
        seed = int(middle[len(middle)//2])
        ImageDraw.floodfill(mask,(seed,tile.height//2),255)
        keep = mask.point(lambda a: 255 if a==255 else 0).filter(ImageFilter.MaxFilter(5))
        tile.paste((0,0,0,0),mask=Image.fromarray(255-V(keep)))
        atlas.paste(tile,(x,row))
        alpha = V(tile)[:,:,3].astype(float)
        mass = alpha.sum(axis=1)
        center = alpha@np.linspace(-.5,.5,tile.width)/np.maximum(1,mass)
        active = mass>255
        trace = np.interp(np.linspace(tile.height-1,0,13),np.flatnonzero(active),center[active])
        tiles.append((x-3,row-3,x+tile.width+3,row+tile.height+3,trace))
        x += tile.width+gap
    return tiles


LONG = strip([28,226,384,535,697,844,998],2,411,12,gap=9)
MED = strip([12,176,305,415,533,642,762,882,1009],411,670,1260)
SHORT = strip([16,128,226,330,418,532,620,724,823,921,1010],671,863,1560,x=560)
TIP = strip([16,94,172,236,308,379,448,521,581,655,727,801,870,944,1011],867,1010,1060)
groups = {}


def finish(name):
    fields = [ag.points,ag.normals,ag.coords,ag.colors,ag.binds,ag.masks,ag.indices]
    groups[name] = [f.copy() for f in fields]
    for f in [*fields, ag.folded]:
        f.clear()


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
    total = 0
    for mesh in doc['meshes']:
        prim = mesh['primitives'][0]
        name = mesh['name']
        if name in groups:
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
            aux = [fx if isinstance(fx,tuple) else (0,0,0,0) for _,fx in masks]
            attrs = dict(POSITION=attr(p,'VEC3',min=p.min(0).tolist(),max=p.max(0).tolist()),
                         NORMAL=attr(np.rint(normal).astype('b'),'VEC3',normalized=True),
                         TEXCOORD_0=attr(np.rint(V(coords)/SIZE*65535).astype('H'),'VEC2',normalized=True),
                         COLOR_0=unorm(rgba),_AUX=unorm(aux),JOINTS_0=attr(V(joint,'B'),'VEC4'),
                         WEIGHTS_0=attr(V(weight,'B'),'VEC4',normalized=True))
            prim.update(attributes=attrs,indices=attr(V(indices,'H').ravel(),'SCALAR'))
            print(name,len(indices),len(p))
        else:
            prim.update(attributes={k:original(v) for k,v in prim['attributes'].items()},indices=original(prim['indices']))
        total += doc['accessors'][prim['indices']]['count']//3
    doc['nodes'][-1]['extras']['count'] = len(groups['govde'][-1])
    webp = io.BytesIO()
    ag.padded_map().save(webp,'WEBP',quality=93,method=5)
    doc['images'] = [dict(bufferView=append(webp.getvalue()),mimeType='image/webp')]
    doc['extensionsUsed'] = doc['extensionsRequired'] = ['KHR_mesh_quantization','EXT_texture_webp']
    doc['textures'] = [dict(extensions=dict(EXT_texture_webp=dict(source=0)))]
    for mat in doc['materials'][:3]:
        mat.update(pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=1))
    doc['materials'][1].update(alphaMode='MASK',alphaCutoff=.5)
    doc['buffers'] = [dict(byteLength=len(data))]
    js = json.dumps(doc,separators=(',',':')).encode()
    js += b' ' * (-len(js)%4)
    size = 28+len(js)+len(data)
    print(total,'tri',len(webp.getvalue()),'webp',size,'bytes')
    assert total <= ag.TRIANGLE_LIMIT and size <= ag.LIMIT
    (MODELS/'koruyucu2'/NAME).write_bytes(struct.pack('<4sIII4s',b'glTF',2,size,len(js),b'JSON') + js +
                                         struct.pack('<I4s',len(data),b'BIN\0') + data)
