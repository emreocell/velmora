import json
import struct
from contextlib import contextmanager
from math import pi, sin, cos, tau, sqrt
from pathlib import Path
from random import Random

import bpy
import numpy as np
from mathutils import Vector as V, Matrix, geometry
from mathutils.bvhtree import BVHTree

SIZE = 2048
AO_DISTANCE = .72
VERTEX = struct.Struct('<3f3bx2H4B')
SMALL_BUDGET, BUILDING_BUDGET = 1500, 9000
LIME, ROCK, WOOD, REED, TILE, MOSS, LINEN, PAINT = range(8)
rng = Random(721)
r = rng.uniform
pick = rng.choice
sides = (-1, 1)


def begin(region):
    global OUT, atlas
    root = Path(__file__).resolve().parents[2] / 'public/models'
    OUT = root/'koy' if region == 'koy' else root/'bolge'/region
    OUT.mkdir(parents=True, exist_ok=True)
    rng.seed('boya:'+region)
    atlas = paint()
    rng.seed(721)


def paint():
    # Lif boyunca kat kat kuru fırça. Her bölmenin eni 512, boyu 1024.
    w, h = SIZE // 4, SIZE // 2
    colors = ('ffeacf', 'b2aba2', 'a46a46', 'efbb64', 'ec714b', 'a4ac42', 'fff4da', 'ffefdc')
    atlas = np.ones((SIZE, SIZE, 4), dtype='f')
    for k, tint in enumerate(colors):
        base = np.array(list(bytes.fromhex(tint)), dtype='f')
        a = np.zeros((h, w, 3), dtype='f')
        a[:] = base
        fiber = k == WOOD
        for length, width, value in [(210, 91, 29), (86, 38, 27), (46, 15, 23), (21, 8, 22)]:
            if fiber:
                width = max(1, width // 3)
                length *= 2
            if k == LINEN:
                value *= .48
            for _ in range(int(1.95*w*h/length/width)):
                x, y = rng.randrange(w), rng.randrange(h)
                l, d = int(r(.45, 1.65)*length), max(1, int(r(.5, 1.6)*width))
                slope = r(-.09, .09) if fiber else r(-1.4, .85)
                tone = r(-value, value)
                ink = base + tone*np.array([1.25, 1, .54]) + r(-value, value)*np.array([-.25, .1, .6])
                # Kesik uçlar, kıl aralıkları ve saydam sır.
                t = np.arange(l) / l
                j = np.arange(d)
                ix = (x + (slope*l*t).astype(int)[:, None] + j) % w
                iy = (y + np.arange(l)[:, None] + (j*.35).astype(int)) % h
                pressure = np.minimum(1, 6*t*(1-t))[:, None]
                stroke = pressure * np.array([r(.58, .9) for _ in j])
                a[iy, ix] += stroke[:, :, None] * (ink-a[iy, ix])
        y, x = np.mgrid[:h, :w]
        if fiber:
            grain = x + 4*np.sin(y/76 + x/23) + 1.2*np.sin(y/24+x/12)
            if k == WOOD:
                for _ in range(9):
                    radius = np.hypot(x-r(0,w), .38*(y-r(0,h)))
                    grain += 18*np.exp(-radius**2/180)
            val = 12*np.sin(grain*.36)+8*np.cos(grain*1.6+y*.03)+10*np.sin(grain*.09)
            a += val[:, :, None]*np.array([.82, .78, .62])
        if k == REED:
            # Saplar ayrı ayrı incelir, uçlarda gölgeli demetler oluşturur.
            strand = x + 7*np.sin(y/275+x/57) + 2*np.cos(y/149+x/23)
            pressure = np.sin(strand*.63+y*.009) + np.cos(strand*1.43-y*.014)
            gold = pressure*19 + 13*np.cos(strand*.133) - 27*(pressure < -1.27)
            a += (gold - 37*np.exp(-y/163))[:,:,None]*[1,1,.69]
        if k == TILE:
            clay = -53*np.exp(-y/202) + 26*np.exp(-((y-955)/29)**2)
            a += clay[:,:,None]*[1,.82,.52]
        contrast = (1.7, 2, 1, 1.21, 1.2, 1.65, .81, .76)[k]
        a = base + (a-base)*contrast
        row, col = divmod(k, 4)
        if k != REED:
            # Büyük fırça lekelerini koruyup yüksek frekansları süz.
            a = a.reshape(h//4,4,w//4,4,3).mean(axis=(1,3)).repeat(4,0).repeat(4,1)
        atlas[row*h:(row+1)*h, col*w:(col+1)*w, :3] = np.clip(a/255, 0, 1)
    img = bpy.data.images.new('Koy', width=SIZE, height=SIZE)
    img.pixels.foreach_set(atlas[::-1].flatten())
    scene = bpy.context.scene
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 13 if OUT.name == 'koy' else 31
    path = Path(__file__).resolve().parents[2] / 'shots' / (OUT.name+'.jpg')
    path.parent.mkdir(exist_ok=True)
    img.save_render(str(path), scene=scene)
    data = path.read_bytes()
    path.unlink()
    print('Atlas', len(data))
    return data


frame = Matrix.Identity(4)
parts = {}
active = 'govde'


@contextmanager
def at(p, angle=0, axis='Y'):
    global frame
    old = frame
    frame = old @ Matrix.Translation(p) @ Matrix.Rotation(angle, 4, axis)
    try:
        yield
    finally:
        frame = old


def node(name='govde', center=(0, 0, 0)):
    global active
    active = name
    parts.setdefault(name, (V(center), []))


def tone(c='ffffff', power=1):
    return V([(v/255)**2.2*power for v in bytes.fromhex(c)])


def face(points, mat, color, uv=None):
    node(active)
    loc, faces = parts[active]
    pts = [frame @ V(p) - loc for p in points]
    if active == 'govde':
        for p in pts:
            if p.y < .012:
                p.y = 0
    if uv is None:
        origin = pts[0]
        direction = max((b-a for a, b in zip(pts, pts[1:]+pts[:1])), key=lambda v:v.length)
        direction.normalize()
        across = geometry.normal(*pts[:3]).cross(direction)
        uv = [((p-origin).dot(across), (p-origin).dot(direction)) for p in pts]
        u, v = zip(*uv)
        scale = min(.82/max(.001, max(u)-min(u)), 1.68/max(.001, max(v)-min(v)),
                    1.4 if mat == WOOD else .65)
        dx, dy = r(.03, .96-(max(u)-min(u))*scale), r(.03, .96-(max(v)-min(v))*scale/2)
        uv = [(dx+(a-min(u))*scale, dy+(b-min(v))*scale/2) for a,b in uv]
    coords = [((mat%4+u)/4, (mat//4+v)/2) for u,v in uv]
    faces.append((pts, coords, color))


# Dörtgenleri aynı köşe verisiyle indeksle. Renk, Blender BVH ile ölçülen yakın örtülmeyi içerir.
def primitive(faces):
    raw = [v for points, _, _ in faces for v in points]
    indices, start = [], 0
    for points, _, _ in faces:
        indices.append(list(range(start, start+len(points))))
        start += len(points)
    tree = BVHTree.FromPolygons(raw, indices)
    vertices, tris = bytearray(), []
    cliff = OUT.name == 'windteeth' and max(p.y for p in raw)>11
    # Pahlarda geniş komşu yüzün ağırlığı daha yüksek.
    neighbours = {}
    for pts, _, _ in faces:
        n = geometry.normal(pts)
        weight = sqrt(sum(geometry.area_tri(pts[0],a,b) for a,b in zip(pts[1:],pts[2:])))
        for p in pts:
            neighbours.setdefault(tuple(p), []).append((n,weight))
    for (points, uv, color), ids in zip(faces, indices):
        normal = geometry.normal(points)
        tangent = normal.orthogonal().normalized()
        side = normal.cross(tangent)
        rays = [(normal*.62 + tangent*cos(a) + side*sin(a)).normalized() for a in (0,1.25,2.5,3.75,5)]
        mid = sum(points,V())/len(points)
        for p, (u,v) in zip(points, uv):
            start = p.lerp(mid, .065)+normal*.013
            ao = sum(1-(tree.ray_cast(start, ray, AO_DISTANCE)[3] or AO_DISTANCE)/AO_DISTANCE for ray in rays)/len(rays)
            group = neighbours[tuple(p)]
            smooth = sum((n*w for n,w in group if n.dot(normal) > -.28),V()).normalized()
            n = normal.lerp(smooth,.79 if len(group)>2 else .94).normalized()
            if not n.length:
                n = V((0,1,0))
            warmth = n.y*.13 + .05*sin(3*p.x+p.y)
            shade = color*r(.94,1.05)*(1-.76*ao)
            shade.x *= 1+warmth
            shade.z *= 1-warmth
            if cliff:
                mist = max(0,1-p.y/14)
                shade.x *= 1-.43*mist
                shade.y *= 1-.24*mist
            shade.z += .035*ao
            rgb = [round(max(0,min(1,x))*255) for x in shade]
            vertices.extend(VERTEX.pack(*p, *(round(v*127) for v in n), round(u*65535), round(v*65535), *rgb, 255))
        for i in range(2,len(ids)):
            if geometry.area_tri(points[0],points[i-1],points[i])>1e-10:
                tris.extend((ids[0],ids[i-1],ids[i]))
    return vertices, tris, [list(map(f, zip(*raw))) for f in (min,max)]


def walk(x,z,y,w,d,dy=0,dx=0):
    with at((x,y,z)):
        node('col_zemin')
        face([(i*w/2,(j*dy+i*dx)/2,j*d/2) for i,j in [(-1,-1),(-1,1),(1,1),(1,-1)]],ROCK,tone())
        node()


dimensions = {}


def save(name, limit=SMALL_BUDGET):
    global active
    data, views, acc, meshes, nodes = bytearray(), [], [], [], []
    def view(buf, **kwargs):
        views.append(dict(buffer=0, byteOffset=len(data), byteLength=len(buf), **kwargs))
        data.extend(buf)
        data.extend(bytes(-len(data)%4))
        return len(views)-1

    def accessor(buffer, offset, component, count, kind, **kwargs):
        acc.append(dict(bufferView=buffer, byteOffset=offset, componentType=component,
                        count=count, type=kind, **kwargs))
        return len(acc)-1

    total = 0
    if name in dimensions:
        bounds = zip(*(p+loc for label,(loc,faces) in parts.items() if not label.startswith('col_')
                       for points,_,_ in faces for p in points))
        scale = V([d/(max(axis)-min(axis)) for axis,d in zip(bounds,dimensions[name])])
        for loc,faces in parts.values():
            loc *= scale
            for points,_,_ in faces:
                for p in points:
                    p *= scale
    if not any(k.startswith('col_') for k in parts):
        # Küçük nesnelerin en geniş üst yüzeyi.
        def area(f):
            pts = f[0]
            if geometry.normal(pts).y < .74:
                return 0
            return sum(geometry.area_tri(pts[0],a,b) for a,b in zip(pts[1:],pts[2:]))
        pos,(pts,uv,color) = max(((p,f) for p,faces in parts.values() for f in faces),
                                 key=lambda item: area(item[1]))
        node('col_ust')
        parts[active][1].append(([p+pos for p in pts],uv,color))
        node()
    base = min(p.y+loc.y for label,(loc,faces) in parts.items() if not label.startswith('col_')
               for pts,_,_ in faces for p in pts)
    for label, (pos, faces) in parts.items():
        obj = dict(name=label, translation=list(pos))
        if OUT.name != 'koy':
            obj['translation'][1] -= base
        nodes.append(obj)
        if not faces:
            continue
        verts, tri, bounds = primitive(faces)
        total += len(tri)//3
        vb, count = view(verts, byteStride=VERTEX.size), len(verts)//VERTEX.size
        attrs = dict(POSITION=accessor(vb,0,5126,count,'VEC3',min=bounds[0],max=bounds[1]),
                     NORMAL=accessor(vb,12,5120,count,'VEC3',normalized=True),
                     TEXCOORD_0=accessor(vb,16,5123,count,'VEC2',normalized=True),
                     COLOR_0=accessor(vb,20,5121,count,'VEC4',normalized=True))
        ib = view(struct.pack(f'<{len(tri)}H',*tri))
        obj['mesh'] = len(meshes)
        meshes.append(dict(primitives=[dict(attributes=attrs,indices=accessor(ib,0,5123,len(tri),'SCALAR'),material=0)]))
    material = dict(doubleSided=True, pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=1))
    doc = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))],
               nodes=nodes, meshes=meshes, materials=[material], textures=[dict(source=0)],
               images=[dict(bufferView=view(atlas),mimeType='image/jpeg')],
               buffers=[dict(byteLength=len(data))],bufferViews=views,accessors=acc)
    doc['extensionsUsed'] = doc['extensionsRequired'] = ['KHR_mesh_quantization']
    header = json.dumps(doc, separators=(',',':')).encode()
    header += b' '*(-len(header)%4)
    length = 28+len(header)+len(data)
    print(name, total, length)
    assert total<=limit and length<=1_500_000, name
    glb = struct.pack('<4sIII4s',b'glTF',2,length,len(header),b'JSON')+header
    (OUT/(name+'.glb')).write_bytes(glb+struct.pack('<I4s',len(data),b'BIN')+data)
    parts.clear()
    active = 'govde'


OAK, DARK, METAL, GOLD = 'd6b095', '896879', '474257', 'ffc554'
PINK, WHITE = 'ff4764', 'fffefa'


def skin(rings, mat, color, caps=True):
    if caps:
        face(rings[0], mat, color*.69)
        face(rings[-1][::-1], mat, color*1.09)
    for a,b in zip(rings,rings[1:]):
        for i in range(len(a)):
            face([a[i-1],b[i-1],b[i],a[i]],mat,color*r(.969,1.026))


def block(p, dims, mat=WOOD, c=WHITE, bevel=0, warp=.027):
    x,y,z = p
    a,b,d = [s/2 for s in dims]
    cut = min(a,d)*bevel
    shape = [(-a,-d),(a,-d),(a,d),(-a,d)]
    if cut:
        shape = [(-a+cut,-d),(a-cut,-d),(a,-d+cut),(a,d-cut),
                 (a-cut,d),(-a+cut,d),(-a,d-cut),(-a,-d+cut)]
    noise = min(dims)*warp
    rings = [[(x+i+r(-noise,noise), y+s*b+r(-noise,noise), z+j+r(-noise,noise))
              for i,j in shape] for s in sides]
    skin(rings, mat, tone(c,r(.89,1.06)))


def beam(a,b,w,d=None,c=OAK,bevel=0,mat=WOOD):
    global frame
    old = frame
    v = V(b)-V(a)
    frame = frame @ Matrix.Translation((V(a)+V(b))/2) @ V((0,1,0)).rotation_difference(v).to_matrix().to_4x4()
    block((0,0,0),(w,v.length,d or w),mat,c,bevel)
    frame = old


def lathe(p, profile, mat=WOOD, c=WHITE, n=10, caps=True, wobble=.025):
    x,y,z = p
    angles = [i*tau/n for i in range(n)]
    rings = [[(x+cos(a)*radius*r(1-wobble,1+wobble), y+h, z+sin(a)*radius*r(1-wobble,1+wobble))
              for a in angles] for h,radius in profile]
    skin(rings,mat,tone(c),caps)


def tuft(p,size,mat=MOSS,c=WHITE,n=5):
    x,y,z=p
    w,h,d=size
    if mat == MOSS:
        for i in range(n):
            a = tau*i/n
            u,v = w*cos(a),d*sin(a)
            tip = (x+u,y+h*r(.23,1),z+v)
            leaf = tone(pick(['b8c14b','89a443','50744c','d6cb59']))
            face([(x,y-.67*h,z),(x+u*.61-v*.54,y,z+v*.6+u*.42),tip,
                  (x+u*.5+v*.38,y+h*.49,z+v*.58-u*.33)],PAINT,leaf)
        return
    ring = [(x+w*cos(i*tau/n)*r(.76,1.15),y+h*r(-.24,.24),z+d*sin(i*tau/n)) for i in range(n)]
    color=tone(c,r(.79,1.11))
    for i in range(n):
        face([ring[i-1],(x+.16*w,y+h,z),ring[i]],mat,color)
        face([ring[i],(x,y-h*.73,z),ring[i-1]],mat,color*.6)


def stone(p,dims,c=None):
    block(p,dims,ROCK,c or pick(['fff0da','f4eeff','ddd6e9','eac3aa','fffdf2']),r(.29,.65),.105)


def boulder(p,dims):
    x,y,z = p
    w,h,d = (v/2 for v in dims)
    corners = [(-.69,-1),(.69,-1),(1,-.55),(1,.61),(.64,1),(-.58,1),(-1,.67),(-1,-.55)]
    rings = [[(x+w*(a*scale+r(-.085,.085)),y+h*(b+r(-.118,.118)),z+d*(c*scale+r(-.07,.07)))
              for a,c in corners] for b,scale in [(-1,.91),(.47,1),(1,.83)]]
    skin(rings,ROCK,tone(pick(['fff2d9','f4eeff','c8c3dd','eac3aa','fffdf2'])))


def bloom(x,y,z,c):
    for i in range(5):
        a=i*tau/5
        def petal(angle):
            return (x+.093*cos(angle),y+.082*sin(angle),z+r(-.03,.029))
        face([(x,y,z),petal(a-.66),petal(a+.66)],PAINT,tone(c,r(.82,1.2)))
    tuft((x,y,z+.018),(.033,.032,.024),PAINT,GOLD,3)


def vine(x,y,z,n):
    for i in range(n):
        a=x+.17*sin(i*.67)
        b=y-i*.123
        for j in range(9):
            u=a+r(-.23,.23)
            v=b+r(-.138,.122)
            w=z+r(.02,.25)
            dx=r(-.153,.176)
            leaf=tone(pick(['668233','899c49','acc345','426738']))
            face([(a,b,z),(u-.084,v,w),(u+dx,v-.157,w+.063),(u+.084,v+.036,w)],PAINT,leaf)
        if i%2:
            bloom(a+.1,b,z+.279,pick([GOLD,PINK,WHITE]))


def garden(x,y,z,count=9):
    block((x,y,z),(1.28,.24,.33),WOOD,'ec995f',.26)
    block((x,y+.103,z),(1.37,.075,.39),WOOD,OAK)
    for i in range(count):
        a=x+r(-.57,.57)
        b=y+r(.12,.32)
        tuft((a,b,z+.08),(.19,.16,.18))
        bloom(a,b+.11,z+.23,pick([PINK,'ff8e72',GOLD,WHITE]))


def pane(x,y,z,flowers=False,shutters=False):
    # Söve derinliğinde raf, arka duvar, perde ve kandil
    with at((x,y,z)):
        block((0,0,.02),(1.04,1.28,.09),PAINT,'423049')
        block((.21,-.23,.086),(.47,.45,.04),PAINT,'c67234')
        for s in sides:
            block((s*.52,0,.16),(.1,1.32,.32),WOOD,OAK)
            block((0,s*.62,.16),(1.22,.12,.4),WOOD)
            beam((s*.41,-.54,.137),(s*.29,.56,.13),.18,.048,'ffd69d',0,LINEN)
            if shutters:
                block((s*.831,.015,.126),(.45,1.18,.09),WOOD,'69dfdb')
                for h in sides:
                    block((s*.83,h*.4,.19),(.455,.08,.05),WOOD,OAK)
        block((0,-.32,.18),(.91,.05,.23),WOOD)
        lathe((-.21,-.31,.19),[(0,.08),(.16,.105),(.23,.053)],PAINT,'84bdbe',6)
        block((0,0,.285),(.059,1.16,.062))
        block((0,.12,.286),(.96,.054,.06))
        if flowers:
            garden(0,-.71,.35)


def door(x,z):
    with at((x,0,z)):
        block((0,1.12,.038),(1.48,2.24,.12),WOOD,DARK)
        for i in range(-3,4):
            block((i*.174,1.12,.123),(.165,2.08,.095),WOOD,'d68b65',.18)
        for s in sides:
            beam((s*.69,.05,.18),(s*.73,2.32,.18),.175,.21,OAK,.28)
            block((-.27,1.08+s*.65,.194),(.7,.091,.063),PAINT,METAL)
        block((0,2.27,.16),(1.83,.2,.32),WOOD,OAK,.24)
        tuft((.44,1.04,.242),(.08,.081,.085),PAINT,GOLD)
        stone((0,.075,.39),(1.73,.16,.77))


def roof(w,d,h,rise,mat,rows,cols,lean=0):
    # Örtü katları mahyaya bindirilir. Her kiremit veya demet bir kavis taşır.
    straw = mat == REED
    thick = .35 if straw else .14
    def point(s,u,v,lift=0):
        sag = (1-u*u)*min(.29,d*.116)
        return V((lean*(1-v)+s*w*v,h+rise*(1-v)-sag-.17*sin(pi*v)+lift,u*d))
    for s in sides:
        for end in sides:
            for j in range(3):
                beam(point(s,end,j/3),point(s,end,(j+1)/3),.205,.21,OAK,.32)
        for j in range(4):
            beam(point(s,j/2-1,1),point(s,(j+1)/2-1,1),.19,.24,DARK)
        for i in range(cols):
            a,b = i*2/cols-1,(i+1)*2/cols-1
            for j in range(rows):
                start = (j-(.52 if straw else .23))/rows if j else -.014
                end = (j+1+(r(-.049,.076) if j==rows-1 else r(-.18,.22) if straw else r(-.085,.11)))/rows
                color = tone(pick(['fffdf0','ffedd6','edcbad','f3dfd7','e2c4c6']),r(.93,1.1))
                crest = r(.049,.125) if straw else r(.082,.11)
                lip = r(.041,.093)
                p,q = [],[]
                for u,dy in [(a,0),((a+b)/2,crest),(b,0)]:
                    p.append(point(s,u,start,thick+dy))
                    q.append(point(s,u,end,thick+dy+lip))
                u0 = r(.04,.5)
                for k in range(2):
                    start_u = u0+k*.21
                    end_u = start_u+.21
                    corners = [p[k],p[k+1],q[k+1],q[k]]
                    coords = [(start_u,.04),(end_u,.04),(end_u,.97),(start_u,.97)]
                    face(corners[::s],mat,color,coords[::s])
                low = [point(s,u,end,-.018 if j==rows-1 else thick*.22) for u in (a,b)]
                face([q[0],q[1],q[2],low[1],low[0]],mat,color*.68)
                if straw:
                    if j == rows-1:
                        face([low[0],low[1],point(s,b,.91),point(s,a,.91)],REED,color*.62)
                    for _ in range(17):
                        t=r(.05,.95)
                        k = int(2*t)
                        root = q[k].lerp(q[k+1],t*2-k)
                        tip = root+V((s*r(.03,.24),-r(.05,.23),r(-.053,.053)))
                        back = root.lerp(p[k].lerp(p[k+1],t*2-k),r(.1,.51))
                        back.y += .012
                        face([back-V((0,0,.032)),back+V((0,0,.032)),tip],
                             REED,tone(pick([WHITE,'ffd275','f1dabe','edd793'])))
                if i in (0,cols-1):
                    k = 0 if i==0 else 1
                    face([p[k*2],q[k*2],low[k],point(s,(a,b)[k],start,-.05)],mat,color*.73)
        for j in range(4):
            a,b = j/2-1,j/2-.5
            face([point(s,a,0),point(s,a,1),point(s,b,1),point(s,b,0)],WOOD,tone(DARK))
    if straw:
        rings = [[point(1,i*2/cols-1,0,thick)+V((.32*cos(a*pi/5),.28*sin(a*pi/5),0))
                  for a in range(10)] for i in range(cols+1)]
        skin(rings,mat,tone())
        return
    for i in range(cols//2):
        a,b = 4*i/cols-1,4*(i+1)/cols-1
        beam(point(1,a,0,thick),point(1,b,0,thick),thick+.21,thick+.21,WHITE,.47,mat)


def arch(radius,thick,depth,height,n,stretch):
    for i in range(n):
        def arc(k,z):
            a=(i+k)*pi/n
            return [(cos(a)*rad,height+sin(a)*stretch*rad,z) for rad in (radius,radius+thick)]
        rings=[]
        for s in sides:
            z=s*depth*.5*r(.96,1.04)
            a,b=arc(0,z),arc(1,z)
            rings.append([a[0],a[1],b[1],b[0]])
        skin(rings,ROCK,tone(pick([WHITE,'f6e2cd','dcced6'])))

def stair(count, width, tread, rise, mat=ROCK):
    for i in range(count):
        h = rise*(i+1)
        z = (count/2-.5-i)*tread
        block((0,h/2,z),(width,h,tread+.02),mat,WHITE,.085,.026)
        block((0,h-.055,z+.032),(width+.09,.11,tread+.048),mat,'fff4dc',.17)
        walk(0,z,h,width,tread)


def cable(points,width=.036,c='d9ac79',mat=PAINT):
    for a,b in zip(points,points[1:]):
        beam(a,b,width,c=c,mat=mat)


def hull(length,width,height,c,n):
    # Omurgadan küpeşteye doğru genişleyen bordalar.
    def edge(i,band,s):
        u = 2*i/n-1
        y = band/5
        w = width*(.48+.52*y)*(1-abs(u)**2.15)
        return (s*w,height*(y+.31*u**4),length*u*(.43+.07*y))
    for s in sides:
        for i in range(n):
            for j in range(5):
                color = (DARK,OAK,c,c,GOLD)[j]
                pts = [edge(i,j,s),edge(i,j+1,s),edge(i+1,j+1,s),edge(i+1,j,s)]
                face(pts[::s],WOOD if j<2 else PAINT,tone(color,r(.84,1.06)))
            beam(edge(i,5,s),edge(i+1,5,s),.082,c=OAK)
        beam(edge(0,0,s),edge(0,5,s),.13)
        beam(edge(n,0,s),edge(n,5,s),.13)
    node('col_guverte')
    for i in range(n):
        face([edge(i,4,-1),edge(i+1,4,-1),edge(i+1,4,1),edge(i,4,1)],WOOD,tone())
    node()
    for i in range(n):
        face([edge(i,4,-1),edge(i+1,4,-1),edge(i+1,4,1),edge(i,4,1)],WOOD,tone(WHITE,r(.78,1)))
        face([edge(i,0,-1),edge(i+1,0,-1),edge(i+1,0,1),edge(i,0,1)],WOOD,tone(DARK))

def crag(x,z,h,w,d,c=WHITE,lean=0,n=9,plates=False):
    # Damar boyunca süren yarıklar, üstte kırılıp daralan katmanlar.
    rim = [(tau*i/n+r(-.13,.13),r(.79,1.19)) for i in range(n)]
    rings = []
    for y,k in [(0,1.14),(.24,1.04),(.68,.93),(.93,.89),(1,.77)]:
        ring = []
        for a,f in rim:
            u = f*k*r(.93,1.08)
            ring.append((x+lean*y+w*cos(a)*u,y*h+h*r(-.034,.034),z+d*sin(a)*u))
        rings.append(ring)
    if plates:
        skin(rings[:-1],ROCK,tone(c),False)
        cap = [V(p)+V((0,.11,0)) for p in rings[-1]]
        skin([rings[-2],cap],PAINT,tone('e8f6ff'),False)
        face(cap[::-1],PAINT,tone('ecfaff'))
        for i in range(0,n,3):
            a = V(rings[-2][i])
            b = a.lerp(V(rings[-2][i-1]),.14)
            tip = a.lerp(V(rings[-3][i]),.76)
            offset = V((a.x-x-lean,0,a.z-z)).normalized()*.035
            face([a,b,tip+offset],PAINT,tone('cef6ff'))
        return
    skin(rings,ROCK,tone(c))


def branch(path,mat,c,n=8,grain=.08):
    # Ortak teğet düzleminde taşınan kesitler.
    points = [V(p[:3]) for p in path]
    seam = V((0,0,1))
    rings = []
    for j,p in enumerate(points):
        axis = (points[min(j+1,len(path)-1)]-points[max(0,j-1)]).normalized()
        if abs(axis.dot(seam))>.99:
            seam = axis.orthogonal()
        across = axis.cross(seam).normalized()
        seam = across.cross(axis).normalized()
        ring = []
        for i in range(n):
            a = tau*i/n
            ring.append(p+(across*cos(a)+seam*sin(a))*path[j][3]*r(1-grain,1+grain))
        rings.append(ring)
    skin(rings,mat,tone(c))

def tent(c,trim):
    for s in sides:
        beam((0,0,s*1.61),(0,2.68,s*1.61),.14)
        for j in range(8):
            for k in range(4):
                def cover(u,v):
                    a,b = (j+u)/8,(k+v)/4
                    return (s*(.028+1.91*b-.16*sin(pi*b)),2.61-2.57*b-.23*sin(pi*a)+.06*sin(13*a),
                            (a-.5)*3.68+.06*cos(pi*b))
                face([cover(0,0),cover(1,0),cover(1,1),cover(0,1)],LINEN,tone(trim if j in (0,7) else c))
        for end in sides:
            face([(0,2.59,1.77*end),(s*1.94,.06,1.77*end),
                  (s*(.69 if end==1 else .01),.01,1.82*end)],LINEN,tone(c))
            cable([(s*.19,2.29,1.76*end),(s*1.69,1.21,2.02*end),(s*2.49,0,2.31*end)])
            beam((s*2.49,0,2.31*end),(s*2.56,.28,2.38*end),.093)
    beam((0,2.58,-2.16),(0,2.61,2.16),.16)
    walk(0,0,.018,3.71,3.49)
