/** Yalnız arayüz metinleri. Hikâye, bölge ve kişi adları `story/` sözlüklerinden gelir. */
import type { Element, Lang, Localized, Quality, Weapon } from '../contracts';
import { GRAND_SPELLS, strong } from '../combat/spells/held/names';
import type { Path } from '../game/strides';
import { t, type Lesson } from '../story/types';

export const TEXT = {
  start: t('Başla', 'Begin'), startOver: t('Kayıt silinsin mi? Bir daha bas', 'Erase your save? Press again'),
  fullMotion: { tr: 'Bu bilgisayarda animasyonlar kapalı, oyun sakin açıldı · Tam hareketi aç', en: 'Animations are off on this computer, so the game is calm · Turn on full motion' },
  carryOn: t('Sürdür', 'Continue'), whereLeft: t('Kaldığın yerden', 'From where you left off'), firstStep: t('Yarım kalan göğe ilk adım', 'The first step to an unfinished sky'),
  painting: t('Dünya çiziliyor…', 'Painting the world…'), soon: t('Dünya hazır olunca başlıyor…', 'Starting once the world is ready…'),
  story: t('Hikâye', 'Story'), fromStart: t('Baştan başla', 'Start from the beginning'), duelSaid: t('Bir rakip, tek halka', 'One rival, one ring'), coopSaid: t('2-4 gezgin, bir koruyucu', '2-4 wanderers, one guardian'), weekly: t('Haftalık', 'Weekly'), weeklySaid: t('Bu haftanın koruyucusu', 'This week’s guardian'), team: t('Takım', 'Teams'), teamSaid: t('2’ye 2, 3’e 3, mührü tut', '2v2, 3v3, hold the seal'),
  settings: t('Ayarlar', 'Settings'), duel: t('Düello', 'Duel'), coop: t('Birlikte', 'Together'),
  paused: t('Mola', 'A Pause'),
  resume: t('Yola dön', 'Back to the road'),
  map: t('Haritaya bak', 'Look at the map'),
  photo: t('Fotoğraf çek', 'Take a photo'),
  toTitle: t('Açılışa dön', 'Return to title'),
  back: t('Geri', 'Back'),
  language: t('Dil', 'Language'),
  music: t('Müzik', 'Music'),
  effects: t('Büyü ve savaş sesi', 'Spells and combat'),
  ambience: t('Rüzgâr ve çevre sesi', 'Wind and ambience'),
  quality: t('Görüntü', 'Detail'),
  mouse: t('Fare hızı', 'Mouse speed'),
  shake: t('Ekran sarsıntısı', 'Screen shake'),
  calm: t('Azaltılmış hareket', 'Reduced motion'),
  slowHold: t('Basılı tutunca yavaşlama', 'Slow time while holding'),
  tiring: t('Uçuş yorgunluğu', 'Flight fatigue'),
  numbers: t('Hasar sayıları', 'Damage numbers'),
  focus: t('Odak', 'Focus'),
  light: t('Işık', 'Light'),
  save: t('PNG kaydet', 'Save PNG'),
  posterTitle: t('Çizgin gökte kaldı', 'Your line stays in the sky'),
  posterHint: t('Son çizgin bir mühre dönüştü. Bu mührün bir eşi daha yok.', 'Your last line became a seal. There is no other like it.'),
  posterClaim: t('Bu göğü ben tamamladım', 'I finished this sky'),
  posterSave: t('Afişi indir', 'Download the poster'),
  posterShare: t('Paylaş', 'Share'),
  freeRoam: t('Dünyaya dön', 'Return to the world'),
  firstPath: t('ilk yol', 'first path'),
  minutes: t('dakika', 'minutes'),
  gear: t('Çanta', 'Bag'),
  power: t('Seçtiğin kademe görünüşü, yüklü saldırıyı ve dalışı belirler. Gücün hep en yüksek kademende kalır.', 'Your choice sets the look, the charged attack and the dive. Your strength always stays at your highest tier.'),
  origin: t('Nereden gelir:', 'Where it comes from:'),
  withStaff: t('Ustanın asasını yerden alınca', 'When you pick up your master\'s staff'),
  onTheRoad: t('Yolun ilerisinde', 'Further down the road'),
  notYours: t('kazanılmadı', 'not earned yet'),
  mastery: t('Ustalık', 'Mastery'),
  howToGrow: t('Büyün değdikçe güçlenir. Tepkime daha çok öğretir, yatışan koruyucu en çok.', 'A spell grows when it lands. Reactions teach more, a calmed guardian teaches most.'),
  howToRoam: t('At da uçuş da gittiğin yolla gelişir. Yatışan koruyucu ata, gökteki halka uçuşa öğretir.', 'Horse and flight grow with the road you travel. A calmed guardian teaches the horse, a ring in the sky teaches flight.'),
  allRoamed: t('Hepsi açık. Yol artık seni tanıyor.', 'All open. The road knows you now.'),
  steed: t('At', 'Horse'),
  allOpen: t('Hepsi açık. Bu element artık seni tanıyor.', 'All open. This element knows you now.'),
  nextGift: t('Sıradaki:', 'Next:'),
} satisfies Record<string, Localized>;
/** Yeniden doğan koruyucular: haritadaki işaret ve anı dövüşünün sonucu. */
export const AGAIN_TEXT = {
  ready: t('uyanık', 'awake'), minutes: t('dk', 'min'),
  calmed: t('yeniden yatıştı', 'is calm again'), time: t('süre', 'time'), best: t('en iyi', 'best'), record: t('en iyi süren', 'your best time'), tier: t('basamak', 'tier'),
} satisfies Record<string, Localized>;
export const clockOf = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
/** Ödül törenini geçme ipucu: tuşla ve parmakla. */
export const SKIP: [Localized, Localized] = [t('{{key:interact}} geç', '{{key:interact}} skip'), t('Geçmek için dokun', 'Tap to skip')];

/** Sahne yönergeleri: tuşla ve parmakla. */
export const CUES: Record<'tear' | 'match' | 'draw' | 'lamp', [Localized, Localized]> = {
  tear: [t('Gök yırtılıyor', 'The sky is tearing'), t('Gök yırtılıyor', 'The sky is tearing')],
  match: [t('Fareyle göğe bak · kâğıdı çemberin üstüne getir', 'Look up with the mouse · lay the sketch over the ring'), t('Kâğıdı gökteki çembere sürükle', 'Drag the sketch onto the ring in the sky')],
  draw: [t('Farenin sol tuşunu basılı tut · çemberi parlak uçtan çizerek kapat', 'Hold the left mouse button · draw from the bright end to close the ring'), t('Parmağını basılı tut · çemberi parlak uçtan çizerek kapat', 'Hold your finger · draw from the bright end to close the ring')],
  lamp: [t('Fareyle lambayı çevir · ışığı Camsırt\'ın üstünde tut', 'Turn the lamp with the mouse · hold the light on Glassback'), t('Sürükleyip lambayı çevir · ışığı Camsırt\'ın üstünde tut', 'Drag to turn the lamp · hold the light on Glassback')],
};
/** Küçük harita bir kez açılana dek hedefin altında durur. */
export const MAP_HINT = t('{{key:goal}} basılı tut, bırak · küçük harita', '{{key:goal}} hold, then let go · small map');
/** Hedefin oyuncuya göre yüksekliği. */
export const UP_THERE = t('{n} m yukarıda', '{n} m up'), DOWN_THERE = t('{n} m aşağıda', '{n} m down');
/** Tuş dersleri: tuşla ve parmakla. `{{key:iş}}` o işin tuşu olarak çizilir. */
export const LESSON_TEXT: Record<Lesson, [Localized, Localized]> = {
  move: [t('{{key:forward left back right}} yürü, fareyle bak', '{{key:forward left back right}} walk, look with the mouse'), t('Solda sürükle: yürü. Sağda sürükle: bak', 'Drag left to walk, right to look')],
  goal: [t('{{key:goal}} hedefi yeniden göster', '{{key:goal}} show the goal again'), t('Yıldızı izle, hedefin orada', 'Follow the star to your goal')],
  talk: [t('Yanına git, {{key:interact}} ile konuş', 'Walk up and press {{key:interact}} to talk'), t('Yanına git, çıkan işarete dokun', 'Walk up and tap the sign that appears')],
  take: [t('Yanına git, {{key:interact}} ile topla', 'Walk up and press {{key:interact}} to gather'), t('Yanına git, çıkan işarete dokun', 'Walk up and tap the sign that appears')],
  fly: [t('Zıpla {{key:jump}}, havadayken bir daha {{key:jump}}', 'Jump {{key:jump}}, then again in the air {{key:jump}}'), t('Asa işaretine dokun, asaya bin', 'Tap the staff sign to ride')],
  steer: [t('{{key:jump}} yüksel  {{key:descend}} alçal  {{key:dash}} hızlan', '{{key:jump}} climb  {{key:descend}} sink  {{key:dash}} faster'), t('Sağdaki işaretler: yüksel, alçal, hızlan', 'Signs on the right: climb, sink, faster')],
  breath: [t('Yükselmek soluk ister. {{key:descend}} ile dal ya da akıma gir: soluk geri gelir', 'Climbing costs breath. Dive {{key:descend}} or ride a draft to win it back'), t('Yükselmek soluk ister. Dal ya da akıma gir: soluk geri gelir', 'Climbing costs breath. Dive or ride a draft to win it back')],
  spent: [t('Soluğun bitti. {{key:descend}} ile dal ya da kon: toparlanırsın', 'Out of breath. Dive {{key:descend}} or land to recover'), t('Soluğun bitti. Dal ya da kon: toparlanırsın', 'Out of breath. Dive or land to recover')],
  cast: [t('Düşmana dön, büyü at {{key:fire frost wind}}', 'Face the foe and cast {{key:fire frost wind}}'), t('Düşmana dön, bir mühre dokun', 'Face the foe and tap a seal')],
  hold: [t('{{key:fire frost wind}} Basılı tut: güçlenir', '{{key:fire frost wind}} Hold: it grows stronger'), t('Mühre basılı tut: güçlenir', 'Hold a seal: it grows stronger')],
  strike: [t('{{key:attack}} vur  {{key:dash}} yana atıl', '{{key:attack}} strike  {{key:dash}} dash aside'), t('Ortadaki işaretle vur', 'Tap the middle sign to strike')],
  swap: [t('{{key:swap}} asayı eline al', '{{key:swap}} take up the staff'), t('Soldaki silaha dokun, asayı al', 'Tap the weapon on the left for the staff')],
};
/** At ipuçları: tuşla ve parmakla. */
export const STEED_TEXT: Record<'call' | 'ride', [Localized, Localized]> = {
  call: [t('{{key:steed}} atını çağır', '{{key:steed}} call your horse'), t('Üstteki at işaretine dokun: atın gelir', 'Tap the horse sign above to call your horse')],
  ride: [t('{{key:steed}} ata bin, bir daha {{key:steed}} in', '{{key:steed}} mount, {{key:steed}} again to get off'), t('At işaretine bir daha dokun: bin', 'Tap the horse sign again to mount')],
};

export const LANGUAGE_NAMES: Record<Lang, string> = { tr: 'Türkçe', en: 'English' };
export const QUALITY_NAMES: Record<Quality, Localized> = { low: t('Hafif', 'Light'), mid: t('Orta', 'Medium'), high: t('Tam', 'Full'), ultra: t('Ultra', 'Ultra') };
export const COMPASS: Localized = t('KDGB', 'NESW');

export const SPELL_NAMES: Record<Weapon, Record<Element, Localized>> = {
  sword: { fire: t('Kor Yayı', 'Ember Arc'), frost: t('Kırağı Adımı', 'Rime Step'), wind: t('Yaprak Dönüşü', 'Leaf Turn'), storm: t('Çakım', 'Flashcut') },
  staff: { fire: t('Güneş Tohumu', 'Sunseed'), frost: t('Kış Bahçesi', 'Winter Garden'), wind: t('Gök Kuyusu', 'Skywell'), storm: t('Göğün Hükmü', 'Verdict of the Sky') },
  bow: { fire: t('Kızıl İğne', 'Red Needle'), frost: t('Sessiz Buz', 'Silent Ice'), wind: t('Uzun Nefes', 'Long Breath'), storm: t('Tek Çizgi', 'Single Line') },
};
/** Basılı tutulan büyünün dolan kademesine göre adı. */
export const heldName = (w: Weapon, e: Element, tier: 0 | 1 | 2): Localized => (tier === 2 ? GRAND_SPELLS[w][e] : tier === 1 ? strong(SPELL_NAMES[w][e]) : SPELL_NAMES[w][e]);
export const NO_MANA = t('mana yetmiyor', 'not enough mana');

export const ELEMENT_NAMES: Record<Element, Localized> = { fire: t('Ateş', 'Fire'), frost: t('Ayaz', 'Frost'), wind: t('Rüzgâr', 'Wind'), storm: t('Yıldırım', 'Storm') };
export const ROMAN = ['I', 'II', 'III', 'IV', 'V'] as const;
/** Elementin basamağı: "Ateş III". */
export const rankName = (e: Element, rank: number): Localized => { const { tr, en } = ELEMENT_NAMES[e], n = ROMAN[rank - 1]!; return { tr: `${tr} ${n}`, en: `${en} ${n}` }; };
const FAR = t('sonuna dek tut, üst yetenek', 'hold to the end, the high spell');
/** Her basamağın açtığı, sırayla. */
export const RANK_LINES: Record<Element, readonly Localized[]> = {
  fire: [t('bas, bırak: ateş uçar', 'tap: fire flies'), t('basılı tut: ateş büyür', 'hold: the fire grows'), t('köz yerde yanar', 'embers burn on the ground'), FAR, t('köz çiçek açar, tepkimeler güçlenir', 'embers bloom, reactions grow stronger')],
  frost: [t('bas, bırak: ayaz iner', 'tap: frost falls'), t('basılı tut: ayaz büyür', 'hold: the frost grows'), t('don daha uzun sürer', 'the freeze lasts longer'), FAR, t('buz taç giyer, tepkimeler güçlenir', 'ice wears a crown, reactions grow stronger')],
  wind: [t('bas, bırak: yel eser', 'tap: the wind blows'), t('basılı tut: yel büyür', 'hold: the wind grows'), t('yel düşmanı bir araya toplar', 'the wind gathers your foes'), FAR, t('yel göğe uzanır, tepkimeler güçlenir', 'the wind climbs the sky, reactions grow stronger')],
  storm: [t('bas, bırak: yıldırım çakar', 'tap: lightning strikes'), t('basılı tut: yıldırım büyür', 'hold: the lightning grows'), t('yıldırım komşuya sıçrar', 'lightning leaps to the next foe'), FAR, t('yıldırım ağaç olur, tepkimeler güçlenir', 'lightning becomes a tree, reactions grow stronger')],
};
export const PATH_NAMES: Record<Path, Localized> = { steed: TEXT.steed, flight: t('Uçuş', 'Flight') };
/** Yolun basamağı: "At III". */
export const pathName = (p: Path, rank: number): Localized => { const { tr, en } = PATH_NAMES[p], n = ROMAN[rank - 1]!; return { tr: `${tr} ${n}`, en: `${en} ${n}` }; };
export const PATH_LINES: Record<Path, readonly Localized[]> = {
  steed: [t('ıslıkla gelir; sırtında soluk ve mana çabuk dolar', 'comes when you whistle; breath and mana fill fast in the saddle'), t('daha hızlı koşar, daha uzağa sıçrar', 'runs faster, leaps farther'), t('yokuşta yavaşlamaz; düşerken çağır, altına koşar', 'never slows uphill; call while falling and it runs beneath you'), t('suyun üstünde koşar', 'runs on water'), t('sıçrayınca süzülür; üst üste iki kez hızlan, ışık gibi atılır', 'glides when it leaps; speed up twice in a row and it darts like light')],
  flight: [t('asa seni taşır', 'the staff carries you'), t('soluğun uzar, hızın artar', 'longer breath, more speed'), t('hamlenin ardından bir hamle daha', 'a second dash right after the first'), t('dalış soluğunu geri verir', 'a dive gives your breath back')],
};
/** Dolmayan kademenin nedeni: birinci II, ikinci IV ister. */
export const lockedAt = (e: Element, rank: number): Localized => { const { tr, en } = rankName(e, rank); return { tr: `${tr} olunca açılır`, en: `opens at ${en}` }; };
export const GRAND_NAMES: Record<Weapon, Localized> = {
  sword: t('Yedi Çizgi', 'Seven Lines'), staff: t('Gök Düşer', 'Falling Sky'), bow: t('Yıldız Delen', 'Star Piercer'),
};
