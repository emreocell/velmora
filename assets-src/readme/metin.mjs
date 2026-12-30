/** Şablonları doldurur. Saf okumadır: `uret.mjs` yazar, `tools/check-name.mjs` yazılanın bununla aynı olduğunu sınar. */
import { readFileSync } from 'node:fs';

const here = (file) => new URL(file, import.meta.url), json = (file) => JSON.parse(readFileSync(here(file), 'utf8'));
export const PAGES = { 'README.md': 'en', 'README.tr.md': 'tr' };
/** Oynanacak adres yokken yerini görünür biçimde tutan söz. */
const WAITING = { en: '<b>Play in the browser</b> · <i>address coming soon</i>', tr: '<b>Tarayıcıda oyna</b> · <i>adres yakında</i>' }, PLAY = { en: 'Play in the browser', tr: 'Tarayıcıda oyna' };
/** Sürüm numarası yazı olarak gelir ve noktasını korur. */
const decimal = (n, lang) => (typeof n === 'number' && lang === 'tr' ? String(n).replace('.', ',') : String(n));

export function pages() {
  const game = json('../../game.config.json'), { adres } = json('./ayar.json'), numbers = json('./sayilar.json');
  return Object.fromEntries(Object.entries(PAGES).map(([file, lang]) => {
    const words = { name: game.name, hero: game.heroName, tagline: game.tagline[lang], author: game.author, authorUrl: game.authorUrl, adres, oyna: adres ? `<a href="${adres}"><b>${PLAY[lang]}</b></a>` : WAITING[lang], ...Object.fromEntries(Object.entries(numbers).map(([k, v]) => [`sayi.${k}`, decimal(v, lang)])) };
    return [file, readFileSync(here(`./sablon/README.${lang}.md`), 'utf8').replace(/\r/g, '').replace(/\{\{([\w.]+)\}\}/g, (all, key) => { if (words[key] === undefined) throw new Error(`${file}: ${all} bilinmiyor`); return words[key]; })];
  }));
}
