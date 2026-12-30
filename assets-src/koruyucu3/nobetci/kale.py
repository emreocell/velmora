"""Kuleler, kapı boşluğu ve ayrı salıncak."""
from math import cos, sin, pi
import numpy as np
import atlas as a
from yontu import quad, unit, block, lathe, drum, rot, tuft, moss, wall, rand, tex, V, I, body

KEEP = 'kale'
HEAD = 'gozcu'
BELL = 'can'
SIDES = [(-1,'_n'),(1,'_p')]
SAND = [1.12,1.06,.97]
SLATE = [.49,.52,.57]

def arch(bone,center,r,width,depth,n=9,turn=I,mesh=body,far=True):
    step = pi/n
    for i in range(n):
        theta = step*(i+.5)-pi/2
        key = i==n//2
        thick = width*(1.25 if key else 1)
        p = center+turn@V([r*sin(theta),r*cos(theta),-.045*key])
        inner = r-width/2
        block(bone,p,(inner*step*1.02,thick,depth),width*.115,tone=SAND,
              matrix=turn@rot(2,-theta),taper=1+width/inner,far=far,mesh=mesh)

def niche(bone,p,r,h,turn=I,lit=False,open_back=False,far=False):
    """İki söve, derin iç yüz ve tek açıklık."""
    def put(y,size,z=0,x=0,**opts):
        block(bone,p+turn@V([x,y,z]),size,.034,matrix=turn,far=far,**opts)
    if not open_back:
        tile = a.LIGHT if lit else a.IRON
        put(h*.52,(r*1.93,h*1.05,.13),.05,tile=tile,tone=.22 if lit else .52,glow=1 if lit else 0)
        for j in range(3):
            put(h+r*(j+.5)*.25,(r*(1.88-.24*j),r*.28,.13),.05,
                tile=tile,tone=.24 if lit else .52,glow=.84 if lit else 0)
    arch(bone,p+turn@V([0,h,0]),r,.31*r,.37,7,turn,far=far)
    for s in (-1,1):
        put(h*.5,(.34*r,h,.29),0,r*s,tone=SAND)
        put(h,(.52*r,.11,.4),0,r*s,tone=1.35)
    put(.01,(2.52*r,.14,.46),tone=SAND)

def bell():
    # Detay levhasında dökümün ölçülen yükseklikleri ve yarıçapları.
    rings = [(7.78,.03,325),(7.76,.73,324),(7.68,.92,314),(7.73,.96,301),
             (7.9,.86,277),(7.94,.83,264),(7.98,.83,259),(8.04,.77,248),
             (8.34,.64,208),(8.85,.56,151),(8.91,.59,142),(9.07,.56,119),
             (9.12,.55,115),(9.24,.46,104),(9.33,.28,96),(9.36,.07,92)]
    def bronze(i,c,s):
        y,r,v = rings[i]
        if i<2:
            return tex(a.DARK,.5+.46*c,.5+.45*s)
        return (1807-139*r*c,550+v+7*s)
    def heat(i,c,s):
        return [.74,.46,.2,.32,.11,.04,.14,.03][i] if i<8 else .04
    lathe(BELL,[0,0,-1.06],[(y,r) for y,r,_ in rings],sides=40,glow=heat,uv=bronze,tone=1.38)
    # Dökümün çatlağı aynı çan yüzeyini izler.
    def fissure(path):
        for j,(x,y,w) in enumerate(path):
            r = np.interp(y,*zip(*[(h,r) for h,r,_ in rings[2:]]))
            for side in (-1,1):
                u = x+side*w
                z = -np.sqrt(r*r-u*u)-.012
                body.point([u,y,z-1.06],unit(V([u,-.21,z])),tex(a.GOLD,.5+.4*side,.6),BELL,1.22,.97)
            i = len(body.xyz)-4
            if j:
                quad(body.tri,i,i+2,i+3,i+1)
    fissure([(-.49,7.97,.012),(-.34,8.09,.026),(-.29,8.22,.014),(-.11,8.29,.043),
             (-.16,8.35,.025),(.11,8.46,.035),(.19,8.61,.018),(.32,8.72,.01),(.29,8.91,.002)])
    fissure([(-.01,8.39,.02),(-.12,8.54,.019),(-.27,8.61,.004)])
    drum(BELL,[0,9.86,-1.06],.095,1.09,tile=a.IRON,sides=10)
    drum(BELL,[0,7.7,-1.06],.105,.52,tile=a.GOLD,sides=10,tone=.6)
    drum(BELL,[0,7.48,-1.06],.16,.2,tile=a.GOLD,sides=10,tone=.45)
    drum(BELL,[0,9.6,-1.06],.29,.19,matrix=rot(0,pi/2),tile=a.GOLD,tone=.43)
    for s,suffix in SIDES:
        hinge = 'kafes'+suffix
        for i,x in enumerate((.45,.92,1.29)):
            top = (10.44,10.24,9.7)[i]
            block(hinge,[s*x,(top+7.28)/2,-2.11],(.068,top-7.28,.076),.02,a.IRON,.85)
        for y in (7.57,9.48):
            block(hinge,[s*.73,y,-2.12],(1.29,.082,.07),.02,a.IRON)
            block(hinge,[s*1.35,y,-2.11],(.16,.19,.21),.03,a.GOLD,.55,far=False)

def keep():
    # Kasanın arkası ve altı, ön ve yan kemerlerdeki boşluk.
    block(KEEP,[0,8.89,.78],(4.35,3.78,2.34),.12,a.ASHLAR,.68)
    block(KEEP,[0,10.46,-1.05],(3.1,.34,.38),.054,a.IRON)
    for j in range(6):
        block(KEEP,[0,7.57+.537*j,-.44],(2.83,.54,.18),.035,a.ASHLAR,.24,
              glow=(.81,.68,.48,.31,.16,.07)[j])
    for y,h,w,d in [(6.68,.64,4.2,3.23),(7,.55,5.08,4.16),(10.98,.8,4.84,3.86)]:
        block(KEEP,[0,y,0],(w,h,d),.095,a.ASHLAR,taper=1.14 if y<7 else 1.)
    for i in range(9):
        block(KEEP,[(i-4)*.56,6.55,-1.7],(.29,.54,.51),.07,tone=.68,taper=1.1,far=False)
    for s,suffix in SIDES:
        for j in range(3):
            block(KEEP,[s*1.94,7.8+1.08*j,-1.24],(1.13,1.086,1.46),.085,wall())
            block(KEEP,[s*1.55,7.57+j*.603,-2.04],(.33,.607,.46),.037,tone=SAND)
            block(KEEP,[s*2.29,7.94+1.33*j,-1.91],(.48,1.34,.54),.064,a.ASHLAR,1.04)
        block(KEEP,[s*1.55,9.07,-2.05],(.5,.21,.61),.045,tone=1.26)
        block(KEEP,[s*2.13,10.48,-1.56],(.78,1.31,.9),.09,a.ASHLAR)
        block(KEEP,[s*2.29,10.94,-2.18],(.081,.31,.043),.018,a.IRON)
        block(KEEP,[s*2.29,11.48,-1.92],(.54,.27,.59),.05)
        # Saçak, yan kemer ve üst burç.
        turn = rot(1,-s*pi/2)
        for z in (-1.28,1.24):
            block(KEEP,[s*2.43,8.86,z],(.69,3.54,.83),.09,a.ASHLAR)
        block(KEEP,[s*2.38,10.14,0],(.75,2.12,3.34),.09,a.ASHLAR)
        niche(KEEP,V([s*2.65,7.26,0]),.81,1.03,turn,open_back=True,far=True)
        block(KEEP,[s*2.42,7.05,0],(.91,.59,3.8),.08,a.ASHLAR)
        block(KEEP,[s*2.41,11.34,-.12],(.91,.36,3.93),.08,wall())
        block(KEEP,[s*1.58,11.84,.47],(1.53,1.36,2.48),.08,a.ASHLAR)
        niche(KEEP,V([s*1.58,11.31,-.84]),.37,.59)
        block(KEEP,[s*2.03,12.57,1.24],(.61,1.38,.66),.04,a.MASON)
        block(KEEP,[s*2.03,13.22,1.24],(.74,.21,.79),.04)
        for z in (-1.3,.13,1.41):
            tuft(KEEP,V([s*2.13,11.46,z]),1.23,.82)
    for i in range(5):
        block(KEEP,[(i-2)*.89,7.04,-2.01],(.9,.49,.51),.067)
    for s in (-1,1):
        block(KEEP,[s*1.57,10.36,-1.63],(1,1.06,.75),.057,a.ASHLAR)
    arch(KEEP,V([0,9.06,-1.8]),1.56,.36,.83,13,far=True)
    for i in range(7):
        block(KEEP,[(i-3)*.67,11.2,-1.87],(.69,.37,.43),.056)
    for s in (-1,1):
        moss(KEEP,V([s*1.75,11.41,-2.06]),.95+s*.27)
        tuft(KEEP,V([s*2.02,11.44,-1.87]),1.08,.79+s*.1)
        tuft(KEEP,V([s*1.21,11.4,-1.67]),.68,.53)
        moss(KEEP,V([s*1.61,7.29,-2.18]),.58)
    bell()

def head():
    block(HEAD,[0,12.43,-.54],(1.68,2.25,1.56),.084,a.ASHLAR)
    drum(HEAD,[0,11.52,-.42],.78,.62,tile=a.ROCK,tone=.61)
    niche(HEAD,V([0,12.24,-1.42]),.34,.59,lit=True,far=True)
    block(HEAD,[0,13.6,-.54],(1.93,.31,1.83),.05,wall())
    for s in (-1,1):
        for z in (-1.24,.15):
            block(HEAD,[s*.72,13.92,z],(.39,rand(.38,.62),.39),.044)
        block(HEAD,[s*.73,11.84,-1.46],(.28,1.04,.42),.06,
              matrix=rot(0,.27),taper=.61)
    for i in (-1,1):
        for z in (-1.24,.15):
            block(HEAD,[i*.265,13.81,z],(.31,.23,.34),.041)
        block(HEAD,[i*.73,13.84,-.52],(.35,.24,.32),.041)
        block(HEAD,[.843*i,12.84,-.53],(.058,.45,.116),.027,a.IRON)
    for i in range(5):
        block(HEAD,[(i-2)*.35,13.4,-1.35],(.15,.23,.23),.03,far=False)
    for i in range(6):
        block(HEAD,[0,11.42+i*.13,-2.04+i*.12],(.72,.18,.26),.032,far=False)

def back():
    for s in (-1,1):
        block(KEEP,[1.84*s,9.1,1.99],(.59,4.04,.79),.09,a.ASHLAR,
              matrix=rot(0,-.12),taper=.72)
        block(KEEP,[1.84*s,7.37,2.22],(.85,.71,.94),.09,wall())
        niche(KEEP,V([s*1.04,9.03,2]),.43,.78,rot(1,pi))
    block(KEEP,[0,8.76,2.17],(1.91,3.64,.74),.11,a.ASHLAR,.6)
    for flight in range(2):
        for j in range(12):
            x = (j-5.5)*.31*(-1 if flight else 1)
            y = 7.29+flight*2.01+j*.17
            z = 2.69 if flight else 2.94
            depth = 1.24 if j!=9 else .89
            block(KEEP,[x,y,z],(.341,.37,depth),.044,rough=.28)
            block(KEEP,[x,y-.27,z-.31],(.362,.39,depth-.17),.055,tone=.66,far=False)
            if j in (0,5,10):
                tuft(KEEP,V([x,y+.18,z+.35]),.65,.53)
        edge = (2*flight-1)*1.78
        block(KEEP,[edge,7.18+flight*2,2.65],(.68,.54,1.58),.088,a.ASHLAR)
        block(KEEP,[edge,6.83+flight*2,2.45],(.49,.48,1.12),.064,taper=1.21)
    block(KEEP,[-1.76,11.04,2.48],(.65,.5,1.61),.079,a.ASHLAR)
    block(KEEP,[-1.76,10.69,2.38],(.46,.43,1.16),.058,taper=1.21)
    for i in range(5):
        h = (.68,.33,.58,.23,.42)[i]
        block(KEEP,[.72*(i-2),11.32+h*.5,1.68],(.68,h,.56),.061)
    for s in (-1,1):
        for i in range(3):
            block(KEEP,[1.82*s,8.34+i*.81,2.23],(.63,.87,.62),.086,rough=.36)
        tuft(KEEP,V([s*1.74,10.43,2.24]),.76,.79)
