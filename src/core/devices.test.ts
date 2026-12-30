import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionState } from './actions';
import { attachDevices, type Devices } from './devices';

const key = (type: string, code: string): Event => Object.assign(new Event(type, { cancelable: true }), { code, repeat: false });
/** Tarayıcının kilit davranışı: Esc basılıyken alınan kilit hemen bozulur. */
const browser = () => {
  const page = Object.assign(new EventTarget(), { hidden: false, pointerLockElement: null as unknown, exitPointerLock: () => lock(null) }), win = new EventTarget();
  let esc = false; const lock = (to: unknown): void => { page.pointerLockElement = to; page.dispatchEvent(new Event('pointerlockchange')); };
  const surface = Object.assign(new EventTarget(), { style: {}, requestPointerLock: vi.fn(() => { lock(surface); if (esc) lock(null); }) });
  for (const [k, v] of Object.entries({ document: page, addEventListener: win.addEventListener.bind(win), matchMedia: () => ({ matches: true }), navigator: {}, HTMLElement: class {} })) vi.stubGlobal(k, v);
  return { page, surface, lock, win, press: (code: string) => { if (code === 'Escape') esc = true; win.dispatchEvent(key('keydown', code)); }, lift: (code: string) => { if (code === 'Escape') esc = false; win.dispatchEvent(key('keyup', code)); } };
};

describe('fare kilidi ve tekerlek', () => {
  let b: ReturnType<typeof browser>, d: Devices, state: ActionState; const lost = vi.fn(() => { d.setMode('off'); });
  beforeEach(() => {
    lost.mockClear(); b = browser(); state = new ActionState();
    d = attachDevices(state, b.surface as unknown as HTMLElement, { mode: 'off', lost }); d.setMode('play');
    b.win.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).code === 'Escape' && lost.mock.calls.length) d.setMode('play'); }); // mola menüsü; Node yakalama evresini saymaz, sıra kayıttan gelir
  });
  afterEach(() => { d.dispose(); vi.unstubAllGlobals(); });

  it('başka sekmeden dönünce tek Esc molayı kapatır ve fareyi geri alır', () => {
    b.lock(null); expect(lost).toHaveBeenCalledTimes(1);
    b.press('Escape'); b.lift('Escape');
    expect(lost).toHaveBeenCalledTimes(1); expect(b.page.pointerLockElement).toBe(b.surface);
  });
  it('tekerlek yalnız oyunda, çentikle sayılır', () => {
    const roll = (): void => { b.surface.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 100, deltaMode: 0 })); };
    roll(); roll(); expect(state.zoom).toBe(2); state.endFrame(); expect(state.zoom).toBe(0);
    d.setMode('off'); roll(); expect(state.zoom).toBe(0);
  });
});
