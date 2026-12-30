/** Yeniden doğuşun defteri: yatıştırılmış koruyucuların bekleme süresi, basamağı ve en iyi süresi. Saf mantık; hikâyeye el sürmez. */

/** `wait` oyun saniyesi; `heft` ve `might` basamak başına can ve hasar artışı. */
export const AGAIN = { wait: 8 * 60, heft: 0.12, might: 0.06, most: 5 } as const;

export interface Past { /** Doğmasına kalan oyun süresi, sn; 0 hazır. */ left: number; /** Yenilmiş en yüksek basamak, 0 hiç. */ tier: number; /** En iyi süre, sn; 0 hiç. */ best: number }
export interface AgainSave { /** İlk ipucu söylendi. */ told: boolean; kept: Record<string, Past> }
/** Anı dövüşünün sonucu. */
export interface Victory { kind: string; tier: number; seconds: number; best: number; /** Eski süreyi geçti. */ record: boolean }
/** Koruyucunun o dövüşteki gücü: canını ve hasarını çarpar. */
export interface Terms { heft: number; might: number }
export const termsOf = (tier: number): Terms => ({ heft: 1 + AGAIN.heft * tier, might: 1 + AGAIN.might * tier });

const within = (v: unknown, most: number): number => { const n = Number(v); return n > 0 ? Math.min(n, most) : 0; };

export class Ledger {
  told = false;
  private readonly all = new Map<string, Past>();

  /** Menü ve mola sayılmaz: yalnız oyun akarken çağrılır. */
  tick(dt: number): void { for (const p of this.all.values()) p.left = Math.max(0, p.left - dt); }
  /** Hikâyede yatışanlar deftere girer; yeni yatışan bekler, eski kayıttan gelen hazırdır. */
  learn(kinds: readonly string[], ready = false): void { for (const kind of kinds) if (!this.all.has(kind)) this.all.set(kind, { left: ready ? 0 : AGAIN.wait, tier: 0, best: 0 }); }
  knows(kind: string): boolean { return this.all.has(kind); }
  left(kind: string): number { return this.all.get(kind)?.left ?? Infinity; }
  /** Sıradaki dövüşün basamağı. */
  next(kind: string): number { return Math.min(AGAIN.most, (this.all.get(kind)?.tier ?? 0) + 1); }
  won(kind: string, seconds: number): Victory {
    const tier = this.next(kind), past = this.all.get(kind), before = past?.best ?? 0, record = before > 0 && seconds < before, best = before > 0 ? Math.min(before, seconds) : seconds;
    this.all.set(kind, { left: AGAIN.wait, tier, best });
    return { kind, tier, seconds, best, record };
  }

  save(): AgainSave { return { told: this.told, kept: Object.fromEntries([...this.all].map(([kind, p]) => [kind, { ...p }])) }; }
  /** `calmed`: hikâyede yatışmış olanlar; defterde olmayan başka tür yok sayılır. */
  restore(save: AgainSave | undefined, calmed: readonly string[]): void {
    this.all.clear();
    this.told = save?.told === true;
    for (const kind of calmed) { const p = save?.kept?.[kind]; if (p) this.all.set(kind, { left: within(p.left, AGAIN.wait), tier: Math.floor(within(p.tier, AGAIN.most)), best: within(p.best, Infinity) }); }
    this.learn(calmed, true);
  }
}
