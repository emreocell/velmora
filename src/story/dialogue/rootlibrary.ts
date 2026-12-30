import { say, type Dialogue } from '../types';

const dialogue: Record<string, Dialogue> = {
  'enter.rootlibrary': [say('hero', 'Kök Kütüphane. Hapşırmak bile yasak gibi.', 'The Root Library. Even a sneeze feels against the rules.')],
  'rootlibrary.archivist': [
    say('seyrel', 'Hoş geldin. Kütüphane kapalı. Binayı bir ağaç yiyor.', 'Welcome. We are closed. A tree is eating the building.'),
    say('seyrel', 'Yemiyor aslında. Sarılıyor. Bir sayfa yırtıldığından beri bırakmıyor.', 'Not eating, really. Hugging. It has not let go since a page was torn out.'),
    say('seyrel', 'Üç katalog sayfası kaçtı. Işırlar. Getir, eksik olanı bulalım.', 'Three catalogue pages ran off. They glow. Bring them, and we find the missing one.'),
  ],
  'rootlibrary.pages': [say('hero', 'Sayfalar tamam. Üçü de aynı yılı atlıyor: on iki yıl öncesini.', 'All the pages. All three skip the same year: twelve years ago.')],
  'rootlibrary.map': [
    say('orvan', 'Diktim. Eksik sayfa kesilmemiş, yırtılmış. Eli titreyen biri yırtmış.', 'Stitched. The missing page was torn, not cut. Torn by a shaking hand.'),
    say('orvan', 'Bir ciltçi utancı kâğıttan tanır.', 'A binder can read shame in paper.'),
    say('orvan', 'Önce iki yanını durdur, göğsü açılır. Ateş yakma, yalvarırım.', 'Still both her sides and her chest opens. No fire, I beg you.'),
  ],
  'rootlibrary.mother': [
    say('rootmother', 'Suya attılar. Ben tuttum. Bir isim boğulmasın diye.', 'They threw it in the water. I held it, so that a name would not drown.'),
    say('rootmother', 'Sehra. Gök ustası. Bir oğlu var. Kulakları sivri.', 'Sehra. Master of the sky. She has a son. His ears are pointed.'),
    say('hero', '...Bunlar benim kulaklarım.', '...Those are my ears.'),
  ],
  'rootlibrary.fire.kept': [say('rootmother', 'Ateş yakmadın. Tek yaprağım tutuşmadı. Bunu unutmayacağım.', 'You lit no fire. Not one of my leaves caught. I will remember that.')],
  'rootlibrary.fire.burned': [say('rootmother', 'Ateş yaktın. Kimi sayfalar kül oldu. Bu adı iyi sakla; kopyası kalmadı.', 'You used fire. Some pages are ash. Keep that name safe; no copy is left.')],
};
export default dialogue;
