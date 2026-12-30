/** Buluşma nesnesi: oda başına bir tane. Yalnız SDP ve ICE taşır (ev ↔ konuk; konuklar birbirini görmez).
 *  Depo yoktur: her şey bağlı soketlerin eklerinden kurulur, boşken uyur. */
import { PING, PONG } from '../src/salon/protocol';
import { FULL, GUESTS, REPLACED, parseUp, type Down, type Kind, type Role } from '../src/net/signal';

export interface Socket { send(text: string): void; close(code?: number, reason?: string): void; serializeAttachment(value: unknown): void; deserializeAttachment(): unknown }
export interface Ctx {
  acceptWebSocket(ws: Socket): void;
  getWebSockets(): Socket[];
  setWebSocketAutoResponse(pair: unknown): void;
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
declare const WebSocketRequestResponsePair: new (request: string, response: string) => unknown;

/** `yer` null: kapatılmış, artık sayılmaz. */
interface Tag { yer: Role | null; kim: string; kind: Kind; said: number }
/** Bir konuğun bir hatta söyleyebileceği en çok söz; iki yüz aday dört denemeye yeter. */
const MOST_SAID = 300;
const tag = (ws: Socket): Tag => ws.deserializeAttachment() as Tag;
const tell = (ws: Socket, m: Down): void => { try { ws.send(JSON.stringify(m)); } catch { /* kopan hattın kapanışı ayrıca gelir */ } };
const shut = (ws: Socket, code: number): void => {
  ws.serializeAttachment({ ...tag(ws), yer: null });
  try { ws.close(code); } catch { /* zaten kapalı */ }
};

export class Bulusma {
  constructor(private readonly ctx: Ctx) { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG)); }

  private sockets(yer: Role): Socket[] { return this.ctx.getWebSockets().filter((ws) => (tag(ws) as Tag | null)?.yer === yer); }

  /** `/hat/oda/<tür>/<KOD>?yer=&kim=`; yol ve değerler `index.ts`te denetlenmiştir. */
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url), [, , , kind] = url.pathname.split('/'), pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    this.join(pair[1], url.searchParams.get('yer') as Role, url.searchParams.get('kim')!, kind as Kind);
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }

  join(ws: Socket, yer: Role, kim: string, kind: Kind): void {
    const tagged = (role: Role | null): void => ws.serializeAttachment({ yer: role, kim, kind, said: 0 } satisfies Tag);
    if (yer === 'ev') {
      // İkinci ev gelirse yenisi geçerlidir.
      for (const old of this.sockets('ev')) shut(old, REPLACED);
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
    const me = tag(ws), m = me.yer && typeof raw === 'string' ? parseUp(raw) : null;
    if (!m) return;
    if (me.yer === 'konuk') {
      if (me.said >= MOST_SAID) { shut(ws, FULL); return; }
      ws.serializeAttachment({ ...me, said: me.said + 1 });
      const [host] = this.sockets('ev');
      if (host && m.k === 'sinyal') tell(host, { k: 'sinyal', from: me.kim, data: m.data });
      return;
    }
    const guest = this.sockets('konuk').find((g) => tag(g).kim === m.to);
    if (!guest) return;
    if (m.k === 'dolu') { tell(guest, { k: 'dolu' }); shut(guest, FULL); } else tell(guest, { k: 'sinyal', from: me.kim, data: m.data });
  }

  webSocketClose(ws: Socket): void {
    const me = tag(ws);
    shut(ws, 1000);
    if (me.yer === 'ev' && !this.sockets('ev').length) for (const guest of this.sockets('konuk')) tell(guest, { k: 'ev', here: false });
  }
  webSocketError(ws: Socket): void { this.webSocketClose(ws); }
}
