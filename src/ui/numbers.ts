/** İsabet sayıları: vurulanın yanında, elementin renginde, kısa ömürlü. Aynı hedefe peş peşe gelenler tek sayıda toplanır. */
import type { Element } from '../contracts';
import type { HitMark } from '../game/foes';
import type { Panel, Shell, View } from '.';
import { CHALK, ELEMENT_COLOR, SHADE, Sheet, clamp01, hash, smooth } from './ink';
import { project } from './project';

export interface Note { to: string; amount: number; element: Element | null; strong: boolean; x: number; y: number; z: number; age: number; /** Kaçıncı yazı; yana kayışı belirler. */ turn: number }
/** Bu kadar yeni bir yazıya eklenir; bu kadar sonra silinir, sn. */
export const GATHER = 0.5, LIFE = 0.95;
const NOTES = 8, W = 96, H = 48, POP = 0.14, POP_SIZE = 0.45, FADE_AT = 0.6, RISE = 30, ASIDE = 62, SPREAD = 22, FAR = 14, LEAST = 0.68, STRONG = 1.28;
const FONT = '700 27px "Alegreya Sans"', OUTLINE = 5, HALO = 11;

export const blankNotes = (): Note[] => Array.from({ length: NOTES }, () => ({ to: '', amount: 0, element: null, strong: false, x: 0, y: 0, z: 0, age: LIFE, turn: 0 }));
/** İsabeti süren yazıya ekler ya da en eski yazının yerine koyar; sırasını verir. */
export function gather(notes: Note[], hit: HitMark, turn: number): number {
  let at = 0;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i]!;
    if (n.to === hit.to && n.age < GATHER) { n.amount += hit.amount; n.element = hit.element ?? n.element; n.strong ||= hit.strong; n.age = 0; n.x = hit.x; n.y = hit.y; n.z = hit.z; return i; }
    if (n.age > notes[at]!.age) at = i;
  }
  const n = notes[at]!;
  n.to = hit.to; n.amount = hit.amount; n.element = hit.element; n.strong = hit.strong; n.x = hit.x; n.y = hit.y; n.z = hit.z; n.age = 0; n.turn = turn;
  return at;
}

export class Numbers implements Panel {
  private readonly notes = blankNotes(); private readonly sheets: Sheet[]; private turn = 0;
  constructor(parent: HTMLElement, private readonly shell: Shell) {
    this.sheets = this.notes.map(() => { const s = new Sheet(parent, 'number'); s.fit(W, H); s.el.hidden = true; return s; });
  }
  layout(): void { /* Yazılar dünyaya bağlıdır. */ }

  update(dt: number, v: View, hidden = false): void {
    const { model, ctx } = this.shell, { hits, settings } = model, on = (settings.numbers ?? true) && !hidden;
    for (const n of this.notes) n.age = Math.min(LIFE, n.age + dt);
    if (hits) { if (on) for (const hit of hits) this.write(gather(this.notes, hit, this.turn++)); hits.length = 0; }
    for (let i = 0; i < NOTES; i++) {
      const n = this.notes[i]!, { el } = this.sheets[i]!, live = on && n.age < LIFE;
      if (!live) { if (!el.hidden) el.hidden = true; continue; }
      const at = project(ctx.camera, v, n.x, n.y, n.z), t = n.age / LIFE;
      if (el.hidden !== (at.far === 0)) el.hidden = at.far === 0;
      if (at.far === 0) continue;
      const pop = settings.reducedMotion ? 0 : (1 - smooth(n.age / POP)) * POP_SIZE, scale = Math.max(LEAST, Math.min(1, Math.sqrt(FAR / at.far))) * Math.max(1, v.k) * (n.strong ? STRONG : 1) * (1 + pop);
      const side = n.turn % 2 ? -1 : 1, x = at.x + side * (ASIDE + hash(n.turn) * SPREAD) * scale, y = at.y - (settings.reducedMotion ? 0 : RISE * (1 - (1 - t) ** 2));
      el.style.transform = `translate(${(x - W / 2).toFixed(1)}px, ${(y - H / 2).toFixed(1)}px) scale(${scale.toFixed(3)})`;
      el.style.opacity = (1 - clamp01((t - FADE_AT) / (1 - FADE_AT))).toFixed(2);
    }
  }
  private write(i: number): void {
    const { amount, element, strong } = this.notes[i]!, c = this.sheets[i]!.clear(), text = `${Math.max(1, Math.round(amount))}`;
    c.font = FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = SHADE;
    c.globalAlpha = 0.2; c.lineWidth = HALO; c.strokeText(text, W / 2, H / 2); c.globalAlpha = 0.92; c.lineWidth = OUTLINE; c.strokeText(text, W / 2, H / 2);
    c.globalAlpha = 1; c.fillStyle = element ? ELEMENT_COLOR[element] : CHALK; c.fillText(text, W / 2, H / 2);
    // Zayıf yanından vuruş: altında tek tebeşir hamlesi.
    if (strong) { const half = c.measureText(text).width / 2; c.beginPath(); c.moveTo(W / 2 - half - 4, H - 9); c.quadraticCurveTo(W / 2, H - 13, W / 2 + half + 5, H - 11); c.quadraticCurveTo(W / 2, H - 9, W / 2 - half - 4, H - 9); c.fillStyle = CHALK; c.strokeStyle = SHADE; c.lineWidth = 3; c.stroke(); c.fill(); }
  }
}
