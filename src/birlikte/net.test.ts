import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { PARTY, PURSE, TOGETHER, heftOf, mightOf } from './balance';
import type { CoopEvents } from './client';
import { SEATS, VERSION, parseClient, parseServer } from './protocol';
import { CASTS } from './room';
import { Party, Stub, blow } from './wire.testkit';

describe('birlikte iletileri', () => {
  it('bozuk biçim geçmez, fazla alan atılır', () => {
    const hurt = { k: 'hurt', ...blow(5) };
    for (const bad of ['', '[]', '{"k":"constructor"}', '{"k":"kind","kind":"ejder"}', '{"k":"lift","seat":4}', '{"k":"lift","seat":-2}', '{"k":"pose","t":1}', JSON.stringify({ ...hurt, a: PURSE.blow + 1 }), JSON.stringify({ ...hurt, a: -5 }), JSON.stringify({ ...hurt, e: 'zehir' }), `{"k":"fell","x":"${'a'.repeat(1700)}"}`]) expect(parseClient(bad), bad).toBeNull();
    expect(parseClient(JSON.stringify({ ...hurt, hp: 0 }))).toEqual(hurt);
    for (const bad of ['{"k":"crew","seats":[],"line":1,"seq":1,"epoch":0}', '{"k":"guard","line":1,"seq":1,"epoch":0}', '{"k":"match"}', '{']) expect(parseServer(bad), bad).toBeNull();
  });
  it('koruyucunun hamlesi nesnenin kendi üyesi olamaz: konuğun ekranı durmaz', () => {
    const guard = { k: 'guard', ...new Stub(() => 1).state(), line: 1, seq: 1, epoch: 0 }; expect(parseServer(JSON.stringify(guard))).toEqual(guard);
    for (const clip of ['constructor', '__proto__', 'toString']) for (const m of [{ ...guard, clip }, { ...guard, k: 'act', clock: 1, turns: 0, clip }]) expect(parseServer(JSON.stringify(m)), clip).toBeNull();
  });
  it('rastgele bozulan ileti kimseyi düşürmez', () => {
    const rng = createRng(5), whole = JSON.stringify({ k: 'hurt', ...blow(12, 'fire') });
    for (let i = 0; i < 4000; i++) { const at = Math.floor(rng.next() * whole.length), cut = whole.slice(0, at) + String.fromCharCode(32 + Math.floor(rng.next() * 90)) + whole.slice(at + 1); expect(() => { parseClient(cut); parseServer(cut); }).not.toThrow(); }
  });
});

describe.each([2, 3, 4])('%i kişi, kötü hat', (n) => {
  it('aynı evre, aynı can, aynı hamleler; can payı kişiyle büyür', () => {
    const p = new Party(), all = p.open(n); expect(all.map((c) => c.phase)).toEqual(all.map(() => 'fight')); expect(p.warden.party).toBe(n);
    expect(all.map((c) => c.seat)).toEqual(SEATS.slice(0, n)); expect(all.every((c) => c.crew.filter(Boolean).length === n)).toBe(true);
    let k = 0; p.run(6, () => { if (++k % 50 === 0) p.warden.strike(`hamle${k % 3}`); if (k % 20 === 0) all[(k / 20) % n]!.hurt(blow(10)); });
    p.run(1.2); const { hp, acts, maxHp } = p.warden; expect(hp).toBeCloseTo(maxHp - (18 * 10) / heftOf(n), 6);
    for (let i = 1; i < n; i++) { expect(p.heard[i]!.guards.at(-1)!.hp).toBeCloseTo(hp, 2); expect(p.heard[i]!.acts.map((a) => [a.clock, a.clip])).toEqual(acts.map((a) => [a.clock, a.clip])); }
    expect(p.heard[0]!.acts).toEqual([]);
    for (const c of all) for (const o of all) if (o !== c) expect(c.mates[o.seat]!.track.known).toBe(true);
  });
});

describe('düşen kaldırılır', () => {
  const setup = (n = 3) => {
    const log: string[] = [], hear = (i: number): CoopEvents => ({ fell: (s) => log.push(`${i}:düştü${s}`), rose: (s, by) => log.push(`${i}:kalktı${s}<${by}`), out: (s) => log.push(`${i}:gitti${s}`) });
    const p = new Party(), all = p.open(n, Array.from({ length: n }, (_, i) => hear(i))); return { p, all, log };
  };
  it('yanındaki iki saniyede kaldırır; can payı düşünce iner, kalkınca döner', () => {
    const { p, all, log } = setup(); all[1]!.fell(); p.hp[1] = 0; p.run(0.5); expect(all.map((c) => c.stands[1]!.s)).toEqual(['down', 'down', 'down']); expect(p.warden.party).toBe(2);
    all[2]!.lift(1); p.run(1.2); expect(all[0]!.stands[1]!.by).toBe(2); expect(all[1]!.stand).toBe('down');
    p.run(1.5); expect(all.map((c) => c.stands[1]!.s)).toEqual(['up', 'up', 'up']); expect(p.warden.party).toBe(3); expect(log.filter((l) => l.includes('kalktı')).sort()).toEqual(['0:kalktı1<2', '1:kalktı1<2', '2:kalktı1<2']);
  });
  it('uzaktan ve bırakılınca kalkmaz; süresi dolan o dövüşü izler, herkes düşünce yenilgi', () => {
    const { p, all } = setup(2); p.at[0] = [30, 0, 0]; all[1]!.fell(); all[0]!.lift(1); p.run(3.5); expect(all[1]!.stand).toBe('down');
    p.at[0] = [1, 0, 0]; p.run(1.4); all[0]!.lift(-1); p.run(1); expect(all[1]!.stand).toBe('down'); p.run(PARTY.down); expect(all.map((c) => c.stands[1]!.s)).toEqual(['out', 'out']); expect(all[0]!.phase).toBe('fight');
    all[0]!.fell(); p.run(0.5); expect(all.map((c) => c.phase)).toEqual(['lost', 'lost']); expect(all[1]!.result!.rows.length).toBe(2);
    for (const c of all) c.again(); p.run(6); expect(all.map((c) => c.phase)).toEqual(['fight', 'fight']); expect(all.map((c) => c.stand)).toEqual(['up', 'up']); expect(p.warden.hp).toBe(p.warden.maxHp);
  });
});

describe('kopma', () => {
  it('düşen hat on beş saniye beklenir, aynı koltuğa dönülür', () => {
    const p = new Party(), all = p.open(3); all[1]!.hurt(blow(50)); p.run(0.5); const { key } = all[1]!; p.wires[1]!.a.close(); p.run(3);
    expect(all[0]!.crew[1]).toMatchObject({ here: false }); expect(p.warden.party).toBe(2); expect(all[2]!.phase).toBe('fight');
    p.warden.strike('yokken'); p.dial(1); p.run(1); expect(all[1]!.key).toBe(key); expect(all[1]!.seat).toBe(1); expect(all[1]!.phase).toBe('fight'); expect(p.warden.party).toBe(3); expect(p.heard[1]!.guards.at(-1)!.hp).toBeCloseTo(p.warden.hp, 2);
    p.wires[1]!.a.close(); p.run(PARTY.hold + 0.5); expect(all[0]!.crew[1]).toBeNull(); p.dial(1); p.run(1); expect(all[1]!.key).not.toBe(key); expect(all[1]!.stand).toBe('out');
  });
  it('düşmüşken kopan, dönünce de düşmüştür', () => {
    const p = new Party(), all = p.open(2); p.wires[1]!.a.close(); all[1]!.fell(); p.run(1); p.dial(1); p.run(1); expect(all.map((c) => c.stands[1]!.s)).toEqual(['down', 'down']);
  });
  it('ev sahibi gidince konuklar öğrenir', () => {
    const why: string[] = [], p = new Party(), all = p.open(3, [{}, { no: (w) => why.push(w) }, { no: (w) => why.push(w) }]); all[0]!.leave(); p.run(1); expect(why).toEqual(['closed', 'closed']);
  });
  it('oda dolar; dışarıdan kimse ev sahibinin koltuğuna oturamaz', () => {
    const p = new Party(); p.run(0.2); for (const n of ['B', 'C', 'D']) p.guest(n); p.run(1); expect(p.clients.map((c) => c.seat)).toEqual([0, 1, 2, 3]);
    const why: string[] = []; p.wires[3]!.a.close(); p.run(0.5); p.dial(3); p.run(1); expect(p.clients[3]!.seat).toBe(3); expect(p.clients[3]!.inRoom).toBe(true); expect(why).toEqual([]);
  });
});

describe('ortak tepkime ve sınırlar', () => {
  it('iki kişinin elementi dört saniye içinde buluşunca tamamlayan atar, iki ekran da duyar', () => {
    const got: string[] = [], hear = (i: number): CoopEvents => ({ react: (m) => got.push(`${i}:${m.id}:${m.seat}<${m.mate}`) }), p = new Party(), all = p.open(2, [hear(0), hear(1)]);
    all[0]!.hurt(blow(5, 'fire')); p.run(1); all[0]!.hurt(blow(5, 'frost')); p.run(0.5); expect(got).toEqual([]);
    all[1]!.hurt(blow(5, 'wind')); p.run(0.5); expect(got.sort()).toEqual(['0:frost-wind:1<0', '1:frost-wind:1<0']);
    all[0]!.hurt(blow(5, 'fire')); p.run(TOGETHER.window + 0.5); all[1]!.hurt(blow(5, 'wind')); p.run(0.5); expect(got.length).toBe(2);
    all[0]!.hurt(blow(5, 'storm', null)); p.run(0.5); expect(got.length).toBe(2);
  });
  it('kesesi boşalanın vuruşu sayılmaz, düşenin ve izleyenin vuruşu işlemez', () => {
    const p = new Party(), all = p.open(2); for (let i = 0; i < 30; i++) all[1]!.hurt(blow(PURSE.blow)); p.run(0.6);
    expect(p.warden.maxHp - p.warden.hp).toBeLessThanOrEqual((PURSE.most + PURSE.perSecond) / heftOf(2)); const { hp } = p.warden;
    all[1]!.fell(); p.run(0.4); all[1]!.hurt(blow(50)); p.run(0.5); expect(p.warden.hp).toBe(hp);
  });
  it('atış yağdıranın fazlası öteki ekranlara gitmez; olağan hızdaki atışların hepsi gider', () => {
    let seen = 0; const p = new Party(), all = p.open(2, [{ cast: () => seen++ }]), shoot = (): number => all[1]!.cast({ id: 'staff-shot', seed: 1, o: [0, 1, 0], a: [0, 1, 9], d: [0, 0, 1], pw: 1 });
    for (let i = 0; i < 60; i++) shoot(); p.run(1); expect(seen).toBeGreaterThanOrEqual(CASTS.most); expect(seen).toBeLessThanOrEqual(CASTS.most + CASTS.perSecond);
    p.run(3); seen = 0; for (let i = 0; i < 20; i++) { shoot(); p.run(0.25); } p.run(1); expect(seen).toBe(20);
  });
  it('bozuk iletiler tek konuğu keser, oda sürer', () => {
    const p = new Party(), all = p.open(3); for (let i = 0; i < 6; i++) p.wires[1]!.a.send('{"k":"hurt","a":1e9}'); p.run(1); expect(all[1]!.inRoom).toBe(false); expect(all[2]!.phase).toBe('fight'); expect(all[0]!.crew[1]).toMatchObject({ here: false });
  });
  it('koruyucu yatışınca sonuç gelir; koruyucuyu yalnız ev sahibi seçer', () => {
    const p = new Party(), all = p.open(2); all[0]!.hurt(blow(600)); all[1]!.hurt(blow(800)); p.run(0.6); all[1]!.hurt(blow(700)); p.run(0.5); expect(all.map((c) => c.phase)).toEqual(['won', 'won']);
    const { rows } = all[1]!.result!; expect(rows.reduce((s, r) => s + r.dealt, 0)).toBeCloseTo(1, 2); expect(rows[0]!.name).toBe('Ada');
    all[1]!.choose('root-mother'); p.run(0.5); expect(all[0]!.kind).toBe('frost-stag'); all[0]!.choose('root-mother'); p.run(0.5); expect(all.map((c) => [c.kind, c.phase, c.ready])).toEqual([['root-mother', 'lobby', false], ['root-mother', 'lobby', false]]);
    for (const c of all) c.wear(c.gear, true); p.run(0.5); expect(all[0]!.phase).toBe('lobby'); for (const c of all) c.loaded('root-mother'); p.run(0.5); expect(all[0]!.phase).toBe('count'); expect(p.warden.kind).toBe('root-mother');
  });
  it('eski sürüm giremez; hasar katı en çok yüzde on beş artar', () => {
    const p = new Party(), said: string[] = []; p.run(0.2); const g = p.guest('Eski', { no: (w) => said.push(w) }); expect(g.code).toBe(''); p.run(0.5); expect(said).toEqual([]);
    expect(VERSION).toBeGreaterThan(0); expect([1, 2, 3, 4].map(heftOf)).toEqual([1, 1.8, 2.6, 3.4000000000000004]); expect(mightOf(4)).toBeLessThanOrEqual(1.151); expect(mightOf(1)).toBe(1);
  });
});
