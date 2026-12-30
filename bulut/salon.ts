/** Salonun ince kabuğu: soket, alarm, depo. Kurallar `src/salon/hall.ts` içindedir. Zamanlayıcı yoktur; hat boşken uyur. */
import { Hall, type State } from '../src/salon/hall';
import { PING, PONG } from '../src/salon/protocol';

interface Socket { send(text: string): void; close(code?: number, reason?: string): void; serializeAttachment(value: unknown): void; deserializeAttachment(): unknown }
interface Ctx {
  acceptWebSocket(ws: Socket): void;
  getWebSockets(): Socket[];
  setWebSocketAutoResponse(pair: unknown): void;
  getWebSocketAutoResponseTimestamp(ws: Socket): Date | null;
  blockConcurrencyWhile(work: () => Promise<void>): Promise<void>;
  storage: { get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void>; getAlarm(): Promise<number | null>; setAlarm(at: number): Promise<void>; deleteAlarm(): Promise<void> };
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };
declare const WebSocketRequestResponsePair: new (request: string, response: string) => unknown;

/** Yoklaması bu kadar gelmeyen hat ölüdür, ms. Arka plandaki sekme dakikada bir yoklayabilir. */
const STALE = 150_000;
interface Tag { id: string; at: number }
const tag = (ws: Socket): Tag => ws.deserializeAttachment() as Tag;
const random = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

export class Salon {
  private hall!: Hall;
  private saved = '';
  private alarmAt: number | null = null;

  constructor(private readonly ctx: Ctx) {
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    void ctx.blockConcurrencyWhile(async () => {
      this.saved = await ctx.storage.get<string>('hall') ?? '';
      this.hall = new Hall(Date.now, random, this.saved ? JSON.parse(this.saved) as State : undefined);
      this.alarmAt = await ctx.storage.getAlarm();
      // Kapanışı duyulmamış hatlar düşer.
      const live = new Set(ctx.getWebSockets().map((ws) => tag(ws).id));
      for (const id of Object.keys(this.hall.state.guests)) if (!live.has(id)) this.hall.close(id);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const pair = new WebSocketPair(), server = pair[1], id = crypto.randomUUID();
    this.ctx.acceptWebSocket(server); server.serializeAttachment({ id, at: Date.now() } satisfies Tag);
    this.sweep();
    this.hall.open(id, this.hall.who(request.headers.get('cf-connecting-ip') ?? ''));
    await this.flush();
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }
  async webSocketMessage(ws: Socket, data: string | ArrayBuffer): Promise<void> {
    this.sweep(); this.hall.message(tag(ws).id, typeof data === 'string' ? data : ''); await this.flush();
  }
  async webSocketClose(ws: Socket): Promise<void> {
    try { ws.close(1000); } catch { /* zaten kapalı */ }
    this.hall.close(tag(ws).id); await this.flush();
  }
  webSocketError(ws: Socket): Promise<void> { return this.webSocketClose(ws); }
  async alarm(): Promise<void> { this.alarmAt = null; this.sweep(); this.hall.tick(); await this.flush(); }

  /** Ayrı bir alarm kurmadan, zaten uyanıkken ölü hatları temizler. */
  private sweep(): void {
    const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const { id, at } = tag(ws);
      if (now - (this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? at) <= STALE) continue;
      try { ws.close(1001, 'sessiz'); } catch { /* zaten kapalı */ }
      this.hall.close(id);
    }
  }

  private async flush(): Promise<void> {
    const out = this.hall.drain(), state = JSON.stringify(this.hall.state), due = this.hall.due();
    // Önce yazılır: gönderilen söz uykuda unutulmaz. Değişmeyen durum yazılmaz.
    if (state !== this.saved) { this.saved = state; await this.ctx.storage.put('hall', state); }
    if (due !== this.alarmAt) {
      this.alarmAt = due;
      if (due === null) await this.ctx.storage.deleteAlarm(); else await this.ctx.storage.setAlarm(due);
    }
    if (!out.length) return;
    const sockets = new Map(this.ctx.getWebSockets().map((ws) => [tag(ws).id, ws]));
    for (const o of out) {
      const ws = sockets.get(o.to); if (!ws) continue;
      try { if ('shut' in o) ws.close(1008); else ws.send(JSON.stringify(o.msg)); } catch { /* kopan hattın kapanışı ayrıca gelir */ }
    }
  }
}
