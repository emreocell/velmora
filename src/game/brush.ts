import type { GameFlow } from '.';

/**
 * Son çizgide fare ve parmağı fırçaya çevirir. Bakış girdisi oyun yüzeyine basınca başladığından, çizim süresince
 * üstüne saydam bir katman gelir; fare kilidi de açılır.
 */
export class Brush {
  private readonly sheet = document.createElement('div');

  /** `free`: fare kilidini bırakır, `grip`: geri alır. */
  constructor(parent: HTMLElement, private readonly flow: GameFlow, private readonly free: () => void = () => {}, private readonly grip: () => void = () => {}) {
    const { sheet } = this;
    sheet.style.cssText = 'position:fixed;inset:0;touch-action:none;cursor:var(--imlec-kalem,crosshair)';
    sheet.hidden = true;
    parent.append(sheet);
    const move = (e: PointerEvent, down: boolean): void => flow.movePen((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, down);
    sheet.addEventListener('pointerdown', (e) => { sheet.setPointerCapture(e.pointerId); move(e, true); });
    sheet.addEventListener('pointermove', (e) => move(e, e.buttons > 0));
    for (const kind of ['pointerup', 'pointercancel'] as const) sheet.addEventListener(kind, (e) => move(e, false));
  }
  update(): void {
    const { sheet, flow } = this;
    if (sheet.hidden !== flow.drawing) return;
    sheet.hidden = !flow.drawing;
    if (flow.drawing) this.free(); else this.grip();
  }
  dispose(): void { this.sheet.remove(); }
}
