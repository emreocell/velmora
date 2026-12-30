import { describe, it } from 'vitest';
import { ORDERS, PICKS, playThrough } from './testing';

describe('robot oyuncu bütün hikâyeyi oynar', () => {
  // Altı sıralama, altı seçim yolunun birer tanesiyle eşleşir.
  it.each(ORDERS.map((order, i) => [order.join(' → '), PICKS[i]!, order] as const).slice(3, 6))('%s, %o', (_, picks, order) => playThrough(order, picks), 300_000);
});
