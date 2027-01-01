import { describe, expect, it } from 'vitest';
import type { Weapon } from '../contracts';
import { createRng } from '../core/rng';
import { MemoryWire, type Weather } from '../net/memory';
import { BLOWS, ROWS } from './balance';
import { DuelClient, type DuelEvents } from './client';
import { HUB, Hub } from './hub';
import { SEAL_FROM } from './judge';
import { VERSION, cleanCode, cleanName, isCode, parseClient, type ServerMsg, type Triple } from './protocol';
import { MATCH } from './rules';
import { Track } from './track';

const STEP = 1 / 60;
/** İki istemci, oda ve iki bellek hattı; hepsi tek saatte yürür. */
class Table {
  now = 100;
  readonly random = createRng(7);
  readonly hub = new Hub(() => this.random.next(), () => this.now);
  readonly wires: MemoryWire[] = [];
  readonly clients: DuelClient[] = [];
  readonly at: Triple[] = [[0, 0, 6], [0, 0, -6]];
  constructor(readonly weather: Weather) {}
  wire(): MemoryWire {
    const w = new MemoryWire(() => this.random.next(), this.weather); w.now = this.now; this.wires.push(w);
    const door = this.hub.accept((t) => w.b.send(t), () => w.b.close()); w.b.listen(door); return w;
  }
  seat(code: string, name: string, events: DuelEvents = {}): DuelClient { const c = new DuelClient(); c.events = events; this.clients.push(c); c.join(this.wire().a, code, name, this.now); return c; }
  run(seconds: number, each?: () => void): void {
    for (let k = 0; k < Math.round(seconds / STEP); k++) {
      this.now += STEP; for (const w of this.wires) w.advance(this.now); this.hub.tick();
      this.clients.forEach((c, i) => { c.update(this.now, STEP); if (c.due) c.pose({ p: this.at[i]!, v: [0, 0, 0], r: [0, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0 }); });
      each?.();
    }
  }
  fight(a: DuelEvents = {}, b: DuelEvents = {}, weapon: Weapon = 'staff'): [DuelClient, DuelClient] {
    const one = this.seat('', 'Ada', a); this.run(0.6); const two = this.seat(one.code, 'Deniz', b); this.run(0.6);
    one.wear({ ...one.gear, weapon, element: 'frost' }, true); two.wear(two.gear, true); this.run(0.6 + MATCH.count); for (let k = 0; k < 20 && two.view.phase !== 'fight'; k++) this.run(0.1);
    this.run(0.2); return [one, two];
  }
  spell(c: DuelClient, id: string, from = this.at[0]!, to = this.at[1]!): number { const far = Math.hypot(to[0] - from[0], to[2] - from[2]) || 1; return c.cast({ id, seed: 5, o: from, a: to, d: [(to[0] - from[0]) / far, 0, (to[2] - from[2]) / far], pw: 1 }); }
}
const BAD: Weather = { delay: 0.09, jitter: 0.02, loss: 0.02 }, NEAR: Weather = { delay: 0.03, jitter: 0, loss: 0 };

describe('iletiler', () => {
  it('ad ve kod temizlenir', () => {
    expect(cleanName('  Gökçe<b>  Çığ  uzun ad ')).toBe('Gökçeb Çığ u'); expect([...cleanName('a'.repeat(40))].length).toBe(12); expect(cleanName('\u202e\u0000')).toBe('');
    expect(cleanCode('ab-c1 dxq')).toBe('ABCDX'); expect(isCode('ABCDX')).toBe(true); expect(isCode('ABIDX')).toBe(false);
  });
  it('bozuk biçim geçmez, fazla alan atılır', () => {
    for (const bad of ['', '7', '[]', '{"k":"toString"}', '{"k":"pose","t":1}', '{"k":"cast","n":1,"id":"constructor"}', JSON.stringify({ k: 'claim', n: 1, share: 1e999, t: 0 }), `{"k":"ping","t":1,"x":"${'a'.repeat(900)}"}`]) expect(parseClient(bad)).toBeNull();
    expect(parseClient('{"k":"ping","t":1,"x":2}')).toEqual({ k: 'ping', t: 1 });
  });
});

describe('oda kapısı', () => {
  const knock = (table: Table) => { const got: ServerMsg[] = []; let shut = false; const door = table.hub.accept((t) => got.push(JSON.parse(t) as ServerMsg), () => { shut = true; }); return { got, door, say: (m: object) => door.message(JSON.stringify(m)), get shut() { return shut; } }; };
  const join = { k: 'join', v: VERSION, code: '', name: 'Ada', key: '' };
  it('eski sürüm, olmayan oda ve üçüncü kişi giremez', () => {
    const t = new Table(NEAR), old = knock(t), lost = knock(t), host = knock(t), b = knock(t), c = knock(t);
    old.say({ ...join, v: VERSION + 1 }); expect(old.got[0]).toEqual({ k: 'no', why: 'version' }); expect(old.shut).toBe(true);
    lost.say({ ...join, code: 'ABCDE' }); expect(lost.got[0]).toEqual({ k: 'no', why: 'missing' });
    host.say(join); const room = host.got[0] as Extract<ServerMsg, { k: 'room' }>; expect(isCode(room.code)).toBe(true);
    b.say({ ...join, code: room.code }); c.say({ ...join, code: room.code }); expect(c.got[0]).toEqual({ k: 'no', why: 'full' });
  });
  it('seli ve üst üste bozuk iletiyi keser', () => {
    const t = new Table(NEAR), flood = knock(t), junk = knock(t); flood.say(join);
    for (let i = 0; i < HUB.burst + 5; i++) flood.say({ k: 'ping', t: 1 }); expect(flood.shut).toBe(true); expect(flood.got.at(-1)).toEqual({ k: 'no', why: 'rate' });
    for (let i = 0; i < HUB.faults; i++) junk.door.message('çöp'); expect(junk.shut).toBe(true);
  });
  it('oda sayısı sınırlı, boş oda ve susan hat silinir', () => {
    const t = new Table(NEAR), all = Array.from({ length: HUB.rooms + 1 }, () => { const g = knock(t); g.say(join); return g; });
    expect(all.at(-1)!.got[0]).toEqual({ k: 'no', why: 'busy' }); expect(new Set(all.slice(0, -1).map((g) => (g.got[0] as { code: string }).code)).size).toBe(HUB.rooms);
    t.now += HUB.silence + 1; t.hub.tick(); expect(t.hub.size.guests).toBe(0); t.now += HUB.empty + 1; t.hub.tick(); expect(t.hub.size.rooms).toBe(0);
  });
});

describe('adil vuruş', () => {
  it('uzakta kalan, erken ve fazla paylı bildirim sayılmaz', () => {
    const t = new Table(NEAR), [a, b] = t.fight(); expect(a.view.phase).toBe('fight');
    const n = t.spell(a, 'staff-frost'); a.claim(n, 1); t.run(0.3); expect(b.hp).toBe(100);
    t.run(ROWS['staff-frost']!.impactAt); a.claim(n, 1); a.claim(n, 1); a.claim(n, 1); t.run(0.9);
    const { hp } = b; expect(hp).toBeGreaterThan(100 - BLOWS['staff-frost']!.damage * 1.13); expect(hp).toBeLessThan(100); expect(a.foeHp).toBe(hp);
    t.at[1] = [20, 0, 20]; t.run(1.2); const far = t.spell(a, 'staff-shot', t.at[0]!, [0, 0, -6]); t.run(0.6); a.claim(far, 1); t.run(0.8); expect(b.hp).toBe(hp);
  });
  it('bekleme, mana ve başka silah denetlenir', () => {
    const denied: number[] = [], t = new Table(NEAR), [a] = t.fight({ deny: (n) => denied.push(n) });
    const first = t.spell(a, 'staff-storm'), again = t.spell(a, 'staff-storm'), sword = t.spell(a, 'sword-fire'), seal = t.spell(a, 'staff-seal'); t.run(0.3);
    expect(denied).toEqual([again, sword, seal]); expect(denied).not.toContain(first);
  });
  it('dürüst atış geri çevrilmez: dolu mühür manasız açılır, rakibin izi tepkimeye girer; ikinci kademe hep birlikte dinlenir', () => {
    const denied: number[] = [], t = new Table(NEAR), [a, b] = t.fight({ deny: (n) => denied.push(n) }, {}, 'sword'); t.at[0] = [0, 0, 1]; t.at[1] = [0, 0, -2]; t.run(0.5); t.spell(b, 'staff-storm', t.at[1], t.at[0]); t.run(0.5);
    t.spell(a, 'sword-fire'); t.run(1); t.spell(a, 'fire-storm', t.at[1], t.at[1]); t.run(0.5); expect(denied).toEqual([]);
    t.spell(a, 'sword-frost-2'); t.run(4); const soon = t.spell(a, 'sword-wind-2'); t.run(0.5); expect(denied).toEqual([soon]);
    t.run(SEAL_FROM - 6); t.spell(a, 'sword-storm-2'); t.spell(a, 'sword-wind'); t.spell(a, 'sword-frost'); t.run(0.5); t.spell(a, 'sword-seal'); t.run(0.5); expect(denied).toEqual([soon]);
  });
  it('kaçışla bozulan büyünün manası döner, atış vuramaz ve karşıda söner; inmiş büyü bozulmaz', () => {
    const denied: number[] = [], dropped: number[] = [], t = new Table(NEAR), [a, b] = t.fight({ deny: (n) => denied.push(n) }, { drop: (n) => dropped.push(n) }, 'bow');
    const lost = t.spell(a, 'bow-storm'); t.run(0.1); a.drop(lost); t.run(0.1); const next = t.spell(a, 'bow-fire'); t.run(ROWS['bow-fire']!.impactAt + 0.2); a.claim(lost, 1); a.drop(next); t.run(1);
    expect(denied).toEqual([]); expect(dropped).toEqual([lost]); expect(b.hp).toBe(100);
  });
  it('asa kaçışta sönmez ve hakem manasını iade etmez', () => {
    const denied: number[] = [], dropped: number[] = [], t = new Table(NEAR);
    const [a, b] = t.fight({ deny: n => denied.push(n) }, { drop: n => dropped.push(n) });
    const n = t.spell(a, 'staff-storm'); a.dodge(false); a.drop(n);
    t.spell(a, 'staff-fire'); const short = t.spell(a, 'staff-frost');
    t.run(ROWS['staff-storm']!.impactAt); a.claim(n, 1); t.run(1);
    expect(dropped).toEqual([]); expect(denied).toEqual([short]); expect(b.hp).toBeLessThan(100);
  });
  it('hakem çemberi avın yolunda yürütür: koşan vurulur, çok hızlı kaçan vurulmaz, hortum geç yetişir', () => {
    const struck = (id: string, speed: number, stop: number, claimAt: number): boolean => {
      const t = new Table(NEAR), [a, b] = t.fight(), n = t.spell(a, id), start = t.now;
      t.run(claimAt, () => { t.at[1]![0] = Math.min(t.now - start, stop) * speed; });
      a.claim(n, .5); t.run(1); return b.hp < 100;
    };
    const landing = ROWS['staff-fire']!.impactAt;
    expect(struck('staff-fire', 10.5, landing, landing + .55)).toBe(true);
    expect(struck('staff-fire', 30, landing, landing + .05)).toBe(false);
    expect(struck('staff-fire', 30, 1, 2.6)).toBe(false);
    expect(struck('staff-wind', 30, 1, 2.6)).toBe(true);
  });
  it('hareketli av çember inerken atılırsa kurtulur', () => {
    let dodged = 0;
    const t = new Table({ ...NEAR, delay: .15 }), [a, b] = t.fight({ dodged: () => dodged++ });
    const n = t.spell(a, 'staff-fire'), start = t.now;
    t.run(ROWS['staff-fire']!.impactAt - .1, () => { t.at[1]![0] = (t.now - start) * 9; });
    b.dodge(false); t.run(.1); a.claim(n, 1); t.run(1);
    expect(dodged).toBe(1); expect(b.hp).toBe(100);
  });
  it('kaçınma vurulanın ekranındaki ana göre sayılır', () => {
    for (const [late, saved] of [[0.12, true], [0, false]] as const) {
      let dodged = 0; const t = new Table(BAD), [a, b] = t.fight({ dodged: () => dodged++ }, { cast: (c) => b.seen(c.n, late) });
      const { impactAt } = ROWS['staff-fire']!, n = t.spell(a, 'staff-fire'), from = t.now; let claimed = false, rolled = false;
      // Atanın ekranında vuruş `impactAt`te; vurulanınkinde `late` kadar sonra ve atılma onun ekranındaki andan hemen önce.
      t.run(impactAt + 1.4, () => { if (!claimed && t.now - from >= impactAt + 0.02) { claimed = true; a.claim(n, 1); } if (!rolled && t.now - from >= impactAt + 0.1) { rolled = true; b.dodge(false); } });
      expect(dodged).toBe(saved ? 1 : 0); expect(b.hp < 100).toBe(!saved);
    }
  });
  it('kopan aynı anahtarla döner, canlar durur; dönmezse rakip kazanır', () => {
    const t = new Table(NEAR), [a, b] = t.fight(), n = t.spell(a, 'staff-frost'); t.run(0.9); a.claim(n, 1); t.run(0.8); const { hp } = b, { code } = b;
    t.wires[1]!.a.close(); t.run(1); expect(a.view.phase).toBe('pause'); b.join(t.wire().a, code, 'Deniz', t.now); t.run(1); expect(b.view.phase).toBe('count'); expect(b.hp).toBe(hp); expect(b.seat).toBe(1);
    t.run(MATCH.count + 0.2); expect(a.view.phase).toBe('fight'); b.leave(); t.run(MATCH.wait + 1); expect(a.view).toMatchObject({ phase: 'done', winner: 0, end: 'left' });
  });
});

describe('rakibin yolu', () => {
  it('kötü hatta bile sıçramaz ve yolu izler', () => {
    const rng = createRng(3), wire = new MemoryWire(() => rng.next(), { delay: 0.12, jitter: 0.03, loss: 0.02 }), track = new Track(), SPEED = 6.8, R = 7;
    const place = (t: number): Triple => [Math.cos((t * SPEED) / R) * R, 0, Math.sin((t * SPEED) / R) * R], speed = (t: number): Triple => [-Math.sin((t * SPEED) / R) * SPEED, 0, Math.cos((t * SPEED) / R) * SPEED];
    wire.b.listen({ message: (x) => track.push(JSON.parse(x), wire.now), close: () => undefined });
    let last: Triple | null = null, most = 0, off = 0, count = 0;
    for (let k = 0; k < 60 * 40; k++) {
      const t = k * STEP; if (k % 2 === 0) wire.a.send(JSON.stringify({ t, p: place(t), v: speed(t), r: [0, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0 })); wire.advance(t); if (!track.known) continue;
      const { p } = track.sample(t, STEP), want = place(track.seen.t); if (last && t > 1) { most = Math.max(most, Math.hypot(p[0] - last[0], p[2] - last[2]) / STEP); off += Math.hypot(p[0] - want[0], p[2] - want[2]); count++; } last = [...p];
    }
    expect(wire.lost).toBeGreaterThan(10); expect(most).toBeLessThan(SPEED * 2.2); expect(off / count).toBeLessThan(0.25);
  });
});
