import { expect, it } from 'vitest';
import { KINDS } from '../birlikte/protocol';
import { challenge, closes, weekOf } from './kural';

it('pazartesi İstanbul gece yarısında ve yalnız o anda değişir', () => {
  const monday = Date.parse('2026-12-28T00:00:00+03:00'), w = weekOf(monday);
  expect(weekOf(monday - 1)).toBe(w - 1);
  expect(closes(w - 1)).toBe(monday);
  expect(weekOf(Date.parse('2027-01-03T23:59:59+03:00'))).toBe(w);
  expect(weekOf(closes(w))).toBe(w + 1);
});
it('her koruyucu her kuralla gelir, ardışık haftalar farklıdır', () => {
  const pairs = new Set<string>();
  for (let week = -20; week < 20; week++) {
    const c = challenge(week);
    expect(challenge(week)).toEqual(c);
    expect(KINDS).toContain(c.kind);
    expect(challenge(week + 1).kind).not.toBe(c.kind);
    pairs.add(c.kind + c.rule);
  }
  expect(pairs.size).toBe(40);
});
