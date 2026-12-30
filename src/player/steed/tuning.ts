/** At sürüşünün ayarı. Uzunluk m, süre sn, açı radyan. */

export type SteedStage = 1 | 2 | 3 | 4 | 5;

/** Basamağa göre değişenler; sıra 1..5. */
export const TIERS = {
  /** Shift'siz ve Shift'li hız, m/s. Uçuş 23 m/s'dir: üçüncü basamaktan sonra yerde at, asayı geçer. */ canter: [9, 10, 11, 12, 13], gallop: [18, 21, 25, 29, 33],
  /** Sıçrayış hızı, m/s. */ leap: [7, 8.8, 9.2, 9.6, 10],
} as const;
export const POWERS = { sureFoot: 3, bloom: 3, swoop: 3, waterRun: 4, glide: 5, bolt: 5 } as const;

export const GALLOP = {
  /** Hızlanma güçlü başlar, hız yaklaştıkça erir, m/s². */ gain: 11, gainAtTop: 4.4,
  coast: 4.6, brake: 15,
  /** Geniş dönüş: yavaşken ve dörtnalda en çok rad/s; dönüş hızının yerine oturması, 1/sn. */ turnSlow: 2.7, turnFast: 1.05, turnGain: 3.2, turnLag: 5, turnWide: 21,
  /** Dönüşte yitirilen hız payı. */ turnCost: 0.12,
  /** Yanal kayma: ağır gövde yeni yöne bu hızla tutunur, 1/sn. */ grip: 7, gripFast: 4.6, gripWide: 22,
  /** Yokuş: 1. ve 2. basamakta hızın yitirdiği pay; `steep`te hız erimeye başlar, `stop`ta (45°) biter, m/m; çizili yolda daha diğini çıkar. */ uphill: 0.62, steep: 0.78, stop: 1, roadSteep: 0.9, roadStop: 1.35,
  /** Daha dik yamaçta ayağı kayar: başladığı ve bittiği zemin (normalin y'si), aşağı ivmesi, en hızlısı ve düzlükte sönüşü. */ slip: { enter: 0.7, leave: 0.77, pull: 15, most: 11, fade: 4 }, /** Yokuş yukarı kayan atın freni, m/s². */ scrabble: 38,
  /** Yolda ayağı daha sağlam basar: hız çarpanı ve ona yaklaşma, 1/sn. */ road: 1.08, roadRate: 1.6,
  /** Gövdenin yarı boyu; eğim ön ve arka ayaktan ölçülür. */ half: 0.95, tiltRate: 9, tiltMost: 0.5, tiltAir: 3,
  /** Zemini izleyiş: basamak ve taş gövdeyi zıplatmaz. */ follow: 16, snapDown: 0.75,
  gravity: 19, fallGravity: 23, terminal: 38,
  /** Su: göğse dek girer, yüzerken yavaşlar. */ swimDepth: 1.05, swimPace: 0.34, wadeFrom: 0.3,
} as const;

export const GLIDE_LEAP = { seconds: 2.4, sink: 1.5, catch: 5, pace: 1.06 } as const;

/** Işık atılması: Shift'e iki dokunuş arası en çok `tap`; dörtnalın üstüne çıkılan hız, süresi ve beklemesi. */
export const BOLT = { tap: 0.34, speed: 42, seconds: 0.55, wait: 5, sparks: 30, punch: 9, kick: 0.6 } as const;

/** Engel: bıyık ışınları ileri bakar; alçağı atlar, yükseğin yanından geçer. */
export const FEELER = {
  /** İleri bakış, sn ve en az m. */ ahead: 0.86, least: 2.4, high: 1.75,
  /** Gövdenin önü; ağacın yaprağına dalmadan geçtiği pay; bundan yakını yanındaki duvardır, m. */ radius: 0.34, berth: 1.2, beside: 0.4,
  /** Kaçış yanını seçen geniş ve dar bakış; uzaktayken bile kaçışın en az payı. */ spread: 0.42, glance: 0.11, swerve: 2, firm: 0.5, slow: 0.62,
  /** Atlanan engelin alt ve üst sınırı. */ low: 0.34, tall: 1.45, leapAt: 0.34, from: 4.2,
  /** Çok dik iniş: önünde bundan derin boşluk varsa kendiliğinden atlamaz. */ drop: 4,
} as const;

/** Engele dayanan at: istenen yön açılana dek engelin yanından gider, olduğu yerde `quick` kat çabuk döner. Göğüs ve burun ayrı itilir ki baş duvara girmesin; başı engele bu kadar (`felt`, kosinüs) dönükse dayanmıştır. `turn` en az açıklığı arayan adım, `recall` bırakılan yanın akılda kaldığı süre. */
export const SKIRT = { nose: 0.8, felt: 0.35, reach: 3, radius: 0.6, thin: 0.1, turn: 0.175, quick: 1.5, most: 2.8, low: 0.45, rate: 9, recall: 2, /** İzinin gerisinde (`trail`, 1/sn) bu kadar yol bırakmayan sıkışmıştır, m ve sn; sapış saniyede bu kadar rad açılır. */ jam: { trail: 3, still: 0.4, after: 0.5, widen: 3 } } as const;

export const CALL = {
  /** Atın belirdiği uzaklık ve yana payı. */ away: 13, aside: 0.95, stop: 2.2, side: 1.25, approach: 8.5, drawn: 1.15,
  /** Yer ararken denenen açı sayısı ve en dik zemin. */ tries: 10, level: 0.72, roof: 9,
  /** Yanına varırken yavaşlaması, m/s²; bu hızın altında durmuş sayılır, m/s. */ ease: 5.6, halt: 2.5,
  /** Binilebildiği uzaklık; beklerken ve kahramana dönerken büyüsünün bozulduğu uzaklık, m. */ reach: 3.4, farewell: 25, stray: 75, dissolve: 1.5, patience: 6, /** Bundan hızlı kahramana dörtnala yetişir, m/s; bu kadar sonrasına koşar, sn. */ chase: 3, lead: 0.7, /** Gelirken bu kadar yakındayken basılan tuş bu kadar süre akılda kalır, m ve sn. */ close: 9, eager: 1.2, /** Açılış kamerası ya da konuşma sürerken basılan tuş bu kadar beklenir, sn. */ keep: 6,
} as const;

/** Islık: el ağza varınca başlar; duruşun süresi, sönüğünki ve atın belirmesine kalan süre, sn. */
export const WHISTLE = { lift: 0.16, pose: 1, short: 0.55, answer: 0.72, answerAir: 0.12, rate: 13 } as const;

/** Havadan çağırma: yerden en çok bu kadar yüksekteyken at altına koşar; düşen kahraman bu kadar yaklaşınca eyere iner. */
export const SWOOP = { high: 30, near: 4.5, lead: 0.7, lost: 5, away: 8, pace: 12, turn: 7, gain: 6, close: 2.4, top: 40 } as const;

/** Binicisiz atın kıyıda duruşu: bu hızın altında suya girebilir, m/s; duruş yoluna eklenen pay, m; yolda baktığı yer sayısı. */
export const SHORE = { pace: 3.5, spare: 2.5, looks: 4 } as const;

/** Biniş ve iniş; yolların kendisi `vault.ts`te. */
export const BOARD = {
  /** Bu hızdaki ata ya da bu hızla koşan kahraman sıçrayarak biner, m/s; at bundan hızlıysa iniş yana atlayıştır. */ hopHorse: 1.6, hopHero: 3.2, leapFrom: 7,
  /** Bineceği yer: atın yanı, eyerin gerisi; sağ yanda sayılacağı pay, m. */ aside: 0.6, back: 0.04, right: 0.2,
  /** Ata yürüyüşü ve koşusu, m/s; sıçrayışın başladığı uzaklık; en çok bekleme, sn; ayağın attan en çok alçakta olduğu yer, m. */ walk: 4.4, run: 6.5, hopFrom: 0.7, patience: 1.1, deep: 0.6,
  /** Yarıda kesilebildiği yer: binişte bundan önce, inişte sonra. */ cutUp: 0.5, cutDown: 0.42,
  /** Atlayanın atın hızından kalan payı ve yana hızı; bundan yüksekte bırakılan düşer, m. */ leapKeep: 0.62, leapOut: 2.6, airborne: 0.3,
  /** Kamera ve duruş yayaya bu sürelerde döner, sn. */ release: 0.42, loosen: 0.18,
} as const;

/** Vuruş: hafifi sendeletir; ağırın ilkini at üstlenir, `guard` dolmadan gelen ikincisi büyüyü bozar. */
export const STAGGER = { keep: 0.5, seconds: 0.7, pitch: 0.16, heavy: 22, stagger: 0.75, guard: 18, lighter: 0.35 } as const;

/** Eyerde toparlanma, saniyede: can savaşta da yavaşça dolar. */
export const REST = { mana: 14, health: 2.2, breath: 2.4 } as const;

/** Çiğneme: bu hızdan sonra öndeki küçük yaratık savrulur. Güç bir birimin en çok `every` saniyede bir yediği hasardır, basamakla artar. */
export const TRAMPLE = { from: 11, ahead: 1.5, reach: 1.7, tall: 2.6, every: 1.1, damage: [16, 21, 27, 34, 42], stagger: 1, push: 7, seconds: 0.45, keep: 0.94, shake: 0.12 } as const;
/** Hücum: hızla büyüyen vuruş gücü; `from` hızında 1, en üst dörtnalda `most`. */
export const CHARGE = { from: 8, to: 33, most: 1.6 } as const;

export const HOOF = {
  /** Bu kadar nal vuruşunda bir çiçek öbeği; su halkasının en büyük boyu, m. */ flower: 0.22, ring: 1.3,
} as const;

/**
 * Kameranın nal salınışı. Eyerin kalkışından `bounce` payı izlenir; her basış `knock` m/s aşağı, `lean` rad/s yana iter ve yay geri alır.
 * Sonuç dörtnalda birkaç santimdir; ayarlardaki sarsıntı kapalıysa sıfırdır.
 */
export const SWAY = { bounce: 0.42, bounceMost: 0.12, from: 2, to: 20, follow: 18, hertz: 3.2, damping: 0.55, knock: 0.24, least: 0.3, rollHertz: 1.6, lean: 0.05, most: 1.8, leap: 0.7, land: 0.12 } as const;

/** Dörtnalda kameranın gövdelerden kaçışı: `foresee` sn öteye bakar, en çok `most` m kayar, gövdeye `berth` m pay bırakır; `behind` atın arkasında sayıldığı kosinüs. */
export const VEER = { from: 7, behind: 0.8, foresee: 0.5, berth: 0.55, most: 1.6, shares: [0, 0.5, 1, 1.5], out: 9, home: 2.2, shoulder: 8 } as const;
/** Kameranın sürüşteki yeri: göz binicinin göğsündedir, hızla geri açılır. `streak`: yol çizgileri bu iki hızın arasında belirir. */
export const VIEW = { lift: 0.72, distance: 1.5, perSpeed: 0.05, pace: 1.08, streak: { from: 17, to: 36, most: 0.85 } } as const;
