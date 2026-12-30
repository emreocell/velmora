"""python -B assets-src/halk/boya.py ardından python -B assets-src/halk/uret.py [id veya halk]"""
import sys
from math import pi,sin,cos
from tarif import PEOPLE, OUT
from pathlib import Path

source = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(source), str(source/'kahraman2'), str(source/'kahraman')]
from halk.ag import Model
from giysi import dress, GOLD, BELT, CREAM
from halk.bas import head
import meslek
from boya import METAL, LEATHER, STITCH, WOOL


def equipment(m,p):
    d,s = m.drape,m.sweep
    b = 'gripL'
    tool = p.tool
    x,z = -.267,.068
    if p.folk=='embereye':
        meslek.embereye(m,p)
    if p.folk=='stonehorn':
        meslek.stonehorn(m,p)
    if p.folk=='longlived':
        meslek.longlived(m,p)
        if tool=='book':
            return
    if p.folk=='wavear':
        meslek.wavear(m,p)
        if tool=='book':
            return
    if p.folk=='human':
        meslek.human(m,p)
        if tool in ('book','kite','scroll'):
            return
    if tool in ('lamp','lantern','jar','basket','shell'):
        w = .114 if tool=='basket' else .074
        s([(x-w,.584,z,.011),(x-w,.708,z,.012),(x,.747,z,.012),(x+w,.708,z,.012),(x+w,.584,z,.011)],BELT,b,LEATHER)
        if tool=='shell':
            for i in range(-3,4):
                angle = i*.34
                s([(x,.46,z,.011),(x+.074*sin(angle),.55+.034*cos(angle),z+.018*cos(angle),.023),
                   (x+.093*sin(angle),.55+.062*cos(angle),z,.009)],'efb887',b,WOOL,7)
            d([(.55,.005,.006,x,z+.03),(.526,.027,.025,x,z+.04),
               (.501,.012,.008,x,z+.034)],'fff4d9',b,METAL)
            return
        lamp = tool in ('lamp','lantern')
        d([(.675,.023,.026,x,z),(.638,w,w,x,z),(.601,w*.85,w*.85,x,z),
           (.465,w,w,x,z),(.444,.042,.046,x,z)],'ffb34b' if lamp else 'c98843',b,METAL if lamp else WOOL)
        if lamp:
            for h in (.625,.469):
                d([(h+.026,w*.55,w*.55,x,z),(h+.009,w*1.12,w*1.12,x,z),(h-.018,w,w,x,z)],BELT,b,METAL)
            for i in range(4):
                xx,zz = x+w*cos(i*pi/2),z+w*sin(i*pi/2)
                s([(xx,.641,zz,.009),(xx,.478,zz,.009)],BELT,b,METAL,5)
    elif tool in ('yarn','rope'):
        for i in range(3):
            s([(x+.09*sin(j*pi/8),.604+.134*cos(j*pi/8),z+i*.027,.015) for j in range(17)],CREAM,b,STITCH,5)
    else:
        tall = tool in ('staff','beacon','crook')
        if tool=='pipe':
            s([(x,.533,.01,.016),(x,.73,z,.018),(-.295,1.032,.168,.019)],'a96033',b,LEATHER,10)
            for y in (.569,.94,1.021):
                u = (y-.73)/.302
                xx,zz = x-.028*max(0,u),z+.1*u
                d([(y+.008,.021,.021,xx,zz),(y-.008,.021,.021,xx,zz)],GOLD,b,METAL,9)
            return
        if tool=='quill':
            s([(x,.565,z,.005),(x,.73,z,.009),(-.291,.935,.11,.007)],BELT,b,LEATHER,7)
            return
        h = 1.717 if tall else 1.062 if tool=='hammer' else .982
        s([(x,-.036 if tall else .517,z,.019),(x,.733,z,.022),(x-.026,h,z+.054,.019)],BELT,b,LEATHER,8)
        x -= .026
        z += .054
        if tool=='hammer':
            d([(h+.067,.0002,.0002,x,z),(h+.067,.079,.057,x,z),(h+.066,.086,.062,x,z),(h+.043,.113,.068,x,z),(h-.061,.111,.067,x,z),
               (h-.077,.101,.057,x,z),(h-.078,.0002,.0002,x,z)],'574650',b,METAL,12,expo=.32)
        elif tall:
            s([(x-.062+.062*cos(j*pi/8),h+.087*sin(j*pi/8),z,.016) for j in range(13)],GOLD,b,METAL)
            d([(h+.04,.01,.02,x-.061,z),(h,.041,.04,x-.061,z),(h-.07,.015,.016,x-.061,z)],'feac41',b,METAL)
        else:
            w = .058 if tool in ('scope','spoon') else .026
            d([(h+.089,.012,.012,x,z),(h+.012,w,w,x,z),(h-.036,.024,.024,x,z)],GOLD,b,METAL,8)


for index,person in enumerate(PEOPLE):
    if len(sys.argv)>1 and not set(sys.argv[1:]).intersection([person.id,person.folk]):
        continue
    model = Model(person)
    dress(model,person)
    head(model,person)
    equipment(model,person)
    model.write(index)
print('Toplam',sum(f.stat().st_size for f in OUT.iterdir()))