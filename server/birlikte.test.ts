import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { CoopClient } from '../src/birlikte/client';
import type { Den, Grounds } from '../src/birlikte/den';
import { KINDS, VERSION } from '../src/birlikte/protocol';
import { SocketLink } from '../src/net/socket';
import { VERSION as TEAM } from '../src/takim/protocol';
import { openDens, openGrounds } from './dunya';
import { open, type Settings } from './index';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const BASE: Settings = { host: '127.0.0.1', port: 0, origins: [], lines: 12, each: 12, teams: 2, dens: 2 }, live: ReturnType<typeof open>[] = [];
let grounds: Grounds, den: (seed: number) => Den;
beforeAll(async () => { grounds = await openGrounds(); den = await openDens(); });
afterEach(async () => { await Promise.all(live.splice(0).map((s) => s.stop())); });
const start = async (more: Partial<Settings> = {}, ready = true): Promise<{ at: string; server: ReturnType<typeof open> }> => { const server = open({ ...BASE, ...more }); live.push(server); if (ready) server.admit(den); await once(server.http, 'listening'); return { server, at: `127.0.0.1:${(server.http.address() as AddressInfo).port}` }; };
const knock = (url: string, v = VERSION, more: { origin?: string; headers?: Record<string, string> } = {}): Promise<{ said?: { k: string; why?: string }; status?: number }> => new Promise((done) => {
  const s = new WebSocket(url, more); s.on('open', () => s.send(JSON.stringify({ k: 'join', v, code: '', name: 'Ada', key: '' }))); s.on('message', (d) => done({ said: JSON.parse(String(d)) as { k: string } })); s.on('unexpected-response', (_q, r) => { r.resume(); done({ status: r.statusCode }); }); s.on('error', () => undefined);
});

describe('/birlikte', () => {
  it('dünya açılana dek yol yoktur, öteki oyunlar beklemez; sınır 0 ise hiç açılmaz', async () => {
    const { at, server } = await start({}, false); expect((await knock(`ws://${at}/birlikte`)).status).toBe(404); expect((await knock(`ws://${at}/takim`, TEAM)).said!.k).toBe('room'); server.admit(den); expect((await knock(`ws://${at}/birlikte`)).said!.k).toBe('room');
    const { at: shut } = await start({ dens: 0 }); expect((await knock(`ws://${shut}/birlikte`)).status).toBe(404);
  });
  it('köken, oda, hat ve ağ sınırı bu yolda da geçer; eski sürüm geri çevrilir', async () => {
    const { at } = await start({ origins: ['https://oyun.example'], dens: 1 }), origin = 'https://oyun.example'; expect((await knock(`ws://${at}/birlikte`)).status).toBe(403); expect((await knock(`ws://${at}/birlikte`, VERSION - 1, { origin })).said).toMatchObject({ k: 'no', why: 'version' });
    expect((await knock(`ws://${at}/birlikte`, VERSION, { origin })).said!.k).toBe('room'); expect((await knock(`ws://${at}/birlikte`, VERSION, { origin })).said).toMatchObject({ k: 'no', why: 'busy' });
    const { at: few } = await start({ each: 2 }), headers = { 'cf-connecting-ip': '192.0.2.7' }; await knock(`ws://${few}/takim`, TEAM, { headers }); await knock(`ws://${few}/birlikte`, VERSION, { headers }); expect((await knock(`ws://${few}/birlikte`, VERSION, { headers })).status).toBe(503);
    const { at: full } = await start({ lines: 1 }); await knock(`ws://${full}/takim`, TEAM); expect((await knock(`ws://${full}/birlikte`)).status).toBe(503);
  });
  it('gerçek arazide beş inin de yeri vardır ve birbirinden ayrıdır', () => {
    const all = KINDS.map((k) => grounds.sites!.get(k)!); for (const { home, front } of all) { expect(Math.abs(home.y - grounds.terrain.heightAt(home.x, home.z))).toBeLessThan(1); expect(Number.isFinite(front)).toBe(true); }
    for (const a of all) for (const b of all) if (a !== b) expect(a.home.distanceTo(b.home)).toBeGreaterThan(100);
  });
  it('iki gerçek hat: dövüş başlar, koruyucu yürür ve vurur, canı odadan iner; açan gidince ötekinin dövüşü sürer', async () => {
    const { at, server } = await start(), clock = (): number => performance.now() / 1000, a = new CoopClient(), b = new CoopClient(), seen = { acts: 0, guards: 0, hp: 0 }; a.wish = 'stone-sentinel'; b.events = { act: () => { seen.acts++; }, guard: (g) => { seen.guards++; seen.hp = g.hp; } };
    const { home } = grounds.sites!.get('stone-sentinel')!, stand = (c: CoopClient, x: number): void => { if (c.due) c.pose({ p: [home.x + x, home.y, home.z + 6], v: [0, 0, 0], r: [0, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0, hp: 1, w: 0 }); };
    let last = clock(); const beat = setInterval(() => { const now = clock(); for (const c of [a, b]) { c.update(now, now - last); stand(c, c === a ? 4 : -4); } last = now; }, 16);
    try {
      a.join(new SocketLink(`ws://${at}/birlikte`), '', 'Ada', clock()); await expect.poll(() => a.code, { timeout: 5000 }).not.toBe(''); b.join(new SocketLink(`ws://${at}/birlikte`), a.code, 'Deniz', clock()); await expect.poll(() => b.company, { timeout: 5000 }).toBe(1); expect(b.kind).toBe('stone-sentinel');
      for (const c of [a, b]) { c.loaded('stone-sentinel'); c.wear(c.gear, true); } await expect.poll(() => b.phase, { timeout: 12_000 }).toBe('fight'); await expect.poll(() => seen.acts, { timeout: 12_000 }).toBeGreaterThan(1); const { hp } = seen; expect(hp).toBeGreaterThan(0);
      b.hurt({ a: 60, e: null, w: 'staff', s: 0.2, p: [home.x, home.y + 1, home.z], d: [0, 0, -1] }); await expect.poll(() => seen.hp, { timeout: 3000 }).toBeLessThan(hp); a.bye(); a.leave(); const { guards } = seen; await expect.poll(() => seen.guards, { timeout: 5000 }).toBeGreaterThan(guards + 20); expect(b.phase).toBe('fight'); expect(b.owner).toBe(true); expect(server.coops!.size).toEqual({ rooms: 1, guests: 1 });
    } finally { clearInterval(beat); a.leave(); b.leave(); }
  });
});
