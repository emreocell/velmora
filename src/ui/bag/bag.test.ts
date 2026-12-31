import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Mesh, type Object3D } from 'three';
import { Ui, createModel, type UiActions, type UiModel } from '..';
import { BagStage } from './stage';
import type { HeroFigure } from '../../player/hero/body';
import type { Mount } from '../../player/steed';
import type { GameContext } from '../../contracts';
import { ActionState } from '../../core/actions';
import { attachDevices, type Devices } from '../../core/devices';

/** Dokunulanı yutan öğe. */
const quiet = (): unknown => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : quiet()), apply: () => quiet(), set: () => true });
/** Tuşlar arasında geçen süre, ms; açan tuşun yankısından uzundur. */
const PAUSE = 400;

it('çanta arka planda iç içe iki ağı ayrı karelerde hazırlar ve hedefi geri verir', async () => {
  const hero = new Mesh(), cape = new Mesh(), screen = {};
  hero.add(cape);
  let target = screen;
  const programs: Object3D[] = [];
  const renderer = {
    info: { programs }, getRenderTarget: () => target, setRenderTarget: (next: object) => { target = next; },
    compileAsync: async (part: Object3D) => { part.traverse((mesh) => programs.push(mesh)); },
  };
  const stage = new BagStage({ renderer } as unknown as GameContext, { object: hero } as unknown as HeroFigure, {} as Mount, async () => {});
  const frames: number[] = [];
  await stage.warm(async () => {
    frames.push(programs.length);
    expect(target).toBe(screen);
    expect(hero.material).toMatchObject({ version: 1 });
    expect(cape.material).toMatchObject({ version: programs.length - 1 });
  });
  expect(frames).toEqual([1, 2]);
  expect(cape.parent).toBe(hero);
  stage.dispose();
});

describe('çanta tuşu', () => {
  const played: string[] = [], page = Object.assign(new EventTarget(), { hidden: false, activeElement: null, pointerLockElement: null as unknown, createElement: quiet, exitPointerLock: () => lock(null) });
  const lock = (to: unknown): void => { page.pointerLockElement = to; page.dispatchEvent(new Event('pointerlockchange')); };
  let win: EventTarget, surface: EventTarget, model: UiModel, devices: Devices, now = 0;
  const tap = (code: string, repeat = false): void => {
    now += PAUSE;
    for (const type of ['keydown', 'keyup']) { const e = Object.assign(new Event(type, { cancelable: true }), { code, repeat }); Object.defineProperty(e, 'timeStamp', { value: now }); win.dispatchEvent(e); }
  };
  beforeEach(() => {
    played.length = 0; now = 0; win = new EventTarget(); page.pointerLockElement = null;
    surface = Object.assign(new EventTarget(), { style: {}, requestPointerLock: () => lock(surface) });
    for (const [k, v] of Object.entries({ document: page, addEventListener: win.addEventListener.bind(win), matchMedia: (q: string) => ({ matches: q.includes('fine') }), navigator: {}, HTMLElement: class {}, HTMLInputElement: class {}, ResizeObserver: class { observe() {} disconnect() {} } })) vi.stubGlobal(k, v);
    vi.stubGlobal('performance', { now: () => now });
    devices = attachDevices(new ActionState(), surface as HTMLElement, { mode: 'off' });
    model = createModel({ screen: (s) => devices.setMode(s === 'play' ? 'play' : 'off') } as UiActions);
    const ui = new Ui(quiet() as HTMLElement, model);
    ui.ctx = { audio: { play: (name: string) => played.push(name) } } as unknown as GameContext;
    win.addEventListener('keydown', (ui as unknown as { key: EventListener }).key);
    ui.go('play'); played.length = 0;
  });
  afterEach(() => { devices.dispose(); vi.unstubAllGlobals(); });

  it.each(['KeyB', 'Escape'])('B açar, %s tek basışta kapatır; imleç gelir ve fare kilidi geri döner', (close) => {
    expect(page.pointerLockElement).toBe(surface);
    tap('KeyB'); expect(model.screen).toBe('gear'); expect(page.pointerLockElement).toBeNull(); expect(played).toEqual(['ui_open']);
    tap(close); expect(model.screen).toBe('play'); expect(page.pointerLockElement).toBe(surface); expect(played).toContain('ui_close');
  });
  it('basılı tutulan B açıp kapamaz', () => {
    tap('KeyB'); tap('KeyB', true); tap('KeyB', true); expect(model.screen).toBe('gear');
  });
  it('dövüşte açılır; ödül töreninde, sahnede ve konuşmada açılmaz', () => {
    model.combat = true; tap('KeyB'); expect(model.screen).toBe('gear'); tap('KeyB'); model.combat = false;
    for (const busy of [{ award: { live: true } }, { scene: { kind: 'draw', progress: 0 } }, { talk: { lines: [], murmur: false } }]) {
      Object.assign(model, { award: null, scene: null, talk: null }, busy); tap('KeyB'); expect(model.screen).toBe('play');
    }
  });
});
