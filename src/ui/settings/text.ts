/** Ayarlar ekranının sözleri. */
import type { Localized } from '../../contracts';
import type { Command, Refusal } from '../../core/bindings';
import { t } from '../../story/types';
import type { GaugeMode } from '../gauge';
import type { TextSize } from '../view';

export type Section = 'game' | 'look' | 'keys';
export const SECTIONS: readonly (readonly [Section, Localized])[] = [
  ['game', t('Oyun', 'Game')], ['look', t('Görüntü ve ses', 'Picture and sound')], ['keys', t('Tuşlar', 'Keys')],
];
export const HINTS = {
  quality: t('Ultra güçlü bir ekran kartı ister.', 'Ultra requires a powerful graphics card.'),
  shake: t('Güçlü vuruşlarda ekran titrer.', 'The screen trembles on heavy blows.'),
  calm: t('Kamera sakinleşir, kısa filmler oynamaz.', 'The camera settles down and short films are skipped.'),
  numbers: t('Vurduğun düşmanın üstünde yazar.', 'Shown above the enemy you hit.'),
  tiring: t('Yükselmek soluk harcar. Kapalıysa uçuş yormaz.', 'Climbing costs breath. When off, flying never tires you.'),
  slowHold: t('Büyü güçlenirken dünya ağırlaşır.', 'The world slows while a spell grows.'),
  gauge: t('Köşede kare hızını yazar.', 'Shows the frame rate in the corner.'),
  stats: t('Adın ve IP adresin kaydedilmez.', 'Your name and IP address are not stored.'),
} satisfies Record<string, Localized>;
export const STATS = t('Oyun istatistiği gönder', 'Send play statistics');
export const TEXT_SIZE = t('Yazı boyu', 'Text size');
export const TEXT_SIZE_NAMES: Record<TextSize, Localized> = { normal: t('Normal', 'Normal'), large: t('Büyük', 'Large') };
export const GAUGE = t('Performans göstergesi', 'Performance display');
export const GAUGE_NAMES: Record<GaugeMode, Localized> = { off: t('Kapalı', 'Off'), fps: t('FPS', 'FPS'), full: t('Ayrıntılı', 'Detailed') };

export const KEY_TEXT = {
  spells: t('Büyüler', 'Spells'),
  hold: t('basılı tut: büyü güçlenir', 'hold: the spell grows stronger'),
  seal: t('Büyük Mühür', 'Grand Seal'),
  start: t('Değiştirmek istediğine tıkla, sonra yeni tuşa bas.', 'Click the one you want to change, then press the new key.'),
  phone: t('Bunlar klavye ve fare içindir. Dokunmatikte düğmeler ekrandadır.', 'These are for keyboard and mouse. On touch screens the buttons are on screen.'),
  press: t('Bir tuşa bas', 'Press a key'),
  waiting: t('{iş} için bir tuşa ya da fare düğmesine bas. Esc: vazgeç', 'Press a key or mouse button for {iş}. Esc: cancel'),
  given: t('{iş}: {tuş}', '{iş}: {tuş}'),
  swapped: t('{iş}: {tuş}. {öteki} artık {eski}.', '{iş}: {tuş}. {öteki} is now {eski}.'),
  same: t('{iş} zaten {tuş}.', '{iş} is already {tuş}.'),
  back: t('Varsayılana dön', 'Restore the default'),
  all: t('Bütün tuşları varsayılana döndür', 'Restore all keys to default'),
  restored: t('Bütün tuşlar varsayılana döndü.', 'All keys are back to default.'),
  wheel: t('Tekerlek', 'Wheel'), zoom: t('Yakınlaş, uzaklaş', 'Zoom in and out'),
} satisfies Record<string, Localized>;
export const REFUSALS: Record<Refusal, Localized> = {
  escape: t('Esc menüyü açar, atanamaz.', 'Esc opens the menu and cannot be used.'),
  reload: t('F5 sayfayı yeniler, atanamaz.', 'F5 reloads the page and cannot be used.'),
  fullscreen: t('F11 tam ekranı açar, atanamaz.', 'F11 toggles full screen and cannot be used.'),
  tools: t('F12 tarayıcı araçlarını açar, atanamaz.', 'F12 opens browser tools and cannot be used.'),
  ctrl: t('Ctrl atanamaz: Ctrl+W sekmeyi kapatır.', 'Ctrl cannot be used: Ctrl+W closes the tab.'),
  meta: t('Bu tuş işletim sisteminindir, atanamaz.', 'This key belongs to the system and cannot be used.'),
  unknown: t('Bu tuş tanınmadı, başka birini dene.', 'This key was not recognised, try another.'),
};

/** Tuş satırları; ikinci söz küçük açıklamadır. */
export const COMMAND_TEXT: Record<Command, readonly [name: Localized, more?: Localized]> = {
  fire: [t('Ateş', 'Fire')], frost: [t('Ayaz', 'Frost')], wind: [t('Rüzgâr', 'Wind')], storm: [t('Yıldırım', 'Storm')], seal: [KEY_TEXT.seal],
  attack: [t('Saldır', 'Attack'), t('basılı tut: yükle', 'hold: charge')], aim: [t('Kilitlen', 'Lock on'), t('basılı tut', 'hold')], swap: [t('Silah değiştir', 'Change weapon')],
  forward: [t('İleri', 'Forward')], back: [t('Geri', 'Back')], left: [t('Sol', 'Left')], right: [t('Sağ', 'Right')],
  jump: [t('Zıpla', 'Jump'), t('havada bir daha: uç', 'again in the air: fly')], dash: [t('Atıl', 'Dash'), t('uçarken: hızlan', 'in flight: speed up')], descend: [t('Alçal', 'Descend'), t('uçarken', 'in flight')],
  interact: [t('Konuş', 'Talk'), t('incele, topla', 'inspect, gather')], steed: [t('At', 'Horse'), t('çağır, bin, in', 'call, mount, get off')], goal: [t('Yön göster', 'Show the way'), t('basılı tut: küçük harita', 'hold: small map')],
  bag: [t('Çanta', 'Bag')], map: [t('Harita', 'Map')], photo: [t('Fotoğraf', 'Photo')],
};
export const GROUPS: readonly { name: Localized; commands: readonly Command[] }[] = [
  { name: t('Savaş', 'Combat'), commands: ['attack', 'aim', 'swap'] },
  { name: t('Hareket', 'Movement'), commands: ['forward', 'back', 'left', 'right', 'jump', 'dash', 'descend'] },
  { name: t('Dünya ve menü', 'World and menus'), commands: ['interact', 'steed', 'goal', 'bag', 'map', 'photo'] },
];
