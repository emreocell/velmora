import type { Solid, SolidField } from '../contracts';
import { Grid } from './grid';

/** Yalnız koordinat: hakem de vektörsüz çağırır. */
type Point = { x: number; y: number; z: number };
const CELL = 12;
/** Bu kadar yükseğe basamak gibi çıkılır. */
const STEP_UP = 0.45;
/** Başın tavana bu kadar girmesi çarpmadır, m. */
const ROOF = 1;

/** Eğimli ya da sarkan yürünür yüzey: köprü, rampa. Taşır ama itmez. */
export interface Deck { x: number; z: number; /** Kapladığı yarıçap. */ reach: number; /** Yüzeyin yüksekliği; dışında -Infinity. */ surface(x: number, z: number): number }

/** Arazi dışındaki sabit katı cisimler. `world/` doldurur; oyuncu ve kamera okur. */
export class Solids implements SolidField {
  private readonly grid = new Grid<Solid>(CELL);
  private readonly nearby: Solid[] = [];
  private readonly decks = new Grid<Deck>(CELL);

  /** Alttan değen beden yana değil aşağı itilir: üstünde yüzen büyük katıların altına kafa vurulur. */ roofs = false;

  addDeck(d: Deck): void { this.decks.insert(d, d.x, d.z, d.reach); }
  removeDeck(d: Deck): void { this.decks.remove(d, d.x, d.z, d.reach); }

  add(s: Solid): void { this.grid.insert(s, s.x, s.z, s.radius ?? Math.hypot(s.halfX ?? 0, s.halfZ ?? 0)); }

  /** `add` ile verilen nesnenin kendisi. */
  remove(s: Solid): void { this.nearby.length = 0; this.grid.remove(s, s.x, s.z, s.radius ?? Math.hypot(s.halfX ?? 0, s.halfZ ?? 0)); }

  /** `y` yüksekliğindeki birinin altında kalan en yüksek üst yüzey; yoksa -Infinity. */
  topAt(x: number, z: number, y: number): number {
    let best = -Infinity;
    const cell = this.grid.at(x, z);
    if (cell) for (const s of cell) if (s.top <= y + STEP_UP && s.top > best && inside(s, x, z, 0)) best = s.top;
    const decks = this.decks.at(x, z);
    if (decks) for (const d of decks) { const top = d.surface(x, z); if (top <= y + STEP_UP && top > best) best = top; }
    return best;
  }

  /** Kapsülü katıların dışına iter, içeri doğru olan hızı siler. */
  pushOut(pos: Point, vel: Point, radius: number, height: number): boolean {
    let touched = false;
    this.grid.collect(pos.x, pos.z, radius, this.nearby);
    for (const s of this.nearby) {
      if (pos.y + STEP_UP >= s.top || pos.y + height <= s.bottom || !inside(s, pos.x, pos.z, radius)) continue;
      if (this.roofs && pos.y < s.bottom && pos.y + height - s.bottom < ROOF) { pos.y = s.bottom - height; vel.y = Math.min(0, vel.y); continue; }
      touched = true;
      separate(s, pos, radius);
      const into = vel.x * normal.x + vel.z * normal.z;
      if (into < 0) { vel.x -= normal.x * into; vel.z -= normal.z * into; }
    }
    return touched;
  }

  /** Işının ilk çarptığı uzaklık; yoksa `maxDist`. Kamera kolu için. */
  raycast(o: Readonly<Point>, d: Readonly<Point>, maxDist: number, radius: number): number {
    let hit = maxDist;
    this.grid.collect(o.x + d.x * maxDist * 0.5, o.z + d.z * maxDist * 0.5, maxDist * 0.5, this.nearby);
    for (const s of this.nearby) hit = Math.min(hit, castAt(s, o, d, hit, radius));
    return hit;
  }
}

const local = { x: 0, z: 0 };
const normal = { x: 0, z: 0 };
const toLocal = (s: Solid, x: number, z: number): void => {
  const c = Math.cos(s.yaw ?? 0), n = Math.sin(s.yaw ?? 0), dx = x - s.x, dz = z - s.z;
  local.x = dx * c - dz * n;
  local.z = dx * n + dz * c;
};
const inside = (s: Solid, x: number, z: number, grow: number): boolean => {
  if (s.radius !== undefined) return Math.hypot(x - s.x, z - s.z) < s.radius + grow;
  toLocal(s, x, z);
  return Math.abs(local.x) < s.halfX! + grow && Math.abs(local.z) < s.halfZ! + grow;
};
const separate = (s: Solid, pos: Point, grow: number): void => {
  if (s.radius !== undefined) {
    const dx = pos.x - s.x, dz = pos.z - s.z, d = Math.hypot(dx, dz) || 1e-4;
    normal.x = dx / d; normal.z = dz / d;
    pos.x = s.x + normal.x * (s.radius + grow);
    pos.z = s.z + normal.z * (s.radius + grow);
    return;
  }
  toLocal(s, pos.x, pos.z);
  const px = s.halfX! + grow - Math.abs(local.x), pz = s.halfZ! + grow - Math.abs(local.z);
  const nx = px < pz ? Math.sign(local.x) || 1 : 0, nz = px < pz ? 0 : Math.sign(local.z) || 1;
  const c = Math.cos(s.yaw ?? 0), n = Math.sin(s.yaw ?? 0), depth = Math.min(px, pz);
  normal.x = nx * c + nz * n; normal.z = -nx * n + nz * c;
  pos.x += normal.x * depth;
  pos.z += normal.z * depth;
};
// Işının katı içinde kalan aralığı. Her adayda yeni kapanış kurma.
const span = { near: 0, far: 0 };
const slab = (p: number, v: number, lo: number, hi: number): void => {
  if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) span.far = -1; return; }
  const a = (lo - p) / v, b = (hi - p) / v;
  span.near = Math.max(span.near, Math.min(a, b));
  span.far = Math.min(span.far, Math.max(a, b));
};
const castAt = (s: Solid, o: Readonly<Point>, d: Readonly<Point>, max: number, grow: number): number => {
  span.near = 0; span.far = max;
  slab(o.y, d.y, s.bottom - grow, s.top + grow);
  if (s.radius !== undefined) {
    const r = s.radius + grow, ox = o.x - s.x, oz = o.z - s.z;
    const a = d.x * d.x + d.z * d.z, b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r;
    if (a < 1e-6) { if (c > 0) return max; } else {
      const disc = b * b - a * c;
      if (disc < 0) return max;
      const q = Math.sqrt(disc);
      span.near = Math.max(span.near, (-b - q) / a);
      span.far = Math.min(span.far, (-b + q) / a);
    }
  } else {
    toLocal(s, o.x, o.z);
    const lx = local.x, lz = local.z;
    toLocal(s, s.x + d.x, s.z + d.z);
    slab(lx, local.x, -s.halfX! - grow, s.halfX! + grow);
    slab(lz, local.z, -s.halfZ! - grow, s.halfZ! + grow);
  }
  // Işın katının içinden başlıyorsa (span.near 0) kamera zaten içeridedir; engel sayma.
  return span.near > 0 && span.near <= span.far ? span.near : max;
};
