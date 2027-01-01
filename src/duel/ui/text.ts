/** Düello ekranlarının sözleri. Adlar ek almaz: cümleler adı yalın bırakacak biçimde kurulur. */
import type { Localized } from '../../contracts';
import { t } from '../../story/types';
import type { Trouble } from '../session';
import { CHOICES, type ArenaId, type Terms } from '../terms';

export const WORDS = {
  duel: t('Düello', 'Duel'),
  lead: t('İki gezgin, tek halka. Kuralları odayı açan koyar.', 'Two wanderers, one ring. Whoever opens the room sets the rules.'),
  name: t('Adın', 'Your name'),
  nameHint: t('en çok 12 harf', 'up to 12 letters'),
  someone: t('Gezgin', 'Wanderer'),
  open: t('Oda aç', 'Open a room'),
  code: t('Arkadaşının kodu', 'Your friend\'s code'),
  enter: t('Gir', 'Join'),
  spar: t('Robotla dene', 'Practise with a robot'),
  offline: t('Henüz bir sunucu ayarlı değil. Şimdilik yerelde, robotla oynanır.', 'No server is set up yet. For now you can play here against a robot.'),
  privacy: t('Tarayıcılar birbirinin IP adresini görebilir. Yalnız tanıdığın biriyle oyna.', 'Browsers may see each other’s IP address. Only play with someone you know.'),
  restored: t('Bağlantı yeniden kuruldu', 'Reconnected'),
  opening: t('Oda açılıyor…', 'Opening the room…'),
  joining: t('Odaya giriliyor…', 'Joining the room…'),
  sparring: t('Robot halkaya geliyor…', 'The robot is on its way…'),
  settings: t('Ayarlar', 'Settings'),
  home: t('Ana ekrana dön', 'Back to the main screen'), back: t('‹ Ana ekran', '‹ Main menu'),
  room: t('Oda', 'Room'),
  practice: t('Deneme', 'Practice'),
  share: t('Bu kodu ya da bağlantıyı arkadaşına gönder.', 'Send this code or the link to your friend.'),
  copy: t('Bağlantıyı kopyala', 'Copy the link'),
  copied: t('Kopyalandı', 'Copied'),
  weapon: t('Silah', 'Weapon'),
  weapons: t('Silahlar', 'Weapons'),
  element: t('Baş element', 'Main element'),
  outfit: t('Kıyafet', 'Clothes'),
  equal: t('Herkes eşit güçte. Kıyafet yalnız görünüştür.', 'Everyone is equally strong. Clothes are only for looks.'),
  raising: t('Arena kuruluyor…', 'Setting up the arena…'),
  rules: t('Kurallar', 'Rules'),
  amend: t('Değiştir', 'Change'),
  look: t('Hepsini gör', 'See them all'),
  agreed: t('Tamam', 'Done'),
  hostRules: t('Kuralları odayı kuran seçer.', 'The one who opened the room sets the rules.'),
  amended: t('Kurallar değişti. Yeniden hazır olman gerek.', 'The rules have changed. You need to get ready again.'),
  ready: t('Hazırım', 'I am ready'),
  unready: t('Bekle, değiştireceğim', 'Wait, let me change'),
  toss: t('İkiniz de hazır olunca geri sayım başlar.', 'The countdown starts once you are both ready.'),
  starting: t('Hazırsın. Rakip de hazır olunca başlar.', 'You are ready. It starts when your rival is too.'),
  leave: t('Ayrıl', 'Leave'),
  waiting: t('Rakip bekleniyor', 'Waiting for a rival'),
  isReady: t('hazır', 'ready'),
  choosing: t('seçiyor', 'choosing'),
  round: t('Raunt', 'Round'),
  begin: t('Başla!', 'Fight!'),
  mine: t('Bu raunt senin', 'This round is yours'),
  even: t('Berabere', 'A draw'),
  timeUp: t('Süre doldu', 'Time is up'),
  gone: t('Rakibin bağlantısı koptu, dönmesi bekleniyor', 'Your rival lost connection, waiting for them'),
  broken: t('Bağlantı koptu, yeniden bağlanılıyor', 'Connection lost, reconnecting'),
  dodged: t('Kaçtı', 'Dodged'),
  iDodged: t('Kaçındın', 'You dodged'),
  grip: t('Fareyi bağlamak için ekrana tıkla', 'Click the screen to look with the mouse'),
  won: t('Kazandın', 'Victory'),
  lost: t('Kaybettin', 'Defeat'),
  drawn: t('Berabere', 'A draw'),
  byLeave: t('Rakip maçı bıraktı', 'Your rival left the match'),
  rivalGone: t('Rakip ayrıldı', 'Your rival has left'),
  rivalReady: t('Rakip yeniden oynamak istiyor', 'Your rival wants a rematch'),
  rivalSoon: t('Rakip bekleniyor', 'Waiting for your rival'),
  again: t('Yeniden oyna', 'Play again'),
  change: t('Hazırlığa dön', 'Back to the room'),
  menu: t('Düello', 'Duel'),
  going: t('Maç sürüyor, halkada zaman durmaz', 'The match goes on, time does not stop'),
  still: t('Robot seni bekliyor', 'The robot is waiting for you'),
  resume: t('Dövüşe dön', 'Back to the fight'),
  giveUp: t('Maçı bırak', 'Give up the match'),
} satisfies Record<string, Localized>;

export const TROUBLE: Record<Trouble, Localized> = {
  version: t('Oyunun sürümü eski. Sayfayı yenile.', 'Your game is out of date. Reload the page.'),
  full: t('Bu oda dolu.', 'This room is full.'),
  missing: t('Bu kodla açık bir oda yok.', 'There is no open room with this code.'),
  busy: t('Sunucu dolu. Biraz sonra yeniden dene.', 'The server is full. Try again in a moment.'),
  format: t('Sunucuyla anlaşılamadı. Sayfayı yenile.', 'Could not talk to the server. Reload the page.'),
  rate: t('Bağlantı kesildi. Yeniden gir.', 'The connection was cut. Join again.'),
  closed: t('Oda kapandı.', 'The room was closed.'),
  lost: t('Bağlantı koptu ve odaya dönülemedi.', 'Connection lost, could not return to the room.'),
  'peer-connect-failed': t('Bağlantı kurulamadı. Oda kodunu kontrol edip yeniden dene.', 'Could not connect. Check the room code and try again.'),
  silent: t('Sunucuya ulaşılamadı.', 'Could not reach the server.'),
};
export const wonBy = (name: string): Localized => ({ tr: `${name} kazandı`, en: `${name} wins` });
export const tookRound = (name: string): Localized => ({ tr: `Raundu ${name} aldı`, en: `${name} took the round` });
/** Seçilen element: gücü değil ritmi değiştirir. */
export const swift = ({ tr, en }: Localized): Localized => ({ tr: `${tr}: üst yeteneğin öbürlerinden önce toparlanır.`, en: `${en}: its high spell recovers sooner than the others.` });

type Said = readonly [option: Localized, short: Localized];
const named = (tr: string, en: string): Said => [t(tr, en), t(tr, en)];
/** Seçilen arenanın dövüşe ne kattığı. */
export const ARENA_SAID: Record<ArenaId, Localized> = {
  halka: t('Açık bir taş halka. Saklanacak yer yok.', 'An open ring of stone. There is nowhere to hide.'),
  gok: t('Uçuş burada hep açıktır. Rüzgâr sütunları soluğunu tazeler, düşeni bulut geri taşır.', 'Flight is always on here. Wind columns refill your breath, and the clouds carry you back if you fall.'),
  avlu: t('Sütunlar ve duvarlar büyüyü de oku da durdurur.', 'Columns and walls stop both spells and arrows.'),
  ova: t('Geniş bir buğday ovası. Rakibin uzakta başlar.', 'A wide plain of wheat. Your rival starts far away.'),
};
/** Kural satırları: seçeneğin adı ve özetteki kısa hâli, `CHOICES` sırasıyla. */
export const RULES: { [K in keyof Terms]: { label: Localized; said: readonly Said[] } } = {
  arena: { label: t('Arena', 'Arena'), said: [named('Halka Tepesi', 'Ring Hill'), named('Gök Adaları', 'Sky Isles'), named('Yıkık Avlu', 'Ruined Court'), named('Başak Ovası', 'Wheat Plain')] },
  arms: { label: t('Silahlar', 'Weapons'), said: [[t('Üçü de', 'All three'), t('Üç silah', 'Three weapons')], [t('İki silah', 'Two'), t('İki silah', 'Two weapons')], [t('Tek silah', 'One'), t('Tek silah', 'One weapon')]] },
  fly: { label: t('Uçuş', 'Flight'), said: [[t('Açık', 'On'), t('uçuş açık', 'flight on')], [t('Kapalı', 'Off'), t('uçuş kapalı', 'flight off')]] },
  life: { label: t('Can', 'Health'), said: [[t('Normal', 'Normal'), t('normal can', 'normal health')], [t('Bir buçuk kat', 'One and a half'), t('bir buçuk kat can', '1.5× health')], [t('İki kat', 'Double'), t('iki kat can', 'double health')]] },
  wins: { label: t('Raunt', 'Rounds'), said: [[t('Üçte iki', 'Best of three'), t('2 raunt', 'first to 2')], [t('Beşte üç', 'Best of five'), t('3 raunt', 'first to 3')], [t('Tek raunt', 'Single'), t('tek raunt', 'one round')]] },
};
const ROWS = Object.keys(CHOICES) as (keyof Terms)[];
/** Kuralların tek satırlık özeti. */
export const sumOf = (terms: Terms): Localized => { const said = ROWS.map((k) => RULES[k].said[(CHOICES[k] as readonly unknown[]).indexOf(terms[k])]![1]); return { tr: said.map((s) => s.tr).join(' · '), en: said.map((s) => s.en).join(' · ') }; };
/** Silah satırının altındaki söz: maça neyle girildiği. `key` değiştirme tuşudur. */
export const opening = (first: Localized, key: string): Localized => ({ tr: `Maça bununla başlarsın: ${first.tr}. ${key} ile değiştirirsin.`, en: `You start with this: ${first.en}. ${key} switches weapons.` });
