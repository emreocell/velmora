/** Takım ekranlarının oyundan gördüğü ve istediği. */
import type { Localized } from '../../contracts';
import type { Screen } from '../../ui';
import type { Bout } from '../bout';
import type { Gear, Plan } from '../protocol';
import type { Side } from '../rules';
import type { TeamSession } from '../session';
import { ROBOT } from './text';

export interface Profile { name: string; gear: Gear; /** Açtığım odaların düzeni. */ plan: Plan }
export interface Front {
  readonly session: TeamSession;
  /** Oyun kurulana dek boş. */ readonly bout: Bout | null;
  /** Arena ya da gövdeler kuruluyor. */ readonly moving: boolean;
  readonly profile: Profile;
  /** Arkadaşın bağlantısıyla gelen kod. */ readonly invited: string;
  link(code: string): string;
  /** Ad ya da donanım değişti: saklanır, giyilir. */ keep(): void;
  /** Düzen değişti: saklanır, odayı kuran bensem odaya gider. */ arrange(plan: Plan): void;
  /** Yazı soldan ekranın bu payını kaplar; kahramanlar gerisinde durur. */ clear(text: number): void;
  home(): void;
}
/** Kendi ekranları; ortak `Screen` türüne eklenmeden onun yerine geçer. */
export const TEAM = { entry: 'takim' as Screen, room: 'takim-oda' as Screen, end: 'takim-son' as Screen };
/** Takımların yazı ve çizgi rengi; pelerin boyasıyla aynı sıra (`bodies.ts`). */
export const TEAM_COLOR: readonly [string, string] = ['#c3a2f7', '#f2c65a'];
export const other = (side: Side): Side => (side === 0 ? 1 : 0);
export const clock = (left: number): string => { const s = Math.max(0, Math.ceil(left)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Koltuktakinin ekrandaki adı; robotlar koltuk sırasıyla numaralanır. */
export const nameOf = (name: string, seat: number, text: (l: Localized) => string): string => name || `${text(ROBOT)} ${seat + 1}`;
