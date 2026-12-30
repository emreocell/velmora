/** Ayna Koyu, çekilen deniz. `an=sahil|camsirt|sirt|suskun|fener|donus`; `t` saniyedir.
 *  Ortak: `saat=0..24`, `gel=0..1` gelgiti sabitler, `durum=beached|waking|rising` balinayı kurar, `bak=x,z,y,x,z,y[,açı]` serbest bakış (yerden yükseklik).
 *  Suskun: `poz=dizi|gather|rest|chase|dagil|akis`, `ogren=fire|frost|wind|storm`, `kac=1..5`, `don=derece`.
 *  `kisi=x,z,derece[,yukarı[,hız]]` kahramanı oraya koyar ve yürütür; `an=sirt` onu Camsırt'ın sırtında yürütür.
 *  `isik=derece` fener ışığını o yöne sabitler; `an=fener`de ışık kendi gezer.
 *  `bak` noktalı virgülle çoğalır: her tam saniyede sıradaki bakışa geçilir. */
import { type PerspectiveCamera, Vector3 } from 'three';
import { openWorld } from '../app/world';
import type { Element, GameContext, Lab } from '../contracts';
import { Game } from '../core/game';
import { STEP } from '../core/loop';
import { createSave } from '../core/save';
import { Glassback, type GlassbackState } from '../creatures/glassback';
import { Hush, type HushView } from '../creatures/hush';
import { Player } from '../player';
import { createHeroBody } from '../player/hero/body';
import { Painter } from '../render';
import { Lamp, seaLevel, WHALE_BERTH } from '../world/ebb';

type View = readonly [x: number, z: number, y: number, x: number, z: number, y: number, fov: number];
interface Scene { hour: number; tide: number; views: readonly View[] }
const { x: WX, z: WZ } = WHALE_BERTH;
const SCENES: Record<string, Scene> = {
  sahil: { hour: 9.2, tide: 0, views: [[641, 322, 1.7, 735, 340, 5, 58], [655, 392, 1.7, 735, 335, 4, 58], [690, 318, 1.7, 740, 344, 3.5, 60]] },
  camsirt: { hour: 9.2, tide: 0, views: [[WX - 33, WZ - 8, 4, WX, WZ, 3.4, 50], [WX - 14, WZ - 38, 3.5, WX, WZ, 3.4, 48]] },
  sirt: { hour: 9.2, tide: 0, views: [[WX + 1, WZ + 20, 10.5, WX, WZ, 6.6, 56], [WX - 17, WZ + 3, 7, WX + 1, WZ + 1, 6, 48]] },
  suskun: { hour: 9.2, tide: 0, views: [[727.4, 288.4, 1.6, 727.4, 298, 1.05, 50]] },
  fener: { hour: 19.6, tide: 0, views: [[700, 392, 2.4, 760, 380, 12, 62], [790, 404, 12, 735, 340, 0, 55], [879.5, 494, 19.5, 740, 350, -20, 60], [712, 366, 1.8, 735, 345, 3, 60]] },
  donus: { hour: 9.2, tide: 0, views: [[668, 402, 9, 775, 330, 0, 62]] },
};
/** Denizin dönüşü `an=donus`ta bu kadar sürer, sn. */
const RETURN = 24, SETTLE_FRAMES = 60;

/** Beş Suskun yan yana: durakları, öğrendikleri. */
const HUSHES: readonly (readonly [x: number, z: number, learnt: Element | null])[] = [[722, 299, 'fire'], [724.6, 297.6, 'frost'], [727.4, 297.2, null], [730.2, 297.6, 'wind'], [732.8, 299, 'storm']];
/** `akis`: süzülme, çekiş, saldırı, sersemleme, dağılma; sn. */
const PLAY = { gather: 1.5, strike: 2.85, chase: 4.55, broken: 5.6, reel: 6.3, part: 8, gone: 10.4 };
function act(v: HushView, how: string, t: number, k: number): void {
  v.state = 'idle'; v.broken = false; v.gather = v.hurt = v.parted = 0;
  if (how === 'gather') { v.state = 'gather'; v.gather = Math.min(1, t / 1.35); }
  else if (how === 'dagil') v.parted = Math.min(1, t / 2.4);
  else if (how === 'dizi') { const s = (['idle', 'gather', 'idle', 'idle', 'idle'] as const)[k]!; v.state = s; if (s === 'gather') v.gather = 0.72; }
  else if (how === 'akis') {
    if (t > PLAY.part) { v.parted = Math.min(1, (t - PLAY.part) / 2.4); return; }
    v.state = t < PLAY.gather ? 'idle' : t < PLAY.strike ? 'gather' : t < PLAY.chase ? 'rest' : t < PLAY.broken ? 'chase' : t < PLAY.reel ? 'gather' : 'rest';
    v.broken = t > PLAY.reel; v.gather = v.state === 'gather' ? (t < PLAY.strike ? (t - PLAY.gather) / 1.35 : (t - PLAY.broken) / 1.35) : 0; v.hurt = t > PLAY.reel ? Math.exp(-7 * (t - PLAY.reel)) : 0;
  }
}

/** Gerçek kahraman, betikle yürür. Katılar sahneyle ortaktır; bu yüzden dünyadan önce kurulur. */
function walker(ctx: GameContext, from: readonly number[]): { open(): Promise<void>; update(t: number): void } {
  const game = new Game({ renderer: ctx.renderer, scene: ctx.scene, camera: ctx.camera as PerspectiveCamera, quality: ctx.quality, seed: 1, save: createSave(null) }), player = new Player(game), [x, z, turn, up = 0, pace = 0.3] = from as [number, number, number, number?, number?]; let ticks = 0;
  Object.assign(ctx, { solids: game.solids });
  return {
    async open() {
      game.provide('terrain', ctx.terrain); game.provide('atmosphere', ctx.atmosphere); await game.systems.add(player); player.wear(await createHeroBody(ctx, player.motionView, 'cirak')); player.pace = pace;
      const yaw = (turn * Math.PI) / 180; player.spawn(x, z, yaw, ctx.terrain.heightAt(x, z) + up); game.input.set('script', 'forward', pace > 0);
    },
    update(t) { for (const last = Math.round(t / STEP); ticks < last; ticks++) game.advance(STEP); },
  };
}

const lab: Lab = {
  duration: 90,
  async start({ ctx, setView, query }) {
    const name = query.get('an') ?? 'sahil', scene = SCENES[name] ?? SCENES.sahil!, air = ctx.atmosphere, { camera } = ctx;
    const free = query.get('bak')?.split(';').map((v) => v.split(',').map(Number)).map((v) => [...v, ...(v.length < 7 ? [54] : [])] as unknown as View), views = free ?? scene.views;
    air.hour = Number(query.get('saat') ?? scene.hour); air.wind.x = 0.9; air.wind.z = -0.42; air.wind.strength = 0.5;
    const place = query.get('kisi')?.split(',').map(Number) ?? (name === 'sirt' ? [WX + 2.6, WZ + 7.5, 20, 7.5, 0.3] : null), hero = place && walker(ctx, place);
    const painter = new Painter(ctx), world = await openWorld(ctx, painter), { terrain, ebb } = world;
    Object.assign(ctx, { terrain });
    const tideAt = (t: number): number => (query.has('gel') ? Number(query.get('gel')) : name === 'donus' ? Math.min(1, Math.max(0, t / RETURN)) : scene.tide);
    const lift = (x: number, z: number, y: number): [number, number, number] => [x, Math.max(terrain.heightAt(x, z), terrain.waterAt(x, z)) + y, z];
    const look = (t: number): void => { const [x, z, y, u, w, v, fov] = views[Math.min(views.length - 1, Math.max(0, Math.floor(t)))]!; setView(lift(x, z, y), lift(u, w, v), fov); };
    look(0); await painter.init(); for (const part of world.parts) await part.init?.(ctx);
    ebb.tide = tideAt(0); ebb.update(0); await ebb.bring();
    const whale = query.get('balina') === '0' ? null : await Glassback.load(ctx, { ...WHALE_BERTH, y: terrain.heightAt(WX, WZ) });
    if (whale) { whale.heading = WHALE_BERTH.heading; whale.state = (query.get('durum') ?? 'beached') as GlassbackState; }
    await hero?.open();
    const how = query.get('poz') ?? 'dizi', count = name === 'suskun' ? Number(query.get('kac') ?? HUSHES.length) : 0, alone = count === 1, facing = (Number(query.get('don') ?? 0) * Math.PI) / 180;
    const foes = HUSHES.slice(0, count).map(([hx, hz, learnt], i) => { const x = alone ? 727.4 : hx, z = alone ? 297.2 : hz, body = new Hush(ctx), view: HushView = { position: new Vector3(x, terrain.heightAt(x, z), z), yaw: facing, state: 'idle', seed: i + 1, learnt: (query.get('ogren') as Element | null) ?? (alone ? null : learnt), gather: 0, hurt: 0, parted: 0 }; ctx.scene.add(body.object); return { body, view }; });
    while (foes.some(({ body }) => !body.ready)) await new Promise((done) => setTimeout(done, 20));
    const lamp = name === 'fener' || query.has('isik') ? new Lamp(ctx) : null; if (lamp) ctx.scene.add(lamp.object);
    const advance = (dt: number, t: number): void => {
      hero?.update(t); look(t); ebb.tide = tideAt(t); painter.update(dt, t); for (const part of world.parts) part.update?.(dt, t);
      if (lamp) { const yaw = Number(query.get('isik') ?? 48 + 11 * Math.sin(t * 0.55)); lamp.aim((yaw * Math.PI) / 180); lamp.update(dt); ebb.light = lamp.spot; }
      foes.forEach(({ body, view }, i) => { act(view, how, t, i); body.update(dt, t, view); });
      whale?.update(dt, t, seaLevel(whale.object.position.x, whale.object.position.z));
    };
    world.snap(); for (let i = 0; i < SETTLE_FRAMES; i++) advance(1 / 60, 0);
    (camera as PerspectiveCamera).updateProjectionMatrix();
    return { update: advance, reset: () => { world.snap(); painter.reset(); }, render: () => painter.render() } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
