/** "Nasıl çalışıyor" çiziminin sözleri. Duraklar gerçek sıradır: core/devices, core/loop, world, render/sunShadows, render/paintMaterial, render/post; ağ duel/client, duel/judge, net/peer. */
export const FLOW = {
  en: {
    frame: 'One frame', again: 'and again, for the next frame',
    stops: [['Input', 'Keyboard, touch, gamepad: one shared state'], ['Fixed step', '60 per second: movement, magic, marks'], ['World', 'Terrain tiles, instanced grass, water, wind'], ['Shadow', 'Three cascades, the far ones less often'], ['Paint', 'One material turns light into brush tones'], ['Finish', 'Sun shafts, glow, colour, brush filter']],
    duel: 'One on one', mine: 'Whoever opens the room', his: 'Whoever types the code',
    up: 'pose 30 times a second, casts, claimed hits', down: 'the same back, plus health and every ruling',
    judge: 'The referee lives in the first browser', judgeText: 'It checks mana, cooldown, distance and dodges. A claimed hit only counts if all four check out.', spare: 'The same referee also runs as a small Node server.',
  },
  tr: {
    frame: 'Bir kare', again: 've sıradaki kare için baştan',
    stops: [['Girdi', 'Klavye, dokunma, oyun kolu: tek ortak durum'], ['Sabit adım', 'Saniyede 60: hareket, büyü, izler'], ['Dünya', 'Arazi karoları, örneklenmiş ot, su, rüzgâr'], ['Gölge', 'Üç kademe, uzaktakiler daha seyrek'], ['Boya', 'Tek malzeme ışığı fırça tonlarına böler'], ['Son dokunuş', 'Güneş huzmesi, parıltı, renk, fırça süzgeci']],
    duel: 'Bire bir', mine: 'Odayı açan', his: 'Kodu yazan',
    up: 'saniyede 30 duruş, atışlar, vuruş bildirimi', down: 'aynıları geri, üstüne can ve bütün kararlar',
    judge: 'Hakem, odayı açanın tarayıcısında', judgeText: 'Manaya, beklemeye, uzaklığa ve kaçınmaya bakar. Bildirilen vuruş ancak dördü de tutarsa sayılır.', spare: 'Aynı hakem küçük bir Node sunucusu olarak da çalışır.',
  },
};
