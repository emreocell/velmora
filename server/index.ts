/** Düello sunucusunun ince kabuğu: WebSocket'i odalara bağlar. Bütün kurallar ve denetim `src/duel` içindedir. */
import { randomInt } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { Hub } from '../src/duel/hub';
import { MAX_BYTES } from '../src/duel/protocol';

/** Vuruş ve evrelerin işlendiği aralık, ms. */
const TICK = 20;
/** Bu kadar bayt birikmiş hat artık yetişemez; kapatılır. */
const STUCK = 256 * 1024;
const PRECISION = 2 ** 40;

interface Settings { host: string; port: number; origins: string[] }
/** Adres koda yazılmaz: `DUELLO_PORT` verilmeden sunucu açılmaz, `DUELLO_HOST` boşsa yalnız bu makineden erişilir. */
export const settings = (env: NodeJS.ProcessEnv): Settings => {
  const port = Number(env['DUELLO_PORT']); if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('DUELLO_PORT gerekli (1-65535)');
  return { host: env['DUELLO_HOST'] || '127.0.0.1', port, origins: (env['DUELLO_ORIGINS'] ?? '').split(',').map((s) => s.trim()).filter(Boolean) };
};

export const wire = (hub: Hub, socket: WebSocket): void => {
  const door = hub.accept((text) => { if (socket.readyState !== socket.OPEN) return; if (socket.bufferedAmount > STUCK) socket.terminate(); else socket.send(text); }, () => socket.close());
  socket.on('message', (data, binary) => { if (binary) socket.close(); else door.message(String(data)); });
  socket.on('close', () => door.close());
  socket.on('error', () => socket.terminate());
};

export const serve = (): void => {
  const { host, port, origins } = settings(process.env);
  const hub = new Hub(() => randomInt(PRECISION) / PRECISION, () => performance.now() / 1000);
  const server = new WebSocketServer({
    host, port, maxPayload: MAX_BYTES, perMessageDeflate: false,
    verifyClient: ({ origin }: { origin: string }) => !origins.length || origins.includes(origin),
  });
  server.on('connection', (socket) => wire(hub, socket));
  server.on('listening', () => console.log(`düello sunucusu ${host}:${port}`));
  const beat = setInterval(() => hub.tick(), TICK);
  const stop = (): void => { clearInterval(beat); for (const s of server.clients) s.close(1001); server.close(() => process.exit(0)); };
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
};
