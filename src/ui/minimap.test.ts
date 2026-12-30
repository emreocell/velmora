import { afterEach, describe, expect, it } from 'vitest';
import { HEART, seaLevel, setTide } from '../world/ebb/tide';
import { toneAt } from './minimap';

afterEach(() => { setTide(1); });
/** Düz yatak: denizin `depth` metre altında. */
const bed = (depth: number) => ({ heightAt: () => -depth, waterAt: (x: number, z: number) => Math.max(-depth, seaLevel(x, z)) });
const tone = (depth: number): number[] => { const out: number[] = []; toneAt(bed(depth), HEART.x, HEART.z, out); return out; };

describe('küçük haritada gelgit', () => {
  it('deniz çekilince yatak kum rengine döner, derin yer mavi kalır, deniz dönünce hepsi mavidir', () => {
    const sea = tone(4); expect(sea[2]).toBeGreaterThan(sea[0]!);
    setTide(0); const sand = tone(4); expect(sand[0]).toBeGreaterThan(sand[2]! * 1.3); const deep = tone(12); expect(deep[2]).toBeGreaterThan(deep[0]!);
    setTide(1); expect(tone(4)).toEqual(sea);
  });
});
