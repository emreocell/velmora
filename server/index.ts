/** Oyun sunucusunun ince kabuğu: WebSocket'i odalara bağlar. Kurallar ve denetim `src/duel`, `src/takim` ve `src/birlikte` içindedir. */
import { randomInt } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { Hub } from '../src/duel/hub';
import { MAX_BYTES } from '../src/duel/protocol';
import { coopHub, type CoopHub } from '../src/birlikte/hub';
import { MAX_BYTES as COOP_BYTES } from '../src/birlikte/protocol';
import type { Den } from '../src/birlikte/room';
import type { Door } from '../src/net/hub';
import { networkOf } from '../src/net/signal';
import { MOST_ROOMS } from '../src/takim/balance';
import { teamHub, type TeamHub } from '../src/takim/hub';
import { MAX_BYTES as TEAM_BYTES } from '../src/takim/protocol';
import { Pulse } from './pulse';

/** Vuruş ve evrelerin işlendiği aralık, ms. */
const TICK = 20;
/** Bu kadar bayt birikmiş hat artık yetişemez; kapatılır. */
const STUCK = 256 * 1024;
const PRECISION = 2 ** 40;
/** Başlığını bitirmeyen bağlantı bu kadar beklenir, ms. */
const HEADERS = 5000;
const TEAM_PATH = '/takim', COOP_PATH = '/birlikte', HEALTH_PATH = '/saglik';
const REASON = { 403: 'Forbidden', 404: 'Not Found', 503: 'Service Unavailable' } as const;

export interface Settings { host: string; port: number; origins: string[]; /** En çok bağlantı, aynı ağdan bağlantı, takım odası ve birlikte odası; sonuncusu 0 ise o yol kapalıdır. */ lines: number; each: number; teams: number; dens: number }
/** Birlikte odası koruyucuyu yürütür, takım odasından ağırdır (ölçüsü `docs/BIRLIKTE.md`). */
const LINES = 300, EACH = 24, DENS = 10;
/** Oyuncunun adresini tünel yazar; sunucu yalnız bu makineyi dinlediğinden başkası yazamaz. */
const ADDRESS = 'cf-connecting-ip';
const limit = (env: NodeJS.ProcessEnv, name: string, usual: number, least = 1): number => { const said = env[name]; if (!said) return usual; const n = Number(said); if (!Number.isInteger(n) || n < least) throw new Error(`${name} en az ${least} olan tam sayı olmalı`); return n; };
/** Adres koda yazılmaz: `DUELLO_PORT` verilmeden sunucu açılmaz, `DUELLO_HOST` boşsa yalnız bu makineden erişilir. */
export const settings = (env: NodeJS.ProcessEnv): Settings => {
  const port = Number(env['DUELLO_PORT']); if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DUELLO_PORT gerekli (1-65535)');
  return { host: env['DUELLO_HOST'] || '127.0.0.1', port, origins: (env['DUELLO_ORIGINS'] ?? '').split(',').map((s) => s.trim()).filter(Boolean), lines: limit(env, 'DUELLO_BAGLANTI', LINES), each: limit(env, 'DUELLO_ADRES', EACH), teams: limit(env, 'TAKIM_ODA', MOST_ROOMS), dens: limit(env, 'BIRLIKTE_ODA', DENS, 0) };
};

export const wire = (hub: { accept(send: (text: string) => void, shut: () => void): Door }, socket: WebSocket): void => {
  const door = hub.accept((text) => { if (socket.readyState !== socket.OPEN) return; if (socket.bufferedAmount > STUCK) socket.terminate(); else socket.send(text); }, () => socket.close());
  socket.on('message', (data, binary) => { if (binary) socket.close(); else door.message(String(data)); });
  socket.on('close', () => door.close());
  socket.on('error', () => socket.terminate());
};

/** El sıkışmadan önce geri çevirir. */
const refuse = (socket: Duplex, code: keyof typeof REASON): void => { socket.on('error', () => socket.destroy()); socket.end(`HTTP/1.1 ${code} ${REASON[code]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); };
const pathOf = ({ url = '/' }: IncomingMessage): string => url.split('?', 1)[0]!;

/** Dinlemeye başlar: kök yol düello, `/takim` takım odaları; `/birlikte` ancak `admit` koruyucuların dünyasını verince açılır. Susan hattı kapı kendisi kapatır (`src/net/hub.ts`). */
export function open({ host, port, origins, lines, each, teams: most, dens }: Settings): { http: Server; duels: Hub; teams: TeamHub; readonly coops: CoopHub | null; admit(den: (seed: number) => Den): void; readonly lines: number; stop(): Promise<void> } {
  const random = (): number => randomInt(PRECISION) / PRECISION, clock = (): number => performance.now() / 1000, duels = new Hub(random, clock), teams = teamHub(random, clock, most), pulse = new Pulse(() => performance.now(), TICK);
  const doors = { duel: new WebSocketServer({ noServer: true, maxPayload: MAX_BYTES, perMessageDeflate: false }), team: new WebSocketServer({ noServer: true, maxPayload: TEAM_BYTES, perMessageDeflate: false }), coop: new WebSocketServer({ noServer: true, maxPayload: COOP_BYTES, perMessageDeflate: false }) };
  doors.duel.on('connection', (s) => wire(duels, s)); doors.team.on('connection', (s) => wire(teams, s)); doors.coop.on('connection', (s) => wire(coops!, s)); let coops: CoopHub | null = null;
  /** Ağ başına açık hat; son hat kapanınca adres unutulur. */
  const held = new Map<string, number>(), count = (): number => doors.duel.clients.size + doors.team.clients.size + doors.coop.clients.size;
  const http = createServer({ headersTimeout: HEADERS, requestTimeout: HEADERS }, (req, res) => {
    if (req.method !== 'GET' || pathOf(req) !== HEALTH_PATH) { res.writeHead(404, { 'Content-Length': 0 }).end(); return; }
    const said = { ...pulse.health(), duello: duels.size, takim: teams.size, ...(coops && { birlikte: coops.size }) }; res.writeHead(said.ok ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(said));
  });
  http.on('upgrade', (req, socket, head) => {
    const path = pathOf(req), door = path === TEAM_PATH ? doors.team : path === COOP_PATH && coops ? doors.coop : path === '/' ? doors.duel : null;
    if (!door) { refuse(socket, 404); return; } if (origins.length && !origins.includes(req.headers.origin ?? '')) { refuse(socket, 403); return; }
    const ip = req.headers[ADDRESS], from = typeof ip === 'string' ? networkOf(ip) : '', mine = held.get(from) ?? 0;
    if (count() >= lines || (from && mine >= each)) { refuse(socket, 503); return; }
    door.handleUpgrade(req, socket, head, (ws) => {
      if (from) { held.set(from, mine + 1); ws.once('close', () => { const left = held.get(from)! - 1; if (left) held.set(from, left); else held.delete(from); }); }
      door.emit('connection', ws, req);
    });
  });
  http.listen(port, host);
  const beat = setInterval(() => pulse.beat(() => { duels.tick(); teams.tick(); coops?.tick(); }), TICK);
  return { http, duels, teams, get coops() { return coops; }, admit: (den) => { if (dens) coops = coopHub(random, clock, dens, den); }, get lines() { return count(); }, stop: () => new Promise((done) => { clearInterval(beat); for (const { clients } of [doors.duel, doors.team, doors.coop]) for (const s of clients) s.close(1001); http.close(() => done()); http.closeIdleConnections(); }) };
}

export const serve = (): void => {
  const said = settings(process.env), { http, stop, admit } = open(said); http.on('listening', () => console.log(`oyun sunucusu ${said.host}:${said.port}`));
  const quit = (): void => { void stop().then(() => process.exit(0)); }; process.once('SIGINT', quit); process.once('SIGTERM', quit);
  // Öteki oyunlar koruyucuları beklemez. Dünya açılamazsa birlikte odaları eskisi gibi sekmelerde kurulur.
  if (said.dens) import('./dunya').then((d) => d.openDens()).then((den) => { admit(den); console.log(`birlikte odaları açık, en çok ${said.dens}`); }).catch((e: unknown) => console.error('birlikte odaları kapalı', e));
};
