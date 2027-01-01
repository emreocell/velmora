/** Düellonun kendi oyunu: hikâyenin hiçbir yerini kurmaz, yalnız arenayı yükler. `main.ts` bunu `?duello` ile, hikâyenin uygulamasıyla aynı yüzden sürer. */
import { afar } from '../app/afar';
import { Booth, readServer, type BoothOptions } from '../app/booth';
import type { Room } from '../net/nudge';
import { Veil } from '../app/veil';
import { frame, inSlices } from '../app/warmup';
import { attachDevices } from '../core/devices';
import { MAX_FRAME } from '../core/loop';
import { createRng } from '../core/rng';
import { SocketLink } from '../net/socket';
import type { HeroFigure } from '../player/hero/body';
import { SalonClient, type Socket } from '../salon/client';
import type { Screen } from '../ui';
import { prepareGlyphs } from '../ui/glyphs';
import type { ArenaStage } from './arena/stage';
import type { Bout } from './bout';
import { Board } from './board';
import { Meetup } from './meet';
import type { Seat } from './meet/tour';
import { openBlind, openSeen } from './open';
import { cleanCode, cleanName, isCode, readGear } from './protocol';
import { Session, type Wiring } from './session';
import { Showcase } from './showcase';
import { readTerms, type Terms } from './terms';
import { DuelUi } from './ui';
import { DUEL, type Front, type Profile } from './ui/front';
import { WORDS } from './ui/text';

/** Labın değiştirdikleri: sahte hat, betikli saat, kayıt. */
export interface DuelOptions extends BoothOptions { wiring?: Partial<Wiring>; /** Salonun hattı; verilmezse sitenin kendi salonu. */ hall?: (url: string) => Socket }

/** Sekme arkadayken hattın nabzı, ms. Rakip beklerken oda düşmesin diye. */
const HIDDEN_BEAT = 250;
const PARAM = 'duello', CUP = 'turnuva', TAB = 'salon';
/** Arena inemediyse yeniden denemeden önce, ms. */
const RETRY = 2000;
/** Kısa oda geçişinde perde daha hızlı açılıp kapanır. */
const VEIL_SPEED = 2.5;

export class DuelApp extends Booth implements Front {
  stage!: ArenaStage;
  ui!: DuelUi;
  bout: Bout | null = null;
  readonly session: Session;
  readonly profile: Profile;
  readonly invited = cleanCode(new URLSearchParams(location.search).get(PARAM) ?? '');
  readonly summoned = cleanCode(new URLSearchParams(location.search).get(CUP) ?? '');
  readonly meet: Meetup;
  private readonly board: Board;
  private showcase!: Showcase;
  private mine!: HeroFigure;
  private hidden: (() => void) | null = null; /** Kapanışta üzerimde birincinin kılığı var. */ private dressed = false; private gazing = false;
  /** Arena değişirken yazının ardını örter; yeni arena kurulmadan açılmaz. */ private readonly veil: Veil;
  /** İlk kurulum veya arena değişimi sürüyor. */ moving = true;

  private constructor(o: DuelOptions, server: string) {
    super(o, PARAM); this.veil = new Veil(o.host, Infinity); const { kept, model } = this, was = kept.read<Partial<Profile>>('kisi');
    this.profile = { name: cleanName(was?.name ?? ''), gear: readGear(was?.gear), terms: readTerms(was?.terms) };
    this.session = new Session({
      server, peers: () => import('../net/way'), dial: url => new SocketLink(url),
      rival: (client, clock) => openBlind({ client, clock }), clock: () => performance.now() / 1000,
      rng: createRng(o.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!), ...o.wiring,
    });
    this.session.client.gear = this.profile.gear; this.board = new Board(model, this.session.client);
    this.meet = this.gather(o);
  }

  /** Giriş ekranı oyun kurulurken açılır; `loading` o an çağrılır. */
  static async open(o: DuelOptions, loading: (app: DuelApp) => void = () => {}): Promise<DuelApp> { const app = new DuelApp(o, o.wiring?.server ?? await readServer()); await app.build(loading); return app; }

  private async build(loading: (app: DuelApp) => void): Promise<void> {
    const { o, model, session } = this, { settings } = model, { signal } = this.stop;
    const { client } = session;
    client.building(true);
    const seen = await openSeen({
      renderer: o.renderer, scene: o.scene, camera: o.camera, loading: (k) => { model.loading = Math.min(0.999, k); },
      begun: async ({ game, bout, player }) => {
        this.game = game; this.bout = bout; this.player = player;
        this.showcase = new Showcase(bout); player.direct = this.showcase.direct;
        await game.systems.add(this.audio); game.provide('audio', this.audio);
        this.ui = new DuelUi(o.host, model, game.ctx, this);
        this.listen(bout);
        this.meet.salon.connect();
        if (this.summoned) this.meet.summon(this.summoned);
        // Adı olmayan ilk kez geliyordur: önce kapıda adını yazar, adres notunu okur.
        else if (isCode(this.invited) && this.profile.name) this.meet.enter(this.invited);
        document.addEventListener('visibilitychange', () => this.hide(document.hidden), { signal });
        if (document.hidden) this.hide(true);
        await this.ui.init(); loading(this);
        await frame();
        if (session.direct) void import('../net/way').then((way) => { if (!signal.aborted) way.warm(); }, () => {});
        await inSlices(prepareGlyphs());
      },
    }, { client: session.client, clock: session.now, seed: o.seed, lang: settings.lang, quality: settings.quality });
    this.stage = seen.stage; this.mine = seen.mine;
    if (o.devices) this.devices = attachDevices(this.game.input, o.renderer.domElement, { mode: 'off', lost: () => { if (model.screen === 'play') this.ui.go('pause'); } });
    this.obey(settings); this.enter(model.screen);
    await this.raise(); model.loading = 1;
  }

  private listen(bout: Bout): void {
    const { session } = this, { client } = session;
    bout.hooks = {
      ...session.heard, dodged: (m) => this.ui.slip(m.seat), match: (view, was) => { if (!client.watching) this.log(view.phase, this.meet.tour.on ? 'turnuva' : 'duello', session.practice, client.armed, this.trip, session.direct, view.winner === null ? 'berabere' : view.winner === client.seat ? 'kazandi' : 'kaybetti'); if (view.phase === 'fight' && was.phase === 'count') this.ui.begin(); },
      struck: (m) => { if (client.watching) this.board.hit(m, bout.ring!.at(m.seat)); else if (m.seat !== client.seat) this.board.hit(m, bout.foe); },
      terms: ({ arena }) => client.building(this.moving || this.stage?.plan?.field.id !== arena),
    };
  }

  // --- kare ---

  advance(elapsed: number): void {
    const { game, model, session, ui } = this, real = Math.min(MAX_FRAME, Math.max(0, elapsed)); this.devices?.poll(real); this.meet.step();
    // Robot, menü açıkken bekler; gerçek rakibe karşı zaman durmaz.
    if (session.practice && !this.bout!.meeting && (model.screen === 'pause' || model.screen === 'settings')) { game.input.endFrame(); this.audio.update(real); this.follow(real); ui.update(real); return; }
    // Oda haberi oyun adımında da gelebilir. Yeni kamerayla eski sahayı çizme.
    session.step(real); this.frame(); game.advance(real); this.follow(elapsed); this.fly(real); this.board.sync(this.bout!); ui.update(real); this.heed();
  }
  dispose(): void { this.hidden?.(); this.stop.abort(); this.meet.salon.close(); this.session.leave(); this.devices?.dispose(); this.ui.dispose(); this.veil.dispose(); this.game.dispose(); }

  // --- ekranların istediği ---

  keep(): void {
    const { bout, kept, profile, session: { client } } = this; this.meet.salon.rename(this.called()); kept.write('kisi', profile); kept.flush();
    const fresh = client.gear.outfit !== profile.gear.outfit; client.wear(profile.gear, false); if (bout?.meeting) bout.wear(profile.gear, !fresh);
  }
  rule(terms: Terms): void { const { kept, profile, session } = this; profile.terms = terms = readTerms(terms); kept.write('kisi', profile); kept.flush(); session.propose(terms); }
  clear(text: number): void { this.showcase.text = text; }
  sky(on: boolean): void { this.gazing = on; }
  protected get trip(): number { const { client, practice } = this.session; return practice || !client.inRoom ? 0 : client.trip; }
  cupLink(code: string): string { return `${location.origin}${location.pathname}?${PARAM}&${CUP}=${code}`; }
  protected get room(): Room | null { const { client, practice } = this.session, { rival, view: { phase }, talk } = client, playing = phase !== 'lobby' && phase !== 'done', here = rival?.present === true; return practice || !client.inRoom || client.watching ? null : { playing, mates: here && this.meet.kind === 'friend' ? 1 : 0, waiting: here && rival.ready && !client.ready && !playing, talk }; }
  protected quit(): void { this.session.leave(); }
  protected calm(k: number): void { this.showcase.calm = k; }
  protected enter(to: Screen): void { this.audio.setTitle(to === DUEL.entry); this.devices?.setMode(to === 'play' && !this.session.client.watching ? 'play' : 'off'); }
  /** Ad boşsa herkese verilen ad. */
  private called(): string { return this.profile.name || this.ui?.text(WORDS.someone) || WORDS.someone[this.model.settings.lang]; }
  private gather(o: DuelOptions): Meetup {
    const { kept, session } = this, tab = this.unpack(), clock = o.wiring?.clock ?? ((): number => performance.now() / 1000);
    const meet = new Meetup({
      salon: new SalonClient({ name: this.called(), ...(tab && { key: tab.key }), ...(o.hall && { dial: o.hall, url: '' }) }), session, clock, name: () => this.called(),
      ring: () => { this.audio.play('ui_quest'); this.tell('found'); },
      vowed: () => kept.read<boolean>('yabanci') === true, vow: () => { kept.write('yabanci', true); kept.flush(); },
    });
    meet.tour.seat = tab?.seat ?? null; return meet;
  }
  /** Turnuvadaki yer sekmeyle yaşar. Yalnız sayfa giderken yazılır: çoğaltılan sekme aynı yere oturmaz. */
  override store(): void { super.store(); const { meet } = this; if (!meet.salon.view.cup || meet.salon.view.cup.phase === 'done') return; try { sessionStorage.setItem(TAB, JSON.stringify({ key: meet.salon.key, seat: meet.pack() })); } catch { /* gizli sekme */ } }
  private unpack(): { key: string; seat: Seat | null } | null {
    try { const was = JSON.parse(sessionStorage.getItem(TAB) ?? 'null') as { key?: unknown; seat?: Seat | null } | null; sessionStorage.removeItem(TAB); return typeof was?.key === 'string' ? { key: was.key, seat: was.seat ?? null } : null; } catch { return null; }
  }
  /** Sahne odanın arenasına uyar. Yenisi kurulana dek karşıya hazır denmez. */
  private follow(dt: number): void {
    const { stage, session: { client }, veil } = this;
    if (!this.moving && stage.plan?.field.id !== this.bout!.plan.field.id) {
      this.moving = true; client.building(true); stage.rest(); stage.prepare(this.bout!.plan);
      veil.over(() => void this.raise(), () => !this.moving);
    }
    if (this.waiting()) stage.prefetch(this.waiting, this.stop.signal);
    veil.update(dt * VEIL_SPEED);
  }
  private readonly waiting = (): boolean => !this.moving && this.session.client.inRoom && !this.session.client.ready && !this.session.client.watching && this.bout!.meeting;
  /** Kurulurken oda yine değişebilir. */
  private async raise(): Promise<void> {
    const { stage, stop: { signal }, session: { client } } = this, bout = this.bout!;
    while (!signal.aborted && stage.plan?.field.id !== bout.plan.field.id) await stage.show(bout.plan).catch(() => new Promise((next) => { setTimeout(next, RETRY); }));
    this.moving = false; client.building(false);
  }
  /** Kadraj ve yüz, maçın evresine uyar. */
  private frame(): void {
    const { model, showcase, mine, session: { client: { view, seat, watching } } } = this, meeting = this.bout!.meeting, closing = this.closing(), sky = showcase.sky = this.gazing && model.screen === DUEL.cup, over = view.phase === 'done' && !meeting;
    if ((this.meet.salon.view.cup?.players.length ?? 0) > 2) this.bout!.prepare();
    showcase.show(closing && !sky ? 'end' : meeting ? 'meet' : watching ? 'watch' : view.phase === 'rest' ? 'rest' : over && model.screen === DUEL.end ? 'end' : 'fight');
    mine.mood(closing || meeting || (over && view.winner === seat) ? 'smile' : over ? 'calm' : 'determined', false);
  }
  /** Turnuva bitti: dört ekranda da birinci durur. Hiç karşılaşmadığımın kılığını bilmem; o zaman kendi kılığım kalır. */
  private closing(): boolean {
    const { bout, meet, meet: { salon: { view: { cup } }, tour }, session: { client }, profile } = this, on = meet.page === 'cup' && cup?.phase === 'done' && client.code === ''; if (on === this.dressed) return on;
    this.dressed = on; const best = on ? cup!.ranking![0]! : -1; bout!.wear((best === cup?.you ? null : tour.looks[best]) ?? profile.gear); return on;
  }
  /** Kare döngüsü arkada durur; çevrimiçi oda yavaş bir nabızla açık kalır. */
  private hide(hidden: boolean): void {
    this.hidden?.(); this.hidden = null; if (!hidden) { this.back(); this.unpack(); return; } const { session } = this;
    this.hidden = afar((dt) => { this.meet.step(); if (!session.practice && session.client.code) { session.step(0); session.client.update(session.now(), Math.min(1, dt)); } this.heed(); }, HIDDEN_BEAT);
  }
}
