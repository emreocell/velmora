/** Yedi Çizgi'nin kesikleri: ekrandaki eğim (rad), derinlik, yana kayma, orta yükseklik, boy (m). Aynı noktada kesişmezler. */
export const LINES = [
  { tilt: 0.42, depth: 0.8, side: -1.9, high: 2.7, length: 10 }, { tilt: -0.72, depth: -0.8, side: 2.2, high: 2.9, length: 9 }, { tilt: 0.05, depth: 2, side: 0.6, high: 1.2, length: 13 },
  { tilt: 1.3, depth: -0.4, side: 3, high: 3.4, length: 7.5 }, { tilt: -1.12, depth: 1.2, side: -2.8, high: 3.2, length: 8 }, { tilt: -0.16, depth: -1.8, side: -0.6, high: 4.4, length: 12 }, { tilt: 0.7, depth: 0.2, side: 0.4, high: 2.2, length: 14 },
] as const;
