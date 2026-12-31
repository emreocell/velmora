/** Gök Adaları: bulut denizinin üstünde yüzen dokuz ada. Ortada büyüğü, çevresinde alçak ve yüksek küçükler; aralarında yükselen rüzgâr. */
import type { Solid } from '../../../contracts';
import type { Field } from '../fields';
import { isleDecks, isleSolids, twins, type Sky, type Wind } from '../isles';
import { across, beside } from '../spots';
import { paired, stand, standSolids } from '../stands';

/** Adaların altındaki boşluğun dibi; kimse oraya varmaz, m. */
export const VOID = -60;
const HOME = 12;
const ISLES = [
  { x: 0, z: 0, y: HOME, r: 14.5, deep: 15, seed: 1.3, even: true as const },
  ...twins([
    { x: 27, z: -8, y: HOME, r: 7.2, deep: 10, seed: 0.4 }, { x: 9, z: -29.5, y: 17, r: 5.8, deep: 8.5, seed: 2.1 },
    { x: -17, z: -25, y: 8.5, r: 6.2, deep: 7, seed: 4.2 }, { x: -32, z: -9, y: 21.5, r: 4.3, deep: 7.5, seed: 5.6 },
  ]),
];
const winds: Wind[] = [{ x: -4.5, z: -22, r: 4.2, from: 0, to: 31, up: 9 }, { x: 19, z: -20, r: 4.2, from: 0, to: 31, up: 9 }].flatMap((w) => [w, { ...w, x: -w.x, z: -w.z }]);
export const SKY: Sky = { cloud: 0, isles: ISLES, winds };

/** Kırık köprü: orta adadan yana uzanan iki ucu kalmış, ortası düşmüş tabliye. Merkezden uzaklık (m), yarı en, kalınlık. */
export const BRIDGE = { yaw: Math.atan2(8, 27), stubs: [[12.8, 16.4], [19.6, 21.6]], half: 1.5, thick: 0.7, y: HOME + 0.1 } as const;
const bridge = [1, -1].flatMap((side): Solid[] => BRIDGE.stubs.map(([a, b]) => { const mid = ((a + b) / 2) * side; return { x: Math.cos(BRIDGE.yaw) * mid, z: -Math.sin(BRIDGE.yaw) * mid, bottom: BRIDGE.y - BRIDGE.thick, top: BRIDGE.y, halfX: (b - a) / 2, halfZ: BRIDGE.half, yaw: BRIDGE.yaw + (side < 0 ? Math.PI : 0) }; }));

/** Orta adanın siperleri: kırık sütunlar ve yıkık iki alçak duvar. */
export const STANDS = paired([stand('column', -7.6, 4.6), stand('ledge', 6.4, 5.2, 34)]);
/** Alçak adaların doğal kemeri: yeri, yönü, ölçeği. Bacakları ve sırtı katıdır. */
export const ARCHES = [1, -1].map((k) => ({ x: -17 * k, z: -25 * k, y: 8.5 + 0.3, yaw: 0.6 + (k < 0 ? Math.PI : 0), s: 0.52 }));
const ARCH = { foot: 7.4, leg: 1.9, spring: 8.6, top: 12.4, deep: 1.7 };
const arches = ARCHES.flatMap(({ x, y, z, yaw, s }): Solid[] => { const c = Math.cos(yaw), n = Math.sin(yaw), at = (u: number): { x: number; z: number } => ({ x: x + u * s * c, z: z - u * s * n }); return [
  ...[-1, 1].map((k): Solid => ({ ...at(ARCH.foot * k), bottom: y - 1, top: y + ARCH.spring * s, radius: ARCH.leg * s })), { ...at(0), bottom: y + ARCH.spring * s, top: y + ARCH.top * s, halfX: (ARCH.foot + 1) * s, halfZ: ARCH.deep * s, yaw }]; });
const heightAt = (): number => VOID;
export const GOK: Field = {
  id: 'gok', radius: 40, ceiling: 35, breath: 16, regain: 2, hour: 8.4, spawn: across(10), meet: beside(0, -7.5), heightAt, might: { 3: { bow: 1.05 }, 1: { sword: 1.2, staff: 0.93, bow: 0.93 } }, sky: SKY,
  solids: [...isleSolids(ISLES), ...bridge, ...arches, ...standSolids(STANDS, () => HOME + 0.25)], decks: isleDecks(ISLES),
};
