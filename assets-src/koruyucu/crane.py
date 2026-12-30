import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from paint import *

white,linen,snow,red,blue=0xffecd0,0xb99885,0xfff9e6,0xab392e,0x4b597d
# Breast, S neck and long tapered bill
brush([(0,-3,5,.26),(0,-1,6,1.28),(0,1,6.67,1.45),(0,1.76,7.79,1.07),
       (0,1.83,8.85,.68),(0,1.23,10,.43),(0,.94,10.93,.36),
       (0,1.22,11.68,.45),(0,1.76,12,.36)],linen,n=20,tip=snow)
brush([(0,.94,11.68,.24),(0,1.46,11.98,.52),(0,2.05,12.01,.46),
       (0,2.56,11.93,.18)],white,1,n=16,tip=cream)
brush([(0,2.22,11.92,.282),(0,2.78,11.87,.182),(0,4.96,11.5,.012)],coal,1,n=12,tip=0x915541)
for s in sides:
    brush([(.35*s,1.29,12.15,.08),(.455*s,1.86,12.08,.122),(.32*s,2.37,11.96,.044)],coal,1)
    oval((s*.475,1.966,12.069),(.038,.099,.045),gold,1,2)
    for i in range(21):
        u=i/20
        leaf((.26*s,1.83,12-u*.41),(s*R(.46,1.23),R(-1.36,.31),12.88-2.24*u),
             R(.088,.217),vertical,linen,snow if i%4 else red,1,1,(0,0,.32))
    # Scapulars, mantle and separated indigo flight feathers
    wing=2+(s>0)
    brush([(s*.56,0,6.48,.71),(s*3,-.18,7.52,.76),(s*5.78,.21,10.3,.786),
           (s*8.18,0,11.45,.52),(s*10,-.38,11.36,.07)],linen,wing,thin=.83,axis=vertical,tip=white)
    for k,count in enumerate([28,24,27,29,33]):
        for i in range(count):
            u=i/(count-1)
            x=.82+8.37*u
            z=6.85+4.74*(.5-.5*cos(pi*u))
            length=(3.42+2.06*u)*[1,.77,.533,.34,.18][k]*R(.87,1.08)
            angle=1.41*u+.28*u**5-.16+.096*k+R(-.081,.061)
            dx=length*sin(angle)
            dz=length*cos(angle)
            y=.18+.27*k-.27*u
            p=(x*s,y,z+.083*k)
            q=(s*(x+dx),y-1.83*(1-u*.77),z-dz+.13*k)
            dark=k==0 and u>.55 or k==1 and u>.84
            color=blue if dark else rng.choice([white,cream,0xead4ba])
            leaf(p,q,(.624-.079*k)*R(.78,1.15),(s*cos(angle),0,sin(angle)),0x38314e if dark else linen,
                 color,wing,1,(s*(.366-.81*u),.22,.18+.37*u))
    for i in range(26):
        u=i/25
        x=1+7.54*u
        z=7.16+4.61*(.5-.5*cos(pi*u))
        leaf((s*x,.83,z-.45),(s*(x+R(.86,2.19)),1.2,z+R(.41,1.12)),
             R(.22,.46),(-s,0,1),linen,white,wing,1,(0,.13,.33))
    for j in range(2):
        arc=[]
        for i in range(28):
            a=i*.213
            r=(.05+i*.03)*(1+j*.28)
            arc.append((s*(5.7+r*cos(a)),1.6,10.5+r*sin(a),.036))
        brush(arc,gold,wing,n=5)
    for i in range(32):
        x,y,h=s*R(.43,1.14),R(-2.14,.17),R(5.68,6.87)
        leaf((x,y,h),(x*2.62,y-R(3.7,8.6),h-R(2.73,5.26)),R(.257,.62),
             (1,0,.58),linen,blue if i%4==0 else snow,4,1,(s*.62,0,.63))
    for i in range(57):
        t=R(0,1)
        a=R(.19,2.22)
        x=(1.44-.98*t)*sin(a)
        y=1.33+(1.42-.91*t)*cos(a)
        z=6.32+4.25*t
        leaf((s*x,y,z),(s*(x+.46),y-.46,z-R(.96,2.08)),.36-.18*t,
             (cos(a),-s*sin(a),0),linen,snow,0,1,(.17*s,.19,.09))
    for j in range(36):
        t=j/35
        a=R(.045,1.38)
        h=6.74+3.76*t
        r=1.54-1.27*t
        x,y=r*sin(a),1.53+r*cos(a)
        leaf((s*x,y,h),(s*(x+.23),y+.145,h-R(.58,1.64)),.34-.18*t,
             (cos(a),-s*sin(a),0),linen,white,0,1,(s*.09,.19,0))
    # Legs and spread toes
    x=.52*s
    brush([(x,-.31,5.78,.376),(x,-.49,3.65,.137),(x,-.51,3.42,.194),
           (x,-.48,3.13,.113),(x*1.38,.11,.47,.089),(x*1.44,.288,.226,.151)],coal,5,n=10,tip=0x846052)
    for i in [-1,0,1]:
        brush([(x*1.42,.24,.236,.138),(x*1.47+i*.261,.66,.147,.086),
               (x*1.48+i*.47,1.14-.24*abs(i),.08,.069),(x*1.52+i*.51,1.29,.014,0)],coal,5)
    for j in range(2):
        path=[]
        for i in range(28):
            t=i/27
            a=14*t+s*2+j
            path.append((s*(.51+t*(7.6+j*1.8)+.37*sin(a)),1.72-t*(9+j*2),
                         (12.14 if j else 7.73)-t*(.32 if j else 4.74)+(.22+.96*t)*sin(a),
                         (.17 if j else .34)*(.76+.24*sin(2*a))*(1-t**6)))
        brush(path,red,4,thin=.141,axis=vertical,n=6,tip=linen)
    for j in range(2):
        x=s*(1.24+j*.507)
        z=6.25+j*.572
        brush([(s*.897,2.61,7.88,.048),(x,2.39,z,.071)],coal)
        turned((x,2.39,z),[(-.164,.024,.024),(-.382,.31,.31),(-.377,.34,.34),(-.32,.38,.38),(-.265,.303,.303),
               (.096,.199,.199),(.187,.042,.042)],0x795141,n=16,tip=gold)
        oval((x,2.39,z-.401),(.114,.114,.114),gold,n=8)
for j in range(3):
    brush([(1.36*sin(i*pi/18),1.56+1.35*cos(i*pi/18),7.94-.34*cos(i*pi/18)+.19*j+.14*sin(i*pi/9+j),
            .223 if j==1 else .086) for i in range(37)],red if j==1 else gold)
brush([( R(-.136,.136),3.48-.062*i,5.71+i*.236,R(.019,.064)) for i in range(15)],gold,0,3)
for i in range(3):
    h=6.31+i*.96
    brush([(0,3.36-i*.26,h,.043),(.26,3.31-i*.26,h+.23,.021),(.32,3.25-i*.26,h+.55,0)],gold,0,3,n=5)
span=max(abs(v.x) for v in V)
for v in V:
    v.x*=13/span
save('cliff-crane')
