"""Kalça, boyun ve kuyruk katmanları. Dirsek ve dizde kesintisiz iç kabuk."""
from tas import ag, Hide, V, Y, WARM, SIDES, rand, pi, rod, plate, stone, stitch, vertex, near

SPINE = [(0,16.7,-5.5,1.1,1.2),(0,16.3,-4.06,1.53,1.42),(0,14.8,-3.19,1.64,1.5),
         (0,12.6,-3.52,1.83,1.81),(0,10.34,-3.25,2.21,2.05),(0,8.4,-1.75,3.02,2.76),
         (0,7.4,.4,3.69,3.36),(0,6.76,3.2,3.52,3.13),(0,6.15,6.3,3.23,2.81),
         (0,5.66,8.3,2.91,2.52),(0,4.7,10.6,2.01,1.9),(0,4,11.8,.8,.7)]
TAIL = [(0,5.7,8.4,2.2,2.13),(-1.2,4.14,11.9,2.12,1.86),(-4.6,1.98,15.6,1.69,1.49),
        (-8.8,1.64,16.2,1.44,1.27),(-13.4,1.3,14.6,1.16,1.02),(-15.7,1.1,10.6,.95,.79),
        (-16.2,.9,6.2,.77,.63),(-15.93,.71,3.5,.54,.47),(-15.31,.41,-.84,.013,.013)]
ARM = [(2,9.3,-1.26,1.5,1.69),(3.92,8.51,-1.48,1.97,1.95),(4.76,7,-.94,1.69,1.61),
       (4.9,5.7,-.5,1.39,1.46),(4.88,3.64,-2.09,1.35,1.36),(4.72,1.85,-4.06,1.26,1.16),
       (4.59,1.19,-5.71,1.53,1.06),(4.55,1,-6.93,1.27,.83)]
LEG = [(2.44,6.68,7.55,1.38,1.45),(4.12,6.66,6.89,2.15,2.17),(5.04,5.42,5.1,2.02,1.85),
       (5.2,3.91,4.06,1.66,1.32),(5.19,2.99,5.22,1.11,1.04),(5.24,1.74,5.65,1.04,.94),
       (5.23,1.01,3.86,1.35,.91),(5.14,.88,2.54,1.21,.81)]


def chevron(s,y,z,w,bone,i):
    # Kesitte ilk üç köşe alttaki koyu pahı, son üç köşe taşın yüzünü taşır.
    section = [(0,0),(.09,-.21),(.52,-.34),(.92,-.28),(1,0),(.76,.17),(.32,.35),(.08,.24)]
    prev = []
    for t in (0,.27,.57,.84,1):
        row = []
        outer = 1-t
        for h,d in section:
            x = w*outer*(.89+.25*h)-.018
            drop = (1.23+.19*w-.28*max(i-8,0))*t
            height = 2.1*h-drop
            pos = [s*x,y+height,z+1.19*outer**2-.39*t-d+.21*height]
            normal = V([s*(.24+.6*outer),h-.39,-1 if d>0 else .87 if d<0 else -.13])
            if h==0:
                normal[1] = -1
            uv = (247+412*(i%2)+216*(t-.5),1780-202*h-43*t)
            light = (.29 if d<=0 else 1.52 if h<.1 else 1.12-.7*h)
            color = WARM*light*(.59+.68*t)*(.79 if i>8 else 1)
            row.append(vertex(pos,normal,uv,bone,color))
        if prev:
            a,b = (prev,row) if s>0 else (row,prev)
            # Uzakta yalnız okun dış yüzü ve açılan göğüs kenarı görünür.
            stitch(a[4:]+a[:1],b[4:]+b[:1],False)
            start = len(ag.indices)
            stitch(a[:5],b[:5],False)
            near(start)
        if t==0 or t==1:
            start = len(ag.indices)
            for k in range(1,len(row)-1):
                face = (row[0],row[k],row[k+1])
                ag.indices.append(face if (t==1)==(s>0) else face[::-1])
            if t==0:
                near(start)
        prev = row


def breast(s,side):
    # Açılan her yarı, kaburganın kendi menteşesine bağlı.
    for i,(y,z,w) in enumerate([(15,-5.12,1.24),(14,-5.12,1.36),(12.96,-5.41,1.49),
            (11.92,-5.5,1.66),(10.91,-5.32,1.86),(9.82,-5.07,2.14),
            (8.64,-4.65,2.24),(7.55,-4.1,2.29),(6.51,-3.47,2.36),(5.55,-2.46,2.48),
            (4.74,-1.21,2.42),(4.12,.29,2.34)]):
        bone = ['boyun3','boyun2','boyun2','boyun1','boyun1'][i] if i<5 else 'kaburga'+side if i<9 else 'gogus'
        chevron(s,y,z,w*1.12,bone,i)


def body():
    spine = Hide(SPINE,['bas','boyun3','boyun2','boyun1','gogus','govde','kuyruk1'],
                 [(.12,1.29),(1.52,2.52),(2.54,3.53),(3.55,4.68),(6.43,8.12),(9,10.8)],34,12)
    for i in range(17):
        t = .37+i*.55
        w = spine.row(t)[3]
        spine.tile(t,t+1.24,0,w*.64,(.18 if i==0 else .95)+rand(0,.65),.9,far=i%4==0)
        for s,_ in SIDES:
            for k in range(3 if i<8 else 4):
                a = (.61+.63*k+rand(-.13,.13))*s
                spine.tile(t,t+rand(.92,1.37),a,w*rand(.39,.54),rand(.29,.86),.98,
                           -s*rand(.03,.28),hot=(i+2*k+s)%13==0 and k>0)
    for s,side in SIDES:
        breast(s,side)
        m = V([s,1,1])
        for j in range(3):
            for k in range(3):
                base = V([1.76+.63*k,10.37-.55*k-.64*j,-2.35+.38*j+.26*k])
                tip = V([4.02+2.14*k-.17*j,12.1-.49*k-1.59*j,-1.31+1.14*j+.38*k])
                plate(m*base,m*tip,m*[.51,.93,-.66],1.33+.14*k,'kol'+side if k else 'gogus',1.35,.53)
        for j in range(6):
            t = 1.06+.53*j
            spine.tile(t,t+1.38,s*1.46,1.04,1.48,1.03,-.46*s,hot=j==3)

        for i in range(7):
            t = .93+i*.52
            spine.tile(t,t+1.14,2.52*s,spine.row(t)[3]*.47,.43,1.08,-.25*s,
                       hot=(i+s)%5==0)
        for j in range(4):
            for k in range(3):
                base = V([s*(1.32+k*.8),10.64-.4*k-1.02*j,-2.84+.48*k+.56*j])
                tip = V([s*(3.84+k*2.36-.31*j),10.8-.81*k-1.47*j,-3.14+.68*k+.87*j])
                plate(base,tip,[s*.78,.71,-.71],1.41+.17*k,'kol'+side if k else 'gogus',
                      1.28,.48,hot=k==1 and j==1,far=(j,k) in ((0,2),(1,1),(2,2)))
    tail = Hide(TAIL,['govde','kuyruk1','kuyruk2','kuyruk3','kuyruk4'],
                [(.05,.79),(1.59,2.44),(3.5,4.42),(5.48,6.49)],31,10,axis=Y)
    for j in range(26):
        t = .22+7.29*(1-(1-j/26)**1.28)
        r = tail.row(t)[3]
        for k in (-2,-1,0,1,2):
            a = pi/2+k*.76+rand(-.12,.12)
            e = min(8,t+(.52+.22*r)*rand(.88,1.12))
            crest = [.39,.63,1.07,1.43,1.18,.71][j%6]
            tail.tile(t,e,a,r*rand(.58,.78),r*(crest if k==0 else .28),
                      .99,turn=-.09*k,hot=(j+3*k)%9==0 and abs(k)<=1,far=k==0 and j%2==0)
    plate([-15.98,.74,3.68],[-14.83,.24,-2.44],Y,.58,'kuyruk4',1.25,.49,far=True)


def paws(s,side,rear):
    bone = ('ayak' if rear else 'pence')+side
    foot = ('ayak' if rear else 'tirnak')+side
    x,z,r = (5.15,2.52,.86) if rear else (4.55,-6.92,1.)
    for j in (-1,0,1):
        def toe(t,y,w):
            return (s*(x+j*r*(1.17+.26*t)),r*y,z-(t-.3*abs(j))*r,w*r,w*r)
        rod([toe(-1.12,.93,.49),toe(-.51,.74,.67),toe(.22,.65,.64),
             toe(.81,.67,.58),toe(1.21,.73,.32)],bone,.71,7,uv=stone)
        rod([toe(.64,.79,.24),toe(1,.94,.51),toe(1.51,.76,.382),
             toe(2.03,.41,.228),toe(2.29,.02,.012)],foot,WARM*1.92,7,uv=lambda p,t,c,d: (244+98*c,1524+236*t))
        for k in range(3):
            t = -.97+.44*k
            plate(toe(t,1.15,.1)[:3],toe(t+1.1,1.31,.1)[:3],Y,.62*r,bone,1.14)


def legs():
    for s,side in SIDES:
        for rear,path in enumerate([ARM,LEG]):
            start = len(ag.points)
            bones = ['but','diz','ayak'] if rear else ['kol','onkol','pence']
            leg = Hide(V(path)*[s,1,1,1,1], [name+side for name in bones],
                       [(2.45,3.5),(4.45,5.48)],19,10,tone=.64)
            for j in range(9):
                t = .31+j*.59
                w = leg.row(t)[3]
                for k in range(7):
                    a = s*(pi+k*2*pi/7+.33*(j%2)+rand(-.14,.14))
                    leg.tile(t,t+rand(1.14,1.78),a,w*rand(.52,.69),rand(.22,.88)*(1 if t<4.3 else .67),
                             rand(.8,1.12),s*rand(-.26,.24),hot=k in (0,6) and (j+k+s)%4==0,
                             far=not rear and j==5 and k==0)
            # Tabanla temas eden kenarı yumuşatarak yere yatır.
            pad = .28
            for point in ag.points[start:]:
                if point[1]<pad:
                    point[1] = pad*pad/(2*pad-point[1])
            paws(s,side,rear)
