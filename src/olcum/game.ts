import { bindContext, inArena, mode, type GamePage } from '../bildir/context';
import { onPaint } from '../bildir/frame';
import type { Meter } from '.';
import { listen } from './input';
import { isStep, steps, type Props } from './schema';

const ELEMENTS = ['fire','frost','wind','storm'] as const, CELL = 32;
const RECENT = 180;
const indices: Record<string, number> = {};
for (const [i,k] of steps.entries()) if (k.endsWith('.0')) indices[k.split('.')[0]] = i;

function events(app: GamePage, meter: Meter) {
  const { model, game: { ctx, input } } = app, { events } = ctx;
  const region = () => inArena(app) ? 'arena' : ctx.terrain.regionAt(app.player.position.x,app.player.position.z) ?? 'diger';
  meter.region(region());
  meter.settings(model.settings);
  events.on('region:enter', e => meter.region(e.region));
  let moved = false, first = false, keys = false, pad = false, touch = false;
  listen(input, device => {
    if (!meter.active() || model.screen !== 'play') return;
    if (!moved) moved = first = true;
    if (device === 'keys') keys = true;
    if (device === 'pad') pad = true;
    if (device === 'touch') touch = true;
  });
  events.on('spell:cast', e => meter.count(e.id));
  let cause: Props<'olum'>['neden'] = 'diger', boss: string | null = null, started = 0, died = false;
  events.on('combat:hit', ({ target, damage }) => {
    if (target === app.player) cause = damage.element ?? damage.source;
  });
  events.on('combat:death', ({ target }) => {
    if (target !== app.player || !meter.active()) return;
    const { x,z } = target.position;
    died = true;
    meter.measure('olum',{ bolge: region(), x: Math.floor(x/CELL), z: Math.floor(z/CELL), neden: cause });
    cause = 'diger';
  });
  events.on('guardian:start', ({ kind }) => {
    if (!meter.active()) return;
    boss = kind; started = performance.now(); died = false;
  });
  events.on('guardian:end', ({ kind,won }) => {
    if (boss !== kind) return;
    boss = null;
    const can = won ? 0 : Math.round((model.guardian?.hp ?? 1)*100);
    meter.measure('boss',{ kim: kind as Props<'boss'>['kim'], sure: Math.round((performance.now()-started)/1000),
      sonuc: won ? 'kazandi' : died ? 'oldu' : 'birakti', can });
  });

  const time = new Float64Array(steps.length), ranks = new Uint8Array(4);
  meter.onSample(reset => {
    if (reset) { moved = false; boss = null; ranks.fill(0); cause = 'diger'; }
    else {
      if (first) meter.measure('hamle',{});
      if (keys) meter.count('girdi.keys');
      if (pad) meter.count('girdi.pad');
      if (touch) meter.count('girdi.touch');
      for (const [i,adim] of steps.entries()) if (time[i] > 0 && isStep(adim))
        meter.measure('gorev',{ adim, ms: Math.min(60000,Math.round(time[i]*1000)) });
      if (model.mastery) for (const [i,element] of ELEMENTS.entries()) {
        const basamak = model.mastery.ranks[i];
        if (basamak !== ranks[i]) { ranks[i] = basamak; meter.measure('ustalik',{ element, basamak }); }
      }
    }
    first = keys = pad = touch = false;
    time.fill(0);
  });
  return time;
}

/** FPS yalnız çizilen karelerden. Aradaki tavan atlamalarının süresi sonraki çizime eklenir. */
export function watchGame(app: GamePage, meter?: Meter) {
  const recent = new Uint16Array(RECENT), time = meter && events(app,meter);
  const story = 'flow' in app ? app.flow : null;
  let n = 0, drawn = false, gap = 0;
  bindContext(app, () => {
    const sorted = recent.slice(0,Math.min(n,RECENT)).sort();
    return sorted[(sorted.length-1)>>1] ?? 0;
  });
  onPaint(app.game.ctx.renderer.domElement, () => { drawn = true; });
  return (seconds: number, scale: number) => {
    if (seconds <= 0) gap = 0;
    gap += seconds;
    if (!drawn) return;
    drawn = false;
    // Filmler ve çanta sırasında dünya çizilmez.
    const dt = gap > 1 && seconds < 0.1 ? seconds : gap;
    gap = 0;
    if (dt <= 0) return;
    recent[n++ % RECENT] = Math.min(1000,Math.round(1/dt));
    if (!meter || !meter.active()) return;
    meter.frame(dt,scale);
    const q = app.model.objective?.quest;
    if (time && q && story && app.model.screen === 'play') time[indices[q]+(story.journey.state.step[q] ?? 0)] += dt;
  };
}

export function gameMode(app?: GamePage) { return app ? mode(app) : 'hikaye'; }
