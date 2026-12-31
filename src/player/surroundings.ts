/** Kahramanın ve kameranın dünyadan sorduğu her şey: zemin, su, bulut, katılar. */
import { Vector3 } from 'three';
import type { GameContext } from '../contracts';
import type { CameraWorld } from './camera';
import type { PlayerHost } from './index';
import { clamp } from './maths';
import type { Footing, HeroMotion } from './motion';
import { Sightline } from './sightline';
import { onPlanks, onRoad, type Surface } from './steed/footing';
import { BODY, GROUND } from './tuning';

const hitPoint = new Vector3(), slope = new Vector3();
/** Bu eğimden dik zemin taş, bu yükseklikten yukarısı kardır; deniz 0'dadır, kıyısı kumdur. */
const STONE_SLOPE = 0.8, SNOW_FROM = 190, SAND_TO = 3;

export interface Surroundings {
  footing: Footing; sight: CameraWorld;
  /** Buz, üstündekini taşıyacak kadar kalın. */ frozen(x: number, z: number): boolean;
  overWater(p: Vector3): boolean;
  /** Basılan yüzey; sesi seçer. */ footfall(p: Vector3, wet: boolean): Surface;
}

export const surroundings = (host: PlayerHost, world: () => GameContext, motion: () => HeroMotion): Surroundings => {
  // Dünya kurulunca `nature` değişir; her soruda yeniden okunur.
  const { solids } = host;
  const frozen = (x: number, z: number): boolean => world().marks.sample(x, z, 'frost') > GROUND.iceHold;
  const built = (x: number, z: number): boolean => solids.topAt(x, z, motion().pos.y) > world().terrain.heightAt(x, z);
  const footing: Footing = {
    heightAt: (x, z, y) => {
      const { terrain } = world(), ground = terrain.heightAt(x, z), water = terrain.waterAt(x, z), aloft = motion().mode === 'ride';
      // Donmuş su taşır; açık suda beline kadar girer, uçarken yüzeyin üstünde kalır.
      let floor = water > ground ? Math.max(ground, aloft || frozen(x, z) ? water : water - GROUND.waterDepth) : ground;
      // Asa bulutun üstünde süzülür; yaya içine düşer.
      if (aloft) floor = Math.max(floor, host.nature.cloudAt(x, z));
      return Math.max(floor, solids.topAt(x, z, y));
    },
    hollow: (x, z) => { const cloud = host.nature.cloudAt(x, z); return cloud > world().terrain.heightAt(x, z) && cloud > solids.topAt(x, z, motion().pos.y); },
    air: (x, y, z, out) => host.nature.air(x, y, z, out),
    built,
    // Buzun üstü düzdür; altındaki dere yatağının dikliği kaydırmaz.
    normalAt: (x, z, out) => { const { terrain } = world(); return built(x, z) || (frozen(x, z) && terrain.waterAt(x, z) > terrain.heightAt(x, z)) ? out.set(0, 1, 0) : terrain.normalAt(x, z, out); },
    pushOut: (p, v) => solids.pushOut(p, v, BODY.radius, BODY.height),
    wading: (x, z, y) => clamp((world().terrain.waterAt(x, z) - y) / GROUND.waterDepth, 0, 1),
  };
  const hillside = (from: Vector3, dir: Vector3, max: number, radius: number): number => (world().terrain.raycast(from, dir, max, hitPoint) ? from.distanceTo(hitPoint) - radius : max);
  return {
    footing, frozen,
    sight: {
      walls: (centre, reach) => host.walls?.(centre, reach) ?? null,
      line: new Sightline((centre, reach) => host.scan?.(centre, reach) ?? null),
      heightAt: (x, z) => {
        const { terrain } = world(), open = Math.max(terrain.heightAt(x, z), terrain.waterAt(x, z), host.nature.cloudAt(x, z));
        return solids.roofs ? Math.max(open, solids.topAt(x, z, motion().pos.y)) : open; // Yüzen adanın üstü de yerdir.
      },
      sweep: (from, dir, max, radius) => {
        // Işın duvara yarıçaptan yakın başlarsa büyütülmüş katı onu içeride sayar; duvarın kendisi yine durdurur.
        const wall = solids.raycast(from, dir, max, 0), solid = Math.min(solids.raycast(from, dir, max, radius), wall < max ? Math.max(0, wall - radius) : max);
        return Math.min(solid, hillside(from, dir, max, radius));
      },
      slope: hillside,
    },
    overWater: ({ x, z }) => world().terrain.waterAt(x, z) > world().terrain.heightAt(x, z),
    footfall: ({ x, y, z }, wet) => {
      const { terrain } = world(), ground = terrain.heightAt(x, z);
      if (wet) return 'water';
      if (solids.topAt(x, z, y) > ground) return onPlanks(x, z) ? 'wood' : 'stone';
      if (y > SNOW_FROM) return 'snow';
      if (ground < SAND_TO) return 'sand';
      return onRoad(x, z) ? 'soil' : terrain.normalAt(x, z, slope).y < STONE_SLOPE ? 'stone' : 'grass';
    },
  };
};
