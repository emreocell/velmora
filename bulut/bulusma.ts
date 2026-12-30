/** Buluşma nesnesi: oda başına bir tane. Yalnız SDP ve ICE taşır (ev ↔ konuk; konuklar birbirini görmez).
 *  Depo yoktur: her şey bağlı soketlerin eklerinden kurulur, boşken uyur. */
import { PING, PONG } from '../src/salon/protocol';
import { FULL, GUESTS, REPLACED, parseUp, type Down, type Kind, type Role } from '../src/net/signal';

export interface Socket { send(text: string): void; close(code?: number, reason?: string): void; serializeAttachment(value: unknown): void; deserializeAttachment(): unknown }
export interface Ctx {
  acceptWebSocket(ws: Socket): void;
  getWebSockets(): Socket[];
  setWebSocketAutoResponse(pair: unknown): void;
  getWebSocketAutoResponseTimestamp(ws: Socket): Date | null;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
declare const WebSocketRequestResponsePair: new (request: string, response: string) => unknown;

/** `yer` null: kapatılmış, artık sayılmaz. */
interface Tag { yer: Role | null; kim: string; kind: Kind; said: number; /** `said` bu andan beri sayılır. */ since: number; at: number }
/** Yoklaması bu kadar gelmeyen hat ölüdür, ms; salondaki ölçü. Arka plandaki sekme dakikada bir yoklayabilir. */
const STALE = 150_000, GONE = 1001;
/** Bir konuğun bir hatta söyleyebileceği en çok söz; iki yüz aday dört denemeye yeter. */
const MOST_SAID = 300;
/** Ev saatlerce açık kalabilir ve konuk başına konuşur: sınırı dakikalıktır. */
const HOST_SAID = 900, MINUTE = 60_000;
/** Konuklar evi bu adla tanır; gerçek `kim` evin yerini almaya yettiği için söylenmez. */
const HOST_NAME = 'evsahibi';
const tag = (ws: Socket): Tag => ws.deserializeAttachment() as Tag;
const tell = (ws: Socket, m: Down): void => { try { ws.send(JSON.stringify(m)); } catch { /* kopan hattın kapanışı ayrıca gelir */ } };
const shut = (ws: Socket, code: number): void => {
  ws.serializeAttachment({ ...tag(ws), yer: null });
  try { ws.close(code); } catch { /* zaten kapalı */ }
};

export class Bulusma {
  constructor(private readonly ctx: Ctx) { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG)); }

  private sockets(yer: Role): Socket[] { return this.ctx.getWebSockets().filter((ws) => (tag(ws) as Tag | null)?.yer === yer); }
  /** Kapanışı duyulmamış hat yer tutmasın. */
  private sweep(): void {
    for (const ws of [...this.sockets('ev'), ...this.sockets('konuk')]) {
      if (Date.now() - (this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? tag(ws).at) > STALE) shut(ws, GONE);
    }
  }

  /** `/hat/oda/<tür>/<KOD>?yer=&kim=`; yol ve değerler `index.ts`te denetlenmiştir. */
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url), [, , , kind] = url.pathname.split('/'), pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    this.join(pair[1], url.searchParams.get('yer') as Role, url.searchParams.get('kim')!, kind as Kind);
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }

  join(ws: Socket, yer: Role, kim: string, kind: Kind): void {
    const tagged = (role: Role | null): void => ws.serializeAttachment({ yer: role, kim, kind, said: 0, since: Date.now(), at: Date.now() } satisfies Tag);
    this.sweep();
    if (yer === 'ev') {
      // Kodu bilen herkes `ev` diye gelebilir: canlı evin yerini yalnız kendisi alır.
      const [host] = this.sockets('ev');
      if (host && tag(host).kim !== kim) { tagged(null); shut(ws, FULL); return; }
      if (host) shut(host, REPLACED);
      tagged('ev');
      for (const guest of this.sockets('konuk')) tell(guest, { k: 'ev', here: true });
      return;
    }
    for (const old of this.sockets('konuk')) if (tag(old).kim === kim) shut(old, REPLACED);
    if (this.sockets('konuk').length >= GUESTS[kind]) { tagged(null); tell(ws, { k: 'dolu' }); shut(ws, FULL); return; }
    tagged('konuk');
    tell(ws, { k: 'ev', here: this.sockets('ev').length > 0 });
  }

  webSocketMessage(ws: Socket, raw: string | ArrayBuffer): void {
    const me = tag(ws); if (!me.yer) return;
    // Bozuk söz de sayılır: servisin günlük istek hakkından o da yer.
    if (me.yer === 'ev' && Date.now() - me.since > MINUTE) { me.said = 0; me.since = Date.now(); }
    if (++me.said > (me.yer === 'ev' ? HOST_SAID : MOST_SAID)) { shut(ws, FULL); return; }
    ws.serializeAttachment(me);
    const m = typeof raw === 'string' ? parseUp(raw) : null; if (!m) return;
    if (me.yer === 'konuk') {
      const [host] = this.sockets('ev');
      if (host && m.k === 'sinyal') tell(host, { k: 'sinyal', from: me.kim, data: m.data });
      return;
    }
    const guest = this.sockets('konuk').find((g) => tag(g).kim === m.to);
    if (!guest) return;
    if (m.k === 'dolu') { tell(guest, { k: 'dolu' }); shut(guest, FULL); } else tell(guest, { k: 'sinyal', from: HOST_NAME, data: m.data });
  }

  webSocketClose(ws: Socket): void {
    const me = tag(ws);
    shut(ws, 1000);
    if (me.yer === 'ev' && !this.sockets('ev').length) for (const guest of this.sockets('konuk')) tell(guest, { k: 'ev', here: false });
  }
  webSocketError(ws: Socket): void { this.webSocketClose(ws); }
}
