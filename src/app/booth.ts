/** Hikâyenin dışında açılan çok kişilik oyunların ortak kabuğu: ayarlar, ses, tuşlar, bağlantı adresi ve kayıt. */
import { GameAudio } from '../audio';
import { bindings } from '../core/bindings';
import type { Devices } from '../core/devices';
import type { Game } from '../core/game';
import { keyNames } from '../core/keyNames';
import { browserStorage, createSave, type Save } from '../core/save';
import { Nudges, type Nudge, type Room } from '../net/nudge';
import { matchLog } from '../olcum/match';
import type { Player } from '../player';
import type { Painter } from '../render';
import { t } from '../story/types';
import { createModel, NO_BAG, type UiActions, type Screen, type Settings, type UiModel } from '../ui';
import type { AppOptions } from '.';

/** `kept`: labın verdiği kayıt. */
export interface BoothOptions extends AppOptions { kept?: Save }
/** Fare ayarı 0..1; ortası 1 kat. Hikâyeyle aynı. */
const mouseSpeed = (k: number): number => 0.3 + 1.4 * k;
const CALM_SHAKE = 0.25;
/** Sekme arkadayken başlıkta yazan. */
const NEWS = {
  found: t('Rakip bulundu', 'Rival found'), start: t('Maç başlıyor', 'The match is starting'), came: t('Odana biri geldi', 'Someone joined your room'),
  ready: t('Seni bekliyorlar', 'They are waiting for you'), say: t('Yeni mesaj', 'New message'),
} as const;
/** Oyuncu ekrana bakarken haber daha kısıktır; acele olan arkada iki kez çalar, sn. */
const NEAR = 0.45, AGAIN = 0.55;
const ADDRESS = `${import.meta.env.BASE_URL}duello.json`;

/** Sunucunun adresi ayar dosyasından gelir; boşsa arkadaşlar doğrudan bağlanır. */
export const readServer = async (): Promise<string> => {
  try { const said = (await (await fetch(ADDRESS)).json()) as { sunucu?: unknown }; return typeof said.sunucu === 'string' ? said.sunucu.trim() : ''; } catch { return ''; }
};

export abstract class Booth {
  game!: Game; player!: Player;
  abstract readonly stage: { readonly painter: Painter } | undefined;
  readonly model: UiModel;
  protected readonly kept: Save;
  protected readonly audio = new GameAudio();
  protected readonly stop = new AbortController();
  protected devices: Devices | null = null;
  private lastYaw = 0;
  private readonly nudges = new Nudges(); private title: string | null = null;
  protected readonly log: ReturnType<typeof matchLog>;

  /** `param` hem kaydın hem adresin adıdır. */
  protected constructor(protected readonly o: BoothOptions, protected readonly param: string, acts: Partial<UiActions> = {}) {
    const kept = this.kept = o.kept ?? createSave(browserStorage(), param); this.log = matchLog(o.meter?.measure);
    // Hikâyeyle aynı ayarlar, aynı kayıtta. Yalnız o dilim yazılır; açık başka sekmedeki yolculuğa dokunulmaz.
    const ours = o.save.read<Settings>('ayarlar') ?? kept.read<Settings>('ayarlar');
    const model = this.model = createModel({ start() {}, toTitle: () => this.home(), screen: (s) => this.enter(s), settings: (s) => { this.obey(s); o.meter?.setEnabled(s.stats !== false,s); o.save.put('ayarlar', { ...s, minimap: ours?.minimap }); }, talkDone() {}, photo() {}, capture: () => Promise.reject(new Error('burada fotoğraf yok')), move() {}, look() {}, press() {}, bag: NO_BAG, ...acts });
    Object.assign(model.settings, { quality: o.quality ?? model.settings.quality, lang: o.lang ?? model.settings.lang }, ours, { minimap: false }, o.quality && { quality: o.quality });
    bindings.load(model.settings.keys); keyNames.load(model.settings.keyNames);
    if (o.touch !== undefined) model.touch = o.touch;
    model.probe = { scale: () => this.stage?.painter.pace.scale ?? 1, delay: () => { const trip = this.trip; return trip > 0 ? trip * 1000 : null; } };
  }

  /** Hattın gidiş dönüşü, sn; hat yoksa 0. */ protected abstract readonly trip: number;
  protected abstract enter(to: Screen): void;
  /** Odanın hâli; oda yoksa ya da karşıda robot varsa `null`. */ protected abstract readonly room: Room | null;
  /** Odadan çıkar. */ protected abstract quit(): void;
  /** Hareket azaltma sinema kamerasına da işler, 0..1. */ protected abstract calm(k: number): void;

  link(code: string): string { return `${location.origin}${location.pathname}?${this.param}=${code}`; }
  store(): void { this.kept.flush(); }
  /** İleri gidiyor: W basılı. */ get running(): boolean { return this.game.input.down('forward'); }
  home(): void { this.quit(); this.store(); location.search = ''; }
  render(): void { this.game.render(); }

  /** Odada olanı duyurur; her karede ve arkadaki nabızda bakılır. */
  protected heed(): void { const news = this.nudges.step(this.room); if (news) this.tell(news); }
  /** Ekrandayken maçın başlaması ve gelen söz zaten görülür ve duyulur. */
  protected tell(news: Nudge | 'found'): void {
    const { audio } = this, id = news === 'say' ? 'ui_say' : 'ui_call';
    if (!document.hidden) { if (news === 'came' || news === 'ready') audio.call(id, { gain: NEAR }); return; }
    audio.call(id); if (news === 'found' || news === 'start') audio.call(id, { delay: AGAIN });
    this.title ??= document.title; document.title = `● ${NEWS[news][this.model.settings.lang]}`;
  }
  /** Oyuncu döndü: başlık eski hâline gelir. */
  protected back(): void { if (this.title !== null) { document.title = this.title; this.title = null; } }

  protected fly(real: number): void {
    const { motion } = this.player, turn = real > 0 ? (motion.yaw - this.lastYaw) / real : 0; this.lastYaw = motion.yaw;
    if (motion.mode === 'ride') this.audio.setFlight(motion.speed, Math.abs(turn) < 10 ? turn : 0);
  }
  protected obey(s: Settings): void {
    const { audio, game, o, player, stage } = this; if (!stage) return; const calm = s.reducedMotion ? 1 : 0;
    player.rig.calm = calm; this.calm(calm); player.rig.sense = mouseSpeed(s.mouse); game.fx.intensity = !s.shake ? 0 : s.reducedMotion ? CALM_SHAKE : 1;
    audio.setVolume('music', s.music); audio.setVolume('ambience', s.ambience); audio.setVolume('fx', s.effects);
    if (s.lang !== game.ctx.lang) game.provide('lang', s.lang); if (s.quality !== game.ctx.quality) { game.provide('quality', s.quality); o.onQuality?.(s.quality); }
  }
}
