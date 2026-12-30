import type { Localized } from '../contracts';
import { NPCS } from './npcs';
import { REGION_NAMES } from './quests';
import { t, type Trigger } from './types';

/** Hedef yıldızının altında yazan ad: eşya, yaratık ve sahne yerleri. */
export const PLACES: Record<string, Localized> = {
  sunwort: t('Güneş otu', 'Sunwort'), 'oda-staff': t('Ustanın asası', 'Master\'s staff'), 'half-drawing': t('Uçuşan çizim', 'Drifting sketch'),
  'bell-clapper': t('Çan dili', 'Bell clapper'), 'root-page': t('Katalog sayfası', 'Catalogue page'),
  'ink-hound': t('Mürekkep İtleri', 'Ink Hounds'), 'ice-fish': t('Buz Balıkları', 'Ice Fish'), 'stone-sentinel': t('Taş Nöbetçi', 'Stone Sentinel'),
  'cliff-crane': t('Uçurum Turnası', 'Cliff Crane'), 'root-mother': t('Kök Ana', 'Root Mother'), 'frost-stag': t('Ayaz Geyiği', 'Frost Stag'),
  'last-guardian-storm': t('Son Koruyucu', 'Last Guardian'), 'last-guardian-crown': t('Son Koruyucu', 'Last Guardian'),
  hush: t('Suskunlar', 'Hushes'), 'oda-letter': t('Parlak şişe', 'Glowing bottle'), 'windteeth.chimed': t('Çan meydanı', 'Bell yard'), 'windteeth.risen': t('Akımın tepesi', 'Top of the current'), 'tide.returned': t('Fener lambası', 'Lighthouse lamp'),
  'sentinel.wrists': t('Taş Nöbetçi', 'Stone Sentinel'), 'drawing.matched': t('Yarık kubbe', 'Broken dome'), 'seal.drawn': t('Göğün yırtığı', 'The torn sky'),
};
/** Kişilerin adı iki dilde aynıdır. */
const person = (id: string): Localized => { const { name } = NPCS.find((n) => n.id === id)!; return { tr: name, en: name }; };

export function goalName(when: Trigger): Localized {
  if (when.on === 'region') return REGION_NAMES[when.region];
  if (when.on === 'talk') return person(when.npc);
  if (when.on === 'flag' && when.flag === 'sky.torn') return person('oda');
  return PLACES[when.on === 'defeat' ? when.target : when.on === 'collect' ? when.item : when.flag]!;
}
