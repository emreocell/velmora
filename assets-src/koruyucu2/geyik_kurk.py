"""Yüzeyin uzunluğu ve kesit açısı boyunca taranmış kürk."""
import numpy as np
from math import sin, cos, pi, tau
from ag import V, X, Y, Z, unit, curve, part, vertex, stitch, chain, rand, rng
from geyik_ag import LONG, MED, SHORT, TIP

PEARL = V([.77,1.01,1.17])
FLOW = [SHORT[i] for i in (2,4,5,7,9)]
CREST = [TIP[i] for i in (0,3,7,9,12)]
CHEST = [(0,6.35,-3.52,.05,.08),(0,6.32,-2.83,1.01,1.33),(0,6.15,-1.85,1.46,1.75),
         (0,6.10,-.8,1.42,1.57),(0,6.24,.8,1.14,1.18),(0,6.24,2.3,1.19,1.32),
         (0,6.15,3.45,1.32,1.52),(0,6.22,4.44,1.03,1.18),(0,6.3,4.99,.01,.01)]
NECK = [(0,9.96,-3.55,.41,.46),(0,9.35,-3.42,.65,.72),(0,8.58,-3.17,.83,1.01),
        (0,7.56,-2.84,1.17,1.27),(0,6.51,-2.51,1.34,1.36),(0,5.7,-2.27,1.17,1.16),
        (0,4.85,-2.12,.63,.77),(0,4.47,-2,.01,.01)]
TAIL = [(0,6.65,4.15,.39,.39),(0,6.93,5.13,.62,.58),(0,6.59,6.4,.7,.69),
        (0,5.82,7.75,.68,.72),(0,4.72,8.89,.54,.53),(0,3.45,9.69,.44,.54),
        (0,2.27,9.7,.29,.33),(0,1.6,9.09,.13,.16),(0,1.45,8.42,.01,.01)]
FORE = [(1,6.93,-1.73,.54,.77),(1.04,6.15,-1.77,.85,1.04),(1.17,5.15,-1.68,.72,.92),
        (1.25,4.2,-1.55,.49,.58),(1.24,3.34,-1.81,.36,.41),(1.22,2.45,-1.95,.375,.42),
        (1.22,1.57,-1.9,.26,.29),(1.22,.83,-1.85,.32,.34),(1.22,.47,-1.97,.32,.38)]
HIND = [(.83,7.04,3.48,.55,.72),(.91,6.2,3.45,.94,1.32),(1.13,5.45,3.18,.85,1.24),
        (1.30,4.3,2.79,.59,.93),(1.26,3.39,3.47,.4,.49),(1.22,2.6,4.22,.37,.42),
        (1.22,1.55,3.91,.26,.29),(1.22,.84,3.75,.32,.34),(1.22,.47,3.63,.33,.38)]


class Coat:
    def __init__(self,path,weight,steps,sides,tone):
        self.weight,self.tone = weight,tone
        knots = V(path,float)
        rows = V([curve(knots,t) for t in np.linspace(0,1,steps)])
        self.distance = np.r_[0,np.cumsum(np.linalg.norm(np.diff(rows[:,:3],axis=0),axis=1))]
        self.length = self.distance[-1]
        slope = np.gradient(rows,self.distance,axis=0)
        side = np.cross(slope[:,:3],X)
        side /= np.linalg.norm(side,axis=1)[:,None]
        self.samples = np.column_stack((rows,slope,side))
        previous = []
        for d in self.distance:
            ring = []
            for a in np.linspace(0,tau,sides+1):
                p,n = self.sample(d,a)
                uv = part(274+204*cos(a),45+395*d/self.length)
                ring.append(vertex(p,n,uv,weight(p),PEARL*tone*(.67+.19*n[1])))
            if previous:
                stitch(previous,ring,False)
            previous = ring
        # Son kesiti kapat.
        for d,a in [(0,pi),(self.length,0)]:
            ring = []
            for angle in np.linspace(a,a+tau,sides,endpoint=False):
                p,n = self.sample(d,angle)
                ring.append(vertex(p,n,part(220,220),weight(p),.55))
            center = self.frame(d)[:3]
            stitch(ring,[vertex(center, self.frame(d)[5:8]*(-1 if d==0 else 1),part(220,220),weight(center),.6)])

    def frame(self,d):
        i = np.clip(np.searchsorted(self.distance,d),1,len(self.distance)-1)
        t = (d-self.distance[i-1])/(self.distance[i]-self.distance[i-1])
        return self.samples[i-1]*(1-t)+self.samples[i]*t

    def sample(self,d,a):
        row = self.frame(min(d,self.length))
        axis,side = row[5:8],row[10:]
        w,h = row[3:5]
        c,s = cos(a),sin(a)
        p = row[:3]+w*c*X+h*s*side
        n = unit(h*c*X+w*s*side) - axis*(row[8]*c*c+row[9]*s*s)
        return p,unit(n)

    def comb(self,start,end,rows,count,width,length,tiles,lift,flow=0):
        for i,d in enumerate(np.linspace(start,end,rows)):
            for j in range(count):
                a = tau*(j+.5*(i%2)+rand(-.11,.11))/count
                at = d+rand(-.13,.13)
                size = length*rand(.92,1.08)
                lean = rand(-.06,.06) + flow*cos(a)
                steps = 5
                def strand(t):
                    u = at + size*t
                    q,m = self.sample(min(u,self.length-.22),a+lean*t)
                    if u>self.length-.22:
                        q += self.frame(self.length)[5:8]*(u-self.length+.22)
                    return q,m
                lock(strand,width*rand(.84,1.17),tiles,self.weight,lift*rand(.9,1.1),
                     self.tone,steps)


def lock(strand,width,tiles,weight,lift,tone,steps=4):
    x,y,r,b,trace = tiles[rng.integers(len(tiles))]
    flip = 1 if strand(0)[0][0]>0 else -1
    shade = tone*rand(.91,1.07)
    drift = rand(-.035,.035)
    previous = []
    sections = [strand(t) for t in np.linspace(0,1,steps+1)]
    for i,(p,n) in enumerate(sections):
        t = i/steps
        f = unit(sections[min(steps,i+1)][0]-sections[max(0,i-1)][0])
        u = unit(np.cross(f,n))
        shift = np.interp(12*t,range(13),trace)*flip*width
        mid = p-u*shift*.67+n*(lift*(sin(t*2.15)+.41*t)-.062)+u*drift*sin(t*pi)
        row = []
        for k in [-1,0,1]:
            pos = mid+width*(u*k*.5-n*.09*k*k)
            tex = (x+(r-x)*(.5+.5*flip*k),b+(y-b)*t)
            tint = shade*(.49+.71*t**1.35+.08*n[1]-.055*k*k)
            row.append(vertex(pos,n+u*.16*k,tex,weight(p),PEARL*tint,(0,.22*t*t*lift,0,0)))
        if previous:
            stitch(previous,row,False)
        previous = row


def coats():
    body = Coat(CHEST,lambda p:chain(['gogus','govde'],[(-1.37,.79)],p[2]),31,24,.94)
    neck = Coat(NECK,lambda p:chain(['gogus','boyun1','boyun2','bas'],
                [(6,7.33),(7.46,8.75),(8.94,9.81)],p[1]),28,22,1.08)
    tail = Coat(TAIL,lambda p:chain(['govde','kuyruk1','kuyruk2','kuyruk3'],
                [(4.03,5.05),(5.5,7.1),(7.19,8.4)],p[2]),31,14,1.)
    legs = []
    for s,side in [(-1,'_n'),(1,'_p')]:
        for path,name in [(FORE,'on'),(HIND,'arka')]:
            bones = [name+k+side for k in ['_el','_alt','_ust']]+['gogus' if path is FORE else 'govde']
            def weight(p,names=bones):
                return chain(names,[(1.98,2.97),(3.55,4.89),(5.12,6.59)],p[1])
            leg = Coat(V(path)*[s,1,1,1,1],weight,25,14,.95)
            legs.append((leg,bones[0],s,path))
    return body,neck,tail,legs


def sweep(path,n,width,palette,coat,lift,tone):
    knots = V(path)
    lock(lambda t:(curve(knots,t),unit(n)),width,palette,coat.weight,lift,tone,9)


def ruff(neck,s):
    mirror = V([s,1,1])
    # Çenenin altında üç kat V biçiminde birleşen çiftler.
    for layer in range(3):
        y = 9.57-1.08*layer
        for j in range(3):
            h = j/2
            line = [(.21+.38*h,y,-3.68+.28*h),
                    (.68+.58*h,y-.91,-4.29+.54*h),
                    (.61+.91*h,y-1.78+.16*h,-4.52+.72*h+.1*layer),
                    (.24+1.18*h,y-2.66+.54*h,-4.43+.65*h+.12*layer),
                    (.015+1.44*h,y-3.36+1.21*h,-3.93+.45*h+.18*layer)]
            sweep(V(line)*mirror,V([.1+.85*h,.06,-1])*mirror,1.57,CREST,neck,.36-.12*h+.14*(2-layer),1.19)
    for layer in range(3):
        y = 9.99-.97*layer
        for j in range(4):
            h = j/3
            line = [(.36,y,-3.76+.68*h),(.94,y-.61,-3.61+1.05*h),
                    (1.39,y-1.36+.51*h,-3.34+1.52*h),(1.62,y-2.13+1.02*h,-3.24+1.91*h),
                    (1.62+.64*h,y-3.13+2.13*h,-3.91+3.37*h)]
            sweep(V(line)*mirror,V([1,.17,-.44+1.1*h])*mirror,1.82,FLOW,neck,.36+.07*(2-layer),1.03)


def train(tail):
    tail.comb(.19,tail.length-4.3,5,10,1.84,4.14,MED,.21)
    # İlk iki katın ucu kendi yayının üstünde kalkar, son kat öne kıvrılır.
    for s in [-1,1]:
        for j in range(6):
            h = j/5
            lines = [
                [(.25,7.06,3.72),(.9,7.48-.58*h,5.52),(.94,6.96-h,6.78),
                 (.84,6.78-1.69*h,7.89),(.51,7.02-2.17*h,8.91-h)],
                [(.38,6.98,5.34),(.88,6.82-.54*h,7.44),(1.11,5.99-1.11*h,9.02-.71*h),
                 (.93,5.06-1.46*h,10.27-1.37*h),(.59,4.51-h,11.31-3.37*h)],
                [(.37,5.59,7.52),(.96,4.66-.29*h,9.96-1.63*h),(1.12,3.19+.12*h,10.63-2.36*h),
                 (.87,1.49+1.53*h,10.24-2.46*h),(.46,.85+1.97*h,9.16-1.58*h),
                 (.23,1.01+2.11*h,7.81-1.16*h)]]
            for layer,line in enumerate(lines):
                path = V(line)
                path[:,0] += .28*sin(pi*h)
                path[-1,1] += .22*cos(8*j+layer)
                path[-1,2] += .34*sin(7*j+layer)
                n = V([s,.46-h,.32 if layer==2 else .08])
                sweep(path*[s,1,1],n,2.24 if layer<2 else 1.92,FLOW if layer<2 else MED,
                      tail,.43-.1*layer,1.12-.19*h)


def edges(neck,tail,s):
    # Ense kökünden sırta ve yanlara yatan uzun dış örtü.
    m = V([s,1,1])
    for j in range(5):
        h = j/4
        path = [(0,10.47-.85*h,-3.51),(.38,10.13-1.19*h,-2.92),
                (.87,9.47-1.18*h,-2.52),(1.23+.4*h,9.11-1.13*h,-1.78),
                (1.89+.46*h,9.28-1.32*h,-1.31)]
        sweep(V(path)*m,V([.55,.41,.92])*m,1.37,FLOW,neck,.26,1.08)
        path = [(.34,6.66,5.86-h),(.9,6.66-.55*h,7.55-h),
                (1.22,5.68-.43*h,8.88-h),(1.28,4.16-.38*h,9.75-1.93*h),
                (1.12,2.65+.77*h,10.25-2.62*h),(.78,1.75+1.42*h,9.83-3.29*h)]
        sweep(V(path)*m,V([s,.18,.22]),1.73,LONG,tail,.41,1.18-.21*h)
    for j in range(3):
        h = j/2
        path = [(.34,5.52,8.02),(.71,4.28,9.94-h),(.93,2.52+.73*h,10.62-1.49*h),
                (.84,1.15+1.42*h,10.11-1.91*h),(.48,.73+1.58*h,8.92-1.7*h),
                (.31,1.08+1.62*h,7.54-1.29*h)]
        sweep(V(path)*m,V([s,-.1,.12]),1.48,FLOW,tail,.31,1.17)


def groom(body,neck,tail,legs):
    body.comb(.68,body.length-3.66,7,14,1.89,3.62,FLOW,.18,-.78)
    neck.comb(.18,2.64,5,13,1.87,3.32,FLOW,.24,.24)
    for s in [-1,1]:
        ruff(neck,s)
        for j in range(6):
            h = j/5
            z = -1.28+3.71*h
            line = [(.26,7.42,z),(.78,7.83,z+.93),(1.01,7.67,z+2.09),
                    (1.23,7.52,z+2.96),(1.12,7.68+.21*sin(j),z+3.75)]
            sweep(V(line)*[s,1,1],V([s,1,0]),1.76,FLOW,body,.26,1.11)
            line = [(1.05,7.37,-1.45+2.14*h),(1.51,7.17-.25*h,-.42+2.01*h),
                    (1.75,6.83-.58*h,.42+1.85*h),(1.71,6.12-.78*h,.66+1.92*h),
                    (1.57,5.4-.78*h,.49+2.42*h)]
            sweep(V(line)*[s,1,1],V([s,.15,-.14]),1.55,FLOW,body,.25,.94)
    train(tail)
    for leg,foot,s,path in legs:
        leg.comb(.32,2.22,5,10,1.12,2.21,FLOW,.13,.26)
        for j in range(5):
            h = j/4
            z = (-2.64 if path is FORE else 2.14)+h*1.55
            line = [(1.32,6.36,z),(1.89,5.75,z+.17),(1.99,5.03,z+.29),
                    (1.78,4.38,z+.36),(1.49,3.65+.84*h,z+.17+.29*h)]
            sweep(V(line)*[s,1,1],V([s,.03,h-.5]),1.27,FLOW,leg,.21,1.04)
        leg.comb(leg.length-.74,leg.length-.44,2,10,.49,.73,TIP,.135)

    for s in [-1,1]:
        edges(neck,tail,s)
        m = V([s,1,1])
        for j in range(4):
            h = j/3
            path = [(.15,10.58,-3.71),(.22+.51*h,10.32,-3.17),
                    (.33+.69*h,9.91,-2.71),(.25+1.05*h,9.24,-2.06)]
            sweep(V(path)*m,V([h,.56,.88])*m,1.21,FLOW,neck,.23,1.09)
            path = [(.26,9.28,-3.81),(.54+.48*h,8.33,-4.22+.36*h),
                    (.58+.73*h,7.02,-4.35+.54*h),(.37+1.18*h,5.77,-4.18+.55*h),
                    (.12+1.54*h,4.81+.64*h,-3.81+.39*h)]
            sweep(V(path)*m,V([h,.06,-1])*m,1.96,FLOW,neck,.27,1.02)
