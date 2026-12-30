/** Oyun akışının bütün ayarı. Metre, saniye. */

/** Savaş dışında dolma hızları, saniyede. Savaştaki mana `combat/balance` içindedir. */
export const MANA = { calm: 20 };
export const HEAL = { calm: 14 };
/** Son vuruştan bu kadar sonra savaş biter. */
export const CALM_AFTER = 4;
export const GRAND = { /** Bir can puanı vuruşun dolumu. */ perDamage: 1 / 420, perCast: 0.05, hold: 0.55 };
/** Büyü sırasında beden. `staff`: asayla yürüyüş payı, dökerken ve dolarken. `vista`: inişten sonra kameranın geniş kaldığı süre, ağır büyülerde. */
export const CAST = { heavyFrom: 0.7, pace: 0.45, staff: 0.92, vista: 3.2, vistaFrom: 2 };
/** Nişanda ve kılıç sallarken yürüyüş payı. */
export const AIM = { pace: 0.42, sword: 0.35 };
/** Hedefe kilit: `reach` tutma ve `lose` bırakma uzaklığı (m), `wide` bakıştan açıklık (tanjant), `flick` hedef değiştiren savuruş (radyan), `pass` uçarken dönmenin durduğu yakınlık. */
export const LOCK = { reach: 48, lose: 62, wide: 0.9, rate: 9, chest: 0.55, close: 4, pass: 7, flick: 0.3, calm: 7, wait: 0.3, pace: 0.85 };
/** Kılıçla hedefe atılma: hız, düşman yokken atılan küçük adım, düşmanın arandığı pay, durulan aralık, atılmaya değen en küçük aralık. */
export const LUNGE = { speed: 5.5, step: 2.2, reach: 1.5, stop: 1.5, least: 0.2 };
/** Yüklerken yürüyüş payı; yüklü kılıcın hamle hızı (düşman yokken `step`); yay dalışından sonra geri sekme, m/s. */
export const CHARGE = { pace: 0.4, speed: 9, step: 5, hopBack: 5, hopUp: 5.5 };
/** Uçarken büyünün bağı: `heavy` yüklü kılıç ve asa vuruşunun payı, `story` hikâyede sürenin katı. */
export const BOUND = { heavy: 0.5, story: 0.75 };
/** Basılı tutarken dünyanın hızı (büyüde, sol tıkta). `from`: basıştan sonra; yayda olağan atışın gerilmesinden sonra. `sink`/`rise`: iniş ve dönüş, `most`: en uzun yavaşlama, `rest`: yenisinden önceki ara; hepsi gerçek saniye. */
export const FOCUS = { spell: 0.32, strike: 0.6, from: 0.2, bowFrom: 0.7, sink: 0.24, rise: 0.12, most: 1.2, rest: 1.6 };

export const DOWN = { seconds: 1.9, immune: 2.5, /** Güvenli nokta düşmandan en az bu kadar uzak. */ clear: 52 };
export const TOUCH = { reach: 3.4, rideReach: 6, near: 1.3, /** Bakış yönünden sapma. */ cone: 1.15, /** Havada asılı eşya değince alınır. */ grab: 3 };
export const PEOPLE = { /** Oyuncuyla arası ve boyu, m. */ room: 0.95, tall: 1.8, shown: 110, walk: 1.35, turn: 5, /** Oyuncu bu kadar uzaktayken yerine ışınlanır. */ unseen: 75, stroll: 60 };
/** Aynı durağı paylaşanlar: en az ara, denenen halkalar ve yön sayısı, boş kalacak çevre, en çok basamak; m. */
export const CROWD = { apart: 1.5, rings: [1.8, 2.5, 3.2], turns: 8, room: 0.6, step: 0.35 };
/** Kişinin engelden dolanışı: bu aralıkla, bu kadar ileriyi, bu adımla döne döne yoklar. `floor`dan çok yükselen yol yürünmez, kişi oyuncu bakmazken yerine geçer. `patience` saniyede yol bulamayan düz gider. */
export const DETOUR = { every: 0.2, look: 1.2, turn: Math.PI / 9, body: 0.35, eye: 0.6, near: 0.9, floor: 1, unseen: 25, climb: 0.8, patience: 60 };
/** Konuşmada omuz üstü kadraj: kahraman solda, konuşan sağda. */
export const CHAT = { side: 0.5, pitch: -0.05, rate: 2.2, reach: 9, /** Ayaküstü söz bu uzaklıkta biter. */ leave: 7, /** Ayaküstü sözün başında kamera bu süre içinde kişiyi kahramanın yanına alır; fareye dokunan kesilir. */ glance: 1.2 };
export const ARENA = { radius: 42, /** Bu oranda uzaklaşınca bırakır. */ leave: 1.7, patience: 3 };
export const WILD = { cell: 170, near: 105, far: 190, most: 7, rest: 260, clear: 78 };
export const SCENE = { tearNear: 12, tear: 5.4, matchAngle: 0.075, matchHold: 1.1, /** Çizim açılınca kameranın göğe döndüğü süre (sn) ve çemberin yanında bıraktığı açı (radyan); gerisini oyuncu getirir. */ lookUp: 1.2, aside: 0.34, drawNear: 34, /** Lambanın başı: yatay ve dikey yakınlık, m. */ lampNear: 6, lampLevel: 3 };
