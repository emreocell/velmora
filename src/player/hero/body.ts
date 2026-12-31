/** Gerçek kahramanı `HeroBody` olarak sürer: hareket durumlarını kliplere, uçuş yatışını gövdeye çevirir. */
import { Group, Vector3 } from 'three';
import type { GameContext, Quality, Weapon } from '../../contracts';
import { ACT_LENGTH, type AnimName } from '../anim';
import type { BodyView, HeroBody, SaddleView } from '../figure';
import { clamp, ease, lerp, smooth, wrap } from '../maths';
import { RUSH } from '../tuning';
import { Arms } from './arms';
import type { Tier } from './arsenal';
import type { GroundAt } from './footing';
import { heroGhost } from './material';
import { Performer } from './perform';
import type { PostureFacts } from './posture';
import { Rider } from '../steed/rider';
import { outfitAt, type Outfit } from '../outfits';
import { createHero, type Expression, type Hero } from './index';
import type { Ranks } from './weapons';

/** Kalça yüksekliği: yatış ve eğim bunun çevresinde döner. */
const HIP = 0.79;
const HOVER_BOB = 0.035, HOVER_RATE = 1.9, RUSH_LEAN = 0.16;
/** Uçarken gövde yana döner: asa arkadan bakınca boydan boya görünür. */
const SIDE_SEAT = 0.6;
/** Asada bu hızlar arasında (m/s) gövde sapa yatar. */
const GLIDE = { from: 5, to: 30 };
/** Yüzerken gövde suyla inip kalkar. */
const SWIM = { bob: 0.035, rate: 2.3 };
/** `BodyView.wind` bu hızla ölçeklidir. */
const WIND_UNIT = 5;
/** Bakışa verilen pay, duruma göre; saldırırken klibin kendi bakışı baskındır. */
const HEED: Record<AnimName, number> = { idle: 0.95, walk: 0.85, run: 0.6, jump: 0.6, fall: 0.6, land: 0.5, dash: 0, ride: 0.5, down: 0 };
const ACT_HEED = 0.3;
/** Eğim bu aralıkla ölçülür, m. */
const GRADE_SPAN = 0.45;
/** Ödül duruşunda yay sonuna dek gerilir ve bu anda donar, sn. Kılıçla asayı `Stance` kaldırır. */
const DRAWN = 0.8;
/** At üstünde silah son vuruştan bu kadar sonra yerine konur, sn; gövde atın eğimine ve yatışına bu payla uyar. */
const SADDLED = { rest: 2.5, pitch: 0.45, roll: 0.7 };

export class HeroFigure implements HeroBody {
  /** Yalnız konum taşır. */ readonly object = new Group();
  private readonly heading = new Group();
  private readonly flyer = new Group();
  private readonly posture: Rider;
  /** At üstünde son vuruştan beri geçen süre, sn. */ private rested = 0;
  private readonly arms: Arms;
  private readonly performer: Performer;
  private readonly facts: PostureFacts = { side: 0, back: 0, turn: 0, ground: true, air: false, grade: 0, look: null, heed: 0, still: 0, time: 0, glide: null };
  private readonly look = { yaw: 0, pitch: 0 };
  private view: BodyView | null = null;
  private lastYaw = 0;
  private seat = 0;
  private swim = 0;
  private fallSpeed = 0;
  private planted = 1;
  private readonly air = { x: 0, z: 0, strength: 0 };
  private readonly motion: { velocity: Vector3; wind: { x: number; z: number; strength: number } };

  constructor(readonly hero: Hero, view: { velocity: Vector3 }) {
    this.object.name = 'kahraman';
    this.object.add(this.heading);
    this.heading.add(this.flyer);
    this.heading.rotation.order = this.flyer.rotation.order = 'YXZ';
    this.flyer.position.y = HIP;
    this.flyer.add(hero.object);
    hero.object.position.y = -HIP;
    this.posture = new Rider(hero.object);
    this.arms = new Arms(hero);
    this.performer = new Performer(hero, this.posture, this.arms);
    this.motion = { velocity: view.velocity, wind: this.air };
  }

  update(dt: number, v: BodyView): void {
    this.motion.velocity = v.velocity;
    const speed = v.wind.length(), { act } = v.anim, saddled = !!v.saddle;
    this.rested = act ? 0 : this.rested + dt;
    this.posture.busy = !act || act === 'hit' ? 'none' : act.startsWith('bow') ? 'bow' : 'cast';
    this.air.strength = speed / WIND_UNIT;
    this.air.x = speed ? v.wind.x / speed : 0; this.air.z = speed ? v.wind.z / speed : 0;
    this.sense(dt, v);
    this.posture.update(dt, this.facts);
    const frozen = this.freeze(v);
    this.performer.update(dt, v, this.swim > 0.5 || !!v.polite || (saddled && this.rested > SADDLED.rest));
    if (frozen) this.hero.pace(0);
    this.hero.wardrobe.dye.value = Number(v.dyed ?? false);
    this.hero.weapons.dim('staff', v.glow ?? 1); this.hero.weapons.mood(v.element ?? null, v.aside || v.polite ? 'aside' : v.saddle ? 'saddle' : 'home', v.calm ?? 0);
    this.place(dt, v);
    this.hero.update(dt, this.motion);
  }
  settle(v: BodyView, keepCloth = false): void {
    this.swim = this.fallSpeed = 0; this.planted = 1;
    this.seat = v.anim.state === 'ride' ? 1 : 0;
    this.lastYaw = v.yaw;
    this.sense(0, v);
    this.posture.reset(this.facts);
    this.performer.reset(v);
    this.place(0, v);
    this.hero.settle(keepCloth);
    this.hero.update(0, this.motion);
  }
  fade(k: number): void { heroGhost.value = k; }
  hold(w: Weapon | null): void { const gated = this.hero.weapons.choose(w); if (w) this.rested = 0; this.arms.hold(w, gated); }
  /** Çanta önizlemesi: asa bütün görünür. */
  show(whole: boolean): void { this.hero.weapons.show(whole); }
  carry(owned: readonly Weapon[]): void { this.hero.weapons.strap(owned); }
  /** Silahın kademesi; model inince değişir. */
  rank(w: Weapon, tier: Tier): Promise<void> { return this.hero.weapons.rank(w, tier); }
  /** Yeni silahın çizilmiş payı, 0..1. */
  reveal(w: Weapon, share: number): void { this.hero.weapons.reveal(w, share); }
  /** Ödülün dosyalarını önceden indirir; tören beklemesin. */
  prepare(gift: Weapon | 'cape', tier: Tier): Promise<void> { return gift === 'cape' ? this.hero.wardrobe.prepare(outfitAt(tier)) : this.hero.weapons.prepare(gift, tier); }
  /** Açılışta inmeyen silahlar. */
  complete(): Promise<void> { return this.hero.weapons.complete(); }
  /** Silahı önünde havaya asar; null bırakır. */
  offer(w: Weapon | null): void { this.hero.weapons.offer(w); }
  /** Silahı kaldırıp durur; null duruşu çözer. */
  present(w: Weapon | null): void {
    const { posture, hero } = this, was = posture.salute; posture.salute = w;
    if (w === 'bow') this.view?.anim.play('bow_draw'); else if (was === 'bow') hero.pace(hero.duration('bow_draw') / ACT_LENGTH.bow_draw);
    // Silah kınından ya da sırtından çekilmez, havadan ele gelir.
    if (w) this.arms.strike(w === 'sword' ? 'sword_2' : 'cast_light');
  }
  /** Yay gerilince klibi orada tutar. */
  private freeze({ anim }: BodyView): boolean {
    if (this.posture.salute !== 'bow' || anim.act !== 'bow_draw' || anim.actAge < DRAWN) return false;
    anim.actAge = DRAWN; return true;
  }
  dress(name: Outfit, quiet = false): Promise<void> { return this.hero.wardrobe.dress(name, quiet); }
  tip(out: Vector3): Vector3 { return this.hero.weaponTip(out); }
  tail(out: Vector3): Vector3 { return this.hero.staffTail(out); }
  setQuality(q: Quality): void { this.hero.setQuality(q); }
  far(on: boolean): void { this.hero.wardrobe.far = on; }
  /** Yüz ifadesi; konuşurken ağız oynar. */
  mood(expression: Expression, talking: boolean): void { this.hero.face.expression = expression; this.hero.face.talking = talking; }
  dispose(): void { this.hero.dispose(); this.object.removeFromParent(); }

  /** Dünyadaki hareketi kahramanın kendi eksenine çevirir. */
  private sense(dt: number, v: BodyView): void {
    const f = this.facts, { state, act } = v.anim, c = Math.cos(v.yaw), s = Math.sin(v.yaw), { velocity: u } = v;
    f.side = u.x * c - u.z * s; f.back = u.x * s + u.z * c;
    f.turn = dt > 0 ? wrap(v.yaw - this.lastYaw) / dt : 0; this.lastYaw = v.yaw;
    f.air = state === 'jump' || state === 'fall';
    f.ground = !f.air && state !== 'ride' && state !== 'dash' && state !== 'down' && v.tumble === 0 && this.swim < 0.3;
    if (f.air) this.fallSpeed = -u.y; else { if (this.fallSpeed > 0 && state !== 'ride') this.posture.land(this.fallSpeed); this.fallSpeed = 0; }
    this.view = v; this.posture.saddle = v.saddle ?? null;
    if (v.saddle) { f.side = f.back = f.turn = this.fallSpeed = 0; f.ground = f.air = false; }
    f.grade = f.ground && v.ground ? (v.ground(v.position.x - s * GRADE_SPAN, v.position.z - c * GRADE_SPAN) - v.ground(v.position.x + s * GRADE_SPAN, v.position.z + c * GRADE_SPAN)) / (2 * GRADE_SPAN) : 0;
    if (v.gaze) { this.look.yaw = wrap(v.gaze.yaw - v.yaw); this.look.pitch = v.gaze.pitch; }
    f.look = v.gaze ? this.look : null;
    f.heed = (v.polite || v.tumble > 0 || this.posture.steady ? 0 : HEED[state]) * (act ? ACT_HEED : 1);
    f.still = state === 'idle' && !act && !v.saddle ? v.anim.age : 0; f.time = v.time;
    f.glide = state === 'ride' ? smooth(GLIDE.from, GLIDE.to, v.speed) : null;
  }

  /** Kök uzayındaki bir noktanın altındaki zemin: gövde yatışı düşülür ki ayaklar yerden kalkmasın. */
  private readonly under: GroundAt = (x, z) => {
    const v = this.view!, c = Math.cos(v.yaw), s = Math.sin(v.yaw), { leanX, leanZ } = this.posture;
    return (v.ground ? v.ground(v.position.x + x * c + z * s, v.position.z - x * s + z * c) - v.position.y : 0) + z * Math.sin(leanX) - x * Math.sin(leanZ);
  };

  private place(dt: number, v: BodyView): void {
    const { state } = v.anim, riding = state === 'ride', { posture, hero } = this;
    this.seat = lerp(this.seat, riding ? 1 : 0, ease(6, dt));
    this.swim = lerp(this.swim, v.swim ?? 0, ease(5, dt));
    this.planted = lerp(this.planted, this.facts.ground || state === 'down' ? 1 : 0, ease(this.facts.ground ? 14 : 22, dt));
    const spin = v.spin > 0 ? smooth(0, 1, v.spin) * Math.PI * 2 * -v.spinSide : 0, slow = 1 - smooth(1, 9, v.speed);
    this.object.position.copy(v.position);
    this.heading.rotation.set(posture.leanX, v.yaw + SIDE_SEAT * this.seat, posture.leanZ);
    hero.footing.weight = this.planted; hero.footing.sink = posture.drop * this.planted; hero.ground = this.under; hero.floor = v.ground ?? null; hero.saddled = v.saddle?.share ?? 0; hero.posture = posture;
    this.flyer.position.y = HIP + this.swim * SWIM.bob * Math.sin(v.time * SWIM.rate) + (riding ? Math.sin(v.time * HOVER_RATE) * HOVER_BOB * slow : 0);
    this.flyer.rotation.set(v.pitch - (riding ? RUSH_LEAN * smooth(RUSH.from, RUSH.to, v.speed) : 0), 0, clamp(v.roll, -Math.PI, Math.PI) + spin);
    if (v.saddle) this.mountUp(v.saddle);
  }
  /** Kalçayı eyere asar; `share` arada kalırsa gövde yerle eyer arasındadır. */
  private mountUp(s: SaddleView): void {
    const { object, heading, flyer } = this, k = s.share;
    seatFeet.copy(s.seat).setY(s.seat.y - HIP);
    object.position.lerp(seatFeet, k);
    heading.rotation.set(heading.rotation.x * (1 - k), heading.rotation.y + wrap(s.yaw - heading.rotation.y) * k, heading.rotation.z * (1 - k));
    flyer.rotation.x += s.pitch * SADDLED.pitch * k; flyer.rotation.z += s.roll * SADDLED.roll * k;
  }
}

const seatFeet = new Vector3();

export const createHeroBody = async (ctx: GameContext, view: { velocity: Vector3 }, outfit?: Outfit, arms?: Ranks): Promise<HeroFigure> => new HeroFigure(await createHero(ctx, outfit, arms), view);
