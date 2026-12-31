/**
 * At sürüşü, oyunun içinde: `&an=cagir|bin|dagil|dortnal|donus|yokus|su|suzul|basamak|atla|sendele|nisan|dolum|ucus|sayfa`, dolumun tuşu `&tus=attack|fire|frost|wind|storm|seal`, `&kademe=1..5`, uçuşun basamağı `&kanat=1..4`.
 * `&kam=yan|on|arka` kamerayı atın çevresine koyar (`&mesafe=5&yuksek=1.4`), yoksa oyunun kamerasıdır. `&yer=x,z,yaw` yeri değiştirir; `&olc` atın maliyetini konsola yazar, `&karsilastir`, `&takil`, `&titreme`, `&perde` ölçümleri `atOlcum`dadır; `oyun` sahnesinin seçenekleri geçer.
 */
import { Vector3, type Object3D } from 'three';
import type { App } from '../app';
import type { Lab } from '../contracts';
import type { Action } from '../core/actions';
import { STEP } from '../core/loop';
import { extraCost } from '../fx/cost';
import { LESSONS } from '../game/lessons';
import { STRIDE_STEPS } from '../game/strides';
import { wrap } from '../player/maths';
import type { SteedStage } from '../player/steed/tuning';
import { compare, hunt, screened, shiver } from './atOlcum';
import game from './oyun';

const CHAPTER = 'heart.2', SETTLE = 1500, LOADING = 400, MEASURE = 240;
interface Hands { at: string; /** Sahne binilmiş başlar; koşu bu kadar önceden ısınır, sn. */ warm?: number; mounted?: boolean; stage: SteedStage; drive(t: number, app: App, hold: (...a: Action[]) => void, once: (key: string, at: number, act: () => void) => void, /** Sahnenin tuşu, `&tus=`. */ key: Action): void }
/** Dolum sahnesinde tuşun bırakıldığı an, sn. */
const HELD_FOR = 2.2;
/** Havadan çağırma sahnesinin düşüş yüksekliği, m. */
const AIRDROP = 24;
const FIELD = '24,640,3.1', SHORE = '-38,836,3.14', HILL = '-60,500,0.6';

const SCENES: Record<string, Hands> = {
  cagir: { at: FIELD, stage: 1, drive: (_t, app, _hold, once) => once('h', 0.2, () => app.player.call()) },
  islik: { at: FIELD, stage: 1, drive: (t, app, hold, once) => { once('h', 2, () => app.player.call()); if (t > 2.8) hold('forward'); once('yine', 7.6, () => app.player.call()); } },
  bin: { at: FIELD, stage: 1, drive: (_t, app, _hold, once) => { once('h', 0.1, () => app.player.call()); once('bin', 2.8, () => app.player.call()); } },
  hopla: { at: FIELD, stage: 1, drive: (t, app, hold, once) => { once('h', 0, () => app.player.call()); if (t > 0.3) hold('forward'); if (app.player.mount.near) once('bin', 1.2, () => app.player.call()); } },
  in: { at: FIELD, stage: 1, mounted: true, drive: (_t, app, _hold, once) => once('in', 0.1, () => app.player.call()) },
  atlain: { at: FIELD, stage: 3, mounted: true, warm: 3, drive: (t, app, hold, once) => { if (t < 0.2) hold('forward', 'dash'); once('in', 0.2, () => app.player.call()); } },
  havadan: { at: FIELD, stage: 3, drive: (t, app, hold, once) => { once('yuksel', 0, () => { app.player.motion.pos.y += AIRDROP; app.player.motion.mode = 'air'; }); once('h', 0.1, () => app.player.call()); if (t > 0.1) hold('forward'); } },
  dagil: { at: FIELD, stage: 1, drive: (_t, app, _hold, once) => { once('h', 0, () => app.player.call()); once('git', 3, () => app.player.mount.lose()); } },
  dortnal: { at: FIELD, stage: 1, mounted: true, warm: 4, drive: (_t, _app, hold) => hold('forward', 'dash') },
  donus: { at: FIELD, stage: 1, mounted: true, warm: 3, drive: (t, _app, hold) => (t < 1.6 ? hold('forward', 'dash', 'right') : hold('forward', 'dash', 'left')) },
  yokus: { at: HILL, stage: 3, mounted: true, warm: 2, drive: (_t, _app, hold) => hold('forward', 'dash') },
  su: { at: SHORE, stage: 4, mounted: true, drive: (_t, _app, hold) => hold('forward', 'dash') },
  suzul: { at: FIELD, stage: 5, mounted: true, warm: 3, drive: (t, _app, hold) => (t > 0.3 ? hold('forward', 'dash', 'jump') : hold('forward', 'dash')) },
  basamak: { at: FIELD, stage: 1, mounted: true, drive: (_t, _app, hold) => hold() },
  atla: { at: FIELD, stage: 1, mounted: true, drive: (_t, { flow: { strides } }, _hold, once) => once('atla', 0.4, () => strides.learn('steed', (STRIDE_STEPS.steed[strides.rank('steed')] ?? 0) - strides.points.steed)) },
  sendele: { at: FIELD, stage: 2, mounted: true, warm: 3, drive: (_t, app, hold, once) => { hold('forward', 'dash'); once('vur', 0.4, () => app.player.mount.hit({ amount: 8, element: null, weapon: null, stagger: 0.3, source: 'enemy', point: new Vector3(), dir: new Vector3(1, 0, 0) })); } },
  nisan: { at: FIELD, stage: 2, mounted: true, warm: 3, drive: (t, _app, hold) => (t > 0.5 && t < 1.6 ? hold('forward', 'aim', 'attack') : hold('forward')) },
  dolum: { at: FIELD, stage: 2, mounted: true, warm: 3, drive: (t, app, hold, _once, key) => { app.flow.vitals.mana = 100; if (key === 'seal') app.flow.vitals.grand = 1; hold('forward', 'dash', ...(t > 0.3 && t < HELD_FOR ? [key] : [])); } },
  ucus: { at: FIELD, stage: 1, drive: (t, _app, hold) => hold('forward', ...(t < 0.15 || (t > 0.35 && t < 1.2) ? ['jump' as const] : []), ...(t > 1.4 ? ['dash' as const] : [])) },
  sayfa: { at: FIELD, stage: 3, drive: (_t, { ui }, _hold, once) => { once('ac', 0.1, () => { ui.go('pause'); ui.go('mastery'); }); once('sec', 0.6, () => ui.root.querySelector<HTMLElement>('[data-key="mastery-steed"]')?.focus()); } },
};
/** Kameranın ata göre yeri: ileri, sola. */
const SIDES: Record<string, [number, number]> = { yan: [0.25, 1], on: [1, 0.55], arka: [-1, 0.35] };

const lab: Lab = {
  duration: 12,
  async start(stage) {
    const { query } = stage, name = query.get('an') ?? 'dortnal', scene = SCENES[name] ?? SCENES.dortnal!, inner = new URLSearchParams(query), tier = Number(query.get('kademe') ?? scene.stage) as SteedStage;
    inner.delete('tus'); inner.delete('takil'); inner.set('an', 'serbest'); if (!inner.has('yer')) inner.set('yer', scene.at); if (!inner.has('adim')) inner.set('adim', CHAPTER);
    const run = await game.start({ ...stage, query: inner }), app = (window as unknown as { __oyun: App }).__oyun, { player, ui, flow } = app, { input } = app.game, { mount } = player;
    // Çekim yapan makinenin hareket ayarı anı değiştirmesin.
    ui.model.settings.reducedMotion = query.has('azalt'); if (query.get('dil') === 'en') ui.model.settings.lang = 'en'; ui.apply();
    flow.lessons.restore(LESSONS);
    if (query.has('kam') && !query.has('hud')) ui.root.style.visibility = 'hidden';
    for (let i = 0; i < SETTLE && ui.titling; i++) { flow.journey.talks.length = 0; app.advance(STEP); }
    const [x = 0, z = 0, yaw = 0] = inner.get('yer')!.split(',').map(Number), side = SIDES[query.get('kam') ?? ''], away = Number(query.get('mesafe') ?? 5), high = Number(query.get('yuksek') ?? 1.5);
    const hold = (...on: Action[]): void => { for (const a of ['forward', 'back', 'left', 'right', 'jump', 'dash', 'attack', 'aim', 'seal', 'fire', 'frost', 'wind', 'storm'] as const) input.set('script', a, on.includes(a)); };
    const look = (dt: number): void => { if (name !== 'donus') input.turn(-wrap(yaw - player.rig.yaw) * Math.min(1, 4 * dt), (player.rig.pitch + 0.1) * Math.min(1, 4 * dt)); };
    const tick = (seconds: number, keys: Action[] = []): void => { for (let t = 0; t < seconds; t += STEP) { look(STEP); hold(...keys); app.advance(STEP); } };

    player.spawn(x, z, yaw); tick(0.4);
    const { points } = flow.strides, wing = Number(query.get('kanat') ?? 1), rank = (): void => { points.steed = STRIDE_STEPS.steed[tier - 1]!; points.flight = STRIDE_STEPS.flight[wing - 1]!; mount.grow(tier, true); player.soar(wing, true); };
    rank();
    if (query.has('takil')) {
      // Oyundaki gibi at arkada iner ve derlenir; ilk ıslık bundan sonradır.
      for (let i = 0; i < LOADING && !mount.body; i++) { tick(STEP); await new Promise((done) => setTimeout(done, 25)); }
      await hunt({ app, render: () => (run as unknown as { render(): void }).render(), hold, look, begin: () => undefined }, query.get('takil') === '2');
      return run;
    }
    // İlk çağrı dosyaları indirir; sahne inmiş dosyayla başlar.
    player.call();
    for (let i = 0; i < LOADING && !mount.here; i++) { tick(STEP); await new Promise((done) => setTimeout(done, 25)); }
    if (!mount.here) console.warn('at gelmedi', JSON.stringify(player.position));
    let clock = 0;
    const done = new Set<string>();
    const begin = (mounted = scene.mounted): void => {
      clock = 0; done.clear(); hold(); mount.body?.resetMotion();
      player.spawn(x, z, yaw); flow.journey.talks.length = 0; rank();
      if (mounted) {
        player.call(); tick(4); player.call(); tick(2.6);
        if (!mount.riding) console.warn('binemedi', mount.state, JSON.stringify(mount.gallop.pos), JSON.stringify(player.position));
        if (scene.warm) tick(scene.warm, ['forward', 'dash']);
      } else tick(0.3);
      flow.journey.talks.length = 0;
    };
    begin();
    if (side) {
      const at = new Vector3(), eye = new Vector3();
      player.direct = (camera) => {
        const { gallop: g } = mount, facing = name === 'islik' ? player.motion.yaw : g.yaw, sin = Math.sin(facing), cos = Math.cos(facing), [ahead, left] = side, n = away / Math.hypot(ahead, left);
        if (name === 'islik') at.copy(player.position); else g.viewPosition(app.game.clock.alpha, at);
        at.y += 1.25;
        eye.set(at.x - sin * ahead * n - cos * left * n, at.y + high - 1.25, at.z - cos * ahead * n + sin * left * n);
        eye.y = Math.max(eye.y, app.game.ctx.terrain.heightAt(eye.x, eye.z) + 0.5);
        camera.position.copy(eye); camera.lookAt(at);
      };
    }
    const once = (key: string, at: number, act: () => void): void => { if (clock >= at && !done.has(key)) { done.add(key); act(); } };
    const render = (): void => (run as unknown as { render(): void }).render();
    if (query.has('titreme')) shiver({ app, render, hold, begin, look }, Number(query.get('titreme')));
    if (query.has('perde')) { screened({ app, render, hold, begin, look }, query.get('perde') === 'eski'); begin(); }
    if (query.has('karsilastir')) { await compare({ app, render, hold, begin, look }, query.get('karsilastir')!.split(',').map(Number)); begin(); }
    if (query.has('olc')) {
      const own = mount as unknown as { steed: { object: Object3D } | null; fx: { object: Object3D } | null }, time = { spent: 0 };
      for (const part of ['fixed', 'carry', 'update'] as const) {
        const real = (mount[part] as (...a: unknown[]) => void).bind(mount);
        Object.assign(mount, { [part]: (...a: unknown[]) => { const from = performance.now(); real(...a); time.spent += performance.now() - from; } });
      }
      tick(MEASURE * STEP, ['forward', 'dash']);
      const paint = [own.steed!.object, own.fx!.object].map((part) => extraCost(stage.ctx.renderer, render, [part]).toFixed(2));
      console.warn(`işlemci ${(time.spent / MEASURE).toFixed(3)} ms/adım, çizim: at ${paint[0]} ms, iz ${paint[1]} ms`);
    }
    return {
      update: (dt: number) => { clock += dt; if (dt > 0) { look(dt); scene.drive(clock, app, hold, once, (query.get('tus') ?? 'attack') as Action); app.advance(dt); } },
      reset: () => begin(), render,
    } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
