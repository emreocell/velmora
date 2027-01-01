import type { Rng } from '../contracts';
import { Host as Shared } from '../net/host';
import { Hub } from './hub';
import type { ClientMsg } from './protocol';

/** Düellonun ev sahibi: tek konuk; turnuva maçında `crowd` kadar izleyen de sığar. */
export class Host extends Shared<ClientMsg> {
  constructor(rng: Rng, clock: () => number, crowd = 0) { super(new Hub(() => rng.next(), clock), clock, 1 + crowd); }
}
