import { Booth, type BoothOptions } from '../app/booth';
import { Loading } from '../app/loading';
import { PaintedSentinel } from '../app/sentinel';
import { Stage } from '../app/stage';
import { touchActs } from '../app/touch';
import { inSlices, warmAll, warmHidden } from '../app/warmup';
import { openWorld } from '../app/world';
import { Board } from '../birlikte/board';
import { Bout, fence } from '../birlikte/bout';
import { Lair, MODELS, REGION } from '../birlikte/lair';
import { Marks } from '../birlikte/marks';
import { Showcase } from '../birlikte/showcase';
import { attachDevices } from '../core/devices';
import { Game } from '../core/game';
import { MAX_FRAME } from '../core/loop';
import { browserStorage, createSave } from '../core/save';
import { RANK } from '../duel/foeSpells';
import { forgetful } from '../duel/open';
import { prepareAtlas } from '../fx/particles/atlas';
import { withUpdraft } from '../game/nature';
import { realPlaces } from '../game/places';
import type { StorySave } from '../game/record';
import { Player } from '../player';
import { createHeroBody } from '../player/hero/body';
import { Painter } from '../render';
import type { Screen, Settings } from '../ui';
import { prepareGlyphs } from '../ui/glyphs';
import { Solo } from './dovus';
import { DOOR, WeeklyUi } from './ekran';
import { challenge, weekOf } from './kural';
import { League, readList } from './liste';
import { COUNT } from './sure';

/** Lab haftayı ve saati verir, hatta bağlanmaz. */
interface Options extends BoothOptions { week?: number; clock?(): number; date?(): number }
const ARMS = { sword: RANK, staff: RANK, bow: RANK } as const;
const GOLDEN_HOUR = 17.5;
export class WeeklyApp extends Booth {
  stage!: Stage;
  readonly ui: WeeklyUi;
  readonly bout: Bout;
  readonly client: Solo;
  private readonly board: Board;
  private readonly shot: Showcase;
  private marks?: Marks;
  private began = 0;
  private readonly clock: () => number;
  readonly date: () => number;
  waiting = false;
  result = 0;

  private constructor(o: Options, readonly league: League, readonly spoiler: boolean) {
    super(o, 'hafta', touchActs(() => this.game.input, () => this.player.ride()));
    const { renderer, scene, camera } = o, { settings } = this.model;
    this.date = o.date ?? (() => league.now);
    this.clock = o.clock ?? (() => performance.now());
    const game = this.game = new Game({ renderer, scene, camera, seed: 1, save: forgetful(), lang: settings.lang, quality: settings.quality });
    game.air.hour = GOLDEN_HOUR;
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    const client = this.client = new Solo(league.round), player = this.player = new Player(game);
    const lair = new Lair(game.ctx, realPlaces, { ...MODELS, 'stone-sentinel': at => new PaintedSentinel(at) });
    const bout = this.bout = new Bout(game, player, client, lair, () => client.time, () => true);
    this.board = new Board(this.model, game.ctx, bout);
    this.shot = new Showcase(bout); player.direct = this.shot.direct;
    this.ui = new WeeklyUi(o.host, this);
  }

  static async open(o: Options, loading: (app: WeeklyApp) => void = () => {}): Promise<WeeklyApp> {
    const kept = o.kept ?? createSave(browserStorage(), 'hafta');
    const settings = kept.read<Settings>('ayarlar') ?? o.save.read<Settings>('ayarlar');
    const lang = new URLSearchParams(location.search).get('dil');
    kept.write('ayarlar', { ...settings, ...(lang === 'tr' || lang === 'en' ? { lang } : {}) });
    const flags = o.save.read<StorySave>('hikaye')?.story?.flags;
    const list = o.week === undefined ? await readList() : null;
    const league = new League(challenge(o.week ?? weekOf(list?.now ?? Date.now())), kept, list);
    const app = new WeeklyApp({ ...o, kept, save: kept }, league, !(Array.isArray(flags) && flags.includes('sky.complete')));
    await app.game.systems.add(app.bout);
    await app.ui.init(); loading(app);
    await app.build();
    return app;
  }

  private async build(): Promise<void> {
    const { o, game, player, bout, client, model } = this, { ctx, systems } = game, { renderer } = o;
    const painter = new Painter(ctx), region = REGION[client.kind], home = realPlaces.anchor(region, client.kind)!;
    const bar = new Loading(k => { model.loading = Math.min(k, 0.999); });
    const [world] = await bar.stage(0.25, () => Promise.all([openWorld(ctx, painter, home, 1), prepareAtlas(renderer), painter.init()]));
    game.provide('terrain', world.terrain); game.nature = withUpdraft(() => false);
    game.walls = (p, r) => world.homes.walls(p, r); game.scan = (p, r) => world.homes.scan(p, r);
    const sky = ctx.scene.children.slice();
    const stage = this.stage = new Stage(ctx, painter, world, { gray: () => game.fx.gray, seal: () => 1, patched: () => false });
    await inSlices(bout.fight.combat.rehearse());
    this.marks = new Marks(ctx, bout);
    const [hero] = await bar.stage(0.45, tick => Promise.all([
      createHeroBody(ctx, player.motionView, client.gear.outfit, ARMS), stage.assemble(sky, tick), inSlices(prepareGlyphs()),
    ]));
    await systems.add(player); player.wear(hero); await systems.add(fence(bout));
    await systems.add(this.audio); systems.adopt(stage);
    game.provide('audio', this.audio); game.draw = () => painter.render();
    await bout.arrange(client.kind); world.snap(); game.advance(0);
    await bar.stage(0.3, tick => Promise.all([warmAll(game, tick, true), o.devices && this.audio.prepare()]));
    bar.finish();
    ctx.events.emit('region:enter', { region });
    if (o.devices) this.devices = attachDevices(game.input, renderer.domElement, { mode: 'off', lost: () => this.ui.go('pause') });
    this.obey(model.settings); this.enter(model.screen); model.loading = 1;
    void warmHidden(ctx, () => this.stop.signal.aborted).then(() => {
      if (!this.stop.signal.aborted) { void world.homes.rest(); return game.marks.prepare(renderer); }
    });
  }

  /** Sayımın beş saniyesi düşülür. Mola ve uyuyan sekme süre kazandırmaz. */
  get elapsed(): number { return Math.max(0, Math.floor(this.clock() - this.began - COUNT)); }
  async start(name: string): Promise<void> {
    if (this.waiting || this.client.playing || this.model.loading < 1) return;
    this.waiting = true;
    try {
      if (!await this.league.start(name) || this.stop.signal.aborted) return;
      this.result = 0; this.board.fresh(); this.client.begin(this.bout);
      this.began = this.clock(); this.ui.update(0);
    } finally { this.waiting = false; }
  }
  private async finish(): Promise<void> {
    this.waiting = true;
    try { await this.league.finish(this.result, this.client.hits); }
    finally { this.waiting = false; }
  }
  advance(seconds: number): void {
    const dt = Math.min(MAX_FRAME, Math.max(0, seconds)), { model, client, game } = this;
    this.devices?.poll(dt);
    if (model.screen === DOOR || model.screen === 'pause' || model.screen === 'settings') {
      game.input.endFrame(); this.audio.update(dt); this.ui.update(dt); return;
    }
    this.shot.show(client.playing ? 'fight' : client.phase === 'lobby' ? 'meet' : 'end');
    const running = client.playing;
    client.before(dt); game.advance(dt); client.after();
    if (running && !client.playing) {
      this.result = this.elapsed;
      if (client.phase === 'won') void this.finish();
    }
    this.fly(dt); this.marks?.update(dt); this.board.sync(); this.ui.update(dt);
  }
  override render(): void { if (this.model.screen !== DOOR) super.render(); }
  protected get trip(): number { return 0; }
  protected readonly room = null;
  protected enter(to: Screen): void { this.audio.setTitle(!this.client.playing); this.devices?.setMode(to === 'play' ? 'play' : 'off'); }
  protected calm(k: number): void { this.shot.calm = k; }
  protected quit(): void { this.stop.abort(); }
  dispose(): void {
    this.quit(); this.devices?.dispose(); this.ui.dispose(); this.board.dispose(); this.marks?.dispose(); this.game.dispose();
  }
}
