/** Düellonun kendi oyunu: hikâyenin hiçbir yerini kurmaz, yalnız arenayı yükler. `main.ts` bunu `?duello` ile, hikâyenin uygulamasıyla aynı yüzden sürer. */
import type { AppOptions } from '../app';
import { inSlices } from '../app/warmup';
import { GameAudio } from '../audio';
import { bindings } from '../core/bindings';
import { attachDevices, type Devices } from '../core/devices';
import { keyNames } from '../core/keyNames';
import type { Game } from '../core/game';
import { MAX_FRAME } from '../core/loop';
import { createRng } from '../core/rng';
import { browserStorage, createSave, type Save } from '../core/save';
import { SocketLink } from '../net/socket';
import type { Player } from '../player';
import type { HeroFigure } from '../player/hero/body';
import { createModel, NO_BAG, type Screen, type Settings, type UiModel } from '../ui';
import { prepareGlyphs } from '../ui/glyphs';
import type { ArenaStage } from './arena';
import type { Bout } from './bout';
import { Board } from './board';
import { openBlind, openSeen } from './open';
import { cleanCode, cleanName, readGear } from './protocol';
import { Session, type Wiring } from './session';
import { Showcase } from './showcase';
import { readTerms, type Terms } from './terms';
import { DuelUi } from './ui';
import { DUEL, type Front, type Profile } from './ui/front';

/** Labın değiştirdikleri: sahte hat, betikli saat, kayıt. */
export interface DuelOptions extends AppOptions { wiring?: Partial<Wiring>; kept?: Save }

/** Fare ayarı 0..1; ortası 1 kat. Hikâyeyle aynı. */
const mouseSpeed = (k: number): number => 0.3 + 1.4 * k;
const CALM_SHAKE = 0.25;
/** Sekme arkadayken hattın nabzı, ms. Rakip beklerken oda düşmesin diye. */
const HIDDEN_BEAT = 250;
const PARAM = 'duello', ADDRESS = `${import.meta.env.BASE_URL}duello.json`;

/** Sunucunun adresi ayar dosyasından gelir; boşsa arkadaşlar doğrudan bağlanır. */
const readServer = async (): Promise<string> => {
  try { const said = (await (await fetch(ADDRESS)).json()) as { sunucu?: unknown }; return typeof said.sunucu === 'string' ? said.sunucu.trim() : ''; } catch { return ''; }
};

export class DuelApp implements Front {
  game!: Game; player!: Player; stage!: ArenaStage;
  ui!: DuelUi;
  bout: Bout | null = null;
  readonly model: UiModel;
  readonly session: Session;
  readonly profile: Profile;
  readonly invited = cleanCode(new URLSearchParams(location.search).get(PARAM) ?? '');
  private readonly kept: Save;
  private readonly audio = new GameAudio();
  private readonly board: Board;
  private readonly stop = new AbortController();
  private devices: Devices | null = null;
  private showcase!: Showcase;
  private mine!: HeroFigure;
  private lastYaw = 0;
  private hidden = 0;

  private constructor(private readonly o: DuelOptions, server: string) {
    const kept = this.kept = o.kept ?? createSave(browserStorage(), PARAM), was = kept.read<Partial<Profile>>('kisi');
    this.profile = { name: cleanName(was?.name ?? ''), gear: readGear(was?.gear), terms: readTerms(was?.terms) };
    // Hikâyeyle aynı ayarlar, aynı kayıtta. Yalnız o dilim yazılır; açık başka sekmedeki yolculuğa dokunulmaz.
    const ours = o.save.read<Settings>('ayarlar') ?? kept.read<Settings>('ayarlar');
    const model = this.model = createModel({ start() {}, toTitle: () => this.home(), screen: (s) => this.enter(s), settings: (s) => { this.obey(s); o.save.put('ayarlar', { ...s, minimap: ours?.minimap }); }, talkDone() {}, photo() {}, capture: () => Promise.reject(new Error('düelloda fotoğraf yok')), move() {}, look() {}, press() {}, bag: NO_BAG });
    Object.assign(model.settings, { quality: o.quality ?? model.settings.quality, lang: o.lang ?? model.settings.lang }, ours, { minimap: false }, o.quality && { quality: o.quality });
    bindings.load(model.settings.keys); keyNames.load(model.settings.keyNames);
    model.probe = { scale: () => this.stage?.painter.pace.scale ?? 1, delay: () => { const { client, practice } = this.session; return practice || !client.inRoom || !client.trip ? null : client.trip * 1000; } };
    if (o.touch !== undefined) model.touch = o.touch;
    this.session = new Session({
      server, peers: () => import('../net/peer'), dial: url => new SocketLink(url),
      rival: (client, clock) => openBlind({ client, clock }), clock: () => performance.now() / 1000,
      rng: createRng(o.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!), ...o.wiring,
    });
    this.session.client.gear = this.profile.gear; this.board = new Board(model, this.session.client);
  }

  /** Giriş ekranı oyun kurulurken açılır; `loading` o an çağrılır. */
  static async open(o: DuelOptions, loading: (app: DuelApp) => void = () => {}): Promise<DuelApp> { const app = new DuelApp(o, o.wiring?.server ?? await readServer()); await app.build(loading); return app; }

  private async build(loading: (app: DuelApp) => void): Promise<void> {
    const { o, model, session } = this, { settings } = model, { signal } = this.stop;
    const seen = await openSeen({
      renderer: o.renderer, scene: o.scene, camera: o.camera, loading: (k) => { model.loading = Math.min(0.999, k); },
      begun: async ({ game }) => { this.game = game; this.ui = new DuelUi(o.host, model, game.ctx, this); await this.ui.init(); loading(this); await inSlices(prepareGlyphs()); await game.systems.add(this.audio); game.provide('audio', this.audio); },
      framed: ({ bout, player }) => { this.showcase = new Showcase(bout); player.direct = this.showcase.direct; bout.wear(this.profile.gear); },
    }, { client: session.client, clock: session.now, seed: o.seed, lang: settings.lang, quality: settings.quality });
    this.player = seen.player; this.stage = seen.stage; this.mine = seen.mine; const bout = this.bout = seen.bout, { client } = session;
    bout.hooks = {
      ...session.heard, dodged: (m) => this.ui.slip(m.seat), match: (view, was) => { if (view.phase === 'fight' && was.phase === 'count') this.ui.begin(); },
      struck: (m) => { if (m.seat !== client.seat) this.board.hit(m, bout.foe); },
    };
    if (o.devices) this.devices = attachDevices(this.game.input, o.renderer.domElement, { mode: 'off', lost: () => { if (model.screen === 'play') this.ui.go('pause'); } });
    document.addEventListener('visibilitychange', () => this.hide(document.hidden), { signal });
    this.obey(settings); this.enter(model.screen); model.loading = 1;
  }

  // --- kare ---

  advance(elapsed: number): void {
    const { game, model, session, ui } = this, real = Math.min(MAX_FRAME, Math.max(0, elapsed)); this.devices?.poll(real);
    // Robot, menü açıkken bekler; gerçek rakibe karşı zaman durmaz.
    if (session.practice && !this.bout!.meeting && (model.screen === 'pause' || model.screen === 'settings')) { game.input.endFrame(); this.audio.update(real); ui.update(real); return; }
    session.step(real); this.frame(); game.advance(real); this.fly(real); this.board.sync(this.bout!); ui.update(real);
  }
  render(): void { this.game.render(); }
  store(): void { this.kept.flush(); }
  get running(): boolean { return this.game.input.down('forward'); }
  dispose(): void { clearInterval(this.hidden); this.stop.abort(); this.session.leave(); this.devices?.dispose(); this.ui.dispose(); this.game.dispose(); }

  // --- ekranların istediği ---

  link(code: string): string { return `${location.origin}${location.pathname}?${PARAM}=${code}`; }
  keep(): void {
    const { bout, kept, profile, session: { client } } = this; kept.write('kisi', profile); kept.flush();
    const fresh = client.gear.outfit !== profile.gear.outfit; client.wear(profile.gear, false); if (bout?.meeting) bout.wear(profile.gear, !fresh);
  }
  rule(terms: Terms): void { const { kept, profile, session } = this; profile.terms = terms; kept.write('kisi', profile); kept.flush(); session.propose(terms); }
  clear(text: number): void { this.showcase.text = text; }
  home(): void { this.session.leave(); this.store(); location.search = ''; }

  private enter(to: Screen): void { this.audio.setTitle(to === DUEL.entry); this.devices?.setMode(to === 'play' ? 'play' : 'off'); }
  /** Kadraj ve yüz, maçın evresine uyar. */
  private frame(): void {
    const { model, showcase, mine, session: { client: { view, seat } } } = this, meeting = this.bout!.meeting, over = view.phase === 'done' && !meeting;
    showcase.show(meeting ? 'meet' : view.phase === 'rest' ? 'rest' : over && model.screen === DUEL.end ? 'end' : 'fight');
    mine.mood(meeting || (over && view.winner === seat) ? 'smile' : over ? 'calm' : 'determined', false);
  }
  private fly(real: number): void {
    const { motion } = this.player, turn = real > 0 ? (motion.yaw - this.lastYaw) / real : 0; this.lastYaw = motion.yaw;
    if (motion.mode === 'ride') this.audio.setFlight(motion.speed, Math.abs(turn) < 10 ? turn : 0);
  }
  private obey(s: Settings): void {
    const { audio, game, o, player, showcase, stage } = this; if (!stage) return;
    player.rig.calm = showcase.calm = s.reducedMotion ? 1 : 0; player.rig.sense = mouseSpeed(s.mouse); game.fx.intensity = !s.shake ? 0 : s.reducedMotion ? CALM_SHAKE : 1;
    audio.setVolume('music', s.music); audio.setVolume('ambience', s.ambience); audio.setVolume('fx', s.effects);
    if (s.lang !== game.ctx.lang) game.provide('lang', s.lang); if (s.quality !== game.ctx.quality) { game.provide('quality', s.quality); stage.setQuality(s.quality); o.onQuality?.(s.quality); }
  }
  /** Kare döngüsü arkada durur; çevrimiçi oda yavaş bir nabızla açık kalır. */
  private hide(hidden: boolean): void {
    clearInterval(this.hidden); if (!hidden) return; const { session } = this;
    this.hidden = window.setInterval(() => { if (session.practice || !session.client.code) return; session.step(0); session.client.update(session.now(), HIDDEN_BEAT / 1000); }, HIDDEN_BEAT);
  }
}
