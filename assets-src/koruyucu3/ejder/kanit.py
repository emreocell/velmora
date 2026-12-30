"""python -B assets-src/koruyucu3/ejder/kanit.py [tur]"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'koruyucu2'))
from PIL import Image, ImageDraw, ImageOps
from kanit import SHOTS, REF, INK, PAPER, RED, font, shot

MOVES = [('Pençe','1.1'),('Ezme','5.15'),('Kuyruk','9.31'),('Soluk','13.92'),
         ('Dalış','18.17'),('Halka','21.34'),('Yıldırım','25.58'),('Kuyruklu yıldız','29.59'),('Nova','33.44')]

def plate(name,title,rows,width):
    height = width*9//16
    gap,label,top = 16,49,81
    canvas = Image.new('RGB',(gap+len(rows[0])*(width+gap),top+len(rows)*(height+label+gap)),PAPER)
    pen = ImageDraw.Draw(canvas)
    pen.text((gap,10),title,INK,font(42,True))
    pen.text((canvas.width-gap,38),'SON KORUYUCU    /    3B',RED,font(22,True),anchor='rm')
    for j,row in enumerate(rows):
        for i,(path,text) in enumerate(row):
            x,y = gap+i*(gap+width),top+j*(height+label+gap)
            with Image.open(path) as frame:
                scaled = ImageOps.pad(frame.convert('RGB'),(width,height),Image.Resampling.LANCZOS,color='#c5c3c4')
                canvas.paste(scaled,(x,y))
            pen.text((x+2,y+height+5),text,INK,font(24,True))
    canvas.save(SHOTS/f'ejder3b-{name}.jpg',quality=95,subsampling=0)



if __name__=='__main__':
    trial = sys.argv[1] if len(sys.argv)>1 else None
    rows = [(REF/'m-ejder-yan.png','Yan'),(REF/'m-ejder-on.png','Ön'),
            (REF/'m-ejder-parca.png','Arka'),(REF.parent/'15-ejderha.jpg','Çapraz'),
            (REF/'m-ejder-parca.png','Baş')]
    plate('tur-'+trial if trial else 'hedef-yan','Hedef ve model',[
        [(ref,'Parça çizimi' if i in (2,4) else 'Hedef'),(shot('ejder3b',i),label+'   /   Oyun malzemesi')]
        for i,(ref,label) in enumerate(rows)],510 if trial else 1360)
    if not trial:
        plate('eski-yeni','Aynı iskelet ve ışık',[
            [(shot('once',i),'Önce   /   '+label),(shot('ejder3b',i),'Yeni   /   '+label)]
            for i,label in [(3,'Çapraz'),(0,'Yan'),(4,'Baş'),(5,'Üst'),('2.27','Kül Tacı')]],1184)
        for name,t in [('omuz-1','2.54'),('omuz-2','0.79'),('kul-taci','2.27')]:
            with Image.open(shot('ejder3b',t)) as frame:
                frame.convert('RGB').save(SHOTS/f'ejder3b-{name}.jpg',quality=97,subsampling=0)
        for prefix,name,title in [('ejder3b','hamle','Dokuz hamle   /   Yakın ağ'),
                                  ('uzak','uzak','Dokuz hamle   /   Uzak ağ, 1,6 kat mesafe')]:
            poses = [(shot(prefix,t),move+'   /   '+format(float(t)-4*i,'.2f').replace('.',',')+' sn')
                     for i,(move,t) in enumerate(MOVES)]
            plate(name,title,[poses[i:i+3] for i in range(0,len(poses),3)],1024)
