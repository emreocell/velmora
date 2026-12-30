/** İki uçlu oyunların ortak biçim denetimi: sayı, sözcük, ad, oda kodu ve iletinin damgası. */

/** Karışan harfler yok: I, L, O, Q, U ve rakamlar. */
export const LETTERS = 'ABCDEFGHJKMNPRSTVWXYZ';
export const CODE_LENGTH = 5;
export const NAME_LENGTH = 12;
/** Saatlerin ve sayaçların tavanı. */
export const LONG = 1e7;
export type Triple = [number, number, number];

export const num = (x: unknown, most: number): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= most;
export const whole = (x: unknown, most: number): x is number => num(x, most) && Number.isInteger(x) && x >= 0;
export const triple = (x: unknown, most: number): x is Triple => Array.isArray(x) && x.length === 3 && x.every((v) => num(v, most));
export const word = (x: unknown, most: number): x is string => typeof x === 'string' && x.length <= most && /^[a-z0-9_-]*$/i.test(x);
export const oneOf = (x: unknown, list: readonly string[]): boolean => typeof x === 'string' && list.includes(x);

/** Harf, rakam, boşluk, nokta, kesme, tire kalır; ötekiler silinir. Ekrana her zaman metin olarak basılır. */
export const cleanName = (raw: string): string => [...raw.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_LENGTH).join('').trim();
export const cleanCode = (raw: string): string => [...raw.toUpperCase()].filter((c) => LETTERS.includes(c)).slice(0, CODE_LENGTH).join('');
export const isCode = (x: string): boolean => x.length === CODE_LENGTH && cleanCode(x) === x;

export interface Stamp { line: number; seq: number; epoch: number }
export const stamped = (m: Partial<Stamp>): m is Stamp => whole(m.line, LONG) && whole(m.seq, LONG) && whole(m.epoch, LONG);

export type Checks<M extends { k: string }> = { [K in M['k']]: (m: Record<string, unknown>) => M | null };
/** Bilinmeyen alanlar atılır; bozuk ya da iri ileti null döner. */
export function read<M extends { k: string }>(text: string, most: number, checks: Checks<M>): (M & Partial<Stamp>) | null {
  if (text.length > most) return null;
  let raw: unknown; try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { k } = raw as { k?: unknown };
  const msg = typeof k === 'string' && Object.hasOwn(checks, k) ? checks[k as M['k']](raw as Record<string, unknown>) : null;
  const stamp = raw as Partial<Stamp>;
  if (msg && stamped(stamp)) return Object.assign(msg, { line: stamp.line, seq: stamp.seq, epoch: stamp.epoch });
  return msg;
}
