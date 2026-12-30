import type { Vector3 } from 'three';
import type { Combatant } from '../contracts';
import type { Action, ActionState } from '../core/actions';
import { BELL } from '../creatures/sentinel/moves';
import { clamp, wrap } from '../player/maths';
import { FLY } from '../player/tuning';
import type { Localized } from '../contracts';
import { UNCHOSEN } from '../story/choices';
import type { Choices, LineId } from '../story/types';
import type { Foe, GameFlow } from '.';
import { targetOf, type Need } from './journey';
import { Lamp } from './lamp';
import { flatDistance } from './places';
import { ICE_FISH } from './thaw';
import type { Spot as Thing } from './things';
import { Draw } from './scenes';
import { ELEMENTS } from './spellbook';

type Spot = { x: number; z: number; y?: number };
const TALK_READ = 0.35, MURMUR_READ = 1.6;
const FLY_FROM = 45, BOOST_FROM = 90, SLOW_AT = 24, CLEARANCE = 15, LOOK_AHEAD = 130;
/** Kalkış için beklenen soluk; bundan azken hız tuşuna basılmaz. */
const RESTED = 0.95, SPARE = 0.5;
/** Uçarken bu hızın altı takılmışlık sayılır; bu kadar yana döner. */
const SNAGGED = 6, VEER = 1.1;
/** Yerden bu kadar yüksekteki yer güvertedir: bu kadar üstüne uçulur, bu kadar yakınından inilir. */
const DECK = 3, ABOVE_DECK = 7, OVER_DECK = 5, SOFT = 14;
const TAP_GAP = 0.22, SWAP_EVERY = 8, DODGE_EVERY = 2.4, STUCK = 0.8;
/** Yaya bu kadar saniye duvara dayanırsa geri dönüp öbür yandan dolanır. */
const DETOUR = { after: 4, seconds: 2.4, turn: 2.2 };
const RANGE = { sword: 1.9, staff: 13, bow: 17 };
const AFRAID = 9;
/** İşareti gören oyuncu: vuruşa bu kadar kala kaçar, iki kaçış arası sn, dört işaretten kaçını okur. */
const READS = { at: 0.2, rest: 1.1, most: 3, of: 4 };
/** Kılıç ve yayda kaçış inmemiş büyüyü bozar, büyüden sonra bu kadar beklenir, sn; asa beklemez. */
const CASTING = { sword: 3.8, staff: 0, bow: 3.8 };
/** Saldırı tuşunun ritmi, sn, ve basılı kaldığı pay. */
const BEAT = { sword: 0.3, staff: 0.3, bow: 0.95 }, PRESS = 0.8;
/** Düşman yerden bu kadar yüksekteyse uçarak dövüşülür. */
const ALOFT = 12, PASS = { near: 9, far: 30 };
/** Bundan geniş gövdenin yanına kadar sokulunur. Kapalı koruyucunun çevresinde uçuş: adım (radyan), aralık ve yükseklik, m. */
const SLIM = 2, CIRCLE = { step: 0.6, apart: 6, up: 9 };

/** Yerdeki düşmanın bu kadar üstünde duran çatıdadır; alanın üstü merkeze bu kadar yakındır, m. */
const PERCHED = 5, OVER_ARENA = 5;

/** Oyunu yalnız tuşlarla oynayan betikli oyuncu. Işınlanmaz, hikâyeye el sürmez: ne yapacağını hedeften okur. */
export class Robot {
  /** Görevde olmayan rakip: yeniden doğmuş koruyucu. */ rival: Foe | null = null;
  /** Biten her adım, sırayla. */ readonly log: string[] = [];
  /** Sonuna kadar dinlediği sözler. */ readonly heard: Localized[] = [];
  private readonly held = new Set<Action>();
  private clock = 0;
  private talkAge = 0;
  private tapAt = 0;
  private swapAt = SWAP_EVERY;
  private dodgeAt = 0;
  private readAt = 0;
  private reads = 0;
  private drawn = 0;
  private leaving = false;
  private version = -1;
  private stuck = 0;
  private pinned = 0;
  private detour = 0;
  private away = DETOUR.turn;
  private readonly last = { x: 0, z: 0 };

  constructor(private readonly flow: GameFlow, private readonly input: ActionState, private readonly order: readonly LineId[], /** Seçimlerde ne diyeceği. */ private readonly picks: Required<Choices> = UNCHOSEN) {}
  get finished(): boolean { return this.flow.view.finale !== null && !this.flow.journey.blocking; }

  /** Her kareden önce bir kez. */
  step(dt: number): void {
    const { flow } = this;
    this.clock += dt;
    this.held.clear();
    this.note();
    this.read(dt);
    if (flow.scene) this.perform(dt);
    else if (!flow.journey.blocking && !flow.fallen) this.pursue(dt);
    for (const a of SCRIPTED) this.input.set('script', a, this.held.has(a));
  }

  private note(): void {
    const { journey } = this.flow;
    if (journey.version === this.version) return;
    this.version = journey.version;
    const at = journey.needs.map((n) => `${n.quest.id}.${n.step}`).join(' ') || 'son';
    if (this.log[this.log.length - 1] !== at) this.log.push(at);
  }
  private read(dt: number): void {
    const { talk } = this.flow.view;
    this.talkAge = talk ? this.talkAge + dt : 0;
    if (talk && this.talkAge > (talk.murmur ? MURMUR_READ : TALK_READ * talk.lines.length)) { this.talkAge = 0; this.heard.push(...talk.lines.map((l) => l.text)); this.flow.talkDone(talk, talk.choice && this.picks[talk.choice.id]); }
  }
  private perform(dt: number): void {
    const { scene } = this.flow;
    if (scene?.kind === 'match') { const s = this.flow.sealDirection; this.face(Math.atan2(-s.x, -s.z), Math.asin(s.y), dt); return; }
    if (scene instanceof Lamp) { const w = scene.toWhale(); this.face(Math.atan2(-w.x, -w.z), Math.asin(w.y), dt); return; }
    if (!(scene instanceof Draw)) { this.drawn = 0; return; }
    // Eli titreyen biri: çizgi kendine benzesin.
    if (scene.ready) this.drawn += dt * 0.42;
    const k = clamp(this.drawn, 0, 1.02), p = scene.guide(k), sway = 1 + 0.05 * Math.sin(k * 19) * Math.sin(k * Math.PI), q = scene.toScreen({ x: p.x * sway, y: p.y * sway });
    this.flow.movePen(q.x, q.y, this.drawn > 0);
  }

  private pursue(dt: number): void {
    if (this.rival?.alive) { if (this.rival.weakPoints?.length === 0) this.open(this.rival, dt); else this.fight(this.rival, dt); return; }
    const { flow } = this, need = this.choose(), { position, motion } = flow.player;
    const threat = flow.encounters.foes.filter((f) => f.alive).sort((a, b) => a.position.distanceTo(position) - b.position.distanceTo(position))[0];
    if (!need) return;
    const wanted = need.when.on === 'defeat' ? need.when.target : need.when.on === 'flag' && need.when.flag === 'sentinel.wrists' ? 'stone-sentinel' : null, foe: (Combatant & Partial<Foe>) | null = wanted ? flow.encounters.nearest(wanted) ?? (wanted === ICE_FISH ? flow.thaw.nearest(position) : null) : null;
    if (foe && flatDistance(foe.position, position) < FLY_FROM) {
      if (foe.weakPoints?.length === 0) this.open(foe as Foe, dt); else this.fight(foe, dt);
      return;
    }
    if (threat && motion.mode !== 'ride' && threat.position.distanceTo(position) < AFRAID && flow.journey.has('unlock.spells')) { this.fight(threat, dt); return; }
    if (need.when.on === 'flag' && need.when.flag === 'windteeth.chimed' && flatDistance(flow.bells.top, position) < FLY_FROM) { this.ring(flow.bells.next, 1.4, dt); return; }
    const at = flow.whereIs(need);
    if (!at) return;
    if (need.when.on === 'region' || wanted) { this.travel(at, 4, dt); return; }
    const target = targetOf(need.when), id = target === 'drawing.matched' ? 'drawing' : target, { focus } = flow.things;
    if (focus?.id === id && flatDistance(position, at) < 2.6 && motion.mode !== 'ride') { this.tap('interact'); return; }
    this.travel(at, 1.4, dt);
  }
  /** Çizgilerin sırasını oyuncu seçer; geri kalanı hikâye söyler. */
  private choose(): Need | undefined {
    const { needs } = this.flow.journey;
    const line = this.order.map((id) => needs.find((n) => n.quest.id === id)).find((n) => n);
    return needs.find((n) => !(this.order as string[]).includes(n.quest.id)) ?? line;
  }

  // ── Yol ─────────────────────────────────────────────────────────────────────────────────────────────────

  private travel(at: Spot, stop: number, dt: number): void {
    const { player } = this.flow, { position: p, motion } = player, d = flatDistance(p, at), yaw = Math.atan2(p.x - at.x, p.z - at.z), y = at.y ?? -Infinity, deck = y - this.ground(at.x, at.z) > DECK;
    if (motion.mode === 'ride') { this.soar(at, d, yaw, deck, dt); return; }
    if (motion.canFly && this.rested && (d > FLY_FROM || (deck && y - p.y > DECK))) { this.face(yaw, 0.1, dt); this.tap('jump'); return; }
    if (this.detour > 0) { this.detour -= dt; this.face(yaw + this.away, FLY.lookNeutral, dt); this.held.add('forward'); if (this.detour < DETOUR.seconds / 2) this.tap('jump'); return; }
    this.face(yaw, FLY.lookNeutral, dt);
    if (d > stop) this.held.add('forward');
    this.unstick(d > stop, dt);
    this.pinned = Math.max(0, this.pinned + (this.stuck > STUCK / 2 ? dt : -dt / 4));
    if (this.pinned > DETOUR.after) { this.pinned = 0; this.detour = DETOUR.seconds; this.away = -this.away; }
  }
  /** Kalkmadan önce soluklanır; dinlenirken yürümeyi sürdürür. */
  private get rested(): boolean { return this.flow.player.motion.breath > RESTED; }
  /** Duvara dayanan zıplar, yana kayar. */
  private unstick(going: boolean, dt: number): void {
    const { position: p } = this.flow.player;
    this.stuck = Math.hypot(p.x - this.last.x, p.z - this.last.z) < 1.2 * dt && going ? this.stuck + dt : 0;
    this.last.x = p.x; this.last.z = p.z;
    if (this.stuck > STUCK) { this.tap('jump'); this.held.add(Math.sin(this.clock) > 0 ? 'left' : 'right'); }
  }
  private soar(at: Spot, d: number, yaw: number, deck: boolean, dt: number): void {
    const { player } = this.flow, { position: p } = player;
    // Hedefin dibinde sütuna ya da köke dayanan geri çekilip öbür yandan iner.
    if (this.detour > 0) { this.detour -= dt; this.face(yaw + this.away, 0.3, dt); this.held.add('forward'); return; }
    this.pinned = player.motion.vel.length() < 1 ? this.pinned + dt : 0;
    if (this.pinned > DETOUR.after) { this.pinned = 0; this.detour = DETOUR.seconds; this.away = -this.away; }
    // Güverteye üstünden inilir.
    if (deck && d < FLY_FROM && (d > OVER_DECK || p.y < at.y!)) {
      const rise = at.y! + ABOVE_DECK - p.y;
      this.face(yaw, clamp(Math.atan2(rise, Math.max(2, d)), -0.7, 0.7) + FLY.lookNeutral, dt);
      this.held.add('forward');
      if (player.motion.speed > SOFT) { this.held.delete('forward'); this.held.add('back'); }
      if (rise > 1) this.held.add('jump');
      return;
    }
    let peak = -Infinity;
    for (let s = 0; s <= Math.min(d, LOOK_AHEAD); s += 16) peak = Math.max(peak, this.ground(p.x - Math.sin(yaw) * s, p.z - Math.cos(yaw) * s));
    const climb = clamp((peak + CLEARANCE - p.y) / 34, -0.45, 0.75);
    // Ağaca ya da kayaya takılan yükselerek yana kaçar.
    this.stuck = clamp(this.stuck + (player.motion.vel.length() < SNAGGED ? dt : -dt / 2), 0, STUCK * 2);
    if (d > SLOW_AT && this.stuck > STUCK) { this.face(yaw + VEER, 0.6, dt); this.held.add('forward'); this.held.add('jump'); return; }
    if (d > SLOW_AT) {
      this.face(yaw, climb + FLY.lookNeutral, dt);
      this.held.add('forward');
      if (climb > 0.15) this.held.add('jump');
      if (d > BOOST_FROM && player.motion.breath > SPARE) this.held.add('dash');
      return;
    }
    this.face(yaw, FLY.lookNeutral, dt);
    this.held.add('descend');
    if (d < 9 || player.motion.speed > 9) this.held.add('back'); else this.held.add('forward');
  }

  // ── Savaş ───────────────────────────────────────────────────────────────────────────────────────────────

  /** Koruyucu kapalı: turnaya en yakın çanı çalar, ötekinin öbür yanına geçer. */
  private open(foe: Foe, dt: number): void {
    const { player, bells, things } = this.flow, { position: p, motion } = player, { position: at } = foe;
    if (foe.kind === 'cliff-crane') {
      const bell = bells.spots.reduce<Vector3 | null>((a, { position: b }) => (!a || b.distanceTo(p) < a.distanceTo(p) ? b : a), null);
      if (!bell) { this.dodge(); return; }
      if (things.focus?.kind === 'ring' && motion.mode !== 'ride') this.tap('interact'); else this.travel(bell, 1.6, dt);
      return;
    }
    if (motion.mode !== 'ride') { if (this.rested) this.tap('jump'); else this.dodge(); return; }
    // Kök duvarlarının üstünden uçarak öbür odaya.
    const r = foe.radius + CIRCLE.apart, round = Math.atan2(p.x - at.x, p.z - at.z) + CIRCLE.step, rise = at.y + CIRCLE.up - p.y;
    this.face(Math.atan2(p.x - at.x - Math.sin(round) * r, p.z - at.z - Math.cos(round) * r), clamp(rise / 20, -0.4, 0.6) + FLY.lookNeutral, dt);
    this.held.add('forward');
    if (rise > 2) this.held.add('jump');
    // Ağaca dayanan önce alanın ortasına döner.
    this.stuck = clamp(this.stuck + (motion.vel.length() < 2 ? dt : -dt / 2), 0, STUCK * 2);
    if (this.stuck > STUCK) this.face(Math.atan2(p.x - at.x, p.z - at.z), 0.3, dt * 3);
  }
  /** Yerdeki çizgilerden sıradaki çanı okur, yanına gidip çalar. */
  private ring(bell: Thing, stop: number, dt: number): void {
    const { things: { focus }, player } = this.flow;
    if (focus === bell && player.motion.mode !== 'ride') this.tap('interact'); else this.travel(bell.position, stop, dt);
  }
  private dodge(): void { if (Math.sin(this.clock * 0.7) > 0) this.held.add('left'); else this.held.add('right'); }

  private fight(foe: Combatant, dt: number): void {
    const { flow } = this, { player, vitals, view } = flow, { position: p, motion } = player, { position: at } = foe, { y } = at, d = flatDistance(p, at) - Math.max(0, foe.radius - SLIM), high = y - this.ground(at.x, at.z) > 5;
    const yaw = Math.atan2(p.x - at.x, p.z - at.z);
    const aloft = y - this.ground(at.x, at.z) > ALOFT;
    // Uçarken üstünden geçer, açılır, dönüp yeniden atar.
    if (!aloft || motion.mode !== 'ride') this.leaving = false; else if (d < PASS.near) this.leaving = true; else if (d > PASS.far) this.leaving = false;
    if (this.leaving) this.face(yaw + Math.PI, 0, dt); else this.face(yaw, clamp(Math.atan2(((foe as Partial<Foe>).weakPoints?.[0]?.y ?? y + 1) - p.y - 1.3, Math.max(1, flatDistance(p, at))), -0.8, 1), dt);
    // Çatıda kalan, asasıyla alanın ortasına süzülüp iner.
    const perched = !aloft && p.y - y > PERCHED && flatDistance(p, at) > foe.radius + OVER_ARENA;
    if ((aloft || perched) && motion.mode !== 'ride') { if (this.rested) this.tap('jump'); else this.dodge(); return; }
    if (motion.mode === 'ride') {
      if (perched) { this.held.add('forward'); return; }
      if (!aloft) { this.held.add('descend'); this.held.add('back'); return; }
      if (vitals.weapon === 'sword') this.tap('swap');
      if (y > p.y + 2) this.held.add('jump'); else if (y < p.y - 4) this.held.add('descend');
      this.held.add('forward');
      if (!this.leaving) this.attack(false);
      return;
    }
    // Çizim yıldırım bekliyorsa asada kal; yoksa her silah sırayla.
    const verdict = flow.journey.waiting('defeat', 'stone-sentinel') !== undefined || (foe === this.rival && foe.kind === 'stone-sentinel' && foe.hp <= BELL), wrong = verdict ? vitals.weapon !== 'staff' : high && vitals.weapon === 'sword';
    if (this.clock > this.swapAt || wrong) { if (!verdict || wrong) this.tap('swap'); this.swapAt = this.clock + SWAP_EVERY; }
    const range = RANGE[vitals.weapon];
    if (d > range) this.held.add('forward'); else if (vitals.weapon !== 'sword' && d < range * 0.5) this.held.add('back');
    this.dodge();
    this.unstick(d > range, dt);
    if (((foe as Partial<Foe>).impending ?? Infinity) < READS.at && this.clock > this.readAt) { this.readAt = this.clock + READS.rest; if (this.reads++ % READS.of < READS.most) { this.held.add('dash'); this.dodgeAt = this.clock + DODGE_EVERY; } }
    else if (this.clock > this.dodgeAt && view.combat) { this.dodgeAt = this.clock + DODGE_EVERY; this.held.add('dash'); }
    if (d <= range + 3) this.attack(verdict);
  }
  private attack(verdict: boolean): void {
    const { view, vitals, encounters } = this.flow;
    if (view.grand >= 1 && !verdict) { this.held.add('seal'); return; }
    // Yay gerilir ve bırakılır; ötekiler basılı tutulunca sürer, kılıç yeniden basış ister.
    if ((this.clock % BEAT[vitals.weapon]) / BEAT[vitals.weapon] < PRESS) this.held.add('attack');
    const slot = verdict ? 3 : ELEMENTS.findIndex((_, i) => view.affordable[i] && view.cooldowns[i] === 0);
    if (slot >= 0 && encounters.foes.length && view.affordable[slot] && view.cooldowns[slot] === 0) { this.tap(ELEMENTS[slot]!); const wait = CASTING[vitals.weapon]; if (wait) { this.dodgeAt = this.clock + wait; this.readAt = this.clock + wait / (verdict ? 1 : 2); } }
  }

  private ground(x: number, z: number): number { return this.flow.terrainAt(x, z); }
  /** Tuşa kısa basış; peş peşe çağrılsa da aralıkla basar. */
  private tap(a: Action): void { if (this.clock < this.tapAt) return; this.tapAt = this.clock + TAP_GAP; this.held.add(a); }
  private face(yaw: number, pitch: number, dt: number): void {
    const { rig } = this.flow.player, k = Math.min(1, 7 * dt);
    this.input.turn(-wrap(yaw - rig.yaw) * k, (rig.pitch - pitch) * k);
  }
}
const SCRIPTED: readonly Action[] = ['forward', 'back', 'left', 'right', 'jump', 'dash', 'descend', 'attack', 'aim', 'fire', 'frost', 'wind', 'storm', 'swap', 'seal', 'interact'];
