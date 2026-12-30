"""Oyun labından alınmış görüntüleri eş ölçekte diz. python -B assets-src/koruyucu2/kanit.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / 'shots'
REF = ROOT / 'docs/ref/model'
PAPER, INK, RED = '#eee6d9', '#2d3246', '#95472f'
MOVES = [('peck','0.89'), ('sweep','4.71'), ('dive','9.49'), ('fan','12.78'),
         ('gust','17.18'), ('talon','20.79'), ('rain','25.42'), ('fly','29.7'), ('idle','33.1')]


def font(size, bold=False):
    return ImageFont.truetype('segoeuib.ttf' if bold else 'segoeui.ttf',size)


def plate(name, title, columns, rows, width):
    height = width*9//16
    gap, label, top = 18, 51, 93
    canvas = Image.new('RGB', (gap+columns*(width+gap),top+len(rows)*(height+label+gap)), PAPER)
    pen = ImageDraw.Draw(canvas)
    pen.text((gap,15),title,INK,font(44,True))
    pen.text((canvas.width-gap,38),'UÇURUM TURNASI   /   3B',RED,font(22,True),anchor='rm')
    for j,row in enumerate(rows):
        for i,(path,text) in enumerate(row):
            x,y = gap+i*(gap+width),top+j*(height+label+gap)
            with Image.open(path) as frame:
                canvas.paste(frame.resize((width,height),Image.Resampling.LANCZOS),(x,y))
            pen.text((x+2,y+height+7),text,INK,font(24,True))
    canvas.save(SHOTS/f'turna-{name}.jpg',quality=95,subsampling=0)


def shot(prefix,i):
    return SHOTS/f'{prefix}-{i}.png'


if __name__ == '__main__':
    plate('hedef-yan','Hedef ve model',2,[
        [(REF/f'm-turna-{key}.png',label+'   /   Hedef'),(shot('yeni',i),label+'   /   Oyun malzemesi')]
        for i,(key,label) in enumerate(zip(['on','arka','yan'],['Ön','Arka','Yan · katlı kanat']))],1280)
    plate('eski-yeni','Aynı iskelet, aynı ışık',2,[
        [(shot('once',i),'Önce   /   '+label),(shot('yeni',i),'Yeni   /   '+label)]
        for i,label in [(3,'Çapraz'),(2,'Katlı kanat'),(4,'Baş'),(5,'Göğüs')]],1120)
    poses = [(shot('turna3b',t),move+'   /   '+format(float(t)-4*i,'.2f').replace('.',',')+' sn')
             for i,(move,t) in enumerate(MOVES)]
    plate('hamle','Yedi hamle, uçuş ve bekleme',3,[poses[i:i+3] for i in range(0,9,3)],1024)
