import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ortak'))
from boya import *

begin('windteeth')


BRONZE = 'df9145'


def bell(x,y,z,size):
    node('swing_can',(x,y,z))
    with at((x,y,z)):
        profile = [(-1.25,.61),(-1.17,.65),(-1.14,.647),(-1.1,.54),(-.96,.5),
                   (-.94,.53),(-.9,.5),(-.88,.46),(-.44,.37),(-.39,.35),(-.36,.39),
                   (-.32,.35),(-.27,.29),(-.21,.13),(0,.094)]
        for j,(a,b) in enumerate(zip(profile,profile[1:])):
            c = GOLD if j in (1,5,10) else '6ca696' if j==7 else BRONZE
            lathe((0,0,0),[(h*size,w*size) for h,w in (a,b)],PAINT,c,14,False,0)
        lathe((0,-1.48*size,0),[(0,.09*size),(.13*size,.17*size),(.32*size,.084*size)],PAINT,METAL)
    node()


def ribbon(x,y,z):
    node('cloth_serit',(x,y,z))
    for j in range(9):
        def hem(u,v):
            a = (j+v)/9
            return (x+u*.14+.42*a*a,y-1.48*a+.05*sin(6*a),z+.36*sin(4*a)+u*.08*cos(6*a))
        face([hem(-1,0),hem(1,0),hem(1,1),hem(-1,1)],LINEN,tone(GOLD if j==7 else 'd8442c'))
    node()


for i in (1,2):
    bell(0,1.52*i,0,i)
    save('can-'+str(i))
ribbon(0,1.55,0)
save('serit')


def sag(x):
    return .16+.049*x*x


for i in range(20):
    x = (i-9.5)*.42
    with at((x,sag(x),0),x*.096,'Z'):
        block((0,0,0),(.413,.167,1.92),WOOD,pick([WHITE,OAK,'eeceab']),.17,.071)
    walk(x,0,sag(x)+.085,.42,1.82,dx=.098*x*.42)
for s in sides:
    for j in (0,1):
        cable([(x,sag(x)-.11+1.17*j,s*.83) for x in [i*.84 for i in range(-5,6)]],.079)
    for i in range(-4,5,2):
        x = i*.84
        beam((x,sag(x),s*.83),(x,sag(x)+1.1,s*.83),.057)
ribbon(.07,1.22,.87)
beam((-.85,.007,.82),(-.85,.48,.82),.096,c=BRONZE,mat=PAINT)
save('kopru')
for s in sides:
    beam((0,0,s*.83),(0,2.56,s*.9),.21,c=WHITE,bevel=.28)
    for i in range(4):
        block((0,1.19+.27*i,s*.86),(.29,.12,.29),PAINT,BRONZE,.29)
beam((0,2.41,-1.2),(0,2.41,1.2),.26)
bell(0,2.35,0,.57)
save('aski')

for i in (1,2,3):
    h = 2.53+.32*i
    block((0,.3,0),(4.73,.61,4.15),ROCK,WHITE,.34)
    block((0,h/2+.57,0),(4,h,3.31),ROCK,'fce3c2',.14)
    with at((0,.61,1.67)):
        door(-.67,0)
        pane(1.04,1.37,0,True)
    for s in sides:
        with at((s*2,.59,0),s*pi/2):
            pane(.35,1.41,0,False,True)
            for j in range(5):
                stone((1.42,.26+j*.56,.028),(.61,.57,.25))
            beam((-1.59,0,0),(-1.67,h,.04),.2)
        for z in (-1.38,1.36):
            stone((s*2,.28,z),(.89,.56,1.15))
    ridge = 1.37+i*.35
    for s in sides:
        face([(-2,h+.49,s*1.64),(2,h+.49,s*1.64),(.19,h+.56+ridge,s*1.64)],ROCK,tone())
    roof(2.43,2.11,h+.38,ridge+.26,TILE,4,12,.19)
    if i!=2:
        with at(((-1)**(i//2)*1.41,h,-.68)):
            block((0,1.39,0),(.56,2.78,.57),ROCK,WHITE,.14)
            block((0,2.79,0),(.72,.26,.76),ROCK)
    else:
        bell(.19,h+1.98,2.15,.77)
    if i==3:
        for s in sides:
            beam((s*1.71,.36,2.04),(s*1.71,3.68,2.04),.19)
        with at((0,0,1.97)):
            roof(2.18,.88,3.21,.91,TILE,3,8)
    if i==1:
        with at((-.74,0,1.69)):
            arch(.73,.24,.6,2.84,9,.65)
            for s in sides:
                block((s*.84,1.71,.22),(.24,2.26,.36),ROCK,WHITE,.37)
    vine(-1.91,h+.34,1.68,12)
    walk(0,1.89,.61,4.45,.51)
    save('kulube-'+str(i),BUILDING_BUDGET)

for i in range(5):
    lathe((0,1.1*i,0),[(0,1.84-.15*i),(.19,1.87-.15*i),(1.1,1.67-.15*i)],ROCK,WHITE,10)
    for j in range(5):
        with at((0,0,0),j*tau/5):
            stone((0,.46+i*1.1,1.72-.15*i),(.62,.38,.29))
door(0,1.74)
for s in sides:
    for j in sides:
        beam((s,5.35,j),(s*.91,8.45,j*.91),.31,.34,WHITE,.21)
    beam((-1.29,8.18,s),(1.29,8.18,s),.41)
beam((0,8.18,-1),(0,8.18,1),.32)
bell(0,8.11,0,1.66)
roof(1.76,1.65,8.18,2.26,TILE,4,9)
save('can-kulesi',BUILDING_BUDGET)

for j in (1,2):
    crag(0,0,15,4,3.68,'e2d7cd',1.3*j,12)
    for i in range(11):
        a = i*tau/11
        crag(3.37*cos(a),3.08*sin(a),r(7,15),r(.7,1.55),1.11,
             pick([WHITE,'c4b7c8','dfc8b1']),j*1.14)
    for i in range(7):
        a = tau*i/7
        boulder((1.3*j+2.61*cos(a),14.68,2.32*sin(a)),(1.26,r(.65,1.56),1.43))
        tuft((1.3*j+2.63*cos(a),15.19,2.32*sin(a)),(.86,.56,.69))
    walk(1.3*j,0,15,4.7,4.32)
    save('dis-'+str(j))
for s in sides:
    crag(s*6,0,9,2.45,2.1,WHITE,-s*.74)
branch([(5.81*cos(i*pi/16),6+5.17*sin(i*pi/16),.49*sin(i*.57),r(1.36,1.85)) for i in range(17)],ROCK,WHITE,12,.17)
for i in range(12):
    a = (i+.5)*pi/12
    boulder((6*cos(a),6+5.31*sin(a),1.11),(1.98,2.11,1.49))
save('dogal-kemer')
