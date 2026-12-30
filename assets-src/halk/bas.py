from math import sin, cos, pi
import numpy as np
from random import Random
import bas as hero
from halk.ag import rgb
from boya import FACE, HAIR, STITCH, LINEN, METAL, HORN
from giysi import SIDES, GOLD, BELT, CREAM


def face(m):
    y = np.array([1.594,1.582,1.559,1.53,1.507,1.49,1.476,1.466,1.456,
                  1.446,1.441,1.435,1.425,1.418,1.409,1.397,1.39,1.385])
    a = np.r_[np.linspace(-pi,-1.23,6)[:-1],np.linspace(-1.23,1.23,23),np.linspace(1.23,pi,6)[1:]]
    rows = [hero.halka(a,h,*section) for h,section in zip(y,zip(*hero.ana(y)))]
    x,h,z = np.stack(rows).transpose(2,0,1)
    z -= hero.kabarti(x.ravel(),h.ravel()).reshape(h.shape)*(z<-.028)*(.66 if m.child else 1)
    jaw = np.clip((1.46-h)/.061,0,1)
    breadth = 1.32 if m.woman else 1.43
    if m.stout or m.elder or m.child:
        breadth += .085
    chin = .22 if m.child else .08 if m.woman else .19
    X = x*breadth*(1+chin*jaw)
    Y = 1.46+(h-1.3845)*1.135
    Z = -z*1.16
    uv = np.stack((.5+x*5.15,(1.626-h)*4),-1)
    uv[:,np.cos(a)<0,0] = .08
    m.grid(np.stack([X,Y,Z],-1),'ffffff','head',FACE,uv=uv)


def spectacles(m):
    frame = '71352c'
    for sign,_ in SIDES:
        ring = [(.044*sign+.036*cos(t),1.557+.034*sin(t),.102-.009*sign*cos(t),.002)
                for t in np.linspace(0,2*pi,21)]
        m.sweep(ring,frame,'head',n=5)
        m.sweep([(.079*sign,1.563,.093,.0026),(.095*sign,1.57,.046,.003),
                 (.099*sign,1.572,-.008,.002)],frame,'head',n=5)
    m.sweep([(-.009,1.561,.111,.003),(0,1.566,.113,.003),(.009,1.561,.111,.003)],frame,'head',n=5)


def head(m,p):
    d,s = m.drape,m.sweep
    rng = Random(p.id)
    rand = rng.uniform
    face(m)
    hair = p.hair
    bald = p.style == 'bald'
    arc = np.linspace(-pi,pi,25)[None,:]
    t = np.linspace(0,1,9)[:,None]
    hairline = .5+.5*np.tanh(5*(np.cos(arc)-(.16 if bald else .61)))
    length = 1.52+(1-hairline)*1.04
    angle = t*length+.003
    radius = (.102 if m.woman else .111)*np.sin(angle)
    h = 1.58+(.126 if p.hat=='wrap' else .145)*np.cos(angle)+hairline*.047*t
    cap = np.stack([radius*np.sin(arc),h,.117*np.sin(angle)*np.cos(arc)-.014],-1)
    if not bald:
        cap[...,0] *= 1+.12*t*(1-hairline)
        if p.id=='oda':
            cap[...,1] += .027*t*np.exp(-((arc+.16)/.39)**2)
            cap[...,0] *= .975
        m.grid(cap,hair,'head',HAIR)
    loose = p.style in ('mane','curls')
    count = 20
    for i in range(count):
        a = (i+.5)*2*pi/count
        front = cos(a)>.54
        if bald and cos(a)>.21:
            continue
        turn = (1 if sin(a)>0 else -1)
        sweep = p.style in ('sweep','braid','high')
        if front and sweep:
            turn = 1 if sin(a)>-.61 else -1
        if front:
            end = rand(1.584,1.634) - .062*abs(sin(a))**2
            if p.id=='oda':
                end = 1.61-.15*abs(sin(a))**2
        else:
            end = rand(1.46,1.533) - (.08 if loose else 0)
        width = rand(.023,.037)
        root = 1.71+rand(-.005,.006)
        locks = []
        for j,(r,y,w) in enumerate([(.014,root,.4),(.065,root-.01,.87),(.098,1.664,1),
                                     (.113,1.616,.95),(.115,1.613+.38*(end-1.613),.73),
                                     (.114,1.613+.83*(end-1.613),.43),(.12,end,.025)]):
            u = j/6
            if front:
                theta = a + turn*(.82*u**2-.19) - (.26*(1-u) if sweep else 0)
                if p.id=='oda':
                    theta = a+turn*(.84*u**1.6-.1)-.24*(1-u)
            else:
                theta = a+.14*sin(a*7+u*5)*u
                r += (.025*sin(u*3.5)+.006 if loose else -.006)*u
            locks.append((r*sin(theta),y,r*cos(theta)-.011,width*w))
        if p.hat in ('wrap','watch','captain','straw','sun','cook'):
            locks = [(x,min(y,1.685),z,w) for x,y,z,w in locks]
        if p.id=='oda':
            if front:
                flow = [(0,1.707,.68),(.033,1.71,.87),(.064,1.69,1),
                        (.09,1.667,.94),(.104,1.63,.8),(.108,1.609,.54),(.116,1.594,.03)]
                locks = []
                for j,(r,y,w) in enumerate(flow):
                    u = j/6
                    theta = a+turn*(1.04*u**1.6-.14)-.24*(1-u)
                    locks.append((r*sin(theta)-.017*(1-u),y+.036*u*cos(a*4)-.061*u*abs(sin(a)),
                                  r*cos(theta)+.049*(1-u),w*.026))
            else:
                end = rand(1.443,1.483)
                locks = []
                for j,(r,y,w) in enumerate([(.009,1.712,.37),(.064,1.693,.97),(.105,1.643,1),
                                             (.108,1.581,.84),(.119,1.532,.93),(.118,end+.027,.68),
                                             (.09,end,.03)]):
                    theta = a+.16*sin(j*.84+a*4)-.14*turn
                    locks.append((r*sin(theta),y,r*cos(theta)-.017,width*w))
        s(smooth(locks,2),rgb(hair)*rand(.86,1.19),'head',HAIR,6,.62)
    if p.id=='oda':
        s([(-.03,1.708,.04,.007),(-.021,1.739,.052,.006),(.013,1.749,.059,.003),
           (.035,1.743,.066,.0004)],hair,'head',HAIR,5)
        spectacles(m)
    if p.style in ('bun','twins','high','braid') and p.hat not in ('straw','sun'):
        top = 1.73 if p.style in ('bun','high') else 1.594
        for side in ([-1,1] if p.style=='twins' else [1]):
            x = side*(.126 if p.style=='twins' else .035)
            d([(top+.056,.005,.004,x,-.101),(top+.032,.063,.056,x,-.109),
               (top-.018,.071,.069,x,-.11),(top-.065,.029,.046,x,-.105)],hair,'head',HAIR,11,fold=.099)
            if p.style=='high':
                s([(x,top,-.122,.04),(.109,top-.042,-.157,.084),(.162,1.562,-.209,.068),
                   (.168,1.387,-.251,.04),(.222,1.299,-.253,.004)],hair,'hair',HAIR,9)
            if p.style=='braid':
                for i in range(10):
                    u = i/9
                    xx = .109+.082*sin(u*2.8)
                    zz = -.048+.317*u+.125*sin(u*pi)
                    yy = 1.572-.454*u
                    s([(xx-.018,yy+.024,zz-.024,.029),(xx+.012*(-1)**i,yy,zz,.047-u*.022),
                       (xx,yy-.044,zz+.021,.025-u*.013)],hair,'hair',HAIR,7)
    if p.beard!='0':
        length = .039 if p.beard=='1' else .115 if p.id=='dorun' else .058*int(p.beard)
        for i in range(13):
            a = (i-6)*.243
            side = abs(sin(a))
            xx,zz = .087*sin(a),.086*cos(a)+.006
            trim = .2 if p.id=='dorun' else .7 if p.id=='emeris' else .48
            end = 1.46-length*(1-trim*side**2)*rand(.89,1.09)+.018*side**2
            taper = .24 if p.id=='emeris' else .92 if p.id=='dorun' else .74
            curve = [(xx,1.476+.075*side**3,zz,.012),(xx,1.464+.034*side**2,zz+.004,.021),
                     (xx*.94,1.454+.019*side**2,zz+.012,.024),
                     (xx*(.56+.48*taper),(1.45+end)*.5,zz+.025,.018),
                     (xx*taper,end,zz+.028+.036*(1-side),.001)]
            s(curve,rgb(hair)*rand(.83,1.13),'head',HAIR,6)
        for a,_ in SIDES:
            up = .034 if p.id=='dorun' else -.017
            s(smooth([(0,1.509,.094,.006),(.031*a,1.501,.101,.014),
                      (.054*a,1.493,.094,.016),(.076*a,1.484+up*.29,.079,.011),
                      (.098*a,1.488+up,.079,.001)],2),hair,'head',HAIR)
    ears(m,p)
    hat(m,p)


def smooth(path, steps):
    curve = []
    for i in range(len(path)-1):
        a,b,c,d = np.array([path[max(0,i-1)],path[i],path[i+1],path[min(i+2,len(path)-1)]])
        for j in range(steps):
            t = j/steps
            curve.append(b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(-a+3*b-3*c+d))))
    return curve+[path[-1]]


def ears(m,p):
    s = m.sweep
    for a,b in SIDES:
        bone = 'ear'+b
        if p.ears in ('fox','cat','otter'):
            fox,rounded = p.ears=='fox',p.ears=='otter'
            h = 1.834 if fox else 1.795
            if rounded:
                x = a*.121
                m.drape([(1.778,.006,.006,x,.017),(1.773,.029,.018,x,.017),
                         (1.75,.052,.029,x,.017),(1.72,.061,.035,x,.017),
                         (1.684,.047,.03,x,.017),(1.655,.016,.013,x,.017)],p.hair,bone,HAIR,12)
                m.drape([(1.757,.006,.004,x,.041),(1.742,.025,.01,x,.041),
                         (1.711,.034,.017,x,.041),(1.68,.018,.009,x,.041)],'d78c68',bone,n=10)
            else:
                s([(.067*a,1.621,.014,.049),(.109*a,1.694,.023,.066),
                   (.145*a,h-.028,.046,.017),(.135*a,h,.014,.004)],p.hair,bone,HAIR,10,.77)
                s([(.082*a,1.681,.076,.021),(.12*a,1.727,.082,.033),(.129*a,h-.02,.051,.002)],'f0ae88',bone,HAIR)
        elif p.ears in ('goat','ram'):
            path = [(.081,1.641,0,.062),(.139,1.709,-.008,.058),(.202,1.708,-.065,.051),
                    (.219,1.627,-.107,.045),(.207,1.536,-.061,.038),(.19,1.511,.021,.028),
                    (.165,1.557,.082,.02),(.171,1.606,.084,.003)] if p.ears=='ram' else [
                    (.059,1.649,0,.047),(.102,1.747,-.025,.043),(.164,1.801,-.109,.034),
                    (.186,1.842,-.164,.023),(.173,1.911,-.214,.002)]
            s([(a*x,y,z,r) for x,y,z,r in smooth(path,3)],'987050',bone,HORN,8)
        else:
            tip = .242 if p.ears=='leaf' else .165 if p.ears=='ember' else .115
            h = 1.611 if p.ears!='-' else 1.557
            s([(.083*a,1.527,0,.032),(.115*a,1.542,.002,.037),
               (tip*a,h,-.049,.003)],p.skin,bone,n=9,flat=.53)
            s([(.113*a,1.531,.022,.008),(.123*a,1.543,.021,.009),(.127*a,1.558,.008,.003)],'b56654',bone)
        if p.ears in ('leaf','ember') or p.id in ('lirre','sanna','nilo'):
            s([(.121*a,1.53,.028,.009),(.132*a,1.492,.021,.013),(.129*a,1.456,.022,.003)],GOLD,bone,METAL)
    if p.folk=='wavear':
        width = .108 if p.ears=='fox' else .053
        path = [(0,.937,-.142,.043),(.082,.807,-.317,width*.7),(.25,.653,-.36,width),
                (.416,.62,-.383,width),(.516,.722,-.359,width*.82),(.534,.833,-.293,width*.64),
                (.492,.926,-.231,width*.51),(.426,.95,-.198,.017)]
        curve = smooth(path,3)
        colors = np.tile(rgb(p.hair),(len(curve),1)).astype(float)
        if p.ears=='fox':
            colors[15:] = rgb(CREAM)
        if p.ears=='cat':
            colors[(np.arange(len(curve))//3)%2==1] = rgb(CREAM)*.78
        bones = [('tail','tip',min(1,max(0,(i-6)/6))) for i in range(len(curve))]
        s(curve,colors[:,None,:],bones,HAIR,10)


def hat(m,p):
    d,s = m.drape,m.sweep
    hat = p.hat
    if hat=='-':
        return
    if hat in ('straw','captain','sun','cook','watch'):
        size = dict(straw=.274,sun=.209,captain=.175,cook=.149,watch=.127)[hat]
        col = 'd5a355' if hat in ('straw','sun') else CREAM if hat=='cook' else p.coat
        h = 1.83 if hat=='cook' else 1.762
        d([(h,.002,.003),(h-.012,.119,.112),((h+1.65)/2,.15,.145),
           (1.649,.14,.145),(1.644,size,size),(1.629,size,.97*size),(1.622,.103,.112)],col,'head',LINEN,24,fold=.048,bias=.034)
        d([(1.692,.161,.164),(1.652,.159,.164)],p.accent,'head',STITCH,18,bias=.017)
    elif hat=='pin':
        for i in range(3):
            s([(.053,1.656,-.102,.007),(.145+i*.054,1.824-i*.058,-.095,.008)],GOLD,'head',METAL)
    else:
        d([(1.667,.157,.158),(1.636,.161,.164),(1.6,.147,.156)],p.accent,'head',STITCH,18,bias=.015)
        if hat=='wrap':
            d([(1.733,.009,.01),(1.712,.114,.107),(1.64,.138,.14)],CREAM,'head',LINEN,17,fold=.058)
            for a,_ in SIDES:
                s([(-.102,1.631,0,.032),(-.18,1.583+.04*a,-.083,.036),(-.206,1.51+.07*a,-.099,.009)],CREAM,'head',STITCH)
        if hat=='goggles':
            for a,_ in SIDES:
                d([(1.68,.012,.01,.057*a,.141),(1.64,.055,.029,.057*a,.141),
                   (1.598,.019,.018,.057*a,.141)],GOLD,'head',METAL)