/** Odanın istemci ucundaki ortak iş: hatta oturma, saat eşleme, damga ve sıra. Ne konuşulduğunu alt sınıf bilir. */
import { SAY, Talk, Voice, cleanSay, type SaidMsg } from './chat';
import type { Stamp } from './check';
import type { Refusal } from './hub';
import type { Link } from './link';

/** Durum aralığı ve saat ölçüm aralığı, sn; ilk ölçümler sık yapılır. */
const POSE_EVERY = 1 / 30, PING_EVERY = 1, PING_FIRST = 0.12, FIRST = 6;
/** Saat, yakındaki en hızlı ölçüme göre kurulur. */
const SAMPLES = 10, SLEW = 0.05;

export interface RoomMsg { k: 'room'; code: string; seat: number; seed: number; key: string; now: number }
type Heard = { k: string } & Partial<Stamp>;
const short = (_: string, v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);

export abstract class Speaker<Out extends { k: string }, In extends { k: string }> {
  code = ''; seed = 0; key = ''; name = '';
  /** Gidiş dönüş, sn. */ trip = 0;
  inRoom = false;
  /** Odadaki yazışma. */ readonly talk = new Talk();
  /** Kapının beni tanıdığı sayı. */ private self = -1;
  private readonly voice = new Voice(SAY.burst - 1);
  protected link: Link | null = null;
  protected now = 0;
  protected offset = 0;
  /** Yollanan atışların sayısı; koltuk değişince baştan. */ protected shots = 0;
  private aim = 0;
  private readonly samples: { trip: number; offset: number }[] = [];
  private pinged = -Infinity;
  private pings = 0;
  private posed = -Infinity;
  private line = 0;
  private sent = 0;
  private received = 0;
  private epoch = 0;

  get server(): number { return this.now + this.offset; }

  protected abstract parse(text: string): (In & Stamp) | null;
  protected abstract knock(code: string, name: string, key: string): Out;
  /** Kendi odasına mı dönüyor, yeni odaya mı giriyor; hat takılmadan önce. */ protected abstract entering(back: boolean): void;
  protected abstract seated(m: RoomMsg): void;
  protected abstract take(m: In): void;
  /** Evre atladı: eski yollar unutulur. */ protected abstract renewed(): void;
  protected abstract refused(why: Refusal): void;
  /** Hat koptu; aynı anahtarla dönülebilir. */ protected abstract dropped(): void;
  /** Vedadan sonra odadan kalan her şey. */ protected abstract forget(): void;

  /** Yeni hatla odaya girer; `key` doluysa kendi koltuğuna döner. Boş kod yeni oda açar. */
  join(link: Link, code: string, name: string, now: number): void {
    const old = this.link; this.link = link; old?.close(); this.inRoom = false;
    this.line = this.sent = this.received = this.epoch = 0; const back = code !== '' && code === this.code; if (!back) this.talk.clear(); this.entering(back); this.name = name; this.now = now; this.samples.length = 0; this.pings = 0; this.pinged = this.posed = -Infinity;
    link.listen({ message: (text) => { if (this.link === link) this.hear(text); }, close: () => { if (this.link !== link) return; this.link = null; this.inRoom = false; this.dropped(); } });
    this.send(this.knock(code, name, code === this.code ? this.key : ''));
  }
  /** Vedalaşır; odayı `leave` unutur. */
  bye(): void { this.send({ k: 'bye' } as Out); }
  /** Vedalaşır ve odayı unutur; donanım kalır. */
  leave(): void {
    const { link } = this; if (link) { this.bye(); this.link = null; link.close(); }
    this.inRoom = false; this.code = this.key = ''; this.shots = 0; this.talk.clear(); this.forget();
  }
  /** Odaya yazar; söz ekrana kapıdan dönünce düşer. Boşsa, oda yoksa ya da çok sıksa `false`. */
  say(raw: string): boolean {
    const text = cleanSay(raw); if (!text || !this.inRoom || !this.voice.spend(this.now)) return false;
    this.send({ k: 'say', text } as unknown as Out); return true;
  }
  update(now: number, dt: number): void {
    this.now = now; if (!this.link || !this.inRoom) return;
    const gap = this.aim - this.offset; this.offset += Math.abs(gap) > 0.25 ? gap : Math.max(-SLEW * dt, Math.min(SLEW * dt, gap));
    if (now - this.pinged >= (this.pings < FIRST ? PING_FIRST : PING_EVERY)) { this.pinged = now; this.pings++; this.send({ k: 'ping', t: now } as unknown as Out); }
  }

  /** Durum 30 Hz'i aşmadan yollanır; `true` dönerse çağıran doldurduğu durumu verir. */
  get due(): boolean { return this.inRoom && this.now - this.posed >= POSE_EVERY * 0.95; }
  protected stamp(): number { this.posed = this.now; return this.server; }

  protected send(m: Out): void {
    if (!this.inRoom && m.k !== 'join') return;
    this.link?.send(JSON.stringify({ ...m, line: this.line, seq: ++this.sent, epoch: this.epoch }, short));
  }
  private hear(text: string): void {
    const said = this.parse(text); if (!said) return; const m = said as unknown as Heard & Stamp;
    if (m.k === 'no') { this.refused((m as unknown as { why: Refusal }).why); return; }
    if (m.k === 'room') {
      if (this.inRoom || !m.line) return;
      this.line = m.line; this.epoch = m.epoch;
    }
    if (!this.line || this.line !== m.line || m.seq <= this.received || m.epoch < this.epoch) return;
    if (m.epoch > this.epoch) {
      if (m.k !== 'match') return;
      this.epoch = m.epoch; this.renewed();
    }
    this.received = m.seq;
    if (m.k === 'pong') { const { t, now } = m as unknown as { t: number; now: number }; this.sync(t, now); return; }
    if (m.k === 'say') { const { from, name, text } = m as unknown as SaidMsg; this.talk.hear(from === this.self, name, text); return; }
    if (m.k !== 'room') { this.take(said); return; }
    const room = m as unknown as RoomMsg; if (room.key !== this.key) this.shots = 0;
    this.code = room.code; this.seed = room.seed; this.key = room.key; this.self = room.seat; this.inRoom = true; this.offset = this.aim = room.now - this.now;
    this.seated(room);
  }
  private sync(sent: number, server: number): void {
    const trip = this.now - sent; this.samples.push({ trip, offset: server - sent - trip / 2 }); if (this.samples.length > SAMPLES) this.samples.shift();
    let best = this.samples[0]!; for (const s of this.samples) if (s.trip < best.trip) best = s;
    this.trip = best.trip; this.aim = best.offset; if (this.samples.length === 1) this.offset = this.aim;
  }
}
