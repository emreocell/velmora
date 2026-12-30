"""Yırtık ipek şeritler, işlemeli kemer ve döküm çanlar."""
import numpy as np
from ag import X, Y, V, part, parts, unit, tube, vertex, stitch, chain, curve, rand

HEAD = [
    [(0.3,12.1,-1.5),(1.12,12.37,.28),(2,11.96,1.9),(2.94,11.93,3.44),(3.87,12.21,5.9),(5.62,11.74,7.36)],
    [(.34,11.89,-1.3),(1.27,11.79,.3),(2.03,11.14,1.63),(2.94,10.8,3.26),(3.76,11.26,4.69),(4.21,10.94,6.65),(4.69,10.1,8.25)],
    [(.25,11.96,-.98),(.78,11.4,-.06),(.72,10.56,.96),(1.03,10.16,1.54),(2.06,10.03,2.66),(2.46,9.42,3.06)]
]
TRAIN = [
    [(1.04,7.69,-2.65),(1.77,7.36,-2.36),(2.55,6.87,-1.58),(3.42,5.87,-1.57),(4.32,5.39,-1.12),
     (4.84,4.47,.87),(5.72,4.26,4.31),(6.81,4.72,5.99),(7.49,5.42,8.77),(8.67,4.52,10.49),(9.01,3.58,12.35),(8.58,2.68,13.44)],
    [(1.02,7.72,-2.67),(1.77,6.89,-2.56),(1.62,5.77,-2),(2.13,4.13,-.66),(3.26,3.63,1.55),
     (4.83,3.82,3.51),(5.74,3.15,5.62),(6.83,2.88,7.08),(7.69,2.36,8.96),(7.46,1.59,9.95)],
]


def ribbon(path, width, s, head, number):
    knots = V(path)*[s,1,1]
    steps = len(path)*6
    band = (2,0,1)[number] if head else (2,0)[number]
    ranges = [(15,115),(122,218),(235,333)]
    y0,y1 = ranges[band]
    alpha = np.asarray(parts)[y0:y1,:,3]
    across = [-1,-.84,-.51,-.14,.23,.58,.87,1]
    previous = []
    for i in range(steps+1):
        t = i/steps
        f = unit(curve(knots,min(t+.002,1))-curve(knots,max(t-.002,0)))
        a = (11*t+number*2.4)
        right = unit(np.cross(f, V([.91*s,.3,-1])))
        up = unit(np.cross(f,right))
        twist = np.sin(a)*1.02
        u = np.cos(twist)*right+np.sin(twist)*up
        n = np.cross(u,f)
        w = width*(.91-.26*np.cos(1.63*a))*min(1, .49+(1-t)*6)
        row=[]
        x = round(29+972*t) if number==0 else round(1001-972*t)
        edges = np.flatnonzero(alpha[:,x]>105)
        lo,hi = y0+edges[0],y0+edges[-1]
        for b in across:
            p = curve(knots,t) + u*w*b + n*w*(.24-.31*b*b)
            uv = part(x,lo+(hi-lo)*(.5+.55*b))
            bone = chain(['bas','serit1','serit2'],[(-.64,1.27),(3.1,5.26)],p[2]) if head else chain(
                ['gogus','kuyruk1','kuyruk2'],[(-1.54,1.31),(3.71,6.25)],p[2])
            row.append(vertex(p,n+u*b*.42,uv,bone,.84-.14*b*b,1))
        if previous:
            stitch(previous,row,False)
        previous=row


def bell(x,y,z,r):
    # Ters ağız içi, dudak, çift kabartma halka, kubbe, dil.
    profile = [(-.24,.06),(-.42,.71),(-.79,.9),(-.86,1),(-.68,1.05),(-.55,.94),(-.5,.86),
               (-.43,.89),(-.32,.82),(.26,.68),(.55,.49),(.69,.22),(.81,.19),(.83,.035)]
    levels = [522,530,553,539,521,505,501,492,479,434,418,409,402,398]
    def bronze(p,t,c,d):
        k=round(t*(len(profile)-1))
        return part(584+profile[k][1]*81*c,levels[k]+4*d)
    tube([(x,y+h*r,z,w*r) for h,w in profile],'gogus',bronze,24,X,
         tint=lambda t,c,d: .37 if t<.2 else .99)
    tube([(x,y+h*r,z,w*r) for h,w in [(-1.23,.02),(-1.15,.17),(-.99,.21),(-.83,.105),(-.29,.069)]],
         'gogus',lambda p,t,c,d: part(584+14*c,566-26*t),10)
    tube([(x+.245*r*np.cos(a),y+r*(.97+.23*np.sin(a)),z,r*.065)
          for a in np.linspace(0,2*np.pi,15)],'gogus',part(585,392),6,axis=V([0,0,1]))


def bow(back=False):
    previous=[]
    for j in range(10):
        t=j/9
        row=[]
        for i in range(17):
            a=i/8-1
            p=V([1.53*a,8.13-2.18*t,-3.06+.51*a*a-.07*np.cos(a*8)+.22*t])
            if back:
                p=V([1.46*a,8.62-1.22*t,.42+2.91*t-.34*a*a])
            normal = [a,.78,.61] if back else [a,.2,-1]
            row.append(vertex(p,normal,part(236+215*a,351+346*t),'gogus'))
        if previous:
            stitch(previous,row,False)
        previous=row


def ornaments():
    # Kumaş katları, altın biye ve omuz düğümleri.
    bow()
    bow(True)
    # İşlemeli sırt şeridi, kuyruk boyunca üstte kalır.
    previous=[]
    strip_alpha = np.asarray(parts)[123:217,:,3]
    for j in range(27):
        t=j/26
        row=[]
        x=round(151+690*t)
        edges=np.flatnonzero(strip_alpha[:,x]>105)
        for b in [-1,-.5,0,.5,1]:
            w=.46*(1-.91*max(0,(t-.85)/.15))
            z=.8+12.87*t
            y=8.39-7.42*t+.38*np.sin(t*np.pi)-.12*b*b
            uv=part(x,123+edges[0]+(edges[-1]-edges[0])*(.5+.51*b))
            bone=chain(['gogus','kuyruk1','kuyruk2'],[(-1.54,1.31),(3.71,6.25)],z)
            row.append(vertex(V([w*b,y,z]),[b*.24,1,.57],uv,bone,.95,1))
        if previous:
            stitch(previous,row,False)
        previous=row
    for h,w,y in [(-.21,.084,172),(0,.211,72),(.187,.065,168)]:
        path=[]
        for a in np.linspace(0,2*np.pi,49):
            path.append((1.25*np.sin(a),7.96+h-.43*np.cos(a)+.09*np.sin(4*a),
                         -1.41-1.48*np.cos(a),w,w*.79))
        tube(path,'gogus',lambda p,t,c,d: part(323+32*np.sin(6*np.pi*t),y+15*c),10,Y,tint=.73)
    tube([(0,8.28,-.17,.29),(0,8.38,.19,.34),(0,8.32,.44,.05)],'gogus',
         part(231,428),12,X)
    for s in [-1,1]:
        ribbon([(0,8.42,.13),(.63,8.49,.87),(1.18,7.88,1.82),(1.35,7.35,2.92),
                (1.49,6.49,3.95),(1.71,5.94,5.31),(2.04,4.71,7.01)],.277,s,False,1)
        for i,path in enumerate(HEAD):
            ribbon(path,[.15,.149,.138][i],s,True,i)
        for i,path in enumerate(TRAIN):
            ribbon(path,[.356,.235][i],s,False,i)
        tube([(s*1.04,7.8,-2.42,.16),(s*1.13,7.75,-2.65,.29),(s*1.2,7.74,-2.91,.071)],
             'gogus',lambda p,t,c,d: part(227+17*c,432+18*d),11)
        tube([(s*(1.12+.214*np.cos(a)),7.72+.245*np.sin(a),-2.76+.063*np.sin(2*a),.061)
              for a in np.linspace(0,2*np.pi,18)],'gogus',part(581,390),6,axis=V([0,0,1]))
        for x,y,z,r in [(1.07,6.77,-2.98,.42),(1.73,6.03,-2.35,.28)]:
            tube([(s*1.11,7.76,-2.71,.056),(s*x, y+.71*r,z,.046)],'gogus',part(590,391),6,tint=.42)
            bell(s*x,y,z,r)
