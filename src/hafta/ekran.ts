import { WORDS as COOP } from '../birlikte/ui/text';
import { Frame } from '../duel/ui/frame';
import { MenuScreen } from '../duel/ui/menu';
import { guardianName } from '../game/foe';
import type { Panel, Screen } from '../ui';
import { Cue } from '../ui/cue';
import { Gauge } from '../ui/gauge';
import { Hud } from '../ui/hud';
import { h } from '../ui/ink';
import { Touch } from '../ui/touch';
import type { WeeklyApp } from './app';
import { LIMIT } from './hat';
import { closes, PORTRAIT } from './kural';
import { countdown, duration, RULE, WORDS } from './metin';
import { rankings } from './sira';
import './hafta.css';

export const DOOR = 'hafta' as Screen;
const ABSENT = { commands: new Set(['steed', 'goal', 'bag', 'map', 'photo'] as const), rows: new Set(['tiring', 'slowHold'] as const) };
const PAUSE = { ...COOP, menu: WORDS.menu, still: WORDS.clock };
const REST = 3.8;

export class WeeklyUi extends Frame {
  private over = 0;
  constructor(parent: HTMLElement, private readonly app: WeeklyApp) {
    super(parent, app.model, app.game.ctx, DOOR, 'weekly', ABSENT);
  }
  protected override get fingers(): boolean { return true; }
  protected want(dt: number): Screen {
    const { client } = this.app;
    this.over = client.playing ? 0 : this.over + dt;
    return client.phase === 'lobby' || this.over >= REST ? DOOR : 'play';
  }
  protected note(): string { return this.text(WORDS.clock); }
  protected screens(options: Panel): Panel[] {
    const hud = new Hud(this), cue = new Cue(this);
    const session = { practice: true, leave: () => location.reload() };
    return [hud, cue, new Touch(this, hud.hit, () => cue.usable, ['pause']), new Door(this, this.app),
      new MenuScreen(this, { session }, PAUSE), options, new Gauge(this)];
  }
}

class Door implements Panel {
  private readonly page: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly status: HTMLElement;
  private readonly best: HTMLElement;
  private readonly left: HTMLElement;
  private readonly scores: HTMLElement;
  private readonly play: HTMLButtonElement;
  private readonly timer: HTMLElement;
  private readonly input: HTMLInputElement;
  private last = -1;
  private progress = -1;
  private state = '';
  private waiting = false;
  private shown?: typeof this.app.league.list;
  private expired = false;

  constructor(private readonly ui: WeeklyUi, private readonly app: WeeklyApp) {
    const { root, text } = ui, { league, client: { kind } } = app;
    this.timer = h('div', 'race-clock', '', root);
    const page = this.page = h('section', 'page hafta', '', root);
    const image = h('img', 'portrait', '', page);
    image.alt = ''; image.src = import.meta.env.BASE_URL + 'site/anime/boss-' + PORTRAIT[kind] + '.avif';
    const box = h('div', 'weekly-inner', '', page), intro = h('div', 'intro', '', box);
    h('p', 'gold', text(WORDS.title), intro);
    this.heading = h('h1', 'display chalky', text(guardianName(kind)!), intro);
    h('p', 'rule', text(RULE[league.round.rule]), intro);
    if (kind === 'stone-sentinel') h('p', '', text(WORDS.bell), intro);
    this.left = h('p', 'remaining', '', intro);
    this.best = h('p', '', '', intro);
    const form = h('form', '', '', intro);
    const label = h('label', '', text(WORDS.name), form);
    const input = this.input = h('input', '', '', label);
    input.value = league.name; input.maxLength = LIMIT; input.autocomplete = 'off';
    h('p', 'small', text(WORDS.hint), form);
    if (app.spoiler) h('p', 'small', text(WORDS.warning), form);
    this.status = h('p', 'gold', '', form); this.status.setAttribute('role', 'status');
    const actions = h('div', 'row', '', form);
    this.play = h('button', 'begin', '', actions); this.play.dataset.key = 'begin';
    const home = h('button', '', text(WORDS.home), actions);
    home.dataset.key = 'home'; home.type = 'button'; home.onclick = () => app.home();
    form.onsubmit = e => {
      e.preventDefault();
      if (this.expired) location.reload();
      else if (!this.play.disabled) { input.blur(); void app.start(input.value); }
    };
    const list = h('aside', '', '', box);
    h('h2', 'display', text(WORDS.top), list);
    this.scores = h('div', '', '', list);
  }

  layout(): void {}
  update(): void {
    const { app, ui: { model, text } } = this, { client, league } = app, { phase } = client;
    const open = model.screen === DOOR, playing = model.screen === 'play' && client.playing;
    if (this.page.hidden === open) { this.page.hidden = !open; this.last = NaN; this.progress = -1; }
    if (this.timer.hidden === playing) this.timer.hidden = !playing;
    if (playing) {
      const stamp = phase === 'count' ? -Math.ceil(client.left) : Math.floor(app.elapsed / 100);
      if (stamp === this.last) return;
      this.last = stamp;
      this.timer.classList.toggle('count', phase === 'count');
      this.timer.textContent = phase === 'count' ? String(Math.max(1, -stamp)) : duration(stamp * 100).slice(0, -2);
      return;
    }
    if (!open) return;
    const remaining = Math.ceil((closes(league.round.week) - app.date()) / 1000);
    const progress = Math.floor(model.loading * 100);
    if (remaining !== this.last) {
      this.last = remaining;
      if (this.expired !== (remaining <= 0)) this.progress = -1;
      this.expired = remaining <= 0;
      this.left.textContent = text(WORDS.left) + ' · ' + countdown(remaining * 1000, model.settings.lang);
    }
    if (this.shown !== league.list) {
      this.shown = league.list;
      rankings(this.scores, model.settings.lang, league.list?.top.slice(0, 10));
    }
    if (progress === this.progress && league.state === this.state && app.waiting === this.waiting) return;
    this.progress = progress; this.state = league.state; this.waiting = app.waiting;
    const won = phase === 'won', entry = phase === 'lobby';
    this.heading.textContent = text(entry ? guardianName(client.kind)! : won ? WORDS.won : WORDS.lost);
    this.best.textContent = (won ? duration(app.result) + '  ·  ' : '') + text(WORDS.best) + '  ' + (league.best ? duration(league.best) : '—');
    this.play.disabled = app.waiting || progress < 100;
    this.input.disabled = app.waiting;
    this.play.textContent = this.expired ? text(WORDS.renew) : progress < 100 ? text(WORDS.loading) + ' ' + progress + '%' :
      app.waiting ? '…' : text(entry ? WORDS.go : WORDS.again);
    this.status.textContent = league.state && (won || league.state === 'invalid') ? text(WORDS[league.state]) : '';
  }
}
