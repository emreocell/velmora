"""Ayna Koyu ve Rüzgâr Dişleri yapılarının ortak tabanı: resmin gördüğü yüz boyasını resimden, görmediği yüz eş parçasından alır."""
import json
import sys
from math import atan2, cos, degrees, pi, radians, sin

import cv2 as cv
import numpy as np

import yapi
from yapi import OUT, ROOT, TAU, X, Y, Building, atlas, boya, mix, mover, outline, unit
from parca import Part, Pile, Z
import kart

yapi.CARD_GAP = .0015                    # kartın arka yüzü kenarından koyu çizgi gibi taşmasın
EXTRA = {'tile': 'under', 'leaf': 'moss', 'log': 'wood', 'kaya': 'stone', 'govde': 'plaster', 'pano': 'wood', 'fici': 'wood', 'tahta': 'wood'}
SPOTS = np.array([[1, 1, 1], [5, 1, 1], [1, 5, 1], [1, 1, 5], [3, 3, 1], [1, 3, 3], [3, 1, 3]], float)
SPOTS /= SPOTS.sum(1, keepdims=True)
FACING, SHARE, WHOLE_SHARE, FOLD = .12, .7, .62, .3
DEPTH_SLACK, PLASTER_SLACK = .07, .5      # duvar, önüne asılan taş ve kepenkten boyasını yitirmez
HIDES = ('wood', 'tahta', 'stone', 'tile', 'under', 'rail', 'blue')    # önlerinde bitki varsa boyayı resimden almazlar
PLANT_LIMIT = .2
EVEN = ('stone', 'kaya')
SHADE = np.array([.46, .4, .52])
RAYS, MAP = 44, 760
SWAY = 3.                                   # `_SALIN` 1 iken asılı boy, metre


class Camera:
    """Dik duran resim düzlemi: odak, dönüş, ufuk; ölçek kapının boyundan."""
    def __init__(self, size, focal, yaw, horizon, ground, door, tall):
        self.size, self.f, self.h, self.cx = size, focal, horizon, size[0] / 2
        a = self.turn = radians(yaw)
        self.r, self.d = X * cos(a) + Y * sin(a), -X * sin(a) + Y * cos(a)
        u, top, sill = door
        distance = focal * tall / (sill - top) * self.ray(u, top)[1] / self.d[1]
        self.eye = distance * (-self.d + Z * (ground - horizon) / focal)

    @classmethod
    def corner(cls, size, focal, yaw, horizon, corner, ground, distance):
        """Ölçek öndeki dik köşenin uzaklığından: köşe orijinde, `corner` resimdeki yatay yeri, `ground` tabanı."""
        c = cls(size, focal, yaw, horizon, ground, (corner, horizon, horizon + 1), 1)
        c.eye = -distance * c.ray(corner, horizon) + Z * (ground - horizon) * distance / focal
        return c

    def ray(self, u, v):
        return self.d + (self.r * (u - self.cx) + Z * (self.h - v)) / self.f

    def at(self, u, v, y=0, axis=1):
        r = self.ray(u, v)
        return self.eye + r * ((y - self.eye[axis]) / r[axis])

    def depth(self, p):
        return (p - self.eye) @ self.d

    def project(self, p):
        d = np.asarray(p) - self.eye
        w = d @ self.d
        return np.stack([self.cx + self.f * (d @ self.r) / w, self.h - self.f * d[..., 2] / w], -1)

    def lab(self, center, side=False, grow=1.):
        x, y, z = (self.eye - center) * grow
        if side: x, y = y, -x
        return dict(width=self.size[0], height=self.size[1], focal=self.f, horizon=self.h, eye=[x, z, -y], yaw=degrees(self.turn) - 90 * side)


class Shown:
    """Bir bakışta hangi üçgenin önde olduğu: uzaktan yakına boyanmış sıra numaraları."""
    def __init__(self, screen, depth, size, inverse):
        self.size, self.inverse = size, inverse
        w = 1 / depth if inverse else depth
        a, b, c = screen[:, 0], screen[:, 1], screen[:, 2]
        m = np.stack([b - a, c - a], 1)
        det = np.linalg.det(m)
        flat = abs(det) < 1e-9
        m[flat] = np.eye(2)
        grad = np.einsum('kij,kj->ki', np.linalg.inv(m), np.stack([w[:, 1] - w[:, 0], w[:, 2] - w[:, 0]], 1))
        self.plane = np.concatenate([grad, (w[:, 0] - (grad * a).sum(1))[:, None]], 1)
        self.image = np.full((size[1], size[0]), -1, 'float32')
        points = np.int32(np.round(screen * 16))
        for i in np.argsort(-depth.mean(1)):
            if not flat[i]: cv.fillConvexPoly(self.image, points[i], float(i), cv.LINE_8, 4)
        self.image = self.image.astype(int)

    def front(self, screen):
        """Noktadaki en ön üçgen (yoksa -1) ve onun derinliği."""
        x, y = np.round(screen).astype(int).T
        inside = (x >= 0) & (y >= 0) & (x < self.size[0]) & (y < self.size[1])
        hit = np.where(inside, self.image[y.clip(0, self.size[1] - 1), x.clip(0, self.size[0] - 1)], -1)
        value = (self.plane[hit, :2] * screen).sum(1) + self.plane[hit, 2]
        return hit, np.where(hit < 0, np.inf, 1 / np.maximum(value, 1e-9) if self.inverse else value)


class Yapi(Building):
    crop = (0, 0, 2048, 1340)               # hedef resmin atlasa giren penceresi
    scale = 1.
    swatches, plants, pools = {}, {}, {}
    ban = ()                                # resmin kopyalanmayacağı kutular
    moving = {}
    slack = PLASTER_SLACK
    stain, share = .5, .3                   # örnek kiremit sayılmayacak soluk yerin mavi/kırmızı oranı
    grow = 1.                               # ölçülen metreyi kapıyı 2,1 m yapan orana getirir
    side = False                            # kapı resmin sağ yüzünde: model çeyrek döner, kapı yine +z'ye bakar
    plate = None                            # (kutu, atlas x, y, ölçek): duvarın önündekiler silinmiş ikinci resmi; yalnız sıva giyer
    erase, erase_shapes, texture = (), (), (0, 0, 64, 64)     # duvardan silinecek bitki kutuları ve çokgenler, temiz sıva
    name = ''

    def __init__(self, far):
        Pile.__init__(self, 123)
        self.far, self.at, self.samples, self.center, self.later = far, self.camera.at, {}, np.zeros(3), []
        self.moving = {}

    @classmethod
    def prepare(cls):
        """Atlas: üstte resim, altında malzeme alanları ve kartlar."""
        yapi.OFFSET, yapi.SCALE = np.array(cls.crop[:2]), cls.scale
        raw = cv.imread(str(ROOT / f'docs/ref/model/m-{cls.name}.jpg'))
        outside = cv.dilate(kart.backdrop(raw).astype('uint8'), np.ones((5, 5), 'uint8'))
        _, label = cv.distanceTransformWithLabels(outside, cv.DIST_L2, 5, labelType=cv.DIST_LABEL_PIXEL)
        filled = kart.counter_light(raw[outside == 0][label - 1])
        ground, leaf, bloom = kart.classes(cv.GaussianBlur(raw, (0, 0), 1.5))
        cls.plant = (leaf | bloom) & (outside == 0)
        cls.outside = outside > 0
        clean = cls.unplanted(raw, filled)
        if not cls.plate: filled = clean
        cls.light = filled @ kart.LUMA
        cls.woody = cls.timber(raw)
        cls.pale = cls.dirty(filled)
        x0, y0, x1, y1 = cls.crop
        picture = cv.resize(filled[y0:y1, x0:x1], None, fx=cls.scale, fy=cls.scale, interpolation=cv.INTER_AREA if cls.scale < 1 else cv.INTER_CUBIC)
        sheet = np.full((atlas.SIZE, atlas.SIZE, 4), 255, 'float32')
        sheet[..., :3] = 110
        h, w = picture.shape[:2]
        sheet[:h, :w, :3] = picture.clip(0, 255)
        table = {}
        cls.means = {}
        for kind, (x, y, w, h, ppm, recipe) in cls.swatches.items():
            patch = np.clip(recipe(raw, filled, w, h), 0, 255)
            sheet[y:y + h, x:x + w, :3], table[kind], cls.means[kind] = patch, (x, y, w, h, ppm), patch.mean((0, 1))
        if cls.plate:
            (a, b, c, d), x, y, k = cls.plate
            small = cv.resize(cls.bare(raw, filled, mask=~cls.outside)[b:d, a:c], None, fx=k, fy=k, interpolation=cv.INTER_AREA)
            sheet[y:y + small.shape[0], x:x + small.shape[1], :3] = small.clip(0, 255)
        yapi.SWATCH.clear()
        yapi.SWATCH.update(table)
        atlas.SWATCH = yapi.SWATCH
        parts = {name: make(raw) if callable(make) else kart.cut(raw, *make[:1], **make[1]) for name, make in cls.plants.items()}
        x, y, w, h = cls.shelf
        strip, places = kart.shelves(parts, w, h)
        sheet[y:y + h, x:x + w] = strip
        yapi.CARDS = {name: (x + a, y + b, c, d) for name, (a, b, c, d) in places.items()}
        cls.sheet = sheet.clip(0, 255).astype('uint8')

    timber = classmethod(lambda cls, raw: None)      # verilirse ahşap yalnız ahşap rengindeki yerden boyanır

    @classmethod
    def dirty(cls, filled):
        """Kiremidin ortasında kirli ve harçlı yer; oradan örnek alınmaz."""
        return filled[..., 0] > filled[..., 2] * cls.stain

    @classmethod
    def bare(cls, raw, filled, mask):
        """Yalnız sıva: önündeki kiriş, çan ve kumaşın yeri çevredeki sıvanın rengi ve temiz sıvanın dokusuyla dolar."""
        hue, sat, val = cv.split(cv.cvtColor(cv.GaussianBlur(raw, (0, 0), 1.5).astype('float32') / 255, cv.COLOR_BGR2HSV))
        known = mask & (sat < .27) & (val > .42) & (hue > 14) & (hue < 60)
        for shape in cls.erase_shapes: known &= cv.fillPoly(np.zeros(known.shape, 'uint8'), [np.int32(shape)], 1) == 0
        known = cv.erode(cv.morphologyEx(known.astype('uint8'), cv.MORPH_OPEN, np.ones((7, 7), 'uint8')), np.ones((7, 7), 'uint8')).astype('float32')
        fill, trust = np.zeros_like(filled), np.zeros(known.shape, 'float32')
        for size in (10, 30, 90, 270):
            weight = cv.GaussianBlur(known, (0, 0), size)
            tone = cv.GaussianBlur(filled * known[..., None], (0, 0), size) / np.maximum(weight, 1e-4)[..., None]
            share = np.clip(weight * 4, 0, 1) * (1 - trust)
            fill, trust = fill + tone * share[..., None], trust + share
        x, y, r, b = cls.texture
        grain = kart.quilt([filled[y:b, x:r] - cv.GaussianBlur(filled[y:b, x:r], (0, 0), 9) + 128], raw.shape[1] // 2, raw.shape[0] // 2, 48) - 128
        fill = fill / np.maximum(trust, 1e-3)[..., None] + np.tile(grain, (3, 3, 1))[:raw.shape[0], :raw.shape[1]]
        soft = cv.GaussianBlur(known, (0, 0), 2)[..., None]
        return filled * soft + fill * (1 - soft)

    @classmethod
    def unplanted(cls, raw, filled):
        """Sıvanın önündeki bitki ve ağ kendi kartında durur; duvarın resminden silinir, yeri çevresinin rengiyle dolar."""
        mask = np.zeros(raw.shape[:2], 'uint8')
        for x, y, r, b in cls.erase: mask[y:b, x:r] = cls.plant[y:b, x:r]
        mask = cv.dilate(mask, np.ones((9, 9), 'uint8'))
        for shape in cls.erase_shapes: cv.fillPoly(mask, [np.int32(shape)], 1)
        if not mask.any(): return filled
        half = cv.inpaint(cv.resize(filled.clip(0, 255).astype('uint8'), None, fx=.25, fy=.25, interpolation=cv.INTER_AREA), cv.resize(mask, None, fx=.25, fy=.25, interpolation=cv.INTER_NEAREST) | cv.resize(cv.dilate(mask, np.ones((5, 5), 'uint8')), None, fx=.25, fy=.25, interpolation=cv.INTER_NEAREST), 6, cv.INPAINT_TELEA)
        smooth = cv.resize(half, raw.shape[1::-1], interpolation=cv.INTER_CUBIC).astype('float32')
        x, y, r, b = cls.texture
        grain = filled[y:b, x:r] - cv.GaussianBlur(filled[y:b, x:r], (0, 0), 9)
        tall, wide = raw.shape[0] // grain.shape[0] + 1, raw.shape[1] // grain.shape[1] + 1
        tile = np.hstack([grain, grain[:, ::-1]] * wide)[:, :raw.shape[1]]
        tile = np.vstack([tile, tile[::-1]] * tall)[:raw.shape[0]]
        soft = cv.GaussianBlur(mask.astype('float32'), (0, 0), 2.5)[..., None]
        soft = np.maximum(soft, mask[..., None])
        return filled * (1 - soft) + (smooth + tile) * soft

    # --- parça -----------------------------------------------------------
    def add(self, p, f, kind, **o):
        extra = {k: o.pop(k, d) for k, d in dict(paint=None, box=None, pix=None, glow=0, key=None, auto=True, hang=None, patch=None).items()}
        q = Pile.add(self, p, f, kind, **o)
        q.glow, q.key, q.auto, q.hang = extra['glow'], extra['key'], extra['auto'] and extra['pix'] is None, extra['hang']
        q.live, q.uv = np.zeros(len(q.f), bool), np.zeros((len(q.f), 3, 2))
        if extra['pix'] is not None: q.uv = yapi.uv(extra['pix'])[q.f]
        elif extra['box'] is not None: self.sample(q, extra['box'])
        elif extra['patch'] is not None:
            x, y, w, h, _ = yapi.SWATCH[extra['patch'][0]]
            q.uv = ((np.array([x + 2, y + 2]) + np.asarray(extra['patch'][1]) * [w - 4, h - 4]) / atlas.SIZE)[q.f]
        else: boya._swatch(q, kind if kind in yapi.SWATCH else EXTRA.get(kind, kind), self.rng)
        return q

    def card(self, *args, **kw):
        start, hang = len(self.parts), kw.pop('hang', None)
        super().card(*args, **kw)
        for q in self.parts[start:]: q.auto, q.sheet, q.hang = False, True, hang

    def painted(self, name, corners, plane, axis=1, bulge=0, tilt=0, hang=None):
        """Resimdeki yerine konan kart: kutunun dört köşesi verilen düzleme taşınır."""
        x, y, r, b = corners
        a, c = self.at(x, y, plane, axis), self.at(r, b, plane + tilt, axis)
        right = self.at(r, y, plane, axis) - a
        w = np.linalg.norm(right)
        self.card(name, (a + self.at(r, y, plane, axis)) / 2 * [1, 1, 0] + Z * c[2], right / w, Z, w, a[2] - c[2], -Y if axis == 1 else X, bend=bulge, hang=hang)

    def copy(self, groups, move, group='kopya', skip=()):
        self.later.append((tuple(groups), move, group, tuple(skip)))

    # --- resimden boya ---------------------------------------------------
    def solve(self):
        tri = [boya.corners(q) for q in self.parts]
        solid = [i for i, q in enumerate(self.parts) if not getattr(q, 'sheet', False)]
        owner = np.concatenate([np.full(len(tri[i]), i) for i in solid])
        all_tri = np.concatenate([tri[i] for i in solid])
        cam = self.camera
        front = Shown(cam.project(all_tri), cam.depth(all_tri), cam.size, True)
        for i, q in enumerate(self.parts):
            if not q.auto: continue
            t = tri[i]
            n = boya.face_normals(t)
            view = cam.eye - t.mean(1)
            dot = np.einsum('ij,ij->i', n, view / np.linalg.norm(view, axis=1, keepdims=True))
            spots = np.einsum('sk,fkd->fsd', SPOTS, t).reshape(-1, 3)
            screen = cam.project(spots)
            hit, depth = front.front(screen)
            free = (hit < 0) | (owner[hit] == i) | (cam.depth(spots) < depth + (self.slack if q.kind == 'plaster' else DEPTH_SLACK))
            u, v = np.round(screen).astype(int).T
            inside = (u >= self.crop[0]) & (v >= self.crop[1]) & (u < self.crop[2]) & (v < self.crop[3])
            for x0, y0, x1, y1 in self.ban: inside &= ~((u > x0) & (u < x1) & (v > y0) & (v < y1))
            u, v = u.clip(0, cam.size[0] - 1), v.clip(0, cam.size[1] - 1)
            seen = (free & inside & ~self.outside[v, u]).reshape(-1, len(SPOTS)).mean(1)
            green = self.plant[v, u].reshape(-1, len(SPOTS)).mean(1) if q.kind in HIDES else np.zeros(len(t))
            if self.woody is not None and q.kind in ('wood', 'tahta'): green += (~self.woody[v, u]).reshape(-1, len(SPOTS)).mean(1) * .5
            area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
            if q.whole:
                facing = area * (dot > FACING)
                share = (seen * facing).sum() / max(facing.sum(), 1e-9) if facing.sum() > .3 * area.sum() else 0
                q.live[:] = share > WHOLE_SHARE and (green * facing).sum() / facing.sum() < PLANT_LIMIT
            else:
                by = lambda x: boya._by_face(q, x)
                q.live = (by((dot > FACING).astype(float)) > .99) & (by(seen) > SHARE) & (by(green) < PLANT_LIMIT)
            q.uv[q.live] = yapi.uv(cam.project(t[q.live]))
            if self.plate and q.kind == 'plaster':
                (a, b, c, d), x, y, k = self.plate
                pix = cam.project(t)
                on = q.live & ((pix > [a, b]) & (pix < [c, d])).all((1, 2))
                q.uv[on] = ((pix[on] - [a, b]) * k + [x, y]) / atlas.SIZE
            if q.live.any(): self.fold(q, dot)
            q.light = float(np.percentile(self.light[v, u], 30))
            q.stained = q.kind == 'tile' and (green.mean() > .02 or self.pale[v, u].mean() > self.share)
            if self.woody is not None and q.kind in ('wood', 'tahta'): q.stained = (~self.woody[v, u]).mean() > .12
        self.borrow()
        for q in self.parts:
            if q.kind == 'plaster' and q.live.any() and not q.live.all(): self.match(q)

    def fold(self, q, dot):
        """Yuvarlak parçanın arkada kalan yanağı, gören yanağın aynasını giyer."""
        paint = lambda faces, points: yapi.uv(self.camera.project(q.p[points]))
        columns = getattr(q, 'columns', 0)
        if columns:             # yarım boru: sütunlar ortadan katlanır
            quad = q.face
            strip = columns - 1
            facing = np.bincount(quad, dot) / np.bincount(quad)
            other = quad // strip * strip + strip - 1 - quad % strip
            hidden = np.nonzero((facing[quad] < FOLD) & (facing[other] > facing[quad]))[0]
            points = q.f[hidden]
            q.uv[hidden] = paint(hidden, points // columns * columns + columns - 1 - points % columns)
        sides = getattr(q, 'sides', 0)
        if not sides: return
        for ring in range(len(q.p) // sides - 1):
            faces = np.nonzero(q.face // sides == ring)[0]
            seen = {int(q.face[k]) % sides for k in faces if q.live[k]}
            if not seen or len(seen) == sides: continue
            for k in faces:
                side = int(q.face[k]) % sides
                if side in seen: continue
                ahead, behind = (next(d for d in range(1, sides + 1) if (side + s * d) % sides in seen) for s in (1, -1))
                seam = side + ahead if ahead < behind else side - behind + 1
                if (2 * seam - side - 1) % sides not in seen: seam = None
                column = q.f[k] % sides
                near = np.where((column - side) % sides < 2, side + (column - side) % sides, column)
                points = (2 * seam - near) % sides if seam is not None else (near + (ahead if ahead < behind else -behind)) % sides
                q.uv[k] = paint(k, q.f[k] // sides * sides + points)
                q.live[k] = True

    def lathe(self, centre, profile, sides, kind, **o):
        q = super().lathe(centre, profile, sides, kind, **o)
        q.sides = sides
        return q

    def block(self, *args, **o):
        """Taşın duvara gömülü arka yüzü çizilmez."""
        q = super().block(*args, **o)
        keep = q.face < q.face.max()
        q.f, q.face, q.live, q.uv = q.f[keep], q.face[keep], q.live[keep], q.uv[keep]
        return q

    def paint_at(self, q, k):
        x, y = self.camera.project(q.p[q.f[k]].mean(0)).round().astype(int)
        return self.soft[min(max(y, 0), self.soft.shape[0] - 1), min(max(x, 0), self.soft.shape[1] - 1)]

    def borrow(self):
        """Görünmeyen parça, aynı biçimli görünen bir eşinin boyasını giyer."""
        pools = {}
        choice = {q.key for q in self.parts if getattr(q, 'prize', False) and q.live.any()}
        for q in self.parts:
            if q.key and q.live.any() and not getattr(q, 'stained', False) and (q.key not in choice or getattr(q, 'prize', False)): pools.setdefault((q.key, len(q.f)), []).append(q)
        for key, pool in pools.items():
            pool.sort(key=lambda q: -q.light)
            if len(pool) > 5: del pool[round(len(pool) * .7):]
        lum = lambda q, k: self.paint_at(q, k) @ kart.LUMA
        tones = [lum(q, k) for q in self.parts if q.kind in EVEN for k in np.nonzero(q.live)[0][::3]]
        lit = np.percentile(tones, 72) * .84 if tones else 0
        for q in self.parts:
            pool = pools.get((q.key, len(q.f))) if q.key and not q.live.all() else None
            if not pool: continue
            order = [pool[i] for i in self.rng.permutation(len(pool))]
            for face in np.unique(q.face[~q.live]):
                own = np.nonzero(q.face == face)[0]
                donor = next((d for d in order if d is not q and d.live[own].all() and (q.kind not in EVEN or min(lum(d, k) for k in own) > lit)), None)     # gölgedeki taş örnek olmaz
                if donor is not None: q.uv[own] = donor.uv[own]

    def match(self, q):
        """Resmin bittiği yerde sıva alanının rengi yandaki boyaya yaklaşır."""
        t = boya.corners(q)
        px = self.camera.project(t[q.live].mean(1)).round().astype(int)
        blurred = self.soft
        near = blurred[px[:, 1].clip(0, blurred.shape[0] - 1), px[:, 0].clip(0, blurred.shape[1] - 1)]
        ratio = near / self.means[q.kind]
        at = t[q.live].mean(1)
        q.tone, q.near = np.ones((len(q.f), 3, 3)), np.ones((len(q.f), 3))
        for k in np.nonzero(~q.live)[0]:
            for j in range(3):
                d = np.linalg.norm(at - t[k, j], axis=1)
                w = np.exp(-d * d / .18) + 1e-9
                gain = (ratio * w[:, None]).sum(0) / w.sum()
                q.near[k, j] = np.exp(-(d.min() / 1.1) ** 2)
                q.tone[k, j] = 1 + (np.clip(gain, .55, 1.12) - 1)[::-1] * np.exp(-(d.min() / 1.6) ** 2)

    # --- gölge ------------------------------------------------------------
    def occlusion(self):
        """Her köşeden yarım küreye bakış: kapalı kalan pay soğuk gölge olur. Yer de ışığı keser."""
        solid = [q for q in self.parts if not getattr(q, 'sheet', False)]
        tri = np.concatenate([boya.corners(q) for q in solid])
        owner = [q for q in self.parts if getattr(q, 'occlude', True)]
        points = np.concatenate([boya.corners(q).reshape(-1, 3) for q in owner])
        normals = np.concatenate([q.normals.reshape(-1, 3) for q in owner])
        starts = points + normals * .05
        total, open_ = np.zeros(len(points)), np.zeros(len(points))
        middle, reach = (tri.min((0, 1)) + tri.max((0, 1))) / 2, np.linalg.norm(np.ptp(tri.reshape(-1, 3), 0)) / 2 + .1
        for i in range(RAYS):
            z = 1 - 1.55 * (i + .5) / RAYS
            a = i * 2.399963
            d = np.array([sqrt_(1 - z * z) * cos(a), sqrt_(1 - z * z) * sin(a), z])
            weight = np.maximum(normals @ d, 0)
            total += weight
            if z < -.02: continue
            side = unit(np.cross(d, [.31, .77, .55]))
            basis = np.stack([side, np.cross(d, side)], 1)
            flat = lambda p: ((p - middle) @ basis / reach + 1) * MAP / 2
            view = Shown(flat(tri), -(tri @ d) + 100, (MAP, MAP), False)
            _, depth = view.front(flat(starts))
            open_ += weight * (-(starts @ d) + 100 < depth + .05)
        light = np.where(total > 0, open_ / np.maximum(total, 1e-6), 1)
        at = 0
        for q in owner:
            n = len(q.f) * 3
            q.ao_light = light[at:at + n].reshape(-1, 3)
            at += n

    def save(self, folder):
        self.build()
        self.solve()
        for groups, move, group, skip in self.later:
            for q in [q for q in self.parts if q.group in groups and q.kind not in skip]:
                g = move(np.array([q.grain, np.zeros(3)]))
                flip = getattr(move, 'mirror', False)
                c = Part(move(q.p), q.f[:, ::-1] if flip else q.f, q.kind, g[0] - g[1], q.soft, group, q.whole, q.uv[:, ::-1] if flip else q.uv, None, q.ao, q.occlude)
                c.live, c.auto, c.glow, c.tint, c.hang = np.zeros(len(q.f), bool), False, q.glow, q.tint, q.hang
                if hasattr(q, 'sheet'): c.sheet = True
                if hasattr(q, 'fixed'): c.fixed = unit(np.subtract(*move(np.array([q.fixed, np.zeros(3)]))))
                self.parts.append(c)
        boya.normals(self.parts)
        for q in self.parts:
            if hasattr(q, 'fixed'): q.normals = np.broadcast_to(q.fixed, q.normals.shape)
        self.occlusion()
        name, total, bins = 'uzak' if self.far else 'yakin', {}, {}
        for q in self.parts:
            moves = q.group in self.moving
            key = q.group + ('_uzak' if self.far else '') if moves else name
            total[q.group] = total.get(q.group, 0) + len(q.f)
            p = boya.corners(q)
            p[..., 2] = np.maximum(p[..., 2], 0)
            strength = (.95 - .67 * (q.near if hasattr(q, 'near') else np.where(q.live, 1, 0)[:, None])) * (.45 if getattr(q, 'sheet', False) else 1)
            shade = np.clip((1 - q.ao_light) * 1.25 - .16, 0, 1) * strength
            color = 1 - (1 - SHADE) * shade[..., None]
            if q.tint is not None: color *= np.asarray(q.tint)[q.f]
            if hasattr(q, 'tone'): color *= q.tone
            hang = np.zeros((*p.shape[:2], 1)) if q.hang is None else np.clip((q.hang - p[..., 2:]) / SWAY, 0, 1)
            glow = np.full((*p.shape[:2], 1), q.glow)
            p, n = (p - (self.moving[q.group] if moves else self.center)) * self.grow, q.normals
            if self.side: p, n = (np.stack([v[..., 1], -v[..., 0], v[..., 2]], -1) for v in (p, n))
            bins.setdefault(key, []).append(np.concatenate([p, n, q.uv, color, glow, hang], 2))
        for key, items in bins.items():
            mesh = np.concatenate(items)
            assert np.isfinite(mesh).all(), key
            mesh.astype('<f4').tofile(folder / (key + '.bin'))
        print(name, sum(total.values()), total)
        return list(bins)

    # --- ortak biçimler --------------------------------------------------
    def tiles(self, low0, low1, shape, cols, rows, sag=.05, kind='tile', arch=.075, key='kiremit', under='under', across=4, thick=.02, donor=True, inner=0):
        """Çatı yüzü. low0-low1 saçak (soldan sağa), `shape` düzlem üstünde (u: saçak boyunca 0..1, s: yukarı metre) çokgen."""
        low0, low1 = np.asarray(low0, float), np.asarray(low1, float)
        along = unit(low1 - low0)
        width = np.linalg.norm(low1 - low0)
        shape = np.array(shape, float)
        n = self.up_normal
        up = unit(np.cross(n, along))
        tall = shape[:, 1].max()
        def at(u, s):
            return low0 + along * u * width + up * s - n * sag * sin(pi * min(1, max(0, s / tall))) + n * .03 * sin(u * 7) * (s > .1)
        def span(u):
            cross = [a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]) for a, b in zip(shape, np.roll(shape, -1, 0)) if (a[0] - u) * (b[0] - u) < 0]
            return (min(cross), max(cross)) if len(cross) > 1 else (0, 0)
        # Alt örtü: uzakta çatının kendisi.
        nu, nv = (6, 3) if self.far else (8, 4)
        edges = np.linspace(shape[:, 0].min(), shape[:, 0].max(), nu + 1)
        pts, pix = [], []
        for v in range(nv + 1):
            for u in edges:
                lo, hi = span(np.clip(u, edges[0] + 1e-4, edges[-1] - 1e-4))
                s = lo + (hi - lo) * v / nv
                pts.append(at(u, s) - n * (0 if self.far else thick))
                pix.append([u, 1 - s / tall])
        f = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
        self.add(pts, f, under, out=n, patch=(under, pix), soft=.8)
        if self.far: return at
        back = np.array(pts) - n * .05
        self.add(back, f, 'wood', out=-n, auto=False)
        step = tall / rows
        for i in range(cols):
            a, b = i / cols, (i + 1) / cols
            lo, hi = span((a + b) / 2)
            for j in range(rows):
                s0, s1 = j * step - (.05 if j == 0 else .03), (j + 1) * step
                if s0 + step * .45 < lo or s0 + step * .5 > hi: continue
                s1 = min(s1, hi + .12)
                slip = self.r(-.03, .03)
                full = donor and all(x <= s0 + .06 and y >= s1 for x, y in (span(a), span(b)))
                self.shingle(at(a, s0 + slip), at(b, s0 + slip), at(b, s1), at(a, s1), n, arch, inner if inner and j else across, key, kind).prize = full
        return at

    def slates(self, profile, y0, y1, rows, cols, along=Y, side=1, keep=None, key='arduvaz', thick=.055, lap=.35, eave=.06):
        """Kavisli yüzde arduvaz. `profile`: saçaktan sırta kesit noktaları; `side` yüzün `along` ekseninin hangi yanına baktığı."""
        pts = np.array(profile, float)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
        tall, s = s[-1], s / s[-1]
        at = lambda t: np.array([np.interp(t, s, pts[:, k]) for k in range(3)])
        up = lambda t: unit(at(min(1, t + .03)) - at(max(0, t - .03)))
        d = along * side
        if side < 0: y0, y1 = y1, y0
        normal = lambda t: unit(np.cross(d, up(t)))
        nu, nv = (3, 5) if self.far else (7, 10)
        base, pix = [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                base.append((at(j / nv) + along * mix(y0, y1, i / nu), normal(j / nv)))
                pix.append([i / nu, 1 - j / nv])
        cells = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
        cells = [c for c in cells if keep is None or keep(np.mean([base[k][0] for k in c], 0), .35)]
        self.add([p - n * (0 if self.far else .015) for p, n in base], cells, 'under', out=normal(.4), patch=('under', pix), soft=.8)
        self.add([p - n * .1 for p, n in base], cells, 'tahta', out=-normal(.4), soft=.8)
        if self.far: return
        for j in range(rows):
            cut = np.linspace(0, 1, cols + 1)[1:-1] + (.5 / cols if j % 2 else 0)
            cut = np.r_[0, np.sort(cut + self.rng.uniform(-.22, .22, cols - 1) / cols).clip(.3 / cols, 1 - .3 / cols), 1]
            for a, b in zip(cut, cut[1:]):
                t0, t1 = j / rows, min(1, (j + 1 + lap) / rows)
                u, n = up((t0 + t1) / 2), normal((t0 + t1) / 2)
                ya, yb = mix(y0, y1, a) + .008 * side, mix(y0, y1, b) - .008 * side
                lift, slip, skew = self.r(.02, .045), self.r(-.06, .02) - eave * (j == 0), self.r(-.025, .025)
                low, high = at(t0) + u * slip + n * lift, at(t1) + n * .008
                p = [low + along * ya, low + along * yb + u * skew, high + along * yb, high + along * ya]
                if keep is not None and not keep(np.mean(p, 0), 0): continue
                p += [p[0] - n * thick, p[1] - n * thick]
                q = self.add(np.array(p) + n * thick, [(0, 1, 2, 3), (4, 5, 1, 0), (4, 0, 3), (1, 5, 2)], 'tile', whole=True, soft=.15, key=key, grain=u)
                q.tint = np.full((6, 3), self.r(.9, 1.06))

    def boards(self, a, b, low, top, width=.26, relief=.035, key='tahta'):
        """Dik tahtalardan duvar, a'dan b'ye soldan sağa; `top(u)` u metredeki üst kenar."""
        d, n = unit(b - a), unit(np.cross(b - a, Z))
        size = np.linalg.norm(b - a)
        if not callable(top): top = (lambda v: lambda u: v)(top)
        count = max(2, round(size / (size / 4 if self.far else width)))
        cut = np.linspace(0, size, count + 1)
        cut[1:-1] += self.rng.uniform(-.2, .2, count - 1) * size / count
        for u0, u1 in zip(cut, cut[1:]):
            h0, h1 = top(u0), top(u1)
            if min(h0, h1) - low < .08: continue
            r = 0 if self.far else self.r(0, relief)
            face = [a + d * (u0 + .004) + Z * h0, a + d * (u1 - .004) + Z * h1, a + d * (u1 - .004) + Z * low, a + d * (u0 + .004) + Z * low]
            self.slab([p + n * r for p in face], -n * (.06 + r), 'tahta', key=key)

    def bell(self, hook, drop, r, h=None, kind='bronz', key='cancik', sides=8):
        """İpe asılı küçük çan; `hook` asıldığı yer, `drop` ağzına kadar boy."""
        h = h or r * 2.1
        c = hook - Z * drop
        o = dict(hang=hook[2])
        self.rope([hook, c + Z * (h + r * .5)], .016, sides=3, **o)
        profile = [(1, 0), (1.04, .05), (.82, .22), (.66, .45), (.58, .74), (.42, .9), (.14, 1)]
        self.lathe(c, [(r * a, h * t) for a, t in (profile[::3] if self.far else profile)], 4 if self.far else sides, kind, key=key, **o)
        if self.far: return
        ring = [c + Z * (h + r * .22) + X * r * .24 * cos(a) + Z * r * .28 * sin(a) for a in np.linspace(0, TAU, 7)]
        for p, q in zip(ring, ring[1:]): self.tube(p, q, r * .07, 3, kind=kind, auto=False, caps=False, **o)
        self.ball(c - Z * r * .12, r * .16, kind, None, 5, 2).hang = hook[2]

    def shingle(self, a, b, c, d, n, arch, across, key, kind):
        lift = self.r(.03, .05)
        q = self.tile(a, b, c, d, n, arch * self.r(.88, 1.1), lift, across, skirt=False)
        q.key, q.kind, q.columns = key, kind, across + 1
        return q

    def caps(self, path, r, count, up=Z, key='mahya', bed=True, seen=True):
        """Mahya ya da eğik sırt boyunca üst üste binen yarım borular; path altta başlar."""
        path = np.array(path, float)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        at = lambda t: np.array([np.interp(t * s[-1], s, path[:, k]) for k in range(3)])
        if self.far: count = max(1, count // 4)
        for i in range(count):
            a, b = at(i / count), at(min(1, (i + 1.12) / count))
            q = self.cap(a + up * .035, b, r * self.r(1.02, 1.1), r * .9, up, 3 if self.far else 5, 1.25)
            q.key, q.columns, q.auto = key, 4 if self.far else 6, seen
        if bed and not self.far:
            for i in range(4): self.beam(at(i / 4) - up * r * .3, at((i + 1) / 4) - up * r * .3, r * 2.1, r * .7, up, 1, 0, kind='mortar')

    def baluster(self, foot, h, r=.085, rail='rail', key='korkuluk'):
        """Karınlı taş dikme: alt ve üst plaka, armut gövde."""
        profile = [(.6, .1), (.5, .15), (1, .33), (.9, .48), (.58, .69), (.46, .8), (.6, .9)]
        if self.far:
            self.beam(foot, foot + Z * h, r * 1.5, r * 1.5, Y, 1, 0, kind=rail, key=key)
            return
        for z0, z1 in ((0, .1), (.9, 1)): self.slabs(foot + Z * h * z0, r * 1.9, r * 1.9, h * (z1 - z0), rail, key + '-plaka')
        q = self.lathe(foot, [(r * a, h * b) for a, b in profile], 7, rail)
        q.key = key

    def slabs(self, foot, w, d, h, kind='rail', key=None, along=X, bevel=0, **o):
        """Ayağı ortasında duran kutu; `bevel` üst ve alt kenarı pahlar."""
        side = np.cross(Z, along)
        ring = lambda k, z: [foot + along * a * (w / 2 - k) + side * b * (d / 2 - k) + Z * z for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        rings = [ring(0, 0), ring(0, h)] if not bevel or self.far else [ring(bevel, 0), ring(0, bevel), ring(0, h - bevel), ring(bevel, h)]
        return self.loft(rings, kind, key=key, soft=.45 if bevel else .2, **o)

    def ball(self, c, r, kind='rail', key='kure', sides=10, rows=5):
        if self.far: sides, rows = 6, 3
        a = np.linspace(-pi / 2 + .25, pi / 2 - .12, rows + 1)
        q = self.lathe(c, [(r * cos(t), r * sin(t)) for t in a], sides, kind)
        q.key, q.soft = key, 1
        return q

    def steps(self, faces, run, kind='stone', key='basamak', bulge=.025):
        """Basamak taşları: her yüz [sol üst, sağ üst, sağ alt, sol alt]."""
        for face in faces:
            if self.far: self.slab(face, run, kind, key=key)
            else: self.block(face, run, kind, round_=.13, bulge=bulge, key=key)

    def curtain(self, name, centre, right, w, h, out, turns=2, hang=None):
        """Aynı eksende kesişen kartlar: sarkan salkım, saksı bitkisi."""
        for i in range(1 if self.far and turns < 3 else turns):
            a = pi * i / turns
            r = right * cos(a) + np.cross(Z, right) * sin(a)
            self.card(name, centre, r, Z, w, h, out if i == 0 else unit(np.cross(r, Z)), hang=hang)

    def rope(self, points, r=.02, kind='rope', sides=5, **o):
        if self.far: sides = 3
        for a, b in zip(points, points[1:]): self.tube(a, b, r, sides, kind=kind, caps=False, auto=o.get('auto', True), hang=o.get('hang'))

    def stones(self, polygons, y, depth, axis=1, kind='stone', key=None):
        """Resimde köşeleri işaretlenmiş taşlar."""
        for shape in polygons:
            face = [self.at(*p, y, axis) for p in shape]
            back = (Y if axis == 1 else -X) * depth
            if self.far or len(face) != 4: self.loft([face, [p + back for p in face]], kind, key=key)
            else: self.block(face, back, kind, round_=.12, bulge=.02, key=key)

    def corner(self, c, x, y, w, d, z0, z1, depth=.09, key='kose', flare=.22):
        """Tek parça köşe taşı: pahlı kutu; x ve y duvarların içine bakar."""
        e = min(.05, (z1 - z0) * .2)
        flare *= max(0, 1 - (z0 + z1) / 2.6) ** 1.4
        o = c - (x + y) * (depth * .6 + flare)
        ring = lambda k, z: [o + x * a + y * b + Z * z for a, b in ((k, k + e), (k + e, k), (w - k, k), (w - k, d - k), (k, d - k))]
        q = self.loft([ring(e, z0 + .01), ring(0, z0 + e), ring(0, z1 - e), ring(e, z1 - .01)], 'stone', soft=.55, key=key)
        if key: q.key = key

    def boxed(self, name):
        return self.plants[name][0]

    def pot(self, c, r, h, name, size):
        self.group = 'saksi'
        q = self.lathe(c, [(r * .68, 0), (r * .92, h * .74), (r * 1.06, h * .75), (r * 1.08, h), (r * .9, h), (r * .88, h * .9)], 6 if self.far else 12, 'terra')
        q.key = 'saksi'
        self.group = 'cicek'
        self.curtain(name, c + Z * (h * .86), self.camera.r, size, size * .92, -self.camera.d, 2 if self.far else 3)

    def window(self, outer, pane, shutters, sill, plane, axis=1, group='pencere', bars=(), kind=None):
        """Kemerli pencere: taş çerçeve, camlı ya da kepenkli göz, taş denizlik."""
        out = -Y if axis == 1 else X
        at = lambda p, d: self.at(*p, plane - d if axis == 1 else plane + d, axis)
        self.group = group
        if self.far: outer, shutters = [outer[0], *outer[1:-1:2], outer[-1]], [[s[0], s[-3], s[-2], s[-1]] for s in shutters]
        self.loft([[at(p, .015) for p in pane], [at(p, -.05) for p in pane]], kind or ('glass' if bars else 'blue'))
        ring = np.array(pane, float)
        inner = [np.array([np.interp(k, range(len(ring)), ring[:, i]) for i in (0, 1)]) for k in np.linspace(0, len(ring) - 1, len(outer))]
        for a, b, c, d in zip(outer, outer[1:], inner[1:], inner):
            self.loft([[at(p, .075) for p in (a, b, c, d)], [at(p, -.03) for p in (a, b, c, d)]], 'stone', soft=.3)
        self.stones([sill], plane - .13 if axis == 1 else plane + .13, .16, axis)
        for shape in shutters: self.loft([[at(p, .1) for p in shape], [at(p, .045) for p in shape]], 'blue')
        if self.far: return
        for line in bars: self.beam(at(line[0], .03), at(line[1], .03), .05, .05, out, 1, 0, kind='blue')

    def boulder(self, foot, w, d, h, kind='kaya', key='kaya', lean=(0, 0), sides=9):
        """Köşeleri yumuşak, düzensiz kaya."""
        if self.far: sides = 5
        turn = self.r(0, 1)
        cuts = ((-.12, .92), (.22, 1.), (.52, .95), (.8, .72), (1, .34)) if not self.far else ((-.1, 1), (.6, .9), (1, .5))
        wob = self.rng.uniform(.84, 1.12, sides)
        rings = []
        for t, k in cuts:
            near = wob * self.rng.uniform(.95, 1.05, sides) * k
            rings.append([foot + np.array([w / 2 * near[i] * cos(turn + i * TAU / sides) + lean[0] * t, d / 2 * near[i] * sin(turn + i * TAU / sides) + lean[1] * t, h * t + (.05 * h * sin(i * 2.4) if t == 1 else 0)]) for i in range(sides)])
        q = self.loft(rings, kind, soft=.95, key=key)
        q.sides = sides
        return q

    def cloth(self, name, corners, plane, axis, hang, rows=4):
        """Asılı flama: resimdeki kesimi, dalga verilmiş ince ızgara."""
        x, y, r, b = corners
        pick = lambda u, v: self.at(u, v, plane, axis)
        self.banner(name, lambda s, t: pick(mix(x, r, s), mix(y, b, t)), -Y if axis == 1 else X, hang, rows)

    def banner(self, name, place, out, hang, rows=4, flip=False):
        x, y, w, h = yapi.CARDS[name]
        nx, ny = (1, 2) if self.far else (3, rows)
        wave = lambda s, t: out * .1 * sin(t * 6 + s * 2.4) * t
        p = [place(i / nx, j / ny) + wave(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
        pix = np.array([[x + w * (1 - i / nx if flip else i / nx), y + h * j / ny] for j in range(ny + 1) for i in range(nx + 1)]) / atlas.SIZE
        f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
        for side in (1, -1):
            q = self.add(np.array(p) + out * side * .003, f, 'cloth', out=out * side, auto=False, soft=.8, hang=hang)
            q.uv, q.sheet = pix[q.f], True

    def plaster(self, a, b, low, high, nx, ny, flare=.22):
        """Sıvalı duvar: dibi dışa açılır."""
        n = unit(np.cross(b - a, Z))
        foot = lambda z: flare * max(0, 1 - z / 1.3) ** 1.4
        if self.far: nx, ny = max(1, nx // 4), max(2, ny // 4)
        return self.grid(lambda u, v: mix(a, b, u) + Z * mix(low, high, v) + n * foot(mix(low, high, v)), nx, ny, 'plaster', out=n, soft=.5)

    def quoin(self, rows, front, side):
        """Köşeyi saran taşlar: sol kenar, köşe, sağ kenar, üst, alt (resimde)."""
        if self.far: return
        for l, c, r, t, b in rows:
            corner = self.at(c, (t + b) / 2, front)
            z1, z0 = (max(0, self.at(c, v, front)[2]) for v in (t, b))
            w, d = np.linalg.norm(self.at(l, t, front) - self.at(c, t, front)), np.linalg.norm(self.at(r, t, side, 0) - self.at(c, t, side, 0))
            self.corner(np.array([side, front, 0]), -X, Y, w, d, z0, z1)

    def footing(self, a, b, phase=0):
        """Duvar dibine yer yer yığılan taşlar."""
        width, n = np.linalg.norm(b - a), unit(np.cross(b - a, Z))
        for u in np.arange(.35, width - .2, .42):
            tall = .2 + .5 * max(0, sin(u * 2.3 + phase * 9)) ** 2
            z = 0
            while z < tall:
                h, s = self.r(.22, .32), self.r(.36, .5)
                c = a + unit(b - a) * (u + self.r(-.08, .08)) + Z * (z + h / 2)
                ring = outline([0, 0], s, h, 9, .55, .3)
                self.rubble(np.array([c + n * (.22 * max(0, 1 - z / 1.3) ** 1.4 - .01) + unit(b - a) * p + Z * q for p, q in ring]), unit(b - a), Z, n, .1)
                z += h

    up_normal = Z


def grain(boxes, turn=False, block=40, gain=1., seed=1):
    """Resmin temiz yerlerinden büyütülen malzeme; `turn` dik damarı yatırır."""
    def recipe(raw, filled, w, h):
        parts = [filled[y:b, x:r] for x, y, r, b in boxes]
        return kart.quilt([cv.rotate(p, cv.ROTATE_90_CLOCKWISE) if turn else p for p in parts], w, h, block, seed) * gain
    return recipe


def flat(tone, noise=.12, seed=2):
    def recipe(raw, filled, w, h):
        rng = np.random.default_rng(seed)
        cloud = sum(cv.resize(rng.normal(0, 1, (max(2, h // k), max(2, w // k))).astype('float32'), (w, h), interpolation=cv.INTER_CUBIC) for k in (6, 17, 41)) / 2
        return np.float32(tone) * (1 + noise * cloud[..., None])
    return recipe


def roofing(quads):
    """Yan yana açılmış çatı parçaları: görünmeyen yüzlerin uzak boyası."""
    return lambda raw, filled, w, h: np.hstack([kart.warp(filled, q, w // len(quads) + 1, h) for q in quads])[:, :w]


def strips(quads, tall=44):
    """Verev duran kirişlerin damarı yataya açılır."""
    return lambda raw, filled, w, h: kart.quilt([kart.warp(filled, q, 240, tall) for q in quads], w, h, 32)


def calm(recipe, keep=.6, tone=None):
    """Küçük örnekten büyüyen sıvada tekrarlayan lekeler solar, yerine geniş ton oynaması gelir."""
    def soft(raw, filled, w, h):
        patch = recipe(raw, filled, w, h)
        mean = patch.mean((0, 1))
        return (np.float32(mean if tone is None else tone) + (patch - mean) * keep) * flat((1, 1, 1), .05)(raw, filled, w, h)
    return soft


def sqrt_(v):
    return max(0., v) ** .5


def make(cls, quality=78):
    folder = OUT / cls.name
    folder.mkdir(parents=True, exist_ok=True)
    cls.prepare()
    raw = cls.sheet[..., :3]
    blank = cv.imread(str(ROOT / f'docs/ref/model/m-{cls.name}.jpg'))
    cls.soft = cv.GaussianBlur(kart.counter_light(blank), (0, 0), 14)
    cv.imwrite(str(folder / 'atlas.webp'), cls.sheet, [cv.IMWRITE_WEBP_QUALITY, quality])
    cv.imwrite(str(folder / 'atlas.jpg'), raw)
    near = cls(False)
    keys = near.save(folder) + cls(True).save(folder)
    meta = dict(alpha=True, out=f'public/models/koy3/{cls.name}.glb', light=True, sway=True, keys=keys, camera=near.camera.lab(near.center, near.side, near.grow), pivots={})
    for group, pivot in near.moving.items():
        x, y, z = (pivot - near.center) * near.grow
        if near.side: x, y = y, -x
        meta['pivots'][group] = [x, z, -y]
    print(json.dumps(meta['camera']))
    (folder / 'model.json').write_text(json.dumps(meta))
