import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ortak'))
from boya import *

begin('observatory')


PATINA = '477878'
BRASS = 'fbc569'
PILLAR = 'fff1d8'


def column(x,z,h):
    profile = [(0,.61),(.22,.62),(.28,.54),(.51,.39),(h-.56,.32),
               (h-.38,.47),(h-.31,.41),(h-.19,.59),(h,.62)]
    lathe((x,0,z),profile,ROCK,PILLAR,10)
    for y in (.34,h-.42):
        lathe((x,y,z),[(0,.52),(.106,.52)],PAINT,BRASS,10,False)


def floor_disc(y,radius,n):
    for j in range(n):
        with at((0,y,0),j*tau/n):
            x = radius*sin(pi/n)
            z = radius*cos(pi/n)
            node('col_avlu')
            face([(0,0,0),(-x,0,z),(x,0,z)],ROCK,tone())
            node()


lathe((0,0,0),[(0,6.87),(.28,6.98),(.56,6.79)],ROCK,PILLAR,32)
floor_disc(.56,6.74,32)
for i in range(12):
    if i in (0,11):
        continue
    with at((0,.56,0),tau*(i+.5)/12):
        column(0,5.68,5.14 if i not in (1,10) else 2.87)
        if i in (1,10):
            boulder((0,2.88,5.69),(1.05,.52,1.11))
        if i%3==2 and i!=10:
            vine(.12,3.76,6.08,12)
    if i not in (0,1,2,11):
        with at((0,.56,0),tau*i/12):
            with at((0,0,5.53)):
                arch(1.13,.41,.79,4.21,9,1)
            block((0,5.79,5.51),(3.21,.61,1.21),ROCK,WHITE,.29)
            block((0,6.14,5.52),(3.35,.18,1.46),PAINT,BRASS,.28)

for i in range(24):
    if i in (0,1,2,21,22,23):
        continue
    height = {3:4,4:7,19:6,20:3}.get(i,10)
    def cupola(j,k,rad):
        a = (i+k)*tau/24
        b = j*.147
        return (rad*cos(b)*sin(a),6.68+rad*sin(b),rad*cos(b)*cos(a))
    for j in range(height):
        a = [cupola(j,0,5.96),cupola(j,1,5.96),cupola(j+1,1,5.96),cupola(j+1,0,5.96)]
        b = [cupola(j,0,5.68),cupola(j,1,5.68),cupola(j+1,1,5.68),cupola(j+1,0,5.68)]
        face(a,PAINT,tone(pick([PATINA,'4c827c','527280']),r(.92,1.02)))
        face(b[::-1],ROCK,tone('9f8d92'))
        if j==height-1:
            face([a[3],a[2],b[2],b[3]],ROCK,tone())
        if j==0:
            face([a[0],b[0],b[1],a[1]],ROCK,tone())
        if i in (3,4,5):
            face([a[0],a[3],b[3],b[0]],ROCK,tone())
        if i in (18,19,20):
            face([a[1],a[2],b[2],b[1]],ROCK,tone())
    if i in (4,5,18,19):
        branch([(*cupola(j,0,5.91),.087) for j in range(height+1)],PAINT,BRASS,6)
    if i%2==0 or i==3:
        branch([(*cupola(j,0,5.62),.078) for j in range(height+1)],PAINT,BRASS,5,.024)
        branch([(*cupola(j,0,5.99),.108) for j in range(height+1)],PAINT,BRASS,5,.032)
    for j in range(1,height-1,2):
        a,b = V(cupola(j,.4,5.57)),V(cupola(j+1,.6,5.54))
        tuft(a.lerp(b,.42),(.088,.088,.088),PAINT,GOLD,4)
    if i in (3,20):
        with at((0,0,0),tau*(i+.5)/24):
            block((0,6.35,5.62),(1.7,.67,1.29),ROCK,PILLAR,.14)
            beam((-.74 if i==3 else .74,3.32,5.63),(0,6.18,5.66),.42,c=BRASS,mat=PAINT)
            block((.87 if i==3 else -.87,5.84,5.54),(2.23,.58,1.18),ROCK,PILLAR,.29)
save('yarik-kubbe',BUILDING_BUDGET)


def orbit(rad,c,n=24):
    path = [(rad*cos(i*tau/n),0,rad*sin(i*tau/n),.062) for i in range(n+1)]
    branch(path,PAINT,c,5,.026)


lathe((0,0,0),[(0,1.22),(.28,1.19),(.46,.78),(.97,.51),(1.16,.79),(1.38,.72)],ROCK,WHITE,12)
lathe((0,1.21,0),[(0,.82),(.23,.83),(.31,.26),(.53,.18)],PAINT,BRASS)
node('spin_yorunge',(0,3.16,0))
with at((0,3.16,0)):
    for i in range(3):
        with at((0,0,0),i*.94,'X'):
            orbit(1.67-i*.22,BRASS if i!=1 else PATINA)
            lathe((1.67-i*.22,0,0),[(-.16,.07),(0,.18),(.16,.068)],PAINT,GOLD,7)
    lathe((0,0,0),[(.46*sin(i*.356),.46*cos(i*.356)) for i in range(-4,5)],PAINT,GOLD,14,True,0)
    beam((0,-1.71,0),(0,1.71,0),.089,c=BRASS,mat=PAINT)
node('light_yildiz',(0,3.16,.81))
save('gok-aleti')

lathe((0,0,0),[(0,7.41),(.36,7.47),(.49,7.18)],ROCK,WHITE,32)
floor_disc(.49,7.16,32)
for j in range(24):
    with at((0,0,0),j*tau/24):
        stone((0,.33,7.36),(1.94,.64,.84))
        if j not in (0,1,23) and j%3==0:
            block((0,1.14,7.36),(.69,1.48,.63),ROCK,WHITE,.37)
            tuft((.29,.61,7.44),(.44,.37,.56))
save('tas-cember')
stair(18,3.91,.422,.22)
for s in sides:
    beam((s*1.97,.37,3.78),(s*1.97,4.33,-3.78),.32,.47,WHITE,.26,ROCK)
    for i in (0,5,11,17):
        stone((s*1.94,i*.22+.43,3.59-i*.422),(.56,.87,.56))
save('merdiven')
