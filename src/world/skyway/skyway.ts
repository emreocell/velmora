/** Gökte kendini çizen yıldız yolu: uçanın önünde açılır, halkadan geçtikçe hız ve kombo verir, bitince kısa bir ışık rüzgârı bağışlar. Yalnız mantık; çizimi `fx/flight/sky-road`. */
import { Vector3 } from 'three';
import type { Rng } from '../../contracts';
import { WORLD_HALF } from '../layout/plan';

export const SKY = {
  gates: 9, /** Halkaların arası, m. */ gap: 34, /** İki halka arasındaki yıldız. */ stars: 5,
  radius: 4.2, /** Halkadan bu paya kadar taşan geçiş de sayılır. */ grace: 1.22, starReach: 3.4,
  /** Yolun başı uçanın bu kadar önünde, yerden bu kadar yukarıda. */ ahead: 64, above: 15, most: 46,
  /** Yolun kıvrımı (rad) ve inip çıkışı (m). */ curl: 0.24, wave: 9,
  /** Uçuşta bu kadar süre sonra ve yol bitince bu kadar bekleyip yenisi açılır, sn. */ first: 3.2, rest: 7, slow: 9,
  /** Yol uçandan bu kadar uzaklaşınca silinir, m; belirme ve silinme hızı 1/sn. */ lost: 190, fade: 1.6,
  /** Halkanın verdiği hız; kombo başına artış ve üst sınır, m/s. */ gift: 3.2, step: 0.55, top: 7, spark: 0.35,
  /** Halkaların bu payı geçilirse yol tamamlanır. */ share: 0.65, glory: 9, gloryPush: 5, edge: WORLD_HALF - 120,
} as const;

export interface Gate { p: Vector3; dir: Vector3; /** Bulut perdesi: geçince delinir. */ veil: boolean; /** Geçildiğinden beri, sn; geçilmediyse -1. */ hit: number; missed: boolean }
export interface Star { p: Vector3; hit: number }
export type Floor = (x: number, z: number, y: number) => number;

const step = new Vector3(), gap = new Vector3();

export class Skyway {
  readonly gates: Gate[] = Array.from({ length: SKY.gates }, (_, i) => ({ p: new Vector3(), dir: new Vector3(0, 0, -1), veil: i % 3 === 2, hit: -1, missed: false }));
  readonly stars: Star[] = Array.from({ length: (SKY.gates - 1) * SKY.stars }, () => ({ p: new Vector3(), hit: -1 }));
  /** Yolun görünürlüğü 0..1. */ shown = 0;
  /** Ardışık geçilen halka. */ combo = 0;
  /** Tamamlanan yolun ışık rüzgârı: kalan pay 0..1. */ glory = 0;
  /** Şimdiye dek tamamlanan yol. */ finished = 0;
  /** Yol çizili mi. */ laid = false;
  private seed: Rng | null = null;
  private rng: Rng | null = null;
  private wait: number = SKY.first;
  private next = 0;
  private through = 0;

  /** Çizen biri olmadan yol açılmaz. */
  open(rng: Rng): void { this.seed = rng; this.clear(); }
  /** Zar da başa döner: yeni oyun aynı yolları çizer. */
  clear(): void { this.rng = this.seed?.fork('gökyolu') ?? null; this.laid = false; this.shown = this.combo = this.glory = 0; this.wait = SKY.first; }

  /** Uçanın bir adımı; verdiği hız payını (m/s) döndürür. */
  fly(dt: number, from: Vector3, to: Vector3, speed: number, floor: Floor): number {
    if (!this.rng) return 0;
    this.age(dt, this.laid);
    if (!this.laid) {
      if (speed > SKY.slow && this.shown < 0.02 && (this.wait -= dt) <= 0) this.lay(from, to, floor);
      return 0;
    }
    let gift = 0;
    for (const s of this.stars) if (s.hit < 0 && s.p.distanceToSquared(to) < SKY.starReach ** 2) { s.hit = 0; gift += SKY.spark; }
    // Sıradaki birkaç halkaya bakılır: atlanan halka komboyu kırar, yolu kırmaz.
    for (let i = this.next; i < Math.min(this.next + 3, SKY.gates); i++) {
      const g = this.gates[i]!, before = step.subVectors(from, g.p).dot(g.dir), after = gap.subVectors(to, g.p).dot(g.dir);
      if (before > 0 || after < 0) continue;
      gap.addScaledVector(g.dir, -after);
      const passed = gap.length() < SKY.radius * SKY.grace;
      if (!passed && gap.length() > SKY.radius * 6) continue;
      for (let k = this.next; k < i; k++) { this.gates[k]!.missed = true; this.combo = 0; }
      this.next = i + 1;
      if (!passed) { g.missed = true; this.combo = 0; break; }
      g.hit = 0; this.combo++; this.through++;
      gift += Math.min(SKY.top, SKY.gift + SKY.step * this.combo);
      break;
    }
    const last = this.gates[SKY.gates - 1]!, ahead = this.gates[Math.min(this.next, SKY.gates - 1)]!;
    if (this.next >= SKY.gates || ahead.p.distanceTo(to) > SKY.lost || (last.hit < 0 && step.subVectors(to, last.p).dot(last.dir) > SKY.gap)) this.finish();
    return gift;
  }
  /** Yerdeyken yol söner. */
  rest(dt: number): void { if (!this.rng) return; if (this.laid && this.shown > 0.3) this.finish(false); this.age(dt, false); this.wait = Math.max(this.wait, SKY.first); }

  private age(dt: number, on: boolean): void {
    this.shown += ((on ? 1 : 0) - this.shown) * (1 - Math.exp(-SKY.fade * dt));
    this.glory = Math.max(0, this.glory - dt / SKY.glory);
    for (const g of this.gates) if (g.hit >= 0) g.hit += dt;
    for (const s of this.stars) if (s.hit >= 0) s.hit += dt;
  }
  private finish(counts = true): void {
    if (counts && this.through >= SKY.gates * SKY.share) { this.glory = 1; this.finished++; }
    this.laid = false; this.combo = 0; this.wait = SKY.rest;
  }

  /** Uçuş yönünde kıvrılan bir eğri; yere ve yamaca mesafesini korur. */
  private lay(from: Vector3, at: Vector3, floor: Floor): void {
    const rng = this.rng!; let yaw = Math.atan2(from.x - at.x, from.z - at.z), curl = rng.range(-SKY.curl, SKY.curl);
    const phase = rng.next() * Math.PI * 2;
    let x = at.x - Math.sin(yaw) * SKY.ahead, z = at.z - Math.cos(yaw) * SKY.ahead, y = at.y;
    for (const [i, g] of this.gates.entries()) {
      // Dünyanın kenarına yaklaşan yol içeri kıvrılır.
      if (Math.max(Math.abs(x), Math.abs(z)) > SKY.edge) curl = Math.sign(Math.cos(yaw) * x - Math.sin(yaw) * z || 1) * SKY.curl * 2;
      else if (i % 3 === 0) curl = rng.range(-SKY.curl, SKY.curl);
      const ground = Math.max(floor(x, z, Infinity), floor(x - Math.sin(yaw) * SKY.gap * 0.5, z - Math.cos(yaw) * SKY.gap * 0.5, Infinity)), want = Math.min(ground + SKY.most, Math.max(ground + SKY.above, y + (Math.sin(phase + i * 0.9) - Math.sin(phase)) * SKY.wave));
      y = i === 0 ? want : y + Math.max(-SKY.wave * 1.4, want - y);
      g.p.set(x, y, z); g.hit = -1; g.missed = false;
      yaw += curl; x -= Math.sin(yaw) * SKY.gap; z -= Math.cos(yaw) * SKY.gap;
    }
    for (const [i, g] of this.gates.entries()) g.dir.subVectors(this.gates[Math.min(i + 1, SKY.gates - 1)]!.p, this.gates[Math.max(i - 1, 0)]!.p).normalize();
    this.stars.forEach((s, i) => {
      const n = Math.floor(i / SKY.stars), k = ((i % SKY.stars) + 1) / (SKY.stars + 1), a = this.gates[n]!, b = this.gates[n + 1]!;
      s.hit = -1; s.p.lerpVectors(a.p, b.p, k).addScaledVector(step.subVectors(b.dir, a.dir), -k * (1 - k) * SKY.gap * 0.5);
    });
    this.laid = true; this.next = this.through = this.combo = 0;
  }
}

/** Oyunda tek gök yolu vardır: hareket içinden geçer, iz onu çizer. */
export const skyway = new Skyway();
