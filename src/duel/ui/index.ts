/** Düellonun arayüzü: hikâyenin göstergesi, ayarları ve çizgisiyle, kendi ekranları. */
import type { GameContext } from '../../contracts';
import { MAX_FRAME } from '../../core/loop';
import type { Panel, Screen, UiModel } from '../../ui';
import { Gauge } from '../../ui/gauge';
import { Hud } from '../../ui/hud';
import type { Seat } from '../rules';
import './salon.css';
import type { Party } from './chat';
import { CupScreen } from './cup';
import { CupsScreen } from './cups';
import { EntryScreen } from './entry';
import { FindScreen, SeekPanel } from './find';
import { Frame } from './frame';
import { DUEL, type Front } from './front';
import type { Page } from '../meet';
import { MenuScreen } from './menu';
import { ResultScreen } from './result';
import { RoomScreen } from './room';
import { RoomsScreen } from './rooms';
import { Score } from './score';
import { SALON } from './salonText';
import { WORDS } from './text';
import { VowScreen } from './vow';

/** Son vuruş görülsün diye sonuç bu kadar bekler, sn. */
const SAVOUR = 2;
/** Hikâyeye ait işler ve ayarlar düelloda yoktur. */
const ABSENT = { commands: new Set(['interact', 'steed', 'goal', 'bag', 'map', 'photo'] as const), rows: new Set(['tiring', 'slowHold'] as const) };

/** Yazışılan ekranlar. */
const TALKS: readonly Screen[] = [DUEL.room, 'play', DUEL.end];
const PAGES: Record<Page, Screen> = { entry: DUEL.entry, vow: DUEL.vow, find: DUEL.find, rooms: DUEL.rooms, cups: DUEL.cups, cup: DUEL.cup };

export class DuelUi extends Frame {
  private score!: Score;
  private over = 0;

  constructor(parent: HTMLElement, model: UiModel, ctx: GameContext, private readonly front: Front) { super(parent, model, ctx, DUEL.entry, '', ABSENT); }
  slip(seat: Seat): void { this.score.slip(seat); }
  begin(): void { this.score.begin(); }

  /** Açılışta ana döngü yalnız arayüzü çağırır. Oda ve saat sahneyi beklemez. */
  override update(dt: number): void {
    if (this.model.loading < 1) {
      const { meet, session } = this.front, real = Math.min(dt, MAX_FRAME);
      meet.step(); session.step(real); session.client.update(session.now(), real);
    }
    super.update(dt);
  }

  protected want(dt: number): Screen {
    const { front: { session, bout, meet } } = this, { client } = session, { phase } = client.view; this.over = phase === 'done' ? this.over + dt : 0;
    return !bout ? DUEL.entry : client.code === '' || meet.away ? PAGES[meet.page] : client.watching ? 'play' : bout.meeting ? DUEL.room : phase !== 'done' ? 'play' : this.over > SAVOUR || this.wanted === DUEL.end ? DUEL.end : 'play';
  }
  protected screens(options: Panel): Panel[] {
    const { front, front: { meet } } = this;
    const entry = new EntryScreen(this, front, {
      screen: DUEL.entry, title: WORDS.duel, lead: SALON.lead, spar: SALON.spar, sparring: WORDS.sparring, picture: 'img/arena/halka.avif',
      go: (way, _name, code) => { const { terms } = front.profile; if (way === 'open') meet.open(terms); else if (way === 'enter') meet.enter(code); else meet.spar(terms); },
      hall: { shut: () => meet.shut, count: (path) => (path === 'find' ? 0 : meet.salon.view[path].length), go: (path) => meet[path](), summon: (code) => meet.summon(code) },
    });
    return [new Hud(this), this.score = new Score(this, front), entry, new VowScreen(this, front), new FindScreen(this, front), new RoomsScreen(this, front), new CupsScreen(this, front), new CupScreen(this, front), new RoomScreen(this, front), new ResultScreen(this, front), new MenuScreen(this, { session: front.session, leave: () => meet.leave(), out: () => (front.session.client.watching ? SALON.toTree : null), cost: () => (meet.kind === 'cup' && !front.session.practice && !front.session.client.watching ? SALON.leaveSure : null) }), options, new SeekPanel(this, front), new Gauge(this)];
  }
  protected override party(): Party { const { session: { client, practice } } = this.front; return { client, practice, company: client.rival?.present === true, screens: client.watching ? [] : TALKS }; }
  /** Geri tuşu bu ekranlarda dövüşe değil, önceki sayfaya götürür. */
  override go(s: Screen): void { if (s === 'play' && this.wanted !== 'play') { if (Object.values(PAGES).includes(this.wanted)) this.front.meet.back(); return; } super.go(s); }
  /** Ayarlar açıkken de süren maç; robot bekler. */
  protected note(): string { return this.wanted === 'play' && !this.front.session.practice ? this.text(WORDS.going) : ''; }
}
