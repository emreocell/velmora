/** Takım oyununun bütün sayıları. Vuruşların hasarı ve dengesi düellonunkidir (`src/duel/balance.ts`). */
export const TEAM = {
  /** Geri sayım ve dövüşün en uzun süresi, sn. */ count: 3, fight: 240,
  /** Durum değişmese de bu aralıkla yeniden duyurulur, sn. */ repeat: 1,
} as const;
/** Takım dövüşünü alan düşürme sayısı: oda büyüdükçe daha çok kişi düşer. */
export const FALLS: Record<4 | 6, number> = { 4: 8, 6: 12 };
/** Mühür: çemberin yarıçapı ve ayağın yerden en çok yüksekliği (m), saniyede puan ve maçı alan puan. */
export const SEAL = { radius: 5, high: 2.2, perSecond: 2, points: 100 } as const;
/** Dönüş, sn: düşenin beklemesi, geç gelenin beklemesi, doğunca vurulmadığı süre; ve ilk yerin doğuşa en çok uzaklığı, m. */
export const RETURN = { dovus: 5, muhur: 6, late: 3, safe: 1.5, near: 2.5 } as const;
/** Bir atış ilk değdiğine tam, sonrakilere bu payla vurur. */
export const SPREAD = 0.6;
/** Kopanın koltuğu bu kadar saklanır, sn. */
export const KEEP_SEAT = 60;
/** Duruş paketinin aralığı (sn); bundan uzak bedenler (m) kaç pakette bir gider. */
export const SEND = { every: 1 / 20, far: 30, farther: 50, farIn: 2, fartherIn: 4 } as const;
/** Bir sunucudaki en çok takım odası. */
export const MOST_ROOMS = 40;
