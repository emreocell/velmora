"""Damar boyunca açılan kabuk, oyma yüz, ciltler ve yaprakların alfa adaları."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
sys.path.extend([str(HERE.parent/'nobetci'), str(HERE.parents[1]/'koruyucu2')])
import ag

V, atlas, SIZE = ag.V, ag.atlas, ag.SIZE
parts = Image.open(ag.REF/'model/m-kok-parca.png')
front = Image.open(ag.REF/'model/m-kok-on.png')
old = Image.open(ag.MODELS/'koruyucu/root-mother.webp')
atlas.paste((98,62,50,255),(0,0,SIZE,SIZE))
# Savaşın ürettiği diken, uçan cilt ve mühürlerin UV'leri sabit.
for box in [(1024,1152,1664,1664),(1792,1152,2048,1664)]:
    atlas.paste(old.crop(box),box[:2])

def patch(rect,x,y,cut=False):
    tile = parts.crop(rect).convert('RGBA')
    if cut:
        a = V(tile)
        a[:,:,3] = np.clip((a[:,:,1].astype(float)-a[:,:,2]-8)*18,0,255)
        a[:6,:,3] = a[-6:,:,3] = a[:,:6,3] = a[:,-6:,3] = 0
        if rect[0]==1792:
            a[145:,:27,3] = 0
            a[145:,-22:,3] = 0
        tile = Image.fromarray(a)
        tile.putalpha(tile.getchannel('A').filter(ImageFilter.MaxFilter(3)))
    atlas.paste(tile,(x,y))
    return (x+1,y+1,x+tile.width-1,y+tile.height-1)

patch((600,1020,1030,1500),1024,0)
FACE = V([1024,0])
GRAIN = patch((1180,50,1570,620),1490,0)
VINE = patch((1792,1384,1991,2024),1812,495,True)
MOSS = patch((1280,1555,1808,2016),1250,625,True)
LEAVES = [patch(rect,x,1720,True) for x,rect in [
    (1026,(48,1737,335,2008)),(1320,(368,1750,651,2016)),(1620,(659,1802,923,2010))]]
patch((1480,1040,2016,1360),1030,1170)
EDGES = [11,56,113,170,229,275,309,368,428,481,527]
SPINES = [(1033+x,1232,1027+y,1464) for x,y in zip(EDGES,EDGES[1:])]
# Açık kitabın iki sayfasını ayrı ayrı düzleştir.
for i,quad in enumerate([(43,30,72,106,155,110,134,48),(138,51,159,113,247,117,218,46)]):
    page = front.crop((1150,1300,1450,1490)).transform((100,140),Image.Transform.QUAD,quad,Image.Resampling.BICUBIC)
    # Mürekkep satırları sayfa kıvrımını geometriyle birlikte takip eder.
    page = V(page).astype(float)
    for line in range(16,130,8):
        for x in range(13,82):
            if (x*23+line)%11>2 and x<80-line%13:
                page[line:line+2,x] *= .68
    atlas.paste(Image.fromarray(page.astype('uint8')),(1030+105*i,530))
PAGES = [(1034+105*i,536,1126+105*i,664) for i in range(2)]
atlas.paste((255,222,126,255),(1050,815,1140,900))
GOLD = (1070,840,1120,880)

# Parça levhasındaki kökleri merkez çizgisi ve yerel yarıçapla izle.
PATHS = [
 [(704,45,46),(633,146,46),(547,243,49),(460,334,37),(371,409,24)],
 [(537,320,23),(526,397,32),(535,502,33),(519,560,39),(480,626,21)],
 [(765,94,20),(787,168,22),(817,279,22),(789,352,23),(723,411,15),(700,469,12)],
 [(355,43,23),(328,150,19),(319,228,21),(288,304,16),(275,386,10)],
 [(548,104,16),(493,195,22),(436,289,31),(366,381,21),(297,436,11)],
 [(425,418,33),(399,471,50),(371,528,45),(309,588,13)],
 [(563,304,9),(558,419,11),(567,486,12),(616,517,15),(713,582,13),(777,643,7)],
 [(577,677,21),(605,717,28),(683,761,34),(711,813,17),(672,865,13)],
]
def bark(path):
    pts = V([ag.curve(V(path,float),t) for t in np.linspace(0,1,512)])
    across = np.gradient(pts[:,:2],axis=0)[:,::-1]*[1,-1]
    across *= pts[:,2:]/np.linalg.norm(across,axis=1)[:,None]
    uv = pts[:,None,:2]+across[:,None,:]*np.linspace(-1,1,128)[None,:,None]
    x,y = np.moveaxis(np.rint(uv).astype(int),-1,0)
    tile = V(parts)[y,x].astype(float)
    # Birbirini izleyen koyu oyuk ve aydınlık kıymıklar.
    v,u = np.mgrid[:512,:128]
    flow = u+1.2*np.sin(v*.036)+5*np.sin(v*.012+u*.052)
    edge = 1.
    for x in (13,35,59,73,103,122):
        q = flow-x-1.7*np.cos(v*.024+x)
        fade = .52+.48*np.sin(v*.019-x)
        edge += fade*(.34*np.exp(-((q+3)/2.4)**2)-.55*np.exp(-(q/2.1)**2))
    edge += .056*np.cos(flow*.91+np.sin(v*.05))+.097*np.sin(flow*.32)
    tile = tile*(123/np.mean(tile[:,:,0]))**.74
    # Enine bantların ağırlığını azalt, lif yönünü koru.
    tile = .65*tile+.35*tile.mean(axis=0,keepdims=True)
    return (tile*.76+tile.mean(2,keepdims=True)*.24)*edge[:,:,None]*[.9,1.01,1.05]

tiles = [bark(p) for p in PATHS]
for i in range(8):
    a = np.vstack([tiles[(i+j*3)%8][::1 if j%2==0 else -1] for j in range(4)])
    for seam in (512,1024,1536):
        t = np.linspace(0,1,40)[:,None,None]
        a[seam-20:seam+20] = a[seam-20]*(1-t)+a[seam+20]*t
    atlas.paste(Image.fromarray(np.clip(a,0,255).astype('uint8')),(i*128,0))
