/** Büyü sahnesi: zaman çizelgesi, havuzdan parça, hasar ve itme. Her büyü yalnız `Stage` işlevini yazar. */
import * as THREE from 'three';
import type { Combatant, Element, GameContext, Localized, MarkInput, Quality, Rng, SpellCast, SpellDef, SpellInstance, Weapon } from '../contracts';
import { heroIn, type Blow, type Body } from '../core/combat';
import { restoreTemplates, type Part } from '../fx/lanes';
import { warm } from '../fx/warm';
import { paintUniforms } from '../render/uniforms';
import { CHASE, SEALS, type ArmedRow, type Row } from './balance';
import { BURST, halt, seen } from './cover';
import { feelOf } from './feel';
import { poolOf, type Pool } from './pool';
import { chest, lightHero, veiled, veilOf } from './spells/veil';

/** Her kare çağrılır; t büyünün başından beri geçen süre. */
export type Frame = (t: number, dt: number) => void;
/** Parçaları alır, anları kaydeder; dünyaya ilk dokunuş `at(0, …)` içinde olur. */
export type Stage = (a: Act) => Frame;

const RATE: Record<Quality, number> = { low: 0.4, mid: 0.7, high: 1, ultra: 1 };
const SNAP = 1e-6;
const CANCEL_SECONDS = 0.35;
const EDGE_LOSS = 0.6;
/** Buzun dondurma süresi: temel süre, sersemletmeyle uzar, sn. */
const FREEZE = 1.1;
const PUSH_SECONDS = 0.28;
/** Kılıcın savrulduğu yükseklik, m. */
const CHEST = 1.35;
/** Vuruş durmasında dünya bu hıza iner; iki durma arasında en az bu kadar süre geçer (sn). */
const STOP_SCALE = 0.05;
const STOP_REST = 0.15;
/** Üst üste binen büyüler göğü bundan çok karartmaz */
const DARKEST = 0.95;
/** Koruyucu dövüşünde bütün büyülerin ve koruyucunun karartması birlikte bu tavanda durur; mühür dışındaki büyü bu payla karartır. */
const DUSK = { most: 0.45, share: 0.55 };
/** Koruyucu dövüşünde göğü bütünüyle yalnız mühür boyar, en çok bu aralıkla (sn); arada kalan mühür ve öbür büyülerin gök kubbesi bu payda kalır. */
const SKY = { every: 20, share: 0.3, parts: /^(sky|night)-|^maelstrom$/ };
/** Koruyucu: arandığı uzaklık m, göğsünün yüksekliği ve yarı eni boyuna oranla; hazırlanırken büyülerin kalan payı, sönüp geri gelme hızı (1/sn). */
const GUARD = { reach: 90, chest: 0.55, wide: 0.42, hush: 0.6, falls: 9, returns: 4 };
/** Koruyucu düşünce süren büyüler bu sürede söner, sn. */
const REST = 0.6;
/** Zayıf vuruş da en az bu kadar durur, sn. */
const LEAST_STOP = 0.04;
const TEAMS = ['enemy', 'neutral'] as const;
const near = new THREE.Vector3();
const way = new THREE.Vector3();
const middle = new THREE.Vector3();
const eye = new THREE.Vector3();
const ahead = new THREE.Vector3();
const WHITE = new THREE.Color(1, 1, 1);

/** Nişanın bulduğu düşman; asa büyüsü inene dek onu kovalar. */
export interface HuntCast extends SpellCast { prey?: Combatant | null }
/** Dövüşülen koruyucu; `impending` hazırladığı vuruşa kalan süre, yoksa sonsuz. */
interface Watched extends Combatant { readonly rooted: true; readonly impending: number }
const isGuardian = (u: Combatant): u is Watched => (u as Partial<Watched>).rooted === true && typeof (u as Partial<Watched>).impending === 'number';
/** Göğün en son bütünüyle boyandığı an, oyun saniyesi. */
const painted = new WeakMap<THREE.Scene, number>();
interface Shove { unit: Combatant; vel: THREE.Vector3; left: number }
/** Ekran kartı aracı ve havuz için sarmalı. */
export class Tool<T> implements Part {
  constructor(readonly tool: T, readonly object: THREE.Object3D, private readonly drop: () => void, private readonly wipe: () => void = () => undefined, private readonly step: (dt: number) => void = () => undefined, readonly light?: Part['light']) {}
  clear(): void { this.wipe(); }
  update(dt: number): void { this.step(dt); }
  dispose(): void { this.drop(); }
}

export class Act implements SpellInstance {
  done = false;
  /** Büyünün dünyadan tamamen çekildiği an, sn */
  end: number;
  readonly rng: Rng;
  /** Kaliteye göre tanecik çarpanı */
  readonly rate: number;
  readonly origin = new THREE.Vector3();
  readonly target = new THREE.Vector3();
  /** Yere yatık bakış yönü ve sağı */
  readonly dir = new THREE.Vector3();
  readonly right = new THREE.Vector3();
  /** Her değen vuruştan sonra çağrılır. */
  touched: ((unit: Combatant) => void) | null = null;
  private t = 0;
  private prey: Combatant | null;
  private readonly lead = new THREE.Vector3();
  private hunts = -Infinity;
  private readonly grand: boolean;
  private ending = Infinity;
  private stopAt = -1;
  private arrived = false;
  private dark = 0;
  private tinted = 0;
  private readonly hue = new THREE.Color();
  private readonly foe: Watched | null;
  /** Koruyucu düştüğü için sönüyor. */ private resting = false;
  /** Hazırlık süren koruyucunun önünde kalan pay 0..1 */ private hush = 1;
  /** Göğü bu büyünün boyayabildiği pay 0..1 */ private readonly sky: number;
  private readonly pool: Pool;
  private readonly parts: Part[] = [];
  private readonly lamps: THREE.PointLight[] = [];
  private readonly cues: [number, () => void][] = [];
  private readonly shoves: Shove[] = [];
  private readonly frame: Frame;
  private readonly struck: Combatant[] = [];
  private nearby?: Combatant[];
  private hits?: Combatant[];

  constructor(readonly ctx: GameContext, readonly cast: SpellCast, readonly id: string, readonly num: Row, stage: Stage) {
    this.pool = poolOf(ctx); this.rate = RATE[ctx.quality]; this.rng = ctx.rng.fork(`${id}:${cast.seed}`); this.end = num.duration + 1; this.grand = id in SEALS;
    this.origin.copy(cast.origin); this.target.copy(cast.target); this.prey = (cast as HuntCast).prey ?? null;
    this.dir.copy(cast.dir).setY(0); if (this.dir.lengthSq() < SNAP) this.dir.set(0, 0, -1); this.dir.normalize(); this.right.set(-this.dir.z, 0, this.dir.x);
    this.foe = ctx.combat.query(this.origin, GUARD.reach, 'enemy', this.struck).find(isGuardian) ?? null; this.sky = this.foe ? this.claimSky() : 1; this.hush = this.hushed; lightHero(this.pool);
    this.frame = stage(this); this.cues.sort((p, q) => p[0] - q[0]);
  }

  // --- kurulum ---

  at(t: number, f: () => void): void { this.cues.push([t, f]); }
  take<T extends Part>(key: string, make: () => T): T { const p = this.pool.take(key, () => veiled(make())), v = veilOf(p); if (v) { v.sky = SKY.parts.test(key); v.guard.value = this.foe && !v.sky ? 1 : 0; } this.parts.push(p); return p; }
  lamp(color: THREE.ColorRepresentation): THREE.PointLight { const l = this.pool.takeLamp(); l.color.set(color); this.lamps.push(l); return l; }
  count(n: number): number { return Math.max(1, Math.round(n * this.rate)); }
  ground(x: number, z: number): number { return this.ctx.terrain.heightAt(x, z); }
  /** Yerdeki yer: baştan `forward` ileri, `side` sağa. */
  spot(forward: number, side: number, out: THREE.Vector3, from = this.origin): THREE.Vector3 { out.copy(from).addScaledVector(this.dir, forward).addScaledVector(this.right, side); out.y = this.ground(out.x, out.z); return out; }

  /** Çember avının peşindedir: `until` anına dek `target` onunla yürür. İşaret boşluğu gösterdiyse alandaki en yakın düşmana, arasını koruyarak bağlanır. */
  hunt(until: number = this.num.impactAt): void { this.hunts = until; if (!this.prey && (this.prey = this.nearest())) this.lead.subVectors(this.target, this.prey.position).setY(0); }
  hunting(unit: Combatant): boolean { return unit === this.prey; }
  private nearest(): Combatant | null { let best: Combatant | null = null, least = Infinity; for (const u of this.ctx.combat.query(this.target, this.num.radius, 'enemy', this.struck)) { const d = u.position.distanceToSquared(this.target); if (u.alive && d < least && this.sees(this.target, u, BURST)) { least = d; best = u; } } return best; }
  private follow(dt: number): void {
    if (this.prey && !this.prey.alive) { this.prey = this.nearest(); this.lead.set(0, 0, 0); } if (!this.prey) return;
    const { target } = this, far = way.subVectors(this.prey.position, target).add(this.lead).setY(0).length(); if (far > CHASE.lose) { this.prey = null; return; }
    if (far > SNAP) { ahead.copy(target).addScaledVector(way, Math.min(1, (CHASE.pace * dt) / far)).y += BURST; halt(this.ctx, eye.copy(target).setY(target.y + BURST), ahead); target.x = ahead.x; target.z = ahead.z; } target.y = this.ground(target.x, target.z);
  }

  // --- dünya ---

  sound(id: string, at: THREE.Vector3 = this.origin, gain = 1, delay = 0, rate = 1): void { this.ctx.audio.play(id, { at, gain, delay, rate }); }
  /** Değen vuruş kamerayı `dir` yönüne iter; `amount` ekran payı. */
  kick(dir: THREE.Vector3, amount: number, seconds: number): void { feelOf(this.ctx).kick(dir, amount, seconds); }
  /** Olay izlerden önce duyurulur: tepkime, büyünün kendi izini görmesin. */
  impact(point: THREE.Vector3, ...marks: Omit<MarkInput, 'seed'>[]): void {
    this.ctx.events.emit('spell:impact', { id: this.id, point }); for (const m of marks) this.mark(m);
  }
  mark(m: Omit<MarkInput, 'seed'>): void { this.ctx.marks.add({ ...m, seed: this.cast.seed }); }

  /** Göğü karartır; başka büyünün karartmasına tavana dek eklenir, büyü bitince geri alınır. */
  dim(amount: number): void { this.shade(this.foe && !this.grand ? amount * DUSK.share : amount); }
  private shade(amount: number): void { const { atmosphere } = this.ctx, others = Math.max(0, atmosphere.darken - this.dark); this.dark = Math.min(amount, Math.max(0, (this.foe ? DUSK.most : DARKEST) - others)); atmosphere.darken = others + this.dark; }

  /** Dünyanın ışığını büyünün rengine çeker; büyü bitince geri alınır. Koruyucu dövüşünde yalnız mühür çeker. */
  tint(color: THREE.Color, amount: number): void { if (!this.foe) this.dye(color, amount); else if (this.grand) this.dye(color, amount * this.sky); }
  private dye(color: THREE.Color, amount: number): void { this.tinted = amount; this.hue.copy(color); this.ctx.atmosphere.tint.copy(WHITE).lerp(color, amount); }

  private claimSky(): number { if (!this.grand) return SKY.share; const { scene } = this.ctx, now = paintUniforms.uTime.value; if (now - (painted.get(scene) ?? -Infinity) < SKY.every) return SKY.share; painted.set(scene, now); return 1; }
  private get hushed(): number { return this.foe && !this.grand && this.foe.impending < Infinity ? GUARD.hush : 1; }
  /** Koruyucuya yol verir: hazırlanırken izler söner, düşünce büyü biter. */
  private heed(dt: number): void {
    const { foe } = this; if (!foe) return;
    if (!foe.alive && !this.resting) { this.resting = true; this.ending = Math.min(this.ending, this.t + REST); }
    const goal = this.hushed; this.hush += (goal - this.hush) * (1 - Math.exp(-dt * (goal < this.hush ? GUARD.falls : GUARD.returns)));
    chest.value.set(foe.position.x, foe.position.y + foe.height * GUARD.chest, foe.position.z, foe.height * GUARD.wide);
    const left = this.resting ? Math.max(0, (this.ending - this.t) / REST) : 1;
    for (const p of this.parts) { const v = veilOf(p); if (v) v.show.value = left * (v.sky ? this.sky : this.hush); }
  }

  /** `share` toplam hasarın payı. */
  hurt(unit: Combatant, share: number, dx: number, dz: number, push = this.num.push): void {
    const { ctx, num } = this, dir = new THREE.Vector3(dx, 0.15, dz).normalize(), point = unit.position.clone(); point.y += unit.height * 0.55;
    const blow: Blow = { amount: num.damage * this.cast.power * share, element: num.element as Element | null, weapon: num.weapon as Weapon | null, stagger: num.stagger, source: 'player', point, dir, grand: this.grand };
    unit.hit(blow);
    const { rooted, freeze } = unit as Body; if (num.element === 'frost' && unit.alive) freeze?.call(unit, FREEZE * (1 + num.stagger));
    if (push !== 0 && !rooted) this.shoves.push({ unit, vel: new THREE.Vector3(dir.x * push, 0, dir.z * push), left: PUSH_SECONDS });
    if (num.stop > 0 && this.t >= this.stopAt) { ctx.cameraFx.slowmo(STOP_SCALE, Math.max(LEAST_STOP, num.stop * Math.min(1, this.cast.power))); this.stopAt = this.t + STOP_REST; }
    this.touched?.(unit);
  }
  /** `from`un `rise` üstünden bakınca siperin arkasında kalmıyor mu. */
  sees(from: THREE.Vector3, unit: Combatant, rise = 0): boolean { return seen(this.ctx, eye.copy(from).setY(from.y + rise), unit); }
  /** Sonuç aynı büyünün bir sonraki alan sorgusuna kadar geçerlidir. */
  around(center: THREE.Vector3, radius = this.num.radius, rise = BURST): Combatant[] {
    const out = this.nearby ??= [];
    let n = 0;
    for (let t = 0; t < TEAMS.length; t++) {
      const list = this.ctx.combat.query(center, radius, TEAMS[t]!, this.struck);
      for (let i = 0; i < list.length; i++) {
        const u = list[i]!;
        if (this.sees(center, u, rise)) out[n++] = u;
      }
    }
    if (out.length !== n) out.length = n;
    return out;
  }
  private each(center: THREE.Vector3, radius: number, f: (u: Combatant) => void, from = center, rise = BURST): number {
    // Vuruş yeni bir sorgu başlatabilir. Takımın hedefleri ilk vuruştan önce kesinleşir.
    const list = this.hits ??= [], start = list.length;
    let n = 0;
    for (const team of TEAMS) {
      for (const u of this.ctx.combat.query(center, radius, team, this.struck)) if (this.sees(from, u, rise)) list.push(u);
      n += list.length - start;
      for (let i = start; i < list.length; i++) f(list[i]!);
      list.length = start;
    }
    return n;
  }
  /** Küre; kenara doğru azalır. Vurulan sayısını verir. `push` eksiyse içeri çeker, ortayı aşırmaz. */
  blast(center: THREE.Vector3, radius = this.num.radius, share = 1, push = this.num.push): number {
    return this.each(center, radius, (u) => { way.subVectors(u.position, center).setY(0); const far = way.length(), gap = Math.max(0, far - u.radius); this.hurt(u, share * (1 - EDGE_LOSS * Math.min(1, gap / radius)), way.x, way.z, Math.max(push, -far / PUSH_SECONDS)); });
  }
  /** Bakış yönünde dilim; `reach` yarım açının kosinüsü. `touch` her vurulan için bir kez. */
  sweep(reach: number, share = 1, radius = this.num.radius, touch?: (u: Combatant) => void): number {
    let hits = 0;
    this.each(this.origin, radius, (u) => { way.subVectors(u.position, this.origin).setY(0); const d = way.length(); if (d < u.radius + 0.6 || way.dot(this.dir) / d > reach) { hits++; touch?.(u); this.hurt(u, share, way.x + this.dir.x, way.z + this.dir.z); } }, this.origin, CHEST);
    return hits;
  }
  /** İki nokta arasındaki çizgiye değen herkes, uzaklık sırasıyla. */
  along(from: THREE.Vector3, to: THREE.Vector3, radius: number, f: (u: Combatant, at: number) => void): void {
    middle.addVectors(from, to).multiplyScalar(0.5); const len = way.subVectors(to, from).length(), ux = way.x / len, uy = way.y / len, uz = way.z / len, found: [number, Combatant][] = [];
    this.each(middle, len / 2 + radius, (u) => {
      near.copy(u.position); const s = THREE.MathUtils.clamp((near.x - from.x) * ux + (near.y + u.height * 0.5 - from.y) * uy + (near.z - from.z) * uz, 0, len), y = from.y + uy * s;
      const flat = Math.hypot(near.x - from.x - ux * s, near.z - from.z - uz * s); if (flat <= radius + u.radius && y > near.y - radius && y < near.y + u.height + radius) found.push([s, u]);
    }, from, 0);
    found.sort((p, q) => p[0] - q[0]); for (const [s, u] of found) f(u, s);
  }
  /** Oyuncuyu kaydırır; katıya gelince durur. Varınca (`share` 1) bırakır: büyü sürse de oyuncu yürür. */
  carry(to: THREE.Vector3, share: number): void {
    if (this.arrived) return; this.arrived = share >= 1;
    const me = heroIn(this.ctx.combat.query(this.origin, this.num.range + 3, 'player', this.struck)); if (!me) return;
    me.position.lerpVectors(this.origin, to, share); me.position.y = Math.max(this.ground(me.position.x, me.position.z), me.position.y);
  }
  /** Çizgide ilk katı ya da arazi; yoksa `max`. */
  reach(from: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    const solid = this.ctx.solids.raycast(from, dir, max, 0.1), land = this.ctx.terrain.raycast(from, dir, max, near); return Math.min(max, solid, land ? land.distanceTo(from) : Infinity);
  }

  // --- akış ---

  update(dt: number): void {
    if (this.done) return;
    this.t += dt; if (this.t >= this.end || this.t >= this.ending) { this.dispose(); return; }
    this.heed(dt); if (this.t - dt < this.hunts) this.follow(dt);
    while (this.ending === Infinity && this.cues.length && this.t >= this.cues[0]![0] - SNAP) { restoreTemplates(); this.cues.shift()![1](); }
    if (this.ending === Infinity) { restoreTemplates(); this.frame(this.t, dt); } else { const k = Math.exp(-dt * 12); this.shade(this.dark * k); if (this.tinted > 0) this.dye(this.hue, this.tinted * k); for (const l of this.lamps) l.intensity *= Math.exp(-dt * 12); }
    for (const s of this.shoves) if (s.left > 0) { s.left -= dt; const k = Math.max(0, s.left / PUSH_SECONDS); s.unit.position.addScaledVector(s.vel, dt * k * 2); this.ctx.solids.pushOut(s.unit.position, s.vel, s.unit.radius, s.unit.height); }
    const air = this.pool.readAir(); for (const p of this.parts) { p.light?.(air); p.update(dt); }
  }
  /** Vuruştan önce söndürür; sonrasında iz doğal olarak kapanır. */
  cancel(): void { if (this.t < this.num.impactAt) this.ending = Math.min(this.ending, this.t + CANCEL_SECONDS); }
  dispose(): void { if (this.done) return; this.done = true; this.shade(0); if (this.tinted > 0) this.dye(this.hue, 0); for (const p of this.parts) { const v = veilOf(p); if (v) v.show.value = 1; this.pool.give(p); } for (const l of this.lamps) this.pool.giveLamp(l); }
}

/** Sahnesi de elde olan tanım: basılı büyü aynı sahneyi kendi satırıyla yeniden oynatır. */
export type ActDef = SpellDef & { readonly stage: Stage };
/** Denge satırından ve sahneden büyü tanımı. */
export const spell = (id: string, num: ArmedRow, name: Localized, stage: Stage): ActDef => ({
  stage, id, weapon: num.weapon, element: num.element, name, mana: num.mana, cooldown: num.cooldown, impactAt: num.impactAt, duration: num.duration,
  cast: (ctx, c) => new Act(ctx, c, id, num, stage),
});

/** Yükleme ekranında: her büyünün parçalarını doğurur, gölgelendiricileri derler. `draw` false ise derlemeyi çağıran yapar. */
export const warmActs = (ctx: GameContext, makers: readonly Pick<SpellDef, 'cast'>[], draw = true): void => {
  const zero = new THREE.Vector3(), cast: SpellCast = { origin: zero, target: zero, dir: new THREE.Vector3(0, 0, -1), seed: 0, power: 1 };
  for (const m of makers) m.cast(ctx, cast).dispose();
  if (draw) warm(ctx, poolOf(ctx).group);
};
