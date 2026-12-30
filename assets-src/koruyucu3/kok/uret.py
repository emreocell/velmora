"""Depo kökünde python -B assets-src/koruyucu3/kok/uret.py"""
from math import sin, cos, tau
import numpy as np
from atlas import V, ag, GOLD
from dal import twig, body, thin, card, ivy, unit, R, SIDES, X, Y, Z
from bas import head, mantle
from raf import library, gallery, shelf
from yaz import save

def skirt():
    twig([(0,-.65,0,5.42,4.57),(0,.48,.28,5,4.3),(0,2.8,.32,4.18,3.74),
          (0,4.8,.11,3.11,2.82),(0,6.58,0,2.56,1.74),(0,8.74,0,2.94,1.81),
          (0,10,-.25,1.96,1.49),(0,11.7,-1,1.36,1.13),(0,13.1,-1,1,.83)],
         n=22,steps=23,tint=.6)
    for i,a in enumerate([.12,.33,.89,1.16,1.91,2.24,2.97,3.28,4.04,4.27,5,5.59,6.235]):
        shift = R(-.28,.28)
        flare = 1.58*sin(a)**2 + max(0,-cos(a))*1.13
        end = R(8.3,10.6)+flare
        thick = R(.76,1.21)
        def at(t,h,radius):
            return V([sin(t)*radius,h,-cos(t)*radius])
        path = [(a-.48,11.24,1.44,.36),(a-.23,9.55,2.45,.61),
                (a+shift,7.36,3.1,.56),(a-.13+shift,5.56,3.88,.71),
                (a+.09,4,4.9,.58),(a,2.62,5.45,.69),
                (a-.088,1.14,6.04+flare*.4,.88),(a-.04,.46,7.15+flare,.76),
                (a+shift*.5,.18,end-.8,.34),(a+shift,-.17,end,.014)]
        if cos(a)>.7:
            # Kaburgalar açılırken kalbin önündeki boşluğu koru.
            path = [(a,7.9,1.04,.28),(a+.5*shift,7.04,1.54,.41),
                    (a+shift,6.37,2.65,.54),*path[3:]]
        pts = [at(t,h,r) for t,h,r,w in path]
        twig([(*p,w*thick) for p,(_,_,_,w) in zip(pts,path)],n=9,steps=31,tint=R(.85,1.3),flute=.11,far=(3,2))
        for sign in [-1,1]:
            base = 1 if sign==1 else 3
            small = []
            for j,(t,h,r,w) in enumerate(path[base:]):
                k = sign*(.12+.08*sin(j*1.78+i))
                p = at(t+k,h+.21*sin(j*1.53),r+(.34 if j>0 else 0))
                if j==0:
                    p = pts[base]
                small.append((*p,.014 if h<0 else w*.41))
            twig(small,n=6,steps=19,tint=R(.8,1.17),far=0)
        if i%2:
            ivy(pts[-5]+unit(pts[-5]*[1,0,1])*.77,2.61,'govde',V([cos(a),0,sin(a)]))
        card(pts[-3]+Y*.3,-Y*.77,2,'govde','moss',V([cos(a),0,sin(a)]))
        card(pts[-3]+Y*.2,unit(pts[-3])+Y*.26,1.23,'govde',side=Y,tint=1.32)

def weave():
    # Önden çapraz inen iki saçak. Kitabın sağında bir kök dışa çatallanır.
    paths = [
        [(.96,10.46,-1.11,.27),(1.65,9.74,-2.09,.34),
         (2,9,-2.62,.35),(2.07,7.57,-3.41,.45),(1.64,6.72,-4.45,.49),
         (.44,6.09,-5.96,.38),(-.48,5.43,-6.34,.29),(-.72,4.91,-6.42,.21)],
        [(-.92,10.24,-1.14,.24),(-1.58,9.21,-2.52,.37),
         (-1.83,8.19,-2.88,.41),(-1.9,7.19,-3.46,.47),(-.54,5.96,-4.71,.43),
         (.78,5.16,-5.48,.51),(1.41,4.44,-5.94,.44),(2.78,3.43,-5.77,.3),
         (4.39,2.81,-5.52,.42),(5.35,1.44,-5.02,.32),(6.59,.57,-4.96,.36),(8,-.11,-5,.04)],
        [(-1.77,8.67,-.91,.43),(-2.26,7.57,-2.38,.51),(-2.95,6.16,-3.42,.52),(-3.22,4.94,-4.14,.48),
         (-4.04,4.29,-4.73,.41),(-4.66,2.92,-4.94,.49),(-5.81,2.38,-4.19,.42),
         (-7.36,1.98,-3.48,.44),(-8.42,.65,-3.39,.51),(-10,.18,-3.08,.26),(-11,-.12,-2.8,.02)],
        [(-3.03,2.45,-5.17,.31),(-3.27,1.62,-5.59,.47),(-3.86,1.03,-6.17,.41),
         (-4.83,.54,-6.88,.48),(-5.54,.68,-7.07,.21),(-6.41,-.09,-7.19,.016)]]
    for i,path in enumerate(paths):
        twig(path,n=8,steps=3*len(path),far=(3,2),tint=1.31,axis=Z)
        if i:
            anchor = path[[0,5,4,3][i]]
            ivy(V(anchor[:3])-Z*anchor[3],1.74 if i!=3 else .74,'govde')
    for i in range(4):
        x = (i-1.5)*.148
        stop = [3.89,3.53,3.71,4.05][i]
        twig([(-.62+x,5.17,-6.39,.115),(-.77+1.4*x,4.92,-6.42,.101),
              (-.94+2*x,4.66,-6.46,.083),(-.93+2.45*x,stop+.3,-6.53,.064),
              (-.81+2.58*x,stop,-6.48,.009)],n=6,steps=9,tint=1.43,far=0)
    for s,_ in SIDES:
        for j in range(3):
            z = -3.14+3.53*j
            path = [(4.18,4.25,z*.54,.49),(5.38,2.37,z*.79,.67),(6.62,1.7,z,.71),
                    (7.55,1.15,z+.7,.61),(8.91,.69,z+.17,.53),(10.3,.34,z-.14,.37),(11.7,-.14,z-.94,.03)]
            points = V(path)*[s,1,1,1]
            points[:,1] *= R(.79,1.12)
            points[:,0] *= R(.89,1.05)
            twig(points,n=7,steps=17,axis=Z,tint=R(.88,1.25),far=(4,2))
            ivy(points[3,:3]+X*s*.55,1.42,'govde',Z)

def ribs():
    crack = [(-.12,10.32,-2.55,.022),(.04,9.67,-3.06,.055),(-.16,9.13,-3.46,.09),
             (.13,8.74,-3.63,.081),(-.04,8.25,-3.73,.145),(.09,7.76,-3.68,.081),
             (-.17,7.29,-3.44,.074),(.06,6.89,-3.28,.065),(.16,6.3,-3.08,.02)]
    twig(crack,'yarik',7,tile=GOLD,glow=1,far=(1,2))
    for s,suffix in SIDES:
        b = 'kaburga'+suffix
        for i in range(5):
            y = 9.73-i*.71
            x,_,z,_ = crack[i+1]
            path = [(x+s*.055,y-.14,z+.16,.10,.19),(.48*s,y,z+.32,.43,.39),
                    (1.18*s,y+.34,z+.49,.54,.51),(1.99*s,y+.82,-2.41,.49,.59),
                    (2.81*s,y+.41,-2.03,.47,.52),(3.1*s,y-.52,-1.33,.06,.13)]
            twig(path,b,9,13,R(.97,1.34),axis=Y)
            if (i==1 and s<0) or (i==2 and s>0):
                twig([(x,y-.24,z,.05),(.38*s,y+.08,z-.09,.031),(.57*s,y+.11,z-.11,.028),(.93*s,y+.34,z+.01,.004)],b,5,tile=GOLD,glow=.9)
        for i in range(3):
            z = i*.73
            path = [(1.28,11.44,-1.47+z,.22,.18),(1.92,10.52,-1.94+z,.57,.32),
                    (2.66,10.29,-1.99+z,.86,.41),(3.52,10.01,-2+z,.88,.33),
                    (4.19,9.37,-1.87+z,.19,.064)]
            twig(V(path)*[s,1,1,1,1],'gogus',9,11,1.16,axis=Z)
        ivy(V([3.52*s,10.18,-2.31]),2.24,'gogus')

def limb(s,suffix,low):
    names = [name+('b' if low else '')+suffix for name in ['kol','dirsek','el','par']]
    m = V([s,1,1])
    if low:
        a,b,c = V([[3.014,7.865,-1.401],[5.874,5.2,-2.766],[9.189,3.77,-4.391]])*m
        d,palm = V([.30,-.75,-.45])*m,V([-.75,-.35,.35])*m
        size = .78
    else:
        a,b,c = V([[2.799,9.44,-.866],[6.364,7.192,-2.261],[10.782,8.82,-3.501]])*m
        d,palm = V([.52,.75,-.25])*m,V([-.55,.1,-.8])*m
        size = 1
    d = unit(d)
    side = unit(np.cross(d,palm))
    palm = np.cross(side,d)
    def bind(p):
        along = ((p-a)@(c-a))/((c-a)@(c-a))
        return ag.chain(names,[(.17,.69),(.71,1.06),(1.12,1.24)],along)
    for k in range(4):
        line = []
        for j in range(13):
            u = j/6
            p = a+(b-a)*min(1,u)+(c-b)*max(0,u-1)
            r = np.interp(u,[0,.5,1,1.29,1.88,2],[1.02,.78,.65,.72,.43,.35])*size
            if k:
                t = k*tau/3+u*3.4
                p += (Y*cos(t)+Z*sin(t))*r*.95*sin(u*1.57)**.38
                r *= .48
            p += Z*.34*sin(u*3.14)
            line.append((*p,r))
        distant = (2,2) if k==0 else (3,2) if k==1 else 0
        twig(line,bind,7 if k else 10,18,R(.96,1.31),axis=Z,far=distant)
    anchor = b*.37+c*.63-Z*.38
    ivy(anchor,(2.72+.42*s)*size,bind(anchor))
    wrist,finger = names[2:]
    knuckle = c+1.55*d*size
    twig([(*(c+size*length*d),size*w,size*h) for length,w,h in
          [(-.32,.153,.14),(0,.36,.32),(.62,.54,.31),(1.2,.61,.23),(1.56,.52,.22),(1.7,.16,.081)]],
         wrist,9,10,axis=side)
    for i in range(4):
        x = (i-1.5)*.362
        length = [.96,1.27,1.39,1.11][i]
        line = []
        for f,g,w in [(-.42,.01,.151),(0,0,.149),(.48,.07,.129),(.87,.31,.112),(1.05,.64,.067),(1,1,.008)]:
            p = knuckle+size*(x*(1+f*.64)*side+length*(d*f+palm*g))
            line.append((*p,w*size))
        twig(line,lambda p:ag.chain([wrist,finger],[(-.42,.12)],(p-knuckle)@d/size),6,10,1.23,axis=side)
    twig([(*(c+size*(d*f+side*s*w+palm*g)),r*size) for f,w,g,r in
          [(.37,.26,.05,.24),(.7,.64,.28,.188),(1.24,.9,.48,.144),(1.6,.88,.81,.079),(1.78,.69,1,.012)]],
         wrist,7,10,axis=side,tint=1.12)

if __name__=='__main__':
    for build in [head,skirt,library,ribs,mantle,gallery]:
        build()
        print(build.__name__,len(body.tri),len(body.far),len(thin.tri))
    for s,suffix in SIDES:
        for low in [True,False]:
            limb(s,suffix,low)
    weave()
    shelf(.779,3.79,8.04,.63,1.49,'gogus')
    for s,_ in SIDES:
        for i in range(2):
            z = .61*i
            ledge = [(1.25,10.81,-2.15+z,.23,.18),(2.18,10.34,-2.62+z,.5,.25),
                     (2.98,10.05,-2.83+z,.63,.27),(3.67,9.65,-2.81+z,.59,.18),
                     (4.12,9.06,-2.44+z,.26,.026)]
            twig(V(ledge)*[s,1,1,1,1],'gogus',8,11,1.27,axis=Z,far=0)
        card(V([s*2.96,10.26,-3.14]),[s*.28,-.59,-.09],1.37,'gogus','moss',X,[.62,1.12,.74])
    for p in [(3.78,3.6,-5.62),(-5.29,2.87,-4.45),(-7.15,2.37,-3.76),(5.81,1.33,-5.34)]:
        card(V(p),[.17,-.76,-.35],1.75,'govde','moss',X,[.61,1.05,.67])
        ivy(V(p)-Y*.21,1.18,'govde')
    save(dict(govde=body,tuy=thin))
