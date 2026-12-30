"""python -B assets-src/koruyucu2/geyik_kanit.py [tur]"""
import sys
from PIL import Image, ImageDraw, ImageOps
from kanit import SHOTS, REF, INK, PAPER, RED, font, shot

MOVES = [('gore','0.8'),('toss','5.42'),('charge','9.82'),('leap','13.17'),
         ('rear','17.48'),('beam','21.92'),('shards','25.36'),('kick','28.84'),('herd','33.21')]


def plate(name,title,rows,width):
    height = width*9//16
    gap,label,top = 16,49,81
    canvas = Image.new('RGB',(gap+len(rows[0])*(width+gap),top+len(rows)*(height+label+gap)),PAPER)
    pen = ImageDraw.Draw(canvas)
    pen.text((gap,10),title,INK,font(42,True))
    pen.text((canvas.width-gap,38),'AYAZ GEYİĞİ    /    3B',RED,font(22,True),anchor='rm')
    for j,row in enumerate(rows):
        for i,(path,text) in enumerate(row):
            x,y = gap+i*(gap+width),top+j*(height+label+gap)
            with Image.open(path) as frame:
                scaled = ImageOps.pad(frame.convert('RGB'),(width,height),Image.Resampling.LANCZOS,color='#c5c3c4')
                canvas.paste(scaled,(x,y))
            pen.text((x+2,y+height+5),text,INK,font(24,True))
    canvas.save(SHOTS/f'geyik-{name}.jpg',quality=95,subsampling=0)


if __name__=='__main__':
    trial = sys.argv[1] if len(sys.argv)>1 else None
    plate('tur-'+trial if trial else 'hedef-yan','Hedef ve model',[
        [(REF/f'm-geyik-{key}.png',label+'   /   Hedef'),(shot('geyik3b',i),label+'   /   Oyun malzemesi')]
        for i,(key,label) in enumerate(zip(['yan','on','arka'],['Yan','Ön','Arka']))],640 if trial else 1440)
    if not trial:
        plate('eski-yeni','Aynı iskelet ve ışık',[
            [(shot('once',i),'Önce   /   '+label),(shot('geyik3b',i),'Yeni   /   '+label)]
            for i,label in [(3,'Çapraz'),(0,'Yan'),(4,'Baş'),(5,'Üst')]],1184)
        poses = [(shot('geyik3b',t),move+'   /   '+format(float(t)-4*i,'.2f').replace('.',',')+' sn')
                 for i,(move,t) in enumerate(MOVES)]
        plate('hamle','Dokuz hamle', [poses[i:i+3] for i in range(0,9,3)],1024)
