import { DEFAULT_PAD, type ActionState } from './actions';
import { bindings, typingIn } from './bindings';
import { KeyMapper } from './keys';

const MOUSE_RADIANS = 0.0023;
/** Parmakla bakışta CSS pikseli başına dönüş. */
export const TOUCH_RADIANS = 0.0052;
/** Bir çentik sayılan tekerlek yolu, CSS pikseli; satırla sayan tarayıcıda bir satırın boyu. */
const NOTCH = 100, LINE = 33;
const PAD_DEAD = 0.16;
const PAD_LOOK = 2.9;
const PAD_PRESS = 0.4;
/** Kilit alınınca bazı tarayıcılar tek dev hareket yollar. */
const MOUSE_JUMP = 240;

/** `off`: girdi menünündür. `play`: tıklayınca fare kilitlenir. `look`: kilitsiz, sürükleyerek bakış (fotoğraf). */
export type DeviceMode = 'off' | 'play' | 'look';
export interface Devices {
  /** Kare başı: oyun kolunu okur. */ poll(realDt: number): void;
  setMode(mode: DeviceMode): void;
  /** Fareyi serbest bırakır; `lost` çağrılmaz. */ free(): void;
  /** Fareyi yeniden bakışa bağlar; imleç kaybolur. */ grip(): void;
  dispose(): void;
}
export interface DeviceOptions {
  mode?: DeviceMode;
  /** Oyuncu kilidi Esc ile bıraktı; tarayıcı bu tuşu sayfaya vermez. */ lost?(): void;
}

/** Klavye, fare ve oyun kolunu `ActionState`e bağlar. Dokunmatik `ui/touch`tan, menü tuşları `ui/nav`dan gelir. */
export const attachDevices = (state: ActionState, surface: HTMLElement, { mode = 'play', lost }: DeviceOptions = {}): Devices => {
  const stop = new AbortController();
  const on = <K extends keyof WindowEventMap>(kind: K, f: (e: WindowEventMap[K]) => void, passive = true): void =>
    addEventListener(kind, f, { signal: stop.signal, passive });
  const keys = new KeyMapper(state, bindings.actionOf);
  let dragging = false, freed = false, /** Kilit gerçekten alındı; hiç alınmayan kilidin bitişi oyunu durdurmaz. */ held = false;
  /** Mod değişirken basılı kalan kol düğmeleri; bırakılana dek sayılmaz. */
  const stale = new Set<number>();
  const pad = (): Gamepad | undefined => navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard') ?? undefined;
  const releaseAll = (): void => { dragging = false; keys.clear(); state.releaseAll('touch'); state.releaseAll('pad'); };
  /** Esc basılıyken alınan kilidi tarayıcı hemen bozar ve mola yeniden açılır: istek tuş kalkınca yapılır. */
  let escape = false, waiting = false;
  /** Sahne fareyi istedi; bitene dek geri alınmaz. */
  let loose = false;
  const grip = (): void => {
    loose = false; waiting = escape; if (escape) return;
    // Tarayıcı bir tuş ya da tıklama görmeden vermez; geri çevirirse sonraki tuşta yeniden istenir.
    if (mode === 'play' && document.pointerLockElement !== surface && matchMedia('(pointer: fine)').matches) Promise.resolve(surface.requestPointerLock?.()).catch(() => {});
  };
  const free = (): void => { if (document.pointerLockElement === surface) { freed = true; document.exitPointerLock(); } };

  // Yakalama evresinde: menü aynı Esc ile oyuna dönmeden önce bilinsin.
  addEventListener('keydown', (e) => { if (e.code === 'Escape') escape = true; }, { signal: stop.signal, capture: true });
  on('keydown', (e) => { if (!loose && !e.repeat && e.code !== 'Escape') grip(); if (mode !== 'off' && !typingIn(e.target) && keys.change(e.code, true)) e.preventDefault(); }, false);
  on('keyup', (e) => { keys.change(e.code, false); if (e.code !== 'Escape') return; escape = false; if (waiting) grip(); });
  on('blur', () => { escape = waiting = false; releaseAll(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); }, { signal: stop.signal });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === surface) { held = true; freed = false; return; }
    keys.clear();
    if (held && !freed && mode === 'play') lost?.();
    held = freed = false;
  }, { signal: stop.signal });

  on('pointerdown', (e) => {
    if (e.target !== surface || mode === 'off') return;
    dragging = true;
    if (e.pointerType !== 'mouse' || mode === 'look') return;
    // Kilit reddedilirse sürükleyerek bakış yedekte durur.
    if (document.pointerLockElement !== surface) grip();
  });
  // Düğmeler fare olayından okunur: biri basılıyken basılan ikincisi yeni bir `pointerdown` vermez.
  const button = (down: boolean) => (e: MouseEvent): void => {
    if (!down || (mode === 'play' && document.pointerLockElement === surface)) keys.change(`Mouse${e.button}`, down);
    // Yan düğmeler sayfayı geri götürür, orta düğme kaydırma açar.
    if (e.button === 1 || e.button > 2) e.preventDefault();
  };
  on('mousedown', button(true), false); on('mouseup', button(false), false);
  on('pointermove', (e) => {
    if (mode === 'off' || !(dragging || document.pointerLockElement === surface) || Math.abs(e.movementX) + Math.abs(e.movementY) > MOUSE_JUMP) return;
    const k = e.pointerType === 'mouse' ? MOUSE_RADIANS : TOUCH_RADIANS;
    state.turn(e.movementX * k, e.movementY * k);
  });
  const end = (): void => { dragging = false; };
  surface.addEventListener('wheel', (e) => { if (mode !== 'play') return; e.preventDefault(); state.wheel(Math.max(-3, Math.min(3, (e.deltaY * (e.deltaMode ? LINE : 1)) / NOTCH))); }, { signal: stop.signal, passive: false });
  on('pointerup', end);
  on('pointercancel', end);
  surface.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: stop.signal });
  surface.style.touchAction = 'none';

  let padActive = false;
  return {
    free() { loose = true; free(); },
    grip,
    setMode(next) {
      if (next === mode) return;
      mode = next;
      releaseAll();
      pad()?.buttons.forEach((b, i) => { if (b.pressed) stale.add(i); });
      if (mode === 'play') grip(); else free();
    },
    poll(realDt) {
      const p = mode === 'off' ? undefined : pad();
      if (!p) { if (padActive) state.releaseAll('pad'); padActive = false; return; }
      padActive = true;
      for (const i of stale) if (!p.buttons[i]?.pressed) stale.delete(i);
      const [mx, my] = deadzone(p.axes[0] ?? 0, p.axes[1] ?? 0);
      state.stick('pad', mx, -my);
      const [lx, ly] = deadzone(p.axes[2] ?? 0, p.axes[3] ?? 0);
      const curve = Math.hypot(lx, ly) * PAD_LOOK * realDt;
      if (curve) state.turn(lx * curve, ly * curve * 0.75);
      for (const action of padActions) state.set('pad', action, padButtons.some(([i, a]) => a === action && !stale.has(i) && (p.buttons[i]?.value ?? 0) > PAD_PRESS));
    },
    dispose() { free(); releaseAll(); stop.abort(); },
  };
};

const padButtons = Object.entries(DEFAULT_PAD).map(([i, a]) => [Number(i), a] as const);
const padActions = [...new Set(padButtons.map(([, a]) => a))];
const deadzone = (x: number, y: number): [number, number] => {
  const n = Math.hypot(x, y);
  if (n < PAD_DEAD) return [0, 0];
  const k = Math.min(1, (n - PAD_DEAD) / (1 - PAD_DEAD)) / n;
  return [x * k, y * k];
};
