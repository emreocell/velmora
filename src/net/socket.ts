/** Tarayıcının WebSocket'i `Link` olarak. Bağlanana dek yollananlar sırada bekler. */
import type { Link } from './link';

/** Hat tıkalıysa bu kadar bayttan sonra durum iletisi biriktirilmez. */
const CLOGGED = 16_384;

export class SocketLink implements Link {
  private readonly socket: WebSocket;
  private readonly waiting: string[] = [];
  constructor(url: string) {
    this.socket = new WebSocket(url);
    this.socket.onopen = () => { for (const text of this.waiting.splice(0)) this.socket.send(text); };
  }
  get open(): boolean { return this.socket.readyState <= WebSocket.OPEN; }
  get clogged(): boolean { return this.socket.bufferedAmount > CLOGGED; }
  send(text: string): void { if (this.socket.readyState === WebSocket.CONNECTING) this.waiting.push(text); else if (this.open) this.socket.send(text); }
  close(): void { this.socket.close(); }
  listen(on: Parameters<Link['listen']>[0]): void {
    this.socket.onmessage = ({ data }) => { if (typeof data === 'string') on.message(data); };
    this.socket.onclose = () => on.close();
  }
}
