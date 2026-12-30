"""Kapak, burun, dudak ve şakaklar tek kesintisiz yüzeyde."""
from math import exp, sin, cos, pi
import numpy as np
from atlas import V, FACE, GRAIN
from dal import body, grid, unit, twig, card, ivy, R, SIDES, X, Y, Z, uv

# face.ts göz ve ağız ışıklarının uzayı.
SCALE = 2.1
PITCH = -.16
C,S = cos(PITCH),sin(PITCH)
ROT = V([[1,0,0],[0,C,-S],[0,S,C]])
CENTER = V([0,12.705,-1.882])

# Yükseklik, yarı en, öndeki derinlik, resimdeki çene sınırı.
PROFILE = V([
    [-.86,.041,.46,12],[-.83,.144,.53,28],[-.74,.276,.56,55],[-.54,.41,.59,85],
    [-.32,.49,.635,107],[-.09,.568,.688,127],[.12,.598,.715,126],
    [.36,.624,.72,126],[.63,.65,.68,125],[.83,.55,.54,107],[1.03,.24,.21,70],[1.08,.02,.05,12]])

def features(x,y):
    x = abs(x)
    def oval(u,v,w,h):
        return exp(-((x-u)/w)**2-((y-v)/h)**2)
    brow = .058*oval(.23,.32,.26,.10)-.045*oval(.24,.14,.16,.095)
    lid = .024*oval(.25,.064,.135,.064)-.017*oval(.24,.026,.145,.021)
    nose = .195*oval(0,-.17,.073,.329)+.071*oval(0,-.272,.088,.068)+.047*oval(.078,-.29,.038,.043)
    lip = .045*oval(.04,-.453,.10,.034)+.038*oval(0,-.534,.119,.032)
    return brow+lid+nose+lip+.036*oval(.31,-.14,.14,.157)+.041*oval(0,-.75,.14,.117)

def carve():
    points,tex = [],[]
    for y in np.linspace(1.08,-.86,49):
        w,d,pixels = [np.interp(y,PROFILE[:,0],col) for col in PROFILE.T[1:]]
        row,paint = [],[]
        for a in np.linspace(-pi,pi,65):
            x,c = w*sin(a),cos(a)
            z = .025-(d+.025)*c
            if c>0:
                z -= features(x,y)*c
            row.append(CENTER+SCALE*ROT@V([-x,y,z]))
            paint.append(FACE+[226+sin(a)*pixels,262-y*204] if c>0 else uv(GRAIN,.5+.46*sin(a),.52-.43*y))
        points.append(row)
        tex.append(paint)
    down,right = np.gradient(V(points),axis=(0,1))
    normals = np.cross(down,right)
    rows = []
    for j,row in enumerate(points):
        rows.append([body.point(p,unit(normals[j,i]),tex[j][i],'bas',[.94,1.23,1.38]) for i,p in enumerate(row)])
    grid(rows,(3,3),reverse=True)

def ear(s):
    # Kaşık biçimli iç oyuk, yukarı kalkan sivri uç ve kabartma çevre.
    m = V([s,1,1])
    rows = []
    for t in np.linspace(0,1,11):
        row = []
        for u in np.linspace(-1,1,9):
            w = .33*(1-t)**.65*(1+.65*sin(t*pi))
            p = m*[.72+1.12*t-.22*w*u,12.28+.68*t+.54*t*t+w*u,-2.89+.96*t-.13*u*u]
            tex = FACE+[341+61*t,258-42*t-32*u*(1-t)]
            row.append(body.point(p,unit(m*[.44,-.82*u,-1]),tex,'bas',1.22))
        rows.append(row)
    grid(rows,(2,2),reverse=s<0)
    for k in [0,-1]:
        twig([(*body.xyz[r[k]],.081*(1-i/10)**.52+.009) for i,r in enumerate(rows)],'bas',6,axis=Y,tile=GRAIN,tint=.51)

def locks(s):
    for i in range(6):
        z = .45*i
        x = .11*i+.27*sin(i*1.76)
        path = [(.14,13.65+.14*i,-3.26+z,.18),(.86,14.28,-2.93+z,.32),
                (1.43+x,13.99,-2.22+z,.41),(1.45+x,12.82,-1.55+z,.36),
                (1.23+x,11.66,-2.12+z+.31*sin(i),.32),(1.62+x,10.88,-2.4+z,.34),
                (2.4+x,10.14,-2.82+z,.36),(3.28+x,9.95-.25*i,-2.57+z,.035)]
        twig(V(path)*[s,1,1,1],steps=21,tint=1.24 if i==0 else .91,axis=Z)
    for i in range(4):
        x = i*.31
        path = [(.01+x,13.34+x,-3.28+.42*x,.048),(.33+x,13.92+.54*x,-3.36+.36*x,.19),
                (.77+x,14.41,-2.67+.41*x,.29),(.59+x,14.94+.29*cos(i*4),-2+.32*x,.17),
                (1.22+x,15.49+.26*sin(i*4),-1.23+.21*x,.013)]
        twig(V(path)*[s,1,1,1],'bas',7,10,1.52)

def crown(s):
    for k in range(4):
        m = V([s,1,1])
        a = .15+k*.43
        along = V([cos(a),0,sin(a)])*m
        side = np.cross(Y,along)
        top = V([s*.51,13.23,-1.22])
        spine = []
        for i in range(9):
            t = i/8
            q = top+along*(t*(8.25+R(-.32,.32)))+side*(.34*sin(i*1.6+k))
            q[1] += 1.56*sin(t*2.7)+(-.39+1.03*k)*t+.37*sin(i*1.87+k*3+s)
            spine.append(q)
        twig([(*p,r) for p,r in zip(spine,[.67,.74,.56,.48,.39,.27,.16,.11,.062])],'bas',8,17,axis=Y)
        for i in [3,5,7,8]:
            origin = spine[i]
            rise = (-1 if i==5 or (i==8 and k%2==0) else 1)*R(.55,1.5)
            d = along*R(.57,1.6)+Y*rise+side*R(-1.42,1.42)
            b = origin+d*.46+Y*.24
            c = origin+d*.75+side*.15
            tip = origin+d
            twig([(*origin,.18 if i<6 else .091),(*b,.095),(*c,.052),(*tip,.014)],'bas',5,axis=Y,far=(1,2),steps=7)
            for p in (b,c,tip,tip):
                across = side*R(-.88,.88)+Y*R(.4,1.14)
                card(p,along*R(.64,1.3)+Y*R(-.57,.53)+side*R(-.65,.65),
                     R(.91,1.54),'bas',side=across,tint=[.74,1.02,.75])
        if k%2==0:
            ivy(spine[4],R(1.5,2.7),'bas')

def mantle():
    for i in range(9):
        a = (i-4)*.39
        path = []
        for j,(y,r,w) in enumerate([(14,.8,.41),(13,1.68,.43),(11.7,1.79,.35),
                (10.65,2.31,.42),(9.7,2.65,.37),(8.6,3.08,.43),(7.3,3.41,.25),(6.4,3.72,.015)]):
            t = a+.19*sin(j*1.59+i*1.16)
            path.append((r*sin(t),y,r*cos(t)-max(0,.32*(y-9)),w))
        twig(path,n=7,steps=17,tint=1.23,far=(3,2) if i%2 else 0)
        if i%3==1:
            ivy(V(path[4][:3])+Z*.25,2.48,'gogus')
    for s,_ in SIDES:
        for j in range(3):
            x = .24*j
            path = [(1.33,13.5,-2.07,.17),(1.64+x,12.22,-1.74,.24),
                    (1.46+x,11.21,-2.59+x,.19),(1.88+x,10.29,-3.02+x,.24),
                    (2.14+x,9.51,-3.26+x,.22),(1.86+x,8.45,-3.25+x,.21),
                    (2.31+x,7.53,-3.02+x,.33),(3.36+x,6.89+j*.71,-2.21,.01)]
            twig(V(path)*[s,1,1,1],n=7,steps=23,tint=1.35,far=(3,2) if j==1 else 0)
            if j==1 and s<0:
                ivy(V([s*2.49,9.68,-3.21]),2.8,'gogus')

def head():
    carve()
    for s,_ in SIDES:
        ear(s)
        locks(s)
        crown(s)
