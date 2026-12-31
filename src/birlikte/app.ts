/** Birlikte'nin kendi uygulaması: hikâyenin dünyasını kurar, hikâyenin kendisini kurmaz. `main.ts` bunu `?birlikte` ile, öteki uygulamalarla aynı yüzden sürer. */
import { Mesh, type Group } from 'three';
import { afar } from '../app/afar';
import { Booth, type BoothOptions } from '../app/booth';
import type { Room } from '../net/nudge';
import { Loading } from '../app/loading';
import { PaintedSentinel } from '../app/sentinel';
import { Stage } from '../app/stage';
import { touchActs } from '../app/touch';
import { Veil } from '../app/veil';
import { inSlices, submit, warmAll, warmHidden, warmPart } from '../app/warmup';
import { openWorld, type World } from '../app/world';
import { attachDevices } from '../core/devices';
import { Game } from '../core/game';
import { MAX_FRAME } from '../core/loop';
import { createRng } from '../core/rng';
import { RANK } from '../duel/foeSpells';
import { forgetful } from '../duel/open';
import { cleanCode, cleanName } from '../duel/protocol';
import { prepareAtlas } from '../fx/particles/atlas';
import { withUpdraft } from '../game/nature';
import { realPlaces } from '../game/places';
import { SocketLink } from '../net/socket';
import { Player } from '../player';
import { createHeroBody, type HeroFigure } from '../player/hero/body';
import { Painter } from '../render';
import { compilePasses } from '../render/fullscreen';
import type { Screen } from '../ui';
import { prepareGlyphs } from '../ui/glyphs';
import { firstTerrain } from '../world/terrain/material';
import { Board } from './board';
import { Bout, fence } from './bout';
import { Lair, MODELS, REGION } from './lair';
import { Marks } from './marks';
import type { Tailor } from './mates';
import { openBlind } from './open';
import { KINDS, SEATS, readGear, type Kind, type Seat } from './protocol';
import { CoopSession, type CoopWire } from './session';
import { Showcase } from './showcase';
import { CoopUi } from './ui';
import { COOP, type Front, type Profile } from './ui/front';

/** Labın değiştirdikleri: sahte hat, betikli saat, kayıt. */
export interface CoopOptions extends BoothOptions { wire?: Partial<CoopWire>; mark?(step: string): void }

const ARMS = { sword: RANK, staff: RANK, bow: RANK } as const;
const PARAM = 'birlikte', GOLDEN_HOUR = 17.5, ADDRESS = `${import.meta.env.BASE_URL}duello.json`;
/** Yükleme payları; toplamı 1. */
const SHARE = { start: 0.26, stage: 0.34, hero: 0.1, warm: 0.3 };
/** Sekme uyuduysa oyun en çok bu kadar yakalanır, sn. */
const CATCH_UP = 1;

/** Odaları ve koruyucuyu yürüten sunucunun adresi. Alan yoksa oda, açanın sekmesinde kurulur. */
export async function readHall(): Promise<string> {
  try { const said = (await (await fetch(ADDRESS)).json()) as { birlikte?: unknown }; return typeof said.birlikte === 'string' ? said.birlikte.trim() : ''; }
  catch (e) { console.warn('birlikte sunucusunun adresi okunamadı', e); return ''; }
}

export class CoopApp extends Booth implements Front {
  stage!: Stage;
  ui!: CoopUi;
  bout: Bout | null = null;
  readonly session: CoopSession;
  readonly profile: Profile;
  readonly invited = cleanCode(new URLSearchParams(location.search).get(PARAM) ?? '');
  watching: Seat | -1 = -1;
  private world!: World;
  private land!: Promise<World>;
  private board!: Board;
  private marks!: Marks;
  private showcase!: Showcase;
  private mine!: HeroFigure;
  private readonly veil: Veil;
  /** Yeni yerin yapıları yerleşince çağrılır. */ private settled: (() => void) | null = null;
  private pulse: (() => void) | null = null;
  private gone = false;

  private constructor(protected override readonly o: CoopOptions, server: string) {
    super(o, PARAM, touchActs(() => this.game.input)); const { kept } = this, was = kept.read<Partial<Profile>>('kisi');
    this.profile = { name: cleanName(was?.name ?? ''), gear: readGear(was?.gear), kind: KINDS.find((k) => k === was?.kind) ?? KINDS[0] }; this.veil = new Veil(o.host);
    this.session = new CoopSession({
      server, peers: () => import('../net/way'), dial: (url) => new SocketLink(url), clock: () => performance.now() / 1000, rng: createRng(o.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!),
      warden: () => this.bout!.keeper, companion: async (client, clock) => {
        const { terrain, places } = await this.land;
        return openBlind({ client, clock, terrain, places, loadModel: this.game.ctx.loadModel });
      }, ...o.wire,
    });
    this.session.client.gear = this.profile.gear;
  }

  /** Giriş ekranı dünya kurulurken açılır; `loading` o an çağrılır. */
  static async open(o: CoopOptions, loading: (app: CoopApp) => void = () => {}): Promise<CoopApp> { const app = new CoopApp(o, o.wire?.server ?? await readHall()); await app.build(loading); return app; }

  private async build(loading: (app: CoopApp) => void): Promise<void> {
    const { o, model, session, profile } = this, { settings } = model, { renderer, scene, camera } = o, bar = new Loading((k) => { model.loading = Math.min(0.999, k); }), { signal } = this.stop;
    const game = this.game = new Game({ renderer, scene, camera, seed: o.seed, save: forgetful(), lang: settings.lang, quality: settings.quality }), { ctx, systems } = game; game.air.hour = GOLDEN_HOUR; renderer.debug.checkShaderErrors = import.meta.env.DEV;
    const { client } = session, { mark } = o;
    client.building(true);
    const player = this.player = new Player(game);
    const lair = new Lair(ctx, realPlaces, { ...MODELS, 'stone-sentinel': (at) => new PaintedSentinel(at) }, (root: Group) => warmPart(ctx, root));
    const tailor: Tailor = async ({ view }, gear) => {
      const body = await createHeroBody(ctx, view, gear.outfit, ARMS);
      // İlk kadrajı warmAll topluca ısıtır. Sonradan gelenler kendi sırasını alır.
      if (this.stage) await warmPart(ctx, body.object);
      return body;
    };
    const bout = this.bout = new Bout(game, player, client, lair, session.now, () => session.hosting, tailor);
    await systems.add(bout);
    this.board = new Board(model, ctx, bout); this.showcase = new Showcase(bout); player.direct = this.showcase.direct;
    // main yüklemede yalnız arayüzü sürer. Oda saati çizimi beklemez.
    this.ui = new class extends CoopUi {
      override update(dt: number): void {
        if (client.busy) { const step = Math.min(dt, MAX_FRAME); session.step(step); client.update(session.now(), step); }
        super.update(dt);
      }
    }(o.host, model, ctx, this);
    this.listen(bout);
    // Oda dünya kurulurken de açılır: sekme o sırada da değişebilir.
    if (o.devices) { document.addEventListener('visibilitychange', () => this.hide(document.hidden), { signal }); if (document.hidden) this.hide(true); }
    const menu = this.ui.init().then(() => {
      mark?.('kapı'); loading(this);
      if (session.direct && !o.wire?.peers) void import('../net/way').then((way) => { if (!signal.aborted) way.warm(); }, () => {});
    });
    this.land = this.assemble(bout, menu, bar);
    const world = await this.land;
    const buffers = o.devices && this.audio.prepare();
    void bout.arrange(profile.kind); world.snap(); game.advance(0); mark?.('yerleşim');
    await bar.stage(SHARE.warm, (tick) => Promise.all([warmAll(game, tick, true, mark), buffers])); bar.finish();
    bout.moving = (go) => new Promise((done) => this.veil.over(() => { go(); world.snap(); ctx.events.emit('region:enter', { region: REGION[lair.kind!] }); this.settled = done; }, () => this.settled === null && !bout.loading));
    ctx.events.emit('region:enter', { region: REGION[lair.kind!] });
    if (o.devices) { this.devices = attachDevices(game.input, renderer.domElement, { mode: 'off', lost: () => { if (model.screen === 'play') this.ui.go('pause'); } }); }
    this.obey(settings); this.enter(model.screen);
    void bout.arrange(profile.kind);
    bout.beginScene(); model.loading = 1; mark?.('sahne');
    void warmHidden(ctx, () => this.gone).then(() => { void world.homes.rest(); if (!this.gone) return game.marks.prepare(renderer); });
  }

  /** Oyuncu ve robot aynı zemini, buz ve katılar bağlandıktan sonra kullanır. */
  private async assemble(bout: Bout, menu: Promise<void>, bar: Loading): Promise<World> {
    const { o, game, player, profile, session: { client } } = this, { renderer, scene, camera, mark } = o, { ctx, systems } = game;
    const painter = new Painter(ctx), home = realPlaces.anchor(REGION[profile.kind], profile.kind)!;
    const data = bar.stage(SHARE.start, async () => {
      const [world] = await Promise.all([openWorld(ctx, painter, home, o.seed ?? 1), prepareAtlas(renderer), painter.init()]);
      return world;
    });
    const ground = new Mesh(undefined, firstTerrain(ctx.quality));
    renderer.compile(ground, camera); compilePasses(renderer);
    const [world] = await Promise.all([data, menu]);
    this.world = world; compilePasses(renderer); mark?.('dünya');
    game.provide('terrain', world.terrain); game.nature = withUpdraft(() => false); game.walls = (centre, reach) => world.homes.walls(centre, reach); game.scan = (centre, reach) => world.homes.scan(centre, reach);
    const sky = scene.children.slice(), stage = new Stage(ctx, painter, world, { gray: () => game.fx.gray, seal: () => 1, patched: () => false });
    // Işıklar eklenmeden önce dünya ya da kahraman derlenmez.
    await inSlices(bout.fight.combat.rehearse()); this.marks = new Marks(ctx, bout); mark?.('büyüler');
    const first = client.code ? client.kind : profile.kind;
    const at = realPlaces.anchor(REGION[first], first)!;
    camera.position.set(at.x, world.terrain.heightAt(at.x, at.z), at.z);
    const [mine] = await bar.stage(SHARE.stage + SHARE.hero, (tick) => Promise.all([
      createHeroBody(ctx, player.motionView, profile.gear.outfit, ARMS).then((figure) => { submit(ctx, figure.object); mark?.('kahraman'); return figure; }),
      stage.assemble(sky, tick, mark), bout.mates.prepare(), inSlices(prepareGlyphs()),
    ]));
    ground.material.dispose(); ground.geometry.dispose();
    this.mine = mine; this.stage = stage;
    await systems.add(player); player.wear(mine); await systems.add(fence(bout)); await systems.add(this.audio); systems.adopt(stage);
    game.provide('audio', this.audio); game.draw = () => { painter.render(); };
    return world;
  }

  private listen(bout: Bout): void {
    const { session, session: { client }, ui, veil } = this;
    bout.hooks = {
      ...session.heard,
      match: (phase) => { this.log(phase, 'birlikte', session.practice, this.model.weapon, this.trip, session.direct); if (phase === 'count') { veil.dip(); this.board.fresh(); this.watching = -1; } if (phase === 'fight') ui.begin(); },
      react: (m) => ui.joint(m.id, m.mate, m.seat), rose: (seat) => { this.marks?.rose(seat); if (seat === client.seat) ui.rose(); },
    };
  }

  // --- kare ---

  advance(elapsed: number): void {
    const { model, session, ui, audio, veil } = this, real = Math.min(MAX_FRAME, Math.max(0, elapsed)); if (session.client.busy) { ui.update(real); this.heed(); return; }
    this.devices?.poll(real); if (this.settled && this.world.homes.settled) { this.settled(); this.settled = null; }
    // Robot, menü açıkken bekler; arkadaşlarla zaman durmaz.
    if (session.practice && session.client.playing && (model.screen === 'pause' || model.screen === 'settings')) { this.game.input.endFrame(); audio.update(real); ui.update(real); return; }
    this.live(real); this.board.sync(); ui.update(real); veil.update(real); this.heed();
  }
  /** Oyunun bir adımı; sekme arkadayken de yürür. */
  private live(real: number): void { this.session.step(real); this.frame(); this.game.advance(real); this.fly(real); this.marks.update(real); }
  override render(): void { if (!this.session.client.busy) super.render(); }
  dispose(): void { this.gone = true; this.pulse?.(); this.stop.abort(); this.session.leave(); this.devices?.dispose(); this.ui.dispose(); this.veil.dispose(); this.board.dispose(); this.marks?.dispose(); this.game.dispose(); }

  // --- ekranların istediği ---

  keep(): void {
    const { bout, kept, profile, session: { client } } = this; kept.write('kisi', profile); kept.flush(); const fresh = client.gear.outfit !== profile.gear.outfit;
    client.wear(profile.gear, false); if (bout?.meeting && (!client.busy || this.mine)) bout.wear(!fresh);
  }
  choose(kind: Kind): void { const { kept, profile, session: { client } } = this; profile.kind = kind; kept.write('kisi', profile); kept.flush(); client.choose(kind); }
  clear(text: number): void { this.showcase.text = text; }
  protected get trip(): number { const { client, practice, hosting } = this.session; return practice || hosting || !client.inRoom ? 0 : client.trip; }
  protected get room(): Room | null { const { client, practice } = this.session, { playing, talk, ready, company } = client; return practice || !client.inRoom ? null : { playing, mates: company, waiting: company > 0 && !ready && !playing && client.crew.every((m, s) => !m || s === client.seat || m.ready), talk }; }
  protected quit(): void { this.session.leave(); }
  protected calm(k: number): void { this.showcase.calm = k; }
  protected enter(to: Screen): void { this.audio.setTitle(to === COOP.entry); this.devices?.setMode(to === 'play' ? 'play' : 'off'); }

  /** Kadraj ve yüz, dövüşün evresine uyar. */
  private frame(): void {
    const { bout, model, showcase, mine, session: { client } } = this, { phase, stand } = client, over = phase === 'won' || phase === 'lost', out = phase === 'fight' && stand === 'out';
    if (client.busy) return;
    this.watching = out ? this.friend() : -1; showcase.who = this.watching;
    showcase.show(bout!.meeting ? 'meet' : over && model.screen === COOP.end ? 'end' : this.watching !== -1 ? 'watch' : 'fight');
    mine.mood(bout!.meeting || phase === 'won' ? 'smile' : over ? 'calm' : 'determined', false);
  }
  /** İzlenen arkadaş düşene ya da saldırı tuşuna basılana dek aynı kalır. */
  private friend(): Seat | -1 {
    const { session: { client }, watching, game } = this, up = (s: Seat): boolean => s !== client.seat && client.stands[s]?.s === 'up', from = Math.max(0, watching);
    if (watching !== -1 && up(watching) && !game.input.pressed('attack')) return watching;
    for (let i = 1; i <= SEATS.length; i++) { const s = ((from + i) % SEATS.length) as Seat; if (up(s)) return s; } return -1;
  }
  /** Kare döngüsü arkada durur; koruyucu bu oyunda yaşıyor olabilir, yürümese de hat susmasın: oyun nabızla yürür. */
  private hide(hidden: boolean): void {
    this.pulse?.(); this.pulse = null; if (!hidden) { this.back(); return; }
    this.pulse = afar((dt) => { const { session } = this; let left = Math.min(CATCH_UP, dt); this.heed(); if (session.practice || !session.client.code) return;
      if (session.client.busy) { session.step(left); session.client.update(session.now(), left); return; }
      for (; left > 0; left -= MAX_FRAME) this.live(Math.min(MAX_FRAME, left)); this.board.sync(); this.ui.update(MAX_FRAME);
    });
  }
}
