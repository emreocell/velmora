import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ortak'))
from boya import *

begin('froststrait')


ICE = '90dfff'
FROST = 'd9f6ff'
ROPE = '8b8382'


def mast(z,y,h,broken):
    with at((0,y,z),.16 if broken else -.04,'Z'):
        lathe((0,0,0),[(0,.29),(.46,.28),(h-.29,.14),(h,.11)],WOOD,OAK,10)
        if broken:
            for j in range(6):
                with at((0,0,0),tau*j/6):
                    beam((.08,h-.32,0),(.12,h+r(.05,.65),.02),.066)
        for i in range(1 if broken else 2):
            w = h*(.36-.126*i)
            a = h*(.61+i*.24)
            beam((-w,a,-.14),(w,a+.15,-.14),.16)
            for s in sides:
                cable([(0,h-.38,0),(w*s,a+.14,-.14),(s*1.73,.31,.53)],.044,ROPE)
                cable([(0,h-.34,0),(0,.16,s*3.88)],.048,ROPE)
            for j in range(18):
                x = j/9-1
                def sail(t,f):
                    u = x+t/9
                    length = .41+.24*cos(u*4)+.09*sin(u*13)
                    return (u*w*.88,a+.08*(1+u)-length*f,-.19-.34*sin(pi*f))
                for k in range(3):
                    face([sail(0,k/3),sail(1,k/3),sail(1,(k+1)/3),sail(0,(k+1)/3)],LINEN,tone('9ca9c9'))
                if j in (2,4,9,13,14):
                    face([sail(0,1),sail(1,1),V(sail(0,1))+V((.34,-r(.52,2.1),-.51))],LINEN,tone('9cabc2'))
        if not broken:
            for s in sides:
                def rung(k,j):
                    t = k/13
                    return (s*(2.07-1.84*t),.12+h*.64*t,j*(1.12-.86*t))
                for j in sides:
                    cable([rung(0,j),rung(13,j)],.047,ROPE)
                for k in range(1,13):
                    beam(rung(k,-1),rung(k,1),.038,c=ROPE,mat=PAINT)
            lathe((0,h*.67,0),[(0,.32),(.45,.84),(.57,.91)],WOOD,WHITE)
            for i in range(14):
                with at((0,0,0),tau*i/14):
                    beam((.79,h*.67+.47,0),(.88,h*.67+1,0),.059)
            lathe((0,h*.67+1,0),[(0,.9),(.11,.9)],WOOD,OAK,14,False)


for i in (1,2):
    length = 17+3*i
    w = 3.15-.19*i
    h = 4.51-.41*i
    hull(length,w,h,'645771' if i==1 else '916749',28)
    for s in sides:
        for j in range(17):
            u = (j-8)/10
            x = w*(1-abs(u)**2.15)
            z = .5*length*u
            y = h*(1+.31*u**4)
            beam((s*x,y-.16,z),(s*x,y+.59,z),.119)
            if j!=16:
                v = u+.1
                beam((s*x,y+.59,z),(s*w*(1-abs(v)**2.15),h*(1+.31*v**4)+.59,.5*length*v),.108)
            if j%2:
                block((s*x*.907,y-.82,z*.977),(.29,.46,.53),PAINT,'292e48',.15)
        for j in range(6):
            u = (j-3)*.21
            with at((s*w*(1-abs(u)**2.15),h*(1+.31*u**4),length*.5*u)):
                lathe((0,0,0),[(-r(.34,1.16),.014),(.12,.17)],PAINT,FROST,6)
    beam((0,h*.91,length*.36),(0,h*1.61,length*.64),.25,.28)
    cable([(0,h*1.61,length*.64),(0,h*1.24,length*.58),(0,h*.78,length*.47)])
    for side in sides:
        for row in range(3):
            t = .42+row*.21
            def plank(j):
                u = j/14-1
                return (side*(w*(.48+.52*t)*(1-abs(u)**2.15)+.016),h*(t+.31*u**4),length*u*(.43+.07*t))
            cable([plank(j) for j in range(29)],.079,OAK,WOOD)
    mast(1.54,h*.8,12.5 if i==1 else 6.8,i==2)
    mast(-3.68,h*.8,7.2 if i==1 else 14.1,i==1)
    block((0,h*.8+.69,-length*.299),(2.68,1.52,2.76),WOOD,OAK,.12)
    block((0,h*.8+1.51,-length*.299),(2.96,.19,3.01),WOOD,WHITE,.21)
    pane(0,h*.8+.78,-length*.299+1.39)
    walk(0,-length*.299,h*.8+1.605,2.91,3)
    for j in range(4):
        z = -1+j*.52
        block((-1.37,h*.8+.33,z),(.73,.66,.49),WOOD,WHITE,.25)
    for j in range(5):
        crag(r(-1.3,1.3),length*.46+r(-1,1),r(1.4,3.17),1.32,1.47,ICE,r(-1,1),plates=True)
    save('gemi-'+str(i),BUILDING_BUDGET)

lathe((0,0,0),[(0,.38),(.42,.34),(4.6,.27)],WOOD,OAK,12)
for i in range(11):
    with at((0,0,0),tau*i/11):
        beam((.22,4.42,0),(.37,r(4.72,5.86),.08),.108)
for j in (1,3.68):
    lathe((0,j,0),[(0,.37),(.26,.37)],PAINT,METAL)
beam((-2.49,2.43,0),(2.48,3.72,0),.2)
cable([(-2.41,2.47,0),(-1.14,1.42,.11),(0,1.1,0),(1.47,1.79,.11),(2.37,3.61,0)])
save('kirik-direk')

for i in (1,2):
    for j in range(7):
        a = tau*j/7
        crag(1.56*cos(a),1.64*sin(a),r(.51,1.34)*i**2,1.44,1.41,pick([ICE,FROST,'88c6f3']),.34*i,9,True)
    crag(0,0,1.31*i**2,1.99,1.8,FROST,.31*i,10,True)
    walk(.31*i,0,1.31*i**2,2.77,2.64)
    save('buz-'+str(i))
for s in sides:
    crag(s*7.3,0,7.88,2.41,2.48,ICE,-s*.76,10,True)
branch([(7*cos(i*pi/20),4.9+5.16*sin(i*pi/20),0,r(1.62,2.26)) for i in range(21)],ROCK,ICE,12,.146)
branch([(7*cos(i*pi/18),6.19+5.21*sin(i*pi/18),0,1.2) for i in range(19)],PAINT,FROST,9)
for i in range(15):
    a = r(.46,2.66)
    lathe((6.83*cos(a),4.87+5.21*sin(a),r(1,1.57)),[(-r(1.41,3.38),.029),(.06,r(.19,.46))],PAINT,FROST,6)
save('buz-kemeri')

tent('e49e52','be4433')
for i in range(2):
    x = 1.21+i*.68
    lathe((x,0,2.52),[(0,.28),(.87,.25),(1.12,.18),(1.23,.078)],PAINT,'599aa7',9)
    for y in (.18,.76):
        lathe((x,y,2.52),[(0,.29),(.13,.29)],PAINT,GOLD,9,False)
block((-.89,.29,2.62),(1.36,.58,.83),WOOD,WHITE,.26)
lathe((-.9,.6,2.62),[(0,.42),(.12,.32),(.53,.38),(.73,.23),(.78,.08)],PAINT,'db914d',10)
with at((-.9,.99,2.88),pi/2,'X'):
    lathe((0,0,0),[(0,.23),(.15,.22)],PAINT,METAL)
    lathe((0,.16,0),[(0,.17),(.02,.16)],PAINT,'89e3ee')
save('dalgic-kampi')
