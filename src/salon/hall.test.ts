import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { networkOf } from '../net/signal';
import { advance, draw, ranking } from './bracket';
import { HALL } from './hall';
import { sameText, sha256 } from './hash';
import { FOUR, TERMS, World, cup, host, keyOf, report, seeded, sides } from './hall.testkit';
import { parseClient, parseServer, type ClientMsg } from './protocol';

const CODE = 'ABCDE';
const open = (w: World, id: string, password?: string): string => {
  w.say(id, { k: 'announce', code: CODE, terms: TERMS, ...(password && { password }) });
  return w.last(id, 'listed')!.id;
};
const rooms = (w: World, id: string) => w.last(id, 'list')!.rooms;

it('özet, standart SHA-256 ile aynıdır', () => {
  for (const text of ['', 'abc', 'şifre çğ', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(200)]) expect(sha256(text)).toBe(createHash('sha256').update(text).digest('hex'));
  expect(sameText('ab', 'ab')).toBe(true); expect(sameText('ab', 'ac')).toBe(false); expect(sameText('ab', 'abc')).toBe(false);
});

describe('ileti denetimi', () => {
  it('bozuk, iri ve yabancı ileti atılır', () => {
    for (const bad of ['', '{', '[]', 'null', '{"k":"yok"}', '{"k":"constructor"}', '{"k":"join","id":"__proto__ x"}', '{"k":"announce","code":"abc","terms":{}}', JSON.stringify({ k: 'find', pad: 'x'.repeat(1100) }), JSON.stringify({ k: 'find', pad: 'ğ'.repeat(600) })]) expect(parseClient(bad), bad).toBeNull();
    expect(parseClient('{"k":"find","fazla":1}')).toEqual({ k: 'find' });
    expect(parseClient(JSON.stringify({ k: 'cup', terms: TERMS, access: 'lock' }))).toBeNull();
    expect(parseServer('{"k":"code","id":"r1","code":"x"}')).toBeNull();
  });
  it('üçüncü bozukta hat kapanır; selamsız istek de bozuktur', () => {
    const w = new World(); w.connect('a');
    w.raw('a', 'x'); w.raw('a', 'x'); expect(w.shut.has('a')).toBe(false);
    w.raw('a', 'x'); expect(w.shut.has('a')).toBe(true); expect(w.last('a', 'no')!.why).toBe('format'); expect(w.hall.state.guests.a).toBeUndefined();
  });
  it('çok hızlı konuşan kapatılır', () => {
    const w = new World(); w.connect('a');
    for (let i = 0; i < 40; i++) w.say('a', { k: 'cancel' });
    expect(w.last('a', 'no')!.why).toBe('rate'); expect(w.shut.has('a')).toBe(true);
  });
  it('ad temizlenir, IP depoya girmez', () => {
    const w = new World(); w.connect('a', keyOf('a'), '203.0.113.9');
    w.say('a', { k: 'hi', v: 1, name: '<b>Çığ</b>', key: keyOf('a') });
    expect(w.hall.state.guests.a!.name).toBe('bÇığb'); expect(JSON.stringify(w.hall.state)).not.toContain('203.0.113.9');
  });
});

describe('açık odalar', () => {
  it('ilan listede kodsuz görünür; dolunca ve sahibi kopunca düşer', () => {
    const w = new World(); w.connect('a'); w.connect('b'); w.pass(1000);
    const id = open(w, 'a'); w.pass(1000);
    expect(rooms(w, 'b')).toEqual([{ id, name: 'a', terms: TERMS, taken: 1, seats: 2, locked: false }]);
    expect(JSON.stringify(w.inbox.b)).not.toContain(CODE);
    w.say('b', { k: 'join', id }); expect(w.last('b', 'code')).toEqual({ k: 'code', id, code: CODE });
    w.say('a', { k: 'seats', taken: 2 }); w.pass(1000); expect(rooms(w, 'b')).toEqual([]);
    w.say('b', { k: 'join', id }); expect(w.last('b', 'no')!.why).toBe('full');
    w.say('a', { k: 'seats', taken: 1 }); w.pass(1000); expect(rooms(w, 'b')).toHaveLength(1);
    w.drop('a'); w.pass(1000); expect(rooms(w, 'b')).toEqual([]);
    w.say('b', { k: 'join', id }); expect(w.last('b', 'no')!.why).toBe('gone'); expect(w.hall.state.rooms).toEqual({});
  });
  it('liste birleştirilir: saniyede en çok iki, en çok 50 oda', () => {
    const w = new World(); w.connect('izleyen'); w.pass(1000); w.clear();
    for (let i = 0; i < 60; i++) { w.connect(`o${i}`); open(w, `o${i}`); w.pass(50); }
    w.pass(1000);
    const lists = w.all('izleyen', 'list');
    expect(lists.length).toBeLessThanOrEqual(9); expect(lists.at(-1)!.rooms).toHaveLength(50); expect(w.hall.due()).toBeNull();
  });
  it('şifre: özet tutulur, 5 yanlıştan sonra 60 sn beklenir, sayaç IP başınadır', () => {
    const w = new World(); w.connect('a'); w.connect('b'); w.connect('c');
    const id = open(w, 'a', 'gizli-şifre');
    expect(JSON.stringify(w.hall.state)).not.toContain('gizli'); w.pass(1000); expect(rooms(w, 'b')[0]!.locked).toBe(true);
    for (let i = 0; i < HALL.wrongTries; i++) { w.say('b', { k: 'join', id, password: 'x' }); expect(w.last('b', 'no')!.why).toBe('password'); }
    w.say('b', { k: 'join', id, password: 'gizli-şifre' }); expect(w.last('b', 'no')).toEqual({ k: 'no', why: 'wait', wait: 60 }); expect(w.last('b', 'code')).toBeUndefined();
    w.say('c', { k: 'join', id, password: 'gizli-şifre' }); expect(w.last('c', 'code')!.code).toBe(CODE);
    w.pass(HALL.wrongWait); w.say('b', { k: 'join', id, password: 'gizli-şifre' }); expect(w.last('b', 'code')!.code).toBe(CODE);
    w.say('b', { k: 'join', id }); expect(w.last('b', 'no')!.why).toBe('password');
  });
  it('şifre: aynı IPv6 ağında adres değiştirmek yeni deneme hakkı vermez', () => {
    const w = new World(); w.connect('a'); const id = open(w, 'a', 'gizli');
    for (let i = 0; i <= HALL.wrongTries; i++) { w.connect(`x${i}`, keyOf(`x${i}`), `2001:db8:0:7::${i + 1}`); w.say(`x${i}`, { k: 'join', id, password: 'x' }); }
    expect(w.last('x4', 'no')!.why).toBe('password'); expect(w.last('x5', 'no')!.why).toBe('wait');
    w.connect('y', keyOf('y'), '2001:db8:0:8::1'); w.say('y', { k: 'join', id, password: 'gizli' }); expect(w.last('y', 'code')!.code).toBe(CODE);
  });
  it('ağ: IPv4 olduğu gibi, IPv6 ilk dört öbek', () => {
    expect(networkOf('203.0.113.9')).toBe('203.0.113.9'); expect(networkOf('::1')).toBe('0:0:0:0'); expect(networkOf('')).toBe('');
    for (const ip of ['2001:db8:0:7::1', '2001:0DB8:0000:0007:a:b:c:d', '2001:db8:0:7:1::']) expect(networkOf(ip)).toBe('2001:db8:0:7');
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0');
  });
});

describe('tek ağın payı', () => {
  const crowd = (n: number): World => { const w = new World(); for (let i = 0; i < n; i++) w.connect(`k${i}`, keyOf(`k${i}`), '203.0.113.9'); w.connect('komsu'); return w; };
  it('bir ağ bütün yerleri tutamaz; hattı kapanınca yeri geri gelir', () => {
    const w = crowd(HALL.guestsEach + 1), last = `k${HALL.guestsEach}`;
    expect(w.last(last, 'no')!.why).toBe('busy'); expect(w.shut.has(last)).toBe(true); expect(w.last('komsu', 'hello')).toBeDefined();
    w.drop('k0'); w.connect('yeni', keyOf('yeni'), '203.0.113.9'); expect(w.last('yeni', 'hello')).toBeDefined();
  });
  it('bir ağ oda listesini dolduramaz; ilanını yenileyen payını aşmaz', () => {
    const w = crowd(HALL.roomsEach + 1), last = `k${HALL.roomsEach}`;
    for (let i = 0; i < HALL.roomsEach; i++) open(w, `k${i}`);
    w.say(last, { k: 'announce', code: CODE, terms: TERMS }); expect(w.last(last, 'no')!.why).toBe('busy'); expect(w.last(last, 'listed')).toBeUndefined();
    open(w, 'k0'); expect(w.all('k0', 'listed')).toHaveLength(2); open(w, 'komsu'); expect(Object.keys(w.hall.state.rooms)).toHaveLength(HALL.roomsEach + 1);
  });
  it('bir ağ turnuva listesini dolduramaz', () => {
    const w = crowd(HALL.cupsEach + 1), last = `k${HALL.cupsEach}`, make: ClientMsg = { k: 'cup', terms: TERMS, access: 'open' };
    for (let i = 0; i <= HALL.cupsEach; i++) w.say(`k${i}`, make);
    expect(w.last(last, 'no')!.why).toBe('busy'); expect(w.last(last, 'cup')).toBeUndefined();
    w.say('komsu', make); expect(w.last('komsu', 'cup')).toBeDefined();
    w.say('k0', { k: 'quit' }); w.say(last, make); expect(w.last(last, 'cup')).toBeDefined();
  });
});

describe('rakip bul', () => {
  const two = (): World => { const w = new World(); for (const id of ['a', 'b', 'c']) w.connect(id); w.say('a', { k: 'find' }); w.say('b', { k: 'find' }); return w; };
  it('ilki kurar, kod ötekine gider, buluşunca eşleşme silinir', () => {
    const w = two();
    expect(w.last('a', 'pair')).toEqual({ k: 'pair', side: 0, foe: 'b', code: '' }); expect(w.last('b', 'pair')).toBeUndefined();
    w.say('a', { k: 'hosted', code: CODE }); expect(w.last('b', 'pair')).toEqual({ k: 'pair', side: 1, foe: 'a', code: CODE });
    w.say('b', { k: 'arrived' }); expect(w.hall.state.pairs).toEqual([]); expect(w.hall.due()).not.toBe(w.now + HALL.arrive);
  });
  it('kuran 20 snde oda açmazsa konuk sıranın başına döner', () => {
    const w = two(); w.say('c', { k: 'find' }); w.pass(HALL.arrive);
    expect(w.last('a', 'no')!.why).toBe('timeout'); expect(w.last('b', 'pair')).toEqual({ k: 'pair', side: 0, foe: 'c', code: '' });
  });
  it('konuk varmazsa kuran döner', () => {
    const w = two(); w.say('a', { k: 'hosted', code: CODE }); w.pass(HALL.arrive);
    expect(w.last('b', 'no')!.why).toBe('timeout'); expect(w.hall.state.queue).toEqual(['a']); expect(w.last('a', 'queued')).toBeDefined();
  });
  it('vazgeçme ve kopma sıradan düşürür, eşi geri döner', () => {
    const w = two(); w.say('a', { k: 'cancel' }); expect(w.hall.state.queue).toEqual(['b']);
    w.drop('b'); expect(w.hall.state.queue).toEqual([]);
    w.say('a', { k: 'find' }); w.say('c', { k: 'find' }); w.drop('a'); expect(w.hall.state.queue).toEqual(['c']); expect(w.hall.state.pairs).toEqual([]);
  });
});

it('turnuva ağacı: çekiliş rastgele, herkes bir kez, sıralama dört ayrı kişi', () => {
  const rng = seeded(7), seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const tree = draw(rng); seen.add(`${tree.s0!.seats}|${tree.s1!.seats}`);
    expect([...tree.s0!.seats, ...tree.s1!.seats].sort()).toEqual([0, 1, 2, 3]);
    expect(advance(tree)).toEqual([]); tree.s0!.winner = 1; tree.s1!.winner = 0; expect(advance(tree)).toEqual(['f', 't']); expect(advance(tree)).toEqual([]);
    expect(ranking(tree)).toBeNull(); tree.f!.winner = 0; tree.t!.winner = 1;
    expect(ranking(tree)!.sort()).toEqual([0, 1, 2, 3]);
  }
  expect(seen.size).toBeGreaterThan(20);
});

/** Her turnuva sınaması bir kez uyanık, bir kez de her adımda uyuyan salonla koşar; gönderiler aynı olmalı. */
function both(name: string, story: (w: World) => void): void {
  it(name, () => {
    const awake = new World(5), asleep = new World(5, true);
    story(awake); story(asleep);
    expect(asleep.log).toEqual(awake.log); expect(asleep.hall.state).toEqual(awake.hall.state);
  });
}
const ranks = (w: World, id: string): string[] => { const view = w.last(id, 'cup')!; return view.ranking!.map((i) => view.players[i]!.name); };
/** İki taraf da kuranın kazandığını söyler. */
const agree = (w: World, game: 's0' | 's1' | 'f' | 't', winner: 0 | 1 = 0): [string, string] => {
  const pair = host(w, game); for (const id of pair) report(w, id, winner); return pair;
};
const over = (w: World): void => { expect(w.hall.state.cups).toEqual({}); for (const g of Object.values(w.hall.state.guests)) expect(g.cup).toBe(''); };

describe('turnuva', () => {
  both('olağan yol: iki yarı final, sonra final ve üçüncülük, sıralama', (w) => {
    cup(w);
    expect(w.last('ali', 'cup')!.phase).toBe('semi');
    for (const id of FOUR) expect(w.last(id, 'match')!.code).toBe('');
    const [a, b] = agree(w, 's0'), [c, d] = agree(w, 's1', 1);
    expect(w.last(a, 'cup')!.phase).toBe('final');
    expect(sides(w, 'f')).toEqual([a, d]); expect(sides(w, 't')).toEqual([b, c]);
    agree(w, 'f', 1); agree(w, 't');
    expect(ranks(w, 'ali')).toEqual([d, a, b, c]); expect(w.last(a, 'cup')!.phase).toBe('done'); over(w);
  });
  both('yalnız biri bildirdiyse 8 sn sonra o', (w) => {
    cup(w); const [a, b] = host(w, 's0'); report(w, b, 1);
    w.pass(HALL.report - 1); expect(w.last(a, 'cup')!.games[0]!.winner).toBeNull();
    w.pass(1); const game = w.last(a, 'cup')!.games[0]!; expect(game.winner).toBe(game.seats[1]);
  });
  both('maç sürerken konuk tek başına zafer ilan edemez; kuran susunca sözü geçer', (w) => {
    cup(w); const [a, b] = host(w, 's0'); report(w, b, 1);
    for (let i = 0; i < 3; i++) { w.pass(HALL.report - 1000); w.say(a, { k: 'score', game: 's0', wins: [0, 0], hp: [90, 80] }); }
    expect(w.last(a, 'cup')!.games[0]!.winner).toBeNull();
    w.pass(HALL.report); const game = w.last(a, 'cup')!.games[0]!; expect(game.winner).toBe(game.seats[1]);
  });
  both('çelişen sonuç: bir kez yeniden, yine çelişirse kuranınki', (w) => {
    cup(w); const [a, b] = host(w, 's0');
    report(w, a, 0); report(w, b, 1);
    expect(w.last(a, 'match')).toMatchObject({ try: 1, code: '' }); expect(w.last(a, 'cup')!.games[0]).toMatchObject({ try: 1, winner: null });
    w.say(a, { k: 'result', game: 's0', try: 0, winner: 0 }); // eski denemenin sözü sayılmaz
    host(w, 's0'); report(w, b, 1); report(w, a, 0);
    const game = w.last(a, 'cup')!.games[0]!; expect(game.winner).toBe(game.seats[0]);
  });
  both('izleyenler skoru seyrek görür', (w) => {
    cup(w); const [a] = host(w, 's0'), [c, d] = sides(w, 's1');
    const score = { k: 'score', game: 's0', wins: [1, 0], hp: [80, 0] } as ClientMsg;
    w.say(a, score); expect(w.last(c, 'score')).toEqual(score); expect(w.last(d, 'score')).toEqual(score); expect(w.last(a, 'score')).toBeUndefined();
    w.say(c, { ...score as object, game: 's0' } as ClientMsg); expect(w.all(a, 'score')).toHaveLength(0);
    w.pass(HALL.scoreEvery); w.say(a, score); expect(w.all(c, 'score')).toHaveLength(2);
  });
  both('kopan 30 snde dönmezse hükmen kaybeder; turnuva sürer', (w) => {
    cup(w); const [a, b] = host(w, 's0');
    w.drop(a); expect(w.last(b, 'cup')!.players[w.last(b, 'cup')!.you === 0 ? 1 : 0]).toBeDefined();
    w.pass(HALL.away - 1); expect(w.last(b, 'cup')!.games[0]!.winner).toBeNull();
    w.pass(1); const game = w.last(b, 'cup')!.games[0]!; expect(game.winner).toBe(game.seats[1]);
    agree(w, 's1'); agree(w, 'f');
    // Üçüncülükte kopuk olan hemen hükmen kaybeder.
    const view = w.last(b, 'cup')!; expect(view.phase).toBe('done'); expect(view.players[view.ranking![3]!]!.name).toBe(a); over(w);
  });
  both('anahtarıyla dönen kendi yerine oturur ve maçını yeniden alır', (w) => {
    cup(w); const [a, b] = host(w, 's0'), before = w.last(a, 'match')!, you = w.last(a, 'cup')!.you;
    w.drop(a); w.pass(HALL.away - 1000); w.connect('yeni', keyOf(a));
    expect(w.last('yeni', 'hello')).toEqual({ k: 'hello', cup: true }); expect(w.last('yeni', 'cup')!.you).toBe(you); expect(w.last('yeni', 'match')).toEqual(before);
    w.pass(HALL.away); expect(w.last(b, 'cup')!.games[0]!.winner).toBeNull();
    w.say('yeni', { k: 'result', game: 's0', try: 0, winner: 0 }); report(w, b, 0); expect(w.last(b, 'cup')!.games[0]!.winner).toBe(you);
  });
  both('aynı anahtarla gelen yeni hat eskisini kapatır', (w) => {
    cup(w); w.connect('yeni', keyOf('ali'));
    expect(w.shut.has('ali')).toBe(true); expect(w.hall.state.guests.ali).toBeUndefined(); expect(w.last('yeni', 'cup')!.players.every((p) => p.here)).toBe(true);
  });
  both('ikisi de koparsa sonradan kopan kazanır', (w) => {
    cup(w); const [a, b] = host(w, 's0'), [c] = sides(w, 's1');
    w.drop(b); w.pass(5000); w.drop(a); w.pass(HALL.away);
    const game = w.last(c, 'cup')!.games[0]!; expect(game.winner).toBe(game.seats[0]);
  });
  both('herkes koparsa turnuva kendiliğinden biter ve silinir', (w) => {
    cup(w); for (const id of FOUR) w.drop(id);
    w.pass(HALL.away); expect(w.hall.state.cups).toEqual({}); expect(w.hall.due()).toBeNull();
  });
  both('turnuvadan çıkan hemen kaybeder', (w) => {
    cup(w); const [a, b] = host(w, 's0'); w.say(a, { k: 'quit' });
    expect(w.last(a, 'left')).toBeDefined(); const game = w.last(b, 'cup')!.games[0]!; expect(game.winner).toBe(game.seats[1]);
    w.say(a, { k: 'find' }); expect(w.last(a, 'queued')).toBeDefined();
  });
  both('kod vermeyen kuran ve hiç gelmeyen sonuç turnuvayı asmaz', (w) => {
    cup(w); const [a, b] = sides(w, 's0'); host(w, 's1');
    w.pass(HALL.host); let game = w.last(a, 'cup')!.games[0]!; expect(game.winner).toBe(game.seats[1]);
    w.pass(HALL.cap); game = w.last(b, 'cup')!.games[1]!; expect(game.winner).toBe(game.seats[0]);
    w.pass(HALL.cap); over(w);
  });
  both('bekleme odası: liste, şifre, yalnız kod, dolu, kopan ve dönen', (w) => {
    for (const id of [...FOUR, 'z', 'y']) w.connect(id);
    w.say('ali', { k: 'cup', terms: TERMS, access: 'lock', password: 'abc' }); const locked = w.last('ali', 'cup')!;
    w.say('can', { k: 'cup', terms: TERMS, access: 'code' }); const hidden = w.last('can', 'cup')!;
    w.pass(1000); expect(w.last('z', 'list')!.cups).toEqual([{ id: locked.id, name: 'ali', terms: TERMS, taken: 1, seats: 4, locked: true }]);
    w.say('z', { k: 'enter', id: hidden.id }); expect(w.last('z', 'no')!.why).toBe('gone');
    w.say('z', { k: 'enter', id: locked.id, password: 'yanlis' }); expect(w.last('z', 'no')!.why).toBe('password');
    w.say('z', { k: 'enter', code: hidden.code }); expect(w.last('z', 'cup')!.players).toHaveLength(2);
    w.say('z', { k: 'quit' }); expect(w.last('can', 'cup')!.players).toHaveLength(1);
    for (const id of ['ece', 'efe', 'z']) w.say(id, { k: 'enter', id: locked.id, password: 'abc' });
    w.say('y', { k: 'enter', id: locked.id, password: 'abc' }); expect(w.last('y', 'no')!.why).toBe('full');
    for (const id of ['ali', 'ece', 'efe']) w.say(id, { k: 'ready', on: true });
    w.drop('z'); expect(w.last('ali', 'cup')!.players[3]).toEqual({ name: 'z', ready: false, here: false });
    w.pass(HALL.away); expect(w.last('ali', 'cup')!.players).toHaveLength(3); expect(w.last('ali', 'cup')!.phase).toBe('lobby');
    w.say('can', { k: 'quit' }); w.say('can', { k: 'enter', id: locked.id, password: 'abc' });
    w.say('can', { k: 'ready', on: true }); expect(w.last('can', 'cup')!.phase).toBe('semi'); expect(Object.keys(w.hall.state.cups)).toEqual([locked.id]);
  });
});

it('rastgele ileti yağmuru: çökme yok, sızan oda yok, uyuyunca aynı sonuç', () => {
  const run = (sleepy: boolean, seed: number): World => {
    const w = new World(seed, sleepy), rng = seeded(seed + 100);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], live = new Map<string, string>();
    let line = 0;
    const word = (): string => pick(['ABCDE', 'FGHJK', 'MNPRS']), secret = () => pick([undefined, 'x', 'y']);
    for (let step = 0; step < 2000; step++) {
      const who = pick(names), id = live.get(who), roll = rng();
      if (!id) { const next = `${who}${++line}`; live.set(who, next); w.connect(next, keyOf(who), who); continue; }
      if (w.shut.has(id)) { w.drop(id); live.delete(who); continue; }
      if (roll < 0.01) { w.drop(id); live.delete(who); continue; }
      if (roll < 0.015) { w.raw(id, pick(['', '{}', '{"k":"hi"}', 'x'.repeat(2000)])); continue; }
      const seen = w.last(id, 'match'), list = w.last(id, 'list'), room = list && pick([...list.rooms, undefined]), open = list && pick([...list.cups, undefined]);
      const view = w.last(id, 'cup'), game = seen?.game ?? 's0', attempt = seen?.try ?? 0, password = secret();
      const lock = password ? { password } : {};
      const messages: ClientMsg[] = [
        { k: 'announce', code: word(), terms: TERMS, ...lock }, { k: 'seats', taken: pick([1, 2]) }, { k: 'retract' },
        { k: 'join', id: room?.id ?? 'r1', ...lock }, { k: 'find' }, { k: 'cancel' }, { k: 'arrived' },
        pick<ClientMsg>([{ k: 'cup', terms: TERMS, access: 'open' }, { k: 'cup', terms: TERMS, access: 'code' }]),
        open ? { k: 'enter', id: open.id } : view ? { k: 'enter', code: view.code } : { k: 'find' },
      ];
      // Turnuvadakiler çoğunlukla turnuvayı yürütür.
      const inside = !!w.hall.state.guests[id]?.cup;
      const playing: ClientMsg[] = [
        { k: 'ready', on: rng() < 0.95 }, { k: 'hosted', code: word() }, { k: 'hosted', code: word() },
        { k: 'result', game, try: attempt, winner: pick([0, 1, null]) }, { k: 'result', game, try: attempt, winner: 0 }, { k: 'result', game, try: attempt, winner: 0 },
        { k: 'score', game, wins: [1, 1], hp: [50, 50] },
      ];
      w.say(id, inside ? (rng() < 0.005 ? { k: 'quit' } : pick(playing)) : pick(messages));
      w.pass(rng() < 0.003 ? 40_000 : Math.floor(rng() * 700));
      const due = w.hall.due(); if (due !== null) expect(due).toBeGreaterThan(w.now);
    }
    return w;
  };
  let finished = 0;
  for (const seed of [1, 2, 3]) {
    const w = run(false, seed), twin = run(true, seed);
    finished += w.log.filter((o) => 'msg' in o && o.msg.k === 'cup' && o.msg.phase === 'done').length;
    // Uyuyan salonda hız sayaçları sıfırlanır; bu yağmur sınıra değmediği için sonuç aynıdır.
    expect(twin.hall.state).toEqual(w.hall.state); expect(twin.log).toEqual(w.log);
    for (const id of Object.keys(w.hall.state.guests)) w.drop(id);
    w.pass(2 * HALL.cap);
    const { rooms, cups, guests, pairs, queue } = w.hall.state;
    expect({ rooms, cups, guests, pairs, queue }).toEqual({ rooms: {}, cups: {}, guests: {}, pairs: [], queue: [] }); expect(w.hall.due()).toBeNull();
  }
  expect(finished).toBeGreaterThan(0);
});
