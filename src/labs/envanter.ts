/**
 * Çanta, oyunun içinde. `&sekme=sword|staff|bow|cape|horse` rafı, `&bak=<kademe>` karta bakar, `&sec=bow,3` kuşanır; `&adim=wind.0` erken hâl, `&cevir=<piksel>` kahramanı döndürür, `&imlec=x,y` baktığı yer, `&kademe=1..5` atın basamağı.
 * `&kapat=<sn>` çantayı o anda kapatır; `&saldir=1` ardından vurur. `&dokun=1`, `&dil=en`, `&azalt=1` ve `oyun` sahnesinin öteki seçenekleri geçer.
 */
import type { App } from '../app';
import type { Lab } from '../contracts';
import { STEP } from '../core/loop';
import { STRIDE_STEPS } from '../game/strides';
import type { SteedStage } from '../player/steed/tuning';
import game from './oyun';

const PLACE = '-12,640,0', ENOUGH = 1500, /** Raf ve kart bu anlarda seçilir, sn. */ BROWSE = 0.6, LOOK = 0.9, TAKE = 1.1, REST = 0.4, BEAT = { every: 0.36, held: 0.1 };

const lab: Lab = {
  duration: 60,
  async start(stage) {
    const { query } = stage, inner = new URLSearchParams(query);
    inner.set('an', 'serbest'); if (!inner.has('yer')) inner.set('yer', PLACE); if (!inner.has('adim')) inner.set('adim', 'heart.2');
    inner.delete('bak');
    const run = await game.start({ ...stage, query: inner }), app = (window as unknown as { __oyun: App }).__oyun, { ui, flow } = app, { input } = app.game;
    ui.model.settings.reducedMotion = query.has('azalt'); ui.apply();
    for (let i = 0; i < ENOUGH && ui.titling; i++) { flow.journey.talks.length = 0; app.advance(STEP); }
    const find = (key: string): HTMLElement | undefined => [...ui.root.querySelectorAll<HTMLElement>(`.page.gear [data-key="${key}"]`)].find((el) => el.offsetParent), click = (key: string): void => find(key)?.click(), focus = (key: string): void => find(key)?.focus();
    const rank = Number(query.get('kademe') ?? 0);
    if (rank) { flow.strides.points.steed = (STRIDE_STEPS.steed[rank - 1]! + (STRIDE_STEPS.steed[rank] ?? STRIDE_STEPS.steed[rank - 1]!)) / 2; app.player.mount.grow(rank as SteedStage, true); flow.strides.publish(); }
    const shelf = query.get('sekme'), look = query.get('bak'), take = query.get('sec')?.split(','), turn = Number(query.get('cevir') ?? 0), glance = query.get('imlec')?.split(',').map(Number), close = Number(query.get('kapat') ?? Infinity);
    const acts: [number, () => void][] = [
      [BROWSE, () => { const id = shelf ?? take?.[0]; if (id) { click(`shelf-${id}`); focus(`shelf-${id}`); } if (glance) ui.model.actions.bag.glance(glance[0]!, glance[1]!); }],
      [LOOK, () => { if (look) focus(`card-${look}`); if (turn) ui.model.actions.bag.turn(turn); }],
      [TAKE, () => { if (take) { focus(`card-${take[1]}`); click(`card-${take[1]}`); } }],
      [close, () => ui.go('play')],
    ];
    let clock = 0, next = 0;
    ui.go('gear');
    return {
      update: (dt) => {
        // İlk karede saat geri gidebilir.
        clock += dt; if (dt <= 0 || clock <= 0) return;
        while (next < acts.length && clock >= acts[next]![0]) acts[next++]![1]();
        if (query.has('saldir')) input.set('script', 'attack', clock > close + BEAT.every && clock % BEAT.every < BEAT.held);
        app.advance(dt);
      },
      reset: () => { ui.go('play'); for (let t = 0; t < REST; t += STEP) app.advance(STEP); ui.go('gear'); clock = next = 0; },
      render: () => (run as unknown as { render(): void }).render(),
    } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
