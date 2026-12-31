/** Takım oyununun uygulaması: hikâyenin hiçbir yerini kurmaz, yalnız arenayı yükler. `main.ts` bunu `?takim` ile, öteki uygulamalarla aynı yüzden sürer. */
import { afar } from '../app/afar';
import { Booth, type BoothOptions } from '../app/booth';
import type { Room } from '../net/nudge';
import { touchActs } from '../app/touch';
import { Veil } from '../app/veil';
import { frame, inSlices } from '../app/warmup';
import { attachDevices } from '../core/devices';
import { MAX_FRAME } from '../core/loop';
import { createRng } from '../core/rng';
import type { ArenaStage } from '../duel/arena/stage';
import { cleanCode, cleanName } from '../duel/protocol';
import { SocketLink } from '../net/socket';
import type { HeroFigure } from '../player/hero/body';
import type { Screen } from '../ui';
import { prepareGlyphs } from '../ui/glyphs';
import { SEAL } from './balance';
import { Board } from './board';
import type { Bout } from './bout';
import { openSeen } from './open';
import { readGear, readPlan, type Plan } from './protocol';
import type { SealView } from './seal';
import { TeamSession, type TeamWire } from './session';
import { Showcase } from './showcase';
import { TeamUi } from './ui';
import { TEAM, type Front, type Profile } from './ui/front';

/** Labın değiştirdikleri: sahte hat, betikli saat, kayıt. */
export interface TeamOptions extends BoothOptions { wire?: Partial<TeamWire> }

const PARAM = 'takim', ADDRESS = `${import.meta.env.BASE_URL}duello.json`;
/** Sekme arkadayken hattın nabzı ve arena inemediyse yeniden denemeden önce, ms; perdenin hızı. */
const HIDDEN_BEAT = 250, RETRY = 2000, VEIL_SPEED = 2.5;

/** Takım sunucusunun adresi, düellonunkiyle aynı dosyada ayrı alandadır. Yoksa yalnız robotlarla oynanır. */
export async function readTeams(): Promise<string> {
  try { const said = (await (await fetch(ADDRESS)).json()) as { takim?: unknown }; return typeof said.takim === 'string' ? said.takim.trim() : ''; }
  catch (e) { console.warn('takım sunucusunun adresi okunamadı', e); return ''; }
}

export class TeamApp extends Booth implements Front {
  stage!: ArenaStage;
  ui!: TeamUi;
  bout: Bout | null = null;
  readonly session: TeamSession;
  readonly profile: Profile;
  readonly invited = cleanCode(new URLSearchParams(location.search).get(PARAM) ?? '');
  private readonly board: Board;
  private readonly veil: Veil;
  private showcase!: Showcase;
  private mine!: HeroFigure;
  private seal!: SealView;
  private hidden: (() => void) | null = null;
  /** Arena kuruluyor ya da değişiyor. */ private raising = true;

  private constructor(protected override readonly o: TeamOptions, server: string) {
    super(o, PARAM, touchActs(() => this.game.input)); this.veil = new Veil(o.host, Infinity); const { kept, model } = this, was = kept.read<Partial<Profile>>('kisi');
    this.profile = { name: cleanName(was?.name ?? ''), gear: readGear(was?.gear), plan: readPlan(was?.plan) }; this.board = new Board(model);
    this.session = new TeamSession({ server, dial: (url) => new SocketLink(url), clock: () => performance.now() / 1000, rng: createRng(o.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!), ...o.wire });
    const { client } = this.session; client.gear = this.profile.gear; client.plan = { ...this.profile.plan };
  }
  /** Giriş ekranı oyun kurulurken açılır; `loading` o an çağrılır. */
  static async open(o: TeamOptions, loading: (app: TeamApp) => void = () => {}): Promise<TeamApp> { const app = new TeamApp(o, o.wire?.server ?? await readTeams()); await app.build(loading); return app; }

  private async build(loading: (app: TeamApp) => void): Promise<void> {
    const { o, model, session, session: { client } } = this, { settings } = model, { signal } = this.stop; client.building(true);
    const seen = await openSeen({
      renderer: o.renderer, scene: o.scene, camera: o.camera, loading: (k) => { model.loading = Math.min(0.999, k); },
      begun: async ({ game, bout, player }) => {
        this.game = game; this.bout = bout; this.player = player; this.showcase = new Showcase(bout); player.direct = this.showcase.direct;
        await game.systems.add(this.audio); game.provide('audio', this.audio); this.ui = new TeamUi(o.host, model, game.ctx, this); this.listen(bout);
        document.addEventListener('visibilitychange', () => this.hide(document.hidden), { signal }); if (document.hidden) this.hide(true);
        await this.ui.init(); loading(this); await frame(); await inSlices(prepareGlyphs());
      },
    }, { client, clock: session.now, seed: o.seed, lang: settings.lang, quality: settings.quality });
    this.stage = seen.stage; this.mine = seen.mine; this.seal = seen.seal;
    if (o.devices) this.devices = attachDevices(this.game.input, o.renderer.domElement, { mode: 'off', lost: () => { if (model.screen === 'play') this.ui.go('pause'); } });
    this.obey(settings); this.enter(model.screen); await this.raise(); model.loading = 1;
  }
  private listen(bout: Bout): void {
    const { ui, session: { heard, client } } = this;
    bout.hooks = { ...heard, struck: (m) => this.board.hit(m, bout), down: (seat, by) => ui.fell(seat, by), dodged: (seat) => { if (seat === client.seat) ui.slip(); }, match: (view, was) => { if (view.phase === 'fight' && was.phase === 'count') ui.begin(); } };
  }

  // --- kare ---

  advance(elapsed: number): void {
    const { game, model, session, ui, bout } = this, real = Math.min(MAX_FRAME, Math.max(0, elapsed)); this.devices?.poll(real);
    // Robotlar menü açıkken bekler; gerçek oyunculara karşı zaman durmaz.
    if (session.practice && !bout!.meeting && (model.screen === 'pause' || model.screen === 'settings')) { game.input.endFrame(); this.audio.update(real); this.follow(real); ui.update(real); return; }
    session.step(real); this.frame(); game.advance(real); this.follow(real); this.paint(real); this.fly(real); this.board.sync(bout!); ui.update(real); this.heed();
  }
  dispose(): void { this.hidden?.(); this.stop.abort(); this.session.leave(); this.devices?.dispose(); this.ui.dispose(); this.veil.dispose(); this.game.dispose(); }

  // --- ekranların istediği ---

  get moving(): boolean { return this.raising || this.bout!.short; }
  keep(): void {
    const { bout, kept, profile, session: { client } } = this; kept.write('kisi', profile); kept.flush(); const fresh = client.gear.outfit !== profile.gear.outfit; client.wear(profile.gear, false); if (bout?.meeting) bout.wear(!fresh);
  }
  arrange(plan: Plan): void { const { kept, profile, session: { client } } = this; profile.plan = readPlan(plan); kept.write('kisi', profile); kept.flush(); client.propose({ ...profile.plan }); }
  clear(text: number): void { this.showcase.text = text; }
  protected get trip(): number { const { client, practice } = this.session; return practice || !client.inRoom ? 0 : client.trip; }
  protected get room(): Room | null { const { client, practice } = this.session, { playing, talk, ready } = client, mates = client.crew.filter((m, s) => m && !m.bot && s !== client.seat); return practice || !client.inRoom ? null : { playing, mates: mates.length, waiting: mates.length > 0 && !ready && !playing && mates.every((m) => m!.ready), talk }; }
  protected quit(): void { this.session.leave(); }
  protected calm(k: number): void { this.showcase.calm = k; }
  protected enter(to: Screen): void { this.audio.setTitle(to === TEAM.entry); this.devices?.setMode(to === 'play' ? 'play' : 'off'); }

  /** Sahne odanın arenasına, kadro kişi sayısına uyar. Kurulana dek hazır denmez. */
  private follow(dt: number): void {
    const { stage, bout, session: { client }, veil } = this; if (bout!.short) bout!.cloak();
    if (!this.raising && stage.plan?.field.id !== bout!.plan.field.id) { this.raising = true; stage.rest(); stage.prepare(bout!.plan); veil.over(() => void this.raise(), () => !this.raising); }
    client.building(this.moving); veil.update(dt * VEIL_SPEED);
  }
  /** Kurulurken oda yine değişebilir. */
  private async raise(): Promise<void> {
    const { stage, stop: { signal } } = this, bout = this.bout!;
    while (!signal.aborted && stage.plan?.field.id !== bout.plan.field.id) await stage.show(bout.plan).catch((e: unknown) => { console.warn('arena kurulamadı, yeniden deneniyor', e); return new Promise((next) => { setTimeout(next, RETRY); }); });
    this.raising = false;
  }
  private paint(dt: number): void { const { bout, seal, session: { client: { plan, view } } } = this; seal.update(dt, plan.kind === 'muhur' && !this.raising, bout!.plan.surface, view.hold, Math.max(view.score[0], view.score[1]) / SEAL.points); }
  /** Kadraj ve yüz, maçın evresine uyar. */
  private frame(): void {
    const { model, showcase, mine, bout, session: { client: { view, side } } } = this, over = view.phase === 'done' && !bout!.meeting; showcase.show(bout!.meeting ? 'meet' : over && model.screen === TEAM.end ? 'end' : 'fight');
    mine.mood(bout!.meeting || (over && view.winner === side) ? 'smile' : over ? 'calm' : 'determined', false);
  }
  /** Kare döngüsü arkada durur; sunucudaki oda yavaş bir nabızla açık kalır. */
  private hide(hidden: boolean): void {
    this.hidden?.(); this.hidden = null; if (!hidden) { this.back(); return; } const { session } = this;
    this.hidden = afar((dt) => { if (!session.practice && session.client.code) { session.step(0); session.client.update(session.now(), Math.min(1, dt)); } this.heed(); }, HIDDEN_BEAT);
  }
}
