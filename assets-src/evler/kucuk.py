from yapi import *

HERBS = [[(933,488),(942,505),(955,560),(962,590),(945,600),(930,625),(912,602),(895,590),(903,560),(922,510)],
         [(988,490),(997,512),(1010,555),(1010,580),(992,620),(982,622),(963,590),(968,550),(980,512)],
         [(1032,500),(1040,520),(1056,560),(1058,590),(1036,605),(1018,600),(1010,580),(1022,530)],
         [(1074,512),(1084,530),(1100,565),(1102,590),(1085,612),(1070,610),(1058,580),(1062,545)]]
STRANDS = 120      # saz şeridinde metre başına piksel: tel kalınlığını belirler

class Cottage(Building):
    camera = Camera(-3300,2000,530,802,(710,482,706))

    donors = [(282,563,48,48),(325,520,48,48),(332,572,44,44),(687,455,46,42),(736,452,44,36),(780,478,42,38),(800,555,44,38),
              (806,600,42,38),(806,655,44,44),(625,568,44,40),(615,615,42,40),(615,664,40,38),(440,762,54,44)]

    def build(self):
        p=self.at
        left,peak,right=[p(u,450)[0] for u in (269,488,850)]
        back=5.95
        self.center=np.array([(left+right)/2,back/2,0])
        self.samples['stone']=[(268,545,31,31),(783,598,37,20),(954,171,25,31),(719,441,29,28),(315,565,27,23),(587,663,31,25)]
        self.group='duvar'
        a,b=X*left,X*right
        c,d=b+Y*back,a+Y*back
        gable=peak+.84
        for i,(l,r) in enumerate([(a,b),(b,c),(c,d),(d,a)]):
            self.wall(l,r,0,3.21,paint=i==0)
            if i in (0,2):
                self.add([l+Z*3.2,r+Z*3.2,X*(peak+(.84 if i else 0))+Y*l[1]+Z*5.96],[(0,1,2)],'mortar',paint=i==0,out=-Y if not i else Y)
            if i:
                self.courses(l,r,3.1,6,11 if i==2 else 9,holes=[(.48*np.linalg.norm(r-l),1.85,.84,.84)])
                self.plank(l+Z*3.16,r+Z*3.16,.24)
                if i==2:
                    top=X*gable+Y*back+Z*5.96
                    run=np.linalg.norm(r-l)
                    slope=lambda u,z:min(u*run/abs(gable-l[0]),(1-u)*run/abs(r[0]-gable))*2.76<z+.3
                    self.courses(l+Z*3.24,r+Z*3.24,2.6,4,11,slope)
                    for end in [l,r]:
                        self.plank(end+Z*3.1+Y*.1,top+Y*.1,.32)
                    self.plank(mix(l,top,.36)+Z*2.05+Y*.12,mix(r,top,.36)+Z*2.05+Y*.12,.21)
                    self.plank(top+Y*.12-Z*.2,X*gable+Y*(back+.12)+Z*3.2,.2)
        self.quoins(c,-X,-Y,3.05)
        self.quoins(d,X,-Y,3.05)
        self.rocks([(280,565,48,54),(281,616,48,54),(286,671,54,52),(318,516,52,52),(332,568,51,54),(315,627,44,53),
                    (361,469,42,41),(395,430,49,32),(446,415,52,24),(495,421,48,27),(531,448,44,42),
                    (419,700,65,46),(439,761,64,63),(480,714,61,53),(571,720,68,62),(618,679,59,65),
                    (615,620,59,54),(624,569,48,49),(627,522,51,43),(651,482,51,50),(685,454,53,48),
                    (735,458,56,48),(778,477,47,47),(795,514,47,47),(799,557,50,46),(802,605,51,48),
                    (806,657,56,56),(798,711,53,52)],-.035)
        self.group='vakif'
        self.stair(p(600,700)[0],p(790,700)[0],2,.425,p(710,707)[2]/2)
        for x,v,w,h in [(254,740,89,83),(323,767,75,47),(508,774,79,63),(761,801,66,51),(895,781,81,43)]:
            pos=p(x,v,-.19)
            pos[2]=0
            self.pebble(pos+Z*h*.003,X,Z,-Y,w*.011,h*.009,.23,paint=x<880)
        self.group='ahsap'
        self.timbers([[(270,560),(268,439),(386,318),(488,153),(576,381)],
                      [(854,684),(847,444),(780,378)],[(411,321),(622,309)]],-.095,.245)
        self.timbers([[(273,506),(325,440),(383,399),(445,380),(521,378)]],-.13,.19)
        self.group='kapi'
        arc=outline([712,539],127,119,20,1,0)
        ring=[(648,707),(776,707),(776,539),*arc[10:][::-1]]
        self.loft([[p(*v,y) for v in ring] for y in (-.055,.06)],'wood',paint=True)
        if not self.far:
            for v in (538,654):
                self.rect(653,v-7,741,v+7,-.087,.048)
            self.hoop(p(749,593,-.13),.143,.024,True)
        self.group='cam'
        circle=outline([454,536],197,201,22,1)
        self.loft([[p(*v,y) for v in circle] for y in (-.06,.07)],'glass',paint=True)
        if not self.far:
            self.hoop(p(454,536,-.118),1.034,.079,True)
            self.timbers([[(422,453),(420,616)],[(473,451),(474,614)],[(376,502),(533,499)],[(375,555),(535,553)]],-.13,.075)
        self.rect(352,633,504,679,-.39,.42)
        self.leaves([(431,610,169,66)],-.34)
        for l,r,angle in [(b,c,pi/2),(c,d,pi),(d,a,-pi/2)]:
            self.copy(['cam'],mover(p(454,536,0),angle,mix(l,r,.48)+Z*1.85,.91))
        self.group='cicek'
        self.leaves([(350,392,78,48),(439,339,124,69),(503,339,56,124),(565,418,96,69),(596,467,69,139),
                     (543,588,57,148),(514,688,68,103)],-.21)
        self.bed(X*(left-.1)-Y*.5,('lavanta',),.95)
        self.clump('gelincik',X*(left+.72)-Y*.62,.9)
        self.clump('papatya',X*(left+1.55)-Y*.6,.95)
        self.clump('karma',X*(right+.12)-Y*.62,.72)
        self.bed(mix(c,d,.8)+Y*.42,('papatya','lavanta','gelincik'),.95)
        self.bed(mix(d,a,.86)-X*.4,('gelincik','lavanta'),.9,Y)
        self.bed(mix(d,a,.2)-X*.4,('lavanta','papatya'),.9,Y)
        self.group='hikaye'
        self.climb(mix(c,d,.9)+Z*.1,X,Y,1.3,3.1)
        self.climb(mix(d,a,.09)+Z*.1,Y,-X,1.1,2.7)
        self.logs(mix(c,d,.17)+X*-.55+Y*.12,X,Y,4,.72)
        self.barrel(mix(d,a,.72)-X*.5,.36,.9)
        self.group='baca'
        self.chimney([(938,1019,1052,35),(938,1020,1051,56),(916,1025,1062,78),
                      (917,1025,1060,109),(910,1020,1054,154),(902,1020,1053,203),(888,1020,1052,257),(888,1020,1052,304),(888,1020,1052,352),(888,1020,1052,398)],3.45,2.91,1)
        self.shed(right,back)
        self.roof(left,peak,right,back)

    def hoop(self,c,r,width,paint):
        if self.far:return
        arc=outline([0,0],2*r,2*r,18,1)
        pts=[c+X*x+Z*z for x,z in arc]
        for a,b in zip(pts,pts[1:]+pts[:1]):
            self.tube(a,b,width,5,kind='dark',paint=paint)

    def shed(self,right,back):
        self.group='sundurma'
        p=self.at
        depth=1.75
        post=p(1150,746,.3)[0]
        # Tezgâhın arkası taş; saz bunun üstüne iner.
        a,b=X*right+Y*depth,X*(post+.35)+Y*depth
        roofline=lambda u,z:z>2.85-1.55*u*u
        self.add([a,b,b+Z*1.36,mix(a,b,.5)+Z*2.5,a+Z*2.9],[(0,1,2,3,4)],'mortar',out=-Y)
        self.courses(a,b,3,6,6,roofline)
        self.add([a+Y*.1,b+Y*.1,b+Y*.1+Z*1.36,mix(a,b,.5)+Y*.1+Z*2.5,a+Y*.1+Z*2.9],[(0,1,2,3,4)],'mortar',out=Y)
        self.courses(b+Y*.1,a+Y*.1,3,6,6,lambda u,z:roofline(1-u,z))
        for y,h in ((.3,1.5),(depth-.05,1.42)):
            foot=X*post+Y*y
            self.plank(foot,foot+Z*h,.27)
        self.plank([post,.22,1.5],[post,depth,1.42],.2)
        arch=[X*right+Y*.3+Z*2.2,X*mix(right,post,.3)+Y*.3+Z*2.86,X*mix(right,post,.7)+Y*.3+Z*2.2,X*post+Y*.3+Z*1.42]
        for u,v in zip(arch,arch[1:]):self.plank(u,v,.2)
        rail=[X*(right+.1)+Y*.34+Z*2.42,X*(right+2.3)+Y*.34+Z*2.3]
        self.tube(*rail,.035,6)
        # Hedefteki dört demet kendi çizgisiyle kesilir; çapraz ikinci yüz yandan da dolu durur.
        for shape in HERBS:
            pts=np.array([p(*v,.34) for v in shape])
            c=pts.mean(0)
            tie=np.array([pts[0][0],.34,rail[0][2]])
            self.tube(tie,pts[0]-Z*.05,.022,5,box=(925,492,12,18))
            for turn in (.35,-.95):
                q=pts-c
                q=c+X*(q[:,:1]*cos(turn))+Y*(q[:,:1]*sin(turn))+Z*q[:,2:]
                n=np.array([sin(turn),-cos(turn),0])
                for k in (1,-1):
                    leaf=self.add(q+n*k*CARD_GAP,[tuple(range(len(shape)))],'moss',pix=shape,out=n*k)
                    leaf.fixed=unit(n*k*.5+Z)
        # Tezgâh ve sepet: hedefteki kalın tahta, dört ayak.
        x0,x1=right+.42,right+2.25
        self.slab([[x0,.18,.72],[x1,.18,.72],[x1,.18,.58],[x0,.18,.58]],Y*.62,'wood',box=(930,697,150,14))
        for x in (x0+.2,x1-.2):
            for y in (.3,.68):self.plank([x,y,0],[x,y,.6],.13)
            self.plank([x,.28,.3],[x,.7,.3],.08)
        self.lathe([x0+1.25,.48,.72],[(.2,0),(.27,.2),(.23,.215)],12,'wood',box=(1024,660,54,18))
        for i in range(3):
            self.card('lavanta',np.array([x0+1.13+.12*i,.48,.84]),X*cos(i)+Y*sin(i),Z+X*(.35*i-.35),.26,.36,-Y,part=(0,0,1,.6))
        self.logs([right+.35,depth+.3,0],Y,X,4,.85)
        self.bed([post+.75,.0,0],('papatya',),.72)

    def lock(self,quad,out,tone,row=1.,both=False,root=(.56,.46,.4)):
        """Bir tutam saz: üstte dolu, altta tek tek biten teller."""
        a,b,c,d=(np.asarray(v,float) for v in quad)
        x,y,w,h=CARDS['saz']
        span=min(w-4,np.linalg.norm(b-a)*STRANDS)
        u=x+2+self.r(0,w-4-span)
        v=y+h*(1-row)
        pix=np.array([[u,v],[u+span,v],[u+span,y+h],[u,y+h]])
        n=unit(out)
        for side in ((1,-1) if both else (1,)):
            q=self.add(np.array([a,b,c,d])+n*side*CARD_GAP*both,[(0,1,2,3)],'straw',out=n*side,soft=1)
            q.uv=(pix/atlas.SIZE)[q.f]
            q.fixed=unit(n+Z*.5) if not both else unit(n*.6+Z)
            q.tint=np.array([root]*2+[[1,1,1]]*2)*tone

    def roof(self,left,peak,right,back):
        p=self.at
        front,rear=-.47,back+.45
        stops=np.array([front,.6,1.5,2.4,3.4,4.4,5.4,rear])
        curve=lambda pts:lambda s:np.array([np.interp(mix(front,rear,s),pts[:,1],pts[:,k]) for k in range(3)])
        spine=np.array([p(489,74,front),p(684,153,2.42),[peak+1.14,rear,6.69]])
        edge=np.array([p(857,409,front),p(1050,449,2.42),[right+.75,rear,3.61]])
        west=np.array([p(193,475,front)+Y*y+Z*z for y,z in ((0,.1),(3,-.06),(rear-front,.04))])
        # Kanadın alt çizgisi hedefin sağ siluetinden: yalnız önde yere iner, arkaya doğru saçağa yükselir.
        low=np.stack([[4.62,4.72,4.56,4.2,3.55,2.85,2.35,1.85],stops,[.42,.5,.86,1.5,2.28,2.92,3.3,3.5]],1)
        spine,edge,west,low=map(curve,(spine,edge,west,low))
        patches=[(.22,.35),(.62,.55),(.8,.2),(.45,.8)]
        for k,(l,r,bend,length) in enumerate([(spine,edge,.24,5.4),(spine,west,.14,5.2),(edge,low,-.42,4.1)]):
            def at(s,t,l=l,r=r,bend=bend,k=k):
                reach=1 if k!=2 else np.clip(np.linalg.norm(r(s)-l(s))/3.6,.05,1)
                return mix(l(s),r(s),t)-Z*(bend*reach*sin(min(t,1)*pi)+.05*sin(s*TAU))
            self.group='saz'
            cols,rows=(7,4) if self.far else (14,6)
            q=self.grid(at,cols,rows,'straw',out=Z,soft=1)
            q.tint=np.full((len(q.p),3),.78)
            normal=lambda s,t:unit(np.cross(at(min(s+.02,1),t)-at(max(s-.02,0),t),at(s,t+.02)-at(s,t-.02)))
            self.group='percem'
            count=8 if self.far else 13
            # Uzakta tutam iridir; ucu eğri biter ve kökü daha az kararır ki kiremit gibi durmasın.
            ragged,root=(.05,(.76,.7,.62)) if self.far else (.015,(.56,.46,.4))
            if k==2:count=5 if self.far else 10
            for j in range(count):
                n=9 if self.far else 24
                for i in range(n):
                    s=(i+self.r(-.2,.2))/n
                    e=s+self.r(1.15,1.6)/n
                    s,e=max(0,s),min(1,e)
                    t=(j+1.05+self.r(-.32,.32))/count
                    if k==2 and np.linalg.norm(low(s)-edge(s))<.5 and j%3:continue
                    up=max(-.01 if k!=2 else -.06,t-1.0/length*(1.25 if self.far else 1))
                    a,b=at(s,up),at(e,up)
                    c,d=at(e,t+self.r(-ragged,ragged)),at(s,t+self.r(-ragged,ragged))
                    nrm=normal((s+e)/2,(up+t)/2)
                    if nrm[2]<0:nrm=-nrm
                    drift=(d-c)*self.r(-.25,.25)
                    # Güneşte altın, öbek öbek morumsu kahve.
                    patch=sin(s*9+k*2)*cos(t*7+s*4)+self.r(-.5,.5)
                    tone=np.array([.8,.66,.68]) if patch>.9 else np.array([.9,.8,.74]) if patch<-.55 else np.ones(3)*self.r(.9,1)
                    self.lock([a+nrm*.015,b+nrm*.015,c+nrm*(.06+self.r(0,.03))+drift,d+nrm*(.06+self.r(0,.03))+drift],nrm,tone,self.r(.86,1),root=root if j or k!=2 else (.95,.9,.85))
            # Saçak: kalın örtünün ağzı ve altından sarkan iki kat tel.
            n=8 if self.far else 24
            down=lambda s:unit(at(s,1)-at(s,.95))
            for layer in range(1 if self.far or k==0 else 2):
                for i in range(n):
                    s,e=i/n,min(1,(i+1.35)/n)
                    lap=down(s)*self.r(.1,.36)+Z*.07*layer
                    a,b=at(s,1)-lap,at(e,1)-lap
                    a,b=(v+unit(normal(s,.97)*np.sign(normal(s,.97)[2]))*(.07-.08*layer) for v in (a,b))
                    fall=unit(down(s)-Z*(.55 if k else .15))*self.r(.6,.86)
                    if k==2:fall*=min(1,(low(s)[2]+.12)/.62)
                    side=np.cross(b-a,fall)
                    side*=1 if side[0]*(-1 if k==1 else 1)>0 else -1
                    self.lock([a,b,b+fall,a+fall],side,np.full(3,.97-.22*layer),.9,True,(.86,.8,.76))
            # Alınlık kenarı: ön ve arkada örtünün kalınlığı ve aşağı taranan teller.
            for s,face in ((0,-Y),(1,Y)):
                if k==2 and s==1:continue
                m=5 if self.far else 36
                self.grid(lambda u,v:at(s,u)-Z*.27*v+face*(.02-.06*v),5 if self.far else 9,1,'straw',out=face,soft=.6)
                for i in range(m):
                    t0,t1=i/m,(i+1.5)/m
                    a,b=at(s,t0)+Z*.05,at(s,min(1,t1))+Z*.05
                    along=unit(b-a)
                    fall=unit(along*self.r(.1,.8)-Z+face*self.r(.02,.3))*self.r(.42,.98)
                    if k==2:fall*=.6*min(1,max(.4,(a[2]-.05)/.8))
                    for layer in range(1 if self.far else 2):
                        self.lock([a+face*(.05-.07*layer),b+face*(.05-.07*layer),b+fall*(1+.12*layer)+face*(.04-.07*layer),a+fall*(1+.12*layer)+face*(.04-.07*layer)],face,np.full(3,self.r(.86,1)-.24*layer),1,True,(.62,.5,.5))
                if self.far:continue
                self.group='kiris'
                for i in range(5):
                    self.plank(at(s,i/5)-Z*.33-face*.13,at(s,(i+1)/5)-Z*.33-face*.13,.17)
                self.group='percem'
            if k!=1 and not self.far:
                self.group='yosun'
                for s,t in (patches if k==0 else [(.3,.35),(.12,.75)]):
                    self.moss(at,normal,s,t)
        self.group='mahya'
        ridge=[spine(s)+Z*.1 for s in (0,.45,1)]
        ridge[0]-=unit(ridge[1]-ridge[0])*.3
        for a,b in zip(ridge,ridge[1:]):
            self.tube(a,b,.15,8,paint=True)
            self.tube(a-Z*.17-X*.1,b-Z*.17-X*.1,.1,6)
            if self.far:continue
            for s in (.14,.72):
                for offset in (-.055,.055):
                    c=mix(a,b,s)-Z*.05+Y*offset
                    ring=[c+X*x+Z*z for x,z in outline([0,0],.42,.52,10,1)]
                    for u,v in zip(ring,ring[1:]+ring[:1]):
                        self.tube(u,v,.045,4,box=(500,58,20,8))

    def moss(self,at,normal,s,t):
        for i in range(48):
            a,q=self.r(0,TAU),sqrt(self.r(0,1))
            u,v=np.clip(s+.075*q*cos(a),0,1),np.clip(t+.09*q*sin(a),0,1)
            c=at(u,v)
            n=normal(u,v)
            n=n if n[2]>0 else -n
            side=unit(np.cross(n,Z)+n*.1)
            down=np.cross(side,n)
            k=self.r(.055,.125)
            x,y,w,h=SWATCH['moss'][:4]
            x,y=x+self.r(16,w-16),y+self.r(18,h-18)
            pix=np.array([[x,y-16],[x+13,y],[x+7,y+15],[x-8,y+15],[x-13,y]])/atlas.SIZE
            pts=[c+n*(.115+self.r(0,.035))+k*(side*g+down*h) for g,h in [(0,-1),(.9,-.1),(.55,1),(-.5,1.05),(-.9,0)]]
            q=self.add(pts,[(0,1,2,3,4)],'moss',out=n,soft=.9)
            q.uv=pix[q.f]

make(Cottage,76)
