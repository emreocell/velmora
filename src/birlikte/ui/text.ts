/** Birlikte ekranlarının sözleri. Adlar ek almaz: cümleler adı yalın bırakacak biçimde kurulur. */
import type { Localized } from '../../contracts';
import type { Trouble } from '../../net/line';
import { t } from '../../story/types';

export const WORDS = {
  coop: t('Birlikte', 'Together'),
  lead: t('İki, üç ya da dört gezgin, tek koruyucu. Kalabalık arttıkça o da güçlenir.', 'Two, three or four wanderers, one guardian. The more you are, the stronger it grows.'),
  spar: t('Robotla dene', 'Try it with a robot'),
  sparring: t('Robot yola çıktı…', 'The robot is on its way…'),
  guardian: t('Koruyucu', 'Guardian'), pick: t('Koruyucunu seç', 'Choose your guardian'),
  spoiler: t('Bu koruyucuları hikâyeden önce görmek istemeyebilirsin.', 'You may not want to meet these guardians before the story does.'),
  hostPicks: t('Koruyucuyu odanın ilk oyuncusu seçer.', 'The first player in the room picks the guardian.'),
  share: t('Bu kodu ya da bağlantıyı arkadaşlarına gönder. Dört kişiye kadar yer var.', 'Send this code or the link to your friends. There is room for four.'),
  coming: t('Koruyucu yerine geliyor…', 'The guardian is settling in…'),
  toss: t('Herkes hazır olunca dövüş başlar.', 'The fight starts once everyone is ready.'),
  starting: t('Hazırsın. Herkes hazır olunca başlar.', 'You are ready. It starts when everyone is.'),
  settling: t('yola çıktı', 'on the way'),
  away: t('bağlantısı koptu', 'lost connection'),
  wakes: t('uyanıyor', 'is waking'),
  down: t('düştü', 'down'),
  watching: t('izliyor', 'watching'),
  fell: t('Düştün. Arkadaşın yanına gelip seni kaldırabilir', 'You are down. A friend can come and lift you up'),
  lifter: t('Seni kaldıran', 'Lifting you up'),
  risen: t('Ayaktasın', 'You are up'),
  out: t('Bu dövüşü artık izliyorsun', 'You are watching the rest of this fight'),
  seen: t('İzlenen', 'Watching'),
  next: t('saldırı tuşu sıradakine geçer', 'attack switches to the next one'),
  lift: t('Kaldırmak için basılı tut', 'Hold to lift up'),
  won: t('Yatıştı', 'At peace'),
  lost: t('Herkes düştü', 'Everyone is down'),
  wonLead: t('Birlikte yatıştırdınız', 'You calmed it together'),
  lostLead: t('Bu sefer olmadı. Birbirinizi kaldırmayı unutmayın.', 'Not this time. Remember to lift each other up.'),
  time: t('Süre', 'Time'),
  dealt: t('emek', 'share'),
  lifts: t('kaldırma', 'lifts'),
  reacts: t('ortak tepkime', 'joint reactions'),
  again: t('Tekrar', 'Again'),
  soon: t('Ötekiler bekleniyor', 'Waiting for the others'),
  called: t('Bir arkadaşın tekrar demek istiyor', 'A friend wants to go again'),
  alone: t('Arkadaşların ayrıldı', 'Your friends have left'),
  menu: t('Birlikte', 'Together'),
  going: t('Dövüş sürüyor, zaman durmaz', 'The fight goes on, time does not stop'),
  still: t('Robot seni bekliyor', 'The robot is waiting for you'),
  resume: t('Dövüşe dön', 'Back to the fight'),
  giveUp: t('Dövüşten ayrıl', 'Leave the fight'),
} satisfies Record<string, Localized>;

/** Oda sunucudaysa giden kişi değil, odanın kendisidir. */
export const SERVED: Partial<Record<Trouble, Localized>> = {
  closed: t('Oda kapandı. Yeni bir oda açıp yeniden deneyebilirsin.', 'The room has closed. Open a new one and try again.'),
  lost: t('Odaya yeniden ulaşılamadı. Dövüş burada bitti.', 'Could not reach the room again. The fight ends here.'),
};
/** Ev sahibi giderse dövüş biter; söz bunu açık açık söyler. */
export const TROUBLE: Partial<Record<Trouble, Localized>> = {
  closed: t('Odayı kuran ayrıldı. Koruyucu onun oyununda yaşıyordu, dövüş burada bitti.', 'The one who opened the room has left. The guardian lived in their game, so the fight ends here.'),
  lost: t('Odayı kurana yeniden ulaşılamadı. Dövüş burada bitti.', 'Could not reach the one who opened the room again. The fight ends here.'),
};
