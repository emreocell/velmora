/** Yedek buluşma yolu: Trystero. Asıl yol `meet.ts`, ikisini `way.ts` birleştirir. */
import { joinRoom } from 'trystero';
import { relays } from './ice';
import { DUEL_TABLE, PeerLink, type Failure, type Table } from './queue';

/** Buluşma sunucuları: kütüphanenin listesinden, iletiyi gerçekten taşıdığı denenenler. Kendi seçtiği beşliden biri kapalıydı. */
const RELAYS = ['no.str.cr', 'nostrelay.circum.space', 'nostr.azzamo.net', 'relay.primal.net', 'relay.snort.social', 'nostr.sathoarder.com', 'relay.guggero.org', 'relay.nostr.net'].map(host => `wss://${host}`);

export { PeerLink, type Failure } from './queue';

export function connect(code: string, accept: (link: PeerLink) => void, failed: (why: Failure) => void, table: Table = DUEL_TABLE): () => void {
  let left = false, leave = (): void => {};
  void relays().then(turnConfig => { if (!left) leave = meet(code, turnConfig, accept, failed, table); }).catch(() => { if (!left) failed('peer-connect-failed'); });
  return () => { if (left) return; left = true; leave(); };
}

/** Yıldızda konuk, ev sahibini bu sözden tanır. */
const HERE = 'ev';
/** Ev sahibinin vedası konuklara varsın diye odadan bu kadar sonra çıkılır, ms. */
const FAREWELL = 300;

function meet(code: string, turnConfig: RTCIceServer[], accept: (link: PeerLink) => void, failed: (why: Failure) => void, table: Table): () => void {
  const room = joinRoom({ appId: table.app, password: code, maxUsers: table.most, relayConfig: { urls: RELAYS }, turnConfig }, code);
  const action = room.makeAction<string>(table.channel), links = new Map<string, PeerLink>(), { star } = table;
  const guests = star === 'host' ? table.most - 1 : 1, live = (): number => { let n = 0; for (const l of links.values()) if (l.open) n++; return n; };
  let left = false;
  const meets = (id: string): void => {
    if (left || links.get(id)?.open || live() >= guests) return;
    const link = new PeerLink(id, { send: text => action.send(text, { target: id }), ping: () => room.ping(id) }); links.set(id, link); accept(link);
  };
  room.onPeerJoin(({ peerId }) => {
    if (left || star === 'guest') return;
    if (star) void action.send(HERE, { target: peerId }).catch(() => {});
    meets(peerId);
  });
  action.onMessage((text, { peerId }) => {
    if (left || typeof text !== 'string') return;
    if (star === 'guest' && text === HERE) meets(peerId); else links.get(peerId)?.receive(text);
  });
  room.onPeerLeave(({ peerId }) => { links.get(peerId)?.close(); links.delete(peerId); });
  room.onError(({ code }) => {
    if (left || live()) return;
    // Tanışma arada takılır ve kütüphane kendisi yeniden dener; odayı burada kapatmak iki tarafı da düşürüyordu. Süreyi oturum tutar.
    if (code === 'room-full') failed('full');
  });
  void room.ready.catch(() => { if (!left) failed('peer-connect-failed'); });
  return () => {
    if (left) return;
    left = true; for (const link of links.values()) link.close();
    const go = (): void => { void room.leave().catch(() => {}); }; if (star === 'host') setTimeout(go, FAREWELL); else go();
  };
}
