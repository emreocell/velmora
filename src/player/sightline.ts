/** Dev koruyucuyla dövüşürken kamera ile kahraman arasına giren yapıyı bulur: katıların bilmediği kökü, rafı, kemeri de görür. */
import { Vector3 } from 'three';

/** Çevredeki yapıların görünen yüzeyleri. */
export interface Surfaces { narrow(centre: Vector3, reach: number): void; /** Birim `dir` yönünde ilk yüzeye uzaklık; yoksa `max`. `wide`: iki yanda bu kadar açıktan da bakılır. */ reach(from: Vector3, dir: Vector3, max: number, wide?: number): number }
/** Yüzeyleri soluk soluğa toplayan iş. */
export type Scan = Iterator<void, Surfaces, void>;

/** Toplanan çevre, kahraman ortadan bu kadar uzaklaşınca yenilenir, m. */
const AROUND = 30, MOVED = 12;
/** Her karede bakılan yakın çevre, kamera kolundan uzun; bu kadar yürüyünce tazelenir, m. */
const CLOSE = 15, STEPPED = 2.5;
/** Toplama kare başına bu kadar sürer, ms. */
const SLICE = 1.5;
/** Merceğin yan payı, yüzeyden uzağı ve dibinde hiçbir şey istemediği yer, m. */
const LENS = 0.35, SKIN = 0.3, FRONT = 1.2;
/** Göğsün ve dizin yerden yüksekliği; yalnız gövdenin altını kapatan alçak rafın önüne ancak bu kadar yer varsa geçilir, m. */
const CHEST = 1.15, KNEE = 0.5, LEAST = 3.2;

const from = new Vector3(), way = new Vector3();

export class Sightline {
  private surfaces: Surfaces | null = null;
  private scan: Scan | null = null;
  private readonly centre = new Vector3(Infinity);
  private readonly wanted = new Vector3(Infinity);
  private readonly spot = new Vector3(Infinity);
  /** Son bulunan uzaklık; iki karede bir yenilenir. */ private last = Infinity;
  private rest = true;

  constructor(private readonly begin: (centre: Vector3, reach: number) => Scan | null) {}

  /** `at` çevresini hazırlar; kareyi bekletmez. */
  follow(at: Vector3): void {
    if (at.distanceTo(this.centre) > MOVED && at.distanceTo(this.wanted) > MOVED) this.scan = this.begin(this.wanted.copy(at), AROUND);
    for (const end = performance.now() + SLICE; this.scan && performance.now() < end;) {
      const { done, value } = this.scan.next(); if (!done) continue;
      this.surfaces = value; this.centre.copy(this.wanted); this.spot.setScalar(Infinity); this.scan = null;
    }
    if (this.surfaces && at.distanceTo(this.spot) > STEPPED) this.surfaces.narrow(this.spot.copy(at), CLOSE);
  }
  /** `pivot`tan `arm` yönünde kahramanı örtmeden durulabilecek uzaklık. Başla göğsü birlikte kapatanın hep önüne geçilir; ince korkuluk ve alçak raf için kahramanın dibine girilmez. */
  clear(pivot: Vector3, arm: Vector3, max: number, feet: Vector3): number {
    const { surfaces } = this; if (!surfaces || feet.distanceTo(this.centre) > AROUND) return max;
    this.rest = !this.rest; if (this.rest) return Math.min(max, this.last);
    const head = surfaces.reach(pivot, arm, max, LENS), chest = this.seen(surfaces, feet, CHEST, pivot, arm, max), knee = this.seen(surfaces, feet, KNEE, pivot, arm, max);
    const before = (d: number): number => (d < max ? Math.max(0, d - SKIN) : max), low = before(Math.max(chest, knee));
    let open = before(Math.max(head, chest)); if (low >= LEAST) open = Math.min(open, low);
    if (head < open && open - head < FRONT) open = before(head);
    this.last = open < max ? open : Infinity;
    return open;
  }
  /** Gövdenin `up` yüksekliğinden kameranın yerine bakan ışın kolun neresinde kesilir. */
  private seen(surfaces: Surfaces, feet: Vector3, up: number, pivot: Vector3, arm: Vector3, max: number): number {
    from.copy(feet).y += up; way.copy(pivot).addScaledVector(arm, max).sub(from); const long = way.length(), d = surfaces.reach(from, way.divideScalar(long), long);
    return d < long ? (max * d) / long : max;
  }
  /** Dövüş bitti. */
  drop(): void { this.surfaces = this.scan = null; this.last = Infinity; this.centre.setScalar(Infinity); this.wanted.setScalar(Infinity); }
}
