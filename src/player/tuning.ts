/** Hareketin bütün ayarı. Birim metre, saniye, radyan. */
const deg = Math.PI / 180;

export const BODY = { radius: 0.34, height: 1.62, maxHp: 100 };

export const GROUND = {
  run: 6.8, accel: 46, brake: 38, turnBoost: 1.7, airAccel: 17,
  /** Koşudan hızlıysa (iniş, atılma sonu) fazlalık bu kadar yavaş erir. */ overspeedBrake: 11, /** Fazlalığın oranla eriyen payı, 1/sn: hızlı iniş bir saniyeden kısa sürer. */ overspeedDrag: 1.9,
  turnRate: 15, uphill: 0.32, snapDown: 0.55, /** Basamağa uyma hızı, 1/sn. */ stairs: 16, waterDepth: 0.95, waterDrag: 0.55, iceHold: 0.35,
};
export const JUMP = {
  speed: 9.6, rise: 24, cut: 44, fall: 34, terminal: 42,
  /** Kenardan çıktıktan sonra hâlâ zıplanabilen süre. */ coyote: 0.12,
  /** Yere değmeden önce basılan tuşun saklandığı süre. */ buffer: 0.14,
  /** Zıpladıktan bu kadar sonraki ikinci basış, yere yakın da olsa asaya bindirir. */ doubleTap: 0.45,
};
export const DASH = { speed: 19, seconds: 0.2, exit: 8.5, cooldown: 0.55 };
export const SLIDE = { enter: Math.cos(47 * deg), leave: Math.cos(38 * deg), gravity: 21, drag: 0.55, steer: 9, max: 19, minSeconds: 0.18 };
/** Vurulunca kısa dokunulmazlık, itilme ve sarsıntı; `chill`: ayaz vuruşunun ağırlığı, `chillPace` hız payı. */
export const HURT = { immune: 0.6, push: 5, shake: 0.22, chill: 1.6, chillPace: 0.45 };
/** Bulut denizine düşeni geri taşıyan rüzgâr; `sink`: yüzeyin altında bu kadar batınca başlar. */
export const CARRY = { seconds: 2.6, arc: 16, sink: 1.2, /** Dönülecek yer bu aralıkla, yalnız bu diklikten düz zeminde yenilenir. */ every: 0.4, level: 0.86 };
export const LAND = { hard: 13, rollSpeed: 9, rollSeconds: 0.62, softSeconds: 0.2, event: 3 };

export const FLY = {
  cruise: 14, boost: 23, max: 38, min: 5.5, /** İleri tuşu yan tuşla paylaşılınca da tam gaz sayılır. */ throttle: Math.SQRT2,
  /** Dalışın ve tırmanışın hedef hıza etkisi, sin(eğim) ile çarpılır. */ diveGain: 28, climbLoss: 11,
  /** Yükseklikle hızın doğrudan takası, m/s²: dalış anında hızlandırır, çekiş fazla hızı yüksekliğe harcar. */ trade: 7,
  gain: 0.85, boostGain: 1.9, /** Kazanılan hız uzun süre taşınır. */ bleed: 0.3, coast: 0.75, /** Hızlıyken sert, durmaya yakın yumuşak fren. */ brake: 3, brakeSoft: 1.9,
  pitchDown: -62 * deg, pitchUp: 46 * deg, pitchHertz: 1.3, /** 1'in altı: toparlanırken burun hedefi az aşar. */ pitchDamping: 0.76, lookGain: 1.35, lookNeutral: -8 * deg, lookDead: 5 * deg,
  keyClimb: 34 * deg, keyDive: 46 * deg, hoverRise: 6.5,
  yawGain: 3.6, yawSlow: 2.6, yawFast: 1.35, yawLag: 10, steer: 1.9,
  bank: 0.66, bankMax: 64 * deg, bankHertz: 1.5, bankDamping: 0.58, /** Yan tuş, dönüş başlamadan gövdeyi bu kadar yatırır. */ bankLead: 20 * deg,
  /** Hızın burnu izleyişi, 1/sn; hızlandıkça kuyruk savrulur. */ grip: 6.2, slipGrip: 3.4,
  /** Hava yastığı: `hover` yüksekliğinde süzülür; alçal tuşuyla `touch`a kadar iner ve konar. */ hover: 1.15, touch: 0.5, cushion: 4.2, reach: 0.55, cushionGain: 4,
  ceiling: 460, edge: 955, edgeBand: 26, /** Kenar rüzgârı yayaya buradan sonra işler; en dış yol bunun içinde kalır. */ windy: 915,
  /** Fren gövdeyi kabartır: kalan hızın bir payı yukarı döner, m/s. */ flare: 3.2, flareFrom: 9,
  mountPop: 8.2, mountSpeed: 9.5, mountSeconds: 0.42, landHold: 0.16, settleSpeed: 3.2, dismountDrop: 3,
  /** Frenleyen ya da alçalan, akımın bu kadarını duyar; içinden inip konabilir. */ draftHeld: 0.12,
  rollSeconds: 0.62, skimEvery: 1.1, skimSpeed: 8, /** Hızlıyken ot ve su bu yükseklikten de duyar. */ brushHeight: 8, brushSpeed: 17,
  /** Gövdeye çarpınca yitirilen hızın yana dönen payı. */ glance: 0.75, glanceFrom: 0.6, glanceMost: 6,
  /** Hız patlaması: ilk karede sıçrar, `burst` boyunca iter, sonra bekler. */ burst: 0.38, burstKick: 4, burstPush: 30, burstWait: 1.5,
  /** Fıçı: iki dokunuş arası en çok bu kadar; yana sıçrama hızı. */ doubleTap: 0.26, slip: 17, slipHold: 2.6,
};
/** Uçarken büyünün bedeni bağlaması. `in`/`out`: bağın giriş ve çıkış hızı, `brake`: fazla hızın erimesi, 1/sn, `grip`: hızın buna uyması. Bağlıyken dönüşün `turn`, eğimin `level`, kaçışın `dodge`, alçalmanın `float` payı eksilir. Çözülünce hız `regainSeconds` boyunca `regain` ile geri gelir. */
export const BIND = { in: 26, out: 8, brake: 13, grip: 10, turn: 0.7, level: 0.8, dodge: 0.5, float: 0.75, regain: 3.4, regainSeconds: 0.7, /** Bunun üstünde bedenin kendi hünerleri kapalıdır. */ firm: 0.5, least: 0.02 };
/** Uçuşun soluğu. Süreler dolu soluğun kaç saniyede bittiği ya da boş soluğun kaç saniyede dolduğudur; lokmalar 0..1 paydır. */
export const BREATH = {
  level: 50, boost: 18, climb: 16, glide: 220, hover: 18,
  rest: 2.5, recover: 34, dive: 11, lift: 7, skim: 40,
  /** Hızlıyken tırmanışın bu payı kazanılmış hızla ödenir; yatık tırmanış dik olandan bu üsle ucuzdur. */ momentum: 0.75, steep: 1.5,
  /** Akımın dikey hızı, m/s; sıyırışın yüksekliği (m) ve hızı (m/s). */ liftFrom: 1, liftFull: 5, skimClear: 3, skimSpeed: 15,
  burst: 0.05, roll: 0.04, gate: 0.14, pull: 0.06, hit: 0.03, /** İsabet soluğu en çok bu aralıkla gelir, sn. */ hitEvery: 0.7, dodge: 0.1,
  takeOff: 0.15, low: 0.25, recovered: 0.25,
};
/** Uçuşun basamakları: soluk derinliği ve hız payı sırayla; `twice` ikinci hamleyi, `dive` dalışın soluğu geri vermesini açar. */
export const WING = { depth: [1, 1.25, 1.5, 1.8], pace: [1, 1.06, 1.12, 1.18], twice: 3, dive: 4, diveGain: 2.2, pull: 3 };
/** Yer çekimi ve süzülüş, m/s. */
export const GLIDE = {
  /** Boşta alçalma: hızlıyken ve hız bitince; düz uçuşta ve tükenince. */ sail: 2.4, fall: 4.6, level: 0.45, winded: 4.9, windedSlow: 5.4,
  /** Bu hızın altında kanat tutmaz. */ stall: 3,
  /** Boşta burun bu kadar iner; hız bu oranla erir, 1/sn. */ nose: -7 * deg, coast: 0.3, windedNose: -5 * deg, windedSpeed: 11,
  /** Boşta yastıkta bekleme, sn; sonra bu hızla iner, bu yükseklikte asadan atlar. */ hoverHold: 1.3, settle: 1.5, landClear: 0.72,
  /** Dalışın sinüsü, yükün dolma ve sönme süresi. */ diveFrom: 0.26, diveFull: 0.7, chargeSeconds: 0.7, chargeFade: 1.4, chargeLeast: 0.3,
  /** Çekiş: burun bu sinüsün üstüne çıkınca hız sıçrar, tavan kısa süre açılır. */ pullAt: -0.2, kick: 9, top: 46, pullSeconds: 1.3,
};
/** Fıçıyla kaçış: dönüşün bu kadarı dokunulmaz, sn; vuruş dönüşün başına rastlarsa tam zamanındadır. */
export const DODGE = { safe: 0.48, sharp: 0.32 };

/** Dalış saldırısı: kısa bir gerilme, sonra ok gibi iniş. `drift` düşerken ileri kayma, m/s; yere `least`ten yakınken başlamaz, m. */
/** Dalış saldırısı; `reach`: hedefe kayarken en yüksek yatay hız, m/s. */
export const PLUNGE = { rise: 0.24, lift: 9, speed: 50, drift: 5, reach: 34, least: 2.4 };

/** Kamera göğse `far`dan yakınken kahraman erimeye başlar, `near`de en çok `most` kadar erir. Dikey ekranda uzaklık `narrow` payıyla ölçülür. */
export const GHOST = { near: 1, far: 2.1, most: 0.72, chest: 1.25, narrow: 0.78, rate: 9, gone: 0.04 };
/** Uçuşun hız payı: bu iki hızın (m/s) arasında 0'dan 1'e açılır; mercek, rüzgâr çizgisi, pelerin ve gövde onu birlikte izler. */
export const RUSH = { from: 7, to: 34 };
export const CAMERA = {
  fov: 50, fovFast: 68, fovRate: 2.6,
  /** Tekerlekle kolun kısalıp uzadığı pay. */ dolly: { least: 0.6, most: 2.1, step: 0.13, rate: 9 },
  walk: { distance: 4.5, height: 1.42, shoulder: 0.5 },
  ride: { distance: 4.9, height: 1.5, shoulder: 0, perSpeed: 0.025 },
  pitchMin: -72 * deg, pitchMax: 58 * deg, restPitch: -8 * deg,
  followHertz: 3.4, rideFollowHertz: 2.6, riseHertz: 1.7, backLag: 0.5, /** Kol boyunun payı. */ sideLag: 0.18, /** Kahramanın ortadan en çok uzaklığı, yarı kadrajın payı. */ sideKeep: 0.48, lead: 0.1, blend: 3.2,
  /** Yokuşta bakış yamacı izler; ufuk kadrajdan çıkmaz. */ slope: { ahead: 13, share: 0.75, most: 0.32, rate: 2.2 },
  /** Dar ekranda yana kaymalar kısalır: bu en-boy oranının altında, en az bu paya. */ narrow: { aspect: 1.5, least: 0.35 },
  skin: 0.32, clearance: 0.85, retract: 26, /** Kol saniyede en çok bu kadar kısalır, m: kadraj sıçramaz. */ haste: 22, extend: 2.4,
  /** Yürürken ve dövüşte yapı kahramanı `wait` saniye örterse kol önüne geçer, yayada `least` metreden kısaya inmeden; daha çabuk geçen direk kesitle açılır. */ cover: { wait: 0.16, least: 2.1 },
  /** Sırt duvara dayanınca kol kısalır; kamera omzun üstünden bakar ki kahraman önünü kapatmasın. */ tight: { from: 3.2, to: 1.6, shoulder: 0.9, rise: 0.24, rate: 5, /** Kol bundan da kısaysa omuz geri gelir, kamera başın üstüne çıkar: kahraman kadrajdan taşmaz. */ pinned: { from: 1.7, to: 0.8, shoulder: 0.55, rise: 0.3 } },
  /** Bakış girdisi yokken arkaya dönme. */ recenterAfter: 1.3, recenterRate: 1.15,
  pitchFollow: 0.62, rollFollow: 0.17, rollRate: 3.4, /** Sabit hızda takibin karşıladığı pay. */ keepUp: 0.78,
  /** Uçuşta kadrajın bedeni: hızlanınca kol `reach` kadar açılır, frende o kadar kısalır; yatış `rollMost`u aşmaz; patlamada takip bir an geride kalır; dalış saldırısı tepeden görünür ve yere değince `freeze` saniye donar. */
  flight: { paceRate: 1.6, paceFull: 9, reach: 1.4, diveFollow: 0.74, rollMost: 12 * deg, twist: 7 * deg, burstKeep: 0.3, burstFov: 7, burstRate: 7, kickIn: 16, kickOut: 3.2, plungePitch: -57 * deg, plungeReach: 2.6, plungeRate: 7, freeze: 0.09 },
  /** Sağ tuşla nişan: omza yaklaşır. */ aim: { distance: 2.5, shoulder: 0.72, fov: -9, rate: 9, rideShare: 0.45 },
  /** Göğe bakılan sahneler: kahraman kenara kayar, mercek uzar. Dikey ekranda yatay görüş `across` dereceden daralmaz ki mühür sığsın. */ stage: { shoulder: 1.6, height: 2.5, distance: 3.6, fov: -14, across: 42, rate: 1.6, clearance: 2.1 },
  /** Konuşma: `turn` kahramanın omzuna doğru kayma, `open` kahramanın kameraya açılması, `tall` dikey ekranda görüş açısı. */
  chat: {
    /** Bakış sınırları, tuş hızı (rad/sn), bekleme (sn), yaklaşma ve dönüş hızları. */
    look: { yaw: 22 * deg, pitch: 10 * deg, keys: 0.85, wait: 1.1, follow: 11, back: 2.2, calm: 0.36, frame: 0.9, still: 0.0001 },
    rate: 3.2, gone: 0.002, fov: 34, tall: 52, least: 3.1, margin: 0.85, eye: 1.3, lift: 0.06, lower: 0.42, clearance: 0.7, turn: 0.32, open: 0.55, tallTurn: 0.62, tallMargin: 0.5, tallest: 1.75,
    /** Yan kapalıysa denenenler: omuza eklenen kayma, kolun payı, eklenen yükseliş; beğeniden düşülen. */ turns: [0, 0.3, -0.3, 0.55, -0.6, 0.85, -0.9], shares: [1, 0.8, 0.62, 0.46], lifts: [0, 0.25, 0.55], cost: { turn: 0.8, share: 1, lift: 1.1 },
    /** Yüzün yüksekliği, merceğin duvardan uzağı (m), en geniş açı, konuşanın yüzünün ağırlığı. */ head: 1.55, skin: 0.2, widest: 66, speaker: 3, /** İki kişinin sığmadığı kadrajın ağırlığı. */ cut: 0.6, /** Görüşün yeniden yoklanışı, sn. */ again: 0.4, /** Bir karede denenen açı, yapıların toplandığı çevre (m), yüzün yarı eni (m). */ tries: 3, around: 7, cheek: 0.16, /** Bakış çizgisinin yanındakinden uzaklığı, m. */ beside: 0.55,
  },
  fight: { range: 20, memory: 5, distance: 2, pull: 0.9, weight: 0.32, /** Bu boydaki hedef devdir. */ giant: 10 },
  /** Dev kadrajı: başı ve kahramanın ayağı birlikte sığana dek kol `near`den `far`a uzar, bakış yukarı döner; duvar kolu keserse mercek en çok `fov` açılır. `keep` yarı açının kullanılan payı, `zoom` nişanda kalan pay, `ride` asada kalan pay. Kolu `hold` metreden kısa yalnız arazi keser, geçici engel kesit olur; tavan gibi örtüp kalan yapıda kol `low` metreye dek iner. Göğsün yeri `chest` ve yarı eni `breadth`, bel üstü boyunun payı. */
  giant: { near: 9, far: 17, step: 1, keep: 0.84, fov: 16, arm: -0.09, zoom: 0.65, ride: 0.5, rate: 2.4, hold: 6, low: 4.6, chest: 0.2, breadth: 0.8 },
  /** Dev hedefte ve büyük büyüde kamera başakların üstüne çıkar; büyüde göğe doğru da açılır. */ vista: { rate: 1.9, arm: -0.1, clearance: 1.7, distance: 8.6, lift: 0.17, fov: 12, /** Kahramanın ayakları kadrajın alt kenarına bundan çok yaklaşmaz; yarı açının payı. Kol `close`dan kısaysa bu aranmaz, yoksa kamera yere bakar. */ keep: 0.88, close: 1.6, open: 3.4 },
};
