import type { Vector3 } from 'three';
import type { Combatant, GameContext, Localized } from '../contracts';
import { VOICES } from '../story/npcs';

/** Oyunun yaratıktan beklediği. `combat:hit` ve `combat:death` olaylarını kendi `hit`i yayar; kaydı oyun tutar. */
export interface Foe extends Combatant {
  readonly kind: string;
  /** Yalnız belli noktadan vurulabiliyorsa şu an açık olanlar. */ readonly weakPoints?: readonly Vector3[];
  /** Hazırladığı vuruşa kalan süre, sn; robot oyuncu işareti buradan okur. */ readonly impending?: number;
  /** Modeli hâlâ yükleniyor. */ readonly loading?: boolean;
  /** Ölüm gösterisi de bitti; sahneden kaldırılabilir. */ readonly gone: boolean;
  /** `awake` değilse saldırmaz: konuşma, sahne, uzak oyuncu. */ step(dt: number, time: number, awake: boolean): void;
  /** Oyuncu düşünce ya da arenayı bırakınca: yerine döner, canı dolar. */ reset(): void;
  dispose(): void;
}
export interface SpawnOrder {
  kind: string; at: Vector3; yaw: number; seed: number;
  /** Taş Nöbetçi: bilekleri önceki oyunda kırılmıştı. */ opened: boolean;
  /** Dövüşü bitmiş koruyucu: yerinde dinlenir. */ calmed?: boolean;
  /** Seçkinin yanındaki küçük: iki üç vuruşluk. */ frail?: boolean;
  /** Seçkinin canı ve hasarı: oyuncunun ulaştığı güce göre katlar. */ power?: { heft: number; force: number };
  /** Yeniden doğan koruyucunun basamağı; hikâyede yoktur. */ tier?: number;
}
/** `creatures/` bunu uygular. Tanımadığı tür için null döner, yerine sade bir gölge doğar. */
export interface Spawner { spawn(ctx: GameContext, o: SpawnOrder): Foe | null }

/** Koruyucular ve kendi sesleri. Listede olmayan tür küçük yaratıktır. */
const GUARDIAN_VOICE: Record<string, string> = {
  'stone-sentinel': 'sentinel', 'cliff-crane': 'crane', 'root-mother': 'rootmother', 'frost-stag': 'stag', 'last-guardian-storm': 'dragon', 'last-guardian-crown': 'dragon',
};
export const guardianName = (kind: string): Localized | null => VOICES[GUARDIAN_VOICE[kind] ?? ''] ?? null;
