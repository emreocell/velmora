/** İki taşıma yolunun (kendi WebRTC'miz ve Trystero) ortak hattı: tek sıra, gecikme ölçümü, kapanış. */
import type { Link } from './link';

const SAMPLE_MS = 1000;
const MAX_WAIT_MS = 60;
const WINDOW = 6; // 30 Hz'de 200 ms
/** Yalnız sonu değerli olan iletiler: konum ve koruyucunun hâli. Aynı koltuğunki yenisiyle değişir. */
const LATEST = /^\{"k":"(?:pose|guard)",(?:"seat":\d,)?/;

/** Taşıyıcıdan beklenen. */
export interface Pipe {
  send(text: string): Promise<unknown>;
  /** Gidiş dönüş, ms; karşılık yoksa reddeder. */ ping(): Promise<number>;
  /** Hat kapandı ve sıradaki söz gitti. */ close?(): void;
}
/** Oda türü: ayrı oyunlar birbirini görmez. `star`: ikiden çok kişide herkes yalnız ev sahibine bağlanır.
 *  `seat`: kendi buluşma noktamız kimin ev sahibi olduğunu bilmek ister; `star` varsa gerekmez. */
export interface Table { app: string; channel: string; most: number; star?: 'host' | 'guest'; seat?: 'host' | 'guest' }
export const DUEL_TABLE: Table = { app: 'arkadas-duellosu', channel: 'duel', most: 2 };
/** Turnuva maçı: rakip ve en çok altı izleyen, hepsi yalnız ev sahibine bağlı. */
export const CUP_TABLE: Table = { ...DUEL_TABLE, most: 8 };
export type Failure = 'peer-connect-failed' | 'full';

/** Tek sıralı hat; kapanırken sıradaki söz yine gider. Birikmiş durum yenilenince sıranın sonuna geçer. */
export class PeerLink implements Link {
  open = true;
  wait = 0;
  /** Karşıdan son ses, `performance.now` ms. */ heardAt = performance.now();
  private listener?: Parameters<Link['listen']>[0];
  private readonly queue: { key?: string; text: string }[] = [];
  private paced?: string;
  private sending = false;
  private sentPoses = 0;
  private checkpoint?: Promise<void>;
  private timer?: ReturnType<typeof setInterval>;

  constructor(readonly id: string, private readonly pipe: Pipe) {
    this.timer = setInterval(this.measure, SAMPLE_MS);
    this.measure();
  }
  listen(on: Parameters<Link['listen']>[0]): void { this.listener = on; }
  receive(text: string): void { if (!this.open) return; this.heardAt = performance.now(); this.listener?.message(text); }
  send(text: string): void {
    if (!this.open) return;
    const key = LATEST.exec(text)?.[0];
    if (key) { const old = this.queue.findIndex(q => q.key === key); if (old >= 0) this.queue.splice(old, 1); this.paced ??= key; }
    this.queue.push({ key, text });
    if (!this.sending) void this.drain();
  }
  close(): void {
    if (!this.open) return;
    this.open = false; clearInterval(this.timer); this.listener?.close();
    if (!this.sending) this.pipe.close?.();
  }
  private readonly measure = (): void => {
    void this.pipe.ping().then(ms => { this.heardAt = performance.now(); this.wait = Math.min(MAX_WAIT_MS, ms / 2) / 1000; }, () => this.close());
  };
  private async drain(): Promise<void> {
    this.sending = true;
    try {
      while (this.queue.length) {
        const { key, text } = this.queue.shift()!;
        await this.pipe.send(text);
        // Tarayıcı tamponu dolmadan önce de kayıp fark edilir.
        if (key && key === this.paced && ++this.sentPoses === WINDOW) {
          this.sentPoses = 0;
          if (this.checkpoint) await this.checkpoint;
          this.checkpoint = this.pipe.ping().then(() => {}, () => this.close());
        }
      }
    } catch { this.queue.length = 0; this.close(); }
    finally { this.sending = false; if (!this.open) this.pipe.close?.(); }
  }
}
