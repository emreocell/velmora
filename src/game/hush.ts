/** Suskun: söylenmemiş söz. Vurulduğu elementi öğrenir; onu iki elementin tepkimesi dağıtır. Görünüşü `HushBody` ile takılır. */
import { Vector3 } from 'three';
import type { Combatant, Damage, Element, GameContext } from '../contracts';
import { REACTION_WINDOW } from '../combat/balance';
import { makeHush, type HushBody, type HushView } from '../creatures/hush';
import { ease, lerpAngle } from '../player/maths';
import type { Foe, SpawnOrder, Spawner } from './foe';
import { flatDistance } from './places';

export const HUSH = 'hush';
/** Tek büyünün art arda değişleri bir vuruş sayılır; element bundan sonra tanınır, sn. */
const LEARNING = 0.6;
/** Kâğıtları içeri çekerken aldığı hasarın katı. */
const OPEN = 2;

export type HushAnswer = /** Zarar gördü, elementi öğrendi. */ 'hurt' | /** Tanıdı, işlemedi. */ 'known' | /** Tepkime: anında dağılır. */ 'scatter';

/** Suskun'un kuralı, saf: hangi element ne zaman değdi, ne işler. */
export class HushMind {
  /** Çekirdeğin rengi: son değen element. */ learnt: Element | null = null;
  private readonly since = new Map<Element, number>();
  private touchedAt = -Infinity;

  take(element: Element | null, now: number): HushAnswer {
    if (!element) return 'hurt';
    const { learnt } = this, fresh = now - this.touchedAt <= REACTION_WINDOW, since = this.since.get(element);
    this.learnt = element; this.touchedAt = now;
    if (learnt && learnt !== element && fresh) return 'scatter';
    if (since === undefined) this.since.set(element, now);
    return since !== undefined && now - since > LEARNING ? 'known' : 'hurt';
  }
  forget(): void { this.learnt = null; this.since.clear(); this.touchedAt = -Infinity; }
}

/** Boyu, canı ve dövüşü. `roam`: doğduğu yerden en çok bu kadar uzaklaşır; köye girmez. Süreler sn, uzunluklar m. */
export const HUSH_BODY = { hp: 90, radius: 0.55, height: 1.85, speed: 2.5, alert: 15, roam: 20, reach: 2.6, burst: 3.1, damage: 13, gather: 1.35, rest: 1.7, part: 2.4 } as const;
/** Kâğıt çekerken dünyanın sesi bu paya iner. */
const SILENCE = 0.18;
/** Yerden geçen tepkime bu yakındaki Suskun'u da dağıtır. */
const CAUGHT = 2.6;
/** Islak kâğıttan zırhı: sarsıntının payı, kâğıtlarını çekerken katı, saniyede onarılışı. Kırılınca sendeler. */
const ARMOUR = { gain: 0.7, open: 2.2, mend: 0.05 };

export class HushFoe implements Foe {
  readonly kind = HUSH; readonly team = 'enemy'; /** İri çubuk, ad ve zırh çizgisi. */ readonly rank = 'elite';
  readonly id: string;
  readonly position = new Vector3();
  readonly radius = HUSH_BODY.radius; readonly height = HUSH_BODY.height; readonly maxHp = HUSH_BODY.hp;
  hp: number = HUSH_BODY.hp;
  /** 0..1; dolunca zırhı kırılır. */ poise = 0;
  readonly mind = new HushMind();
  private readonly body: HushBody;
  private readonly view: HushView;
  private readonly home = new Vector3();
  private readonly near: Combatant[] = [];
  private readonly stop: () => void;
  private clock = 0; private age = 0; private parted = 0;

  constructor(private readonly ctx: GameContext, o: SpawnOrder, make: (ctx: GameContext) => HushBody = makeHush) {
    this.id = `${HUSH}#${o.seed}`;
    this.home.copy(o.at);
    this.view = { position: this.position, yaw: o.yaw, state: 'idle', broken: false, learnt: null, gather: 0, hurt: 0, parted: 0, seed: o.seed };
    this.body = make(ctx);
    ctx.scene.add(this.body.object);
    this.stop = ctx.events.on('reaction', ({ point }) => { if (this.alive && point.distanceTo(this.position) < CAUGHT) this.part(null); });
    this.reset();
  }
  get alive(): boolean { return this.hp > 0; }
  get gone(): boolean { return this.parted >= HUSH_BODY.part; }
  /** Zayıf an: başının üstünde mühür yanar. */ get exposed(): boolean { return this.view.state === 'gather' || this.reeling; }
  /** Zırhı kırıldı, sendeliyor. */ get reeling(): boolean { return this.view.state === 'rest' && this.view.broken === true; }
  get loading(): boolean { return this.body.ready === false && !this.body.failed; }
  get state(): HushView['state'] { return this.view.state; }

  reset(): void {
    this.position.copy(this.home);
    this.hp = this.maxHp; this.parted = this.view.hurt = this.poise = 0;
    this.mind.forget(); this.enter('idle');
  }

  hit(d: Damage): void {
    if (!this.alive || d.source === 'enemy') return;
    const answer = this.mind.take(d.element, this.clock);
    if (answer === 'scatter') { this.part(d); return; }
    if (answer === 'hurt') { this.hp = Math.max(0, this.hp - d.amount * (this.exposed ? OPEN : 1)); this.view.hurt = 1; }
    if (!this.alive) { this.part(d); return; }
    if (answer === 'hurt' && !this.reeling) this.strain(d.stagger);
    // Tanınan element de olay olur: üstünde iz bırakır, sonraki element onunla tepkir.
    this.ctx.audio.play(answer === 'known' ? 'whisper_tell' : 'whisper_hurt', { at: this.position, gain: 0.7 });
    this.ctx.events.emit('combat:hit', { target: this, damage: d });
  }

  step(dt: number, time: number, awake: boolean): void {
    const { view, position: p } = this;
    this.clock += dt; this.age += dt;
    view.hurt *= Math.exp(-7 * dt); view.learnt = this.mind.learnt;
    this.poise = this.reeling ? Math.max(0, 1 - this.age / HUSH_BODY.rest) : Math.max(0, this.poise - ARMOUR.mend * dt);
    if (!this.alive) { this.parted += dt; view.parted = Math.min(1, this.parted / HUSH_BODY.part); this.body.update(dt, time, view); return; }
    const prey = awake ? this.ctx.combat.query(p, HUSH_BODY.alert, 'player', this.near)[0] : undefined;
    // Sersemken avı uzaklaşsa da zırhı onarılmadan toparlanmaz.
    if (this.reeling && this.age < HUSH_BODY.rest) view.gather = 0;
    else if (!prey) { if (view.state !== 'idle') this.enter('idle'); this.drift(this.home, dt); }
    else this.hunt(prey, dt);
    view.gather = view.state === 'gather' ? Math.min(1, this.age / HUSH_BODY.gather) : 0;
    this.body.update(dt, time, view);
  }
  dispose(): void { this.stop(); this.body.object.removeFromParent(); this.body.dispose(); }

  private enter(state: HushView['state'], broken = false): void { this.view.state = state; this.view.broken = broken; this.age = 0; }
  private strain(stagger: number): void {
    this.poise = Math.min(1, this.poise + stagger * ARMOUR.gain * (this.exposed ? ARMOUR.open : 1));
    if (this.poise < 1) return;
    this.enter('rest', true);
    this.ctx.audio.play('poise_break', { at: this.position, gain: 0.5, rate: 1.4 });
  }
  private hunt(prey: Combatant, dt: number): void {
    const { view, position: p } = this, gap = flatDistance(prey.position, p);
    if (view.state === 'idle') this.enter('chase');
    if (view.state === 'chase') {
      if (gap > HUSH_BODY.reach * 0.8) this.drift(prey.position, dt);
      if (gap < HUSH_BODY.reach) {
        this.enter('gather');
        this.ctx.audio.duck(SILENCE, HUSH_BODY.gather);
        this.ctx.atmosphere.impulse(p.x, p.z, HUSH_BODY.burst * 1.6, -0.8, HUSH_BODY.gather);
      }
    } else if (view.state === 'gather' && this.age >= HUSH_BODY.gather) this.burst();
    else if (view.state === 'rest' && this.age >= HUSH_BODY.rest) this.enter('chase');
    if (view.state !== 'rest') view.yaw = lerpAngle(view.yaw, Math.atan2(p.x - prey.position.x, p.z - prey.position.z), ease(4, dt));
  }
  /** Hedefe süzülür ama yurdundan uzaklaşmaz. */
  private drift(to: Vector3, dt: number): void {
    const { position: p, home, ctx } = this, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.4) return;
    const k = Math.min(1, (HUSH_BODY.speed * dt) / d), x = p.x + dx * k, z = p.z + dz * k;
    if (Math.hypot(x - home.x, z - home.z) > HUSH_BODY.roam || ctx.terrain.waterAt(x, z) > ctx.terrain.heightAt(x, z)) return;
    p.set(x, ctx.terrain.heightAt(x, z), z);
    ctx.solids.pushOut(p, still.set(0, 0, 0), HUSH_BODY.radius, HUSH_BODY.height);
  }
  private burst(): void {
    const { ctx, position: p } = this;
    this.enter('rest');
    ctx.atmosphere.impulse(p.x, p.z, HUSH_BODY.burst * 1.8, 1.2, 0.5);
    ctx.audio.play('whisper_down', { at: p, rate: 1.3 });
    for (const c of ctx.combat.query(p, HUSH_BODY.burst, 'player', this.near).slice())
      c.hit({ amount: HUSH_BODY.damage, element: null, weapon: null, stagger: 0.6, source: 'enemy', point: c.position.clone(), dir: c.position.clone().sub(p).setY(0).normalize() });
  }
  /** Dağılır: içindeki söz fısıldanır, kâğıt yere düşer. */
  private part(d: Damage | null): void {
    this.hp = 0;
    this.ctx.audio.play('whisper_down', { at: this.position });
    if (d) this.ctx.events.emit('combat:hit', { target: this, damage: d });
    this.ctx.events.emit('combat:death', { target: this });
  }
}
const still = new Vector3();

/** Suskunları doğuran, gerisini asıl doğurana bırakan sarmal. */
export const withHush = (spawner: Spawner | undefined, make?: (ctx: GameContext) => HushBody): Spawner => ({
  spawn: (ctx, order) => (order.kind === HUSH ? new HushFoe(ctx, order, make) : spawner?.spawn(ctx, order) ?? null),
});
