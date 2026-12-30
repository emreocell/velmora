import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ortak'))
from boya import *

begin('mirrorcove')


BLUE = '23778b'
CORAL = 'd95441'


def flowers(x,y,z,n):
    for i in range(n):
        u = x + .09*sin(i*.9)
        v = y - .105*i
        tuft((u,v,z),(.34,.26,.27),n=9)
        for j in range(3):
            bloom(u+r(-.22,.22),v+r(-.16,.1),z+.18,pick(['b058dd','984acb','ef9edf',WHITE]))


def dome(y,rad):
    profile = [(0,rad*1.12),(.11,rad*1.12)]
    profile.extend((.12+rad*.72*sin(i*.29),rad*cos(i*.29)) for i in range(6))
    lathe((0,y,0),profile,TILE,WHITE,16)
    lathe((0,y+.74*rad,0),[(0,.14),(.24,.13),(.66,.028)],PAINT,GOLD)


def porch(x,y,z,radius,h):
    with at((x,y,z)):
        arch(radius,.18,.38,h,11,1)
        for s in sides:
            lathe((s*(radius+.09),0,0),[(0,.24),(.19,.23),(.32,.15),(h-.22,.12),
                (h-.17,.18),(h,.21)],LIME,WHITE,8)


def rail(n):
    for i in range(n):
        x = (i-(n-1)/2)*.4
        lathe((x,0,0),[(0,.14),(.18,.127),(.55,.078),(.68,.127)],LIME,WHITE,7)
    for y in (.09,.76):
        block((0,y,0),(.4*n+.2,.16,.33),LIME,WHITE,.3)


for style in range(5):
    w = [2.7,3.2,2.65,3,3.25][style]
    h = 3.32
    block((0,h/2,0),(2*w,h,4.42),LIME,WHITE,.12,.008)
    for y,d in [(.19,.39),(3.12,.17),(3.34,.25)]:
        block((0,y,0),(2*w+.24,d,4.71),LIME if y>1 else ROCK,WHITE,.13)
    door(-.78,2.23)
    porch(-.78,0,2.69,.96,1.88)
    pane(1.37,1.59,2.23,True,True)
    for s in sides:
        with at((s*w,0,0),s*pi/2):
            for x in (-.93,.93):
                pane(x,1.51,.04)
            for i in range(6):
                stone((r(-1.8,1.8),r(.26,.78),.02),(.51,.22,.14))
    with at((0,0,0),pi):
        pane(0,1.67,2.25)
    walk(0,0,3.465,w*2,4.43)
    with at((0,3.45,2.19)):
        rail(10)
    side = (-1)**style
    if style in (0,2,4):
        with at((side*.91,3.42,-.52)):
            lathe((0,0,0),[(0,1.31),(2.26,1.26),(2.33,1.4)],LIME,WHITE,16)
            for j in range(4):
                with at((0,0,0),j*pi/2):
                    pane(0,1.16,1.26)
            dome(2.32,1.36)
    if style in (1,3,4):
        with at((-1.42 if style==4 else -.43,3.43,-.46),pi/2):
            half = 1.04 if style==4 else 1.97
            block((0,1.14,0),(2.83,2.3,half*2),LIME,WHITE,.14)
            pane(0,1.21,half+.05)
            with at((-1.42,0,0),-pi/2):
                pane(0,1.14,.03,True)
            with at((1.42,0,0),pi/2):
                pane(0,1.14,0)
            roof(1.7,half+.22,2.19,.83,TILE,4,10)
    if style in (2,3):
        with at((-side*(w-.57),3.46,0),pi/2):
            porch(0,0,0,1.24,1.72)
            roof(1.76,.69,2.86,.61,TILE,3,6)
    flowers(side*(w-.24),3.56,2.4,14)
    flowers(side*1.68,4.18,2.42,10)
    if style in (1,3):
        for x in (-1.51,1.51):
            block((x,.57,2.23),(.1,1.12,.19),PAINT,BLUE)
    vine(-side*w,3.45,2.23,8)
    save('ev-'+str(style+1),BUILDING_BUDGET)

stair(14,2.65,.36,.22,LIME)
for s in sides:
    beam((s*1.32,.41,2.55),(s*1.32,3.49,-2.55),.36,.67,WHITE,.25,LIME)
save('merdiven')
block((0,.99,0),(6,2,5),ROCK,WHITE,.16)
block((0,2.04,0),(6.18,.31,5.19),LIME,WHITE,.14)
for i in range(10):
    stone(((i-4.5)*.59,1.79,2.5),(.55,.31,.33))
walk(0,0,2.195,6,5)
save('teras')
porch(0,0,0,1.78,2.16)
for s in sides:
    block((s*2.42,2,0),(.95,4,1.44),LIME,WHITE,.27)
    for j in range(6):
        stone((s*2.39,.24+j*.49,.71),(.99,.44,.16))
block((0,4.07,0),(6,.38,1.72),LIME,WHITE,.2)
walk(0,0,4.26,6,1.64)
save('gecit')
rail(9)
save('korkuluk')
flowers(-.17,2.24,0,20)
flowers(.23,2.2,0,8)
save('salkim')

for i in range(21):
    block((0,.74,(i-10)*.31),(2.38,.16,.306),WOOD,WHITE,.16,.06)
for s in sides:
    beam((s*.88,.61,-3.33),(s*.88,.61,3.33),.26)
    for z in (-3,0,3):
        lathe((s*1.1,0,z),[(0,.14),(1.39,.17)],WOOD,OAK,8)
        for j in range(3):
            lathe((s*1.1,1.12+j*.063,z),[(0,.19),(.06,.19)],REED,WHITE,8,False)
walk(0,0,.82,2.36,6.5)
save('iskele')

for i,c in enumerate([BLUE,CORAL,'448672']):
    length = 4.1+.38*i
    hull(length,.88+.049*i,.84,c,10)
    beam((0,.63,0),(0,4.05+i*.45,0),.106)
    for s in sides:
        beam((-.63,.76,s*.7),(.63,.76,s*.7),.097,.28)
        cable([(0,3.87,0),(0,1,s*length*.49)])
    node('cloth_yelken',(0,1,0))
    for j in range(8):
        for k in range(5):
            def sail(a,b):
                u,v = (j+a)/8,(k+b)/5
                return (.068+.52*sin(v*pi)*(1-u),1+u*(2.9+.45*i),-1.76*v*(1-u*.94))
            face([sail(0,0),sail(1,0),sail(1,1),sail(0,1)],LINEN,tone(c if j in (1,6) else WHITE))
    save('tekne-'+str(i+1))

for s in sides:
    for z in (-.73,.73):
        beam((s*1.59,0,z),(s*1.59,2.7-z*.36,z),.12)
    block((0,.48,.56*s),(3.24,.94,.14),WOOD,WHITE,.24)
block((0,.93,0),(3.46,.19,1.45),WOOD,WHITE,.12)
for j in range(10):
    x = (j-5)*.36
    color = CORAL if j%2 else 'ffcd87'
    for k in range(7):
        def awning(u,v):
            t = (k+v)/7
            return (x+.36*u,3.14-.87*t-.31*sin(pi*t),2.34*t-1)
        face([awning(0,0),awning(1,0),awning(1,1),awning(0,1)],LINEN,tone(color))
    face([(x,2.27,1.34),(x+.36,2.27,1.34),(x+.18,1.99,1.4)],LINEN,tone(color))
    for k in range(4):
        tuft((x+.16,1.094,k*.266-.4),(.21,.138,.14),PAINT,pick(['6fcbd3','ff894a','edbf68']))
save('pazar')
for s in sides:
    for j in range(13):
        x = (j-6)*.22
        def net(u):
            return (x+.52*s*u,1.93-1.49*u-.39*(1-(x/1.6)**2),.36*u*u)
        cable([net(k/4) for k in range(5)],.017,'ab978d')
cable([(x*.22,1.54+.39*(x/7.27)**2,0) for x in range(-6,7)])
for s in sides:
    beam((s*1.32,0,0),(s*1.32,1.99,0),.077)
save('ag')

lathe((0,0,0),[(0,2.1),(.52,2.12),(.73,1.87),(7,1.19),(7.4,1.68),(7.69,1.69)],LIME,WHITE,20)
door(0,1.86)
for i in range(12):
    with at((0,0,0),tau*i/12):
        beam((0,7.62,1.18),(0,9.48,1.18),.105,c=METAL,mat=PAINT)
        if i%3==0:
            pane(0,4.5,1.48)
        stone((0,.31,2.07),(1.12,.58,.32))
dome(9.44,1.57)
lathe((0,7.69,0),[(0,.62),(.96,.84),(1.69,.51)],PAINT,GOLD,16)
node('light_fener',(0,8.57,0))
save('deniz-feneri',BUILDING_BUDGET)
