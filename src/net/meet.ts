/** Kendi buluşma noktamız: Worker yalnız SDP ve ICE adayı taşır, veri iki tarayıcı arasında tek sıralı güvenilir kanaldan geçer.
 *  Teklifi hep konuk yapar (çakışma olmaz); adaylar geldikçe yollanır (trickle). */
import { isCode } from '../duel/protocol';
import { relays } from './ice';
import { DUEL_TABLE, PeerLink, type Failure, type Pipe, type Table } from './queue';
import { MEET_PATH, REPLACED, parseDown, type Data, type Down, type Kind, type Up } from './signal';

/** Açılmayan deneme bırakılır ve yenisi başlar; en çok bu kadar kez. */
const ATTEMPT_MS = 6000, ATTEMPTS = 4, HOST_ATTEMPT_MS = 20_000;
const BACKOFF = [1000, 2000, 4000, 8000, 16_000, 30_000];
const BEAT_MS = 30_000, PING_LIMIT_MS = 5000, FAREWELL_MS = 300;
/** Kanalın tamponu bundan doluyken sıra bekler: eski konum yenisiyle değişebilsin. */
const HIGH_WATER = 16 * 1024;
/** Kanaldaki kendi yoklamamız; oyunun iletileri JSON'dur, bununla başlamaz. */
const CONTROL = '\u0001';
const STUN: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];

const word = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
/** Bu sekmenin adı: yeniden arayan aynı kişi tanınsın. */
const SELF = word();

export type Status = 'ev-yok' | 'hat-kuruluyor';
/** `later`: yer dolu görünüyor ama eski hat ölmüş olabilir; yanıtsız bırakılır, konuk yine dener. */
export type Admission = 'yes' | 'later' | 'full';
export interface MeetOptions {
  kim?: string;
  status?(status: Status): void;
  /** Servise hiç ulaşılamadı. */ down?(): void;
  /** Ev sahibi: bu kişi alınsın mı. */ admit?(kim: string): Admission;
  /** `wss://alan`; yoksa sayfanın adresi. */ base?: string;
  policy?: RTCIceTransportPolicy;
}

/** Açık kanalı ortak hatta çevirir. */
function wire(pc: RTCPeerConnection, channel: RTCDataChannel, who: string): PeerLink {
  const waiting = new Map<number, () => void>();
  let pings = 0;
  const pipe: Pipe = {
    async send(text) {
      if (channel.bufferedAmount > HIGH_WATER) {
        await new Promise<void>((done) => { channel.bufferedAmountLowThreshold = HIGH_WATER; channel.onbufferedamountlow = () => done(); channel.addEventListener('close', () => done(), { once: true }); });
      }
      channel.send(text);
    },
    ping: () => new Promise((done, fail) => {
      const n = ++pings, at = performance.now(), late = setTimeout(() => { waiting.delete(n); fail(new Error('ping')); }, PING_LIMIT_MS);
      waiting.set(n, () => { clearTimeout(late); waiting.delete(n); done(performance.now() - at); });
      try { channel.send(`${CONTROL}p${n}`); } catch (e) { clearTimeout(late); fail(e); }
    }),
    // Kanal tamponu boşalmadan bağlantı kapatılmaz.
    close() { channel.close(); setTimeout(() => pc.close(), FAREWELL_MS); },
  };
  const link = new PeerLink(who, pipe);
  channel.onmessage = ({ data }) => {
    if (typeof data !== 'string') return;
    if (!data.startsWith(CONTROL)) { link.receive(data); return; }
    link.heardAt = performance.now();
    if (data[1] === 'p') { if (channel.readyState === 'open') channel.send(`${CONTROL}o${data.slice(2)}`); }
    else waiting.get(Number(data.slice(2)))?.();
  };
  channel.onclose = () => link.close();
  return link;
}

/** Bir denemenin bağlantısı: aday sırası ve gelen sözlerin sırayla işlenmesi. */
function attemptOn(config: RTCConfiguration, n: string, say: (data: Data) => void) {
  const pc = new RTCPeerConnection(config);
  // Adaylar, kendi tarifimiz gitmeden yollanmaz.
  let told = false, chain = Promise.resolve();
  const early: Data[] = [];
  pc.onicecandidate = ({ candidate }) => {
    if (!candidate) return;
    const { candidate: line = '', sdpMid = null, sdpMLineIndex = null } = candidate.toJSON(), data: Data = { n, ice: { candidate: line, sdpMid, sdpMLineIndex } };
    if (told) say(data); else early.push(data);
  };
  return {
    pc, n,
    link: undefined as PeerLink | undefined,
    /** Karşının sözü, geldiği sırayla: tariften önce aday eklenmez. */
    then(work: () => Promise<void>): void { chain = chain.then(work).catch(() => {}); },
    async describe(type: 'offer' | 'answer'): Promise<void> {
      const made = type === 'offer' ? await pc.createOffer() : await pc.createAnswer();
      await pc.setLocalDescription(made);
      say({ n, type, sdp: made.sdp! }); told = true; for (const data of early.splice(0)) say(data);
    },
  };
}
type Attempt = ReturnType<typeof attemptOn>;

export function connect(code: string, accept: (link: PeerLink) => void, failed: (why: Failure) => void, table: Table = DUEL_TABLE, options: MeetOptions = {}): () => void {
  const role = (table.seat ?? table.star) === 'host' ? 'ev' : 'konuk', kind: Kind = table.app !== DUEL_TABLE.app ? 'birlik' : table.most > DUEL_TABLE.most ? 'kupa' : 'duel';
  const kim = options.kim ?? SELF, base = options.base ?? (typeof location === 'undefined' ? '' : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  let left = false, socket: WebSocket | undefined, reached = false, tries = 0, retry: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setInterval> | undefined;
  const config: Promise<RTCConfiguration> = relays().then((turn) => ({ iceServers: [...STUN, ...turn], ...(options.policy && { iceTransportPolicy: options.policy }) }));

  const send = (m: Up): void => { if (socket?.readyState === 1) socket.send(JSON.stringify(m)); };
  const hangUp = (): void => {
    clearTimeout(retry); clearInterval(beat);
    const s = socket; socket = undefined; s?.close(1000);
  };
  const dial = (): void => {
    let s: WebSocket;
    try { s = new WebSocket(`${base}${MEET_PATH}/${kind}/${code}?yer=${role}&kim=${kim}`); }
    catch { lost(); return; }
    socket = s;
    s.onopen = () => { reached = true; tries = 0; beat = setInterval(() => { if (s.readyState === 1) s.send('ping'); }, BEAT_MS); };
    s.onmessage = ({ data }) => { if (s !== socket || typeof data !== 'string') return; const m = parseDown(data); if (m) (role === 'ev' ? asHost : asGuest)(m); };
    s.onerror = () => {};
    s.onclose = (e) => {
      if (s !== socket) return;
      socket = undefined; clearInterval(beat);
      if (e.code !== REPLACED) lost();
    };
  };
  const lost = (): void => {
    if (left) return;
    if (!reached) { reached = true; options.down?.(); if (left) return; }
    retry = setTimeout(dial, BACKOFF[Math.min(tries++, BACKOFF.length - 1)]);
  };

  // Ev sahibi: her konuk için tek deneme.
  const guests = new Map<string, Attempt>();
  const admit = options.admit ?? ((who: string): Admission => ([...guests].filter(([id, a]) => id !== who && a.link?.open).length < table.most - 1 ? 'yes' : 'full'));
  const forget = (who: string, a: Attempt): void => { if (guests.get(who) !== a) return; guests.delete(who); if (a.link) a.link.close(); else a.pc.close(); };
  const asHost = (m: Down): void => {
    if (m.k !== 'sinyal') return;
    const { from, data } = m;
    void config.then((rtc) => {
      if (left) return;
      let a = guests.get(from);
      if ('type' in data) {
        if (data.type !== 'offer' || a?.n === data.n) return;
        const answer = admit(from);
        if (answer !== 'yes') { if (answer === 'full') send({ k: 'dolu', to: from }); return; }
        // Aynı kişi yeniden arıyorsa eski denemesi de hattı da geçersizdir.
        if (a) forget(from, a);
        const made = a = attemptOn(rtc, data.n, (d) => send({ k: 'sinyal', to: from, data: d }));
        guests.set(from, made);
        const late = setTimeout(() => forget(from, made), HOST_ATTEMPT_MS);
        made.pc.ondatachannel = ({ channel }) => {
          const ready = (): void => {
            clearTimeout(late);
            if (left || made.link || guests.get(from) !== made) return;
            made.link = wire(made.pc, channel, from); accept(made.link);
          };
          if (channel.readyState === 'open') ready(); else channel.onopen = ready;
        };
        made.pc.onconnectionstatechange = () => { if (made.pc.connectionState === 'failed') { clearTimeout(late); forget(from, made); } };
        made.then(async () => { await made.pc.setRemoteDescription({ type: 'offer', sdp: data.sdp }); await made.describe('answer'); });
      } else if (a?.n === data.n) {
        const { pc } = a; a.then(() => pc.addIceCandidate(data.ice));
      }
    });
  };

  // Konuk: ev burada oldukça dener.
  let current: Attempt | undefined, timer: ReturnType<typeof setTimeout> | undefined, here = false, made = 0, starting = false, joined: PeerLink | undefined, evKim = 'ev';
  const drop = (): void => { clearTimeout(timer); current?.pc.close(); current = undefined; };
  const attempt = async (): Promise<void> => {
    if (left || joined || current || starting || !here) return;
    if (made >= ATTEMPTS) { stop(); failed('peer-connect-failed'); return; }
    made++; starting = true;
    const rtc = await config;
    starting = false; if (left) return;
    const a = current = attemptOn(rtc, word(), (data) => send({ k: 'sinyal', data }));
    const again = (): void => { if (current !== a) return; drop(); void attempt(); };
    timer = setTimeout(again, ATTEMPT_MS);
    const channel = a.pc.createDataChannel('hat', { ordered: true });
    channel.onopen = () => {
      if (current !== a || left) return;
      clearTimeout(timer); joined = a.link = wire(a.pc, channel, evKim);
      // Buluşma bitti: sinyal hattı yerini başkasına bırakır.
      hangUp(); accept(joined);
    };
    a.pc.onconnectionstatechange = () => { if (a.pc.connectionState !== 'failed') return; if (a.link) a.link.close(); else again(); };
    a.then(() => a.describe('offer'));
  };
  const asGuest = (m: Down): void => {
    if (m.k === 'dolu') { stop(); failed('full'); return; }
    if (m.k === 'ev') { here = m.here; options.status?.(here ? 'hat-kuruluyor' : 'ev-yok'); void attempt(); return; }
    const a = current, { data } = m;
    if (!a || a.n !== data.n) return;
    evKim = m.from;
    if ('type' in data) { if (data.type === 'answer') a.then(() => a.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp })); }
    else a.then(() => a.pc.addIceCandidate(data.ice));
  };

  const stop = (): void => {
    if (left) return;
    left = true; hangUp();
    if (joined) joined.close(); else drop();
    for (const [who, a] of guests) forget(who, a);
  };
  // Çağıran dönen işlevi almadan hiçbir şey olmasın.
  queueMicrotask(() => { if (left) return; if (isCode(code)) dial(); else failed('peer-connect-failed'); });
  return stop;
}
