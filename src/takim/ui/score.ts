/** Dövüşün üstündeki sözler: skor, süre, mühür göstergesi, düşme haberleri, sayım, dönüş ve kopma. */
import { TEAM as TIMES, FALLS, SEAL } from '../balance';
import { WORDS as COMMON } from '../../duel/ui/text';
import type { Panel, Shell, View } from '../../ui';
import { CHALK, Sheet, Written, h, label, pen } from '../../ui/ink';
import { sideOf, type Side } from '../rules';
import { TEAM_COLOR, clock, nameOf, other, type Front } from './front';
import { WORDS, inSeconds } from './text';

/** Skor levhası, px: çubukların ortadan uzaklığı ve boyu; mührün ortadaki halkası. */
const W = 616, H = 78, BAR = { from: 74, long: 176, y: 24, weight: 9 }, RING = { r: 13, y: 60 };
/** Yan tutulan telefonda levha can çubuğuyla haberlerin arasına sığar. */
const SHORT = 470;
/** Sol üstteki can çubuğunun bittiği yer, px; sayının çizgi ucundan payı ve en kısa çizgi. */
const VITAL = 300, DIGIT = 38, LEAST = 40;
/** Skor çizgisi can çubuğuna değmeden önce biter. */
export const reach = (wide: number, k: number): number => Math.max(LEAST, Math.min(BAR.long, (wide / 2 - VITAL * Math.max(1, k)) / k - BAR.from - DIGIT));
const NUMBER = '700 32px "Alegreya Sans"', TIME = '700 28px "Alegreya Sans"', LATE = 10, GOLD = '#FFD45C';
/** Yazıların ömrü, sn; aynı anda görünen düşme haberi. */
const BEGIN_SECONDS = 0.9, SLIP_SECONDS = 0.9, NEWS_SECONDS = 5, NEWS = 3;

export class Score implements Panel {
  private readonly el: HTMLElement; private readonly sheet: Sheet; private readonly call: Written; private readonly under: Written; private readonly seal: HTMLElement; private readonly hint: Written; private readonly news: { el: HTMLElement; by: HTMLElement; who: HTMLElement; age: number }[];
  private stamp = ''; private said = ''; private begun = 0; private slipped = 0; private k = 1; private long = BAR.long; private turn = 0; private wait = '';

  constructor(private readonly shell: Shell, private readonly front: Front) {
    this.el = h('div', 'score team', '', shell.root); this.el.hidden = true; this.sheet = new Sheet(this.el, 'tally'); this.seal = h('p', 'seal', '', this.el); this.seal.setAttribute('role', 'status');
    this.call = new Written(h('h1', 'display chalky call', '', this.el), 0.22, 0.2); this.call.el.setAttribute('role', 'status'); this.under = new Written(h('p', 'under', '', this.el)); this.under.el.setAttribute('role', 'status'); this.hint = new Written(h('p', 'hint', shell.text(COMMON.grip), this.el));
    const feed = h('div', 'news', '', this.el); this.news = Array.from({ length: NEWS }, () => { const el = h('p', '', '', feed), by = h('b', '', '', el); h('span', '', ' ✕ ', el); el.hidden = true; return { el, by, who: h('b', '', '', el), age: NEWS_SECONDS }; });
  }
  begin(): void { this.begun = BEGIN_SECONDS; }
  /** Kendi kaçınmam. */ slip(): void { this.slipped = SLIP_SECONDS; }
  /** `by` düşürdü, `seat` düştü; geç gelenin beklemesi haber değildir. */
  fell(seat: number, by: number): void {
    if (by < 0) return; const { crew } = this.front.session.client, { text } = this.shell, n = this.news[this.turn++ % NEWS]!; n.age = 0; n.el.hidden = false; n.el.parentElement!.append(n.el);
    for (const [el, s] of [[n.by, by], [n.who, seat]] as const) { el.textContent = nameOf(crew[s]?.name ?? '', s, text); el.style.color = TEAM_COLOR[sideOf(s)]; }
  }
  layout(v: View): void { this.k = Math.min(v.k, v.w / (W + 24), v.h < SHORT ? 0.56 : Infinity); this.long = v.narrow ? BAR.long : reach(v.w, this.k); this.sheet.fit(W * this.k, H * this.k); this.stamp = ''; }

  update(dt: number): void {
    const { front: { session, bout }, shell: { model, text } } = this, { client } = session, { view, plan, side } = client, on = model.screen === 'play' && bout !== null && !bout.meeting; if (this.el.hidden === on) this.el.hidden = !on;
    if (!on) { this.said = ''; this.call.restart(); return; }
    this.begun = Math.max(0, this.begun - dt); this.slipped = Math.max(0, this.slipped - dt); for (const n of this.news) if (!n.el.hidden && (n.age += dt) >= NEWS_SECONDS) n.el.hidden = true;
    const left = view.phase === 'count' ? TIMES.fight : view.phase === 'fight' ? client.left : 0, seal = plan.kind === 'muhur', stamp = `${Math.floor(view.score[0])} ${Math.floor(view.score[1])} ${view.hold} ${Math.ceil(left)} ${side} ${plan.people} ${seal}`;
    if (stamp !== this.stamp) { this.stamp = stamp; this.draw(left, seal); this.seal.hidden = !seal; const { hold } = view; if (seal) { this.seal.textContent = text(hold === side ? WORDS.sealMine : hold === 2 ? WORDS.sealFought : hold === -1 ? WORDS.sealFree : WORDS.sealTheirs); this.seal.style.color = hold === 0 || hold === 1 ? TEAM_COLOR[hold] : ''; } }
    this.speak(dt); this.hint.shown = client.playing && !model.touch && document.pointerLockElement === null && this.call.p === 0; this.hint.update(dt);
  }

  /** Takımım hep solda; renkler takımındır. */
  private draw(left: number, seal: boolean): void {
    const { front: { session: { client } }, sheet, k, long } = this, { side, view, plan } = client, c = sheet.clear(), mid = W / 2, most = seal ? SEAL.points : FALLS[plan.people]; c.save(); c.scale(k, k);
    label(c, clock(left), mid, BAR.y + 1, TIME); if (left > 0 && left <= LATE) { pen.line(mid - 26, BAR.y + 18, mid + 26, BAR.y + 17, 2.4, 3); pen.ink(c, GOLD); }
    for (const [who, dir] of [[side, -1], [other(side), 1]] as const) {
      const from = mid + dir * BAR.from, to = from + dir * long, won = Math.floor(client.scoreOf(who)); pen.line(from, BAR.y, to, BAR.y, 1.6, 4, 0.8); pen.ink(c, CHALK, 0.55);
      if (won > 0) { pen.line(from, BAR.y, from + dir * long * Math.min(1, won / most), BAR.y - 0.5, BAR.weight, who + 3, 1); pen.ink(c, TEAM_COLOR[who]); } label(c, String(won), to + dir * 26, BAR.y + 1, NUMBER);
    }
    if (seal) this.ring(c, mid, view.hold, side);
    c.restore();
  }
  /** Ortadaki küçük çember: boşta ince, tutulunca dolu, çekişmede iki renk. */
  private ring(c: CanvasRenderingContext2D, x: number, hold: number, side: Side): void {
    const { r, y } = RING, turn = Math.PI * 2; if (hold === 2) { pen.arc(x, y, r, r, Math.PI / 2, Math.PI * 1.5, 4, 3, 0.6); pen.ink(c, TEAM_COLOR[side]); pen.arc(x, y, r, r, -Math.PI / 2, Math.PI / 2, 4, 5, 0.6); pen.ink(c, TEAM_COLOR[other(side)]); return; }
    pen.arc(x, y, r, r, 0, turn, hold < 0 ? 1.6 : 4.5, 3, 0.6); pen.ink(c, hold < 0 ? CHALK : TEAM_COLOR[hold as Side], hold < 0 ? 0.7 : 1); if (hold >= 0) { pen.circle(x, y, r * 0.35, 4, 2); pen.ink(c, TEAM_COLOR[hold as Side]); }
  }
  private speak(dt: number): void {
    const { front: { session }, shell: { text } } = this, { client } = session, { view, side, seat } = client, back = view.phase === 'fight' ? Math.ceil(client.wait(seat)) : 0; let big = '', small = '';
    if (view.phase === 'count') big = String(Math.max(1, Math.ceil(client.left))); else if (view.phase === 'done') { big = text(view.winner === null ? WORDS.drawn : view.winner === side ? WORDS.won : WORDS.lost); if (view.end === 'time') small = text(WORDS.timeUp); }
    else if (back > 0) small = this.returning(back); else if (this.begun > 0) big = text(COMMON.begin); else if (this.slipped > 0) small = text(WORDS.dodged); if (session.broken) small = text(COMMON.broken);
    if (big && big !== this.said) { this.call.el.textContent = big; this.call.el.classList.toggle('short', big.length < 3); this.call.restart(); } this.said = big; if (small && this.under.el.textContent !== small) this.under.el.textContent = small;
    this.call.shown = big !== ''; this.under.shown = small !== ''; this.call.update(dt); this.under.update(dt);
  }
  /** Söz saniyede bir kurulur. */ private back = -1;
  private returning(back: number): string { if (back !== this.back) { this.back = back; this.wait = this.shell.text(inSeconds(WORDS.back, back)); } return this.wait; }
}
