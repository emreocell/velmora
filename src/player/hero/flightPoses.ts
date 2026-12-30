/**
 * Uçuşun ve ağır vuruşların duruşları. Kol ve bacak yönle yazılır: x sağa, y başa, z sırta; kollar göğse, bacaklar kalçaya göredir.
 * `body` gövdenin uçuş yönüne göre eğimi, sola dönüşü ve yana yatışı (radyan); -π/2 yüzükoyun demektir.
 */
export type Triple = readonly [number, number, number];
export interface Pose {
  body: Triple; /** Kalçanın yükselişi, m. */ lift: number;
  spine: Triple; chest: Triple; neck: Triple; head: Triple;
  armR: Triple; foreR: Triple; armL: Triple; foreL: Triple; /** Sağ eldeki silahın ucunun yönü. */ staff: Triple;
  legR: Triple; shinR: Triple; legL: Triple; shinL: Triple; /** Ayak ucunun eğimi: eksi aşağı uzatır. */ feet: readonly [number, number];
}

const HOVER: Pose = {
  body: [-0.1, 0, 0], lift: 0, spine: [0.02, 0.06, 0], chest: [0.06, 0.08, 0], neck: [0.02, -0.06, 0], head: [0, -0.08, 0.04],
  armR: [0.62, -0.78, 0.08], foreR: [0.5, -0.68, -0.5], armL: [-0.74, -0.62, 0.12], foreL: [-0.72, -0.38, -0.56], staff: [0.22, 0.95, -0.2],
  legR: [0.09, -0.98, -0.1], shinR: [0.05, -0.95, 0.3], legL: [-0.12, -0.86, -0.5], shinL: [-0.06, -0.8, 0.6], feet: [-0.62, -0.75],
};
/** İki kol yana ve geriye açık: kahraman rüzgâra yaslanır. */
const GLIDE: Pose = {
  body: [-1.24, 0, 0], lift: 0.04, spine: [0.1, 0, 0], chest: [0.2, 0, 0], neck: [0.34, 0, 0], head: [0.42, 0, 0],
  armR: [0.82, -0.5, 0.22], foreR: [0.72, -0.68, 0.12], armL: [-0.86, -0.46, 0.2], foreL: [-0.78, -0.62, 0.06], staff: [0.24, 0.95, 0.12],
  legR: [0.07, -1, 0.06], shinR: [0.05, -0.97, 0.22], legL: [-0.08, -0.95, -0.26], shinL: [-0.05, -0.86, 0.5], feet: [-0.95, -0.8],
};
const ARROW: Pose = {
  body: [-1.5, 0.1, 0], lift: 0.05, spine: [0.06, 0, 0.05], chest: [0.1, -0.16, 0.06], neck: [0.36, 0.05, 0], head: [0.5, 0.05, 0],
  armR: [0.3, -0.94, 0.14], foreR: [0.1, -0.99, 0.02], armL: [-0.16, 0.97, -0.16], foreL: [0.05, 1, -0.05], staff: [0.05, 0.97, 0.2],
  legR: [0.035, -1, 0.05], shinR: [0.0, -1, 0.07], legL: [-0.035, -1, 0.02], shinL: [0.0, -1, 0.1], feet: [-1.1, -1.1],
};
/** Hız patlaması: iki kol geriye yapışır, göğüs havayı yarar. */
const SURGE: Pose = {
  body: [-1.42, 0, 0], lift: 0.02, spine: [0.16, 0, 0], chest: [0.24, 0, 0], neck: [0.3, 0, 0], head: [0.34, 0, 0],
  armR: [0.42, -0.86, 0.36], foreR: [0.24, -0.92, 0.32], armL: [-0.42, -0.86, 0.36], foreL: [-0.24, -0.92, 0.32], staff: [0.1, 0.96, 0.3],
  legR: [0.05, -1, 0.2], shinR: [0.02, -0.9, 0.44], legL: [-0.05, -1, 0.14], shinL: [-0.02, -0.92, 0.38], feet: [-1.1, -1.1],
};
/** Sola yatış: iç kol yolu yoklar, dış kol sırtın üstünden geriye savrulur, bacaklar makaslar. */
const BANK_LEFT: Pose = {
  body: [-1.28, 0.14, 0.16], lift: 0, spine: [0.06, 0.16, 0.14], chest: [0.14, 0.24, 0.12], neck: [0.3, 0.14, 0.08], head: [0.36, 0.26, 0.12],
  armR: [0.66, -0.36, 0.62], foreR: [0.4, -0.56, 0.72], armL: [-0.9, 0.22, -0.4], foreL: [-0.74, 0.42, -0.5], staff: [0.5, 0.84, 0.22],
  legR: [0.1, -0.97, 0.2], shinR: [0.02, -0.9, 0.42], legL: [-0.06, -0.88, -0.44], shinL: [-0.02, -0.88, 0.46], feet: [-0.9, -0.8],
};
const BANK_RIGHT: Pose = {
  body: [-1.28, -0.14, -0.16], lift: 0, spine: [0.06, -0.16, -0.14], chest: [0.14, -0.24, -0.12], neck: [0.3, -0.14, -0.08], head: [0.36, -0.26, -0.12],
  armR: [0.88, 0.16, -0.42], foreR: [0.72, 0.36, -0.58], armL: [-0.66, -0.36, 0.62], foreL: [-0.42, -0.5, 0.74], staff: [0.5, 0.8, 0.3],
  legR: [0.06, -0.88, -0.44], shinR: [0.02, -0.88, 0.46], legL: [-0.1, -0.97, 0.2], shinL: [-0.02, -0.9, 0.42], feet: [-0.8, -0.9],
};
/** Kalkış ve tırmanış: boş yumruk göğe uzanır, bacaklar yerin çekişini sürükler. */
const LAUNCH: Pose = {
  body: [-0.3, 0.16, 0], lift: 0.06, spine: [0.08, 0, 0.06], chest: [0.16, -0.24, 0.12], neck: [0.2, 0.1, 0], head: [0.26, 0.12, 0],
  armR: [0.56, -0.78, 0.26], foreR: [0.44, -0.86, 0.1], armL: [-0.2, 0.97, -0.14], foreL: [0.06, 0.99, -0.06], staff: [0.5, 0.8, 0.2],
  legR: [0.06, -1, 0.1], shinR: [0.03, -0.96, 0.24], legL: [-0.09, -0.9, -0.4], shinL: [-0.05, -0.92, 0.36], feet: [-1.05, -0.9],
};
const CLIMB: Pose = { ...LAUNCH, body: [-1.18, 0.12, 0], legL: [-0.07, -0.99, 0.04], shinL: [-0.05, -0.95, 0.3] };
const BARREL: Pose = {
  body: [-1.45, 0, 0], lift: 0, spine: [-0.42, 0.1, 0], chest: [-0.42, 0.14, 0], neck: [-0.22, 0, 0], head: [-0.18, 0, 0],
  armR: [0.46, -0.5, -0.74], foreR: [-0.62, -0.28, -0.6], armL: [-0.46, -0.56, -0.7], foreL: [0.6, -0.42, -0.6], staff: [-0.2, 0.9, 0.3],
  legR: [0.16, 0.12, -0.98], shinR: [0.04, -0.86, 0.5], legL: [-0.18, 0.02, -0.98], shinL: [-0.06, -0.9, 0.4], feet: [-0.5, -0.5],
};
/** Dalış: iki el asayı mızrak gibi önde tutar. */
const DIVE: Pose = {
  body: [-1.44, 0, 0], lift: 0, spine: [0.02, 0, 0], chest: [0.04, 0, 0], neck: [0.26, 0, 0], head: [0.36, 0, 0],
  armR: [0.12, 0.72, -0.68], foreR: [-0.26, 0.94, -0.26], armL: [-0.16, 0.86, -0.48], foreL: [0.28, 0.92, -0.26], staff: [0.02, 1, -0.06],
  legR: [0.06, -0.98, 0.18], shinR: [0.03, -0.98, 0.18], legL: [-0.1, -0.99, -0.08], shinL: [-0.05, -0.93, 0.34], feet: [-1.1, -1.1],
};
/** Fren: gövde dikilir, dizler öne gelir, kollar ve pelerin rüzgârı yakalar. */
const BRAKE: Pose = {
  body: [0.3, 0.1, 0], lift: 0, spine: [-0.14, 0, 0], chest: [-0.12, 0.05, 0], neck: [-0.06, 0, 0], head: [-0.14, 0, 0],
  armR: [0.86, -0.12, -0.42], foreR: [0.42, 0.42, -0.78], armL: [-0.9, 0.02, -0.38], foreL: [-0.56, 0.4, -0.7], staff: [-0.72, 0.68, -0.06],
  legR: [0.2, -0.66, -0.72], shinR: [0.12, -0.9, 0.1], legL: [-0.26, -0.4, -0.88], shinL: [-0.14, -0.9, -0.04], feet: [0.1, 0.2],
};
/** Akımın sırtında: kollar kanat, dizler bırakılmış. */
const SOAR: Pose = {
  body: [-0.92, 0, 0], lift: 0.05, spine: [0.16, 0, 0], chest: [0.3, 0, 0], neck: [0.22, 0, 0], head: [0.24, 0, 0],
  armR: [0.95, 0.3, 0.12], foreR: [0.86, 0.5, 0.0], armL: [-0.95, 0.3, 0.12], foreL: [-0.86, 0.5, 0.0], staff: [0.2, 0.96, 0.1],
  legR: [0.14, -0.98, 0.12], shinR: [0.1, -0.72, 0.68], legL: [-0.16, -0.96, -0.1], shinL: [-0.1, -0.6, 0.78], feet: [-0.9, -0.9],
};
/** Uçarken büyü: gövde dikelir, üst beden klibindir. */
const POISED: Pose = { ...HOVER, body: [-0.5, 0, 0], legR: [0.08, -0.97, 0.16], shinR: [0.05, -0.9, 0.42], legL: [-0.1, -0.92, -0.3], shinL: [-0.06, -0.78, 0.62] };
/** Tuşsuz süzülüş: kollar iki yana sonuna dek açık, göğüs kalkık, bacaklar bitişik; beden bir uçurtma olur. */
const SAIL: Pose = {
  body: [-1.06, 0, 0], lift: 0.05, spine: [0.14, 0, 0], chest: [0.3, 0, 0], neck: [0.2, 0, 0], head: [0.26, 0, 0],
  armR: [0.99, 0.02, 0.14], foreR: [0.97, 0.14, 0.2], armL: [-0.99, 0.02, 0.14], foreL: [-0.97, 0.14, 0.2], staff: [0.6, 0.62, 0.5],
  legR: [0.03, -0.99, 0.14], shinR: [0.02, -0.96, 0.28], legL: [-0.03, -0.98, 0.18], shinL: [-0.02, -0.92, 0.4], feet: [-1.05, -1.1],
};
/** Soluğu azalan: baş düşer, omuzlar kapanır, dizler bırakılır. */
const SAG: Pose = {
  body: [-0.94, 0, 0], lift: -0.04, spine: [-0.2, 0, 0], chest: [-0.24, 0, 0], neck: [0.04, 0, 0], head: [0.02, 0.1, 0.06],
  armR: [0.56, -0.62, -0.5], foreR: [0.2, -0.5, -0.8], armL: [-0.56, -0.66, -0.44], foreL: [-0.2, -0.62, -0.74], staff: [0.3, 0.9, -0.2],
  legR: [0.1, -0.94, -0.24], shinR: [0.06, -0.8, 0.6], legL: [-0.1, -0.86, -0.44], shinL: [-0.06, -0.74, 0.66], feet: [-0.7, -0.7],
};
/** Tükenmiş: başın üstünde yatay duran asaya iki elle asılı; gövde ağır, bacaklar boş. */
const WEARY: Pose = {
  body: [-0.2, 0, 0], lift: -0.1, spine: [-0.06, 0, 0.04], chest: [-0.04, 0, 0.05], neck: [-0.2, 0, 0.04], head: [-0.26, 0.12, 0.08],
  armR: [0.44, 0.86, -0.3], foreR: [0.02, 0.97, -0.24], armL: [-0.5, 0.82, -0.3], foreL: [-0.14, 0.96, -0.24], staff: [-1, 0.08, -0.04],
  legR: [0.12, -0.98, -0.04], shinR: [0.08, -0.9, 0.42], legL: [-0.1, -0.96, -0.22], shinL: [-0.05, -0.9, 0.36], feet: [-0.9, -0.75],
};
/** Konuşa hazırlık: gövde geriye yaslanır, asa iki elde önde çapraz, ayaklar yeri arar. */
const FLARE: Pose = {
  body: [0.3, 0.12, 0], lift: 0.02, spine: [-0.1, 0, 0], chest: [-0.08, 0.05, 0], neck: [-0.1, -0.05, 0], head: [-0.2, -0.08, 0],
  armR: [0.66, -0.5, -0.56], foreR: [0.08, 0.02, -1], armL: [-0.66, -0.3, -0.7], foreL: [-0.24, 0.3, -0.92], staff: [-0.82, 0.55, -0.14],
  legR: [0.2, -0.78, -0.6], shinR: [0.12, -0.98, 0.06], legL: [-0.22, -0.56, -0.82], shinL: [-0.12, -0.96, -0.2], feet: [0.2, 0.3],
};
/** Soluk geri gelir: beden önce toplanır, sonra göğüs bir solukta açılır. */
const GATHER: Pose = {
  body: [-0.5, 0, 0], lift: -0.06, spine: [-0.4, 0, 0], chest: [-0.34, 0, 0], neck: [-0.16, 0, 0], head: [-0.14, 0, 0],
  armR: [0.4, -0.44, -0.8], foreR: [-0.5, 0.3, -0.8], armL: [-0.4, -0.44, -0.8], foreL: [0.5, 0.3, -0.8], staff: [-0.3, 0.9, -0.3],
  legR: [0.18, -0.2, -0.96], shinR: [0.08, -0.94, 0.32], legL: [-0.18, -0.34, -0.92], shinL: [-0.08, -0.9, 0.42], feet: [-0.4, -0.4],
};
const INHALE: Pose = {
  body: [-0.96, 0, 0], lift: 0.1, spine: [0.3, 0, 0], chest: [0.44, 0, 0], neck: [0.3, 0, 0], head: [0.32, 0, 0],
  armR: [0.86, 0.3, 0.42], foreR: [0.72, 0.56, 0.4], armL: [-0.86, 0.3, 0.42], foreL: [-0.72, 0.56, 0.4], staff: [0.4, 0.88, 0.2],
  legR: [0.08, -0.96, 0.26], shinR: [0.04, -0.84, 0.54], legL: [-0.1, -0.98, 0.1], shinL: [-0.05, -0.8, 0.6], feet: [-1.1, -1.1],
};

export const FLIGHT = { sail: SAIL, sag: SAG, weary: WEARY, flare: FLARE, hover: HOVER, glide: GLIDE, arrow: ARROW, surge: SURGE, left: BANK_LEFT, right: BANK_RIGHT, launch: LAUNCH, climb: CLIMB, barrel: BARREL, dive: DIVE, brake: BRAKE, soar: SOAR, poised: POISED } as const;
export type FlightPose = keyof typeof FLIGHT;

// ── Yüklü vuruş ve dalış saldırısı ────────────────────────────────────────────────────────────────────────

const COIL_SWORD: Pose = {
  body: [-0.3, -0.62, 0], lift: -0.24, spine: [-0.16, -0.3, 0], chest: [-0.08, -0.42, 0], neck: [0.1, 0.42, 0], head: [0.1, 0.46, 0],
  armR: [0.72, -0.62, 0.42], foreR: [0.62, -0.72, 0.42], armL: [-0.82, -0.06, -0.52], foreL: [-0.62, 0.2, -0.76], staff: [0.5, -0.52, 0.7],
  legR: [0.52, -0.78, 0.34], shinR: [0.24, -0.92, 0.3], legL: [-0.42, -0.66, -0.62], shinL: [-0.18, -0.98, 0.14], feet: [0.1, 0],
};
const SLASH_SWORD: Pose = {
  body: [-0.42, 0.5, 0], lift: -0.18, spine: [-0.18, 0.34, 0], chest: [-0.12, 0.5, 0], neck: [0.14, -0.38, 0], head: [0.14, -0.3, 0],
  armR: [0.1, 0.12, -0.98], foreR: [-0.46, 0.34, -0.82], armL: [-0.78, -0.42, 0.46], foreL: [-0.66, -0.56, 0.5], staff: [-0.7, 0.5, -0.5],
  legR: [0.36, -0.86, 0.36], shinR: [0.2, -0.84, 0.5], legL: [-0.26, -0.62, -0.74], shinL: [-0.1, -0.99, 0.08], feet: [-0.3, 0],
};
const COIL_STAFF: Pose = {
  body: [-0.12, -0.42, 0], lift: -0.2, spine: [-0.06, -0.2, 0], chest: [0.02, -0.26, 0], neck: [0.06, 0.32, 0], head: [0.08, 0.36, 0],
  armR: [0.62, -0.28, 0.4], foreR: [0.42, 0.62, -0.3], armL: [-0.56, -0.12, -0.82], foreL: [-0.2, 0.34, -0.92], staff: [0.16, 0.9, -0.42],
  legR: [0.42, -0.84, 0.3], shinR: [0.2, -0.93, 0.26], legL: [-0.36, -0.74, -0.56], shinL: [-0.16, -0.97, 0.16], feet: [0, 0],
};
const CAST_STAFF: Pose = {
  body: [-0.36, 0.3, 0], lift: -0.12, spine: [-0.1, 0.22, 0], chest: [-0.06, 0.3, 0], neck: [0.1, -0.2, 0], head: [0.12, -0.18, 0],
  armR: [0.22, 0.16, -0.96], foreR: [0.02, 0.18, -0.98], armL: [-0.76, -0.3, 0.56], foreL: [-0.7, -0.1, 0.7], staff: [0, 0.32, -0.95],
  legR: [0.3, -0.88, 0.36], shinR: [0.16, -0.86, 0.46], legL: [-0.24, -0.7, -0.66], shinL: [-0.1, -0.99, 0.1], feet: [-0.3, 0],
};
/** Tepe: gövde yay gibi gerilir, silah başın üstünde. */
const PEAK: Pose = {
  body: [0.24, 0, 0], lift: 0.1, spine: [0.2, 0, 0], chest: [0.28, -0.1, 0], neck: [-0.2, 0, 0], head: [-0.36, 0, 0],
  armR: [0.28, 0.9, 0.36], foreR: [-0.12, 0.9, 0.42], armL: [-0.5, 0.78, 0.2], foreL: [0.3, 0.92, 0.1], staff: [0, 0.3, 0.95],
  legR: [0.14, -0.86, 0.42], shinR: [0.08, -0.4, 0.9], legL: [-0.18, -0.62, -0.74], shinL: [-0.08, -0.86, 0.5], feet: [-0.8, -0.8],
};
/** Baş aşağı düşüş: silah mızrak, öbür kol geriye açık, bir bacak arkada. */
const SPEAR: Pose = {
  body: [-2.62, 0.2, 0], lift: 0.06, spine: [0.06, 0.1, 0], chest: [0.12, 0.16, 0], neck: [0.3, 0, 0], head: [0.36, 0, 0],
  armR: [0.24, 0.92, -0.32], foreR: [0.02, 1, -0.08], armL: [-0.82, -0.26, 0.5], foreL: [-0.7, -0.5, 0.52], staff: [0, 1, 0],
  legR: [0.12, -0.96, 0.26], shinR: [0.08, -0.9, 0.42], legL: [-0.2, -0.62, -0.74], shinL: [-0.1, -0.76, 0.64], feet: [-1.1, -0.9],
};
/** Çarpış: tek diz yerde, silah önde saplı, boş kol geriye savrulmuş. */
const IMPACT: Pose = {
  body: [-0.6, 0.14, 0], lift: -0.42, spine: [-0.3, 0.1, 0], chest: [-0.28, 0.12, 0], neck: [0.24, 0, 0], head: [0.3, 0, 0],
  armR: [0.24, -0.62, -0.74], foreR: [0.02, -0.84, -0.54], armL: [-0.8, 0.1, 0.6], foreL: [-0.72, 0.42, 0.54], staff: [0, -0.96, -0.24],
  legR: [0.34, -0.42, 0.74], shinR: [0.16, -0.36, 0.92], legL: [-0.36, -0.12, -0.92], shinL: [-0.08, -1, 0.06], feet: [-0.5, 0.05],
};
const RISE: Pose = { ...IMPACT, body: [-0.24, 0.08, 0], lift: -0.14, spine: [-0.1, 0, 0], chest: [-0.06, 0, 0], armL: [-0.5, -0.84, 0.1], foreL: [-0.4, -0.86, -0.26], armR: [0.5, -0.82, -0.1], foreR: [0.34, -0.8, -0.44], staff: [0.2, 0.9, -0.3], legR: [0.24, -0.92, 0.24], shinR: [0.12, -0.94, 0.3], legL: [-0.24, -0.86, -0.42], shinL: [-0.1, -0.98, 0.14], feet: [0, 0] };
/** Yumuşak konuş: dizler yükü alır, asa önde denge olur. */
const TOUCH: Pose = {
  body: [-0.26, 0.1, 0], lift: -0.21, spine: [-0.2, 0, 0], chest: [-0.12, 0.06, 0], neck: [0.12, 0, 0], head: [0.16, -0.06, 0],
  armR: [0.7, -0.52, -0.5], foreR: [0.16, -0.1, -0.98], armL: [-0.86, -0.24, -0.46], foreL: [-0.6, 0.12, -0.8], staff: [-0.62, 0.74, -0.26],
  legR: [0.34, -0.78, -0.54], shinR: [0.14, -0.86, 0.5], legL: [-0.3, -0.56, -0.78], shinL: [-0.12, -0.96, 0.28], feet: [0.05, 0.05],
};

/** Vuruşun anları: `at` saniyesinden sonra bu duruşa gidilir. `length` sonunda bırakılır; sonsuzsa tutulur. */
export interface Strike { keys: readonly { at: number; pose: Pose }[]; length: number; /** Duruşa varış hızı, 1/sn. */ snap: number; /** Gövde uçuşun eğimini ve yatışını bırakmaz. */ along?: true }
export const STRIKES = {
  recover: { keys: [{ at: 0, pose: GATHER }, { at: 0.2, pose: INHALE }], length: 0.75, snap: 10, along: true },
  touchdown: { keys: [{ at: 0, pose: TOUCH }, { at: 0.24, pose: RISE }], length: 0.44, snap: 16 },
  charge_sword: { keys: [{ at: 0, pose: COIL_SWORD }], length: Infinity, snap: 9 },
  release_sword: { keys: [{ at: 0, pose: COIL_SWORD }, { at: 0.03, pose: SLASH_SWORD }, { at: 0.42, pose: RISE }], length: 0.62, snap: 26 },
  charge_staff: { keys: [{ at: 0, pose: COIL_STAFF }], length: Infinity, snap: 9 },
  release_staff: { keys: [{ at: 0, pose: COIL_STAFF }, { at: 0.03, pose: CAST_STAFF }, { at: 0.46, pose: RISE }], length: 0.66, snap: 24 },
  plunge_start: { keys: [{ at: 0, pose: PEAK }], length: 0.26, snap: 20 },
  plunge_fall: { keys: [{ at: 0, pose: SPEAR }], length: Infinity, snap: 18 },
  plunge_land: { keys: [{ at: 0, pose: IMPACT }, { at: 0.42, pose: RISE }], length: 0.72, snap: 30 },
} satisfies Record<string, Strike>;
export type StrikeName = keyof typeof STRIKES;
export const strikeOf = (name: StrikeName): Strike => STRIKES[name];
