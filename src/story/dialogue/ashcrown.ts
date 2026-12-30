import { say, type Dialogue } from '../types';

const dialogue: Record<string, Dialogue> = {
  'enter.ashcrown': [say('hero', 'Kül Tacı. Fırtına dönüyor, ortasında biri bekliyor.', 'Ash Crown. The storm is turning, and someone waits at its eye.')],
  'ashcrown.smith': [
    say('ateka', 'Yukarıdaki düşman değil. Göğü tek omuzla taşıyan bir yorgun.', 'No enemy waits up there. Only a tired one, shouldering the whole sky.'),
    say('ateka', 'On iki yıl önce kratere iki kadın çıktı. Biri inmedi.', 'Twelve years ago two women climbed to the crater. One never came down.'),
    say('ateka', 'Bulutunu rüzgârla dağıt ki seni görebilsin. Görmeyi çok bekledi.', 'Scatter its clouds with wind, so it may see you. It has waited so long to.'),
  ],
  'ashcrown.odaVoice': [
    say('oda', '{{hero}}... Gelme demiştim. Görme demiştim.', '{{hero}}... I told you not to come. I told you not to see.'),
    say('hero', 'Gördüm, usta. Gözleri benim gözlerim.', 'I saw, master. Her eyes are my eyes.'),
    say('oda', 'Boynuzlarındaki mühürler onu göğe zincirliyor. Kır. Ben kıramadım.', 'The seals on its horns chain her to the sky. Break them. I could not.'),
  ],
  'ashcrown.dragonRests': [
    say('dragon', 'Küçüğüm... Boyun uzamış.', 'My little one... you have grown tall.'),
    say('dragon', 'Göğü bırakabilirdim. Ama altında sen uyuyordun.', 'I could have let the sky go. But you were asleep beneath it.'),
    say('hero', 'Bırak, anne. Artık uyanığım.', 'Let go, mother. I am awake now.'),
  ],
  'ashcrown.reunion': [
    say('oda', 'O tutuyordu, ben çiziyordum. Elleri taşa dönünce durdum. Bir an durdum.', 'She held, I drew. When her hands turned to stone, I stopped. One moment.'),
    say('oda', 'Sonra kaçtım. Göğü kireçle kapattım. Adını defterden yırttım.', 'Then I ran. I closed the sky with lime. I tore her name from the book.'),
    say('oda', 'Sana "annen gitti" dedim. Çünkü "ben bıraktım" diyemedim.', 'I told you she left. Because I could not say that I was the one who did.'),
  ],
  'ashcrown.finished': [
    say('sehra', 'Biraz yamuk. Bayıldım.', 'A bit crooked. I love it.'),
    say('hero', 'Kalamaz mısın?', 'Can you not stay?'),
    say('sehra', 'Kalıyorum. Yukarı bak.', 'I am staying. Look up.'),
  ],
  'answer.anger': [
    say('hero', 'On iki yıl her gün yüzüme baktın.', 'You looked me in the face every day for twelve years.'),
    say('oda', 'Baktım. Her gün onu gördüm. Affetme beni. Ama çizgiyi yarım bırakma.', 'I did. Every day I saw her. Do not forgive me. But do not leave the line undone.'),
  ],
  'answer.hurt': [
    say('hero', 'Sorduğumda söyleseydin yeterdi.', 'You could have just told me when I asked.'),
    say('oda', 'O dolabı her açışında söyleyecektim. Her seferinde kapattım.', 'Each time you opened that cupboard, I meant to. Each time, I closed it.'),
  ],
  'answer.mercy': [
    say('hero', 'Sen de çok korktun, değil mi?', 'You were very frightened too, were you not?'),
    say('oda', 'Bunu sorma bana... Evet. Hâlâ korkuyorum.', 'Do not ask me that... Yes. I still am.'),
  ],
  'ashcrown.hold': [say('oda', 'Bu sefer ben tutuyorum. Elim taş olsa da bırakmam. Çiz.', 'This time I hold. Even if my hands turn to stone. Draw.')],
  'after.anger': [say('oda', 'Çayı üç bardak koydum. İçmek zorunda değilsin.', 'I poured three cups. You do not have to drink yours.')],
  'after.hurt': [say('oda', 'Sor. Ne istersen sor. Bu sefer dolap açık.', 'Ask. Ask me anything. The cupboard is open this time.')],
  'after.mercy': [say('oda', 'Bugün sana annenin en kötü şakasını anlatacağım. Hazır ol.', 'Today I will tell you your mother\'s worst joke. Brace yourself.')],
  'reunion.read': [
    say('hero', 'Mektuplarını okudum. Hepsinde "yarın" yazıyordu.', 'I read your letters. Every one of them said "tomorrow."'),
    say('oda', 'Sonuncusunda yazmıyordu.', 'Not the last one.'),
  ],
  'reunion.sealed': [
    say('hero', 'Bunlar senin. Açmadım.', 'These are yours. I did not open them.'),
    say('oda', 'Açsaydın keşke. O zaman ben söylemek zorunda kalmazdım.', 'I wish you had. Then I would not have to say it myself.'),
  ],
};
export default dialogue;
