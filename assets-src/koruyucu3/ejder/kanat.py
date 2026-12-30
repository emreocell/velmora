"""Parmakların ortasından geçen zar. Her dilim kendi iki kenarına bağlı."""
from PIL import Image, ImageDraw
from paket import atlas, finish
from tas import V, np, X, Z, plate, rod, vertex, stitch, SIDES, pi, sin, curve, WARM

WRIST = V([7.6,19.5,-.4])
ELBOW = V([5.6,13.4,3.4])
SHOULDER = V([2.2,10.4,-.2])
SPAN = V([[9.4,-14.3,11.9],[6.2,-15.6,13.9],[2.8,-15.1,12.6],[-.4,-13.3,10.2]])
ROWS,COLS = 15,8
TILE,TOP = 192,840
LEFT,STEP = 1270,712
# Parmaklar arasındaki yırtıklar (enine yer, başlangıç, boy, yarı en, eğim).
TEARS = [
    [(.42,.46,.19,.14,.16),(.72,.56,.21,.047,-.09)], [],
    [(.34,.47,.26,.087,.12)], [(.22,.51,.19,.056,-.06)],
    [(.61,.49,.18,.14,-.14)], [(.32,.55,.19,.055,.06)],
    [(.68,.43,.29,.075,-.16)], [],
]


def torn(i,u,t):
    edge = np.sin(pi*u)**(.78 if i%4>=2 else .6)
    scallop = [.28,.33,.375,.42,.32,.27,.41,.36][i]
    fringe = .036*np.sin(22*u+i)+.017*np.sin(53*u+2*i)+.009*np.sin(148*u)
    hem = 1-edge*(scallop+fringe)
    for center,length,width in [(.28+.12*sin(i),.14,.062),(.72+.07*sin(3*i),.19,.048)]:
        hem += length*np.maximum(0,1-abs(u-center)/width)
    mask = t>hem
    for x,y,h,w,bend in TEARS[i]:
        v = (t-y)/h
        grain = .009*np.sin(175*t+np.sin(56*t)+i)+.007*np.sin(334*t+7*u)
        offset = u-x-bend*v-.034*np.sin(7*v)+grain
        width = w*np.maximum(0,1-abs(2*v-1))**.72
        mask |= abs(offset)<width*(1+.21*np.sin(14*v+i)+.09*np.sin(33*v))
        mask |= abs(offset+.71*w-.05*v)<w*.22*np.maximum(0,1-abs(2*v-1.45))
    return mask


def fabric():
    # Kaynak dilimindeki fırça izlerini yelpazeden şeride aç.
    source = np.asarray(atlas)[50:750,1270:2020]
    t,u = np.mgrid[0:1:608j,0:1:184j]
    for i in range(8):
        a = .115+.87*t
        x = 635-(479-264*u)*a
        y = 63+(519+78*u)*a
        data = source[y.astype(int),x.astype(int)].copy()
        data[np.ptp(data[:,:,:3],axis=2)<13,:3] = (76,51,66)
        mask = torn(i,u,t)
        rim = np.roll(mask,2,1) | np.roll(mask,-2,1)
        data[rim,:3] = np.minimum(255,data[rim,:3]*[1.47,1.29,1.14])
        alpha = Image.fromarray((~mask).astype('uint8')).copy()
        ImageDraw.floodfill(alpha,(120,0),255)
        data[:,:,3] = np.where(np.asarray(alpha)==255,255,0)
        assert .52 < (data[:,:,3]>128).mean() < .95
        atlas.paste(Image.fromarray(data),(LEFT+(i%4)*TILE,TOP-STEP*(i//4)))


def frame(s,side):
    m = V([s,1,1])
    for j,(p,q) in enumerate([(SHOULDER,ELBOW),(ELBOW,WRIST)]):
        name = ['kanat','dirsek'][j]+side
        path = [(*(m*(p+(q-p)*t)),w-.21*j,(w-.21*j)*.78) for t,w in
                [(-.12,.84),(.05,1.21),(.36,.94),(.74,.59),(.94,.84),(1.06,.48)]]
        rod(path,name,.98,10,axis=Z)
        for k in range(3):
            for a in (-1,1):
                n = m*V([a*.74,.19,-.91])
                r = (p+(q-p)*(.23*k-.08))*m
                plate(r+n*.33,r+m*(q-p)*(.62-.05*k)+n*(1.43-.26*k),n,
                      1.12-.22*k-.12*j,name,1.31,.18)
    for joint,bone,direction in [(ELBOW,'dirsek',V([2.32,.41,2.83])),(WRIST,'bilek',V([2.48,1.71,2.67]))]:
        for k in (0,1):
            tip = joint+direction*(1-.34*k)+V([-k,.09,-.32*k])
            ridge = (joint+tip)*.5+V([.02,.43,0])
            rod([(*(m*(joint-[0,.4,0])),.76-.22*k),(*(m*ridge),.54-.19*k),
                 (*(m*tip),.015)],bone+side,WARM*1.56,8,6,axis=X,detail=k==1)
    rails = []
    for i,d in enumerate(SPAN):
        bone = 'parmak'+str(i)+side
        line = []
        for t in np.linspace(0,1,ROWS):
            bow = sin(t*pi)
            reach = [1.,1.09,1.23,1.39][i]
            pt = WRIST+d*t*reach+V([1.82-.57*i,1.46,.88])*bow+V([.38,.28,0])*sin(3*pi*t)
            pt += V([1.1,.18,-.24])*t**4 if i<2 else V([-.63,.1,-.92])*t**4
            line.append(pt*m)
        rails.append((V(line),[bone]*ROWS))
        rod([(*p,(.58-.035*i)*(1-t**1.56)+.01) for p,t in zip(line,np.linspace(0,1,ROWS))],
            bone,.89,6,axis=Z)
        for j in range(0,10-i,2):
            n = m*V([.67,.37,-.87])
            plate(line[j],line[j+4]+n*(.91-.06*j),n,(1.19-.087*j)*(1-.14*i),bone,1.28,.19)
    inner = [curve(V([WRIST,ELBOW,SHOULDER+[1,-1,3.4],[2.47,7.6,5.36]]),t)*m
             for t in np.linspace(0,1,ROWS)]
    rails.append((V(inner),['dirsek'+side]*6+['kanat'+side]*6+['gogus']*4))
    return rails


def membrane(s,rails):
    for i,((a,ba),(b,bb)) in enumerate(zip(rails,rails[1:])):
        grid = []
        for j,t in enumerate(np.linspace(0,1,ROWS)):
            row = []
            for k,u in enumerate(np.linspace(0,1,COLS)):
                wave = sin(pi*u)*sin(t*pi*.76)
                p = a[j]*(1-u)+b[j]*u+V([0,-.31,.7+.21*sin(15*u+5*t)])*wave
                row.append(p)
            grid.append(row)
        dv,du = np.gradient(V(grid),axis=(0,1))
        normals = np.cross(du,dv)*s
        prev = []
        for j,t in enumerate(np.linspace(0,1,ROWS)):
            row = []
            for k,u in enumerate(np.linspace(0,1,COLS)):
                if j==0 and k:
                    row.append(row[0])
                    continue
                bind = ba[j],bb[j],round(255*u)
                uv = (LEFT+2+i*TILE+179*u,TOP-STEP*(s<0)+2+603*t)
                shade = (1.01+.79*sin(pi*u)**.6)*(.65+.47*t)
                row.append(vertex(grid[j][k],normals[max(j,1),k],uv,bind,shade,(0,.46*t*sin(pi*u),0,0)))
            if j==1:
                stitch(prev[:1],row if s>0 else row[::-1],False)
            elif j:
                stitch(prev,row,False) if s>0 else stitch(row,prev,False)
            prev = row


def wings():
    fabric()
    rails = [frame(s,side) for s,side in SIDES]
    finish('govde')
    for (s,_),lines in zip(SIDES,rails):
        membrane(s,lines)
    finish('zar')
