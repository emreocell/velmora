import { t } from './types';

/** Sırası gelmemiş güce uzanınca kahramanın kendi kendine dediği; her biri bir kez. */
export const LOCKED = {
  flight: t('Asasız uçulmaz. Bu evde tek asa var, o da ustamın.', 'No staff, no flying. There is one staff in the house, and it is my master\'s.'),
  spells: t('Büyüyü kitaptan biliyorum, parmaklarım bilmiyor. Daha sırası değil.', 'I know spells from books. My fingers do not. Not yet.'),
  judgement: t('Yıldırım beni daha tanımıyor. Kendini göstermesini beklemeliyim.', 'Lightning does not know me yet. I will wait until it shows itself.'),
};
export type Lock = keyof typeof LOCKED;
