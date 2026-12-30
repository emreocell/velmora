"""Bağ uzayında kesit, bindirmeli taş ve kırık boyunca ışık maskesi."""
from math import pi, sin, cos, tau
import numpy as np
from paket import ag, near, WHITE
from ag import V, X, Y, Z, unit, curve, vertex, stitch, rand, indices, chain

SIDES = ((-1, '_n'), (1, '_p'))
COLD = V([.58,.8,.98])
WARM = V([1.12,1.1,.99])
GOLD = V([1.9,.65,.13])
DARK = V([.029,.016,.037])


def stone(p,t,c,d):
    return 380+209*c+60*d, 250+198*t-46*c


def scales(p,t,c,d):
    return 1000+215*c, 125+515*t


def rod(path,bone,tone=1.,sides=9,steps=None,axis=X,uv=stone,fire=0,detail=False):
    start = len(indices)
    ag.tube(path,bone,uv,sides,axis,tone,(fire,0,0,0),steps)
    first = len(ag.points)-(steps or len(path))*sides
    for i in (first,len(ag.points)-sides):
        ring = list(range(i,i+sides))
        if i==first:
            ring.reverse()
        indices.extend((ring[0],ring[k],ring[k+1]) for k in range(1,sides-1))
    if detail:
        near(start)


# Kesit profili, kırık pahın dışı ve içi. Orta sırtı zemine göre kabarık.
FACET = [(-1,0),(-.86,-.25),(0,-.33),(.87,-.24),(1,0),(.84,.24),(0,.56),(-.8,.26)]
VEIN = [(-1,0),(-.86,-.25),(0,-.33),(.87,-.24),(1,0),(.84,.24),
        (.23,.51),(.055,.535),(0,.50),(-.06,.535),(-.22,.51),(-.8,.26)]


def plate(base,tip,out,w,bone,tone=1.,lift=.24,hot=False,far=False):
    p,q = V(base),V(tip)
    f = unit(q-p)
    u = unit(np.cross(out,f))
    n = np.cross(f,u)
    start = len(indices)
    profile = VEIN if hot else FACET
    tile = 0 if rand()<.55 else 1
    x = [254,670][tile]
    skew = rand(-.19,.19)
    tint = rand(.86,1.07)*tone
    prev = []
    for j,(t,r,dx) in enumerate([(0,.14,45),(.28,.88,107),(.53,1,144),(.77,.52,75),(1,.018,3)]):
        row = []
        kink = [0,-.06,.09,-.12,0][j]*rand(.65,1.2)
        for c,d in profile:
            high = d>0
            y = d if not hot or d<.48 else d + .035
            edge = abs(c)>.78
            cut = (skew*c+rand(-.07,.07)) if edge else 0
            shift = kink*(1-abs(c)) if high else 0
            a = t+cut*r*.56
            pos = p+(q-p)*a + w*(u*((c+shift)*r+skew*sin(pi*t)) + n*(y*r+lift*sin(pi*t)))
            normal = u*c*(1.25 if edge else .52)+n*(1 if high else -1 if d<0 else .06)
            normal += f*(t-.42)*.79
            relief = 1.48 if edge and high else 1.23 if high else .32
            light = [.23,.54,.85,1.04,1.18][j]*relief
            color = tint*light*(COLD*(1-t)+WARM*t)
            tex = (x+dx*c,1885-a*415)
            glow = 0
            if hot and high and abs(c)<.22:
                glow = (1 if abs(c)<.01 else .62 if abs(c)<.1 else .1)*[.19,.97,1,.95,.14][j]
                if glow>.25:
                    color = GOLD*glow
            row.append(vertex(pos,normal,tex,bone,color,(glow,0,0,0)))
        if prev:
            stitch(prev,row)
        else:
            indices.extend((row[0],row[k+1],row[k]) for k in range(1,len(row)-1))
        prev = row
    indices.extend((row[0],row[k],row[k+1]) for k in range(1,len(row)-1))
    if not far:
        near(start)
    if hot:
        # Derzin iki yanına sivrilerek sönen ince kollar.
        for j,side in [(2,1),(1,-1)]:
            first = row[0]-(4-j)*len(profile)
            center,outer = first+8,first+(5 if side>0 else 11)
            a,b = ag.points[center],ag.points[outer]
            middle = a*.71+b*.29+n*w*.047
            end = ag.points[outer+side*len(profile)]*.64+b*.36+n*w*.019
            rod([(*(a+n*w*.026),w*.055),(*middle,w*.028),(*end,w*.002)],
                bone,GOLD,4,axis=n,uv=WHITE,fire=.94,detail=True)


class Hide:
    """Tüpün boyunca dönen çerçeve. Açı sıfırda üst sıranın omurgası."""
    def __init__(self,path,names,cuts,steps,sides,axis=X,tone=.54,tex=scales):
        self.knots = V(path,float)
        self.names,self.cuts = names,cuts
        self.axis = axis
        self.end = len(path)-1
        rows = np.linspace(0,self.end,steps)
        rod([self.row(t) for t in rows],self.weights(np.repeat(rows,sides)),tone,sides,axis=axis,uv=tex)

    def row(self,t):
        return curve(self.knots,np.clip(t/self.end,0,1))

    def weights(self,rows):
        binds = iter(chain(self.names,self.cuts,t) for t in rows)
        return lambda p: next(binds)

    def bone(self,t):
        joint = chain(self.names,self.cuts,t)
        return joint[+(joint[2]>127)] if isinstance(joint,tuple) else joint

    def at(self,t,a):
        row = self.row(t)
        f = unit((self.row(t+.01)-self.row(t-.01))[:3])
        side = unit(np.cross(f,self.axis))
        u = np.cross(side,f)
        n = side*cos(a)+u*sin(a)
        p = row[:3]+side*(row[4]*cos(a))+u*(row[3]*sin(a))
        return p,n

    def tile(self,t,e,a,w,h,tone=1.,turn=0,hot=False,far=False):
        p,n = self.at(t,a)
        q,m = self.at(e,a+turn)
        plate(p-n*w*.25,q+m*h,n+m,w,self.bone(t*.7+e*.3),tone,hot=hot,far=far)
