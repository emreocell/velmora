/** Savaş sistemi: girdiyi büyüye çevirir, manayı ve beklemeyi tutar, element buluşunca tepkimeyi doğurur. */
import * as THREE from 'three';
import type { Combatant, Damage, Element, GameContext, SpellCast, SpellDef, SpellInstance, System, Weapon } from '../contracts';
import { heroIn } from '../core/combat';
import { Act, warmActs } from './act';
import { aimAt, heightOver, pointAt, preyBelow } from './aim';
import { ATTACK_ACTS, BOW_SHOT, CHARGED_ACTS, CHARGING, MOUNTED_ACTS, PLUNGE_ACTS, PLUNGE_FALLS, STAFF_SHOT, SWORD_CHAIN, castBrand, tinge, type Four } from './attacks';
import { ATTACKS, BRACED, CHAIN_REST, CHARGED, DRAW, ELEMENTS, HEAVY_BLOW, HELD, HOLD, HOLD_SPELL, MANA, MOUNTED, PLUNGE, PLUNGES, RIDDEN, SEALS, SPELLS, TIERS, WEAPONS, baseOf, handBusy, heldId, isHeld, plungeShare, type HeldTier, type ReactionId, type Row, type SpellId } from './balance';
import { ACTS, ALL, REACTION_CASTS, castReaction } from './book';
import { Drop, type PlungeBody, type PlungePhase } from './drop';
import { feelOf, softened } from './feel';
import { Hold, SEALED, heldCast, type HoldKey } from './hold';
import { disposePools } from './pool';
import { ReactionBook } from './reactions';
import { EXTRA_RANK, HOLD_RANK, mightOf, reactionMight } from './mastery';
import { GATHERING, HELD_SPELLS } from './spells/held';
import { ECHO_CASTS, atRank, castEcho } from './spells/mastery';
import { disposeStorm, warmStorm } from './spells/staff-storm';

type Button = 'attack' | 'aim' | 'swap' | 'seal' | 'dash' | Element;
/** Çekirdeğin sağladığı, sözleşmede olmayan parçalar. */
export interface CombatHost {
  input: { down(a: Button): boolean; pressed(a: Button): boolean }; focus: THREE.Vector3;
  /** Hazırlık `init`te değil, `rehearse` ile parça parça yapılır. */ deferWarm?: boolean;
  /** Elde dolaşan silahlar, sırayla; yoksa üçü de. */ kit?(): readonly Weapon[]; /** İki değişim arası, sn. */ swapRest?: number;
  /** Dalışın başladığı en az yükseklik, m. */ least?(): number;
  /** Dalan beden; yoksa havada da bugünkü saldırılar çıkar. */ plunge?: PlungeBody;
  /** Kahraman uçuyor: yüksekliğe bakmadan dalabilir. */ flying?(): boolean;
  /** Kilitlenen düşman; atışlar önce ona gider. */ prey?(): Combatant | null;
  /** Elementin ustalık basamağı, 1..5; yoksa iki kademe de açıktır, basamağın katı ve eki gelmez. */ mastery?(element: Element): number;
  /** At üstünde: yüklü vuruş atlı hamleye döner. Hız silahın vuruşunu bu katla güçlendirir. */ mounted?(): boolean; rush?(): number;
  /** Silahın kademesi, 1..4; yüklü saldırının ve dalışın sahnesini seçer. Yoksa 1. */ rank?(weapon: Weapon): number;
}

/** Meşgulken basılan tuş bu kadar bekler, sn */
const BUFFER = 0.22;
/** Oyuncu figürü güçlü büyüde iki elli hareketi bu güçte seçer; hasarı değiştirmez */
const HEAVY_GESTURE = 1.5;
/** Uzun bir büyü sürerken basılan tuşun yüklemeye en çok sayılan süresi, sn */
const CATCH_UP = 0.5;
/** Darbeyle dağılan büyünün sesi pesten çalar */
const BROKEN_PITCH = 0.6;
const HERO_NEAR = 4;
/** Düşüş bittiğinde ayak yere bundan yakınsa çarpış sayılır, m */
const TOUCHDOWN = 1.5;

const REHEARSED = [...ACTS, ...ATTACK_ACTS, ...REACTION_CASTS, ...Object.values(GATHERING), ...HELD_SPELLS, ...ECHO_CASTS];
const BOOK = new Map<string, SpellDef>([...ALL, ...HELD_SPELLS].map((s) => [s.id, s]));
const BLOWS: Record<string, Row> = { ...ATTACKS, ...CHARGED, ...PLUNGES, ...MOUNTED };
const rows: Record<string, Row> = { ...SPELLS, ...HELD, ...SEALS, ...BLOWS };
const way = new THREE.Vector3();

/** `hold`: yükleme, ikinci kademe dolunca 1. `tier`: dolan kademe. `loading`: süren yükleme, saldırı ya da büyü. */
export interface CombatSystemState { weapon: Weapon; mana: number; readonly draw: number; readonly hold: number; readonly tier: 0 | 1 | 2; readonly loading: Hold | null; readonly plunging: PlungePhase | null; ready(id: string): number }

export class CombatSystem implements System, CombatSystemState {
  readonly id = 'combat';
  weapon: Weapon = 'staff';
  mana: number = MANA.max;
  private ctx!: GameContext;
  private now = 0;
  private casts = 0;
  private busyUntil = 0;
  private wish: { act: () => boolean; until: number } | null = null;
  private chain = 0;
  private chainAt = -Infinity;
  /** Saldırı tuşuna basılan an; yükleme bozulunca sonsuz olur, yeniden basmak gerekir */
  private pressAt = Infinity;
  /** Dinlenirken basılan değişim tuşu bekler. */ private trading = false;
  private tradeAt = -Infinity;
  private charging: Hold | null = null;
  /** Basılmış ama henüz dolmaya başlamamış büyü: el meşgul, bekleme sürüyor ya da mana az */
  private asked: { element: Element; at: number } | null = null;
  private drop: Drop | null = null;
  /** Kılıcın ve yayın inmemiş büyüsü: kaçış bunu bozar ve manayı geri verir. Asanınki buraya girmez, başladı mı biter. */
  private rising: { spell: SpellInstance; until: number; mana: number } | null = null;
  private readonly cools = new Map<string, { until: number; length: number }>();
  private readonly live: SpellInstance[] = [];
  private readonly due: { id: ReactionId; point: THREE.Vector3; dir: THREE.Vector3; power: number }[] = [];
  /** Değince eki açılacak son büyü ve açılmayı bekleyen ekler */
  private pledge: { id: string; rank: number; dir: THREE.Vector3 } | null = null;
  private readonly echoes: { element: Element; rank: number; point: THREE.Vector3; dir: THREE.Vector3; radius: number }[] = [];
  private readonly reactions = new ReactionBook();
  private readonly stops: (() => void)[] = [];

  constructor(private readonly host: CombatHost) {}

  private readonly found: Combatant[] = [];
  private get hero(): Combatant | undefined { return heroIn(this.ctx.combat.query(this.host.focus, HERO_NEAR, 'player', this.found)); }
  get loading(): Hold | null { return this.charging; }
  /** El dolu: yeni vuruş bekler. */ get busy(): boolean { return this.now < this.busyUntil; }
  get hold(): number { return this.charging?.load.share ?? 0; }
  get tier(): 0 | 1 | 2 { return this.charging?.load.tier ?? 0; }
  /** Yayın gerilmesi, 0..1 */
  get draw(): number { return this.weapon === 'bow' ? Math.min(1, (this.charging?.load.time ?? 0) / DRAW.seconds) : 0; }
  get plunging(): PlungePhase | null { return this.drop?.phase ?? null; }
  /** 1 hazır, 0 yeni kullanıldı; arayüz bunu çizer. Kademeler tabanla aynı beklemeyi paylaşır. */
  ready(id: string): number { const cool = this.cools.get(baseOf(id)), left = cool ? cool.until - this.now : 0; return left <= 0 ? 1 : 1 - left / cool!.length; }

  init(world: GameContext): void {
    const ctx = this.ctx = softened(world); if (!this.host.deferWarm) { warmActs(ctx, REHEARSED); warmStorm(ctx); }
    this.stops.push(
      ctx.events.on('combat:hit', ({ target, damage: d }) => {
        if (target.team === 'player' && heroIn([target])) this.jolt(d); if (d.source !== 'player' || !d.weapon) return; if (!d.element) { this.mana = Math.min(MANA.max, this.mana + MANA.perHit); return; }
        const power = this.reactions.power(target.id, this.now), id = this.reactions.touch(target.id, d.element, this.now); if (id) this.meet(id, target.position, d.dir, false, power);
      }),
      ctx.events.on('combat:death', ({ target }) => this.reactions.forget(target.id)),
      ctx.events.on('spell:impact', ({ id, point }) => {
        const element = rows[id]?.element; if (!element) return; this.answer(id, element, point); const { marks } = this.ctx, met = this.reactions.ground(point.x, point.z, element, (x, z, kind) => marks.sample(x, z, kind));
        if (met) this.meet(met, point, way.subVectors(point, this.host.focus), true, 1);
      }),
    );
  }

  /** `deferWarm` ile: büyülerin parçalarını tek tek doğurur; çağıran arada kare çizer, derlemeyi sonra kendisi yapar. */
  *rehearse(): Generator<void> { for (const def of REHEARSED) { warmActs(this.ctx, [def], false); yield; } warmStorm(this.ctx, false); }

  /** Büyüler gerçek süreyle akar: vuruş durmasında dünya donar, boya sürer. */
  early(realDt: number): void {
    this.now += realDt; this.mana = Math.min(MANA.max, this.mana + MANA.perSecond * realDt);
    const hero = this.hero; if (!hero) this.rest(); else if (this.drop) this.follow(realDt, hero); else this.listen(hero);
    for (let i = 0; i < this.live.length; i++) this.live[i]!.update(realDt);
    for (let i = this.live.length; i--;) if (this.live[i]!.done) this.live.splice(i, 1);
    if (this.due.length) for (const r of this.due.splice(0)) this.live.push(castReaction(this.ctx, r.id, r.point, r.dir, ++this.casts, r.power));
    if (this.echoes.length) for (const e of this.echoes.splice(0)) this.live.push(castEcho(this.ctx, e.element, e.rank, e.point, e.dir, e.radius, ++this.casts, mightOf(e.rank)));
    feelOf(this.ctx).update(realDt);
  }

  dispose(): void { this.found.length = 0; for (const s of this.stops) s(); for (const s of this.live) s.dispose(); this.live.length = this.due.length = this.echoes.length = 0; this.reactions.clear(); feelOf(this.ctx).reset(); disposePools(this.ctx); disposeStorm(this.ctx); }

  /** Yarım kalan her büyü ve vuruş söner; beklemeler sürer. */
  clear(): void { this.rest(); for (const s of this.live) s.dispose(); this.live.length = this.due.length = this.echoes.length = 0; this.rising = this.pledge = null; this.trading = false; this.reactions.clear(); this.busyUntil = this.now; feelOf(this.ctx).reset(); }
  /** Beklemeler, saat ve tohum başa döner: yeni oyun, aynı girdiyle aynı dövüş. */
  refresh(): void { this.cools.clear(); this.now = this.casts = this.chain = this.busyUntil = 0; this.chainAt = this.tradeAt = -Infinity; }
  recharge(id: string): void { this.cools.delete(baseOf(id)); }
  /** Bekleyen tuş, yükleme ve dalış vuruşsuz biter; inmiş büyü sürer. */
  rest(): void { this.wish = this.asked = null; this.unload(); this.drop?.end(); this.drop = null; }

  /** Sınama ve öykü için: tuşsuz büyü. Mana ya da bekleme yetmezse false. */
  use(id: string): boolean { const def = BOOK.get(id), hero = this.hero; return !!def && !!hero && this.spend(def, hero); }

  /** Dışarıdan doğan tepkime: iki kahramanın elementi buluştu. */
  react(id: ReactionId, point: THREE.Vector3, dir: THREE.Vector3, power: number): void { this.due.push({ id, point, dir, power }); }

  // --- girdi ---

  private listen(hero: Combatant): void {
    const { input } = this.host;
    if (input.pressed('dash')) this.dodge();
    this.trade();
    this.charging?.update(this.now, this.mana); this.summon(hero);
    if (input.pressed('seal')) this.want(() => this.spend(BOOK.get(`${this.weapon}-seal`)!, hero));
    if (!this.charging?.element && !(input.pressed('attack') && this.now >= this.busyUntil && this.dive(hero))) this.grip(hero);
    if (!this.wish || this.now < this.busyUntil) return;
    if (this.now > this.wish.until || this.wish.act()) this.wish = null;
  }
  /** Sıradaki silah ele gelir; beklemeler ve mana silahla değişmez. */
  private trade(): void {
    const { input, kit, swapRest = 0 } = this.host; this.trading = (this.trading || input.pressed('swap')) && !this.charging; if (!this.trading || this.now < this.tradeAt) return;
    const list = kit?.() ?? WEAPONS; this.trading = false; if (list.length < 2) return;
    this.weapon = list[(list.indexOf(this.weapon) + 1) % list.length]!; this.chain = 0; this.tradeAt = this.now + swapRest;
  }
  private want(act: () => boolean): void { this.wish = { act, until: this.now + BUFFER }; }

  /** Büyü tuşu: basınca dolmaya başlar, bırakınca dolan kademesi çıkar. Başka elemente basmak dolanı bırakıp onu sıraya alır. */
  private summon(hero: Combatant): void {
    const { input } = this.host, on = this.charging?.element; let next: Element | null = null; for (const e of ELEMENTS) if (e !== on && input.pressed(e)) next = e;
    if (on) { if (!next && input.down(on)) { this.sight(hero, this.charging!.cast, on); return; } this.release(on, hero); }
    if (next) this.asked = { element: next, at: this.now }; const { asked } = this; if (!asked) return;
    const base = `${this.weapon}-${asked.element}` as const, def = BOOK.get(base)!;
    if (!input.down(asked.element)) { this.asked = null; this.want(() => this.spend(def, hero)); return; }
    if (this.now < this.busyUntil || this.mana < def.mana || this.ready(base) < 1) return;
    this.asked = this.wish = null; this.unload(); this.load(asked.element, hero, GATHERING[base], Math.max(asked.at, this.now - CATCH_UP), HOLD_SPELL, [this.price(base, asked.element, 1), this.price(base, asked.element, 2)]);
  }
  private rank(element: Element): number { return this.host.mastery?.(element) ?? 1; }
  /** Ustalığın açmadığı kademe hiçbir manayla dolmaz. */
  private price(base: SpellId, element: Element, tier: HeldTier): number { return this.host.mastery && this.rank(element) < HOLD_RANK[tier] ? SEALED : HELD[heldId(base, tier)].mana; }
  private release(element: Element, hero: Combatant): void { const { tier } = this, base = `${this.weapon}-${element}` as const; this.unload(); this.spend(BOOK.get(tier ? heldId(base, tier) : base)!, hero); }
  /** Ağır darbe büyüyü dağıtır, manaya dokunmaz; yeniden basmak gerekir. */
  private jolt({ source, stagger }: Damage): void { if (source === 'player' || stagger < HEAVY_BLOW || !this.charging?.element) return; this.ctx.audio.play('seal_chalk', { at: this.host.focus, rate: BROKEN_PITCH }); this.asked = null; this.unload(); }
  private unload(): void { this.charging?.fx.cancel(); this.charging = null; this.pressAt = Infinity; }
  private load(key: HoldKey, hero: Combatant, scene: SpellDef, since: number, marks: readonly [number, number], costs: readonly [number, number] = [0, 0]): void {
    const hold = this.charging = new Hold(key, heldCast(this.sight(hero, this.blank(1), key)), marks, since, costs, this.ctx, scene); this.live.push(hold.fx); hold.update(this.now, this.mana);
  }
  /** Dolum boyunca nişan canlıdır; büyüde menzil dolan kademeninkidir. */
  private sight(hero: Combatant, cast: SpellCast, key: HoldKey): SpellCast {
    const { tier, weapon } = this, base = key === 'attack' ? TIERS[weapon][0] : `${weapon}-${key}` as const; return (weapon === 'bow' ? pointAt : aimAt)(this.ctx, rows[tier && key !== 'attack' ? `${base}-${tier}` : base]!, hero, cast, this.steady, this.host.prey?.());
  }
  /** Asa dolarken de atılınır: dolum elde sürer. */
  private dodge(): void { if (this.weapon !== 'staff') this.rest(); const r = this.rising; if (!r || this.now >= r.until) return; r.spell.cancel(); this.mana = Math.min(MANA.max, this.mana + r.mana); this.rising = null; this.busyUntil = this.now; }

  private strike(hero: Combatant): boolean {
    if (this.weapon === 'staff') return this.launch(STAFF_SHOT, hero);
    if (this.now - this.chainAt > CHAIN_REST) this.chain = 0; const done = this.launch(SWORD_CHAIN[this.chain]!, hero);
    if (done) { this.chain = (this.chain + 1) % SWORD_CHAIN.length; this.chainAt = this.now; } return done;
  }

  /** Basış kılıçta ve asada hemen vurur, basılı kalırsa yükler. Yay basınca gerilir. Bırakınca dolan kademe çıkar. */
  private grip(hero: Combatant): void {
    const { input } = this.host, bow = this.weapon === 'bow', down = input.down('attack'), c = this.charging;
    if (input.pressed('attack')) { this.pressAt = this.now; if (!bow) this.want(() => this.strike(hero)); }
    if (!c) {
      if (down && this.now >= this.busyUntil && (bow ? this.ready('bow-shot') === 1 : !this.wish && this.now - this.pressAt > HOLD.from)) this.load('attack', hero, this.graded(CHARGING), bow ? this.now : Math.max(this.pressAt, this.now - CATCH_UP), HOLD.tiers[this.weapon]);
      return;
    }
    this.sight(hero, c.cast, 'attack'); if (down) return;
    const { tier, draw } = this, steps = CHARGED_ACTS[this.weapon]; this.rest();
    if (tier && this.host.mounted?.()) this.launch(this.graded(MOUNTED_ACTS), hero, RIDDEN[tier - 1]);
    else if (tier) for (let i = tier; i--;) { if (this.launch(this.step(steps[i]!), hero)) { this.chain = 0; break; } }
    else if (bow) this.launch(BOW_SHOT, hero, DRAW.least + (1 - DRAW.least) * draw); else this.want(() => this.strike(hero));
  }
  /** Eldeki silahın kademesine düşen sahne */
  private step(four: Four<SpellDef>): SpellDef { return four[THREE.MathUtils.clamp(Math.round(this.host.rank?.(this.weapon) ?? 1), 1, four.length) - 1]!; }
  private graded(table: Record<Weapon, Four<SpellDef>>): SpellDef { return this.step(table[this.weapon]); }
  /** Oyuncu nişan alıyor; yay her zaman nişanla atılır. */ private get steady(): boolean { return this.weapon === 'bow' || this.host.input.down('aim'); }
  private blank(power: number): SpellCast { return { origin: new THREE.Vector3(), target: new THREE.Vector3(), dir: new THREE.Vector3(), seed: ++this.casts, power }; }

  // --- dalış ---

  /** Dalış tuşu: silahla dalar; el doluysa ya da bekleme sürüyorsa false. */
  plunge(): boolean { const hero = this.hero; return !!hero && !this.drop && this.now >= this.busyUntil && this.dive(hero); }

  /** Havada basış dalar; nişan basılıysa, beden dalamıyorsa ya da bekleme sürüyorsa false. */
  private dive(hero: Combatant): boolean {
    const { ctx, host } = this, { plunge } = host, def = this.graded(PLUNGE_ACTS); if (!plunge || this.charging || host.input.down('aim') || this.ready(def.id) < 1 || !(host.flying?.() || heightOver(ctx, hero.position) >= (host.least?.() ?? PLUNGE.from))) return false;
    const prey = preyBelow(ctx, hero.position); if (!plunge.start(prey?.position ?? null)) return false;
    this.rest(); const cast = aimAt(ctx, rows[def.id]!, hero, this.blank(1)); if (prey) cast.target.copy(prey.position); const fx = this.graded(PLUNGE_FALLS).cast(ctx, cast); this.live.push(fx); this.drop = new Drop(plunge, cast, fx, prey); return true;
  }
  /** Düşüş sürerken başka tuş dinlenmez; yere değince çarpar. */
  private follow(dt: number, hero: Combatant): void {
    const drop = this.drop!, end = drop.update(dt, hero.position, heightOver(this.ctx, hero.position), TOUCHDOWN); if (!end) return;
    const { fallen, cast: { dir } } = drop; this.rest(); if (end === 'lost') return;
    const cast = this.blank(1 + (PLUNGE.power - 1) * plungeShare(fallen)); cast.origin.copy(hero.position); cast.dir.copy(dir); cast.target.copy(hero.position).add(dir); this.launch(this.graded(PLUNGE_ACTS), hero, cast.power, cast);
  }

  // --- büyü ---

  private spend(def: SpellDef, hero: Combatant): boolean {
    if (this.mana < def.mana || this.ready(def.id) < 1) return false; this.unload();
    this.mana -= def.mana; return this.launch(def, hero);
  }
  private launch(def: SpellDef, hero: Combatant, power = 1, ready?: SpellCast): boolean {
    if (this.ready(def.id) < 1) return false; if (def.id in BLOWS) power *= this.host.rush?.() ?? 1; const num = rows[def.id]!, rank = def.element ? this.rank(def.element) : 1, cast = ready ?? aimAt(this.ctx, num, hero, this.blank(power * mightOf(rank)), this.steady, this.host.prey?.()), spell = atRank(def, rank).cast(this.ctx, cast); if (def.element) this.pledge = rank < EXTRA_RANK ? null : { id: def.id, rank, dir: cast.dir }; this.live.push(spell); if ((def.id in CHARGED || def.id in MOUNTED) && spell instanceof Act) spell.touched = (u) => { const met = this.brace(u); if (met) tinge(spell, met); };
    this.cools.set(baseOf(def.id), { until: this.now + num.cooldown, length: num.cooldown }); this.busyUntil = this.now + handBusy(num); this.rising = def.weapon === 'staff' ? null : { spell, until: this.now + num.impactAt, mana: def.mana };
    const heavy = !def.element && def.id in SEALS || (def.weapon === 'staff' && (def.id in SPELLS || isHeld(def.id))); this.ctx.events.emit('spell:cast', { id: def.id, cast: heavy ? { ...cast, power: HEAVY_GESTURE } : cast }); return true;
  }
  /** Üçüncü basamaktan sonra büyü değdiği yerde ekini bırakır, atış başına bir kez. */
  private answer(id: string, element: Element, point: THREE.Vector3): void { const p = this.pledge; if (p?.id !== id) return; this.pledge = null; this.echoes.push({ element, rank: p.rank, point: point.clone(), dir: p.dir, radius: rows[id]!.radius }); }
  /** Yüklü vuruş hedefteki elementi tazeler; sıradaki tepkime güçlü doğar. Bekleyen elementi verir. */
  private brace(u: Combatant): Element | null { const element = this.reactions.brace(u.id, this.now, BRACED); if (element && u.alive) this.live.push(castBrand(this.ctx, u, element, ++this.casts)); return element; }

  private meet(id: ReactionId, point: THREE.Vector3, dir: THREE.Vector3, onGround: boolean, power: number): void {
    if (!this.reactions.claim(id, point.x, point.z, this.now, onGround)) return; const [a, b] = id.split('-') as [Element, Element], at = point.clone();
    this.due.push({ id, point: at, dir: dir.clone(), power: power * reactionMight(this.rank(a), this.rank(b)) }); this.ctx.events.emit('reaction', { a, b, point: at });
  }
}
