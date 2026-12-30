from cati import *

class Inn(Tiled):
    moving='tabela'
    camera=Camera(-5200,1940,520,817,(700,577,754))
    tiles=[[(606,244),(630,246),(612,270),(583,264)],[(566,242),(588,243),(570,272),(543,266)],[(694,237),(712,238),(692,268),(668,262)],
           [(728,238),(748,240),(722,268),(693,266)],[(868,230),(886,232),(868,264),(841,258)],[(925,235),(942,236),(922,262),(901,256)],
           [(958,216),(978,226),(960,262),(930,250)],[(750,190),(768,191),(748,214),(728,214)],[(715,208),(732,210),(712,238),(688,230)],
           [(975,152),(998,158),(985,178),(968,178)],[(972,180),(996,185),(980,215),(950,212)],[(800,244),(818,244),(808,264),(793,262)]]
    donors=[(895,657,82,44),(878,612,38,42),(1020,562,28,40),(1013,590,22,34),(1084,648,30,28),(1068,672,30,32),(1048,697,28,32),(1104,620,36,30),
            (1005,765,50,44),(1092,680,22,26),(1118,668,20,28),(1189,623,22,36),(1189,665,22,34),(1160,562,34,34)]
    field=[(765,111),(957,107),(883,256),(698,264)]
    cap_box=(610,60,19,12)
    cover=[(579,122,687,232),(753,115,861,233),(973,40,1053,162)]

    def build(self):
        p=self.at
        self.samples['stone']=[(427,627,22,21),(862,646,31,19),(899,698,20,24),(596,663,18,21),(967,74,17,18),(551,559,24,15)]
        self.group='temel'
        a,b=[p(x,475)*[1,1,0] for x in (422,939)]
        back=6.11
        c,d=b+Y*back,a+Y*back
        self.center=(a+c)/2
        floor=3.75
        eave=6.32
        extra=.31
        offsets=[-X-Y,X-Y,X+Y,-X+Y]
        lower=[a,b,c,d]
        upper=[pt+v*extra for pt,v in zip(lower,offsets)]
        for i in range(4):
            l,r=lower[i],lower[(i+1)%4]
            s,t=upper[i],upper[(i+1)%4]
            self.wall(l,r,0,floor,paint=i==0,nx=3 if self.far else 8,ny=2 if self.far else 4)
            self.wall(s,t,floor,eave,'plaster',paint=i==0,nx=3 if self.far else 8,ny=2 if self.far else 4)
            if i==1:
                self.plank(s+Z*floor,mix(s,t,.54)+Z*floor,.58,.28)
            else:self.plank(s+Z*floor,t+Z*floor,.71,.28,paint=i==0)
            if i!=1 and not self.far:self.plank(s+Z*(floor+.19),t+Z*(floor+.19),.32,.124,paint=i==0)
            self.plank(s+Z*eave,t+Z*eave,.34,.25,paint=i==0)
            self.plank(s+Z*floor,s+Z*eave,.22,paint=i==0)
            if i:
                run=np.linalg.norm(r-l)
                self.courses(l,r,floor,6,9,lambda u,z:i==1 and u<.79 and z<2.6,holes=[(run*u,1.98,.92,.76) for u in (.27,.76)] if i!=1 else ())
                # Çatkı: pencereler arasındaki bölmelerde hedefteki çaprazlar, saçak altında dirsekler.
                bays=((.285,.365),(.635,.715)) if i!=1 else ((.335,.49),)
                side=unit(np.cross(t-s,Z))
                for u,v in (() if self.far else bays):
                    foot,head=mix(s,t,u),mix(s,t,v)
                    for e in (foot,head):
                        self.plank(e+Z*floor,e+Z*eave,.19)
                        self.plank(e+Z*(eave-.78)+side*.06,e+Z*(eave-.05)+side*.5,.19)
                    self.plank(foot+side*.03+Z*(floor+.14),head+side*.03+Z*(eave-.14),.15)
                    if i!=1:self.plank(head+side*.01+Z*(floor+.14),foot+side*.01+Z*(eave-.14),.15)
            for u in (() if self.far else (.07,.29,.71,.94)):
                v=mix(l,r,u)
                n=unit(np.cross(r-l,Z))
                self.plank(v+Z*(floor-.85),v+Z*(floor-.09)+n*.51,.21,paint=i==0)
        self.group='kapi'
        self.rect(625,622,781,756,-.068,.14)
        arc=outline([701,647],158,143,22,1)
        self.loft([[p(*v,y) for v in arc] for y in (-.073,.08)],'wood',paint=True)
        self.rocks([(603,737,42,48),(601,692,37,42),(606,650,36,37),(616,615,33,37),
                    (639,583,36,42),(667,566,36,36),(700,556,39,36),(735,563,35,33),(767,577,34,36),
                    (787,603,36,31),(797,634,35,28),(797,665,34,30),(800,698,39,33),
                    (433,630,42,53),(461,583,32,35),(490,571,39,28),(527,577,38,28),
                    (571,628,38,39),(562,670,37,37),(853,667,42,51),(889,610,61,54),
                    (883,664,59,49),(893,717,62,58),(919,765,48,40),(434,692,47,44),(486,723,54,39)],-.054)
        self.stair(p(610,700)[0],p(809,700)[0],3,.41,p(700,754)[2]/3)
        for x in (583,812):
            self.timbers([[(x+10,558),(x+4,542),(x-5,550),(x,573)]],-.213,.051,kind='dark')
            self.panel([(x-15,587),(x+14,587),(x+10,615),(x-10,615)],-.386,.28,kind='dark',glow=1)
            for v,w in [(580,39),(618,23)]:
                self.rect(x-w/2,v-4,x+w/2,v+4,-.405,.32,kind='dark')
        self.group='cam-alt'
        self.frame(492,631,63,75,-.15,bars=([488,500,513],[624,648]),tray=(449,678,522,697))
        self.group='cam'
        self.frame(470,359,60,85,-.353,bars=([473],[340,370]),tray=(429,412,506,434))
        self.frame(870,354,61,84,-.353,bars=([872],[336,362]),tray=(832,402,900,424))
        self.group='orta'
        self.frame(653,353,52,89,-.36,False,bars=([650],[339,365]))
        self.frame(711,353,53,89,-.36,False,bars=([711],[337,364]))
        for i in (1,2,3):
            s,t=upper[i],upper[(i+1)%4]
            l,r=lower[i],lower[(i+1)%4]
            if i!=1 and not self.far:
                self.copy(['cam'],mover(p(671,355,-.353),i*pi/2,mix(s,t,.5)+Z*5.15,.93))
                self.copy(['orta'],mover(p(682,353,-.36),i*pi/2,mix(s,t,.5)+Z*5.11))
                for u in (.27,.76):
                    self.copy(['cam-alt'],mover(p(492,631,-.15),i*pi/2,mix(l,r,u)+Z*2.06))
        if not self.far:
            self.copy(['cam-alt'],mover(p(492,631,-.15),pi/2,upper[1]+Y*1.41+Z*4.97,.82))
        else:
            for i in (2,3):
                c0,c1=upper[i],upper[(i+1)%4]
                for u in (.24,.73):
                    pos=mix(c0,c1,u)+Z*5.1
                    face=[pos+unit(c1-c0)*x+Z*z+unit(np.cross(c1-c0,Z))*.06 for x,z in [(-.63,.59),(.63,.59),(.63,-.81),(-.63,-.81)]]
                    self.add(face,[(0,1,2,3)],'wood',pix=[[413,318],[526,318],[526,436],[413,436]],out=np.cross(c1-c0,Z))
        self.group='balkon'
        self.rect(510,458,813,479,-1.37,1.15)
        self.rect(522,395,798,411,-1.39,.17)
        for x in range(524,800,30):
            self.rect(x-7,399,x+7,462,-1.36,.133)
        for x in (522,791):
            self.panel([(x,398),(x+22,412),(x+22,474),(x,459)],-1.31,.9)
        self.timbers([[(537,481),(559,516)],[(616,483),(638,532)],[(703,485),(726,532)],[(774,476),(803,529)]],-.58,.205)
        self.leaves([(568,392,63,81),(573,445,37,87),(747,376,71,73)],-1.46)
        self.roof(back)
        self.steps(b,back)
        self.sign()
        self.group='bahce'
        for x in (552,839):
            top=p(x,795,-.425)*[1,1,0]
            self.barrel(top,.47,.76)
            self.clump('gelincik',top+Z*.6-X*.08,.72)
            if not self.far:self.clump('papatya',top+Z*.6+X*.16-Y*.18,.6)
        self.bed(a-X*.1-Y*.3,('lavanta','papatya'),.95)
        self.bed(b+X*2.15+Y*.55,('gelincik','lavanta'),1.1,Y,.6)
        self.clump('papatya',b+X*2.1+Y*3.1,.9)
        self.bed(mix(c,d,.04)+Y*.42,('gelincik','lavanta','papatya'),.9)
        self.bed(mix(c,d,.8)+Y*.42,('papatya','lavanta'),.9)
        self.bed(mix(d,a,.12)-X*.4,('lavanta','gelincik'),.9,Y)
        self.bed(mix(d,a,.72)-X*.4,('papatya','gelincik','lavanta'),.9,Y)
        self.group='hikaye'
        if not self.far:
            self.barrel(mix(c,d,.41)+Y*.5,.38,.98)
            self.barrel(mix(c,d,.54)+Y*.46,.33,.8)
            self.logs(mix(c,d,.95)-X*.2+Y*.12,X,Y,3,.72)
            self.ladder(mix(d,a,.52)-X*.95,Y,X*.62,3.55)
        self.group='sarmasik'
        self.climb(upper[1]+Y*.42+Z*3.85,Y,X,.85,2.3)
        self.climb(b+Y*.55+Z*1.3,Y,X,.9,2.2)
        self.climb(b+X*1.68+Y*4.5+Z*.1,Y,X,1.0,2.7)
        self.climb(mix(c,d,.985)+Z*.1,X,Y,.8,3.4)
        self.climb(mix(d,a,.02)+Z*.1,Y,-X,1.0,3.5)

    def sign(self):
        p=self.at
        self.group='aski'
        self.timbers([[(285,426),(419,437)],[(341,432),(390,484)]],-.67,.17)
        self.pivot=p(332,442,-.68)
        self.group=self.moving
        for x in (311,353):
            self.tube(p(x,433,-.67),p(x,503,-.67),.04,6,kind='dark',paint=True)
        edge=[(287,504),(304,493),(330,483),(353,487),(374,502),(372,555),(364,571),
              (347,580),(332,592),(312,584),(286,564)]
        q=self.loft([[p(*t,y) for t in edge] for y in (-.79,-.603)],'wood',paint=True)
        q.uv=uv(np.array(edge*2))[q.f]
        if not self.far:
            self.timbers([edge+[edge[0]]],-.791,.054)

    def roof(self,back):
        self.group='cati'
        p=self.at
        front=-.91
        peak=p(479,33,front)
        main=p(792,110,3.11)
        tip=p(990,83,3.11)
        l=p(283,287,front)
        joint=p(567,272,front)
        r=p(967,259,front)
        last=Y*(back+.73)
        left,right,mid=[t*X+last+Z*6.43 for t in (l,r,joint)]
        self.slope(peak,main,l,left,10,7,.29,False)
        self.slope(peak,main,joint,joint+Y*.06,10,7,.15)
        self.slope(main,tip,joint,r,17,8,.16)
        self.slope(main,tip,mid,right,11,7,.17,False)
        self.slope(main-X*.05,main,left,mid,8,7,.15,False)
        self.slope(tip,tip+X*.09,r,right,9,7,.16,False)
        self.add([p(323,286,-.51),p(480,60,-.51),p(593,283,-.51)],[(0,1,2)],'plaster',out=-Y,paint=True)
        self.timbers([[(312,284),(482,52),(578,261)],[(433,272),(435,150)],[(526,260),(525,128)]],-.52,.162)
        self.frame(489,189,44,52,-.54,False,False,bars=([491],[190]))
        self.group='cumba'
        for x,y,u,bars,tray in ((642,113,650,([650],[193]),(606,222,681,240)),(815,97,821,([824],[189]),(775,222,857,240))):
            at=.014
            peak=p(x,y,at)
            self.rect(x-40,y+49,x+48,239,at,1.69,kind='plaster')
            self.add([p(x-51,y+56,at),peak,p(x+59,y+56,at)],[(0,1,2)],'plaster',out=-Y,paint=True)
            self.frame(u,192,42,47,at,False,bars=bars,tray=tray)
            for k in (-1,1):
                edge=p(x+k*65,y+67,at-.16)
                self.slope(peak,peak+Y*1.92,edge,edge+Y*1.92,4,3,.05,k>0)
        self.group='baca'
        self.chimney([(966,1033,1063,19),(966,1034,1065,37),(963,1038,1068,45),(962,1037,1067,64),
                      (965,1046,1067,97),(967,1047,1071,131),(963,1047,1071,169),(968,1048,1073,212),(969,1048,1073,248),(969,1048,1073,285)],2.55,6.21,1.08)

    def steps(self,b,back):
        self.group='merdiven'
        end=b+X*1.68
        n=11
        run,rise=.391,.268
        first=-.92
        top=n*rise
        for i in range(n):
            y=first+i*run
            h=(i+1)*rise
            l=b+Y*y
            r=end+Y*y
            samples=[(906,760,38,12),(888,784,44,12),(938,708,34,10),(1018,705,28,10),(958,735,38,12)]
            self.slab([l+Z*h,r+Z*h,r,l],Y*(run+.01),'mortar',box=samples[i%5])
            if not self.far:
                middle=mix(l,r,self.r(.38,.61))
                for j,(a,b1) in enumerate(((l,middle),(middle,r))):
                    self.block([a+Z*h,b1+Z*h,b1+Z*(h-rise),a+Z*(h-rise)],Y*run,box=samples[(i+2*j)%5],bulge=.041)
        start=first+n*run
        a=end+Y*start
        self.courses(end+Y*first,a,top,6,9,lambda u,z:z>(int(u*n)+1)*rise-.13,big=.15)
        u=back-.21
        self.loft([[v+Z*z for v in (a,end+Y*u,b+Y*u,b+Y*start)] for z in (0,top)],'mortar')
        self.courses(a,end+Y*u,top,5,4)
        self.courses(end+Y*u,b+Y*u,top,5,3)
        for k in range(6):
            c=b+Y*(start+.2)+Z*(top+.011)
            self.plank(c+Y*k*.38,c+X*1.71+Y*k*.38,.39,.086)
        for t in (0,4,8,11):
            c=end+Y*(first+t*run)+Z*((t+1)*rise)
            self.plank(c-Z*.29,c+Z*.94,.23,box=(1011,680,12,57))
        self.plank(end+Y*first+Z*(rise+.92),a+Z*(top+1.15),.174,box=(1012,676,12,58))
        self.plank(a+Z*(top+1.15),end+Y*u+Z*(top+1.15),.16)
        for y in (start,u):
            c=end+Y*y
            self.plank(c+Z*top,c+Z*5.01,.148)
        self.slope(b+Y*(start-1.1)+Z*5.92,b+Y*back+Z*5.92,end+Y*(start-1.1)+Z*4.97,end+Y*back+Z*4.97,7,5,.09,False)
        entrance=b+X*.39
        self.wall(entrance+Y*start,entrance+Y*back,top,5.73,'wood')
        for j in range(6):
            foot=entrance+X*.09+Y*(start+.56+j*.224)+Z*top
            self.plank(foot,foot+Z*DOOR,.174,.233,box=(654,650,13,67))
        for y in (start+.4,u-.43):
            self.plank(entrance+X*.15+Y*y+Z*top,entrance+X*.15+Y*y+Z*(top+DOOR),.16)
        self.plank(entrance+X*.15+Y*(start+.4)+Z*(top+DOOR),entrance+X*.15+Y*(u-.43)+Z*(top+DOOR),.17)

make(Inn,74)

