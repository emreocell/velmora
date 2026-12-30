import { say, type Dialogue } from '../types';

const dialogue: Record<string, Dialogue> = {
  'enter.goldenfield': [say('hero', 'Altınova. Ekmek kokusu, arı vızıltısı... ev.', 'Goldenfield. Fresh bread, busy bees... home.')],
  'goldenfield.odaHerbs': [
    say('oda', 'Günaydın, uykucu. Üç demet güneş otu lazım. Çay demliyorum.', 'Morning, sleepyhead. I need three bunches of sunwort. I am making tea.'),
    say('hero', 'Dolaptaki eski bardağı da çıkarayım mı, usta?', 'Should I bring out the old cup from the cupboard too, master?'),
    say('oda', 'İki bardak yeter. ...Otlar çitin içinde: beline gelir, ışıldar.', 'Two cups will do. ...The herbs are inside the fence. Waist-high, glowing.'),
  ],
  'goldenfield.basketFull': [say('hero', 'Üç demet tamam. Avucumda beyaz bir toz var. Gökten mi yağıyor bu?', 'Three bunches. There is white dust on my palm. Is it falling from the sky?')],
  'goldenfield.skyTorn': [
    say('oda', 'Hayır... Bir gün daha dayanamaz mıydın?', 'No... could you not have lasted one more day?'),
    say('oda', '{{hero}}, asayı al. Sakın arkamdan gelme. Ne duyarsan duy, gelme.', '{{hero}}, take the staff. Do not follow me. Whatever you hear, do not follow.'),
    say('hero', 'Usta? Usta! ...Asası burada, kendisi yok.', 'Master? Master! ...Her staff is here. She is not.'),
  ],
  'goldenfield.staff': [
    say('hero', 'Asa elimde ısındı. Ustamda hiç ısınmazdı.', 'The staff is warm in my hand. It never warmed for her.'),
    say('hero', 'Rüzgârda bir kâğıt dönüyor. Ustamın çizimi!', 'There is a paper spinning on the wind. Her sketch!'),
  ],
  'goldenfield.drawing': [
    say('hero', 'Bir çember, yarısı boş. Ama kâğıt eski. Bu bugünün işi değil.', 'A circle, half empty. But the paper is old. She did not draw this today.'),
    say('hero', 'Köşede not var: "Panik yapma. Muhtara git." Altında silinmiş bir isim.', 'A note: "Do not panic. See the elder." Below it, a name rubbed out.'),
  ],
  'goldenfield.hounds': [
    say('dorun', 'Gölgeden köpek damlıyor. Ustan yoksa sen varsın.', 'Dogs are dripping out of the shadows. Your master is gone, so it is you.'),
    say('dorun', 'On iki yıl önce de damladılar. Ustan "bir daha olmaz" demişti.', 'They came twelve years ago too. Your master said, "never again."'),
    say('hero', 'On iki yıl önce mi? Bana hiç anlatmadı.', 'Twelve years ago? She never told me.'),
  ],
  'goldenfield.houndsGone': [
    say('dorun', 'Fena değil. Bir çit yandı ama zaten çirkindi.', 'Not bad. You burned a fence, but it was an ugly fence.'),
    say('dorun', 'Tepedeki eski duvar yürümüş. Git, Rukka\'yı dinle.', 'The old wall on the hill walked off. Go and hear Rukka out.'),
    say('dorun', 'O duvar, senin köye geldiğin gece parlamıştı. Laf olsun diye söylüyorum.', 'That wall glowed the night you came to us. Just saying.'),
  ],
  'goldenfield.wall': [
    say('rukka', 'Kırk yıllık taş ustasıyım. O duvar sen küçükken seni izlerdi.', 'Forty years a mason. That wall used to watch you when you were small.'),
    say('rukka', 'Kalktı, tepenin yolunu kesti. Kimseyi ezmedi. Sadece geçirmiyor.', 'It stood up and blocked the hill. Crushed no one. It just lets no one by.'),
    say('rukka', 'Bileklerine vur, harcı orada tutmamış. Kötü niyetli değil, unutma.', 'Hit the wrists, the mortar never set. It means no harm. Remember that.'),
  ],
  'goldenfield.judgement': [
    say('hero', 'Asa titriyor. Yıldırım beni tanıdı. Ben onu tanımıyorum.', 'The staff is humming. The lightning knows me. I do not know it.'),
    say('hero', 'Diz çöktü, sırtındaki mühür açıkta. Yıldırımı tam oraya!', 'It is kneeling, and the seal on its back is bare. Lightning, right there!'),
  ],
  'goldenfield.sentinelCalm': [
    say('sentinel', 'Söz vermiştim. Çocuk bu tepeyi geçmeyecekti.', 'I made a promise. The child was not to pass this hill.'),
    say('hero', 'Kime söz verdin? Ustama mı?', 'Promised whom? My master?'),
    say('sentinel', 'Seni taşıyan kadına. Gözlüğü yoktu. ...Büyümüşsün. Geç.', 'The woman who carried you. She wore no glasses. ...You have grown. Pass.'),
  ],
};
export default dialogue;
