/** Ustalık oyunun içinde: hikâyenin temposu, kayıt, eski kayıt ve tekrar dövüşleri. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GAIN, GUARDIAN_ELEMENT, HOLD_RANK } from '../combat/mastery';
import { ELEMENTS } from './spellbook';
import { memory, open, ORDERS, playTo } from './testing';

/** İlk koruyucudan ve son ikisinden önce en ileri elementin en az basamağı. */
const DUE = { first: 2, late: 4 }, LATE = ['last-guardian-storm', 'last-guardian-crown'];
/** Hikâye başına bir satır: koruyucudan önceki basamaklar (ateş buz rüzgâr yıldırım), süre, düşüş. */
const table: string[] = [];
/** Ekransız koşuda koruyucu dokuları yüklenmez; uyarıları tabloyu boğmasın. */
beforeAll(() => { for (const channel of ['warn', 'error'] as const) vi.spyOn(console, channel).mockImplementation(() => undefined); });

describe('hikâyeyi düz oynayan robot basamaklara zamanında varır', () => {
  afterAll(() => console.log(['sıra | koruyucudan önceki basamaklar', ...table].join('\n')));
  it.each(ORDERS)('%s → %s → %s', async (...order) => {
    const s = await open(memory().save(), order), before = new Map<string, number[]>(); let falls = 0, down = false;
    const ranks = (): number[] => ELEMENTS.map((e) => s.flow.craft.rank(e));
    s.game.ctx.events.on('guardian:start', ({ kind }) => { if (!before.has(kind)) before.set(kind, ranks()); });
    const seconds = s.until(() => { if (s.flow.fallen && !down) falls++; down = s.flow.fallen; return s.robot.finished; });
    table.push(`${order.join('-')} | ${[...before].map(([kind, r]) => `${kind} ${r.join('')}`).join(' | ')} | son ${ranks().join('')} | ${seconds.toFixed(0)} sn | düşüş ${falls}`);
    expect([...before.keys()].sort()).toEqual(Object.keys(GUARDIAN_ELEMENT).sort());
    expect(Math.max(...before.get('stone-sentinel')!)).toBeGreaterThanOrEqual(DUE.first);
    for (const kind of LATE) expect(Math.max(...before.get(kind)!), kind).toBeGreaterThanOrEqual(DUE.late);
    // Son koruyucuya gelen oyuncunun her elementinde basılı tutmak açıktır.
    expect(Math.min(...before.get(LATE[1]!)!)).toBeGreaterThanOrEqual(HOLD_RANK[1]);
  }, 600_000);
});

describe('ustalığın kaydı', () => {
  it('kapatılıp açılan oyunda basamaklar durur; yeni oyun sıfırlar', async () => {
    const disk = memory(), s = await open(disk.save()), { mastery } = s.flow.craft; mastery.points.wind = 30; mastery.hit('fire', 'it'); s.flow.store();
    const next = await open(disk.save()); expect(next.flow.craft.save()).toEqual(s.flow.craft.save()); expect(next.flow.view.mastery!.ranks).toEqual([1, 1, 3, 1]); expect(next.flow.view.mastery!.rise).toBeNull();
    next.flow.begin(true); expect(next.flow.view.mastery!.ranks).toEqual([1, 1, 1, 1]);
  });
  it('ustalıktan önceki kayıt, yatıştırılan koruyuculara göre basamak bulur', async () => {
    const disk = memory(), s = await playTo('drawing.0', disk.save()); s.flow.store(); let stripped = 0;
    for (const [key, text] of disk.storage) disk.storage.set(key, JSON.stringify(JSON.parse(text), (k, v) => (k === 'mastery' ? (stripped++, undefined) : v)));
    expect(stripped).toBeGreaterThan(0);
    const { craft } = (await open(disk.save())).flow; expect(craft.mastery.has('stone-sentinel')).toBe(true); expect(ELEMENTS.map((e) => craft.rank(e))).toEqual([2, 2, 2, 3]);
  }, 60_000);
});

it.each(['guardian.again', 'guardian:again'])('%s: tekrar galibiyeti elementine öğretir, art arda azalır', async (id) => {
  const { flow, game } = await open(memory().save()), { points } = flow.craft.mastery, won = (kind: string, e: 'fire' | 'frost'): number => { const was = points[e]; game.ctx.events.emit(id as 'guardian:start', { kind } as never); return points[e] - was; };
  expect(won('root-mother', 'fire')).toBe(GAIN.again); const second = won('root-mother', 'fire'); expect(second).toBeLessThan(GAIN.again); expect(won('root-mother', 'fire')).toBeLessThan(second);
  expect(won('frost-stag', 'frost')).toBe(GAIN.again); expect(won('root-mother', 'fire')).toBeCloseTo(GAIN.again);
});
