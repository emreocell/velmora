import type { Rng } from '../contracts';

const GOLDEN = 0x9e3779b9;
const FNV_PRIME = 0x01000193;

/** Tohumlu üreteç. `fork` yalnız tohuma ve ada bakar; ana üretecin kaç kez çağrıldığından etkilenmez. */
export const createRng = (seed: number): Rng => {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    fork: (label) => {
      let hash = seed ^ GOLDEN;
      for (const c of label) hash = Math.imul(hash ^ c.charCodeAt(0), FNV_PRIME);
      return createRng(hash);
    },
  };
};
