import type { HoldKey, Load } from '../combat/hold';
import type { Weapon } from '../contracts';
import { FOCUS } from './tuning';

export interface Holding { readonly key: HoldKey; readonly load: Load }
export interface FocusHost { /** Dünya zamanı buradan yavaşlar. */ readonly fx?: { focus: number } | undefined; on(): boolean }

/**
 * Basılı tutarken dünyanın yavaşlaması. Gerçek süreyle akar: dolum hızı değişmez. Dolunca, bırakınca ya da süre bitince
 * kendisi geri gelir; aynı basış ikinci kez yavaşlatmaz, yenisi `rest` kadar bekler.
 */
export class Focus {
  /** 0..1: görüntü ve ses bunu okur. */ share = 0;
  private spent = 0;
  private rest = 0;
  private depth: number = FOCUS.spell;
  private last: Holding | null = null;

  constructor(private readonly host: FocusHost) {}

  update(dt: number, holding: Holding | null, weapon: Weapon): void {
    const { host } = this, strike = holding?.key === 'attack';
    this.rest = Math.max(0, this.rest - dt);
    if (holding !== this.last) { if (this.spent > 0) this.rest = FOCUS.rest; this.spent = 0; this.last = this.rest > 0 ? null : holding; }
    const from = strike && weapon === 'bow' ? FOCUS.bowFrom : FOCUS.from, on = holding !== null && this.last === holding && host.on() && holding.load.time >= from && holding.load.share < 1 && !holding.load.stalled && this.spent < FOCUS.most;
    if (on) { this.spent += dt; this.depth = strike ? FOCUS.strike : FOCUS.spell; } else if (this.spent > 0) this.spent = FOCUS.most;
    this.share = Math.min(1, Math.max(0, this.share + (on ? dt / FOCUS.sink : -dt / FOCUS.rise)));
    const k = this.share * this.share * (3 - 2 * this.share);
    if (host.fx) host.fx.focus = 1 + (this.depth - 1) * k;
  }
  clear(): void { this.share = this.spent = this.rest = 0; this.last = null; if (this.host.fx) this.host.fx.focus = 1; }
}
