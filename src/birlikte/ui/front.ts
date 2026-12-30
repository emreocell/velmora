/** Birlikte ekranlarının oyundan gördüğü ve istediği. */
import type { Screen } from '../../ui';
import type { Bout } from '../bout';
import type { Gear, Kind, Seat } from '../protocol';
import type { CoopSession } from '../session';

export interface Profile { name: string; gear: Gear; /** Açtığım odaların koruyucusu. */ kind: Kind }
export interface Front {
  readonly session: CoopSession;
  /** Oyun kurulana dek boş. */ readonly bout: Bout | null;
  readonly profile: Profile;
  /** Arkadaşın bağlantısıyla gelen kod. */ readonly invited: string;
  /** Düşüp izleyenin baktığı koltuk; izlemiyorsa -1. */ readonly watching: Seat | -1;
  link(code: string): string;
  /** Ad ya da donanım değişti: saklanır, giyilir. */ keep(): void;
  /** Odayı kuran koruyucuyu değiştirdi. */ choose(kind: Kind): void;
  /** Yazı soldan ekranın bu payını kaplar; kahramanlar gerisinde durur. */ clear(text: number): void;
  home(): void;
}
/** Kendi ekranları; ortak `Screen` türüne eklenmeden onun yerine geçer. */
export const COOP = { entry: 'birlikte' as Screen, room: 'birlikte-oda' as Screen, end: 'birlikte-son' as Screen };
/** Koltukların rengi: pelerinle aynı sıra. */
export const CREW = ['#9fd3c0', '#f08f7f', '#f2c65a', '#c3a2f7'] as const;
export const clock = (seconds: number): string => { const s = Math.max(0, Math.round(seconds)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
