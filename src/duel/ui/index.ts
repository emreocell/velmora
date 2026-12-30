/** Düellonun arayüzü: hikâyenin göstergesi, ayarları ve çizgisiyle, kendi ekranları. */
import type { GameContext } from '../../contracts';
import type { Panel, Screen, UiModel } from '../../ui';
import { Gauge } from '../../ui/gauge';
import { Hud } from '../../ui/hud';
import type { Seat } from '../rules';
import { EntryScreen } from './entry';
import { Frame } from './frame';
import { DUEL, type Front } from './front';
import { MenuScreen } from './menu';
import { ResultScreen } from './result';
import { RoomScreen } from './room';
import { Score } from './score';
import { WORDS } from './text';

/** Son vuruş görülsün diye sonuç bu kadar bekler, sn. */
const SAVOUR = 2;
/** Hikâyeye ait işler ve ayarlar düelloda yoktur. */
const ABSENT = { commands: new Set(['interact', 'steed', 'goal', 'bag', 'map', 'photo'] as const), rows: new Set(['tiring', 'slowHold'] as const) };

export class DuelUi extends Frame {
  private score!: Score;
  private over = 0;

  constructor(parent: HTMLElement, model: UiModel, ctx: GameContext, private readonly front: Front) { super(parent, model, ctx, DUEL.entry, '', ABSENT); }
  slip(seat: Seat): void { this.score.slip(seat); }
  begin(): void { this.score.begin(); }

  protected want(dt: number): Screen {
    const { front: { session, bout } } = this, { client } = session, { phase } = client.view; this.over = phase === 'done' ? this.over + dt : 0;
    return client.code === '' || !bout ? DUEL.entry : bout.meeting ? DUEL.room : phase !== 'done' ? 'play' : this.over > SAVOUR || this.wanted === DUEL.end ? DUEL.end : 'play';
  }
  protected screens(options: Panel): Panel[] {
    const { front } = this; return [new Hud(this), this.score = new Score(this, front), new EntryScreen(this, front, { screen: DUEL.entry, title: WORDS.duel, lead: WORDS.lead, spar: WORDS.spar, sparring: WORDS.sparring, go: (way, name, code) => { const { session, profile: { terms } } = front; if (way === 'open') session.open(name, terms); else if (way === 'enter') session.enter(code, name); else void session.spar(name, terms); } }), new RoomScreen(this, front), new ResultScreen(this, front), new MenuScreen(this, front), options, new Gauge(this)];
  }
  /** Ayarlar açıkken de süren maç; robot bekler. */
  protected note(): string { return this.wanted === 'play' && !this.front.session.practice ? this.text(WORDS.going) : ''; }
}
