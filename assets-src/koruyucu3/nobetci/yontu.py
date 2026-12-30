"""Kesme taş, dönel profil ve ot kartı. Ölçüler metre, ileri -Z."""
from itertools import product
from math import cos, sin, tau
import numpy as np
import atlas as a
from glb import Mesh, V

X,Y,Z = np.eye(3)
I = np.eye(3)
unit = a.ag.unit
rng = np.random.default_rng(4731)
rand = rng.uniform
meshes = {key: Mesh() for key in ('govde','tuy','kule','sutun','kemer','tas')}
body = meshes['govde']
plants = meshes['tuy']
CORNERS = list(product((-1,1),repeat=3))
FACES = [(1,1),(-1,1),(-1,-1),(1,-1)]
BASIS = [(2,1),(0,2),(0,1)]

def rot(axis,t):
    m = np.eye(3)
    j,k = (axis+1)%3,(axis+2)%3
    m[j,j] = m[k,k] = cos(t)
    m[k,j],m[j,k] = sin(t),-sin(t)
    return m

def tex(rect,u,v):
    l,t,r,b = rect
    return (l+(r-l)*u,t+(b-t)*v)

def quad(dst,i,j,k,l):
    dst.extend(((i,j,k),(k,l,i)))

def stone():
    return a.STONE[rng.integers(len(a.STONE))]

def wall():
    return a.WALLS[rng.integers(len(a.WALLS))]

def block(bone,center,size,bevel=.065,tile=None,tone=1.,matrix=I,taper=1.,lean=0.,glow=0,
          rough=.16,far=True,mesh=body):
    """Her köşede üç ağırlıklı normal. Pah, köşe kırığı ve yüz aynı kenarı paylaşır."""
    half = V(size)*.5
    b = min(bevel,min(half)*.58)
    start = len(mesh.xyz)
    tint = rand(.82,1.04)*V(tone)*V([.75,.86,1.04])
    chips = rand(.72,1.24,(8,3))
    chips[rng.integers(8)] *= 1+rough*6
    fields = {}
    for i in range(3):
        for sign in [-1,1]:
            fields[i,sign] = tile or stone()
            if max(half)>.75 and tile in (a.MASON,a.ROCK,a.WORN):
                fields[i,sign] = a.ASHLAR
            u,v = BASIS[i]
            l,t,r,d = fields[i,sign]
            if tile==a.ASHLAR or fields[i,sign]==a.ASHLAR:
                w,h = np.minimum([r-l,d-t],V(size)[[u,v]]*rand(117,189))
                x = rand(l,max(l,r-w))
                y = rand(t,max(t,d-h))
                fields[i,sign] = (x,y,x+w,y+h) if rand()<.5 else (x+w,y,x,y+h)
            elif tile is None or tile in (a.ROCK,a.WORN,a.MASON):
                factor = min((r-l)/size[u],(d-t)/size[v])
                fields[i,sign] = (l,t,l+size[u]*factor,t+size[v]*factor)
    for k,corner in enumerate(CORNERS):
        c = V(corner)
        actual = half + rand(-rough,rough,3)*b
        for i in range(3):
            cut = np.minimum(chips[k]*b,half*.74)
            cut[i] = 0
            p = c*(actual-cut)
            u,v = BASIS[i]
            uv = tex(fields[i,c[i]],.5+.5*c[u],.5-.5*c[v])
            h = .5+.5*p[1]/half[1]
            p[[0,2]] *= 1+(taper-1)*h
            p[0] += lean*(h-.5)
            n = c*.14
            n[i] = c[i]
            n[1] -= (n[0]*lean+(taper-1)*(n[0]*p[0]+n[2]*p[2]))/size[1]
            light = (.74+.32*h)*(.68 if i==1 and c[i]<0 else 1.1 if i==1 else 1.)
            mesh.point(matrix@p+center,unit(matrix@n),uv,bone,tint*light,glow)
        tri = [start+3*k+i for i in range(3)]
        mesh.tri.append(tri if np.prod(c)>0 else tri[::-1])
    # Sağ elli yerel eksenler, daima dışa sarım.
    def idx(d,x,y,z,face):
        s = [0,0,0]
        s[d],s[(d+1)%3],s[(d+2)%3] = x,y,z
        return start+3*(4*(s[0]>0)+2*(s[1]>0)+(s[2]>0))+face
    for i in range(3):
        for x in [-1,1]:
            quad(mesh.tri,*(idx(i,x,y,z*x,i) for y,z in FACES))
            if far and mesh is body:
                # Aynı UV ve ağırlıklı normallerle pahı kapatan köşeler.
                face = []
                for y,z in FACES:
                    q = idx(i,x,y,z*x,i)
                    p = V([mesh.xyz[q+(k-i)] for k in range(3)])
                    raw = (p-center)@matrix
                    corner = center+matrix@np.diag(raw)
                    face.append(mesh.point(corner,mesh.n[q],mesh.uv[q],bone,mesh.tint[q],glow))
                quad(mesh.far,*face)
            for y in [-1,1]:
                j = (i+1)%3
                quad(mesh.tri,idx(i,x,y,-x*y,i),idx(i,x,y,-x*y,j),
                     idx(i,x,y,x*y,j),idx(i,x,y,x*y,i))

def lathe(bone,center,profile,tile=None,tone=1.,sides=16,matrix=I,glow=0,uv=None,far=True,
          mesh=body,oval=1.):
    """Kesit alttan üste, çanın içi için dönüşlü. Üçüncü alan yerel köşe tonudur."""
    tile = tile or a.ASHLAR
    prev = None
    for j,row in enumerate(profile):
        y,r = row[:2]
        prev_y,prev_r = profile[max(0,j-1)][:2]
        next_y,next_r = profile[min(len(profile)-1,j+1)][:2]
        dy,dr = next_y-prev_y,next_r-prev_r
        ring = []
        for i in range(sides+1):
            u = i/sides
            c,s = sin(tau*u),-cos(tau*u)
            p = matrix@V([r*c,y,r*s*oval])+center
            n = unit(matrix@V([dy*c,-dr,dy*s/oval]))
            coord = uv(j,c,s) if uv else tex(tile,u,1-j/(len(profile)-1))
            mul = row[2] if len(row)>2 else 1
            heat = glow(j,c,s) if callable(glow) else glow
            ring.append(mesh.point(p,n,coord,bone,V(tone)*mul,heat))
        if prev:
            for i in range(sides):
                quad(mesh.tri,prev[i],ring[i],ring[i+1],prev[i+1])
            if far:
                for i in range(0,sides,2):
                    quad(mesh.far,prev[i],ring[i],ring[i+2],prev[i+2])
        prev = ring

def drum(bone,p,r,h,**opts):
    b = min(h*.18,r*.16)
    lathe(bone,p,[(-h*.5,.002,.45),(-h*.5,r-b,.6),(-h*.5+b,r),(.5*h-b,r),
                  (.5*h,r-b,1.15),(.5*h,.002,1.05)],**opts)

def tuft(bone,p,w,h,angle=0):
    for k in range(2):
        turn = angle+k*tau/4
        axis = V([cos(turn),0,sin(turn)])
        normal = V([-sin(turn),.4,cos(turn)])
        f = rand(.78,1.14)
        for j in range(3):
            t = j*.5
            for i in (0,1):
                point = p+axis*w*(i-.5)*f+Y*h*(t-.26)*f+normal*.13*w*t*t
                plants.point(point,unit(normal+axis*(i-.5)),tex(a.GRASS,i,1-t),bone,V([.88,1.09,.67])*(.73+.92*t),0,t*t*.17)
        i = len(plants.xyz)-6
        for k in (i,i+2):
            quad(plants.tri,k,k+1,k+3,k+2)

def moss(bone,p,w,angle=0):
    # Yatık örtü taş kenarında aşağı döner.
    m = rot(1,angle)
    for j,(y,z) in enumerate([(-.33,-.08),(-.09,-.12),(.012,0),(.04,.24)]):
        for i in range(5):
            u = i*.25
            point = p+m@V([w*(u-.5),y*w*rand(.63,1.18),z*w])
            normal = unit(m@V([u-.5,j+.25,j-3.4]))
            plants.point(point,normal,tex(a.GRASS,u,.99-j*.177),bone,V([.92,1.11,.58])*(.62+.29*j))
    base = len(plants.xyz)-20
    for j in range(3):
        for i in range(4):
            k = base+j*5+i
            quad(plants.tri,k,k+5,k+6,k+1)
