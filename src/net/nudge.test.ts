import { expect, it } from 'vitest';
import { Talk } from './chat';
import { Nudges, type Room } from './nudge';

const room = (o: Partial<Room> = {}): Room => ({ playing: false, mates: 0, waiting: false, talk: new Talk(), ...o });

it('odaya biri gelince bir kez haber verir; girdiğim odadakiler haber değildir', () => {
  const n = new Nudges(), talk = new Talk();
  expect(n.step(room({ talk }))).toBeNull(); expect(n.step(room({ talk, mates: 1 }))).toBe('came'); expect(n.step(room({ talk, mates: 1 }))).toBeNull();
  expect(n.step(room({ talk }))).toBeNull(); expect(n.step(null)).toBeNull(); expect(n.step(room({ talk, mates: 2 }))).toBeNull();
});
it('herkes hazırken yalnız ben beklenince ve maç başlayınca haber verir, raunt arasında susar', () => {
  const n = new Nudges(), talk = new Talk(), at = (o: Partial<Room>) => n.step(room({ talk, mates: 1, ...o }));
  at({}); expect(at({ waiting: true })).toBe('ready'); expect(at({ waiting: true })).toBeNull();
  expect(at({ playing: true })).toBe('start'); expect(at({ playing: true })).toBeNull(); expect(at({})).toBeNull();
});
it('yalnız başkasının yeni sözü haberdir; maçın başlaması sözden önce gelir', () => {
  const n = new Nudges(), talk = new Talk(), at = (o: Partial<Room> = {}) => n.step(room({ talk, mates: 1, ...o }));
  talk.hear(false, 'Luc', 'eski'); at(); talk.hear(true, 'Emre', 'ben'); expect(at()).toBeNull();
  talk.hear(false, 'Luc', 'hazır mısın'); expect(at()).toBe('say'); expect(at()).toBeNull();
  talk.hear(false, 'Luc', 'başlıyor'); expect(at({ playing: true })).toBe('start');
});
