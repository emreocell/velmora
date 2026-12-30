/** Worker'ın kapısı: yol, yöntem, köken ve ağ başına sınır. Dışarı istek çıkmaz. */
import { expect, it } from 'vitest';
import worker from '../../bulut/index';
import { SALON_PATH } from '../salon/protocol';
import { MEET_PATH } from './signal';

const HOME = 'https://oyun.test', ROOM = `${MEET_PATH}/duel/ABCDE?yer=konuk&kim=${'k'.repeat(20)}`;
function door(open = true) {
  const keys: string[] = [], rooms: string[] = [];
  const room = { idFromName: (name: string): unknown => name, get: (id: unknown) => ({ fetch: () => { rooms.push(String(id)); return Promise.resolve(new Response('girdi')); } }) };
  const env = { SALON: room, BULUSMA: room, TURN_ID: '', TURN_KEY: '', KOKLER: HOME, SINIR: { limit: ({ key }: { key: string }) => { keys.push(key); return Promise.resolve({ success: open }); } } };
  const knock = async (path: string, ip = '203.0.113.9', headers: Record<string, string> = { origin: HOME, upgrade: 'websocket' }): Promise<number> =>
    (await worker.fetch(new Request(HOME + path, { headers: { ...headers, 'cf-connecting-ip': ip } }), env)).status;
  return { keys, rooms, knock };
}

it('yanlış yol, yöntem ve köken odaya da sınıra da varmaz', async () => {
  const { keys, rooms, knock } = door();
  expect(await knock('/hat/yok')).toBe(404); expect(await knock(`${MEET_PATH}/duel/abc?yer=ev&kim=x`)).toBe(404);
  expect(await knock('/hat/buz')).toBe(405); expect(await knock(SALON_PATH, '', { origin: HOME })).toBe(405);
  expect(await knock(SALON_PATH, '', { upgrade: 'websocket' })).toBe(403); expect(await knock(ROOM, '', { origin: 'https://baska.test', upgrade: 'websocket' })).toBe(403);
  expect(keys).toEqual([]); expect(rooms).toEqual([]);
});
it('sınır ağ başınadır: IPv6 adresini değiştiren aynı sayaca düşer', async () => {
  const { keys, rooms, knock } = door();
  for (const ip of ['2001:db8:0:7::1', '2001:db8:0:7:a::2', '2001:db8:0:8::1']) expect(await knock(ROOM, ip)).toBe(200);
  expect(keys[1]).toBe(keys[0]); expect(keys[2]).not.toBe(keys[0]); expect(rooms).toEqual(Array(3).fill('duel/ABCDE'));
  await knock(SALON_PATH, '2001:db8:0:7::1'); expect(keys[3]).not.toBe(keys[0]); expect(rooms[3]).toBe('salon');
});
it('sınırı aşan odaya varmaz', async () => {
  const { rooms, knock } = door(false); expect(await knock(ROOM)).toBe(429); expect(rooms).toEqual([]);
});
