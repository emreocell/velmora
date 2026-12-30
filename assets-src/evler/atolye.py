from cati import *

FIRE = (985,552)                       # ocağın resimdeki yeri
INSIDE = [(500,470),(566,398),(990,402),(1076,476),(1076,640),(1040,700),(500,700)]
SOOT = (.66,.6,.6)                     # içerinin taşı isli; raflar öne çıkar
KEEP = [(912,500,1046,592),(766,556,884,706),(506,574,742,690)]   # ateş, örs ve tezgâh kendi ışığını taşır

def hearth(sheet):
    """İçerinin boyasına ocaktan sönümlenen sıcak ışık: gölgede kalan raf ve alet okunur."""
    place = lambda p:np.int32((np.array(p,float)-OFFSET)*SCALE)
    mask = cv.fillPoly(np.zeros(sheet.shape[:2],'uint8'),[place(INSIDE)],255)
    for x,y,r,b in KEEP:
        cv.rectangle(mask,place((x,y)).tolist(),place((r,b)).tolist(),80,-1)
    mask = cv.GaussianBlur(mask.astype('float32')/255,(0,0),7)
    ys,xs = np.mgrid[:sheet.shape[0],:sheet.shape[1]]
    x,y = place(FIRE)
    near = np.exp(-np.hypot(xs-x,(ys-y)*1.2)/420)
    lit = sheet*(1+(mask*(.34+.3*near))[...,None]*[.62,.82,1.1])
    soft = 255*(1-np.exp(-lit/255*1.25))/(1-np.exp(-1.25))     # parlak yer patlamadan yumuşar
    return np.where(mask[...,None]>.02,soft,sheet).clip(0,255).astype('uint8')

class Smith(Tiled):
    # Açık dükkânda ölçüyü arka servis kapısının yüksekliği verir.
    camera=Camera(-5000,1830,505,797,(640,484,678))
    tiles=[[(451,118),(483,129),(508,158),(472,152)],
           [(470,161),(511,170),(536,202),(499,198)],
           [(500,206),(543,213),(574,254),(534,255)],
           [(552,262),(599,267),(639,301),(596,303)],
           [(753,346),(804,345),(786,378),(727,379)],
           [(816,346),(865,347),(844,377),(788,380)],
           [(924,345),(964,345),(926,376),(886,377)]]
    field=[(449,112),(564,148),(766,341),(593,336)]
    cap_box=(855,151,22,10)
    cover=[(785,156,972,340),(959,130,1147,321)]
    paint=staticmethod(hearth)
    donors=OUTER=[(374,412,60,34),(262,638,36,34),(300,664,34,30),(270,679,30,36),(302,724,50,54),(478,648,36,32),(450,452,28,30),(452,590,24,36),
                  (405,397,30,20),(425,416,30,22),(434,614,32,18),(244,595,36,36),(1086,692,40,44)]
    INNER=[(914,653,48,42),(946,660,38,38),(994,647,44,46),(905,628,24,26),(1048,625,26,20),(1040,560,28,28),(906,530,26,24)]
    FLOOR=[(302,724,50,50),(262,638,34,32),(300,669,32,26),(272,680,28,30),(1086,692,40,44),(240,597,32,32)]
    def build(self):
        p=self.at
        stones=[(1069,96,30,32),(974,111,24,25),(993,76,30,14),(346,397,36,21),(1062,748,24,27)]
        self.samples['stone']=stones
        self.group='temel'
        a,b=p(238,400),p(1102,400)
        a[2]=b[2]=0
        back=5.35
        c,d=b+Y*back,a+Y*back
        self.center=(a+c)/2
        h=.87
        self.loft([[a,b,c,d],[a+Z*h,b+Z*h,c+Z*h,d+Z*h]],'mortar')
        post=X*p(488,400)[0]
        self.wall(a,post,0,h,paint=True,nx=6,ny=2)
        self.wall(post,b,0,h,nx=8,ny=1)
        if not self.far:
            self.courses(post,b,h,2,12)
        self.add([a+Z*(h+.01),b+Z*(h+.01),b+Y*3.3+Z*(h+.01),a+Y*3.3+Z*(h+.01)],[(0,1,2,3)],'mortar',out=Z)
        self.donors=self.FLOOR
        def flag(u,v,frame=False):
            return (X,Y,Z) if frame else a+X*u+Y*v+Z*(h+.012)
        self.courses(a,b,3.26,5,9,lambda u,z:u<.27,at=flag,relief=.014)
        self.stair(-1.97,.19,3,.55,h/3,cols=4)
        divider=X*p(492,400)[0]
        for l,r in [(a,divider),(divider,divider+Y*3.26),(divider+Y*3.26,b+Y*3.26),(b+Y*3.26,c),(c,d),(d,a)]:
            self.wall(l,r,h,4.16,paint=l is a)
            shop=l[1]==3.26 and l[0]==divider[0]      # alet duvarını resim boyar
            inside=l is divider or shop
            self.donors=self.INNER if inside else self.OUTER
            mark=len(self.parts)
            if l is not a:self.courses(l,r,4.0,7,max(4,round(np.linalg.norm(l-r)*1.36)),
                         lambda u,z: z<h-.1 and inside or shop or l is c and abs(u-.5)<.085 and z<2.3,
                         holes=[(np.linalg.norm(l-r)*u,2.24,1.12,.86) for u in ((.21,.79) if l is c else (.48,) if l is d else ())])
            if inside:
                for q in self.parts[mark:]:q.tint=np.full((len(q.p),3),SOOT)
                self.plank(l+Z*h,r+Z*h,.18)
            self.plank(l+Z*4,r+Z*4,.23)
            if l[1]>3:
                if l is not c and l is not d:self.plank(l+Z*h,l+Z*4,.26)
        self.donors=self.OUTER
        self.quoins(c,-X,-Y,3.92,8)
        self.quoins(d,X,-Y,3.92,8)
        self.quoins(a,X,Y,3.92,8)
        self.wall(divider+Y*3.2,b+Y*3.2,h,4.1,paint='all')
        self.group='dukkan'
        self.rocks([(270,606,24,34),(252,638,58,38),(238,692,34,46),(273,680,36,36),(302,669,40,28),(305,725,74,62),(340,655,58,42),(349,690,38,22),
                    (401,643,40,28),(441,617,36,26),(432,640,28,20),(430,656,34,22),(366,410,71,47),(394,390,48,34),(427,422,44,43),(449,452,34,52),
                    (445,508,26,28),(449,550,24,30),(450,584,30,32),(480,640,48,40),(488,688,44,34),(1088,692,79,81),
                    (1067,753,84,92),(1145,745,54,56),(307,715,78,77)],-.095)
        self.group='pencere'
        self.frame(351,511,94,128,-.06,bars=([342,363],[492,523]))
        for u in (.21,.79):
            self.copy(['pencere'],mover(p(351,511,-.06),pi,mix(c,d,u)+Z*2.36))
        self.copy(['pencere'],mover(p(351,511,-.06),-pi/2,mix(d,a,.48)+Z*2.38))
        self.group='kiris'
        self.timbers([[(483,624),(473,366),(476,251)],[(1103,654),(1098,402)],
                      [(494,479),(545,416),(604,380)],[(1091,509),(1048,447),(986,398)],
                      [(1096,498),(1141,444),(1183,413)],
                      [(237,408),(405,351),(491,348),(614,380),(835,388),(1101,393)]],-.12,.258)
        for base in (divider,b):
            self.plank(base+Z*4,base+Z*4+Y*back,.22)
            self.plank(base+Z*3,base+Z*4+Y*1.3,.19)
        for u,side in (() if self.far else ((.355,1),(.645,-1))):
            foot=mix(c,d,u)+Y*.12
            self.plank(foot,foot+Z*4,.2)
            self.plank(foot+Z*3.0,foot+Z*3.95+X*.95*side,.17)
        # Arka giriş: tek tek tahtalar, demir kuşak, taş eşik.
        mid=self.center*X+Y*(back+.1)
        for j in range(1 if self.far else 6):
            w=1.2 if self.far else .195
            foot=mid+X*((j-2.5)*.205*(not self.far))
            self.slab([foot+X*w/2+Z*(DOOR+self.r(-.02,.02)),foot-X*w/2+Z*DOOR,foot-X*w/2,foot+X*w/2],-Y*self.r(.08,.11),'wood')
        for u in (-.7,.7):
            self.plank(mid+X*u,mid+X*u+Z*2.2,.17)
        self.plank(mid-X*.92+Z*2.24,mid+X*.92+Z*2.24,.22)
        if not self.far:
            for z in (.45,1.6):self.plank(mid+Y*.02-X*.56+Z*z,mid+Y*.02+X*.5+Z*z,.09,.03,kind='dark')
            ring=[mid+Y*.05+X*(.36+x)+Z*(1.05+z) for x,z in outline([0,0],.2,.22,8,1)]
            for u,v in zip(ring,ring[1:]+ring[:1]):self.tube(u,v,.02,4,kind='dark')
        self.slab([mid+Y*.5+X*.8+Z*.16,mid+Y*.5-X*.8+Z*.16,mid+Y*.5-X*.8,mid+Y*.5+X*.8],-Y*.5,'stone')
        self.workshop(h)
        self.covering(a,b,back)
        self.group='saksi'
        self.divider=divider[0]
        self.bed(a+X*1.45-Y*.34,('gelincik','papatya'),.8,spread=.95)
        self.bed(a-X*.2-Y*.2,('lavanta',),.9)
        self.clump('karma',X*3.55-Y*.42,.62)
        self.leaves([(260,472,38,122),(362,685,97,53),(422,711,76,69),(924,750,101,67)],-.34)
        self.leaves([(245,465,54,173),(290,335,59,148),(354,237,72,50),(356,577,128,74)],-.19)
        self.bed(mix(c,d,.355)+Y*.4,('papatya','gelincik'),.85)
        self.bed(mix(c,d,.93)+Y*.4,('lavanta','papatya','gelincik'),.85)
        self.bed(mix(d,a,.2)-X*.36,('lavanta','papatya'),.9,Y)
        self.bed(mix(d,a,.9)-X*.36,('gelincik','lavanta'),.85,Y)
        self.group='hikaye'
        self.climb(mix(d,a,.9)+Z*.1,Y,-X,1.1,3.6)
        self.climb(mix(c,d,.98)+Z*.1,X,Y,1.0,3.3)
        self.ladder(mix(c,d,.08)+Y*.95,X,-Y*.72,3.9)
        self.logs(mix(c,d,.7)-X*.4+Y*.14,X,Y,3,.62)
        self.barrel(mix(d,a,.31)-X*.52,.38,.95)
        self.firelight()

    def firelight(self):
        """Ocak ışığı uzaklıkla söner; dükkânın içindeki her parça payını alır."""
        fire=self.at(*FIRE,2.3)
        for q in self.parts:
            c=q.p.mean(0)
            if getattr(q,'glow',0) or q.group in ('cati','baca','cumba','kereste') or not (.25<c[1]<3.3 and self.divider<c[0]<4.6 and .8<c[2]<4.2):continue
            q.glow=.02+.1*np.exp(-np.linalg.norm(c-fire)/1.7)

    def covering(self,a,b,back):
        p=self.at
        self.group='cati'
        top=p(423,91,-.55)
        corner=p(737,179,3.08)
        left=p(169,417,-.55)
        joint=p(612,375,-.55)
        right=p(1120,391,-.55)
        tip=p(1044,128,3.08)
        rear=Y*(back+.46)
        self.slope(top,corner,left,left*X+rear+Z*4.2,11,7,.35,False)
        self.slope(top,corner,joint,joint+Y*.09,11,8,.28)
        self.slope(corner,tip,joint,right,16,7,.28)
        self.slope(corner,tip,joint*X+rear+Z*4.18,right*X+rear+Z*4.18,14,7,.29,False)
        self.slope(tip,tip+X*.1,right,right*X+rear+Z*4.18,10,7,.18,False)
        self.slope(corner-X*.06,corner,left*X+rear+Z*4.2,joint*X+rear+Z*4.18,11,8,.2,False)
        self.add([p(203,412),p(428,127),p(598,384),p(578,414)],[(0,1,2,3)],'plaster',out=-Y,paint=True)
        self.timbers([[(216,409),(427,141),(574,371)],[(401,339),(405,175)],[(429,336),(491,261)]],-.07,.166)
        self.group='cumba'
        y=.32
        top=p(870,162,y)
        self.rect(810,235,938,336,y,1.27,kind='plaster')
        self.add([p(809,243,y),top,p(942,243,y)],[(0,1,2)],'plaster',out=-Y,paint=True)
        self.frame(877,270,71,77,y,False)
        for x in (786,970):
            self.slope(top,top+Y*1.72,p(x,250,y-.11),p(x,250,y-.11)+Y*1.72,5,3,.05,x>870)
        self.group='baca'
        self.chimney([(975,1078,1118,17),(975,1078,1118,37),(951,1091,1135,65),
                      (952,1095,1134,94),(956,1099,1128,142),(959,1108,1133,193),
                      (956,1113,1141,250),(954,1127,1164,308),(951,1132,1168,365)],2.15,3.2,1.36)
        self.group='kereste'
        end=p(1248,457,.2)[0]
        self.slope(b+Z*3.96-Y*.38,b+Y*back+Z*3.92,p(1285,462,-.37),X*(end+.4)+Y*back+Z*3.37,11,4,.01,False)
        for y in (.22,back-.2):
            for x in (b[0],end):
                u=X*x+Y*y
                self.plank(u,u+Z*(3.75 if x==b[0] else 3.29),.205)
        for z in (.4,1.78,3.18):
            self.plank([end,.14,z],[end,back,z],.18)
        for j in range(2):
            for k in range(1 if self.far else 5):
                for i in range(1 if self.far else 2):
                    u=X*(end-.29-i*.5)+Z*(.52+1.38*j+k*.21)
                    self.plank(u+Y*self.r(.12,.65),u+Y*self.r(3.82,5.2),.46,.19,kind='kereste')

    def workshop(self,h):
        p=self.at
        self.group='ocak'
        self.rect(882,586,1084,687,1.82,1.46,kind='stone')
        self.rect(871,580,1087,606,1.73,1.57,kind='stone')
        self.rect(909,493,1048,592,2.24,.94,kind='dark',glow=.35)
        for x in (891,1026):
            self.rect(x,516,x+33,586,1.93,1.18,kind='stone')
        self.panel([(948,393),(1004,391),(1086,505),(904,504)],1.93,1.29,kind='stone')
        if not self.far:
            self.rocks([(913,562,30,35),(906,530,32,28),(920,507,30,29),(947,497,27,17),
                        (974,496,26,16),(1004,500,27,17),(1029,510,27,24),(1038,532,34,28),
                        (1041,562,35,36),(895,598,35,30),(932,600,35,31),(960,602,28,26),(987,600,29,29),
                        (914,653,55,50),(946,660,44,43),(994,647,51,56)],1.79)
            for i in range(19):
                x=self.r(937,1021)
                self.pebble(p(x,self.r(568,581),self.r(1.87,2.23)),X,Z,-Y,.16,.12,.055,kind='dark',paint=True,glow=.4)
        self.group='alet'
        if not self.far:
            self.plank(p(759,466,3.1),p(874,465,3.1),.13)
        self.rect(740,460,914,480,3.12,.1)
        for x,y,v in [(757,455,534),(779,459,537),(805,448,524),(832,458,528),(860,447,528),(886,445,538)]:
            if self.far:continue
            self.tube(p(x,y,3.05),p(x,v,3.05),.042,6,paint=True)
            if x<850:self.rect(x-13,y-5,x+14,y+8,2.98,.13,kind='dark')
            else:self.timbers([[(x-7,y),(x+9,v)],[(x+7,y),(x-10,v)]],3.02,.04,kind='dark')
        self.group='tezgah'
        self.plank(p(534,419,2.46),p(532,425,3.32),.154)
        self.plank(p(642,419,2.46),p(642,425,3.32),.154)
        self.timbers([[(526,419),(524,577)],[(640,421),(643,551)]],2.32,.114)
        for v in (431,479,527):
            self.rect(500,v-8,657,v+7,2.34,.95)
            if not self.far:
                for i in range(4):
                    x=505+i*34
                    self.rect(x,v-33,x+31,v-9,2.39,.71)
        for i in range(4):
            x=517+i*17
            self.plank(p(x,470,1.63),p(x+31,594,1.63),.154,paint=True)
        for x in (559,696):
            for y in (.47,1.23):
                a=p(x,600,y)
                self.plank(a,a*[1,1,0]+Z*h,.156,paint=True)
        self.panel([(514,586),(738,570),(738,600),(514,620)],.35,.98)
        self.rect(544,606,633,642,.245,.17)
        self.group='ors'
        for x,y,v,w in [(818,.58,619,.51),(1176,.29,612,.52),(751,2.18,607,.34),(1049,1.14,646,.32)]:
            base=p(x,v,y)*[1,1,0]+Z*(0 if x>1120 else h)
            height=p(x,v,y)[2]-base[2]
            obj=self.lathe(base,[(w,0),(w*1.09,height*.47),(w*.91,height)],6 if self.far else 12,'wood',paint=x<1120)
            if x>1120:
                points=obj.p-base
                obj.uv=uv(np.stack([1177+74*points[:,0],741-127*points[:,2]/height],1))[obj.f]
            if self.far:continue
            for t in (.22,.79):
                self.lathe(base+Z*height*t,[(w*1.09,0),(w*1.09,.105)],12,'dark',box=(803,644,31,13),paint=x<1120)
        rings=[]
        for l,r,v in [(791,867,622),(807,843,606),(801,851,589),(790,884,564)]:
            rings.append([p(x,v,y) for x,y in [(l,.26),(r,.26),(r,.81),(l,.81)]])
        self.loft(rings,'dark',paint=True,box=(822,574,40,24))
        self.tube(p(801,577,.5),p(766,567,.5),.092,7,kind='dark',paint=True)

make(Smith,74)

