/** Hareket durumlarını kliplere çevirir: adım takımı, fren, dönüş, takla, düşüp kalkma, yüzme, uzun duruşun küçük anları. */
import { ACT_LENGTH, type ActName, type AnimName, type MoveName } from '../anim';
import type { BodyView } from '../figure';
import { clamp, ease, lerp, smooth, wrap } from '../maths';
import type { Arms } from './arms';
import { Flight } from './flight';
import type { Posture } from './posture';
import { GAIT, Gait } from './gait';
import type { ClipName, Hero, TeamName } from './index';

type Base = ClipName | TeamName;
const CLIP: Record<AnimName, Base> = { idle: 'idle', walk: 'gait', run: 'gait', jump: 'jump', fall: 'fall', land: 'land', dash: 'dash', /** Uçuşun duruşunu `flight` yazar; klip yalnız parmakları ve soluğu verir. */ ride: 'fall', down: 'collapse' };
const FADE: Record<AnimName, number> = { idle: 0.26, walk: 0.2, run: 0.16, jump: 0.07, fall: 0.24, land: 0.06, dash: 0.06, ride: 0.24, down: 0.1 };
/** Bütün gövdenin bir kez oynayan ara hareketleri: giriş ve çıkış geçişi; `go`: kahraman yürüyorsa sondan bu kadar önce adıma bırakılır, sn. */
type Part = 'stop' | 'stop_r' | 'turn_l' | 'turn_r' | 'roll' | 'tumble' | 'rise';
const PARTS: Record<Part, { in: number; out: number; go: number }> = {
  stop: { in: 0.08, out: 0.2, go: 0 }, stop_r: { in: 0.08, out: 0.2, go: 0 }, turn_l: { in: 0.06, out: 0.12, go: 0.06 }, turn_r: { in: 0.06, out: 0.12, go: 0.06 },
  roll: { in: 0.05, out: 0.16, go: 0.17 }, tumble: { in: 0.05, out: 0.16, go: 0.13 }, rise: { in: 0.12, out: 0.24, go: 0.45 },
};
/** Adım takımının başladığı pay: beklerken geride duran sağ ayak öne gider; dönüş, iten ayaktan sonraki adıma açılır. */
const SET_OFF = 0.62, OUT_OF_TURN = { turn_l: 0.44, turn_r: 0.94 };
/** Geri dönüş: gövde `ease` ile izlenen yönden bu kadar (rad) saparsa ve hız az önce bu değerin üstündeyse (m/s). */
const TURN = { angle: 1.75, speed: 4.4, follow: 5.5, forget: 3 };
/** Yüzüş: bu hızda (m/s) dik duruştan yatay yüzüşe geçilir; kulaç, hıza bu paydan uyar. */
const WATER = { from: 0.3, full: 1.8, rate: 3, stroke: 2.1, slow: 0.75, fast: 1.5, fade: 0.32 };
const PAIN = 0.5;
/** Kılıç vuruşu toparlanmadan biter: sonraki vuruş gelmezse duruşa ağır ağır döner. */
const ACT_FADE = 0.06, ACT_OUT = 0.22, SWORD_OUT = 0.34;
/** Fren adımı: hız bu değerin altına inerken takipçinin bu kadar gerisindeyse (m/s). */
const BRAKE = { below: 5.7, above: 1.2, slowing: 1.25, regain: 0.7 };
/** Koşarken konan durmaz; bacaklar koşar, dizler çöker. */
const RUNNING_LAND = 2.4;
/** Bu hızla (m/s) düşüp yuvarlanmayan, tek dizine çakılır. */
const CRASH_FROM = 16;
/** Asadan ineli bu kadar olmadan yere değen, uçuştan konmuştur, sn. */
const TOUCH_WITHIN = 0.6;
const BORED = { first: 8, every: 11, fade: 0.4 };
/** Sonuncusu kabzaya dokunur; kılıç kındaysa oynar. */
const FIDGETS: readonly ClipName[] = ['fidget_look', 'fidget_shoulders', 'fidget_hilt'];

export class Performer {
  private readonly gait: Gait;
  private clip: Base | null = null;
  private part: Part | null = null;
  private partLeft = 0;
  private act: ActName | null = null;
  private actAge = 0;
  private state: AnimName | null = null;
  private facing = 0;
  private pace = 0;
  private afloat = 0;
  private slowest = 0;
  private bored = 0;
  private fidget = 0;
  private turn = 0;
  private busy = false;
  private readonly flight: Flight;
  private fallen = 0;
  private spent = false;
  /** Asadan ineli geçen süre, sn. */ private offStaff = Infinity;
  private move: MoveName | null = null;
  private moveAge = 0;

  constructor(private readonly hero: Hero, private readonly posture: Posture, private readonly arms: Arms) {
    this.flight = posture.flight = new Flight(hero.object, () => hero.weapon === 'staff' || hero.weapon === 'sword');
    this.gait = new Gait(GAIT.map((c) => hero.duration(c)));
  }

  reset(v: BodyView): void {
    this.flight.reset(v); this.fallen = 0; this.spent = false; this.offStaff = Infinity;
    // yere serilen, taşındığı yerde ayağa kalkar
    this.clip = this.clip === 'collapse' ? 'collapse' : null;
    this.act = this.part = this.state = null; this.bored = this.fidget = this.turn = this.pace = this.afloat = 0; this.facing = v.yaw; this.posture.steady = false;
    this.hero.footing.stride = 1;
    this.arms.reset(); this.busy = false;
    this.steps(0, v, 0);
  }
  /** `away`: eller boş kalmalı (yüzerken, konuşurken). */
  update(dt: number, v: BodyView, away: boolean): void {
    this.strikes(v);
    this.landings(dt, v);
    this.steps(dt, v);
    this.flight.update(dt, v);
    this.arms.update(dt, v, away);
    this.idle(dt, v, this.hero.weapon === null && !away && !this.arms.busy);
  }

  private steps(dt: number, v: BodyView, fade?: number): void {
    const { hero, posture } = this, { state, act, actAge } = v.anim, began = act !== null && (act !== this.act || actAge < this.actAge), ended = act === null && this.act !== null;
    const swims = !!v.swim && (state === 'idle' || state === 'walk' || state === 'run' || state === 'land'), running = state === 'land' && v.tumble === 0 && v.speed > RUNNING_LAND, clip: Base = swims ? 'water' : running ? 'gait' : CLIP[state], entered = clip !== this.clip;
    const last = this.act, was = this.part, { busy } = this.arms, freed = this.busy && !busy && !act; this.busy = busy;
    this.between(dt, v, clip, began); this.clip = clip; this.act = act; this.actAge = actAge; this.state = state;
    const left = was !== null && this.part === null; posture.steady = this.part !== null && !this.part.startsWith('stop');
    if (!this.part && (entered || ended || freed || left || clip === 'gait')) hero.play(clip, {
      fade: fade ?? (left ? PARTS[was].out : ended ? (last?.startsWith('sword') ? SWORD_OUT : ACT_OUT) : freed ? ACT_OUT : swims ? WATER.fade : FADE[state]), layer: act || busy ? 'lower' : 'full',
      phase: clip === 'gait' ? (was === 'turn_l' || was === 'turn_r' ? OUT_OF_TURN[was] : SET_OFF) : 0,
    });
    this.stride(dt, v, clip);
    if (!began) return;
    if (act === 'hit') hero.face.pain(PAIN);
    // Dururken bütün gövde vurur; yürürken, yüzerken ve uçarken bacaklar yoluna devam eder.
    const move = this.arms.strike(act);
    hero.play(move, { fade: ACT_FADE, speed: hero.duration(move) / ACT_LENGTH[act], layer: clip === 'idle' ? 'full' : 'upper' });
  }

  /** Adım ve kulaç takımlarının paylarını hızdan besler. */
  private stride(dt: number, v: BodyView, clip: Base): void {
    const { hero, posture, gait } = this, c = Math.cos(v.yaw), s = Math.sin(v.yaw), { x, z } = v.velocity;
    gait.update(dt, x * c - z * s, x * s + z * c, posture.footwork, posture.reversed); hero.drive('gait', gait.shares, gait.rates);
    hero.footing.stride = clip === 'gait' && !this.part ? gait.stride : 1; hero.footing.along.x = gait.side; hero.footing.along.z = gait.back;
    this.afloat = lerp(this.afloat, smooth(WATER.from, WATER.full, v.speed), dt > 0 ? ease(WATER.rate, dt) : 1);
    crawl[0] = this.afloat; crawl[1] = 1 - this.afloat; stroke[0] = clamp(v.speed / WATER.stroke, WATER.slow, WATER.fast); hero.drive('water', crawl, stroke);
  }

  private begin(part: Part, v: BodyView, fade = PARTS[part].in): void {
    this.part = part; this.partLeft = this.hero.duration(part); this.slowest = v.speed;
    const whole = part === 'roll' || part === 'tumble' || part === 'rise';
    this.hero.play(part, { fade, layer: !whole && (v.anim.act || this.arms.busy) ? 'lower' : 'full' });
  }

  /** Durumlar arasındaki hareketler: yerde atılan takla atar, sert düşen yuvarlanır, koşarken duran kayarak fren yapar, geri dönen ayağını kazıp döner. */
  private between(dt: number, v: BodyView, clip: Base, began: boolean): void {
    const { hero, posture } = this, { state, from } = v.anim, grounded = clip === 'gait' || clip === 'idle', swerve = wrap(v.yaw - this.facing);
    this.facing += swerve * ease(TURN.follow, dt); this.pace = Math.max(v.speed, lerp(this.pace, v.speed, ease(TURN.forget, dt)));
    if (state === 'dash' && this.state !== 'dash' && !v.swim && from !== 'jump' && from !== 'fall' && from !== 'ride') { this.begin('roll', v); return; }
    if (v.tumble > 0 && this.part !== 'tumble') { this.begin('tumble', v); return; }
    if (this.clip === 'collapse' && (grounded || clip === 'land')) { this.begin('rise', v); return; }
    if (this.part) {
      const { part } = this, stopping = part === 'stop' || part === 'stop_r'; this.partLeft -= dt; this.slowest = Math.min(this.slowest, v.speed);
      const rolling = state === 'dash' || v.tumble > 0, lost = !rolling && (!(grounded || clip === 'land') || began || (stopping && v.speed > this.slowest + BRAKE.regain) || (part.startsWith('turn') && clip === 'idle'));
      if (lost || (!rolling && this.partLeft <= (v.speed > RUNNING_LAND ? PARTS[part].go : 0))) { this.part = null; this.facing = v.yaw; }
      return;
    }
    if (this.clip !== 'gait' || !grounded || v.anim.act || posture.reversed || posture.footwork > 0.5) return;
    if (Math.abs(swerve) > TURN.angle && this.pace > TURN.speed && clip === 'gait') { this.begin(swerve > 0 ? 'turn_l' : 'turn_r', v); return; }
    if (posture.slowing < BRAKE.slowing || v.speed > BRAKE.below || v.speed < BRAKE.above) return;
    this.begin(hero.phase > 0.25 && hero.phase < 0.75 ? 'stop' : 'stop_r', v);
  }

  /** Yüklü vuruş ve dalış kliple değil duruşla oynar; yuvarlanmadan sert konan da çakılır. */
  private strikes(v: BodyView): void {
    const { move, moveAge, state } = v.anim;
    if (move !== this.move || moveAge < this.moveAge) this.flight.begin(move);
    this.move = move; this.moveAge = moveAge;
    if (state === 'land' && this.clip !== 'land' && v.tumble === 0 && this.fallen > CRASH_FROM && v.speed < RUNNING_LAND) this.flight.begin('plunge_land');
    this.fallen = state === 'fall' || state === 'jump' ? Math.max(this.fallen, -v.velocity.y) : 0;
  }

  /** Asadan inen dizleriyle konar; soluğu yerine gelen havada toparlanır. */
  private landings(dt: number, v: BodyView): void {
    const { state } = v.anim, riding = state === 'ride', spent = riding && !!v.winded;
    if (this.spent && riding && !spent) this.flight.begin('recover');
    if (state === 'land' && this.clip !== 'land' && this.offStaff < TOUCH_WITHIN && v.tumble === 0 && v.speed < RUNNING_LAND && !this.flight.striking) this.flight.begin('touchdown');
    this.spent = spent; this.offStaff = riding ? 0 : this.offStaff + dt;
  }

  /** Uzun duruşta sırayla küçük anlar; hareket başlayınca klip kendiliğinden değişir. */
  private idle(dt: number, v: BodyView, handsFree: boolean): void {
    const { hero } = this;
    if (this.clip !== 'idle' || this.part || v.anim.act || !handsFree) { this.bored = 0; this.fidget = 0; return; }
    this.bored += dt;
    if (this.fidget > 0) { if ((this.fidget -= dt) <= 0) hero.play('idle', { fade: BORED.fade }); return; }
    if (this.bored < BORED.first) return;
    const clip = FIDGETS[this.turn++ % (this.arms.sheathed ? FIDGETS.length : FIDGETS.length - 1)]!;
    this.bored = BORED.first - BORED.every; this.fidget = hero.duration(clip) - BORED.fade;
    hero.play(clip, { fade: BORED.fade });
  }
}
const crawl = [0, 1], stroke = [1, 1];
