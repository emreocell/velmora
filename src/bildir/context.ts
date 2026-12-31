import { Vector3 } from 'three';
import { version } from '../../package.json';
import { browser, gpuFamily } from '../olcum';
import { isStep } from '../olcum/schema';
import type { Shell, UiModel } from '../ui';
import type { App } from '../app';
import type { DuelApp } from '../duel/app';
import type { CoopApp } from '../birlikte/app';
import type { WeeklyApp } from '../hafta/app';
import type { TeamApp } from '../takim/app';

export type GamePage = App | DuelApp | CoopApp | WeeklyApp | TeamApp;
const context = new WeakMap<UiModel, { app: GamePage; fps(): number }>();
export function bindContext(app: GamePage, fps: () => number): void { context.set(app.model,{ app, fps }); }
export function mode(app: GamePage) {
  return 'meet' in app ? app.meet.tour.on ? 'turnuva' : 'duello' : 'flow' in app ? 'hikaye' : 'league' in app ? 'hafta' : !('watching' in app) ? 'takim' : 'birlikte';
}
/** Bölgesi olmayan kipler: yalnız arena kurulur. */
export const inArena = (app: GamePage): boolean => ['duello','turnuva','takim'].includes(mode(app));
export function step(app: GamePage) {
  const q = app.model.objective?.quest;
  if (!q || !('flow' in app)) return null;
  const key = q + '.' + (app.flow.journey.state.step[q] ?? 0);
  return isStep(key) ? key : null;
}
export function details({ model, ctx }: Shell) {
  const info = context.get(model), { x,y,z } = model.player;
  const mod = info ? mode(info.app) : 'hikaye';
  const bolge = info && inArena(info.app) ? 'arena' : ctx.terrain.regionAt(x,z) ?? 'diger';
  const bakis = ctx.camera.getWorldDirection(new Vector3()).toArray().map(n => Math.round(n*1000)/1000);
  return { bolge, x, y, z, bakis, adim: info ? step(info.app) : null, mod, kalite: model.settings.quality,
    fps: info?.fps() ?? 0, tarayici: browser(), kart: gpuFamily(ctx.renderer.getContext()), surum: version };
}
