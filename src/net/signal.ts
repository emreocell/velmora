/** Kendi buluşma noktamızın iletileri: yalnız SDP ve ICE adayı taşınır. Tarayıcı da Worker da bu dosyayı kullanır. */
export const MEET_PATH = '/hat/oda';
export const MOST_SIGNAL = 16 * 1024;
/** `kupa`: turnuva maçı, rakipten başka izleyenler de gelir. */
export type Kind = 'duel' | 'kupa' | 'birlik';
export const KINDS: readonly Kind[] = ['duel', 'kupa', 'birlik'];
export type Role = 'ev' | 'konuk';
/** `dolu` ile kapanan ve yerine yenisi geçen hat bir daha aramaz. */
export const REPLACED = 4001, FULL = 4002;
export const GUESTS: Record<Kind, number> = { duel: 1, kupa: 7, birlik: 3 };

export interface Ice { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }
/** `n` denemenin adıdır: eski denemeden kalan söz yenisine karışmaz. */
export type Data = { n: string } & ({ type: 'offer' | 'answer'; sdp: string } | { ice: Ice });
/** Tarayıcıdan Worker'a. Ev sahibi kime söylediğini `to` ile belirtir. */
export type Up = { k: 'sinyal'; to?: string; data: Data } | { k: 'dolu'; to: string };
/** Worker'dan tarayıcıya. */
export type Down = { k: 'ev'; here: boolean } | { k: 'sinyal'; from: string; data: Data } | { k: 'dolu' };

/** Sınırların sayıldığı ağ: IPv6'da bir ev /64'ün tamamına sahiptir, her istekte başka adresle gelebilir. */
export function networkOf(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.toLowerCase().split('::'), left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

export const isKim = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9]{8,32}$/i.test(x);
const short = (x: unknown): boolean => x === null || (typeof x === 'string' && x.length <= 64);
function data(x: unknown): Data | null {
  const d = x as Record<string, unknown> | null;
  if (!d || typeof d !== 'object' || !isKim(d.n)) return null;
  if ((d.type === 'offer' || d.type === 'answer') && typeof d.sdp === 'string') return { n: d.n, type: d.type, sdp: d.sdp };
  const ice = d.ice as Ice | null;
  return ice && typeof ice === 'object' && typeof ice.candidate === 'string' && short(ice.sdpMid) && (ice.sdpMLineIndex === null || Number.isInteger(ice.sdpMLineIndex))
    ? { n: d.n, ice: { candidate: ice.candidate, sdpMid: ice.sdpMid, sdpMLineIndex: ice.sdpMLineIndex } } : null;
}
const object = (text: string): Record<string, unknown> | null => {
  if (text.length > MOST_SIGNAL) return null;
  try { const m = JSON.parse(text) as unknown; return m && typeof m === 'object' ? m as Record<string, unknown> : null; } catch { return null; }
};

export function parseUp(text: string): Up | null {
  const m = object(text); if (!m) return null;
  if (m.k === 'dolu') return isKim(m.to) ? { k: 'dolu', to: m.to } : null;
  const d = m.k === 'sinyal' ? data(m.data) : null;
  return d && (m.to === undefined || isKim(m.to)) ? { k: 'sinyal', ...(m.to !== undefined && { to: m.to as string }), data: d } : null;
}
export function parseDown(text: string): Down | null {
  const m = object(text); if (!m) return null;
  if (m.k === 'dolu') return { k: 'dolu' };
  if (m.k === 'ev') return typeof m.here === 'boolean' ? { k: 'ev', here: m.here } : null;
  const d = m.k === 'sinyal' && isKim(m.from) ? data(m.data) : null;
  return d ? { k: 'sinyal', from: m.from as string, data: d } : null;
}
