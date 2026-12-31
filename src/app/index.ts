/**
 * Oyunun kurulduğu tek yer: çekirdek, dünya, resim, kahraman, akış, yaratıklar, ses ve arayüz burada birbirine bağlanır.
 * `main.ts` bunu gerçek saatle, `labs/oyun.ts` betikle sürer. Dünyanın kendisi `world.ts`ten gelir.
 */
import { Mesh, type Object3D, type PerspectiveCamera, type Scene, Vector3, type WebGLRenderer } from 'three';
import type { Lang, Quality } from '../contracts';
import { attachDevices, type Devices } from '../core/devices';
import { bindings } from '../core/bindings';
import { keyNames } from '../core/keyNames';
import { Game } from '../core/game';
import { MAX_FRAME } from '../core/loop';
import type { Save } from '../core/save';
import { GameAudio } from '../audio';
import { Den } from '../creatures/small';
import { prepareAtlas } from '../fx/particles/atlas';
import { GameFlow } from '../game';
import { standInProp } from '../game/standin/props';
import { Brush } from '../game/brush';
import { withUpdraft } from '../game/nature';
import { flatDistance } from '../game/places';
import { Player } from '../player';
import type { BodyView } from '../player/figure';
import { createHeroBody, type HeroFigure } from '../player/hero/body';
import { outfitAt } from '../player/outfits';
import { Painter } from '../render';
import { createModel, NO_BAG, Ui, type BagActions, type Screen, type Settings, type UiModel } from '../ui';
import { BagStage } from '../ui/bag/stage';
import { Thumbs } from '../ui/bag/thumbs';
import { prepareGlyphs } from '../ui/glyphs';
import { Director } from './director';
import { Films } from './film';
import { Programme } from './programme';
import { LAST } from './reels';
import { openFolk } from './folk';
import { Guardians } from './guardians';
import { coveParts, readyCove } from './cove';
import { fetchLater } from './later';
import { Lens } from './lens';
import { Loading } from './loading';
import { createSpawner } from './spawner';
import { Stage } from './stage';
import { touchActs } from './touch';
import type { Meter } from '../olcum';
import { isStep } from '../olcum/schema';
import { Veil } from './veil';
import { firstTerrain } from '../world/terrain/material';
import { compilePasses } from '../render/fullscreen';
import { breath, submit, inSlices, warmAll, warmPart, warmHidden, warmEarly } from './warmup';
import { PortraitStudio } from './portrait';
import { openWorld, type World } from './world';

export interface AppOptions {
  renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera;
  /** Arayüzün ve fırçanın yerleştiği öğe. */ host: HTMLElement;
  save: Save; seed?: number; lang?: Lang; quality?: Quality;
  touch?: boolean;
  /** Klavye, fare ve kol bağlansın; betikle sürülürken bağlanmaz. */ devices?: boolean;
  /** Açılış ve karşılaşma filmleri oynasın; `meetings` açılışı atlar. */ films?: boolean | 'meetings';
  /** Oyuncu görüntü ayarını elle değiştirdi. */ onQuality?(q: Quality): void;
  /** Kimliksiz oyun ölçümü; yalnız gerçek sayfada bağlanır. */ meter?: Pick<Meter, 'measure' | 'setEnabled'>;
}

/** Yükleme paylarının toplamı 1'dir; ölçülen sürelere göre bölündü. */
const SHARE = { start: 0.24, flow: 0.05, stage: 0.32, hero: 0.07, join: 0.02, warm: 0.3 };
const GOLDEN_HOUR = 17.5;
/** Azaltılmış harekette ekran sarsıntısının payı. */
const CALM_SHAKE = 0.25;
/** Kayıt bu kadar yakındaysa kamera süzülür, uzaktaysa perde iner. */
const GLIDE_REACH = 40;
/** Son konuşmadan afişe kadar göğe bakılan süre. */
const POSTER_WAIT = 2.2;
/** Fotoğrafta ışık sürgüsünün iki yana kaydırdığı saat. */
const LIGHT_HOURS = 5.5;
/** Fare ayarı 0..1; ortası 1 kat. */
const mouseSpeed = (k: number): number => 0.3 + 1.4 * k;

export class App {
  readonly game: Game;
  readonly model: UiModel;
  readonly ui: Ui;
  readonly player: Player;
  flow!: GameFlow;
  stage!: Stage;
  world!: World;
  readonly director: Director;
  private readonly audio = new GameAudio();
  private readonly lens = new Lens();
  private readonly veil: Veil;
  private readonly films: Films | null; private programme: Programme | null = null;
  private hero!: HeroFigure;
  private bag!: BagStage;
  private studio!: PortraitStudio;
  private thumbs!: Thumbs;
  private brush!: Brush;
  private devices: Devices | null = null;
  private from: Screen = 'title';
  private fresh = false;
  private hour = GOLDEN_HOUR;
  /** Son çizgi çekildi: konuşma bitince afiş açılır. */ private poster = -1;
  private lastYaw = 0;
  /** Son `render` gerçekten çizdi. */ private drawn = true;

  private constructor(private readonly o: AppOptions) {
    const { renderer, scene, camera, save } = o;
    this.game = new Game({ renderer, scene, camera, save, quality: o.quality, lang: o.lang, seed: o.seed });
    this.game.air.hour = GOLDEN_HOUR;
    this.player = new Player(this.game);
    this.director = new Director(this.game, this.player.position);
    this.player.direct = this.director.direct;
    this.player.hears = () => this.model.screen === 'play' && !this.films?.playing;
    const { input } = this.game;
    this.model = createModel({
      start: () => { this.fresh = true; },
      toTitle: () => {},
      screen: (s) => this.enter(s),
      settings: (s) => { this.obey(s); o.meter?.setEnabled(s.stats !== false,s); save.put('ayarlar', s); },
      talkDone: (talk, option) => this.flow.talkDone(talk, option),
      photo: (focus, light) => { this.lens.focus = focus; this.game.air.hour = this.hour + (light - 0.5) * 2 * LIGHT_HOURS; },
      capture: () => this.capture(),
      ...touchActs(() => input, () => this.player.ride()),
      bag: { ...NO_BAG },
    });
    Object.assign(this.model.settings, { quality: this.game.ctx.quality, lang: this.game.ctx.lang }, save.read<Settings>('ayarlar'), o.quality && { quality: o.quality });
    bindings.load(this.model.settings.keys); keyNames.load(this.model.settings.keyNames);
    this.model.probe = { scale: () => this.stage?.painter.pace.scale ?? 1, delay: () => null };
    if (o.touch !== undefined) this.model.touch = o.touch;
    this.game.provide('lang', this.model.settings.lang);
    if (o.meter) this.game.ctx.events.on('story:step', ({ step }) => { if (isStep(step)) o.meter!.measure('hikaye', { adim: step }); });
    this.model.hasSave = save.read('hikaye') !== null; // Menü dünyadan önce açılır.
    this.ui = new Ui(o.host, this.model);
    this.veil = new Veil(o.host);
    this.films = o.films ? new Films(o.host, save, () => ({ audio: this.audio, lang: this.model.settings.lang, volume: this.model.settings.effects, still: this.model.settings.reducedMotion }), o.meter?.measure) : null;
  }

  /** Kurar ve açılış ekranına getirir. Dönen sözü beklerken `drawLoading` çağrılırsa çember dolar. */
  static async open(o: AppOptions, loading: (app: App) => void = () => {}): Promise<App> {
    const app = new App(o);
    if (o.quality === 'ultra') await breath();
    await app.build(app.ui.init(app.game.ctx).then(() => loading(app)));
    return app;
  }

  private async build(ui: Promise<void>): Promise<void> {
    const { game, player, model } = this, { ctx, systems } = game, bar = new Loading((k) => { model.loading = Math.min(0.999, k); });
    ctx.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    const painter = new Painter(ctx), ground = new Mesh(undefined, firstTerrain(ctx.quality));
    ctx.renderer.compile(ground, ctx.camera);
    if (ctx.quality === 'ultra') await breath();
    compilePasses(ctx.renderer);
    const [world, body] = await bar.stage(SHARE.start, () => Promise.all([openWorld(ctx, painter, undefined, this.o.seed ?? 1), openFolk(ctx), prepareAtlas(ctx.renderer), painter.init(), ui]));
    compilePasses(ctx.renderer);
    if (ctx.quality === 'ultra') await breath();
    this.world = world;
    game.provide('terrain', world.terrain);
    game.nature = withUpdraft(() => this.flow.bells.rising);
    game.walls = (centre, reach) => world.homes.walls(centre, reach);
    game.scan = (centre, reach) => world.homes.scan(centre, reach);
    const sky = ctx.scene.children.slice();
    this.stage = new Stage(ctx, painter, world, { gray: () => game.fx.gray, seal: () => this.flow.seal, patched: () => this.flow.patched });
    const den = new Den(), guardians = new Guardians(ctx);
    this.flow = new GameFlow(game, player, { places: world.places, spawner: createSpawner(den, guardians), view: model, body, cove: coveParts(world.ebb) });
    // Kayıt sırası çalışma sırasıdır. Akış öne alınır: büyülerin ışıkları dünya derlenmeden önce sahnede olmalı.
    await bar.stage(SHARE.flow, async () => { await systems.add(this.flow); await inSlices(this.flow.fight.combat.rehearse()); });
    const buffers = this.o.devices && this.audio.prepare();
    const { outfit, arms } = this.flow.look;
    const [hero] = await bar.stage(SHARE.stage + SHARE.hero, (tick) => Promise.all([
      createHeroBody(ctx, player.motionView, outfit, arms).then((figure) => {
        submit(ctx, figure.object);
        return figure;
      }), this.stage.assemble(sky, tick), inSlices(prepareGlyphs()),
    ]));
    ground.material.dispose(); ground.geometry.dispose();
    this.hero = hero;
    den.init(ctx);
    await bar.stage(SHARE.join, async () => {
      await systems.add(player);
      player.wear(this.hero);
      systems.adopt(den);
      await systems.add(this.audio);
      systems.adopt(this.stage);
      game.provide('audio', this.audio);
      game.draw = () => { this.drawn = this.stage.painter.render(); };
      this.flow.rest();
    });
    ctx.events.on('story:flag', ({ flag }) => { if (flag === 'sky.complete') this.poster = POSTER_WAIT; });
    if (this.films) this.programme = new Programme(ctx.events, this.flow, this.films);
    if (ctx.quality === 'ultra') await breath();
    this.pack();
    this.studio = new PortraitStudio(game, this.hero, world, this.stage, this.lens);
    this.brush = new Brush(this.o.host, this.flow, () => this.devices?.free(), () => this.devices?.grip());
    if (this.o.devices) {
      this.devices = attachDevices(game.input, ctx.renderer.domElement, { mode: 'off', lost: () => { if (model.screen === 'play') this.ui.go('pause'); } });
    }
    this.obey(model.settings);
    this.director.title();
    this.flow.idle = true;
    model.hasSave = this.flow.hasSave;
    const gone = (): boolean => this.gone;
    const models: Promise<void>[] = [];
    await bar.stage(SHARE.warm, async (tick) => {
      // Başlangıç yerindeki kişiler ilk karede yerinde olsun.
      game.advance(0);
      await Promise.all([this.flow.arrived(), this.flow.greeted]);
      const title = warmAll(game, tick, true);
      // At ve Suskun'un ilk çizimi pahalı. Geç gelen dosyalar menüyü bekletmez.
      const early: Promise<void>[] = [];
      let loading = true;
      const warm = (root: Object3D): Promise<void> => {
        if (!loading) return warmPart(ctx, root);
        const work = warmEarly(ctx, root, title);
        early.push(work);
        return work;
      };
      models.push(player.mount.prepare(warm));
      if (ctx.quality !== 'low') models.push(readyCove(ctx, gone, warm));
      await Promise.all([title, buffers]);
      loading = false;
      await Promise.all(early);
    });
    bar.finish();
    model.loading = 1;
    this.arrivals = Promise.all([
      ...models,
      warmHidden(ctx, gone).then(() => this.warmGameplay()),
      fetchLater(ctx, world.homes, den, guardians, this.hero, this.bag, outfit, gone),
    ]).then(() => {});
    void this.arrivals.then(() => this.films?.begin());
  }
  /** Açılıştan sonra arkada inenlerin hepsi hazır. */ arrivals: Promise<void> = Promise.resolve();
  private gone = false;
  private pickup?: ReturnType<typeof standInProp>;

  /** Eşya ışığı ve darbe izi başlık sahnesinde yok. */
  private async warmGameplay(): Promise<void> {
    if (this.gone) return;
    this.pickup = standInProp({ kind: 'take', id: 'sunwort', key: 'sunwort', position: new Vector3() });
    await warmPart(this.game.ctx, this.pickup.object);
    if (!this.gone) await this.game.marks.prepare(this.game.ctx.renderer);
  }

  /** Çanta kahramanı oyundan ödünç alır; seçim akıştan geçer, sahnede çizilir. */
  private pack(): void {
    const { game: { ctx }, hero, flow, player: { mount } } = this, bag = this.bag = new BagStage(ctx, hero, mount, () => mount.prepare((root) => warmPart(ctx, root))), thumbs = this.thumbs = new Thumbs(ctx, bag.rig);
    const horse = this.model.steed!;
    const actions: BagActions = {
      equip: (gift, tier) => { const done = flow.wear(gift, tier); if (done) void bag.show(gift, tier); return done; },
      picture: (gift, tier) => (gift === 'cape' ? bag.portrait(outfitAt(tier), () => flow.vitals.outfit, (room, middle, half) => thumbs.shoot(room, middle, half, true)) : thumbs.get(gift, tier)),
      pose: (gift) => bag.pose(gift), turn: (dx) => bag.turn(dx), wheel: (side) => bag.wheel(side), glance: (x, y) => bag.glance(x, y),
      stable: () => bag.stable(horse.look), saddle: (look) => { const done = horse.dress(look); if (done) bag.saddle(look); return done; },
      steedPicture: (look) => bag.steedPicture(look, (room, middle, half) => thumbs.shoot(room, middle, half, true)),
    };
    Object.assign(this.model.actions.bag, actions);
  }

  /** Bir kare: girdi, dünya, arayüz. Çizim ayrıdır. */
  advance(elapsed: number): void {
    const { game, model, flow, director } = this, real = Math.min(MAX_FRAME, Math.max(0, elapsed));
    this.devices?.poll(real);
    this.films?.update(real); this.programme?.update(real);
    if (this.films?.playing) { this.ui.update(real); return; }
    model.quiet = director.busy;
    flow.idle = model.screen !== 'play' || director.busy;
    this.expression();
    this.bag.update(real);
    this.studio.update(real);
    // Çanta açıkken ve afiş çekilirken dünyanın saati durur; dövüş kaldığı yerden sürer.
    if (this.bag.holds || this.studio.holds) { game.input.endFrame(); this.audio.update(real); this.ui.update(real); this.veil.update(real); return; }
    game.advance(real);
    this.fly(real); this.audio.muffle(model.focus ?? 0);
    if (model.screen === 'photo') this.lens.follow(game.ctx.camera as PerspectiveCamera, this.player.position, real);
    this.brush.update(); this.offer();
    if (this.poster >= 0 && model.screen === 'play' && !model.talk && !flow.scene && !flow.curtain && (this.poster -= real) < 0) this.farewell();
    this.ui.update(real);
    this.veil.update(real);
  }
  /** Son film, ardından afiş; fotoğrafı perde arkasında çekilir. */
  private farewell(): void {
    const { veil, studio, model, player } = this;
    let filmed = false;
    const poster = (): void => veil.over(() => studio.begin(model.weapon, player.motionView as BodyView, (picture) => { model.portrait = picture; this.ui.go('poster'); }), () => !studio.holds, filmed);
    if (this.programme) this.programme.show(LAST, 0, poster); else poster();
    filmed = true; // Film oynadıysa dünya görünmeden perde iner.
  }
  /** Seçim ekrandayken fare imleci serbesttir. */
  private offer(): void {
    const { asking } = this.ui; if (asking === this.offered) return;
    this.offered = asking;
    if (asking) this.devices?.free(); else if (this.model.screen === 'play') this.devices?.grip();
  }
  private offered = false;
  render(): void {
    const { game, model } = this;
    if (this.films?.playing || this.studio.holds) return;
    if (this.bag.holds) { this.bag.render(); return; }
    game.render();
    if (this.bag.busy && this.drawn) this.bag.render();
    // Atlanan karede tuval okunamaz; mercek yalnız yeni çizilmiş resme uygulanır.
    if (model.screen !== 'photo' || !this.drawn) return;
    this.lens.draw(game.ctx.renderer, game.ctx.camera as PerspectiveCamera, this.stage.painter.depth);
  }
  /** Sekme kapanırken. */
  store(): void { this.flow?.store(); }
  /** İleri gidiyor: W basılı. */
  get running(): boolean { return this.game.input.down('forward'); }

  dispose(): void {
    this.gone = true;
    this.pickup?.dispose();
    this.devices?.dispose(); this.brush.dispose(); this.ui.dispose(); this.veil.dispose(); this.programme?.dispose(); this.films?.dispose(); this.lens.dispose(); this.bag.dispose(); this.studio.dispose(); this.thumbs.dispose();
    this.game.dispose();
  }

  // ── Ekranlar ────────────────────────────────────────────────────────────────────────────────────────────

  private enter(to: Screen): void {
    const { from, game, director, flow, model } = this, camera = game.ctx.camera as PerspectiveCamera;
    this.from = to; this.audio.setTitle(to === 'title' || (this.atTitle && to !== 'play'));
    this.devices?.setMode(to === 'play' ? 'play' : to === 'photo' ? 'look' : 'off');
    game.frozen = to === 'photo';
    if (to === 'gear') this.bag.open(model.weapon, model.settings.reducedMotion, () => this.whole());
    if (from === 'gear') { flow.store(); this.bag.close(this.player.motionView as BodyView); }
    if (from === 'photo') { game.air.hour = this.hour; director.release(); }
    if (to === 'photo') { this.hour = game.air.hour; director.photo(camera); this.lens.follow(camera, this.player.position, Infinity); }
    // Başka ekrana uğrayıp dönmek açılış sahnesini bozmaz.
    if (to === 'title' && !this.atTitle) this.veil.over(() => { flow.store(); flow.rest(); model.hasSave = flow.hasSave; director.title(); this.poster = -1; });
    if (to === 'title') this.atTitle = true;
    if (to === 'play' && this.atTitle) { this.atTitle = false; this.play(); }
  }
  private atTitle = true;

  /** Açılıştan oyuna: yakınsa kamera süzülür, uzaktaki kayda perdeyle geçilir. */
  private play(): void {
    const { flow, director, fresh, player } = this, at = flow.savedPlace, far = !fresh && at !== null && flatDistance(at, player.position) > GLIDE_REACH;
    this.fresh = false;
    const begin = (): void => {
      this.programme?.clear();
      flow.begin(fresh);
      this.obey(this.model.settings);
      if (flow.finished) this.audio.setSkyComplete();
      if (far) { this.world.snap(); director.cut(); } else director.release();
    };
    if (fresh && this.films && this.o.films === true) { this.films.opening(begin); return; }
    // Uzaktaki yer daha inmediyse öne alınır; perde o kurulunca açılır.
    if (far) this.veil.over(begin, () => { void this.world.homes.rest(); return this.world.homes.settled; }); else begin();
  }

  // ── Kare işleri ─────────────────────────────────────────────────────────────────────────────────────────

  private fly(real: number): void {
    const { motion } = this.player, turn = real > 0 ? (motion.yaw - this.lastYaw) / real : 0;
    this.lastYaw = motion.yaw;
    if (motion.mode === 'ride') this.audio.setFlight(motion.speed, Math.abs(turn) < 10 ? turn : 0);
    this.audio.setRide(this.player.mount.riding ? motion.speed : 0);
  }
  /** Yüz, olan bitene uyar. */
  private expression(): void {
    const { flow, model } = this, speaking = this.ui.speaker === 'hero';
    this.hero.mood(flow.scene?.kind === 'tear' ? 'surprised' : flow.scene?.kind === 'award' ? 'smile' : model.combat || flow.scene ? 'determined' : speaking || model.screen === 'title' ? 'smile' : 'calm', speaking);
  }
  private obey(s: Settings): void {
    const { game, player, audio, director } = this;
    player.rig.calm = director.calm = s.reducedMotion ? 1 : 0;
    player.rig.sense = mouseSpeed(s.mouse);
    player.motion.lungs.tires = s.tiring !== false;
    game.fx.intensity = !s.shake ? 0 : s.reducedMotion ? CALM_SHAKE : 1;
    audio.setVolume('music', s.music); audio.setVolume('ambience', s.ambience); audio.setVolume('fx', s.effects);
    if (s.lang !== game.ctx.lang) game.provide('lang', s.lang);
    if (s.quality !== game.ctx.quality) { game.provide('quality', s.quality); this.o.onQuality?.(s.quality); }
  }
  /** Kare tavanına ve düşürülmüş çözünürlüğe bakmadan çizer. */
  private whole(): void {
    const { pace } = this.stage.painter, { adaptive, cap } = pace;
    Object.assign(pace, { adaptive: false, cap: 0 });
    this.render();
    Object.assign(pace, { adaptive, cap });
  }
  /** Arayüzsüz kare. Tuval okunana dek aynı görevde kalınır; yoksa tarayıcı içeriği siler. */
  private capture(): Promise<Blob> {
    this.whole();
    return new Promise((done, fail) => { this.game.ctx.renderer.domElement.toBlob((b) => (b ? done(b) : fail(new Error('kare okunamadı'))), 'image/png'); });
  }
}
