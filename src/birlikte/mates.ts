/** Yoldaşlar: uzaktaki kahramanların bu ekrandaki bedenleri ve büyüleri. Büyüleri burada hasar vermez. */
import { Frustum, Matrix4, Sphere, Vector3 } from 'three';
import type { Combatant, GameContext, Weapon } from '../contracts';
import { FoeSpells, type Show } from '../duel/foeSpells';
import { WEAPONS } from '../duel/protocol';
import { Puppet } from '../duel/puppet';
import type { HeroBody } from '../player/figure';
import type { CoopClient } from './client';
import { SEATS, type Gear, type Seat } from './protocol';

/** Yeni gelenin bedenini kurar; kör uçta yoktur. */
export type Tailor = (mate: Puppet, gear: Gear) => Promise<HeroBody>;

/** Dört kişinin büyüsü üst üste biner: yoldaşınki yalın çizilir, göğü karartmaz ve vurunca çabuk kapanır ki koruyucu ile kendi büyüm okunsun. */
const PLAIN: Show = { rank: 1, quiet: true, fade: 3 };

/** Kameradan uzaklık, m: `plain`den ötede kenar çizgisi çizilmez, yalnız pelerin savrulur ve beden iki karede bir kıpırdar, `near`e dönünce düzelir; `aside`dan uzakta ve kadrajın dışındaysa beden hiç çizilmez. */
const FAR = { plain: 10, near: 8.5, aside: 8 }, BODY_BALL = 2.4;
const frustum = new Frustum(), sight = new Matrix4(), ball = new Sphere(new Vector3(), BODY_BALL);

export class Mate {
  readonly puppet: Puppet;
  spells: FoeSpells | null = null;
  dressing?: Promise<void>;
  private worn = '';
  private plain = false;

  constructor(private readonly ctx: GameContext, readonly seat: Seat) { this.puppet = new Puppet(ctx, `yoldas-${seat}`, 'player'); this.puppet.view.dyed = seat; }

  /** Odadaki hâline uyar; bedeni ilk gelişinde kurulur. */
  greet(gear: Gear | null, tailor?: Tailor): void {
    const { puppet } = this; puppet.show(gear !== null); if (!gear) { this.spells?.clear(); return; }
    if (tailor && !puppet.body && !this.dressing) { this.dressing = tailor(puppet, gear).then((b) => puppet.wear(b)).finally(() => { this.dressing = undefined; }); }
    if (this.worn !== gear.outfit) { this.worn = gear.outfit; puppet.dress(gear, WEAPONS, gear.weapon); }
  }
  /** `frustum` bu karenin kadrajıdır; `turn` seyrek kıpırdayanın sırası. */
  draw(dt: number, time: number, turn: boolean): void {
    const { puppet, ctx: { camera, quality, scene } } = this, { body, position } = puppet;
    if (!body) return;
    const gap = camera.position.distanceTo(position), plain = gap > (this.plain ? FAR.near : FAR.plain);
    if (plain !== this.plain) { this.plain = plain; body.setQuality?.(plain ? 'low' : quality); body.far?.(plain); }
    ball.center.copy(position).y += 1;
    const hidden = gap > FAR.aside && !frustum.intersectsSphere(ball);
    // visible=false gölgeyi keser ama sahnenin matris gezisi bütün kemiklere iner.
    if (hidden && body.object.parent === scene) scene.remove(body.object);
    if (!hidden && !body.object.parent) scene.add(body.object);
    puppet.hide(hidden);
    puppet.draw(dt, time, plain && !turn);
  }
  /** Büyüleri bu koruyucuya gider. */
  face(foe: Combatant | null): void { this.spells?.clear(); this.spells = foe && new FoeSpells(this.ctx, this.puppet, foe, undefined, PLAIN); }
  hold(weapon: Weapon): void { this.puppet.hold(weapon); if (this.spells) this.spells.weapon = weapon; }
  dispose(): void { this.spells?.clear(); this.puppet.dispose(); }
}

export class Mates {
  readonly all: readonly Mate[];
  private readonly stops: (() => void)[] = [];
  private foe: Combatant | null = null;
  private frame = 0;

  constructor(private readonly ctx: GameContext, private readonly client: CoopClient, /** Koltuk sırasıyla kahramanlar; koruyucu buna bakar. */ private readonly crowd: (Combatant | undefined)[], private readonly me: Combatant, private readonly tailor?: Tailor) {
    this.all = SEATS.map((s) => new Mate(ctx, s)); for (const m of this.all) this.stops.push(ctx.combat.register(m.puppet));
  }
  at(seat: Seat): Mate { return this.all[seat]!; }
  face(foe: Combatant | null): void { this.foe = foe; for (const m of this.all) m.face(foe); }

  /** Kapıda katılanların gövdeleri ilk sahneyle birlikte ısınır. */
  async prepare(): Promise<void> {
    this.muster();
    await Promise.all(this.all.map((m) => m.dressing));
  }

  /** Kim geldi, kim gitti, kim ne giydi. Hattı kopan görünür ama koruyucu ona bakmaz. */
  muster(): void {
    const { client, crowd } = this;
    for (const s of SEATS) { const mine = s === client.seat, member = client.crew[s] ?? null; this.at(s).greet(mine ? null : member && member.gear, this.tailor); crowd[s] = mine ? this.me : member?.here ? this.at(s).puppet : undefined; }
  }
  /** Oyundan önce, her karede. `meeting`: hazırlıkta yerinde durulur. */
  early(real: number, meeting: boolean): void {
    const { client } = this;
    for (const s of SEATS) {
      const m = this.at(s), { puppet, spells } = m, mate = client.mates[s]; if (s === client.seat || !client.crew[s]) continue;
      if (meeting) { puppet.hp = puppet.maxHp; puppet.rest(real); continue; }
      puppet.hp = client.stands[s]?.s === 'up' ? Math.max(1, mate!.hp * puppet.maxHp) : 0; if (mate!.track.known) m.hold(WEAPONS[mate!.w]!);
      puppet.follow(mate!.track, client.server, real); spells?.update(real, puppet.alive ? mate!.track.latest : null);
    }
  }
  draw(dt: number, time: number): void { const { camera } = this.ctx; this.frame++; frustum.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); for (const m of this.all) m.draw(dt, time, (this.frame + m.seat) % 2 === 0); }
  /** Yarım kalan büyüler söner. */
  clear(): void { this.face(this.foe); }
  dispose(): void { for (const stop of this.stops) stop(); for (const m of this.all) m.dispose(); }
}
