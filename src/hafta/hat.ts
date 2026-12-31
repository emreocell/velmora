import { cleanName, NAME_LENGTH } from '../net/check';
import type { Challenge } from './kural';

export const PATH = '/hat/hafta', LIMIT = 16;
export interface Entry extends Challenge { name: string; player: string }
export interface Ticket { id: string; at: number; proof: string }
export interface Score { id: string; name: string; ms: number }
export interface List { now: number; top: Score[]; previous: Score[] }
export const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v);
export function isTicket(v: unknown): v is Ticket {
  const t = v as Partial<Ticket> | null;
  return !!t && uuid(t.id) && Number.isSafeInteger(t.at) && typeof t.proof === 'string' && /^[a-f0-9]{64}$/.test(t.proof);
}

/** Oda adı 12, liste adı 16 harf. Boşlukları sözcükler arasında koru. */
export function listName(raw: string): string {
  const name = [...raw.normalize('NFC').split(' ').map(word => {
    const letters = [...word];
    return cleanName(letters.slice(0, NAME_LENGTH).join('')) + cleanName(letters.slice(NAME_LENGTH).join(''));
  }).filter(Boolean).join(' ')].slice(0, LIMIT).join('').trim();
  const flat = name.normalize('NFKD').toLowerCase().replace(/ı/g, 'i').replace(/[^a-z]/g, '');
  return !/[\p{L}\p{N}]/u.test(name) || /siktir|amk|amina[kq]|orospu|yarrak|picoglu|fuck|shit|bitch|cunt|asshole/.test(flat) ? '' : name;
}
