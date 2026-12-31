import { afterEach, expect, it, vi } from 'vitest';
import { forgetful } from '../duel/open';
import { challenge, closes } from './kural';
import { League, readList } from './liste';
import { countdown, duration, RULE } from './metin';
import { PATH } from './hat';

const round = challenge(3), now = closes(3) - 10000;
const id = crypto.randomUUID(), ticket = { at: now, id, proof: 'a'.repeat(64) };
const row = { id, name: 'Ada', ms: 123456 };
afterEach(() => vi.unstubAllGlobals());
it('yalnız geçerli listeyi okur ve metinler iki dilde bulunur', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ now, top: [{ ...row, name: '<a>' }], previous: [] }));
  expect(await readList()).toBeNull();
  expect(duration(123456)).toBe('2:03.456');
  expect(countdown(90061000, 'tr')).toBe('1 gün 01:01:01');
  for (let i = 0; i < 8; i++) expect(RULE[challenge(i).rule].tr).not.toEqual(RULE[challenge(i).rule].en);
});
it('imzayı bir kez yollar, listeyi yeniler, kişisel en iyiyi haftaya taşımaz', async () => {
  const save = forgetful(), league = new League(round, save), list = { now, top: [row], previous: [] };
  const send = vi.fn(async (url: string) => Response.json(url === PATH ? list : ticket));
  vi.stubGlobal('fetch', send);
  await league.start('Ada');
  await league.finish(row.ms, 90);
  expect(league.best).toBe(row.ms);
  expect(league.list?.top).toEqual([row]);
  expect(send.mock.calls.map(v => v[0])).toEqual([PATH + '/basla', PATH + '/bitir', PATH]);
  expect(new League(challenge(4), save).best).toBe(0);
});
it('bağlantı yoksa ve ad boşsa yerel süreyi korur, kötü adı kabul etmez', async () => {
  const league = new League(round, forgetful());
  vi.stubGlobal('fetch', () => Promise.reject(Error('ağ yok')));
  expect(await league.start('shit')).toBe(false);
  expect(await league.start('Ada')).toBe(true);
  await league.finish(123456, 60);
  expect(await league.start('')).toBe(true);
  await league.finish(150000, 70);
  expect(league.best).toBe(123456);
  expect(league.state).toBe('local');
});

it('başlangıç kimliğini başka kökene ya da yönlendirmeye göndermez', async () => {
  const send = vi.fn(async (_path: string, _init: RequestInit) => Response.json(ticket));
  vi.stubGlobal('fetch', send);
  const league = new League(round, forgetful());
  await league.start('Ekin');
  expect(send.mock.calls[0]![1]).toMatchObject({ mode: 'same-origin', redirect: 'error', credentials: 'omit' });
});
