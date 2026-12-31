import { describe, expect, it, vi } from 'vitest';
import { createRng } from '../core/rng';
import { MemoryWire, type Weather } from '../net/memory';
import { PARTY, heftOf } from './balance';
import { Bot } from './bot';
import { CoopClient } from './client';
import { plain } from './crew.testkit';
import { Den, type Grounds } from './den';
import { coopHub, type CoopHub } from './hub';
import { openBlind, type Table } from './open';
import { KINDS, VERSION, type Kind } from './protocol';
import type { Den as Shape } from './room';
import { ROUGH, STEP, blow } from './wire.testkit';

vi.setConfig({ testTimeout: 240_000 });
/** Sunucudaki oda ve ona yalnız istemci olarak bağlanan kör oyunlar. */
class Hall {
  now = 50;
  readonly rng = createRng(23);
  readonly land = plain() as Grounds;
  readonly dens: Den[] = [];
  readonly hub: CoopHub;
  readonly tables: Table[] = [];
  readonly bots: Bot[] = [];
  readonly wires: MemoryWire[] = [];
  /** Bu koltuklar susar: oyunu yürümez, hattı açık kalır. */ readonly asleep = new Set<number>();
  constructor(readonly weather: Weather = ROUGH, most = 4) { this.hub = coopHub(() => this.rng.next(), () => this.now, most, (seed) => { const d = new Den(seed, this.land); this.dens.push(d); return d; }); }
  static async gather(n: number, kind: Kind, weather?: Weather): Promise<Hall> {
    const h = new Hall(weather); for (let i = 0; i < n; i++) { const t = await openBlind({ client: new CoopClient(), clock: () => h.now, ...h.land, seed: 5 + i }); h.tables.push(t); h.bots.push(new Bot(t, h.rng.fork(`robot${i}`))); if (i === 0) t.bout.client.wish = kind; h.dial(i); h.run(0.5); }
    await h.settle(); return h;
  }
  get den(): Den { return this.dens[0]!; }
  client(i: number): CoopClient { return this.tables[i]!.bout.client; }
  dial(i: number): void { const w = new MemoryWire(() => this.rng.next(), this.weather), c = this.client(i); w.now = this.now; this.wires[i] = w; w.b.listen(this.hub.accept((t) => w.b.send(t), () => w.b.close())); c.join(w.a, this.client(0).code, `Kişi${i}`, this.now); }
  async settle(): Promise<void> { for (let k = 0; k < 600 && this.tables.some((t) => t.bout.loading || !t.bout.lair.pack); k++) { await new Promise((r) => { setTimeout(r, 5); }); this.run(STEP); } this.run(0.5); }
  run(seconds: number, done: () => boolean = () => false): void {
    for (let k = 0; k < Math.round(seconds / STEP) && !done(); k++) { this.now += STEP; this.hub.tick(); for (const w of this.wires) w.advance(this.now); this.tables.forEach((t, i) => { if (this.asleep.has(i)) return; this.bots[i]!.step(STEP); t.game.advance(STEP); }); }
  }
  async start(): Promise<void> { for (const [i] of this.tables.entries()) this.client(i).wear(this.client(i).gear, true); this.run(0.6); await new Promise((r) => { setTimeout(r, 400); }); this.run(PARTY.count + 0.4); }
  dispose(): void { for (const t of this.tables) t.game.dispose(); }
}
const model = (t: Table): NonNullable<Table['bout']['lair']['pack']>['model'] => t.bout.lair.pack!.model;

describe('koruyucu sunucuda', () => {
  it.each(KINDS)('%s: bütün ekranlar aynı koruyucuyu görür, kimse ev sahibi değildir; can odadan iner', async (kind) => {
    const h = await Hall.gather(3, kind); expect(h.client(0).kind).toBe(kind); expect(h.client(0).owner).toBe(true); expect(h.client(1).owner).toBe(false);
    const acts = h.tables.map(() => 0); h.tables.forEach((t, i) => { const { act } = t.bout.client.events; t.bout.client.events.act = (a) => { acts[i]!++; act!(a); }; });
    await h.start(); expect(h.tables.map((t) => t.bout.client.phase)).toEqual(['fight', 'fight', 'fight']); h.run(14);
    const own = h.den.state(); expect(own.hp).toBeLessThan(h.den.maxHp); expect(Math.min(...acts)).toBeGreaterThan(3); expect(Math.max(...acts) - Math.min(...acts)).toBeLessThanOrEqual(1); // sonuncusu yolda olabilir
   
    for (const t of h.tables) { expect(Math.abs(model(t).hp - own.hp) / h.den.maxHp).toBeLessThan(0.04); expect(Math.hypot(model(t).position.x - own.p[0], model(t).position.z - own.p[2])).toBeLessThan(9); }
    h.dispose();
  });
  it('odayı kuran dövüşte gidince dövüş sürer; hazırlıkta seçim sıradakine geçer', async () => {
    const h = await Hall.gather(3, 'frost-stag'); await h.start(); h.run(3); const before = h.den.state().hp; h.client(0).leave(); h.asleep.add(0); h.run(8); // vedası yolda kalır: koltuğu 15 sn bekler
   
    expect([1, 2].map((i) => h.client(i).phase)).toEqual(['fight', 'fight']); expect(h.den.state().hp).toBeLessThan(before); expect(h.client(1).owner).toBe(true); expect(h.client(2).owner).toBe(false);
    for (const i of [1, 2]) h.client(i).fell(); h.run(9); expect(h.client(1).phase).toBe('lost'); h.client(2).choose('cliff-crane'); h.run(0.5); expect(h.client(1).kind).toBe('frost-stag'); h.client(1).choose('cliff-crane'); h.run(0.5); expect(h.client(2).kind).toBe('cliff-crane'); h.dispose();
  });
  it('donan oyuncu ötekileri bekletmez; kopan aynı koltuğa ve süren dövüşe döner', async () => {
    const h = await Hall.gather(3, 'stone-sentinel'); await h.start(); h.run(2); h.asleep.add(2); const t = h.den.state().t, seen = h.now; h.run(6); expect(h.den.state().t - t).toBeCloseTo(h.now - seen, 1); expect(h.client(0).phase).toBe('fight');
    h.asleep.delete(2); const { key } = h.client(1); h.wires[1]!.a.close(); h.run(2); expect(h.client(0).crew[1]).toMatchObject({ here: false }); h.dial(1); h.run(2); expect(h.client(1).key).toBe(key); expect(h.client(1).seat).toBe(1); expect(h.client(1).phase).toBe('fight');
    expect(Math.abs(model(h.tables[1]!).hp - h.den.state().hp) / h.den.maxHp).toBeLessThan(0.05); h.dispose();
  });
  it('yatışan koruyucu odayı kazandırır; sonuç ekranında sunucu boşa çalışmaz, tekrar yeniden doğar', async () => {
    const h = await Hall.gather(2, 'cliff-crane'); await h.start(); for (let i = 0; i < 6000 && h.client(0).phase === 'fight'; i++) { if (i % 6 === 0) for (const k of [0, 1]) h.client(k).hurt(blow(60)); h.run(STEP); h.tables.forEach((t) => { t.player.immune = 1; }); }
    h.run(0.6); expect(h.client(0).phase).toBe('won'); expect(h.client(1).result!.rows.map((r) => r.dealt).reduce((a, b) => a + b, 0)).toBeGreaterThan(0.9); h.run(8); expect(h.den.still).toBe(true); const { e } = h.den.state(); h.run(3); expect(h.den.state().e).toBe(e);
    for (const k of [0, 1]) h.client(k).again(); h.run(PARTY.count + 1.5); expect(h.client(0).phase).toBe('fight'); expect(h.den.state().hp).toBeGreaterThan(h.den.maxHp * 0.7); h.dispose();
  });
});

describe('iddialar sınırlıdır', () => {
  it('alanın dışını ve gelecekteki saati söyleyen duruşa inanılmaz; duruşu olmayanın vuruşu sayılmaz', async () => {
    const h = new Hall(), den = new Den(1, h.land), p = { v: [0, 0, 0] as [number, number, number], r: [0, 0, 0] as [number, number, number], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0, hp: 1, w: 0 }; let now = 10;
    den.summon('frost-stag'); await vi.waitFor(() => { expect(den.ready).toBe(true); }, 5000); den.field(0, true, true); den.rally(1); for (let i = 0; i < 300; i++) den.step(now += STEP, 'count'); for (let i = 0; i < 30; i++) den.step(now += STEP, 'fight');
    expect(den.take(0, blow(90))).toBe(0); const [x, y, z] = den.state().p;
    expect(den.hear(0, { t: now, p: [x + 200, y, z], ...p }, now)).toBe(false); expect(den.hear(0, { t: now, p: [x, y + 500, z], ...p }, now)).toBe(false); expect(den.hear(0, { t: now + 5, p: [x + 9, y, z], ...p }, now)).toBe(false); expect(den.hear(0, { t: now, p: [x + 9, y, z], ...p }, now)).toBe(true);
    const lost = den.take(0, blow(90)); expect(lost).toBeGreaterThan(0); expect(lost).toBeLessThanOrEqual((90 / heftOf(1)) * 2); den.dispose();
  });
  it('takılan sunucu en çok çeyrek saniye yakalar', async () => {
    const h = new Hall(), den = new Den(1, h.land); let now = 10; den.summon('frost-stag'); await vi.waitFor(() => { expect(den.ready).toBe(true); }, 5000); den.step(now, 'count'); den.step(now += STEP * 2, 'count'); const { e } = den.state(); den.step(now += 30, 'count'); expect(den.state().e - e).toBeLessThan(0.4); expect(den.state().t).toBeCloseTo(now, 1); den.dispose();
  });
  it('oda sınırı dolunca yeni oda açılmaz; silinen odanın ini bırakılır', () => {
    let now = 5, gone = 0; const den = { dispose: () => { gone++; }, field() {}, step() {}, broken: false, still: true, ready: false } as unknown as Shape, rng = createRng(2), hub = coopHub(() => rng.next(), () => now, 1, () => den), said: string[][] = [[], []];
    const doors = said.map((s) => hub.accept((t) => s.push(t), () => undefined)), hello = JSON.stringify({ k: 'join', v: VERSION, code: '', name: 'Ada', key: '', kind: 'cliff-crane' }); for (const d of doors) d.message(hello);
    expect(said[0]![0]).toContain('"k":"room"'); expect(said[0]!.join()).toContain('"kind":"cliff-crane"'); expect(said[1]!.join()).toContain('busy'); doors[0]!.close(); now += 60; hub.tick(); expect(hub.size.rooms).toBe(0); expect(gone).toBe(1);
  });
  it('koruyucusu hata veren oda kapanır, komşusu sürer', () => {
    let now = 5; const make = (): Shape & { broken: boolean } => ({ dispose() {}, field() {}, step() {}, broken: false, still: true, ready: false }) as unknown as Shape & { broken: boolean }, dens: ReturnType<typeof make>[] = [], rng = createRng(2), hub = coopHub(() => rng.next(), () => now, 4, () => { const d = make(); dens.push(d); return d; }), said: string[][] = [[], []];
    for (const s of said) hub.accept((t) => s.push(t), () => undefined).message(JSON.stringify({ k: 'join', v: VERSION, code: '', name: 'Ada', key: '' })); dens[0]!.broken = true; hub.tick(); now += 2; hub.tick(); expect(said[0]!.join()).toContain('closed'); expect(said[1]!.join()).not.toContain('closed');
  });
});
