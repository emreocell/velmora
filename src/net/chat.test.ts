/** Oda sohbeti: söz temizliği, hız, dağıtım ve üç oyunun ortak kapısı. */
import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { CoopClient } from '../birlikte/client';
import { house } from '../birlikte/room';
import { Stub } from '../birlikte/wire.testkit';
import * as coop from '../birlikte/protocol';
import { DuelClient } from '../duel/client';
import { Hub } from '../duel/hub';
import * as duel from '../duel/protocol';
import { TeamClient } from '../takim/client';
import { teamHub } from '../takim/hub';
import * as team from '../takim/protocol';
import { SAY, cleanSay } from './chat';
import { Gate, type Door } from './hub';
import { MemoryWire } from './memory';

const STEP = 1 / 30;
interface Hall { accept(send: (t: string) => void, shut: () => void): Door; tick(): void }
type Guest = DuelClient | TeamClient | CoopClient;

/** Kapı, hatlar ve istemciler tek saatte. */
function hall(open: (random: () => number, clock: () => number) => Hall, make: () => Guest) {
  const rng = createRng(3), wires: MemoryWire[] = [], people: Guest[] = []; let now = 50;
  const gate = open(() => rng.next(), () => now);
  const run = (seconds: number): void => { for (let i = 0; i < seconds / STEP; i++) { now += STEP; for (const w of wires) w.advance(now); gate.tick(); for (const p of people) p.update(now, STEP); } };
  const seat = (code: string, name: string): Guest => {
    const w = new MemoryWire(() => rng.next(), { delay: 0.02, jitter: 0, loss: 0 }), p = make(); w.now = now; wires.push(w); people.push(p);
    w.b.listen(gate.accept((t) => w.b.send(t), () => w.b.close())); p.join(w.a, code, name, now); run(0.4); return p;
  };
  const raw = () => { const got: Record<string, unknown>[] = []; const door = gate.accept((t) => got.push(JSON.parse(t) as Record<string, unknown>), () => undefined); return { got, say: (m: object) => door.message(JSON.stringify(m)) }; };
  return { run, seat, raw };
}
const GAMES: [string, () => ReturnType<typeof hall>][] = [
  ['düello', () => hall((r, c) => new Hub(r, c), () => new DuelClient())],
  ['takım', () => hall((r, c) => teamHub(r, c), () => new TeamClient())],
  ['boss', () => hall((r, c) => new Gate(r, c, house(new Stub(c))), () => new CoopClient())],
];
const said = (p: Guest): string[] => p.talk.lines.map((l) => `${l.mine ? 'ben' : l.name}: ${l.text}`);

describe('sözün temizliği', () => {
  it('görünmeyen ve yön değiştiren işaretler silinir, boşluk toplanır, boy sınırlıdır', () => {
    expect(cleanSay('  selam\n\n  nasıl\tsın ')).toBe('selam nasıl sın'); expect(cleanSay('\u202e\u0000\u200b')).toBe(''); expect(cleanSay('a\u202eb')).toBe('ab');
    expect(cleanSay('Çığ 🙂 <b>ok</b>')).toBe('Çığ 🙂 <b>ok</b>'); expect([...cleanSay('🙂'.repeat(400))].length).toBe(SAY.most);
    expect(cleanSay('z' + '\u0335'.repeat(60)).length).toBeLessThan(6); expect(cleanSay('\ud800')).toBe('');
  });
  it('en uzun söz üç oyunun da ileti sınırına sığar', () => {
    for (const text of ['🙂'.repeat(SAY.most), '"\\'.repeat(SAY.most / 2)]) {
      const m = JSON.stringify({ k: 'say', text, line: 9_999_999, seq: 9_999_999, epoch: 9_999_999 });
      for (const { MAX_BYTES, parseClient } of [duel, team, coop]) { expect(new TextEncoder().encode(m).length).toBeLessThanOrEqual(MAX_BYTES); expect(parseClient(m)).toMatchObject({ k: 'say', text }); }
      const back = JSON.stringify({ k: 'say', from: 3, name: 'Gökçe Çığ Ab', text, line: 1, seq: 1, epoch: 1 });
      for (const { parseServer } of [duel, team, coop]) expect(parseServer(back)).toMatchObject({ text });
    }
  });
  it('bozuk söz geçmez', () => {
    for (const bad of [{ k: 'say' }, { k: 'say', text: 7 }, { k: 'say', text: ' \u200b ' }]) for (const { parseClient } of [duel, team, coop]) expect(parseClient(JSON.stringify(bad))).toBeNull();
    for (const bad of [{ from: -1, name: 'Ada', text: 'a' }, { from: 0, name: '<b>', text: 'a' }, { from: 0, name: 'Ada', text: '' }]) for (const { parseServer } of [duel, team, coop]) expect(parseServer(JSON.stringify({ k: 'say', line: 1, seq: 1, epoch: 0, ...bad }))).toBeNull();
  });
});

describe.each(GAMES)('%s odasında', (_name, open) => {
  it('söz odadaki herkese gider, yazan kendininkini tanır, başka oda duymaz', () => {
    const { seat, run } = open(), a = seat('', 'Ada'), b = seat(a.code, 'Deniz'), other = seat('', 'Ege');
    expect(a.say('  selam  ')).toBe(true); run(0.3); expect(b.say('merhaba!')).toBe(true); run(0.3);
    expect(said(a)).toEqual(['ben: selam', 'Deniz: merhaba!']); expect(said(b)).toEqual(['Ada: selam', 'ben: merhaba!']); expect(said(other)).toEqual([]);
  });
  it('susturulan duyulmaz; odadan çıkınca yazılanlar ve susturma unutulur', () => {
    const { seat, run } = open(), a = seat('', 'Ada'), b = seat(a.code, 'Deniz');
    b.say('bir'); a.say('iki'); run(0.3); a.talk.mute(true); expect(said(a)).toEqual(['ben: iki']); b.say('üç'); run(0.3); expect(said(a)).toEqual(['ben: iki']);
    a.talk.mute(false); b.say('dört'); run(0.3); expect(said(a)).toEqual(['ben: iki', 'Deniz: dört']);
    a.talk.mute(true); a.leave(); expect(said(a)).toEqual([]); expect(a.talk.muted).toBe(false); expect(a.say('boşluğa')).toBe(false);
  });
  it('peş peşe yazan bekletilir; oda yavaş kalır ama hat kapanmaz', () => {
    const { seat, run } = open(), a = seat('', 'Ada'), b = seat(a.code, 'Deniz');
    const sent = Array.from({ length: 12 }, (_, i) => a.say(`söz ${i}`)).filter(Boolean).length; run(0.3);
    expect(sent).toBeGreaterThan(1); expect(sent).toBeLessThan(SAY.burst); expect(b.talk.lines.length).toBe(sent); run(SAY.every + 0.1); expect(a.say('yeniden')).toBe(true); run(0.3); expect(b.talk.lines.length).toBe(sent + 1); expect(a.inRoom).toBe(true);
  });
});

it('kapı, hız sınırını dinlemeyen istemciyi de susturur ve adı kendisi yazar', () => {
  const { seat, raw, run } = GAMES[0]![1](), a = seat('', 'Ada'), rude = raw();
  rude.say({ k: 'join', v: duel.VERSION, code: a.code, name: 'Kaba', key: '' }); const { line, epoch } = rude.got[0] as { line: number; epoch: number };
  for (let i = 1; i <= 30; i++) rude.say({ k: 'say', text: `s${i}`, name: 'Ada', from: 0, line, seq: i, epoch }); run(0.3);
  expect(said(a)).toEqual(Array.from({ length: SAY.burst }, (_, i) => `Kaba: s${i + 1}`));
});
it('maç başlarken yolda olan söz kaybolmaz', () => {
  const { seat, raw, run } = GAMES[0]![1](), a = seat('', 'Ada'), b = raw();
  b.say({ k: 'join', v: duel.VERSION, code: a.code, name: 'Deniz', key: '' }); const { line, epoch } = b.got[0] as { line: number; epoch: number };
  a.wear((a as DuelClient).gear, true); run(0.2); b.say({ k: 'gear', gear: duel.DEFAULT_GEAR, ready: true, rev: 1, line, seq: 1, epoch }); run(0.2); expect((a as DuelClient).view.phase).toBe('count');
  b.say({ k: 'say', text: 'bol şans', line, seq: 2, epoch }); run(0.2); expect(said(a)).toEqual(['Deniz: bol şans']);
});
