import { ReportPanel } from '../bildir';
/**
 * Arayüzün dışa açılan yüzü. Oyun `UiModel`i her karede günceller, `Ui.update` onu okur; oyuncunun istekleri `actions` ile döner.
 * Ekran geçişleri (`screen`), konuşmanın bitişi (`talk`) ve ayarlar arayüzce yazılır.
 */
import './yazi.css';
import './ui.css';
import type { GameContext, Lang, Localized, Quality, System, Weapon } from '../contracts';
import { bindings, codeOf, mouseHeld, type Command } from '../core/bindings';
import { keyNames, keysVersion } from '../core/keyNames';
import type { FoeMark, HitMark } from '../game/foes';
import type { AwardView, GearState } from '../game/gear';
import type { GuardianView } from '../game/view';
import type { MasteryView } from '../game/mastery';
import type { SteedCue, StrideView } from '../game/strides';
import type { Choice, LetterId } from '../story/choices';
import type { Objective } from '../story/machine';
import type { Gift, GearTier } from '../story/rewards';
import type { Dialogue, Lesson, Line, LineId } from '../story/types';
import type { AgainView, Keeper } from '../game/returns';
import { AgainPanel } from './again';
import { AwardPanel } from './award';
import { Cue } from './cue';
import { Talking } from './dialogue';
import { BagScreen } from './bag';
import { Gauge, type GaugeMode, type Probe } from './gauge';
import { Hud } from './hud';
import type { Portrait } from './poster';
import { dustMask, grainMask, h, prepareInk } from './ink';
import { WorldMap, markVisited, newVisited } from './map';
import { MasteryScreen } from './mastery';
import { Nav } from './nav';
import { PauseScreen } from './pause';
import { PhotoScreen } from './photo';
import { PosterScreen } from './poster-screen';
import { SettingsScreen } from './settings';
import { preparePaints } from './stroke';
import { RisePanel } from './rise';
import { TitleScreen } from './title';
import { Touch } from './touch';
import { NARROW, type TextSize } from './view';
import type { Goal } from './waymark';

export type Screen = 'title' | 'play' | 'pause' | 'settings' | 'map' | 'gear' | 'mastery' | 'photo' | 'poster';

export interface Settings {
  lang: Lang; quality: Quality;
  /** 0..1 */ music: number; effects: number; ambience: number; mouse: number;
  shake: boolean; reducedMotion: boolean; /** Uçuş soluk harcar; eksikse açıktır. */ tiring?: boolean; /** Küçük harita; dokunulmadıysa açık. */ minimap?: boolean; /** Hasar sayıları; dokunulmadıysa açık. */ numbers?: boolean; /** Basılı tutunca dünya yavaşlar; dokunulmadıysa açık. */ slowHold?: boolean;
  /** Değiştirilen tuşlar: iş → kod. */ keys?: Record<string, string>; /** Klavyeden öğrenilen harfler: kod → harf. */ keyNames?: Record<string, string>; /** Performans göstergesi; dokunulmadıysa kapalı. */ gauge?: GaugeMode; /** Yazı boyu; dokunulmadıysa normal. */ textSize?: TextSize; /** Kimliksiz oyun ölçümü; dokunulmadıysa açık. */ stats?: boolean;
}
export interface Talk {
  lines: Dialogue;
  /** Oyunu durdurmaz, kendi kendine geçer. */ murmur: boolean; /** Oyuncunun yaptığına karşılıktır, başlığı beklemez. */ reply?: boolean;
  /** Son satırdan sonra sorulur; seçilmeden konuşma bitmez. */ choice?: Choice; /** Kâğıttan okunur. */ letter?: LetterId;
}
export interface Finale {
  /** Oyuncunun çizdiği son çizgi, herhangi bir ölçekte; y aşağı. */ line: readonly { x: number; y: number }[];
  /** En çok kullanılan büyüler, `silah.element`, en çok dördü. */ spells: string[];
  /** Oyunda geçen saniye. */ seconds: number; firstLine: LineId | null; date: Date;
}
export interface UiActions {
  start(): void;
  toTitle(): void;
  screen(s: Screen): void;
  settings(s: Settings): void;
  /** `option`: seçimli konuşmada seçilenin kimliği. */ talkDone(talk: Talk, option?: string): void;
  /** 0..1 */ photo(focus: number, light: number): void;
  /** Arayüzsüz kare, PNG. */ capture(): Promise<Blob>;
  /** Dokunmatik: -1..1 gezinme ve piksel bakış. */ move(x: number, y: number): void; look(dx: number, dy: number): void;
  press(b: TouchButton, down: boolean): void;
  readonly bag: BagActions;
}
/** Çantanın sahneden istedikleri. */
export interface BagActions {
  /** Kuşanır; kazanılmamışsa ya da tören sürüyorsa false. */ equip(gift: Gift, tier: GearTier): boolean;
  /** Parçanın küçük resmi, bir kez çizilir. */ picture(gift: Gift, tier: GearTier): Promise<HTMLCanvasElement>;
  /** Bakılan parça; kahraman onu gösterecek yana döner. */ pose(gift: Gift): void;
  /** Kahramanı çevirme: sürüklenen piksel ya da basılı tuş, -1..1. */ turn(dx: number): void; wheel(side: number): void;
  /** İmlecin yeri, -1..1, y yukarı; kahraman ona bakar. */ glance(x: number, y: number): void;
  /** At rafı açıldı; kahramanın yerine at gelir. */ stable(): void;
  /** Atın basamağının küçük resmi. */ steedPicture(look: number): Promise<HTMLCanvasElement>;
  /** Görünüşü seçer; açılmamışsa false. */ saddle(look: number): boolean;
}
export const NO_BAG: BagActions = { equip: () => false, picture: () => new Promise(() => {}), pose() {}, turn() {}, wheel() {}, glance() {}, stable() {}, steedPicture: () => new Promise(() => {}), saddle: () => false };
export type TouchButton = 'spell0' | 'spell1' | 'spell2' | 'spell3' | 'grand' | 'attack' | 'jump' | 'dash' | 'swap' | 'interact' | 'ride' | 'descend';

export interface UiModel {
  screen: Screen;
  /** 0..1 yükleme; açılış çemberi bunu çizer. */ loading: number; hasSave: boolean;
  /** Uçuş soluğu, 0..1; biterse `winded` yere inene ya da toparlanana dek sürer. */ breath: number; winded: boolean;
  hp: number; maxHp: number; mana: number; maxMana: number; weapon: Weapon;
  /** Nişan alınıyor; büyüler öğrenildi mi. */ aiming: boolean; armed: boolean;
  /** Kilitlenen düşmanın ekrandaki yeri, -1..1. */ lock: { x: number; y: number } | null;
  /** Ateş, Ayaz, Rüzgâr, Yıldırım; 1 yeni atıldı, 0 hazır. */ cooldowns: [number, number, number, number];
  /** Aynı sırayla: mana yetiyor mu. */ affordable: [boolean, boolean, boolean, boolean];
  /** Süren dolum: yuva 0..3, saldırıda -1. `share` ikinci kademede 1'dir, `first` birinci kademenin yeridir; `stalled`: sıradaki kademeye mana yetmiyor ya da, `locked` ise, ustalık yetmiyor. */
  load: { slot: number; share: number; first: number; tier: 0 | 1 | 2; stalled: boolean; locked?: boolean } | null;
  /** Basılı tutmanın yavaşlaması, 0..1. */ focus?: number;
  /** Elementlerin basamakları ve yeni açılan basamak. */ mastery?: MasteryView;
  /** Atın ve uçuşun basamakları; atın düğmesi ve ipucu. */ strides?: StrideView; steed?: SteedCue;
  /** Büyük Mühür dolumu 0..1 */ grand: number;
  combat: boolean;
  guardian: GuardianView | null;
  /** Yeniden doğan koruyucuların yerleri ve son anı dövüşünün sonucu. */ keepers?: readonly Keeper[]; again?: AgainView | null;
  /** Baş üstü çubukları; `hits` okununca boşaltılır. */ foes?: FoeMark[]; hits?: HitMark[];
  /** heading: 0 kuzey (-z), saat yönünde radyan. */ player: { x: number; y: number; z: number; heading: number };
  objective: Objective | null; goalAt: Goal | null; /** Hedefi söyleyen son söz; Tab ve duraklatma gösterir. */ said: Line | null;
  talk: Talk | null;
  /** E'nin şu an yapacağı iş; `name` kişinin adıdır. */ prompt: { kind: 'talk' | 'take' | 'read' | 'view' | 'match' | 'ring'; text: Localized; name: string | null } | null;
  /** Süren sahne ve ilerlemesi 0..1. */ scene: { kind: 'tear' | 'match' | 'draw' | 'lamp'; progress: number } | null;
  /** Asa elde mi, üstünde mi; gösterilecek tuş dersi. */ canFly: boolean; flying: boolean; lesson: Lesson | null; /** Adımda takılana ipucu. */ hint?: Localized | null;
  /** Kamera açılıştan süzülürken gösterge bekler. */ quiet: boolean;
  finale: Finale | null; /** Afişin çekilen resmi; basılınca bırakılır. */ portrait?: Portrait | null;
  /** Silah kademeleri, kuşanılanlar ve süren ödül töreni. */ gear?: GearState; award: AwardView | null;
  /** Haritada mürekkeplenen hücreler; kayda yazılır. */ visited: Uint8Array;
  settings: Settings;
  touch: boolean;
  /** Performans göstergesinin okuduğu; oyun kurulunca verilir. */ probe?: Probe;
  readonly actions: UiActions;
}

export const createModel = (actions: UiActions): UiModel => ({
  screen: 'title', loading: 0, hasSave: false,
  breath: 1, winded: false, hp: 100, maxHp: 100, mana: 100, maxMana: 100, weapon: 'staff', aiming: false, armed: false, lock: null, cooldowns: [0, 0, 0, 0], affordable: [true, true, true, true], load: null, grand: 0,
  combat: false, guardian: null, player: { x: 0, y: 0, z: 560, heading: 0 }, objective: null, goalAt: null, said: null, talk: null, prompt: null, scene: null, canFly: false, flying: false, lesson: null, quiet: false, finale: null, award: null,
  visited: newVisited(),
  settings: { lang: 'tr', quality: 'high', music: 0.7, effects: 0.8, ambience: 0.8, mouse: 0.5, shake: true, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches },
  touch: matchMedia('(pointer: coarse)').matches,
  actions,
});

/** Kök öğenin boyundan türeyen yerleşim; pencereye değil kaba bakılır. */
export interface View { w: number; h: number; /** Büyük ekranda çizim ölçeği. */ k: number; narrow: boolean; touch: boolean }

/** Ekranların ortak yüzü. */
export interface Panel { update(dt: number, v: View): void; layout(v: View): void; dispose?(): void }

/** Arayüz parçalarının birbirine seslendiği kapı. */
export interface Shell {
  readonly root: HTMLElement; readonly model: UiModel; readonly ctx: GameContext;
  go(s: Screen): void; back(): void;
  /** Ayar değişti; dil değiştiyse arayüz yeniden kurulur. */ apply(): void;
  text(l: Localized): string;
  /** Bölge adı ya da yeni hedef yazılıyor. */ readonly titling: boolean;
  /** Alt satırda mırıldanma var. */ readonly murmuring: boolean;
  /** Seçim ekranda, cevap bekleniyor. */ readonly asking: boolean;
}

/** Fare kilidini açan Esc bazı tarayıcılarda bir de tuş olarak gelir; duraklatmayı geri almasın, ms. */
const ESC_ECHO = 160;
/** Açan tuş kapatır da. */
const SAME_KEY: Partial<Record<Screen, Command>> = { map: 'map', photo: 'photo', gear: 'bag' };
const BASE_W = 1600, BASE_H = 900, FONTS = `${import.meta.env.BASE_URL}ui/yazi/fonts.css`, PROBE = 'ğşıİçöü Aa';

export const loadFonts = async (): Promise<void> => {
  // Gotik T, I ve İ adlarda yanlış okunuyor: yazı tipinin düz biçimleri (ss01). "fi" bağı i'nin noktasını yutar. Sonradan eklenen yüz CSS'teki adaşının önüne geçer.
  document.fonts.add(new FontFace('Grenze Gotisch', `url(${FONTS.replace('fonts.css', 'GrenzeGotisch-VF.ttf')})`, { weight: '100 900', featureSettings: '"ss01", "liga" 0' }));
  const link = h('link');
  link.rel = 'stylesheet'; link.href = FONTS;
  await new Promise((done) => { link.onload = link.onerror = done; document.head.append(link); });
  await Promise.all(['600 40px "Grenze Gotisch"', '500 40px "Grenze Gotisch"', '400 20px "Alegreya Sans"', '500 20px "Alegreya Sans"', '700 20px "Alegreya Sans"'].map((f) => document.fonts.load(f, PROBE)));
};

/** Tuş adlarını klavyenin düzeninden okur; pencereye dönünce düzen değişmiş olabilir. */
export const listenNames = (signal: AbortSignal): void => {
  void keyNames.read();
  addEventListener('focus', () => void keyNames.read(), { signal }); addEventListener('keydown', (e) => keyNames.hear(e), { signal, capture: true });
};

export class Ui implements System, Shell {
  readonly id = 'ui';
  readonly root: HTMLElement;
  ctx!: GameContext;
  private panels: Panel[] = [];
  private hud!: Hud;
  private talking!: Talking;
  private readonly view: View = { w: 0, h: 0, k: 1, narrow: false, touch: false };
  private readonly nav: Nav;
  private report!: ReportPanel;
  private readonly watch = new ResizeObserver(() => this.measure());
  private readonly stop = new AbortController();
  private lang: Lang | null = null;
  private sized: TextSize | undefined;
  private changedAt = 0;
  /** Ekrana yazılmış tuş adlarının sürümü. */ private spelt = 0;

  constructor(parent: HTMLElement, readonly model: UiModel) {
    this.root = h('div', 'ui', '', parent);
    this.nav = new Nav(this);
  }

  async init(ctx: GameContext): Promise<void> {
    this.ctx = ctx;
    await loadFonts();
    this.root.style.setProperty('--dust', dustMask());
    this.root.style.setProperty('--grain', grainMask());
    prepareInk(); preparePaints();
    this.build();
    this.watch.observe(this.root);
    const { signal } = this.stop, lift = (e: KeyboardEvent | MouseEvent): void => { if (bindings.commandOf(codeOf(e)) === 'goal') this.hud.lift(this.model.screen === 'play'); };
    addEventListener('keydown', this.key, { signal }); addEventListener('mousedown', this.click, { signal });
    addEventListener('keyup', lift, { signal }); addEventListener('mouseup', lift, { signal });
    listenNames(signal);
    addEventListener('blur', () => this.hud.lift(false), { signal: this.stop.signal });
  }

  update(dt: number): void {
    const { model } = this;
    if (this.root.dataset.screen !== model.screen) { this.root.dataset.screen = model.screen; this.nav.enter(); }
    if (this.view.touch !== model.touch || this.spelt !== keysVersion()) this.measure();
    if (model.screen === 'play') markVisited(model.visited, model.player.x, model.player.z);
    for (const p of this.panels) p.update(dt, this.view);
    if (!this.report.active) this.nav.update(dt);
  }

  /** Ekranda konuşan kişinin kimliği. */
  get speaker(): string | null { return this.talking.who; }

  get titling(): boolean { return this.hud.titling; }
  get murmuring(): boolean { return this.talking.murmuring; }
  /** Seçim ekranda: fare imleci serbest kalır. */ get asking(): boolean { return this.talking.asking; }

  go(s: Screen): void {
    const { screen } = this.model;
    if (s === screen) return;
    this.changedAt = performance.now();
    this.ctx.audio.play(s === 'play' || s === 'title' ? 'ui_close' : 'ui_open');
    this.model.screen = s; this.model.actions.screen(s);
  }
  back = (): void => this.nav.back();
  text = (l: Localized): string => l[this.model.settings.lang];
  apply(): void {
    const { settings } = this.model;
    this.model.actions.settings(settings);
    this.root.classList.toggle('still', settings.reducedMotion);
    if (settings.textSize !== this.sized) this.measure();
    if (settings.lang !== this.lang) { const at = this.nav.memory(); this.build(); this.nav.restore(at); }
  }
  dispose(): void { this.stop.abort(); this.watch.disconnect(); this.clear(); this.root.remove(); }

  private clear(): void { for (const p of this.panels) p.dispose?.(); this.root.replaceChildren(); }
  private build(): void {
    this.clear();
    const { settings } = this.model;
    this.root.lang = this.lang = settings.lang;
    this.root.classList.toggle('still', settings.reducedMotion);
    this.hud = new Hud(this);
    const cue = new Cue(this);
    this.panels = [this.hud, cue, new Touch(this, (x, y) => this.hud.hit(x, y), () => cue.usable), this.talking = new Talking(this), new AwardPanel(this), new RisePanel(this), new AgainPanel(this), new WorldMap(this), new TitleScreen(this), new PauseScreen(this), new BagScreen(this), new MasteryScreen(this), new SettingsScreen(this), new PhotoScreen(this), new PosterScreen(this), new Gauge(this), this.report = new ReportPanel(this), this.nav.mark()];
    this.measure();
  }
  private measure(): void {
    this.spelt = keysVersion(); this.sized = this.model.settings.textSize;
    const w = this.root.clientWidth, height = this.root.clientHeight, { touch } = this.model;
    Object.assign(this.view, { w, h: height, touch, narrow: w < NARROW, k: Math.min(1.5, Math.max(0.85, Math.min(w / BASE_W, height / BASE_H))) });
    this.root.classList.toggle('narrow', this.view.narrow);
    this.root.classList.toggle('touch', touch);
    this.root.style.setProperty('--k', String(this.view.k));
    for (const p of this.panels) p.layout(this.view);
  }

  /** Tören ya da sahne sürerken çanta açılmaz. */
  private get busy(): boolean { const { award, scene } = this.model; return !!award?.live || !!scene; }
  /** Oyunda ekran açan işler; açılamıyorsa false. */
  private open(command: Command | undefined): boolean {
    const { model: { screen, talk } } = this;
    if (screen !== 'play' || (talk && !talk.murmur)) return false;
    if (command === 'map' || command === 'photo') this.go(command); else if (command === 'bag' && !this.busy) this.go('gear'); else return false;
    return true;
  }
  /** Açan tuş kapatır da. */
  private shut(command: Command | undefined): boolean {
    if (command === undefined || SAME_KEY[this.model.screen] !== command) return false;
    this.go('play'); return true;
  }
  private readonly key = (e: KeyboardEvent): void => {
    const { screen, talk } = this.model, asking = !!talk?.choice && this.asking, playing = screen === 'play', command = bindings.commandOf(e.code), escape = e.code === 'Escape';
    // Tab boştayken de odağı düğmelere götürmesin.
    if (playing && (e.code === 'Tab' || command === 'goal')) e.preventDefault();
    if (playing && command === 'goal') { if (!e.repeat) this.hud.press(); return; }
    if ((e.repeat && playing) || (escape && e.timeStamp - this.changedAt < ESC_ECHO)) return;
    if (this.open(command)) e.preventDefault();
    else if (playing && escape && (asking || !talk || talk.murmur)) this.go('pause');
    else if (asking) this.nav.key(e);
    else if (!e.repeat && this.shut(command)) e.preventDefault();
    else if (!playing) this.nav.key(e);
  };
  /** Farenin düğmesine verilmiş menü işleri. Sol tık menüde hep düğmeye basar. */
  private readonly click = (e: MouseEvent): void => {
    const { screen } = this.model, command = bindings.commandOf(codeOf(e));
    if (screen !== 'play') { if (e.button) this.shut(command); return; }
    if (!mouseHeld()) return;
    if (command === 'goal') this.hud.press(); else this.open(command);
  };
}
