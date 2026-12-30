"""Ayaz Geyiği. Depo kökünde python -B assets-src/koruyucu2/geyik.py"""
from math import sin, cos, pi, tau
import numpy as np
from ag import curve, V, X, Y, Z, unit, part, tube, vertex, stitch, rand
from geyik_ag import PART, WHITE, SHORT, TIP, finish, save
from geyik_kurk import PEARL, coats, groom, lock, FORE

SIDES = [(-1,'_n'),(1,'_p')]
GOLD = (.105,0,.56,0)
EYE = (.84,0,1,0)
ICE = (.082,0,0,.21)


def hooves(legs):
    for _,foot,s,path in legs:
        z = -1.97 if path is FORE else 3.63
        for split in [-1,1]:
            shape = [(1.22*s+split*x,y,z+dz,w,h) for x,y,dz,w,h in [
                (.13,.74,.08,.14,.23),(.165,.57,.035,.195,.34),(.205,.26,-.07,.213,.437),
                (.229,.072,-.122,.22,.476),(.231,.014,-.12,.214,.464),(.231,.006,-.12,.005,.005)]]
            tube(shape,foot,lambda p,t,c,d:part(911+21*c,898+48*t),14,
                 tint=lambda t,c,d:(.55-.21*t)*((.72+.28*split*c)*V([.64,.83,1.45])))


# Kesitler ense -> burun, resimdeki yanak ve alın adaları.
SKULL = [(-2.89,9.83,.12,.12),(-3.23,9.88,.58,.68),
         (-3.68,9.95,.87,.81),(-4.12,9.97,.79,.685),
         (-4.46,9.87,.644,.57),(-4.79,9.71,.52,.47),
         (-5.27,9.52,.401,.373),(-5.56,9.47,.362,.32),
         (-5.72,9.48,.267,.244),(-5.79,9.53,.015,.024)]


def skull():
    previous = []
    for z,y,w,h in SKULL:
        row = []
        for a in np.linspace(0,tau,33):
            c,d = cos(a),-sin(a)
            p = V([w*c,y+h*d,z])
            n = [c,d,-.24-.64*max(0,-z-4.9)]
            tex = part(min(312,159+(-z-3.24)*63),817-12*d+5*c*c)
            row.append(vertex(p,n,tex,'bas',PEARL*(1.02+.14*d)))
        if previous:
            stitch(previous,row,False)
        previous = row
    tube([(0,9.618,-5.59,.254,.114),(0,9.604,-5.73,.298,.156),(0,9.55,-5.814,.198,.119),
          (0,9.54,-5.843,.008,.01)],'bas',lambda p,t,c,d:part(494+c*13,837+5*d),18,tint=[.31,.53,.98])
    for s,side in SIDES:
        # Alt dudağın çene ile birleştiği ince koyu yay.
        tube([(s*.352,9.333,-5.22,.005),(s*.338,9.309,-5.49,.014),
              (s*.282,9.33,-5.656,.017),(s*.183,9.35,-5.742,.014),(0,9.388,-5.776,.007)],'bas',WHITE,6,Y,[.129,.093,.161])
        eye(s,side)
        ear(s)
    fault()


def eye(s,side):
    m = V([s,1,1])
    center = V([.682,10.042,-4.34])*m
    n = unit(V([.72,.19,-.68])*m)
    along = unit(V([.652,.334,.71])*m)
    high = unit(np.cross(along,n))*s
    for r,depth,tint,fx in [(1.42,.047,[.069,.051,.124],0),(.96,.078,[1,.94,1],EYE)]:
        previous = []
        for t in np.linspace(-1,1,13):
            row = []
            for u in [-1,0,1]:
                p = center + along*t*r*.264 + high*u*(1-t*t)*r*.081 + n*(depth-.042*t*t-.012*u*u)
                row.append(vertex(p,n+high*u*.3,WHITE,'bas',tint,fx))
            if previous:
                stitch(previous,row,False)
            previous = row
    tube([(*(center+along*t*.4+high*(.115-.094*t*t)+n*.096),.005+.069*(1-t*t))
          for t in np.linspace(-1,1,10)],'kapak'+side,part(226,784),8,Y,.72)


def ear(s):
    for face in [-1,1]:
        previous = []
        for t in np.linspace(0,1,12):
            row = []
            for k in np.linspace(-1,1,7):
                w = .433*(.28*(1-t)+sin(pi*t)**.8)
                p = V([s*(.48+1.84*t-.41*w*k),10.04+.78*t+w*k,-3.68+1.21*t+face*w*(.41-.41*k*k)])
                uv = part(672+110*t-24*k*sin(pi*t),806-96*t-28*k*sin(pi*t))
                row.append(vertex(p,[s*(.25-.16*k),k*.8,face],uv,'bas',PEARL*(1.16+.23*k+.51*k*k)))
            if previous:
                stitch(previous,row,False)
            previous = row


def fault():
    # Alın çizgisinin iki yanında birbirine kavuşan altın damarlar.
    for s in [-1,1]:
        path = [(0,10.74,-3.74,.011),(.09,10.687,-4.06,.036),(.021,10.589,-4.25,.024),
                (.156,10.511,-4.335,.019),(.078,10.445,-4.492,.019),(0,10.321,-4.65,.03),
                (.014,10.09,-4.89,.007)]
        for line in [path,[(.156,10.511,-4.335,.018),(.26,10.588,-4.209,.019),(.39,10.604,-4.02,.004)]]:
            tube(V(line)*[s,1,1,1],'bas',WHITE,7,X,[1.91,.614,.047],GOLD)


def cheeks():
    def tuft(line,n,width,lift,palette=SHORT):
        path = V(line)*mirror
        lock(lambda t:(curve(path,t),unit(V(n)*mirror)),width,palette,lambda q:'bas',lift,1.12,7)

    for s,_ in SIDES:
        mirror = V([s,1,1])
        for i in range(6):
            h = i/5
            tuft([(.09+.45*h,10.36-.16*h,-4.55),(.24+.44*h,10.62-.22*h,-4.13),
                  (.35+.74*h,10.74-.29*h,-3.65),(.26+1.16*h,11.15-.65*h,-3.28)],
                 [.36*h,.74,-.67],.58,.14)
            tuft([(.34,9.58-.18*h,-4.82+.42*h),(.7,9.59-.42*h,-4.37+.32*h),
                  (1.02,9.72-.81*h,-3.94+.28*h),(1.53-.42*h,9.97-1.48*h,-3.33)],
                 [.85,-.46*h,-.48],.84,.17,SHORT)
            tuft([(.07+.39*h,9.36,-4.72),(.32+.39*h,9.18,-4.45),
                  (.36+.53*h,8.79,-4.27),(.18+.85*h,8.26+.27*h,-4.08)],
                 [h,-.42,-1],.63,.15)
        for i in range(4):
            h = i/3
            tuft([(.54,10.14,-4.51),(.74,10.28,-4.16),(.96,10.24+.18*h,-3.79),
                  (1.51+.29*h,10.07+.42*h,-3.22)],[.78,.24,-.71],.46,.11,TIP)


# Dışa ve geriye taşan kiriş, iç çatal, üst tırpan ve aşağı sarkan uçlar.
CROWN = [
    [(.34,10.32,-3.84,.294),(.74,10.68,-3.38,.266),(1.51,10.94,-2.78,.238),
     (2.46,11.06,-2.04,.285),(3.4,11.2,-1.2,.243),(4.36,11.21,-.1,.294),
     (5.1,11.61,.52,.214),(5.4,12,.7,.197),(5.29,12.64,.91,.13),(4.82,13.31,1.5,.01)],
    [(.58,10.55,-3.57,.185),(.91,11.13,-4.06,.157),(1.15,11.73,-4.64,.109),(.88,12.49,-4.55,.006)],
    [(1.55,10.94,-2.78,.18),(1.95,11.39,-2.52,.14),(2.23,12.24,-2.48,.096),(2.76,12.85,-2.09,.005)],
    [(2.11,11.8,-2.49,.101),(2.55,11.8,-2.37,.062),(2.95,12.19,-2.5,.006)],
    [(2.49,11.09,-2.02,.195),(3.12,10.88,-1.04,.17),(3.92,10.12,.39,.19),
     (4.9,9.94,1.62,.196),(5.84,10.28,2.71,.159),(6.52,10.96,5.21,.173),(6.72,11.88,6.11,.11),(6.2,12.91,5.99,.006)],
    [(3.34,10.68,-.71,.135),(3.01,10.06,-.36,.111),(2.34,9.65,.36,.006)],
    [(5.58,10.12,2.48,.141),(5.85,10.9,2.95,.105),(5.56,11.61,3.32,.007)],
    [(4.35,11.21,-.1,.24),(3.86,11.91,.35,.174),(3.72,12.74,1.17,.17),(3.82,13.65,1.51,.142),(4.25,14.55,1.92,.092),(4.84,15.27,2.54,.008)],
    [(3.74,12.52,1,.14),(3.09,13.06,1.26,.11),(2.67,13.92,1.73,.01)],
    [(4.06,11.36,.04,.177),(4.7,11.72,1.88,.161),(5.05,12.26,3.56,.157),(5.15,13.16,4.64,.009)],
    [(5.04,11.54,.47,.112),(5.76,11.6,1.14,.07),(6.09,11.97,1.53,.008)],
    [(.68,10.61,-3.55,.186),(1.22,10.75,-4.52,.129),(1.62,11.21,-5.24,.107),(1.67,11.94,-5.01,.007)],
    [(4.76,10.02,1.51,.129),(4.19,9.76,2.38,.1),(3.54,9.86,3.31,.005)],
    [(6.47,10.87,5.08,.116),(6.94,11.28,5.42,.071),(7.12,11.88,5.48,.006)],
    [(4.13,14.26,1.78,.115),(4.55,14.35,1.61,.068),(4.91,14.78,1.44,.005)],
    [(5.36,12.19,.8,.102),(5.64,12.58,.54,.068),(5.68,13.05,.41,.004)],
    [(3.61,10.42,-.15,.113),(3.3,10.13,.82,.071),(3.03,10.26,1.56,.006)],
    [(5.01,12.26,3.49,.13),(4.89,12.73,3.65,.09),(4.61,13.4,3.7,.004)]
]


def antlers():
    # Yassı altıgenin iki uzun kenarı boyunca açık renkli pahlar.
    profile = [(1,0,1.68),(.86,.34,1.64),(.15,1,.69),(-.64,.64,.53),
               (-1,0,.86),(-.76,-.46,.62),(-.14,-1,.81),(.78,-.5,1.07)]
    for i,path in enumerate(CROWN):
        knots = V(path)
        rows = V([curve(knots,t) for t in np.linspace(0,1,len(path)*4)])
        distance = np.r_[0,np.cumsum(np.linalg.norm(np.diff(rows[:,:3],axis=0),axis=1))]
        tangents = np.gradient(rows[:,:3],axis=0)
        u = X if abs(unit(tangents[0])[1])>.72 else Y
        prev = [[],[]]
        start = 68+(i*107)%415
        for j,row in enumerate(rows):
            t = distance[j]/distance[-1]
            f = unit(tangents[j])
            v = unit(np.cross(f,u))
            u = np.cross(v,f)
            w = row[3]*(1.04+.48*t)
            h = row[3]*(.91-.41*t)
            for side,(s,_) in enumerate(SIDES):
                ring = []
                for c,d,light in profile:
                    m = V([s,1,1])
                    p = row[:3]+u*w*c+v*h*d
                    n = unit(u*c*h+v*d*w)+f*(.05+.36*t**4)
                    tex = part(start+distance[j]*48+12*c,509+26*c+6*d)
                    vein = 1+.18*sin(8*distance[j]+4*c+2*d)
                    tone = V([.87,1.06,1.23])*light*vein*(.74+.57*t)
                    ring.append(vertex(p*m,n*m,tex,'bas',tone,ICE))
                if prev[side]:
                    stitch(prev[side],ring) if s>0 else stitch(ring,prev[side])
                prev[side] = ring


def plate(base,tip,out,width,bone):
    p,q,n = V(base),V(tip),unit(V(out))
    f = unit(q-p)
    u = unit(np.cross(f,n))
    n = np.cross(u,f)
    prev = []
    x,y = rand(655,832),rand(55,186)
    for t,r in [(0,.025),(.23,.66),(.45,1),(.74,.49),(1,.005)]:
        row = []
        for a in np.linspace(0,tau,9):
            c,d = cos(a),sin(a)
            h = width*r
            pos = p+(q-p)*t + u*h*c + n*(h*.42*d+width*.37*sin(pi*t))
            normal = unit(n*d+u*c*.67)+(t-.5)*f
            edge = abs(c)**5
            tone = V([.89,.98,1.19])*(.32+.57*t+1.23*edge)
            tex = part(x+78*c*r-62*t,y+182*t)
            row.append(vertex(pos,normal,tex,bone,tone,(.14*edge,0,0,.19)))
        if prev:
            stitch(prev[::-1],row[::-1],False)
        prev = row


def shield(s,hip):
    # Plaka kenarına doğru daralan pah. Kulak adası 704. satırda başlar.
    alpha = np.asarray(PART)[556:714,670:970,3]
    prev = []
    for x in range(4,298,4):
        t = x/300
        edges = np.flatnonzero(alpha[:146 if x<123 else 158,x]>140)
        if len(edges)<2:
            continue
        groups = np.split(edges,np.where(np.diff(edges)>2)[0]+1)
        band = max(groups,key=len)
        a,b = band[0],band[-1]
        ring = []
        for k,depth,tilt,light in [(0,0,-1,1.67),(.04,.055,-.6,1.43),(.31,.13,-.32,1.06),
                (.54,.24,.02,.79),(.76,.135,.47,.71),(.97,.046,.77,1.15),(1,0,1,1.52),
                (.96,-.09,1,.49),(.51,-.18,0,.54),(.04,-.09,-1,.62)]:
            y = a+(b-a)*k
            f = y/155
            if hip:
                p = V([s*(1.44+.49*sin(pi*t)+depth),7.81-.55*t-1.52*f,2.24+2.43*t])
                n = V([s,-tilt,.35])
            else:
                p = V([s*(1.62+.73*sin(pi*t)+depth),7.14+2.01*t-2.21*f,-2.72+3.29*t])
                n = V([s,-tilt,-.42+tilt*.8])
            if depth<0:
                n[0] *= -1
            tex = part(670+x,556+np.clip(y,a+3,b-3))
            fx = (.18 if light>1.4 else 0,0,0,.085)
            ring.append(vertex(p,n,tex,'govde' if hip else 'gogus',V([.88,1.,1.22])*light,fx))
        if prev:
            stitch(prev,ring) if s<0 else stitch(ring,prev)
        prev = ring


def armour(legs):
    for s,_ in SIDES:
        m = V([s,1,1])
        shield(s,False)
        shield(s,True)
        # İki sıra uzun omuz bıçağı, arkaya doğru kısalan alt örtüler.
        for base,tip,width in [
            ((1.39,6.21,-2.43),(2.47,9.21,-.51),.61),
            ((1.57,6.32,-2.11),(2.73,8.87,.14),.58),
            ((1.64,6.53,-1.58),(2.49,8.64,.88),.54),
            ((1.32,6.39,-1.17),(2.07,8.34,1.23),.44),
            ((1.49,5.85,-2.74),(2.71,8.21,-.93),.53),
            ((1.68,5.94,-2.45),(2.94,7.96,.02),.55),
            ((1.82,5.98,-1.96),(2.83,7.48,.53),.47),
            ((1.78,5.89,-1.69),(2.42,7.15,1.07),.41),
            ((1.65,5.51,-2.54),(2.48,6.83,-.92),.41),
            ((1.68,5.42,-2.19),(2.51,6.49,-.25),.37)]:
            plate(base*m,tip*m,[s,.33,-.28],width,'gogus')
        for k in range(5):
            plate(V([1.21,7.63-.13*k,2.18+.31*k])*m,V([2.32,6.87-.49*k,3.49+.37*k])*m,
                  [s,.45,.15],.48-.026*k,'govde')
    for leg,foot,s,path in legs:
        # Eklemde iki rijit sıra üst üste biner.
        for ring,(lo,hi,flare,width) in enumerate([(.29,1.68,.048,.235),(.98,2.48,.18,.245),
                                                   (1.81,3.49,.41,.305)]):
            bone = foot if ring<2 else foot.replace('_el','_alt')
            for j in range(6):
                a = tau*(j+.5*(ring%2))/6
                p,n = leg.sample(leg.length-lo,a)
                q,m = leg.sample(leg.length-hi+(.26 if j%2 else 0),a)
                plate(p-n*.055,q+m*flare,unit(n+m),width,bone)


if __name__=='__main__':
    coat = coats()
    legs = coat[-1]
    hooves(legs)
    skull()
    finish('govde')
    groom(*coat)
    cheeks()
    finish('tuy')
    antlers()
    armour(legs)
    finish('buz')
    save()
