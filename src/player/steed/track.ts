/** Atın dünyayla teması: zemin, su, katılar; çağrılınca belireceği yer. */
import { Vector3 } from 'three';
import type { GameContext } from '../../contracts';
import type { PlayerHost } from '../index';
import { onRoad } from './footing';
import type { Track } from './gallop';
import { CALL, SWOOP } from './tuning';

const BODY = { radius: 0.62, height: 1.7 }, CHESTS = [0.7, 1.6] as const, EYE = 2.4;
/** Doğma yeri kahramandan en çok bu kadar yukarıda ya da aşağıda olur, m; yakınlaştıkça denenen uzaklık payları. */
const RISE = 5, NEARER = [1, 0.7, 0.45] as const;

export const makeTrack = (ctx: GameContext, { solids }: PlayerHost, frozen: (x: number, z: number) => boolean): Track => {
  const wet = (x: number, z: number): number => { const water = ctx.terrain.waterAt(x, z); return water > ctx.terrain.heightAt(x, z) ? water : -Infinity; };
  return {
    floorAt: (x, z, y) => Math.max(ctx.terrain.heightAt(x, z), solids.topAt(x, z, y), frozen(x, z) ? wet(x, z) : -Infinity),
    waterAt: (x, z) => (frozen(x, z) ? -Infinity : wet(x, z)),
    pushOut: (p, v, radius = BODY.radius) => solids.pushOut(p, v, radius, BODY.height),
    sweep: (from, dir, max, radius) => solids.raycast(from, dir, max, radius),
    road: onRoad,
    slopeAt: (x, z, y, out) => { const land = ctx.terrain.heightAt(x, z); return solids.topAt(x, z, y) > land || wet(x, z) > land || onRoad(x, z) ? out.set(0, 1, 0) : ctx.terrain.normalAt(x, z, out); },
  };
};

/** Başının üstünde çatı ya da kaya var. */
export const roofed = ({ solids }: PlayerHost, at: Vector3): boolean => solids.raycast(from.copy(at).setY(at.y + EYE), dir.set(0, 1, 0), CALL.roof, 0.3) < CALL.roof;

/** Kameranın kıyısında, düz, kuru ve yolu açık bir yer bulur. */
export const entrance = (ctx: GameContext, host: PlayerHost, track: Track, at: Vector3, yaw: number, out: Vector3): boolean => {
  // Önce arada çit bile olmayan bir yer aranır; bulunmazsa at atlayarak gelir.
  for (const chest of CHESTS) for (const near of NEARER) for (let i = 0; i < CALL.tries; i++) {
    const turn = yaw + (i % 2 ? -1 : 1) * (CALL.aside + Math.floor(i / 2) * 0.5), far = CALL.away * near;
    const x = at.x - Math.sin(turn) * far, z = at.z - Math.cos(turn) * far, y = track.floorAt(x, z, at.y + 1);
    if (Math.abs(y - at.y) > RISE || track.waterAt(x, z) > y || y < host.nature.cloudAt(x, z) || ctx.terrain.normalAt(x, z, normal).y < CALL.level) continue;
    from.set(x, y + chest, z); dir.set(at.x, at.y + chest, at.z).sub(from);
    const way = dir.length(), clear = way - 1;
    if (host.solids.raycast(from, dir.divideScalar(way), clear, 0.45) < clear || host.solids.raycast(from, up, 2, 0.4) < 2) continue;
    out.set(x, y, z);
    return true;
  }
  return false;
};
/** Düşen kahramanın altına koşabileceği yer: yana ve geriye açık, düz bir nokta. */
export const landing = (ctx: GameContext, { solids, nature }: PlayerHost, track: Track, at: Vector3, yaw: number, out: Vector3): boolean => {
  const under = Math.max(track.floorAt(at.x, at.z, at.y), track.waterAt(at.x, at.z));
  for (let i = 0; i < CALL.tries; i++) {
    const turn = yaw + Math.PI + (i % 2 ? -1 : 1) * (CALL.aside + Math.floor(i / 2) * 0.5), x = at.x - Math.sin(turn) * SWOOP.away, z = at.z - Math.cos(turn) * SWOOP.away;
    const y = Math.max(track.floorAt(x, z, at.y + 1), track.waterAt(x, z));
    if (Math.abs(y - under) > RISE || y < nature.cloudAt(x, z) || ctx.terrain.normalAt(x, z, normal).y < CALL.level) continue;
    from.set(x, y + CHESTS[1], z); dir.set(at.x, under + CHESTS[1], at.z).sub(from);
    const way = dir.length();
    if (solids.raycast(from, dir.divideScalar(way), way, 0.45) < way) continue;
    out.set(x, y, z);
    return true;
  }
  return false;
};
const from = new Vector3(), dir = new Vector3(), normal = new Vector3(), up = new Vector3(0, 1, 0);
