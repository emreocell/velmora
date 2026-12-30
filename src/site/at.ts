/** Atın üç hâli: solda çizimi, sağda aynı hâlin oyundaki koşusu. */
import { Reel, type Projector } from './film';

export class Horses {
  private at = 2; private readonly picks: HTMLButtonElement[]; private readonly art: Reel; private readonly game: Reel;
  constructor(root: HTMLElement, projector: Projector) {
    this.art = new Reel(root.querySelector('.cizim')!, projector, { still: true }); this.game = new Reel(root.querySelector('.oyunda')!, projector); this.picks = [...root.querySelectorAll<HTMLButtonElement>('.haller button')]; this.picks.forEach((b, i) => { b.onclick = () => this.show(i, true); }); this.show(this.at);
  }
  step(by: number): void { this.show(Math.min(this.picks.length - 1, Math.max(0, this.at + by)), true); }
  private show(i: number, byHand = false): void { this.at = i; this.picks.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); const n = this.picks.length; this.art.show(`anime/at-${i + 1}`); this.game.show(`klip/at-${i + 1}`, byHand, [`klip/at-${((i + 1) % n) + 1}`]); }
}
