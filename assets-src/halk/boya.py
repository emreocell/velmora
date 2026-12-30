"""Boya atlasında kırmızı değer, yeşil altın iplik, mavi koyu nakış."""
import math
from random import Random
import numpy as np
from PIL import Image, ImageDraw
from tarif import OUT, PEOPLE, WOMEN

rng = Random(971)
W = 512
PLAIN, COAT, STITCH, HAIR, LEATHER, BOOT, LEAF, WOOL, WAVE, ASH, METAL, STRIPE, LINEN, LAPEL, HORN, FACE = range(16)


def tile(kind):
    y, x = np.mgrid[:W, :W]
    u, v = x/W, y/W
    fabric = np.full(x.shape, 178., dtype=float)
    # Kuru fırça katları, doku boyunca kırık kıl uçları.
    for length, width, value in [(150, 65, 33), (74, 21, 29), (32, 9, 25), (17, 3, 18)]:
        for _ in range(int(W*W*1.6/length/width)):
            h = int(length*rng.uniform(.45, 1.45))
            w = max(1, int(width*rng.uniform(.4, 1.55)))
            t, j = np.arange(h)[:, None]/h, np.arange(w)
            iy = (rng.randrange(W) + np.arange(h)[:, None] + j//3) % W
            ix = (rng.randrange(W) + (rng.uniform(-.8, .6)*t*h).astype(int) + j) % W
            ink = 178 + rng.uniform(-value, value)
            fabric[iy, ix] += (ink-fabric[iy, ix])*np.minimum(1, 6*t*(1-t))*[rng.uniform(.5, 1) for _ in j]
    phase = u*math.tau*10 + .7*np.sin(4*v+u*11) + .1*np.sin(21*v+u*32)
    if kind == HAIR:
        phase *= 1.45
        fabric += 22*np.cos(phase)+10*np.sin(phase*3)+32*np.exp(-((v-.38-.04*np.sin(u*13))/.08)**2)-36*v
    elif kind == HORN:
        fabric += 24*np.cos(v*75+np.sin(u*12))-56*v
    elif kind == METAL:
        fabric += 39*np.sin(u*21)+31*np.cos(v*9)
    elif kind != PLAIN:
        fabric += (16*np.sin(phase)-32*np.maximum(0, np.cos(phase*1.3))**6)*(.55+.45*np.cos(v*7+u*36))
        fabric -= 29*np.exp(-v*10) + 12*v
    fabric += np.random.default_rng(307+kind).normal(0, 4, x.shape)
    pic = Image.fromarray(np.stack((fabric,x*0,x*0), axis=-1).clip(0,255).astype('uint8'))
    d = ImageDraw.Draw(pic)
    gold, ink, pale = (190,205,0), (122,0,156), (210,95,0)
    def line(points, color=gold, w=3):
        d.line(points, color, width=w, joint='curve')
    if kind in (COAT, STITCH, WOOL, LEAF, ASH, LINEN, LAPEL, WAVE, LEATHER):
        for edge in (12, 497):
            line([(0,edge),(512,edge)], ink, 7)
            for i in range(0,512,10):
                line([(i,edge),(i+6,edge-1)], pale, 2)
        if kind not in (LEATHER,LAPEL):
            line([(0,434),(512,434)], ink, 6)
            line([(0,430),(512,430)], gold, 2)
            for i in range(0,520,64):
                line([(i,467),(i+32,440),(i+64,467),(i+32,493),(i,467)], gold if kind != LINEN else ink, 5)
                d.polygon([(i+22,467),(i+32,455),(i+42,467),(i+32,478)],gold)
        if kind in (LEAF, LINEN, ASH, COAT):
            for i in range(32,513,64):
                base = 310 if kind in (LEAF, ASH) else 370
                c = ink if kind == LINEN else pale
                line([(i,427),(i+7,base+34),(i,base)],c, 2)
                for j in range(base,400,25):
                    for s in [-1,1]:
                        d.polygon([(i+4,j+25),(i+15*s,j+19),(i+25*s,j-4),(i+10*s,j+5)],c)
        if kind in (LEAF,LAPEL,ASH,COAT):
            for i in (20,490):
                line([(i,0),(i,504)],ink,11)
                line([(i,0),(i,504)],gold,4)
        if kind == LAPEL:
            for edge in (479,490):
                line([(0,edge),(512,edge)],pale,4)
            for i in range(-10,530,21):
                line([(i,447),(i+22,447)],(168,91,0),4)
                for sign in (-1,1):
                    d.polygon([(i,447),(i+6,447-sign*15),(i+21,447-sign*24),
                               (i+13,447-sign*7)],(183,99,0))
        if kind == WOOL:
            for y0 in (326,351,415):
                line([(0,y0),(512,y0)],pale,9)
            for i in range(0,512,32):
                line([(i,360),(i+16,402),(i+32,360)], ink, 9)
    if kind == STRIPE:
        for i in range(0,512,64):
            line([(i,0),(i,512)],(125,0,220),29)
    if kind == BOOT:
        for i in range(30,421,73):
            for s in (-1,1):
                line([(256+s*52,i),(256-s*52,i+67)],ink,12)
                line([(256+s*52,i),(256-s*52,i+67)],pale,5)
                d.ellipse((250+s*52,i-6,262+s*52,i+6), fill=gold)
    return pic


def portrait(p, page, index):
    scale = 2
    skin = np.array(list(bytes.fromhex(p.skin)))
    y,x = np.mgrid[:256*scale,:256*scale]/scale
    def spot(cx,cy,w,h):
        return np.exp(-((abs(x-128)-cx)/w)**2-((y-cy)/h)**2)[:,:,None]
    base = skin + spot(0,151,73,74)*[14,15,17] - spot(0,68,103,46)*[37,47,38]
    base += spot(57,175,29,19)*[17,-28,-17] - spot(0,181,9,6)*[5,33,21]
    base -= spot(44,143,26,12)*[31,41,29] + spot(0,222,14,4)*[14,22,14]
    base -= spot(0,235,48,11)*[23,32,30] + spot(12,168,6,14)*[11,23,22]
    base += spot(0,171,6,14)*[25,26,21] + spot(48,166,13,5)*[13,15,17]
    base -= spot(40,139,26,8)*[14,23,25]
    im = Image.fromarray(base.clip(0,255).astype('uint8'))
    d = ImageDraw.Draw(im)
    child, old = p.build == 'child', p.build == 'elder'
    dark, lid = '#301c2a', '#823e38'
    senior = old or p.id in ('emeris','seyrel','oda','sanna')
    def stroke(pts,c,w=1):
        d.line([(a*scale,b*scale) for a,b in pts],fill=c,width=round(w*scale),joint='curve')
    def oval(x,y,a,b,c):
        d.ellipse(((x-a)*scale,(y-b)*scale,(x+a)*scale,(y+b)*scale), fill=c)
    for s in [-1,1]:
        cx = 128+s*(41+index%4)
        cy = 153+child*5+index%3
        def path(pts,c,w):
            stroke([(cx+s*a,cy+b) for a,b in pts],c,w)
        h = (15 if child else 11 if senior else 14 if p.id in WOMEN else 12) - index%3
        brow = 5 if p.id in WOMEN or child else 8
        tilt = (0, -4, 7, 0)[page] + index%5-2
        if p.id in ('dorun','rukka'):
            path([(-23,-15),(-6,-21),(13,-27),(23,-24)],'#664536' if old else dark,9)
        elif p.id=='oda':
            path([(-23,-32+tilt),(-15,-26),(3,-23),(16,-23),(24,-20)],dark,brow)
        else:
            path([(-22,-21+tilt),(-8,-25),(8,-28),(23,-22-tilt)],dark,brow)
        if page==3:
            path([(-17,2),(-10,-2),(1,-4),(13,-3),(22,1)], dark, 3)
        else:
            oval(cx,cy,21,h,'#fff3de')
            ember = p.folk=='embereye'
            iris = ['#407272','#8e5429','#51553a','#7d3820'][index%4]
            if p.id=='oda':
                iris = '#915230'
            oval(cx,cy, h*1.02,h+1,dark)
            oval(cx,cy+1,h*.87,h-1,'#ff991d' if ember else iris)
            oval(cx,cy-2,h*.44,h*.75,'#552021' if ember else '#27202c')
            oval(cx-4,cy-4,h*.29,h*.29,'#ffffff')
            oval(cx+3,cy+h*.53,2,1.5,'#fff099')
            path([(-21,1),(-12,-h+2),(-3,-h),(9,-h),(19,-h+4),(25,-h+1)],dark,4.7)
            path([(17,-h+5),(20,-2),(16,4)],dark,2.2)
            path([(14,h-2),(7,h+1)],lid,1)
        if senior:
            path([(-12,11),(1,14),(12,12)],'#a65e48',1)
            path([(17,-5),(22,-10),(27,-10)],lid,1.1)
        if old or p.id=='oda':
            path([(21,5),(28,8)],lid,1.6)
            path([(19,9),(25,12)],lid,1)
            path([(-25,33),(-18,42),(-14,55)],'#a36150',1.6)
        if index%3==0 and p.id!='oda':
            for a,b in [(6,18),(12,22),(16,17),(-2,21)]:
                oval(cx+a*s,cy+b,1,.9,'#ac6051')
    if old or p.id=='oda':
        for h in [103,110] if old else [111]:
            stroke([(102,h),(117,h+2),(134,h+3),(154,h)],'#b6755c',1.4)
    if p.id in ('dorun','ruhan','emeris','orvan'):
        for sign in (-1,1):
            cx = (128 + sign*43)*scale
            rim = 20 if p.id=='emeris' else 29
            d.ellipse((cx-30*scale,(161-rim)*scale,cx+30*scale,(161+rim)*scale),outline=dark,width=3*scale)
            stroke([(128+sign*72,152),(128+sign*95,146)],dark,2)
        stroke([(115,157),(125,154),(132,154),(141,157)],dark,3)
    stroke([(127,175),(124,181),(130,183)],lid,2)
    for side in (-1,1):
        stroke([(128+side*5,183),(128+side*9,182)],lid,1.6)
    oval(126,177,2,1,'#ffdaa0')
    if page in (1,2):
        h = 5 if page==2 else 9
        oval(128,207,9 if page==2 else 16,h,dark)
        oval(128,207+h/2,h*.95,h*.35,'#d7675b')
        if page==1:
            stroke([(116,203),(129,204),(140,202)],'#ffe8d8',3)
    else:
        bend = 3 if p.id=='oda' else -6 if child or p.id in ('tibb','pelda') else -2
        stroke([(107,206+bend),(118,206),(131,207),(140,206),(149,206+bend)],dark,3)
        stroke([(120,212),(130,213),(136,212)],'#b86757',2)
    return im.resize((256,256),Image.Resampling.LANCZOS)


if __name__ == '__main__':
    cloth = Image.new('RGB',(2048,2048))
    for k in range(FACE):
        cloth.paste(tile(k),(512*(k%4),512*(k//4)))
    cloth.save(OUT/'iplik.webp',quality=82)
    faces = Image.new('RGB',(2048,4096))
    for i,p in enumerate(PEOPLE):
        for j in range(4):
            faces.paste(portrait(p,j,i),(256*(i%8),256*(i//8)+1024*j))
    faces.save(OUT/'yuz.webp',quality=90)