import cfg from '../game.config.json';
import type { Lang } from './contracts';

export const GAME = cfg;
/** Metindeki {{name}}, {{hero}}, {{author}} yerlerini doldurur. */
export const fill = (s: string): string =>
  s.replaceAll('{{name}}', cfg.name).replaceAll('{{hero}}', cfg.heroName).replaceAll('{{author}}', cfg.author);
export const tagline = (lang: Lang): string => cfg.tagline[lang];
