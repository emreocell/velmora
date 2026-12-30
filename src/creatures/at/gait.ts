/** Adımlar: klip adı, doğal hızı (m/sn) ve geçerli olduğu aralık. Hızlar `assets-src/at/klip.py` çıktısından ölçülür. */
export const GAITS = {
  yuruyus: { speed: 1.5, from: 0.15, to: 2.5 },
  tiris: { speed: 3.83, from: 2.1, to: 4.9 },
  eskin: { speed: 5.12, from: 4.4, to: 8 },
  dortnal: { speed: 9.8, from: 7.2, to: 12.5 },
  tamhiz: { speed: 14.29, from: 11.5, to: Infinity },
} as const;
export type Gait = keyof typeof GAITS;

/** Bacaklar hızı bu kata dek sıklaşarak karşılar; ötesinde her sıçrayış uzar, yoksa ayaklar titreşir. */
const BRISK = 1.35, STRETCH = 0.22;
/** Adım klibinin çalınma hızı. */
export function strideRate(speed: number, gait: Gait): number {
  const rate = speed / GAITS[gait].speed;
  return rate <= BRISK ? rate : BRISK + (rate - BRISK) * STRETCH;
}

/** Aralıklar örtüşür: at sınırda gidip gelmez, bulunduğu adımı korur. */
export function gaitFor(speed: number, now: string): Gait | null {
  const own = GAITS[now as Gait];
  if (own && speed >= own.from && speed <= own.to) return now as Gait;
  for (const name of Object.keys(GAITS) as Gait[]) if (speed >= GAITS[name].from && speed <= GAITS[name].to) return name;
  return null;
}
