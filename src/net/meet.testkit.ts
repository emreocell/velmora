/** Sınama düzeneği: sahte RTCPeerConnection, bellekte Bulusma nesnesi ve sahte WebSocket. */
import { Bulusma, type Ctx, type Socket } from '../../bulut/bulusma';

export class Net {
  /** Servis ayakta mı. */ up = true;
  /** Tarayıcının sözü servise varmaz ama kapanış da duyulmaz. */ silent = false;
  /** Bundan sonraki bu kadar deneme hiç açılmaz. */ deadDials = 0;
  readonly pcs: FakePc[] = [];
  readonly rooms = new Map<string, { room: Bulusma; sockets: Set<ServerSide> }>();
  readonly dialled: string[] = [];

  room(path: string) {
    let r = this.rooms.get(path);
    if (!r) {
      const sockets = new Set<ServerSide>(), ctx: Ctx = { acceptWebSocket: (ws) => { sockets.add(ws as ServerSide); }, getWebSockets: () => [...sockets], setWebSocketAutoResponse: () => {}, getWebSocketAutoResponseTimestamp: (ws) => (ws as ServerSide).beat };
      r = { room: new Bulusma(ctx), sockets }; this.rooms.set(path, r);
    }
    return r;
  }
  get WebSocket() {
    const net = this;
    return class {
      readyState = 0;
      onopen: (() => void) | null = null; onclose: ((e: { code: number }) => void) | null = null; onerror: (() => void) | null = null;
      onmessage: ((e: { data: string }) => void) | null = null;
      private server?: ServerSide;
      constructor(url: string) {
        net.dialled.push(url);
        const u = new URL(url), [, , , kind, code] = u.pathname.split('/');
        later(() => {
          if (this.readyState !== 0) return;
          if (!net.up) { this.ended(1006); return; }
          const { room, sockets } = net.room(`${kind}/${code}`);
          const server: ServerSide = this.server = new ServerSide(this, () => { sockets.delete(server); });
          this.readyState = 1; sockets.add(server); this.onopen?.();
          room.join(server, u.searchParams.get('yer') as 'ev', u.searchParams.get('kim')!, kind as 'duel');
          this.room = room;
        });
      }
      room?: Bulusma;
      send(text: string): void { later(() => { if (this.readyState !== 1 || net.silent) return; if (text === 'ping') this.server!.beat = new Date(); else this.room!.webSocketMessage(this.server!, text); }); }
      close(): void { if (this.readyState === 3) return; const was = this.server; this.readyState = 3; later(() => { if (was) { this.room!.webSocketClose(was); was.gone(); } }); }
      ended(code: number): void { if (this.readyState === 3) return; this.readyState = 3; this.server?.gone(); this.onclose?.({ code }); }
    };
  }
  /** Servisle bütün sinyal hatları kopar. */
  cut(): void {
    for (const { room, sockets } of this.rooms.values()) for (const s of [...sockets]) { room.webSocketClose(s); s.client.ended(1006); }
  }
}
const later = (work: () => void): void => { setTimeout(work, 5); };

class ServerSide implements Socket {
  private tag: unknown = null;
  /** Kabuğun yanıtladığı son yoklama. */ beat: Date | null = null;
  constructor(readonly client: { onmessage: ((e: { data: string }) => void) | null; readyState: number; ended(code: number): void }, readonly gone: () => void) {}
  send(text: string): void { later(() => { if (this.client.readyState === 1) this.client.onmessage?.({ data: text }); }); }
  close(code = 1000): void { later(() => this.client.ended(code)); }
  serializeAttachment(value: unknown): void { this.tag = structuredClone(value); }
  deserializeAttachment(): unknown { return this.tag; }
}

/** Teklif ve yanıt karşıya varınca kanal açılır; `sdp` hangi bağlantının konuştuğunu taşır. */
export class FakeChannel {
  readyState: RTCDataChannelState = 'connecting';
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  peer?: FakeChannel;
  /** Hat sessizce öldü: hiçbir şey geçmez. */ mute = false;
  onopen: (() => void) | null = null; onclose: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onbufferedamountlow: (() => void) | null = null;
  addEventListener(): void {}
  send(text: string): void { if (this.readyState !== 'open') throw new Error('kapalı'); later(() => { if (!this.mute && this.peer?.readyState === 'open') this.peer.onmessage?.({ data: text }); }); }
  open(): void { this.readyState = 'open'; this.onopen?.(); }
  close(): void {
    if (this.readyState === 'closed') return;
    this.readyState = 'closed';
    const { peer, mute } = this; later(() => { this.onclose?.(); if (!mute && peer && peer.readyState !== 'closed') { peer.readyState = 'closed'; peer.onclose?.(); } });
  }
}

export class FakePc {
    connectionState: RTCPeerConnectionState = 'new';
    onicecandidate: ((e: { candidate: unknown }) => void) | null = null;
    onconnectionstatechange: (() => void) | null = null;
    ondatachannel: ((e: { channel: FakeChannel }) => void) | null = null;
    channel?: FakeChannel;
    remote = '';
    readonly added: string[] = [];
    readonly name: string;
    dead = false;
    constructor(private readonly net: Net) { this.name = `pc${net.pcs.length}`; net.pcs.push(this); }
    createDataChannel(): FakeChannel { this.dead = this.net.deadDials > 0; if (this.dead) this.net.deadDials--; return this.channel = new FakeChannel(); }
    async createOffer() { return { type: 'offer', sdp: this.name }; }
    async createAnswer() { return { type: 'answer', sdp: this.name }; }
    async setLocalDescription() { later(() => this.onicecandidate?.({ candidate: { toJSON: () => ({ candidate: `aday-${this.name}`, sdpMid: '0', sdpMLineIndex: 0 }) } })); }
    async setRemoteDescription(d: { type: string; sdp: string }) {
      this.remote = d.sdp;
      if (d.type !== 'answer') return;
      const host = this.net.pcs[Number(d.sdp.slice(2))]!, mine = this.channel!;
      if (this.dead) return;
      later(() => {
        if (this.connectionState === 'closed' || host.connectionState === 'closed') return;
        const theirs = new FakeChannel(); theirs.peer = mine; mine.peer = theirs; host.channel = theirs;
        this.connectionState = host.connectionState = 'connected';
        host.ondatachannel?.({ channel: theirs }); theirs.open(); mine.open();
      });
    }
    async addIceCandidate(c: { candidate: string }) { if (!this.remote) throw new Error('tariften önce aday'); this.added.push(c.candidate); }
    close(): void { if (this.connectionState === 'closed') return; this.connectionState = 'closed'; this.channel?.close(); }
    fail(): void { this.connectionState = 'failed'; this.onconnectionstatechange?.(); }
}
export const fakeRtc = (net: Net) => class extends FakePc { constructor() { super(net); } };
