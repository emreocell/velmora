"""Çatı yüzleri, tek tek bindirmeler ve ortak cephe ayrıntıları."""
from yapi import *

class Tiled(Building):
    def slope(self,top0,top1,end0,end1,cols,rows,sag=.27,live=True,omit=None):
        # Örtünün dört çıpası. Mahya ve saçak boyunca hafif çökme.
        def at(u,v):
            return mix(mix(top0,top1,u),mix(end0,end1,u),v)-Z*(sag*sin(pi*v)+.16*sin(pi*u)+.03*sin(u*15))
        def apply(q):
            # Eş kiremitleri aynı renk ailesinden seç. Dudağı alttaki gölgeye katla.
            screen=self.camera.project(q.p)
            if not live or any(l<x<r and t<y<b for x,y in [screen.mean(0)] for l,t,r,b in self.cover):
                a,b,c,d=self.rng.choice(self.tiles)
                pix=np.array([a,(a+b)/2,b,d,(d+c)/2,c,d,(d+c)/2,c])
                pix[6:]+=np.array([0,2])
                q.uv=uv(pix)[q.f]
            else:q.uv=uv(screen)[q.f]
        for v in (0,1):
            n=1 if self.far else 6
            for i in range(n):
                self.plank(at(i/n,v)-Z*.09,at((i+1)/n,v)-Z*.09,.19,paint=live)
        for u in (0,1):
            n=1 if self.far else 6
            for i in range(n):
                self.plank(at(u,i/n)-Z*.09,at(u,(i+1)/n)-Z*.09,.2,paint=live)
        if self.far:
            nx,ny=3,3
            q=self.grid(at,nx,ny,'under',out=Z,paint=live)
            if not live:
                a,b,c,d=np.array(self.field)
                pix=[mix(mix(a,b,i/nx),mix(d,c,i/nx),j/ny) for j in range(ny+1) for i in range(nx+1)]
                q.uv=uv(pix)[q.f]
            return
        self.grid(lambda u,v:at(u,v)-Z*.058,6,4,'under',out=Z)
        for i in range(rows):
            v=(i+1)/rows
            stops=np.linspace(0,1,cols+1)
            stops[1:-1]+=self.rng.uniform(-.2,.2,cols-1)/cols
            for l,r in zip(stops,stops[1:]):
                if omit and omit((l+r)*.5,v):continue
                r+=.035/cols
                low=v+self.r(-.05,.065)/rows
                high=(i-(.22 if i else 0))/rows
                a,b,c,d=at(l,high),at(r,high),at(r,low),at(l,low)
                lift=self.r(.027,.097)
                arch=self.r(.036,.089)
                lip=[d+Z*lift,(d+c)/2+Z*(lift+arch),c+Z*lift]
                q=self.add([a,(a+b)/2+Z*arch*.56,b,*lip,*(lip-Z*.054)],
                           [(0,1,4,3),(1,2,5,4),(3,4,7,6),(4,5,8,7)],'under',soft=.63,out=Z)
                apply(q)
        for i in range(cols):
            a,b=at(i/cols,0),at((i+1)/cols,0)
            self.cap(a+Z*.066,b+Z*.066,.153,.126,across=3,box=self.cap_box)

    def frame(self,x,y,w,h,depth,shutters=True,flowers=True,bars=None,tray=None):
        l,r=x-w/2,x+w/2
        top,bottom=y-h/2,y+h/2
        self.rect(l,top,r,bottom,depth-.053,.09,kind='glass')
        if shutters:
            for u in (l-w*.49,r):
                self.rect(u,top,u+w*.49,bottom,depth-.14,.15)
        if not self.far:
            xs,ys = bars or ([x],[y])      # kayıtların resimdeki yeri
            self.timbers([[(l,top),(r,top),(r,bottom),(l,bottom),(l,top)],
                          *[[(u,top),(u,bottom)] for u in xs],*[[(l,v),(r,v)] for v in ys]],depth-.126,.067)
            self.timbers([[(l-5,top-6),(r+6,top-6)]],depth-.126,.145)
            if shutters:
                for v in (top+12,bottom-12):
                    self.timbers([[(l-w*.49,v),(l,v)],[(r,v),(r+w*.49,v)]],depth-.18,.058)
        if flowers:
            self.rect(*(tray or (l-12,bottom+11,r+12,bottom+35)),depth-.35,.39)
            self.leaves([(x,bottom+3,w*1.47,49)],depth-.31)
