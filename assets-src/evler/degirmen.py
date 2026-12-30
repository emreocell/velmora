from cati import *

class Mill(Tiled):
    camera=Camera(-3400,2010,485,822,(833,578,729))
    tiles=[(709,209,28,26),(746,203,21,26),(816,188,27,37),(858,207,22,21),(886,211,24,18),(823,141,20,24),
           (807,140,22,38),(782,168,20,48),(832,192,20,40),(778,138,22,22)]
    moving='kanat'
    donors=[(792,350,52,46),(762,311,40,38),(794,392,46,36),(772,596,32,34),(796,571,38,34),(830,560,44,36),(768,632,38,34),
            (771,668,32,34),(731,693,44,38),(890,667,32,36),(891,697,32,28),(760,273,40,36)]
    KINDS=('gelincik','papatya','lavanta','karma')
    def sails(self):
        self.group=self.moving
        self.pivot=self.at(570,244,-1.91)
        p=lambda x,v:self.at(x,v,self.pivot[1])
        # Tahta seren çizgisi ve dikiş, yamanın köşeleri gerilmiş beze bağlı.
        for a,b,c,d in [
          ((554,211),(481,15),(404,115),(536,222)),
          ((589,211),(709,17),(789,111),(606,231)),
          ((603,261),(751,378),(657,443),(583,277)),
          ((547,276),(445,469),(382,356),(532,258))]:
            l,r,e,f=[p(*t) for t in (a,b,c,d)]
            for start,end in [(l,r),(r,e),(e,f)]:
                self.tube(start,end,.105,5 if self.far else 8,paint=True)
            def cloth(u,v):
                return mix(mix(l,r,u),mix(f,e,u),v)+Y*(.073-.19*sin(pi*v)*sin(pi*u)+.03*sin(v*11+u*6))
            self.grid(cloth,3 if self.far else 9,2 if self.far else 6,'plaster',out=-Y,paint='all',soft=1)
            if self.far:continue
            for t in (.19,.44,.72,.95):
                for v in (0,1):
                    m=cloth(t,v)-Y*.07
                    along=unit(r-l if v==0 else e-f)
                    self.tube(m-along*.049,m+along*.049,.145,7,kind='straw',paint=True)
            for i in range(11):
                t=self.r(.11,.94)
                m=cloth(t,1)
                self.add([m,m+X*.06,m-Z*self.r(.07,.33)],[(0,1,2)],'straw',out=-Y,paint='all')
        hub=self.pivot
        self.tube(hub+Y*.165,hub-Y*.19,.48,18,paint=True)
        self.tube(hub-Y*.19,hub-Y*.29,.28,14,paint=True)
        if not self.far:
            for a in np.arange(10)*TAU/10:
                m=hub+.375*(X*cos(a)+Z*sin(a))
                self.tube(m-Y*.178,m-Y*.231,.044,5,kind='dark')
        self.group='mil'
        # Göbeğin arkası: bilezik, mil kirişi, altında yatak ve duvara basan payanda.
        self.tube(hub+Y*.17,hub+Y*.42,.37,10 if self.far else 16)
        self.plank(hub+Y*.3,hub+Y*3.3,.5,pieces=3)
        self.plank(hub+Y*.95-Z*.45,hub+Y*3.3-Z*.45,.4)
        self.plank(hub+Y*1.1-Z*.6,hub+Y*2.72-Z*1.95,.3)
        if not self.far:
            for y in (.85,1.75):self.plank(hub+Y*y-Z*.68,hub+Y*y+Z*.3,.6,.12,kind='dark')

    def build(self):
        p=self.at
        self.samples['stone']=[(771,311,19,14),(799,306,16,18),(780,348,24,19),(787,380,26,24),(810,392,13,12),(836,550,13,16),(798,359,16,12)]
        self.center=p(783,500,3.39)*[1,1,0]
        self.base=3.59
        def radial(a):
            return X*sin(a)-Y*cos(a)
        def radius(z):
            return self.base-.088*z
        self.group='kule'
        windows=[(2.37,[2.03,3.4,4.74]),(5.62,[-.47,1.07,2.65,4.31]),(7.2,[.91,3.81])]
        n=22 if self.far else 42
        levels=[0,1.26,4.42,8.28]
        rings=[[self.center+radial(t*TAU/n)*radius(z)+Z*z for t in range(n)] for z in levels]
        self.loft(rings,'mortar',soft=.97)
        if not self.far:
            seam=2.49                                  # örgünün dikişi sarmaşığın altında kalır
            around=TAU*(self.base-.3)
            def wrap(u,z,frame=False):
                a=seam+u/around*TAU
                return (radial(a+pi/2),Z,radial(a)) if frame else self.center+radial(a)*radius(z)+Z*z
            place=lambda a:(a-seam)%TAU/TAU*around
            holes=[(place(a),z-.12,.92*k,.72*k) for z,angles in windows for a in angles for k in [.96 if z<7 else .71]]
            holes+=[(place(.708),1.2,.96,1.42),(place(0),2.55,.98,.82)]
            self.courses(Z*0,X*around,7.8,13,31,at=wrap,holes=holes)
        self.group='kapi'
        y=-.21
        self.rect(784,609,878,731,y,.38)
        if not self.far:
            self.timbers([[(789,626),(850,622)],[(789,701),(850,694)]],y-.065,.065,kind='dark')
        self.rocks([(770,707,34,47),(769,670,36,39),(770,635,36,33),(776,602,31,36),(797,578,35,32),
                    (832,559,43,34),(868,570,39,36),(892,603,25,33),(893,635,29,29),(895,682,32,46),(896,719,29,34)],y-.15)
        arc=outline([832,621],94,85,16,1)
        self.loft([[p(*a,d) for a in arc] for d in [y-.01,y+.26]],'wood',paint=True)
        self.stair(p(760,729,y)[0],p(933,729,y)[0],4,.411,p(830,729,y)[2]/4,y)
        self.timbers([[(890,552),(904,549),(918,578)]],y-.1,.056,kind='dark')
        self.rect(906,586,928,615,y-.2,.24,glow=1)
        self.rect(902,578,931,587,y-.21,.26,kind='dark')
        door=p(831,729,y)*[1,1,0]
        turn=mover(door,.708,self.center+radial(.708)*3.59)
        for part in self.parts:
            if part.group=='kapi':part.p=turn(part.p)
        self.group='cam'
        self.frame(663,623,61,75,-.062,bars=([673],[620]),tray=(626,666,696,687))
        if self.far:
            self.parts=[q for q in self.parts if q.kind!='moss']
        for z,angles in windows:
            for a in angles:
                c=self.center+radial(a)*(radius(z)+.225)+Z*z
                self.copy(['cam'],mover(p(663,623,-.062),a,c,.96 if z<7 else .71))
        self.group='balkon'
        height=4.46
        width=4.17
        posts=16 if self.far else 20
        beam=lambda:(self.rng.choice([642,668,694,800,832]),504,60,12)
        for z,w,h in [(height,.22,.31),(height+.68,.17,.18)]:
            count=12 if self.far else 30
            for i in range(count):
                a,b=radial(TAU*i/count),radial(TAU*(i+1)/count)
                self.plank(self.center+a*width+Z*z,self.center+b*width+Z*z,w,h,box=beam())
        for i in range(posts):
            a,b=radial(TAU*i/posts),radial(TAU*(i+1)/posts)
            foot=self.center+Z*height
            self.add([foot+a*width,foot+b*width,foot+b*2.95,foot+a*2.95],[(0,1,2,3)],'wood',out=Z,grain=a)
            self.plank(foot+a*width-Z*.1,foot+a*width+Z*.87,.26,box=(632,446,17,50))
            if not self.far or i%2==0:self.plank(foot+a*3.94,foot+a*3.07-Z*.99,.197)
            if self.far:continue
            self.plank(foot+a*4.17-Z*.12,foot+a*2.84-Z*.12,.18)
            if i%4==1:
                self.plank(foot+a*3.98+Z*.26-(b-a),foot+a*3.98+Z*.26+(b-a),.47,.38)
                self.bed(foot+a*3.98+Z*.4,(self.KINDS[i//4%4],self.KINDS[(i//4+1)%4]),.62,unit(b-a),.75)
        if not self.far:
            for j in range(16):
                m=self.center+radial((j+.5)*TAU/16)*3.66+Z*height
                self.plank(m-radial((j+.5)*TAU/16)*.72,m+radial((j+.5)*TAU/16)*.55,.76,.109)
            for a in (.52,1.02,-.28):
                c=self.center+radial(a)*4.05+Z*height
                side=radial(a+pi/2)
                self.plank(c+Z*.21-side*.46,c+Z*.21+side*.46,.42,.37)
                self.bed(c+Z*.36,('gelincik','papatya'),.62,side,.75)
        self.group='cati'
        ridge=11.37
        eave=8.27
        self.lathe(self.center,[(3.21,eave-.1),(3.27,eave),(.22,ridge)],32,'wood')
        self.lathe(self.center,[(.39,ridge),(.47,ridge+.216),(.39,ridge+.29)],12,'wood')
        # Saçak altı: kapalı tahta tavan, halka kiriş ve payanda başları.
        n=9 if self.far else 28
        for i in range(n):
            a,b=radial(TAU*i/n),radial(TAU*(i+1)/n)
            under=self.center+Z*(eave-.13)
            q=self.add([under+a*3.37,under+b*3.37,under+b*2.7,under+a*2.7],[(0,1,2,3)],'wood',out=-Z,grain=a)
            q.fixed=unit(a-Z*.2)                      # yansıyan ışık: tavan kararmaz
            self.plank(self.center+a*3.03+Z*(eave-.33),self.center+b*3.03+Z*(eave-.33),.3,.34,box=(self.r(690,860),237,60,14))
            if self.far or i%2:continue
            self.plank(self.center+a*2.7+Z*(eave-.66),self.center+a*3.3+Z*(eave-.66),.34,.36,box=(792,250,20,22))
        self.lathe(self.center,[(.24,11.56),(.09,11.89),(.17,12.02),(.067,12.3)],10,'wood',paint=True)
        rows=5
        for j in range(rows):
            v=j/rows
            count=12 if self.far else 16+7*j
            for i in range(count):
                def tile(s,t):
                    return self.center+radial((s+i)*TAU/count+.23*j)*(.23+3.16*t)+Z*mix(ridge,eave,t)
                low=v+.21
                a,b,c,d=tile(0,v),tile(1,v),tile(1.06,low),tile(0,low)
                x,v0,w,h=self.tiles[(i+j*3)%len(self.tiles)]
                if self.far:
                    self.add([a,b,c,d],[(0,1,2,3)],'under',out=Z,pix=[(x,v0),(x+w,v0),(x+w,v0+h),(x,v0+h)])
                else:
                    q=self.tile(d,c,b,a,unit(radial(i*TAU/count+.23*j)+Z),.061,across=3,skirt=False,box=(x,v0,w,h))
                    pix=[[x+w*t,v0+v*h] for v in (0,1,.91) for t in np.linspace(0,1,4)]
                    mid=self.camera.project(q.p.mean(0))
                    facing=unit(radial((i+.5)*TAU/count+.23*j)+Z)@unit(self.camera.eye-q.p.mean(0))
                    if 789<mid[0]<939 and mid[1]<236 and j>0 and facing>.5:
                        pix=self.camera.project(q.p)
                    q.uv=uv(pix)[q.f]
        self.sails()

        self.group='teker'
        wheel=p(587,735,-.39)
        wheel[2]=.97
        ring=[wheel+X*x+Z*z for x,z in outline([0,0],1.9,1.83,12 if self.far else 20,1)]
        for i,(a,b) in enumerate(zip(ring,ring[1:]+ring[:1])):
            self.plank(a,b,.158,paint=True)
            if i%2==0:self.plank(wheel,a,.079,paint=True)
        self.tube(wheel-Y*.223,wheel+Y*.29,.176,9,paint=True)
        self.group='cuval'
        for angle,dist,w,h in [(1.55,3.98,.61,2.23),(1.19,3.99,.61,1.91),(1.34,4.66,.53,1.38)]:
            c=self.center+radial(angle)*dist
            obj=self.lathe(c,[(w*.79,0),(w,h*.32),(w*.84,h*.72),(w*.34,h*.91),(w*.49,h)],
                       5 if self.far else 12,'straw',box=(948,680,25,41))
            side=(obj.p-c)@self.camera.r
            side/=np.maximum(np.linalg.norm((obj.p-c)[:,:2],axis=1),1e-6)
            obj.uv=uv(np.stack([951+19*side,738-92*obj.p[:,2]/h],-1))[obj.f]
            if not self.far:
                self.lathe(c+Z*.91*h,[(w*.42,-.05),(w*.41,.044)],12,'wood')
                for i in range(9):
                    d=radial(i*TAU/9)
                    self.tube(c+Z*h*.91+d*w*.32,c+Z*h+d*w*.6,.062,5,kind='straw',box=(947,680,39,29))
        self.group='sarmasik'
        for angle,z,h in ((-.95,.1,4.1),(2.49,.1,4.2),(4.06,.1,3.6),(1.75,4.6,3),(5.05,4.6,2.7)):
            self.climb(self.center+radial(angle)*radius(z)+Z*z,radial(angle+pi/2),radial(angle),1.15,h,taper=.088)
        # Arka duvarda dayalı merdiven, odun ve fıçı.
        self.group='hikaye'
        a=4.95
        if not self.far:self.ladder(self.center+radial(a)*4.25,radial(a+pi/2),-radial(a)*.42,3.95)
        a=3.87
        self.logs(self.center+radial(a)*3.5-radial(a+pi/2)*.4,radial(a+pi/2),radial(a),3,.8)
        a=3.0
        self.barrel(self.center+radial(a)*3.98,.36,.92)
        self.group='ot'
        if not self.far:
            for a in np.linspace(.18,1.81,19):
                if .43<a<1:continue
                c=self.center+radial(a)*self.r(3.57,4.39)
                self.pebble(c+Z*.21,radial(a+pi/2),Z,radial(a),.61,.49,.28)
            for a in (.3,1.75):
                self.bed(self.center+radial(a)*4.3,('lavanta','papatya'),.85,radial(a+pi/2))
        for i in range(13):
            if i in (1,2,3,8) or self.far:continue
            a=TAU*i/13
            kinds=[self.KINDS[(i+k*(1+i%2))%3] for k in range(2+i%2)]
            self.bed(self.center+radial(a)*(self.base+.36),kinds,.92,radial(a+pi/2),.52)

make(Mill,82)

