import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ortak'))
from boya import *

begin('ashcrown')


IRON = '52516b'
BRASS = 'e5a559'
COAL = '4b4359'

for i in (1,2):
    tent('9c4353' if i==1 else '4c5778','ec9741')
    block((0,.031,.12),(3.26,.062,3.57),LINEN,'886258',.18)
    for j in range(5):
        block((0,.069,j*.15+1.1),(3.08,.016,.058),LINEN,'f2b462' if j%2 else '693a41')
    if i==1:
        block((1.47,.61,1.87),(.17,1.22,.23),WOOD,WHITE,.11)
        block((1.44,1.19,1.92),(1.31,.21,.53),WOOD,OAK,.18)
        for j in range(3):
            x = 1.1+j*.34
            beam((x,.35,2.18),(x,1.56,2.18),.06)
            block((x,1.38,2.18),(.23,.17,.31),PAINT,IRON,.37)
        for height in (.16,.78):
            lathe((-1.47,height,2.19),[(0,.46),(.12,.46)],PAINT,IRON,10,False)
        lathe((-1.47,0,2.19),[(0,.38),(.62,.46),(.97,.37)],WOOD,WHITE)
    else:
        for s in sides:
            beam((s*1.58,0,2.94),(s*1.58,1.89,2.94),.12)
            beam((0,2.54,1.86),(s*1.58,1.89,2.94),.11)
            face([(0,2.54,1.86),(s*1.58,1.89,2.94),(s*1.64,.59,1.64)],LINEN,tone('677797'))
        beam((-1.81,1.87,2.94),(1.81,1.87,2.94),.112)
        face([(0,2.54,1.86),(-1.61,1.89,2.94),(1.61,1.89,2.94)],LINEN,tone('e58549'))
        for j in range(5):
            x = j*.29-1.31
            beam((x,1.93,2.94),(x,1.53,2.97),.028,c=GOLD,mat=PAINT)
            tuft((x,1.42,2.97),(.11,.21,.11),PAINT,BRASS)
    save('cadir-'+str(i))

lathe((0,0,0),[(0,.63),(.19,.61),(.71,.51),(.77,.53)],WOOD,OAK,12)
for y in (.16,.59):
    lathe((0,y,0),[(0,.62-y*.1),(.093,.62-y*.1)],PAINT,IRON,12,False)
for y,w,h,d in [(.84,1.19,.17,.6),(.97,.61,.22,.46),(1.12,.74,.16,.47),
                (1.26,1.34,.24,.52),(1.42,1.43,.14,.55)]:
    block((0,y,0),(w,h,d),PAINT,IRON,.32)
with at((.66,1.32,0),-pi/2,'Z'):
    lathe((0,0,0),[(0,.24),(.21,.21),(.76,.038)],PAINT,'72708a',10)
beam((-.29,1.55,.12),(-.05,.18,.79),.073)
block((-.32,1.59,.13),(.39,.23,.24),PAINT,METAL,.34)
save('ors')

for i in range(10):
    with at((0,0,0),tau*i/10):
        for j in range(3):
            block((0,j*.27+.15,.94),(.61,.29,.41),ROCK,COAL,.36,.088)
lathe((0,.62,0),[(0,.79),(.14,.86)],PAINT,'fb5118')
for i in range(15):
    a,l = r(0,tau),r(.06,.79)
    lathe((l*cos(a),.74,l*sin(a)),[(0,.13),(.11,.192),(r(.14,.29),.11)],
          PAINT,pick(['fa391c',GOLD,IRON]),6,True,.26)
for s in sides:
    beam((s*1.09,0,0),(s*.42,2.16,0),.104,c=IRON,mat=PAINT)
beam((-.64,2.1,0),(.64,2.1,0),.09,c=IRON,mat=PAINT)
node('light_kor',(0,1.22,0))
save('ocak')

for j in (1,2):
    for i in range(13):
        a = i*tau/6
        reach = 1.26 if i<6 else 2.19
        x,z = (reach*cos(a),reach*sin(a)) if i!=12 else (0,0)
        if 6<=i<12:
            x,z = reach*cos(a+.52),reach*sin(a+.52)
        h = r(.32,.74)*j**2*(2 if i<6 else 1) if i!=12 else 1.71*j**2
        with at((x,0,z),pi/6):
            color = pick(['75657a','665f7d','57526a','786673'])
            crag(0,0,h,.82,.84,color,r(-.71,.71) if i!=12 else .07,6)
            if i==12:
                lathe((0,h*.39,0),[(0,.85),(.039,.84)],PAINT,'f86130',6,False)
    walk(0,0,1.71*j**2,1.09,1.08)
    save('bazalt-'+str(j))

for j in (1,2,3):
    count = 3+j
    span = pi/16
    for i in range(count):
        a = (i-(count-1)/2)*span
        with at((0,0,0),a,'Z'):
            with at((0,6.22,0)):
                block((0,0,0),(1.17,.81,.71),ROCK,IRON,.28,.06)
                for s in sides:
                    block((0,s*.34,0),(1.19,.097,.8),PAINT,BRASS,.12)
                    beam((s*.32,.06,.36),(0,-.18,.37),.063,c=GOLD,mat=PAINT)
                with at((0,.13,.39),pi/4,'Z'):
                    block((0,0,0),(.23,.23,.12),PAINT,'ffda64',.21)
                if i in (0,count-1):
                    for k in range(3):
                        tuft(((-1 if not i else 1)*.55,.26*k-.22,0),(.31,.21,.32),ROCK,IRON)
    base = min(p.y for pts,_,_ in parts['govde'][1] for p in pts)
    for pts,_,_ in parts['govde'][1]:
        for p in pts:
            p.y -= base
    save('muhur-'+str(j))
