"""Depo kökünde python -B assets-src/koruyucu3/nobetci/uret.py"""
from math import pi, sin, cos, tau
import atlas as a
from glb import save
from yontu import block, lathe, drum, rot, tuft, moss, unit, wall, rand, tex, V, X, Y, Z, meshes
from kale import SIDES, arch, niche, keep, head, back, SLATE

def pivot(bone,p,r,length):
    drum(bone,p,r,length,matrix=rot(2,pi/2),tone=SLATE,tile=a.ROCK)
    if bone.startswith('dirsek'):
        for f in (-1,1):
            drum(bone,p+X*f*.52,r+.047,.16,matrix=rot(2,pi/2),tone=.63,tile=a.ASHLAR,sides=12)
    for s in (-1,1):
        def hub(j,c,d):
            return tex(a.HUB,.5+c*.49*profile[j][1]/r,.5-d*.49*profile[j][1]/r)
        profile = [(-.14,.72*r,.55),(.01,.94*r,.85),(.09,.83*r,1.12),(.1,.005,1)]
        lathe(bone,p+s*X*length*.5,profile,uv=hub,matrix=rot(2,-s*pi/2),sides=16)

def fingers(s,k):
    hand = 'el'+k
    first = len(meshes['govde'].xyz)
    x = 4.35*s
    block(hand,[x,2.21,.06],(1.72,1.02,1.19),.18,a.ROCK,.7,taper=1.09)
    for i in range(4):
        f = (i-1.5)*.48
        mid = x+s*f
        lift = [.07,0,.04,.19][i]
        block(hand,[mid,2.15,-.58],(.49,1.04,.47),.089,matrix=rot(2,-f*s*.09))
        for j,(y,z,angle,h) in enumerate([(1.26,-.61,-.18,.72),(.78,-.17,-.89,.64),(.69,.35,-1.62,.48)]):
            p = V([mid-f*s*.045*j,y+lift,z])
            block(hand,p,(.434,h,.51),.092,tone=1-.1*j,matrix=rot(0,angle))
            if j!=2:
                drum(hand,p+rot(0,angle)@Y*h*.51,.2,.36,matrix=rot(2,pi/2),tone=SLATE,sides=8,far=False)
    for i,(u,y,z) in enumerate([(1.01,2.24,.23),(1.32,1.87,.17),(1.48,1.41,.09)]):
        block(hand,[x-s*u,y,z],(.5,.61,.55),.122,matrix=rot(2,s*(i*.23-.48))@rot(0,.36))

    turn(first,V([x,2.78,0]),rot(1,-s*.88))

def turn(first,center,matrix):
    geo = meshes['govde']
    for i in range(first,len(geo.xyz)):
        geo.xyz[i] = center+matrix@(geo.xyz[i]-center)
        geo.n[i] = matrix@geo.n[i]

def taper_arm(geo,start,x):
    # Bilekte daralan, köşeleri yuvarlanan kovan. Normal, dönüşümün ters devriğiyle taşınır.
    slope = .055
    for i in range(start,len(geo.xyz)):
        p = geo.xyz[i]
        u,y,z = p[0]-x,p[1],p[2]
        w = .965+slope*(y-5)
        coef = .079
        a,b,c = geo.n[i]
        du,dz,cross = w-coef*z*z,w-coef*u*u,-2*coef*u*z
        det = du*dz-cross*cross
        nx,nz = (dz*a-cross*c)/det,(du*c-cross*a)/det
        geo.n[i] = unit(V([nx,b-slope*(u*nx+z*nz),nz]))
        p[0],p[2] = x+u*du,z*dz

def arm(s,k):
    upper,lower,band = 'kol'+k,'dirsek'+k,'muhur'+k
    x = 4.35*s
    pivot(upper,V([s*3.42,10.85,0]),1.04,1.75)
    # Eğimli omuz burcu ve konsollar
    block(upper,[x,10.98,0],(2.06,2.18,2.42),.16,a.ASHLAR,lean=-s*.27,taper=.89)
    block(upper,[x,9.93,0],(2.24,.39,2.62),.086,wall())
    for i in range(3):
        u = s*(i-1)*.65
        top = ((12.51,12.06,11.73) if s>0 else (12.13,11.79,12.04))[i]
        y = 10.14
        for f in (.28,.31,.41):
            h = f*(top-10.14)
            block(upper,[x+u-s*(y+h/2-10.14)*.14,y+h/2,-1.13+rand(-.107,.045)],
                  (.68,h+.016,.54),.062,lean=-s*.14*h,rough=.58)
            y += h
        for z in (-1.04,1.04):
            block(upper,[x+u,9.66,z],(.27,.39,.37),.059,tone=.73,far=False)
    for z in (-.75,0,.75):
        block(upper,[x+s*.85,11.14,z],(.46,1.95,.78),.075,wall(),lean=-s*.24)
        tuft(upper,V([x+s*rand(.32,.68),12.05,z]),rand(.86,1.31),rand(.93,1.46),angle=z)
    moss(upper,V([x+s*.23,12.13,-1.24]),1.36)
    moss(upper,V([x+s*.58,10.23,-1.35]),1.09)
    block(upper,[x,10.66,-1.4],(.135,.49,.09),.04,a.IRON)
    tuft(upper,V([x+s*.43,10.18,-1.33]),1.05,.58)
    # Üst kol
    block(upper,[4.15*s,8.88,0],(1.46,2.2,1.61),.117,a.ASHLAR,lean=-s*.29)
    niche(upper,V([4.15*s,8.05,-.88]),.41,.91,far=True)
    niche(upper,V([4.89*s,8.04,0]),.39,.85,rot(1,-s*pi/2))
    for t in (-1,1):
        block(upper,[4.15*s+t*.55,8.83,-.78],(.36,1.46,.28),.038,a.BRICK,lean=-s*.15)
    block(upper,[x,7.94,0],(1.68,.33,1.85),.05,wall())
    drum(upper,[x,7.42,0],.52,1.37,tile=a.ROCK,tone=.54,sides=12)
    pivot(lower,V([x,7.35,0]),.76,2.04)
    main,sprigs = meshes['govde'],meshes['tuy']
    first,grass = len(main.xyz),len(sprigs.xyz)
    block(lower,[x,5.09,0],(2.05,3.35,1.79),.16,a.BRICK,.85,taper=1.14)
    for j in range(3):
        block(lower,[x+s*.85,4.04+j*1.04,-.09],(.67,1.06,1.89),.104,wall(),lean=.06*s,rough=.32)
    for j in range(7):
        h = 4.03+j*.36
        breadth = 1+j*.023
        cuts = [-1,-.63,.04,.62,1] if j%2 else [-1,-.36,.38,1]
        for face in (-1,1):
            for left,right in zip(cuts,cuts[1:]):
                block(lower,[x+(left+right)*.5*breadth,h,face*(.925+.014*j+rand(-.025,.025))],
                      ((right-left)*breadth,.36,.28),.036,tone=[.77,.52,.46],rough=.25,far=False)
        if j%2==0:
            for face in (-1,1):
                block(lower,[x+s*.82*breadth,h+.13,face*(1.01+.014*j)],
                      (.72,.74,.37),.094,rough=.41)
    for y,w in [(3.59,2.16),(6.61,2.44)]:
        block(lower,[x,y,0],(w,.51,w),.117,wall())
        tuft(lower,V([x+s*.77,y+.24,-1.09]),.92,.68)
    moss(lower,V([x+s*.45,6.85,-1.17]),1.24)
    moss(lower,V([x+s*.95,5.16,-1.15]),.74)
    taper_arm(main,first,x)
    taper_arm(sprigs,grass,x)
    # Çekilince iç mil görünür, mühür tek başına küçülür.
    drum(lower,[x,3.18,0],.82,.85,tone=SLATE)
    drum(band,[x,3.79,0],.59,1.52,tile=a.ASHLAR,tone=.62,sides=12)
    profile = [(-.26,.73),(-.25,1.02),(-.19,1.06),(-.15,1),(.15,1),(.19,1.06),(.25,1.02),(.26,.73)]
    def gilt(j,c,d):
        return tex(a.BAND,.5+.49*c,[.75,.98,.88,.84,.18,.12,.02,.15][j])
    def glint(j,c,d):
        return .4 if j in (2,5) else .085
    lathe(band,[x,3.06,0],profile,uv=gilt,sides=40,tone=1.49,glow=glint)
    for i in range(10):
        turn = rot(1,tau*i/10)
        block(band,V([x,3.06,0])-turn@Z,(.052,.39,.047),.012,a.GOLD,1.65,turn,glow=.41,far=False)
    fingers(s,k)

def leg(s,k):
    thigh,knee,foot = 'but'+k,'diz'+k,'ayak'+k
    x = 1.85*s
    pivot(thigh,V([x,5.15,0]),.72,1.84)
    block(thigh,[x,4.94,-.05],(1.85,.63,2.04),.08,wall())
    for f in (-1,1):
        block(thigh,[x,4.02,f*.779],(1.85,1.48,.65),.119,a.ASHLAR,lean=-s*.09)
        block(thigh,[x+s*.8,5.06,f*.63],(.53,.86,.7),.132,rough=.42)
        niche(thigh,V([x+.88*f,3.48,0]),.51,.69,rot(1,-f*pi/2),open_back=True,far=True)
    pivot(knee,V([x,3.05,0]),.66,1.82)
    block(knee,[x,2.13,0],(1.82,2,1.96),.15,a.ROCK)
    for f in (-1,1):
        block(knee,[x+.05*s,1.56,f*.963],(1.78,.54,.43),.096,a.ROCK,rough=.42)
        for i in (-1,1):
            h = 1.37+i*s*.14
            block(knee,[x+i*.49,1.77+h*.5,.94*f],(.78,h,.48),.087,a.ROCK,rough=.6)
    niche(knee,V([x,1.79,-1.01]),.19,.71)
    moss(knee,V([x+s*.48,1.83,-1.13]),.55)
    for t in (-1,1):
        block(knee,[x+t*.88,2.04,0],(.36,1.58,1.17),.054,a.BRICK)
    start = len(meshes['govde'].xyz)
    pivot(foot,V([x,.96,0]),.53,2.09)
    block(foot,[x,.39,.04],(2.18,.81,2.46),.124,a.ASHLAR)
    block(foot,[x,.83,-.3],(1.94,.6,2.03),.113,wall())
    for j in range(4):
        u = (j-1.5)*.529
        block(foot,[x+u,.318,-1.82+u*s*.09],(.521,.586,1.26),.11,taper=.97)
        block(foot,[x+u,.68,-1.39+u*s*.09],(.525,.36,1.34),.086,matrix=rot(0,-.27))
    turn(start,V([x,0,0]),rot(1,-s*.23))
    tuft(foot,V([x+s*.62,1.06,-1.16]),.85,.6)

def waist():
    drum('legen',[0,6.04,0],1.89,1.09,tile=a.ROCK,tone=.58,oval=.76)
    drum('legen',[0,6.12,0],1.97,.18,tile=a.GOLD,tone=.78,oval=.79,glow=.34)
    block('legen',[0,5.17,0],(3.34,1.24,2.39),.15,a.ASHLAR,taper=1.14)
    block('legen',[0,4.97,-1.04],(1.06,1.91,1.05),.12,a.MASON,taper=1.42)

def debris():
    # Halkanın dört örneği merkezde, eski parçaların yerel boylarında.
    m = meshes['kule']
    block(None,[0,-.3,0],(3.36,2.34,3.34),.15,a.ASHLAR,mesh=m)
    block(None,[0,.79,0],(4,.45,3.86),.09,wall(),mesh=m)
    for i in range(8):
        u = i*pi/4
        block(None,[round(cos(u))*1.53,1.18,round(sin(u))*1.44],(.76,.61,.79),mesh=m)
    m = meshes['sutun']
    for i in range(5):
        block(None,[0,i*1.16-2.32,0],(1.84,1.16,1.8),.13,wall(),mesh=m)
    arch(None,V([0,-1.43,0]),1.64,.61,1.17,n=7,mesh=meshes['kemer'])
    block(None,[0,0,0],(1.4,1.08,1.1),.21,rough=.46,mesh=meshes['tas'])

keep()
head()
back()
waist()
for sign,suffix in SIDES:
    arm(sign,suffix)
    leg(sign,suffix)
debris()
save(meshes)
