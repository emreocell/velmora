/** Takım oyununun kapısı: ortak kapı, takımın iletileri, odası ve oda sınırı. */
import { Gate, SHUT } from '../net/hub';
import { MOST_ROOMS } from './balance';
import { VERSION, parseClient, type ClientMsg } from './protocol';
import { Room } from './room';

export type TeamHub = Gate<ClientMsg>;
/** `random` 0..1, `clock` saniye. */
export function teamHub(random: () => number, clock: () => number, most = MOST_ROOMS): TeamHub {
  const hub: TeamHub = new Gate(random, clock, { version: VERSION, parse: parseClient, open: (code, seed, now, m) => (hub.size.rooms >= most ? SHUT : new Room(code, seed, now, m.k === 'join' ? m.plan : undefined)) });
  return hub;
}
