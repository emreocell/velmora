/** Ödül yazısı: tören vurunca parçanın adı ve özelliği yazılır, tören bitince biraz daha okunur. Altta geçme ipucu durur. */
import type { AwardView } from '../game/gear';
import type { Panel, Shell, View } from '.';
import { SMEARS, Sheet, Written, h, pen, smear, smooth } from './ink';
import { writeKeys } from './keys';
import { SKIP } from './metin';

const SMEAR_X = 70, SMEAR_Y = 26, BLEED = 18, RULE_H = 26;
/** Atlama ipucu bu kadar sonra belirir, sn. */
const HINT_AFTER = 0.5;

export class AwardPanel implements Panel {
  private readonly el: HTMLElement; private readonly box: Written; private readonly hint: Written;
  private readonly back: Sheet; private readonly rule: Sheet; private readonly name: HTMLElement; private readonly line: HTMLElement; private readonly keys: HTMLElement;
  private shown: AwardView | null = null; private age = 0; private ruled = -1;
  private pressed = false;

  constructor(private readonly shell: Shell) {
    this.el = h('div', 'award-layer', '', shell.root); this.el.hidden = true;
    const box = h('div', 'award', '', this.el); box.setAttribute('role', 'status');
    this.back = new Sheet(box, 'smear'); this.name = h('h2', 'display chalky', '', box); this.rule = new Sheet(box, 'rule'); this.line = h('p', '', '', box);
    this.box = new Written(box, 0.6);
    this.keys = h('p', 'skip', '', this.el);
    this.hint = new Written(this.keys, 0.3, 0.2);
    this.el.addEventListener('pointerdown', () => this.press(true));
    for (const up of ['pointerup', 'pointercancel'] as const) this.el.addEventListener(up, () => this.press(false));
  }
  layout(v: View): void { writeKeys(this.keys, this.shell.text(SKIP[v.touch ? 1 : 0]), this.shell.model); if (this.shown) this.compose(this.shown); }

  update(dt: number): void {
    const { model } = this.shell, playing = model.screen === 'play', { award } = model;
    if (award && award !== this.shown && this.box.p === 0) { this.shown = award; this.age = 0; this.el.hidden = false; this.compose(award); }
    const now = this.shown !== null && award === this.shown && playing, live = now && award!.live;
    this.age += dt;
    this.box.shown = now && award!.shown; this.hint.shown = live && this.age > HINT_AFTER;
    this.box.update(dt); this.hint.update(dt);
    this.el.classList.toggle('tap', live && model.touch);
    if (this.pressed && !live) this.press(false);
    if (this.box.p !== this.ruled) this.draw(this.ruled = this.box.p);
    if (this.shown && award !== this.shown && this.box.p === 0 && this.hint.p === 0) { this.shown = null; this.el.hidden = true; }
  }

  private press(down: boolean): void { if (down === this.pressed) return; this.pressed = down; this.shell.model.actions.press('interact', down); }
  private compose({ name, line }: AwardView): void {
    const { text } = this.shell, box = this.box.el;
    this.name.textContent = text(name); this.line.textContent = text(line);
    this.rule.fit(Math.min(this.name.offsetWidth + 60, box.offsetWidth), RULE_H); this.ruled = -1;
    const w = box.offsetWidth + SMEAR_X * 2, height = box.offsetHeight + SMEAR_Y * 2;
    this.back.fit(w + BLEED * 2, height + BLEED * 2); smear(this.back.clear(), BLEED, BLEED, w, height, SMEARS.talk);
  }
  /** Adın altına iki yana açılan çizgi. */
  private draw(p: number): void {
    const c = this.rule.clear(), m = this.rule.w / 2, reach = (m - 8) * smooth(p);
    if (reach < 4) return;
    pen.line(m, 9, m - reach, 12, 2.6, 5, 2); pen.line(m, 9, m + reach, 11, 2.6, 6, 2);
    pen.line(m - reach * 0.5, 17, m + reach * 0.62, 16, 1.3, 9, 1.4); pen.ink(c);
  }
}
