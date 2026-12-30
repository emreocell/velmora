import json
from pathlib import Path
import struct
import subprocess
import numpy as np
from tarif import OUT, WOMEN
from boya import PLAIN, FACE


def occlusion(pos, normals, indices):
    # Çok yönlü derinlik örnekleriyle kumaş katları arasında ortam gölgesi.
    tris = pos[indices.reshape(-1,3)]
    samples = np.vstack((pos, tris.mean(axis=1), (tris[:,0]+tris[:,1])*.5))
    hits = np.zeros(len(pos))
    total = np.zeros(len(pos))
    size = 112
    for i in range(22):
        a = i*2.39996
        up = (i+.5)/11-1
        r = np.sqrt(1-up*up)
        axis = [np.cos(a)*r,up,np.sin(a)*r]
        side = [-np.sin(a),0,np.cos(a)]
        x,y,z = (samples @ np.array([side,np.cross(axis,side),axis]).T).T
        ix = ((x-x.min())/(np.ptp(x)+.001)*(size-1)).astype(int)
        iy = ((y-y.min())/(np.ptp(y)+.001)*(size-1)).astype(int)
        cell = iy*size+ix
        depth = np.full(size*size,-10.)
        np.maximum.at(depth,cell,z)
        layers = depth.reshape(size,size)
        padded = np.maximum.reduce([layers,np.roll(layers,1,0),np.roll(layers,-1,0),
                                    np.roll(layers,1,1),np.roll(layers,-1,1)])
        gap = padded.ravel()[cell[:len(pos)]]-z[:len(pos)]
        light = np.maximum(0,normals@axis)
        hits += light*np.clip((gap-.016)/.037,0,1)
        total += light
    return 1-.48*(hits/np.maximum(.01,total))[:,None]


def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)


def rgb(c):
    return np.array(list(bytes.fromhex(c))) if isinstance(c,str) else np.asarray(c)


class Model:
    def __init__(self, p):
        self.p = p
        self.wide, self.head = dict(thin=(.89,.97),mid=(1,1),big=(1.32,1.05),
                                    elder=(1.23,1.1),child=(1.04,1.34))[p.build]
        self.woman = p.id in WOMEN
        self.child = p.build == 'child'
        self.elder = p.build == 'elder'
        self.stout = p.build == 'big'
        self.scale = float(p.height)/1.7
        self.parts = []
        self.bones = {}
        self.joint('hips',None,0,.88,0)
        self.joint('spine','hips',0,1,0)
        self.joint('chest','spine',0,1.19,0)
        self.joint('neck','chest',0,1.39,0)
        self.joint('head','neck',0,1.46,0)
        self.joint('cape','chest',0,1.28,-.14)
        self.joint('hem','cape',0,.94,-.22)
        self.joint('tail','hips',0,.89,-.13)
        self.joint('tip','tail',.36,.66,-.37)
        self.joint('hair','head',0,1.55,-.08)
        for s,b in [(-1,'L'),(1,'R')]:
            self.joint('ear'+b,'head',s*.08,1.58,0)
            self.joint('arm'+b,'chest',s*.207,1.32,0)
            self.joint('fore'+b,'arm'+b,s*.26,1.035,0)
            self.joint('hand'+b,'fore'+b,s*.27,.806,.04)
            self.joint('grip'+b,'hand'+b,s*.27,.73,.057)
            self.joint('leg'+b,'hips',s*.102,.86,0)
            self.joint('shin'+b,'leg'+b,s*.122,.475,0)
            self.joint('foot'+b,'shin'+b,s*.13,.113,0)

    def fit(self, pts):
        q = np.asarray(pts,dtype=float).copy()
        h = q[...,1]
        k = np.clip((h-1.39)/.06,0,1)
        q[...,0] *= self.wide+(self.head-self.wide)*k
        q[...,2] *= 1+(self.wide-1)*.65*(1-k)+(self.head-1)*k
        q[...,2] += k*(.041 if self.p.build=='elder' else .009)
        h += (h-1.435)*(self.head-1)*k
        return q*self.scale

    def joint(self,name,parent,x,y,z):
        self.bones[name] = (parent,self.fit([x,y,z]))

    def grid(self,pts,c,bone,tile=PLAIN,closed=True,uv=None,shade=1):
        rows, cols = pts.shape[:2]
        v,u = np.mgrid[0:rows,0:cols]
        if uv is None:
            uv = np.stack((u/(cols-1), v/(rows-1)), -1)
        if tile==PLAIN and isinstance(c,str) and c==self.p.skin:
            uv = .41+.11*uv
        atlas = (np.array([tile%4,tile//4])+.015+.97*uv)/4
        q = self.fit(pts)
        if isinstance(bone,str) and bone in ('head','earL','earR','hair'):
            factor = 1.29 if self.child else 1.045 if self.elder else 1
            pivot = np.array([0,1.46,0])
            offset = [0,-.032 if self.child else 0,.045 if self.elder else .018]
            q = ((pts-pivot)*factor+pivot+offset)*self.scale
        if closed:
            q[:,-1] = q[:,0]
        dx = np.gradient(q,axis=1)
        if closed:
            dx[:,0] = dx[:,-1] = (q[:,1]-q[:,-2])*.5
        normals = unit(np.cross(np.gradient(q,axis=0),dx))
        if tile==FACE:
            normals = unit(normals*.53+unit((pts-[0,1.57,-.01])*[1.3,.8,1])*.47)
        n = (v*cols+u)[:-1,:-1]
        faces = np.stack((n,n+cols,n+1,n+1,n+cols,n+cols+1),-1)
        color = np.broadcast_to(rgb(c),pts.shape) * np.broadcast_to(shade,u.shape)[...,None]
        j = np.zeros((rows,cols,4),dtype='u1')
        w = np.zeros_like(j)
        for row in range(rows):
            name = bone[row] if isinstance(bone,list) else bone
            if name in ('skirt','shawl'):
                continue
            a,b,t = (name,name,0) if isinstance(name,str) else name
            j[row,:,0] = list(self.bones).index(a)
            j[row,:,1] = list(self.bones).index(b)
            w[row,:,1] = round(t*255)
            w[row,:,0] = 255-w[row,:,1]
        if bone=='shawl':
            side = np.abs(pts[...,0])
            t = np.clip((side-.132)/.147,0,1)**1.65
            j[...,0] = list(self.bones).index('chest')
            j[...,1] = np.where(pts[...,0]<0,list(self.bones).index('armL'),list(self.bones).index('armR'))
            w[...,1] = np.round(t*223)
            w[...,0] = 255-w[...,1]
        if bone=='skirt':
            blend = np.clip((pts[...,0]+.079)/.158,0,1)
            weight = np.clip((.887-pts[...,1])/.125,0,1)
            # Kısa etekte dizin hareketi ön paneli yukarı çekmesin.
            weight *= 1-np.clip((pts[...,1]-.45)/.15,0,1)*.34
            knee = np.clip((.545-pts[...,1])/.129,0,1)
            for i,name in enumerate(('legL','legR','shinL','shinR')):
                j[:,:,i] = list(self.bones).index(name)
            weights = np.stack(((1-blend)*(1-knee),blend*(1-knee),(1-blend)*knee,blend*knee),-1)
            weight[knee>0] = 1
            j[weight<1,3] = 0
            weights *= weight[...,None]
            weights[...,3] += 1-weight
            w[:] = np.floor(weights*255)
            w[:,:,0] += (255-w.sum(axis=-1)).astype('u1')
        self.parts.append(([a.reshape(-1,a.shape[-1]) for a in (q,normals,atlas,color,j,w)],faces.ravel()))

    def drape(self,rows,c,bone,tile=PLAIN,n=12,arc=np.pi,fold=0,bias=0,expo=1):
        # Her kesit: yükseklik, yarı en, derinlik, x, z. Kesik paneller öne bakar.
        a = np.linspace(-arc,arc,n+1)[None,:]
        t = np.linspace(0,1,len(rows))[:,None]
        h,w,d,x,z = np.array([(*r,*([0]*(5-len(r)))) for r in rows]).T[:,:,None]
        pleat = np.sin(a*7+.4*np.sin(5*t)+.7)+.45*np.sin(11*a-2*t)
        def rounded(v):
            return np.sign(v)*abs(v)**expo
        r = 1+fold*pleat*(.45+.55*t)
        X = x+w*rounded(np.sin(a))*r
        Z = z+d*rounded(np.cos(a))*r
        Y = h+fold*.14*pleat*t+bias*t*np.sin(a)
        self.grid(np.stack((X,Y,Z),-1),c,bone,tile,arc==np.pi,shade=1+.75*fold*pleat)

    def sweep(self,rows,c,bone,tile=PLAIN,n=7,flat=1):
        path = np.array(rows)
        centers = path[:,:3]
        tangents = unit(np.gradient(centers,axis=0))
        ref = np.eye(3)[np.argmin(np.max(abs(tangents),axis=0))]
        side = np.zeros_like(tangents)
        side[0] = unit(np.cross(ref,tangents[0]))
        for i in range(1,len(side)):
            side[i] = unit(side[i-1]-np.dot(side[i-1],tangents[i])*tangents[i])
        up = np.cross(tangents,side)
        a = np.linspace(-np.pi,np.pi,n+1)[None,:,None]
        pts = centers[:,None]+path[:,None,3:4]*(side[:,None]*np.sin(a)+flat*up[:,None]*np.cos(a))
        self.grid(pts,c,bone,tile)

    def write(self,index):
        arrays = [np.vstack(v) for v in zip(*(a for a,_ in self.parts))]
        offsets = np.cumsum([0]+[len(a[0]) for a,_ in self.parts])
        indices = np.concatenate([i+o for (_,i),o in zip(self.parts,offsets)]).astype('<u2')
        pos,norm,uv,col,j,w = arrays
        ao = occlusion(pos,norm,indices)
        skin = (uv.max(axis=1)<.25)[:,None]
        col *= np.where(skin,.8+.29*ao,ao)
        packed = struct.pack('<I',len(pos))+pos.astype('<f4').tobytes()+np.hstack((norm,uv)).astype('<f4').tobytes()+indices.tobytes()
        # Köyde aynı anda görülen ilk dört kişi eski toplamın altında kalır.
        detail = dict(oda=7840,tibb=6600,pelda=8020,rukka=7110,dorun=8740,emeris=8740,bako=8740)
        limit = detail.get(self.p.id,7760)
        result = subprocess.check_output(['node',Path(__file__).with_name('lod.mjs'),str(limit)],input=packed)
        levels = []
        for limit in (9000,2000):
            count, = struct.unpack_from('<I',result)
            assert count <= limit*3, (self.p.id,count)
            levels.append(np.frombuffer(result,'<u2',count,4))
            result = result[4+count*2:]
        used, remap = np.unique(np.concatenate(levels),return_inverse=True)
        levels = np.split(remap.astype('<u2'),[len(levels[0])])
        buf,views,access = bytearray(),[],[]
        def add(data,typ,code,normalized=False,bounds=False):
            raw = data.tobytes()
            views.append(dict(buffer=0,byteOffset=len(buf),byteLength=len(raw)))
            if typ=='SCALAR':
                views[-1]['target']=34963
            if typ=='VEC3' and code==5120:
                views[-1]['byteStride']=4
            buf.extend(raw+b'\0'*(-len(raw)%4))
            acc = dict(bufferView=len(views)-1,componentType=code,count=len(data),type=typ)
            if normalized:
                acc['normalized']=True
            if bounds:
                acc.update(min=data.min(0).tolist(),max=data.max(0).tolist())
            access.append(acc)
            return len(access)-1
        xyz = (norm[used]*127).round().astype('i1')
        attrs = dict(POSITION=add(pos[used].astype('<f4'),'VEC3',5126,bounds=True),
                     NORMAL=add(np.pad(xyz,((0,0),(0,1))),'VEC3',5120,True),
                     TEXCOORD_0=add((uv[used]*65535).round().astype('<u2'),'VEC2',5123,True),
                     COLOR_0=add(np.pad(col[used].clip(0,255).astype('u1'),((0,0),(0,1)),constant_values=255),'VEC4',5121,True),
                     JOINTS_0=add(j[used],'VEC4',5121), WEIGHTS_0=add(w[used],'VEC4',5121,True))
        names = list(self.bones)
        nodes,roots,meshes = [],[0],[]
        inv = np.tile(np.eye(4,dtype='<f4'),(len(names),1,1))
        for i,(name,(parent,p)) in enumerate(self.bones.items()):
            inv[i,3,:3] = -p
            delta = p if not parent else p-self.bones[parent][1]
            nodes.append(dict(name=name,translation=delta.tolist()))
            if parent:
                nodes[names.index(parent)].setdefault('children',[]).append(i)
        skin = dict(inverseBindMatrices=add(inv,'MAT4',5126),joints=list(range(len(names))),skeleton=0)
        for i,idx in enumerate(levels):
            roots.append(len(nodes))
            nodes.append(dict(name=['near','far'][i],mesh=i,skin=0,extras=dict(face=index,tool=self.p.tool,skirt=float(self.p.hem))))
            meshes.append(dict(primitives=[dict(attributes=attrs,indices=add(idx,'SCALAR',5123))]))
        ext = ['KHR_mesh_quantization']
        gltf = dict(asset=dict(version='2.0'),extensionsUsed=ext,extensionsRequired=ext,scene=0,
                    scenes=[dict(nodes=roots)],nodes=nodes,meshes=meshes,skins=[skin],
                    buffers=[dict(byteLength=len(buf))],bufferViews=views,accessors=access)
        header = json.dumps(gltf,separators=(',',':')).encode()
        header += b' '*(-len(header)%4)
        data = struct.pack('<4sIII4s',b'glTF',2,len(header)+len(buf)+28,len(header),b'JSON')+header
        data += struct.pack('<I4s',len(buf),b'BIN\0')+buf
        output = OUT/(self.p.id+'.glb')
        output.write_bytes(data)
        subprocess.run(['node',Path(__file__).resolve().parents[1]/'kahraman2/sikistir.mjs',output],check=True)
        print(self.p.id, len(indices)//3,'->',*(len(idx)//3 for idx in levels),output.stat().st_size)