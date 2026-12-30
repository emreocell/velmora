/** Birlikte'nin kendi uygulaması: hikâyenin dünyasını kurar, hikâyenin kendisini kurmaz. `main.ts` bunu `?birlikte` ile, öteki uygulamalarla aynı yüzden sürer. */
import type { Group } from 'three';
import { Booth, readServer, type BoothOptions } from '../app/booth';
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
import { WEAPONS } from '../combat/balance';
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
export interface CoopOptions extends BoothOptions { wire?: Partial<CoopWire> }

const PARAM = 'birlikte', GOLDEN_HOUR = 17.5;
/** Yükleme payları; toplamı 1. */
const SHARE = { start: 0.26, stage: 0.34, hero: 0.1, warm: 0.3 };
/** Sekme uyuduysa oyun en çok bu kadar yakalanır, sn. */
const CATCH_UP = 1;

export class CoopApp extends Booth implements Front {
  stage!: Stage;
  ui!: CoopUi;
  bout: Bout | null = null;
  readonly session: CoopSession;
  readonly profile: Profile;
  readonly invited = cleanCode(new URLSearchParams(location.search).get(PARAM) ?? '');
  watching: Seat | -1 = -1;
  private world!: World;
  private board!: Board;
  private marks!: Marks;
  private showcase!: Showcase;
  private mine!: HeroFigure;
  private readonly veil: Veil;
  /** Yeni yerin yapıları yerleşince çağrılır. */ private settled: (() => void) | null = null;
  private pulse: Worker | null = null;
  private slept = 0;
  private gone = false;

  private constructor(o: CoopOptions, server: string) {
    super(o, PARAM, touchActs(() => this.game.input)); const { kept } = this, was = kept.read<Partial<Profile>>('kisi');
    this.profile = { name: cleanName(was?.name ?? ''), gear: readGear(was?.gear), kind: KINDS.find((k) => k === was?.kind) ?? KINDS[0] }; this.veil = new Veil(o.host);
    this.session = new CoopSession({
      server, peers: () => import('../net/way'), dial: (url) => new SocketLink(url), clock: () => performance.now() / 1000, rng: createRng(o.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!),
      warden: () => this.bout!.keeper, companion: (client, clock) => { const { ctx } = this.game; return openBlind({ client, clock, terrain: ctx.terrain, places: this.world.places, loadModel: ctx.loadModel }); }, ...o.wire,
    });
    this.session.client.gear = this.profile.gear;
  }

  /** Giriş ekranı dünya kurulurken açılır; `loading` o an çağrılır. */
  static async open(o: CoopOptions, loading: (app: CoopApp) => void = () => {}): Promise<CoopApp> { const app = new CoopApp(o, o.wire?.server ?? await readServer()); await app.build(loading); return app; }

  private async build(loading: (app: CoopApp) => void): Promise<void> {
    const { o, model, session, profile } = this, { settings } = model, { renderer, scene, camera } = o, bar = new Loading((k) => { model.loading = Math.min(0.999, k); }), { signal } = this.stop;
    const game = this.game = new Game({ renderer, scene, camera, seed: o.seed, save: forgetful(), lang: settings.lang, quality: settings.quality }), { ctx, systems } = game; game.air.hour = GOLDEN_HOUR; renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.ui = new CoopUi(o.host, model, ctx, this); await this.ui.init(); loading(this);
    const painter = new Painter(ctx), player = this.player = new Player(game), home = realPlaces.anchor(REGION[profile.kind], profile.kind)!; compilePasses(renderer);
    const [world] = await bar.stage(SHARE.start, () => Promise.all([openWorld(ctx, painter, home), prepareAtlas(renderer), painter.init(), inSlices(prepareGlyphs())])); this.world = world; compilePasses(renderer);
    game.provide('terrain', world.terrain); game.nature = withUpdraft(() => false); game.walls = (centre, reach) => world.homes.walls(centre, reach); game.scan = (centre, reach) => world.homes.scan(centre, reach);
    const sky = scene.children.slice(), warm = (root: Group): Promise<void> => warmPart(ctx, root); this.stage = new Stage(ctx, painter, world, { gray: () => game.fx.gray, seal: () => 1, patched: () => false });
    const lair = new Lair(ctx, world.places, { ...MODELS, 'stone-sentinel': (at) => new PaintedSentinel(at) }, warm), tailor: Tailor = async ({ view }) => { const body = await createHeroBody(ctx, view); await Promise.all(WEAPONS.map((w) => body.rank(w, RANK))); await warmPart(ctx, body.object); return body; };
    const bout = new Bout(game, player, session.client, lair, session.now, () => session.hosting, tailor);
    // Büyülerin ışıkları dünya derlenmeden önce sahnededir; ışık sayısı bir daha değişmez.
    await systems.add(bout); await inSlices(bout.fight.combat.rehearse()); this.marks = new Marks(ctx, bout);
    const buffers = o.devices && this.audio.prepare(); await bar.stage(SHARE.stage, (tick) => this.stage.assemble(sky, tick));
    const mine = this.mine = await bar.stage(SHARE.hero, async () => { const figure = await createHeroBody(ctx, player.motionView, profile.gear.outfit); await Promise.all(WEAPONS.map((w) => figure.rank(w, RANK))); submit(ctx, figure.object); return figure; });
    await systems.add(player); player.wear(mine); await systems.add(fence(bout)); await systems.add(this.audio); systems.adopt(this.stage); game.provide('audio', this.audio); game.draw = () => { painter.render(); };
    this.board = new Board(model, ctx, bout); this.showcase = new Showcase(bout); player.direct = this.showcase.direct; this.listen(bout);
    void bout.travel(profile.kind); world.snap(); game.advance(0); await bar.stage(SHARE.warm, (tick) => Promise.all([warmAll(game, tick, true), buffers])); bar.finish();
    this.bout = bout; bout.moving = (go) => new Promise((done) => this.veil.over(() => { go(); world.snap(); ctx.events.emit('region:enter', { region: REGION[bout.lair.kind!] }); this.settled = done; }, () => this.settled === null && !bout.loading));
    ctx.events.emit('region:enter', { region: REGION[profile.kind] });
    if (o.devices) { this.devices = attachDevices(game.input, renderer.domElement, { mode: 'off', lost: () => { if (model.screen === 'play') this.ui.go('pause'); } }); document.addEventListener('visibilitychange', () => this.hide(document.hidden), { signal }); }
    if (session.direct) (await import('../net/way')).warm();
    this.obey(settings); this.enter(model.screen); model.loading = 1;
    void warmHidden(ctx, () => this.gone).then(() => { void world.homes.rest(); if (!this.gone) return game.marks.prepare(renderer); });
  }
  private listen(bout: Bout): void {
    const { session, session: { client }, ui, veil, marks } = this;
    bout.hooks = {
      ...session.heard,
      match: (phase) => { if (phase === 'count') { veil.dip(); this.board.fresh(); this.watching = -1; } if (phase === 'fight') ui.begin(); },
      react: (m) => ui.joint(m.id, m.mate, m.seat), rose: (seat) => { marks.rose(seat); if (seat === client.seat) ui.rose(); },
    };
  }

  // --- kare ---

  advance(elapsed: number): void {
    const { model, session, ui, audio, veil } = this, real = Math.min(MAX_FRAME, Math.max(0, elapsed)); this.devices?.poll(real); if (this.settled && this.world.homes.settled) { this.settled(); this.settled = null; }
    // Robot, menü açıkken bekler; arkadaşlarla zaman durmaz.
    if (session.practice && session.client.playing && (model.screen === 'pause' || model.screen === 'settings')) { this.game.input.endFrame(); audio.update(real); ui.update(real); return; }
    this.live(real); this.board.sync(); ui.update(real); veil.update(real);
  }
  /** Oyunun bir adımı; sekme arkadayken de yürür. */
  private live(real: number): void { this.session.step(real); this.frame(); this.game.advance(real); this.fly(real); this.marks.update(real); }
  dispose(): void { this.gone = true; this.pulse?.terminate(); this.stop.abort(); this.session.leave(); this.devices?.dispose(); this.ui.dispose(); this.veil.dispose(); this.board.dispose(); this.marks.dispose(); this.game.dispose(); }

  // --- ekranların istediği ---

  keep(): void {
    const { bout, kept, profile, session: { client } } = this; kept.write('kisi', profile); kept.flush(); const fresh = client.gear.outfit !== profile.gear.outfit;
    client.wear(profile.gear, false); if (bout?.meeting) bout.wear(!fresh);
  }
  choose(kind: Kind): void { const { kept, profile, session: { client } } = this; profile.kind = kind; kept.write('kisi', profile); kept.flush(); client.choose(kind); }
  clear(text: number): void { this.showcase.text = text; }
  protected get trip(): number { const { client, practice } = this.session; return practice || client.owner || !client.inRoom ? 0 : client.trip; }
  protected quit(): void { this.session.leave(); }
  protected calm(k: number): void { this.showcase.calm = k; }
  protected enter(to: Screen): void { this.audio.setTitle(to === COOP.entry); this.devices?.setMode(to === 'play' ? 'play' : 'off'); }

  /** Kadraj ve yüz, dövüşün evresine uyar. */
  private frame(): void {
    const { bout, model, showcase, mine, session: { client } } = this, { phase, stand } = client, over = phase === 'won' || phase === 'lost', out = phase === 'fight' && stand === 'out';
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
  /** Kare döngüsü arkada durur; koruyucu ev sahibinin oyununda yaşadığı için oyun nabızla yürür. */
  private hide(hidden: boolean): void {
    this.pulse?.terminate(); this.pulse = null; if (!hidden) return; this.slept = performance.now();
    this.pulse = new Worker(new URL('./pulse.ts', import.meta.url), { type: 'module' });
    this.pulse.onmessage = () => { const now = performance.now(), { session } = this; let left = Math.min(CATCH_UP, (now - this.slept) / 1000); this.slept = now; if (session.practice || !session.client.code) return; for (; left > 0; left -= MAX_FRAME) this.live(Math.min(MAX_FRAME, left)); this.board.sync(); this.ui.update(MAX_FRAME); };
  }
}
