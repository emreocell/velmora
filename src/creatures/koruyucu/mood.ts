import { MathUtils } from 'three';
import type { Atmosphere } from '../../contracts';

/** Koruyucu sahneyi en çok bu kadar karartır: hamlesi ve kahraman hep seçilsin. */
const DARKEST = 0.45;

/** Dövüşün havası: karartma ve rüzgâr şiddeti üstüne eklenir, bırakılınca eski hâline döner. */
export class Mood {
  dark = 0;
  gale = 0;
  private laidDark = 0;
  private laidGale = 0;
  constructor(private readonly air: Atmosphere, private readonly rate = 1.2) {}

  update(dt: number): void {
    this.lay(MathUtils.damp(this.laidDark, Math.min(DARKEST, this.dark), this.rate, dt), MathUtils.damp(this.laidGale, this.gale, this.rate, dt));
  }
  release(): void {
    this.dark = this.gale = 0;
    this.lay(0, 0);
  }
  private lay(dark: number, gale: number): void {
    const { air } = this;
    air.darken = Math.max(0, air.darken + dark - this.laidDark);
    air.wind.strength = Math.max(0, air.wind.strength + gale - this.laidGale);
    this.laidDark = dark;
    this.laidGale = gale;
  }
}
