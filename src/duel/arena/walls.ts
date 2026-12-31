/** Hakemin gördüğü duvarlar: tablodaki katılardan yürür, sahneyi bilmez. */
import { Solids } from '../../core/solids';
import type { Triple } from '../protocol';
import type { ArenaId } from '../terms';
import { FIELDS, type Field } from './fields';
import { surfaceOf } from './isles';

/** Katılar bu kadar ince sayılır: iki ekranın küçük yer farkı kimseyi haksız bırakmaz, m. İstemcininki daha dardır. */
const GRAZE = 0.3;
/** Büyünün çıktığı ve patladığı yükseklik; bedenin göğsü ve başı; çemberin duvar önünde kaldığı pay, m. */
export const EYE = 1.35, BURST = 0.6;
const BODY = [1, 1.65] as const, FACE = 0.3;
const o = { x: 0, y: 0, z: 0 }, d = { x: 0, y: 0, z: 0 };

export class Walls {
  private readonly solids = new Solids();
  private readonly field: Field;
  /** Büyünün değdiği yer: gökte adanın üstü ya da bulut. */ readonly ground: (x: number, z: number) => number;
  constructor(field: Field) { this.field = field; this.ground = field.sky ? surfaceOf(field.sky) : (x, z) => this.floor(x, z, 0); for (const s of field.solids) this.solids.add(s); for (const d of field.decks ?? []) this.solids.addDeck(d); }
  /** Engelsiz arena. */ get bare(): boolean { return this.field.solids.length === 0; }
  /** Ayağın altı: toprak ya da üstüne çıkılan katı, m. */
  floor(x: number, z: number, y: number): number { return Math.max(this.field.heightAt(x, z), this.solids.topAt(x, z, y)); }

  /** Yolun ilk duvara dek açık payı; 1 bütünüyle açık. */
  open(from: Triple, x: number, y: number, z: number, face = 0): number {
    const u = x - from[0], v = y - from[1], w = z - from[2], len = Math.hypot(u, v, w); if (this.bare || len < GRAZE) return 1;
    o.x = from[0]; o.y = from[1]; o.z = from[2]; d.x = u / len; d.y = v / len; d.z = w / len;
    const hit = this.solids.raycast(o, d, len, -GRAZE); return hit < len ? Math.max(0, hit - face) / len : 1;
  }
  /** Ayağı `p`de duran beden görülüyor mu. */
  sees(from: Triple, p: Triple): boolean { return this.bare || BODY.some((k) => this.open(from, p[0], p[1] + k, p[2]) === 1); }
  /** Çemberin yerde yürüyüşü: duvarın önünde durur. Gidebildiği payı verir. */
  glide(x: number, z: number, toX: number, toZ: number): number {
    if (this.bare) return 1; const y = this.ground(x, z) + BURST; return this.open([x, y, z], toX, this.field.sky ? y : this.ground(toX, toZ) + BURST, toZ, FACE);
  }
}
const built = new Map<ArenaId, Walls>();
export const wallsOf = (id: ArenaId): Walls => { let w = built.get(id); if (!w) built.set(id, w = new Walls(FIELDS[id])); return w; };
