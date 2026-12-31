/** Öteki oyuncuların bu ekrandaki bedenleri ve büyüleri. Dostunki yalın, rakibinki tam çizilir; ikisi de burada hasar vermez. */
import { Frustum, Matrix4, Sphere, Vector3 } from 'three';
import type { Combatant, GameContext, Weapon } from '../contracts';
import { FoeSpells, type Show } from '../duel/foeSpells';
import { Ledger } from '../duel/ledger';
import { WEAPONS } from '../duel/protocol';
import { Puppet } from '../duel/puppet';
import type { Track } from '../duel/track';
import type { HeroBody } from '../player/figure';
import type { Cast, Gear, Pose } from './protocol';
import { sideOf, type Side } from './rules';

/** Gövdeyi kurar; kör uçta yoktur. */
export type Tailor = (figure: Puppet, outfit: Gear['outfit']) => Promise<HeroBody>;

/** Takımın pelerin boyası (`BodyView.dyed`): 3 mor, 2 hardal. İki kıyafette de tutar ve renk körlüğünde ayrılır. */
export const DYE: Record<Side, number> = { 0: 3, 1: 2 };
/** Dostun büyüsü yalın çizilir, göğü karartmaz ve vurunca çabuk kapanır. */
const PLAIN: Show = { rank: 1, quiet: true, fade: 3 };
/** Kameradan uzaklık, m; `src/birlikte/mates.ts` ile aynı: `plain`den ötede sade beden, `near`e dönünce düzelir, `aside`dan uzakta ve kadrajın dışındaysa çizilmez. */
const FAR = { plain: 10, near: 8.5, aside: 8 }, BODY_BALL = 2.4;
/** Düşenin dolumu ve düşüş sahnesi söner. */
const LIMP: Pose = { t: 0, p: [0, 0, 0], v: [0, 0, 0], r: [0, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0 };
const frustum = new Frustum(), sight = new Matrix4(), ball = new Sphere(new Vector3(), BODY_BALL);

/** Kovalamayan büyünün baktığı yer: ayaktaki en yakın karşı oyuncu. */
class Focus implements Combatant {
  readonly id = 'nisan'; readonly team = 'enemy'; readonly radius: number; readonly height: number; readonly position = new Vector3(); readonly hp = 1; readonly maxHp = 1; alive = false;
  constructor({ radius, height }: Puppet) { this.radius = radius; this.height = height; }
  hit(): void {}
  seek(from: Vector3, among: readonly Combatant[]): void {
    let least = Infinity; this.alive = false;
    for (const c of among) { if (!c.alive) continue; const far = from.distanceToSquared(c.position); if (far < least) { least = far; this.alive = true; this.position.copy(c.position); } }
  }
}

export class Figure {
  readonly puppet: Puppet;
  /** Bu bedene değen kendi atışlarımın hesabı. */ readonly ledger = new Ledger();
  /** Oturduğu koltuk; boştaysa -1. */ seat = -1;
  mate = false;
  dressing?: Promise<void>;
  private readonly focus: Focus;
  private hand: FoeSpells | null = null;
  /** Çemberi birini kovalayan büyüler, av başına. */ private readonly hunts = new Map<Combatant, FoeSpells>();
  private leave: (() => void) | null = null;
  private outfit = '';
  private plain = false;

  constructor(private readonly ctx: GameContext, private readonly world: GameContext, index: number) { this.puppet = new Puppet(ctx, `oyuncu-${index}`); this.focus = new Focus(this.puppet); }

  /** Koltuğa oturur; taraf değişince savaş alanına yeniden yazılır. */
  sit(seat: number, mate: boolean): void {
    if (seat === this.seat && mate === this.mate && (this.leave !== null) === (seat >= 0)) return;
    const { puppet, ctx, world } = this; this.leave?.(); this.leave = null; this.hush(); this.ledger.clear(); this.seat = seat; this.mate = mate; if (seat < 0) { puppet.show(false); return; }
    (puppet as { team: Combatant['team'] }).team = mate ? 'player' : 'enemy'; puppet.view.dyed = DYE[sideOf(seat)]; this.leave = ctx.combat.register(puppet);
    this.hand = new FoeSpells(world, puppet, this.focus, undefined, mate ? PLAIN : undefined);
  }
  /** Gövde ilk istendiğinde kurulur. */
  tailor(make: Tailor, outfit: Gear['outfit']): void { const { puppet } = this; if (puppet.body || this.dressing) return; this.dressing = make(puppet, outfit).then((b) => puppet.wear(b)).finally(() => { this.dressing = undefined; }); }
  dress(gear: Gear, weapon: Weapon): void { if (this.outfit !== gear.outfit) { this.outfit = gear.outfit; this.puppet.dress(gear, WEAPONS, weapon); } this.hold(weapon); }
  hold(weapon: Weapon): void { this.puppet.hold(weapon); if (this.hand) this.hand.weapon = weapon; }

  /** `prey` çemberin avı, `trail` avın yolu. Vuruşun bu ekranda kaç sn geriden geleceğini döner. */
  cast(c: Cast, age: number, prey: Combatant | null, trail?: Track): number {
    if (!prey) return this.hand?.begin(c, age) ?? 0;
    let spells = this.hunts.get(prey); if (!spells) this.hunts.set(prey, spells = new FoeSpells(this.world, this.puppet, prey, trail, this.mate ? PLAIN : undefined));
    return spells.begin(c, age);
  }
  drop(n: number): void { this.hand?.drop(n); for (const s of this.hunts.values()) s.drop(n); }
  update(dt: number, pose: Pose | null, against: readonly Combatant[]): void { this.focus.seek(this.puppet.position, against); this.hand?.update(dt, this.puppet.alive && pose ? pose : LIMP); for (const s of this.hunts.values()) s.update(dt, null); }
  /** Yarım kalan büyüleri söner; avlar değişmiş olabilir. */
  hush(): void { this.hand?.clear(); for (const s of this.hunts.values()) s.clear(); this.hunts.clear(); }

  /** `turn`: seyrek kıpırdayanın sırası. Kadraj `aim` ile kurulmuştur. */
  draw(dt: number, time: number, turn: boolean): void {
    const { puppet, ctx: { camera, quality } } = this, { body, position } = puppet; if (!body || this.seat < 0) return; const gap = camera.position.distanceTo(position), plain = gap > (this.plain ? FAR.near : FAR.plain);
    if (plain !== this.plain) { this.plain = plain; body.setQuality?.(plain ? 'low' : quality); body.far?.(plain); }
    ball.center.copy(position).y += 1; puppet.hide(gap > FAR.aside && !frustum.intersectsSphere(ball)); puppet.draw(dt, time, plain && !turn);
  }
  dispose(): void { this.hush(); this.leave?.(); this.leave = null; this.puppet.struck = null; this.puppet.dispose(); }
}
/** Bu karenin kadrajı. */
export const aim = ({ camera }: GameContext): void => { frustum.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); };
