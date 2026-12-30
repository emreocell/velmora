"""Hedef yan resimlerden koşumsuz, yelesiz gövde plakası: örtülen yer çevresindeki renkle ve komşu tüy dokusuyla dolar."""
import cv2
import numpy as np
from olcu import *

REF = 'docs/ref/model/m-at-%s.png'
NAMES = ('1', '2', '5-yan')
MANE = [[(900,305),(925,240),(970,160),(1035,95),(1110,45),(1170,24),(1262,24),(1262,60),(1232,72),(1196,98),(1136,165),(1088,228),(1036,252),(990,268),(962,304),(925,312)],
        [(880,310),(885,230),(960,120),(1050,60),(1150,18),(1262,18),(1262,60),(1226,72),(1196,98),(1172,130),(1112,222),(1066,250),(1014,292),(975,332),(905,335)],
        [(850,300),(860,170),(960,70),(1100,10),(1265,5),(1262,60),(1240,64),(1214,92),(1160,140),(1112,205),(1085,250),(1062,292),(1014,340),(990,400),(925,412),(880,385)]]
FORELOCK = [[(1256,60),(1300,40),(1345,90),(1346,122),(1326,96),(1312,82),(1303,112),(1268,106)], [(1256,60),(1300,40),(1345,90),(1346,122),(1326,96),(1312,82),(1303,112),(1268,106)],
            [(1240,70),(1300,40),(1364,100),(1364,146),(1340,118),(1318,84),(1300,100),(1262,120),(1240,116)]]
EAR = [(1234,100),(1258,52),(1296,4),(1303,46),(1288,78),(1262,100)]
TAIL = [(100,280),(478,284),(452,330),(410,362),(398,420),(396,520),(398,620),(330,980),(100,980)]
SADDLE = [(612,258),(908,258),(914,474),(836,498),(834,596),(766,596),(768,500),(700,492),(608,458)]
STRAPS = [([(1244,46),(1237,80),(1240,113)], 21), ([(1240,113),(1270,155),(1296,190),(1312,212)], 20), ([(1237,118),(1226,160),(1222,204)], 19), ([(1243,110),(1270,95),(1296,80)], 17),
          ([(1322,212),(1350,195),(1380,182)], 20), ([(1312,226),(1300,250),(1286,282)], 22), ([(1300,240),(1270,275)], 18)]
KNOBS = [(1238,115,16), (1293,186,14), (1316,217,18)]
REINS = [[(955,255),(1010,300),(1070,325),(1140,338),(1180,340)], [(940,250),(1010,300),(1070,325),(1140,338),(1180,340)], [(1050,280),(1110,312),(1175,334),(1200,334)]]
# Örtünün altındaki kıl ayrıntısının alındığı açık tüy: resim sırasıyla (x0, y0). İkinci resmin sağrısı oymalıdır, birincininki kullanılır.
PATCH, PATCH_FROM = 128, [(0, 975, 345), (0, 975, 345), (2, 490, 392)]


def gold_mask(img):
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    gold = (hsv[..., 0] > 18) & (hsv[..., 0] < 58) & (hsv[..., 1] > .24) & (hsv[..., 2] > .6)
    return cv2.dilate(gold.astype(np.uint8), np.ones((7, 7), np.uint8))


def fur_tile(i):
    """Döşenebilir ince fırça izi; ortalaması sıfır."""
    n, x, y = PATCH_FROM[i]
    a = cv2.imread(REF % NAMES[n])[y:y+PATCH, x:x+PATCH]
    a = (cv2.inpaint(a, gold_mask(a.astype(np.float32)/255), 5, cv2.INPAINT_TELEA) if i == 2 else a).astype(np.float32)/255
    a = a-cv2.GaussianBlur(a, (0, 0), 6)
    r = np.clip(np.minimum(np.arange(PATCH), PATCH-1-np.arange(PATCH))/28, 0, 1).astype(np.float32)
    w = np.minimum(r[None], r[:, None])[..., None]
    return a*w+np.roll(a, (PATCH//2, PATCH//2), (0, 1))*(1-w)


def outline():
    mask = np.zeros((1024, 1536), np.uint8)
    cv2.fillPoly(mask, [np.round(spline(TRUNK)*256).astype(np.int32)], 1, shift=8)
    for table in (FORE, HIND):
        t = np.array(table, float)
        ring = np.r_[np.c_[t[:, 1], t[:, 0]], np.c_[t[:, 2], t[:, 0]][::-1]]
        cv2.fillPoly(mask, [np.round(ring*256).astype(np.int32)], 1, shift=8)
    return mask


def spread(img, known, sigma=(3, 6, 12, 24, 48, 96)):
    """Bilinen renklerin en yakın ölçekte ağırlıklı ortalaması."""
    out, have = np.zeros_like(img), np.zeros(known.shape, np.float32)
    k = known.astype(np.float32)
    for s in sigma:
        w = cv2.GaussianBlur(k, (0, 0), s)
        c = cv2.GaussianBlur(img*k[..., None], (0, 0), s)/np.maximum(w, 1e-5)[..., None]
        use = np.clip(w*6, 0, 1)*(1-have)
        out += c*use[..., None]
        have += use
    return out+img[known].mean(0)*(1-have)[..., None]


def plate(i, body):
    img = cv2.imread(REF % NAMES[i]).astype(np.float32)/255
    big, thin = np.zeros(body.shape, np.uint8), np.zeros(body.shape, np.uint8)
    for ring in (MANE[i], FORELOCK[i], EAR, TAIL, SADDLE):
        cv2.fillPoly(big, [np.array(ring, np.int32)], 1)
    # Kuyruğun kökünden sağrıya düşen gölge gövdenin boyası değildir.
    cv2.circle(big, (410, 360), 28, 1, -1)
    for line, w in STRAPS+[(REINS[i], 32)]:
        cv2.polylines(thin, [np.array(line, np.int32)], False, 1, w+6, cv2.LINE_AA)
    for x, y, r in KNOBS:
        cv2.circle(thin, (x, y), r, 1, -1)
    if i == 2:
        # Altın çizgiler ışık maskesine ayrı çizilir; boyadan silinir.
        gold = gold_mask(img)
        cv2.circle(gold, (int(EYE[0]), int(EYE[1])), 22, 0, -1)
        gold[body == 0] = 0
        thin |= gold
    inside = cv2.erode(body, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    # Çizgiyle resmin arasında kalan fon da örtülü sayılır.
    paper = (np.abs(img-img[5:60, 5:60].mean((0, 1))).max(2) < .06).astype(np.uint8)
    paper = cv2.morphologyEx(paper, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    inside[cv2.dilate(paper, np.ones((13, 13), np.uint8)) > 0] = 0
    known = (inside > 0) & (big == 0) & (thin == 0)
    low = spread(img, known)
    high = img-spread(img, known, (3,))
    fur = np.tile(fur_tile(i), (1024//PATCH, 1536//PATCH, 1))
    near = cv2.inpaint((img*255).astype(np.uint8), thin, 5, cv2.INPAINT_TELEA).astype(np.float32)/255
    soft = lambda m, s: cv2.GaussianBlur(m.astype(np.float32), (0, 0), s)[..., None]
    out = img*(1-soft(thin, 1.2))+(near*.45+low*.55+.8*fur)*soft(thin, 1.2)
    hidden = np.maximum(big, 1-inside)
    # Kumaş altında kıl yönü kopyadan gelir; dışarıda yalnız yayılan renk kalır.
    out = np.where(hidden[..., None] > 0, low+fur*(big*inside)[..., None], out)
    seam = soft(hidden, 2.5)*(1-hidden[..., None])
    out = out*(1-seam)+(low+.7*high)*seam
    return np.clip(out, 0, 1), low, img


if __name__ == '__main__':
    body = outline()
    tiles = [np.concatenate([plate(i, body)[0][:700, 350:1420]], 1) for i in range(3)]
    cv2.imwrite('shots/calis/plaka.png', (np.concatenate(tiles, 1)[::1]*255).astype(np.uint8))
