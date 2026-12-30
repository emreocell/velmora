import type { Localized, RegionId } from '../contracts';
import { t, type LineId, type Quest } from './types';

export const REGION_NAMES: Record<RegionId, Localized> = {
  observatory: t('Eski Gözlemevi', 'Old Observatory'),
  goldenfield: t('Altınova', 'Goldenfield'),
  mirrorcove: t('Ayna Koyu', 'Mirror Cove'),
  windteeth: t('Rüzgâr Dişleri', 'Windteeth'),
  rootlibrary: t('Kök Kütüphane', 'Root Library'),
  froststrait: t('Ayaz Boğazı', 'Frost Strait'),
  ashcrown: t('Kül Tacı', 'Ash Crown'),
};

export const LINES: LineId[] = ['wind', 'root', 'frost'];

export const CHOOSE_TITLE = t('Üç Çizgi', 'Three Lines');
/** {places}: kalan bölgeler. */
export const CHOOSE_GOAL = t('Birine uç, sırayı sen seç: {places}', 'Fly to any one of them: {places}');
export const FREE_TITLE = t('Tamamlanmış Gök', 'A Finished Sky');
export const FREE_GOAL = t('Dilediğin yere uç. Hâlâ keşfedilmemiş köşeler var.', 'Fly anywhere you like. There are corners left to find.');

/** Hedef cümlesi ne, nerede, nasıl der. `{{key:iş}}` o işin tuşudur: arayüz onu tuş olarak çizer, dokunmatikte atlar. */
export const QUESTS: Quest[] = [
  {
    id: 'herbs', title: t('Sabah Otları', 'Morning Herbs'), region: 'goldenfield', after: [],
    steps: [
      { goal: t('Köprüyü geç, ot tarhında ustan Oda ile konuş {{key:interact}}', 'Cross the bridge and talk to your master Oda at the herb bed {{key:interact}}'), when: { on: 'talk', npc: 'oda' }, say: 'goldenfield.odaHerbs' },
      { goal: t('Çitli tarhta ışıldayan üç iri güneş otunu topla {{key:interact}}', 'Gather the three tall, glowing sunworts in the fenced bed {{key:interact}}'), when: { on: 'collect', item: 'sunwort', count: 3 }, say: 'goldenfield.basketFull' },
      { goal: t('Sepeti tarhın başındaki Oda Usta\'ya götür', 'Take the basket to Master Oda beside the bed'), when: { on: 'flag', flag: 'sky.torn' }, say: 'goldenfield.skyTorn' },
      { goal: t('Ustanın yere düşen asasını al {{key:interact}}', 'Pick up your master\'s fallen staff {{key:interact}}'), when: { on: 'collect', item: 'oda-staff' }, say: 'goldenfield.staff', sets: ['unlock.flight'] },
      { goal: t('Çatının üstündeki çizime uç: zıpla, havadayken bir daha zıpla {{key:jump}}', 'Fly to the sketch above the roof: jump, then jump again in the air {{key:jump}}'), when: { on: 'collect', item: 'half-drawing' }, say: 'goldenfield.drawing' },
    ],
  },
  {
    id: 'spark', title: t('İlk Kıvılcım', 'First Spark'), region: 'goldenfield', after: ['herbs'],
    steps: [
      { goal: t('Köy meydanında Muhtar Dorun ile konuş {{key:interact}}', 'Talk to Elder Dorun in the village square {{key:interact}}'), when: { on: 'talk', npc: 'dorun' }, say: 'goldenfield.hounds', sets: ['unlock.spells'] },
      { goal: t('Mürekkep İtlerini büyüyle kov: ateş, ayaz, rüzgâr {{key:fire frost wind}}', 'Drive off the Ink Hounds with fire, frost and wind {{key:fire frost wind}}'), when: { on: 'defeat', target: 'ink-hound', count: 4 }, say: 'goldenfield.houndsGone' },
    ],
  },
  {
    id: 'sentinel', title: t('Yürüyen Duvar', 'The Walking Wall'), region: 'goldenfield', after: ['spark'],
    steps: [
      { goal: t('Köydeki taş ustası Rukka\'ya yürüyen duvarı sor {{key:interact}}', 'Ask Rukka, the village mason, about the walking wall {{key:interact}}'), when: { on: 'talk', npc: 'rukka' }, say: 'goldenfield.wall' },
      { goal: t('Tepedeki Taş Nöbetçi\'nin parlayan iki bileğine vur {{key:attack}}', 'Strike both glowing wrists of the Stone Sentinel on the hill {{key:attack}}'), when: { on: 'flag', flag: 'sentinel.wrists' }, say: 'goldenfield.judgement', sets: ['unlock.judgement'] },
      { goal: t('Diz çökünce sırtındaki altın halkaya asayla yıldırım indir {{key:storm}}', 'As it kneels, call lightning on its back with the staff {{key:storm}}'), when: { on: 'defeat', target: 'stone-sentinel' }, say: 'goldenfield.sentinelCalm' },
    ],
  },
  {
    id: 'drawing', title: t('Yarım Çizim', 'The Half Sketch'), region: 'observatory', after: ['sentinel'],
    steps: [
      { goal: t('Haritanın ortasındaki Eski Gözlemevi\'ne uç', 'Fly to the Old Observatory at the heart of the land'), when: { on: 'region', region: 'observatory' } },
      { goal: t('Yarık kubbede bekçi Emeris ile konuş {{key:interact}}', 'Talk to Emeris the keeper at the broken dome {{key:interact}}'), when: { on: 'talk', npc: 'emeris' }, say: 'observatory.meet' },
      { goal: t('Kubbenin açığındaki yıldıza git, çizimi göğe tut {{key:interact}}', 'Go to the star under the open dome and hold up the sketch {{key:interact}}'), when: { on: 'flag', flag: 'drawing.matched' }, say: 'observatory.threeLines' },
    ],
  },
  {
    id: 'wind', title: t('Rüzgârın Çizgisi', 'The Wind Line'), region: 'windteeth', after: ['drawing'],
    steps: [
      { goal: t('Batıdaki Rüzgâr Dişleri\'ne uç', 'Fly west to the Windteeth'), when: { on: 'region', region: 'windteeth' } },
      { goal: t('Kırmızı şallı rehber Kurra ile konuş {{key:interact}}', 'Talk to Kurra, the guide in the red shawl {{key:interact}}'), when: { on: 'talk', npc: 'kurra' }, say: 'windteeth.guide' },
      { goal: t('Hava akımlarıyla yüksel, üç tepeden üç çan dilini topla {{key:interact}}', 'Ride the air currents and gather three clappers from three peaks {{key:interact}}'), when: { on: 'collect', item: 'bell-clapper', count: 3 }, say: 'windteeth.clappers' },
      { goal: t('Çan dillerini çan ustası Bodo\'ya götür {{key:interact}}', 'Bring the clappers to Bodo the bellwright {{key:interact}}'), when: { on: 'talk', npc: 'bodo' }, say: 'windteeth.bells' },
      { goal: t('Üç çanı yerdeki çizgi sayısıyla çal: bir, iki, üç {{key:interact}}', 'Ring the three bells by the chalk strokes at their feet: one, two, three {{key:interact}}'), when: { on: 'flag', flag: 'windteeth.chimed' } },
      { goal: t('Çanların ortasındaki akıma bin, tepedeki halkadan geç {{key:jump}}', 'Ride the current between the bells up through the ring {{key:jump}}'), when: { on: 'flag', flag: 'windteeth.risen' } },
      { goal: t('Çanı çal {{key:interact}}. Turna yavaşlayınca altın halkaya vur {{key:attack}}', 'Ring a bell {{key:interact}}. When the crane slows, strike the gold ring {{key:attack}}'), when: { on: 'defeat', target: 'cliff-crane' }, say: 'windteeth.crane', sets: ['line.wind'] },
    ],
  },
  {
    id: 'root', title: t('Kökün Çizgisi', 'The Root Line'), region: 'rootlibrary', after: ['drawing'],
    steps: [
      { goal: t('Kuzeybatıdaki Kök Kütüphane\'ye uç', 'Fly northwest to the Root Library'), when: { on: 'region', region: 'rootlibrary' } },
      { goal: t('Giriş salonunda baş arşivci Seyrel ile konuş {{key:interact}}', 'Talk to Head Archivist Seyrel in the entrance hall {{key:interact}}'), when: { on: 'talk', npc: 'seyrel' }, say: 'rootlibrary.archivist' },
      { goal: t('Köklerin kaçırdığı üç ışıklı katalog sayfasını topla {{key:interact}}', 'Collect the three glowing pages the roots ran off with {{key:interact}}'), when: { on: 'collect', item: 'root-page', count: 3 },
        last: t('Son sayfa salona kaçtı: kovala ya da rüzgârla, ayazla durdur {{key:frost wind}}', 'The last page fled to the hall. Chase it, or stop it with frost or wind {{key:frost wind}}'), say: 'rootlibrary.pages' },
      { goal: t('Sayfaları tutkal odasında ciltçi Orvan\'a götür {{key:interact}}', 'Take the pages to Orvan the bookbinder in the glue room {{key:interact}}'), when: { on: 'talk', npc: 'orvan' }, say: 'rootlibrary.map' },
      { goal: t('Kök Ana\'nın önce iki yanındaki, sonra göğsündeki halkaya vur. Ateş kullanma!', 'Strike the rings on the Root Mother\'s sides, then her chest. No fire!'), when: { on: 'defeat', target: 'root-mother' }, say: 'rootlibrary.mother', more: 'rootlibrary.fire.{fire}', sets: ['line.root'] },
    ],
  },
  {
    id: 'frost', title: t('Ayazın Çizgisi', 'The Frost Line'), region: 'froststrait', after: ['drawing'],
    steps: [
      { goal: t('Kuzeydoğudaki Ayaz Boğazı\'na uç', 'Fly northeast to the Frost Strait'), when: { on: 'region', region: 'froststrait' } },
      { goal: t('Buza saplı gemiye uç, Kaptan Sanna ile konuş {{key:interact}}', 'Fly up to the icebound ship and talk to Captain Sanna {{key:interact}}'), when: { on: 'talk', npc: 'sanna' }, say: 'froststrait.captain' },
      { goal: t('Halatları tutan üç buzu ateşle ya da ağır vuruşla kır, balıkları kov {{key:fire attack}}', 'Break the ice on three ropes with fire or heavy blows, chase the fish {{key:fire attack}}'), when: { on: 'defeat', target: 'ice-fish', count: 3 }, say: 'froststrait.fish' },
      { goal: t('Dalgıç Lirre\'yi bul, geyiği sor {{key:interact}}', 'Find Lirre the diver and ask about the stag {{key:interact}}'), when: { on: 'talk', npc: 'lirre' }, say: 'froststrait.diver' },
      { goal: t('Ayaz Geyiği\'nin boynuzundaki dört altın halkaya vur, kırılan buzdan kaç', 'Strike the four gold rings on the Frost Stag\'s antlers. Mind the breaking ice'), when: { on: 'defeat', target: 'frost-stag' }, say: 'froststrait.stag', sets: ['line.frost'] },
    ],
  },
  {
    id: 'tide', title: t('Çekilen Deniz', 'The Sea That Left'), region: 'mirrorcove', after: ['wind', 'root', 'frost'], intro: 'observatory.needChalk',
    steps: [
      { goal: t('Güneydoğudaki Ayna Koyu\'na uç', 'Fly southeast to Mirror Cove'), when: { on: 'region', region: 'mirrorcove' } },
      { goal: t('İskeledeki tüccar Tirel ile konuş {{key:interact}}', 'Talk to Tirel the trader on the pier {{key:interact}}'), when: { on: 'talk', npc: 'tirel' }, say: 'cove.tirel' },
      { goal: t('Kuru deniz yatağında Bako\'yu bul {{key:interact}}', 'Find Bako on the dry sea bed {{key:interact}}'), when: { on: 'talk', npc: 'bako' }, say: 'cove.bako' },
      { goal: t('Suskunları dağıt. Aynı büyüyü iki kez tanırlar {{key:fire frost wind storm}}', 'Scatter the Hushes. They know a spell the second time {{key:fire frost wind storm}}'), when: { on: 'defeat', target: 'hush', count: 5 }, say: 'cove.quiet' },
      { goal: t('Vessa\'ya şişeleri sor {{key:interact}}', 'Ask Vessa about the bottles {{key:interact}}'), when: { on: 'talk', npc: 'vessa' }, say: 'cove.bottles' },
      { goal: t('Camsırt\'ın sırtından dört parlak şişeyi al {{key:interact}}', 'Take the four glowing bottles from Glassback\'s back {{key:interact}}'), when: { on: 'collect', item: 'oda-letter', count: 4 }, say: 'cove.letters.{letters}' },
      { goal: t('Fener bekçisi Ferro ile konuş {{key:interact}}', 'Talk to Ferro, the lighthouse keeper {{key:interact}}'), when: { on: 'talk', npc: 'ferro' }, say: 'cove.lamp' },
      { goal: t('Lambayı denize çevir, ışıkla denizi geri çağır', 'Turn the lamp to the sea and call the water back with its light'), when: { on: 'flag', flag: 'tide.returned' }, say: 'mirrorcove.chalk' },
    ],
  },
  {
    id: 'heart', title: t('Fırtınanın Kalbi', 'Heart of the Storm'), region: 'ashcrown', after: ['tide'],
    steps: [
      { goal: t('Kuzeydeki Kül Tacı\'na uç', 'Fly north to the Ash Crown'), when: { on: 'region', region: 'ashcrown' } },
      { goal: t('Krater eteğindeki ocakta demirci Ateka ile konuş {{key:interact}}', 'Talk to Ateka the smith at the forge below the crater {{key:interact}}'), when: { on: 'talk', npc: 'ateka' }, say: 'ashcrown.smith' },
      { goal: t('Kratere uç, ejderhayı saran bulutlardaki halkaları rüzgârla dağıt {{key:wind}}', 'Fly to the crater and scatter the ringed clouds with wind {{key:wind}}'), when: { on: 'defeat', target: 'last-guardian-storm' }, say: 'ashcrown.odaVoice' },
      { goal: t('Ejderhanın boynuzlarındaki altın halkalı mühürleri kır {{key:attack}}', 'Shatter the gold-ringed seals on the dragon\'s horns {{key:attack}}'), when: { on: 'defeat', target: 'last-guardian-crown' }, say: 'ashcrown.dragonRests' },
      { goal: t('Ejderhanın yanındaki Oda Usta ile konuş {{key:interact}}', 'Talk to Master Oda at the dragon\'s side {{key:interact}}'), when: { on: 'talk', npc: 'oda' }, say: 'ashcrown.reunion', more: 'reunion.{letters}', asks: 'answer' },
      { goal: t('Oda\'nın yanında dur, eksik çizgiyi göğe kendi elinle çiz', 'Stand by Oda and draw the missing line across the sky yourself'), when: { on: 'flag', flag: 'seal.drawn' }, say: 'ashcrown.finished', sets: ['sky.complete'] },
    ],
  },
];
