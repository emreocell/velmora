"""Resimdeki çizgiler, yüzler ve malzeme örnekleri. x sağa, y içeri, z yukarı."""
import sys
from pathlib import Path
from math import sin, cos, pi, atan, sqrt, degrees
import json
import cv2 as cv
import numpy as np

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'assets-src/ev'))
from parca import Pile, Z, clip, rounded, unit, mover
import boya, atlas, bitki

# Atlasın alt yarısı: malzeme alanları, altında bitki ve saz şeridi (bitki.py). ad: x, y, en, boy, metre başına piksel
SWATCH = {'wood':(0,1352,700,230,200),'kereste':(0,1586,700,110,200),'plaster':(704,1352,336,344,130),'mortar':(1044,1352,166,344,130),'moloz':(1214,1352,166,344,60),
          'straw':(1100,1706,948,190,190),'under':(1384,1352,160,344,130),'dark':(1548,1352,160,344,200),'glass':(1712,1352,160,344,160),'moss':(1876,1352,172,344,200)}
SHEET, CARDS = bitki.load()
TONE = {'mortar':(92,112,138),'kereste':(92,160,222)}
CARD_GAP = .006      # iki yüzlü kartın yüzleri arası; arka yüz ters normalle kararmaz

LARGE = .27          # iri taşın ortalama yarıçapı, metre

X, Y = np.eye(3)[:2]
TAU = 2*pi
OUT = ROOT/'shots'
SCALE = 1.56
OFFSET = np.array([125,0])
DOOR = 2.1
def uv(p):
    return (np.array(p)-OFFSET)*SCALE/atlas.SIZE

def mix(a,b,t):
    return a+(b-a)*t

def outline(c,w,h,n=8,power=.65,phase=0):
    a = np.arange(n)*TAU/n + phase
    xy = np.stack([np.cos(a),np.sin(a)],1)
    return c + np.sign(xy)*abs(xy)**power*[w*.5,h*.5]

class Camera:
    # Kaçış noktalarının yatay konumları ve ufuk. Ölçek kapı eşiği ve kemer içinden.
    def __init__(self, left,right,horizon,ground,door):
        a,b = 768-left,right-768
        self.f,self.yaw,self.h = sqrt(a*b),atan(sqrt(b/a)),horizon
        self.r = X*cos(self.yaw)+Y*sin(self.yaw)
        self.d = -X*sin(self.yaw)+Y*cos(self.yaw)
        u,v1,v2 = door
        distance = self.f*DOOR/(v2-v1) * self.ray(u,v1)[1]/self.d[1]
        self.eye = distance*(-self.d+Z*(ground-horizon)/self.f)

    def ray(self,u,v):
        return self.d+(self.r*(u-768)+Z*(self.h-v))/self.f

    def at(self,u,v,y=0,axis=1):
        r = self.ray(u,v)
        return self.eye+r*((y-self.eye[axis])/r[axis])

    def project(self,p):
        d = p-self.eye
        return np.stack([768+self.f*(d@self.r)/(d@self.d),self.h-self.f*d[...,2]/(d@self.d)],-1)

    def lab(self,center):
        x,y,z = self.eye-center
        return dict(width=1536,height=864,focal=self.f,horizon=self.h,eye=[x,z,-y],yaw=degrees(self.yaw))

def stonework(crop,donors):
    """Uzak duvarın moloz boyası: yakındaki örgünün aynı taşlardan küçük resmi."""
    zoom,cell = 3,30
    w,h = (v*zoom for v in SWATCH['moloz'][2:4])
    rng = np.random.default_rng(5)
    image = np.full((h,w,3),TONE['mortar'],'float32')*.8
    step = cell*zoom
    seeds = np.array([[(i+.5*(j%2)+rng.uniform(-.28,.28))*step,(j+.5+rng.uniform(-.28,.28))*step*.82] for j in range(-1,int(h/step/.82)+2) for i in range(-1,w//step+2)])
    for c in seeds:
        poly = c+np.array([[-1,-1],[1,-1],[1,1],[-1,1]])*step*2.
        for other in seeds[(seeds!=c).any(1)]:
            if len(poly)>2:poly = clip(poly,other-c,(other@other-c@c)/2)
        ring = rounded(poly,14)
        ring = ring.mean(0)+(ring-ring.mean(0))*1.02
        x0,y0 = np.floor(ring.min(0)).astype(int)
        size = np.ceil(np.ptp(ring,axis=0)).astype(int)+1
        x,y,a,b = donors[int(rng.integers(len(donors)))]
        a,b = a*.78,b*.78
        l,t,r,d = ((np.array([x-a/2,y-b/2,x+a/2,y+b/2])-np.tile(OFFSET,2))*SCALE).astype(int)
        patch = cv.resize(crop[t:d,l:r],tuple(size.tolist()),interpolation=cv.INTER_LINEAR)
        mask = cv.fillPoly(np.zeros(size[::-1],'float32'),[np.int32(ring-[x0,y0])],1,cv.LINE_AA)
        patch = patch*(.72+.3*cv.GaussianBlur(mask,(0,0),zoom*2))[...,None]
        u0,v0,u1,v1 = max(0,x0),max(0,y0),min(w,x0+size[0]),min(h,y0+size[1])
        if u1<=u0 or v1<=v0:continue
        cut = np.s_[v0-y0:v1-y0,u0-x0:u1-x0]
        k = mask[cut][...,None]
        image[v0:v1,u0:u1] = image[v0:v1,u0:u1]*(1-k)+patch[cut]*k
    return cv.resize(image,None,fx=1/zoom,fy=1/zoom,interpolation=cv.INTER_AREA).clip(0,255)

def atlas_image(name,folder,quality,shared,donors,paint=None):
    pic = cv.imread(str(ROOT/f'docs/ref/model/m-ev-{name}.png'))
    # Dolgu yalnız siluet çevresinde, gri arka plan mip seviyelerine sızmasın.
    hsv = cv.cvtColor(pic,cv.COLOR_BGR2HSV)
    bg = (hsv[:,:,1]<16)&(hsv[:,:,2]>170)
    _,ids,stats,_ = cv.connectedComponentsWithStats(bg.astype('uint8'))
    bg = cv.dilate(((stats[:,4][ids]>320)&bg).astype('uint8'),np.ones((3,3),'uint8'))
    _,labels = cv.distanceTransformWithLabels(bg,cv.DIST_L2,5,labelType=cv.DIST_LABEL_PIXEL)
    pic = pic[bg==0][labels-1]
    base = cv.imread(str(OUT/'ev/atlas.png'))
    sheet = np.full((atlas.SIZE,atlas.SIZE,3),110,'uint8')
    for kind,(x,y,w,h,_) in SWATCH.items():
        sx,sy,sw,sh,_ = shared[{'mortar':'plaster','moloz':'plaster','kereste':'wood'}.get(kind,kind)]
        patch = cv.resize(base[sy:sy+min(sh,h),sx:sx+min(sw,w)],(w,h),interpolation=cv.INTER_CUBIC)
        if kind in TONE:
            patch = (patch/patch.mean((0,1))*TONE[kind]).clip(0,255)
        sheet[y:y+h,x:x+w] = patch
    crop = cv.resize(pic[:,125:1435],None,fx=SCALE,fy=SCALE,interpolation=cv.INTER_LANCZOS4).astype('float32')
    crop += .48*(crop-cv.GaussianBlur(crop,(0,0),1.2))
    lum = cv.GaussianBlur(crop @ np.float32([.072,.715,.213]),(0,0),2)
    for i,gains in enumerate([[.84,.84,1,1.13,1.15],[.94,1.09,1.12,1.06,1.07],[.92,.93,.94,.98,1.02]]):
        crop[:,:,i] *= np.interp(lum,[0,60,125,180,255],gains)
    sheet[:crop.shape[0],:crop.shape[1]] = crop.clip(0,255)
    x,y,w,h,_ = SWATCH['moloz']
    sheet[y:y+h,x:x+w] = stonework(crop.clip(0,255),donors)
    if paint: sheet = paint(sheet)
    sheet = np.dstack([sheet,np.full(sheet.shape[:2],255,'uint8')])
    sheet[bitki.TOP:bitki.TOP+bitki.HEIGHT] = SHEET
    cv.imwrite(str(folder/'atlas.webp'),sheet,[cv.IMWRITE_WEBP_QUALITY,quality])

class Building(Pile):
    def __init__(self,far):
        super().__init__(123)
        self.far = far
        self.at = self.camera.at
        self.pivot = None
        self.samples = {}
        self.center = np.zeros(3)
        self.clean_donors()

    def sample(self,q,box):
        # Parçanın geniş yüzüne, boyuna ya da enine komşu parçanın resmini giydir.
        x,y,w,h = box
        p = q.p
        u = unit(q.grain)
        v = unit(np.cross(Z if abs(u[2])<.8 else Y,u))
        axes = np.stack([u,v,np.cross(u,v)]).T
        a = p@axes
        span = np.maximum(np.ptp(a,axis=0),1e-6)
        norm = (a-a.min(0))/span
        k = np.abs(boya.face_normals(boya.corners(q))@axes).argmax(1)
        for j,(i1,i2) in enumerate([(1,2),(0,2),(0,1)]):
            pts = norm[q.f[k==j]][:,:,[i1,i2]]
            if (span[i1]>span[i2]) != (abs(w)>abs(h)):
                pts = pts[...,::-1]
            q.uv[k==j] = uv([x,y]+pts*[w,h])

    def add(self,p,f,kind,**kw):
        project = kw.pop('paint',False)
        box = kw.pop('box',None)
        pix = kw.pop('pix',None)
        glow = kw.pop('glow',0)
        q = super().add(p,f,kind,**kw)
        q.glow = glow
        t = boya.corners(q)
        q.live = np.zeros(len(q.f),bool)
        q.uv = np.zeros((len(q.f),3,2))
        if box is None and kind in self.samples:
            box = self.rng.choice(self.samples[kind])
        if box is not None:
            self.sample(q,box)
        elif kind=='mortar':
            self.masonry(q)
        else:
            boya._swatch(q,kind,self.rng)
        if pix is not None:
            q.uv = uv(pix)[q.f]
        elif project:
            n = boya.face_normals(t)
            dot = np.sum(n*(self.camera.eye-t.mean(1)),axis=1)
            q.live = dot>.25 if project is True else np.full(len(t),True)
            q.uv[q.live] = uv(self.camera.project(t[q.live]))
        return q

    def masonry(self,q):
        """Duvarın her yüzü kendi ölçüsünde boya alır: yakında harç, taşın ağı olmayan uzakta moloz."""
        x,y,w,h,ppm = SWATCH['moloz' if self.far else 'mortar']
        t = boya.corners(q)
        room = np.array([w,h])-4
        for face in np.unique(q.face):
            pick = q.face==face
            n = boya.face_normals(t[pick])[0]
            right = unit(np.cross(Z,n)) if abs(n[2])<.9 else X
            pix = t[pick]@np.stack([right,-np.cross(n,right)],1)*ppm
            pix -= pix.min((0,1))
            size = pix.max((0,1))
            if size[0]>max(room[0],size[1]):pix,size = pix[...,::-1],size[::-1]
            k = min(1,*(room/np.maximum(size,1e-6)))
            q.uv[pick] = (pix*k+self.rng.uniform(0,1,2)*(room-size*k)+[x+2,y+2])/atlas.SIZE

    def plank(self,a,b,w=.15,h=None,pieces=1,**kw):
        d = unit(np.subtract(b,a))
        return self.beam(a,b,w,h or w,up=Y if abs(d[2])>.85 else Z,segs=1 if self.far else pieces,wobble=.006,**kw)

    def timbers(self,lines,y,w=.16,axis=1,**kw):
        for path in lines:
            p = [self.at(*pt,y,axis) for pt in path]
            for a,b in zip(p,p[1:]):
                self.plank(a,b,w,paint=True,**kw)

    def panel(self,points,y=0,depth=.1,axis=1,kind='wood',paint=True,**kw):
        face = [self.at(*p,y,axis) for p in points]
        return self.slab(face,(Y if axis==1 else -X)*depth,kind,paint=paint,**kw)

    def rect(self,x,y,r,b,*args,**kw):
        return self.panel([(x,y),(r,y),(r,b),(x,b)],*args,**kw)

    def wall(self,a,b,low,high,kind='mortar',paint=False,nx=4,ny=4,**kw):
        return self.grid(lambda u,v:mix(a,b,u)+Z*(low+(high-low)*v),nx,ny,kind,out=np.cross(b-a,Z),paint=paint,**kw)

    def pebble(self,c,right,up,n,w,h,depth,kind='stone',**kw):
        ring = outline([0,0],w,h,7,.72,self.r(0,.85))*self.rng.uniform(.85,1.13,(7,1))
        ring = np.array([c+right*x+up*y for x,y in ring])
        if kind=='stone' and self.donors and not kw.get('paint') and 'box' not in kw:return self.rubble(ring,right,up,n,depth)
        return self.stone(ring,n,depth,kind=kind,**kw)

    def rocks(self,stones,y,axis=1):
        if self.far: return
        n = -Y if axis==1 else X
        for x,v,w,h in stones:
            ring = outline([x,v],w,h,8,.68,self.r(.1,.6))
            ring += self.rng.uniform(-.065,.065,ring.shape)*[w,h]
            q = self.stone([self.at(*p,y,axis) for p in ring],n,self.r(.065,.15))
            q.uv = uv(np.vstack((mix(ring,[x,v],.14),mix(ring,[x,v],.26),[x,v])))[q.f]     # kenar resmin zeminine taşmasın

    def clean_donors(self):
        """Üstünde yosun ya da koyu gölge olan örnek taşı eler."""
        name = Path(sys.argv[0]).stem
        pic = cv.imread(str(ROOT/f'docs/ref/model/m-ev-{name}.png'))
        hsv = cv.cvtColor(pic.astype('float32')/255,cv.COLOR_BGR2HSV)
        bad = ((hsv[...,0]>41)&(hsv[...,0]<170)&(hsv[...,1]>.35))|(hsv[...,2]<.42)
        keep = []
        for x,y,w,h in self.donors:
            spot = cv.ellipse(np.zeros(bad.shape,'uint8'),(x,y),(int(w*.47),int(h*.47)),0,0,360,1,-1)>0
            if bad[spot].mean()<.05:keep.append((x,y,w,h))
        print('temiz taş',len(keep),'/',len(self.donors))
        self.donors = keep

    def donor(self,ring,right,up):
        """Taşın dış çizgisini resimdeki temiz bir taşın elipsine oturtur."""
        c = ring.mean(0)
        large = np.linalg.norm(ring-c,axis=1).mean()>LARGE       # iri taş iri örnekten: küçük resim büyüyüp bulanmasın
        pool = sorted(self.donors,key=lambda d:-d[2]*d[3])[:max(3,len(self.donors)//2) if large else None]
        x,y,w,h = pool[int(self.rng.integers(len(pool)))]
        a = np.stack([(ring-c)@right,(ring-c)@up],1)
        d = a/np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-6)*[self.rng.choice([-1,1])*w*.47,-h*.47]
        return np.vstack([d*.98,d*.74,[[0,0]]])+[x,y]

    def rubble(self,ring,right,up,n,depth):
        q = self.stone(ring,n,depth)
        q.uv = uv(self.donor(ring,right,up))[q.f]
        return q

    def courses(self,a,b,h,rows,cols,skip=lambda u,z:False,big=.3,at=None,sides=7,relief=.06,holes=()):
        """Moloz örgü: ağırlıklı Voronoi hücreleri. `skip` alanı boş kalır; `holes` (u metre, z, yarı en, yarı boy) açıklıktır, komşu taş onun kenarında kesilir."""
        if self.far:return
        right = unit(b-a)
        width = np.linalg.norm(b-a)
        n = np.cross(right,Z)
        seeds = []
        for j in range(rows):
            for i in range(cols+j%2):
                seeds.append([(i+.5-.5*(j%2)+self.r(-.3,.3))*width/cols,(j+.5+self.r(-.3,.3))*h/rows])
        seeds = np.array(seeds)
        cell = sqrt(width*h/rows/cols)
        inside = ((seeds>0)&(seeds<[width,h])).all(1)
        void = np.array([skip(u/width,z) or any(max(abs(u-x)/w,abs(z-v)/t)<1 for x,v,w,t in holes) for u,z in seeds])
        weight = np.where(self.rng.random(len(seeds))<big,self.rng.uniform(.25,.55,len(seeds)),self.rng.uniform(-.2,.1,len(seeds)))*cell**2
        weight[void] = .1*cell**2
        for i in np.nonzero(inside&~void)[0]:
            c = seeds[i]
            poly = np.array([[0,0],[width,0],[width,h],[0,h]],float)
            for j in np.nonzero(np.linalg.norm(seeds-c,axis=1)<3*cell)[0]:
                if j==i or len(poly)<3:continue
                d = seeds[j]-c
                limit = (seeds[j]@seeds[j]-c@c+weight[i]-weight[j])/2
                poly = clip(poly,d,limit)
            for x,v,w,t in holes:
                k = int(np.argmax(abs(c-[x,v])/[w,t]))
                d = np.eye(2)[k]*np.sign(x-c[0] if k==0 else v-c[1])
                if len(poly)>2:poly = clip(poly,d,d@[x,v]-(w,t)[k])
            if len(poly)<3:continue
            ring = rounded(poly,sides)
            m = ring.mean(0)
            size = np.linalg.norm(ring-m,axis=1).mean()
            if size<.09:continue
            ring = m+(ring-m)*(1-min(.018,size*.1)/size)*1.13
            place = at or (lambda u,z:a+right*u+Z*z)
            side,up,out = (right,Z,n) if at is None else at(*m,True)
            self.rubble(np.array([place(*p) for p in ring]),side,up,out,relief*(self.r(1,1.8)+3.6*max(0,size-.2)))

    def quoins(self,c,x,y,h,rows=7):
        """Köşede sırayla iki yöne uzanan büyük bloklar. x ve y köşeden duvarların içine bakar."""
        if self.far:return
        z = 0
        for j in range(rows):
            t = h/rows*self.r(.86,1.14)
            if j==rows-1:t = h-z
            l,s = (self.r(.62,.82),self.r(.34,.44))[::1 if j%2 else -1]
            o = self.r(.07,.13)
            base = c-(x+y)*o+Z*z
            for u,v,p,q in ((x,y,l,s),(y,x,s,l)):
                w = p+o
                e = .1*t
                ring = np.array([base+u*a+Z*b for a,b in [(e,.012),(w-e,.012),(w,e+.02),(w,t-e),(w-e,t),(e,t),(0,t-e),(0,e+.02)]])
                n = -v
                self.rubble(ring if np.cross(u,Z)@n>0 else ring[::-1],u,Z,n,.045)
            top = [base+x*a+y*b+Z*t for a,b in [(.02,.02),(l+o,.02),(l+o,s+o),(.02,s+o)]]
            self.add(top,[(0,1,2,3)],'mortar',out=Z)
            z += t

    def card(self,name,foot,right,up,w,h,out,flip=False,both=True,part=(0,0,1,1),bend=0,fold=0):
        """Atlastan kesilmiş bitki. Normal yukarı ve dışa bakar; ışık yaprakta yumuşak kalır."""
        x,y,sw,sh = CARDS[name]
        u0,v0,u1,v1 = part
        if flip:u0,u1 = u1,u0
        rows = [0,.5,1] if bend else [0,1]
        cols = [-.5,0,.5] if fold and not self.far else [-.5,.5]
        p,pix,face = [],[],unit(np.cross(right,up))
        if not both and face@out<0:face = -face
        ridge = face if face@(out*.3+Z)>0 else -face
        for t in rows:
            for s in cols:
                p.append(foot+right*s*w+up*t*h+out*bend*t*t+ridge*fold*w*(1-2*abs(s)))
                pix.append([x+sw*mix(u0,u1,s+.5),y+sh*mix(v1,v0,t)])
        m = len(cols)
        faces = [(m*k+i,m*k+i+1,m*k+m+i+1,m*k+m+i) for k in range(len(rows)-1) for i in range(m-1)]
        for side in ((1,-1) if both else (1,)):
            q = self.add(np.array(p)+face*side*CARD_GAP*both,faces,'moss',out=face*side)
            q.uv = (np.array(pix)/atlas.SIZE)[q.f]
            q.fixed = unit(out*.35+Z)

    def clump(self,name,c,size=1,out=None):
        """Bir bitki: birbirini kesen üç kart ve dışa yatan yaprak eteği."""
        w,h = CARDS[name][2:]
        k = size*(.0052 if name=='karma' else .0058)
        turn = self.r(0,pi)
        for i in range(3):
            a = turn+i*pi/3+self.r(-.15,.15)
            right = X*cos(a)+Y*sin(a)
            n = np.cross(right,Z)
            self.card(name,c+n*self.r(-.05,.05)*size-Z*.03,right,unit(Z+n*self.r(-.14,.14)),w*k,h*k*self.r(.9,1.08),out if out is not None else n,flip=bool(self.rng.integers(2)))
        if self.far:return
        for i in range(3):
            a = turn+i*TAU/3+self.r(-.3,.3)
            n = X*cos(a)+Y*sin(a)
            self.card('karma',c+n*.1*size-Z*.02,np.cross(Z,n),unit(Z*1.2+n),.8*size,.36*size,n,part=(.1,.68,.75,.99),flip=bool(i%2),fold=.1)

    def bed(self,c,kinds=('gelincik','papatya','lavanta'),size=1,along=X,spread=.5):
        """Yan yana ayrı bitkiler: her biri tanınır, aralarında boşluk kalır."""
        for i,name in enumerate(kinds[:1] if self.far else kinds):
            s = (i-(len(kinds)-1)/2)*spread*size
            self.clump(name,c+along*s+np.cross(along,Z)*self.r(-.12,.12)*size,size*self.r(.86,1.08))

    def climb(self,a,right,out,w,h,gap=.12,density=1,taper=0):
        """Duvara tutunmuş sarmaşık: dipte sık, yukarıda seyrelen kartlar. taper: metre başına içeri yatan duvar."""
        if self.far:density *= .3
        for i in range(max(2,round(w*h*2.6*density))):
            t = self.r(0,1)**1.25
            s = self.r(.72,1.15)
            u = self.r(-.5,.5)*w*(1-.55*t)
            lean = self.r(-.3,.3)
            rise = t*max(.2,h-1.25)
            foot = a+right*u+Z*rise+out*(gap+self.r(0,.07)-taper*rise)
            self.card('sarmasik',foot,unit(right+Z*lean),unit(Z-right*lean),.66*s,1.42*s,out,both=False,flip=bool(i%2),bend=.07)

    def logs(self,c,right,out,count,length=.8,r=.13):
        """Uçları dışarı bakan odun istifi; c istifin sol alt köşesi."""
        for j in range(count):
            for i in range(count-j if not self.far else 1):
                if self.far and j:return
                o = c+right*r*(2.02*i+j)+Z*r*(1+1.74*j)+out*self.r(-.05,.05)
                size = r*(self.r(.9,1.06) if not self.far else count)
                self.tube(o,o+out*length,size,7,kind='wood')
                ring = outline([0,0],2,2,7,1,self.r(0,1))
                x,y,w,h = CARDS[f'kutuk{(i+j)%3}']
                q = self.add([o+out*(length+.012)+size*1.02*(right*u+Z*v) for u,v in ring],[tuple(range(7))],'wood',out=out)
                q.uv = ((np.array([x+w/2,y+h/2])+ring*[w*.48,h*.48])/atlas.SIZE)[q.f]

    def barrel(self,c,r=.36,h=.92):
        sides = 6 if self.far else 12
        q = self.lathe(c,[(r*.82,0),(r,h*.36),(r,h*.66),(r*.84,h),(r*.72,h),(r*.72,h*.93)],sides,'wood')
        x,y,w,t = CARDS['fici']
        a = (q.p-c)[:,:2]/r
        level = np.repeat([.98,.64,.34,.03,.0,.06],sides)
        q.uv = (np.stack([x+w*(.5+.47*a[:,0]/np.maximum(np.linalg.norm(a,axis=1),1e-6)),y+t*level],1)/atlas.SIZE)[q.f]

    def ladder(self,foot,right,lean,h,w=.44):
        top = foot+Z*h+lean
        for s in (-.5,.5):self.plank(foot+right*w*s,top+right*w*s*.86,.085,pieces=2)
        for t in np.linspace(.1,.93,2 if self.far else 8):
            m = mix(foot,top,t)
            self.plank(m-right*w*.52,m+right*w*.52,.06,.05)

    def stair(self,left,right,levels,run,rise,y=0,cols=4):
        for i in range(levels):
            a,b = left+i*.015,right-i*.015
            top = (levels-i)*rise
            s = np.linspace(a,b,2 if self.far else cols+1)
            s[1:-1] += self.rng.uniform(-.1,.1,len(s)-2)
            for l,r in zip(s,s[1:]):
                z = top+self.r(-.02,.02)
                d = y-run*(i+1)+self.r(-.04,.04)
                front = [[l,d,z],[r,d,z],[r,d,0],[l,d,0]]
                if self.far:self.slab(front,Y*(run+.08),'stone',paint=True)
                else:self.block(front,Y*(run+.09),paint=True,bulge=.03)

    def chimney(self,rows,y,base,depth):
        # Her satır resimde sol, sağ ve yan dış çizgi ile üst kenarı içerir.
        rings = []
        for l,r,side,v in rows:
            a,b = self.at(l,v,y),self.at(r,v,y)
            end = y+np.clip(self.at(side,v,b[0],0)[1]-y,.86*depth,1.08*depth)
            rings.append(np.array([a,b,b+Y*(end-y),a+Y*(end-y)]))
        low = rings[-1].copy()
        low[:,2] = base
        rings.append(low)
        for j,(a,b) in enumerate(zip(rings,rings[1:])):
            if j==1:
                for i in range(4):
                    self.plank(a[i]*.81+a.mean(0)*.19,b[i]*.81+b.mean(0)*.19,depth*.23,kind='stone',paint=True)
            else:
                self.loft([a,b],'stone',paint=j<len(rows)-2,soft=.32)
        if self.far:return
        for j,(a,b) in enumerate(zip(rings,rings[1:])):
            if j==1:continue
            for i in range(4):
                k=(i+1)%4
                width=np.linalg.norm(a[k]-a[i])
                count=max(2,round(width/.44))
                n=unit(np.cross(a[k]-a[i],Z))
                for t in range(count):
                    s=(t+.5)/count
                    c=(mix(a[i],a[k],s)+mix(b[i],b[k],s))/2
                    self.pebble(c,unit(a[k]-a[i]),Z,n,width/count*1.08,abs(a[i,2]-b[i,2])*1.15,.065,paint=i==0 and j<len(rows)-2)

    def leaves(self,patches,y,axis=1):
        for x,v,w,h in patches:
            count = max(5,round(w*h/(1150 if self.far else 360)))
            for i in range(count):
                a,r = self.r(0,TAU),sqrt(self.r(0,1))
                cx,cy = x+w*.46*r*cos(a),v+h*.46*r*sin(a)
                t = self.r(-1,1)
                dx,dy = np.array([cos(t),-sin(t)]),np.array([sin(t),cos(t)])
                s = self.r(7,15)*(1.6 if self.far else 1)
                pix = [np.array([cx,cy])+s*(dx*u+dy*b) for u,b in [(0,-1.35),(.8,-.2),(.46,.72),(0,1.4),(-.72,.18)]]
                d = y+self.r(-.12,.12)
                self.add([self.at(*p,d+self.r(-.08,.08),axis) for p in pix],[(0,1,2,3,4)],'moss',pix=pix,soft=.9,out=-Y if axis==1 else X)

    def save(self,folder):
        self.build()
        boya.normals(self.parts)
        for q in self.parts:
            if hasattr(q,'fixed'):q.normals = np.broadcast_to(q.fixed,q.normals.shape)
        name='uzak' if self.far else 'yakin'
        total={}
        bins={}
        for q in self.parts:
            moving=q.group==self.moving
            key=(self.moving+('_uzak' if self.far else '')) if moving else name
            total[q.group]=total.get(q.group,0)+len(q.f)
            p=boya.corners(q)
            p[...,2]=np.maximum(p[...,2],0)
            color=np.ones(p.shape)
            color *= (.82+.18*np.clip(p[:,:,2:]/.6,0,1))
            color *= np.array([.94,.91,.93])+np.maximum(q.normals[:,:,2:],0)*.06
            if q.tint is not None:color *= np.asarray(q.tint)[q.f]
            glow=np.full((*p.shape[:2],1),getattr(q,'glow',0))
            bins.setdefault(key,[]).append(np.concatenate([p-(self.pivot if moving else self.center),q.normals,q.uv,color,glow],2))
        for key,items in bins.items():
            mesh=np.concatenate(items)
            assert np.isfinite(mesh).all()
            mesh.astype('<f4').tofile(folder/(key+'.bin'))
        print(name,sum(total.values()),total)
        return list(bins)

    moving = None
    paint = None      # atlasa yapıya özgü son boya
    donors = []       # resimdeki temiz taşlar: merkez x, y, en, boy

def make(cls,quality=80):
    name=cls.__module__.split('.')[-1] if cls.__module__!='__main__' else Path(sys.argv[0]).stem
    folder=OUT/name
    folder.mkdir(exist_ok=True)
    atlas.SWATCH,shared = SWATCH,atlas.SWATCH
    near=cls(False)
    if not (folder/'atlas.webp').exists() or '--atlas' in sys.argv:
        atlas_image(name,folder,quality,shared,near.donors,cls.paint)
    keys=near.save(folder)+cls(True).save(folder)
    meta=dict(alpha=True,out=f'public/models/koy2/{name}.glb',light=name in ('atolye','degirmen','han'),keys=keys,camera=near.camera.lab(near.center))
    print(json.dumps(near.camera.lab(near.center)))
    if near.pivot is not None:
        x,y,z=near.pivot-near.center
        meta['pivot']=[x,z,-y]
    (folder/'model.json').write_text(json.dumps(meta))

