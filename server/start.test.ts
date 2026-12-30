import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';
import type { WebSocket } from 'ws';
import { describe, expect, it } from 'vitest';
import { Hub } from '../src/duel/hub';
import { VERSION } from '../src/duel/protocol';
import { settings, wire } from './index';

class FakeSocket extends EventEmitter {
  readonly OPEN = 1; readyState = 1; bufferedAmount = 0; readonly sent: string[] = [];
  send(t: string): void { this.sent.push(t); }
  close(): void { this.readyState = 3; this.emit('close'); }
  terminate(): void { this.close(); }
}

describe('düello sunucusu kabuğu', () => {
  it('derlemesiz Node ile yüklenir, dinleme açmaz', () => {
    const out = execFileSync(process.execPath, [fileURLToPath(new URL('./start.mjs', import.meta.url)), '--dene'], { encoding: 'utf8', timeout: 20_000 });
    expect(out).toContain('yüklendi');
  }, 30_000);
  it('port verilmeden açılmaz, adres verilmezse yalnız bu makine', () => {
    expect(() => settings({})).toThrow(); expect(settings({ DUELLO_PORT: '9000' }).host).toBe('127.0.0.1');
  });
  it('soketi odaya bağlar; ikili ileti hattı kapatır, kapanan hat unutulur', () => {
    const hub = new Hub(() => 0.5, () => 1), s = new FakeSocket(); wire(hub, s as unknown as WebSocket);
    s.emit('message', Buffer.from(JSON.stringify({ k: 'join', v: VERSION, code: '', name: 'Ada', key: '' })), false);
    expect(s.sent[0]).toContain('"k":"room"'); expect(hub.size).toEqual({ rooms: 1, guests: 1 });
    s.emit('message', Buffer.from([1, 2]), true); expect(s.readyState).toBe(3); expect(hub.size.guests).toBe(0);
  });
});
