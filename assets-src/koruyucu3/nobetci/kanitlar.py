"""Lab çekimlerini aynı ölçekte karşılaştır."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'koruyucu2'))
from kanit import SHOTS, REF, INK, PAPER, RED, font, shot

NAME = 'nobetci3b'
MOVES = [('Yumruk','1.04'),('Süpürme','5.33'),('Çift vuruş','9.68'),
         ('Sütun','13.58'),('Ayak darbesi','16.92'),('Hücum','21.55'),
         ('Çan','25.65'),('Işın','30.18'),('Taş yağmuru','33.66')]

def sheet(tag,rows,w,h):
    margin,label = 12,37
    size = margin+(w+margin)*len(rows[0]),margin+(h+label+margin)*len(rows)
    board = Image.new('RGB',size,PAPER)
    pen = ImageDraw.Draw(board)
    for j,row in enumerate(rows):
        for i,(path,title) in enumerate(row):
            x,y = margin+i*(margin+w),margin+j*(margin+label+h)
            with Image.open(path) as pic:
                tile = ImageOps.pad(pic.convert('RGB'),(w,h),Image.Resampling.LANCZOS,color='#c5c3c4')
            board.paste(tile,(x,y))
            pen.text((x+2,y+h+2),title,INK if i else RED,font(21,True))
    board.save(SHOTS/f'{NAME}-{tag}.jpg',quality=94,subsampling=0)

def frame(i):
    return shot(NAME,i)

if __name__=='__main__':
    if len(sys.argv)>1:
        sheet('tur-'+sys.argv[1],[
            [(REF/'m-nobetci-on.png','Hedef'),(frame(0),'Ön'),(frame(3),'Çapraz')],
            [(REF/'m-nobetci-yan.png','Hedef'),(frame(1),'Yan'),(frame(2),'Arka')]],465,440)
    else:
        sheet('hedef-yan',[
            [(REF/'m-nobetci-on.png','Hedef · ön'),(frame(0),'Ön'),(frame(2),'Arka')],
            [(REF/'m-nobetci-yan.png','Hedef · yan'),(frame(1),'Yan'),(frame(3),'Çapraz')],
            [(REF/'m-nobetci-parca.png','Parça levhası'),(frame(4),'Çan ve göz'),(frame(5),'Sırt')]],1040,960)
        sheet('eski-yeni',[[(shot(prefix,i),name+' · '+angle) for prefix,name in [('once','Önce'),(NAME,'Yeni')]]
              for i,angle in [(0,'Ön'),(3,'Çapraz'),(4,'Göğüs'),(5,'Sırt')]],950,884)
        cells = [(frame(t),label+'  /  '+str(round(float(t)-i*4,2)).replace('.',',')+' sn')
                 for i,(label,t) in enumerate(MOVES)]
        sheet('hamle',[cells[i:i+3] for i in range(0,9,3)],900,600)
