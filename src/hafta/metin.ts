import type { Lang, Localized } from '../contracts';
import { t } from '../story/types';
import type { Rule } from './kural';

export const RULE: Record<Rule, Localized> = {
  bow: t('Yayla iki kat hasar verirsin.', 'Your bow deals double damage.'),
  ground: t('Bu kez uçamazsın. Sıçra ve atıl.', 'No flying this week. Jump and dash.'),
  rush: t('Koruyucunun canı az, saldırıları daha sık.', 'The guardian attacks more often but has less health.'),
  thirst: t('Savaşta mana yarı hızda dolar.', 'Mana regenerates at half speed in combat.'),
  blend: t('İki elementi buluştur. Tepkimeler iki kat vurur.', 'Mix two elements. Reactions deal double damage.'),
  poise: t('Koruyucunun duruşu iki kat hızlı kırılır.', 'Break the guardian’s stance twice as fast.'),
  seal: t('Büyük Mührün dolu başlar.', 'Start with your Grand Seal fully charged.'),
  spring: t('Mana sınırsız. Büyülerin bekleme süresi aynı.', 'Unlimited mana. Spells still need time to recharge.'),
};
export const WORDS = {
  title: t('Haftanın koruyucusu', 'Guardian of the week'),
  left: t('Kalan süre', 'Time left'),
  best: t('En iyi süren', 'Your best'),
  top: t('İlk 10', 'Top 10'),
  name: t('Liste adı', 'Public name'),
  hint: t('Boş bırakırsan süren yalnız sende kalır.', 'Leave blank to keep your time private.'),
  warning: t('Hikâyeyi bitirmediysen koruyucuyu önceden görürsün.', 'You’ll see a guardian before finishing the story.'),
  empty: t('Henüz süre yok.', 'No times yet.'),
  offline: t('Listeye ulaşılamıyor.', 'Leaderboard unavailable.'),
  local: t('Süren yalnız bu cihazda.', 'Time saved on this device only.'),
  saved: t('Süren listeye gönderildi.', 'Time submitted.'),
  invalid: t('Başka bir liste adı seç.', 'Choose another public name.'),
  sending: t('Gönderiliyor…', 'Submitting…'),
  loading: t('Hazırlanıyor', 'Loading'),
  go: t('Dövüş', 'Fight'),
  again: t('Tekrar dene', 'Try again'),
  home: t('Ana menü', 'Main menu'),
  won: t('Koruyucu yatıştı', 'Guardian at rest'),
  lost: t('Düştün', 'You fell'),
  menu: t('Mola', 'Pause'),
  clock: t('Süre işlemeye devam eder.', 'The timer keeps running.'),
  bell: t('Çana yıldırımla vur.', 'Strike the bell with lightning.'),
  renew: t('Yeni haftayı aç', 'Open this week’s fight'),
};
const pad = (n: number) => String(n).padStart(2, '0');
export const duration = (ms: number) => Math.floor(ms / 60000) + ':' + pad(Math.floor(ms / 1000) % 60) + '.' + String(ms % 1000).padStart(3, '0');
export function countdown(ms: number, lang: Lang): string {
  const s = Math.max(0, Math.ceil(ms / 1000)), days = Math.floor(s / 86400);
  const unit = lang === 'tr' ? ' gün ' : days === 1 ? ' day ' : ' days ';
  return (days ? days + unit : '') + pad(Math.floor(s / 3600) % 24) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
}
