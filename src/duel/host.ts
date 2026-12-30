import type { Rng } from '../contracts';
import { Host as Shared } from '../net/host';
import { Hub } from './hub';
import type { ClientMsg } from './protocol';

/** Düellonun ev sahibi: tek konuk. */
export class Host extends Shared<ClientMsg> {
  constructor(rng: Rng, clock: () => number) { super(new Hub(() => rng.next(), clock), clock); }
}
