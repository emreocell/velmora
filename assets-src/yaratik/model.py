"""Run in Blender background. X across, Y muzzle, Z up. UV stores motion and paint masks."""
from pathlib import Path
from math import pi, sin, cos
from random import Random
import bpy
from mathutils import Vector, Euler
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parents[2] / "public/models/yaratik"
OUT.mkdir(exist_ok=True, parents=True)
rng = Random(157)
V, F, C, masks = [], [], [], []
sides = (-1, 1)
BODY, HEAD, TAIL, LEFT, RIGHT, BACK_L, BACK_R, EARS, DRIP = range(9)
LIGHT, CORE, CRACK = 1, 2, 3


def rgb(hexcode):
    return Vector([((hexcode >> k) & 255)/255 for k in (16, 8, 0)])


def loft(rings, color, part, fx, tip=None):
    n = len(rings[0])
    hue = rgb(color)
    end = rgb(tip or color)
    for j, row in enumerate(rings):
        f = j / (len(rings)-1)
        start = len(V)
        for i, point in enumerate(row):
            V.append(point)
            C.append(hue.lerp(end, f*f) * rng.uniform(.952, 1.05))
            masks.append((part, fx))
            if j:
                a, b = start+i, start+(i+1) % n
                F.append((a-n, b-n, b, a))
        if not j:
            F.append(tuple(reversed(range(start, start+n))))
    F.append(tuple(range(start, start+n)))


def turned(p, profile, c, part=BODY, fx=0, rot=(0, 0, 0), n=16, tip=None):
    mat = Euler(rot).to_matrix()
    rings = []
    for z, x, y in profile:
        rings.append([Vector(p) + mat @ Vector((x*cos(i*2*pi/n), y*sin(i*2*pi/n), z))
                      for i in range(n)])
    loft(rings, c, part, fx, tip)


def oval(p, size, c, part=BODY, fx=0, rot=(0, 0, 0), n=12, tip=None):
    x, y, z = size
    steps = max(5, n//2)
    angles = [pi*(i/steps-.5)*.97 for i in range(steps+1)]
    turned(p, [(z*sin(t), x*cos(t), y*cos(t)) for t in angles], c, part, fx, rot, n, tip)


def brush(path, c, part=BODY, fx=0, thin=1, axis=(1, 0, 0), n=8, tip=None):
    # Parallel transport of the broad edge along a tapered stroke.
    left = Vector(axis)
    points = [Vector(p[:3]) for p in path]
    rings = []
    for j, (p, knot) in enumerate(zip(points, path)):
        tangent = (points[min(j+1, len(path)-1)]-points[max(j-1, 0)]).normalized()
        up = tangent.cross(left).normalized()
        if not up.length:
            up = tangent.orthogonal().normalized()
        left = up.cross(tangent).normalized()
        rings.append([p + max(.001, knot[3])*(left*cos(i*2*pi/n) + up*thin*sin(i*2*pi/n))
                      for i in range(n)])
    loft(rings, c, part, fx, tip)


R = rng.uniform
night, soot, ash = 0x211d31, 0x383043, 0x695962
stone, slate, moss = 0x958878, 0x59566a, 0x92a342
brass, ivory = 0xd49a57, 0xffefd4
vertical = (0, 0, 1)


def stroke(path, hue, part=BODY, fx=0, tip=None, axis=vertical, thin=.26):
    if 2<len(path)<=9 and hue not in (stone,slate):
        smooth=[]
        for i in range(len(path)-1):
            a,b,c,d=[Vector(path[min(max(j,0),len(path)-1)]) for j in (i-1,i,i+1,i+2)]
            smooth.extend([b,(b+c)*.5625-(a+d)*.0625])
        path=smooth+[path[-1]]
    brush(path, hue, part, fx, thin, axis, 6, tip)


def hound():
    brush([(0,-.73,.96,.06),(0,-.49,1.04,.17),(0,-.12,1.16,.14),
           (0,.32,1.11,.26),(0,.58,1.04,.2),(0,.75,.92,.13)], night, thin=1.23, n=16)
    brush([(0,.4,1.1,.16),(0,.67,1.04,.21),(0,.86,.91,.158),
           (0,1.07,.74,.086),(0,1.22,.55,.024)], soot, HEAD, n=14, tip=night)
    for s in sides:
        x=s*.175
        for j in range(2):
            p=(LEFT if s<0 else RIGHT)+j*2
            y=.4-j*.87
            k=y-.23+j*.31
            ankle=y+(.26 if not j else -.47)+s*.13
            brush([(x,y,1.11,.097),(x,y,.96,.13),(x,k,.69,.061),
                   (x,k,.64,.076),(x,ankle-.09,.29,.035),(x,ankle,.079,.038),
                   (x,ankle+.06,.04,.056)], soot,p,thin=1.24,tip=ash)
            for i in (-1,0,1):
                stroke([(x,ankle,.068,.036),(x+i*.047,ankle+.105,.047,.047),
                        (x+i*.063,ankle+.21,.009,0)],night,p)
            for i in range(5):
                w=x+R(-.078,.078)
                stroke([(w,y,1,.032),(w,k-.04,.76,.063),(w,k-R(.09,.21),R(.4,.75),0)],night,p)
        stroke([(x*.73,.79,1,.061),(x,.69,1.18,.079),(x*1.35,.61,1.45,0)],night,HEAD,axis=(0,1,0),thin=.65)
        stroke([(s*.151,.879,.92,.002),(s*.129,.956,.88,.015),(s*.106,1,.837,0)],ivory,HEAD,CORE)
    for i in range(88):
        tail=i<31
        x=R(-.19,.19)
        y=R(-.64,-.38) if tail else R(.18,.75)
        z=R(.88,1.14) if tail else R(.91,1.29)
        length=R(.65,1.48) if tail else R(.37,1.52)
        w=R(.009,.071)
        slope=R(-.65,.23) if tail else R(.01,.67)
        phase=R(-1,1)
        path=[]
        for j in range(9):
            u=j/8
            h=z+slope*u+.15*(sin(6*u+phase)-sin(phase))
            path.append((x*(1+u),y-u*length,h,w*R(.29,1.19)*(1-u**3)))
        stroke(path,rng.choice([night,night,soot]),TAIL if tail else BODY,tip=rng.choice([night,ash,soot]))
    for i in range(21):
        x,y=R(-.16,.16),R(-.77,.65)
        h=R(.31,.9)
        brush([(x,y,1.04,.021),(x,y,h+.087,.004),(x,y,h,.014),(x,y,h-.024,0)],night,n=5)
        oval((x,y,h),(.013,.011,.038),soot,DRIP,n=6)


def lichen(x,y,z,p):
    for i in range(6):
        a=R(-.08,.08)
        stroke([(x,y,z,.019),(x+a,y+.053,z,.051),(x+a,y+.06,z-R(.06,.29),0)],
               0x56652e,p,tip=0xd9bc56,axis=(1,0,0),thin=.58)


def shell():
    oval((0,0,.59),(.83,.88,.607),soot,n=20)
    for s in sides:
        for j in range(2):
            p=(LEFT if s<0 else RIGHT)+j*2
            x,y=.49*s,.5-j
            brush([(x*.74,y*.67,.7,.208),(x,y,.38,.269),(x,y,.18,.207),(x,y+.07,.051,.242)],slate,p,tip=stone)
            for i in (-1,0,1):
                a=x+i*.122
                brush([(a,y+.12,.21,.063),(a,y+.249,.105,.076),(a,y+.365,.014,.034)],stone,p,tip=0xcaaf88)
    for j,count in enumerate([12,10,7,4]):
        for i in range(count):
            a=(i+j*.38)*2*pi/count
            r=.79-.207*j
            z=.666+.274*j-.028*j*j+R(-.097,.084)
            def point(u,v,w):
                return ((r+u)*sin(a)+v*cos(a),(r+u)*cos(a)-v*sin(a),z+w)
            width=R(.216,.38)
            axis=(cos(a),-sin(a),0)
            slope=.91-.19*j
            path=[(*point(u,R(-.055,.055),-u*slope-u*u),width*f)
                  for u,f in [(-.24,.51),(-.08,1),(.149,.97),(.28,.89),(R(.305,.406),.46)]]
            stroke(path,rng.choice([slate,stone,0x747285]),EARS,tip=0xa9a092,axis=axis,thin=.19)
            stroke([(*point(u,.043*sin(k*4),.096-u*slope-u*u),.011)
                    for k,u in enumerate([-.06,0,.08,.14,.21,.3])],ivory,EARS,CRACK)
            if i%2==0:
                lichen(*point(.276,-.144,-.276*slope+.037),EARS)
            if j>1:
                for k in range(4):
                    x,y,h=point(R(-.06,.14),R(-.124,.124),.07)
                    oval((x,y,h),(.117,.097,.072),0x637235,EARS,n=7,tip=moss)
                if i%2:
                    brush([(x,y,h,.012),(x+.032,y,h+.18,.008)],ivory,EARS,n=5)
                    turned((x+.032,y,h+.18),[(-.03,.014,.014),(0,.094,.094),(.035,.02,.02)],brass,EARS,tip=ivory,n=9)
    for s in sides:
        stroke([(0,.879,.45,0),(s*.127,.893,.455,.015),(s*.19,.847,.48,0)],ivory,BODY,CORE)


def whisper():
    pearl, silk = 0xffe6be, 0xb0969d
    oval((0,0,.623),(.246,.235,.306),0x96eaff,BODY,LIGHT,n=20,tip=ivory)
    for i in range(11):
        a=i*2*pi/11
        axis=(cos(a),-sin(a),0)
        path=[]
        for j in range(8):
            u=j/7
            r=.146+.347*sin(u*2.57)
            b=a+.52*u
            path.append((r*sin(b),r*cos(b),1.22-u*(1.09+.14*sin(i*5)),
                         (.052+.067*sin(3*u))*(1-u**5)))
        stroke(path,pearl if i%3 else silk,tip=0x9896b1,axis=axis,thin=.074)
        brush([(*v[:3],.009 if j<6 else 0) for j,v in enumerate(path)],brass,n=5,tip=ivory)
        if i%2:
            x,y,h,_=path[4]
            stroke([(x,y,h,.04)]+[(x+.33*sin(j*.79+a),y-j*.165,h-j*.055+.167*sin(j*.81+i),
                    R(.041,.102) if j<11 else 0) for j in range(1,12)],silk,TAIL,tip=pearl,thin=.09)
    turned((0,0,1.18),[(0,.225,.225),(.046,.166,.166),(.096,.064,.064)],soot,tip=brass)
    brush([(.077*cos(i*pi/8),0,1.33+.077*sin(i*pi/8),.012) for i in range(17)],brass,n=6)
    brush([(0,.31,.38,.036),(0,.39,.64,.071),(0,.31,.9,0)],ivory,BODY,CORE)


def warden():
    bronze=0x5e554c
    profile=[(.93,.01),(1,.36),(.87,.46),(.512,.597),(.464,.626),(.464,.689),
             (.51,.689),(.663,.617),(1.453,.431),(1.62,.391),(1.69,.321),(1.74,.06)]
    tilt=-.266
    start=len(V)
    turned((0,0,0),[(h,r,r) for h,r in profile],0x32293a,HEAD,n=40,tip=bronze)
    for i in range(start,len(V)):
        if i>=start+5*40:
            C[i]=rgb(rng.choice([0x526060,0x574955,0x735849]))
    for h,r,w in [(.49,.689,.032),(.645,.626,.021),(.724,.61,.012),(1.42,.449,.013),(1.59,.402,.027)]:
        brush([(r*sin(i*pi/24),r*cos(i*pi/24),h,w) for i in range(49)],brass,HEAD,n=6)
    for j in range(12):
        path=[]
        for i in range(15):
            u=i/14
            h=.824+.18*sin(pi*u)**4
            a=(j+u)*pi/6
            r=.62-(h-.66)*.237
            path.append((r*sin(a),r*cos(a),h,.005+.016*sin(pi*u)))
        brush(path,brass,HEAD,n=5)
    brush([(.19*cos(i*pi/16),0,1.79+.202*sin(i*pi/16),.064) for i in range(33)],brass,HEAD)
    oval((0,.145,.814),(.184,.161,.242),night,HEAD,n=16)
    stroke([(-.14,.26,.75,0),(0,.32,.722,.014),(.14,.26,.75,0)],ivory,HEAD,CORE)
    for i in range(start,len(V)):
        V[i]=Vector((0,0,1))+Euler((tilt,0,-.09)).to_matrix()@(V[i]-Vector((0,0,1)))
    for s in sides:
        p=LEFT if s<0 else RIGHT
        path=[(.36*s,0,1.39,.136),(.66*s,-.027,1.21,.182),(.93*s,-.156,.798,.119),
              (.937*s,.061,.567,.182),(.877*s,.29,.321,.094),(.845*s,.38,.204,.158)]
        brush(path,slate,p,tip=stone)
        for j in range(8):
            x,y,z,w=path[j%4+1]
            a=x+R(-.133,.133)
            brush([(a,y,z+.198,w*.26),(a,y+.069,z,w*.71),(a,y+.105,z-.189,w*.38)],stone,p,n=7,tip=slate)
        lichen(.875*s,.263,.562,p)
        for j in range(4):
            a=(j-1.5)*.127
            brush([(.85*s,.365,.257,.079),(.85*s+a,.486,.18,.066),(.85*s+a*1.13,.54,.079,.044),
                   (.85*s+a*1.17,.579,.018,.051)],stone,p,tip=slate)
        for j in range(3):
            stroke([(0,.185,1.713,.036),(.47*s,.269,1.56,.059),(.73*s,.26,1.44,.053),
                    ((.96+j*.13)*s,.159,1.33,.044),((1.04+j*.14)*s,.26,.81+j*.12,0)],
                   0x793533 if j else ivory,HEAD,tip=0xb39372)


def fish():
    for i in range(32):
        a=i*2.4
        x,y=cos(a)*.39,sin(a)*.64
        brush([(x*.62,y*.62,.012,.116),(x,y,.126,.107),
               (x*1.36,y*1.43,R(.14,.43),0)],0x5789b1,9,thin=.51,n=5,tip=0xc4efff)
    ocean, frost=0x386191,0xd3faff
    profile=[(-1.04,.056),(-.81,.104),(-.44,.202),(0,.267),(.341,.244),(.621,.145),(.841,.059),(1.39,.006)]
    def flank(y,r,a):
        return (r*cos(a),y,.547-.22*y+-r*1.19*sin(a))
    loft([[Vector(flank(y,r,i*pi/12)) for i in range(24)] for y,r in profile],ocean,BODY,0,frost)
    for j in range(3):
        a=j*2.4
        path=[]
        for y,r in profile:
            a+=R(-.47,.47)
            path.append((*flank(y,r+.006,a),R(.001,.005)))
        brush(path,ivory,BODY,LIGHT,n=5)
    for s in sides:
        stroke([(s*.168,.56,.47,0),(s*.145,.635,.44,.015),(s*.097,.741,.391,0)],ivory,BODY,CORE)
        for j in range(7):
            u=j/6
            stroke([(0,-.77,.71,.056),(0,-1.126,.734+s*.193*u,.079),
                    (0,-1.42-.24*u,.73+s*(.126+.44*u),0)],ocean,TAIL,tip=frost,thin=.18)
            stroke([(s*.176,.32-.28*u,.42,.04),(s*.379,.113-.279*u,.34,.061),
                    (s*(.69-.28*u),-.135-.326*u,.139,0)],ocean,LEFT if s<0 else RIGHT,tip=frost)
            stroke([(0,.41-u,.667,.044),(0,.28-u,.91,.082),
                    (0,.11-1.04*u,1.16+.17*sin(4*u),0)],ocean,tip=frost,axis=(0,1,0))


def crow():
    ember=0xf35120
    brush([(0,-.64,.394,.043),(0,-.285,.537,.224),(0,.165,.636,.265),
           (0,.347,.844,.184),(0,.354,.919,.104)],soot,thin=1.36,n=16)
    brush([(0,.168,.905,.141),(0,.349,.965,.207),(0,.524,.94,.157),
           (0,.663,.896,.089),(0,.805,.836,.039),(0,.871,.721,0)],night,HEAD,n=14,tip=ash)
    for s in sides:
        p=LEFT if s<0 else RIGHT
        stroke([(s*.188,.393,.97,0),(s*.161,.485,.95,.013),(s*.133,.537,.924,0)],ivory,HEAD,CORE)
        brush([(s*.111,-.12,.42,.038),(s*.139,-.32,.215,.021),(s*.171,-.28,.084,.021)],ash)
        for j in range(3):
            a=s*.171+.041*(j-1)
            brush([(s*.171,-.28,.09,.014),(a,-.17,.067,.016),(a,-.135,.012,0)],soot,n=5)
        for j in range(48):
            u=j/30
            y=R(-.06,.49)
            x=s*R(.119,.244)
            z=.606+.58*y+R(-.161,.185)
            stroke([(x,y,z,.056),(x*1.17,y-.168,z,.067),
                    (x*1.33,y-.433,z+.52*(u-.51),0)],night,HEAD if y>.33 else BODY,tip=ash if j%3 else soot)
        for k in range(3):
            for j in range(14):
                u=j/13
                spread=(1-.224*k)*R(.97,1.03)
                x=s*(1.616-.786*u*u)*spread
                y=(.36-1.53*u+R(-.103,.127))*spread
                z=1.037-.761*u+.091*k+R(-.06,.06)
                path=[(s*.127,.23-.48*u,.653,.09),(s*.493,.326-.664*u,.761+.029*k,.136),
                      (x*.73,y*.748,z*.7+.257,.108),(x*.921,y*.94,z,.061),(x,y,z+R(.005,.196),0)]
                stroke(path,rng.choice([soot,night,ash]),p,tip=ember if k==0 else soot,axis=(0,1,.56))
                if not k:
                    stroke([(x*.51,y*.41,z+.038,.02),(x*.832,y*.83,z+.08,.037),
                            (x*R(.95,1.16),y-.101,z+.075,0)],ember,p,LIGHT,tip=ivory,axis=(0,1,0))
                    brush([(x*.83,y*.87,z+.039,0),(x*.92,y*.931,z+.017,.016),(x,y,z+.077,0)],ember,p,LIGHT,n=5,tip=ivory)
    for i in range(19):
        x=R(-.379,.379)
        y=R(-1.64,-1.074)
        stroke([(0,-.28,.546,.082),(x*.66,-.91,.419,.091),(x,y,.26,.043),
                (x*1.2,y-.17,.089,0)],night,TAIL,tip=ember,axis=(1,0,0))


def export(name, draw):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    V.clear()
    F.clear()
    C.clear()
    masks.clear()
    draw()
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(V, [], F)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for poly in mesh.polygons:
        poly.use_smooth = True
    uv = mesh.uv_layers.new()
    for loop in mesh.loops:
        part, fx = masks[loop.vertex_index]
        uv.data[loop.index].uv = (part, 1-fx)
    paint = mesh.color_attributes.new('Paint', 'BYTE_COLOR', 'POINT')
    tree = BVHTree.FromPolygons(V, [f for f in F if masks[f[0]][1] != CRACK])
    rays = [Vector((cos(i*2.4), sin(i*2.4), i/6-1)).normalized() for i in range(13)]
    for i, vertex in enumerate(mesh.vertices):
        normal = vertex.normal
        origin = vertex.co + normal*.007
        occlusion = 0
        for ray in rays:
            direction = (normal+ray).normalized()
            distance = tree.ray_cast(origin, direction, .25)[3]
            if distance is not None:
                occlusion += (1-distance/.25)/len(rays)
        shade = min(.84, .21-.19*normal.z+.78*occlusion)
        color = C[i].lerp(rgb(0x302650), shade) if masks[i][1]==0 else C[i]
        paint.data[i].color_srgb = (*color, 1)
    path = OUT/(name+'.glb')
    obj.data.materials.append(bpy.data.materials.new('Gouache'))
    bpy.ops.export_scene.gltf(filepath=str(path), export_vertex_color='ACTIVE', export_animations=False)
    print(name, path.stat().st_size, len(mesh.loop_triangles))
    assert path.stat().st_size < 1_000_000


if __name__ == '__main__':
    for kind, artist in [('ink-hound', hound), ('shell-back', shell), ('whisper', whisper),
                     ('bell-warden', warden), ('ice-fish', fish), ('ember-crow', crow)]:
        export(kind, artist)
