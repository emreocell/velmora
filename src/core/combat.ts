import { Vector3, type Vector4 } from 'three';
import type { Combat, Combatant, Damage } from '../contracts';
import { Grid } from './grid';

const CELL = 8;
/** Yeniden dizilene kadar kimse bundan fazla yer değiştiremez (en hızlı uçuş 38 m/s). */
const DRIFT = 1;
const EDGE_LOSS = 0.6;

const nearest = new Vector3();
const nearestOnBody = (c: Combatant, p: Vector3): Vector3 =>
  nearest.set(c.position.x, Math.min(c.position.y + c.height, Math.max(c.position.y, p.y)), c.position.z);

/** Sözleşmedeki `Combatant`ın itme ve dondurma eki; hepsi isteğe bağlıdır. */
export interface Body extends Combatant {
  /** Yerinden kımıldamaz: koruyucular ve taş gövdeler itilmez. */ readonly rooted?: boolean;
  /** Yerini büyü değil başkası yazar (düellonun rakibi): buz onu yerinde tutamaz. */ readonly steered?: boolean;
  /** Buz vuruşu bedeni bu kadar saniye dondurur. */ freeze?(seconds: number): void;
  /** Dev bedenin ayakları ve dizleri: dünyadaki yerini ve kalınlığının yarısını (`w`) yazar, sayısını verir. */ joints?(out: Vector4[]): number;
}

/** Bu ekranın kahramanı: yanında, yerini başkasının yazdığı yoldaşlar da olabilir. */
export const heroIn = (found: readonly Combatant[]): Combatant | undefined => { for (const c of found) if (!(c as Body).steered) return c; return undefined; };

/** Sözleşmedeki `Damage`ın eki: Büyük Mühürden gelen vuruş kendi dolumunu beslemez. */
export interface Blow extends Damage { readonly grand?: boolean }

/** `position` ayak noktasıdır. `combat:hit` ve `combat:death` olaylarını vurulanın kendi `hit` işlevi yayar. */
export class CombatField implements Combat {
  private readonly units = new Set<Combatant>();
  private readonly grid = new Grid<Combatant>(CELL);
  private widest = 0;
  private readonly struck: Combatant[] = [];

  register(c: Combatant): () => void {
    this.units.add(c);
    this.place(c);
    return () => { if (this.units.delete(c)) this.refresh(); };
  }

  /** Her sabit adımın sonunda: konumlar ızgaraya yeniden dizilir. */
  refresh(): void {
    this.grid.clear();
    this.widest = 0;
    for (const c of this.units) this.place(c);
  }

  query(center: Vector3, radius: number, team: Combatant['team'], out: Combatant[]): Combatant[] {
    out.length = 0;
    this.grid.each(center.x, center.z, radius + this.widest + DRIFT, (c) => {
      if (c.team === team && c.alive && nearestOnBody(c, center).distanceTo(center) <= radius + c.radius) out.push(c);
    });
    return out;
  }

  /** Kendi takımını vurmaz; dünya hasarı herkese işler. */
  blast(center: Vector3, radius: number, d: Omit<Damage, 'point' | 'dir'>): void {
    for (const team of ['player', 'enemy', 'neutral'] as const) {
      if (team === d.source) continue;
      for (const c of this.query(center, radius, team, this.struck)) {
        const point = nearestOnBody(c, center).clone();
        const gap = Math.max(0, point.distanceTo(center) - c.radius);
        const dir = point.clone().sub(center);
        if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
        c.hit({ ...d, amount: d.amount * (1 - EDGE_LOSS * Math.min(1, gap / radius)), point, dir: dir.normalize() });
      }
    }
  }

  private place(c: Combatant): void {
    this.widest = Math.max(this.widest, c.radius);
    this.grid.insert(c, c.position.x, c.position.z);
  }
}
