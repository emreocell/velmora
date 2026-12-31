/** Düellonun robotu: kahramanı insan gibi yalnız tuşlarla sürer. Sınamada iki yanı, tek kişilik denemede rakibi oynar. */
import type { Rng, Weapon } from '../contracts';
import type { Action } from '../core/actions';
import { ELEMENTS } from '../game/spellbook';
import { clamp, wrap } from '../player/maths';
import { Guide } from './arena/guide';
import { Wings } from './arena/wings';
import { ROWS, isTop } from './balance';
import type { Table } from './open';
import type { Cast, Triple } from './protocol';

/** Silahın rahat aralığı, m; saldırı tuşunun ritmi ve basılı kalışı, sn. Yay tam gerilince bırakılır. */
const APART: Record<Weapon, number> = { sword: 2, staff: 9.5, bow: 12 }, BEAT = { sword: 0.3, staff: 0.75 }, PRESS = 0.24;
/** Silah değiştirme: uzakta ve yakında sayılan aralık (m), baş silahı kılıç olanın kılıca geçtiği aralık (m), bir silahta en az kalış, yeni niyet arası (sn), donanımın ilk silahına dönüş payı ve değişim tuşunun ritmi (sn). */
const TRADE = { near: 4, far: 7.5, keen: 6, stay: 2.6, least: 5, most: 10, own: 0.5, tap: 0.45, press: 0.1 };
/** Kılıçla araya atılma aralığı (m) ve en sık (sn); vuruşun ulaştığı yer, m. */
const LUNGE = { from: 4, to: 13, least: 0.5, most: 1.1 }, BLADE = 3;
/** Yay hareketin önüne nişan alır: okun hızı (m/s) ve dokunuşla atılan büyüde nişana dönme süresi (sn). */
const ARROW = 130, SETTLE = 0.24;
const TURN = 9, EYES = 1.3, LOOSE = 1.5;
/** Büyü araları, basılı tutma ve ikisinin payı. */
const SPELL = { least: 0.7, most: 2, tap: 0.1, first: 0.85, second: 1.65, oneIn: 0.35, topIn: 0.3 };
const SIDE = { least: 0.9, most: 2.6 }, HOP = { least: 2.5, most: 6 }, FLY = { least: 11, most: 19, seconds: 2.4, oneIn: 0.55 };
/** Gelen büyüden bu kadar önce atılır; `reflex` bunun payıdır. */
const EARLY = 0.14;
/** Geç inen büyüyü gören daha çok kaçar: inişe kalan her saniyenin payı ve en çoğu. */
const WARNED = 0.35, SURE = 0.9;
/** Kenara bu kadar yaklaşan ortaya döner, m. */
const RIM = 4;
/** Yana kayarken önüne bakılan yol, m; siper arkasında dolu büyünün en çok bekletilişi, sn. */
const ASIDE = 1.4, PATIENCE = 2.8;
const KEYS: readonly Action[] = ['forward', 'back', 'left', 'right', 'jump', 'dash', 'descend', 'attack', ...ELEMENTS, 'seal', 'swap'];

export interface Temper { /** Gelen büyüyü görüp kaçma payı, 0..1. */ reflex: number; /** Büyüler arası bekleme katı. */ ease: number; /** Yayla hedefin önüne nişan alma payı, 0..1. */ lead: number }
export const SHARP: Temper = { reflex: 0.55, ease: 1, lead: 0.8 }, GENTLE: Temper = { reflex: 0.2, ease: 2.2, lead: 0.4 };

export class Bot {
  private readonly held = new Set<Action>();
  private time = 0;
  private side = 1;
  private sideAt = 0;
  private hopAt = 2;
  private flyAt: number;
  private aloft = 0;
  private spellAt = 0.6;
  private slot = 0;
  private hold = 0;
  private holding = 0;
  private dodgeAt = Infinity;
  /** Elinde olmasını istediği silah, onu ne zaman istediği ve yeni niyetin anı. */ private wish: Weapon | null = null;
  private kit?: readonly Weapon[];
  private ranged: Weapon[] = [];
  private wishedAt = -Infinity;
  private planAt = 0;
  private lungeAt = 0;
  private guide: Guide | null = null;
  private readonly wings: Wings;
  /** Rakip açıkta. */ private clear = true;
  private readonly here: Triple = [0, 0, 0];
  private readonly there: Triple = [0, 0, 0];

  constructor(private readonly table: Table, private readonly rng: Rng, private readonly temper: Temper = SHARP) { this.flyAt = rng.range(4, FLY.least); this.wings = new Wings(table, rng.fork('kanat')); }

  /** Rakibin gönderdiği büyü; ancak ekranda görünen sezilir. */
  sees(c: Cast): void { const row = ROWS[c.id]; if (row?.element && this.rng.next() < Math.min(SURE, this.temper.reflex * (1 + WARNED * row.impactAt))) this.dodgeAt = this.time + Math.max(0, row.impactAt - (this.table.bout.client.server - c.t) - EARLY); }

  /** Her kareden önce bir kez. */
  step(dt: number): void {
    const { bout, game } = this.table; this.time += dt; this.held.clear();
    if (bout.fighting && bout.player.alive && bout.foe.alive) this.fight(dt); else { this.holding = 0; this.dodgeAt = Infinity; this.wish = null; this.planAt = 0; this.wishedAt = -Infinity; if (bout.client.rival) this.face(0, dt); }
    for (const key of KEYS) game.input.set('script', key, this.held.has(key));
  }

  private fight(dt: number): void {
    const { player, foe, vitals, fight } = this.table.bout, { position: p, motion } = player, d = Math.hypot(p.x - foe.position.x, p.z - foe.position.z), { weapon } = vitals, { weapon: own } = this.table.bout.client.gear, riding = motion.mode === 'ride';
    if (!this.wings.busy) this.face(Math.atan2(foe.position.y - p.y, Math.max(2, d)) * (riding ? 0.4 : 0.8), dt);
    if (this.time > this.sideAt) { this.side = this.rng.next() < 0.5 ? -1 : 1; this.sideAt = this.time + this.rng.range(SIDE.least, SIDE.most); }
    if (Math.hypot(p.x, p.z) > this.table.bout.plan.field.radius - RIM) { const { yaw } = player.rig, right = Math.cos(yaw) * p.x - Math.sin(yaw) * p.z; this.side = right > 0 ? -1 : 1; }
    const round = this.scout(); if (this.wings.step(dt, this.clear, this.holding === 0, this.held)) { this.holding = this.aloft = 0; return; } if (round === null) this.held.add(this.side > 0 ? 'right' : 'left');
    if (this.trade(d, weapon)) return;
    const want = own === 'sword' && this.table.bout.arms.length > 1 ? Math.min(APART[weapon], TRADE.far) : APART[weapon]; if (round !== null && (!this.clear || d > want)) this.head(round); else if (d > (weapon === 'sword' ? want : want + LOOSE)) this.held.add('forward'); else if (weapon !== 'sword' && d < want - LOOSE * 2) this.held.add('back');
    if (weapon === 'sword' && this.time > this.lungeAt && d > LUNGE.from && d < LUNGE.to && !riding && round === null) { this.lungeAt = this.time + this.rng.range(LUNGE.least, LUNGE.most) * this.temper.ease; this.held.add('dash'); }
    if (this.time >= this.dodgeAt) { this.held.add('dash'); if (this.time > this.dodgeAt + SPELL.tap) this.dodgeAt = Infinity; }
    if (riding || this.aloft > 0) this.soar(dt, riding); else if (this.time > this.flyAt && motion.canFly && this.holding === 0) { this.flyAt = this.time + this.rng.range(FLY.least, FLY.most); if (this.rng.next() < FLY.oneIn) this.aloft = FLY.seconds; }
    else if (this.time > this.hopAt) { this.hopAt = this.time + this.rng.range(HOP.least, HOP.most); this.held.add('jump'); }
    if (!this.cast(dt, d, riding) && this.clear && d < (weapon === 'sword' ? BLADE : want + LOOSE * 3) && (weapon === 'bow' ? fight.combat.draw < 1 : this.time % BEAT[weapon] < PRESS)) this.held.add('attack');
    this.wings.careful(this.held, this.guide);
  }
  /** Sipere bakar: rakip görünüyor mu, yürüyecek yol açık mı. Dolaşılacak yön; yol açıksa null. */
  private scout(): number | null {
    const { player: { position: p, rig: { yaw } }, foe: { position: q }, plan: { field } } = this.table.bout; if (field.solids.length === 0) { this.clear = true; return null; }
    if (this.guide?.field !== field) this.guide = new Guide(field); const { guide, here, there } = this; here[0] = p.x; here[1] = p.y; here[2] = p.z; there[0] = q.x; there[1] = q.y; there[2] = q.z;
    this.clear = guide.sees(here, there); const round = guide.toward(here, there, this.time);
    if (round === null && !guide.free(here, Math.atan2(-Math.sin(yaw) * this.side, Math.cos(yaw) * this.side), ASIDE)) { this.side = -this.side; this.sideAt = this.time + SIDE.least; } return round;
  }
  /** Yüzü rakipteyken verilen yöne yürür. */
  private head(way: number): void {
    const { yaw } = this.table.bout.player.rig, x = Math.cos(way), z = Math.sin(way), ahead = -Math.sin(yaw) * x - Math.cos(yaw) * z, right = Math.cos(yaw) * x - Math.sin(yaw) * z;
    if (ahead > 0.38) this.held.add('forward'); else if (ahead < -0.38) this.held.add('back'); if (right > 0.38) this.held.add('right'); else if (right < -0.38) this.held.add('left');
  }
  /** Aralığa uyan silahı ister: dipte kılıç, uzakta asa ya da yay; arada niyetini yeniler. Değiştirirken vurmaz. */
  private trade(d: number, held: Weapon): boolean {
    const kit = this.table.bout.arms; if (kit.length < 2 || this.holding > 0) return false;
    if (kit !== this.kit) { this.kit = kit; this.ranged = kit.filter(w => w !== 'sword'); }
    const { time, rng, ranged } = this, { weapon: own } = this.table.bout.client.gear, settled = time - this.wishedAt > TRADE.stay;
    if (this.wish === null) this.ask(held === 'sword' && d > TRADE.far && ranged.length ? this.far(own) : held);
    else if (settled && d < (own === 'sword' ? TRADE.keen : TRADE.near) && this.wish !== 'sword' && kit.includes('sword')) this.ask('sword');
    else if (settled && d > TRADE.far && this.wish === 'sword' && ranged.length) this.ask(this.far(own));
    else if (time > this.planAt) this.ask(rng.next() < TRADE.own && (own !== 'sword' || d < TRADE.far) ? own : d < TRADE.far && kit.includes('sword') ? 'sword' : this.far(own));
    if (this.wish === held || (time - this.wishedAt) % TRADE.tap > TRADE.press) return this.wish !== held; this.held.add('swap'); return true;
  }
  private far(own: Weapon): Weapon {
    const { ranged, rng } = this;
    return ranged.includes(own) && rng.next() < TRADE.own ? own : ranged[Math.floor(rng.next() * ranged.length)]!;
  }
  private ask(w: Weapon): void {
    if (w !== this.wish) this.wishedAt = this.time;
    this.wish = w; this.planAt = this.time + this.rng.range(TRADE.least, TRADE.most);
  }
  /** Havaya çıkar, tepeden rakibe dönüp dalar. */
  private soar(dt: number, riding: boolean): void {
    this.aloft -= dt; if (riding && this.aloft <= FLY.seconds * 0.35 && !this.wings.over(this.table.bout.foe.position)) { this.wings.land(); return; } if (this.aloft > FLY.seconds * 0.35) { if (!riding && Math.sin(this.time * 25) > 0) this.held.add('jump'); if (riding) this.held.add('jump'); return; }
    if (riding) { this.held.add('descend'); this.held.add('attack'); }
  }
  /** Dolu mührü açar, yoksa rakibe yetişen hazır büyülerden birini basar ya da doldurur. */
  private cast(dt: number, d: number, riding: boolean): boolean {
    const { vitals, topLeft, fight } = this.table.bout, { input } = this.table.game;
    if (this.holding > 0) { this.holding += dt; if (this.holding < this.hold || (!this.clear && this.hold > SPELL.tap && this.holding < PATIENCE)) this.held.add(ELEMENTS[this.slot]!); else { this.holding = 0; this.spellAt = this.time + this.rng.range(SPELL.least, SPELL.most) * this.temper.ease; } return true; }
    if (!this.clear) return false; if (vitals.grand >= 1 && !riding) { this.held.add('seal'); return true; }
    if (this.time < this.spellAt || (fight.combat.draw > 0 && fight.combat.draw < 1)) return false;
    const open = ELEMENTS.flatMap((e, i) => (vitals.cooldowns[i] === 0 && vitals.mana > ROWS[`${vitals.weapon}-${e}`]!.mana && d < ROWS[`${vitals.weapon}-${e}`]!.range ? [i] : [])); if (!open.length || input.down('attack')) return open.length > 0;
    this.slot = open[Math.floor(this.rng.next() * open.length)]!; const top = topLeft[ELEMENTS[this.slot]!] === 0 && isTop(`${vitals.weapon}-${ELEMENTS[this.slot]}-2`) && this.rng.next() < SPELL.topIn;
    this.hold = riding ? SPELL.tap : top ? SPELL.second : this.rng.next() < SPELL.oneIn ? SPELL.first : vitals.weapon === 'bow' ? SETTLE : SPELL.tap; this.holding = dt; this.held.add(ELEMENTS[this.slot]!); return true;
  }
  private face(pitch: number, dt: number): void {
    const { player: { rig, position: p }, foe: { position: at, view: { velocity: v } }, vitals } = this.table.bout, bow = vitals.weapon === 'bow';
    const wait = bow ? this.temper.lead * (Math.hypot(p.x - at.x, p.z - at.z) / ARROW + (this.holding > 0 ? ROWS[`bow-${ELEMENTS[this.slot]}`]!.impactAt : 0)) : 0;
    const yaw = Math.atan2(p.x - at.x - v.x * wait, p.z - at.z - v.z * wait), k = Math.min(1, TURN * dt);
    this.table.game.input.turn(-wrap(yaw - rig.yaw) * k, (rig.pitch - clamp(pitch - 0.02 * EYES, -0.7, 0.8)) * k);
  }
}
