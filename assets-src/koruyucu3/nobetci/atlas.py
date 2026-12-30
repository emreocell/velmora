"""Parça levhasındaki boyayı yüzlere ve saydam ot adasına ayır."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'koruyucu2'))
import ag

V, atlas, SIZE = ag.V, ag.atlas, ag.SIZE
parts, front = [Image.open(ag.REF/f'model/m-nobetci-{name}.png') for name in ('parca','on')]
atlas.paste(parts)
# Gri kâğıdı alfa kartının dışından ayır.
grass = V(parts.crop((1210,1076,1610,1440)).convert('RGBA'))
grass[:,:,3] = np.clip((grass[:,:,0].astype(float)-grass[:,:,2]-5)*16,0,255)
atlas.paste(Image.fromarray(grass),(1210,1076))
GRASS = (1211,1077,1609,1439)
STONE = [(x+6,y+6,u-6,v-6) for y,v,xs in [
    (576,662,[88,225,332,421]),(666,760,[88,176,296,420]),
    (764,842,[88,215,343,418]),(847,934,[87,165,290,417])]
    for x,u in zip(xs,xs[1:])]
ASHLAR = (91,582,414,925)
HUB = (878,607,1173,897)
IRON = (1367,732,1398,862)
GOLD = (1740,1307,1872,1340)
DARK = (1702,875,1765,895)

def patch(source, rect, pos):
    tile = source.crop(rect)
    x,y = pos
    atlas.paste(tile,pos)
    return (x+2,y+2,x+tile.width-2,y+tile.height-2)

WORN = patch(front,(390,448,442,546),(18,15))
MASON = patch(front,(681,515,747,625),(205,15))
BRICK = patch(front,(354,1119,451,1251),(310,15))
ROCK = patch(front,(639,1344,770,1500),(450,15))
WALLS = [ASHLAR,MASON,ROCK,WORN]
# Çan eteği ve bileziğin kabartması için kavisli şeritleri aç.
def unwrap(x, y, bow, h, dest):
    dx,dy = dest
    a = V(parts)
    band = a[np.rint(y+bow+np.arange(h)[:,None]).astype(int),x]
    atlas.paste(Image.fromarray(band),(dx,dy))
    return (dx+1,dy+1,dx+len(x)-2,dy+h-2)

u = np.arange(1680,1940)
BAND = unwrap(u,1308,-34*((u-1810)/130)**2,34,(16,235))
atlas.paste((245,234,204,255),(12,300,75,355))
LIGHT = (25,310,64,344)
