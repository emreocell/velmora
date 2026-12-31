import { Vector3, type Vector4 } from 'three';
import type { Combat, Combatant, Damage } from '../contracts';
import { Grid } from './grid';

const CELL = 8, PARTY = 4;
interface Entry { unit: Combatant; key: number }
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
  private readonly units: Entry[] = [];
  private readonly entries = new Map<Combatant, Entry>();
  private readonly players: Entry[] = [];
  private readonly grid = new Grid<Combatant>(CELL);
  private widest = 0;
  private readonly struck: Combatant[] = [];

  register(c: Combatant): () => void {
    let entry = this.entries.get(c);
    if (!entry) { entry = { unit: c, key: 0 }; this.entries.set(c, entry); this.units.push(entry); this.place(entry); }
    return () => {
      if (this.entries.get(c) !== entry) return;
      this.entries.delete(c); this.units.splice(this.units.indexOf(entry), 1); this.rebuild();
    };
  }

  /** Hücre değişmedikçe dizilim ve hücre içindeki kayıt sırası aynıdır. */
  refresh(): void {
    let widest = 0;
    for (let i = 0; i < this.units.length; i++) {
      const { unit, key } = this.units[i]!;
      if (key !== this.grid.key(unit.position.x, unit.position.z)) { this.rebuild(); return; }
      widest = Math.max(widest, unit.radius);
    }
    this.widest = widest;
  }

  private rebuild(): void {
    this.grid.clear(); this.players.length = this.widest = 0;
    for (const entry of this.units) this.place(entry);
  }

  query(center: Vector3, radius: number, team: Combatant['team'], out: Combatant[]): Combatant[] {
    const party = team === 'player' && this.players.length <= PARTY;
    if (!party) this.grid.collect(center.x, center.z, radius + this.widest + DRIFT, out);
    const count = party ? this.players.length : out.length;
    let n = 0;
    for (let i = 0; i < count; i++) {
      const c = party ? this.players[i]!.unit : out[i]!;
      if (c.team !== team || !c.alive) continue;
      const reach = radius + c.radius;
      if (reach >= 0 && nearestOnBody(c, center).distanceToSquared(center) <= reach * reach) out[n++] = c;
    }
    if (out.length !== n) out.length = n;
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

  private place(entry: Entry): void {
    const c = entry.unit;
    entry.key = this.grid.key(c.position.x, c.position.z);
    // Küçük ekipte 60 m aramak için yüzlerce boş hücreye bakma. Eşitlikte ızgaranın sırası korunur.
    if (c.team === 'player') {
      let i = this.players.length;
      if (i < PARTY) while (i && this.players[i - 1]!.key > entry.key) { this.players[i] = this.players[i - 1]!; i--; }
      this.players[i] = entry;
    }
    this.widest = Math.max(this.widest, c.radius);
    this.grid.insert(c, c.position.x, c.position.z);
  }
}
