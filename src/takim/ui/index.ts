/** Takım oyununun arayüzü: hikâyenin göstergesi, düellonun kapısı ve çizgisi, kendi ekranları. */
import './takim.css';
import type { GameContext } from '../../contracts';
import { MAX_FRAME } from '../../core/loop';
import { EntryScreen } from '../../duel/ui/entry';
import type { Party } from '../../duel/ui/chat';
import { Frame } from '../../duel/ui/frame';
import { MenuScreen } from '../../duel/ui/menu';
import type { Panel, Screen, UiModel } from '../../ui';
import { Gauge } from '../../ui/gauge';
import { Hud } from '../../ui/hud';
import { Touch } from '../../ui/touch';
import { KINDS, PEOPLE } from '../protocol';
import { TEAM, type Front } from './front';
import { Marks } from './marks';
import { ResultScreen } from './result';
import { RoomScreen } from './room';
import { Score } from './score';
import { KIND_SAID, PEOPLE_SAID, WORDS } from './text';

/** Son vuruş görülsün diye sonuç bu kadar bekler, sn. */
const SAVOUR = 2.2;
/** Hikâyeye ait işler ve ayarlar burada yoktur. */
const ABSENT = { commands: new Set(['interact', 'steed', 'goal', 'bag', 'map', 'photo'] as const), rows: new Set(['tiring', 'slowHold'] as const) };
/** Kapıdaki dört oyun ve resimleri. */
const GAMES = PEOPLE.flatMap((people) => KINDS.map((kind) => ({ id: `${people}-${kind}`, people, kind, image: `img/arena/${kind === 'muhur' ? 'halka' : people === 4 ? 'ova' : 'avlu'}.avif` })));

/** Yazışılan ekranlar. */
const TALKS: readonly Screen[] = [TEAM.room, 'play', TEAM.end];

export class TeamUi extends Frame {
  private score!: Score;
  private over = 0;

  constructor(parent: HTMLElement, model: UiModel, ctx: GameContext, private readonly front: Front) { super(parent, model, ctx, TEAM.entry, 'team-ui', ABSENT); }
  begin(): void { this.score.begin(); }
  slip(): void { this.score.slip(); }
  fell(seat: number, by: number): void { this.score.fell(seat, by); }

  /** Açılışta ana döngü yalnız arayüzü çağırır. Oda ve saat sahneyi beklemez. */
  override update(dt: number): void { if (this.model.loading < 1) { const { session } = this.front, real = Math.min(dt, MAX_FRAME); session.step(real); session.client.update(session.now(), real); } super.update(dt); }
  protected override get fingers(): boolean { return true; }
  protected want(dt: number): Screen {
    const { front: { session: { client }, bout } } = this, ended = client.view.phase === 'done'; this.over = ended ? this.over + dt : 0;
    return client.code === '' || !bout ? TEAM.entry : bout.meeting ? TEAM.room : !ended ? 'play' : this.over > SAVOUR || this.wanted === TEAM.end ? TEAM.end : 'play';
  }
  protected screens(options: Panel): Panel[] {
    const { front, front: { session, profile } } = this;
    const entry = new EntryScreen(this, front, { screen: TEAM.entry, title: WORDS.team, lead: WORDS.lead, spar: WORDS.spar, sparring: WORDS.sparring, picture: 'img/arena/halka.avif',
      choice: { label: WORDS.pick, note: WORDS.note, options: GAMES.map(({ id, people, kind, image }) => ({ id, name: `${this.text(PEOPLE_SAID[people])} · ${this.text(KIND_SAID[kind])}`, image })), value: () => `${profile.plan.people}-${profile.plan.kind}`, pick: (id) => { const { people, kind } = GAMES.find((g) => g.id === id)!; front.arrange({ ...profile.plan, people, kind }); } },
      go: (way, name, code) => { if (way === 'open') session.open(name, profile.plan); else if (way === 'enter') session.enter(code, name); else session.spar(name, profile.plan); } });
    const hud = new Hud(this);
    return [new Marks(this, front), hud, new Touch(this, hud.hit, () => false, ['pause']), this.score = new Score(this, front), entry, new RoomScreen(this, front), new ResultScreen(this, front), new MenuScreen(this, front, WORDS), options, new Gauge(this)];
  }
  protected override party(): Party { const { session: { client, practice } } = this.front; return { client, practice, company: client.crew.some((m, s) => m && !m.bot && s !== client.seat), screens: TALKS }; }
  protected note(): string { return this.wanted === 'play' && !this.front.session.practice ? this.text(WORDS.going) : ''; }
}
