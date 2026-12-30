/** Hangi tuş ne yapar: tek doğruluk kaynağı. Aygıtlar, menüler, at ve metinler buradan okur; yalnız ayarlar ekranı değiştirir. */
import { ACTIONS, type Action } from './actions';

/** Kendi dinleyicisi olan, `ActionState`e girmeyen işler. */
export const CALLS = ['steed', 'goal', 'bag', 'map', 'photo'] as const;
export type Call = (typeof CALLS)[number];
export type Command = Action | Call;
export const COMMANDS: readonly Command[] = [...ACTIONS, ...CALLS];

/** Tuş kodu ya da `Mouse<düğme>`. Ctrl kullanılmaz: tarayıcıda Ctrl+W sekmeyi kapatır. */
export const DEFAULT_CODES: Readonly<Record<Command, string>> = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', dash: 'ShiftLeft', descend: 'KeyC',
  attack: 'Mouse0', aim: 'Mouse2', fire: 'Digit1', frost: 'Digit2', wind: 'Digit3', storm: 'Digit4', swap: 'KeyQ', seal: 'KeyR', interact: 'KeyE',
  steed: 'KeyH', goal: 'Tab', bag: 'KeyB', map: 'KeyM', photo: 'KeyF',
};
/** İkinci hareket seti; oyuncu oku başka işe verirse ok buradan çıkar. */
const ARROWS: Readonly<Record<string, Action>> = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right' };
/** İki Shift tek tuştur. */
const canon = (code: string): string => (code === 'ShiftRight' ? 'ShiftLeft' : code);

export type Refusal = 'escape' | 'reload' | 'fullscreen' | 'tools' | 'ctrl' | 'meta' | 'unknown';
const REFUSED: Readonly<Record<string, Refusal>> = { Escape: 'escape', F5: 'reload', F11: 'fullscreen', F12: 'tools', ControlLeft: 'ctrl', ControlRight: 'ctrl', MetaLeft: 'meta', MetaRight: 'meta', OSLeft: 'meta', OSRight: 'meta' };
const KNOWN = /^(Key[A-Z]|Digit\d|F([1-9]|1\d|2[0-4])|Arrow(Up|Down|Left|Right)|Mouse[0-4]|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal|Comma|Enter|Equal)|Space|Tab|Enter|Backspace|CapsLock|Shift(Left|Right)|Alt(Left|Right)|ContextMenu|Insert|Delete|Home|End|Page(Up|Down)|Pause|ScrollLock|NumLock|Backquote|Minus|Equal|Bracket(Left|Right)|Backslash|Semicolon|Quote|Comma|Period|Slash|Intl(Backslash|Ro|Yen))$/;
/** Atanamayan tuşun nedeni; atanabiliyorsa null. */
export const refusal = (code: string): Refusal | null => REFUSED[code] ?? (KNOWN.test(code) ? null : 'unknown');

export class Bindings {
  /** Her değişiklikte artar; ekrandaki tuş adları bununla tazelenir. */ version = 0;
  private codes: Record<Command, string> = { ...DEFAULT_CODES };
  private commands = new Map<string, Command>();
  constructor() { this.index(); }

  codeOf(c: Command): string { return this.codes[c]; }
  commandOf(code: string): Command | undefined { return this.commands.get(canon(code)); }
  /** Yalnız `ActionState`e yazılan işler. */
  actionOf = (code: string): Action | undefined => { const c = this.commandOf(code); return c && (CALLS as readonly Command[]).includes(c) ? undefined : (c as Action | undefined); };
  isDefault(c: Command): boolean { return this.codes[c] === DEFAULT_CODES[c]; }
  get untouched(): boolean { return COMMANDS.every((c) => this.isDefault(c)); }

  /** Tuşu verir. Tuş başka bir işinse ikisi yer değiştirir ve öteki iş döner; hiçbir iş tuşsuz kalmaz. */
  assign(c: Command, wanted: string): Command | null {
    const code = canon(wanted), old = this.codes[c];
    if (refusal(code) || code === old) return null;
    const other = COMMANDS.find((o) => this.codes[o] === code) ?? null;
    this.codes[c] = code; if (other) this.codes[other] = old;
    this.index(); return other;
  }
  reset(): void { this.codes = { ...DEFAULT_CODES }; this.index(); }

  /** Yalnız değişenler; hepsi varsayılansa boş. */
  save(): Record<string, string> | undefined { return this.untouched ? undefined : Object.fromEntries(COMMANDS.filter((c) => !this.isDefault(c)).map((c) => [c, this.codes[c]])); }
  /** Bozuk, eski ya da çakışan satır atlanır; kalanı varsayılandır. */
  load(kept: unknown): void {
    this.codes = { ...DEFAULT_CODES }; const taken = new Set<string>(), rows = kept && typeof kept === 'object' ? (kept as Record<string, unknown>) : {};
    for (const c of COMMANDS) {
      const row = Object.hasOwn(rows, c) ? rows[c] : null; if (typeof row !== 'string' || refusal(row) || taken.has(canon(row))) continue;
      taken.add(canon(row)); this.assign(c, row);
    }
    this.index();
  }

  private index(): void {
    this.commands = new Map<string, Command>(Object.entries(ARROWS)); this.version++;
    for (const c of COMMANDS) this.commands.set(this.codes[c], c);
  }
}
/** Hikâye, düello ve ayarlar aynı bağlamayı kullanır. */
export const bindings = new Bindings();

/** Klavye olayının ya da fare düğmesinin kodu. */
export const codeOf = (e: Event): string => ('code' in e ? (e as KeyboardEvent).code : `Mouse${(e as MouseEvent).button}`);
export const typingIn = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
/** Oyun sırasında fare düğmesi yalnız kilitliyken iş yapar: kilidi alan ilk tık sayılmaz. */
export const mouseHeld = (): boolean => document.pointerLockElement !== null;

/** Tek işi klavyeden ya da kilitli farenin düğmesinden dinler. */
export const onCall = (c: Call, press: () => void): (() => void) => {
  if (typeof window === 'undefined') return () => undefined;
  const heard = (e: KeyboardEvent | MouseEvent): void => {
    if (bindings.commandOf(codeOf(e)) !== c) return;
    if (e instanceof MouseEvent) { if (mouseHeld()) press(); return; }
    // AltGr kendini Ctrl+Alt diye bildirir; işin tuşu Alt ise birlikte basılan sayılmaz.
    const chord = !e.code.startsWith('Alt') && (e.ctrlKey || e.metaKey || e.altKey);
    if (!e.repeat && !chord && !typingIn(e.target)) press();
  };
  window.addEventListener('keydown', heard); window.addEventListener('mousedown', heard);
  return () => { window.removeEventListener('keydown', heard); window.removeEventListener('mousedown', heard); };
};
