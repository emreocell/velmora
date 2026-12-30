"""Kemerli nişler ve ön sahanlıktaki açık cilt. Her niş tek kemiğe bağlı."""
from math import sin, cos, pi
import numpy as np
from atlas import V, SPINES, PAGES, GRAIN
from dal import body, grid, twig, card, ivy, uv, R, rng, X, Y, Z, unit
from yontu import rot

WOOD = (269,35,364,495)
DARK = (520,10,620,408)

def shelf(angle,radius,y,w,h,bone,open_book=False):
    out = V([sin(angle),0,-cos(angle)])
    side = V([cos(angle),0,sin(angle)])
    center = out*radius+Y*y
    frame = V([side,Y,-out]).T

    def block(at,size,tile,tint=1,book=False,turn=np.eye(3),far=True):
        matrix = frame@turn
        base = center+frame@at
        for k in range(3):
            for sign in [1,-1]:
                axis = np.eye(3)[k]*sign
                u = Z if k==0 else X
                v = np.cross(axis,u)
                rows = []
                for j in [-1,1]:
                    row = []
                    for i in [-1,1]:
                        n = unit(axis+.14*(u*i+v*j))
                        p = base+matrix@((axis+u*i+v*j)*size*.5)
                        tx,ty = .5+.5*i,.5+.5*j*sign
                        horizontal = book and size[0]>size[1] and k==2
                        tex = uv(tile,ty,tx) if horizontal else uv(tile,tx,ty)
                        if book and k==1:
                            tex = uv(GRAIN,.5+.34*i,.5+.4*j)
                        row.append(body.point(p,matrix@n,tex,bone,tint*(1+.15*n[1])))
                        if book:
                            body.fx[-1]=(0,0,.25,0)
                    rows.append(row)
                grid(rows,(1,1) if far and (not book or (k==2 and sign<0)) else 0)

    block([0,h*.48,.47],[2*w,h*.98,.25],DARK,.37)
    for i in range(2):
        level = i*h*.48
        block([0,level,.06],[2*w+.24,.13,.9],WOOD,1.25)
        count = round(2*w/.234)
        widths = rng.uniform(.8,1.34,count)
        widths *= (2*w-.09)/widths.sum()
        x = -w+.045
        for width in widths:
            height = h*(R(.30,.42) if i==0 else R(.27,.38)-.115*(x/w)**2)
            block([x+width*.5,level+.064+height*.5,R(-.095,.025)],
                  [width-.009,height,.54],SPINES[rng.integers(10)],R(.84,1.29),True)
            x += width
    path = [(-w,0),(-w,h*.55),(-w*.86,h*.82),(-w*.55,h*.98),(0,h*1.13),
            (w*.58,h*.97),(w*.88,h*.82),(w,h*.5),(w,0)]
    for offset,thick in [(.08,.216),(.315,.085)]:
        twig([(*(center+side*x+Y*z+out*offset),thick) for x,z in path],bone,7,17,1.22,axis=out)
    for s in [-1,1]:
        p = center+side*s*w*.88+Y*(h*.55)+out*.24
        if R(0,1)<.49:
            ivy(p,R(1.26,2.15),bone,side)
        card(center+Y*(h*1.09)+side*s*.22+out*.27,-Y*.49,1.04,bone,'moss',side,1.3)
    if open_book:
        block([0,.05,-.85],[2.45,.23,1.36],WOOD,1.22)
        card(center+out*1.52+Y*.37,-Y*.55,2.38,bone,'moss',side,1.54)
        for sign in [-1,1]:
            turn = rot(0,-.48)@rot(2,sign*.048)
            block([sign*.5,.53,-.96],[1.05,.077,1.39],SPINES[2],1.11,True,turn)
            block([sign*.5,.65,-1.022],[.995,.193,1.32],GRAIN,.92,True,turn)
            rows = []
            for z in [-1,1]:
                row = []
                for t in np.linspace(0,1,8):
                    rise = .083*sin(pi*t)**.62
                    p = V([sign*.5,.65,-1.022])+turn@V([sign*(t-.5),.103+rise,z*.66])
                    row.append(body.point(center+frame@p,unit(matrix_page(frame,turn,t,sign)),
                                          uv(PAGES[int(sign<0)],t if sign<0 else 1-t,.5-z*.5),bone,1.15))
                    body.fx[-1]=(0,0,.25,0)
                rows.append(row)
            grid(rows,(1,2),reverse=sign>0)
            for j in [0,1]:
                edge = []
                for k,idx in enumerate(rows[j]):
                    p = body.xyz[idx]-matrix_page(frame,turn,.5,sign)*(.03+.084*sin(pi*k/7)**.62)
                    edge.append(body.point(p,frame@turn@Z*(2*j-1),uv(GRAIN,.5,k/7),bone,.78))
                    body.fx[-1]=(0,0,.25,0)
                grid([rows[j],edge],reverse=(j==1)==(sign<0))
        block([0,.44,-.53],[1.63,.57,.31],DARK,.85)
        for sign in [-1,1]:
            p = center+out*1.18+side*sign*.87
            twig([(*(p+Y*.04),.136),(*(p-Y*.42-out*.11),.157),
                  (*(p-Y*.9-out*.74),.191),(*(p-Y*1.53-out*1.22),.17),
                  (*(p-Y*2.02-out*1.14),.24)],bone,7,11)
        block([0,-1.76,.04],[1.69,.16,1.18],WOOD)
        for j in range(5):
            turn = rot(1,.09*sin(j*4))
            block([.08*cos(j*3),-1.535+j*.278,-.11],[1.42-j*.099,.276,.93],
                  SPINES[1+j],1.13,True,turn)

def matrix_page(frame,turn,t,sign):
    return frame@turn@V([-sign*.25*cos(t*pi),1,0])

def gallery():
    for a in [-1.55,1.49,3.12]:
        shelf(a,3.95,3.68,1.14,2.63,'bel')
        for s in [-1,1]:
            path = []
            for y,r,da,w in [(10,2,.39,.39),(8.26,3.1,.22,.44),(7,3.68,.05,.34),
                             (6.36,4.31,.28,.31),(5,4.57,.36,.31),(4,5,.31,.23),(3.27,5.51,.51,.02)]:
                path.append((r*sin(a+s*da),y,-r*cos(a+s*da),w))
            twig(path,n=7,steps=18,far=0)
            ivy(V(path[3][:3]),2.31,'bel',V([cos(a),0,sin(a)]))

def library():
    shelf(-.39,5.54,1.91,1.29,2.49,'govde',True)
    shelf(.43,5.39,.33,1.36,2.58,'govde')
    shelf(.63,4.31,3.37,1.07,2.54,'bel')
    shelf(-.95,4.61,2.23,1.18,2.29,'govde')
    for a in [1.48,2.61,3.69,4.61]:
        shelf(a,5.04,R(.25,1.35),1.32,2.76,'govde')
