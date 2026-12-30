import { say, type Dialogue } from '../types';

const dialogue: Record<string, Dialogue> = {
  'enter.mirrorcove': [say('hero', 'Ayna Koyu. Denizin olması gereken yerde kum var.', 'Mirror Cove. There is sand where the sea should be.')],
  'mirrorcove.chalk': [
    say('bako', 'Gözünü açtı! Kırk dördüncü kovada! Gördün mü?', 'She opened her eye! On the forty-fourth bucket! Did you see?'),
    say('hero', 'Avucuma bir parça bıraktı. Bembeyaz, ılık. Kireç değil bu.', 'She left a piece in my palm. Pure white, warm. This is no lime.'),
    say('tirel', 'Para yok, pazarlık yok. Git, düzelt şunu. Benim yerime de.', 'No price, no haggling. Go and put it right. For my part, too.'),
  ],
  'hush.1': [say('voice', '"Vessa, o ağı sana bedava verecektim. Pazarlık hoşuma gitti."', '"Vessa, I meant to give you that net. I just liked the haggling."')],
  'hush.2': [say('voice', '"Kediyi ben besliyordum. Senin sanıp seviniyordun."', '"It was I who fed the cat. You were so happy, thinking it was yours."')],
  'hush.3': [say('voice', '"Fenere her gece bakıyorum. Bir gün el sallasana."', '"I watch the lighthouse every night. Wave, one of these days."')],
  'hush.4': [say('voice', '"Baba, tekneyi ben batırdım. Fırtına değildi."', '"Father, I sank the boat. It was not the storm."')],
  'hush.5': [say('voice', '"Gitme diyecektim."', '"I was going to say: do not go."')],
  'cove.tirel': [
    say('tirel', 'Denize sıfır ev satıyorum! Deniz şu an izinli. ...Tebeşir mi dedin?', 'Seaside homes for sale! The sea is on leave. ...Did you say chalk?'),
    say('tirel', 'Bir kez sattım. Gözlüklü bir kadına, yağmurda. Yarısı kireçti. Söylemedim.', 'I sold it once. A woman in glasses, in the rain. Half was lime. I never said.'),
    say('tirel', 'Gerçeği Camsırt\'ın sırtında büyür. Kumda yatıyor. Ben yüzüne bakamam.', 'The real kind grows on Glassback. She lies on the sand. I cannot face her.'),
  ],
  'cove.bako': [
    say('bako', 'Kovayla su taşıyorum. Kırk üç kova oldu. Gözünü daha açmadı.', 'I am bringing water. Forty-three buckets so far. She has not opened her eye.'),
    say('bako', 'Ben nefesimi kırka kadar tutarım. O üç gündür tutuyor.', 'I can hold my breath to forty. She has been holding hers for three days.'),
    say('bako', 'Kırılan şişelerden Suskunlar çıkıyor. Vurduğunu öğreniyorlar, dikkat et!', 'Hushes come out of the broken bottles. They learn what you hit them with!'),
  ],
  'cove.quiet': [say('hero', 'Geriye kâğıt kaldı. Bunlar canavar değilmiş. Söylenmemiş sözlermiş.', 'Only paper is left. They were never monsters. They were things left unsaid.')],
  'cove.bottles': [
    say('vessa', 'İnsan söyleyemediğini şişeye koyar, denize atar. Camsırt yutmaz, taşır.', 'What people cannot say, they bottle and throw. Glassback does not eat it. She carries it.'),
    say('vessa', 'Biri var, on iki yıldır her güz yazıyor. Hep aynı el, aynı mürekkep.', 'There is one who has written every autumn for twelve years. Same hand, same ink.'),
    say('vessa', 'En ağırları onlar. Al sırtından. Yazıyı tanıyacaksın.', 'Those weigh the most. Take them off her back. You will know the writing.'),
  ],
  'cove.lamp': [
    say('ferro', 'Deniz ışığı izler. Ama lambanın kolu ağır, iki kişi ister.', 'The sea follows the light. But the lamp arm is heavy. It takes two.'),
    say('ferro', 'Biri tutar, biri çevirir. Yıllardır tek başımayım. Tut şunu.', 'One holds, one turns. I have been alone for years. Hold this.'),
  ],
  'letter.first': [say('hero', 'Oda Usta\'nın yazısı. Zarfta bir isim: Sehra.', 'Master Oda\'s writing. A name on the envelope: Sehra.')],
  'letter.1': [
    say('oda', 'Birinci yıl. "Bugün seni sordu. Sütü döktüm, konu kapandı."', 'First year. "He asked about you today. I spilled the milk. We moved on."'),
    say('oda', '"Yarın söyleyeceğim."', '"I will tell him tomorrow."'),
  ],
  'letter.4': [
    say('oda', 'Dördüncü yıl. "Dişi düştü. Sana göndereyim diye bana verdi."', 'Fourth year. "He lost a tooth. He gave it to me, to send to you."'),
    say('oda', '"Kutuda duruyor. Yarın söyleyeceğim."', '"I keep it in a box. I will tell him tomorrow."'),
  ],
  'letter.8': [
    say('oda', 'Sekizinci yıl. "Bir çizgi çekti. Seninki gibi sola yatık. Düzeltmedim."', 'Eighth year. "He drew a line. It leans left, like yours. I did not correct it."'),
    say('oda', '"Yarın söyleyeceğim."', '"I will tell him tomorrow."'),
  ],
  'letter.12': [
    say('oda', 'On ikinci yıl. "Yama dökülüyor. Geliyorum. Bu sefer bırakmam."', 'Twelfth year. "The patch is falling. I am coming. This time I will not let go."'),
    say('oda', '"Ona söyleyemedim. Asanı ona bıraktım. Seni o tanıtsın."', '"I could not tell him. I left him your staff. Let it introduce you."'),
  ],
  'cove.letters.read': [say('hero', 'On iki yıl boyunca her gün "yarın" demiş.', 'For twelve years, every single day, she said "tomorrow."')],
  'cove.letters.sealed': [say('hero', 'Bunlar bana yazılmamış. Sahibine götüreceğim.', 'These were not written to me. I will take them to the one they belong to.')],
};
export default dialogue;
