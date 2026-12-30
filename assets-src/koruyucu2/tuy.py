"""Oluklu tüy kartları. Açık kanat ve gövdeye yatan kanat aynı köşeleri kullanır."""
import numpy as np
from ag import Y, Z, V, atlas, plumes, vertex, unit, stitch, chain, tube, rand, rng, part

# Kaynaktaki komşu tüylerden ayır, küçültmede yeterli kenar payı bırak.
def strip(boxes, top, bottom, y, spacing):
    tiles = []
    for i, (left, right) in enumerate(boxes):
        x = 20+spacing*i
        atlas.paste(plumes.crop((left, top, right, bottom)), (x,y))
        tiles.append((x-3, y-3, x+right-left+3, y+bottom-top+3))
    return tiles


INK = strip([(12,86),(106,181),(195,274),(289,373),(386,467),(482,550),(562,641),(655,730)],8,311,1035,116)
LONG = strip([(11,95),(103,179),(192,274),(284,370),(377,454),(462,542),(553,636),(645,724)],313,603,1360,116)
IVORY = LONG[1::2]
GREY = LONG[::2]+[LONG[7]]
SNOW = strip([(11,81),(93,159),(170,238),(251,319),(330,398),(408,474),(488,554),(565,634),(646,714)],614,811,1677,104)
DOWN = strip([(13+54*i,64+54*i) for i in range(13)],833,972,1891,78)
SAILS = [(735,8,814,1014),(810,10,882,1016),(871,10,943,1016),(943,9,1017,1015)]


def feather(start, end, width, up, bend, joint, palette, shade=1., steps=3, twist=.12, fold=None, curl=0.):
    p, q, up, bow = map(V, (start, end, up, bend))
    direction = q-p
    left, top, right, bottom = palette[rng.integers(len(palette))]
    flip = rng.choice([-1,1])
    tone = shade*rand(.86,1.03)
    previous = []
    sections = [0,.37,.68,.87,1] if curl else np.linspace(0,1,steps+1)
    for t in sections:
        arch = 4*t*(1-t)
        wave = t**4 - .33*np.sin(t*np.pi)
        mid = p + direction*t + bow*arch + Y*curl*wave
        along = unit(direction + bow*(4-8*t) + Y*curl*(4*t**3-.33*np.pi*np.cos(t*np.pi)))
        u = unit(np.cross(along, up) + twist*(t-.3)*up)
        n = unit(np.cross(u, along))
        row = []
        for a in [-1,0,1]:
            pos = mid + width*(u*a - n*.16*a*a)
            tex = V([left+(right-left)*(.5+.5*a*flip), bottom+(top-bottom)*t])
            value = (.57+.47*t**.6)*(.97-.08*a*a+.07*a)
            closed = fold(t,a,width) if fold else None
            row.append(vertex(pos, n+u*a*.23, tex, joint, tone*value, 1, closed))
        if previous:
            stitch(previous,row,False)
        previous = row


# İzler 1000 px genişliğindeki ön görünüşte.
PRIMARIES = [(783,314),(806,327),(834,327),(858,326),(881,328),(926,345),
             (962,321),(992,280),(960,260),(997,232),(996,180),(973,143),(996,133)]
EDGE = [(520,177),(566,170),(620,160),(661,124),(700,114),(747,120),(801,121),(864,125)]
SCALE = 13/496


def wing_point(x, y, z):
    lift = np.interp(x, [500, 566, 650, 725, 825, 996], [-.86, -.71, -.12, .09, .11, .09])
    return V([(x-500)*SCALE, (549-y)*.024 + lift*np.clip((310-y)/130, 0, 1), z])


def rim(x):
    return np.interp(x, *zip(*EDGE))


def wing(s, suffix):
    def joint(x):
        return chain(['gogus']+[b+suffix for b in ('kanat', 'dirsek', 'bilek', 'uc')],
                     [(.38,1.18),(3.33,4.37),(6.02,7.01),(7.72,8.97)], x)

    def point(x,y,z):
        return wing_point(x,y,z)*[s,1,1]

    # İkinci konum, dirsek kapanırken her sırayı omuzdan kuyruğa yatırır.
    def tuck(u, layer, face=-1):
        z0 = -1.12+3.91*u
        z1 = [4.33+5.49*u, 2.7+5.1*u, 1.88+4.52*u, 1.31+4*u, .75+3.65*u][layer]
        y0 = 7.4+.64*np.sin(u*np.pi)
        y1 = [4.43-.61*u,4.26+.21*u,5.88-.52*u,6.51-.41*u,7.18-.49*u][layer]
        depth_bias = rand(-.045,.045)
        y1 += rand(-.23,.23)
        z1 += rand(-.32,.32)
        def card(t,a,w):
            r = 4*t*(1-t)
            depth = [1.93,1.12,1.99,1.89,1.64][layer]
            x = 1.21+depth*t+.78*r-face*.23-.13*u + depth_bias
            y = y0+(y1-y0)*t + .26*r + a*w*(.91 if face<0 else -.91)
            return V([s*(x-.14*a*a*w+.11*a*w),y,z0+(z1-z0)*t+.46*a*w])
        return card

    arm=[]
    for x,r in [(521,.58),(558,.61),(603,.57),(640,.5),(677,.56),(718,.53),(770,.4),(816,.28),(869,.02)]:
        arm.append([*point(x,rim(x)+16,0),r*.58,r*.49])
    tube(arm,lambda p: joint(abs(p[0])),lambda p,t,c,d: part(395+42*t,850+8*d),10,axis=Z,steps=22,
         fold=lambda p,t,c,d: V([s*(1.12+c*.26),7.53+.29*np.sin(t*np.pi)+.32*d,-1+4*t]))

    count = 2*len(PRIMARIES)-1
    for i in range(count):
        u = i/(count-1)
        x,y = (V(PRIMARIES[i//2])+PRIMARIES[(i+1)//2])*.5
        a = 729+98*u
        p = point(a,rim(a)+14,.06-.25*u)
        q = point(x,y,1+.92*u+rand(-.08,.08))
        q[1] += .34*(1-u)
        if i%2:
            q += (p-q)*rand(.11,.21)
            q[2] += .16
        feather(p,q,.45+.14*np.sin(u*np.pi)+.05*u,-Z,[s*.22,rand(.23,.41),-.15],
                joint(max(6.74,abs(p[0]))),INK,V([.83,.91,1]),4,s*.23,tuck(u,0))

    for i in range(28):
        u = i/27
        a = 536+184*u
        p = point(a,rim(a)+13,.12)
        q = point(534+275*u+rand(-4,4),304+rand(-9,11),.53+.37*u)
        feather(p,q,.34+.14*u,-Z,[s*.14,.15,-.09],joint(abs(p[0])),
                GREY if i%4 or u>.79 else IVORY,.91,4,s*.22,tuck(u,1))

    for face in [-1,1]:
        for layer,count in enumerate([33,31,29],2):
            row = layer-2
            for i in range(count):
                u = (i+rand(-.25,.25))/(count-1)
                a = 525+(240+row*28)*u
                b = rim(a)
                dx = (12+114*max(u,0)**2)*[1,.85,.73][row]
                dy = [105,75,45][row]*(1-.46*u**3)*rand(.88,1.12)
                p = point(a,b+11-row*5,face*(.21+.11*row))
                q = point(a+dx,b+dy,face*(.56+.11*row-.14*u))
                palette = GREY if row==0 and i%3 else IVORY if row==1 else SNOW
                feather(p,q,rand(.29,.4)*(1.18-.09*row),face*Z,[s*.08,.07,face*.18],
                        joint(abs(p[0])),palette,[.85,.97,1.08][row],3,face*s*rand(.1,.35),tuck(u,layer,face))

        for row, count in enumerate([22,29]):
            for i in range(count):
                u = i/(count-1)
                if row==0:
                    a = 637+182*u
                    p = point(a,rim(a)+22,face*.45)
                    q = point(713+201*u,274-122*u+rand(-9,9),face*.91)
                    palette = GREY if i%5 else IVORY
                    w = .495
                else:
                    a = 519+155*u
                    p = point(a,rim(a)+17,face*.27)
                    q = point(a+22,rim(a+22)-rand(1,9),face*.36)
                    palette = DOWN
                    w = .28
                feather(p,q,w,face*Z,[s*.08,.13,face*.12],joint(abs(p[0])),
                        palette,V([.63,.72,.83]) if row==0 else .99,3,face*s*.22,tuck(u,1+3*row,face))

        # Konveks omuz işlemesi.
        prev=[]
        for j in range(7):
            t=j/6
            row=[]
            for i in range(11):
                u=i/10
                p=point(640+103*u,110+58*t,face*(.72+.12*np.sin(u*np.pi)))
                closed=V([s*(3.04+.17*np.sin(u*np.pi)),8.27-1.52*t,-.85+2.93*(1-u)])
                row.append(vertex(p,[s*.1,.2,face],part(925-417*u,766+240*t),joint(abs(p[0])),.89,0,closed))
            if prev:
                stitch(prev,row,False)
            prev=row
