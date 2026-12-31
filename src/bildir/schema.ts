import { isStep, regions, valid } from '../olcum/schema';

export const WIDTH = 960, MAX_HEIGHT = 4096, MAX_IMAGE = 150000, MIN_TIME = 1500, MAX_TEXT = 600;
export const gameKinds = ['goruntu','takilma','ceviri','oneri','oteki'];
export const siteKinds = ['sikayet','oneri','hata','begendim'];

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const plain = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length <= max && !!v.trim() && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
const coord = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 10000;
function context(v: unknown): v is Record<string, unknown> {
  if (!record(v) || Object.keys(v).length !== 12) return false;
  const { x,y,z,bakis,bolge,adim,mod,kalite,fps,tarayici,kart,surum } = v;
  return coord(x) && coord(y) && coord(z) && Array.isArray(bakis) && bakis.length === 3
    && bakis.every(n => coord(n) && Math.abs(n) <= 1)
    && regions.some(r => r === bolge) && (adim === null || isStep(adim))
    && valid({ tur: 'acilis', mod, kalite, tarayici, kart, dil: 'tr', cihaz: 'telefon', ekran: 'orta' })
    && valid({ tur: 'kare', p50: fps, p5: 0 }) && typeof surum === 'string' && /^[\d.]{1,24}$/.test(surum);
}

export function parseNote(v: unknown) {
  if (!record(v)) return null;
  const { kaynak, tur, metin, web, ad, eposta, yer, resim } = v;
  if (web !== ''
    || !plain(metin,MAX_TEXT) || typeof tur !== 'string') return null;
  const common = ['kaynak','tur','metin','web'];
  if (kaynak === 'site' && siteKinds.includes(tur) && Object.keys(v).every(k => [...common,'ad','eposta'].includes(k))) {
    if (ad !== undefined && (!plain(ad,80) || /[\r\n]/.test(ad))) return null;
    if (eposta !== undefined && (!plain(eposta,254) || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(eposta))) return null;
    return { kaynak, tur, metin: metin.trim(), ad: ad?.trim() ?? null, eposta: eposta ?? null, yer: null, resim: undefined };
  }
  if (kaynak === 'oyun' && gameKinds.includes(tur) && context(yer)
    && Object.keys(v).every(k => [...common,'yer','resim'].includes(k))
    && (resim === undefined || typeof resim === 'string'))
    return { kaynak, tur, metin: metin.trim(), yer, resim, ad: null, eposta: null };
  return null;
}
