"""Uçurum Turnası. Depo kökünden python -B assets-src/koruyucu2/uret.py"""
import numpy as np
from ag import X, Y, Z, V, part, tube, chain, rand, indices, save, curve
from ipek import ornaments
from tuy import feather, wing, IVORY, SNOW, INK, DOWN, GREY, SAILS

SIDES = [(-1, '_n'), (1, '_p')]

def neck(p):
    return chain(['govde','gogus','boyun1','boyun2','boyun3','bas'],
                 [(5.5,7.25),(7.13,8.65),(8.65,9.96),(10,11.34),(11.35,11.95)], p[1])


# Boyun kesitlerinin ortası, eni ve ön-arka yarıçapı. Çatlak da aynı yüzeyi izler.
THROAT = V([(0,6.1,-1.14,1.32,1.37),(0,6.9,-1.49,1.29,1.39),(0,7.9,-1.72,1.04,1.16),
            (0,8.78,-1.73,.78,.9),(0,9.34,-1.57,.61,.7),(0,10,-1.18,.46,.53),
            (0,10.65,-.96,.365,.41),(0,11.22,-.98,.34,.41),(0,11.68,-1.29,.38,.48),
            (0,11.98,-1.63,.32,.38)])


def body():
    tube([(0,6.73,-2.67,.02,.03),(0,6.64,-2.22,1.07,1.18),(0,6.48,-1,1.45,1.7),
          (0,6.3,.12,1.36,1.56),(0,6.1,1.22,1.22,1.26),(0,5.62,2.51,.92,.84),(0,5.2,3.6,.13,.09)],
         lambda p: chain(['gogus','govde','kuyruk1'],[(-2.1,-.32),(.64,2)],p[2]),
         lambda p,t,c,d: part(381+41*t+17*c,855+12*d),18,steps=19)
    tube(THROAT, neck, lambda p,t,c,d: part(360+58*t+12*c,860+14*d),24,steps=39)
    for row in range(16):
        t = .04+row*.056
        x,y,z,w,h = curve(THROAT,t)
        count = 22 if row<8 else 16
        for i in range(count):
            a = (i-count/2+.5*(row%2))*2*np.pi/count+rand(-.06,.06)
            n = V([np.sin(a),0,-np.cos(a)])
            if abs(a)<.105 and row>=2:
                continue
            p = V([x,y,z])+n*[w,0,h]*.98
            lower = curve(THROAT,max(0,t-.115))
            q = lower[:3]+n*[lower[3]+.15,0,lower[4]+.09]
            if row<2:
                q[1] -= (2-row)*rand(.61,.87)
                q[2] += .16
            q[1] += rand(-.24,.03)
            if abs(a)<.78 and y>8.64:
                q[2] -= .17
                p[2] -= .16
            feather(p,q,w*rand(.246,.34),n,n*.085,neck(p),DOWN if row>4 else SNOW,.97,2)
    for s, _ in SIDES:
        for j in range(13):
            z = -1.36+.31*j
            for k in range(10):
                a = .32*k
                n = V([s*np.sin(a),np.cos(a),0])
                p = V([0,6.34-.18*z,z])+n*[1.4-.12*z,1.51-.18*z,0]
                q = p + V([s*(.22-.12*z),-.48-.41*np.sin(a),rand(1.24,2.16)]) + n*.17
                feather(p,q,rand(.3,.46),n,.13*n,'govde' if z<.9 else 'kuyruk1',SNOW,.96,2)
    # Boyun eğildiğinde kesit de yatar. Ön kenarın yüksekliğinden gerçek
    # yüzey derinliğini bul, kırık çizgiyi o yüzeye oturt.
    rings = V([curve(THROAT,t) for t in np.linspace(0,1,39)])
    tangents = np.gradient(rings[:,1:3],axis=0)
    tangents /= np.linalg.norm(tangents, axis=1)[:,None]
    lip = rings[:,1:3] + rings[:,4,None]*tangents[:,::-1]*[1,-1]
    # Sıcak taban daima görünür. İkinci, ince damar uv.y = 3 ile hamlede yanar.
    marks = [(0,.02),(.05,-.09),(.12,.04),(.165,.07),(.23,-.11),(.28,.08),(.33,.02),
             (.39,.12),(.44,-.08),(.49,-.02),(.54,-.11),(.6,.08),(.66,.01),(.72,.06)]
    for path in [marks, [(.33,.02),(.35,-.2),(.39,-.28),(.41,-.48)], [(.49,-.02),(.52,.27),(.57,.42)]]:
        for fx in [2,3]:
            line=[]
            for t in np.linspace(path[0][0],path[-1][0],2*len(path)-1):
                a = np.interp(t,*zip(*path))
                _,y,_,w,h = curve(THROAT,t)
                r = .035 if len(path)>5 else .017
                z = np.interp(y,lip[:,0],lip[:,1]) + h*(1-np.cos(a))
                line.append((w*np.sin(a),y,z-(.096 if y>8.15 else .017)-.016*fx,r*(1 if fx==2 else .71)))
            tube(line,neck,part(584,469) if fx==2 else part(583,442),5,X,fx=fx)


def head():
    # Göze denk gelen kesitlerde UV, yüz çizimine yandan izdüşürülür.
    def face(p,t,c,d):
        return part(min(499,458-(p[2]+1.966)*83),min(866,835+(12.067-p[1])*98))
    tube([(0,11.75,-.91,.19,.22),(0,11.98,-1.39,.46,.47),(0,12,-1.94,.45,.422),
          (0,11.94,-2.32,.29,.26),(0,11.92,-2.59,.055,.08)], 'bas',face,32,steps=23)
    tube([(0,11.94,-2.21,.26,.207),(0,11.9,-2.57,.201,.172),
          (0,11.76,-3.47,.127,.101),(0,11.5,-4.9,.006,.005)],'bas',
         lambda p,t,c,d: part(594+266*t,674+20*t+(24*(1-t)+2)*d),14,steps=13)
    for s, _ in SIDES:
        for i,(x,y,z,w) in enumerate([(.14,13.08,.19,.167),(.56,12.95,.84,.185),(.86,12.85,.51,.18),
                (1.36,12.49,.41,.18),(.63,12.32,.92,.24),(1.17,12.11,1.23,.19),
                (1.09,11.62,1.53,.19),(.57,11.28,.96,.166),(.47,10.71,.51,.14)]):
            p = [s*(.05+.038*i),12.28-.048*i,-2.16+.095*i]
            tint = V([.54,.14,.11]) if i in (1,3,6) else 1.
            feather(p,[s*x,y,z],w,[s,.83,-.2],[s*.12,.16+.028*i,0],'bas',SNOW,tint,4)
        tube([(s*.044,12.075,-2.38,.008),(s*.136,12.312,-2,.105),(s*.177,12.383,-1.65,.115),
              (s*.32,12.68,-.62,.011)],'bas',lambda p,t,c,d: part(472-48*t,801+6*c),9,X,steps=9)


def tail(s):
    for row, length in enumerate([13.28,11.45,9.1,6.98,5.44]):
        for i in range(12):
            u = (i+.27*(row%2))/12
            p = V([s*(.06+1.13*u),5.36+row*.38+.74*u,1.91-.26*row])
            q = V([s*(.05+u*(5.54-.64*row)),1.05+row*.77+rand(-.27,.22)+.36*u,length+rand(-1,.81)-1.26*u])
            bow = [s*(-.24-.99*u),.68*u-.11,.25]
            blue = (i in [6,7,8,10] and row<2)
            palette = INK if blue else IVORY if (i+row)%4 else GREY
            if row==0 and i in (4,7,11):
                palette = [SAILS[2 if blue else 0]]
            feather(p,q,rand(.56,.79),[s*u*.25,.46,1.0],bow,
                    chain(['kuyruk1','kuyruk2'],[(4,10)],length),palette,.97,4,s*rand(-.05,.32),curl=rand(.13,.4))
    # Gövde altı ve sırtın dış yüzünde şelale gibi ayrılan uzun örtüler.
    for face in [-1,1]:
        for row in range(3):
            for i in range(10):
                u = i/9
                p = V([s*(.1+.97*u),6.34+.27*row,1.72+1.14*face])
                q = V([s*(.15+(6.52-1.21*row)*u),.77+1.25*row-.42*u+rand(-.27,.35),
                       9.5-2.13*row+2.18*face+.78*u])
                bend = V([s*(-.33-.97*u),-.11+.25*u,face*1.42])
                palette = INK if row<=1 and i in [5,6,7] else IVORY if i%3 else GREY
                feather(p,q,rand(.76,.94),[s*.09,.15,face],bend,
                        'kuyruk2' if row<2 else 'kuyruk1',palette,1.,4,s*.09,curl=.55)
    # Soluk dış örtüler kuyruk ucunda dönerek alttaki telekleri örter.
    for i in range(5):
        u = i/4
        start = V([s*(1.94+.64*u),5.28-.63*u,3.84+1.01*u])
        end = V([s*(3.42+2.58*u),.09+.14*u,10.74+3.06*u])
        feather(start,end,.74,[s,.42,.45],[s*.85,-.04,.27],
                'kuyruk2',IVORY if i!=3 else INK,.98,4,s*.23,curl=.46)
    for i,tile in enumerate([3,2,0]):
        start=V([s*(2.15+.41*i),4.9-.52*i,4.85+.42*i])
        end=V([s*(4.49+.73*i),.23,12.63+.63*i])
        feather(start,end,.61,[s,.45,.3],[s*.81,-.21,.17],
                'kuyruk2',[SAILS[tile]],1.,4,s*.15,curl=.39)
    for row in range(3):
        for i in range(6):
            u = (i+.27*row)/6
            p = V([s*(.19+1.24*u),5.97-.39*row,-2+.74*row])
            q = V([s*(.16+2.18*u),3.44+rand(-.42,.29)-.54*row+.76*u,-.72+1.43*row])
            feather(p,q,.41,-Z,[s*.14,-.31,-.08],'govde',SNOW if row==0 else IVORY,.94,3)
    # Dış teleklerde boyuna S eğrisi. Uç, kuyruğun ana ekseninden ayrılır.
    for i in range(8):
        u=i/7
        start=V([s*(1.54+.32*u),6.27-.75*u,1.21+2.13*u])
        tip=V([s*(3.53+2.75*u),.06+rand(-.09,.15),10.49+2.62*u])
        bend=V([s*(-.23-.31*u),.04+.2*u,.16])
        palette = INK if i in (3,4,7) else IVORY
        feather(start,tip,.87,[s*.39,.18,1.],bend,'kuyruk2',palette,1.,4,s*.28,curl=.53+.16*np.sin(4*i))
    for row in range(4):
        for i in range(10):
            u = i/9
            p = V([s*(1.01+.29*u),6.96+.43*u-.29*row,-.81+1.32*row])
            q = V([s*(1.49+1.86*u),3.29+1.15*u-.86*row+rand(-.18,.18),3.51+3.74*u+row*2.35])
            n = V([s*.66,.55+rand(-.18,.18),.67])
            feather(p,q,rand(.52,.71),n,[s*rand(.22,.72),rand(-.35,.15),.14],
                    'govde' if row==0 else 'kuyruk1' if row==1 else 'kuyruk2',
                    INK if row==2 and i>2 else IVORY,.97,4,s*.32,curl=.33)


def leg(s, suffix):
    def joint(p):
        return chain([x+suffix for x in ('ayak','diz','but')]+['govde'],[(.3,.52),(3.16,3.63),(5.26,5.82)],p[1])
    tube([(s*x,y,z,r) for x,y,z,r in [(.52,5.89,.32,.34),(.52,4.38,.45,.165),(.52,3.68,.48,.134),
         (.52,3.49,.49,.206),(.52,3.34,.51,.177),(.53,3.18,.46,.117),(.64,1.42,.06,.099),
         (.72,.68,-.128,.13),(.75,.43,-.18,.197),(.75,.23,-.25,.173),(.75,.125,-.26,.056)]],
         joint,lambda p,t,c,d: part(944+24*c,np.interp(p[1],[.125,3.46,5.89],[750,524,358])),14)
    for i in [-1,0,1,2]:
        dx, dz = [(-.59,-.82),(.02,-1.28),(.76,-.75),(-.16,.51)][i+1]
        def toe(t,y,r):
            return (s*(.75+dx*t),y,-.18+dz*t,r)
        tube([toe(t,y,r) for t,y,r in [(0,.343,.115),(.34,.174,.092),(.58,.146,.106),(.71,.148,.085),(.83,.177,.093)]],
             'ayak'+suffix,lambda p,t,c,d: part(544-47*t,630+11*t-17*c),10,Y)
        tube([toe(t,y,r) for t,y,r in [(.79,.174,.09),(.9,.228,.084),(1,.164,.052),(1.057,.003,.004)]],
             'ayak'+suffix,lambda p,t,c,d: part(472-34*np.sin(t*1.6)-9*c,649+68*t-9*c),10,Y)


body()
head()
print('trunk', len(indices))
for sign, side in SIDES:
    wing(sign,side)
    tail(sign)
    leg(sign,side)
print('plumes', len(indices))
ornaments()
save()
