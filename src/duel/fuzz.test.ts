import { expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { CALM, type MemoryWire } from '../net/memory';
import { ROWS } from './balance';
import type { DuelClient } from './client';
import type { ServerMsg, Stamp } from './protocol';
import { MATCH, SEATS, type Seat } from './rules';
import { Trial } from './wire.testkit';

const SEEDS = 2000, STEPS = 12, PULSE = .125, IDLE = 8;
const MOVES = ['staff-shot', 'staff-fire', 'staff-frost', 'staff-wind', 'dodge', 'cut', 'drop', 'bad', 'echo'] as const;
type Move = typeof MOVES[number];
type Fault = 'çift' | 'eski' | 'yetki' | 'can' | 'tur' | 'sonuç';
interface Op { i: Seat; move: Move; repeat: boolean; roll: boolean; delay: number; jitter: number }
function script(seed: number): Op[] {
  const rng = createRng(seed);
  return Array.from({ length: STEPS }, () => ({
    i: rng.next() < .5 ? 0 : 1, move: MOVES[Math.floor(rng.next() * MOVES.length)]!,
    repeat: rng.next() < .4, roll: rng.next() < .5, delay: rng.range(.01, .13), jitter: rng.range(0, .07),
  }));
}

const fail = (rule: Fault): never => { throw Error(rule); };

/** İki yönde aynı paketi çoğaltır. İlk atış ve ilk hakem kararı sonraki tura da taşınır. */
class Noise {
  repeat = false;
  private oldCast = '';
  oldSpell = '';
  oldHit = '';
  private wire!: MemoryWire;
  plug(w: MemoryWire): void {
    this.wire = w;
    for (const end of [w.a, w.b]) {
      const send = end.send.bind(end);
      end.send = text => {
        if (text.startsWith('{"k":"cast"') && end === w.a) this.oldCast ||= text;
        if (text.startsWith('{"k":"cast"') && end === w.b) this.oldSpell ||= text;
        if (text.startsWith('{"k":"struck"') && end === w.b) this.oldHit ||= text;
        send(text); if (this.repeat) send(text);
      };
    }
  }
  echo(): void {
    if (this.oldCast) this.wire.a.send(this.oldCast);
    if (this.oldSpell) this.wire.b.send(this.oldSpell);
    if (this.oldHit) this.wire.b.send(this.oldHit);
  }
  bad(): void {
    const { a, b } = this.wire;
    a.send('{"k":"struck","hp":0}'); b.send('null'); b.send('{"k":"match","hp":[]}'); b.send('{');
  }
}

/** İstemcinin her can yazımında o anda teslim edilen hakem kararını kontrol eder. */
function watch(c: DuelClient, w: MemoryWire, hits: Set<string>, casts: Set<number>): void {
  let decision: ServerMsg | undefined;
  const listen = w.a.listen.bind(w.a);
  w.a.listen = on => listen({ close: on.close, message(text) {
    if (text.startsWith('{"k":"struck"') || text.startsWith('{"k":"match"')) decision = JSON.parse(text);
    try { on.message(text); } finally { decision = undefined; }
  } });
  const guard = () => {
    c.view.hp = new Proxy(c.view.hp, { set(hp, key, value) {
      if (value < hp[Number(key)] && !(decision?.k === 'struck' && decision.seat === Number(key) && decision.hp === value)) fail('yetki');
      return Reflect.set(hp, key, value);
    } });
  };
  c.events = {
    match(view) { if (decision?.k !== 'match' || String(view.hp) !== String(decision.hp)) fail('yetki'); guard(); },
    struck(m) {
      const key = m.seat + '/' + m.n;
      if (hits.has(key)) fail('çift');
      hits.add(key);
    },
    cast(m) { if (casts.has(m.n)) fail('eski'); casts.add(m.n); },
  };
}

function run(seed: number, ops: Op[], fault?: Fault): void {
  const t = new Trial(seed), [a, b] = t.clients, noise = [new Noise(), new Noise()];
  const hits = [new Set<string>(), new Set<string>()], casts = [new Set<number>(), new Set<number>()];
  const plug = (i: Seat, w: MemoryWire) => {
    noise[i].plug(w); watch(t.clients[i], w, hits[i], casts[i]);
  };
  t.beforeJoin = plug; t.start();
  const step = (count: number) => { for (let k = 0; k < count; k++) { t.place(); t.step(PULSE); } };
  const heal = () => {
    for (const i of SEATS) { t.wires[i].weather = CALM; noise[i].repeat = false; }
    step(6);
  };
  // Bozuk paketler yeniden gönderilirken hat sessizlikte de kapanabilir.
  const recover = () => {
    for (const i of SEATS) if (!t.wires[i].a.open) {
      t.seat(i); heal(); t.step(MATCH.count); step(3);
    }
  };
  const check = () => {
    if (!a.inRoom || !b.inRoom || String(a.view.hp) !== String(b.view.hp)) fail('can');
    if (a.view.round !== b.view.round || a.view.phase !== b.view.phase) fail('tur');
    if (a.view.winner !== b.view.winner || a.view.end !== b.view.end || a.view.last !== b.view.last || String(a.view.wins) !== String(b.view.wins)) fail('sonuç');
  };
  const fire = (i: Seat, id: string) => {
    const n = t.cast(i, id); step(Math.ceil(ROWS[id]!.impactAt / PULSE) + 1);
    t.clients[i].claim(n, .6); step(3);
  };
  step(2); noise[0].repeat = noise[1].repeat = true;
  fire(0, 'staff-shot'); heal();
  if (!hits[1].size) throw Error('ilk vuruş eksik');
  const faultyReplay = (text: string) => {
    const m = JSON.parse(text) as ServerMsg & Stamp;
    t.wires[1].b.send(JSON.stringify({ ...m, epoch: b.view.round, seq: 999_999 }));
    t.step(PULSE);
  };
  if (fault === 'çift') faultyReplay(noise[1].oldHit);
  if (fault === 'yetki') b.view.hp[1]--;
  for (const op of ops) {
    const { i, move, delay, jitter, roll, repeat } = op, c = t.clients[i], w = t.wires[i];
    w.weather = { delay, jitter, loss: .02 }; noise[i].repeat = repeat;
    switch (move) {
      case 'cut':
        w.a.close(); step(roll ? 6 : 2);
        t.seat(i); step(3); heal(); t.step(MATCH.count); step(3); break;
      case 'dodge': c.dodge(roll); break;
      case 'drop': c.drop(t.cast(i, 'staff-fire')); break;
      case 'bad': noise[i].bad(); break;
      case 'echo': noise[i].echo(); break;
      default: if (roll) t.clients[1 - i].dodge(false); fire(i, move);
    }
    step(2);
    // Dördüncü bozuk pakette kapı hattı keser. O koltuk da yeniden bağlanır.
    recover();
  }
  heal(); recover(); check();
  // Boş saniyeleri toplu geç, her iki koltuğun nabzı sürsün.
  for (let round = 0; round < MATCH.mostRounds && a.view.phase !== 'done'; round++) {
    for (let k = 0; k <= Math.ceil(MATCH.fight / IDLE) && a.view.phase === 'fight'; k++) t.step(IDLE);
    if (a.view.phase !== 'rest') break;
    t.step(MATCH.rest + PULSE); t.step(MATCH.count + PULSE); step(2);
    for (const n of noise) n.echo();
    step(2);
    if (fault === 'eski') faultyReplay(noise[1].oldSpell);
    fire((seed % 2) as Seat, 'staff-shot');
  }
  t.step(2); t.step(.1);
  if (a.view.phase !== 'done') throw Error('maç bitmedi');
  if (fault === 'can') b.view.hp[1]++;
  if (fault === 'tur') b.view.round++;
  if (fault === 'sonuç') b.view.winner = a.view.winner === 1 ? 0 : 1;
  check();
}

/** Aynı hatayı veren adımları tutarak yarılama, sonra tek tek eleme. */
function shrink(seed: number, list: Op[], why: string): Op[] {
  for (let n = list.length; n; n = Math.floor(n / 2)) {
    for (let i = 0; i + n <= list.length;) {
      const less = list.slice(0, i).concat(list.slice(i + n));
      try { run(seed, less); } catch (e) { if (String(e) === why) { list = less; continue; } }
      i++;
    }
  }
  return list;
}

it('bozuk hat düzeldikten sonra iki ekran aynı karara varır', () => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const ops = script(seed);
    try { run(seed, ops); } catch (e) {
      throw Error('tohum ' + seed + ' ' + String(e) + ' ' + JSON.stringify(shrink(seed, ops, String(e))), { cause: e });
    }
  }
}, 180_000);

it.each(['çift', 'eski', 'yetki', 'can', 'tur', 'sonuç'] as const)('bozuk eş yakalanır • %s', fault => {
  expect(() => run(1, [], fault)).toThrow(fault);
});
