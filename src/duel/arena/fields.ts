/** Arenaların tablosu: ölçü, doğuş, tavan, soluk ve sahadaki katılar. Resim bilmez; bedeni süren uç da hakem de bunu okur. */
import type { Solid, Weapon } from '../../contracts';
import type { Deck } from '../../core/solids';
import type { Seat } from '../rules';
import type { ArenaId, Terms } from '../terms';
import { AVLU } from './avlu/field';
import { GOK } from './gok/field';
import { HALKA } from './halka/field';
import type { Sky } from './isles';
import { OVA } from './ova/field';

export interface Spot { x: number; z: number; yaw: number }
export interface Field {
  readonly id: ArenaId;
  /** Oyuncunun gidebildiği yarıçap ve uçuşun tavanı, m. */ readonly radius: number; readonly ceiling: number;
  /** Uçuşun soluğu, sn. */ readonly breath: number;
  /** Yerde geçen saniyenin kazandırdığı soluk, sn; verilmezse her zamanki. */ readonly regain?: number;
  /** Göğün saati, 0..24. */ readonly hour: number;
  /** Karşılıklı başlangıç yerleri. */ spawn(seat: Seat): Spot;
  /** Hazırlıkta yan yana durulan yer. */ meet(seat: Seat): Spot;
  /** Sahanın zemini, m. */ heightAt(x: number, z: number): number;
  /** Sahanın içindeki katılar: üstüne çıkılır, arkasına saklanılır. */ readonly solids: readonly Solid[];
  /** Yürünen eğri yüzeyler. */ readonly decks?: readonly Deck[];
  /** Taşınan silah sayısına göre silahın buradaki hasar katı; verilmeyen birdir. */ readonly might?: Partial<Record<Terms['arms'], Partial<Record<Weapon, number>>>>;
  /** Yüzen adalar: burada uçuş hep açıktır, düşeni bulut geri taşır. */ readonly sky?: Sky;
}

/** Vuruşun arenadaki katı. */
export const mightIn = ({ arena, arms }: Terms, weapon: Weapon | null | undefined): number => (weapon && FIELDS[arena].might?.[arms]?.[weapon]) || 1;

export const FIELDS: Readonly<Record<ArenaId, Field>> = { halka: HALKA, gok: GOK, avlu: AVLU, ova: OVA };
