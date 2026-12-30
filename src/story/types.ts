import type { Localized, RegionId } from '../contracts';

/** Oyunun hikâyeye yolladığı işaretler (`story:flag`). Görev adımları bunları bekler. */
export const SIGNALS = {
  'sky.torn': 'Sepet dolunca ustaya yaklaşınca oynayan gök yırtılma sahnesi bitti',
  'sentinel.wrists': 'Taş Nöbetçi\'nin iki bileği de kırıldı',
  'drawing.matched': 'Gözlemevinde yarım çizim gökle üst üste getirildi',
  'windteeth.chimed': 'Üç çan yerdeki sırayla çalındı, aralarında yükselen akım açıldı',
  'windteeth.risen': 'Akıma binen oyuncu tepedeki halkadan geçti',
  'tide.returned': 'Fenerin ışığı Camsırt\'ın üstünde tutuldu, deniz döndü',
  'seal.drawn': 'Oyuncu son çizgiyi kendi eliyle çizdi',
  'rootlibrary.burned': 'Kök Ana dövüşünde ateş kullanıldı; adım beklemez, son sözünü seçer',
} as const;

/** Hikâyenin oyuna yolladığı işaretler. */
export const UNLOCKS = {
  'unlock.flight': 'Asa alındı: uçuş açılır',
  'unlock.spells': 'İlk büyüler açılır',
  'unlock.judgement': 'Yıldırım ve Göğün Hükmü açılır',
  'line.wind': 'Gökte rüzgâr çizgisi belirir',
  'line.root': 'Gökte kök çizgisi belirir',
  'line.frost': 'Gökte ayaz çizgisi belirir',
  'sky.complete': 'Çember kapandı: afiş ve serbest gezinti',
} as const;

export type Flag = keyof typeof SIGNALS | keyof typeof UNLOCKS;
export type QuestId = 'herbs' | 'spark' | 'sentinel' | 'drawing' | 'wind' | 'root' | 'frost' | 'tide' | 'heart';
export type LineId = 'wind' | 'root' | 'frost';
/** İlk gerektiğinde bir kez gösterilen tuş dersleri. */
export type Lesson = 'move' | 'goal' | 'talk' | 'take' | 'fly' | 'steer' | 'breath' | 'spent' | 'cast' | 'hold' | 'strike' | 'swap';

/** `defeat.target` yaratığın tür adıdır; aynı türden birden çok varsa sıra eki atılarak yollanır. */
export type Trigger =
  | { on: 'region'; region: RegionId }
  | { on: 'talk'; npc: string }
  | { on: 'defeat'; target: string; count?: number }
  | { on: 'collect'; item: string; count?: number }
  | { on: 'flag'; flag: Flag };

export type StoryEvent =
  | { on: 'region'; region: RegionId }
  | { on: 'talk'; npc: string }
  | { on: 'defeat'; target: string }
  | { on: 'collect'; item: string }
  | { on: 'flag'; flag: Flag }
  | { on: 'choose'; choice: ChoiceId; option: string };

/** Oyuncunun seçtikleri. Hikâyenin gidişini değil, sözlerini değiştirir; hiçbiri doğru değildir. */
export interface Choices { letters?: 'read' | 'sealed'; answer?: 'anger' | 'hurt' | 'mercy' }
export type ChoiceId = keyof Choices;

export interface Step {
  goal: Localized; when: Trigger; /** Sayılan adımda sona kalan tek için hedef cümlesi. */ last?: Localized;
  /** Adım bitince söylenen; `{letters}` yerine seçim gelir. */ say?: string;
  /** Hemen ardından söylenen. */ more?: string;
  /** Sonunda oyuncuya sorulan. */ asks?: ChoiceId;
  sets?: Flag[];
}
export interface Quest {
  id: QuestId; title: Localized; region: RegionId;
  /** Hepsi bitince görev başlar. */ after: QuestId[];
  /** Görev başlarken oynar. */ intro?: string;
  steps: Step[];
}

export interface Line { who: string; text: Localized }
/** En çok 3 satır. */
export type Dialogue = Line[];

export type People = 'human' | 'wavear' | 'longlived' | 'stonehorn' | 'embereye';
export interface Routine {
  /** Başlangıç saati, 0..24. Sonraki dilime kadar sürer. */ from: number;
  /** Dünya modülünün konum çapası. */ spot: string;
  doing: Localized;
}
export interface Npc {
  id: string; name: string; people: People; job: Localized; region: RegionId; home: Localized;
  routine: Routine[];
  barks: [Localized, Localized];
  /** Gök tamamlandıktan sonra. */ after: Localized;
}

export interface Lore {
  id: string; kind: 'stone' | 'tale'; region: RegionId; title: Localized; place: Localized; lines: Localized[];
}

/** Kayda düz JSON olarak yazılır. */
export interface StoryState extends Choices {
  /** Kazanılma sırasıyla. */ flags: Flag[];
  step: Partial<Record<QuestId, number>>;
  count: Partial<Record<QuestId, number>>;
  region: RegionId | null;
  seen: RegionId[];
  found: string[];
  talks: Record<string, number>;
  tracked: QuestId | null;
}

export type Cue =
  | { type: 'dialogue'; id: string }
  /** Son konuşmanın sonunda sorulur. */ | { type: 'choice'; id: ChoiceId }
  /** Oyunu duraklatmayan konuşma. */ | { type: 'murmur'; id: string }
  | { type: 'bark'; npc: string; text: Localized }
  | { type: 'lore'; id: string }
  | { type: 'flag'; flag: Flag }
  | { type: 'quest'; id: QuestId; phase: 'start' | 'done' };

export const t = (tr: string, en: string): Localized => ({ tr, en });
export const say = (who: string, tr: string, en: string): Line => ({ who, text: { tr, en } });
