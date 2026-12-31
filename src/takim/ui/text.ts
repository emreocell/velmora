/** Takım ekranlarının sözleri. Adlar ek almaz: cümleler adı yalın bırakacak biçimde kurulur. */
import type { Localized } from '../../contracts';
import { t } from '../../story/types';
import type { Kind, People, Side } from '../rules';

export const ROBOT = t('Robot', 'Robot');
export const WORDS = {
  team: t('Takım', 'Teams'),
  lead: t('İkiye iki ya da üçe üç. Boş yerleri robotlar doldurur.', 'Two against two or three against three. Robots fill the empty places.'),
  pick: t('Oyununu seç', 'Choose your game'),
  note: t('Odayı kurduktan sonra da değiştirebilirsin.', 'You can still change this after opening the room.'),
  spar: t('Robotlarla dene', 'Practise with robots'),
  sparring: t('Robotlar geliyor…', 'The robots are on their way…'),
  people: t('Kişi', 'Players'), kind: t('Oyun', 'Game'), robots: t('Boş yerler', 'Empty places'),
  filled: t('Robot gelsin', 'Fill with robots'), waited: t('Arkadaş beklensin', 'Wait for friends'),
  cross: t('Bu takıma geç', 'Join this team'),
  empty: t('boş', 'empty'), robotSeat: t('robot gelecek', 'a robot will join'),
  hostPicks: t('Oyunu odayı kuran seçer.', 'Whoever opened the room picks the game.'),
  share: t('Bu kodu ya da bağlantıyı arkadaşlarına gönder.', 'Send this code or the link to your friends.'),
  raising: t('Saha kuruluyor…', 'Setting up the field…'),
  toss: t('Herkes hazır olunca başlar.', 'It starts once everyone is ready.'),
  starting: t('Hazırsın. Ötekiler bekleniyor.', 'You are ready. Waiting for the others.'),
  lacking: t('Hazırsın. Boş yerler dolunca başlar.', 'You are ready. It starts when every place is taken.'),
  back: t('Dönmene', 'Back in'),
  joining: t('Dövüş sürüyor. Birazdan sahadasın', 'The fight is on. You will be in shortly'),
  dodged: t('Kaçındın', 'You dodged'),
  sealMine: t('Mühür sizde', 'The seal is yours'), sealTheirs: t('Mühür rakipte', 'They hold the seal'), sealFought: t('Mühür çekişmede', 'The seal is contested'), sealFree: t('Mühür boşta', 'The seal is free'),
  won: t('Kazandınız', 'Victory'), lost: t('Kaybettiniz', 'Defeat'), drawn: t('Berabere', 'A draw'),
  timeUp: t('Süre doldu', 'Time is up'),
  dealt: t('hasar', 'damage'), downs: t('düşürme', 'takedowns'), falls: t('düşme', 'falls'), held: t('mühürde', 'on the seal'),
  again: t('Yeniden oyna', 'Play again'), change: t('Hazırlığa dön', 'Back to the room'),
  soon: t('Ötekiler bekleniyor', 'Waiting for the others'), called: t('Yeniden oynamak isteyen var', 'Someone wants to play again'),
  menu: t('Takım', 'Teams'),
  going: t('Dövüş sürüyor, zaman durmaz', 'The fight goes on, time does not stop'),
  still: t('Robotlar seni bekliyor', 'The robots are waiting for you'),
  resume: t('Dövüşe dön', 'Back to the fight'),
  giveUp: t('Dövüşten ayrıl', 'Leave the fight'),
} satisfies Record<string, Localized>;

export const SIDES: Record<Side, Localized> = { 0: t('Mor takım', 'Purple team'), 1: t('Sarı takım', 'Yellow team') };
export const PEOPLE_SAID: Record<People, Localized> = { 4: t('2’ye 2', '2 v 2'), 6: t('3’e 3', '3 v 3') };
export const KIND_SAID: Record<Kind, Localized> = { dovus: t('Takım dövüşü', 'Team fight'), muhur: t('Mührü tut', 'Hold the seal') };
/** Oyunun tek cümlelik kuralı; `goal` maçı alan sayı. */
export const ruleOf = (kind: Kind, goal: number): Localized => (kind === 'muhur'
  ? t(`Ortadaki çemberde rakipsiz duran takım puan toplar. ${goal} puana ilk varan kazanır.`, `A team alone inside the middle circle scores. First to ${goal} points wins.`)
  : t(`Rakip takımı ${goal} kez ilk düşüren kazanır. Düşen birazdan geri döner.`, `First to take down the other team ${goal} times wins. Whoever falls is back shortly.`));
export const inSeconds = (word: Localized, s: number): Localized => t(`${word.tr} ${s} sn`, `${word.en} ${s} s`);
