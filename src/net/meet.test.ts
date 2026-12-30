import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connect as meet, type MeetOptions } from './meet';
import { fakeRtc, Net } from './meet.testkit';
import { DUEL_TABLE, type Failure, type PeerLink, type Table } from './queue';
import { FULL, parseDown, parseUp } from './signal';
import { FALLBACK_MS, pair } from './way';

vi.mock('trystero', () => ({ joinRoom: () => { throw new Error('gerçek Trystero açılmamalı'); } }));

let net: Net;
beforeEach(() => {
  vi.useFakeTimers();
  net = new Net();
  vi.stubGlobal('WebSocket', net.WebSocket); vi.stubGlobal('RTCPeerConnection', fakeRtc(net));
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
  vi.stubGlobal('WebSocketRequestResponsePair', class {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

const HOST: Table = { ...DUEL_TABLE, seat: 'host' }, GUEST: Table = { ...DUEL_TABLE, seat: 'guest' };
const PARTY = (star: 'host' | 'guest'): Table => ({ app: 'arkadas-birlikte', channel: 'birlikte', most: 4, star });
interface End { links: PeerLink[]; got: string[]; fails: Failure[]; closed: number; seen: string[]; stop(): void; open(): PeerLink[] }
type Connect = (code: string, accept: (l: PeerLink) => void, failed: (w: Failure) => void) => () => void;
function end(connect: Connect): End {
  const e: End = { links: [], got: [], fails: [], closed: 0, seen: [], stop: () => {}, open: () => e.links.filter((l) => l.open) };
  e.stop = connect('ABCDE', (link) => { e.links.push(link); link.listen({ message: (t) => e.got.push(t), close: () => e.closed++ }); }, (why) => e.fails.push(why));
  return e;
}
/** Konuk kabul edilince oyun gibi hemen konuşur. */
function guestOf(connect: Connect, words = 'katıl'): End {
  return end((code, accept, failed) => connect(code, (l) => { accept(l); l.send(words); }, failed));
}
const direct = (table: Table, options: MeetOptions = {}): Connect => (c, a, f) => meet(c, a, f, table, { base: 'ws://x', ...options });

describe('buluşma iletileri', () => {
  it('yalnız SDP ve ICE geçer; iri ve bozuk atılır', () => {
    const offer = { k: 'sinyal', data: { n: 'abcdef12', type: 'offer', sdp: 'v=0' } };
    expect(parseUp(JSON.stringify(offer))).toEqual(offer);
    for (const bad of ['x', 'null', '{"k":"sinyal"}', JSON.stringify({ k: 'sinyal', data: { n: 'abcdef12', text: 'selam' } }), JSON.stringify({ ...offer, to: '../x' }), JSON.stringify({ ...offer, data: { ...offer.data, sdp: 'x'.repeat(17_000) } })]) expect(parseUp(bad), bad.slice(0, 60)).toBeNull();
    expect(parseDown('{"k":"ev","here":1}')).toBeNull();
  });
});

describe('meet', () => {
  it('konuk teklif eder, hat açılır, sözler iki yöne gider, sinyal hattı bırakılır', async () => {
    const host = end(direct(HOST, { kim: 'evsahibi0' })), status: string[] = [];
    const guest = guestOf(direct(GUEST, { kim: 'konuk0000', status: (s) => status.push(s) }));
    await pass(200);
    expect(host.got).toEqual(['katıl']); expect(guest.links[0]!.id).toBe('evsahibi'); expect(host.links[0]!.id).toBe('konuk0000'); expect(status).toEqual(['hat-kuruluyor']);
    host.links[0]!.send('tamam'); await pass(2000);
    expect(guest.got).toEqual(['tamam']); expect(guest.links[0]!.wait).toBeGreaterThan(0);
    expect(net.room('duel/ABCDE').sockets.size).toBe(1);
    expect(net.pcs.map((p) => p.added.length)).toEqual([1, 1]);
    guest.stop(); await pass(500); expect(host.closed).toBe(1); host.stop(); await pass(500);
    expect(net.pcs.every((p) => p.connectionState === 'closed')).toBe(true); expect(vi.getTimerCount()).toBe(0);
  });
  it('ev yokken bekler, gelince bağlanır', async () => {
    const status: string[] = [], guest = guestOf(direct(GUEST, { kim: 'konuk0000', status: (s) => status.push(s) }));
    await pass(60_000); expect(status).toEqual(['ev-yok']); expect(net.pcs).toHaveLength(0);
    const host = end(direct(HOST, { kim: 'evsahibi0' })); await pass(200);
    expect(status).toEqual(['ev-yok', 'hat-kuruluyor']); expect(host.got).toEqual(['katıl']); expect(guest.open()).toHaveLength(1);
  });
  it('ölü deneme 6 snde bırakılır, yenisiyle açılır', async () => {
    net.deadDials = 2;
    const host = end(direct(HOST, { kim: 'evsahibi0' })), guest = guestOf(direct(GUEST, { kim: 'konuk0000' }));
    await pass(5000); expect(guest.links).toHaveLength(0);
    await pass(8000); expect(host.got).toEqual(['katıl']); expect(guest.links).toHaveLength(1); expect(guest.fails).toEqual([]);
  });
  it('dört ölü denemeden sonra pes eder', async () => {
    net.deadDials = 99;
    end(direct(HOST, { kim: 'evsahibi0' })); const guest = guestOf(direct(GUEST, { kim: 'konuk0000' }));
    await pass(23_000); expect(guest.fails).toEqual([]); await pass(2000); expect(guest.fails).toEqual(['peer-connect-failed']);
  });
  it('kurulmuş hat sinyal koparsa sürer; ev yeniden bağlanıp odayı açık tutar', async () => {
    const host = end(direct(PARTY('host'), { kim: 'evsahibi0' })), a = guestOf(direct(PARTY('guest'), { kim: 'konuk000a' }), 'a');
    await pass(200); net.cut(); await pass(3000);
    a.links[0]!.send('hâlâ'); await pass(100); expect(host.got).toEqual(['a', 'hâlâ']); expect(net.room('birlik/ABCDE').sockets.size).toBe(1);
    guestOf(direct(PARTY('guest'), { kim: 'konuk000b' }), 'b'); await pass(200); expect(host.open()).toHaveLength(2);
  });
  it('bağlantı `failed` olursa hat kapanır', async () => {
    const host = end(direct(HOST, { kim: 'evsahibi0' })), guest = guestOf(direct(GUEST, { kim: 'konuk0000' }));
    await pass(200); net.pcs[0]!.fail(); await pass(500);
    expect(guest.closed).toBe(1); expect(host.closed).toBe(1);
  });
  it('düelloda üçüncüye `full`, birlikte üç konuk sığar, dördüncüye `full`', async () => {
    end(direct(HOST, { kim: 'evsahibi0' })); guestOf(direct(GUEST, { kim: 'konuk0000' })); await pass(200);
    const third = guestOf(direct(GUEST, { kim: 'konuk0001' })); await pass(200); expect(third.fails).toEqual(['full']);
    const host = end((c, a, f) => meet('FGHJK', a, f, PARTY('host'), { base: 'ws://x', kim: 'evsahibi0' }));
    const join = (i: number) => end((_c, a, f) => meet('FGHJK', (l) => { a(l); l.send(`k${i}`); }, f, PARTY('guest'), { base: 'ws://x', kim: `konuk000${i}` }));
    const three = [1, 2, 3].map(join); await pass(300); expect(host.got.sort()).toEqual(['k1', 'k2', 'k3']);
    const four = join(4); await pass(300); expect(four.fails).toEqual(['full']); expect(three.every((g) => g.open().length === 1)).toBe(true);
  });
  it('nesne: aynı ev yeniden gelirse eski hattının yerine geçer ve eskisi geri dönmez', async () => {
    const old = end(direct(HOST, { kim: 'evsahibi0' })); await pass(100);
    const back = end(direct(HOST, { kim: 'evsahibi0' })); await pass(60_000);
    expect(net.dialled).toHaveLength(2); expect(old.fails).toEqual([]);
    guestOf(direct(GUEST, { kim: 'konuk0000' })); await pass(200); expect(back.got).toEqual(['katıl']); expect(old.got).toEqual([]);
  });
  it('kodu bilen yabancı canlı evin yerine geçemez, evin adını da öğrenemez', async () => {
    const host = end(direct(HOST, { kim: 'evsahibi0' })); await pass(100);
    const thief = end(direct(HOST, { kim: 'yabanci00' })); await pass(100);
    const guest = guestOf(direct(GUEST, { kim: 'konuk0000' })); await pass(200);
    expect(host.got).toEqual(['katıl']); expect(thief.links).toEqual([]); expect(guest.links[0]!.id).not.toBe('evsahibi0');
  });
  it('nesne: yoklayan hat yerinde kalır, sesi kesilenin yeri boşalır', async () => {
    guestOf(direct(GUEST, { kim: 'konuk0000' })); await pass(200_000);
    const early = guestOf(direct(GUEST, { kim: 'konuk0001' })); await pass(200); expect(early.fails).toEqual(['full']);
    net.silent = true; await pass(200_000); net.silent = false;
    const next = guestOf(direct(GUEST, { kim: 'konuk0002' })); await pass(200); expect(next.fails).toEqual([]);
    expect(net.room('duel/ABCDE').sockets.size).toBe(1);
    end(direct(HOST, { kim: 'evsahibi0' })); await pass(200); expect(next.open()).toHaveLength(1);
  });
  it('nesne: çöp yağdıran konuk da ev de kapatılır, ağır ağır konuşan ev kalır', async () => {
    const { WebSocket } = net, codes: number[] = [];
    const flood = async (seat: string, count: number, gap: number) => {
      const s = new WebSocket(`ws://x/hat/oda/duel/ABCDE?yer=${seat}&kim=${seat}0000000`); s.onclose = (e) => { codes.push(e.code); };
      await pass(10); for (let i = 0; i < count; i++) { s.send('çöp'); if (gap) await pass(gap); }
      await pass(20); s.close(); await pass(20);
    };
    await flood('konuk', 300, 0); await flood('ev', 1000, 100); expect(codes).toEqual([]);
    await flood('konuk', 301, 0); await flood('ev', 901, 0); expect(codes).toEqual([FULL, FULL]);
  });
  it('nesne: aynı anda bir konuk (düello)', async () => {
    end(direct(HOST, { kim: 'evsahibi0' })); const guest = guestOf(direct(GUEST, { kim: 'konuk0000' })); await pass(200);
    net.deadDials = 99; guestOf(direct({ ...GUEST }, { kim: 'konuk0001' })); guest.stop(); await pass(100);
    const extra = guestOf(direct(GUEST, { kim: 'konuk0002' })); await pass(200); expect(extra.fails).toEqual(['full']);
  });
});

/** Trystero yerine: iki ucu `meet` ile aynı yoldan, ayrı bir odada buluşturan sahte yedek. */
function backup() {
  const log: string[] = [];
  const path = (code: string, accept: (l: PeerLink) => void, failed: (w: Failure) => void, table: Table): (() => void) => {
    log.push(table.seat ?? table.star ?? '?');
    const stop = meet(code, accept, failed, table, { base: 'ws://yedek', kim: `yedek${table.seat === 'host' ? 'ev0' : 'konuk'}` });
    return () => { log.push('kapandı'); stop(); };
  };
  return { log, path };
}
/** Yedek ayrı odadadır: sahte nesne oda adına bakar, bu yüzden kodu değiştirilir. */
const spareRoom = (path: ReturnType<typeof backup>['path']): ReturnType<typeof backup>['path'] => (_code, a, f, t) => path('MNPRS', a, f, t);
function both(options: { hostOurs?: boolean; guestOurs?: boolean; hostDelay?: number } = {}) {
  const hostSpare = backup(), guestSpare = backup();
  const ours = (kim: string, on: boolean): typeof meet => (c, a, f, t, o) => (on ? meet(c, a, f, t, { ...o, base: 'ws://x', kim }) : () => {});
  const hostWay = pair(ours('evsahibi0', options.hostOurs ?? true), spareRoom(hostSpare.path));
  const guestWay = pair(ours('konuk0000', options.guestOurs ?? true), spareRoom(guestSpare.path));
  return { hostSpare, guestSpare, host: () => end((c, a, f) => hostWay(c, a, f, HOST)), guest: () => guestOf((c, a, f) => guestWay(c, a, f, GUEST)) };
}

describe('way', () => {
  it('bizimki yürürse yedek hiç açılmaz', async () => {
    const w = both(), host = w.host(), guest = w.guest(); await pass(FALLBACK_MS + 2000);
    expect(host.got).toEqual(['katıl']); expect(host.links).toHaveLength(1); expect(guest.links).toHaveLength(1);
    expect(w.guestSpare.log).toEqual([]); expect(w.hostSpare.log).toEqual(['host']);
  });
  it('bizimki 7 snde kurulmazsa yedek açılır ve kazanır', async () => {
    const w = both({ hostOurs: false }), host = w.host(), guest = w.guest();
    await pass(FALLBACK_MS - 100); expect(w.guestSpare.log).toEqual([]);
    await pass(500); expect(host.got).toEqual(['katıl']); expect(guest.open()).toHaveLength(1);
    await pass(60_000); expect(guest.fails).toEqual([]); expect(w.guestSpare.log).toEqual(['guest']);
  });
  it('servis kapalıysa hemen yedek', async () => {
    const w = both(); const dial = net.WebSocket;
    vi.stubGlobal('WebSocket', class extends dial { constructor(url: string) { if (url.startsWith('ws://x')) throw new Error('kapalı'); super(url); } });
    const host = w.host(), guest = w.guest(); await pass(300);
    expect(host.got).toEqual(['katıl']); expect(guest.open()).toHaveLength(1);
  });
  it('iki yol da açılırsa ev tek hat alır: konuğun bıraktığı hiç konuşmaz', async () => {
    // Yedek aynı anda zorla başlatılır: servis "ulaşılamadı" der ama bizim yol da yürür.
    const hostSpare = backup(), guestSpare = backup();
    const hostWay = pair((c, a, f, t, o) => meet(c, a, f, t, { ...o, base: 'ws://x', kim: 'evsahibi0' }), spareRoom(hostSpare.path));
    const guestWay = pair((c, a, f, t, o) => { o!.down!(); return meet(c, a, f, t, { ...o, base: 'ws://x', kim: 'konuk0000', down: undefined }); }, spareRoom(guestSpare.path));
    const host = end((c, a, f) => hostWay(c, a, f, HOST)), guest = guestOf((c, a, f) => guestWay(c, a, f, GUEST));
    await pass(20_000);
    expect(host.got).toEqual(['katıl']); expect(host.links).toHaveLength(1); expect(guest.links).toHaveLength(1); expect(host.open()).toHaveLength(1);
    expect(net.pcs.filter((p) => p.connectionState === 'connected')).toHaveLength(2);
  });
  it('yeniden arayan aynı kişi eski hattın yerini alır; yabancıya canlı hat varken `full`', async () => {
    const w = both(), host = w.host(); let guest = w.guest(); await pass(200);
    net.pcs[0]!.channel!.mute = true; net.pcs[1]!.channel!.mute = true; // hat sessizce öldü
    guest.stop(); guest = w.guest(); await pass(500);
    expect(host.links).toHaveLength(2); expect(host.open()).toEqual([host.links[1]]); expect(host.got).toEqual(['katıl', 'katıl']);
    const other = end((c, a, f) => pair((...x) => meet(x[0], x[1], x[2], x[3], { ...x[4], base: 'ws://x', kim: 'yabanci00' }), () => () => {})(c, a, f, GUEST));
    await pass(1000); expect(other.fails).toEqual(['full']);
  });
  it('ev sahibinde yedeğin arızası, bizim yol ayaktayken odayı kapatmaz', async () => {
    const make = () => end((c, a, f) => pair((...x) => meet(x[0], x[1], x[2], x[3], { ...x[4], base: 'ws://x', kim: 'evsahibi0' }), (_c, _a, fail) => { fail('peer-connect-failed'); return () => {}; })(c, a, (w) => f(w), HOST));
    const up = make(); await pass(500); expect(up.fails).toEqual([]);
  });
  it('kimin ev sahibi olduğu bilinmiyorsa yalnız yedek; durdurunca iz kalmaz', async () => {
    const spare = backup(), ours = vi.fn(meet), stop = pair(ours, () => () => { spare.log.push('kapandı'); })('ABCDE', () => {}, () => {}, DUEL_TABLE);
    stop(); expect(ours).not.toHaveBeenCalled(); expect(spare.log).toEqual(['kapandı']);
    const w = both(), host = w.host(), guest = w.guest(); await pass(200); guest.stop(); host.stop(); await pass(1000);
    expect(vi.getTimerCount()).toBe(0);
  });
});
