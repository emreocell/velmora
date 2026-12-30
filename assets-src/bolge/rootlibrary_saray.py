"""Ada avlusu. +Z giriş yolu, merkez Kök Ana, kat yüksekliği metre."""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ortak'))
import boya
from boya import (V, pi, tau, sin, cos, struct, json, rng, r, pick, sides,
                  tone, at, node, face, block, lathe, branch, beam, skin,
                  ROCK, PAINT, WOOD, LINEN, GOLD, DARK, OAK, METAL)

boya.begin('rootlibrary')
IVORY, GREY, SHALE = 'fff0cf', 'c9c5ab', '808285'
BARK = '958577'
FLOOR, BAY = 6, 8
boxes = []
lights = []


def solid(x, z, width, depth, low, high):
    boxes.append([boya.frame @ V((x+s*width/2, y, z+s*depth/2))
                  for s,y in zip(sides, (low,high))])


def wash(verts,label):
    # Fenerlerin uzak çizimde de kalan bal rengi ve taştaki serin dip.
    np = boya.np
    stride = boya.VERTEX.size
    pos = np.ndarray((len(verts)//stride,3),'<f4',verts,0,(stride,4))
    ink = np.ndarray(pos.shape,'u1',verts,20,(stride,1))
    normal = np.ndarray(pos.shape,'i1',verts,12,(stride,1))
    x,y,z = pos.T
    shade = ink.astype('f')
    if label=='kure':
        radial = pos-[0,1.17,0]
        normal[:] = radial*(127/np.linalg.norm(radial,axis=1,keepdims=True))
        return
    if label=='cam':
        shade *= np.clip(.84+normal[:,1:2]/260+normal[:,:1]/310,.25,1.16)
    if label=='dallar':
        # Kabukta yanal yosun, uzun sıcak-soğuk renk lekeleri.
        d = np.sin(x*1.9+np.cos(y*.88)+np.sin(z*2.3))*.21 + normal[:,1]/310
        shade *= (1+d[:,None])
        shade += np.maximum(0,d[:,None])*[15,50,6]
    else:
        rim = np.clip(np.sin(x*.81+z*.83+y*.31)*.19+normal[:,0]/430,-.25,.31)
        shade *= 1+rim[:,None]*[1.1,.78,.44]
    fall = np.zeros_like(y)
    for p in lights:
        fall = np.maximum(fall,1/(1+((x-p.x)**2+(y-p.y)**2+(z-p.z)**2)*.45))
    strength = [.62,.41,.08] if label in ('gecit','ciltler') else [2.1,.91,.04]
    shade *= 1+fall[:,None]*strength
    ink[:] = np.clip(shade,0,255)


# Ormandaki dev meşenin yaprak, sarkık dal ve sarmaşık gözleri.
LEAF, TRAIL, IVY = 3, 4, 7
cards, fibres, bark_index = [], [], []


def spray(center, normal, width, height, color, tile=LEAF, tilt=0):
    # Aynı kümenin kartları farklı yönlere açılır, ışığı ortak bir kubbeden alır.
    angle = r(0,tau)
    right = V((cos(angle),0,sin(angle)))
    up = V((-sin(angle)*sin(tilt),cos(tilt),cos(angle)*sin(tilt)))
    corners = []
    for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]:
        p = center + right*(width*x*.5) + up*(height*y*.5)
        n = (normal + (right*x+up*y)*.39).normalized()
        uv = ((tile%4+.5+x*.493)/4, (1-tile//4+.5+y*.493)/2)
        corners.append((p,n,uv,color*(1+y*.16)))
    cards.append(corners)


def packed(vertices,tri):
    verts,points = bytearray(),[]
    for p,n,uv,c in vertices:
        points.append(p)
        verts.extend(boya.VERTEX.pack(*p, *(round(v*127) for v in n),
                     *(round(u*65535) for u in uv), *(min(255,round(x*255)) for x in c), 255))
    return verts,tri,[list(map(f,zip(*points))) for f in (min,max)]


def stone_vertices(verts,tri):
    # Komşu taş yüzlerinin ortak köşelerini birleştir. Keskin kenarlarda normal ayrıdır.
    np = boya.np
    stride = boya.VERTEX.size
    p = np.ndarray((len(verts)//stride,3),'<f4',verts,0,(stride,4))
    n = np.ndarray(p.shape,'i1',verts,12,(stride,1))
    uv = np.ndarray((len(p),2),'<u2',verts,16,(stride,2))
    uv[:] = (.5+.448*np.sin(p[:,[0,1]]*1.48+p[:,2:3]*[1.15,.33])+[ROCK,0])*[16383,32767]
    keys = np.hstack((p,np.rint(n/80)))
    _,first,index = np.unique(keys,axis=0,return_index=True,return_inverse=True)
    data = np.frombuffer(verts,'u1').reshape(-1,stride)
    return data[first].tobytes(),index.reshape(-1)[tri]


def export(name, budget, base=0):
    # Büyük örgüleri 16 bit indeksli parçalara böl. Katalog col_ sınırlarını okur.
    data, views, accessors, nodes, meshes = bytearray(), [], [], [], []

    def chunk(buf, **kwargs):
        views.append(dict(buffer=0, byteOffset=len(data), byteLength=len(buf), **kwargs))
        data.extend(buf)
        data.extend(bytes(-len(data)%4))
        return len(views)-1

    def attr(view, count, kind, component, offset=0, **kw):
        accessors.append(dict(bufferView=view, byteOffset=offset, componentType=component,
                              count=count, type=kind, **kw))
        return len(accessors)-1

    def mesh(label, pos, indices, location):
        nodes.append(dict(name=label, mesh=len(meshes), translation=list(location)))
        meshes.append(dict(primitives=[dict(attributes=pos, indices=indices, material=0)]))

    total = 0
    shift = V((0,-base,0))
    if fibres:
        node('lif')
    if cards:
        node('cloth_yaprak')
    for label,(origin,faces) in boya.parts.items():
        if label=='cloth_yaprak':
            verts,tri,bounds = packed((v for q in cards for v in q),
                                      [4*i+j for i in range(len(cards)) for j in (0,1,2,0,2,3)])
            cards.clear()
        elif label=='lif':
            verts,tri,bounds = packed(fibres,bark_index.copy())
            fibres.clear()
            bark_index.clear()
        elif faces:
            verts, tri, bounds = boya.primitive(faces)
            wash(verts,label)
            if label in ('alt','ust'):
                verts,tri = stone_vertices(verts,tri)
        else:
            continue
        count = len(verts)//boya.VERTEX.size
        assert count < 65536, (label, count)
        vb = chunk(verts, byteStride=boya.VERTEX.size)
        attrs = dict(POSITION=attr(vb,count,'VEC3',5126,min=bounds[0],max=bounds[1]),
                     NORMAL=attr(vb,count,'VEC3',5120,12,normalized=True),
                     TEXCOORD_0=attr(vb,count,'VEC2',5123,16,normalized=True),
                     COLOR_0=attr(vb,count,'VEC4',5121,20,normalized=True))
        ib = chunk(struct.pack(f'<{len(tri)}H',*tri))
        mesh(label, attrs, attr(ib,len(tri),'SCALAR',5123), origin+shift)
        total += len(tri)//3

    corners = [(i&1, i>>1&1, i>>2&1) for i in range(8)]
    cube = [0,1,3,0,3,2,4,6,7,4,7,5,0,4,5,0,5,1,2,3,7,2,7,6,0,2,6,0,6,4,1,5,7,1,7,3]
    ib = attr(chunk(struct.pack('<36H', *cube)),36,'SCALAR',5123)
    for i,(a,b) in enumerate(boxes):
        lo,hi = [list(map(f,zip(a,b))) for f in (min,max)]
        vb = chunk(struct.pack('<24f', *[(lo,hi)[k][j] for p in corners for j,k in enumerate(p)]))
        mesh(f'col_{i}',dict(POSITION=attr(vb,8,'VEC3',5126,min=lo,max=hi)),ib,shift)
    for i,p in enumerate(lights):
        nodes.append(dict(name=f'light_{i}',translation=list(p+shift)))
    material = dict(doubleSided=True,pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),
                                                             metallicFactor=0,roughnessFactor=1))
    doc = dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=list(range(len(nodes))))],
               nodes=nodes,meshes=meshes,materials=[material],textures=[dict(source=0)],
               images=[dict(bufferView=chunk(boya.atlas),mimeType='image/jpeg')],
               buffers=[dict(byteLength=len(data))],bufferViews=views,accessors=accessors)
    doc['extensionsUsed'] = doc['extensionsRequired'] = ['KHR_mesh_quantization']
    header = json.dumps(doc,separators=(',',':')).encode()
    header += b' '*(-len(header)%4)
    length = 28+len(header)+len(data)
    print(name,total,'+',len(boxes)*12,length)
    assert total+len(boxes)*12 <= budget and length <= 3_000_000
    glb = struct.pack('<4sIII4s',b'glTF',2,length,len(header),b'JSON')+header
    (boya.OUT/(name+'.glb')).write_bytes(glb+struct.pack('<I4s',len(data),b'BIN')+data)
    boya.parts.clear()
    boxes.clear()
    lights.clear()


def pier(x,z,y,h):
    with at((x,y,z)):
        neck = h*.51
        lathe((0,0,0),[(0,.86),(.32,.83),(.52,.68),(neck-.54,.55), (neck-.49,.64),(neck-.39,.55),
                       (neck-.25,.64),(neck,.87),(neck+.16,.85)], ROCK,IVORY,8)
        for s in sides:
            lathe((s*.42,0,.38),[(.28,.22),(.64,.185),(neck-.32,.14),(neck,.29)],ROCK,IVORY,5)
        solid(0,0,1.2,1.2,0,neck+.4)


def masonry(point,h):
    # Üçgen alınlığa daralarak oturan şaşırtmalı taş sıraları.
    for row in range(2,7):
        bottom = point(row,0,0)[1]
        top = h-.12 if row==6 else point(row+1,0,0)[1]
        left = point(row-.08,0,0)[0]
        edge = point(0,0,0)[0]
        span = edge-left
        cuts = [0,.45+.18*(row%2),1] if row>=4 else [0,1]
        for a,b in zip(cuts,cuts[1:]):
            u,v = left+span*a,left+span*b
            z = r(.319,.36)
            ink = tone(pick(['d1c9ae','b1a895','b9b49b','d3c4a1']),r(.68,1.06))
            for depth in (z,-z):
                face([(u,bottom+.02,depth),(v,bottom+.02,depth),
                      (v,top-.017,depth),(u,top-.017,depth)],ROCK,ink)


def rose():
    def rim(i,radius,z):
        a = i*pi/8
        return (radius*cos(a),radius*sin(a),z)
    face([rim(i,.81,.61) for i in range(16)],PAINT,tone('29374a'))
    for i in range(16):
        for a,b,u,v in [(.78,.86,.62,.78),(.86,1.04,.78,.53)]:
            face([rim(i,a,u),rim(i,b,v),rim(i+1,b,v),rim(i+1,a,u)],ROCK,tone(IVORY,r(.67,1)))
    for i in range(0,16,2):
        flower = [rim(i,.12,.66),rim(i+.81,.46,.66),rim(i,.746,.66),rim(i-.81,.46,.66)]
        face(flower,PAINT,tone(pick(['5caaa2','ada763','d1ac6c','77b698'])))
    face([rim(i,.16,.68) for i in range(0,16,2)],PAINT,tone(GOLD))


def parapet(h):
    # Kesintili harpuşta ve kök salmış eğreltiler.
    for i in range(5):
        if rng.random()<.21:
            continue
        x = (i-2)*1.54
        w,d = r(1.19,1.55),r(.82,1.27)
        height = r(.24,.81)
        block((x,h+.06+height/2,0),(w,height,d),ROCK,pick([GREY,IVORY,SHALE]),.14,.12)
        tip = boya.frame @ V((x,h+.04+height,0))
        if rng.random()<.67:
            fern(*tip,r(.48,.98))
        for j in range(3):
            p = boya.frame @ V((x+r(-.57,.57),h+height+.07,r(.22,.53)))
            spray(p,V((0,1,0)),1.27,.54,tone('76974d'),IVY,.52)
    for side in sides:
        x = r(-3.9,3.9)
        for j in range(4):
            length = r(.77,3.1)
            p = boya.frame @ V((x+r(-.62,.62),h+.26-length*.42,side*.72))
            spray(p,V((0,.62,side)),r(.67,1.44),length,tone('467056',r(.65,1.15)),TRAIL,r(-.19,.19))


def arch(width,h,broken=False):
    spring = h*.51
    for s in sides:
        steps = (3 if s<0 else 1) if broken else 6
        def point(i, inset, z):
            t = i/6
            return (s*(width/2-inset)*(1-t*t),spring+(h-spring-.43-inset)*t,z)
        rings = [[point(i,u,z) for u,z in [(.58,-.47),(.63,.49),(.36,.63),(.12,.49),(-.04,.47),(-.04,-.47)]]
                 for i in range(steps+1)]
        skin(rings, ROCK,tone(GREY))
        # Birbirine geçen kama taşlarının açık iç pervazı.
        if not broken:
            for i in range(steps):
                a,b = [[point(k,u,z) for u,z in [(.81,.29),(.84,.6),(.71,.72),(.54,.55)]]
                       for k in (i,i+.996)]
                col = tone(pick([IVORY,'d9c3aa','ead8b8','d5d2cb']))
                for j in range(3):
                    face([a[j],b[j],b[j+1],a[j+1]],ROCK,col)
        if not broken:
            for i in range(steps):
                for z in [-.29,.29]:
                    a,b = [point(k,0,z) for k in [i,i+1]]
                    face([a,b,(b[0],h,z),(a[0],h,z)],ROCK,tone(GREY,.61 if width==BAY else .73))
            if width==BAY and h>FLOOR:
                masonry(point,h)
            solid(s*width*.32,0,width*.35,.87,spring+.45,h)
    if not broken:
        solid(0,0,width,.88,h-1.15,h)


def lantern(x,y,z):
    with at((x,y,z)):
        lathe((0,0,0),[(0,.15),(.09,.25),(.14,.17),(.69,.21),(.76,.3),(.93,.08)],
              PAINT,METAL,6)
        lathe((0,0,0),[(.12,.18),(.59,.245),(.72,.2)],boya.TILE,'ffac40',6)
        lights.append(boya.frame @ V((0,.43,0)))


WALNUT = 'abd1e4'
BINDINGS = ['80946e','465677','967355','667d69','6e5249','374e67','c09865']


def case(width,rows):
    step = .74
    height = rows*step
    solid(0,0,width,.8,0,height)
    block((0,height/2,-.31),(width,height,.23),WOOD,'697fa0')
    for side in sides:
        block((side*width/2,height/2,0),(.23,height,.98),WOOD,WALNUT,.39)
    for j in range(rows+1):
        y = j*step
        block((0,y+.06,0),(width+.24,.12,.96),WOOD,WALNUT,.11)
        if j==rows:
            break
        x = .13-width/2
        while x<width/2-.28:
            w = r(.118,.296)
            h = r(.37,.59)
            shade = pick(BINDINGS)
            z = r(.26,.37)
            lo = y+.12
            dx = pick([0,0,0,.055])
            face([(x,lo,z),(x+w,lo,z),(x+w+dx,lo+h,z),(x+dx,lo+h,z)],PAINT,tone(shade))
            if rng.random()<.2:
                face([(x,lo+h,z),(x+w,lo+h,z),(x+w,lo+h,-.18),(x,lo+h,-.18)],LINEN,tone(GREY))
            if rng.random()<.34:
                face([(x,lo+.09,z+.01),(x+w,lo+.09,z+.01),(x+w,lo+.125,z+.01),
                      (x,lo+.125,z+.01)],PAINT,tone('c7ab78'))
            x += w+.017


def reading_rooms():
    node('ciltler')
    for x,z,angle,rows in [(-7,-16,0,10),(-15,-17,0,7),(1,-18,0,8),
                           (18,-8,-pi/2,8),(19.4,8,-pi/2,7),(-17,0,pi/2,6)]:
        with at((x,FLOOR,z),angle):
            case(5.7,rows)
            lantern(1.97,0,1.12)
    for x,z,angle in [(-15,-18,0),(-7,-18,0),(9,-18,0),(17,-18,0),
                      (-18,0,pi/2),(-15,6,0),(20,0,-pi/2),(17,6,0)]:
        with at((x,.13,z),angle):
            case(5.5,5)
            block((0,.89,2.54),(2.75,.16,1.06),WOOD,OAK,.15)
            solid(0,2.54,2.7,1.05,0,.97)
            for s in sides:
                block((s*1.06,.43,2.54),(.16,.91,.88),WOOD,OAK)
            lantern(.86,.97,2.66)
            block((-.42,1.06,2.45),(.63,.18,.47),LINEN,IVORY)
    node('tonoz')
    for x,z in [(-15,-16),(-7,-16),(1,-16),(9,-16),(17,-16),
                (-15,0),(17,0),(-15,8),(17,8),(-15,-8),(17,-8)]:
        with at((x,0,z)):
            for i in range(4):
                with at((0,0,0),i*pi/2):
                    rib = [(3.8*(1-(k/6)**1.75),2.9+2.54*k/6) for k in range(7)]
                    for (a,h),(b,g) in zip(rib,rib[1:]):
                        face([(-a,h,a),(a,h,a),(b,g,b),(-b,g,b)],ROCK,tone('9f947d'))
                    branch([(a,h,a,.16) for a,h in rib],ROCK,IVORY,5)
    for x,z,angle in [(-7,-12,0),(1,-12,0),
                      (9,-12,0),(13,0,-pi/2),(13,8,-pi/2),(-11,-8,pi/2)]:
        with at((x,FLOOR,z),angle):
            for i in range(-3,4):
                lathe((i*.93,0,.22),[(0,.13),(.84,.08),(.97,.14)],ROCK,IVORY,5)
            block((0,1,.22),(6.8,.15,.23),WOOD,WALNUT,.2)
            solid(0,.22,6.8,.24,0,1.07)


def palace():
    node('temel')
    rooms = [(x,-16) for x in (-15,-7,1,9,17)] + [(x,z) for x in (-15,17) for z in (-8,0,8)]
    posts = {(x+i*4,z+j*4) for x,z in rooms for i in sides for j in sides}
    for x,z in rooms:
        for y in [.13,FLOOR]:
            thick = .52
            block((x,y-thick/2,z),(8.04,thick,8.04),ROCK,GREY,.04,.006)
            solid(x,z,8,8,max(0,y-thick),y)
    for y in [0,FLOOR]:
        node('alt' if not y else 'ust')
        def height(x,z):
            if not y:
                return FLOOR-.28
            if z<=-12 and x<=5:
                return 11.7
            return 10 if z<4 else 9.4
        for x,z in sorted(posts):
            inset = .46 if x==13 and z==-12 and not y else 0
            pier(x+inset,z-inset,y,height(x,z))
            for dx,dz,angle in [(8,0,0),(0,8,pi/2)]:
                if (x+dx,z+dz) not in posts:
                    continue
                h = min(height(x,z),height(x+dx,z+dz))
                broken = y and ((z>=4 and x<0) or (x==13 and z==-4))
                with at((x+dx/2,y,z+dz/2),angle):
                    arch(BAY,h,broken)
                    if not broken:
                        block((0,h,0),(8.24,.32,1.34),ROCK,IVORY,.12)
                        if y and (dz==0 or x in (-19,13,21)):
                            parapet(h)
        if y:
            block((-7,17.84,-16),(24.8,.58,8.9),ROCK,GREY,.07)
            solid(-7,-16,24.8,8.9,17.4,18.13)
    node('pencere')
    for x,z,turn,h in [(-11,-12,0,11.7),(-3,-12,0,11.7),(5,-12,0,10),
                       (13,-12,0,10),(-11,-4,pi/2,10),(21,4,-pi/2,9.4)]:
        with at((x,FLOOR+h-1.58,z),turn):
            rose()
    reading_rooms()
    node('sarmaşık')
    for x,z in sorted(posts):
        if z==-20 or (x==13 and z==-12):
            continue
        for i in range(8):
            fern(x+r(-1.05,1.05),.1,z+r(-1,1),r(.49,1.07))
        for j in range(6):
            w = r(.72,1.26)
            spray(V((x+r(-.73,.73),6.22-w*.39,z+.48)),V((0,.55,1)),
                  w,w*1.65,tone('528243',r(.51,1.06)),IVY,.25)
    export('saray',60000,-.4)


def curve(path,steps=3):
    pts = [V(p) for p in path]
    out = []
    for a,b,c,d in zip([pts[0]]+pts,pts,pts[1:],pts[2:]+[pts[-1]]):
        for i in range(steps):
            t = i/steps
            out.append(b+((c-a)+((2*a-5*b+4*c-d)+(3*(b-c)+d-a)*t)*t)*(.5*t))
    return out+[pts[-1]]


def tendril(path, sides=12, steps=3, strands=0, bark='a8dbff'):
    # Kesiti bir önceki halkadan taşı. Damar ve yarıklar kökle birlikte döner.
    samples = curve(path,steps)
    axis = V((0,0,1))
    coils = [[] for _ in range(strands)]
    phase = r(0,tau)
    offsets = [r(.78,1.18) for _ in range(sides)]
    base = tone(bark)
    for i,p in enumerate(samples):
        tangent = (samples[min(i+1,len(samples)-1)]-samples[max(i-1,0)]).xyz.normalized()
        if abs(tangent.dot(axis))>.98:
            axis = tangent.orthogonal()
        left = tangent.cross(axis).normalized()
        axis = left.cross(tangent).normalized()
        turn = phase+i*.084+.2*sin(i*.44)
        radius = max(.012,p.w)
        start = len(fibres)
        for j in range(sides+1):
            u = j/sides
            a = turn+tau*u
            ridge = .72*cos(3*a-turn*3.4)+.32*sin(5*a-turn*5)
            n = left*cos(a)+axis*sin(a)
            pt = p.xyz+n*(radius*(1+.123*ridge))
            ink = base*(.77+.34*ridge)*offsets[j%sides]
            moss = max(0,n.y+.41*sin(p.x*.8+p.z*2)-.21)
            ink = ink.lerp(tone('9cff94'),min(1,moss))
            ink *= .66+.34*min(1,max(0,pt.y*1.7))
            uv = ((WOOD+.03+.94*u)/4, (.5+.46*cos(i*.54))/2)
            fibres.append((pt,n,uv,ink))
            if i and j:
                b = start+j
                a = b-sides-1
                bark_index.extend((a-1,b-1,b,a-1,b,a))
        for j,coil in enumerate(coils):
            a = turn+j*tau/strands+.49*sin(phase+i*.39+j)
            q = p.xyz+(left*cos(a)+axis*sin(a))*radius*(1+.09*sin(i*.56+j))
            coil.append((*q,radius*(.107+.056*sin(j*2+i*.37))))
    for j,coil in enumerate(coils):
        tendril(coil,4,1,0,['e6ede6','878995','abed99'][j%3])


def fingers(x,y,z,side,reach):
    # İri teller ayrılıp iki yana yayılır, ince uçlar zeminin altına girer.
    for j in range(3):
        d = j-1
        w = r(.11,.22)
        u = side*reach*r(.5,1.12)
        tendril([(x,y,z,w),(x+u*.21,y*.41,z+d*.47,w*.86),
                 (x+u*.49,.18,z+d*1.13+.22,w*.64),
                 (x+u*.84,.08,z+d*1.63,w*.31),
                 (x+u,-.23,z+d*2.13-.21,.025)],6,2)


def roots():
    trunk = [(-7.6,17.6,-15,5.15),(-8,21,-14.8,4.7),(-6,27,-15,4.1),(-7,32,-14,3.4),
             (-4,38,-14,2.8),(-6,45,-15,1.8),(-4,50,-16,.44)]
    tendril(trunk,28,5,5)
    solid(-7,-15,7,7,17,35)
    # Gövdeden saçak, başlık, sütun dibi ve toprağa.
    routes = [
        [(-8,20,-11),(-11,14,-11),(-10,8,-10),(-12,2,-10),(-17,0,-6)],
        [(-4,19,-10),(-3,14,-11),(-4,7,-10),(-2,2,-9),(-3,0,-8)],
        [(-9,18,-10),(-14,15,-11),(-19,8,-11),(-20,2,-10),(-28,0,-6)],
        [(-2,19,-14),(3,15,-12),(5,8,-12),(4,2,-11),(6,0,-14)],
        [(-11,18,-14),(-13,14,-9),(-11,8,-4),(-10,2,-4),(-9,0,1)],
        [(-12,17,-16),(-18,14,-9),(-20,6,-4),(-22,2,0),(-26,0,2)],
        [(-8,16,-20),(-3,12,-22),(-2,6,-21),(3,2,-25),(13,0,-31)],
        [(-11,18,-19),(-13,13,-20),(-11,5,-21),(-14,2,-25),(-16,0,-31)],
        [(-13,17,-20),(-18,12,-22),(-22,5,-21),(-28,2,-25),(-33,0,-30)],
        [(-1,17,-18),(4,12,-20),(5,6,-20),(8,2,-24),(14,0,-24)],
        [(-9,17,-11),(-15,11,-6),(-19,7,4),(-18,2,7),(-22,0,12)],
        [(0,18,-16),(9,16,-15),(15,11,-13),(19,2,-13),(23,0,-9)],
        [(-1,19,-18),(10,17,-19),(19,12,-21),(23,2,-23),(31,0,-28)]]
    for j,route in enumerate(routes):
        x,_,z = route[-1]
        end = (x*1.24,-.9,z*1.28,.08)
        if j in (6,7,8,12):
            end = (x*1.54,-5,z*1.76,.13)
        path = [(-7,r(23,29),-15,2.15)]+[(*p,w) for p,w in zip(route,[1.78,1.23,.86,1.1,.48])]+[end]
        tendril(path,17 if j<5 else 12,6 if j<5 else 3,4 if j<5 else 2)
        if j<5 or j==10:
            u,_,v = route[-2]
            side = 1 if u>0 else -1
            for k in range(7):
                spray(V((u+.54*cos(k),.54+.12*k,v+.61+.34*sin(k))),
                      V((0,.6,1)),.89,.82,tone('658542'),IVY,.23)
            a,b,c = route[-3]
            tendril([(a,b,c,.46),(u-side*.78,4.26,v+.51,.29),
                     (u+side*.63,1.84,v+.44,.36),(u+side,.69,v+1.14,.27),
                     (u+side*2.37,.24,v+1.71,.22),(u+side*3.3,-.25,v+2.37,.04)],10,5,1)
            fingers(u+side,.69,v+1.14,side,2.67)
            fingers(u-side*.34,1.24,v+.4,-side,1.92)
        for a,b in zip(path[1:-2],path[2:-1]):
            for k in range(3):
                p = V(a).lerp(V(b),(k+.5)/3)
                w = p.w*1.47
                solid(p.x,p.z,w,w,max(-1,p.y-1.4),p.y+w*.91)
    # Avlunun üstündeki seyir dalı.
    ledge = [(-11,12,-4,.81),(-8,11,-2,.52),(-5,9.62,-1,.36),
             (-2,9.34,2.4,.27),(0,9.22,2.85,.2),(.85,9.23,3.1,.15),
             (2,9.56,3,.1),(2.7,10.3,3.61,.02)]
    tendril(ledge,11,4,2)
    for p in curve(ledge)[1:-5]:
        y = min(p.y+p.w,9.43) if abs(p.x)<1 else p.y+p.w
        solid(p.x,p.z,1.55,1.35,max(9.02 if abs(p.x)<7 else 0,y-p.w*2),y)


# Dal boyu, tepe yüksekliği ve iki çatalın x,y konumu. Köklerin tohumu tacı değiştirmez.
BOUGHS = [
    (21.058,8.592,-7.102,8.059,5.169,8.079),
    (22.208,10.862,-6.774,11.117,6.145,11.004),
    (23.744,10.683,-7.377,10.104,7.690,12.296),
    (20.541,7.829,-4.933,9.772,4.284,7.826),
    (23.524,10.198,-8.120,10.717,5.040,11.961),
    (23.718,10.396,-8.188,9.547,5.362,9.407),
    (18.941,10.469,-4.843,10.899,7.303,10.373),
    (19.684,10.987,-6.252,11.984,4.670,10.992),
    (22.647,8.703,-7.460,9.669,5.932,9.340),
    (23.092,7.527,-5.872,7.501,7.670,9.037),
    (20.233,9.449,-5.481,9.228,4.742,11.059),
    (22.162,9.993,-8.516,9.520,8.240,11.448),
    (18.257,9.009,-8.996,10.017,8.251,10.128),
    (18.645,7.033,-8.441,8.123,7.092,6.538),
    (20.600,7.172,-7.089,7.477,4.322,7.922),
    (15.888,7.038,-6.348,6.184,7.529,7.868),
]


def canopy():
    node('dallar')
    crowns = []
    rng.seed(3729)
    for j,(length,tip,lx,ly,rx,ry) in enumerate(BOUGHS):
        a = j*2.4
        y = 20+j*1.52
        with at((-7,y,-15),a):
            stem = [(0,0,0,max(.74,2.2-.12*max(0,j-6))),(1,3,5,1.7),(-1,5,10,1.14),(1,6,length-5,.67),(-1,tip,length,.17)]
            tendril([(*(boya.frame @ V(p[:3])),p[3]) for p in stem],11,3,1)
            for s,(u,v) in zip(sides,[(lx,ly),(rx,ry)]):
                p = (u,v,length-3)
                branch([(0,5,10,.76),(s*2,6,length-6,.51),
                        (s*5,tip-1,length-5,.28),(*p,.09)],ROCK,BARK,7)
                crowns.append(boya.frame @ V(p))
            crowns.append(boya.frame @ V((-1,tip,length)))
    for p in crowns:
        spread = r(3.7,5.8)
        for j in range(56):
            a = j*2.4
            y = r(-.94,1)
            radial = (1-y*y)**.5
            n = V((cos(a)*radial,y,sin(a)*radial))
            delta = n*(spread*r(.56,1.08))
            delta.y *= .64
            crown = p + delta
            warm = max(0,min(1,.44+y*.55+.16*cos(a)))
            tint = tone('215649').lerp(tone('6ca848'),warm**2)
            tint = tint.lerp(tone('baca59'),max(0,warm-.79)*2.8)
            size = r(2.71,4.54)
            spray(crown,n+V((0,.47,0)),size,size*.94,tint*r(.73,1.08),tilt=r(-1.24,1.24))
            if j%10==0 and y<.1:
                drop = r(2.6,5.8)
                spray(crown-V((0,drop*.39,0)),n,drop*.49,drop,tone('386a48'),TRAIL,r(-.22,.22))


def tree():
    rng.seed(1427)
    roots()
    canopy()
    export('dev-govde',50000,-5.2)


def fern(x,y,z,w):
    for j in range(2):
        size = w*r(.87,1.18)
        spray(V((x,y+size*.43,z)),V((0,1,0)),size*1.55,size,
              tone('ddefc4',r(.62,1.05)),j%2,r(-.22,.22))


def garden():
    rng.seed(5253)
    node('egrelti')
    for x,z in [(-8,32),(5.3,20),(5.72,31),(-10.6,14),(-19,24.5),(-6,39),
                (-9,9),(-6.1,-10),(5.3,13),(13.5,24.1),(-12,22),(-20,20),
                (-5,37),(-6,28),(-9.5,4),(5.55,36),(5.37,29)]:
        for j in range(4):
            u,v = x+r(-1.42,1.42),z+r(-1.41,1.41)
            w = r(.21,.67)
            lathe((u,-.17,v),[(0,w),(.22,w*.92),(.54*w+.13,w*.51)],ROCK,'83897a',7)
            solid(u,v,w*1.37,w*1.37,0,.54*w)
            fern(u+r(-.52,.52),0,v+w*.7,r(.48,1.16))
        for j in range(14):
            fern(x+r(-1.64,1.64),0,z+r(-2,2),r(.34,1.07))
    for x,z in [(-11,-12),(-3,-12),(-11,-4),(4,-12),(-19,4),(13,12)]:
        for s in sides:
            tendril([(x,6.1,z,.45),(x+s*.51,4.23,z+.7,.28),
                     (x+s*.93,2.05,z+.58,.37),(x+s*.71,1.21,z+1,.43),
                     (x+s*1.39,.52,z+1.3,.32),(x+s*2.38,.21,z+1.14,.21),
                     (x+s*3.6,-.15,z+1.47,.08)],8,2,1)
            tendril([(x+s*.71,1.21,z+1,.18),(x+s*.96,.31,z+1.51,.12),
                     (x+s*1.76,.04,z+1.95,.09),(x+s*2.1,-.22,z+2.4,.02)],5,1)
            solid(x+s*1.31,z+1,1.4,1.1,0,1.02)
    for x,z in [(-10,-10),(-11.8,9),(-17,12),(13.7,4),(5.4,-12)]:
        with at((x,0,z)):
            lathe((0,0,0),[(0,.36),(.22,.29),(1.83,.16),(1.94,.34)],ROCK,IVORY,7)
            lantern(0,1.94,0)
            solid(0,0,.47,.47,0,2.78)


def inlet():
    # Adanın 47 m düzlüğünde, döşemelerin altından geçen sığ su.
    node('su')
    level = .052
    banks = [(10,-8,.14),(9.9,-6,2.1),(10,-1,2.34),(10.3,3,2.45),
             (10.5,7,2.39),(11,12,2.3),(12,15,.17)]
    reach = [(2.4,13,.14),(2.43,16,1.53),(2.29,19,1.56),(2.23,22,1.17),(3.8,25,2.92),
             (3.1,27,2.79),(2.27,31,2.17),(2.68,35,2.37),(2.36,40,2.94),
             (3,44,2.48),(4,47,.12)]
    rng.seed(653)
    for channel in (banks,reach):
        last = None
        for x,z,w in curve(channel,8):
            edge = [(x+s*w*r(.93,1.06),level,z) for s in sides]
            if last:
                face([last[0],edge[0],edge[1],last[1]],boya.LIME,tone(),
                     [(.02,.1),(.02,.9),(.98,.9),(.98,.1)])
            last = edge
            if z>32 and z<42 and channel is reach:
                u,_,v = edge[0]
                fern(u+r(-.32,.15),.02,v,r(.19,.54))
            if 36<z<42 and channel is reach:
                u,_,v = edge[0]
                fern(u-.28,0,v,r(.45,.79))
                lathe((u-.16,-.16,v),[(0,.47),(.26,.36),(.31,.21)],ROCK,'858571',6)
            if rng.random()<.24:
                u,_,v = pick(edge)
                size = r(.13,.35)
                lathe((u,-.14,v),[(0,size),(.17,size*.89),(.18+size*.3,size*.62)],
                      ROCK,pick([GREY,SHALE,'7d8868']),5)


def bridge():
    rng.seed(2327)
    node('gecit')
    # Kıyı, ilk sahanlık, örgü köprü ve sağ kanat eşiği.
    treads = [(8,48-i*.82,.11) for i in range(14)]
    treads += [(8,36.6-i*.68,.11+(i+1)*.27) for i in range(16)]
    for i in range(21):
        t = i/20
        treads.append((8+9*t*t,25.72-13.92*t,4.43+1.57*t+.54*sin(pi*t)))
    for i,(x,z,y) in enumerate(treads):
        d = .82 if i<14 else .71
        w = 4.3 if i>=30 else 4.05
        block((x,y-.23,z),(w,.46,d+.034),ROCK,pick([GREY,IVORY,'d7ccb0']),.12,.025)
        solid(x,z,w,d+.02,y-.49,y)
        if i in (4,13,22,29,43):
            with at((x+(-1 if i%2 else 1)*1.42,y,z)):
                lantern(0,0,0)
    for s in sides:
        path = [(x+s*(1.94+.11*cos(i*.65)),y-.23+.074*sin(i),z,.34+.065*sin(i*.83))
                for i,(x,z,y) in enumerate(treads)]
        tendril(path,9,1,1)
        for i,(x,y,z,w) in enumerate(path):
            if sin(i*.57+s)>.08:
                fern(x+s*.16,y+w*.68,z,r(.24,.59))
                spray(V((x+s*w,y+.09,z)),V((s,.5,0)),r(.69,1.24),r(.54,1.16),
                      tone('739845'),IVY,.16)
        bow = [(6+s*1.9,-.32,30,.07),(7+s*1.71,.61,27,.33),
               (8+s*1.6,2.24,25,.52),(8.7+s*1.6,3.8,22,.63),
               (10+s*1.7,4.7,19,.56),(13+s*1.8,3.9,16,.52),
               (15+s*1.8,2.2,14,.44),(17+s*2,.48,12,.33),(18+s*2,-.36,11,.11)]
        tendril(bow,12,3,2)
        fingers(7+s*1.84,.61,27,s,1.93)
        fingers(17+s*2,.48,12,s,1.6)
        for j in range(3):
            x,z,y = treads[17+5*j]
            u = x+s*(2.29+.13*j)
            foot = u+s*.64
            tendril([(x+s*1.68,y-.27,z,.32),(u,y*.67,z+.52,.28),
                     (u+.08*s,y*.36,z+1.21,.24),(foot,.24,z+1.78,.19),
                     (u+s*1.54,.13,z+2.14,.14),(u+s*2.31,-.25,z+2.92,.05)],10,4,2)
            tendril([(u-s*.54,y*.81,z-.19,.16),(u-s*.19,y*.62,z+.51,.2),
                     (u+s*.34,y*.42,z+.73,.117),(foot,.12,z+.42,.08),
                     (foot+s*.93,-.2,z+.26,.026)],7,4)
            fingers(u+.08*s,y*.36,z+1.21,s,1.33)
            for k in range(5):
                fern(foot+r(-.6,.6),0,z+r(.5,2.3),r(.31,.77))
        rail = [(x+s*1.91,y+.71+.22*sin(i*.64),z,.126)
                for i,(x,z,y) in enumerate(treads[14:])]
        branch(rail,ROCK,'b39365',7)
        for x,y,z,w in rail[::4]:
            beam((x,y,z),(x,y-1.16,z),.15,c=OAK)
    for i,(x,z,y) in enumerate(treads[14:],14):
        low = 0 if i<33 or i>46 else min(y-.6,2.45+1.6*sin(pi*(i-33)/13))
        solid(x,z,3.36,.74,low,y-.32)
        for side in sides:
            solid(x+side*1.94,z,.38,.76,y-.35,y+.72)
    # Yanlarda derzleri şaşan yığma taş örgü.
    for level in range(8):
        w = 3.61-.045*level
        y = .54*level
        for j in range(9-level):
            z = 25.54+j*1.35+r(-.11,.11)
            block((8,y+.23,z),(w,.58,1.51),ROCK,pick([SHALE,GREY,'b7afa2']),.15)
    # Sol kolun geniş, aşınmış merdiveni.
    for i in range(22):
        z = 24.9-.6*i
        y = (i+1)*FLOOR/22
        block((-15,y-.21,z),(4.66,.42,.65),ROCK,pick([GREY,IVORY,'d3baa6']),.14,.023)
        solid(-15,z,4.66,.62,y-.46,y)
        for s in sides:
            solid(-15+s*2.22,z,.43,.62,y-.24,y+.67)
    for s in sides:
        tendril([(-15+s*2.6,-.26,28,.21),(-15+s*2.25,.59,24,.59),
                 (-15+s*2.21,2.8,20,.37),(-15+s*2.24,5,15.4,.44),
                 (-15+s*2.6,6.1,12,.73),(-15+s*4,10,11,.22)],10,2,2)
        tendril([(-15+s*2.26,-.29,25,.78),(-15+s*1.89,1.75,19,.62),
                 (-15+s*1.85,3.38,16,.66),(-15+s*2.13,4.4,14,.64),
                 (-15+s*2.87,2.2,12.85,.61),(-15+s*4,-.1,14,.9)],9,2,1)
        for k in range(9):
            z = 23-k*1.31
            fern(-15+s*2.31,(25-z)*.45+.31,z,.52)
        for k in range(3):
            solid(-15+s*(2.13+k*.87),13.1,.95,1.4,0,4.39-k*1.41)
    garden()
    inlet()
    export('kok-gecit',35000,-1.6)


def book():
    rng.seed(711)
    node('parşömen')
    # Sırta yakın kıvrımlar ve kenarlarda açılan ayrı yapraklar.
    for s in sides:
        with at((0,.12,0),-s*.54,'Y'):
            with at((s*.56,.87,0),-.32,'X'):
                block((0,0,0),(1.17,1.8,.11),PAINT,'24404a',.54)
                for y in sides:
                    block((0,y*.82,.061),(1.15,.042,.03),PAINT,GOLD)
                for x in sides:
                    block((x*.52,0,.063),(.046,1.74,.031),PAINT,GOLD)
                for j in range(7):
                    a = .025+j*j*.009
                    def sheet(u,v):
                        return (s*(u-.56),v,.07+j*.024+sin(u*2.9)*.11+u*u*a)
                    for k in range(8):
                        l,h = k*.13,(k+1)*.13
                        face([sheet(l,-.78),sheet(h,-.78),sheet(h,.78),sheet(l,.78)],
                             LINEN,tone(IVORY,r(.79,1.06)))
                def ink(u,v,h=.013):
                    x,y,z = sheet(u,v)
                    return (x,y,z+h)
                for line in range(19):
                    y = .61-line*.068
                    if s==1 and line<8:
                        continue
                    for i in range(3 if line%6==0 else 5):
                        l = .117+i*.16+r(-.012,.012)
                        h = l+r(.067,.147)
                        t = r(.007,.015)
                        face([ink(l,y),ink(h,y),ink(h,y+t),ink(l,y+t)],PAINT,
                             tone('913531' if line%6==0 else '664a38'))
                # Kırmızı kurdele ile sayfaya çizilmiş incecik bir dal.
                if s==-1:
                    for k in range(12):
                        v = .8-k*.127
                        u = .82-.018*k+.03*sin(k*.6)
                        b = .82-.018*(k+1)+.03*sin((k+1)*.6)
                        face([ink(u,v,.029),ink(u+.048,v,.029),
                              ink(b+.048,v-.128,.029),ink(b,v-.128,.029)],PAINT,tone('a43027'))
                else:
                    for i in range(9):
                        x,y = .5+.056*sin(i*.79),.15+i*.052
                        tip = .5+.056*sin((i+1)*.79)
                        face([ink(x,y),ink(x+.011,y),ink(tip+.011,y+.053),ink(tip,y+.053)],
                             PAINT,tone('8b5527'))
                        d = (-1)**i*(.25-.014*i)
                        face([ink(x,y),ink(x+d*.43,y+.07),ink(x+d,y+.094),
                              ink(x+d*.47,y+.015)], PAINT,tone('436950' if i%3 else 'ac773b'))
                block((s*.49,-.39,-.052),(.13,1.14,.08),WOOD,DARK)
    lathe((0,0,-.18),[(0,.16),(.18,.12),(1.71,.1),(1.93,.14)],PAINT,'354451')
    block((0,.09,.21),(2.27,.22,.73),ROCK,IVORY,.23)
    solid(0,.36,2.17,1.08,0,1.92)
    export('dev-kitap',1800,-.04)

    node('cam')
    lathe((0,0,0),[(0,.48),(.17,.45),(.22,.31),(.57,.23),(.68,.44),(.75,.47)],ROCK,GREY,12)
    lathe((0,0,0),[(.66,.44),(.71,.48),(.86,.42)],PAINT,GOLD,14)
    profile = [(1.17-.48*cos(k*pi/14),.48*sin(k*pi/14)+.015) for k in range(15)]
    node('kure')
    lathe((0,0,0),profile,boya.REED,'65ae78',28,wobble=.002)
    node('cam')
    for i in range(6):
        with at((0,0,0),i*tau/6):
            branch([(0,y,d+.008,.021) for y,d in profile[:8+i%2*6]],PAINT,GOLD,5)
    lathe((0,0,0),[(1.59,.21),(1.67,.13),(1.87,.018)],PAINT,GOLD)
    solid(0,0,.83,.83,0,1.73)
    export('cam-fener',1800)


def paving():
    node('avlu')
    # Aynı ayak izine oturan, altı gömülü geniş kırık levhalar.
    for j in range(2):
        for i in range(3):
            x,z = (i-1)*1.82,(j-.5)*1.46
            cut = r(.13,.28)
            shape = [(-.89,-.71+cut),(-.89+cut,-.71),(.84,-.71),
                     (.91,.65-cut),(.91-cut,.71),(-.85,.71)]
            rings = [[(x+u*k+r(-.04,.04),y+r(-.025,.025),z+v*k+r(-.04,.04))
                      for u,v in shape] for y,k in ((0,1.06),(.4,1),(.51,.92))]
            ink = tone(pick(['b4ad96','bfb59f','afa490','999e98']))
            skin(rings,ROCK,ink,False)
            face(rings[-1][::-1],ROCK,ink)
    solid(0,0,5.5,2.96,0,.5)
    export('avlu-tasi',200)


def rubble(radius):
    for j in range(9):
        with at((0,0,0),j*tau/9):
            h = r(7.1,11.7)
            lathe((0,0,radius*.94),[(0,4),(h*.66,2.92),(h,.96)],ROCK,SHALE,7)
            solid(0,radius*.94,3.8,3.2,0,h-.31)


def ruins():
    rng.seed(714)
    node('kule')
    rubble(4.62)
    lathe((0,0,0),[(0,6),(5,5),(5.4,5.3),(6,4.2),(23,3.8),(24,4.4),
                   (25,4.56),(26,3.77)],ROCK,GREY,12)
    solid(0,0,7.7,7.7,0,26)
    for j in range(8):
        with at((0,0,0),j*pi/4):
            lathe((0,0,3.93),[(0,1.15),(18,.59),(22,.45),(23,.66),(24,.48)],ROCK,IVORY,6)
            for y in (9,17):
                face([(-.53,y,4.17),(.53,y,4.17),(.53,y+3.6,4.14),
                      (0,y+4.67,4.11),(-.53,y+3.6,4.14)],PAINT,tone('343647'))
            h = r(4,9)
            lathe((0,25,3.6),[(0,.8),(h,.59),(h+.34,.83),(h+1,.31)],ROCK,GREY,6)
            if j in (2,4,7):
                lathe((0,25+h+.83,3.6),[(0,.86),(4,.02)],PAINT,'405767',7)
    with at((-3,0,-3)):
        lathe((0,0,0),[(0,2.2),(34,1.77),(35,2.19)],ROCK,IVORY,9)
        lathe((0,35,0),[(0,2.48),(3,1.53),(10,.04)],PAINT,'364856',9)
    solid(0,0,7.5,7.5,26,31)
    solid(-3,-3,3.5,3.5,26,39)
    export('uzak-kule-1',4000)

    node('su-kemeri')
    for j in range(6):
        x = j*10-25
        lathe((x,0,0),[(0,2),(5,1.7),(6,1.25),(14,1.16),(15,1.45)],ROCK,GREY,7)
        solid(x,0,2.6,2.6,0,15)
        if j==5:
            break
        with at((x+5,10,0)):
            arch(10,10,j==4)
            if j<4:
                block((0,10,0),(10.11,.76,2.8),ROCK,IVORY,.13)
                solid(0,0,10,2.8,9.64,10.38)
                for i in range(5):
                    block((i*2-4,10.7,1.13),(.46,1,.41),ROCK,GREY)
    export('uzak-kule-2',4000)

    node('kubbe')
    rubble(8.44)
    lathe((0,0,0),[(0,10),(6,9),(6.5,9.53),(7,9.11)],ROCK,GREY,16)
    solid(0,0,15.3,15.3,0,7)
    for j in range(12):
        a = j*tau/12
        lathe((8*cos(a),7,8*sin(a)),[(0,1),(.5,.85),(9,.62),(10,1.12)],ROCK,IVORY,8)
        solid(8*cos(a),8*sin(a),1.52,1.52,7,17)
    lathe((0,17,0),[(0,9.23),(.76,9.58),(1.34,8.28)],ROCK,IVORY,18)
    lathe((0,18,0),[(0,8.46),(2,8.1),(4,7.3),(6,5.2),(7,2.92),(8,1.36)],PAINT,'436059',24)
    lathe((0,26,0),[(0,1.72),(1,1.05),(3,.8),(6,.02)],PAINT,GOLD)
    solid(0,0,16,16,17,21)
    solid(0,0,10,10,21,25)
    export('uzak-kule-3',4000)


palace()
tree()
bridge()
book()
ruins()
paving()
