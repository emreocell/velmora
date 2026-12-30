"""Suskun'un mektup kâğıdı: lifli, hafif ıslanmış, el yazılı dört şerit. Satırlar yollanmamış mektuplardandır.
python -B assets-src/koy2/suskun_boya.py -> public/models/suskun/mektup.webp"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, KAT, SATIR, PUNTO = 2048, 512, 4, 2, 37
SOZLER = (
    'Sana söyleyemediğim ne varsa bu kâğıda yazdım, sonra yine katlayıp sakladım. Belki bir gün okursun.',
    'Geç kaldım, biliyorum. Kapının önünde durdum, elimi kaldırdım, vuramadım. Işığın hâlâ yanıyordu.',
    'Deniz çekilince iskelede bekledim. Gelmeyeceğini biliyordum, yine de iki fincan çay koydum masaya.',
    'Affet demek kolaymış sanırdım. Üç kelime yazdım, üçünü de sildim. Bu mektup dördüncü denemem.',
    'Kızgın değilim artık. Yalnız özlüyorum. Bunu yüzüne söylemek isterdim, rüzgâra değil.',
    'Teşekkür etmedim sana hiç. O kış sobayı kim yaktı, ekmeği kim böldü, hepsini biliyordum.',
    'Yarın yollarım dedim, yarın hiç gelmedi. Şişenin ağzını mumla kapattım, adını üstüne yazmadım.',
    'Dönersen bahçe kapısı açık. Anahtar eski yerinde. Bir şey söylemen gerekmez, gel otur yeter.',
)
rng = np.random.default_rng(31)


def bulut(w, h, gx, gy):
    g = rng.random((gy, gx), 'f4')
    g = np.concatenate([g, g[:, :1]], 1)
    im = Image.fromarray(g).resize((int(w*(gx+1)/gx), h), Image.BICUBIC)
    return np.asarray(im)[:, :w]


ton = .5*bulut(W, H, 28, 9)+.3*bulut(W, H, 90, 26)+.2*bulut(W, H, 400, 100)
lif = bulut(W, H, 60, 256)*.6+bulut(W, H, 700, 170)*.4
leke = np.clip((bulut(W, H, 18, 6)*.65+bulut(W, H, 60, 18)*.35-.56)*7, 0, 1)
kenar = np.clip(1-np.abs(leke-.5)*2, 0, 1)
kagit = np.array([240, 229, 204], 'f4')*(.9+.14*ton[..., None])*(.98+.04*lif[..., None])
kagit += (np.array([176, 172, 150])-kagit)*leke[..., None]*.2
kagit += (np.array([128, 112, 88])-kagit)*kenar[..., None]*.12
kat = 2
yazi = Image.new('L', (W*kat, H*kat), 0)
d = ImageDraw.Draw(yazi)
kalem = ImageFont.truetype('segoesc.ttf', PUNTO*kat)
serit = H*kat/KAT
for i, satir in enumerate(SOZLER):
    x, y = 14*kat, serit*(i//SATIR+(.3 if i % SATIR == 0 else .74))
    # Satır, şeridin iki ucunu birbirine bağlayacak kadar açılır.
    kelime = satir.split()
    bos = (W*kat-sum(d.textlength(k, kalem) for k in kelime))/len(kelime)
    assert 8*kat < bos < 60*kat, (satir, bos/kat)
    for k in kelime:
        d.text((x, y+rng.uniform(-1.5, 1.5)*kat), k, fill=int(rng.uniform(205, 255)), font=kalem, anchor='lm', stroke_width=1)
        x += d.textlength(k, kalem)+bos
yazi = np.asarray(yazi.resize((W, H), Image.LANCZOS), 'f4')/255
sis = np.asarray(Image.fromarray((yazi*255).astype('u1')).filter(ImageFilter.GaussianBlur(3.5)), 'f4')/255
murekkep = np.clip(yazi*(1-.35*leke)+sis*leke*.5, 0, 1)[..., None]
renk = kagit+(np.array([34, 40, 74])-kagit)*murekkep*.92
Path('public/models/suskun').mkdir(parents=True, exist_ok=True)
Image.fromarray(np.clip(renk, 0, 255).astype('u1')).save('public/models/suskun/mektup.webp', quality=82)
