/** Türkçe metin index.html'de durur; burada İngilizcesi ve koda bağlı sözler vardır. */
import type { Lang, Localized } from '../contracts';
import { GAME, tagline } from '../config';

export type Arm = 'kilic' | 'asa' | 'yay';
export const ARMS: readonly Arm[] = ['kilic', 'asa', 'yay'];
export const EN: Record<string, string> = {
  ad: `${GAME.name}: an adventure game you play in the browser`, tanim: 'Fight with sword, staff and bow, fly over wheat fields and face five giant bosses. Opens in the browser, nothing to install.', kaynaklar: 'Credits',
  atla: 'Skip to content', tagline: tagline('en'), not: 'Opens in the browser. Nothing to install.', filmac: 'Watch the film',
  navOyun: 'Game', navBoss: 'Bosses', navSilah: 'Weapons', navDunya: 'World', navDuello: '1v1',
  oyun: 'This is the game', savasAd: 'Fight', savas: 'Step aside as the fist comes down. When the boss stumbles, draw sword, staff or bow and strike.', ucusAd: 'Fly', ucus: 'Jump twice and you are flying. Dive for speed, then ride it back up.',
  atAd: 'Ride', atSoz: 'Whistle for it, mount at a run and cut straight through the wheat.', buyuAd: 'Cast', buyu: 'Draw the seal in the air. Fire, frost, wind or storm: you choose what comes.',
  icinden: '<span>These are not drawings.</span> <span>This is the game.</span>', tamEkran: 'Watch full screen',
  bosslar: 'Bosses', nerede: 'Where', nasil: 'How to win',
  nobetciAd: '<span>Stone</span> <span>Sentinel</span>', nobetci: 'The ruin you took for a wall gets up. The bell in its chest still rings.', nobetciYer: 'On the hill above Goldenfield', nobetciNasil: 'When its fist sticks in the ground, break both glowing wrists.',
  turnaAd: '<span>Cliff</span> <span>Crane</span>', turna: 'When it opens its wings, two villages get evening at noon.', turnaYer: 'In the Windteeth, above the clouds', turnaNasil: 'Ring the bell. It slows at the sound; strike the gold ring on its neck.',
  kokAd: '<span>Root</span> <span>Mother</span>', kok: 'The whole forest shares one root. Step on a twig and she knows.', kokYer: 'In the hall of the Root Library', kokNasil: 'Both sides first, then the chest. No fire, the books burn.',
  geyikAd: '<span>Frost</span> <span>Stag</span>', geyik: 'The northern lights spend the winter in its antlers. It dislikes visitors.', geyikYer: 'In the Frost Strait, out on the frozen sea', geyikNasil: 'Break the four rings on its antlers. The ice you stand on breaks too.',
  ejderAd: '<span>Last</span> <span>Guardian</span>', ejder: 'It lies at the bottom of the crater. Nobody who went down came back to tell.', ejderYer: 'At the Ash Crown, inside the storm', ejderNasil: 'Scatter its cloud with wind, then break the seals on its horns.',
  silahlar: 'Weapons', kilic: 'Sword', asa: 'Staff', yay: 'Bow', ates: 'Fire', buz: 'Frost', ruzgar: 'Wind', simsek: 'Storm',
  dunya: 'World', altinovaAd: 'Goldenfield', altinova: 'Everyone here understands wheat. The only one who understood the sky left this morning.', ruzgarAd: 'Windteeth', ruzgarSoz: 'The bridge master walks to work and flies home.',
  kutupAd: 'Root Library', kutup: 'The roots do the shelving. They also remember who returned what late.', ayazAd: 'Frost Strait', ayaz: 'The ships have been at anchor for forty-three days. Nobody dropped one.',
  aynaAd: 'Mirror Cove', ayna: 'The cats set the price of fish. Haggling is brief.', kulAd: 'Ash Crown', kul: 'A crater. Wide, quiet and not empty.',
  at: 'Whistle, and it comes.', at1Ad: 'First day', at1: 'Old saddle, good temper.', at2Ad: 'Halfway', at2: 'Never slows uphill. Call it while falling and it runs beneath you.', at3Ad: 'Full grown', at3: 'Runs on water, glides when it leaps.',
  duello: 'One on one, with a friend', duelloSoz: 'Every weapon and spell from the story. This time the other side is a real person.', duelloAc: 'Call a friend',
  birlikte: 'Or stand on the same side', birlikteSoz: 'Two, three or four of you, one guardian. The more you are, the stronger it grows. Lift up whoever falls, and let your elements meet on it.', birlikteAc: 'Fight together',
  adim1: 'Open a room', adim1Soz: 'You choose the weapons, flight, health and rounds.', adim2: 'Send the code', adim2Soz: 'Your friend types it in and appears in front of you.', adim3: 'Step into the arena', adim3Soz: 'Switch between three weapons in the middle of the fight.',
};
const t = (tr: string, en: string): Localized => ({ tr, en });
export const WORDS = {
  play: t('Oyna', 'Play'), playNow: t('Hemen oyna', 'Play now'), resume: t('Devam et', 'Continue'), playHint: t(`${GAME.name} oyununu aç`, `Open ${GAME.name}`), resumeHint: t('Kaldığın yerden devam et', 'Pick up where you left off'),
  soundOn: t('Sesi aç', 'Sound on'), soundOff: t('Sesi kapat', 'Sound off'), menu: t('Menü', 'Menu'), stop: t('Görüntüleri durdur', 'Stop all motion'), go: t('Görüntüleri oynat', 'Resume motion'),
  fight: t('Dövüşü izle', 'Watch the fight'), back: t('Çizime dön', 'Back to the drawing'), film: t('Açılış filmi', 'Opening film'), filmPlay: t('Oynat', 'Play'), filmPause: t('Duraklat', 'Pause'), close: t('Kapat', 'Close'), seek: t('Filmin süresi', 'Film position'),
  arms: t('Silah seç', 'Choose a weapon'), tiers: t('Silahın hâli', 'Weapon form'), elements: t('Element seç', 'Choose an element'), bosses: t('Boss seç', 'Choose a boss'), shots: t('Oyundan çekimler', 'Game footage'), shotBack: t('Önceki çekim', 'Previous clip'), shotNext: t('Sonraki çekim', 'Next clip'),
} as const;

/** Oyunun içinden çekimler; sıraları sayfadaki sıradır, yenisi bir satırdır (public/site altında .av1.mp4, .mp4, .avif). */
export const SHOTS: readonly { film: string; line: Localized }[] = [
  { film: 'klip/ucus', line: t('Buğdaya değecek kadar alçaktan uç, sonra bulutların üstüne tırman.', 'Skim the wheat, then climb above the clouds.') },
  { film: 'klip/at', line: t('Atın son hâline erince buğday önünde ikiye ayrılır.', 'Raise your horse to its final form and the wheat parts before you.') },
  { film: 'klip/kombo', line: t('Ateşi yükle, yıldırımla atıl, ayaz okuyla dondur. Kalanı Büyük Mühür bitirir.', 'Charge fire, dash on lightning, freeze them with a frost arrow. The Grand Seal ends it.') },
  { film: 'klip/duello', line: t('Karşındaki de senin kadar büyü biliyor. Düello çoğu zaman havada biter.', 'Your rival knows as much magic as you do. Most duels end in the air.') },
  { film: 'klip/patika', line: t('Atın dağ patikasını bilir. Sen manzaraya bak.', 'Your horse knows the mountain path. You get the view.') },
];

/** Silahın dört hâli ve dört vuruşu; adlar oyundakiyle aynıdır (metin.test.ts karşılaştırır). */
export const FORMS: Record<Arm, readonly { name: Localized; line: Localized }[]> = {
  kilic: [
    { name: t('Çırak Kılıcı', 'Apprentice Sword'), line: t('Ustanın duvarından inen sade çelik.', 'Plain steel from the master\'s wall.') },
    { name: t('Bulut Kabza', 'Cloudhilt'), line: t('Nöbetçinin altını kabzaya bulut olup sarıldı.', 'The sentinel\'s gold wound round the hilt like cloud.') },
    { name: t('Yaprak Kanat', 'Leafwing'), line: t('Siperi kanat açtı. Bir yüzü ayaz, bir yüzü kor.', 'Its guard opened into wings. One edge frost, one edge ember.') },
    { name: t('Gece Yaran', 'Nightcleaver'), line: t('Kesiği gökyüzünden bir parça açar.', 'Its cut opens a piece of sky.') },
  ],
  asa: [
    { name: t('Eski Asa', 'The Old Staff'), line: t('Kimseye dokundurulmazdı. Sana dokununca ısındı.', 'No one was allowed to touch it. In your hand it grew warm.') },
    { name: t('Hilal Asa', 'Crescent Staff'), line: t('Yarım çizimin ışığı halkasına oturdu.', 'The light of a half-finished sketch settled in its ring.') },
    { name: t('Çiçek Boynuz', 'Bloomhorn'), line: t('Kristal boynuzlar, küçük çanlar, hâlâ büyüyen bir dal.', 'Crystal horns, small bells, a branch that is still growing.') },
    { name: t('Yıldız Haritası', 'The Star Chart'), line: t('Kürenin içindeki gök canlıdır.', 'The sky inside its orb is alive.') },
  ],
  yay: [
    { name: t('Çırak Yayı', 'Apprentice Bow'), line: t('Dişbudaktan, sessiz ve doğru.', 'Ash wood, quiet and true.') },
    { name: t('Hilal Yay', 'Crescent Bow'), line: t('Uçları aya döndü. Okun ardında altın bir iplik kalır.', 'Its tips turned to moons. A gold thread follows the arrow.') },
    { name: t('Kanat Yay', 'Wing Bow'), line: t('Kolları tüylendi. Ok, kuş gibi yol açar.', 'Its limbs grew feathers. The arrow clears its path like a bird.') },
    { name: t('Işık Kiriş', 'Lightstring'), line: t('Kirişi ışıktan. Çekince ses çıkarmaz, parlar.', 'Its string is light. Draw it and it glows instead of creaking.') },
  ],
};
export type Element4 = 'ates' | 'buz' | 'ruzgar' | 'simsek';
export const STRIKES: Record<Arm, Record<Element4, Localized>> = {
  kilic: { ates: t('Kor Yayı', 'Ember Arc'), buz: t('Kırağı Adımı', 'Rime Step'), ruzgar: t('Yaprak Dönüşü', 'Leaf Turn'), simsek: t('Çakım', 'Flashcut') },
  asa: { ates: t('Güneş Tohumu', 'Sunseed'), buz: t('Kış Bahçesi', 'Winter Garden'), ruzgar: t('Gök Kuyusu', 'Skywell'), simsek: t('Göğün Hükmü', 'Verdict of the Sky') },
  yay: { ates: t('Kızıl İğne', 'Red Needle'), buz: t('Sessiz Buz', 'Silent Ice'), ruzgar: t('Uzun Nefes', 'Long Breath'), simsek: t('Tek Çizgi', 'Single Line') },
};

/** Adresteki dil (?dil=en) seçilmiş sayılır: öbür sayfalarda da geçer. */
const inAddress = (): string | null => new URLSearchParams(location.search).get('dil'), remember = (l: Lang): void => { try { localStorage.setItem('site-dil', l); } catch { /* depolama kapalı */ } };
const wanted = (): Lang => {
  const asked = inAddress(); if (asked === 'tr' || asked === 'en') { remember(asked); return asked; }
  try { const kept = localStorage.getItem('site-dil'); if (kept === 'tr' || kept === 'en') return kept; } catch { /* depolama kapalı */ }
  return navigator.language.toLowerCase().startsWith('tr') ? 'tr' : 'en';
};
let lang: Lang = 'tr';
export const language = (): Lang => lang;
export const say = (w: Localized): string => w[lang];

const turkish = new Map<Element, string>();
/** Sayfadaki her `data-m` öğesini seçilen dile çevirir; `english` sayfanın kendi sözlüğüdür. */
export function translate(to: Lang = wanted(), keep = false, english: Record<string, string> = EN): void {
  lang = to; document.documentElement.lang = to;
  for (const el of document.querySelectorAll('[data-m]')) {
    const key = el.getAttribute('data-m')!; if (!turkish.has(el)) turkish.set(el, el instanceof HTMLMetaElement ? el.content : el.innerHTML);
    const text = to === 'tr' ? turkish.get(el)! : english[key] ?? turkish.get(el)!; if (el instanceof HTMLMetaElement) el.content = text; else el.innerHTML = text;
  }
  if (keep) remember(to); if (!inAddress()) return; const query = new URLSearchParams(location.search); query.set('dil', to); history.replaceState(null, '', `?${query}${location.hash}`);
  const own = document.querySelector<HTMLLinkElement>('link[rel=canonical]'); if (own) own.href = `${own.href.split('?')[0]!}?dil=${to}`;
}
