from math import sin, cos, pi
import numpy as np
from halk.ag import rgb
from cirak import GOVDE, PACA, cizme_h, AYAK_X, AYAK_Z
from kemik import PARMAK
from boya import HAIR, COAT, STITCH, LEATHER, BOOT, LEAF, WOOL, WAVE, ASH, METAL, STRIPE, LINEN, LAPEL

GOLD, BELT, DARK, CREAM = 'e2ab59','74402a','392836','f5d6a6'
SIDES = [(-1,'L'),(1,'R')]


def legs(m,p,sign,b):
    shin,leg,foot = 'shin'+b,'leg'+b,'foot'+b
    boot = .277 if p.id in ('pelda','tibb','darro','vessa','bako') else .363
    x = sign*.124
    rows,bones = [],[]
    for y,outer,inner,front,back in PACA[1::2]:
        h = np.interp(y,[.27,.35,.495,.94],[boot-.016,boot+.065,.491,.94])
        span = (outer-inner)*(.64 if m.woman else .69)
        rows.append((h,span,(back-front)*.59,sign*(outer+inner)*.58,-(back+front)*.5))
        bones.append((leg,shin,np.clip((.544-h)/.134,0,1)))
    m.drape(rows,'564043' if p.folk!='wavear' else '453847',bones,LEATHER,12,fold=.058)
    angles = np.linspace(-pi,pi,15)*sign
    def ring(y,extra=0):
        q = cizme_h(angles,y,extra)-[AYAK_X,0,AYAK_Z]
        q *= [1.14*sign,1,-1.19]
        q[:,0] += x
        q[:,1] = np.interp(y,[0,.11,.302],[0,.126,boot])
        return q
    upper = [.302,.235,.18,.134,.111,.091,.073,.055,.041,.029,.02]
    m.grid(np.stack([ring(h) for h in upper]),'663832',[shin]*3+[(shin,foot,.5)]+[foot]*7,BOOT)
    sole = np.stack([ring(.029),ring(.026,.006),ring(.006,.006),ring(0,.003),ring(0)])
    sole[-1,:,0] = x
    sole[-1,:,2] = .036
    m.grid(sole,'382635',foot,LEATHER)
    m.drape([(boot+.011,.048,.049,x),(boot+.016,.071,.074,x),
             (boot-.034,.068,.066,x),(boot-.036,.057,.058,x)],'854832',shin,LEATHER,12,bias=.012)


def hand(m,p,sign,b):
    bone = 'hand'+b
    x = sign*.27
    if sign<0:
        m.drape([(.823,.024,.031,x,.039),(.779,.026,.039,x-.008,.041),
                 (.749,.029,.045,x-.014,.047),(.712,.026,.04,x-.015,.049),
                 (.689,.016,.029,x-.014,.052),(.687,.002,.002,x-.012,.054)],p.skin,bone,n=11)
        for i,(_,_,_,_,radius,_) in enumerate(PARMAK):
            y = .749-i*.018
            r = 1.37*radius
            m.sweep([(x-.023,y,.047,r),(x-.026,y,.076,r),(x-.016,y,.094,r),
                     (x+.006,y-.003,.096,r*.92),(x+.021,y-.005,.081,r*.8),
                     (x+.023,y-.007,.075,.002)],p.skin,bone,n=6)
        m.sweep([(x,.776,.038,.016),(x+.021,.767,.053,.014),
                 (x+.028,.75,.076,.013),(x+.019,.737,.094,.01),
                 (x+.014,.734,.098,.003)],p.skin,bone,n=7)
        return
    m.drape([(.837,.024,.028,x,.036),(.797,.025,.031,x,.042),
             (.76,.026,.044,x+sign*.008,.05),(.724,.019,.042,x+sign*.012,.055),
             (.714,.01,.031,x+sign*.011,.056)],p.skin,bone,n=10)
    for _,offset,start,lengths,radius,spread in PARMAK:
        z = .055-offset*1.18
        r = radius*1.29
        y = .812-start
        rows = [(x+sign*.012,y+.021,z,r*1.14)]
        for i,segment in enumerate(lengths):
            angle = (.06,.26,.58)[i]
            xx = rows[-1][0]-sign*sin(angle)*segment
            y -= cos(angle)*segment
            z -= spread*segment
            rows.append((xx,y,z,r*(1-.105*i)))
        rows.append((xx-sign*.002,y-.004,z,.001))
        m.sweep(rows,p.skin,bone,n=6)
    m.sweep([(x,.784,.062,.017),(x-sign*.018,.759,.082,.016),
             (x-sign*.026,.735,.094,.013),(x-sign*.025,.712,.094,.009),
             (x-sign*.022,.708,.09,.002)],p.skin,bone,n=7)


def arms(m,p,sign,b,tile):
    arm,fore = 'arm'+b,'fore'+b
    rolled = p.id in ('rukka','ateka','lumo','darro','tibb','bodo')
    cuff = 1.065 if rolled else .853
    sleeve = STRIPE if p.id=='lumo' else STITCH
    wide = .083 if m.child or rolled else .071 if m.woman else .077
    shoulder = .161 if m.child else .177 if m.woman else .192
    rows = [(1.344,.039,.048,shoulder-.055),(1.328,.063,.073,shoulder-.014),
            (1.295,wide*1.05,.086,shoulder+.013),(1.23,wide*.91,.082,.217),
            (1.158,wide*.86,.072,.24),(1.122,wide*.96,.078,.25)]
    bones = ['chest',('chest',arm,.42),('chest',arm,.84),arm,arm,arm]
    if not rolled:
        rows.extend([(1.062,wide*.76,.061,.258),(1.026,wide*.79,.075,.26),
                     (.97,wide*.88,.076,.264,.012)])
        bones.extend([(arm,fore,.29),(arm,fore,.68),fore])
    flare = 1.29 if p.id=='oda' else 1.1
    rows.extend([(cuff+.029,wide*flare,.085,.267,.018),
                 (cuff,wide*(flare if p.id=='oda' else .82),.079,.27,.02),
                 (cuff-.006,.039,.04,.27,.024)])
    bones.extend([arm if rolled else fore]*3)
    m.drape([(y,w,d,sign*x,*z) for y,w,d,x,*z in rows],p.cloth,bones,sleeve,14,fold=.062)
    x = sign*.27
    w = .076 if rolled else .047
    m.drape([(cuff+.027,w,w,x,.02),(cuff+.006,w+.008,w+.01,x,.022),
             (cuff-.043,w*.85,w*.87,x,.03),(cuff-.045,.024,.025,x,.036)],
            p.cloth if rolled or p.id=='oda' else p.coat,arm if rolled else fore,tile,12,bias=.013)
    m.drape([(1.086,.045,.047,sign*.26),(1.033,.048,.052,sign*.26),
             (.975,.052,.054,x,.016),(.914,.041,.044,x,.024),
             (.836,.027,.032,x,.038),(.79,.024,.029,x,.043)],p.skin,
            [(arm,fore,.3),(arm,fore,.62),fore,fore,fore,'hand'+b],n=11)
    hand(m,p,sign,b)


def torso(m,p,waist,depth):
    heights = [1.345,1.29,1.235,1.16,1.085,1.03,.985,.95]
    width = [.069,.148,.189,.178,.15,.151,waist,waist] if m.woman else [
             .078,.171,.204,.195,.176,.173,waist,waist]
    if m.child:
        width = [.069,.133,.164,.168,.165,.17,waist,waist]
    rows,bones = [],[]
    for y,_,front,back in GOVDE:
        h = np.interp(y,heights[::-1],[.933,.985,1.04,1.086,1.191,1.295,1.354,1.39])
        span = np.interp(y,heights[::-1],width[::-1])
        k = np.clip((1.2-h)/.17,0,1)
        radius = (back-front)*.79*(1-k)+depth*k
        rows.append((h,span,radius,0,-(front+back)*.48))
        bones.append('chest' if h>1.19 else 'spine' if h>1.04 else 'hips')
    m.drape(rows,p.coat,bones,COAT,20,fold=.026)
    neck = .043 if m.woman else .051
    m.drape([(1.524,neck+.009,.062),(1.463,neck,.052),(1.421,neck,.05),
             (1.382,.063,.066),(1.353,.107,.083)],p.skin,
            ['head',('head','neck',.55),'neck','chest','chest'],n=16)
    m.drape([(1.427,.057,.068),(1.394,.069,.079),(1.369,.096,.109),
             (1.318,.091,.143),(1.244,.019,.156)],p.cloth,'chest',LINEN,14,1.4)
    m.drape([(1.423,.054,.063),(1.408,.062,.067),(1.367,.083,.092)],
            p.cloth,['neck','neck','chest'],n=16)
    for a,_ in SIDES:
        m.sweep([(a*.053,1.425,.041,.008),(a*.042,1.389,.084,.013),
                 (a*.006,1.36,.111,.007)],CREAM,'chest',n=6)


def dress(m,p):
    d,s = m.drape,m.sweep
    tile = dict(human=COAT,stonehorn=WOOL,wavear=WAVE,longlived=LEAF,embereye=ASH)[p.folk]
    skirt = float(p.hem)
    waist = .172 if m.stout or m.elder or m.child else .132 if m.woman else .158
    depth = waist*.81
    hem = .204+(.75-skirt)*.142
    for sign,b in SIDES:
        legs(m,p,sign,b)
        arms(m,p,sign,b,tile)
    torso(m,p,waist,depth)
    d([(.976,waist,depth),(.883,waist+.028,depth+.029),(.78,waist+.054,depth+.056),(skirt+.73*(.78-skirt),hem*.93,hem*.8),
       ((.78+skirt)/2,hem*.97,hem*.86),(skirt+.25*(.78-skirt),hem*.99,hem*.88),
       (skirt+.02,hem,hem*.89),(skirt,hem*.98,hem*.87)],p.coat,'skirt',tile,40,fold=.062,bias=.021)
    if skirt < .49:
        d([(skirt+.12,hem*.80,hem*.74),(skirt-.04,hem*.96,hem*.84),(skirt-.055,hem*.94,hem*.82)],
          p.cloth,'skirt',LINEN,20,fold=.052)
    if p.apron!='-':
        hide = p.apron=='hide'
        fabric = BELT if hide else p.accent if p.apron in ('split','stole') else p.cloth
        length = min(.59,skirt+.072) if p.apron!='stole' else skirt-.025
        if p.id=='oda':
            length = .612
        arc = .47 if p.apron=='stole' else .6 if p.id=='oda' else .83
        panels = []
        for h in np.linspace(1,length,9):
            heights = [skirt,.5*(skirt+.78),skirt+.73*(.78-skirt),.78,.89,1]
            w = np.interp(h,heights,[hem,hem*.97,hem*.93,waist+.054,waist+.028,waist])
            z = np.interp(h,heights,[hem*.89,hem*.86,hem*.8,depth+.056,depth+.029,depth])
            ease = .019+.023*(1-h)/(1-length)
            panels.append((h,w+ease,z+ease))
        d(panels,fabric,'skirt',LEATHER if hide else LINEN if p.apron in ('linen','honey') else tile,
          18,arc,fold=.021,bias=-.018)
        if hide or p.apron=='linen':
            d([(1.309,.172,.167),(1.215,.194,.172),(1.03,.188,depth+.034)],fabric,
              ['chest','chest','spine'],LEATHER if hide else LINEN,12,.81)
            for a,_ in SIDES:
                s([(a*.104,1.361,.028,.02),(a*.104,1.337,.109,.018),(a*.084,1.306,.157,.017)],BELT,'chest',LEATHER,5)
    d([(1.043,waist+.012,depth+.02),(1.03,waist+.029,depth+.033),
       (.966,waist+.027,depth+.032),(.959,waist+.014,depth+.024)],BELT,'hips',LEATHER,20,bias=.018)
    z = depth+.04
    s([(-.048,1.029,z,.009),(.044,1.029,z,.009),(.044,.971,z,.009),
       (-.048,.971,z,.009),(-.048,1.036,z,.009)],GOLD,'hips',METAL,6)
    if p.build!='child' and p.id!='oda':
        d([(1.011,.058,.03,.204,.064),(.96,.074,.048,.211,.091),(.824,.079,.058,.221,.11),
           (.805,.057,.036,.219,.11)],'824329','hips',LEATHER,10,expo=.55)
        d([(.988,.071,.054,.213,.098),(.957,.079,.062,.213,.099),(.907,.057,.061,.217,.109)],
          'a56138','hips',STITCH,8,1.56)
        d([(.947,.006,.005,.217,.16),(.931,.014,.009,.217,.168),(.915,.006,.004,.217,.162)],GOLD,'hips',METAL,6)
        for sign,_ in SIDES:
            x = sign*.116
            d([(1.057,.019,.014,x*.86,z-.021),(.947,.017,.016,x,z-.031)],'985a3a','hips',LEATHER,6)
        if p.mantle in ('scarf','hood','lapel') or p.id in ('tibb','lumo','darro','emeris','vey','kurra','ateka'):
            s([(-.143,1.34,.038,.024),(-.12,1.289,.132,.026),(-.029,1.204,.194,.028),
               (.086,1.113,.187,.027),(.17,1.027,.118,.026),(.211,.986,.079,.024)],
              '8c4a28',['chest']*3+['spine','hips','hips'],LEATHER,7,.52)
            d([(1.151,.017,.005,.047,.195),(1.134,.034,.01,.052,.198),(1.119,.017,.004,.057,.196)],GOLD,'spine',METAL,6)
    if p.mantle!='vest':
        cape(m,p,tile,skirt)


def cape(m,p,tile,skirt):
    s = m.sweep
    wool = p.mantle=='fur'
    short = p.mantle in ('hood','scarf','lapel')
    reach = 1.236 if short else 1.193
    spread = .306 if short else .323
    shade = p.accent if not wool else 'e2ccaf'
    bottom = .84 if short else min(skirt+.035,.59)
    # Sırtta tek sürekli panel. Etekte daha geniş ve dalgalı.
    if p.mantle!='shawl':
        a = np.linspace(1.35,2*pi-1.35,27)[None,:]
        y,w,z = np.array([(1.37,.202,.138),(1.273,.275,.189),(1.178,.293,.227),
                          (.972,.295,.266),(.96*.54+bottom*.46,.314,.312),
                          (bottom+.045,.349,.338),(bottom,.361,.344)]).T[:,:,None]
        t = np.linspace(0,1,len(y))[:,None]
        wave = .022*np.sin(10*a+t)+.014*np.sin(17*a-2*t)
        panel = np.stack([(w+t*wave)*np.sin(a),y+t*t*(wave+.136*np.sin(a)**2),
                          (z+t*wave)*np.cos(a)-.11*t-.016],-1)
        m.grid(panel,p.coat,['chest']*3+['cape',('cape','hem',.45),'hem','hem'],
               tile,False,shade=1+wave*3.3)
        # İç astar.
        m.grid(panel[:,::-1]+[0,0,.007],rgb(p.coat)*.77,
               ['chest']*3+['cape',('cape','hem',.45),'hem','hem'],LINEN,False)
    # Yaka ile etek arasında omuzun eğimi, broşa doğru toplanan çapraz kıvrımlar.
    a = np.linspace(-pi,pi,41)[None,:]
    t = np.linspace(0,1,10)[:,None]
    w = np.interp(t,[0,.22,.43,.61,.82,1],[.077,.155,.224,.276,spread-.009,spread])
    z = np.interp(t,[0,.22,.43,.61,.82,1],[.103,.143,.168,.178,.19,.195])
    side = np.sin(a)
    front = np.maximum(0,np.cos(a))
    gather = np.exp(-((a-.38)/.34)**2)
    ripple = np.sin(7*a+1.4*t)*.006+.004*np.cos(11*a-3*t)
    wave = .011*np.sin(18*t+2*side+1.2*np.sin(a*3))
    r = wave*(.3+.7*front)+ripple*t
    y = 1.414-(1.414-reach)*t**1.94-.056*front*(1-gather)*t+.075*t*gather
    y += .028*t*side-.035*front*(1-t)-.059*t*np.maximum(0,-np.cos(a))**6
    shawl = np.stack(((w+r)*side,y+r*.42,(z+r)*np.cos(a)),axis=-1)
    m.grid(shawl,shade,'shawl',LAPEL if p.id=='oda' else tile,shade=.97+wave*8+ripple*4)
    for i in range(4):
        s([(.107,1.271,.195,.003),(.097+.019*i,1.291+.008*i,.193,.012),
           (.079+.03*i,1.303+.013*i,.183,.001)],GOLD,'chest',METAL,6,.54)
    if p.mantle=='leaves' or wool:
        # Uçları aynı omuz ağırlıklarını taşıyan, üst üste binen iki sıra.
        for layer,count in enumerate((25,21)):
            for i in range(count):
                angle = (i+.42*layer)*2*pi/count
                row = (5,7,9) if layer==0 else (2,4,6)
                col = round(angle*40/(2*pi)+20)%40
                start,mid,end = shawl[list(row),col]
                outward = np.array([sin(angle),0,cos(angle)])
                tip = end+outward*(.014+.012*layer)
                tip[1] -= .048+.026*sin(i*3.6)+.014*layer
                tip[0] += .019*sin(i*8)
                low = .007 if wool else .001
                strand = [(*start,.012),(*(mid+outward*(.017+.015*layer)),.047),
                          (*(end+outward*(.017+.013*layer)),.036 if wool else .025),(*tip,low)]
                s(strand,rgb(shade)*(.85+.064*(i%4)+.09*layer),'shawl',HAIR if wool else LEAF,6,.59)
