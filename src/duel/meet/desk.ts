import type { SalonClient } from '../../salon/client';
import type { Session } from '../session';

/** Salonla oturumu buluşturan yolların ortak eli. */
export interface Desk {
  readonly salon: SalonClient; readonly session: Session;
  /** Saniye. */ clock(): number;
  /** Yazılan ad; boşsa herkese verilen. */ name(): string;
  /** Rakip bulundu: ses ve sekme başlığı. */ ring(): void;
}
