import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ortak'))
from boya import *

begin('koy')

# Yerle?imde kullan?lan d?? ?l??ler (m)
dimensions.update({
    'camasir': (5.784231, 2.506266, 0.348578),
    'cit': (3.014411, 1.366023, 0.390162),
    'duvar-kapi': (3.393688, 1.436351, 0.723548),
    'duvar-kose': (2.019236, 1.032109, 2.480735),
    'duvar-yikik': (3.152459, 0.989551, 1.141447),
    'duvar': (3.075896, 1.031346, 0.749163),
    'ev-kiremit': (6.659528, 5.18039, 7.190014),
    'ev-konak': (8.399956, 7.31433, 7.777354),
    'ev-saz': (9.82129, 6.112149, 6.782461),
    'ev-sundurma': (7.171109, 6.787598, 8.957596),
    'fener': (1.42704, 3.365809, 0.579484),
    'fici': (0.90031, 1.085, 0.890199),
    'firin': (2.632948, 2.865799, 2.635782),
    'harabe-kemer': (5.07025, 4.236584, 1.427182),
    'kopru': (8.621446, 1.821979, 2.838827),
    'kovanlar': (2.555823, 2.099, 1.447911),
    'kuyu': (2.920854, 3.30768, 2.399867),
    'mabet': (3.139868, 4.170082, 2.699132),
    'merdiven-3': (2.593938, 0.615, 1.320292),
    'merdiven-6': (2.614273, 1.17, 2.57973),
    'pazar': (3.52, 3.002625, 2.228808),
    'saman-arabasi': (2.272, 1.808117, 3.70396),
    'sandik': (1.295131, 0.798017, 1.049161),
    'su-degirmeni': (8.660073, 6.250286, 6.82176),
    'yel-degirmeni': (11.041838, 12.992495, 6.895027),
})

def chimney(x,h,z):
    block((x,h-.85,z),(.68,2.3,.63),LIME,WHITE,.16)
    for i in range(4):
        stone((x+r(-.2,.18),h-.28*i,z+.3),(.31,.18,.12))
    for y,w in [(.26,.9),(.44,.79)]:
        block((x,h+y,z),(w,.19,w),ROCK,'efe1cb',.35)
    block((x,h+.54,z),(.49,.03,.46),PAINT,METAL)


def cottage(w,d,h,rise,mat,style):
    lean = .22 if style%2 else -.16
    block((0,h/2,0),(w*2,h,d*2),LIME, pick([WHITE,'ffdfc3','fff3e8']),.07,.01)
    for s in sides:
        z = s*d
        face([(-w,h-.14,z),(w,h-.14,z),(lean,h+rise,z)],LIME,tone())
        for i in range(9):
            boulder(((i-4)*w/4.5,.21,z),(w/4.33,r(.45,.56),.42))
        beam((-w,h,z),(w,h-.064,z),.19,.213)
        for t in sides:
            beam((t*w,0,z),(t*(w-.047),h,z),.225,.23,OAK,.38)
            beam((t*w,h-.74,z),(t*(w-.8),h,z),.136)
            beam((t*w,h,z),(lean,h+rise,z),.22)
        if s==1:
            front = d+.051
            offset = -.86 if style in (1,3) else 0
            door(offset,front)
            pane(w*.59,1.57,front,True,True)
            if not offset:
                pane(-w*.59,1.52,front,True)
            if h>4:
                for x in (-1.27,1.27):
                    pane(x,h-1,front,False,True)
                beam((-w,2.71,z),(w,2.65,z),.19,.215)
            elif rise>1.6:
                pane(lean,h+.71,front,False)
        else:
            with at((0,0,0),pi):
                pane(0,1.49,d+.03)
        with at((s*w,0,0),s*pi/2):
            for i in range(7):
                stone(((i-3)*d/3.5,.21,0),(d/3.4,.46,.37))
            beam((-d,h,0),(d,h-.04,0),.22)
            beam((0,0,0),(.09,h,0),.164)
            for x in (-d*.49,d*.49):
                pane(x,1.49,.04)
    roof(w+.52,d+.61,h-.04,rise+.14,mat,3 if mat==REED else 6,18,lean)
    chimney(w*.56,h+rise*.78,-d*.44)
    if style in (1,2):
        for x in (-w+.32,w-.37):
            beam((x,0,d+1.51),(x+.08,2.64,d+1.45),.16,.17,OAK,.3)
            beam((x,1.95,d+1.51),(x,2.79,d+.74),.134)
        beam((-w,2.57,d+1.5),(w,2.57,d+1.5),.18)
        for i in range(16):
            x=(i-7.5)*w/8
            with at((x,2.77,d+.87),.23,'X'):
                block((0,0,0),(w/8,.122,1.87),mat)
    vine(-w if style%2==0 else w,h,d+.108,19 if style!=2 else 29)
    for s in sides:
        beam((s*(w-1.07),h-.025,d+.052),(lean+s*.13,h+rise+.05,d+.049),.139)
        for j in range(4):
            stone((s*(w-.18),.52+j*.237,d+.038),(.44-j*.043,.23,.167))
    if style==0:
        with at((-w-.72,0,-.31)):
            block((0,1.09,0),(1.51,2.18,3.61),LIME)
            pane(0,1.24,1.83,True)
            for i in range(12):
                with at((0,2.39,(i-5.5)*.332),.39,'Z'):
                    block((0,0,0),(2.35,.217,.343),REED,WHITE,.11)
    if style==2:
        for x in [-2.61,0,2.61]:
            beam((x,2.68,d+.09),(x+.063,h,d+.1),.171,.18,OAK,.19)
        for s in sides:
            beam((s*2.65,2.71,d+.082),(s*w,h-.33,d+.08),.159)
    if style==3:
        with at((0,0,d+1.03)):
            for x in (-1.76,.12):
                beam((x,0,.15),(x,2.51,.18),.139,.143,OAK,.29)
            with at((-.84,0,-.32)):
                roof(1.15,.89,2.43,.84,TILE,2,6)


for style, spec in enumerate([(3.45,2.61,2.98,2.4,REED),(2.65,3.22,3.21,2.84,REED),
                              (3.58,2.63,4.94,1.96,TILE),(2.71,2.38,2.91,1.85,TILE)]):
    cottage(*spec,style)
    save(['ev-saz','ev-sundurma','ev-konak','ev-kiremit'][style],BUILDING_BUDGET)

def wheel(center, radius, depth, paddles):
    count = 16 if paddles else 10
    with at(center,pi/2,'Z'):
        lathe((0,0,0),[(-depth,.18*radius),(depth,.18*radius)],WOOD,OAK,10)
        for i in range(count):
            with at((0,0,0),i*tau/count):
                for side in (sides if paddles else (0,)):
                    y=side*depth*.45
                    beam((radius,y,0),(radius*cos(tau/count),y,radius*sin(tau/count)),
                         radius*.106,depth*.23,OAK)
                    if i%2==0:
                        beam((0,y,0),(radius,y,0),radius*.085,depth*.18)
                if paddles:
                    block((radius,0,0),(.32,depth+.08,.115),WOOD)
                else:
                    block((radius*1.04,0,0),(.04,depth*.31,radius*.66),PAINT,METAL)


cottage(2.84,2.63,3.58,2.25,TILE,4)
hub = (4.19,1.84,.02)
with at(hub,pi/2,'Z'):
    lathe((0,0,0),[(-.78,.21),(1.58,.21)],WOOD,DARK)
node('spin_x',hub)
wheel(hub,1.64,1.01,True)
save('su-degirmeni',BUILDING_BUDGET)

lathe((0,0,0),[(0,2.86),(3,2.57),(7,2.21),(8.66,2.12)],LIME,WHITE,18)
for i in range(18):
    with at((0,0,0),tau*i/18):
        stone((0,.36,2.76),(1.01,.74,.49))
        beam((0,7.11,2.11),(0,8.05,2.84),.18)
        block((0,8.1,2.31),(.99,.22,1.25),WOOD)
        if i%3==0:
            for y,z in [(5.54,2.36),(3.38,2.55)]:
                pane(0,y,z)
        if i%2:
            stone((0,r(.97,2.3),2.63),(.57,.28,.21))
        block((0,8.46,2.14),(.83,.52,.23),WOOD,OAK)
door(0,2.8)
for j in range(4):
    y=8.61+j*.61
    radius=2.97-.69*j
    lathe((0,y,0),[(0,radius),(.81,radius-.84)],REED,WHITE,18,False)
lathe((0,11,0),[(0,.21),(.61,.13),(1.08,.025)],PAINT,GOLD,8)
hub=(0,7.47,3.34)
beam((0,7.47,1.93),hub,.41,.41,DARK,.72)
node('spin_z',hub)
with at(hub):
    with at((0,0,0),pi/2,'X'):
        lathe((0,0,0),[(-.26,.43),(.24,.43),(.32,.27),(.52,.16)],WOOD,WHITE)
    for i in range(4):
        with at((0,0,0),pi/4+i*pi/2,'Z'):
            beam((0,0,0),(0,6.31,0),.164,.158,OAK,.36)
            beam((.11,1.21,-.02),(1.69,6.04,-.02),.067,.064)
            for j in range(8):
                y=1.24+j*.59
                w=.102+j*.193
                beam((-.17,y,0),(w+.12,y,0),.066,.072)
                for k in range(3):
                    def sail(v,u):
                        return (u*(w+.193*v), y+.59*v, -.052-.26*sin(u*pi)*(w+.19*v))
                    face([sail(0,k/3),sail(1,k/3),sail(1,(k+1)/3),sail(0,(k+1)/3)],
                         LINEN,tone('dc6040' if j==6 else WHITE))
            beam((-.19,5.96,0),(1.8,5.96,0),.096)
save('yel-degirmeni',BUILDING_BUDGET)


def moss(x,y,z):
    # İki düzensiz katman ile taşa yayılan, basık yosun.
    n=7
    top, lower = [], []
    for i in range(n):
        a=tau*i/n
        u,v=cos(a)*r(.16,.29),sin(a)*r(.111,.19)
        lower.append((x+u,y-.04,z+v))
        top.append((x+.64*u,y+r(.022,.084),z+.74*v))
    skin([lower,top],MOSS,tone(pick(['dfefa6','d7e885','92b27a'])),False)
    face(top[::-1],MOSS,tone('dfe583'))


def wall(length, count, broken=False):
    for j in range(3):
        weights = [r(.65,1.43) for _ in range(count)]
        x = -length/2
        for i,weight in enumerate(weights):
            width = length*weight/sum(weights)
            a = x+width/2
            x += width
            if broken and j and abs(a)<.47*j:
                continue
            y=.165+.312*j
            boulder((a,y,r(-.036,.036)),(width+.04,.36,r(.51,.63)))
            if (j==2 or broken or i%3==0) and r(0,1)<.81:
                for _ in range(2):
                    moss(a+r(-.19,.19),y+.16,r(-.21,.22))


wall(3,5)
save('duvar')
wall(1.76,3)
with at((.603,0,-1.195),pi/2):
    wall(1.84,3)
save('duvar-kose')
wall(3,5,True)
for i in range(4):
    stone((r(-.61,.76),.109,r(.3,.64)),(.32,.21,.34))
save('duvar-yikik')
for s in sides:
    with at((s*1.23,0,0)):
        wall(.84,2)
    beam((s*.81,0,0),(s*.834,1.43,0),.21,.25,OAK,.29)
    for i in range(4):
        block((s*(.103+i*.177),.635,0),(.17,1.03-i*.065,.1),WOOD,WHITE,.26)
    beam((s*.66,.26,.08),(s*.082,.92,.08),.095)
    block((s*.4,.92,-.08),(.81,.12,.084),WOOD,OAK)
save('duvar-kapi')

# Kemer taşlarının iç ve dış yayları aynı birleşim açısını paylaşır.
arch(2.63,.49,2.49,.03,17,.48)
for s in sides:
    with at((0,0,s*1.25)):
        arch(2.62,.55,.2,.022,15,.48)
for s in sides:
    for i in range(11):
        x=(i-5)*.54
        y=.48*sqrt(3.1**2-x*x)-.051
        with at((x,y+.145,s*1.185),-.177*x,'Z'):
            stone((0,0,0),(.66,.387,.39))
            if i%3==0:
                tuft((.08,.17,0),(.24,.09,.18))
    for i in range(3):
        stone((s*(3.1+.45*i),.35-.084*i,0),(.55,.74-.15*i,2.56))
for i in range(-4,4):
    def height(k):
        return .48*sqrt(max(0,3.1**2-(k*.78)**2))
    walk((i+.5)*.78,0,(height(i)+height(i+1))/2,.78,2.2,dx=height(i+1)-height(i))
save('kopru')

arch(1.31,.53,.91,2.41,13,1)
for s in sides:
    for j in range(5):
        stone((s*1.577,.24+j*.481,0),(.69,.49,.94))
    for y in [.17,2.35]:
        stone((s*1.58,y,0),(1.04,.33,1.21))
    vine(s*1.73,2.7,.48,13 if s<0 else 5)
    for j in range(3 if s<0 else 1):
        stone((s*1.93,2.78+j*.36,0),(.54,.38,.91))
    stone((s*2.13,.18,.31),(.78,.41,.68))
save('harabe-kemer')
for n in (3,6):
    for i in range(n):
        for j in range(3):
            h=(i+1)*.185
            stone(((j-1)*.84,h/2,(n/2-i-.5)*.42),(.854,h,.435))
            if j==0:
                tuft((-.99,h,.42*(n/2-i-.5)),(.24,.06,.14))
        walk(0,(n/2-i-.5)*.42,h,2.52,.42)
    save('merdiven-'+str(n))

for s in sides:
    for j in range(2):
        beam((s*1.14,0,j*1.06-.53),(s*1.09,.87,j*1.06-.53),.12)
for i in range(5):
    block((0,.91,i*.29-.58),(2.55,.13,.286),WOOD,WHITE,.17)
for i,(x,scale) in enumerate([(-.65,1),(.59,.84)]):
    for j in range(8):
        rad=.548*scale*sqrt(1-(j/8)**2)
        lathe((x,.96+j*.127*scale,0),[(0,rad*.94),(.056*scale,rad*1.033),(.142*scale,rad*.92)],REED,WHITE,14,False,.009)
    lathe((x,.96+1.008*scale,0),[(0,.25*scale),(.078,.18*scale),(.123,.041)],REED,WHITE,12)
    for j in range(12):
        with at((x,.96,0),tau*(j+.5)/12):
            for k in range(7):
                t = k*pi/16
                def cord(u):
                    return (.026*sin(u*8+j),scale*(.03+sin(u)),scale*.553*cos(u))
                face([cord(t),cord(t+.22),V(cord(t+.22))+V((.024,0,.003))],REED,tone('c19278'))
    block((x,1.086,.548*scale),(.167,.158,.072),PAINT,METAL,.6)
    block((x,1.006,.558*scale),(.251,.048,.126),WOOD)
save('kovanlar')

for j in range(3):
    for i in range(8):
        with at((0,0,0),tau*(i+.5*(j%2))/8):
            stone((0,.16+j*.296,.83),(.69,.321,.31))
for s in sides:
    beam((s*.974,0,0),(s*.942,2.86,0),.17,.21,OAK,.38)
    for j in sides:
        beam((s*.94,2.43,0),(s*.94,2.09,j*1.12),.125)
beam((-1.29,1.74,0),(1.29,1.74,0),.172,.19,WHITE,.48)
beam((1.24,1.75,0),(1.24,1.42,0),.084)
beam((1.24,1.42,0),(1.52,1.42,0),.083)
beam((0,1.75,.096),(0,.24,.096),.039,.04,WHITE,0,REED)
lathe((0,.11,0),[(0,.81),(.03,.8)],PAINT,'4c9298',8)
with at((0,0,0),pi/2):
    roof(1.1,1.29,2.17,.82,TILE,1,6)
save('kuyu')


for s in sides:
    beam((s*2.46,0,0),(s*2.57,2.5,.038),.116,.14,WHITE,.32)
    beam((s*2.45,.9,0),(s*2.85,.014,0),.093)


def line(x):
    return 1.95+.054*x*x


for i in range(16):
    x=(i-8)*.32
    beam((x,line(x),0),(x+.32,line(x+.32),0),.029)
for i,c in enumerate([WHITE,'388d94','ed5347','ffdc96']):
    x=i*1.175-1.76
    top=line(x)
    height=r(.89,1.32)
    for s in sides:
        a=x+s*.43
        block((a,line(a)+.016,0),(.058,.145,.083))
    node('cloth_'+str(i),(x,top,0))
    def cloth(u,v):
        a=x+(u-.5)*.972
        return (a,line(a)-height*v-.104*sin(pi*u)*v,.077*sin(15*u+.64*v)*v+.2*v*v)
    for j in range(9):
        for k in range(6):
            u,v=j/9,k/6
            face([cloth(u,v),cloth(u+1/9,v),cloth(u+1/9,v+1/6),cloth(u,v+1/6)],LINEN,
                 tone('ffb351' if k==4 and i!=3 else c))
    node()
save('camasir')

for s in sides:
    wheel((s*.876,.615,0),.59,.26,False)
    beam((s*.57,.694,-1.24),(s*.57,.09,2.44),.116)
    for j in range(2):
        block((s*.703,.878+j*.23,0),(.096,.225,2.17),WOOD,WHITE,.16)
        beam((s*.739,.55,s*.776*(-1)**j),(s*.757,1.45,s*.776*(-1)**j),.104)
beam((-1,.61,0),(1,.61,0),.116)
for i in range(6):
    block(((i-2.5)*.22,.71,0),(.216,.109,2.06))
for i in range(6):
    with at(((i%2-.5)*.63,1.12,i//2*.65-.64),r(-.21,.21),'Z'):
        lathe((0,0,0),[(-.32,.411),(.224,.448),(.41,.356),(.51,.138)],REED,WHITE,8,True,.15)
for i in range(50):
    x,z=r(-.67,.67),r(-.97,.97)
    face([(x-.083,1.43,z),(x+.082,1.413,z),(x+r(-.22,.19),r(1.61,1.81),z+.15)],REED,tone())
save('saman-arabasi')

for s in sides:
    for j in sides:
        beam((s*1.48,0,j*.57),(s*1.49,2.51-j*.24,j*.61),.113,.119,OAK,.3)
    beam((s*1.48,2.96,-.86),(s*1.48,2.15,.98),.089)
    block((0,.79,s*.57),(3.13,.34,.12),WOOD)
for i in range(6):
    block((0,.933,(i-2.5)*.219),(3.28,.13,.214))
for i in range(11):
    x=(i-5)*.319
    col='dc4940' if i%2 else WHITE
    with at((x,2.484,.14),.382,'X'):
        block((0,.012*sin(i),0),(.326,.068,2.34),LINEN,col)
    face([(x-.165,2.09,1.23),(x+.165,2.09,1.23),(x+.143,1.89,1.25),
          (x,1.805,1.266),(x-.149,1.89,1.25)],LINEN,tone(col))
for i,c in enumerate(['dd3a25','ffac24','a0be36','865184']):
    x=(i-1.5)*.744
    for s in sides:
        block((x,1.086,s*.39),(.74,.16,.044))
        block((x+s*.35,1.084,0),(.045,.167,.81))
    for j in range(16):
        tuft((x+(j%4-1.5)*.166,r(1.114,1.22),(j//4-1.5)*.166),(.122,.146,.116),PAINT,c,4)
save('pazar')

beam((-.28,0,0),(-.22,3.36,0),.174,.19,WHITE,.39)
beam((-.39,2.96,0),(.73,3.096,0),.15,.151,OAK,.34)
beam((-.26,2.37,0),(.264,3,0),.115)
for i in range(3):
    stone((-.28,.132+.237*i,0),(.53-i*.097,.24,.52-i*.08))
for y in (.86,2.27,3.23):
    block((-.251,y,0),(.225,.109,.241),PAINT,METAL,.36)
beam((.53,3.11,0),(.53,2.63,0),.04,.04,METAL,0,PAINT)
lathe((.53,2,0),[(0,.14),(.12,.237),(.17,.18),(.61,.22),(.64,.332),(.76,.11),(.86,.063)],PAINT,METAL,6)
lathe((.53,2,0),[(.169,.196),(.613,.241)],PAINT,'ffcb53',6)
for i in range(6):
    a=i*tau/6
    beam((.53+.19*cos(a),2.14,.19*sin(a)),(.53+.24*cos(a),2.63,.24*sin(a)),.029,.03,METAL,0,PAINT)
node('light_bal',(.53,2.39,0))
save('fener')

for s in sides:
    beam((s*1.39,0,0),(s*1.424,1.36,0),.163,.175,OAK,.46)
    block((s*1.4,1.17,0),(.18,.09,.19),PAINT,METAL,.26)
    beam((-1.43,.68+s*.306,.107),(1.45,.75+s*.289,.107),.166,.105,WHITE,.22)
for i in range(8):
    x=(i-3.5)*.336
    h=r(.91,1.29)
    beam((x,.115,0),(x+r(-.074,.074),h,0),.158,.085,WHITE,.24)
    for _ in range(4):
        tuft((x+r(-.16,.16),.052,r(.06,.17)),(.16,r(.04,.135),.131))
    for y in (.402,.984):
        tuft((x,y,.16),(.026,.024,.023),PAINT,METAL)
save('cit')

for i in range(14):
    with at((0,0,0),tau*i/14):
        for j in sides:
            beam((0,.536,.409),(0,.536+j*.53,.35),.169,.069,WHITE,.24)
for y,rad in [(.093,.406),(.35,.445),(.747,.446),(.98,.407)]:
    lathe((0,y,0),[(-.042,rad),(.042,rad)],PAINT,METAL,14,False,.008)
for y in (.05,1.031):
    lathe((0,y,0),[(0,.343),(.015,.34)],WOOD,OAK,14)
lathe((.17,1.04,0),[(0,.049),(.045,.046)],WOOD,WHITE,8)
save('fici')

for j in range(5):
    block((0,.078+j*.142,0),(1.24,.138,.837),WOOD,WHITE,.11)
for s in sides:
    for t in sides:
        block((s*.532,.38,t*.42),(.147,.76,.092),WOOD,OAK,.23)
        block((s*.534,.747,0),(.144,.097,.93),WOOD)
        block((0,.382+t*.315,s*.437),(1.29,.135,.101),WOOD,OAK)
        for y in (.065,.69):
            tuft((s*.542,y,t*.497),(.037,.037,.029),PAINT,METAL)
    beam((-.53,.087,s*.46),(.54,.688,s*.46),.147,.078)
save('sandik')

for i in range(3):
    for j in range(4):
        stone(((j-1.5)*.64,i*.294+.15,0),(.659,.31,1.977))
lathe((0,.88,0),[(0,1.14),(.49,1.11),(.94,.88),(1.21,.47),(1.27,.21)],LIME,'ffdda9',12)
chimney(.43,2.31,-.39)
stone((0,.877,1),(1.89,.161,.92))
arch(.56,.215,.468,1.12,9,.86)
block((0,1.108,1.117),(1.096,.32,.21),PAINT,'5d3044')
face([(.55*cos(i*pi/10),1.24+.37*sin(i*pi/10),1.24) for i in range(11)],PAINT,tone('542934'))
for i in range(5):
    tuft(((i-2)*.19,1.06,1.275),(.128,r(.141,.329),.078),PAINT,pick(['ff6824',GOLD]))
save('firin')

for s in sides:
    for t in sides:
        x,z=s*1.02,t*.82
        lathe((x,.27,z),[(0,.28),(.19,.26),(.25,.173),(2.09,.145),(2.22,.246),(2.4,.26)],ROCK,WHITE,8)
    stone((0,.166,s*.606),(2.95,.331,1.23))
    beam((s*1.04,2.56,-1.08),(s*1.04,2.56,1.08),.205)
    beam((-1.27,2.57,s*.82),(1.27,2.57,s*.82),.205)
roof(1.47,1.24,2.62,1.23,TILE,2,6)
lathe((0,.3,0),[(0,.56),(.19,.55),(.34,.351),(.78,.32),(.89,.562),(1,.56)],ROCK)
lathe((0,1.29,0),[(0,.221),(.21,.38),(.26,.37)],PAINT,GOLD)
tuft((0,1.66,0),(.226,.548,.196),PAINT,'ffb839',7)
save('mabet')
