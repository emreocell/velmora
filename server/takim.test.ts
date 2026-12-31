import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { VERSION as DUEL } from '../src/duel/protocol';
import { VERSION as TEAM } from '../src/takim/protocol';
import { open, settings, type Settings } from './index';
import { Pulse } from './pulse';

const BASE: Settings = { host: '127.0.0.1', port: 0, origins: [], lines: 8, each: 8, teams: 2, dens: 2 };
const live: ReturnType<typeof open>[] = [];
afterEach(async () => { await Promise.all(live.splice(0).map((s) => s.stop())); });
const start = async (more: Partial<Settings> = {}): Promise<{ at: string; server: ReturnType<typeof open> }> => { const server = open({ ...BASE, ...more }); live.push(server); await once(server.http, 'listening'); return { server, at: `127.0.0.1:${(server.http.address() as AddressInfo).port}` }; };
const join = (v: number): string => JSON.stringify({ k: 'join', v, code: '', name: 'Ada', key: '' });
/** Bağlanır; ilk iletiyi ya da geri çevrilen isteğin durumunu döner. */
const knock = (url: string, hello: string, origin?: string): Promise<{ said?: { k: string; why?: string }; status?: number; socket: WebSocket }> => new Promise((done) => {
  const socket = new WebSocket(url, { origin }); socket.on('open', () => socket.send(hello)); socket.on('message', (d) => done({ said: JSON.parse(String(d)) as { k: string }, socket })); socket.on('unexpected-response', (_q, r) => { r.resume(); done({ status: r.statusCode, socket }); }); socket.on('error', () => undefined);
});

describe('takım sunucusu', () => {
  it('iki oyun ayrı yoldadır: kök düello, /takim takım', async () => {
    const { at, server } = await start(); expect((await knock(`ws://${at}/takim`, join(TEAM))).said!.k).toBe('room'); expect((await knock(`ws://${at}/`, join(DUEL))).said!.k).toBe('room');
    expect(server.teams.size).toEqual({ rooms: 1, guests: 1 }); expect(server.duels.size).toEqual({ rooms: 1, guests: 1 }); expect((await knock(`ws://${at}/baska`, join(TEAM))).status).toBe(404);
  });
  it('listede olmayan köken iki yolda da içeri alınmaz', async () => {
    const { at } = await start({ origins: ['https://oyun.example'] }); for (const path of ['', 'takim']) { expect((await knock(`ws://${at}/${path}`, join(TEAM), 'https://baska.example')).status).toBe(403); expect((await knock(`ws://${at}/${path}`, join(TEAM))).status).toBe(403); }
    expect((await knock(`ws://${at}/takim`, join(TEAM), 'https://oyun.example')).said!.k).toBe('room');
  });
  it('bağlantı ve oda sınırı', async () => {
    const { at } = await start({ lines: 3 }); for (let i = 0; i < 2; i++) expect((await knock(`ws://${at}/takim`, join(TEAM))).said!.k).toBe('room');
    expect((await knock(`ws://${at}/takim`, join(TEAM))).said).toMatchObject({ k: 'no', why: 'busy' });
    const { at: full } = await start({ lines: 1 }); await knock(`ws://${full}/takim`, join(TEAM)); expect((await knock(`ws://${full}/takim`, join(TEAM))).status).toBe(503);
  });
  it('aynı adresten gelen hatlar sınırlanır; ayrılan yer açılır, başka adres etkilenmez', async () => {
    const { at, server } = await start({ each: 2 }), from = (ip: string): Promise<number> => new Promise((done) => {
      const s = new WebSocket(`ws://${at}/takim`, { headers: { 'cf-connecting-ip': ip } }); s.on('open', () => { mine.push(s); done(101); }); s.on('unexpected-response', (_q, r) => { r.resume(); done(r.statusCode!); }); s.on('error', () => undefined);
    }), mine: WebSocket[] = [];
    expect([await from('2001:db8:1:2::1'), await from('2001:db8:1:2::9'), await from('2001:db8:1:2::5')]).toEqual([101, 101, 503]); expect(await from('192.0.2.7')).toBe(101);
    mine[0]!.close(); await expect.poll(() => server.lines).toBe(2); expect(await from('2001:db8:1:2::5')).toBe(101);
  });
  it('/saglik sayıları söyler, kimseyi ele vermez; başka adres yoktur', async () => {
    const { at } = await start(); const { said } = await knock(`ws://${at}/takim`, join(TEAM)); const r = await fetch(`http://${at}/saglik`), text = await r.text(); expect(r.status).toBe(200); expect(JSON.parse(text)).toMatchObject({ ok: true, takim: { rooms: 1, guests: 1 }, duello: { rooms: 0, guests: 0 } });
    expect(text).not.toContain('Ada'); expect(text).not.toContain((said as unknown as { code: string }).code); expect((await fetch(`http://${at}/`)).status).toBe(404); expect((await fetch(`http://${at}/saglik`, { method: 'POST' })).status).toBe(404);
  });
  it('ayarlar: sınırlar sayı değilse sunucu açılmaz', () => {
    expect(settings({ DUELLO_PORT: '9000' })).toMatchObject({ lines: 300, each: 24, teams: 40 }); expect(settings({ DUELLO_PORT: '9000', TAKIM_ODA: '5', DUELLO_BAGLANTI: '20' })).toMatchObject({ lines: 20, teams: 5 }); expect(() => settings({ DUELLO_PORT: '9000', TAKIM_ODA: 'çok' })).toThrow(); expect(() => settings({ DUELLO_PORT: '9000', DUELLO_BAGLANTI: '0' })).toThrow();
  });
});

describe('nabız', () => {
  it('geciken adımları yüzdeliğiyle bildirir, sık sorulunca yeniden hesaplamaz', () => {
    let now = 0; const p = new Pulse(() => now, 20); for (let i = 0; i < 100; i++) { p.beat(() => { now += 2; }); now += i % 10 ? 18 : 78; }
    const h = p.health(); expect(h.tick).toEqual({ late95: 60, work95: 2, most: 2 }); expect(h.ok).toBe(false); p.beat(() => { now += 500; }); expect(p.health()).toBe(h); now += 1000; expect(p.health().tick.most).toBe(500);
  });
});
