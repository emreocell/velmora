/** Kamera çevresindeki ağaç ve kayayı bulan ortak elek: kare gözler, görüş konisi ve yenileme eşiği. */
import { type PerspectiveCamera, Vector3 } from 'three';

/** Kamera RESORT metre ya da RETURN radyan oynayınca yakın liste yenilenir. */
export const RESORT = 3;
/** Bundan uzun adım ışınlanmadır: her şey aynı karede kurulur. */
export const JUMP = 12;
const RETURN = 0.12, BUCKET = 32, CORNER = BUCKET * Math.SQRT1_2, HALF = 4096;
/** Kamera arkasındaki nesne bu uzaklığa kadar yine çizilir: gölgesi kareye düşebilir. */
const BEHIND = 42;

interface Cell { x: number; z: number; items: number[]; reach: number[] }

/** Kareler yalnız dolu olanlardır; içlerinde menzili uzun olan önde durur, ilk yetişmeyende gezinti biter. */
export class Buckets {
  private readonly cells = new Map<number, Cell>();

  /** Aynı kareye menzili büyük olan önce eklenmelidir. */
  add(x: number, z: number, item: number, reach: number): void {
    const i = Math.floor(x / BUCKET), j = Math.floor(z / BUCKET), key = (i + HALF) * HALF * 2 + j + HALF;
    let cell = this.cells.get(key);
    if (!cell) this.cells.set(key, cell = { x: (i + 0.5) * BUCKET, z: (j + 0.5) * BUCKET, items: [], reach: [] });
    cell.items.push(item); cell.reach.push(reach);
  }

  /** Menzili `scale` katıyla (x, z) noktasına yetişebilecek nesneleri gezer. */
  each(x: number, z: number, scale: number, visit: (item: number) => void): void {
    for (const { x: cx, z: cz, items, reach } of this.cells.values()) {
      const least = (Math.hypot(cx - x, cz - z) - CORNER - RESORT) / scale;
      for (let k = 0; k < items.length && reach[k]! >= least; k++) visit(items[k]!);
    }
  }
}

export class ViewGate {
  private readonly at = new Vector3(NaN);
  private readonly look = new Vector3();
  private readonly forward = new Vector3();
  private edge = 0;
  /** Son yenileme bir ışınlanma mıydı? */ jumped = true;

  reset(): void { this.at.set(NaN, 0, 0); }

  /** Liste eskidiyse true döner ve yeni bakışı benimser. */
  moved(camera: PerspectiveCamera): boolean {
    camera.getWorldDirection(this.forward);
    const step = camera.position.distanceTo(this.at);
    if (step < RESORT && this.forward.angleTo(this.look) < RETURN) return false;
    this.jumped = !(step < JUMP); this.at.copy(camera.position); this.look.copy(this.forward);
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(1, camera.aspect));
    this.edge = Math.cos(Math.min(Math.PI, half + RETURN + 0.08));
    return true;
  }

  /** Kameraya göre merkezi verilen, `wide` yarıçaplı küre görünür mü? */
  sees(dx: number, dy: number, dz: number, wide: number): boolean {
    const d = Math.hypot(dx, dy, dz);
    return d < BEHIND + wide || dx * this.look.x + dy * this.look.y + dz * this.look.z + wide > this.edge * d;
  }
}
