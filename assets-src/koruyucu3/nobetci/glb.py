"""Aynı ters bağlar, tek WebP ve iki çizim uzaklığı."""
import io
import json
import struct
import numpy as np
from atlas import ag, V, SIZE

NAME = 'stone-sentinel.glb'
SOURCE = ag.MODELS/'koruyucu'/NAME
TARGET = ag.MODELS/'koruyucu2'/NAME
LIMIT = 80000
FAR_LIMIT = 15000
FAR_METRES = 65

class Mesh:
    def __init__(self):
        self.xyz, self.n, self.uv, self.tint, self.fx, self.bone = [],[],[],[],[],[]
        self.tri, self.far = [],[]

    def point(self,p,n,uv,bone,tint=1,glow=0,wind=0):
        self.xyz.append(p)
        self.n.append(n)
        self.uv.append(uv)
        self.tint.append(np.broadcast_to(tint,(3,)))
        self.fx.append((glow,wind,0,0))
        self.bone.append(bone)
        return len(self.xyz)-1

def shade(m):
    """Taş yüzlerinden doluluk ızgarası kur, dış yarıkürede yakın engellere bak."""
    voxel = .09
    p,n = V(m.xyz),V(m.n)
    origin = p.min(0)-2
    grid = np.zeros(np.ceil((p.max(0)+2-origin)/voxel).astype(int),bool)
    tri = p[V(m.tri)]
    spans = np.linalg.norm(tri-np.roll(tri,1,axis=1),axis=2).max(1)
    for k in (2,4,8,16,32,64,128):
        faces = tri[(spans>0)&(spans<=k*voxel)]
        if not len(faces):
            continue
        spans[spans<=k*voxel] = 0
        i,j = np.tril_indices(k+1)
        coords = V([1-i/k,(i-j)/k,j/k]).T
        samples = (coords@faces).reshape(-1,3)
        grid[tuple(((samples-origin)/voxel).astype(int).T)] = True
    rays = 26
    y = np.arange(rays)*2/rays-1+1/rays
    a = np.arange(rays)*np.pi*(3-np.sqrt(5))
    r = np.sqrt(1-y*y)
    dark = np.zeros(len(p))
    for d in V([r*np.cos(a),y,r*np.sin(a)]).T:
        cover = np.zeros(len(p))
        for reach,weight in ((.24,1),(.43,.87),(.67,.66),(1.03,.5),(1.43,.34)):
            q = ((p-origin+.067*n+d*reach)/voxel).astype(int)
            cover = np.maximum(cover,grid[tuple(q.T)]*weight)
        dark += cover*np.maximum(0,n@d)
    occlusion = np.minimum(1,dark*4/rays)
    return V(m.tint)*[1.11,1.14,1.13]*(1-occlusion[:,None]*[.74,.7,.58])

def save(meshes):
    raw = SOURCE.read_bytes()
    length, = struct.unpack_from('<I',raw,12)
    doc = json.loads(raw[20:20+length])
    skin = doc['skins'][0]
    ids = {doc['nodes'][n]['name']: i for i,n in enumerate(skin['joints'])}
    acc = doc['accessors'][skin['inverseBindMatrices']]
    offset = 28+length+doc['bufferViews'][acc['bufferView']].get('byteOffset',0)+acc.get('byteOffset',0)
    inverse = np.frombuffer(raw,'<f4',16*len(ids),offset).reshape(-1,16)
    doc.update(bufferViews=[],accessors=[],meshes=[],nodes=doc['nodes'][:21])
    doc['nodes'][0]['children'] = [1]
    data = bytearray()

    def append(block, **opts):
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(block),**opts))
        data.extend(block)
        data.extend(bytes(-len(data)%4))
        return len(doc['bufferViews'])-1

    def attr(values,fmt,kind,**opts):
        arr = np.asarray(values,dtype=fmt)
        extra = {'byteStride':4} if fmt=='b' else {}
        slot = append(arr.tobytes(),**extra)
        ctype = {'f':5126,'B':5121,'H':5123,'b':5120}[fmt]
        doc['accessors'].append(dict(bufferView=slot,count=len(arr),type=kind,componentType=ctype,**opts))
        return len(doc['accessors'])-1

    def unorm(a):
        return attr(np.rint(np.clip(a,0,1)*255),'B','VEC4',normalized=True)

    def emit(name,attrs,faces,skinned,**opts):
        nonlocal total
        assert len(faces) and np.max(faces)<len(m.xyz)<65536
        index = attr(V(faces).ravel(),'H','SCALAR')
        primitive = dict(attributes=attrs,indices=index,material=int(name=='tuy'))
        node = dict(name=name,mesh=len(doc['meshes']),**opts)
        if skinned:
            node.update(skin=0)
        doc['nodes'][0]['children'].append(len(doc['nodes']))
        doc['nodes'].append(node)
        doc['meshes'].append(dict(name=name,primitives=[primitive]))
        total += len(faces)
        print(name,len(faces),'tri',len(m.xyz),'v')

    skin['inverseBindMatrices'] = attr(inverse,'f','MAT4')
    total = 0
    for name,m in meshes.items():
        p,n,uv = V(m.xyz,'f'),V(m.n),V(m.uv)
        assert np.isfinite(p).all() and np.allclose(np.linalg.norm(n,axis=1),1)
        assert np.all((uv>=0)&(uv<SIZE))
        normal = np.column_stack((n*127,np.zeros(len(p))))
        color = shade(m) if name=='govde' else V(m.tint)
        rgba = np.column_stack((color*.5,np.ones(len(p))))
        attrs = dict(POSITION=attr(p,'f','VEC3',min=p.min(0).tolist(),max=p.max(0).tolist()),
                     NORMAL=attr(np.rint(normal),'b','VEC3',normalized=True),
                     TEXCOORD_0=attr(np.rint(uv/SIZE*65535),'H','VEC2',normalized=True),
                     COLOR_0=unorm(rgba),_AUX=unorm(m.fx))
        skinned = name in ('govde','tuy')
        if skinned:
            attrs.update(JOINTS_0=attr([(ids[b],0,0,0) for b in m.bone],'B','VEC4'),
                         WEIGHTS_0=attr([(255,0,0,0)]*len(p),'B','VEC4',normalized=True))
        emit(name,attrs,m.tri,skinned)
        if name=='govde':
            emit('uzak',attrs,m.far,True,extras=dict(distance=FAR_METRES))
            assert len(m.far)+len(meshes['tuy'].tri)<=FAR_LIMIT
    webp = io.BytesIO()
    ag.padded_map().save(webp,'WEBP',quality=90,method=4)
    doc['images'] = [dict(bufferView=append(webp.getvalue()),mimeType='image/webp')]
    doc['extensionsUsed'] = doc['extensionsRequired'] = ['KHR_mesh_quantization','EXT_texture_webp']
    doc['textures'] = [dict(extensions=dict(EXT_texture_webp=dict(source=0)))]
    pbr = dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=1)
    doc['materials'] = [dict(pbrMetallicRoughness=pbr),
                        dict(doubleSided=True,alphaMode='MASK',alphaCutoff=.5,pbrMetallicRoughness=pbr)]
    doc['buffers'] = [dict(byteLength=len(data))]
    js = json.dumps(doc,separators=(',',':')).encode()
    js += b' ' * (-len(js)%4)
    size = 28+len(js)+len(data)
    print(total,'tri',len(webp.getvalue()),'webp',size,'bytes')
    assert total<=LIMIT and size<=min(ag.LIMIT,len(raw))
    TARGET.parent.mkdir(exist_ok=True)
    TARGET.write_bytes(struct.pack('<4sIII4s',b'glTF',2,size,len(js),b'JSON')+js+
                       struct.pack('<I4s',len(data),b'BIN\0')+data)
