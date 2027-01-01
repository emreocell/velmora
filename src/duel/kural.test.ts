import { describe, expect, it, vi } from 'vitest';
import type { Weapon } from '../contracts';
import { STEP } from '../core/loop';
import { BLOWS, HEALTH, SOLO_GROUND, SWAP_REST, groundMight } from './balance';
import { Judge } from './judge';
import { DEFAULT_GEAR, MODES, readGear, type Cast, type Pose, type Triple } from './protocol';
import { MATCH, Match } from './rules';
import { USUAL, kitOf, readTerms, roundSeconds, type Terms } from './terms';
import { arena } from './testkit';
import { Trial } from './wire.testkit';

const NO_FLY: Terms = { ...USUAL, fly: false }, RIDE = MODES.indexOf('ride'), AIR = MODES.indexOf('air');
const pose = (t: number, p: Triple, mode = 0): Pose => ({ t, p, v: [0, 0, 0], r: [0, 0, 0], mode, f: 0, act: '', an: 0, load: '', lt: 0 });
const shot = (n: number, id: string, t: number, o: Triple = [0, 0, 0], a: Triple = [0, 0, -2]): Cast => ({ n, id, seed: 1, o, a, d: [0, 0, -1], pw: 1, t });
const judge = (weapon: Weapon, terms = USUAL, spare: Weapon = 'bow'): Judge => { const j = new Judge(readGear({ ...DEFAULT_GEAR, weapon, spare }), terms); j.begin(0, true); return j; };
/** Kurallarla kurulan ve dövüşü başlayan oda. */
const duel = (terms: Terms, weapons: [Weapon, Weapon] = ['staff', 'sword']): Trial => { const t = new Trial(1); t.clients[0].propose(terms); t.clients.forEach((c, i) => { c.gear = readGear({ ...c.gear, weapon: weapons[i]! }); }); t.start(); t.place(); t.step(0.05); return t; };

describe('oda kuralları', () => {
  it('kuran seçer; değişince iki hazırlık da düşer, konuğun ve uydurma kuralların sözü geçmez', () => {
    const t = new Trial(1), [host, guest] = t.clients, run = (): void => { for (let i = 0; i < 5; i++) t.step(0.05); }; host.propose({ ...USUAL, wins: 1 }); t.seat(0); run(); t.seat(1); run();
    expect(guest.terms.wins).toBe(1); expect([host.owner, guest.owner]).toEqual([true, false]);
    guest.wear(guest.gear, true); run(); expect(host.rival!.ready).toBe(true);
    host.propose({ ...USUAL, life: 2 }); run(); expect(guest).toMatchObject({ ready: false, amended: true, terms: { life: 2 } }); expect(host.rival!.ready).toBe(false); expect(guest.hp).toBe(HEALTH * 2);
    guest.propose(USUAL); host.propose({ arms: 9, fly: true, life: 50, wins: 2 } as unknown as Terms); run(); expect(host.terms.life).toBe(2);
    host.wear(host.gear, true); run(); expect(host.view.phase).toBe('lobby'); guest.wear(guest.gear, true); run(); expect(host.view.phase).toBe('count');
    host.propose(USUAL); run(); expect(guest.terms.life).toBe(2);
  });
  it('yoldaki eski "hazırım" yeni kurala sayılmaz', () => {
    const t = new Trial(1), [host, guest] = t.clients, run = (): void => { for (let i = 0; i < 5; i++) t.step(0.05); }; t.seat(0); run(); t.seat(1); run();
    host.propose(NO_FLY); guest.wear(guest.gear, true); run(); expect(host.rival!.ready).toBe(false); expect(guest.ready).toBe(false);
  });
  it('tanınmayan kural her zamankine döner; taşınan silahlar kurala uyar', () => {
    expect(readTerms({ arms: 7, fly: 'evet', life: 1.5 })).toEqual({ ...USUAL, life: 1.5 }); expect(readTerms(null)).toEqual(USUAL);
    const gear = { weapon: 'bow', spare: 'sword' } as const; expect(kitOf(gear, USUAL)).toHaveLength(3); expect(kitOf(gear, { ...USUAL, arms: 2 })).toEqual(['sword', 'bow']); expect(kitOf(gear, { ...USUAL, arms: 1 })).toEqual(['bow']);
  });
  it.each([1, 1.5, 2] as const)('%s kat can: çubuk, süre ve düşüş ona göre', (life) => {
    const m = new Match(), terms = { ...USUAL, life }; m.start(0, terms); m.tick(MATCH.count); expect(m.fighters[1].hp).toBe(HEALTH * life); expect(m.until).toBeCloseTo(MATCH.count + roundSeconds(terms));
    const blow = { damage: HEALTH, poise: 0, freeze: 0 }; m.strike(1, blow, 1, MATCH.count + 1); expect(m.fighters[1].hp).toBe(HEALTH * (life - 1));
  });
  it.each([1, 2, 3] as const)('maçı %s raunt alan kazanır', (wins) => {
    const m = new Match(); let now = 0; m.start(0, { ...USUAL, wins });
    for (let r = 1; r <= wins; r++) { now += MATCH.count + MATCH.rest; m.tick(now - MATCH.rest); m.strike(1, { damage: HEALTH, poise: 0, freeze: 0 }, 1, now - MATCH.rest); m.tick(now - MATCH.rest + 1); expect(m.phase).toBe(r === wins ? 'done' : 'rest'); now += 1; m.tick(now); }
    expect(m.winner).toBe(0);
  });
});

describe('uçuş kapalıyken hasar', () => {
  it('yalnız silah değişen odada ayarlanır, mühür ve tepkime herkese eşit kalır', () => {
    const dealt = (terms: Partial<Terms>): number => {
      const t = duel({ ...USUAL, ...terms }, ['bow', 'staff']), [a, b] = t.clients, run = (s: number): void => { for (let k = 0; k < s * 20; k++) { t.place(); t.step(0.05); } }; run(0.3);
      const n = t.cast(0, 'bow-shot'); run(0.2); a.claim(n, 1); run(1); return HEALTH - b.hp;
    };
    const full = BLOWS['bow-shot']!.damage; expect(dealt({})).toBeCloseTo(full, 0); expect(dealt({ fly: false, arms: 1 })).toBeCloseTo(full * SOLO_GROUND.bow, 0);
    for (const arms of [2, 3] as const) expect(dealt({ fly: false, arms })).toBeCloseTo(full * groundMight('bow-shot'), 0);
    expect(groundMight('bow-shot')).toBeLessThan(1); expect([groundMight('sword-seal'), groundMight('bow-seal'), groundMight('fire-wind')]).toEqual([1, 1, 1]);
  });
});

describe('silah değişimi', () => {
  it('atış o anki silahla sayılır; değişimin hemen önündeki ve ardındaki düşmez', () => {
    const j = judge('staff'); j.place(pose(1, [0, 0, 0]), 1);
    expect(j.cast(shot(1, 'sword-1', 1), 1)).toBeNull(); expect(j.cast(shot(2, 'staff-shot', 1), 1)).not.toBeNull();
    expect(j.swap('sword', 1.5, 1.5)).toBe(true); expect(j.weapon).toBe('sword');
    expect(j.cast(shot(3, 'staff-shot', 1.48), 1.55)).not.toBeNull(); expect(j.cast(shot(4, 'sword-1', 1.52), 1.56)).not.toBeNull();
    expect(j.cast(shot(5, 'staff-shot', 2.1), 2.1)).toBeNull();
  });
  it('bekleme ve mana değişimle sıfırlanmaz', () => {
    const j = judge('staff'); j.place(pose(1, [0, 0, 0]), 1); j.cast(shot(1, 'staff-storm', 1), 1); const { mana } = j;
    j.swap('bow', 1.5, 1.5); j.swap('staff', 2, 2); expect(j.mana).toBe(mana); expect(j.cast(shot(2, 'staff-storm', 2), 2)).toBeNull();
  });
  it('getirilmeyen silah alınmaz, tuşa basıp durmak silah yağdırmaz', () => {
    expect(judge('staff', { ...USUAL, arms: 2 }).swap('sword', 1, 1)).toBe(false); expect(judge('staff', { ...USUAL, arms: 1 }).swap('bow', 1, 1)).toBe(false);
    const j = judge('staff'); let done = 0; for (let k = 0; k < 100; k++) if (j.swap(k % 2 ? 'staff' : 'bow', 1 + k * 0.02, 1 + k * 0.02)) done++; expect(done).toBeLessThanOrEqual(3 + 2 / (SWAP_REST - 0.06));
  });
  it('rakip görür; kabul edilmeyen değişim sahibine geri söylenir', () => {
    const t = duel(USUAL), [a, b] = t.clients, told = vi.fn(); a.events.swap = told; a.swap('bow'); t.step(0.05); expect(b.foeArmed).toBe('bow'); expect(told).not.toHaveBeenCalled();
    const one = duel({ ...USUAL, arms: 1 }); one.clients[0].swap('bow'); one.step(0.05); expect(one.clients[0].armed).toBe('staff'); expect(one.clients[1].foeArmed).toBe('staff');
  });
  it('kopup dönen, iki eldeki silahı da doğru bulur; yeni raunt baş silahla açılır', () => {
    const t = duel(USUAL), [a, b] = t.clients; a.swap('sword'); b.swap('bow'); t.step(0.05); t.wires[1]!.b.close(); t.step(0.05); expect(a.view.phase).toBe('pause');
    b.arms[0] = b.arms[1] = 'staff'; t.seat(1); for (let i = 0; i < 10; i++) t.step(0.05); expect(b.arms).toEqual(['sword', 'bow']);
    t.step(MATCH.count); t.place(); t.step(0.05); expect(a.view.phase).toBe('fight'); const deny = vi.fn(); b.events.deny = deny; t.cast(1, 'bow-shot'); t.step(0.05); expect(deny).not.toHaveBeenCalled();
    t.hub.tick(); const j = judge('staff'); j.swap('bow', 1, 1); j.begin(9, true); expect(j.weapon).toBe('staff');
  });
});

describe('yerdeki iz', () => {
  it('yıldırımın yanığı rüzgârla tepkir; izi olmayan element uydurulamaz', () => {
    const after = (first: string): Judge => { const j = judge('staff'); j.place(pose(1, [0, 0, 0]), 1); j.cast(shot(1, first, 1), 1); j.place(pose(3, [0, 0, 0]), 3); j.cast(shot(2, 'staff-wind', 3), 3); return j; };
    expect(after('staff-storm').cast(shot(3, 'fire-wind', 3.1), 3.1)).not.toBeNull(); expect(after('staff-frost').cast(shot(3, 'fire-wind', 3.1), 3.1)).toBeNull();
  });
});

describe('hileli beden', () => {
  it('uçuş kapalıyken binemez, yükselemez, asılı kalamaz; zıplayabilir', () => {
    const jump = judge('staff', NO_FLY); for (let t = 0; t <= 1.6; t += 0.1) expect(jump.place(pose(1 + t, [0, Math.max(0, 6 * t - 4 * t * t), 0], AIR), 1 + t)).toBe(true);
    const cheat = judge('staff', NO_FLY); cheat.place(pose(1, [0, 0, 0]), 1); expect(cheat.place(pose(1.1, [0, 1, 0], RIDE), 1.1)).toBe(false); expect(cheat.place(pose(1.2, [0, 6, 0], AIR), 1.2)).toBe(false);
    let last = true; for (let t = 1.3; t < 5; t += 0.1) last = cheat.place(pose(t, [0, 2, 0], AIR), t); expect(last).toBe(false); expect(cheat.place(pose(5.1, [0, 0, 0]), 5.1)).toBe(true);
    expect(judge('staff').place(pose(1, [0, 9, 0], RIDE), 1)).toBe(true);
  });
  it('büyüye bağlı uçan sıçrayamaz; dürüst süzülme, kaçış ve taşıyan büyü kabul edilir', () => {
    const cast = (id: string, weapon: Weapon): Judge => { const j = judge(weapon); for (let t = 1; t < 1.5; t += 1 / 30) j.place(pose(t, [0, 6, -(t - 1) * 13], RIDE), t); const at = j.pose!; expect(j.cast(shot(1, id, at.t, at.p, [at.p[0], 0, at.p[2] - 2]), at.t)).not.toBeNull(); return j; };
    const honest = cast('staff-storm', 'staff'), h = honest.pose!; expect(honest.place(pose(h.t + 0.3, [0, 6, h.p[2] - 2.8], RIDE), h.t + 0.3)).toBe(true);
    const cheat = cast('staff-storm', 'staff'), c = cheat.pose!; expect(cheat.place(pose(c.t + 0.3, [11, 6, c.p[2]], RIDE), c.t + 0.3)).toBe(false);
    const dodger = cast('staff-storm', 'staff'), d = dodger.pose!; dodger.dodge(d.t + 0.1, false, d.t + 0.1); expect(dodger.place(pose(d.t + 0.4, [8, 6, d.p[2] - 1], RIDE), d.t + 0.4)).toBe(true);
    const carried = cast('sword-storm', 'sword'), k = carried.pose!; expect(carried.place(pose(k.t + 0.3, [0, 3, k.p[2] - 12], RIDE), k.t + 0.3)).toBe(true);
  });
});

describe('gerçek kahramanla', () => {
  const STILL = { delay: 0.04, jitter: 0, loss: 0 }, gears = [readGear({ weapon: 'staff' }), readGear({ weapon: 'sword' })] as const;
  const hold = (a: Awaited<ReturnType<typeof arena>>, key: Parameters<(typeof a.tables)[0]['game']['input']['set']>[1], seconds: number, each?: () => void): void => { const { input } = a.tables[0].game; input.set('script', key, true); for (let k = 0; k < seconds / STEP; k++) { a.room.step(STEP); for (const t of a.tables) t.game.advance(STEP); each?.(); } input.set('script', key, false); };
  const wait = (a: Awaited<ReturnType<typeof arena>>, seconds: number, each?: () => void): void => hold(a, 'aim', seconds, each);
  it('Q sırayla dolaşır, iki ekranda da aynı silah görünür; bekleme ortaktır', async () => {
    const a = await arena(5, STILL, gears); for (const c of a.clients) c.wear(c.gear, true); a.run(MATCH.count + 0.5); const { bout } = a.tables[0], seen: Weapon[] = []; wait(a, 1);
    for (let k = 0; k < 3; k++) { hold(a, 'swap', 0.05); wait(a, 0.6); seen.push(bout.vitals.weapon); expect(a.clients[1].foeArmed).toBe(bout.vitals.weapon); expect(a.clients[0].armed).toBe(bout.vitals.weapon); } expect(new Set(seen).size).toBe(3);
    let flips = 0, last = bout.vitals.weapon; for (let k = 0; k < 20; k++) { hold(a, 'swap', 0.03); wait(a, 0.03, () => { if (bout.vitals.weapon !== last) { flips++; last = bout.vitals.weapon; } }); } expect(flips).toBeLessThanOrEqual(1.3 / SWAP_REST + 1);
    for (const t of a.tables) t.game.dispose();
  }, 60_000);
  it('buz ve hortum rakibin bedenini bu ekranda yerinde tutmaz', async () => {
    for (const [weapon, key] of [['bow', 'frost'], ['staff', 'wind']] as const) {
      const a = await arena(5, STILL, [readGear({ weapon }), gears[1]]); for (const c of a.clients) c.wear(c.gear, true); a.run(MATCH.count + 0.5); const [{ bout }, his] = a.tables; let apart = 0;
      hold(a, key, 0.1); his.game.input.set('script', 'left', true); wait(a, 3.5, () => { apart = Math.max(apart, bout.foe.position.distanceTo(his.player.position)); }); expect(apart).toBeLessThan(2.5);
      for (const t of a.tables) t.game.dispose();
    }
  }, 60_000);
  it('uçuş kapalıyken çift zıplama uçurmaz, zıplayıp dalınır ve sunucu dalışı kabul eder', async () => {
    let denied = 0, dived = 0; const a = await arena(6, STILL, gears, [{ deny: () => denied++ }, { cast: (c) => { if (c.id.endsWith('plunge')) dived++; } }], NO_FLY); for (const c of a.clients) c.wear(c.gear, true); a.run(MATCH.count + 0.2);
    const { player } = a.tables[0]; let ridden = false, high = 0; const watch = (): void => { ridden ||= player.motion.mode === 'ride'; high = Math.max(high, player.position.y); }; wait(a, 1);
    for (let k = 0; k < 4; k++) { hold(a, 'jump', 0.2, watch); wait(a, 0.1, watch); hold(a, 'jump', 0.3, watch); wait(a, 1, watch); } expect(ridden).toBe(false); expect(high).toBeLessThan(4.5);
    hold(a, 'jump', 0.3, watch); wait(a, 0.05, watch); a.tables[0].game.input.set('script', 'attack', true); hold(a, 'descend', 0.5, watch); a.tables[0].game.input.set('script', 'attack', false); wait(a, 1); expect({ dived, denied }).toEqual({ dived: 1, denied: 0 });
    for (const t of a.tables) t.game.dispose();
  }, 60_000);
  it('dalan yalnız kendi bedeninde dalar: rakip onu dalarken görür, konunca doğrulur', async () => {
    for (const weapon of ['sword', 'staff', 'bow'] as const) {
      const a = await arena(6, STILL, [readGear({ weapon }), gears[1]], [{}, {}], NO_FLY); for (const c of a.clients) c.wear(c.gear, true); a.run(MATCH.count + 0.2); const [mine, his] = a.tables, seen = new Set<string>(), wrong = new Set<string>();
      const watch = (): void => { const there = his.bout.foe.anim.move, here = mine.bout.foe.anim.move; if (there) seen.add(there); if (here) wrong.add(here); };
      for (const key of ['attack', 'aim', 'fire', 'frost', 'wind', 'storm', 'seal'] as const) mine.game.input.set('script', key, false);
      const rest = (seconds: number): void => hold(a, 'interact', seconds, watch); rest(1.5); seen.clear(); hold(a, 'jump', 0.3, watch); rest(0.05); hold(a, 'descend', 0.5, watch); rest(1.5);
      expect([...seen]).toEqual(expect.arrayContaining(['plunge_start', 'plunge_fall'])); expect([...wrong]).toEqual([]);
      for (const { anim } of [mine.player, his.bout.foe]) expect([null, 'plunge_land']).toContain(anim.move);
      for (const t of a.tables) t.game.dispose();
    }
  }, 60_000);
});
