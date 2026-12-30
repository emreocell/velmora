import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { keyLight, makePalette, samplePalette, sunDirection } from './palette';

const hours = Array.from({ length: 24 * 20 + 1 }, (_, i) => i / 20);

describe('gün paleti', () => {
  it('gün boyunca sıçramaz ve gece yarısında birleşir', () => {
    const a = makePalette(), b = makePalette();
    for (let i = 1; i < hours.length; i++) {
      samplePalette(hours[i - 1]!, a); samplePalette(hours[i]!, b);
      expect(Math.abs(a.sunPower - b.sunPower)).toBeLessThan(0.12);
      expect(Math.abs(a.horizon.r - b.horizon.r)).toBeLessThan(0.06);
    }
    expect(samplePalette(24, a).zenith.getHex()).toBe(samplePalette(0, b).zenith.getHex());
  });

  it('gölge hiçbir saatte siyah değil, hep maviye yakındır', () => {
    const p = makePalette();
    for (const h of hours) {
      samplePalette(h, p);
      expect(p.shadow.b).toBeGreaterThan(0.08);
      expect(p.shadow.b).toBeGreaterThan(p.shadow.r);
    }
  });
});

describe('güneş', () => {
  it('doğudan doğar, batıdan batar, öğlen tepededir', () => {
    const d = new Vector3();
    expect(sunDirection(6.5, d).x).toBeGreaterThan(0.5);
    expect(sunDirection(18.5, d).x).toBeLessThan(-0.5);
    expect(sunDirection(12.5, d).y).toBeGreaterThan(0.7);
    expect(sunDirection(23, d).y).toBeLessThan(0);
  });

  it('ışık güneşten aya geçerken söner, yönü hep ufkun üstündedir', () => {
    const sun = new Vector3(), light = new Vector3();
    let last = new Vector3();
    for (const h of hours) {
      const power = keyLight(h, sun, light);
      expect(light.y).toBeGreaterThan(0.05);
      expect(light.length()).toBeCloseTo(1, 5);
      if (last.lengthSq() && last.angleTo(light) > 0.3) expect(power).toBeLessThan(0.25);
      last = light.clone();
    }
  });
});
