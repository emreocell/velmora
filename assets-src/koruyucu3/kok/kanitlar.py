"""Lab çekimlerini aynı ölçekte karşılaştır."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'koruyucu2'))
from kanit import SHOTS, REF, INK, PAPER, RED, font, shot

NAME = 'kok3b'
MOVES = [('Yumruk','0.91'),('Süpürme','5.28'),('Çift vuruş','9.55'),
         ('Kökler','13.62'),('Kafes','17.43'),('Cilt yağmuru','21.27'),
         ('Yakalama','25.17'),('Spor soluğu','29.93'),('Çöküş','33.21')]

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
            [(REF/'m-kok-on.png','Hedef'),(frame(0),'Ön'),(frame(3),'Çapraz')],
            [(REF/'m-kok-yan.png','Hedef'),(frame(1),'Yan'),(frame(2),'Arka')],
            [(REF/'m-kok-parca.png','Detay'),(frame(4),'Yüz'),(frame(5),'Kitap')]],445,375)
    else:
        sheet('hedef-yan',[
            [(REF/'m-kok-on.png','Hedef · ön'),(frame(0),'Ön'),(frame(2),'Arka')],
            [(REF/'m-kok-yan.png','Hedef · yan'),(frame(1),'Yan'),(frame(3),'Çapraz')],
            [(REF/'m-kok-parca.png','Parça levhası'),(frame(4),'Oyma yüz'),(frame(5),'Açık kitap')]],1040,960)
        sheet('eski-yeni',[[(shot(prefix,i),name+' · '+angle) for prefix,name in [('once','Önce'),(NAME,'Yeni')]]
              for i,angle in [(0,'Ön'),(3,'Çapraz'),(4,'Yüz'),(5,'Açık kitap')]],950,884)
        cells = [(frame(t),label+'  /  '+str(round(float(t)-i*4,2)).replace('.',',')+' sn')
                 for i,(label,t) in enumerate(MOVES)]
        sheet('hamle',[cells[i:i+3] for i in range(0,9,3)],900,600)
