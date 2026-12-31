/** Yazışma paneli: Enter açar ve yollar, yazılmayınca kapanır; robotla ve yalnızken görünmez. */
import { afterEach, expect, it, vi } from 'vitest';
import type { Localized } from '../../contracts';
import { Talk } from '../../net/chat';
import { Stub, page } from '../../takim/ui/dom.testkit';
import type { Shell, View } from '../../ui';
import { ChatPanel } from './chat';
import { DUEL } from './front';

afterEach(() => { vi.unstubAllGlobals(); });

function stage(screen: string) {
  const doc = page() as { activeElement: unknown }; vi.stubGlobal('document', doc); vi.stubGlobal('HTMLInputElement', Stub); vi.stubGlobal('devicePixelRatio', 1);
  vi.spyOn(Stub.prototype, 'focus').mockImplementation(function (this: Stub) { doc.activeElement = this; });
  Object.assign(Stub.prototype, { blur(this: Stub) { if (doc.activeElement === this) { doc.activeElement = null; (this as unknown as { onblur?: () => void }).onblur?.(); } } });
  const root = new Stub('div'), talk = new Talk(), sent: string[] = [], party = { client: { talk, inRoom: true, say: (s: string) => { if (s === 'sık') return false; sent.push(s); talk.hear(true, 'Ada', s); return true; } }, practice: false, company: true, screens: [DUEL.room, 'play' as const] };
  const model = { screen, touch: false, settings: { lang: 'tr' } }, shell = { root, model, ctx: { audio: { play: () => undefined } }, text: (l: Localized) => l.tr } as unknown as Shell, view: View = { w: 1600, h: 900, k: 1, narrow: false, touch: false };
  const panel = new ChatPanel(shell, () => party), el = root.children[0]!, input = el.all().find((e) => e.tag === 'input')! as unknown as HTMLInputElement, run = (s: number): void => { for (let i = 0; i < s * 10; i++) panel.update(0.1, view); };
  const event = (key: string, code = key) => ({ key, code, repeat: false, preventDefault() {}, stopPropagation() {} }) as unknown as KeyboardEvent, open = (): boolean => el.classList.contains('full');
  const press = (key: string): boolean => { if (panel.typing) { input.onkeydown!(event(key)); run(0.1); return true; } const done = panel.key(event(key)); run(0.1); return done; };
  run(0.1); return { party, talk, sent, model, panel, el, input, run, press, open };
}

it.each([DUEL.room, 'play'])('%s ekranında Enter açar, Enter yollar, boş bırakılan kapanır', (screen) => {
  const { press, input, sent, open, run, el } = stage(screen); expect(el.hidden).toBe(false); expect(open()).toBe(false); expect(el.read()).toContain('Enter: mesaj yaz');
  expect(press('Enter')).toBe(true); expect(open()).toBe(true); input.value = 'selam'; press('Enter'); expect(sent).toEqual(['selam']); expect(input.value).toBe(''); expect(el.read()).toContain('selam');
  if (!open()) press('Enter'); input.value = 'yarım'; run(8); input.oninput!({} as InputEvent); run(8); expect(open()).toBe(true); run(3); expect(open()).toBe(false); expect(input.value).toBe('yarım'); expect(el.read()).not.toContain('selam');
});
it('sık yazanın sözü alanda kalır; Esc kapatır ve dövüşte molayı açmaz', () => {
  const { press, input, panel, open, el } = stage('play'); press('Enter'); input.value = 'sık'; press('Enter'); expect(input.value).toBe('sık'); expect(el.read()).toContain('Gitmedi');
  press('Escape'); expect(open()).toBe(false); expect(panel.dismiss()).toBe(true);
});
it('gelen söz kapalıyken görünür, süresi dolunca gider', () => {
  const { talk, el, run, open } = stage('play'); talk.hear(false, 'Luc', 'salut'); run(0.2); expect(open()).toBe(false); expect(el.read()).toContain('Luc salut'); run(10); expect(el.read()).not.toContain('salut');
});
it.each(['ArrowDown', 'Tab'])('%s ile gezenin Enter tuşu düğmeye kalır, fare oynayınca yine yazmayı açar', (step) => {
  const { panel, press } = stage(DUEL.room); expect(press(step)).toBe(false); expect(press('Enter')).toBe(false); panel.unsteer(); expect(press('Enter')).toBe(true);
});
it('robotla, yalnızken ve başka ekranda yoktur', () => {
  const { party, model, el, run, press } = stage(DUEL.room); for (const [change, back] of [[() => { party.practice = true; }, () => { party.practice = false; }], [() => { party.company = false; }, () => { party.company = true; }], [() => { model.screen = 'pause'; }, () => { model.screen = DUEL.room; }]] as const) { change(); run(0.2); expect(el.hidden).toBe(true); expect(press('Enter')).toBe(false); back(); run(0.2); expect(el.hidden).toBe(false); }
});
