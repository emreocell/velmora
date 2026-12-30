import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Solids } from '../../../../core/solids';
import { crownBehind } from './eye-guard';

const HERO = new THREE.Vector3(0, 10, 0);
const AHEAD = new THREE.Vector3(0, 0, -1);

describe('göz perdesi', () => {
  it('ağaç yoksa perde istemez', () => {
    expect(crownBehind(new Solids(), HERO, AHEAD)).toBeNull();
  });

  it('arkadaki gövdenin tacından önce durdurur', () => {
    const field = new Solids();
    field.add({ x: 0, z: 7, bottom: 9, top: 16, radius: 0.4 });
    const room = crownBehind(field, HERO, AHEAD);
    expect(room).not.toBeNull();
    expect(room!).toBeGreaterThan(1.7);
    expect(room!).toBeLessThan(5);
  });

  it('yana kaçık gövdeyi de görür', () => {
    const field = new Solids();
    field.add({ x: 2.8, z: 8, bottom: 9, top: 16, radius: 0.5 });
    expect(crownBehind(field, HERO, AHEAD)).not.toBeNull();
  });

  it('öndeki ağaca karışmaz', () => {
    const field = new Solids();
    field.add({ x: 0, z: -7, bottom: 9, top: 16, radius: 0.4 });
    expect(crownBehind(field, HERO, AHEAD)).toBeNull();
  });

  it('duvarı ağaç sanmaz', () => {
    const field = new Solids();
    field.add({ x: 0, z: 6, bottom: 9, top: 16, halfX: 8, halfZ: 0.4, yaw: 0 });
    expect(crownBehind(field, HERO, AHEAD)).toBeNull();
  });
});
