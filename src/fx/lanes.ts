/** Durumsuz örnekler için halka tampon: işlemci yalnız doğanı yazar, hareket ekran kartında hesaplanır. */
import * as THREE from 'three';

/** Sahnenin ışığı; büyünün parçaları aynı güneşi ve göğü görsün. */
export interface Air { sun: THREE.Color; sky: THREE.Color; sunDir: THREE.Vector3; wind: THREE.Vector3 }

/** Havuzdan alınıp geri verilen parça. */
export interface Part {
  readonly object: THREE.Object3D;
  clear(): void;
  update(dt: number): void;
  light?(air: Air): void;
  dispose(): void;
}

// Alan atamasını yalnız değişen kalıplarda geri al. Vektör ve renkler dışarıdan da değişebilir.
const dirty: Array<() => void> = [];
const vectors: Array<[THREE.Vector3, THREE.Vector3]> = [];
const colors: Array<[THREE.Color, THREE.Color]> = [];

export const template = <T extends object>(spec: T): T => {
  const initial = { ...spec };
  for (const value of Object.values(initial)) {
    if (value instanceof THREE.Vector3) vectors.push([value, value.clone()]);
    if (value instanceof THREE.Color) colors.push([value, value.clone()]);
  }
  let changed = false;
  const reset = (): void => { Object.assign(spec, initial); changed = false; };
  return new Proxy(spec, {
    set(target, key, value) {
      if (!changed) { changed = true; dirty.push(reset); }
      return Reflect.set(target, key, value);
    },
  });
};

export const restoreTemplates = (): void => {
  while (dirty.length) dirty.pop()!();
  for (const pair of vectors) pair[0].copy(pair[1]);
  for (const pair of colors) pair[0].copy(pair[1]);
};

const WIDTH = 4;

/** Gölgede ve renkte aynı sınır. GPU'daki float yuvarlamasına iki uçta da pay bırak. */
const TIME_PAD = 0.0001;
export class Lifespan {
  private start = Infinity;
  private end = -Infinity;
  add(at: number, life: number): void {
    this.start = Math.min(this.start, at - TIME_PAD);
    this.end = Math.max(this.end, at + life + TIME_PAD);
  }
  active(t: number): boolean { return t >= this.start && t <= this.end; }
  clear(): void { this.start = Infinity; this.end = -Infinity; }
}

/** Yazılan örneklerin en çok iki aralığı: halka başa sarınca iki uç yüklenir, arası yüklenmez. */
class Spans {
  lo = 0; hi = -1; lo2 = 0; hi2 = -1;
  add(from: number, to: number): void {
    if (this.hi < 0) { this.lo = from; this.hi = to; return; }
    const first = from <= this.hi + 1 && to >= this.lo - 1;
    if (!first && this.hi2 < 0) { this.lo2 = from; this.hi2 = to; return; }
    const second = from <= this.hi2 + 1 && to >= this.lo2 - 1;
    // İkisine de değmiyorsa en az büyüyecek olana katılır.
    if (first || (!second && Math.max(this.hi, to) - Math.min(this.lo, from) - (this.hi - this.lo) <= Math.max(this.hi2, to) - Math.min(this.lo2, from) - (this.hi2 - this.lo2))) { this.lo = Math.min(this.lo, from); this.hi = Math.max(this.hi, to); }
    else { this.lo2 = Math.min(this.lo2, from); this.hi2 = Math.max(this.hi2, to); }
    if (this.hi2 >= 0 && this.lo2 <= this.hi + 1 && this.hi2 >= this.lo - 1) { this.lo = Math.min(this.lo, this.lo2); this.hi = Math.max(this.hi, this.hi2); this.hi2 = -1; }
  }
  clear(): void { this.hi = this.hi2 = -1; }
}

export class Lanes {
  readonly span = new Lifespan();
  readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly lanes: THREE.InstancedBufferAttribute[];
  private cursor = 0;
  private readonly written = new Spans();

  constructor(base: THREE.BufferGeometry, names: readonly string[], readonly capacity: number) {
    this.geometry.setIndex(base.index); for (const [name, a] of Object.entries(base.attributes)) this.geometry.setAttribute(name, a);
    this.lanes = names.map((name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * WIDTH), WIDTH); a.setUsage(THREE.DynamicDrawUsage); this.geometry.setAttribute(name, a); return a; });
    this.geometry.instanceCount = 0;
  }

  /** Yeni örneğin sırası; yer dolunca en eskinin üstüne yazar. */
  next(): number {
    const i = this.cursor; this.cursor = (i + 1) % this.capacity; this.written.add(i, i);
    this.geometry.instanceCount = Math.max(this.geometry.instanceCount, i + 1); return i;
  }
  /** Var olan örneğe yeniden yazılacağını bildirir. */
  touch(i: number): void { this.written.add(i, i); }
  put(lane: number, i: number, a: number, b: number, c: number, d: number): void { const t = this.lanes[lane]!.array, o = i * WIDTH; t[o] = a; t[o + 1] = b; t[o + 2] = c; t[o + 3] = d; }

  /** Yazılanı ekran kartına yollar. Çizilmeden geçen adımın aralığı bekler, yenisiyle birleşir. */
  flush(): void {
    const written = this.written;
    if (written.hi < 0) return;
    for (const r of this.lanes[0]!.updateRanges) written.add(r.start / WIDTH, (r.start + r.count) / WIDTH - 1);
    for (const l of this.lanes) {
      l.clearUpdateRanges(); l.addUpdateRange(written.lo * WIDTH, (written.hi - written.lo + 1) * WIDTH);
      if (written.hi2 >= 0) l.addUpdateRange(written.lo2 * WIDTH, (written.hi2 - written.lo2 + 1) * WIDTH);
      l.needsUpdate = true;
    }
    written.clear();
  }
  clear(): void { this.span.clear(); this.cursor = this.geometry.instanceCount = 0; this.written.clear(); }
}

/** u boyunca `segments` parçalı şerit: x 0..1 uzunluk, y -1..1 en. */
export const stripGeometry = (segments: number): THREE.BufferGeometry => {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segments; i++) { pos.push(i / segments, -1, 0, i / segments, 1, 0); if (i < segments) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
};
