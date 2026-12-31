import { expect, it, vi } from 'vitest';
import { matchLog } from './match';

it('bir maç bir kez başlar ve biter; raundlar ve duraklama yeni maç sayılmaz', () => {
  const measure = vi.fn(); let now = 100; const log = matchLog(measure, () => now);
  log('count', 'duello', true); log('fight', 'duello', true); now += 30; log('rest', 'duello', true); log('fight', 'duello', true); log('pause', 'duello', true); log('fight', 'duello', true); now += 12.4; log('done', 'duello', true); log('done', 'duello', true);
  expect(measure.mock.calls).toEqual([['mac', { mod: 'duello', durum: 'basladi', sure: 0, robot: true }], ['mac', { mod: 'duello', durum: 'bitti', sure: 42, robot: true }]]);
});
it('bırakılan maç bitmiş yazılmaz, sonraki yeniden başlar', () => {
  const measure = vi.fn(), log = matchLog(measure, () => 0);
  log('fight', 'birlikte', false); log('lobby', 'birlikte', false); log('fight', 'birlikte', false); log('won', 'birlikte', false);
  expect(measure.mock.calls.map(([, m]) => m.durum)).toEqual(['basladi', 'basladi', 'bitti']);
});

it('bekleme, sonuç, bağlantı yolu ve gecikme dilimi maç başına bir kez', () => {
  const measure = vi.fn(); let now = 0;
  const log = matchLog(measure, () => now);
  log('lobby','duello',false); now = 5; log('count','duello',false);
  now = 8; log('fight','duello',false); now = 17;
  log('done','duello',false,'bow',0.09,true,'kazandi');
  expect(measure).toHaveBeenCalledWith('karsilasma',{ mod: 'duello', sure: 9, bekleme: 8, sonuc: 'kazandi', silah: 'bow', gecikme: '50-99', yol: 'p2p' });
});
