import { describe, expect, it } from 'vitest';
import { footholdAt, postsOf, reliefAt, reliefOf } from './back';
import { breathAt, makePose, poseAt, WAKE_TIME } from './motion';

/** Tepesi y=4, kenarı y=0 olan kare piramit. */
const TIP = [0, 4, 0], CORNERS = [[-8, 0, -8], [8, 0, -8], [8, 0, 8], [-8, 0, 8]];
const pyramid = CORNERS.flatMap((c, i) => [...c, ...TIP, ...CORNERS[(i + 1) % 4]!]);

describe('Camsırt', () => {
  it('sırtın yüksekliği üçgenlerden okunur, dışı boştur', () => {
    const r = reliefOf(pyramid);
    expect(reliefAt(r, 0, 0)).toBeGreaterThan(3.7);
    expect(reliefAt(r, 4, 0)).toBeCloseTo(2, 0);
    expect(reliefAt(r, 12, 0)).toBe(-Infinity);
  });
  it('silindirler sırtta yürüyeni itmez, dikte tutunulmaz', () => {
    const r = reliefOf(pyramid), posts = postsOf(r);
    expect(posts.length).toBeGreaterThan(20);
    for (const p of posts) for (let a = 0; a < 6; a += 0.7) expect(p.top).toBeLessThanOrEqual(reliefAt(r, p.x + Math.cos(a) * p.radius! * 0.9, p.z + Math.sin(a) * p.radius! * 0.9) + 0.2);
    expect(footholdAt(r, 4, 0)).toBeCloseTo(2, 0);
    expect(footholdAt(reliefOf(pyramid.map((v, i) => (i % 3 === 1 ? v * 5 : v))), 4, 0)).toBe(-Infinity);
  });
  it('yatarken gözü en çok aralanır, uyanınca açılır, suda yüzer', () => {
    const p = makePose(); let most = 0;
    for (let t = 0; t < 30; t += 0.1) most = Math.max(most, poseAt(p, 'beached', t, t, 0).lid);
    expect(most).toBeGreaterThan(0.05); expect(most).toBeLessThan(0.2);
    expect(poseAt(p, 'waking', 3, WAKE_TIME + 1, 0).lid).toBeGreaterThan(0.4);
    let wave = 0; for (let t = 0; t < 6; t += 0.1) wave = Math.max(wave, Math.abs(poseAt(p, 'rising', t, t, 1).fluke));
    expect(wave).toBeGreaterThan(0.25);
  });
  it('soluk kesintisizdir', () => { for (let t = 0; t < 20; t += 0.02) expect(Math.abs(breathAt(t + 0.02, 9.5) - breathAt(t, 9.5))).toBeLessThan(0.03); });
});
