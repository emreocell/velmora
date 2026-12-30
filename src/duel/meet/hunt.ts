/** Rakip bul: sırada bekle, istersen robotla ısın, eşleşince odada buluş. */
import type { Refusal } from '../../salon/protocol';
import type { Trouble } from '../session';
import { USUAL } from '../terms';
import type { Desk } from './desk';

/** Isınan oyuncuya haber verilir, robot maçı bu kadar sonra bırakılır, sn. */
export const NOTICE = 3;

export class Hunt {
  /** `wait` sırada, `called` rakip bulundu, `going` odada buluşuluyor. */ state: 'off' | 'wait' | 'called' | 'going' = 'off';
  foe = '';
  trouble: Trouble | Refusal | null = null;
  /** Robot maçı kuruluyor; ilk geri sayıma dek hazırlık ekranı açılmaz. */ settling = false;
  private since = 0; private goAt = 0; private now = 0; private hosted = false;

  constructor(private readonly desk: Desk) {}

  /** Bekleyen süre ve ısınmanın bitişine kalan, sn. */
  get seconds(): number { return this.now - this.since; }
  get left(): number { return Math.max(0, this.goAt - this.now); }

  begin(): void {
    const { salon, session } = this.desk; session.leave(); salon.find();
    this.state = 'wait'; this.since = this.now = this.desk.clock(); this.trouble = null; this.settling = false;
  }
  stop(): void { if (this.state === 'off') return; const { salon, session } = this.desk; this.state = 'off'; this.settling = false; salon.cancel(); session.leave(); }
  /** Beklerken robotla ısınma. */
  warm(): void { const { session, name } = this.desk; if (this.state !== 'wait' || session.practice) return; this.settling = true; void session.spar(name(), USUAL); }

  /** İki rakip odada buluşunca true döner. */
  step(): boolean {
    this.now = this.desk.clock(); if (this.state === 'off') return false;
    const { salon, session } = this.desk, { find } = salon.view; this.settle();
    // Buluşma tamamlanınca salonun ne dediğine bakılmaz.
    if (this.state === 'going' && session.client.rival) { this.state = 'off'; salon.arrived(); return true; }
    if (find === null) { this.fail(salon.view.error?.why ?? 'timeout'); return false; }
    if (find === 'waiting') {
      // Karşıdaki vazgeçti ya da gelemedi: sıranın başındayız. Salonla hat kopuksa kurulan bağlantı bozulmaz.
      if (this.state === 'going' && salon.view.status === 'on') session.leave();
      if (this.state === 'called' || salon.view.status === 'on') this.state = 'wait';
      return false;
    }
    if (this.state === 'wait') { this.state = 'called'; this.foe = find.foe; this.goAt = this.now + (session.practice ? NOTICE : 0); this.desk.ring(); }
    if (this.state === 'called' && this.now >= this.goAt) {
      this.state = 'going'; this.hosted = this.settling = false;
      if (find.side === 'host') session.open(this.desk.name(), USUAL); else session.enter(find.code, this.desk.name());
    }
    if (this.state !== 'going') return false;
    const { client, trouble } = session; if (trouble) { salon.cancel(); this.fail(trouble); return false; }
    if (find.side === 'host' && client.inRoom && !this.hosted) { this.hosted = true; salon.hosted(client.code); }
    return false;
  }

  private settle(): void {
    if (!this.settling) return; const { session, session: { client } } = this.desk;
    if (client.view.phase !== 'lobby') this.settling = false; else if (session.practice && client.rival && !client.ready) session.wear(client.gear, true);
  }
  private fail(why: Trouble | Refusal): void { this.desk.session.leave(); this.state = 'off'; this.settling = false; this.trouble = why; }
}
