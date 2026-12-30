/** Düellonun kendi oyunu: hikâyenin hiçbir yerini kurmaz, yalnız arenayı yükler. `main.ts` bunu `?duello` ile, hikâyenin uygulamasıyla aynı yüzden sürer. */
import { Booth, readServer, type BoothOptions } from '../app/booth';
import { inSlices } from '../app/warmup';
import { attachDevices } from '../core/devices';
import { MAX_FRAME } from '../core/loop';
import { createRng } from '../core/rng';
import { SocketLink } from '../net/socket';
import type { HeroFigure } from '../player/hero/body';
import type { Screen } from '../ui';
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
export interface DuelOptions extends BoothOptions { wiring?: Partial<Wiring> }

/** Sekme arkadayken hattın nabzı, ms. Rakip beklerken oda düşmesin diye. */
const HIDDEN_BEAT = 250;
const PARAM = 'duello';

export class DuelApp extends Booth implements Front {
  stage!: ArenaStage;
  ui!: DuelUi;
  bout: Bout | null = null;
  readonly session: Session;
  readonly profile: Profile;
  readonly invited = cleanCode(new URLSearchParams(location.search).get(PARAM) ?? '');
  private readonly board: Board;
  private showcase!: Showcase;
  private mine!: HeroFigure;
  private hidden = 0;

  private constructor(o: DuelOptions, server: string) {
    super(o, PARAM); const { kept, model } = this, was = kept.read<Partial<Profile>>('kisi');
    this.profile = { name: cleanName(was?.name ?? ''), gear: readGear(was?.gear), terms: readTerms(was?.terms) };
    this.session = new Session({
      server, peers: () => import('../net/way'), dial: url => new SocketLink(url),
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
    if (session.direct) (await import('../net/way')).warm();
    this.obey(settings); this.enter(model.screen); model.loading = 1;
  }

  // --- kare ---

  advance(elapsed: number): void {
    const { game, model, session, ui } = this, real = Math.min(MAX_FRAME, Math.max(0, elapsed)); this.devices?.poll(real);
    // Robot, menü açıkken bekler; gerçek rakibe karşı zaman durmaz.
    if (session.practice && !this.bout!.meeting && (model.screen === 'pause' || model.screen === 'settings')) { game.input.endFrame(); this.audio.update(real); ui.update(real); return; }
    session.step(real); this.frame(); game.advance(real); this.fly(real); this.board.sync(this.bout!); ui.update(real);
  }
  dispose(): void { clearInterval(this.hidden); this.stop.abort(); this.session.leave(); this.devices?.dispose(); this.ui.dispose(); this.game.dispose(); }

  // --- ekranların istediği ---

  keep(): void {
    const { bout, kept, profile, session: { client } } = this; kept.write('kisi', profile); kept.flush();
    const fresh = client.gear.outfit !== profile.gear.outfit; client.wear(profile.gear, false); if (bout?.meeting) bout.wear(profile.gear, !fresh);
  }
  rule(terms: Terms): void { const { kept, profile, session } = this; profile.terms = terms; kept.write('kisi', profile); kept.flush(); session.propose(terms); }
  clear(text: number): void { this.showcase.text = text; }
  protected get trip(): number { const { client, practice } = this.session; return practice || !client.inRoom ? 0 : client.trip; }
  protected quit(): void { this.session.leave(); }
  protected calm(k: number): void { this.showcase.calm = k; }
  protected enter(to: Screen): void { this.audio.setTitle(to === DUEL.entry); this.devices?.setMode(to === 'play' ? 'play' : 'off'); }
  /** Kadraj ve yüz, maçın evresine uyar. */
  private frame(): void {
    const { model, showcase, mine, session: { client: { view, seat } } } = this, meeting = this.bout!.meeting, over = view.phase === 'done' && !meeting;
    showcase.show(meeting ? 'meet' : view.phase === 'rest' ? 'rest' : over && model.screen === DUEL.end ? 'end' : 'fight');
    mine.mood(meeting || (over && view.winner === seat) ? 'smile' : over ? 'calm' : 'determined', false);
  }
  /** Kare döngüsü arkada durur; çevrimiçi oda yavaş bir nabızla açık kalır. */
  private hide(hidden: boolean): void {
    clearInterval(this.hidden); if (!hidden) return; const { session } = this;
    this.hidden = window.setInterval(() => { if (session.practice || !session.client.code) return; session.step(0); session.client.update(session.now(), HIDDEN_BEAT / 1000); }, HIDDEN_BEAT);
  }
}
