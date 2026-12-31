import { isTicket, listName, PATH, uuid, type Entry } from '../src/hafta/hat';
import { challenge, weekOf } from '../src/hafta/kural';
import { COUNT, minimum, minimumHits } from '../src/hafta/sure';
import { networkOf } from '../src/net/signal';
import type { Database } from './depo';
import type { MetricsEnv } from './olcum';

interface Env extends MetricsEnv { HAFTA_ANAHTARI?: string }
const START = PATH + '/basla', END = PATH + '/bitir', PANEL = '/hat/panel/hafta';
/** Eski haftaların satırları bu kadar durur. */
const KEEP = 12;
const MAX = 2048, LIFE = 30 * 60000, LAG = 2500;
const encode = new TextEncoder();
const bytes = (hex: string) => Uint8Array.from(hex.match(/../g)!, x => parseInt(x, 16));
const keyFor = (s: string) => crypto.subtle.importKey('raw', encode.encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const reply = (status: number, data: unknown = null) => Response.json(data, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
type Body = Record<string, unknown>;

async function read(request: Request): Promise<Body | Response> {
  if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return reply(415);
  if (Number(request.headers.get('content-length')) > MAX) return reply(413);
  const reader = request.body?.getReader();
  if (!reader) return reply(400);
  const data = new Uint8Array(MAX);
  let used = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (used + value.length > MAX) { await reader.cancel(); return reply(413); }
      data.set(value, used); used += value.length;
    }
    const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0, used)));
    return body && typeof body === 'object' && !Array.isArray(body) ? body as Body : reply(400);
  } catch { return reply(400); }
}

/** olcum.ts ile aynı panel oturumu. Çerez yalnız /hat/panel altında gelir. */
async function authorized(request: Request, secret: string, now: number): Promise<boolean> {
  const match = /(?:^|;\s*)__Secure-panel=(\d{10})\.([a-f0-9]{64})(?:;|$)/.exec(request.headers.get('cookie') ?? '');
  if (!match) return false;
  const age = Math.floor(now / 1000) - Number(match[1]);
  return age >= 0 && age < 12 * 3600 && crypto.subtle.verify('HMAC', await keyFor(secret), bytes(match[2]!), encode.encode('panel/' + match[1]));
}

async function board(db: Database, now: number): Promise<Response> {
  // Kişinin görünür en iyi denemesi. Eşit sürelerde kimlik sırası sabit.
  const best = (week: number, limit: number) => db.prepare(`SELECT id, ad AS name, ms FROM hafta h
    WHERE h.hafta=? AND h.gizli=0 AND h.id=(
      SELECT id FROM hafta WHERE hafta=h.hafta AND oyuncu=h.oyuncu AND gizli=0 ORDER BY ms,id LIMIT 1)
    ORDER BY ms,id LIMIT ?`).bind(week, limit);
  const week = weekOf(now);
  const [top, previous] = await db.batch([best(week, 50), best(week - 1, 3)]);
  return reply(200, { now, top: top!.results, previous: previous!.results });
}

const signed = (e: Entry, id: string, at: number) => encode.encode(JSON.stringify(['hafta', id, at, e.week, e.kind, e.rule, e.name, e.player]));
async function race(db: Database, secret: string, start: boolean, body: Body, now: number): Promise<Response> {
  const c = challenge(weekOf(now)), { name, player } = body;
  if (body.week !== c.week || body.kind !== c.kind || body.rule !== c.rule) return reply(409);
  if (!uuid(player) || typeof name !== 'string' || !name || name !== listName(name)) return reply(400);
  const entry = { ...c, player, name }, key = await keyFor(secret);
  if (start) {
    const id = crypto.randomUUID();
    const sig = await crypto.subtle.sign('HMAC', key, signed(entry, id, now));
    const proof = Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, '0')).join('');
    return reply(200, { id, at: now, proof });
  }
  const { ticket, ms, hits, won } = body;
  if (!isTicket(ticket) || won !== true || typeof ms !== 'number' || !Number.isSafeInteger(ms) ||
    typeof hits !== 'number' || !Number.isSafeInteger(hits) || hits < minimumHits(c) || hits > 100000) return reply(400);
  const { id, at, proof } = ticket, elapsed = now - at - COUNT;
  if (weekOf(at) !== c.week || elapsed < ms || elapsed > LIFE || ms < minimum(c) || elapsed - ms > LAG) return reply(400);
  if (!await crypto.subtle.verify('HMAC', key, bytes(proof), signed(entry, id, at))) return reply(403);
  // Tek yazma: eşzamanlı iki bitirişten yalnız biri kimliği alır.
  const [saved] = await db.batch([db.prepare(`INSERT INTO hafta(id,hafta,oyuncu,ad,ms,vurus)
    VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING id`).bind(id, c.week, player, name, ms, hits)]);
  return reply(saved!.results.length ? 200 : 409);
}

/** Gece işi: listede artık görünmeyen haftaların adlarını ve kimliklerini siler. */
export const forget = (db: Database, now: number) => db.batch([db.prepare('DELETE FROM hafta WHERE hafta<?').bind(weekOf(now) - KEEP)]);

export async function hafta(request: Request, env: Env): Promise<Response> {
  const { pathname: path, origin, search } = new URL(request.url);
  if (![PATH, START, END, PANEL].includes(path)) return reply(404);
  if (search) return reply(400);
  if (request.method !== (path === PATH ? 'GET' : 'POST')) return reply(405);
  if (path !== PATH && (request.headers.get('origin') !== origin || !env.KOKLER.split(',').includes(origin))) return reply(403);
  const db = env.OLCUM;
  if (!db) return reply(503);
  try {
    const key = 'hafta:' + networkOf(request.headers.get('cf-connecting-ip') ?? '');
    if (!(await env.SINIR.limit({ key })).success) return reply(429);
    if (path === PATH) return await board(db, Date.now());
    const body = await read(request);
    if (body instanceof Response) return body;
    const now = Date.now();
    if (path === PANEL) {
      if (!env.PANEL_ANAHTARI || !await authorized(request, env.PANEL_ANAHTARI, now)) return reply(401);
      if (!uuid(body.id) || typeof body.gizli !== 'boolean') return reply(400);
      const [changed] = await db.batch([db.prepare('UPDATE hafta SET gizli=? WHERE id=? RETURNING id').bind(+body.gizli, body.id)]);
      return reply(changed!.results.length ? 200 : 404);
    }
    return env.HAFTA_ANAHTARI ? await race(db, env.HAFTA_ANAHTARI, path === START, body, now) : reply(503);
  } catch { return reply(503); }
}
