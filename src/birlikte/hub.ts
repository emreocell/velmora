/** Birlikte'nin sunucudaki kapısı: ortak kapı, odası, koruyucunun ini ve oda sınırı. */
import { LETTERS } from '../net/check';
import { Gate, SHUT } from '../net/hub';
import { ASIDE } from './balance';
import { VERSION, parseClient, type ClientMsg } from './protocol';
import { Room, type Den } from './room';

export type CoopHub = Gate<ClientMsg>;
/** `random` 0..1, `clock` saniye; `den` yeni odanın ini. */
export function coopHub(random: () => number, clock: () => number, most: number, den: (seed: number) => Den): CoopHub {
  const hub: CoopHub = new Gate(random, clock, { version: VERSION, parse: parseClient, open: (code, seed, now, m) => { if (hub.size.rooms >= most) return SHUT; const own = den(seed); return new Room(code, seed, now, own, m.k === 'join' ? m.kind : undefined, own); } }, LETTERS.replace(ASIDE, ''));
  return hub;
}
