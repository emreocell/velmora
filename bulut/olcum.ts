import { networkOf } from '../src/net/signal';
import { isBatch, isId, MAX_BYTES } from '../src/olcum/schema';
import { report, save, type Database } from './depo';
import { page } from './panel';

import { BEGIN, begin, FORM, LIST, MAX_BODY, change, image, list, submit, type FeedbackEnv } from './bildirim';

export interface MetricsEnv extends FeedbackEnv {
  OLCUM?: Database;
  PANEL_ANAHTARI?: string;
  KOKLER: string;
  SINIR: { limit(o: { key: string }): Promise<{ success: boolean }> };
}
const PANEL = '/hat/panel', LOGIN = PANEL + '/giris', DATA = PANEL + '/veri';
const MAX = 8192, TTL = 12 * 3600, COOKIE = '__Secure-panel';
const encode = new TextEncoder(), hex = (data: ArrayBuffer) => Array.from(new Uint8Array(data), b => b.toString(16).padStart(2,'0')).join('');
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const empty = (status: number) => new Response(null, { status, headers });

/** Content-Length olmayabilir. İlk fazla parçadan sonra okumayı kes. */
async function body(request: Request, max = MAX): Promise<string | Response> {
  if (Number(request.headers.get('content-length')) > max) return empty(413);
  const reader = request.body?.getReader();
  if (!reader) return empty(400);
  const bytes = new Uint8Array(max);
  let used = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (used + value.length > max) { await reader.cancel().catch(() => console.warn("İstek akışı kapanmadı.")); return empty(413); }
      bytes.set(value,used); used += value.length;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0,used));
  } catch { return empty(400); }
}
async function limited(request: Request, env: MetricsEnv, name: string): Promise<boolean> {
  const network = networkOf(request.headers.get('cf-connecting-ip') ?? '');
  const hash = await crypto.subtle.digest('SHA-256', encode.encode(name + Math.floor(Date.now()/86400000) + '/' + network));
  return !(await env.SINIR.limit({ key: name + ':' + hex(hash) })).success;
}

async function ingest(request: Request, env: MetricsEnv): Promise<Response> {
  if (!env.OLCUM) return empty(503);
  if (request.headers.get('sec-gpc') === '1' || request.headers.get('dnt') === '1') return empty(204);
  if (await limited(request,env,'olcum')) return empty(429);
  const raw = await body(request,MAX_BYTES);
  if (typeof raw !== 'string') return raw;
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return empty(400); }
  if (!isBatch(data)) return empty(400);
  const country = (request as Request & { cf?: { country?: string } }).cf?.country;
  await save(env.OLCUM,data,country && /^[A-Z]{2}$/.test(country) ? country : 'XX',Date.now());
  return empty(204);
}

const keyFor = (key: string) => crypto.subtle.importKey('raw',encode.encode(key),{ name: 'HMAC', hash: 'SHA-256' },false,['sign','verify']);
async function login(request: Request, env: MetricsEnv, secret: string): Promise<Response> {
  if (await limited(request,env,'panel')) return empty(429);
  const input = await body(request);
  if (typeof input !== 'string') return input;
  const key = await keyFor(secret);
  // Sabit boylu imzayı Web Crypto karşılaştırır. Giriş ve çerez farklı iletilerdir.
  const proof = await crypto.subtle.sign('HMAC',key,encode.encode('giris/' + secret));
  if (!await crypto.subtle.verify('HMAC',key,proof,encode.encode('giris/' + input))) return empty(401);
  const issued = Math.floor(Date.now()/1000);
  const signature = await crypto.subtle.sign('HMAC',key,encode.encode('panel/' + issued));
  return new Response(null, { status: 204, headers: { ...headers,
    'set-cookie': `${COOKIE}=${issued}.${hex(signature)}; Path=${PANEL}; Max-Age=${TTL}; HttpOnly; Secure; SameSite=Strict` } });
}

async function authorized(request: Request, secret: string): Promise<boolean> {
  const token = request.headers.get('cookie')?.split(';').map(v => v.trim()).find(v => v.startsWith(COOKIE + '='));
  const match = token?.slice(COOKIE.length+1).match(/^(\d{10})\.([a-f0-9]{64})$/);
  if (!match) return false;
  const age = Math.floor(Date.now()/1000)-Number(match[1]);
  if (age < 0 || age >= TTL) return false;
  const signature = Uint8Array.from(match[2].match(/../g)!, v => parseInt(v,16));
  return crypto.subtle.verify('HMAC',await keyFor(secret),signature,encode.encode('panel/' + match[1]));
}

export async function metrics(request: Request, env: MetricsEnv): Promise<Response> {
  const { pathname, search, searchParams, origin } = new URL(request.url);
  const ingesting = pathname === '/hat/olcum', secret = env.PANEL_ANAHTARI;
  const status = /^\/hat\/panel\/bildirim\/([a-f0-9]{32})$/.exec(pathname)?.[1];
  const photo = /^\/hat\/panel\/resim\/([a-f0-9]{32})$/.exec(pathname)?.[1];
  const form = pathname === FORM || pathname === BEGIN;
  if (!ingesting && !form && (!secret || (!status && !photo && ![PANEL,DATA,LOGIN,LIST].includes(pathname)))) return empty(404);
  if (pathname !== DATA && pathname !== LIST && search) return empty(400);
  if (ingesting || form || status || pathname === LOGIN) {
    if (request.method !== 'POST') return empty(405);
    const from = request.headers.get('origin');
    if (!from || from !== origin || !env.KOKLER.split(',').includes(from)) return empty(403);
    if (ingesting) return ingest(request,env);
    if (pathname === LOGIN) return login(request,env,secret!);
    if (status && !await authorized(request,secret!)) return empty(401);
    if (!env.OLCUM) return empty(503);
    if (form && await limited(request,env,'bildirim')) return empty(429);
    if (pathname === BEGIN) {
      if (request.body && await body(request,0) !== '') return empty(400);
      return Response.json(await begin(env.OLCUM),{ headers });
    }
    const ticket = request.headers.get('x-form');
    if (form && !isId(ticket)) return empty(400);
    const raw = await body(request,form ? MAX_BODY : 128);
    if (typeof raw !== 'string') return raw;
    return empty(status ? await change(env.OLCUM,status,raw) : await submit(env.OLCUM,env,raw,ticket!));
  }
  if (request.method !== 'GET') return empty(405);
  if (pathname === PANEL) return page(headers);
  if (!await authorized(request,secret!)) return empty(401);
  if (!env.OLCUM) return empty(503);
  if (pathname === LIST) {
    const result = await list(env.OLCUM,searchParams);
    return result ? Response.json(result,{ headers }) : empty(400);
  }
  if (photo) {
    const object = await image(env.OLCUM,env,photo);
    return object ? new Response(object.body,{ headers: { ...headers, 'content-type': 'image/webp', 'cross-origin-resource-policy': 'same-origin' } }) : empty(404);
  }
  const days = searchParams.get('gun') ?? '7';
  if (searchParams.size > 1 || (search && !searchParams.has('gun')) || !['1','7','30'].includes(days)) return empty(400);
  return Response.json(await report(env.OLCUM,Date.now(),Number(days)), { headers });
}
