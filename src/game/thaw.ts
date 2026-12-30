/** Sanna'nın halatlarını tutan üç buz: ateş eritir, ağır vuruş kırar, hafif vuruş yontar. İçinden Buz Balığı çıkar; sonuncusundan önce, on iki yıldır yanan fener gemiye döner. */
import { Vector3 } from 'three';
import { HEAVY_BLOW } from '../combat/balance';
import type { Combatant, Damage, GameContext, Localized, Solid } from '../contracts';
import { isPast } from '../story/machine';
import { t } from '../story/types';
import { BLOCK, Icebound } from './icebound';
import type { Journey } from './journey';
import { anchorsOf, flatDistance, standOn, type Place, type Places } from './places';

export const ICE_FISH = 'ice-fish';
const REGION = 'froststrait', QUEST = 'frost', STEP = 2;
/** Buzun canı ve vuruşun türüne göre hasarın katı. */
const ICE = { hp: 100, fire: 4, heavy: 1.7, light: 0.6 };
/** Oyuncuyu durduran gövde, görünenden dardır: vuruş ona değil buza değer, m. */
const CORE = { radius: 1.35, top: 2.9 };
/** Çözülme, balığın çıkışı ve fenerin yolculuğu, sn; fener önce bu kadar yükselir, m. */
const MELT = 0.8, HATCH = 1.2, MOMENT = 5.2, RISE = { seconds: 1.4, high: 2.6 };
/** Halatların bağlandığı küpeşte: güvertenin ortasından buza doğru, m. */
const RAIL = { out: 6.2, up: 1.05 };
const EMBER_EVERY = 0.12;
const LAMP_WORD = t('Buzun içinde on iki yıldır yanan bir fener varmış. Şimdi gemiye dönüyor.', 'A lantern had burned inside the ice for twelve years. Now it returns to the ship.');

const smooth = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

/** Buzun vurulabilen hâli. */
class Shell implements Combatant {
  readonly team = 'enemy'; readonly weak = 'fire'; readonly radius = BLOCK.wide; readonly height = BLOCK.tall; readonly maxHp = ICE.hp;
  readonly id: string; readonly solid: Solid;
  hp = ICE.hp; hurt = 0; /** Açılalı geçen süre, sn. */ since = 0;
  stop: (() => void) | null = null;
  constructor(readonly place: Place, readonly position: Vector3, index: number, private readonly ctx: GameContext, private readonly opened: (s: Shell) => void) {
    this.id = `buz#${index}`;
    this.solid = { x: position.x, z: position.z, bottom: position.y - 1, top: position.y + CORE.top, radius: CORE.radius };
  }
  get alive(): boolean { return this.hp > 0; }
  hit(d: Damage): void {
    if (!this.alive || d.source === 'enemy') return;
    this.hp = Math.max(0, this.hp - d.amount * (d.element === 'fire' ? ICE.fire : d.stagger >= HEAVY_BLOW ? ICE.heavy : ICE.light));
    this.hurt = 1;
    this.ctx.audio.play('ice_step_crack', { at: this.position, rate: 0.75 + 0.35 * (this.hp / this.maxHp) });
    this.ctx.events.emit('combat:hit', { target: this, damage: d });
    if (!this.alive) this.opened(this);
  }
}

export class Thaw {
  /** Fener yoldayken ekranda duran yazı. */ word: Localized | null = null;
  private shells: Shell[] = [];
  private view: Icebound | null = null;
  /** Çıkmayı bekleyen balıklar. */ private readonly due: { place: Place; at: number }[] = [];
  private phase: '' | 'before' | 'on' | 'past' = '';
  private clock = 0; private ember = 0;
  /** Fenerin yola çıktığı an; `home` ise küpeştede asılıdır. */ private lamp: 'ice' | 'home' | number = 'ice';
  private readonly from = new Vector3(); private readonly at = new Vector3();
  private rails: Vector3[] = []; private readonly hook = new Vector3();

  constructor(private readonly ctx: GameContext, private readonly places: Places, private readonly journey: Journey) {}
  /** Denizin buzu ve gemi dünyaya oyundan sonra girer; bu yüzden ilk karede kurulur. */
  private build(): Icebound {
    const { ctx, places } = this, deck = standOn(ctx, places.anchor(REGION, 'deck')!, new Vector3());
    this.shells = anchorsOf(places, REGION, ICE_FISH).map(({ place }, i) => new Shell(place, standOn(ctx, place, new Vector3()), i, ctx, (s) => this.open(s)));
    this.rails = this.shells.map(({ position: p }) => { const far = flatDistance(p, deck); return new Vector3(deck.x + (p.x - deck.x) / far * RAIL.out, deck.y + RAIL.up, deck.z + (p.z - deck.z) / far * RAIL.out); });
    this.hook.copy(this.rails[1]!).y += 0.9;
    return new Icebound(ctx, this.shells.map((s) => s.position), this.rails);
  }
  /** Açılmış buz sayısı. */ get opened(): number { return this.shells.reduce((n, s) => n + +!s.alive, 0); }
  /** Buzların hepsi açıldı, balıkları da çıktı. */ get spent(): boolean { return this.phase !== '' && this.opened === this.shells.length && !this.due.length; }
  /** Vurulabilen en yakın buz. */
  nearest(p: { x: number; z: number }): Combatant | null {
    if (this.phase !== 'on') return null;
    let best: Shell | null = null;
    for (const s of this.shells) if (s.alive && (!best || flatDistance(s.position, p) < flatDistance(best.position, p))) best = s;
    return best;
  }
  /** Hedefin gösterdiği yer: balığın çıkacağı ya da vurulacak buz. */
  target(p: { x: number; z: number }): Place | null { return this.due[0]?.place ?? this.nearest(p)?.position ?? null; }
  /** Vurulmayı bekleyen buzlar. */
  *closed(): Generator<Combatant> { if (this.phase === 'on') for (const s of this.shells) if (s.alive) yield s; }
  /** Zamanı gelen balıkların çıkacağı yerler. */
  hatch(): Place[] {
    const ready = this.due.filter((d) => d.at <= this.clock).map((d) => d.place);
    if (ready.length) this.due.splice(0, this.due.length, ...this.due.filter((d) => d.at > this.clock));
    return ready;
  }

  update(dt: number): void {
    this.clock += dt;
    const view = (this.view ??= this.build()), need = this.journey.waiting('defeat', ICE_FISH), phase = need ? 'on' : isPast(this.journey.state, QUEST, STEP) ? 'past' : 'before';
    if (phase !== this.phase) this.enter(phase, need?.have ?? 0);
    const last = this.shells.length - this.opened === 1;
    this.shells.forEach((s, i) => {
      s.hurt = Math.max(0, s.hurt - dt * 4); if (!s.alive) s.since += dt;
      const gone = s.alive ? 0 : Math.min(1, s.since / MELT);
      view.set(i, 1 - s.hp / s.maxHp, s.alive && last && this.lamp === 'ice' ? 1 : 0, s.hurt, 1 - gone * gone);
      view.loosen(i, s.alive ? 0 : smooth(s.since / 1.1));
    });
    view.update(dt, this.carry());
  }
  reset(): void {
    for (const s of this.shells) { this.release(s); s.hp = s.maxHp; s.hurt = s.since = 0; }
    this.due.length = 0; this.phase = ''; this.lamp = 'ice'; this.word = null;
  }
  dispose(): void { this.reset(); this.view?.dispose(); }

  /** Kayıttan dönüşte kovulmuş balık kadar buz açıktır. */
  private enter(phase: 'before' | 'on' | 'past', have: number): void {
    const fresh = this.phase === '';
    this.phase = phase;
    this.shells.forEach((s, i) => {
      if (fresh && (phase === 'past' || i < have)) { s.hp = 0; s.since = Infinity; }
      if (phase === 'past' && s.alive) { s.hp = 0; this.open(s); }
      if (phase === 'on' && s.alive) { this.ctx.solids.add(s.solid); const off = this.ctx.combat.register(s); s.stop = () => { off(); this.ctx.solids.remove(s.solid); }; }
    });
    if (phase !== 'past') return;
    this.due.length = 0;
    if (fresh) this.lamp = 'home';
  }
  private release(s: Shell): void { s.stop?.(); s.stop = null; }
  private open(s: Shell): void {
    const { ctx, clock } = this, last = this.opened === this.shells.length;
    this.release(s);
    this.view!.burst(s.position, 14);
    ctx.audio.play('react_fire_frost', { at: s.position }); ctx.audio.play('step_wood', { at: this.rails[0]!, rate: 0.45, gain: 1.6, delay: 0.4 });
    ctx.cameraFx.shake(0.25, 0.4);
    ctx.atmosphere.impulse(s.position.x, s.position.z, 9, 1.2, 0.8);
    this.due.push({ place: s.place, at: clock + (last ? MOMENT : HATCH) });
    if (!last || this.lamp !== 'ice') return;
    this.lamp = clock; this.word = LAMP_WORD; this.from.copy(s.position).setY(s.position.y + 1);
    ctx.audio.play('ui_collect', { at: s.position, rate: 0.8, delay: 0.5 });
  }
  /** Fener önce yükselir, sonra halat boyunca süzülüp küpeşteye asılır. */
  private carry(): Vector3 | null {
    const { lamp, at, from, hook, clock } = this;
    if (lamp === 'ice') return null;
    if (lamp === 'home') return at.copy(hook);
    const age = clock - lamp, up = smooth(age / RISE.seconds), k = smooth((age - RISE.seconds) / (MOMENT - RISE.seconds));
    at.lerpVectors(from, hook, k); at.y += RISE.high * up * (1 - k) + 2.2 * Math.sin(k * Math.PI);
    if (clock > this.ember) { this.ember = clock + EMBER_EVERY; this.view!.burst(at, 1, true); }
    if (k === 1) { this.lamp = 'home'; this.word = null; this.ctx.audio.play('ui_quest', { at: hook, gain: 0.8 }); }
    return at;
  }
}
