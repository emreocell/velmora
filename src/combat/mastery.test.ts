import { describe, expect, it } from 'vitest';
import { ELEMENTS } from './balance';
import { GAIN, GUARDIAN_ELEMENT, Mastery, REACTION_AT_TOP, STEPS, TOP_RANK, inherited, mightOf, rankAt, reactionMight } from './mastery';

const trained = (element: 'fire' | 'frost', hits: number, kinds = 1): Mastery => { const m = new Mastery(); for (let i = 0; i < hits; i++) m.hit(element, `tur-${i % kinds}`); return m; };

describe('ustalık', () => {
  it('isabet doldurur, tepkime iki elemente daha çok öğretir, koruyucu tam bir basamak verir', () => {
    const m = new Mastery(); m.hit('fire', 'it'); expect(m.points.fire).toBe(GAIN.first + GAIN.hit); m.hit('storm', 'it'); const met = m.points.storm; m.hit('storm', 'it'); expect(m.points.storm - met).toBeLessThan(GAIN.hit); expect(m.points.storm - met).toBeLessThan(GAIN.reaction); m.react('frost', 'wind'); expect(m.points.frost).toBe(GAIN.reaction); expect(m.points.wind).toBe(GAIN.reaction); 
    const share = m.share('wind'); m.calm('cliff-crane'); expect(m.rank('wind')).toBe(2); expect(m.share('wind')).toBeCloseTo(share); m.calm('cliff-crane'); expect(m.rank('wind')).toBe(2);
  });
  it('aynı düşman giderek az öğretir, çeşit daha çok öğretir, hiç kesilmez', () => {
    const one = trained('fire', 60), many = trained('fire', 60, 6); expect(many.points.fire).toBeGreaterThan(one.points.fire * 1.4);
    const early = trained('frost', 10).points.frost, late = trained('frost', 110).points.frost - trained('frost', 100).points.frost; expect(late).toBeLessThan(early * 0.25); expect(late).toBeGreaterThan(0);
  });
  it('zayıf düşmanı döverek son basamağa çıkmak yüzlerce isabet ister', () => { expect(trained('fire', 250).rank('fire')).toBeLessThan(TOP_RANK); });
  it('tekrar dövüşü öğretir; art arda aynı koruyucu azalır, araya giren sayacı başa alır', () => {
    const m = new Mastery(), won = (kind: string, e: 'fire' | 'wind'): number => { const before = m.points[e]; m.repeat(kind); return m.points[e] - before; };
    const first = won('root-mother', 'fire'), second = won('root-mother', 'fire'), third = won('root-mother', 'fire'); expect(first).toBe(GAIN.again); expect(second).toBeLessThan(first); expect(third).toBeLessThan(second);
    won('cliff-crane', 'wind'); expect(won('root-mother', 'fire')).toBeCloseTo(first);
  });
  it('basamak bir kez duyurulur; kayıt sessizce aynı yere döner', () => {
    const heard: string[] = [], m = new Mastery((e, rank) => heard.push(`${e}${rank}`)); for (let i = 0; i < 8; i++) m.hit('fire', `tur-${i}`); expect(heard).toEqual(['fire2', 'fire3']);
    m.calm('root-mother'); m.repeat('root-mother'); const back = new Mastery((e, rank) => heard.push(`geri-${e}${rank}`)); back.restore(JSON.parse(JSON.stringify(m.save()))); expect(back.save()).toEqual(m.save()); expect(heard.some((h) => h.startsWith('geri'))).toBe(false);
  });
  it('bozuk kayıt oyunu bozmaz', () => { const m = new Mastery(); m.restore({ points: { fire: 1e9, frost: -4, wind: NaN } } as never); expect(ELEMENTS.map((e) => m.rank(e))).toEqual([5, 1, 1, 1]); });
  it('eski kayıt ilerlenen hikâyeye uygun basamakla açılır', () => {
    const ranks = (felled: string[]): number[] => { const m = new Mastery(); m.restore(inherited(felled)); return ELEMENTS.map((e) => m.rank(e)); };
    expect(ranks([])).toEqual([1, 1, 1, 1]); expect(ranks(['stone-sentinel'])).toEqual([2, 2, 2, 3]); expect(Math.min(...ranks(['stone-sentinel', 'root-mother', 'cliff-crane', 'frost-stag']))).toBeGreaterThanOrEqual(4);
    expect(ranks(Object.keys(GUARDIAN_ELEMENT))).toEqual([5, 5, 5, 5]);
  });
  it('basamak hasarı ve son basamağın tepkimesi', () => { expect(mightOf(1)).toBe(1); expect(mightOf(5)).toBeCloseTo(1.08 ** 4); expect(reactionMight(4, 4)).toBe(1); expect(reactionMight(1, 5)).toBe(REACTION_AT_TOP); expect(STEPS.map(rankAt)).toEqual([1, 2, 3, 4, 5]); });
});
