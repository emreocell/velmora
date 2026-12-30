import { joinRoom, type MessageAction, type Room } from 'trystero';
import type { Link } from './link';

const APP = 'arkadas-duellosu';
const SAMPLE_MS = 1000;
const MAX_WAIT_MS = 60;
const WINDOW = 6; // 30 Hz'de 200 ms
const pose = (text: string): boolean => text.startsWith('{"k":"pose",');

export type Failure = 'peer-connect-failed' | 'full';

/** Tek sıralı veri kanalı. Birikmiş konum yenilenince sıranın sonuna geçer. */
export class PeerLink implements Link {
  open = true;
  wait = 0;
  private listener?: Parameters<Link['listen']>[0];
  private readonly queue: string[] = [];
  private pending = -1;
  private sending = false;
  private sentPoses = 0;
  private checkpoint?: Promise<void>;
  private timer?: ReturnType<typeof setInterval>;

  constructor(readonly id: string, private readonly action: MessageAction<string>, private readonly room: Room) {
    this.timer = setInterval(this.measure, SAMPLE_MS);
    this.measure();
  }
  listen(on: Parameters<Link['listen']>[0]): void { this.listener = on; }
  receive(text: string): void { if (this.open) this.listener?.message(text); }
  send(text: string): void {
    if (!this.open) return;
    if (pose(text)) {
      if (this.pending >= 0) this.queue.splice(this.pending, 1);
      this.pending = this.queue.length;
    }
    this.queue.push(text);
    if (!this.sending) void this.drain();
  }
  close(): void {
    if (!this.open) return;
    this.open = false; clearInterval(this.timer); this.listener?.close();
  }
  private readonly measure = (): void => {
    void this.room.ping(this.id).then(ms => { this.wait = Math.min(MAX_WAIT_MS, ms / 2) / 1000; }, () => this.close());
  };
  private async drain(): Promise<void> {
    this.sending = true;
    try {
      while (this.open && this.queue.length) {
        const text = this.queue.shift()!;
        if (this.pending >= 0) this.pending--;
        await this.action.send(text, { target: this.id });
        // Tarayıcı tamponu dolmadan önce de kayıp fark edilir.
        if (pose(text) && ++this.sentPoses === WINDOW) {
          this.sentPoses = 0;
          if (this.checkpoint) await this.checkpoint;
          this.checkpoint = this.room.ping(this.id).then(() => {}, () => this.close());
        }
      }
    } catch { this.close(); }
    finally { this.sending = false; }
  }
}

export function connect(code: string, accept: (link: PeerLink) => void, failed: (why: Failure) => void): () => void {
  const room = joinRoom({ appId: APP, password: code, maxUsers: 2 }, code);
  const action = room.makeAction<string>('duel');
  let current: PeerLink | undefined, left = false;
  room.onPeerJoin(({ peerId }) => {
    if (left || current?.open) return;
    current = new PeerLink(peerId, action, room);
    accept(current);
  });
  action.onMessage((text, { peerId }) => {
    if (!left && current?.id === peerId && typeof text === 'string') current.receive(text);
  });
  room.onPeerLeave(({ peerId }) => { if (current?.id === peerId) current.close(); });
  room.onError(({ code }) => {
    if (left || current?.open) return;
    if (code === 'room-full') failed('full');
    if (code === 'peer-connect-failed' || code === 'handshake-failed' || code === 'identity-failed') failed('peer-connect-failed');
  });
  void room.ready.catch(() => { if (!left) failed('peer-connect-failed'); });
  return () => {
    if (left) return;
    left = true; current?.close(); void room.leave().catch(() => {});
  };
}
