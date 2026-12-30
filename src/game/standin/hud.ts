import { fill } from '../../config';
import type { Lang, Localized } from '../../contracts';
import { bindings } from '../../core/bindings';
import { keyName, withKeys } from '../../core/keyNames';
import { NPCS, VOICES } from '../../story/npcs';
import type { GameView } from '../view';
import type { Talk } from '../journey';

/** Bitiş afişi bu kadar saniye durur, sonra gezinti başlar. */
const POSTER = 9;
const READ = { base: 1.4, perLetter: 0.055 };
const CSS = `
.sade{position:fixed;inset:0;pointer-events:none;color:#fff3c9;font:500 17px/1.45 Georgia,'Times New Roman',serif;text-shadow:0 1px 9px #2b3158,0 0 2px #2b3158}
.sade>*{position:absolute;transition:opacity .35s}.sade.dur>*{transition:none}.sade .kaynak{left:34px;bottom:30px;width:250px}.sade .cubuk{height:7px;margin:7px 0;border-radius:5px 3px 6px 2px;background:#2b315899;overflow:hidden}
.sade .cubuk i{display:block;height:100%;transform-origin:left;border-radius:inherit}.sade .can i{background:linear-gradient(90deg,#c4502f,#ffb25e)}.sade .mana i{background:linear-gradient(90deg,#2f7f9f,#a8ecdf)}.sade .muhur i{background:#ffe2a3}.sade .muhur{height:3px}
.sade .buyu{right:34px;bottom:30px;display:flex;gap:12px}.sade .buyu b{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:500;border:1.5px solid #fff3c9aa;background:conic-gradient(#2b3158cc var(--k),#2b315844 0)}.sade .buyu b.yok{opacity:.35}
.sade .hedef{left:34px;top:28px;max-width:min(430px,60vw)}.sade .hedef strong{display:block;font-size:22px;font-weight:500;color:#ffe2a3}.sade .koruyucu{left:50%;top:30px;width:min(420px,56vw);transform:translateX(-50%);text-align:center;font-size:21px}
.sade .koruyucu i{background:linear-gradient(90deg,#ffe2a3,#d9a441)}.sade .soz{left:50%;bottom:104px;width:min(680px,88vw);transform:translateX(-50%);text-align:center;font-size:21px;padding:20px 60px;box-sizing:border-box;background:radial-gradient(closest-side,#2b3158c4,#2b315880 62%,transparent)}
.sade .soz strong{display:block;font-size:17px;font-weight:500;color:#ffd27a}.sade .soz.fisilti{font-size:18px;font-style:italic;background:none}.sade .ipucu{left:50%;bottom:27vh;transform:translateX(-50%)}.sade .son{inset:0;display:grid;place-content:center;justify-items:center;gap:14px;font-size:21px;background:radial-gradient(closest-side,#2b3158b0,#2b315800)}.sade .son svg{width:min(34vh,40vw);overflow:visible;fill:none;stroke:#ffe2a3;stroke-width:.05;stroke-linecap:round;stroke-linejoin:round}.sade .kapali{opacity:0}
@media(max-width:700px){.sade .kaynak{width:130px;left:18px;bottom:18px}.sade .buyu{right:18px;bottom:18px;gap:7px}.sade .buyu b{width:32px;height:32px;font-size:13px}.sade .soz{font-size:17px;padding:16px 26px}}`;

/** `ui/` gelene kadar `GameView`i okuyan sade gösterge. Gerçek arayüz gibi konuşmayı kendisi bitirir. */
export class StandInHud {
  private readonly root = document.createElement('div');
  private readonly parts: Record<string, HTMLElement> = {};
  private talk: Talk | null = null;
  private line = 0;
  private age = 0;
  private posterAge = 0;
  private readonly stop = new AbortController();

  constructor(parent: HTMLElement, private readonly view: GameView, private readonly done: (t: Talk) => void) {
    this.root.className = 'sade';
    this.root.innerHTML = `<style>${CSS}</style><div class="kaynak"><div class="cubuk can"><i></i></div><div class="cubuk mana"><i></i></div><div class="cubuk muhur"><i></i></div></div>
      <div class="buyu">${[1, 2, 3, 4].map((n) => `<b>${n}</b>`).join('')}</div><div class="hedef"><strong></strong><span></span></div><div class="koruyucu"><span></span><div class="cubuk"><i></i></div></div><div class="soz"><strong></strong><span></span></div><div class="ipucu"></div><div class="son kapali"><svg viewBox="-1.1 -1.1 2.2 2.2"><circle r="0.97" opacity=".35"/><polyline/></svg><span></span></div>`;
    parent.append(this.root);
    for (const c of ['kaynak', 'buyu', 'hedef', 'koruyucu', 'soz', 'ipucu', 'son']) this.parts[c] = this.root.querySelector<HTMLElement>(`.${c}`)!;
    const o = { signal: this.stop.signal };
    addEventListener('keydown', (e) => { if (!e.repeat && (bindings.commandOf(e.code) === 'interact' || e.code === 'Space' || e.code === 'Enter')) this.turn(false); }, o);
    addEventListener('pointerdown', () => this.turn(false), o);
  }

  /** `dt` 0 ise tek kare çizimdir; geçişler beklenmez. */
  update(dt: number): void {
    this.root.classList.toggle('dur', dt === 0);
    const { view: v, parts } = this, lang = v.settings.lang, say = (l: Localized): string => withKeys(fill(l[lang]), lang);
    this.bar('.can i', v.hp / v.maxHp); this.bar('.mana i', v.mana / v.maxMana); this.bar('.muhur i', v.grand);
    [...parts.buyu!.children].forEach((b, i) => { (b as HTMLElement).style.setProperty('--k', `${v.cooldowns[i]! * 360}deg`); b.classList.toggle('yok', !v.affordable[i]); });
    const { objective: o, guardian, prompt, scene } = v, quiet = scene !== null && scene !== undefined;
    text(parts.hedef!.children[0]!, o ? say(o.title) : ''); text(parts.hedef!.children[1]!, o ? say(o.goal) + (o.need > 1 ? `  ${o.have}/${o.need}` : '') : '');
    parts.koruyucu!.classList.toggle('kapali', !guardian);
    if (guardian) { text(parts.koruyucu!.children[0]!, say(guardian.name)); this.bar('.koruyucu i', guardian.hp); }
    for (const k of ['kaynak', 'buyu', 'hedef']) parts[k]!.classList.toggle('kapali', quiet);
    parts.ipucu!.classList.toggle('kapali', !prompt || quiet);
    if (prompt) text(parts.ipucu!, `${keyName('interact', lang)} · ${say(prompt.text)}${prompt.name ? ` · ${prompt.name}` : ''}`);
    this.close(v.finale !== null && !v.talk, dt);
    this.speak(dt, lang);
  }
  dispose(): void { this.stop.abort(); this.root.remove(); }

  /** Oyuncunun kendi çizgisi ve oyunda geçen süre. */
  private close(shown: boolean, dt: number): void {
    const { son } = this.parts, { finale } = this.view;
    if (shown) this.posterAge += dt;
    son!.classList.toggle('kapali', !shown || this.posterAge > POSTER);
    if (!finale || son!.dataset.seen) return;
    son!.dataset.seen = '1';
    son!.querySelector('polyline')!.setAttribute('points', finale.line.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' '));
    text(son!.querySelector('span')!, `${Math.floor(finale.seconds / 60)}:${String(Math.floor(finale.seconds % 60)).padStart(2, '0')}`);
  }
  private speak(dt: number, lang: Lang): void {
    const { talk } = this.view, box = this.parts.soz!;
    if (talk !== this.talk) { this.talk = talk; this.line = this.age = 0; }
    box.classList.toggle('kapali', !talk);
    if (!talk) return;
    const { who, text: words } = talk.lines[this.line]!, shown = fill(words[lang]);
    box.classList.toggle('fisilti', talk.murmur);
    text(box.children[0]!, fill(NPCS.find((n) => n.id === who)?.name ?? VOICES[who]![lang])); text(box.children[1]!, shown);
    this.age += dt;
    if (talk.murmur && this.age > READ.base + shown.length * READ.perLetter) this.turn(true);
  }
  private turn(auto: boolean): void {
    const { talk } = this;
    if (!talk || talk !== this.view.talk || talk.murmur !== auto) return;
    this.age = 0;
    if (++this.line < talk.lines.length) return;
    this.view.talk = this.talk = null;
    this.done(talk);
  }
  private bar(at: string, k: number): void { this.root.querySelector<HTMLElement>(at)!.style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`; }
}
const text = (el: Element, s: string): void => { if (el.textContent !== s) el.textContent = s; };
