import { say, type Dialogue } from '../types';

/** `react.<ilk>.<ikinci>`: ikinci çizgiden sonra, sıraya göre mırıldanma. */
const dialogue: Record<string, Dialogue> = {
  'enter.observatory': [say('hero', 'Kubbe yarık ama gökyüzünü en iyi gören yer hâlâ burası.', 'The dome is cracked, but nowhere else sees the sky this well.')],
  'observatory.meet': [
    say('emeris', 'Asayı tanıdım. Duruşunu da. Ama ikisi de Oda\'nın değil.', 'I know that staff. I know that stance. Neither one is Oda\'s.'),
    say('emeris', 'Çizimi kubbenin açığında göğe tut. Gerisini gözün yapar.', 'Hold the sketch up where the dome is open. Your eyes will do the rest.'),
  ],
  'observatory.threeLines': [
    say('emeris', 'Şu yay on iki yıldır parlamıyordu. Tebeşirdi. Baktım ve sustum.', 'That arc has not shone in twelve years. It was chalk. I saw, and I kept quiet.'),
    say('emeris', 'Gerçek çizgiler o gecenin üç tanığına kaçtı. Sırayı sen seç.', 'The true lines fled to three who saw that night. Take them in any order.'),
    say('hero', 'Hangi gecenin?', 'What night?'),
  ],
  'observatory.needChalk': [
    say('hero', 'İki kişi gitti. Biri döndü. Annem beni bırakmadı.', 'Two people went. One came back. My mother did not leave me.'),
    say('hero', 'Usta... Bana on iki yıl yalan söyledin.', 'Master... you lied to me for twelve years.'),
    say('hero', 'Göğü kapatacak tebeşir lazım. Çizimin arkasında tek isim var: Tirel.', 'I need chalk to close the sky. The sketch has one name on the back: Tirel.'),
  ],
  'react.wind.root': [say('hero', 'Sayfadaki pelerin, üstümdeki pelerin. Annem oradaydı. Kaldı Ayaz Boğazı.', 'The cloak in the portrait is the one I wear. She was there. Frost Strait is next.')],
  'react.wind.frost': [say('hero', 'İki kişi gitti, biri döndü. Bu ses dönmeyenin. Kaldı kütüphane.', 'Two went, one returned. This voice is the other one\'s. Only the library left.')],
  'react.root.wind': [say('hero', 'Turnanın sakladığı pelerin, annemin sayfadaki pelerini. Kaldı Ayaz Boğazı.', 'The crane kept the cloak from my mother\'s page. Only Frost Strait left.')],
  'react.root.frost': [say('hero', 'Artık yüzünü de biliyorum, sesini de. Son çizgi Rüzgâr Dişleri\'nde.', 'Now I know her face, and her voice. The last line is in the Windteeth.')],
  'react.frost.wind': [say('hero', 'O ses ve bu pelerin aynı kişinin. Adını kütüphane bilir.', 'That voice and this cloak belong to one person. The library will know her name.')],
  'react.frost.root': [say('hero', 'Sesin artık bir yüzü var. Benimkine benziyor. Kaldı Rüzgâr Dişleri.', 'The voice has a face now. It looks like mine. Only the Windteeth left.')],
};
export default dialogue;
