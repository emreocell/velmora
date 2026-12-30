/** İki buluşma yolunu birleştirir: kendi noktamız ve yedekte Trystero. Ev sahibi ikisinde de bekler; konuk önce bizimkini dener,
 *  olmazsa ötekini de açar ve ilk kurulan kazanır. Ev sahibi bir hattı ancak ilk sözünü duyunca kabul eder: konuğun bıraktığı
 *  hat hiç konuşmaz, aynı kişi iki yoldan iki kez alınmaz. */
import { relays } from './ice';
import * as meet from './meet';
import * as peer from './peer';
import { DUEL_TABLE, type Failure, type PeerLink, type Table } from './queue';

export type { Status } from './meet';
export type { Failure, Table } from './queue';
export { DUEL_TABLE } from './queue';

/** Bizim yol bu sürede kurulmazsa yedek de açılır, ms. */
export const FALLBACK_MS = 7000;
/** Bu süredir ses vermeyen hat ölmüş olabilir, ms. */
const ALIVE_MS = 3000;

type Path = (code: string, accept: (link: PeerLink) => void, failed: (why: Failure) => void, table: Table) => () => void;
export type Connect = (code: string, accept: (link: PeerLink) => void, failed: (why: Failure) => void, table?: Table, status?: (status: meet.Status) => void) => () => void;

export function pair(ours: typeof meet.connect, spare: Path): Connect {
  return (code, accept, failed, table = DUEL_TABLE, status) => {
    const role = table.seat ?? table.star;
    // Kim ev sahibi bilinmeden kendi noktamız kullanılamaz.
    if (!role) return spare(code, accept, failed, table);
    let stopped = false, stopOurs = (): void => {}, stopSpare: (() => void) | undefined, fallback: ReturnType<typeof setTimeout> | undefined;

    if (role === 'host') {
      const people = new Set<PeerLink>(), live = (): PeerLink[] => [...people].filter((l) => l.open);
      let oursDown = false;
      const hold = (link: PeerLink): void => {
        let taken = false;
        link.listen({
          message: (text) => {
            if (taken || stopped) return;
            taken = true;
            // Aynı kişi yeniden geldiyse eski hattı kapanır.
            for (const old of people) { if (old.id === link.id && old !== link) old.close(); if (!old.open) people.delete(old); }
            if (live().length >= table.most - 1) { link.close(); return; }
            people.add(link); accept(link); link.receive(text);
          },
          close: () => {},
        });
      };
      const admit = (kim: string): meet.Admission => {
        const others = live().filter((l) => l.id !== kim);
        if (others.length < table.most - 1) return 'yes';
        return others.every((l) => performance.now() - l.heardAt < ALIVE_MS) ? 'full' : 'later';
      };
      stopOurs = ours(code, hold, () => {}, table, { admit, status, down: () => { oursDown = true; } });
      // Bizim yol ayaktayken yedeğin arızası odayı kapatmaz.
      stopSpare = spare(code, hold, (why) => { if (why === 'full' || oursDown) failed(why); }, table);
    } else {
      let winner: 'ours' | 'spare' | undefined, oursDead = false, spareDead = false;
      const stop = (): void => { stopped = true; clearTimeout(fallback); stopOurs(); stopSpare?.(); };
      const take = (from: 'ours' | 'spare') => (link: PeerLink): void => {
        if (stopped || (winner && winner !== from)) { link.close(); return; }
        winner = from; clearTimeout(fallback);
        if (from === 'ours') stopSpare?.(); else stopOurs();
        accept(link);
      };
      const lose = (from: 'ours' | 'spare') => (why: Failure): void => {
        if (stopped || (winner && winner !== from)) return;
        if (why === 'full') { stop(); failed('full'); return; }
        if (from === 'ours') { oursDead = true; tryBoth(); } else spareDead = true;
        if (oursDead && spareDead) { stop(); failed('peer-connect-failed'); }
      };
      const tryBoth = (): void => { if (!stopped && !winner) stopSpare ??= spare(code, take('spare'), lose('spare'), table); };
      fallback = setTimeout(tryBoth, FALLBACK_MS);
      stopOurs = ours(code, take('ours'), lose('ours'), table, { status, down: tryBoth });
    }
    return () => { if (stopped) return; stopped = true; clearTimeout(fallback); stopOurs(); stopSpare?.(); };
  };
}

export const connect: Connect = pair(meet.connect, peer.connect);

/** Yükleme sürerken çağrılır. Tarayıcı ilk bağlantı nesnesinde ağ katmanını kurar ve sayfayı 1 sn'yi aşkın dondurur; sonrakiler 1-2 ms. Aktarıcı bilgisi de hazır durur. */
export function warm(): void {
  try { new RTCPeerConnection().close(); } catch { /* yoksa bağlanırken söylenir */ }
  void relays();
}
