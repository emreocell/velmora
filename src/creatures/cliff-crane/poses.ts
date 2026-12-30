import type { Beat, Pose } from '../koruyucu/rig';

/** Kapalı kanat: kol geriye, ön kol öne, el yine geriye katlanır. */
const FOLDED: Pose = { kanat: [0, -1.05, -0.95], dirsek: [0, 1.9, -0.35], bilek: [0, -2.2, -0.5], uc: [0, -0.3, 0] };
/** Uçuşta geriye uzanan bacaklar. */
const TRAIL: Pose = { but: [-1.15, 0, 0], diz: [-0.35, 0, 0], ayak: [-0.9, 0, 0] };

export const POSES: Readonly<Record<string, Pose>> = {
  dur: { ...FOLDED, kok: [0.04, 0, 0], boyun1: [-0.1, 0, 0], boyun2: [0.12, 0, 0], bas: [-0.08, 0, 0] },
  uc: { ...TRAIL, kok: [-0.2, 0, 0], kanat: [0, 0, -0.42], dirsek: [0, -0.1, -0.35], bilek: [0, -0.15, -0.55], uc: [0, 0, -0.2], boyun1: [-0.55, 0, 0], boyun2: [-0.35, 0, 0], boyun3: [-0.1, 0, 0], bas: [0.95, 0, 0], kuyruk1: [0.15, 0, 0] },

  // Gaga: boyun yay gibi geri çekilir, sonra mızrak gibi açılır.
  gaga_kur: { ...FOLDED, kok: [0.24, 0, -0.5], kanat: [0, -0.7, -0.45], dirsek: [0, 1.3, 0], boyun1: [0.75, 0, 0], boyun2: [-0.75, 0, 0], boyun3: [-0.6, 0, 0], bas: [0.35, 0, 0], kuyruk1: [-0.3, 0, 0] },
  gaga_vur: { kok: [-0.42, 0, -0.9], kanat: [0, -0.95, -0.1], dirsek: [0, 0.4, -0.1], bilek: [0, -0.8, 0], boyun1: [-1.25, 0, 0], boyun2: [-0.85, 0, 0], boyun3: [-0.3, 0, 0], bas: [1.0, 0, 0], kuyruk1: [0.45, 0, 0] },
  gaga_yan: { ...FOLDED, kok: [0.1, 0.14, -0.6], kanat: [0, -0.7, -0.4], dirsek: [0, 1.2, 0], boyun1: [0.5, 0.7, 0], boyun2: [-0.5, 0.5, 0], boyun3: [-0.5, 0.2, 0], bas: [0.3, 0.2, 0.3] },
  /** Zincirin son vuruşu: kanatlar açılır, gövde şaha kalkar; bekletir. */
  gaga_dik: { kok: [0.62, 0, 0.5], kanat: [0, -0.3, 0.35], dirsek: [0, -0.2, 0.3], bilek: [0, -0.2, 0.2], boyun1: [0.6, 0, 0], boyun2: [0.1, 0, 0], boyun3: [-0.7, 0, 0], bas: [-0.5, 0, 0], kuyruk1: [-0.5, 0, 0] },

  // Süpürme: bir omuz geri çekilir, sonra iki kanat yere paralel savrulur.
  supur_kur: { kok: [-0.08, 0.2, -1.1], govde: [0, 0.5, 0], kanat_p: [0, -1.0, -0.1], dirsek_p: [0, 0.6, -0.2], bilek_p: [0, -0.7, -0.4], kanat_n: [0, -0.3, 0.5], dirsek_n: [0, -0.7, 0.4], bilek_n: [0, 1.0, 0.5], boyun1: [-0.2, -0.5, 0], boyun2: [-0.1, -0.4, 0], bas: [0.2, -0.3, 0] },
  supur_vur: { kok: [-0.12, -0.16, -2.1], govde: [0, -0.35, 0], kanat: [0.25, 0.45, -0.75], dirsek: [0, 0.15, -0.5], bilek: [0, 0.1, -0.75], uc: [0, 0.1, -0.1], boyun1: [-0.6, 0.3, 0], boyun2: [-0.4, 0.2, 0], bas: [0.8, 0.2, 0], kuyruk1: [0.2, 0.2, 0], kuyruk2: [0, 0.3, 0] },
  supur_bit: { kok: [-0.1, 0, -1.2], kanat: [0, -0.5, -0.65], dirsek: [0, 0.6, -0.4], bilek: [0, -0.8, -0.5], boyun1: [-0.3, 0, 0], boyun2: [-0.1, 0, 0], bas: [0.3, 0, 0] },

  // Dalış: yükselir, süzülür, ok gibi kapanır, gagası taşa saplanır.
  dalis_kalk: { ...TRAIL, kok: [0.45, 0, 0], kanat: [0, 0.15, 0.35], dirsek: [0, 0, 0.2], bilek: [0, 0, 0.25], boyun1: [-0.3, 0, 0], boyun2: [-0.2, 0, 0], bas: [0.1, 0, 0] },
  dalis_as: { ...TRAIL, kok: [-0.5, 0, 0], kanat: [0, -0.15, 0.4], dirsek: [0, 0, 0.35], bilek: [0, 0.1, 0.3], boyun1: [0.5, 0, 0], boyun2: [-0.6, 0, 0], boyun3: [-0.7, 0, 0], bas: [-0.1, 0, 0], kuyruk1: [-0.4, 0, 0] },
  dalis_in: { ...TRAIL, kok: [-1.15, 0, 0], kanat: [0, -1.0, 0.1], dirsek: [0, -0.1, 0.1], bilek: [0, -0.45, 0], uc: [0, -0.2, 0], boyun1: [-0.95, 0, 0], boyun2: [-0.55, 0, 0], boyun3: [-0.2, 0, 0], bas: [1.2, 0, 0] },
  dalis_sapli: { kok: [-1.0, 0, 0], but: [-0.75, 0, 0], diz: [-0.8, 0, 0], ayak: [-0.5, 0, 0], kanat: [0, -0.55, 0.12], dirsek: [0, -0.1, 0.12], bilek: [0, -0.2, 0.15], uc: [0, -0.1, 0.1], boyun1: [-0.85, 0, 0], boyun2: [-0.55, 0, 0], boyun3: [-0.2, 0, 0], bas: [1.05, 0, 0], kuyruk1: [-0.35, 0, 0], kuyruk2: [-0.2, 0, 0] },

  // Tüy yelpazesi: gövde dik, bir kanat yukarıda kurulur, oyuncuya savrulur.
  tuy_kur: { kok: [0.42, -0.18, 0], but: [-0.25, 0, 0], diz: [-0.35, 0, 0], ayak: [-0.7, 0, 0], kanat_p: [0, -0.5, 0.75], dirsek_p: [0, -0.4, 0.3], bilek_p: [0, -0.5, 0.2], kanat_n: [0, -0.3, 0.2], dirsek_n: [0, 0, 0.1], bilek_n: [0, 0.2, 0], boyun1: [-0.35, 0, 0], boyun2: [-0.2, 0, 0], bas: [0.15, 0, 0] },
  tuy_sag: { kok: [0.3, 0.3, 0], but: [-0.15, 0, 0], diz: [-0.25, 0, 0], ayak: [-0.8, 0, 0], kanat_p: [0.2, 1.05, -0.65], dirsek_p: [0, 0.35, -0.55], bilek_p: [0, 0.25, -0.75], uc_p: [0, 0.2, -0.2], kanat_n: [0, 0.35, 0.65], dirsek_n: [0, 0.2, 0.35], bilek_n: [0, 0.3, 0.1], boyun1: [-0.45, 0.3, 0], boyun2: [-0.25, 0.2, 0], bas: [0.3, -0.3, 0] },
  tuy_sol: { kok: [0.3, -0.3, 0], but: [-0.35, 0, 0], diz: [-0.15, 0, 0], ayak: [-0.8, 0, 0], kanat_n: [0.2, -1.05, 0.65], dirsek_n: [0, -0.35, 0.55], bilek_n: [0, -0.25, 0.75], uc_n: [0, -0.2, 0.2], kanat_p: [0, -0.35, 0.65], dirsek_p: [0, -0.2, 0.35], bilek_p: [0, -0.3, 0.1], boyun1: [-0.45, -0.3, 0], boyun2: [-0.25, -0.2, 0], bas: [0.3, 0.3, 0] },

  // Rüzgâr: iki kanat arkada toplanır, öne kapanır.
  yel_kur: { kok: [0.34, 0, -0.4], kanat: [0, -0.95, 0.4], dirsek: [0, -0.4, 0.25], bilek: [0, -0.5, 0.3], boyun1: [0.35, 0, 0], boyun2: [0, 0, 0], boyun3: [-0.4, 0, 0], bas: [-0.4, 0, 0], kuyruk1: [-0.4, 0, 0] },
  yel_vur: { kok: [-0.32, 0, -0.9], kanat: [0.2, 1.1, -0.5], dirsek: [0, 0.5, -0.25], bilek: [0, 0.4, -0.35], uc: [0, 0.3, 0], boyun1: [-0.7, 0, 0], boyun2: [-0.5, 0, 0], boyun3: [-0.1, 0, 0], bas: [1.0, 0, 0], kuyruk1: [0.4, 0, 0] },

  // Pençe: bacaklar gövdenin altına çekilir, sonra öne açılır.
  pence_kur: { kok: [-0.1, 0, 0], kanat: [0, -0.2, 0.5], dirsek: [0, 0, 0.3], bilek: [0, 0, 0.3], but: [0.6, 0, 0], diz: [-1.9, 0, 0], ayak: [0.3, 0, 0], boyun1: [0.2, 0, 0], boyun2: [-0.4, 0, 0], bas: [0.1, 0, 0] },
  pence_vur: { kok: [0.85, 0, 0], kanat: [0, -0.55, 0.5], dirsek: [0, -0.2, 0.3], bilek: [0, -0.4, 0.2], but: [1.0, 0, 0.12], diz: [-0.1, 0, 0], ayak: [0.7, 0, 0], boyun1: [-0.7, 0, 0], boyun2: [-0.5, 0, 0], bas: [0.1, 0, 0], kuyruk1: [-0.6, 0, 0], kuyruk2: [-0.4, 0, 0] },

  // Tüy yağmuru: tepede kanatlar göğe açılır, sonra indirilir.
  yagmur_kur: { kok: [0.55, 0, 0], but: [-0.4, 0, 0], diz: [-0.3, 0, 0], ayak: [-0.9, 0, 0], kanat: [0, -0.1, 0.62], dirsek: [0, 0.1, 0.35], bilek: [0, 0.2, 0.35], uc: [0, 0.1, 0.1], boyun1: [0.3, 0, 0], boyun2: [0.1, 0, 0], boyun3: [0.1, 0, 0], bas: [0.5, 0, 0] },
  yagmur_vur: { kok: [-0.1, 0, 0], but: [-0.7, 0, 0], diz: [-0.5, 0, 0], ayak: [-0.9, 0, 0], kanat: [0, 0.35, -1.05], dirsek: [0, 0.15, -0.6], bilek: [0, 0.1, -0.7], boyun1: [-0.6, 0, 0], boyun2: [-0.5, 0, 0], bas: [0.5, 0, 0] },

  /** Duruşu kırılınca: karnının üstüne çöker, kanatlar yana serilir, boyun yan düşer. */
  cok: { kok: [0.08, 0.1, -3.7], kanat_n: [0, 0.35, 0.72], dirsek_n: [0, 0.1, 0.5], bilek_n: [0, 0.35, 0.85], kanat_p: [0, 0.1, -0.68], dirsek_p: [0, -0.3, -0.45], bilek_p: [0, -0.5, -0.9], boyun1: [-0.55, 0.9, 0.25], boyun2: [-0.75, 0.4, 0.2], boyun3: [-0.6, 0.3, 0], bas: [0.5, 0.3, 0.35], kuyruk1: [0.25, 0, 0], kuyruk2: [0.2, 0.15, 0] },
  /** Çığlık: göğüs açılır, boyun göğe uzanır, kanatlar dimdik. */
  kukre: { kok: [0.5, 0, 0], but: [-0.35, 0, 0], diz: [-0.4, 0, 0], ayak: [-0.6, 0, 0], kanat: [0, 0.1, 0.45], dirsek: [0, 0.1, 0.25], bilek: [0, 0.2, 0.2], uc: [0, 0.1, 0.1], boyun1: [0.25, 0, 0], boyun2: [0.3, 0, 0], boyun3: [0.25, 0, 0], bas: [0.45, 0, 0], kuyruk1: [-0.5, 0, 0] },
  /** Uyku: yuvasına oturur, başını sırtına kıvırır. */
  uyu: { ...FOLDED, kok: [0.05, 0, -4.1], boyun1: [-0.35, 0.5, 0], boyun2: [0.85, 0.6, 0], boyun3: [0.95, 0.6, 0], bas: [-0.95, 0.5, 0], kuyruk1: [0.1, 0, 0] },
};

export const BEATS: Readonly<Record<string, readonly Beat[]>> = {
  idle: [{ at: 0, pose: 'dur', snap: 5 }],
  fly: [{ at: 0, pose: 'uc', snap: 4.5 }],
  peck: [{ at: -9, pose: 'gaga_kur', snap: 7 }, { at: -0.12, pose: 'gaga_vur', snap: 26 }, { at: 0.26, pose: 'dur', snap: 6 }],
  peck2: [{ at: -9, pose: 'gaga_yan', snap: 13 }, { at: -0.1, pose: 'gaga_vur', snap: 28 }, { at: 0.24, pose: 'dur', snap: 6 }],
  peck3: [{ at: -9, pose: 'gaga_dik', snap: 7 }, { at: -0.13, pose: 'gaga_vur', snap: 30 }, { at: 0.55, pose: 'dur', snap: 4 }],
  sweep: [{ at: -9, pose: 'supur_kur', snap: 7 }, { at: -0.1, pose: 'supur_vur', snap: 20 }, { at: 0.42, pose: 'supur_bit', snap: 7 }, { at: 0.8, pose: 'dur', snap: 5 }],
  dive: [{ at: -9, pose: 'dalis_kalk', snap: 9 }, { at: -0.95, pose: 'dalis_as', snap: 7 }, { at: -0.36, pose: 'dalis_in', snap: 17 }, { at: 0, pose: 'dalis_sapli', snap: 20 }, { at: 1.35, pose: 'dur', snap: 6 }],
  dive2: [{ at: -9, pose: 'dalis_kalk', snap: 12 }, { at: -0.55, pose: 'dalis_as', snap: 9 }, { at: -0.32, pose: 'dalis_in', snap: 18 }, { at: 0, pose: 'dalis_sapli', snap: 20 }, { at: 1.35, pose: 'dur', snap: 6 }],
  fan: [{ at: -9, pose: 'tuy_kur', snap: 7 }, { at: -0.1, pose: 'tuy_sag', snap: 18 }, { at: 0.38, pose: 'tuy_sol', snap: 16 }, { at: 0.95, pose: 'uc', snap: 5 }],
  gust: [{ at: -9, pose: 'yel_kur', snap: 6 }, { at: -0.1, pose: 'yel_vur', snap: 17 }, { at: 0.5, pose: 'dur', snap: 4.5 }],
  talon: [{ at: -9, pose: 'pence_kur', snap: 8 }, { at: -0.3, pose: 'pence_vur', snap: 18 }, { at: 0.4, pose: 'uc', snap: 5 }],
  rain: [{ at: -9, pose: 'yagmur_kur', snap: 5 }, { at: -0.1, pose: 'yagmur_vur', snap: 16 }, { at: 0.7, pose: 'uc', snap: 5 }],
  stagger: [{ at: 0, pose: 'cok', snap: 9 }],
  phase: [{ at: 0, pose: 'gaga_kur', snap: 8 }, { at: 0.5, pose: 'kukre', snap: 11 }, { at: 1.9, pose: 'uc', snap: 5 }],
  calm: [{ at: 0, pose: 'cok', snap: 4 }, { at: 1.1, pose: 'uyu', snap: 2.6 }],
};
