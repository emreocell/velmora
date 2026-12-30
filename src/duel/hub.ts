/** Düellonun kapısı: ortak kapı, düellonun iletileri ve odasıyla. */
import { Gate, type House } from '../net/hub';
import { VERSION, parseClient, type ClientMsg } from './protocol';
import { Room } from './room';

export { HUB, type Door } from '../net/hub';

const HOUSE: House<ClientMsg> = { version: VERSION, parse: parseClient, open: (code, seed, now, m) => new Room(code, seed, now, m.k === 'join' ? m.terms : undefined) };

export class Hub extends Gate<ClientMsg> {
  constructor(random: () => number, clock: () => number) { super(random, clock, HOUSE); }
}
