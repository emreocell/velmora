"""Kesit çerçevesi dal boyunca taşınır. Uzak ağ aynı köşelerden örülür."""
from math import sin, cos, tau
import numpy as np
from atlas import V, ag, LEAVES, VINE, MOSS
from glb import Mesh

unit, X, Y, Z = ag.unit, ag.X, ag.Y, ag.Z
rng = np.random.default_rng(370)
R = rng.uniform
body, thin = Mesh(), Mesh()
SIDES = [(-1,'_n'),(1,'_p')]

def trunk(p):
    return ag.chain(['govde','bel','gogus','boyun','bas'],[(3.7,6),(6.25,8.45),(9.35,10.7),(10.7,11.65)],p[1])

def uv(tile,u,v):
    x,y,r,b = tile
    return x+(r-x)*u,y+(b-y)*v

def grid(rows,far=0,mesh=body,reverse=False):
    def join(tri,step,skip):
        def spans(n,k):
            a = [*range(0,n-1,k),n-1]
            return zip(a,a[1:])
        for j,k in spans(len(rows),step):
            a,b = rows[j],rows[k]
            for u,v in spans(len(a),skip):
                if reverse:
                    u,v = v,u
                tri.extend(((a[u],a[v],b[u]),(a[v],b[v],b[u])))
    join(mesh.tri,1,1)
    if far:
        join(mesh.far,*far)

def twig(path,bone=trunk,n=7,steps=None,tint=1,far=(2,2),axis=X,tile=None,glow=0,flute=.1):
    knots = V(path,float)
    rows = knots if not steps else V([ag.curve(knots,t) for t in np.linspace(0,1,steps)])
    phase = R(0,tau)
    if tile is None:
        x,y = rng.integers(8)*128,R(12,1440)
        tile = (x+3,y,x+124,y+497)
    rings = []
    for j,row in enumerate(rows):
        p,w,h = row[:3],max(.004,row[3]),max(.004,row[-1])
        d = rows[min(j+1,len(rows)-1)]-rows[max(j-1,0)]
        f = unit(d[:3])
        if abs(f@axis)>.995:
            axis = Z if abs(f[2])<.9 else Y
        v = unit(np.cross(f,axis))
        axis = np.cross(v,f)
        t = j/(len(rows)-1)
        bind = bone(p) if callable(bone) else bone
        ring = []
        for i in range(n):
            a = tau*i/n
            c,s = cos(a),sin(a)
            ridge = sin(3*a+phase+5*t)+.55*cos(5*a+phase-3*t)
            pos = p+(axis*(w*c)+v*(h*s))*(1+flute*ridge)
            slope = (d[3]*c*c+d[-1]*s*s)/np.linalg.norm(d[:3])
            norm = unit(unit(axis*h*c+v*w*s)-f*slope)
            color = V(tint)*(1+flute*ridge*1.35)*V([1,.96+.07*t,.93+.22*t])
            ring.append(body.point(pos,norm,uv(tile,abs(2*i/n-1),t),bind,color,glow))
        rings.append(ring+[ring[0]])
    grid(rings,far)
    for rim in [rings[0][-2::-1],rings[-1][:-1]]:
        body.tri.extend((rim[0],rim[i],rim[i+1]) for i in range(1,n-1))

def card(base,delta,width,bone,kind='leaf',side=X,tint=1):
    tile = VINE if kind=='ivy' else MOSS if kind=='moss' else LEAVES[rng.integers(3)]
    d = V(delta)
    along = unit(d)
    normal = unit(np.cross(side,along))
    across = np.cross(along,normal)
    rows = []
    for j in range(4):
        t = j/3
        row = []
        for u in [0,.5,1]:
            x,y = ((u-.10),1-t) if kind=='leaf' else (u-.5,t)
            pos = base+d*(t-.06)+across*(x*width)+normal*(width*.13*(sin(t*3)-x*x))
            norm = unit(normal+across*(x*.55)+Y*.26)
            row.append(thin.point(pos,norm,uv(tile,u,y),bone,V(tint)*(.78+.36*t),0,t*.31 if kind!='moss' else 0))
        rows.append(row)
    grid(rows,mesh=thin)

def ivy(p,length,bone,side=X):
    card(V(p),[R(-.44,.44),-length,-.26],length*.48,bone,'ivy',side,[.84,1.12,.81])
