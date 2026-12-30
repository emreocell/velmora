/** Bu genişliğin altında (CSS pikseli) yerleşim dikey telefona göredir. */
export const NARROW = 700;
/** "Büyük" yazı ayarının çarpanı; ui.css'teki `.ui.big` ile aynıdır. */
const BIG_TEXT = 1.2;
export type TextSize = 'normal' | 'large';
/** Tuvale ve satır kesmeye giren yazı çarpanı: büyük ekranda ve "büyük" ayarında büyür. */
export const textScale = (k: number, size?: TextSize): number => Math.max(1, k) * (size === 'large' ? BIG_TEXT : 1);
