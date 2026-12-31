/** ?lab=hafta&hafta=2&ekran=giris|dovus|kayip&dil=tr|en&dokun=1. Hat ve kalıcı kayıt yok. */
import type { PerspectiveCamera } from 'three';
import { Bot } from '../birlikte/bot';
import type { Lab } from '../contracts';
import { STEP } from '../core/loop';
import { createRng } from '../core/rng';
import { forgetful } from '../duel/open';
import { closes } from '../hafta/kural';
import { WeeklyApp } from '../hafta/app';

const lab: Lab = {
  duration: 180,
  async start({ ctx, query }) {
    let now = 0;
    const asked = Number(query.get('hafta') ?? 2), week = Number.isSafeInteger(asked) ? asked : 2, screen = query.get('ekran') ?? 'giris';
    const app = await WeeklyApp.open({
      host: document.getElementById('app')!, scene: ctx.scene, renderer: ctx.renderer, camera: ctx.camera as PerspectiveCamera,
      save: forgetful(), kept: forgetful(), lang: query.get('dil') === 'en' ? 'en' : 'tr', quality: ctx.quality,
      week, clock: () => now, date: () => closes(week) - 3 * 86400000 + now, touch: query.has('dokun'),
    });
    let bot: Bot;
    const frame = (dt: number) => { now += dt * 1000; bot.step(dt); app.advance(dt); };
    const reset = () => {
      now = 0; bot = new Bot(app, createRng(17));
      app.game.input.releaseAll('script'); app.game.rewind();
      if (screen !== 'giris') {
        app.client.begin(app.bout); app.ui.update(0);
        while (app.client.phase === 'count') frame(STEP);
        if (screen === 'kayip') { app.player.hp = 0; for (let i = 0; i < 250; i++) frame(STEP); }
      }
      frame(0);
    };
    reset();
    return { reset, update: frame, render: () => app.render() } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
