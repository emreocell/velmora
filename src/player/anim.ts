import { LAND } from './tuning';
import type { Mode } from './motion';

/** Bedenin tamamını süren durumlar. */
export const ANIMS = ['idle', 'walk', 'run', 'jump', 'fall', 'land', 'dash', 'ride', 'down'] as const;
export type AnimName = (typeof ANIMS)[number];
/** Belden yukarı bindirilen kısa hareketler; altta koşu ya da uçuş sürer. */
export const ACTS = ['cast_light', 'cast_heavy', 'hit', 'sword_1', 'sword_2', 'sword_3', 'bow_draw', 'bow_release'] as const;
export type ActName = (typeof ACTS)[number];

/** Klibi olmayan, duruşla oynanan ağır hareketler: `charge_*` ve `plunge_fall` yenisi gelene dek tutulur. */
export const MOVES = ['charge_sword', 'charge_staff', 'release_sword', 'release_staff', 'plunge_start', 'plunge_fall', 'plunge_land'] as const;
export type MoveName = (typeof MOVES)[number];

export interface AnimFacts { mode: Mode; flatSpeed: number; vy: number; dashing: boolean; rolling: boolean; /** Can bitti. */ down?: boolean }

const WALK_FROM = 0.35;
const RUN_FROM = 2.4;
/** Eşikte titremesin: geri dönüş biraz daha aşağıda. */
const HYSTERESIS = 0.82;
/** Geçiş süreleri: hedef duruma göre. Tepki isteyenler kısa. */
const BLEND: Record<AnimName, number> = { idle: 0.22, walk: 0.18, run: 0.14, jump: 0.07, fall: 0.2, land: 0.06, dash: 0.06, ride: 0.26, down: 0.3 };
export const ACT_LENGTH: Record<ActName, number> = { cast_light: 0.42, cast_heavy: 1.15, hit: 0.34, sword_1: 0.4, sword_2: 0.4, sword_3: 0.62, bow_draw: 0.9, bow_release: 0.36 };
/** Dalış duruşu yalnız havada tutulur; ayağı yere değen, ata binen ya da yıkılan bu süreden sonra doğrulur, sn. */
const DIVE_LEAST = 0.3;
const ACT_IN = 0.06, ACT_OUT = 0.14;

/**
 * Hareket durumundan canlandırma adı seçer. Model bilmez: gerçek kahraman aynı adlı klipleri `state`, `from`, `blend`
 * ile bütün bedende, `act` ve `actWeight` ile üst bedende karıştırır.
 */
export class AnimMachine {
  state: AnimName = 'idle';
  from: AnimName = 'idle';
  age = 0;
  /** Bitmiş durumun yaşı; geçişte dondurulmaz. */ fromAge = 0;
  /** 0 = tamamen `from`, 1 = tamamen `state`. */ blend = 1;
  act: ActName | null = null;
  actAge = 0;
  /** Hareketin sonunda durur, `let` gelene dek bitmez: gerili yay. */ private kept = false;
  private landing = false;
  move: MoveName | null = null;
  moveAge = 0;

  /** Ağır hareketi başlatır; null yarıda bırakır. */
  perform(name: MoveName | null): void { this.move = name; this.moveAge = 0; }
  play(name: ActName, keep = false): void { this.act = name; this.actAge = 0; this.kept = keep; }
  /** Tutulan hareketi bırakır; yenisi başladıysa ona dokunmaz. */
  let(name: ActName): void { if (!this.kept || this.act !== name) return; this.act = null; this.kept = false; }
  /** Süren hareket, sonunda tutuluyor. */ get holding(): boolean { return this.kept && this.act !== null; }
  touchDown(): void { this.landing = true; }
  get actWeight(): number {
    if (!this.act) return 0;
    return Math.min(1, this.actAge / ACT_IN, (ACT_LENGTH[this.act] - this.actAge) / ACT_OUT);
  }

  update(dt: number, f: AnimFacts): void {
    this.age += dt;
    this.fromAge += dt;
    this.actAge += dt; if (this.kept && this.act) this.actAge = Math.min(this.actAge, ACT_LENGTH[this.act] - ACT_OUT);
    this.moveAge += dt;
    this.blend = Math.min(1, this.blend + dt / BLEND[this.state]);
    if (this.act && (f.dashing || this.actAge >= ACT_LENGTH[this.act])) this.act = null;
    this.go(this.pick(f));
    this.landing = false;
    if (this.diving && this.moveAge > DIVE_LEAST && this.state !== 'fall' && this.state !== 'jump') this.perform(null);
  }
  private get diving(): boolean { return this.move === 'plunge_start' || this.move === 'plunge_fall'; }
  reset(): void { this.state = this.from = 'idle'; this.age = this.fromAge = 0; this.blend = 1; this.act = this.move = null; this.landing = false; }

  private pick(f: AnimFacts): AnimName {
    if (f.down && f.mode !== 'ride') return 'down';
    if (f.mode === 'ride') return 'ride';
    if (f.dashing) return 'dash';
    if (f.mode === 'air') return f.vy > 0 ? 'jump' : 'fall';
    if (f.rolling || this.landing || (this.state === 'land' && this.age < LAND.softSeconds)) return 'land';
    if (f.mode === 'slide') return 'fall';
    const run = RUN_FROM * (this.state === 'run' ? HYSTERESIS : 1), walk = WALK_FROM * (this.state === 'idle' ? 1 : HYSTERESIS);
    return f.flatSpeed > run ? 'run' : f.flatSpeed > walk ? 'walk' : 'idle';
  }
  private go(next: AnimName): void {
    if (next === this.state) return;
    this.from = this.state;
    this.fromAge = this.age;
    this.state = next;
    this.age = 0;
    this.blend = 0;
  }
}
