/** Ağaç iskeleti ve dal ucu kartları: gövde, kalın dal, ince dal, ucunda yaprak öbeği. Aynı tohum aynı ağacı verir. */
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from '../../contracts';
import { carve } from './rockShape';

export const TREE_KINDS = [
  'oak', 'oakTall', 'oakLean', 'poplar', 'fruit', 'almond', 'cypress', 'cypressSlim', 'bush', 'lilac', 'elder', 'ivystone', 'pine', 'pineLean', 'olive', 'bougainvillea',
  'windbent', 'windlow', 'heath', 'giant', 'mossoak', 'hazel', 'spruce', 'spruceSlim', 'frostbush', 'burnt', 'burntFork', 'cinderbush',
] as const;
export type TreeKind = (typeof TREE_KINDS)[number];

/** dal.webp karoları, soldan sağa ve yukarıdan aşağıya. */
const T = { oak: 0, oakGold: 1, poplar: 2, cypress: 3, pine: 4, almond: 5, olive: 6, lilac: 7, spruce: 8, bougainvillea: 9, fruit: 10, moss: 11, twig: 12, ivy: 13, bush: 14, heath: 15 } as const;

/** Büyüme biçimi: yaygın taç, sütun, şemsiye, rüzgâra yatık, katlı ladin, dipten çatallı çalı, yanık gövde, dev kök ağacı, sarmaşıklı taş. */
type Form = 'round' | 'column' | 'parasol' | 'swept' | 'tiers' | 'fan' | 'bare' | 'giant' | 'stone';
interface Shape {
  form: Form;
  /** Taç merkezi yüksekliği ve yarı eksenleri. */ crownY: number; crown: readonly [number, number, number];
  /** Yaprak öbeği sayısı ve yarıçapı; `cards` öbek başına (sütun ve katta toplam) dal ucu. */ blobs: number; blob: readonly [number, number]; cards: number; card: readonly [number, number];
  tiles: readonly [number, number]; trunk: number;
  /** Tacın yükseldikçe yana kayması (m). */ skew?: number;
  /** Dipten ayrılan ek gövde. */ stems?: number;
  /** Gövdeden çıkan kalın dal. */ limbs?: number;
  /** Dallardan sarkan yosun kartı. */ hanging?: number;
  /** Yaşlı ağaç: dilimli dip, uzun kökler, kovuk. */ old?: boolean;
}
export const SHAPES: Record<TreeKind, Shape> = {
  oak: { form: 'round', crownY: 5.5, crown: [4.3, 2.4, 4.1], blobs: 17, blob: [1, 1.42], cards: 25, card: [1.05, 1.5], tiles: [T.oak, T.oakGold], trunk: 0.46, limbs: 5 },
  oakTall: { form: 'round', crownY: 6.7, crown: [2.8, 3.4, 2.8], blobs: 17, blob: [0.92, 1.28], cards: 24, card: [1, 1.45], tiles: [T.oak, T.oakGold], trunk: 0.38, limbs: 5 },
  oakLean: { form: 'round', crownY: 6, crown: [3.2, 2.7, 2.7], blobs: 14, blob: [0.95, 1.35], cards: 26, card: [1.05, 1.5], tiles: [T.oakGold, T.oak], trunk: 0.36, skew: 2.6, limbs: 4 },
  poplar: { form: 'column', crownY: 7.6, crown: [1.3, 6, 1.25], blobs: 1, blob: [1, 1], cards: 380, card: [0.95, 1.6], tiles: [T.poplar, T.poplar], trunk: 0.23, limbs: 9 },
  fruit: { form: 'round', crownY: 2.9, crown: [1.75, 1.05, 1.7], blobs: 13, blob: [0.55, 0.8], cards: 18, card: [0.75, 1.1], tiles: [T.fruit, T.bush], trunk: 0.18, limbs: 4 },
  almond: { form: 'round', crownY: 3.1, crown: [2, 1.4, 1.9], blobs: 24, blob: [0.36, 0.58], cards: 11, card: [0.5, 0.78], tiles: [T.almond, T.almond], trunk: 0.17, limbs: 5 },
  cypress: { form: 'column', crownY: 5.6, crown: [0.98, 5.3, 0.98], blobs: 1, blob: [1, 1], cards: 400, card: [0.95, 1.5], tiles: [T.cypress, T.cypress], trunk: 0.18 },
  cypressSlim: { form: 'column', crownY: 4.5, crown: [0.66, 4.3, 0.66], blobs: 1, blob: [1, 1], cards: 300, card: [0.8, 1.25], tiles: [T.cypress, T.cypress], trunk: 0.13 },
  bush: { form: 'round', crownY: 0.36, crown: [0.8, 0.36, 0.8], blobs: 7, blob: [0.36, 0.52], cards: 16, card: [0.6, 0.9], tiles: [T.bush, T.bush], trunk: 0 },
  lilac: { form: 'round', crownY: 0.85, crown: [0.85, 0.7, 0.85], blobs: 11, blob: [0.36, 0.55], cards: 15, card: [0.6, 0.95], tiles: [T.lilac, T.bush], trunk: 0.05, stems: 4 },
  elder: { form: 'round', crownY: 8.8, crown: [8.8, 4.4, 8.4], blobs: 34, blob: [1.6, 2.4], cards: 34, card: [1.45, 2.15], tiles: [T.oak, T.oakGold], trunk: 1.05, limbs: 7, old: true },
  ivystone: { form: 'stone', crownY: 0.55, crown: [1.25, 1.05, 1], blobs: 1, blob: [1, 1], cards: 46, card: [0.7, 1.1], tiles: [T.ivy, T.ivy], trunk: 0 },
  pine: { form: 'parasol', crownY: 10.2, crown: [4.3, 1.4, 4], blobs: 20, blob: [1, 1.45], cards: 22, card: [1.05, 1.5], tiles: [T.pine, T.pine], trunk: 0.34, limbs: 6 },
  pineLean: { form: 'parasol', crownY: 7.6, crown: [3.2, 1.1, 2.9], blobs: 15, blob: [0.9, 1.25], cards: 21, card: [0.95, 1.35], tiles: [T.pine, T.pine], trunk: 0.28, skew: 3.1, limbs: 5 },
  olive: { form: 'round', crownY: 3.2, crown: [2.4, 1.25, 2.1], blobs: 16, blob: [0.65, 0.95], cards: 20, card: [0.85, 1.25], tiles: [T.olive, T.olive], trunk: 0.32, stems: 1, limbs: 4 },
  bougainvillea: { form: 'round', crownY: 0.85, crown: [1.3, 0.75, 1.1], blobs: 12, blob: [0.45, 0.75], cards: 18, card: [0.7, 1.05], tiles: [T.bougainvillea, T.bush], trunk: 0.05, stems: 3 },
  windbent: { form: 'swept', crownY: 4.4, crown: [4.6, 1.5, 1.6], blobs: 14, blob: [0.75, 1.2], cards: 24, card: [0.95, 1.4], tiles: [T.pine, T.olive], trunk: 0.3 },
  windlow: { form: 'swept', crownY: 1.7, crown: [2.6, 0.7, 1.1], blobs: 9, blob: [0.48, 0.76], cards: 22, card: [0.65, 1], tiles: [T.pine, T.olive], trunk: 0.15 },
  heath: { form: 'round', crownY: 0.22, crown: [0.75, 0.22, 0.75], blobs: 7, blob: [0.28, 0.42], cards: 13, card: [0.42, 0.62], tiles: [T.heath, T.heath], trunk: 0 },
  giant: { form: 'giant', crownY: 29, crown: [17, 8, 17], blobs: 34, blob: [3, 4.4], cards: 33, card: [3.2, 4.7], tiles: [T.oak, T.bush], trunk: 2.5, hanging: 90 },
  mossoak: { form: 'round', crownY: 7.4, crown: [4.5, 2.4, 4.2], blobs: 18, blob: [1.05, 1.55], cards: 23, card: [1.35, 1.9], tiles: [T.oak, T.bush], trunk: 0.46, stems: 1, limbs: 5, hanging: 34 },
  hazel: { form: 'round', crownY: 1.35, crown: [1.1, 0.8, 1.05], blobs: 10, blob: [0.45, 0.72], cards: 19, card: [0.75, 1.1], tiles: [T.bush, T.bush], trunk: 0.07, stems: 4 },
  spruce: { form: 'tiers', crownY: 7.6, crown: [3.7, 7, 3.7], blobs: 8, blob: [1, 1], cards: 330, card: [1, 2.3], tiles: [T.spruce, T.spruce], trunk: 0.26 },
  spruceSlim: { form: 'tiers', crownY: 5.7, crown: [2.3, 5.4, 2.3], blobs: 7, blob: [1, 1], cards: 215, card: [0.8, 1.7], tiles: [T.spruce, T.spruce], trunk: 0.17 },
  frostbush: { form: 'fan', crownY: 0.7, crown: [0.75, 0.6, 0.75], blobs: 1, blob: [1, 1], cards: 17, card: [1.1, 1.75], tiles: [T.twig, T.twig], trunk: 0 },
  burnt: { form: 'bare', crownY: 7.4, crown: [2.7, 3, 2.7], blobs: 9, blob: [1, 1], cards: 14, card: [1.1, 1.9], tiles: [T.twig, T.twig], trunk: 0.33 },
  burntFork: { form: 'bare', crownY: 5, crown: [2.6, 2.4, 2.4], blobs: 6, blob: [1, 1], cards: 8, card: [0.9, 1.5], tiles: [T.twig, T.twig], trunk: 0.46, stems: 1 },
  cinderbush: { form: 'fan', crownY: 0.55, crown: [0.6, 0.5, 0.6], blobs: 1, blob: [1, 1], cards: 13, card: [0.9, 1.4], tiles: [T.twig, T.twig], trunk: 0 },
};

export interface TreeGeometry { leaves: BufferGeometry; wood: BufferGeometry | null; /** Kare impostor karesinin kenarı. */ frame: number }

/** Kabuk dokusunun boyuna ve çevreye metre başına karesi. */
const BARK_LONG = 0.62, BARK_ROUND = 0.8;
/** Dip bu yüksekliğe kadar yosuna ve toprağa çalar. */
const STAIN = 0.9;
type Fold = (angle: number, t: number) => number;

/** Boru: r(t) yarıçap; fold kök dilimi ya da kovuk gibi enine kabartı, shade köşe koyuluğu verir. */
function tube(points: readonly Vector3[], r: (t: number) => number, segments: number, radial: number, fold: Fold = () => 1, shade: Fold = () => 1): BufferGeometry {
  const curve = new CatmullRomCurve3([...points]), g = new TubeGeometry(curve, segments, 1, radial, false), p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv');
  const long = curve.getLength() * BARK_LONG, round = Math.max(1, Math.round(r(0.3) * Math.PI * 2 * BARK_ROUND)), color = new Float32Array(p.count * 3), start = points[0]!.x + points[0]!.z;
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / (radial + 1)) / segments, side = (i % (radial + 1)) / radial, angle = side * Math.PI * 2, push = r(t) * fold(angle, t) - 1;
    p.setXYZ(i, p.getX(i) + n.getX(i) * push, p.getY(i) + n.getY(i) * push, p.getZ(i) + n.getZ(i) * push);
    uv.setXY(i, side * round, t * long + start);
    const low = Math.min(1, Math.max(0, 1 - p.getY(i) / STAIN)) * 0.45, dark = shade(angle, t);
    color[i * 3] = dark * (1 - low * 0.62); color[i * 3 + 1] = dark * (1 - low * 0.42); color[i * 3 + 2] = dark * (1 - low * 0.72);
  }
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.computeVertexNormals();
  // Borunun dikişinde ilk ve son sütun aynı normali paylaşır.
  const m = g.getAttribute('normal'), a = new Vector3(), b = new Vector3();
  for (let k = 0; k <= segments; k++) { const i = k * (radial + 1), j = i + radial; a.fromBufferAttribute(m, i).add(b.fromBufferAttribute(m, j)).normalize(); m.setXYZ(i, a.x, a.y, a.z); m.setXYZ(j, a.x, a.y, a.z); }
  return g;
}

/** Dal: çıkışta dışa, sonra yukarı kıvrılır; yolda bir iki kez yalpalar. Eğrisi çocuk dallar için geri verilir. */
function bough(from: Vector3, to: Vector3, rng: Rng, sag = 0.14): Vector3[] {
  const long = from.distanceTo(to), flat = Math.min(1, Math.hypot(to.x - from.x, to.z - from.z) / long), at = (k: number, drop: number, wild: number): Vector3 => {
    const v = from.clone().lerp(to, k); v.x += rng.range(-wild, wild) * long; v.z += rng.range(-wild, wild) * long; v.y -= drop * long * flat; return v;
  };
  return [from, at(0.33, sag, 0.07), at(0.68, sag * 0.75, 0.08), to];
}

interface Blob { at: Vector3; r: number }
/** Gövdeye bağlı dal: eğrisi ve yarıçapı; yeni dal en yakın noktasından çıkar. */
interface Limb { curve: CatmullRomCurve3; r0: number; r1: number }
const GOLDEN = 2.39996, UP = new Vector3(0, 1, 0);

/** Büyüyen ağacın odunu ve dal ucu kartları. */
class Growth {
  readonly wood: BufferGeometry[] = [];
  readonly limbs: Limb[] = [];
  /** Kartın kökü, ışık normali ve uzadığı yön. */
  readonly p = new Vector3(); readonly n = new Vector3(); readonly d = new Vector3();
  /** Kümenin ortak tonu: taç tek renk kütle olmaz. */ mood = 0.5;
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly way: number[] = [];
  private readonly corner: number[] = [];
  private readonly leaf: number[] = [];
  private readonly index: number[] = [];

  constructor(readonly s: Shape, readonly rng: Rng) {}

  /** `p`den `d` yönünde uzayan, `n`e göre ışık alan bir dal ucu koyar. */
  card(size: number, tile: number, ao: number): void {
    const { pos, index, p, n, d } = this, v = pos.length / 3, seed = this.mood * 0.65 + this.rng.next() * 0.35, flip = this.rng.next() < 0.5 ? -1 : 1;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.way.push(d.x, d.y, d.z); this.corner.push(x * flip, y); this.leaf.push(size, tile, ao, seed); }
    if (flip > 0) index.push(v, v + 1, v + 2, v, v + 2, v + 3); else index.push(v, v + 2, v + 1, v, v + 3, v + 2);
  }
  tile(): number { return this.rng.next() < 0.62 ? this.s.tiles[0] : this.s.tiles[1]; }

  /** Dalı örer ve çocuklarına açar. */
  grow(points: Vector3[], r0: number, r1: number, segments: number, radial: number): Limb {
    this.wood.push(tube(points, (t) => r0 + (r1 - r0) * t ** 0.8, segments, radial, (a, t) => 1 + 0.09 * Math.sin(a * 2 + t * 11)));
    const limb = { curve: new CatmullRomCurve3(points), r0, r1 };
    this.limbs.push(limb);
    return limb;
  }

  /** `to`ya en az bükülerek ulaşan dal noktasından yeni bir dal çıkarır. */
  reach(to: Vector3, thick: number, tip: number, segments: number, radial: number, sag = 0.1): Limb {
    let best = Infinity, from = to, r = thick;
    const q = new Vector3();
    for (const l of this.limbs) for (let k = 2; k <= 8; k++) {
      l.curve.getPoint(k / 8, q);
      const cost = q.distanceTo(to) * (q.y > to.y ? 1.7 : 1);
      if (cost < best) { best = cost; from = q.clone(); r = (l.r0 + (l.r1 - l.r0) * k / 8) * 0.8; }
    }
    return this.grow(bough(from, to, this.rng, sag), Math.min(thick, r), tip, segments, radial);
  }

  /** Dibi dilimlenip köklere ayrılan gövde. Yaşlı ağaçta kökler uzun, yüzü kovukludur. */
  bole(line: Vector3[], tip: number): void {
    const { rng, s } = this, r = s.trunk, old = s.old ?? false, lobes = old ? 6 : 5, turn = rng.range(0, 6), flare = old ? 1.25 : 0.95;
    const hollow = (a: number, t: number): number => { const u = Math.atan2(Math.sin(a - 1.2), Math.cos(a - 1.2)) / 0.42, v = (t - 0.5) / 0.115; return u * u + v * v; };
    this.wood.push(tube(line, (t) => r * (1 - (1 - tip) * t + flare * Math.exp(-t * 7.5)), old ? 26 : 12, old ? 26 : 11,
      (a, t) => { const h = old ? hollow(a, t) : 9; return (1 + (0.3 * Math.sin(a * lobes + turn + t * 2) + 0.08 * Math.sin(a * 11 - t * 7)) * Math.exp(-t * 4.6) + 0.045 * Math.sin(a * 3 + t * 14)) * (h < 1 ? 0.52 + 0.4 * h : 1 + 0.14 * Math.exp(-((h - 1.35) ** 2) * 5)); },
      (a, t) => (old && hollow(a, t) < 1.05 ? 0.12 : 1)));
    this.limbs.push({ curve: new CatmullRomCurve3(line.slice(1)), r0: r, r1: r * tip });
    const count = old ? 9 : 5;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng.range(-0.3, 0.3), long = r * (old ? rng.range(2.6, 4.6) : rng.range(2, 3)), bend = rng.range(-0.5, 0.5), foot = line[0]!, thick = r * rng.range(0.26, 0.4);
      const at = (k: number, y: number): Vector3 => new Vector3(foot.x + Math.cos(a + bend * k) * long * k, y, foot.z + Math.sin(a + bend * k) * long * k);
      this.wood.push(tube([at(0.16, r * 0.95), at(0.4, r * 0.4), at(0.7, thick * 0.2), at(1, -thick * 1.2)], (t) => thick * (1.2 - 0.8 * t), old ? 9 : 5, old ? 7 : 5, (b, t) => 1 + 0.12 * Math.sin(b * 2 + t * 9)));
    }
  }

  /** Öbekleri dal ucuyla giydirir: üst ve yanlar dolu, alt seyrek; altından dal görünür. squash öbeğin basıklığı. */
  fill(blobs: readonly Blob[], centre: Vector3, squash = 0.62, below = -0.3): void {
    const { s, rng, p, n, d } = this, [ax, ay, az] = s.crown, out = new Vector3(), away = new Vector3(), radii = new Vector3(ax + 1, ay + 1, az + 1);
    for (const b of blobs) {
      this.mood = rng.next();
      // Öbek küre değildir: dalın gittiği yana uzar, bir yanı alçalır.
      const turn = Math.atan2(b.at.z - centre.z, b.at.x - centre.x) + rng.range(-0.7, 0.7), cx = Math.cos(turn), cz = Math.sin(turn), stretch = rng.range(1.05, 1.42), tilt = rng.range(-0.22, 0.12);
      for (let i = 0; i < s.cards; i++) {
        const y = 1 - (1 - below) * ((i + 0.5) / s.cards) ** 0.92, a = i * GOLDEN + this.mood * 6 + rng.range(-0.3, 0.3), flat = Math.sqrt(1 - y * y), long = i % 6 === 5 ? 1.22 : 1, size = rng.range(...s.card) * long;
        out.set(Math.cos(a) * flat, y * squash, Math.sin(a) * flat);
        const along = out.x * cx + out.z * cz, across = out.z * cx - out.x * cz, far = b.r * rng.range(0.26, 0.6) * long;
        p.set(b.at.x + (along * stretch * cx - across * 0.84 * cz) * far, b.at.y + (out.y + along * tilt) * far, b.at.z + (along * stretch * cz + across * 0.84 * cx) * far);
        if (blobs.some((o) => o !== b && o.at.distanceTo(p) < o.r * 0.42)) continue;
        away.copy(p).sub(centre).divide(radii);
        const shell = Math.min(1, away.length()), lift = 0.5 + 0.5 * out.y;
        d.copy(out).addScaledVector(away.normalize(), 0.35); d.y = Math.max(d.y, 0) + 0.3; d.normalize();
        n.copy(out).multiplyScalar(0.85).addScaledVector(away, 0.3).addScaledVector(UP, 0.12).normalize();
        this.card(size, this.tile(), Math.min(1, (0.4 + 0.6 * shell ** 1.6) * (0.24 + 0.8 * lift) + 0.05));
      }
    }
  }

  /** Öbeğin içine giren çıplak ince dallar; yaprak aralarından görünür. */
  twigs(blobs: readonly Blob[], per: number, thick: number, squash = 0.7): void {
    const { rng } = this;
    for (const b of blobs) for (let i = 0; i < per; i++) {
      const a = (i / per) * 6.28 + rng.range(-0.5, 0.5), y = rng.range(-0.05, 0.75), flat = Math.sqrt(1 - y * y), long = b.r * rng.range(0.62, 0.9), end = new Vector3(b.at.x + Math.cos(a) * flat * long, b.at.y + y * long * squash, b.at.z + Math.sin(a) * flat * long), mid = b.at.clone().lerp(end, 0.5);
      mid.y -= long * 0.1;
      this.wood.push(tube([b.at, mid, end], (t) => thick * (1 - 0.75 * t), 3, 3));
    }
  }

  /** `from` çevresinden sarkan yosun; kartın üstü dala değer. */
  hang(from: readonly Vector3[], count: number, small: number, large: number): void {
    const { rng, p, n, d } = this;
    for (let i = 0; i < count; i++) {
      const at = from[Math.floor(rng.next() * from.length)]!, size = rng.range(small, large);
      this.mood = rng.next(); d.copy(UP);
      p.set(at.x + rng.range(-0.9, 0.9) * small, at.y - size * 0.92, at.z + rng.range(-0.9, 0.9) * small);
      n.set(p.x, 1.2, p.z).normalize();
      this.card(size, T.moss, 0.75);
    }
  }

  finish(): TreeGeometry {
    const leaves = new BufferGeometry();
    let top = 0, side = 0;
    for (let i = 0; i < this.pos.length; i += 3) { const reach = this.leaf[(i / 3) * 4]!, x = Math.abs(this.pos[i]! + this.way[i]! * reach * 0.6) + reach * 0.36, z = Math.abs(this.pos[i + 2]! + this.way[i + 2]! * reach * 0.6) + reach * 0.36; top = Math.max(top, this.pos[i + 1]! + reach * 0.95); side = Math.max(side, x, z); }
    for (const [name, data, size] of [['position', this.pos, 3], ['normal', this.nor, 3], ['aWay', this.way, 3], ['aCorner', this.corner, 2], ['aLeaf', this.leaf, 4]] as const) leaves.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
    leaves.setIndex(this.index);
    const wood = this.wood.length ? mergeGeometries(this.wood) : null;
    this.wood.forEach((g) => g.dispose());
    if (wood) { wood.computeBoundingBox(); const b = wood.boundingBox!; top = Math.max(top, b.max.y); side = Math.max(side, b.max.x, -b.min.x, b.max.z, -b.min.z); }
    return { leaves, wood, frame: Math.max(top * 1.03, side * 2.04) };
  }
}

/** Ağaç malzemesinin beklediği köşe rengi ve doku yeri olmayan kalıba ikisini de verir. */
function barked(g: BufferGeometry): BufferGeometry {
  const p = g.getAttribute('position'), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) + p.getZ(i); uv[i * 2 + 1] = p.getY(i); }
  g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
  if (!g.index) g.setIndex([...Array(p.count).keys()]);
  return g;
}

const FORMS: Record<Form, (g: Growth) => void> = {
  round(g) {
    const { s, rng } = g, [ax, ay, az] = s.crown, skew = s.skew ?? 0, centre = new Vector3(skew * 0.5, s.crownY - ay * 0.35, 0), blobs: Blob[] = [];
    for (let i = 0; i < s.blobs; i++) {
      // Altın açı: öbekler tacın çevresine eşit dağılır, araları gök gösterir.
      const y = 1 - 1.62 * ((i + 0.5) / s.blobs), a = i * GOLDEN + rng.range(-0.4, 0.4), flat = Math.sqrt(1 - y * y), k = rng.range(0.7, 1.04);
      blobs.push({ at: new Vector3(Math.cos(a) * flat * ax * k + skew * (0.5 + 0.5 * y), s.crownY + y * ay * k, Math.sin(a) * flat * az * k), r: rng.range(...s.blob) * (y < -0.3 ? 0.85 : 1) });
    }
    if (s.trunk) {
      const low = s.crownY - ay, fork = new Vector3(rng.range(-0.15, 0.15) * low + skew * 0.34, low * (s.old ? 0.86 : 0.78), rng.range(-0.12, 0.12) * low), R = s.trunk;
      if (s.limbs) {
        const bow = rng.range(-0.09, 0.09) * low;
        g.bole([new Vector3(0, -0.4, 0), new Vector3(bow + skew * 0.03, fork.y * 0.32, -bow), new Vector3(fork.x * 0.5 - bow, fork.y * 0.68, fork.z * 0.5 + bow), fork], 0.74);
        for (let i = 0; i < s.limbs; i++) {
          // Bir dal dümdüz yükselir, ötekiler yelpaze gibi açılıp tacın dörtte üçüne uzanır.
          const a = (i / (s.limbs - 1)) * Math.PI * 2 + rng.range(-0.35, 0.35), lead = i === s.limbs - 1, wide = lead ? 0.12 : rng.range(0.5, 0.72), rise = lead ? 0.5 : rng.range(-0.18, 0.3);
          g.grow(bough(new Vector3(fork.x, fork.y - rng.range(0, 0.16) * low, fork.z), new Vector3(skew * (0.6 + rise * 0.4) + Math.cos(a) * ax * wide, s.crownY + rise * ay, Math.sin(a) * az * wide), rng, 0.13), R * rng.range(0.5, 0.64), R * 0.2, s.old ? 11 : 8, s.old ? 9 : 7);
        }
      }
      for (let i = 0; i < (s.stems ?? 0); i++) {
        const a = i * GOLDEN + rng.range(-0.3, 0.3), end = new Vector3(Math.cos(a) * ax * 0.42, s.crownY - ay * rng.range(0, 0.5), Math.sin(a) * az * 0.42), foot = R * (s.limbs ? 0.5 : 2.2);
        g.grow([new Vector3(Math.cos(a) * foot, -0.3, Math.sin(a) * foot), new Vector3(Math.cos(a) * ax * 0.16, end.y * 0.45, Math.sin(a) * az * 0.16), end], R * (s.limbs ? 0.78 : 1), R * 0.4, 7, s.limbs ? 7 : 5);
      }
      const heavy = [...g.limbs];
      for (const b of blobs) { g.limbs.length = 0; g.limbs.push(...heavy); g.reach(b.at.clone().setY(b.at.y - b.r * 0.16), R * 0.24, R * 0.07, 5, s.old ? 5 : 4); }
      g.twigs(blobs, s.old ? 5 : 3, Math.max(0.012, R * 0.065));
    }
    g.fill(blobs, centre);
    if (s.hanging) g.hang(blobs.filter((b) => b.at.y < s.crownY + ay * 0.4).map((b) => b.at.clone().setY(b.at.y - b.r * 0.3)), s.hanging, 1.1, 2.6);
  },

  column(g) {
    const { s, rng, p, n, d } = g, [ax, ay, az] = s.crown, base = s.crownY - ay, H = ay * 2, sway = (): number => rng.range(-0.12, 0.12) * ax;
    const line = [new Vector3(0, -0.4, 0), new Vector3(sway(), base + H * 0.2, sway()), new Vector3(sway(), base + H * 0.55, sway()), new Vector3(0, base + H * 0.93, 0)], spine = new CatmullRomCurve3(line.slice(1));
    g.bole(line, 0.16);
    /** Alev kesiti: dipte dar, altta dolgun, uçta sivri. */
    const girth = (h: number): number => Math.sin(Math.PI * Math.min(1, 0.1 + h * 0.9) ** 0.62) ** 0.95;
    // Kavağın dik dalları: alt yarıda yaprağın altından görünür.
    const from = new Vector3();
    for (let i = 0; i < (s.limbs ?? 0); i++) {
      const h = (i / s.limbs!) * 0.6, a = i * GOLDEN, reach = girth(h + 0.15) * 0.72;
      spine.getPoint(h * 0.9, from);
      const end = new Vector3(from.x + Math.cos(a) * ax * reach, from.y + H * 0.2, from.z + Math.sin(a) * az * reach), mid = from.clone().lerp(end, 0.5);
      mid.y -= H * 0.03;
      g.wood.push(tube([from.clone(), mid, end], (t) => s.trunk * 0.32 * (1 - 0.75 * t), 5, 4));
    }
    for (let i = 0; i < s.cards; i++) {
      const h = ((i + rng.next()) / s.cards) ** 0.9, a = i * GOLDEN + rng.range(-0.4, 0.4), tuft = 0.5 + 0.5 * Math.sin(h * 31 + Math.sin(a * 3) * 2.4 + a * 2), wide = girth(h) * (0.84 + 0.3 * tuft), depth = rng.range(0.42, 0.94);
      if (i % 5 === 0) g.mood = rng.next();
      n.set(Math.cos(a), 0.3, Math.sin(a)).normalize(); d.set(Math.cos(a) * 0.42, 1, Math.sin(a) * 0.42).normalize();
      p.set(Math.cos(a) * ax * wide * depth, Math.max(0.45, base) + h * H * 0.9, Math.sin(a) * az * wide * depth);
      g.card(rng.range(...s.card) * (1 - 0.42 * h * h), g.tile(), (0.24 + 0.76 * depth ** 1.6) * (0.55 + 0.45 * tuft) * (0.8 + 0.2 * h));
    }
  },

  parasol(g) {
    const { s, rng } = g, [ax, ay, az] = s.crown, skew = s.skew ?? rng.range(-0.5, 0.5), H = s.crownY, blobs: Blob[] = [], bow = rng.range(0.25, 0.5) * (skew < 0 ? -1 : 1);
    const fork = new Vector3(skew * 0.8, H * 0.7, 0);
    g.bole([new Vector3(0, -0.4, 0), new Vector3(skew * 0.1 - bow, H * 0.24, 0.1), new Vector3(skew * 0.42 - bow, H * 0.5, -0.1), fork], 0.7);
    for (let i = 0; i < s.limbs!; i++) {
      const a = (i / s.limbs!) * Math.PI * 2 + rng.range(-0.3, 0.3), wide = rng.range(0.42, 0.62), from = fork.clone().setY(H * rng.range(0.62, 0.7));
      from.x -= (0.7 - from.y / H) * skew * 1.6;
      g.grow([from, new Vector3(skew * 0.9 + Math.cos(a) * ax * wide * 0.42, H * 0.77, Math.sin(a) * az * wide * 0.42), new Vector3(skew + Math.cos(a) * ax * wide, H - ay * 0.75, Math.sin(a) * az * wide)], s.trunk * rng.range(0.42, 0.56), s.trunk * 0.18, 8, 6);
    }
    for (let i = 0; i < s.blobs; i++) {
      const r = Math.sqrt((i + 0.5) / s.blobs), a = i * GOLDEN + rng.range(-0.3, 0.3);
      blobs.push({ at: new Vector3(skew + Math.cos(a) * r * ax, H + (1 - r * r) * ay * 0.9 + rng.range(-0.3, 0.3), Math.sin(a) * r * az), r: rng.range(...s.blob) * (1.1 - 0.25 * r) });
    }
    const heavy = [...g.limbs];
    for (const b of blobs) { g.limbs.length = 0; g.limbs.push(...heavy); g.reach(b.at.clone().setY(b.at.y - 0.25), s.trunk * 0.25, s.trunk * 0.07, 5, 4, 0.02); }
    for (let i = 0; i < 3; i++) { const a = rng.range(0, 6.28), y = H * rng.range(0.42, 0.6), x = skew * 0.4 - bow; g.wood.push(tube([new Vector3(x, y, 0), new Vector3(x + Math.cos(a) * 0.5, y + 0.05, Math.sin(a) * 0.5), new Vector3(x + Math.cos(a) * 0.95, y + 0.3, Math.sin(a) * 0.95)], (t) => s.trunk * 0.2 * (1 - 0.7 * t), 4, 4)); }
    g.twigs(blobs, 4, s.trunk * 0.06, 0.3);
    g.fill(blobs, new Vector3(skew, H - ay * 1.4, 0), 0.5, -0.12);
  },

  /** Rüzgâr +x yönünde eser: gövde yatar, taç bayrak gibi arkaya uzar. */
  swept(g) {
    const { s, rng } = g, [ax, ay, az] = s.crown, H = s.crownY, blobs: Blob[] = [], line = [new Vector3(0, -0.35, 0), new Vector3(ax * 0.05, H * 0.36, 0.08), new Vector3(ax * 0.24, H * 0.72, -0.06), new Vector3(ax * 0.62, H * 0.95, 0)];
    g.wood.push(tube(line, (t) => s.trunk * (1.25 - 0.85 * t + 0.4 * Math.exp(-t * 14)), 12, 8, (a, t) => 1 + 0.12 * Math.sin(a * 2 + t * 17)));
    for (let i = 0; i < s.blobs; i++) {
      const t = (i + 0.5) / s.blobs, lane = i % 3 - 1, x = ax * (0.12 + 1.25 * t);
      const y = H * (0.86 + 0.22 * Math.sin(Math.min(1, t * 1.25) * Math.PI)) + lane * ay * 0.42 * (1 - t * 0.5) - t * t * ay * 0.35;
      blobs.push({ at: new Vector3(x, y, rng.range(-1, 1) * az * (1 - 0.55 * t)), r: rng.range(...s.blob) * (1.08 - 0.55 * t) });
      const from = line[t < 0.35 ? 2 : 3]!;
      g.grow(bough(from, blobs[i]!.at, rng), s.trunk * rng.range(0.26, 0.42), s.trunk * 0.08, 6, 5);
    }
    // Rüzgâr yüzünde kuru, kırık dallar.
    for (let i = 0; i < 4; i++) { const y = H * rng.range(0.4, 0.85); g.grow(bough(new Vector3(ax * 0.12, y, 0), new Vector3(-ax * rng.range(0.02, 0.14), y + H * rng.range(0.05, 0.16), rng.range(-0.4, 0.4) * az), rng), s.trunk * 0.2, s.trunk * 0.04, 4, 4); }
    g.twigs(blobs, 3, s.trunk * 0.06, 0.4);
    g.fill(blobs, new Vector3(ax * 0.6, H * 0.6, 0), 0.52, -0.2);
  },

  tiers(g) {
    const { s, rng, p, n, d } = g, [ax, ay] = s.crown, base = s.crownY - ay, H = ay * 2;
    g.bole([new Vector3(0, -0.4, 0), new Vector3(rng.range(-0.1, 0.1), base + H * 0.4, rng.range(-0.1, 0.1)), new Vector3(0, base + H * 0.92, 0)], 0.16);
    const total = Array.from({ length: s.blobs }, (_, j) => 1 - (j / s.blobs) * 0.8).reduce((a, b) => a + b, 0);
    for (let j = 0; j < s.blobs; j++) {
      const h = (j + 0.35) / s.blobs, reach = ax * (1.02 - h) * rng.range(0.86, 1.12), count = Math.round((s.cards * (1 - (j / s.blobs) * 0.8)) / total);
      g.mood = rng.next();
      for (let i = 0; i < count; i++) {
        // Her kat bir etek: dal ucu aşağı ve dışa sarkar, iki kat arasında gövdenin gölgesi kalır.
        const ring = i % 3, outer = ring > 0, a = i * GOLDEN + j * 1.3, r = reach * [0.22, 0.52, 0.94][ring]! * rng.range(0.82, 1.14), size = (s.card[0] + (s.card[1] - s.card[0]) * (1 - h)) * [0.95, 0.95, 0.72][ring]! * rng.range(0.85, 1.12);
        p.set(Math.cos(a) * r, base + h * H + (H / s.blobs) * [0.5, 0.12, -0.24][ring]! - r * 0.1 - size * 0.12, Math.sin(a) * r); n.set(Math.cos(a), 0.62, Math.sin(a)).normalize(); d.set(Math.cos(a), -0.12, Math.sin(a)).normalize();
        g.card(size, g.tile(), outer ? 0.72 + 0.28 * h : 0.34 + 0.2 * h);
      }
    }
    for (let i = 0; i < 4; i++) { p.set(0, base + H * (0.86 + 0.03 * i), 0); n.set(0, 1, 0); d.copy(UP); g.card(s.card[0] * (1.15 - 0.22 * i), s.tiles[0], 1); }
  },

  fan(g) {
    const { s, rng, p, n, d } = g, [ax, , az] = s.crown;
    for (let i = 0; i < s.cards; i++) {
      const a = i * GOLDEN, r = Math.sqrt((i + 0.5) / s.cards), size = rng.range(...s.card) * (1.1 - 0.35 * r);
      g.mood = rng.next(); p.set(Math.cos(a) * r * ax * 0.6, -size * 0.06, Math.sin(a) * r * az * 0.6); n.set(Math.cos(a) * 0.7, 0.9, Math.sin(a) * 0.7).normalize(); d.set(Math.cos(a) * r * 0.55, 1, Math.sin(a) * r * 0.55).normalize();
      g.card(size, s.tiles[0], 0.6 + 0.4 * r);
    }
  },

  /** Yanmış gövde: ucu kırık, dalları sivri; yaprak yerine birkaç kömürleşmiş ince dal. */
  bare(g) {
    const { s, rng, p, n, d } = g, [ax, ay, az] = s.crown;
    const trunk = (lean: number, turn: number, height: number, r: number): Vector3[] => {
      const line = [new Vector3(0, -0.4, 0), new Vector3(Math.cos(turn) * lean * 0.15, height * 0.35, Math.sin(turn) * lean * 0.15), new Vector3(Math.cos(turn) * lean * 0.6, height * 0.7, Math.sin(turn) * lean * 0.6), new Vector3(Math.cos(turn) * lean, height, Math.sin(turn) * lean)];
      g.wood.push(tube(line, (t) => r * (1.2 - 0.72 * t + 0.6 * Math.exp(-t * 15)) * (t > 0.96 ? 0.25 : 1), 16, 9, (a, t) => 1 + 0.1 * Math.sin(a * 3 + t * 9) + 0.06 * Math.sin(a * 5 - t * 21)));
      return line;
    };
    const lines = [trunk(rng.range(0.4, 1.1), rng.range(0, 6.28), s.crownY, s.trunk)];
    for (let i = 0; i < (s.stems ?? 0); i++) lines.push(trunk(ax * 0.75, rng.range(0, 6.28), s.crownY * 0.72, s.trunk * 0.7));
    for (let i = 0; i < s.blobs; i++) {
      const line = lines[i % lines.length]!, t = rng.range(0.42, 0.97), from = new CatmullRomCurve3(line).getPoint(t), a = i * GOLDEN + rng.range(-0.4, 0.4), long = (1.15 - t * 0.7) * ax * rng.range(0.7, 1.15);
      const end = new Vector3(from.x + Math.cos(a) * long, from.y + long * rng.range(0.25, 0.85), from.z + Math.sin(a) * long * (az / ax)), r = s.trunk * (0.46 - 0.26 * t);
      g.grow(bough(from, end, rng), r, r * 0.22, 7, 6);
      for (let j = 0; j < 2; j++) {
        const q = from.clone().lerp(end, rng.range(0.45, 0.9)), b = a + rng.range(0.5, 1) * (j ? 1 : -1), l = long * rng.range(0.3, 0.55);
        g.grow(bough(q, new Vector3(q.x + Math.cos(b) * l, q.y + l * rng.range(0.3, 1), q.z + Math.sin(b) * l), rng), r * 0.45, r * 0.08, 4, 4);
      }
      if (i * 2 < s.cards) for (let j = 0; j < 2; j++) { const size = rng.range(...s.card); g.mood = rng.next(); p.copy(end).add(n.set(rng.range(-0.1, 0.1), -size * 0.12, rng.range(-0.1, 0.1))); n.set(Math.cos(a), ay * 0.2, Math.sin(a)).normalize(); d.set(Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7).normalize(); g.card(size, s.tiles[0], 0.8); }
    }
  },

  giant(g) {
    const { s, rng } = g, [ax, ay, az] = s.crown, R = s.trunk, H = s.crownY, blobs: Blob[] = [], under: Vector3[] = [];
    const line = [new Vector3(0, -2, 0), new Vector3(0.5, H * 0.16, -0.4), new Vector3(-0.7, H * 0.38, 0.5), new Vector3(0.6, H * 0.62, 0.2), new Vector3(0.2, H * 0.9, -0.3)], spine = new CatmullRomCurve3(line);
    g.wood.push(tube(line, (t) => R * (1 - 0.62 * t + 1.1 * Math.exp(-t * 8)), 26, 20, (a, t) => 1 + (0.17 * Math.sin(a * 6 + t * 5) + 0.07 * Math.sin(a * 11 - t * 9)) * Math.exp(-t * 1.6)));
    // Kökler gövdeden kıvrılıp yere iner; bazıları kemer yapar.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rng.range(-0.2, 0.2), long = R * rng.range(3.4, 6.2), lift = i % 3 === 0 ? rng.range(1.6, 2.8) : rng.range(0.2, 0.7), bend = rng.range(-0.6, 0.6), thick = R * rng.range(0.24, 0.42);
      const at = (k: number, y: number): Vector3 => new Vector3(Math.cos(a + bend * k) * long * k, y, Math.sin(a + bend * k) * long * k);
      g.wood.push(tube([at(0.1, R * 2.6), at(0.24, R * 1.25 + lift * 0.4), at(0.45, R * 0.35 + lift), at(0.7, lift * 0.55), at(0.88, 0.1), at(1, -1.4)], (t) => thick * (1.25 - 0.85 * t), 18, 8, (b, t) => 1 + 0.12 * Math.sin(b * 2 + t * 14)));
    }
    for (let i = 0; i < 9; i++) {
      const t = 0.52 + 0.46 * (i / 8), from = spine.getPoint(t), a = i * GOLDEN + rng.range(-0.25, 0.25), long = ax * rng.range(0.62, 0.92) * (1.15 - 0.42 * ((t - 0.5) * 2)), rise = ay * rng.range(0.25, 0.8) + (t - 0.5) * 5;
      const mid = new Vector3(from.x + Math.cos(a) * long * 0.5, from.y + rise * 0.35, from.z + Math.sin(a) * long * 0.5 * (az / ax)), end = new Vector3(from.x + Math.cos(a + 0.2) * long, from.y + rise, from.z + Math.sin(a + 0.2) * long * (az / ax)), r = R * (0.4 - 0.2 * (t - 0.5) * 2);
      g.wood.push(tube([from, mid, end], (k) => r * (1.1 - 0.82 * k), 14, 8, (b, k) => 1 + 0.1 * Math.sin(b * 2 + k * 11)));
      blobs.push({ at: end.clone(), r: rng.range(...s.blob) }); under.push(mid, mid.clone().lerp(end, 0.5), end);
      for (let j = 0; j < 3 && blobs.length < s.blobs; j++) {
        const q = mid.clone().lerp(end, rng.range(0, 0.8)), b = a + rng.range(0.5, 1.2) * (j % 2 ? 1 : -1), l = long * rng.range(0.32, 0.55), tip = new Vector3(q.x + Math.cos(b) * l, q.y + rng.range(0.5, 3.4), q.z + Math.sin(b) * l);
        g.grow(bough(q, tip, rng), r * 0.42, r * 0.1, 6, 6); blobs.push({ at: tip, r: rng.range(...s.blob) * 0.9 }); under.push(tip);
      }
    }
    g.twigs(blobs, 5, R * 0.05);
    g.fill(blobs, new Vector3(0, H * 0.72, 0), 0.66);
    g.hang(under, s.hanging!, 2.6, 6.4);
  },

  /** Sarmaşıklı taş: gövdesi kaya kalıbıdır, bir yanından yaprak dökülür. */
  stone(g) {
    const { s, rng, p, n, d } = g, [ax, ay, az] = s.crown;
    g.wood.push(barked(carve(rng, 4).scale(ax, ay, az).translate(0, s.crownY, 0)));
    for (let i = 0; i < s.cards; i++) {
      const a = rng.range(-1.5, 1.7), y = rng.range(-0.25, 0.95), flat = Math.sqrt(1 - y * y);
      if (i % 8 === 0) g.mood = rng.next();
      n.set(Math.cos(a) * flat, y, Math.sin(a) * flat); const size = rng.range(...s.card); p.set(n.x * ax * 0.9, s.crownY + n.y * ay * 0.84 - size * 0.55, n.z * az * 0.9); d.copy(UP);
      g.card(size, s.tiles[0], 0.65 + 0.35 * y);
    }
  },
};

export function growTree(kind: TreeKind, rng: Rng): TreeGeometry {
  const g = new Growth(SHAPES[kind], rng);
  FORMS[SHAPES[kind].form](g);
  return g.finish();
}
