/** Yerleşimin ortak ölçüleri: karşılıklı ve yan yana duruş. */
import type { Seat } from '../rules';
import type { Spot } from './fields';

/** Hazırlıkta iki kahramanın arası (yarısı, m) ve hafif içe dönüşü. */
const SIDE = 0.95, INWARD = 0.22;
/** Merkezin iki yanında, `apart` uzaklıkta yüz yüze. */
export const across = (apart: number) => (seat: Seat): Spot => (seat === 0 ? { x: 0, z: apart, yaw: 0 } : { x: 0, z: -apart, yaw: Math.PI });
/** Yüzleri +z'ye dönük, yan yana. */
export const beside = (x: number, z: number) => (seat: Seat): Spot => { const s = seat === 0 ? -1 : 1; return { x: x + s * SIDE, z, yaw: Math.PI + s * INWARD }; };
