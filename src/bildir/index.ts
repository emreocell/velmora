import type { Panel, Shell } from '../ui';
import { gameKinds, MAX_TEXT } from './schema';
import { connect } from './form';
import { details } from './context';
import { snapshot } from './frame';
import './panel.css';

const reportLabel = { tr: 'Sorun bildir', en: 'Report an issue' };
const words = {
  tr: { kind: 'Tür', kinds: ['Görüntü','Takılma','Çeviri','Öneri','Öteki'], text: 'Mesajın', photo: 'Oyun görüntüsünü ekle',
    fail: 'Görüntü alınamadı. Yeniden deneyebilir ya da görüntüsüz gönderebilirsin.', send: 'Gönder', back: 'Geri',
    note: 'Konum, bakış, görev adımı, mod, kalite, FPS, tarayıcı, kart ailesi ve sürüm eklenir. Bildirim 180 gün, görüntü 60 gün saklanır.' },
  en: { kind: 'Category', kinds: ['Graphics','Stuttering','Translation','Suggestion','Other'], text: 'Message', photo: 'Include a screenshot',
    fail: 'Couldn’t capture the game. Try again or send without a screenshot.', send: 'Send', back: 'Back',
    note: 'Includes position, view, quest step, mode, quality, FPS, browser, GPU family and version. We keep reports for 180 days and screenshots for 60 days.' },
};

export function reportButton(shell: Shell): [string, typeof reportLabel, () => void] {
  return ['report',reportLabel,() => panels.get(shell)?.open()];
}
const panels = new WeakMap<Shell, ReportPanel>();
const connected = (p: Gamepad | null) => p?.connected;
export class ReportPanel implements Panel {
  private readonly dialog = document.createElement('dialog');
  private readonly begin: () => void;
  private readonly clear: () => void;
  private pad = -1;
  private capture = false;
  constructor(private readonly shell: Shell) {
    panels.set(shell,this);
    const { dialog } = this, lang = shell.model.settings.lang, w = words[lang];
    // Düelloda ortak dokunma katmanı yok.
    if (shell.model.touch && shell.root.matches('.duel-ui:not(.coop-ui, .team-ui)')) {
      const pause = document.createElement('button');
      pause.className = 'oda-mola'; pause.textContent = 'Ⅱ';
      pause.setAttribute('aria-label',lang === 'tr' ? 'Mola' : 'Pause menu');
      pause.onclick = () => shell.go('pause');
      shell.root.append(pause);
    }
    dialog.className = 'bildir'; dialog.lang = lang; dialog.setAttribute('aria-label',reportLabel[lang]);
    // Yalnız sabit sözlük. Oyuncunun yazdığı hiçbir değer şablona girmez.
    dialog.innerHTML = `<form method="dialog">
      <h2>${reportLabel[lang]}</h2><label>${w.kind}<select>${gameKinds.map((k,i) => '<option value="'+k+'">'+w.kinds[i]+'</option>').join('')}</select></label>
      <label>${w.text} <small>0 / ${MAX_TEXT}</small><textarea maxlength="${MAX_TEXT}" required rows="4"></textarea></label>
      <input name="web" tabindex="-1" autocomplete="off" aria-hidden="true">
      <label><input type="checkbox"> ${w.photo}</label><img hidden alt="${w.photo}"><span role="alert"></span>
      <p>${w.note}</p><span role="status"></span>
      <div><button type="button">${w.back}</button><button type="submit">${w.send}</button></div></form>`;
    const form = dialog.querySelector('form')!, text = form.querySelector('textarea')!, kind = form.querySelector('select')!;
    const photo = form.querySelector<HTMLInputElement>('[type=checkbox]')!, send = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    const img = form.querySelector('img')!, alert = form.querySelector<HTMLElement>('[role=alert]')!;
    const count = () => { form.querySelector('small')!.textContent = text.value.length + ' / ' + MAX_TEXT; };
    let resim: string | undefined, serial = 0;
    this.clear = () => {
      serial++; resim = undefined; img.hidden = true; img.removeAttribute('src'); photo.checked = false;
      if (this.capture) send.disabled = this.capture = false;
      alert.textContent = ''; count();
    };
    photo.onchange = async () => {
      if (!photo.checked) { this.clear(); return; }
      const id = ++serial;
      send.disabled = this.capture = true; alert.textContent = '';
      const data = await snapshot(shell.ctx.renderer.domElement);
      if (serial !== id) return;
      send.disabled = this.capture = false;
      if (!data) { this.clear(); alert.textContent = w.fail; return; }
      resim = data; img.src = 'data:image/webp;base64,' + data; img.hidden = false;
    };
    text.oninput = count;
    form.querySelector('button')!.onclick = () => dialog.close();
    dialog.onkeydown = e => e.stopPropagation();
    dialog.onclose = this.clear;
    this.begin = connect(form, () => lang, () => ({ kaynak: 'oyun', tur: kind.value, yer: details(shell), resim }), this.clear);
    document.body.append(dialog);
  }
  open(): void { this.begin(); this.pad = -1; this.dialog.showModal(); }
  layout(): void {}
  update(): void {
    if (!this.dialog.open) return;
    const pad = navigator.getGamepads?.().find(connected);
    if (!pad) return;
    const { axes,buttons } = pad;
    const key = buttons[1]?.pressed ? 2 : buttons[0]?.pressed ? 1 : buttons[12]?.pressed || axes[1] < -0.55 ? 3
      : buttons[13]?.pressed || axes[1] > 0.55 ? 4 : buttons[14]?.pressed || axes[0] < -0.55 ? 5
      : buttons[15]?.pressed || axes[0] > 0.55 ? 6 : 0;
    const before = this.pad; this.pad = key;
    if (!key || before !== 0) return;
    const at = document.activeElement as HTMLElement;
    if (key === 2) { this.dialog.close(); this.pad = 2; return; }
    if (key === 1) { if (!(at instanceof HTMLSelectElement)) at.click(); return; }
    const delta = key % 2 ? -1 : 1;
    if (key >= 5 && at instanceof HTMLSelectElement) at.selectedIndex = (at.selectedIndex + delta + gameKinds.length) % gameKinds.length;
    else {
      const items = [...this.dialog.querySelectorAll<HTMLElement>('select,textarea,[type=checkbox],button:enabled')];
      items[(items.indexOf(at)+delta+items.length)%items.length]?.focus();
    }
  }
  get active(): boolean {
    if (this.dialog.open) return true;
    if (this.pad === 1 || this.pad === 2) {
      if (navigator.getGamepads?.().some(p => p?.buttons[this.pad-1]?.pressed)) return true;
      this.pad = 0;
    }
    return false;
  }
  dispose(): void { panels.delete(this.shell); this.clear(); this.dialog.remove(); }
}
