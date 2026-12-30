/** Dalış vuruşunun akışı: hazırlık, düşüş, çarpış. Bedeni oyuncu düşürür; bu, düşüşü izler ve nasıl bittiğini söyler. */
import type { Vector3 } from 'three';
import type { Combatant, SpellCast, SpellInstance } from '../contracts';

/** Dalan beden. `start` hareketi başlatır, olmazsa false; hedef canlıdır, yürürse dalış da kayar. `fallen`: düşülen yükseklik, m. */
export interface PlungeBody { start(target: Vector3 | null): boolean; readonly falling: boolean; readonly fallen: number }
export type PlungePhase = 'start' | 'fall';

/** Beden bu süre içinde düşmeye başlamazsa ya da yere varmazsa dalış yarım kalır, sn */
const POISE_MOST = 0.7;
const FALL_MOST = 5;

export class Drop {
  phase: PlungePhase = 'start';
  private age = 0;

  constructor(private readonly body: PlungeBody, readonly cast: SpellCast, private readonly fx: SpellInstance, private readonly prey: Combatant | null) {}

  /** 'land' yere değdi, 'lost' yarım kaldı, null sürüyor. `high`: ayağın altındaki boşluk, m. */
  update(dt: number, hero: Vector3, high: number, near: number): 'land' | 'lost' | null {
    this.age += dt; this.cast.origin.copy(hero); if (this.prey?.alive) this.cast.target.copy(this.prey.position); else this.cast.target.copy(hero).setY(hero.y - high);
    if (this.body.falling) { this.phase = 'fall'; return this.age > FALL_MOST ? 'lost' : null; }
    if (this.phase === 'fall') return high < near ? 'land' : 'lost';
    return this.age > POISE_MOST ? 'lost' : null;
  }
  get fallen(): number { return this.body.fallen; }
  end(): void { this.fx.cancel(); }
}
