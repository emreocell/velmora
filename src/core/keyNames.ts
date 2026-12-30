/** Tuşların ekrandaki adı. Harf, klavyenin düzeninden gelir: Türkçe F'de `KeyF`nin üstünde A yazar. */
import type { Lang } from '../contracts';
import { DEFAULT_PAD } from './actions';
import { bindings, type Command } from './bindings';

type Named = Readonly<Record<string, string | readonly [tr: string, en: string]>>;
const NAMES: Named = {
  Mouse0: ['Sol tık', 'Left click'], Mouse1: ['Orta tık', 'Middle click'], Mouse2: ['Sağ tık', 'Right click'], Mouse3: ['Yan tuş 1', 'Side button 1'], Mouse4: ['Yan tuş 2', 'Side button 2'],
  Space: ['Boşluk', 'Space'], ShiftLeft: 'Shift', AltLeft: 'Alt', AltRight: ['AltGr', 'Right Alt'], Tab: 'Tab', Enter: 'Enter', Backspace: ['Geri sil', 'Backspace'], CapsLock: 'Caps Lock', ContextMenu: ['Menü', 'Menu'],
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down', Pause: 'Pause', ScrollLock: 'Scroll Lock', NumLock: 'Num Lock',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadMultiply: 'Num ×', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadComma: 'Num ,', NumpadEnter: 'Num Enter', NumpadEqual: 'Num =',
};
/** Düzen bilinmiyorsa Amerikan klavyesindeki işaret. */
const PLAIN: Named = { Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', IntlBackslash: '<', IntlRo: '\\', IntlYen: '¥' };
const TURKISH = /[ığş]/;

interface KeyboardApi { getLayoutMap?(): Promise<Iterable<[string, string]>> }

export class KeyNames {
  /** Her yeni addan sonra artar. */ version = 0;
  private layout = new Map<string, string>();
  /** Düzeni söylemeyen tarayıcıda basılan tuşlardan öğrenilen. */ private readonly heard = new Map<string, string>();

  /** Klavye düzenini sorar; tarayıcı bilmiyorsa sessizce geçer. */
  async read(): Promise<void> {
    const api = (globalThis.navigator as (Navigator & { keyboard?: KeyboardApi }) | undefined)?.keyboard;
    try { const map = new Map(await api?.getLayoutMap?.()); if ([...map].some(([k, v]) => this.layout.get(k) !== v)) { this.layout = map; this.version++; } } catch { /* izin yok: basılan tuşlardan öğrenilir */ }
  }
  hear(e: Pick<KeyboardEvent, 'code' | 'key' | 'shiftKey' | 'altKey' | 'ctrlKey'>): void {
    if (this.layout.size || !e.key || [...e.key].length !== 1 || e.shiftKey || e.altKey || e.ctrlKey || !isPrinted(e.code) || this.heard.get(e.code) === e.key) return;
    this.heard.set(e.code, e.key); this.version++;
  }
  /** Öğrenilenler; düzeni tarayıcı söylüyorsa saklamak gerekmez. */
  save(): Record<string, string> | undefined { return this.layout.size || !this.heard.size ? undefined : Object.fromEntries(this.heard); }
  load(kept: unknown): void {
    if (!kept || typeof kept !== 'object') return;
    for (const [code, key] of Object.entries(kept)) if (isPrinted(code) && typeof key === 'string' && [...key].length === 1) this.heard.set(code, key);
    this.version++;
  }

  of(code: string, lang: Lang): string {
    const fixed = NAMES[code], digit = /^(?:Digit|(Numpad))(\d)$/.exec(code);
    if (fixed) return typeof fixed === 'string' ? fixed : fixed[lang === 'tr' ? 0 : 1];
    if (digit) return digit[1] ? `Num ${digit[2]}` : digit[2]!;
    const key = this.layout.get(code) ?? this.heard.get(code);
    return key ? this.capital(code, key) : (PLAIN[code] as string | undefined) ?? code.replace(/^Key/, '');
  }
  /** Noktalı i yalnız Türkçe düzende İ olur. */
  private capital(code: string, key: string): string {
    const turkish = code !== 'KeyI' && [...this.layout.values(), ...this.heard.values()].some((k) => TURKISH.test(k));
    return key.toLocaleUpperCase(turkish ? 'tr' : 'en');
  }
}
const isPrinted = (code: string): boolean => /^Key[A-Z]$/.test(code) || code in PLAIN;
export const keyNames = new KeyNames();

export const keyName = (c: Command, lang: Lang): string => keyNames.of(bindings.codeOf(c), lang);
/** Ekrandaki tuş adlarının sürümü: bağlama ya da ad değişince artar. */
export const keysVersion = (): number => bindings.version + keyNames.version;

/** Metindeki tuş yeri: `{{key:interact}}` ya da art arda birkaç iş, `{{key:fire frost}}`. */
export const KEY_MARK = /\{\{key:([a-z ]+)\}\}/g;
export const namesIn = (mark: string, lang: Lang): string[] => mark.split(' ').map((c) => keyName(c as Command, lang));
/** Tuş yerlerini düz yazıyla doldurur: "(E)". */
export const withKeys = (text: string, lang: Lang): string => text.replace(KEY_MARK, (_, mark: string) => `(${namesIn(mark, lang).join(' ')})`);

/** Standart düzende kol düğmelerinin üstünde yazan. */
const PAD: readonly (readonly [xbox: string, playstation: string])[] = [['A', '✕'], ['B', '○'], ['X', '□'], ['Y', '△'], ['LB', 'L1'], ['RB', 'R1'], ['LT', 'L2'], ['RT', 'R2'], ['View', 'Create'], ['Menu', 'Options'], ['LS', 'L3'], ['RS', 'R3'], ['↑', '↑'], ['↓', '↓'], ['←', '←'], ['→', '→']];
/** Fotoğraf düğmesi menü gezintisindedir (`ui/nav`). */ const PAD_PHOTO = 8;
const PLAYSTATION = /054c|dual(shock|sense)|playstation/i, STICK: Partial<Record<Command, string>> = { forward: 'L ↑', back: 'L ↓', left: 'L ←', right: 'L →' };
/** İşin koldaki yeri; kolda yoksa boş. */
export const padName = (c: Command, id: string): string => {
  const face = PLAYSTATION.test(id) ? 1 : 0;
  return STICK[c] ?? (c === 'photo' ? [PAD_PHOTO] : Object.entries(DEFAULT_PAD).filter(([, a]) => a === c).map(([i]) => Number(i))).map((i) => PAD[i]![face]).join(' · ');
};
