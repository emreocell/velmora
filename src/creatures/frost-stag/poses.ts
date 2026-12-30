import type { Beat, Pose } from '../koruyucu/rig';

/** Havadaki ön bacaklar: göğse çekilmiş. */
const TUCK: Pose = { on_ust: [0.95, 0, 0.1], on_alt: [-0.5, 0, 0], on_el: [-1.5, 0, 0] };
/** Atak boynuzları: burun göğse, taç ileriye. */
const LOW: Pose = { boyun1: [-0.95, 0, 0], boyun2: [-0.55, 0, 0], bas: [-0.3, 0, 0] };

export const POSES: Readonly<Record<string, Pose>> = {
  dur: { kok: [0, 0, 0], boyun1: [-0.04, 0, 0] },

  // Boynuz savurma: baş bir omuza yatar, taç yeri tırpan gibi biçer.
  biç_sol: { kok: [-0.05, 0.12, -0.7], gogus: [-0.06, 0.3, 0], boyun1: [-0.45, 0.62, 0.1], boyun2: [-0.35, 0.5, 0.15], bas: [-0.1, 0.35, 0.45], kuyruk1: [0.1, -0.4, 0] },
  biç_sag: { kok: [-0.05, -0.12, -0.7], gogus: [-0.06, -0.3, 0], boyun1: [-0.45, -0.62, -0.1], boyun2: [-0.35, -0.5, -0.15], bas: [-0.1, -0.35, -0.45], kuyruk1: [0.1, 0.4, 0] },
  /** Zincirin sonu: taç buza dalar, sonra göğe savrulur. */
  kaldir_kur: { ...LOW, kok: [-0.2, 0, -1.25], bas: [-0.6, 0, 0], kuyruk1: [0.4, 0, 0] },
  kaldir_vur: { kok: [0.3, 0, 0.35], gogus: [0.12, 0, 0], boyun1: [0.42, 0, 0], boyun2: [0.36, 0, 0], bas: [0.45, 0, 0], kuyruk1: [-0.3, 0, 0] },

  hucum_kur: { ...LOW, kok: [-0.08, 0, -0.9], kuyruk1: [0.35, 0, 0], kuyruk2: [0.2, 0, 0] },
  hucum: { ...LOW, kok: [-0.06, 0, -0.35], boyun1: [-0.85, 0, 0], kuyruk1: [0.6, 0, 0], kuyruk2: [0.3, 0, 0] },
  /** Dört ayak öne sürgülenir, gövde geride kalır. */
  fren: { kok: [0.2, 0.05, -1], boyun1: [0.1, 0.1, 0], boyun2: [0.15, 0, 0], bas: [-0.2, 0, 0], kuyruk1: [-0.3, 0, 0] },

  // Şaha kalkış: göğüs göğe, ön bacaklar katlı; sonra bütün ağırlık iner.
  saha_kur: { kok: [-0.16, 0, -1.3], boyun1: [-0.5, 0, 0], boyun2: [-0.2, 0, 0], bas: [-0.1, 0, 0] },
  saha: { ...TUCK, kok: [0.98, 0, 2.6], gogus: [0.1, 0, 0], boyun1: [-0.2, 0, 0], boyun2: [-0.15, 0, 0], bas: [-0.1, 0, 0], kuyruk1: [-0.5, 0, 0] },
  saha_vur: { kok: [-0.24, 0, -1.25], on_ust: [0.35, 0, 0], on_alt: [-0.2, 0, 0], boyun1: [-0.55, 0, 0], boyun2: [-0.4, 0, 0], bas: [0.1, 0, 0], kuyruk1: [0.5, 0, 0] },

  sicra_kur: { kok: [0.1, 0, -1.6], boyun1: [-0.3, 0, 0], boyun2: [-0.2, 0, 0], bas: [0.1, 0, 0] },
  sicra: { ...TUCK, kok: [0.34, 0, 0], arka_ust: [-0.75, 0, 0], arka_alt: [0.35, 0, 0], arka_el: [-0.6, 0, 0], boyun1: [-0.35, 0, 0], boyun2: [-0.25, 0, 0], bas: [0.1, 0, 0], kuyruk1: [0.3, 0, 0] },
  sicra_in: { kok: [-0.42, 0, 0], on_ust: [0.75, 0, 0], on_alt: [-0.15, 0, 0], on_el: [0.1, 0, 0], arka_ust: [0.5, 0, 0], arka_alt: [-0.9, 0, 0], arka_el: [0.6, 0, 0], boyun1: [-0.1, 0, 0], boyun2: [-0.2, 0, 0], bas: [0.1, 0, 0] },

  // Gök ışığı: taç geriye yatar, ışık boynuzlarda toplanır, sonra yere çevrilir.
  isik_kur: { kok: [0.16, 0, 0.1], gogus: [0.08, 0, 0], boyun1: [0.34, 0, 0], boyun2: [0.3, 0, 0], bas: [0.3, 0, 0], kuyruk1: [-0.2, 0, 0] },
  isik_sol: { kok: [-0.08, 0.05, -0.4], gogus: [0, 0.2, 0], boyun1: [-0.55, 0.42, 0], boyun2: [-0.3, 0.35, 0], bas: [-0.1, 0.25, 0.1] },
  isik_sag: { kok: [-0.08, -0.05, -0.4], gogus: [0, -0.2, 0], boyun1: [-0.55, -0.42, 0], boyun2: [-0.3, -0.35, 0], bas: [-0.1, -0.25, -0.1] },

  // Buz mızrakları: baş yana atılır, taçtaki buz fırlar.
  mizrak_kur: { kok: [0.1, -0.05, 0], boyun1: [0.2, -0.35, 0], boyun2: [0.22, -0.3, 0], bas: [0.3, -0.25, -0.2] },
  mizrak_vur: { kok: [-0.12, 0.05, -0.5], boyun1: [-0.6, 0.15, 0], boyun2: [-0.4, 0.1, 0], bas: [-0.35, 0.1, 0.1] },

  // Çifte: ağırlık öne biner, arka bacaklar geriye patlar.
  cifte_kur: { kok: [-0.12, 0, -0.9], arka_ust: [0.75, 0, 0], arka_alt: [-1.3, 0, 0], arka_el: [0.9, 0, 0], boyun1: [0.15, 0.5, 0], boyun2: [0.1, 0.5, 0], bas: [0, 0.4, 0] },
  cifte_vur: { kok: [-0.5, 0, 0.5], arka_ust: [-1.25, 0, 0], arka_alt: [0.9, 0, 0], arka_el: [-0.55, 0, 0], boyun1: [-0.3, 0.2, 0], boyun2: [-0.2, 0.2, 0], bas: [0.1, 0.2, 0], kuyruk1: [-0.8, 0, 0] },

  /** Duruşu kırılınca: ön dizleri üstüne çöker, taç buza yaslanır. */
  cok: { kok: [-0.3, 0.14, -2.75], on_ust: [-0.55, 0, 0], on_alt: [1.75, 0, 0], on_el: [-2.3, 0, 0], arka_ust: [0.45, 0, 0], arka_alt: [-0.95, 0, 0], arka_el: [0.75, 0, 0], gogus: [-0.1, 0.1, 0], boyun1: [-0.75, 0.25, 0.1], boyun2: [-0.45, 0.25, 0.1], bas: [0.25, 0.15, 0.32], kuyruk1: [0.4, 0, 0] },
  bogur: { ...TUCK, kok: [0.86, 0, 2.3], gogus: [0.06, 0, 0], boyun1: [-0.34, 0, 0], boyun2: [-0.26, 0, 0], bas: [-0.05, 0, 0], kuyruk1: [-0.5, 0, 0] },
  /** Uyku: bacaklar altta katlı, baş yana iner. */
  uyu: { kok: [0, 0.1, -3.95], on_ust: [-0.71, 0, 0], on_alt: [1.93, 0, 0], on_el: [-2.64, 0, 0], arka_ust: [0.64, 0, 0], arka_alt: [-1.33, 0, 0], arka_el: [1.94, 0, 0], boyun1: [-0.42, 0, 0.12], boyun2: [-0.4, 0.22, 0.1], bas: [0.3, 0, 0], kuyruk1: [0.1, 0, 0] },
};

export const BEATS: Readonly<Record<string, readonly Beat[]>> = {
  idle: [{ at: 0, pose: 'dur', snap: 4.5 }],
  gore: [{ at: -9, pose: 'biç_sol', snap: 6 }, { at: -0.12, pose: 'biç_sag', snap: 18 }, { at: 0.5, pose: 'dur', snap: 5 }],
  gore2: [{ at: -9, pose: 'biç_sag', snap: 11 }, { at: -0.1, pose: 'biç_sol', snap: 20 }, { at: 0.45, pose: 'dur', snap: 5 }],
  toss: [{ at: -9, pose: 'kaldir_kur', snap: 7 }, { at: -0.1, pose: 'kaldir_vur', snap: 22 }, { at: 0.6, pose: 'dur', snap: 4 }],
  charge: [{ at: -9, pose: 'hucum_kur', snap: 6 }, { at: 0, pose: 'hucum', snap: 9 }, { at: 1.05, pose: 'fren', snap: 8 }, { at: 1.7, pose: 'dur', snap: 4.5 }],
  charge2: [{ at: -9, pose: 'hucum_kur', snap: 10 }, { at: 0, pose: 'hucum', snap: 9 }, { at: 1.05, pose: 'fren', snap: 8 }, { at: 1.7, pose: 'dur', snap: 4.5 }],
  leap: [{ at: -9, pose: 'sicra_kur', snap: 7 }, { at: -0.72, pose: 'sicra', snap: 13 }, { at: -0.22, pose: 'sicra_in', snap: 13 }, { at: 0.02, pose: 'saha_vur', snap: 14 }, { at: 0.8, pose: 'dur', snap: 4.5 }],
  rear: [{ at: -9, pose: 'saha_kur', snap: 7 }, { at: -0.85, pose: 'saha', snap: 7.5 }, { at: -0.16, pose: 'saha_vur', snap: 21 }, { at: 0.9, pose: 'dur', snap: 4 }],
  beam: [{ at: -9, pose: 'isik_kur', snap: 4.5 }, { at: -0.25, pose: 'isik_sol', snap: 9 }, { at: 0.15, pose: 'isik_sag', snap: 3.4 }, { at: 1.35, pose: 'dur', snap: 4 }],
  shards: [{ at: -9, pose: 'mizrak_kur', snap: 5 }, { at: -0.1, pose: 'mizrak_vur', snap: 16 }, { at: 0.75, pose: 'dur', snap: 4.5 }],
  kick: [{ at: -9, pose: 'cifte_kur', snap: 9 }, { at: -0.1, pose: 'cifte_vur', snap: 22 }, { at: 0.35, pose: 'dur', snap: 6 }],
  herd: [{ at: -9, pose: 'bogur', snap: 6 }, { at: 0, pose: 'saha_vur', snap: 14 }, { at: 1, pose: 'dur', snap: 4 }],
  stagger: [{ at: 0, pose: 'cok', snap: 7.5 }],
  phase: [{ at: 0, pose: 'saha_kur', snap: 8 }, { at: 0.45, pose: 'bogur', snap: 8 }, { at: 1.75, pose: 'saha_vur', snap: 20 }],
  calm: [{ at: 0, pose: 'cok', snap: 4 }, { at: 1.2, pose: 'uyu', snap: 2.4 }],
};
