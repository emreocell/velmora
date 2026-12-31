import game from '../game.config.json';
import { settings } from '../src/olcum/schema';
import { PLACES as TARGETS } from '../src/story/goals';
import { QUESTS, REGION_NAMES } from '../src/story/quests';
import { ELEMENT_NAMES, GRAND_NAMES, TEXT, heldName } from '../src/ui/metin';
import { script } from './panel-betik';
import { style } from './panel-stil';

/** Bölgenin sitedeki resmi. Gözlemevinin kendi resmi yok, tepeden vadiye bakan çizim durur. */
const PLACES = { observatory: 'anime/kapanis', goldenfield: 'dunya/altinova', mirrorcove: 'dunya/ayna', windteeth: 'dunya/ruzgar',
  rootlibrary: 'dunya/kok', froststrait: 'dunya/ayaz', ashcrown: 'dunya/kul' } as const;
/** Adımların adı oyundaki hedef cümlesidir; tuş işaretleri panelde gereksiz. */
const story = QUESTS.map(({ id, title, region, steps }) => ({
  id, ad: title.tr, resim: `/site/${PLACES[region]}-kucuk.avif`,
  adimlar: steps.map(({ goal }) => goal.tr.replace(/\s*\{\{.*?\}\}/g, '')),
}));
const places = Object.fromEntries(Object.entries(REGION_NAMES).map(([id, name]) => [id, name.tr]));
const GUARDIANS = { 'stone-sentinel': 'nobetci', 'cliff-crane': 'turna', 'root-mother': 'kok', 'frost-stag': 'geyik', 'last-guardian-storm': 'ejder', 'last-guardian-crown': 'ejder' };
const WEAPONS = { sword: 'Kılıç', staff: 'Asa', bow: 'Yay' } as const, weapons = Object.keys(WEAPONS) as (keyof typeof WEAPONS)[];
const elements = Object.keys(ELEMENT_NAMES) as (keyof typeof ELEMENT_NAMES)[];
const SETTINGS: Record<(typeof settings)[number], string> = {
  lang: TEXT.language.tr, reducedMotion: TEXT.calm.tr, minimap: 'Küçük harita', keys: 'Tuşlar', gauge: 'FPS göstergesi', textSize: 'Yazı boyu',
  quality: TEXT.quality.tr, music: TEXT.music.tr, effects: TEXT.effects.tr, ambience: TEXT.ambience.tr, mouse: TEXT.mouse.tr, shake: TEXT.shake.tr,
  tiring: TEXT.tiring.tr, numbers: TEXT.numbers.tr, slowHold: TEXT.slowHold.tr,
};
/** Ölçümdeki kısa adların panelde okunan karşılığı; oyunun kendi sözlüğünden. */
export const names = {
  boss: Object.fromEntries(Object.entries(GUARDIANS).map(([id, art]) => [id, { ad: TARGETS[id]!.tr + (id.endsWith('storm') ? ', bulutta' : id.endsWith('crown') ? ', kraterde' : ''), resim: `/site/anime/boss-${art}-kucuk.avif` }])),
  silah: WEAPONS,
  buyu: Object.fromEntries(weapons.flatMap((w) => [[`${w}-seal`, `${GRAND_NAMES[w].tr} (mühür)`],
    ...elements.flatMap((e) => ([0, 1, 2] as const).map((n) => [`${w}-${e}${n ? `-${n}` : ''}`, heldName(w, e, n).tr]))])) as Record<string, string>,
  film: { acilis: 'Açılış', ...Object.fromEntries(Object.entries({ nobetci: 'Taş Nöbetçi', turna: 'Uçurum Turnası', kok: 'Kök Ana', geyik: 'Ayaz Geyiği', kiyi: 'Kıyı', ejder: 'Ejder' })
    .flatMap(([id, name]) => [[`${id}-once`, `${name}, önce`], [`${id}-sonra`, `${name}, sonra`]])), 'kapanis-1': 'Kapanış 1', 'kapanis-2': 'Kapanış 2' } as Record<string, string>,
  ayar: SETTINGS,
  neden: { world: 'Düşme ya da çevre', enemy: 'Düşman', player: 'Başka oyuncu', diger: 'Bilinmiyor', ...Object.fromEntries(elements.map((e) => [e, ELEMENT_NAMES[e].tr])) } as Record<string, string>,
};
const data = (id: string, x: unknown) => `<script type="application/json" id="${id}">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`;
const TABS = [['genel', 'Genel'], ['oyuncular', 'Oyuncular'], ['hikaye', 'Hikâye'], ['maclar', 'Maçlar'], ['savas', 'Savaş'], ['hiz', 'Hız'], ['mesajlar', 'Mesajlar']] as const;
const DAYS = [[1, 'Bugün'], [7, '7 gün'], [30, '30 gün']] as const;

const tabs = TABS.map(([id, name], i) => `<button type="button" role="tab" id="s-${id}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${name}</button>`).join('');
const panels = TABS.map(([id], i) => `<div role="tabpanel" id="${id}" aria-labelledby="s-${id}" tabindex="0"${i ? ' hidden' : ''}></div>`).join('');
const days = DAYS.map(([n, name]) => `<label><input type="radio" name="gun" value="${n}"${n === 7 ? ' checked' : ''}>${name}</label>`).join('');

/** Tek sayfa. Veri yalnız metin düğümlerine, sayılar SVG ölçülerine gider. */
export function page(headers: Record<string, string>): Response {
  const nonce = crypto.randomUUID();
  const csp = `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`;
  return new Response(`<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${game.name} · Yönetim</title><style nonce="${nonce}">${style}</style></head>
<body>
<main class="giris" id="giris" hidden><img src="/site/anime/kapanis.avif" alt="">
<form id="form" method="post"><h1 class="logo">${game.name}</h1>
<label for="anahtar">Yönetim anahtarı</label><input type="password" id="anahtar" autocomplete="current-password" required>
<button class="ana">Giriş yap</button><p id="girisDurum" role="status"></p></form></main>
<div id="pano" hidden>
<header class="tepe"><img src="/site/anime/altlik.avif" alt=""><div class="ic">
<h1 class="ad"><span class="logo">${game.name}</span> Yönetim</h1>
<p class="canli"><b id="canli">0</b><span>kişi şu an oynuyor</span></p></div></header>
<div class="cubuk"><div class="sekme" role="tablist" aria-label="Bölümler">${tabs}</div>
<div class="arac"><fieldset class="donem" id="donem"><legend hidden>Dönem</legend>${days}</fieldset><button type="button" class="ek" id="yenile">Yenile</button></div></div>
<p id="durum" role="status"></p>
<main class="yaprak">${panels}</main></div>
${data('bolumler', story)}${data('yerler', places)}${data('adlar', names)}
<script nonce="${nonce}">${script}</script></body></html>`, {
    headers: { ...headers, 'content-security-policy': csp, 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY' },
  });
}
