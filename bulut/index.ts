/** Oyunun Cloudflare Worker'ı. Gizli anahtar yalnız burada durur; oyuncuya kısa ömürlü bağlantı bilgisi verilir. */
import { isCode } from '../src/duel/protocol';
import { KINDS, MEET_PATH, isKim, networkOf } from '../src/net/signal';
import { SALON_PATH } from '../src/salon/protocol';
import { metrics, type MetricsEnv } from './olcum';
import { BEGIN, clean, FORM } from './bildirim';
import { summarize } from './depo';
import { forget, hafta } from './hafta';
export { Bulusma } from './bulusma';
export { Salon } from './salon';

interface Room { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request): Promise<Response> } }
interface Env extends MetricsEnv { HAFTA_ANAHTARI?: string; SALON: Room; BULUSMA: Room; TURN_ID: string; TURN_KEY: string }
interface Ice { urls: string | string[]; username?: string; credential?: string }

/** Aktarma bilgisinin ömrü, sn: uzun bir maç akşamına yeter, sızan bilgi işe yaramaz. */
const TTL = 4 * 3600;
/** Az adres hızlı toplanır: olağan yol, UDP kapalıysa TLS 443. */
const WAYS = ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'];
const reply = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

/** `tür/KOD` yoksa ya da yer ve ad bozuksa null. */
function roomOf(address: string): string | null {
  const { pathname, searchParams } = new URL(address), [, kind, code] = new RegExp(`^${MEET_PATH}/(${KINDS.join('|')})/([^/]+)$`).exec(pathname) ?? [];
  const seat = searchParams.get('yer');
  return code && isCode(code) && (seat === 'ev' || seat === 'konuk') && isKim(searchParams.get('kim')) ? `${kind}/${code}` : null;
}

export default {
  async scheduled(event: { scheduledTime: number }, env: Env): Promise<void> {
    if (!env.OLCUM) return;
    try { await summarize(env.OLCUM, event.scheduledTime); }
    finally {
      try { await clean(env.OLCUM, env, event.scheduledTime); }
      finally { await forget(env.OLCUM, event.scheduledTime); }
    }
  },
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/hat/hafta' || pathname.startsWith('/hat/hafta/') || pathname === '/hat/panel/hafta') return hafta(request, env);
    if (pathname === BEGIN || pathname === FORM || pathname === '/hat/olcum' || pathname === '/hat/panel' || pathname.startsWith('/hat/panel/')) {
      try { return await metrics(request, env); } catch { return reply({ hata: 'ölçüm' }, 503); }
    }
    const salon = pathname === SALON_PATH, room = roomOf(request.url), socket = salon || room !== null;
    if (!socket && pathname !== '/hat/buz') return reply({ hata: 'yok' }, 404);
    if (socket ? request.headers.get('upgrade')?.toLowerCase() !== 'websocket' : request.method !== 'POST') return reply({ hata: 'yöntem' }, 405);
    if (!env.KOKLER.split(',').includes(request.headers.get('origin') ?? '')) return reply({ hata: 'köken' }, 403);
    // Salonun ve buluşmanın sayacı ayrıdır: yeniden bağlanan hat aktarıcı hakkını yemez.
    if (!(await env.SINIR.limit({ key: (salon ? 'salon:' : room ? 'oda:' : '') + networkOf(request.headers.get('cf-connecting-ip') ?? '') })).success) return reply({ hata: 'sık' }, 429);
    if (salon) return env.SALON.get(env.SALON.idFromName('salon')).fetch(request);
    if (room) return env.BULUSMA.get(env.BULUSMA.idFromName(room)).fetch(request);
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_ID}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { authorization: `Bearer ${env.TURN_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: TTL }),
    });
    if (!r.ok) return reply({ hata: 'aktarıcı' }, 502);
    const { iceServers } = await r.json() as { iceServers: Ice | Ice[] }, key = [iceServers].flat().find(x => x.credential);
    return key ? reply({ turn: [{ urls: WAYS, username: key.username, credential: key.credential }] }) : reply({ hata: 'aktarıcı' }, 502);
  },
};
