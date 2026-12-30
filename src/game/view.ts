import type { Lang, Localized, Quality, Weapon } from '../contracts';
import type { Objective } from '../story/machine';
import type { Lesson, Line, LineId } from '../story/types';
import type { FoeMark, HitMark } from './foes';
import type { AgainView, Keeper } from './returns';
import type { GoalAt } from './goal';
import type { Talk } from './journey';
import type { MasteryView } from './mastery';
import type { SteedCue, StrideView } from './strides';
import type { SpotKind } from './things';

/** Kayda girer; uygulayan `app/`. */
export interface Settings { lang: Lang; quality: Quality; /** 0..1 */ music: number; effects: number; ambience: number; mouse: number; shake: boolean; reducedMotion: boolean; /** Uçuş soluk harcar; eksikse açıktır. */ tiring?: boolean; /** Küçük harita; dokunulmadıysa açık. */ minimap?: boolean; /** Hasar sayıları; dokunulmadıysa açık. */ numbers?: boolean; /** Basılı tutunca dünya yavaşlar; dokunulmadıysa açık. */ slowHold?: boolean; /** Değiştirilen tuşlar: iş → kod. */ keys?: Record<string, string>; /** Klavyeden öğrenilen harfler: kod → harf. */ keyNames?: Record<string, string>; /** Performans göstergesi; dokunulmadıysa kapalı. */ gauge?: 'off' | 'fps' | 'full' }
export interface Finale {
  /** Oyuncunun göğe çizdiği nokta dizisi; y aşağı. */ line: readonly { x: number; y: number }[];
  /** En çok kullanılan büyüler, `silah.element`, en çok dördü. */ spells: string[];
  /** Oyunda geçen saniye. */ seconds: number; firstLine: LineId | null; date: Date;
}
export interface GuardianView {
  name: Localized; /** 0..1 */ hp: number; /** Haritadaki yeri. */ x?: number; z?: number;
  /** Yeni aşamanın başladığı can payları. */ stages?: readonly number[] | undefined; /** Duruş 0..1; dolunca sendeler. */ poise?: number | undefined;
}
/**
 * Arayüze verilen tek nesne. `ui/` kendi modelini `GameFlow`a verirse alanlar doğrudan ona yazılır. Konuşmayı arayüz
 * bitirir: `talk`u null yapar ve `flow.talkDone` çağırır. `visited` hücrelerini harita boyar, oyun yalnız saklar.
 */
export interface GameView {
  /** Uçuş soluğu, 0..1; biterse `winded` yere inene ya da toparlanana dek sürer. */ breath: number; winded: boolean;
  hp: number; maxHp: number; mana: number; maxMana: number; weapon: Weapon;
  /** Ateş, Ayaz, Rüzgâr, Yıldırım; 1 yeni atıldı, 0 hazır. */ cooldowns: [number, number, number, number];
  affordable: [boolean, boolean, boolean, boolean];
  /** Süren dolum: yuva 0..3, saldırıda -1. `share` ikinci kademede 1'dir, `first` birinci kademenin yeridir; `stalled`: sıradaki kademeye mana yetmiyor; `locked`: nedeni ustalık. */
  load?: { slot: number; share: number; first: number; tier: 0 | 1 | 2; stalled: boolean; locked?: boolean } | null;
  /** Büyük Mühür dolumu 0..1 */ grand: number;
  combat: boolean;
  guardian: GuardianView | null;
  /** Yeniden doğan koruyucuların yerleri; son anı dövüşünün sonucu, okununca söner. */ keepers?: readonly Keeper[]; again?: AgainView | null;
  /** Fark etmiş, yaralı ya da kilitli düşmanlar ve son isabetler; isabetleri arayüz okuyup boşaltır. */ foes?: FoeMark[]; hits?: HitMark[];
  /** heading: 0 kuzey (-z), saat yönünde radyan. */ player: { x: number; y: number; z: number; heading: number };
  objective: Objective | null; goalAt: (Partial<GoalAt> & { x: number; z: number }) | null;
  /** Hedefi söyleyen son söz. */ said?: Line | null;
  talk: Talk | null; finale: Finale | null;
  visited: Uint8Array; settings: Settings;
  /** E tuşunun şu an yapacağı iş; `name` kişinin adıdır. */ prompt?: { kind: SpotKind; text: Localized; name: string | null } | null;
  /** Süren sahne ve ilerlemesi 0..1: gök yırtılması, çizim eşleme, son çizgi, fener. */ scene?: { kind: 'tear' | 'match' | 'draw' | 'lamp'; progress: number } | null;
  /** Nişan alınıyor; büyüler öğrenildi mi. */ aiming?: boolean; armed?: boolean;
  /** Kilitlenen düşmanın ekrandaki yeri, -1..1. */ lock?: { x: number; y: number } | null;
  /** Asa elde mi, üstünde mi; dokunmatik düğmeleri buna göre değişir. */ canFly?: boolean; flying?: boolean;
  /** Şu an gösterilecek tuş dersi. */ lesson?: Lesson | null; /** Adımda takılana ipucu. */ hint?: Localized | null;
  /** Basılı tutmanın yavaşlaması, 0..1. */ focus?: number;
  /** Elementlerin basamakları ve basamak anı. */ mastery?: MasteryView;
  /** Atın ve uçuşun basamakları; atı çağıran kapı ve ipucu. */ strides?: StrideView; steed?: SteedCue;
}

export const createView = (settings: Partial<Settings> = {}): GameView => ({
  breath: 1, winded: false, hp: 100, maxHp: 100, mana: 100, maxMana: 100, weapon: 'sword', cooldowns: [0, 0, 0, 0], affordable: [true, true, true, true], grand: 0, combat: false, guardian: null,
  player: { x: 0, y: 0, z: 0, heading: 0 }, objective: null, goalAt: null, talk: null, finale: null, visited: new Uint8Array(0),
  settings: { lang: 'tr', quality: 'high', music: 0.7, effects: 0.8, ambience: 0.8, mouse: 0.5, shake: true, reducedMotion: false, ...settings },
  prompt: null, scene: null, canFly: false, flying: false, lesson: null,
});
