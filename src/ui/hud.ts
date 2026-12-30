/** Oyun içi katman: sol üstte durum, sağ üstte harita, sağ altta büyü yayı; ortada ufuk, hedef, koruyucu ve bölge adı. Barışta solar, bir şey olunca uyanır; can azsa durum hep parlaktır. */
import type { RegionId } from '../contracts';
import type { Objective } from '../story/machine';
import { REGION_NAMES } from '../story/quests';
import type { Panel, Shell, TouchButton, View } from '.';
import { LANDMARKS, glyph } from './glyphs';
import { saidText } from './dialogue';
import { FoeBars } from './foes';
import { Guardian } from './guardian';
import { Horizon } from './horizon';
import { CHALK, ELEMENTS, ELEMENT_COLOR, Sheet, Written, approach, h, pen, smooth } from './ink';
import { MAP_HINT } from './metin';
import { Minimap } from './minimap';
import { writeKeys } from './keys';
import { Numbers } from './numbers';
import { Reticle } from './reticle';
import { SpellArc } from './spells';
import { LOW_LIFE, Vital } from './vital';
import { Waymark } from './waymark';

const AWAKE = 4.5, CALM_ALPHA = 0.36, /** Durum ve harita barışta da okunur kalır. */ CALM_STATUS = 0.6, CALM_MAP = 0.78, FADE = 0.6, GOAL_SECONDS = 5.5, /** Bundan uzun Tab haritayı açar. */ HOLD = 0.3, REGION_SECONDS = 3.8, /** Biri seslenince bölge adı en çok bu kadar daha durur. */ YIELD_SECONDS = 0.8, TALLY_MAX = 12, /** Hareketli göstergelerin yenileme aralığı, sn. */ PERIOD = 1 / 20;

const bottomOf = (el: HTMLElement): number => el.offsetTop + el.offsetHeight;

export class Hud implements Panel {
  /** Basılı tutarken kenarda toplanan ışık; sönükken çizilmez. */ private readonly edge: HTMLElement; private edgeAlpha = 0;
  private readonly el: HTMLElement; private readonly vital: Vital; private readonly spells: SpellArc; private readonly horizon: Horizon; private readonly guardian: Guardian; private readonly waymark: Waymark; private readonly reticle: Reticle; private readonly minimap: Minimap; private readonly foes: FoeBars; private readonly numbers: Numbers;
  private readonly goal: Written; private readonly goalTitle: HTMLElement; private readonly goalText: HTMLElement; private readonly said: HTMLElement; private readonly tally: Sheet; private readonly mapHint: HTMLElement;
  private readonly region: Written; private readonly regionName: HTMLElement; private readonly regionLine: Sheet;
  private regionId: RegionId | null = null; private regionLeft = 0; private regionDrawn = -1;
  private awake = AWAKE; private alpha = 1; private statusAlpha = 1; private mapAlpha = 1; private skyAlpha = 1; private goalLeft = 0; /** Tab'ın basılı kaldığı süre; -1 basılı değil. */ private pressed = -1; private told = 0;
  /** Üç tuvalin biriken bekleme süresi, sn; aynı kareye düşmesinler diye kaydırılmış. */ private owedBars = 2 * PERIOD / 3; private owedSpells = PERIOD / 3; private owedBoss = 0;
  private fought = false; /** Başlıkların alt kenarı, piksel; hedef yıldızı bunların altında durur. */ private goalEnd = 0; private regionEnd = 0;
  private objective: Objective | null = null; private stamp = ''; private hp = -1;
  private readonly titles = new ResizeObserver(() => {
    this.goalEnd = bottomOf(this.goal.el);
    this.regionEnd = bottomOf(this.region.el);
  });
  private readonly off: (() => void)[];

  constructor(private readonly shell: Shell) {
    this.el = h('div', 'hud', '', shell.root);
    this.edge = h('div', 'focus', '', this.el); this.edge.hidden = true;
    // Dünyaya bağlı yazılar en alttadır; durum, harita ve başlıklar üstlerine çizilir.
    this.foes = new FoeBars(this.el, shell); this.numbers = new Numbers(this.el, shell);
    this.vital = new Vital(this.el, shell.model); this.spells = new SpellArc(this.el, shell);
    this.horizon = new Horizon(this.el, shell); this.guardian = new Guardian(this.el, shell); this.waymark = new Waymark(this.el, shell); this.reticle = new Reticle(this.el, shell); this.minimap = new Minimap(this.el, shell);
    const goal = h('div', 'goal', '', this.el);
    goal.setAttribute('role', 'status');
    this.goalTitle = h('h2', 'display', '', goal); this.goalText = h('p', '', '', goal); this.tally = new Sheet(goal, 'tally'); this.mapHint = h('p', 'hint', '', goal); this.said = h('p', 'said', '', goal);
    this.goal = new Written(goal);
    const region = h('div', 'region', '', this.el);
    this.regionLine = new Sheet(region, ''); this.regionName = h('h2', 'display chalky screen-title', '', region);
    this.region = new Written(region, 0.7, 0.9);
    this.titles.observe(goal); this.titles.observe(region); this.titles.observe(shell.root);
    this.off = [
      shell.ctx.events.on('region:enter', ({ region: id }) => this.enter(id)),
      shell.ctx.events.on('spell:cast', () => { this.awake = AWAKE; }),
    ];
  }

  /** Büyü yayının dokunma sınaması. */
  hit = (x: number, y: number): TouchButton | null => this.spells.hit(x, y);
  /** Bölge adı ya da yeni hedef sırasını bekliyor, ya da ekranda; alt satır ve ipuçları onları bekler. */
  get titling(): boolean { return this.regionLeft > 0 || this.region.p > 0 || (this.goalLeft > 0 && !!this.objective && !this.shell.model.guardian) || (this.goal.p > 0 && !this.held); }
  /** Tab indi. */
  press(): void { this.pressed = 0; }
  /** Tab kalktı: kısa basış ne yapılacağını yazar, uzun basış küçük haritayı açar ya da kapatır. `false`: basış yarım kaldı. */
  lift(done = true): void {
    const { pressed } = this;
    this.pressed = -1;
    if (pressed < 0 || !done) return;
    if (pressed < HOLD) { this.told = this.held ? 0 : GOAL_SECONDS; this.awake = AWAKE; return; }
    const { settings } = this.shell.model;
    settings.minimap = !(settings.minimap ?? true); this.shell.apply();
    this.shell.ctx.audio.play('ui_quest');
  }
  /** Tab'la çağrılan hedef yazısı ve büyü adları ekranda. */
  private get held(): boolean { return this.told > 0; }
  dispose(): void { this.titles.disconnect(); for (const f of this.off) f(); }

  layout(v: View): void { this.vital.layout(v); this.spells.layout(v); this.horizon.layout(v); this.guardian.layout(v); this.waymark.layout(v); this.reticle.layout(); this.minimap.layout(v); this.regionLine.fit(Math.min(560, v.w - 48), 84); this.regionDrawn = -1; this.spell(); }
  /** Tuş geçen satırlar; bağlama değişince yeniden yazılır. */
  private spell(): void {
    const { shell: { model, text } } = this;
    if (this.objective) writeKeys(this.goalText, text(this.objective.goal), model);
    writeKeys(this.mapHint, text(MAP_HINT), model);
  }

  update(dt: number, v: View): void {
    const { model } = this.shell, playing = model.screen === 'play' && !model.quiet, talking = !!model.talk && !model.talk.murmur;
    if (this.el.hidden === playing) this.el.hidden = !playing;
    // Dönüşte solarak belirir.
    if (!playing) { this.minimap.prepare(); this.alpha = this.statusAlpha = this.mapAlpha = this.skyAlpha = 0; if (model.hits) model.hits.length = 0; return; }
    this.glow(model.focus ?? 0);
    const busy = talking || !!model.scene || !!model.award, low = model.hp < model.maxHp * LOW_LIFE;
    if (model.combat || model.load || model.mastery?.rise || model.strides?.rise || model.hp < this.hp) this.awake = AWAKE;
    this.hp = model.hp;
    this.awake = Math.max(0, this.awake - dt); this.told = Math.max(0, this.told - dt);
    if (this.pressed >= 0) this.pressed += dt;

    const asked = this.held || this.pressed >= 0, lit = this.awake > 0 || asked, alpha = busy ? 0 : v.touch || lit ? 1 : CALM_ALPHA;
    this.alpha = this.fade(this.spells.sheet.el, this.alpha, alpha, dt);
    this.statusAlpha = this.fade(this.vital.el, this.statusAlpha, busy ? 0 : v.touch || lit || low || model.flying ? 1 : CALM_STATUS, dt);
    this.mapAlpha = this.fade(this.minimap.el, this.mapAlpha, lit || model.flying ? 1 : CALM_MAP, dt);
    const sky = model.guardian || busy || this.region.p > 0 ? 0 : Math.max(alpha, this.goal.shown ? 1 : 0);
    this.skyAlpha = this.fade(this.horizon.sheet.el, this.skyAlpha, sky, dt);

    this.foes.update(dt, v, busy); this.numbers.update(dt, v, busy);
    // Görev başlığı altındayken ufuk bölge adı yazmaz.
    if (this.skyAlpha > 0) this.horizon.update(this.goal.p > 0);
    this.takeTurns(dt, asked);
    this.updateRegion(dt, busy); this.updateGoal(dt, busy);
    this.reticle.update(dt, busy); this.minimap.update(dt, busy, this.pressed / HOLD);
    this.waymark.update(dt, v, this.goal.shown, busy || !!model.guardian, this.region.p > 0 ? this.regionEnd : this.goal.p > 0 ? this.goalEnd : 0);
  }

  /** İlk kareden sonra üç tuvali sırayla yenile. Nişangâh ve isabetler her karede kalır. */
  private takeTurns(dt: number, asked: boolean): void {
    this.owedBars += dt; this.owedSpells += dt; this.owedBoss += dt;
    if (this.owedBars >= PERIOD) { this.vital.update(this.owedBars, asked); this.owedBars = 0; }
    if (this.owedSpells >= PERIOD) { this.spells.update(this.owedSpells, this.held); this.owedSpells = 0; }
    if (this.owedBoss >= PERIOD) { this.guardian.update(this.owedBoss); this.owedBoss = 0; }
  }

  private glow(share: number): void {
    if (share === this.edgeAlpha) return;
    const { edge, shell: { model: { load } } } = this;
    this.edgeAlpha = share; edge.hidden = share <= 0; edge.style.opacity = share.toFixed(2);
    if (load) edge.style.setProperty('--hue', load.slot < 0 ? CHALK : ELEMENT_COLOR[ELEMENTS[load.slot]!]);
  }
  private fade(el: HTMLElement, from: number, to: number, dt: number): number {
    if (from === to) return to;
    const alpha = approach(from, to, dt, FADE);
    el.style.opacity = alpha.toFixed(3);
    return alpha;
  }

  private updateGoal(dt: number, busy: boolean): void {
    const { model: { objective, guardian }, text, murmuring } = this.shell;
    if (objective !== this.objective) {
      this.objective = objective;
      const stamp = objective ? `${objective.title.tr}|${objective.goal.tr}|${objective.have}` : '';
      if (objective && stamp !== this.stamp) {
        if (this.stamp) this.shell.ctx.audio.play(this.stamp.startsWith(`${objective.title.tr}|`) ? 'ui_quest' : 'ui_done');
        this.goalLeft = GOAL_SECONDS;
        this.goalTitle.textContent = text(objective.title); this.spell();
        this.drawTally(objective.have, objective.need);
      }
      this.stamp = stamp;
    }
    // Koruyucu uyanınca yapılacak iş bir kez daha söylenir.
    if (!!guardian !== this.fought) { this.fought = !!guardian; this.goal.el.classList.toggle('low', this.fought); if (guardian) this.goalLeft = GOAL_SECONDS; }
    this.goal.shown = !!objective && !busy && this.regionLeft <= 0 && this.region.p === 0 && (this.held || (this.goalLeft > 0 && !murmuring));
    const word = this.held && this.shell.model.said;
    if (this.said.hidden !== !word || this.goal.p === 0) {
      if (this.said.hidden === !!word) this.said.hidden = !word;
      if (word) this.said.textContent = saidText(word, this.shell);
    }
    if (this.goal.shown && this.goalLeft > 0) this.goalLeft -= dt;
    const hideHint = !this.held || this.shell.model.touch || this.shell.model.settings.minimap !== undefined;
    if (this.mapHint.hidden !== hideHint) this.mapHint.hidden = hideHint;
    this.goal.update(dt);
  }

  /** Sayaç: çetele çizgileri, bulunanlar parlak. */
  private drawTally(have: number, need: number): void {
    const n = Math.min(need, TALLY_MAX);
    this.tally.el.hidden = n < 2;
    if (n < 2) return;
    this.tally.fit(n * 16 + 24, 40);
    const c = this.tally.clear();
    for (const on of [true, false]) {
      for (let i = 0; i < n; i++) if (i < have === on) pen.line(20 + i * 16, 8, 16 + i * 16, 32, on ? 3.2 : 1.6, i + 1);
      pen.ink(c, CHALK, on ? 1 : 0.6);
    }
  }

  private enter(id: RegionId): void { this.regionId = id; this.regionLeft = REGION_SECONDS; this.regionDrawn = -1; this.regionName.textContent = this.shell.text(REGION_NAMES[id]); }

  /** Ad tek başına durur: ekrandaki söz ve hedef bitmeden gelmez; söz ya da savaş başlarsa çekilir, koruyucunun önünde ve oyuncuya karşılık verilirken hiç çıkmaz. */
  private updateRegion(dt: number, busy: boolean): void {
    if (this.shell.model.guardian || this.shell.model.talk?.reply) this.regionLeft = 0;
    if (this.shell.model.talk?.murmur && this.region.shown) this.regionLeft = Math.min(this.regionLeft, YIELD_SECONDS);
    this.region.shown = this.regionLeft > 0 && !busy && !this.shell.model.combat && (this.region.shown || (!busy && !this.shell.murmuring && this.goal.p === 0));
    if (this.region.shown) this.regionLeft = Math.max(0, this.regionLeft - dt);
    this.region.update(dt);
    if (!this.regionId || this.region.p === this.regionDrawn) return;
    this.regionDrawn = this.region.p;
    const p = smooth(this.region.p), { w } = this.regionLine, c = this.regionLine.clear(), half = w / 2;
    pen.glyph(glyph(LANDMARKS[this.regionId]), half, 40, 60, 2.2, p);
    pen.line(half - 48, 67, half - 48 - (half - 52) * p, 69, 2.2, 5, 2); pen.line(half + 48, 67, half + 48 + (half - 52) * p, 69, 2.2, 6, 2);
    pen.ink(c);
  }
}
