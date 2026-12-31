import { afterEach, describe, expect, it } from 'vitest';
import { LETTERS } from '../protocol';
import type { GameId } from '../../salon/protocol';
import type { Match, Seat } from '../rules';
import { mostRounds } from '../terms';
import { World, type Person } from './world.testkit';

const worlds: World[] = [];
afterEach(() => { for (const w of worlds.splice(0)) for (const p of w.people) { p.session.leave(); p.meet.salon.close(); } });
const NAMES = ['Ada', 'Deniz', 'Kuzey', 'Mavi'];
/** Dört kişi koda girer, hazır olur, kura çekilir. */
async function seated(): Promise<{ w: World; at(name: string): Person }> {
  const w = new World(); worlds.push(w); for (const n of NAMES) w.add(n); await w.run(0.5); const [first, ...others] = w.people as [Person, ...Person[]];
  first.meet.setUp({ arena: 'halka', arms: 3, fly: true, life: 1, wins: 1 }, 'open', ''); await w.run(0.3); const { code } = first.meet.salon.view.cup!; expect([...code].every((c) => LETTERS.includes(c))).toBe(true);
  for (const p of others) p.meet.join({ code }); await w.run(0.3); expect(first.meet.salon.view.cup!.players.map((p) => p.name)).toEqual(NAMES); for (const p of w.people) { expect(p.meet.page).toBe('cup'); p.meet.salon.ready(true); }
  await w.run(0.3); expect(first.meet.salon.view.cup!.phase).toBe('semi'); return { w, at: (name) => w.people.find((p) => p.name === name)! };
}
const cupOf = (w: World) => w.people[0]!.meet.salon.view.cup!;
const nameOf = (w: World, i: number): string => cupOf(w).players[i]!.name;
const game = (w: World, id: GameId) => cupOf(w).games.find((g) => g.id === id)!;
const met = (p: Person): boolean => p.session.client.rival?.present === true && p.meet.tour.duty?.state === 'playing';
const pair = (w: World, at: (n: string) => Person, id: GameId): [Person, Person] => game(w, id).seats.map((s) => at(nameOf(w, s))) as [Person, Person];
/** Hakemin defteri; odayı açanın sekmesindedir. */
const book = (p: Person): Match => [...(p.session as unknown as { host: { hub: { rooms: Map<string, { room: { match: Match } }> } } }).host.hub.rooms.values()][0]!.room.match;
const fight = async (w: World, a: Person, b: Person): Promise<Person> => {
  await w.until(() => met(a) && met(b)); for (const p of [a, b]) p.session.wear(p.session.client.gear, true); await w.until(() => a.session.client.view.phase === 'fight' && b.session.client.view.phase === 'fight'); return a.session.hosting ? a : b;
};
/** Maç oynanır, `loser`in canı biter; `null` ise ikisi birden düşer. */
async function play(w: World, a: Person, b: Person, loser: Person | null): Promise<void> {
  const host = await fight(w, a, b), { fighters } = book(host); if (loser === null) book(host).round = mostRounds({ arena: 'halka', arms: 3, fly: true, life: 1, wins: 1 }); for (const p of [a, b]) if (loser === null || p === loser) fighters[p.session.client.seat as Seat].hp = 0; (book(host) as unknown as { fallAt: number }).fallAt = 0; await w.until(() => a.session.client.view.phase === 'done' && b.session.client.view.phase === 'done');
}

describe('turnuva', () => {
  it('dört kişi kuradan kapanışa: iki yarı final, final ve üçüncülük', async () => {
    const { w, at } = await seated(), a = pair(w, at, 's0'), b = pair(w, at, 's1'); expect(new Set([...a, ...b]).size).toBe(4); for (const p of w.people) expect([p.rings, p.meet.tour.duty?.state]).toEqual([1, 'soon']);
    await play(w, ...a, a[1]); await w.until(() => game(w, 's0').winner !== null); expect(nameOf(w, game(w, 's0').winner!)).toBe(a[0].name); expect(a[0].meet.kind).toBe('cup');
    // Bekleyen, öteki maçın raundunu ve canını görür; sonuç ekranından ağaca döner.
    const host = await fight(w, ...b); book(host).fighters[0].hp = host.session.client.view.hp[0] = 40; await w.run(1.5); await new Promise((r) => { setTimeout(r, 2100); /* istemcinin puan aralığı gerçek saatledir */ }); await w.run(0.3); a[0].meet.tour.back(); await w.run(0.2); expect([a[0].meet.page, a[0].session.client.code]).toEqual(['cup', '']); expect(a[0].meet.salon.view.scores.s1?.hp).toContain(40);
    book(host).fighters[b[1].session.client.seat].hp = 0; (book(host) as unknown as { fallAt: number }).fallAt = 0; await w.until(() => cupOf(w).phase === 'final');
    const f = pair(w, at, 'f'), t = pair(w, at, 't'); expect(f.map((p) => p.name)).toEqual([a[0].name, b[0].name]); expect(t.map((p) => p.name)).toEqual([a[1].name, b[1].name]);
    await play(w, ...f, f[0]); await play(w, ...t, t[1]); await w.until(() => cupOf(w).phase === 'done'); const order = [f[1], f[0], t[0], t[1]].map((p) => p.name);
    for (const p of w.people) { const { cup } = p.meet.salon.view; expect(cup!.ranking!.map((i) => cup!.players[i]!.name)).toEqual(order); }
    await w.run(9); for (const p of w.people) expect([p.meet.page, p.session.client.code]).toEqual(['cup', '']); expect(f[0].meet.tour.looks[cupOf(w).ranking![0]!]).not.toBeNull();
    f[0].meet.quitCup(); expect(f[0].meet.page).toBe('cups');
  }, 60_000);
  it('berabere biten maç bir kez daha oynanır ve nedeni söylenir', async () => {
    const { w, at } = await seated(), a = pair(w, at, 's0'); await play(w, ...a, null); await w.until(() => a.every((p) => p.meet.tour.duty!.match.try === 1)); expect(a.map((p) => p.meet.tour.duty!.ending)).toEqual(['draw', 'draw']);
    await play(w, ...a, a[0]); await w.until(() => game(w, 's0').winner !== null); expect(nameOf(w, game(w, 's0').winner!)).toBe(a[1].name);
  }, 60_000);
  it('maçın ortasında yenilenen konuk aynı maça döner, yenilenen ev sahibinin maçı baştan oynanır', async () => {
    const { w, at } = await seated(), [host, guest] = pair(w, at, 's0'); await fight(w, host, guest); await w.run(1); const again = w.reload(guest);
    await w.until(() => met(again) && again.session.client.view.phase === 'fight'); expect([again.meet.page, again.meet.tour.duty!.match.try]).toEqual(['cup', 0]); expect(host.session.client.view.phase).toBe('fight');
    const back = w.reload(host); await w.until(() => back.meet.tour.duty?.match.try === 1 && again.meet.tour.duty?.match.try === 1, 40); expect(back.meet.tour.duty!.ending).toBe('room');
    await play(w, back, again, again); await w.until(() => game(w, 's0').winner !== null); expect(nameOf(w, game(w, 's0').winner!)).toBe(host.name);
  }, 60_000);
  it('gelmeyenin maçı rakibine yazılır, maçı bırakan üçüncülüğe kalır', async () => {
    const { w, at } = await seated(), a = pair(w, at, 's0'), b = pair(w, at, 's1'); await w.until(() => met(a[0]) && met(a[1])); a[0].meet.leave(); await w.until(() => game(w, 's0').winner !== null); expect(nameOf(w, game(w, 's0').winner!)).toBe(a[1].name); expect(a.map((p) => p.meet.tour.duty!.ending)).toEqual(['left', 'walk']);
    const [gone, stays] = b; w.people.splice(w.people.indexOf(gone), 1); gone.meet.salon.close(); gone.session.leave(); await w.until(() => game(w, 's1').winner !== null, 60); expect(nameOf(w, game(w, 's1').winner!)).toBe(stays.name); await w.until(() => cupOf(w).phase === 'final');
    await w.until(() => game(w, 't').winner !== null, 60); expect(nameOf(w, game(w, 't').winner!)).toBe(a[0].name);
  }, 60_000);
  it('salona kısa süre ulaşılamasa da maç sürer, sonuç sonra yazılır', async () => {
    const { w, at } = await seated(), a = pair(w, at, 's0'); await fight(w, ...a); w.hall.cut(); await w.run(0.5); expect(a[0].meet.salon.view.status).toBe('off'); expect(a[0].meet.page).toBe('cup'); await play(w, ...a, a[1]); await w.until(() => game(w, 's0').winner !== null, 40);
  }, 60_000);
});
