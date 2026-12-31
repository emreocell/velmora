/** Açık odalar: kendi odamı listeye koymak ve listeden birine girmek. */
import type { JoinTrouble } from '../../salon/client';
import type { Trouble } from '../session';
import type { Desk } from './desk';

/** Listede seçilen oda ve onun satırında söylenen. */
export interface Picked { id: string; locked: boolean; state: 'open' | 'asking' | 'entering' | JoinTrouble | Trouble; /** `wait` hâlinin bittiği an, sn. */ until: number }

export class Shelf {
  /** Odam listede; açanın isteği. */ on = false;
  password = '';
  picked: Picked | null = null;
  private said = ''; private taken = 1;

  constructor(private readonly desk: Desk) {}

  show(on: boolean, password = ''): void { this.on = on; this.password = password; this.desk.salon.view.error = null; }
  /** Şifre sorulacak satır; boş verilirse kapanır. */
  pick(id: string | null, locked = false): void { this.picked = id === null ? null : { id, locked, state: 'open', until: 0 }; }
  /** Yeniden denemeye kalan, sn. */ get waitLeft(): number { return Math.ceil(Math.max(0, (this.picked?.until ?? 0) - this.desk.clock())); }

  async join(id: string, password?: string): Promise<void> {
    const { salon, session, name, clock } = this.desk, mine: Picked = this.picked = { id, locked: password !== undefined, state: 'asking', until: 0 };
    try { const code = await salon.join(id, password); if (this.picked !== mine) return; mine.state = 'entering'; session.enter(code, name()); }
    catch (why) { mine.state = why as JoinTrouble; mine.until = clock() + (salon.view.error?.wait ?? 0); }
  }

  /** `mine`: bulunduğum oda arkadaş odası ve onu ben açtım. */
  step(mine: boolean): void {
    const { salon, session, session: { client } } = this.desk, { picked } = this;
    if (picked?.state === 'entering' && session.trouble) picked.state = session.trouble;
    if (picked?.state === 'entering' && client.inRoom) this.picked = null;
    if (picked?.state === 'wait' && this.desk.clock() >= picked.until) picked.state = 'open';
    if (!mine) { this.on = false; this.password = ''; }
    // Salon ilanı almadıysa anahtar kendi kapanır.
    if (this.on && this.said && salon.view.error?.why === 'busy') this.on = false;
    const { terms } = client, said = mine && this.on ? `${client.code}|${terms.arena}${terms.arms}${terms.fly}${terms.life}${terms.wins}|${this.password}` : '';
    if (said !== this.said) {
      this.said = said; this.taken = 1;
      if (said) salon.announce(client.code, terms, this.password || undefined); else salon.retract();
    }
    const taken = client.rival?.present || client.view.phase !== 'lobby' ? 2 : 1;
    if (said && taken !== this.taken) { this.taken = taken; salon.seats(taken); }
  }
}
