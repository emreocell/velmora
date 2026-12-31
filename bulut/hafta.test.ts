import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, expect, it, vi } from 'vitest';
import { challenge, closes, weekOf } from '../src/hafta/kural';
import { COUNT, minimum } from '../src/hafta/sure';
import { createSave } from '../src/core/save';
import { League } from '../src/hafta/liste';
import { listName } from '../src/hafta/hat';
import type { Database } from './depo';
import { metrics } from './olcum';
import { forget, hafta } from './hafta';

const HOME = 'https://oyun.test', PATH = '/hat/hafta', PANEL = '/hat/panel/hafta';
const now = Date.parse('2026-12-31T10:00Z'), c = challenge(weekOf(now)), ms = 90000;
const play = { ...c, name: 'Kış Güneşi', player: crypto.randomUUID() };
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function local() {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(now);
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./hafta.sql', import.meta.url), 'utf8'));
  const env = {
    KOKLER: HOME, HAFTA_ANAHTARI: crypto.randomUUID(), PANEL_ANAHTARI: crypto.randomUUID(),
    SINIR: { limit: async () => ({ success: true }) },
    OLCUM: {
      prepare: (sql: string) => ({ bind: (...args: string[]) => ({ run: () => db.prepare(sql).all(...args) }) }),
      batch: async (q: { run(): unknown[] }[]) => q.map(x => ({ results: x.run() })),
    } as unknown as Database,
  };
  const call = (path = PATH, data?: unknown, headers = {}) => hafta(new Request(HOME + path, {
    method: data === undefined ? 'GET' : 'POST', headers: { origin: HOME, 'content-type': 'application/json', ...headers }, body: JSON.stringify(data),
  }), env);
  const start = async () => (await call(PATH + '/basla', play)).json() as Promise<Record<string, unknown>>;
  const finish = (ticket: unknown, changes = {}) => call(PATH + '/bitir', { ...play, ticket, ms, hits: 100, won: true, ...changes });
  return { db, env, call, start, finish };
}

it('16 harf, Türkçe, İngilizce ve ayrılmış kaba söz', () => {
  expect(listName('  <İpek>   Şafak  ')).toBe('İpek Şafak');
  expect(listName('1234567890abcdefg')).toBe('1234567890abcdef');
  for (const name of ['S.İ-K.T.İ.R', 'f-u c k', 'orospu', '💥', '...']) expect(listName(name)).toBe('');
});
it('imza, hafta, kural, ad, alt sınır, saat ve zafer özeti denetlenir', async () => {
  const { start, finish, call, env } = local(), ticket = await start();
  expect((await finish(ticket)).status).toBe(400);
  vi.setSystemTime(now + COUNT + minimum(c) - 1);
  expect((await finish(ticket, { ms: minimum(c) - 1 })).status).toBe(400);
  vi.setSystemTime(now + COUNT + ms);
  for (const bad of [{ hits: 0 }, { hits: 1 }, { hits: 1.5 }, { won: false }, { rule: 'x' }, { kind: 'x' }, { ms: ms - 10000 },
    { week: c.week - 1 }, { name: 'Ada' }, { player: crypto.randomUUID() }, { ticket: { ...ticket, at: now - 1 } }])
    expect((await finish(ticket, bad)).ok).toBe(false);
  vi.setSystemTime(now + COUNT + 31 * 60000);
  expect((await finish(ticket, { ms: 31 * 60000 })).ok).toBe(false);
  vi.setSystemTime(closes(c.week));
  expect((await finish(ticket)).ok).toBe(false);
  expect((await call(PATH + '/basla', play, { origin: 'https://other.test' })).status).toBe(403);
  expect((await call(PATH + '/basla', 'x'.repeat(5000))).status).toBe(413);
  env.SINIR.limit = async () => ({ success: false });
  expect((await call(PATH + '/basla', play)).status).toBe(429);
});
it('tek kullanım, en iyi 50, geçen hafta, panel yetkisi ve görünürlük', async () => {
  const { start, finish, call, db, env } = local(), ticket = await start();
  vi.setSystemTime(now + COUNT + ms + 100);
  expect((await Promise.all([finish(ticket), finish(ticket)])).filter(x => x.ok)).toHaveLength(1);
  const list = async () => (await call()).json() as Promise<{ top: { id: string; ms: number }[]; previous: unknown[] }>;
  const [row] = (await list()).top;
  expect(row?.ms).toBe(ms);
  const body = { id: row!.id, gizli: true };
  expect((await call(PANEL, body)).status).toBe(401);
  const login = await metrics(new Request(HOME + '/hat/panel/giris', { method: 'POST', body: env.PANEL_ANAHTARI, headers: { origin: HOME } }), env);
  const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
  expect((await call(PANEL, body, { cookie })).ok).toBe(true);
  expect((await list()).top).toHaveLength(0);
  expect((await call(PANEL, { ...body, gizli: false }, { cookie })).ok).toBe(true);
  const insert = db.prepare('INSERT INTO hafta(id,hafta,oyuncu,ad,ms,vurus) VALUES (?,?,?,?,?,?)');
  for (let i = 1; i <= 55; i++) insert.run(crypto.randomUUID(), c.week, String(i), 'Ada', ms + i, 42);
  insert.run(crypto.randomUUID(), c.week, play.player, 'Ada', ms + 1, 42);
  expect((await list()).top.map(x => x.ms)).toEqual(Array.from({ length: 50 }, (_, i) => ms + i));
  vi.setSystemTime(closes(c.week));
  expect((await list()).previous).toHaveLength(3);
});

it('oyunun gönderdiği süre ve herkese açık ad aynı hat üzerinden geri gelir', async () => {
  const { call } = local(), league = new League(c, createSave(null));
  vi.stubGlobal('fetch', (path: string, init: RequestInit) =>
    call(path, init.body ? JSON.parse(String(init.body)) : undefined));
  expect(await league.start('Kış Güneşi')).toBe(true);
  vi.setSystemTime(now + COUNT + ms + 180);
  await league.finish(ms, 80);
  expect(league.state).toBe('saved');
  expect(league.list?.top).toMatchObject([{ ms, name: 'Kış Güneşi' }]);
  expect(Object.keys(league.list!.top[0]!).sort()).toEqual(['id', 'ms', 'name']);
});

it('gece işi on iki haftadan eski satırı siler, yenisini tutar', async () => {
  const { db, env } = local(), week = weekOf(now), add = db.prepare("INSERT INTO hafta(id,hafta,oyuncu,ad,ms,vurus) VALUES (?,?,'k','Ada',90000,40)");
  for (const w of [week, week - 12, week - 13]) add.run(crypto.randomUUID(), w);
  await forget(env.OLCUM, now);
  expect(db.prepare('SELECT hafta FROM hafta ORDER BY hafta').all().map((r) => r.hafta)).toEqual([week - 12, week]);
});
