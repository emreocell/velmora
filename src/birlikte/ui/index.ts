/** Birlikte'nin arayüzü: hikâyenin göstergesi, düellonun oda dili ve kendi ekranları. */
import './birlikte.css';
import type { ReactionId } from '../../combat/balance';
import type { GameContext } from '../../contracts';
import { EntryScreen } from '../../duel/ui/entry';
import { Frame } from '../../duel/ui/frame';
import { MenuScreen } from '../../duel/ui/menu';
import type { Panel, Screen, UiModel } from '../../ui';
import { Cue } from '../../ui/cue';
import { Gauge } from '../../ui/gauge';
import { Hud } from '../../ui/hud';
import { Touch } from '../../ui/touch';
import type { Seat } from '../protocol';
import { COOP, type Front } from './front';
import { MateMarks } from './mates';
import { ResultScreen } from './result';
import { RoomScreen } from './room';
import { TROUBLE, WORDS } from './text';
import { Words } from './words';

/** Koruyucunun yatışması görülsün diye sonuç bu kadar bekler, sn. */
const SAVOUR = { won: 4, lost: 2.4 };
/** Hikâyeye ait işler ve ayarlar burada yoktur. */
const ABSENT = { commands: new Set(['steed', 'goal', 'bag', 'map', 'photo'] as const), rows: new Set(['tiring', 'slowHold'] as const) };

export class CoopUi extends Frame {
  private words!: Words;
  private over = 0;

  constructor(parent: HTMLElement, model: UiModel, ctx: GameContext, private readonly front: Front) { super(parent, model, ctx, COOP.entry, 'coop-ui', ABSENT); }
  begin(): void { this.words.begin(); }
  rose(): void { this.words.rose(); }
  joint(id: ReactionId, first: Seat, second: Seat): void { this.words.joint(id, first, second); }

  protected override get fingers(): boolean { return true; }
  protected want(dt: number): Screen {
    const { front: { session: { client }, bout } } = this, { phase } = client, ended = phase === 'won' || phase === 'lost'; this.over = ended ? this.over + dt : 0;
    return client.code === '' || !bout ? COOP.entry : bout.meeting ? COOP.room : !ended ? 'play' : this.over > SAVOUR[phase] || this.wanted === COOP.end ? COOP.end : 'play';
  }
  protected screens(options: Panel): Panel[] {
    const { front, front: { session, profile } } = this;
    const entry = new EntryScreen(this, front, { screen: COOP.entry, title: WORDS.coop, lead: WORDS.lead, spar: WORDS.spar, sparring: WORDS.sparring, trouble: TROUBLE, go: (way, name, code) => { if (way === 'open') session.open(name, profile.kind); else if (way === 'enter') session.enter(code, name); else void session.spar(name, profile.kind); } });
    const hud = new Hud(this), cue = new Cue(this);
    return [new MateMarks(this, front), hud, cue, new Touch(this, hud.hit, () => cue.usable, ['pause']), this.words = new Words(this, front), entry, new RoomScreen(this, front), new ResultScreen(this, front), new MenuScreen(this, front, WORDS), options, new Gauge(this)];
  }
  protected note(): string { return this.wanted === 'play' && !this.front.session.practice ? this.text(WORDS.going) : ''; }
}
