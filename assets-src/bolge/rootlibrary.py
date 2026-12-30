import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ortak'))
from boya import *

begin('rootlibrary')


BARK = '9ea487'
STONE = 'c0b99a'


def bark(path,n=9,strands=5):
    branch(path,WOOD,BARK,n,.14)
    for j in range(strands):
        grain = [(x+rad*.86*cos(j*2+i*.39),y,z+rad*.86*sin(j*2+i*.39),rad*.28)
                 for i,(x,y,z,rad) in enumerate(path)]
        branch(grain,WOOD,pick([OAK,DARK,BARK,'8b925f']),5)


bark([(0,0,0,4.84),(-.7,3,0,3.98),(.28,7,-.4,3.21),(-.28,11,-.2,3.1),
      (.72,15,-.11,2.46),(.4,19,-1,1.39),(-2,22,-2,.44)],18)
for j in range(11):
    a = (j+.5)*tau/11
    with at((0,0,0),a):
        bark([(r(-1,1),0,8,.24),(.43,.74,6,.67),(.64,1.26,4.85,1.13),
              (.07,3.64,3.57,1.06),(-1,6.32,2.56,.87),(-.29,10.23,2.67,.72),
              (1.25,13,1.85,.47)])
        y = r(10,16)
        bark([(0,y,1,1.68),(-.88,y+1,3.41,1.04),(.68,y+1.98,5.27,.69),
              (1.99,y+4.1,7.19,.38),(1.62,y+5,9,.11)])
        for i in range(56):
            tuft((r(-1.47,3.4),y+r(3.83,6.61),r(5,10)),
                 (r(.97,2.25),r(.51,1.36),r(1,2.32)),n=8)
        for i in range(10):
            tuft((r(-.49,1),r(.98,1.73),r(4.39,6.26)),(.65,.48,.78))
        branch([(0,1,5.72,.37),(.56,1.5,4.83,.29),(.02,3.6,4.48,.16),
                (-.98,6.27,3.35,.19),(-.37,10.1,3.21,.095)],MOSS,'b49a6b',6)
        for j in range(7):
            tuft((r(-.4,.32),3.6+r(-.27,.29),4.34),(.36,.36,.31))
lathe((0,0,0),[(0,5.92),(.38,6.34),(.51,6.16)],ROCK,STONE,28)
walk(0,5.16,.51,5.44,1.83)
save('govde',40000)

for s in sides:
    bark([(s*(1.1+.25*sin(i)),i*.316,(5-i)*.56,.57-.31*i/11) for i in range(12)],strands=3)
for i in range(12):
    z = (5.5-i)*.54
    h = (i+1)*.303
    block((0,h-.19,z),(2.31,.41,.57),WOOD,OAK,.28,.07)
    walk(0,z,h,2.27,.54)
save('kok-merdiven')
for s in sides:
    branch([(i-5,1.97-.071*(i-5)**2,.79*s+.16*sin(i),.53) for i in range(11)],WOOD,BARK,12)
    branch([(i-5,2.23-.066*(i-5)**2,s*(.82+.2*cos(i)),.18) for i in range(11)],MOSS,WHITE)
for i in range(16):
    x = (i-7.5)*.625
    y = 2.27-.071*x*x
    with at((x,y,0),-.142*x,'Z'):
        block((0,0,0),(.66,.28,1.57),WOOD,WHITE)
    walk(x,0,y+.14,.625,1.55,dx=-.142*x*.625)
for s in sides:
    for k in (-1,1):
        branch([(s*(i*.93+.4),2.18-.064*i*i+.27*sin(i*1.62),k*1.18,.087+i*.055)
                for i in range(6)],WOOD,DARK,6)
    for i in range(7):
        tuft((i-3,2.62-.07*(i-3)**2,s*.97),(.59,.28,.51))
save('kok-kopru')

for s in sides:
    lathe((s*1.95,0,0),[(0,.61),(.28,.64),(.51,.42),(3.69,.38),(3.91,.52),(4.1,.6)],ROCK,STONE,9)
    for j in (-1,1):
        lathe((s*1.95+j*.29,0,.26),[(0,.14),(4,.14)],ROCK,WHITE,6)
    for j in range(2):
        path = [(s*(1.94-1.94*(i/10)**1.84),4+3.17*i/10,j*.29,.39-j*.23) for i in range(11)]
        branch(path,ROCK,STONE if not j else WHITE,8,.031)
    for j in range(3):
        stone((s*1.94,3.79+.18*j,0),(.97+.11*j,.19,1.04))
for s in sides:
    branch([(s*(1.34-1.34*(i/8)**1.73),4+2.61*i/8,.29,.104) for i in range(9)],ROCK,WHITE,7)
    lathe((s*1.36,0,.28),[(0,.17),(3.88,.117),(4.09,.21)],ROCK,STONE,7)
walk(0,0,.018,3.16,.86)
save('gotik-kemer')
for j in range(6):
    for i in range(7-j):
        stone(((i-3)*.82,.26+j*.49,0),(.84,.51,.86))
        if i==6-j:
            tuft(((i-3)*.82,.52+j*.49,0),(.51,.39,.46))
vine(-2.61,2.64,.44,16)
save('yikik-duvar')

inks = ['80946e','465677','967355','667d69','6e5249','374e67']
walnut = 'abd1e4'
for s in sides:
    block((s*1.44,1.62,0),(.19,3.24,.73),WOOD,walnut,.41)
block((0,1.65,-.3),(2.91,3.14,.13),WOOD,DARK)
for i in range(6):
    y = .08+i*.62
    block((0,y,0),(3.13,.14,.79),WOOD,walnut,.24)
    if i==5:
        break
    for j in range(14):
        h = r(.32,.49)
        x = (j-6.5)*.19
        block((x,y+h/2+.071,.037),(.179,h,.51),PAINT,pick(inks))
        face([(x-.08,y+.18,.299),(x+.08,y+.18,.299),(x+.08,y+.21,.299),(x-.08,y+.21,.299)],PAINT,tone(GOLD))
save('raf')

inks = ['832f34','648783','b0863f','695480','aa4931','376570']

for i in range(15):
    with at((0,0,0),i*tau/15):
        for j in range(2):
            stone((0,.17+j*.3,1.78),(.76,.31,.46))
        block((0,.69,1.78),(.76,.17,.62),WOOD,WHITE)
lathe((0,0,0),[(0,1.72),(.16,1.72)],PAINT,'497574',18)
save('okuma-kuyusu')
for i in range(6):
    with at((((i%2)-.5)*.59,.069+(i//2)*.14,r(-.16,.14)),r(-.36,.36)):
        block((0,0,0),(.49,.096,.67),LINEN)
        c = pick(inks)
        for s in sides:
            block((0,s*.057,0),(.53,.024,.7),PAINT,c,.13)
        block((-.24,0,0),(.07,.14,.7),PAINT,c)
with at((0,.55,.16)):
    for s in sides:
        with at((s*.198,0,0),s*.21,'Z'):
            block((0,0,0),(.42,.13,.56),LINEN)
            for j in range(9):
                block((0,.067,j*.051-.21),(.32,.008,.012),PAINT,'896657')
save('kitaplar')
lathe((0,0,0),[(0,.31),(.21,.29),(.32,.18),(.94,.19),(1.04,.36),(1.29,.07),(1.48,.06)],PAINT,METAL,9)
lathe((0,0,0),[(.26,.22),(.97,.24)],PAINT,'ffbe44')
for i in range(6):
    with at((0,0,0),i*tau/6):
        beam((0,.21,.23),(0,.98,.25),.046,c=GOLD,mat=PAINT)
node('light_okuma',(0,.71,.28))
save('fener')

for i in range(6):
    for j in range(4):
        boulder(((i-2.5)*.91,.24,(j-1.5)*.73),(.98,.52,.81))
walk(0,0,.5,5.39,2.88)
save('sahanlik')
