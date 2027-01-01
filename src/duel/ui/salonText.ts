/** Rakip bulma, açık odalar ve turnuva ekranlarının sözleri. Adlar ek almaz. */
import type { Localized } from '../../contracts';
import type { JoinTrouble } from '../../salon/client';
import type { Refusal } from '../../salon/protocol';
import { t } from '../../story/types';
import type { Trouble } from '../session';
import { TROUBLE } from './text';

export const SALON = {
  lead: t('İki gezgin, tek halka. Rakibin hazır, ya da arkadaşını çağır.', 'Two wanderers, one ring. Meet a stranger or call a friend.'),
  privacy: t('Karşındaki, IP adresini görebilir: tarayıcılar doğrudan bağlanır.', 'Whoever you play can see your IP address: browsers connect directly.'),
  find: t('Rakip bul', 'Find a rival'),
  friend: t('Arkadaşınla', 'With a friend'),
  codeHint: t('kod', 'code'),
  rooms: t('Açık odalar', 'Open rooms'),
  cup: t('Turnuva', 'Tournament'),
  spar: t('Robotla dene', 'Practise with a robot'), training: t('Antrenman', 'Training'),
  or: t('ya da', 'or'),
  findSaid: t('Sıradaki ilk gezginle eşleş', 'Meet the next wanderer in line'),
  roomsSaid: (n: number): Localized => (n ? t(`${n} oda açık`, n === 1 ? '1 room open' : `${n} rooms open`) : t('Birine katıl', 'Join one')),
  cupsSaid: (n: number): Localized => (n ? t(`${n} turnuva açık`, n === 1 ? '1 cup open' : `${n} cups open`) : t('Kupa için dövüş', 'Fight for the cup')),
  shut: {
    connecting: t('Salona bağlanılıyor…', 'Reaching the hall…'),
    off: t('Salona ulaşılamıyor: rakip bulma, açık odalar ve turnuva şimdilik kapalı. Kodla oda ve robot çalışır.', 'The hall is out of reach: finding rivals, open rooms and tournaments are closed for now. Rooms by code and the robot still work.'),
    version: t('Oyunun sürümü eski: rakip bulmak için sayfayı yenile. Kodla oda ve robot çalışır.', 'Your game is out of date: reload the page to find rivals. Rooms by code and the robot still work.'),
  },

  vow: t('Yabancıyla oynamadan önce', 'Before you play a stranger'),
  vowLead: t('Tarayıcılar birbirine doğrudan bağlanır. Rakibin, IP adresini görebilir; bu adres kabaca hangi şehirde olduğunu söyler.', 'Browsers connect to each other directly. Your rival can see your IP address, which roughly tells which city you are in.'),
  vowName: t('Yazdığın ad da herkese görünür. Gerçek adını yazman gerekmez.', 'The name you type is visible to everyone. It does not have to be your real one.'),
  vowChat: t('Odada birbirinize yazabilirsiniz. Mesajlar kaydedilmez; istemezsen rakibini susturabilirsin.', 'You can write to each other in the room. Messages are not saved, and you can mute your rival any time.'),
  agree: t('Anladım, devam et', 'I understand, go on'),
  back: t('Geri', 'Back'),
  cancel: t('Vazgeç', 'Cancel'),

  seeking: t('Rakip aranıyor', 'Looking for a rival'),
  seekingLead: t('Sıradaki ilk gezginle eşleşeceksin.', 'You will meet the next wanderer in line.'),
  warm: t('Robotla ısın', 'Warm up with a robot'),
  warming: t('Robot halkaya geliyor…', 'The robot is on its way…'),
  offline: t('Salonla bağlantı koptu, yeniden kuruluyor. Sıran korunuyor.', 'Lost the hall, reconnecting. You will rejoin the line.'),
  foundOne: t('Rakip bulundu', 'Rival found'),
  retry: t('Yeniden ara', 'Search again'),
  another: t('Yeniden rakip bul', 'Find another rival'),
  stopped: t('Arama durdu', 'The search stopped'),
  gone: t('Rakip ayrıldı.', 'Your rival left.'),
  goneNext: t('Sıradaki rakibi arayabilirsin.', 'You can look for the next one.'),
  usual: t('Eşleşmede her zamanki kurallar geçer.', 'Matches with strangers use the usual rules.'),

  roomsLead: t('Bir oda seç, doğrudan içine gir.', 'Pick a room and walk right in.'),
  roomsNone: t('Şu an açık oda yok', 'No open rooms right now'),
  roomsNoneLead: t('Oda aç, "Listede göster"i seç; ilk gelen seninle oynar.', 'Open one and turn on "Show in the list": the first to come plays you.'),
  ownRoom: t('Kendi odanı aç', 'Open your own room'),
  password: t('Şifre', 'Password'),
  passwordHint: t('şifre, istersen', 'password, optional'),
  locked: t('şifreli', 'locked'),
  needsPassword: t('Şifreyi odayı açan bilir.', 'Whoever opened it knows the password.'),
  asking: t('Soruluyor…', 'Asking…'),
  share: t('Listede göster', 'Show in the list'),
  off: t('Kapalı', 'Off'),
  on: t('Açık', 'On'),
  listing: t('Odan listeye yazılıyor…', 'Putting your room in the list…'),
  listed: t('Odan listede: kodu bilmeyen de girebilir.', 'Your room is in the list: anyone can walk in.'),
  listedLocked: t('Odan listede: şifreyi bilen girer.', 'Your room is in the list: the password lets people in.'),
  listFull: t('Salon dolu, odan listeye alınamadı. Kodla çağırabilirsin.', 'The hall is full, so your room is not listed. You can still invite by code.'),

  cupLead: t('Üç kişiden sekiz kişiye kadar. Eşleri kura belirler, sırası gelmeyen süren maçı izleyebilir.', 'For three to eight players. The draw picks the pairs, and whoever is waiting can watch.'),
  cupsNone: t('Şu an bekleyen turnuva yok', 'No tournament is waiting right now'),
  haveCode: t('Kodun varsa', 'If you have a code'),
  makeCup: t('Turnuva kur', 'Set up a tournament'),
  makeLead: t('Kurallar bütün maçlarda aynıdır, sonradan değişmez.', 'The same rules hold for every match and cannot be changed later.'),
  door: t('Kimler girebilir', 'Who can join'),
  access: { open: t('Herkes', 'Anyone'), lock: t('Şifreyi bilen', 'With a password'), code: t('Kodu bilen', 'With the code') },
  create: t('Kur', 'Set it up'),
  creating: t('Turnuva kuruluyor…', 'Setting up the tournament…'),
  entering: t('Turnuvaya giriliyor…', 'Joining the tournament…'),
  noCup: t('Bu kodla bekleyen bir turnuva yok.', 'No tournament is waiting under this code.'),
  cupFull: t('Turnuva doldu ya da başladı.', 'The tournament is full or has begun.'),

  vacant: t('boş yer', 'empty seat'),
  isReady: t('hazır', 'ready'),
  isWaiting: t('bekliyor', 'waiting'),
  away: t('şu an yok', 'not here'),
  gather: t('Kodu ya da bağlantıyı gönder. En az üç, en çok sekiz kişi.', 'Send the code or the link. Three players at least, eight at most.'),
  allReady: t('Herkes hazır olunca başlar. Gelecek varsa bekleyin.', 'It starts when everyone is ready. Wait for friends still on the way.'),
  iAmReady: t('Hazırsın. Ötekiler bekleniyor.', 'You are ready. Waiting for the others.'),
  drawing: t('Kura çekiliyor', 'The draw'),
  drawingLead: t('Kim kiminle dövüşecek?', 'Who fights whom?'),
  game: { q0: t('Çeyrek final', 'Quarter-final'), q1: t('Çeyrek final', 'Quarter-final'), q2: t('Çeyrek final', 'Quarter-final'), q3: t('Çeyrek final', 'Quarter-final'), s0: t('Yarı final', 'Semi-final'), s1: t('Yarı final', 'Semi-final'), f: t('Final', 'Final'), t: t('Üçüncülük', 'Third place') },
  winnerIs: t('kazanan', 'winner'),
  offHall: t('Salonla bağlantı koptu, yeniden kuruluyor. Yerin korunuyor.', 'Lost the hall, reconnecting. Your place is kept.'),
  semiMe: t('Yarı finaldesin. Rakibin belli olunca başlar.', 'You are in the semi-final. It starts once your rival is known.'),
  finalMe: t('Finaldesin. Rakibin belli olunca başlar.', 'You are in the final. It starts once your rival is known.'),
  thirdMe: t('Üçüncülük maçına çıkacaksın. Rakibin belli olunca başlar.', 'You will play for third place. It starts once your rival is known.'),
  outMe: t('Maçların bitti, turnuva sürüyor.', 'Your matches are over, the tournament goes on.'),
  joining: t('Maça bağlanılıyor…', 'Joining the match…'),
  noWatch: t('Maça bağlanılamadı, yeniden deneyebilirsin.', 'Could not join the match, you can try again.'),
  playerGone: t('Oyuncunun bağlantısı koptu, dönmesi bekleniyor', 'A player lost connection, waiting for them'),
  settling: t('Oyuncular hazırlanıyor', 'The players are getting ready'),
  verdict: t('Sonuç salona bildirildi.', 'The result has been sent to the hall.'),
  draw: t('Berabere bitti: maç bir kez daha oynanır.', 'It ended in a draw: the match is played once more.'),
  line: t('Bağlantı koptu, sonuç kesinleşmedi: maç bir kez daha oynanır.', 'The connection dropped and the result is unclear: the match is played once more.'),
  roomGone: t('Sayfa yenilenince oda kapandı: maç bir kez daha oynanır.', 'Reloading closed the room: the match is played once more.'),
  onceMore: t('Sonuç kesinleşmedi: maç bir kez daha oynanır.', 'The result is unclear: the match is played once more.'),
  ruledFor: t('Rakibin gelmedi, maç sana yazıldı.', 'Your rival did not come, so the match is yours.'),
  ruledAgainst: t('Maça yetişemedin, maç rakibine yazıldı.', 'You did not make it in time, so your rival takes the match.'),
  walked: t('Rakibin maçı bıraktı, maç senin.', 'Your rival left, so the match is yours.'),
  gaveUp: t('Maçı bıraktın, maç rakibine yazıldı.', 'You left, so your rival takes the match.'),
  quitCup: t('Turnuvadan çekil', 'Leave the tournament'),
  quitLead: t('Çekilirsen kalan maçların rakiplerine yazılır.', 'If you leave, your remaining matches go to your rivals.'),
  quitSure: t('Yine de çekil', 'Leave anyway'),
  stay: t('Kal', 'Stay'),
  leaveSure: t('Bırakırsan maç rakibine yazılır. Yine de bırak', 'Your rival takes the match. Leave anyway'),
  nextMatch: t('Sıradaki maç', 'Next match'),
  toTree: t('Ağaca dön', 'Back to the bracket'),
  champion: t('Turnuvanın birincisi', 'Winner of the tournament'),
  champ: t('Halka bugün senin.', 'The ring is yours today.'),
  place: [t('Birinci', 'First'), t('İkinci', 'Second'), t('Üçüncü', 'Third'), t('Dördüncü', 'Fourth'), ...Array.from({ length: 4 }, () => t('Beşinci', 'Fifth'))],
  seeTree: t('Ağaca bak', 'See the bracket'),
  seeRanks: t('Sıralamaya dön', 'Back to the ranking'),
  newCup: t('Yeni turnuva', 'Another tournament'),

  owner: t('Oda sahibi bekleniyor. Kod doğruysa birazdan açılır.', 'Waiting for the room\'s owner. If the code is right it will open soon.'),
  linking: t('Bağlantı kuruluyor…', 'Connecting…'),
  ownerShort: t('Rakibin sayfası bekleniyor…', 'Waiting for your rival\'s page…'),
} satisfies Record<string, Localized | Record<string, Localized> | Localized[] | ((n: number) => Localized)>;
export const nextIn = (rival: string, seconds: number): Localized => ({ tr: `Rakibin: ${rival}. Maç ${seconds} saniye sonra.`, en: `Your rival: ${rival}. The match starts in ${seconds}.` });
export const watchOf = (a: string, b: string): Localized => ({ tr: `İzle: ${a} · ${b}`, en: `Watch: ${a} · ${b}` });
export const readyIn = (seconds: number): Localized => ({ tr: `Hazır olmazsan maç ${seconds} saniye sonra kendiliğinden başlar.`, en: `If you are not ready, it starts by itself in ${seconds} seconds.` });
export const myPlace = (place: number): Localized => ({ tr: `Turnuvayı ${['birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci'][Math.min(4, place)]!} bitirdin.`, en: `You finished ${['first', 'second', 'third', 'fourth', 'fifth'][Math.min(4, place)]!}.` });

const REFUSED: Partial<Record<Refusal, Localized>> = {
  busy: t('Salon şu an dolu. Biraz sonra yeniden dene.', 'The hall is full right now. Try again in a moment.'),
  timeout: t('Rakiple zamanında buluşulamadı.', 'Could not meet your rival in time.'),
  rate: t('Çok hızlı denendi. Biraz bekle.', 'Too many tries. Wait a moment.'),
};
const MISSED: Partial<Record<Trouble, Localized>> = { missing: SALON.gone, closed: SALON.gone, lost: t('Rakiple bağlantı koptu.', 'Lost the connection to your rival.'), 'peer-connect-failed': t('Rakibe bağlanılamadı. Ağlarınız birbirini görmüyor olabilir.', 'Could not connect to your rival. Your networks may not see each other.') };
const ROOM: Partial<Record<Trouble | JoinTrouble, Localized>> = {
  password: t('Şifre yanlış. Bir daha dene.', 'Wrong password. Try again.'), full: t('Doldu.', 'It is full.'), gone: t('Kapandı.', 'It has closed.'), closed: t('Kapandı.', 'It has closed.'), missing: t('Kapandı.', 'It has closed.'),
  off: t('Salona ulaşılamıyor.', 'The hall is out of reach.'), 'peer-connect-failed': t('Bağlantı kurulamadı. Ağlarınız birbirini görmüyor olabilir.', 'Could not connect. Your networks may not see each other.'),
};
/** Satırın reddi; `wait` kalan saniyeyle söylenir. */
export const roomTrouble = (why: Trouble | JoinTrouble, wait: number): Localized => (why === 'wait' ? { tr: `Çok yanlış deneme oldu. ${wait} saniye bekle.`, en: `Too many wrong tries. Wait ${wait} seconds.` } : ROOM[why] ?? REFUSED[why as Refusal] ?? TROUBLE[why as Trouble]);
/** Aramanın neden durduğu. */
export const huntTrouble = (why: Trouble | Refusal): Localized => MISSED[why as Trouble] ?? REFUSED[why as Refusal] ?? TROUBLE[why as Trouble];
