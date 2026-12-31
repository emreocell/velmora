/** Odaya giden yol: oda aç, koda gir, hat kopunca geri dön. Doğrudan bağlantıda hakem açanın sekmesindedir. Sahne ve DOM bilmez. */
import type { Refusal } from './hub';
import type { Host } from './host';
import type { Link } from './link';
import type { Failure, Table } from './queue';
import type { Speaker } from './speaker';
import type { Status } from './meet';

/** `lost` geri dönülemedi, `silent` sunucu hiç karşılık vermedi. */
export type Trouble = Failure | Refusal | 'lost' | 'silent';
export interface Wire {
  /** Doğrudan bağlantı yalnız arkadaş odasında yüklenir. */
  peers?: () => Promise<Pick<typeof import('./way'), 'connect'>>;
  /** Açıkça ayarlanmışsa yedek sunucu. */ server: string; dial(url: string): Link;
  /** Saniye. */ clock(): number;
}
/** Kopan hat yeniden aranır: iki arama arası, bir aramanın süresi ve toplam sabır, sn. Sonuncusu sunucunun koltuğu beklettiği süredir. */
const REDIAL = 1.2, ATTEMPT = 5, GIVE_UP = 15;
/** Oda bu kadar gelmezse sunucu yok sayılır, sn. */
const PATIENCE = 8, PEER_PATIENCE = 45, NOTICE = 2;

export abstract class Line<M extends { k: string }, S extends { k: string }> {
  abstract readonly client: Speaker<M, S>;
  /** Son sorun; yeni denemeyle silinir. */ trouble: Trouble | null = null;
  /** Odanın açılması ya da robot bekleniyor. */ waiting = false;
  /** Beklerken neredeyiz: açan daha gelmedi ya da hat kuruluyor; bilinmiyorsa boş. */ stage: Status | null = null;
  protected host?: Host<M>;
  protected askedAt = 0;
  protected noticeUntil = -Infinity;
  private disconnect?: () => void;
  private attempt = 0;
  private lostAt = -1;
  private dialAt = 0;

  constructor(protected readonly w: Wire) {}

  /** Açanın sekmesindeki hakem. */ protected abstract preside(): Host<M>;
  /** Odada başkası da var: bağlantı hatası odayı kapatmaz. */ protected abstract get met(): boolean;

  readonly now = (): number => this.time();
  protected time(): number { return this.w.clock(); }
  get direct(): boolean { return !this.w.server && !!this.w.peers; }
  /** Tarayıcılar doğrudan bağlanabilir: karşıdaki IP adresini görebilir. */ get exposed(): boolean { return this.direct; }
  get online(): boolean { return this.direct || !!this.w.server; }
  get restored(): boolean { return this.now() < this.noticeUntil; }
  /** Hat koptu, geri dönmeye çalışılıyor. */ get broken(): boolean { return this.lostAt >= 0; }
  /** Hakem bu sekmede. */ get hosting(): boolean { return this.host !== undefined; }

  leave(): void {
    this.attempt++;
    // Açanın vedası konuğa ulaşır: kopan hat değil, ayrılan kişi görülür.
    const { host } = this; this.host = undefined; if (host) { this.client.bye(); host.step(); }
    this.client.leave(); this.disconnect?.(); this.disconnect = undefined; this.stage = null; this.noticeUntil = -Infinity;
    this.lostAt = -1; this.waiting = false; this.trouble = null;
  }
  /** Oyundan önce, her karede. */
  step(_dt: number): void {
    this.host?.step();
    const now = this.now();
    if (this.broken) {
      if (now - this.lostAt > GIVE_UP) this.fail('lost'); else if (now >= this.dialAt) this.dial(this.client.code, this.client.name, now);
    } else if (this.waiting && now - this.askedAt > (this.direct ? PEER_PATIENCE : PATIENCE)) this.fail(this.direct ? 'peer-connect-failed' : 'silent');
  }

  protected ask(code: string, name: string): void { if (!this.online) return; this.waiting = true; this.askedAt = this.now(); this.dial(code, name, this.askedAt); }
  protected notice(): void { this.noticeUntil = this.now() + NOTICE; }
  protected seated(): void { if (this.broken) this.notice(); this.waiting = false; this.stage = null; this.lostAt = -1; this.trouble = null; }
  /** Dönerken odası silinmiş bulan için sözün aslı "geri dönülemedi"dir. */
  protected refused(why: Refusal): void { this.fail(this.broken && why === 'missing' ? 'lost' : why); }
  protected dropped(): void {
    if (this.host) { this.fail('closed'); return; }
    if (this.waiting) { this.fail(this.direct ? 'peer-connect-failed' : 'silent'); return; } if (!this.client.code) return;
    const now = this.now(); if (!this.broken) this.lostAt = now; this.dialAt = now + REDIAL;
  }
  private dial(code: string, name: string, now: number): void {
    this.dialAt = now + ATTEMPT;
    if (this.direct) { this.peer(code, name); return; }
    let link: Link; try { link = this.w.dial(this.w.server); } catch { this.fail('silent'); return; }
    this.client.join(link, code, name, now);
  }
  private peer(code: string, name: string): void {
    const attempt = ++this.attempt;
    this.disconnect?.(); this.disconnect = undefined;
    if (!code) {
      const host = this.host = this.preside();
      this.client.join(host.local.a, '', name, this.now());
      host.step();
      code = this.client.code;
    }
    const failed = (why: Failure): void => {
      if (attempt !== this.attempt || this.host && this.met) return;
      if (this.broken) this.dialAt = this.now() + REDIAL;
      else this.fail(why);
    };
    void this.w.peers!().then(({ connect }) => {
      if (attempt !== this.attempt) return;
      this.disconnect = connect(code, link => {
        if (attempt !== this.attempt) return;
        if (this.host) this.host.accept(link, code);
        else this.client.join(link, code, name, this.now());
      }, failed, this.table, (status) => { if (attempt === this.attempt) this.stage = status; });
    }).catch(() => failed('peer-connect-failed'));
  }
  /** Bağlantının oyunu, büyüklüğü ve bu ekranın yeri. */ protected abstract get table(): Table;
  protected fail(why: Trouble): void { this.leave(); this.trouble = why; }
}
