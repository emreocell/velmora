/** Sınama dünyası: gerçek salon, gerçek hakem ve gerçek oturumlar; hatlar bellekte. Hakem, doğrudan bağlantıdaki gibi açanın yanındadır. */
import { createRng } from '../../core/rng';
import type { Link } from '../../net/link';
import type { Failure } from '../../net/queue';
import { PeerLink, type Pipe } from '../../net/queue';
import type { Connect } from '../../net/way';
import { SalonClient } from '../../salon/client';
import { MemoryHall } from '../../salon/memory';
import { openBlind } from '../open';
import { Session } from '../session';
import { Meetup } from '.';
import type { Seat } from './tour';

const STEP = 1 / 30;
type Listener = Parameters<Link['listen']>[0];

export class Person {
  readonly session: Session; readonly meet: Meetup; rings = 0; vowed = true;
  constructor(readonly name: string, world: World, tab?: { key: string; seat: Seat | null }) {
    const clock = (): number => world.now;
    this.session = new Session({ server: '', peers: async () => ({ connect: world.connect }), dial: () => { throw new Error('sunucu yok'); }, clock, rng: world.rng.fork(name), rival: (client, c) => openBlind({ client, clock: c }) });
    this.session.client.events = this.session.heard;
    this.meet = new Meetup({ salon: new SalonClient({ name, url: '', dial: world.hall.dial, ...(tab && { key: tab.key }) }), session: this.session, clock, name: () => name, ring: () => { this.rings++; }, vowed: () => this.vowed, vow: () => { this.vowed = true; } });
    this.meet.tour.seat = tab?.seat ?? null; this.meet.salon.connect();
  }
}

export class World {
  now = 100;
  readonly rng = createRng(7);
  readonly hall = new MemoryHall(() => this.now, () => this.rng.next());
  readonly people: Person[] = [];
  /** Buluşma noktası: kod başına bekleyen ev sahibi. */ private readonly hosts = new Map<string, (link: PeerLink) => void>();
  /** Hatlar kurulamıyor. */ blocked = false; /** Hatlar ne kuruluyor ne de düşüyor. */ stalled = false;

  add(name: string, tab?: { key: string; seat: Seat | null }): Person { const p = new Person(name, this, tab); this.people.push(p); return p; }
  /** Sayfa yenilendi: aynı anahtarla yeni kişi. */
  reload(p: Person): Person {
    const tab = { key: p.meet.salon.key, seat: p.meet.pack() }; this.people.splice(this.people.indexOf(p), 1);
    p.meet.salon.close(); p.session.leave = () => {}; (p.session as unknown as { disconnect?: () => void }).disconnect?.(); return this.add(p.name, tab);
  }

  readonly connect: Connect = (code, accept, failed: (why: Failure) => void, table, status) => {
    const links: PeerLink[] = [], role = table?.seat ?? table?.star; let stopped = false;
    if (role === 'host') this.hosts.set(code, (link) => { links.push(link); accept(link); });
    else {
      const host = this.hosts.get(code); status?.(host ? 'hat-kuruluyor' : 'ev-yok');
      if (this.stalled) return () => { stopped = true; };
      if (this.blocked || !host) queueMicrotask(() => { if (!stopped) failed('peer-connect-failed'); });
      else { const [mine, his] = duplex(); links.push(mine); host(his); accept(mine); }
    }
    return () => { stopped = true; if (role === 'host') this.hosts.delete(code); for (const l of links) l.close(); };
  };

  /** Her adımda bekleyen sözler de işlensin diye iki tur beklenir. */
  async run(seconds: number, each?: () => void): Promise<void> {
    for (let k = 0; k < Math.round(seconds / STEP); k++) {
      this.now += STEP; this.hall.step();
      for (const { session, meet } of this.people) { meet.step(); session.step(STEP); session.client.update(session.now(), STEP); }
      each?.(); await Promise.resolve(); await Promise.resolve(); if (k % 4 === 0) await new Promise((done) => { setTimeout(done); });
    }
  }
  async until(done: () => boolean, limit = 60): Promise<void> { for (let t = 0; t < limit && !done(); t += STEP * 3) await this.run(STEP * 3); if (!done()) throw new Error('beklenen olmadı'); }
}

/** İki uçlu hat; söz sırayla gider, kapanış son sözden sonra duyulur. */
function duplex(): [PeerLink, PeerLink] {
  const ends: PeerLink[] = [], pipe = (to: number): Pipe => ({ send: async (text) => { ends[to]!.receive(text); }, ping: async () => 10, close: () => { ends[to]!.close(); } });
  ends.push(new PeerLink('a', pipe(1)), new PeerLink('b', pipe(0))); return ends as [PeerLink, PeerLink];
}
export type { Listener };
