import { Vector3, type PerspectiveCamera } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CombatSystem } from '.';
import type { Combatant, Damage, Element, GameContext, MarkInput, Weapon } from '../contracts';
import { CombatField } from '../core/combat';
import { ATTACKS, BRACED, CHARGED, DRAW, ELEMENTS, HAND, HEAVY_BLOW, HELD, HELD_TIERS, HOLD, HOLD_SPELL, MANA, PLUNGE, PLUNGES, REACTION_WINDOW, SPELLS, SPELL_IDS, heldId } from './balance';
import type { PlungeBody } from './drop';
import { fingerprint, stubCanvas, testWorld, watchLeaks } from './testkit';

const STEP = 1 / 60;
const AHEAD = 6;
/** Rüzgâr kenarda zayıf vurur; geniş kademede aynı hedef merkeze yaklaşır */
const WIDER = 1.2;
/** Basılı tutmak saniye başına hasarı artırır, ama bas-bırakı en çok bu kat geçer */
const PATIENCE = 1.95;
/** Büyüden kaçan hedefin hızı, m/sn */
const RUNS = 6;

/** Gerçek savaş alanı, vurulunca olay yayan hedef ve elle basılan tuşlar. */
const arena = (ahead = AHEAD, rank?: (weapon: Weapon) => number) => {
  const w = testWorld(), field = new CombatField(), ctx: GameContext = { ...w.ctx, combat: field }, held = new Set<string>(), fresh = new Set<string>(), hits: Damage[] = [];
  const unit = (id: string, team: Combatant['team'], z: number): Combatant => {
    const self: Combatant = { id, team, position: new Vector3(0, 0, z), radius: 0.5, height: 1.8, hp: 1e6, maxHp: 1e6, alive: true, hit: (damage) => { hits.push(damage); ctx.events.emit('combat:hit', { target: self, damage }); } }; field.register(self); return self;
  };
  const hero = unit('kahraman', 'player', 0), foe = unit('hedef', 'enemy', -ahead); ctx.camera.position.set(0, 1.4, 0.5); ctx.camera.lookAt(0, 1, -ahead); ctx.camera.updateMatrixWorld();
  /** Sahte beden: kısa hazırlık, sonra sabit hızla iner. */
  const body = { falling: false, fallen: 0, speed: 0, wait: 0, target: null as Vector3 | null, able: true, start(target: Vector3 | null) { if (!this.able) return false; Object.assign(this, { target, fallen: 0, wait: 0.15, speed: 30 }); return true; },
    step(dt: number) { if (!this.speed || (this.wait -= dt) > 0) return; const sunk = Math.min(hero.position.y, this.speed * dt); this.falling = true; this.fallen += sunk; hero.position.y -= sunk; if (hero.position.y <= 0) { this.falling = false; this.speed = 0; } } };
  const plunge: PlungeBody = body;
  const system = new CombatSystem({ plunge, focus: hero.position, input: { down: (a) => held.has(a), pressed: (a) => fresh.has(a) }, rank }); system.init(ctx);
  const pass = (seconds: number): void => { for (let t = 0; t < seconds - STEP / 2; t += STEP) { body.step(STEP); system.early(STEP); field.refresh(); fresh.clear(); } };
  const tap = (key: string, after = STEP): void => { fresh.add(key); pass(after); };
  /** Tuşa basar, `seconds` tutar, bırakır, `after` bekler. */
  const press = (seconds: number, after = 2): void => { held.add('attack'); fresh.add('attack'); pass(seconds); held.delete('attack'); pass(after); };
  const cast = (element: Element, seconds: number): void => { held.add(element); fresh.add(element); pass(seconds); held.delete(element); pass(STEP); };
  const arm = (weapon: Weapon): void => { while (system.weapon !== weapon) tap('swap'); };
  const total = (): number => hits.reduce((sum, h) => sum + (h.source === 'player' ? h.amount : 0), 0);
  return { ...w, ctx, system, hero, foe, hits, held, tap, pass, press, cast, arm, total, body, casts: () => (w.events.get('spell:cast') as { id: string }[] | undefined ?? []).map((e) => e.id) };
};
const blow = (a: ReturnType<typeof arena>, stagger: number): void => a.hero.hit({ amount: 5, element: null, weapon: null, stagger, source: 'enemy', point: a.hero.position, dir: new Vector3() });

describe('savaş sistemi', () => {
  beforeAll(stubCanvas);
  it('büyü mana ister, bekler; mana kendiliğinden dolar', () => {
    const { system, tap, pass, casts } = arena(); tap('fire'); expect(casts()).toEqual(['staff-fire']); expect(system.mana).toBeCloseTo(MANA.max - SPELLS['staff-fire'].mana); expect(system.ready('staff-fire')).toBeLessThan(1);
    pass(3); tap('fire'); expect(casts()).toHaveLength(1); const before = system.mana; pass(1); expect(system.mana).toBeCloseTo(before + MANA.perSecond, 0); pass(SPELLS['staff-fire'].cooldown); expect(system.ready('staff-fire')).toBe(1);
  });
  it('silah sırayla değişir, kılıç zinciri üç vuruştur ve başa döner', () => {
    const { system, tap, pass, casts, hits } = arena(2); tap('swap'); expect(system.weapon).toBe('bow'); tap('swap'); expect(system.weapon).toBe('sword');
    for (let i = 0; i < 3; i++) tap('attack', ATTACKS['sword-3'].duration + 0.05); expect(casts()).toEqual(['sword-1', 'sword-2', 'sword-3']); expect(hits).toHaveLength(3);
    pass(2); tap('attack'); tap('swap', 1); expect(casts().at(-1)).toBe('sword-1');
  });
  it('tam gerilen ok, erken bırakılandan serttir', () => {
    const shoot = (seconds: number): number => { const a = arena(); a.tap('swap'); a.held.add('attack'); a.pass(seconds); a.held.clear(); a.pass(0.6); return a.hits[0]!.amount; };
    expect(shoot(DRAW.seconds + 0.1)).toBeCloseTo(ATTACKS['bow-shot'].damage); expect(shoot(0.05)).toBeLessThan(ATTACKS['bow-shot'].damage * 0.6);
  });
  it.each([['frost', 'dokunuş', STEP], ['frost', 'basılı', 1.4], ['storm', 'dokunuş', STEP], ['storm', 'basılı', 1.4]] as const)('kılıç atılışı varınca oyuncuyu bırakır: %s, %s', (element, _how, seconds) => {
    const { hero, arm, pass, cast, casts } = arena(40); arm('sword'); const from = hero.position.z; cast(element, seconds); pass(1); expect(casts().length).toBeGreaterThan(0); expect(Math.abs(hero.position.z - from)).toBeGreaterThan(1);
    const side = hero.position.x += 3; pass(0.2); expect(hero.position.x).toBeCloseTo(side);
  });
  it('kaçış yayın inmemiş büyüsünü bozar, manasını geri verir', () => {
    const { system, arm, tap, hits } = arena(); arm('bow'); tap('storm', 0.3); tap('dash', 2); expect(hits).toHaveLength(0); expect(system.mana).toBe(MANA.max);
  });
  it.each(ELEMENTS.flatMap((e) => [['bas-bırak', STEP], ['basılı', 1.4]].map(([how, seconds]) => [e, how, seconds] as [Element, string, number])))('asa büyüsü başladı mı biter: %s, %s', (element, _how, seconds) => {
    const a = arena(); a.cast(element, seconds); const { mana } = a.system; expect(a.casts()).toHaveLength(1); a.tap('dash', 0.1); a.tap('swap', 0.1); a.hero.position.x += 9; blow(a, HEAVY_BLOW); a.tap('dash', 0.1); expect(a.system.mana).toBeLessThanOrEqual(mana + MANA.perSecond);
    const still = arena(); still.cast(element, seconds); a.pass(5); still.pass(5); expect(a.total()).toBeCloseTo(still.total(), 0);
  });
  it.each(ELEMENTS.flatMap((e) => [STEP, 0.7, 1.4].map((seconds) => [e, seconds] as const)))('asa büyüsü kaçan hedefi bulur: %s, %f sn basış', (element, seconds) => {
    const a = arena(), still = arena(); a.cast(element, seconds); still.cast(element, seconds); for (let t = 0; t < 5; t += STEP) { a.foe.position.x += RUNS * STEP; a.pass(STEP); } still.pass(5); expect(a.total()).toBeGreaterThan(still.total() * 0.9);
  });
  it('yalnız ölüm inmemiş asa büyüsünü söndürür', () => { const a = arena(); a.cast('storm', STEP); a.pass(1); a.system.clear(); a.pass(4); expect(a.hits).toHaveLength(0); });
  it('asa büyüsü inmeden yenisi zincirlenir', () => { const a = arena(); a.cast('fire', STEP); a.pass(HAND.staff); a.cast('frost', STEP); expect(a.casts()).toEqual(['staff-fire', 'staff-frost']); expect(a.hits).toHaveLength(0); a.pass(3); expect(a.events.has('reaction')).toBe(true); });
  it('hedefte iki element buluşunca tepkime doğar; süre geçince doğmaz', () => {
    const strike = (a: ReturnType<typeof arena>, element: Element): void => a.foe.hit({ amount: 1, element, weapon: 'staff', stagger: 0, source: 'player', point: a.foe.position, dir: new Vector3(0, 0, -1) });
    const met = arena(); strike(met, 'frost'); met.pass(1); strike(met, 'fire'); expect(met.events.get('reaction')).toMatchObject([{ a: 'fire', b: 'frost' }]); const before = met.hits.length; met.pass(0.5); expect(met.hits.length).toBeGreaterThan(before);
    const late = arena(); strike(late, 'frost'); late.pass(REACTION_WINDOW + 0.1); strike(late, 'fire'); expect(late.events.has('reaction')).toBe(false);
  });
  it('yerdeki yanık izine inen rüzgâr hortum olur', () => {
    const a = arena(), scorch: MarkInput = { kind: 'scorch', x: 0, z: -AHEAD, radius: 3, strength: 0.9, seed: 1 }; a.ctx.marks.add(scorch); a.tap('wind', SPELLS['staff-wind'].impactAt + 0.2);
    expect(a.events.get('reaction')).toMatchObject([{ a: 'fire', b: 'wind' }]); expect(a.log).toContain('ses:react_fire_wind');
  });
  it('basılı tutmak yükler: kendiliğinden ateş etmez, bırakınca dolan kademe çıkar', () => {
    for (const [weapon, first, one, two] of [['sword', 'sword-1', 'sword-arc', 'sword-rift'], ['staff', 'staff-shot', 'staff-star', 'staff-well'], ['bow', null, 'bow-pierce', 'bow-gale']] as const) {
      const [low, high] = HOLD.tiers[weapon], a = arena(weapon === 'sword' ? 2 : AHEAD), opening = first ? [first] : []; a.arm(weapon);
      a.held.add('attack'); a.tap('attack', low + 0.1); expect(a.system.tier).toBe(1); expect(a.system.hold).toBeCloseTo((low + 0.1) / high, 1); a.pass(high); expect(a.system.tier).toBe(2); expect(a.system.hold).toBe(1); a.pass(3); expect(a.casts()).toEqual(opening);
      a.held.clear(); a.pass(3); expect(a.casts()).toEqual([...opening, two]); expect(a.system.hold).toBe(0); a.press(low + 0.05); expect(a.casts().at(-1)).toBe(one); expect(a.system.mana).toBe(MANA.max);
    }
  });
  it('kısa basış yüklemez; yarım yükleme düz vuruşla biter', () => { const a = arena(2); a.arm('sword'); a.press(0.1); expect(a.casts()).toEqual(['sword-1']); a.press(0.45); expect(a.casts()).toEqual(['sword-1', 'sword-1', 'sword-2']); });
  it('atılma yüklemeyi bozar, yaralanmak bozmaz', () => {
    const a = arena(2); a.arm('sword'); a.held.add('attack'); a.tap('attack', 1); a.hero.hit({ amount: 5, element: null, weapon: null, stagger: 1, source: 'enemy', point: a.hero.position, dir: new Vector3() }); a.pass(0.1); expect(a.system.tier).toBe(1);
    a.tap('dash', 1); expect(a.system.hold).toBe(0); a.held.clear(); a.pass(1); expect(a.casts()).toEqual(['sword-1']);
  });
  it.each(SPELL_IDS)('%s: bas-bırak bugünkü büyüdür, basılı tutunca kademenin hasarı ve manası gelir', (id) => {
    const { weapon, element, mana, impactAt } = SPELLS[id], ahead = weapon === 'sword' ? 2.5 : 12, rounds: number[] = [], tall = [0.1, HOLD_SPELL[0] + 0.05, HOLD_SPELL[1] + 0.05].map((seconds, tier) => {
      const a = arena(ahead); a.arm(weapon); a.cast(element, seconds); const name = tier ? heldId(id, tier as 1 | 2) : id; expect(a.casts()).toEqual([name]); expect(a.system.mana).toBeCloseTo(MANA.max - (tier ? HELD[heldId(id, tier as 1 | 2)].mana : mana), 0); expect(a.system.ready(id)).toBeLessThan(1); expect(a.system.loading).toBeNull();
      let round = seconds; while (a.system.ready(id) < 1) { a.pass(STEP); round += STEP; } rounds.push(round);
      a.pass(impactAt + 3); return a.total();
    }), perSecond = tall.map((sum, i) => sum / rounds[i]!);
    expect(perSecond[1]).toBeGreaterThan(perSecond[0]!); expect(perSecond[2]).toBeGreaterThan(perSecond[1]!); expect(perSecond[2]).toBeLessThan(perSecond[0]! * PATIENCE);
    expect(tall[0]).toBeGreaterThan(0); HELD_TIERS.forEach((by, i) => { const times = tall[i + 1]! / tall[0]!; expect(times).toBeGreaterThan(by.damage * 0.98); expect(times).toBeLessThan(by.damage * (element === 'wind' ? WIDER : 1.02)); });
  });
  it('mana yetmezse yükleme eşikte durur, duyurur; bırakınca dolan kademe çıkar', () => {
    const a = arena(); a.system.mana = SPELLS['staff-fire'].mana + 1; a.held.add('fire'); a.tap('fire', 1.2); expect(a.system.tier).toBe(0); expect(a.system.loading!.load.stalled).toBe(true); expect(a.log).toContain('ses:mana_empty'); a.held.clear(); a.pass(0.1); expect(a.casts()).toEqual(['staff-fire']);
    const b = arena(); b.system.mana = HELD['staff-fire-1'].mana + 1; b.held.add('fire'); b.tap('fire', 1.5); expect(b.system.tier).toBe(1); b.pass(5); expect(b.system.tier).toBe(2); expect(b.system.loading!.load.stalled).toBe(false);
  });
  it('kaçış ve ağır darbe büyü yüklemesini bozar, mana gitmez; hafif darbe bozmaz', () => {
    for (const spoil of [(a: ReturnType<typeof arena>) => a.tap('dash'), (a: ReturnType<typeof arena>) => blow(a, HEAVY_BLOW)]) { const a = arena(2); a.arm('sword'); a.held.add('fire'); a.tap('fire', 0.8); blow(a, HEAVY_BLOW - 0.2); expect(a.system.tier).toBe(1); spoil(a); a.pass(1); expect(a.system.loading).toBeNull(); a.held.clear(); a.pass(1); expect(a.casts()).toEqual([]); expect(a.system.mana).toBe(MANA.max); }
  });
  it('asa dolarken atılınca dolum sürer; ağır darbe onu da bozar', () => {
    const a = arena(); a.held.add('fire'); a.tap('fire', 0.8); a.tap('dash', 0.7); expect(a.system.tier).toBe(2); blow(a, HEAVY_BLOW); a.pass(0.1); expect(a.system.loading).toBeNull(); expect(a.system.mana).toBe(MANA.max);
  });
  it('aynı anda tek yükleme: büyü saldırı yüklemesini keser, dolarken saldırı ve silah değişimi dinlenmez', () => {
    const a = arena(2); a.arm('sword'); a.held.add('attack'); a.tap('attack', 0.8); expect(a.system.loading!.key).toBe('attack'); a.held.add('storm'); a.tap('storm', 0.7); expect(a.system.loading!.key).toBe('storm'); expect(a.system.tier).toBe(1);
    a.tap('attack'); a.tap('swap'); expect(a.system.weapon).toBe('sword'); expect(a.system.loading!.key).toBe('storm'); a.held.clear(); a.pass(2); expect(a.casts()).toEqual(['sword-1', 'sword-storm-1']);
  });
  it('ikinci element ilkini dolduğu kademeyle bırakır, kendisi sıraya girer', () => {
    const a = arena(); a.arm('sword'); a.held.add('fire'); a.tap('fire', 0.7); a.held.add('wind'); a.tap('wind', 1.2); expect(a.casts()).toEqual(['sword-fire-1']); expect(a.system.loading!.key).toBe('wind'); a.held.clear(); a.pass(1); expect(a.casts()).toEqual(['sword-fire-1', 'sword-wind-1']);
  });
  it('element beklerken inen yüklü vuruş tepkimeyi güçlendirir', () => {
    const reaction = (charged: boolean): number => { const a = arena(2); a.arm('sword'); const touch = (element: Element): void => a.foe.hit({ amount: 0, element, weapon: 'staff', stagger: 0, source: 'player', point: a.foe.position, dir: new Vector3(0, 0, -1) }); touch('frost'); if (charged) a.press(0.7, 0.5); else a.pass(1.2); a.hits.length = 0; touch('fire'); a.pass(1); return a.total(); };
    expect(reaction(true)).toBeCloseTo(reaction(false) * BRACED, 1);
  });
  it('havada basış dalar: yükseklik hasarı büyütür, tavanı aşmaz; nişan basılıyken dalmaz', () => {
    const fall = (high: number): number => { const a = arena(2); a.arm('sword'); a.hero.position.y = high; a.tap('attack', 3); expect(a.casts()).toEqual(['sword-plunge']); expect(a.body.target).toBe(a.foe.position); return a.total(); };
    const low = fall(4), tall = fall(14); expect(tall).toBeGreaterThan(low * 1.3); expect(fall(60)).toBeCloseTo(fall(PLUNGE.most + 5)); expect(fall(60)).toBeLessThanOrEqual(PLUNGES['sword-plunge'].damage * PLUNGE.power + 1e-6);
    const aiming = arena(); aiming.hero.position.y = 10; aiming.held.add('aim'); aiming.tap('attack', 0.5); expect(aiming.casts()).toEqual(['staff-shot']); const near = arena(); near.hero.position.y = PLUNGE.from - 1; near.tap('attack', 0.5); expect(near.casts()).toEqual(['staff-shot']);
    const stuck = arena(); stuck.body.able = false; stuck.hero.position.y = 10; stuck.tap('attack', 0.5); expect(stuck.casts()).toEqual(['staff-shot']);
  });
  it('havada kesilen dalış vurmaz', () => { const a = arena(2); a.arm('sword'); a.hero.position.y = 20; a.tap('attack', 0.3); expect(a.system.plunging).toBe('fall'); Object.assign(a.body, { falling: false, speed: 0 }); a.pass(2); expect(a.system.plunging).toBeNull(); expect(a.hits).toHaveLength(0); });
  it('değen her vuruş zamanı durdurur, üçüncüsü en uzun; boşa giden durdurmaz', () => {
    const stops = (ahead: number): number[] => { const a = arena(ahead); a.arm('sword'); for (let i = 0; i < 3; i++) a.tap('attack', ATTACKS['sword-3'].duration + 0.05); return a.log.filter((l) => l.startsWith('yavaş')).map((l) => Number(l.split(',').at(-1))); };
    expect(stops(30)).toHaveLength(0); const [one, two, three] = stops(2) as [number, number, number]; expect(one).toBeGreaterThanOrEqual(0.04); expect(three).toBeGreaterThan(two * 1.5); expect(three).toBeLessThanOrEqual(0.09);
  });
  it('sarsıntı kapalıysa kamera yerinden oynamaz', () => {
    const moved = (intensity: number): boolean => { const a = arena(2); Object.assign(a.ctx.cameraFx, { intensity }); a.arm('sword'); let seen = false; a.tap('attack'); for (let i = 0; i < 20; i++) { a.pass(STEP); seen ||= !!(a.ctx.camera as PerspectiveCamera).view?.enabled; } return seen; };
    expect(moved(1)).toBe(true); expect(moved(0)).toBe(false);
  });
  it('delici ok sırayla azalan güçle herkesi vurur', () => { const a = arena(); a.arm('bow'); a.press(DRAW.seconds + 0.1); expect(a.total()).toBeCloseTo(CHARGED['bow-pierce'].damage); });
  it('sahneyi silahın kademesi seçer; bilinmiyorsa birinci, taşarsa dördüncü', () => {
    const drawn = (rank?: number): number => { const a = arena(2, rank === undefined ? undefined : (w) => (w === 'sword' ? rank : 1)); a.arm('sword'); a.press(0.7, 0.4); expect(a.casts().at(-1)).toBe('sword-arc'); return fingerprint(a.ctx.scene); }, all = [1, 2, 3, 4].map(drawn);
    expect(new Set(all).size).toBe(4); expect(drawn()).toBe(all[0]); expect(drawn(9)).toBe(all[3]);
  });
  it('kapanınca ne kaynak ne dinleyici bırakır', () => {
    const { ctx, system, tap, foe, hits, events } = arena(); tap('frost', 1.6); const left = watchLeaks(ctx.scene); expect(left()).toBeGreaterThan(20); system.dispose(); expect(left()).toBe(0);
    const count = hits.length; foe.hit({ amount: 1, element: 'fire', weapon: 'staff', stagger: 0, source: 'player', point: foe.position, dir: new Vector3() }); system.early(STEP); expect(hits).toHaveLength(count + 1); expect(events.has('reaction')).toBe(false);
  });
});
