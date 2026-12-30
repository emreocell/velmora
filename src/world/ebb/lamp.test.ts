import { describe, expect, it } from 'vitest';
import type { Atmosphere, Terrain } from '../../contracts';
import { Lamp, lampUniforms, LENS } from './lamp';

const terrain = { heightAt: (x: number) => (x > 860 ? 21 : -4), waterAt: () => -Infinity } as unknown as Terrain, atmosphere = { hour: 20 } as Atmosphere;
const WHALE = { x: 735, y: 0, z: 345 }, TO_WHALE = Math.atan2(LENS.x - WHALE.x, LENS.z - WHALE.z);
const lit = (yaw: number): Lamp => { const lamp = new Lamp({ terrain, atmosphere }); lamp.aim(yaw); for (let i = 0; i < 180; i++) lamp.update(1 / 60); return lamp; };

describe('fener ışığı', () => {
  it('balinaya çevrilince ona düşer, başka yöne çevrilince düşmez', () => {
    expect(lit(TO_WHALE).lights(WHALE)).toBe(true); expect(lit(TO_WHALE + 0.4).lights(WHALE)).toBe(false);
  });
  it('leke yere oturur ve ışığın içindedir', () => { const lamp = lit(TO_WHALE); expect(Math.abs(lamp.spot.y - terrain.heightAt(lamp.spot.x, 0))).toBeLessThan(0.2); expect(lamp.lights(lamp.spot)).toBe(true); });
  it('dönüş ağırdır, bir karede sıçramaz', () => { const lamp = lit(TO_WHALE), { x } = lamp.spot; lamp.aim(TO_WHALE + 0.3); lamp.update(1 / 60); expect(Math.abs(lamp.spot.x - x)).toBeLessThan(8); });
  it('sönünce aydınlatmaz, kaldırılınca iz bırakmaz', () => {
    const lamp = lit(TO_WHALE); lamp.on = false; for (let i = 0; i < 180; i++) lamp.update(1 / 60); expect(lamp.lights(WHALE)).toBe(false);
    lamp.dispose(); expect(lampUniforms.uLampFrom.value.w).toBe(0);
  });
});
